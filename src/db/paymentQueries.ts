import { and, desc, eq, sql } from "drizzle-orm";
import { ConflictError, NotFoundError, ValidationError } from "../lib/errors.ts";
import {
  computeIntentFingerprint,
  generateIntentCode,
  parseOnlineIntentInput,
  toMinorUnits,
  type OnlineIntentCreateInput,
} from "../lib/paymentValidation.ts";
import { redactSensitiveText, sanitizeGatewayMetadata } from "../lib/pii.ts";
import { db } from "./index.ts";
import { clamp, requireRow, writeAuditLog } from "./queryHelpers.ts";
import {
  lockIntentOrThrow,
  runPaymentTx,
  TERMINAL_INTENT_STATUSES,
  type ActorAuditContext,
  type CreatePaymentIntentResult,
  type DbTx,
  type PreparePaymentAttemptParams,
  type PreparePaymentAttemptResult,
} from "./paymentTypes.ts";
import {
  donations,
  paymentAttempts,
  paymentIntents,
  type PaymentAttemptRow,
  type PaymentGateway,
  type PaymentIntentRow,
} from "./schema.ts";

export * from "./paymentTypes.ts";
export { settleAttemptCaptureTx } from "./paymentSettlementTx.ts";
export { markWebhookProcessedTx, recordWebhookEventTx } from "./paymentWebhooksTx.ts";

const INTENT_TTL_MS = 30 * 60 * 1000;
const ACTIVE_ATTEMPT_STATUSES = new Set(["initiated", "pending", "authorized"]);

function buildIntentInsertValues(
  parsed: OnlineIntentCreateInput,
  amountMinor: number,
  requestFingerprint: string,
  ownerUserId: number | null | undefined
) {
  return {
    intentCode: generateIntentCode(),
    idempotencyKey: parsed.idempotencyKey,
    requestFingerprint,
    ownerUserId: ownerUserId ?? null,
    donorName: parsed.donorName,
    email: parsed.email.toLowerCase(),
    phone: parsed.phone,
    pan: parsed.currency === "INR" ? parsed.pan.toUpperCase() : "",
    city: parsed.city,
    currency: parsed.currency,
    amount: parsed.amount.toFixed(2),
    amountMinor,
    frequency: parsed.frequency,
    fundId: parsed.fundId,
    fundLabel: parsed.fundLabel,
    preferredGateway: parsed.preferredGateway,
    status: "created" as const,
    expiresAt: new Date(Date.now() + INTENT_TTL_MS),
  };
}

async function insertIntentRowTx(
  tx: DbTx,
  values: ReturnType<typeof buildIntentInsertValues>,
  actor: ActorAuditContext
): Promise<PaymentIntentRow | null> {
  const [inserted] = await tx
    .insert(paymentIntents)
    .values(values)
    .onConflictDoNothing({ target: paymentIntents.idempotencyKey })
    .returning();
  if (!inserted) return null;

  await writeAuditLog(
    {
      actorUserId: values.ownerUserId ?? actor.actorUserId ?? null,
      actorUid: actor.actorUid ?? "",
      action: "payment.intent_created",
      resourceType: "payment_intent",
      resourceId: String(inserted.id),
      requestId: actor.requestId ?? "",
      metadata: {
        intentCode: inserted.intentCode,
        gateway: inserted.preferredGateway,
        currency: inserted.currency,
        amountMinor: inserted.amountMinor,
      },
    },
    tx
  );
  return inserted;
}

async function resolveReplayIntentTx(
  tx: DbTx,
  idempotencyKey: string,
  requestFingerprint: string,
  ownerUserId?: number | null
): Promise<CreatePaymentIntentResult> {
  const [existingRow] = await tx
    .select()
    .from(paymentIntents)
    .where(eq(paymentIntents.idempotencyKey, idempotencyKey))
    .limit(1);
  const existing = requireRow(existingRow, "createPaymentIntentTx:replay");

  if (existing.requestFingerprint !== requestFingerprint) {
    throw new ConflictError(
      "Idempotency-Key was already used with different payment details.",
      "IDEMPOTENCY_CONFLICT"
    );
  }
  if (ownerUserId != null && existing.ownerUserId !== null && existing.ownerUserId !== ownerUserId) {
    throw new ConflictError("Idempotency-Key is bound to another account.", "IDEMPOTENCY_CONFLICT");
  }

  const [latestAttempt] = await tx
    .select()
    .from(paymentAttempts)
    .where(eq(paymentAttempts.intentId, existing.id))
    .orderBy(desc(paymentAttempts.attemptNo))
    .limit(1);
  const [donation] = await tx
    .select()
    .from(donations)
    .where(eq(donations.paymentIntentId, existing.id))
    .limit(1);

  return {
    intent: existing,
    latestAttempt: latestAttempt ?? null,
    donation: donation ?? null,
    isReplay: true,
  };
}

/**
 * Atomically creates or replays a logical payment intent by UUID `idempotency_key`.
 * Never inserts a `donations` row prior to verified capture.
 *
 * @param payload - Untrusted checkout request fields
 * @param ownerUserId - Optional verified PostgreSQL donor user ID
 * @param actor - Request audit correlation metadata
 * @returns Created or replayed `payment_intents` record and settlement state
 * @throws {ValidationError | ConflictError | AppError}
 * @nist si-10 "Information input validation"
 * @nist au-2 "Audit events"
 */
export async function createPaymentIntentTx(
  payload: Readonly<Record<string, unknown>>,
  ownerUserId?: number | null,
  actor: ActorAuditContext = {}
): Promise<CreatePaymentIntentResult> {
  const parsed = parseOnlineIntentInput(payload);
  const amountMinor = toMinorUnits(parsed.amount, parsed.currency);
  const requestFingerprint = computeIntentFingerprint(parsed, amountMinor);
  const values = buildIntentInsertValues(parsed, amountMinor, requestFingerprint, ownerUserId);

  return runPaymentTx("Database createPaymentIntentTx failed", async (tx) => {
    const inserted = await insertIntentRowTx(tx, values, actor);
    if (inserted) {
      return { intent: inserted, latestAttempt: null, donation: null, isReplay: false };
    }
    return resolveReplayIntentTx(tx, parsed.idempotencyKey, requestFingerprint, ownerUserId);
  });
}

function assertIntentOpenForAttempt(
  intent: PaymentIntentRow,
  attempts: readonly PaymentAttemptRow[],
  gateway: PaymentGateway,
  now: Date
): void {
  if (TERMINAL_INTENT_STATUSES.has(intent.status) || attempts.some((a) => a.status === "captured")) {
    throw new ConflictError("Payment intent has already been captured.", "INTENT_ALREADY_CAPTURED");
  }
  if (intent.status === "expired" || intent.expiresAt.getTime() <= now.getTime()) {
    throw new ConflictError(
      "Payment session has expired. Please initiate a new checkout.",
      "INTENT_EXPIRED"
    );
  }
  if (intent.currency === "USD" && gateway !== "razorpay") {
    throw new ValidationError("USD contributions are supported only via Razorpay.");
  }
}

async function closePriorActiveAttemptTx(
  tx: DbTx,
  activeAttempt: PaymentAttemptRow,
  params: PreparePaymentAttemptParams,
  now: Date
): Promise<void> {
  if (!params.markPriorStatus) {
    throw new ConflictError(
      "An active gateway attempt is already in progress for this intent.",
      "ACTIVE_ATTEMPT_EXISTS"
    );
  }
  await tx
    .update(paymentAttempts)
    .set({
      status: params.markPriorStatus,
      failureCode: clamp(params.priorFailureCode ?? "", 80),
      failureMessage: clamp(redactSensitiveText(params.priorFailureMessage ?? ""), 240),
      updatedAt: now,
    })
    .where(eq(paymentAttempts.id, activeAttempt.id));
}

async function insertNextAttemptTx(
  tx: DbTx,
  intent: PaymentIntentRow,
  gateway: PaymentGateway,
  now: Date,
  actor: ActorAuditContext
): Promise<PreparePaymentAttemptResult> {
  const nextAttemptNo = intent.activeAttemptNo + 1;
  const [attemptRow] = await tx
    .insert(paymentAttempts)
    .values({
      intentId: intent.id,
      attemptNo: nextAttemptNo,
      gateway,
      status: "initiated",
      amountMinor: intent.amountMinor,
      currency: intent.currency,
    })
    .returning();
  const attempt = requireRow(attemptRow, "insertNextAttemptTx:attempt");

  const [intentRow] = await tx
    .update(paymentIntents)
    .set({ activeAttemptNo: nextAttemptNo, status: "pending", updatedAt: now })
    .where(eq(paymentIntents.id, intent.id))
    .returning();
  const updatedIntent = requireRow(intentRow, "insertNextAttemptTx:intent");

  await writeAuditLog(
    {
      actorUserId: actor.actorUserId ?? intent.ownerUserId,
      actorUid: actor.actorUid ?? "",
      action: "payment.attempt_prepared",
      resourceType: "payment_attempt",
      resourceId: String(attempt.id),
      requestId: actor.requestId ?? "",
      metadata: { intentId: intent.id, attemptNo: nextAttemptNo, gateway },
    },
    tx
  );
  return { intent: updatedIntent, attempt };
}

/**
 * Locks the parent `payment_intents` row (`FOR UPDATE`), blocks failover if any attempt
 * is captured or expired, and allocates the next `attempt_no` cleanly inside ACID TX.
 *
 * @param params - Attempt preparation / failover transition options
 * @returns Locked/updated intent and active attempt row
 * @throws {NotFoundError | ConflictError | ValidationError | AppError}
 */
export async function preparePaymentAttemptTx(
  params: PreparePaymentAttemptParams
): Promise<PreparePaymentAttemptResult> {
  const actor = params.actor ?? {};
  try {
    return await runPaymentTx("Database preparePaymentAttemptTx failed", async (tx) => {
      const intent = await lockIntentOrThrow(tx, params.intentId);
      const attempts = await tx
        .select()
        .from(paymentAttempts)
        .where(eq(paymentAttempts.intentId, intent.id))
        .orderBy(desc(paymentAttempts.attemptNo));

      const now = new Date();
      assertIntentOpenForAttempt(intent, attempts, params.gateway, now);

      const activeAttempt = attempts.find((a) => ACTIVE_ATTEMPT_STATUSES.has(a.status));
      if (activeAttempt && !params.markPriorStatus && activeAttempt.gateway === params.gateway) {
        return { intent, attempt: activeAttempt };
      }
      if (activeAttempt) {
        await closePriorActiveAttemptTx(tx, activeAttempt, params, now);
      }
      return insertNextAttemptTx(tx, intent, params.gateway, now, actor);
    });
  } catch (error) {
    if (error instanceof ConflictError && error.code === "INTENT_EXPIRED") {
      // Persist expired status outside the rolled-back transaction while never overwriting captures.
      await db
        .update(paymentIntents)
        .set({ status: "expired", updatedAt: new Date() })
        .where(
          and(
            eq(paymentIntents.id, params.intentId),
            sql`${paymentIntents.status} not in ('captured', 'partially_refunded', 'refunded')`
          )
        );
    }
    throw error;
  }
}

/**
 * Attaches the external gateway order ID and redacted metadata to an initiated attempt.
 *
 * @param params - Intent ID, attempt ID, gateway order ID, and sanitized metadata
 * @returns Updated `PaymentAttemptRow`
 * @throws {ValidationError | ConflictError | NotFoundError | AppError}
 */
export async function updateAttemptOrderTx(params: {
  readonly intentId: number;
  readonly attemptId: number;
  readonly gatewayOrderId: string;
  readonly gatewayMeta?: Readonly<Record<string, unknown>>;
}): Promise<PaymentAttemptRow> {
  const cleanOrderId = clamp(params.gatewayOrderId, 128);
  if (!cleanOrderId) {
    throw new ValidationError("gatewayOrderId is required.");
  }
  const cleanMeta = sanitizeGatewayMetadata(params.gatewayMeta ?? {});

  return runPaymentTx("Database updateAttemptOrderTx failed", async (tx) => {
    const intent = await lockIntentOrThrow(tx, params.intentId);
    if (TERMINAL_INTENT_STATUSES.has(intent.status)) {
      throw new ConflictError("Payment intent is already settled.", "INTENT_ALREADY_CAPTURED");
    }

    const now = new Date();
    const [attemptRow] = await tx
      .update(paymentAttempts)
      .set({ gatewayOrderId: cleanOrderId, status: "pending", gatewayMeta: cleanMeta, updatedAt: now })
      .where(and(eq(paymentAttempts.id, params.attemptId), eq(paymentAttempts.intentId, params.intentId)))
      .returning();
    if (!attemptRow) {
      throw new NotFoundError("PaymentAttempt", params.attemptId);
    }

    await tx
      .update(paymentIntents)
      .set({ status: "pending", updatedAt: now })
      .where(eq(paymentIntents.id, params.intentId));

    return attemptRow;
  });
}

async function writeAttemptFailedAuditTx(
  tx: DbTx,
  intent: PaymentIntentRow,
  attempt: PaymentAttemptRow,
  status: string,
  actor: ActorAuditContext
): Promise<void> {
  await writeAuditLog(
    {
      actorUserId: actor.actorUserId ?? intent.ownerUserId,
      actorUid: actor.actorUid ?? "",
      action: "payment.attempt_failed",
      resourceType: "payment_attempt",
      resourceId: String(attempt.id),
      requestId: actor.requestId ?? "",
      metadata: {
        intentId: intent.id,
        gateway: attempt.gateway,
        status,
        failureCode: attempt.failureCode,
      },
    },
    tx
  );
}

/**
 * Marks a non-captured payment attempt as failed/cancelled/timed out and flags
 * the parent intent for 2-option gateway failover without overwriting captured records.
 *
 * @param params - Failure status, sanitized error details, and audit metadata
 * @returns Updated `PaymentAttemptRow`
 * @throws {ConflictError | NotFoundError | AppError}
 */
export async function markAttemptFailedTx(params: {
  readonly intentId: number;
  readonly attemptId: number;
  readonly status: "failed" | "cancelled" | "timed_out";
  readonly failureCode: string;
  readonly failureMessage: string;
  readonly actor?: ActorAuditContext;
}): Promise<PaymentAttemptRow> {
  const actor = params.actor ?? {};
  return runPaymentTx("Database markAttemptFailedTx failed", async (tx) => {
    const intent = await lockIntentOrThrow(tx, params.intentId);
    if (TERMINAL_INTENT_STATUSES.has(intent.status)) {
      throw new ConflictError("Cannot mark a captured payment as failed.", "INTENT_ALREADY_CAPTURED");
    }

    const now = new Date();
    const [attemptRow] = await tx
      .update(paymentAttempts)
      .set({
        status: params.status,
        failureCode: clamp(params.failureCode, 80),
        failureMessage: clamp(redactSensitiveText(params.failureMessage), 240),
        updatedAt: now,
      })
      .where(
        and(
          eq(paymentAttempts.id, params.attemptId),
          eq(paymentAttempts.intentId, params.intentId),
          sql`${paymentAttempts.status} <> 'captured'`
        )
      )
      .returning();
    if (!attemptRow) {
      throw new NotFoundError("PaymentAttempt", params.attemptId);
    }

    if (intent.status !== "expired") {
      await tx
        .update(paymentIntents)
        .set({ status: "failover_required", updatedAt: now })
        .where(eq(paymentIntents.id, intent.id));
    }
    await writeAttemptFailedAuditTx(tx, intent, attemptRow, params.status, actor);
    return attemptRow;
  });
}
