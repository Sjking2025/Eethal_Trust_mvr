import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { users } from "./coreSchema.ts";
import {
  auditTimestamps,
  checkInList,
  CIRCUIT_STATES,
  CURRENCY_CODES,
  DONATION_FREQUENCIES,
  OUTBOX_AGGREGATE_TYPES,
  OUTBOX_EVENT_TYPES,
  OUTBOX_STATUSES,
  PAYMENT_ATTEMPT_STATUSES,
  PAYMENT_GATEWAYS,
  PAYMENT_INTENT_STATUSES,
  REFUND_STATUSES,
  WEBHOOK_PROCESSING_STATUSES,
} from "./schemaConstants.ts";

/**
 * Logical donor checkout intent enforcing UUID idempotency and single-capture lineage.
 * @nist si-10 "Information input validation"
 */
export const paymentIntents = pgTable(
  "payment_intents",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    intentCode: text("intent_code").notNull().unique(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    requestFingerprint: text("request_fingerprint").notNull(),
    ownerUserId: integer("owner_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    donorName: text("donor_name").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    pan: text("pan").notNull().default(""),
    city: text("city").notNull().default(""),
    currency: text("currency").notNull().default("INR"),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    frequency: text("frequency").notNull().default("once"),
    fundId: text("fund_id").notNull().default("general"),
    fundLabel: text("fund_label").notNull(),
    preferredGateway: text("preferred_gateway").notNull().default("razorpay"),
    activeAttemptNo: integer("active_attempt_no").notNull().default(0),
    status: text("status").notNull().default("created"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true }),
    ...auditTimestamps(),
  },
  (table) => [
    check("ck_payment_intents_currency", checkInList(table.currency, CURRENCY_CODES)),
    check("ck_payment_intents_amount_pos", sql`${table.amount} > 0`),
    check("ck_payment_intents_amount_minor_pos", sql`${table.amountMinor} > 0`),
    check(
      "ck_payment_intents_frequency",
      checkInList(table.frequency, DONATION_FREQUENCIES)
    ),
    check(
      "ck_payment_intents_preferred_gateway",
      checkInList(table.preferredGateway, PAYMENT_GATEWAYS)
    ),
    check(
      "ck_payment_intents_status",
      checkInList(table.status, PAYMENT_INTENT_STATUSES)
    ),
    index("ix_payment_intents_owner_id").on(table.ownerUserId, table.id),
    index("ix_payment_intents_status_expires")
      .on(table.status, table.expiresAt)
      .where(sql`${table.status} in ('created', 'pending', 'failover_required')`),
    index("ix_payment_intents_unclaimed_email")
      .on(sql`lower(${table.email})`)
      .where(sql`${table.ownerUserId} is null`),
  ]
);

/**
 * Per-gateway attempt ledger under one parent intent.
 * Partial unique index `ux_payment_attempts_one_captured_per_intent` guarantees
 * PostgreSQL itself rejects concurrent double-capture across failover gateways.
 */
export const paymentAttempts = pgTable(
  "payment_attempts",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    intentId: bigint("intent_id", { mode: "number" })
      .notNull()
      .references(() => paymentIntents.id, { onDelete: "restrict" }),
    attemptNo: integer("attempt_no").notNull(),
    gateway: text("gateway").notNull(),
    status: text("status").notNull().default("initiated"),
    gatewayOrderId: text("gateway_order_id").notNull().default(""),
    gatewayPaymentId: text("gateway_payment_id").notNull().default(""),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    failureCode: text("failure_code").notNull().default(""),
    failureMessage: text("failure_message").notNull().default(""),
    gatewayMeta: jsonb("gateway_meta")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    capturedAt: timestamp("captured_at", { withTimezone: true }),
    ...auditTimestamps(),
  },
  (table) => [
    check("ck_payment_attempts_no_pos", sql`${table.attemptNo} >= 1`),
    check("ck_payment_attempts_gateway", checkInList(table.gateway, PAYMENT_GATEWAYS)),
    check(
      "ck_payment_attempts_status",
      checkInList(table.status, PAYMENT_ATTEMPT_STATUSES)
    ),
    check("ck_payment_attempts_amount_minor_pos", sql`${table.amountMinor} > 0`),
    check("ck_payment_attempts_currency", checkInList(table.currency, CURRENCY_CODES)),
    uniqueIndex("ux_payment_attempts_intent_attempt_no").on(
      table.intentId,
      table.attemptNo
    ),
    uniqueIndex("ux_payment_attempts_one_captured_per_intent")
      .on(table.intentId)
      .where(sql`${table.status} = 'captured'`),
    uniqueIndex("ux_payment_attempts_gateway_order")
      .on(table.gateway, table.gatewayOrderId)
      .where(sql`${table.gatewayOrderId} <> ''`),
    index("ix_payment_attempts_status_created").on(table.status, table.createdAt),
  ]
);

/**
 * Cryptographically verified gateway webhook log with replay deduplication.
 * @nist au-2 "Audit events"
 */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    gateway: text("gateway").notNull(),
    gatewayEventId: text("gateway_event_id").notNull(),
    eventType: text("event_type").notNull(),
    signatureValid: boolean("signature_valid").notNull(),
    rawPayloadHash: text("raw_payload_hash").notNull(),
    payload: jsonb("payload")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    processingStatus: text("processing_status").notNull().default("pending"),
    relatedIntentId: bigint("related_intent_id", { mode: "number" }).references(
      () => paymentIntents.id,
      { onDelete: "set null" }
    ),
    errorMessage: text("error_message").notNull().default(""),
    receivedAt: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (table) => [
    check("ck_webhook_events_gateway", checkInList(table.gateway, PAYMENT_GATEWAYS)),
    check(
      "ck_webhook_events_status",
      checkInList(table.processingStatus, WEBHOOK_PROCESSING_STATUSES)
    ),
    uniqueIndex("ux_webhook_events_gateway_event").on(
      table.gateway,
      table.gatewayEventId
    ),
    index("ix_webhook_events_related_intent")
      .on(table.relatedIntentId)
      .where(sql`${table.relatedIntentId} is not null`),
    index("ix_webhook_events_unprocessed")
      .on(table.receivedAt)
      .where(sql`${table.processingStatus} = 'pending'`),
  ]
);

/**
 * Idempotent refund ledger used when a late secondary gateway capture occurs.
 */
export const refunds = pgTable(
  "refunds",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    attemptId: bigint("attempt_id", { mode: "number" })
      .notNull()
      .references(() => paymentAttempts.id, { onDelete: "restrict" }),
    intentId: bigint("intent_id", { mode: "number" })
      .notNull()
      .references(() => paymentIntents.id, { onDelete: "restrict" }),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    gateway: text("gateway").notNull(),
    gatewayRefundId: text("gateway_refund_id").notNull().default(""),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    reason: text("reason").notNull().default("duplicate_capture"),
    status: text("status").notNull().default("queued"),
    ...auditTimestamps(),
  },
  (table) => [
    check("ck_refunds_gateway", checkInList(table.gateway, PAYMENT_GATEWAYS)),
    check("ck_refunds_amount_minor_pos", sql`${table.amountMinor} > 0`),
    check("ck_refunds_currency", checkInList(table.currency, CURRENCY_CODES)),
    check("ck_refunds_status", checkInList(table.status, REFUND_STATUSES)),
    index("ix_refunds_attempt_id").on(table.attemptId),
    index("ix_refunds_intent_id").on(table.intentId),
    index("ix_refunds_status_created").on(table.status, table.createdAt),
  ]
);

/**
 * Persistent circuit-breaker health state per gateway (`closed | open | half_open`).
 */
export const gatewayHealth = pgTable(
  "gateway_health",
  {
    gateway: text("gateway").primaryKey(),
    circuitState: text("circuit_state").notNull().default("closed"),
    consecutiveFailures: integer("consecutive_failures").notNull().default(0),
    openedUntil: timestamp("opened_until", { withTimezone: true }),
    lastFailureAt: timestamp("last_failure_at", { withTimezone: true }),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
    lastErrorCode: text("last_error_code").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check("ck_gateway_health_gateway", checkInList(table.gateway, PAYMENT_GATEWAYS)),
    check("ck_gateway_health_state", checkInList(table.circuitState, CIRCUIT_STATES)),
    check("ck_gateway_health_failures_nonneg", sql`${table.consecutiveFailures} >= 0`),
  ]
);

/**
 * Transactional outbox processed with `FOR UPDATE SKIP LOCKED` for Firestore sync & refunds.
 */
export const outboxEvents = pgTable(
  "outbox_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    eventType: text("event_type").notNull(),
    aggregateType: text("aggregate_type").notNull(),
    aggregateId: text("aggregate_id").notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    payload: jsonb("payload")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    status: text("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }).defaultNow().notNull(),
    lastError: text("last_error").notNull().default(""),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    ...auditTimestamps(),
  },
  (table) => [
    check("ck_outbox_events_event_type", checkInList(table.eventType, OUTBOX_EVENT_TYPES)),
    check(
      "ck_outbox_events_aggregate_type",
      checkInList(table.aggregateType, OUTBOX_AGGREGATE_TYPES)
    ),
    check("ck_outbox_events_status", checkInList(table.status, OUTBOX_STATUSES)),
    check("ck_outbox_events_attempts_nonneg", sql`${table.attempts} >= 0`),
    index("ix_outbox_events_pending")
      .on(table.nextRunAt, table.id)
      .where(sql`${table.status} in ('pending', 'processing')`),
  ]
);
