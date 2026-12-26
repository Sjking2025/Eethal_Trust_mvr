import { and, asc, eq, inArray, lte, or } from "drizzle-orm";
import { Timestamp } from "firebase-admin/firestore";
import {
  ServiceUnavailableError,
  ValidationError,
  type Result,
} from "../lib/errors.ts";
import { adminFirestore } from "../lib/firebase-admin.ts";
import { redactSensitiveText } from "../lib/pii.ts";
import { db } from "../db/index.ts";
import { runPaymentTx } from "../db/paymentTypes.ts";
import { clamp, maskPan, writeAuditLog } from "../db/queryHelpers.ts";
import { donations, outboxEvents, users, type OutboxEventRow } from "../db/schema.ts";
import { startPollingWorker, type PollingWorkerHandle } from "./workerRunner.ts";

const DEFAULT_BATCH_SIZE = 10;
const MAX_OUTBOX_BATCH_SIZE = 50;
const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_BASE_BACKOFF_MS = 2_000;
const DEFAULT_MAX_BACKOFF_MS = 5 * 60 * 1000;
const STALE_PROCESSING_MS = 5 * 60 * 1000;
const MAX_LAST_ERROR_LENGTH = 500;
const DEFAULT_OUTBOX_INTERVAL_MS = 5_000;

export interface RefundDispatchPayload {
  readonly refundId: number;
  readonly intentId: number;
  readonly attemptId: number;
  readonly gateway: string;
  readonly gatewayPaymentId: string;
  readonly amountMinor: number;
  readonly currency: string;
}

export interface OutboxWorkerDeps {
  readonly batchSize?: number;
  readonly maxAttempts?: number;
  readonly baseBackoffMs?: number;
  readonly maxBackoffMs?: number;
  readonly nowFn?: () => Date;
  readonly firestoreSyncHandler?: (donationId: number) => Promise<void>;
  readonly refundDispatcher?: (
    payload: RefundDispatchPayload
  ) => Promise<Result<string, Error>>;
}

export interface OutboxBatchSummary {
  readonly claimed: number;
  readonly sent: number;
  readonly retried: number;
  readonly deadLettered: number;
}

function readPositiveIntField(
  payload: Readonly<Record<string, unknown>>,
  key: string
): number {
  const raw = payload[key];
  if (typeof raw !== "number" || !Number.isInteger(raw) || raw <= 0) {
    throw new ValidationError(`Outbox payload missing valid positive integer: ${key}`);
  }
  return raw;
}

function readRequiredStringField(
  payload: Readonly<Record<string, unknown>>,
  key: string
): string {
  const raw = payload[key];
  if (typeof raw !== "string" || raw.trim().length === 0) {
    throw new ValidationError(`Outbox payload missing required string: ${key}`);
  }
  return raw.trim();
}

/**
 * Syncs a verified PostgreSQL donation record idempotently to Firestore `/donations/pg_<id>`,
 * masking PAN so the client read-model mirrors status safely without raw tax PII exposure.
 *
 * @param donationId - Primary key in PostgreSQL `donations` table
 * @nist sc-13 "Least-PII read-model projection"
 */
export async function syncDonationToFirestore(donationId: number): Promise<void> {
  const [row] = await db
    .select({
      donation: donations,
      ownerUid: users.uid,
    })
    .from(donations)
    .leftJoin(users, eq(users.id, donations.ownerUserId))
    .where(eq(donations.id, donationId))
    .limit(1);

  if (!row) {
    throw new ValidationError(`Cannot sync missing donation ${donationId} to Firestore.`);
  }
  const { donation, ownerUid } = row;
  const docData = {
    receiptNo: donation.receiptNo,
    paymentRef: donation.paymentRef,
    ownerId: ownerUid ?? "guest",
    donorName: donation.donorName,
    email: donation.email,
    phone: donation.phone,
    pan: maskPan(donation.pan),
    city: donation.city,
    currency: donation.currency,
    amount: Number(donation.amount),
    frequency: donation.frequency,
    fundId: donation.fundId,
    fundLabel: donation.fundLabel,
    modeLabel: donation.modeLabel,
    verificationStatus: donation.verificationStatus,
    createdAt: Timestamp.fromDate(donation.createdAt),
  };

  await adminFirestore
    .collection("donations")
    .doc(`pg_${donation.id}`)
    .set(docData, { merge: true });
}

/**
 * Atomically claims due `pending` (or stale `processing`) outbox rows using
 * `FOR UPDATE SKIP LOCKED` so concurrent worker replicas never double-dispatch.
 *
 * @param batchSize - Maximum rows to claim in one poll batch
 * @param now - Current reference timestamp
 * @returns Claimed `OutboxEventRow` records now marked `processing`
 */
export async function claimDueOutboxJobsTx(
  batchSize = DEFAULT_BATCH_SIZE,
  now = new Date()
): Promise<readonly OutboxEventRow[]> {
  const limitCount = Math.max(1, Math.min(batchSize, MAX_OUTBOX_BATCH_SIZE));
  const staleCutoff = new Date(now.getTime() - STALE_PROCESSING_MS);

  return runPaymentTx("Database claimDueOutboxJobsTx failed", async (tx) => {
    const dueIds = await tx
      .select({ id: outboxEvents.id })
      .from(outboxEvents)
      .where(
        or(
          and(eq(outboxEvents.status, "pending"), lte(outboxEvents.nextRunAt, now)),
          and(
            eq(outboxEvents.status, "processing"),
            lte(outboxEvents.updatedAt, staleCutoff)
          )
        )
      )
      .orderBy(asc(outboxEvents.nextRunAt), asc(outboxEvents.id))
      .limit(limitCount)
      .for("update", { skipLocked: true });

    if (dueIds.length === 0) return [];
    const ids = dueIds.map((r) => r.id);
    return tx
      .update(outboxEvents)
      .set({ status: "processing", updatedAt: now })
      .where(inArray(outboxEvents.id, ids))
      .returning();
  });
}

async function markOutboxSentTx(jobId: number, now: Date): Promise<void> {
  await db
    .update(outboxEvents)
    .set({
      status: "sent",
      processedAt: now,
      lastError: "",
      updatedAt: now,
    })
    .where(eq(outboxEvents.id, jobId));
}

async function markOutboxRetryOrDeadLetterTx(options: {
  readonly job: OutboxEventRow;
  readonly error: unknown;
  readonly maxAttempts: number;
  readonly baseBackoffMs: number;
  readonly maxBackoffMs: number;
  readonly now: Date;
}): Promise<"retried" | "dead_letter"> {
  const { job, error, maxAttempts, baseBackoffMs, maxBackoffMs, now } = options;
  const nextAttempt = job.attempts + 1;
  const rawMessage = error instanceof Error ? error.message : String(error);
  const cleanError = clamp(redactSensitiveText(rawMessage), MAX_LAST_ERROR_LENGTH);
  const isDead = nextAttempt >= maxAttempts;

  return runPaymentTx("Database markOutboxRetryOrDeadLetterTx failed", async (tx) => {
    const jitter = Math.random() * baseBackoffMs;
    const delayMs = Math.min(baseBackoffMs * 2 ** job.attempts + jitter, maxBackoffMs);
    await tx
      .update(outboxEvents)
      .set({
        status: isDead ? "dead_letter" : "pending",
        attempts: nextAttempt,
        nextRunAt: isDead ? now : new Date(now.getTime() + delayMs),
        lastError: cleanError,
        updatedAt: now,
      })
      .where(eq(outboxEvents.id, job.id));

    if (isDead) {
      await writeAuditLog(
        {
          action: "outbox.dead_letter",
          resourceType: "outbox_event",
          resourceId: String(job.id),
          metadata: {
            eventType: job.eventType,
            aggregateType: job.aggregateType,
            aggregateId: job.aggregateId,
            attempts: nextAttempt,
          },
        },
        tx
      );
    }
    return isDead ? "dead_letter" : "retried";
  });
}

async function dispatchOutboxJob(
  job: OutboxEventRow,
  deps: OutboxWorkerDeps
): Promise<void> {
  if (job.eventType === "sync_donation_firestore") {
    const donationId = readPositiveIntField(job.payload, "donationId");
    const syncFn = deps.firestoreSyncHandler ?? syncDonationToFirestore;
    await syncFn(donationId);
    return;
  }

  if (job.eventType === "execute_gateway_refund") {
    if (!deps.refundDispatcher) {
      throw new ServiceUnavailableError(
        "Gateway refund dispatcher not registered yet.",
        "REFUND_DISPATCHER_UNAVAILABLE"
      );
    }
    const payload: RefundDispatchPayload = {
      refundId: readPositiveIntField(job.payload, "refundId"),
      intentId: readPositiveIntField(job.payload, "intentId"),
      attemptId: readPositiveIntField(job.payload, "attemptId"),
      gateway: readRequiredStringField(job.payload, "gateway"),
      gatewayPaymentId: readRequiredStringField(job.payload, "gatewayPaymentId"),
      amountMinor: readPositiveIntField(job.payload, "amountMinor"),
      currency: readRequiredStringField(job.payload, "currency"),
    };
    const res = await deps.refundDispatcher(payload);
    if (!res.ok) {
      throw res.error;
    }
    return;
  }

  throw new ValidationError(`Unsupported outbox eventType: ${job.eventType}`);
}

/**
 * Claims and executes one batch of pending `outbox_events` jobs outside DB locks,
 * updating each row to `sent`, exponential-backoff retry `pending`, or `dead_letter`.
 *
 * @param deps - Optional batch sizing and injected dispatchers for testing/gateways
 * @returns Counts of claimed, sent, retried, and dead-lettered jobs
 */
export async function runOutboxBatch(
  deps: OutboxWorkerDeps = {}
): Promise<OutboxBatchSummary> {
  const nowFn = deps.nowFn ?? (() => new Date());
  const batchSize = deps.batchSize ?? DEFAULT_BATCH_SIZE;
  const maxAttempts = Math.max(1, deps.maxAttempts ?? DEFAULT_MAX_ATTEMPTS);
  const baseBackoffMs = Math.max(10, deps.baseBackoffMs ?? DEFAULT_BASE_BACKOFF_MS);
  const maxBackoffMs = Math.max(baseBackoffMs, deps.maxBackoffMs ?? DEFAULT_MAX_BACKOFF_MS);

  const claimed = await claimDueOutboxJobsTx(batchSize, nowFn());
  let sent = 0;
  let retried = 0;
  let deadLettered = 0;

  for (const job of claimed) {
    try {
      await dispatchOutboxJob(job, deps);
      await markOutboxSentTx(job.id, nowFn());
      sent += 1;
    } catch (error) {
      const outcome = await markOutboxRetryOrDeadLetterTx({
        job,
        error,
        maxAttempts,
        baseBackoffMs,
        maxBackoffMs,
        now: nowFn(),
      });
      if (outcome === "dead_letter") deadLettered += 1;
      else retried += 1;
    }
  }

  return { claimed: claimed.length, sent, retried, deadLettered };
}

/**
 * Starts the continuous outbox relay polling worker with graceful `stop()`.
 *
 * @param deps - Worker dependencies plus optional `intervalMs` (default 5s)
 * @returns Worker handle supporting graceful shutdown
 */
export function startOutboxWorker(
  deps: OutboxWorkerDeps & { readonly intervalMs?: number } = {}
): PollingWorkerHandle {
  return startPollingWorker({
    name: "outbox",
    intervalMs: deps.intervalMs ?? DEFAULT_OUTBOX_INTERVAL_MS,
    onTick: async (signal) => {
      if (signal.aborted) return;
      await runOutboxBatch(deps);
    },
  });
}
