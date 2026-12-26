import { sql, type SQL } from "drizzle-orm";
import { timestamp, type AnyPgColumn } from "drizzle-orm/pg-core";

export const STAFF_ROLES = ["staff", "admin"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export type UserRole = "user" | StaffRole;

export const VOUCHER_STATUSES = ["Settled", "Audited", "In Progress"] as const;
export type VoucherStatus = (typeof VOUCHER_STATUSES)[number];

export const MEDIA_TYPES = ["photo", "video"] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];

export const MEDIA_CATEGORIES = ["education", "nutrition", "community"] as const;
export type MediaCategory = (typeof MEDIA_CATEGORIES)[number];

export const SOCIAL_PLATFORMS = ["Instagram", "YouTube", "LinkedIn", "Facebook"] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

export const CURRENCY_CODES = ["INR", "USD"] as const;
export type CurrencyCode = (typeof CURRENCY_CODES)[number];

export const DONATION_FREQUENCIES = ["once", "monthly"] as const;
export type DonationFrequency = (typeof DONATION_FREQUENCIES)[number];

export const DONATION_VERIFICATION_STATUSES = ["Pending UTR", "Verified", "Rejected"] as const;
export type DonationVerificationStatus = (typeof DONATION_VERIFICATION_STATUSES)[number];

export const ENQUIRY_STATUSES = ["Open", "Replied", "Closed"] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export const PAYMENT_GATEWAYS = ["razorpay", "billdesk", "paytm"] as const;
export type PaymentGateway = (typeof PAYMENT_GATEWAYS)[number];

export const PAYMENT_INTENT_STATUSES = [
  "created",
  "pending",
  "failover_required",
  "captured",
  "expired",
  "partially_refunded",
  "refunded",
] as const;
export type PaymentIntentStatus = (typeof PAYMENT_INTENT_STATUSES)[number];

export const PAYMENT_ATTEMPT_STATUSES = [
  "initiated",
  "pending",
  "authorized",
  "captured",
  "failed",
  "cancelled",
  "timed_out",
  "refund_pending",
  "refunded",
] as const;
export type PaymentAttemptStatus = (typeof PAYMENT_ATTEMPT_STATUSES)[number];

export const WEBHOOK_PROCESSING_STATUSES = [
  "pending",
  "processed",
  "ignored",
  "failed",
] as const;
export type WebhookProcessingStatus = (typeof WEBHOOK_PROCESSING_STATUSES)[number];

export const CIRCUIT_STATES = ["closed", "open", "half_open"] as const;
export type CircuitState = (typeof CIRCUIT_STATES)[number];

export const REFUND_STATUSES = ["queued", "processing", "succeeded", "failed"] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

export const OUTBOX_STATUSES = ["pending", "processing", "sent", "dead_letter"] as const;
export type OutboxStatus = (typeof OUTBOX_STATUSES)[number];

export const OUTBOX_EVENT_TYPES = [
  "sync_donation_firestore",
  "execute_gateway_refund",
] as const;
export type OutboxEventType = (typeof OUTBOX_EVENT_TYPES)[number];

export const OUTBOX_AGGREGATE_TYPES = [
  "payment_intent",
  "payment_attempt",
  "donation",
] as const;
export type OutboxAggregateType = (typeof OUTBOX_AGGREGATE_TYPES)[number];

/**
 * Builds a deterministic SQL `IN (...)` predicate from a readonly literal tuple
 * so PostgreSQL CHECK constraints stay DRY and strictly aligned with TypeScript types.
 */
export function checkInList(
  column: AnyPgColumn,
  allowedValues: readonly string[]
): SQL {
  if (allowedValues.length === 0) {
    throw new RangeError("checkInList requires at least one allowed value.");
  }
  const literals = allowedValues.map((v) => `'${v.replace(/'/g, "''")}'`).join(", ");
  return sql`${column} in (${sql.raw(literals)})`;
}

/**
 * Standard UTC-aware audit timestamp columns shared by transactional payment tables.
 */
export function auditTimestamps() {
  return {
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  };
}
