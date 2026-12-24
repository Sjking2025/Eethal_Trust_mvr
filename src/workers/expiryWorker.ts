import { and, asc, desc, eq, inArray, lte, ne } from "drizzle-orm";
import { db } from "../db/index.ts";
import { settleAttemptCaptureTx } from "../db/paymentQueries.ts";
import {
  lockIntentOrThrow,
  runPaymentTx,
  TERMINAL_INTENT_STATUSES,
} from "../db/paymentTypes.ts";
import { writeAuditLog } from "../db/queryHelpers.ts";
import {
  paymentAttempts,
  paymentIntents,
  type PaymentAttemptRow,
  type PaymentIntentRow,
} from "../db/schema.ts";
import { startPollingWorker, type PollingWorkerHandle } from "./workerRunner.ts";

const DEFAULT_EXPIRY_BATCH_SIZE = 20;
const MAX_EXPIRY_BATCH_SIZE = 100;
const DEFAULT_EXPIRY_INTERVAL_MS = 60_000;
const EXPIRABLE_INTENT_STATUSES = ["created", "pending", "failover_required"] as const;
const ACTIVE_ATTEMPT_STATUSES = new Set(["initiated", "pending", "authorized"]);

export type UpstreamOrderProbeResult =
  | { readonly captured: false }
  | {
      readonly captured: true;
      readonly gatewayPaymentId: string;
      readonly capturedAmountMinor: number;
      readonly gatewayMeta?: Readonly<Record<string, unknown>>;
    };

export type FetchOrderStatusFn = (input: {
  readonly gateway: string;
  readonly gatewayOrderId: string;
  readonly attemptNo: number;
  readonly intentCode: string;
}) => Promise<UpstreamOrderProbeResult>;

export interface ExpirySweeperOptions {
  readonly batchSize?: number;
  readonly nowFn?: () => Date;
  readonly fetchOrderStatus?: FetchOrderStatusFn;
}

export interface ExpirySweepSummary {
  readonly scanned: number;
  readonly expired: number;
  readonly reconciledCaptured: number;
  readonly skipped: number;
}

async function findOverdueIntentCandidates(
  batchSize: number,
  now: Date
): Promise<readonly PaymentIntentRow[]> {
  return db
    .select()
    .from(paymentIntents)
    .where(
      and(
        inArray(paymentIntents.status, [...EXPIRABLE_INTENT_STATUSES]),
        lte(paymentIntents.expiresAt, now)
      )
    )
    .orderBy(asc(paymentIntents.expiresAt), asc(paymentIntents.id))
    .limit(Math.max(1, Math.min(batchSize, MAX_EXPIRY_BATCH_SIZE)));
}

async function loadActiveAttemptsByIntentMap(
  candidates: readonly PaymentIntentRow[],
  fetchOrderStatus?: FetchOrderStatusFn
): Promise<ReadonlyMap<number, readonly PaymentAttemptRow[]>> {
  const byIntent = new Map<number, readonly PaymentAttemptRow[]>();
  if (!fetchOrderStatus || candidates.length === 0) return byIntent;

  const rows = await db
    .select()
    .from(paymentAttempts)
    .where(
      and(
        inArray(
          paymentAttempts.intentId,
          candidates.map((c) => c.id)
        ),
        ne(paymentAttempts.gatewayOrderId, "")
      )
    )
    .orderBy(desc(paymentAttempts.attemptNo));

  for (const row of rows) {
    if (!ACTIVE_ATTEMPT_STATUSES.has(row.status)) continue;
    const prev = byIntent.get(row.intentId) ?? [];
    byIntent.set(row.intentId, [...prev, row]);
  }
  return byIntent;
}

async function tryReconcileOverdueIntent(
  intent: PaymentIntentRow,
  activeAttempts: readonly PaymentAttemptRow[],
  fetchOrderStatus?: FetchOrderStatusFn
): Promise<boolean> {
  if (!fetchOrderStatus || activeAttempts.length === 0) return false;

  for (const attempt of activeAttempts) {
    const probe = await fetchOrderStatus({
      gateway: attempt.gateway,
      gatewayOrderId: attempt.gatewayOrderId,
      attemptNo: attempt.attemptNo,
      intentCode: intent.intentCode,
    });
    if (probe.captured) {
      await settleAttemptCaptureTx({
        intentId: intent.id,
        attemptId: attempt.id,
        gatewayPaymentId: probe.gatewayPaymentId,
        capturedAmountMinor: probe.capturedAmountMinor,
        ...(probe.gatewayMeta ? { gatewayMeta: probe.gatewayMeta } : {}),
        actor: { actorUid: "system:expiry-reconcile" },
      });
      return true;
    }
  }
  return false;
}

async function applyIntentExpirationTx(
  tx: Parameters<Parameters<typeof runPaymentTx>[1]>[0],
  locked: PaymentIntentRow,
  now: Date
): Promise<void> {
  await tx
    .update(paymentIntents)
    .set({ status: "expired", updatedAt: now })
    .where(eq(paymentIntents.id, locked.id));

  await tx
    .update(paymentAttempts)
    .set({
      status: "timed_out",
      failureCode: "INTENT_EXPIRED",
      failureMessage: "Checkout session expired before gateway settlement.",
      updatedAt: now,
    })
    .where(
      and(
        eq(paymentAttempts.intentId, locked.id),
        inArray(paymentAttempts.status, ["initiated", "pending", "authorized"])
      )
    );

  await writeAuditLog(
    {
      action: "payment.intent_expired",
      resourceType: "payment_intent",
      resourceId: String(locked.id),
      metadata: { intentCode: locked.intentCode },
    },
    tx
  );
}

async function expireIntentUnderLockTx(
  intentId: number,
  now: Date
): Promise<"expired" | "skipped"> {
  return runPaymentTx("Database expireIntentUnderLockTx failed", async (tx) => {
    const locked = await lockIntentOrThrow(tx, intentId);
    if (
      TERMINAL_INTENT_STATUSES.has(locked.status) ||
      locked.status === "expired" ||
      locked.expiresAt.getTime() > now.getTime()
    ) {
      return "skipped";
    }
    const attempts: readonly PaymentAttemptRow[] = await tx
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.intentId, locked.id));
    if (attempts.some((a) => a.status === "captured")) {
      return "skipped";
    }
    await applyIntentExpirationTx(tx, locked, now);
    return "expired";
  });
}

/**
 * Sweeps overdue non-terminal intents, reconciles any stealth upstream capture via
 * `fetchOrderStatus` before expiring, and closes uncaptured sessions safely under `FOR UPDATE`.
 *
 * @param options - Batch size, reference clock, and optional upstream gateway status probe
 * @returns Counts of scanned, expired, reconciled-captured, and skipped intents
 */
export async function runExpirySweepBatch(
  options: ExpirySweeperOptions = {}
): Promise<ExpirySweepSummary> {
  const nowFn = options.nowFn ?? (() => new Date());
  const candidates = await findOverdueIntentCandidates(
    options.batchSize ?? DEFAULT_EXPIRY_BATCH_SIZE,
    nowFn()
  );
  const attemptsByIntent = await loadActiveAttemptsByIntentMap(
    candidates,
    options.fetchOrderStatus
  );

  let expired = 0;
  let reconciledCaptured = 0;
  let skipped = 0;

  for (const candidate of candidates) {
    try {
      const capturedUpstream = await tryReconcileOverdueIntent(
        candidate,
        attemptsByIntent.get(candidate.id) ?? [],
        options.fetchOrderStatus
      );
      if (capturedUpstream) {
        reconciledCaptured += 1;
        continue;
      }
      const outcome = await expireIntentUnderLockTx(candidate.id, nowFn());
      if (outcome === "expired") expired += 1;
      else skipped += 1;
    } catch (error) {
      console.error(
        `[worker:expiry] Skipping overdue intent ${candidate.id} after error:`,
        error
      );
      skipped += 1;
    }
  }

  return {
    scanned: candidates.length,
    expired,
    reconciledCaptured,
    skipped,
  };
}

/**
 * Starts the periodic stale-intent expiry sweeper with graceful `stop()`.
 *
 * @param options - Sweeper options plus optional `intervalMs` (default 60s)
 * @returns Handle supporting clean shutdown drain
 */
export function startExpiryWorker(
  options: ExpirySweeperOptions & { readonly intervalMs?: number } = {}
): PollingWorkerHandle {
  return startPollingWorker({
    name: "expiry",
    intervalMs: options.intervalMs ?? DEFAULT_EXPIRY_INTERVAL_MS,
    onTick: async (signal) => {
      if (signal.aborted) return;
      await runExpirySweepBatch(options);
    },
  });
}
