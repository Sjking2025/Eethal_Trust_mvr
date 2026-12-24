import { and, eq, sql } from "drizzle-orm";
import { extractPgErrorCode, NotFoundError, ValidationError } from "../lib/errors.ts";
import {
  formatGatewayModeLabel,
  generateOnlineReceiptNo,
} from "../lib/paymentValidation.ts";
import { sanitizeGatewayMetadata } from "../lib/pii.ts";
import { clamp, requireRow, writeAuditLog } from "./queryHelpers.ts";
import {
  findCapturedDonationForIntent,
  lockIntentOrThrow,
  runPaymentTx,
  type ActorAuditContext,
  type DbTx,
  type SettleAttemptCaptureParams,
  type SettleAttemptCaptureResult,
} from "./paymentTypes.ts";
import {
  donations,
  outboxEvents,
  paymentAttempts,
  paymentIntents,
  refunds,
  type DonationRow,
  type PaymentAttemptRow,
  type PaymentIntentRow,
  type RefundRow,
} from "./schema.ts";

interface DuplicateRefundInput {
  readonly tx: DbTx;
  readonly intent: PaymentIntentRow;
  readonly attempt: PaymentAttemptRow;
  readonly gatewayPaymentId: string;
  readonly cleanMeta: Readonly<Record<string, unknown>>;
  readonly actor: ActorAuditContext;
}

interface CaptureMaterializeInput {
  readonly tx: DbTx;
  readonly intent: PaymentIntentRow;
  readonly capturedAttempt: PaymentAttemptRow;
  readonly gatewayPaymentId: string;
  readonly now: Date;
  readonly actor: ActorAuditContext;
}

async function insertRefundRecordTx(
  tx: DbTx,
  intent: PaymentIntentRow,
  attempt: PaymentAttemptRow
): Promise<RefundRow> {
  const refundIdemKey = `refund:dup:${attempt.id}`;
  await tx
    .insert(refunds)
    .values({
      attemptId: attempt.id,
      intentId: intent.id,
      idempotencyKey: refundIdemKey,
      gateway: attempt.gateway,
      amountMinor: attempt.amountMinor,
      currency: attempt.currency,
      reason: "duplicate_capture",
      status: "queued",
    })
    .onConflictDoNothing({ target: refunds.idempotencyKey });

  const [refundRow] = await tx
    .select()
    .from(refunds)
    .where(eq(refunds.idempotencyKey, refundIdemKey))
    .limit(1);
  return requireRow(refundRow, "insertRefundRecordTx:refund");
}

async function enqueueRefundOutboxAndAuditTx(
  input: DuplicateRefundInput & { readonly refund: RefundRow }
): Promise<void> {
  const { tx, intent, attempt, refund, gatewayPaymentId, actor } = input;
  await tx
    .insert(outboxEvents)
    .values({
      eventType: "execute_gateway_refund",
      aggregateType: "payment_attempt",
      aggregateId: String(attempt.id),
      idempotencyKey: `outbox:refund:${attempt.id}`,
      payload: {
        refundId: refund.id,
        intentId: intent.id,
        attemptId: attempt.id,
        gateway: attempt.gateway,
        gatewayPaymentId,
        amountMinor: attempt.amountMinor,
        currency: attempt.currency,
      },
      status: "pending",
    })
    .onConflictDoNothing({ target: outboxEvents.idempotencyKey });

  await writeAuditLog(
    {
      actorUserId: actor.actorUserId ?? null,
      actorUid: actor.actorUid ?? "",
      action: "payment.duplicate_capture_refund_queued",
      resourceType: "payment_attempt",
      resourceId: String(attempt.id),
      requestId: actor.requestId ?? "",
      metadata: {
        intentId: intent.id,
        gateway: attempt.gateway,
        refundId: refund.id,
        amountMinor: attempt.amountMinor,
      },
    },
    tx
  );
}

async function queueDuplicateCaptureRefundTx(
  input: DuplicateRefundInput
): Promise<SettleAttemptCaptureResult> {
  const { tx, intent, attempt, gatewayPaymentId, cleanMeta } = input;
  const now = new Date();
  const [updatedAttemptRow] = await tx
    .update(paymentAttempts)
    .set({
      status: "refund_pending",
      gatewayPaymentId,
      gatewayMeta: { ...cleanMeta },
      capturedAt: attempt.capturedAt ?? now,
      updatedAt: now,
    })
    .where(eq(paymentAttempts.id, attempt.id))
    .returning();
  const updatedAttempt = requireRow(updatedAttemptRow, "queueDuplicateCaptureRefundTx");
  const refund = await insertRefundRecordTx(tx, intent, attempt);
  await enqueueRefundOutboxAndAuditTx({ ...input, refund });
  const donation = await findCapturedDonationForIntent(tx, intent.id);
  return {
    outcome: "duplicate_capture_refund_queued",
    intent,
    attempt: updatedAttempt,
    donation,
    refund,
  };
}

async function insertVerifiedDonationTx(
  input: Pick<
    CaptureMaterializeInput,
    "tx" | "intent" | "capturedAttempt" | "gatewayPaymentId"
  >
): Promise<DonationRow> {
  const { tx, intent, capturedAttempt, gatewayPaymentId } = input;
  const [donationRow] = await tx
    .insert(donations)
    .values({
      receiptNo: generateOnlineReceiptNo(),
      paymentRef: gatewayPaymentId,
      ownerUserId: intent.ownerUserId,
      donorName: intent.donorName,
      email: intent.email,
      phone: intent.phone,
      pan: intent.pan,
      city: intent.city,
      currency: intent.currency,
      amount: intent.amount,
      frequency: intent.frequency,
      fundId: intent.fundId,
      fundLabel: intent.fundLabel,
      modeLabel: formatGatewayModeLabel(capturedAttempt.gateway),
      verificationStatus: "Verified",
      paymentIntentId: intent.id,
      paymentAttemptId: capturedAttempt.id,
    })
    .onConflictDoNothing({
      target: donations.paymentIntentId,
      where: sql`${donations.paymentIntentId} is not null`,
    })
    .returning();
  return donationRow ?? findCapturedDonationForIntent(tx, intent.id);
}

async function enqueueSettlementOutboxAndAuditTx(
  input: Omit<CaptureMaterializeInput, "gatewayPaymentId" | "now"> & {
    readonly donation: DonationRow;
  }
): Promise<void> {
  const { tx, intent, capturedAttempt, donation, actor } = input;
  await tx
    .insert(outboxEvents)
    .values({
      eventType: "sync_donation_firestore",
      aggregateType: "donation",
      aggregateId: String(donation.id),
      idempotencyKey: `outbox:firestore:${donation.id}`,
      payload: {
        donationId: donation.id,
        receiptNo: donation.receiptNo,
        intentId: intent.id,
        attemptId: capturedAttempt.id,
      },
      status: "pending",
    })
    .onConflictDoNothing({ target: outboxEvents.idempotencyKey });

  await writeAuditLog(
    {
      actorUserId: actor.actorUserId ?? intent.ownerUserId,
      actorUid: actor.actorUid ?? "",
      action: "payment.captured",
      resourceType: "donation",
      resourceId: String(donation.id),
      requestId: actor.requestId ?? "",
      metadata: {
        intentId: intent.id,
        attemptId: capturedAttempt.id,
        gateway: capturedAttempt.gateway,
        receiptNo: donation.receiptNo,
        amountMinor: capturedAttempt.amountMinor,
      },
    },
    tx
  );
}

async function materializeOnlineCaptureTx(
  input: CaptureMaterializeInput
): Promise<SettleAttemptCaptureResult> {
  const { tx, intent, capturedAttempt, gatewayPaymentId, now, actor } = input;
  const [updatedIntentRow] = await tx
    .update(paymentIntents)
    .set({ status: "captured", capturedAt: now, updatedAt: now })
    .where(eq(paymentIntents.id, intent.id))
    .returning();
  const updatedIntent = requireRow(updatedIntentRow, "materializeOnlineCaptureTx");
  const donation = await insertVerifiedDonationTx({
    tx,
    intent,
    capturedAttempt,
    gatewayPaymentId,
  });
  await enqueueSettlementOutboxAndAuditTx({ tx, intent, capturedAttempt, donation, actor });
  return {
    outcome: "captured",
    intent: updatedIntent,
    attempt: capturedAttempt,
    donation,
    refund: null,
  };
}

async function tryCaptureAttemptWithSavepointTx(
  tx: DbTx,
  attemptId: number,
  cleanPaymentId: string,
  cleanMeta: Readonly<Record<string, unknown>>,
  now: Date
): Promise<PaymentAttemptRow | null> {
  await tx.execute(sql`SAVEPOINT sp_attempt_capture`);
  try {
    const [updated] = await tx
      .update(paymentAttempts)
      .set({
        status: "captured",
        gatewayPaymentId: cleanPaymentId,
        gatewayMeta: { ...cleanMeta },
        capturedAt: now,
        updatedAt: now,
      })
      .where(eq(paymentAttempts.id, attemptId))
      .returning();
    await tx.execute(sql`RELEASE SAVEPOINT sp_attempt_capture`);
    return requireRow(updated, "tryCaptureAttemptWithSavepointTx");
  } catch (err) {
    if (extractPgErrorCode(err) === "23505") {
      await tx.execute(sql`ROLLBACK TO SAVEPOINT sp_attempt_capture`);
      await tx.execute(sql`RELEASE SAVEPOINT sp_attempt_capture`);
      return null;
    }
    throw err;
  }
}

async function resolveSettledReplayTx(
  tx: DbTx,
  intent: PaymentIntentRow,
  attemptRow: PaymentAttemptRow
): Promise<SettleAttemptCaptureResult | null> {
  if (attemptRow.status === "captured") {
    const donation = await findCapturedDonationForIntent(tx, intent.id);
    return {
      outcome: "already_captured_same_attempt",
      intent,
      attempt: attemptRow,
      donation,
      refund: null,
    };
  }
  if (attemptRow.status === "refund_pending" || attemptRow.status === "refunded") {
    const donation = await findCapturedDonationForIntent(tx, intent.id);
    const [refundRow] = await tx
      .select()
      .from(refunds)
      .where(eq(refunds.attemptId, attemptRow.id))
      .limit(1);
    return {
      outcome: "duplicate_capture_refund_queued",
      intent,
      attempt: attemptRow,
      donation,
      refund: requireRow(refundRow, "resolveSettledReplayTx:refund"),
    };
  }
  return null;
}

async function loadSettlementTargetTx(
  tx: DbTx,
  params: SettleAttemptCaptureParams
): Promise<{ intent: PaymentIntentRow; attemptRow: PaymentAttemptRow }> {
  const intent = await lockIntentOrThrow(tx, params.intentId);
  const [attemptRow] = await tx
    .select()
    .from(paymentAttempts)
    .where(
      and(eq(paymentAttempts.id, params.attemptId), eq(paymentAttempts.intentId, intent.id))
    )
    .limit(1);
  if (!attemptRow) {
    throw new NotFoundError("PaymentAttempt", params.attemptId);
  }
  if (
    params.capturedAmountMinor !== undefined &&
    params.capturedAmountMinor !== attemptRow.amountMinor
  ) {
    throw new ValidationError("Captured gateway amount does not match payment intent amount.");
  }
  return { intent, attemptRow };
}

async function executeCaptureOrRefundTx(
  input: DuplicateRefundInput
): Promise<SettleAttemptCaptureResult> {
  const { tx, intent, attempt, gatewayPaymentId, cleanMeta, actor } = input;
  const [existingCaptured] = await tx
    .select({ id: paymentAttempts.id })
    .from(paymentAttempts)
    .where(
      and(eq(paymentAttempts.intentId, intent.id), eq(paymentAttempts.status, "captured"))
    )
    .limit(1);
  if (intent.status === "captured" || existingCaptured) {
    return queueDuplicateCaptureRefundTx(input);
  }

  const now = new Date();
  const capturedAttempt = await tryCaptureAttemptWithSavepointTx(
    tx,
    attempt.id,
    gatewayPaymentId,
    cleanMeta,
    now
  );
  if (!capturedAttempt) {
    return queueDuplicateCaptureRefundTx(input);
  }
  return materializeOnlineCaptureTx({ tx, intent, capturedAttempt, gatewayPaymentId, now, actor });
}

/**
 * Settles a captured payment attempt atomically under row lock on `payment_intents`.
 * Converts concurrent secondary captures (`23505` or `captured` sibling) into an
 * idempotent queued auto-refund without creating a duplicate 80G donation receipt.
 *
 * @param params - Attempt settlement inputs including `gatewayPaymentId` and optional amount check
 * @returns Discriminated settlement union (`captured`, replay, or `duplicate_capture_refund_queued`)
 * @throws {ValidationError | NotFoundError | AppError}
 * @nist si-10 "Information input validation"
 * @nist au-2 "Audit events"
 */
export async function settleAttemptCaptureTx(
  params: SettleAttemptCaptureParams
): Promise<SettleAttemptCaptureResult> {
  const cleanPaymentId = clamp(params.gatewayPaymentId, 128);
  if (!cleanPaymentId) {
    throw new ValidationError("gatewayPaymentId is required for settlement.");
  }
  const cleanMeta = sanitizeGatewayMetadata(params.gatewayMeta ?? {});
  const actor = params.actor ?? {};

  return runPaymentTx("Database settleAttemptCaptureTx failed", async (tx) => {
    const { intent, attemptRow } = await loadSettlementTargetTx(tx, params);
    const replay = await resolveSettledReplayTx(tx, intent, attemptRow);
    if (replay) return replay;

    return executeCaptureOrRefundTx({
      tx,
      intent,
      attempt: attemptRow,
      gatewayPaymentId: cleanPaymentId,
      cleanMeta,
      actor,
    });
  });
}
