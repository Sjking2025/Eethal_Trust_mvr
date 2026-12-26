import { eq } from "drizzle-orm";
import { AppError, NotFoundError, withRetry } from "../lib/errors.ts";
import { db } from "./index.ts";
import { requireRow, sanitizeError } from "./queryHelpers.ts";
import {
  donations,
  paymentIntents,
  type DonationRow,
  type PaymentAttemptRow,
  type PaymentGateway,
  type PaymentIntentRow,
  type RefundRow,
  type WebhookEventRow,
} from "./schema.ts";

export type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export const TERMINAL_INTENT_STATUSES = new Set([
  "captured",
  "partially_refunded",
  "refunded",
]);

export interface ActorAuditContext {
  readonly actorUserId?: number | null;
  readonly actorUid?: string;
  readonly requestId?: string;
}

export interface CreatePaymentIntentResult {
  readonly intent: PaymentIntentRow;
  readonly latestAttempt: PaymentAttemptRow | null;
  readonly donation: DonationRow | null;
  readonly isReplay: boolean;
}

export interface PreparePaymentAttemptParams {
  readonly intentId: number;
  readonly gateway: PaymentGateway;
  readonly markPriorStatus?: "failed" | "cancelled" | "timed_out";
  readonly priorFailureCode?: string;
  readonly priorFailureMessage?: string;
  readonly actor?: ActorAuditContext;
}

export interface PreparePaymentAttemptResult {
  readonly intent: PaymentIntentRow;
  readonly attempt: PaymentAttemptRow;
}

export interface SettleAttemptCaptureParams {
  readonly intentId: number;
  readonly attemptId: number;
  readonly gatewayPaymentId: string;
  readonly capturedAmountMinor?: number;
  readonly gatewayMeta?: Readonly<Record<string, unknown>>;
  readonly actor?: ActorAuditContext;
}

export type SettleCaptureOutcome =
  | "captured"
  | "already_captured_same_attempt"
  | "duplicate_capture_refund_queued";

export type SettleAttemptCaptureResult =
  | {
      readonly outcome: "captured" | "already_captured_same_attempt";
      readonly intent: PaymentIntentRow;
      readonly attempt: PaymentAttemptRow;
      readonly donation: DonationRow;
      readonly refund: null;
    }
  | {
      readonly outcome: "duplicate_capture_refund_queued";
      readonly intent: PaymentIntentRow;
      readonly attempt: PaymentAttemptRow;
      readonly donation: DonationRow;
      readonly refund: RefundRow;
    };

export interface RecordWebhookEventParams {
  readonly gateway: PaymentGateway;
  readonly gatewayEventId: string;
  readonly eventType: string;
  readonly signatureValid: boolean;
  readonly rawBody: string | Buffer;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly relatedIntentId?: number | null;
  readonly requestId?: string;
}

export type RecordWebhookEventResult =
  | { readonly isDuplicate: false; readonly event: WebhookEventRow }
  | { readonly isDuplicate: true; readonly event: WebhookEventRow };

/**
 * Executes a transactional ledger operation with transient-only retries,
 * preserving all domain `AppError` instances and sanitizing raw DB failures.
 *
 * @param context - Operation name for server diagnostics
 * @param work - ACID transaction body
 * @returns Transaction result
 * @throws {AppError} Domain or translated database error
 */
export async function runPaymentTx<T>(
  context: string,
  work: (tx: DbTx) => Promise<T>
): Promise<T> {
  try {
    return await withRetry(() => db.transaction(work));
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw sanitizeError(context, error);
  }
}

/**
 * Acquires a row-level `FOR UPDATE` lock on `payment_intents`.
 * All multi-table payment transactions lock `payment_intents` first to prevent deadlocks.
 *
 * @param tx - Active Drizzle transaction
 * @param intentId - Target payment intent ID
 * @returns Locked `PaymentIntentRow`
 * @throws {NotFoundError} When the parent intent does not exist
 */
export async function lockIntentOrThrow(
  tx: DbTx,
  intentId: number
): Promise<PaymentIntentRow> {
  const [intent] = await tx
    .select()
    .from(paymentIntents)
    .where(eq(paymentIntents.id, intentId))
    .for("update");
  if (!intent) {
    throw new NotFoundError("PaymentIntent", intentId);
  }
  return intent;
}

/**
 * Fetches the authoritative settled donation row linked to a payment intent.
 *
 * @param tx - Active Drizzle transaction
 * @param intentId - Captured payment intent ID
 * @returns Linked `DonationRow`
 */
export async function findCapturedDonationForIntent(
  tx: DbTx,
  intentId: number
): Promise<DonationRow> {
  const [donation] = await tx
    .select()
    .from(donations)
    .where(eq(donations.paymentIntentId, intentId))
    .limit(1);
  return requireRow(donation, "findCapturedDonationForIntent");
}
