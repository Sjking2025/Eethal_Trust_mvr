import { relations, sql } from "drizzle-orm";
import {
  bigint,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import {
  auditLog,
  enquiries,
  mediaItems,
  socialPosts,
  sponsors,
  testimonials,
  users,
  vouchers,
} from "./coreSchema.ts";
import {
  gatewayHealth,
  outboxEvents,
  paymentAttempts,
  paymentIntents,
  refunds,
  webhookEvents,
} from "./paymentSchema.ts";

export * from "./schemaConstants.ts";
export * from "./coreSchema.ts";
export * from "./paymentSchema.ts";

/**
 * Authoritative 80G tax-receipt ledger. Online donations materialize here
 * strictly after verified payment capture (`payment_intent_id` UNIQUE).
 */
export const donations = pgTable(
  "donations",
  {
    id: serial("id").primaryKey(),
    receiptNo: text("receipt_no").notNull().unique(),
    paymentRef: text("payment_ref").notNull(),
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
    frequency: text("frequency").notNull().default("once"),
    fundId: text("fund_id").notNull().default("general"),
    fundLabel: text("fund_label").notNull(),
    modeLabel: text("mode_label").notNull(),
    verificationStatus: text("verification_status").notNull().default("Pending UTR"),
    paymentIntentId: bigint("payment_intent_id", { mode: "number" }).references(
      () => paymentIntents.id,
      { onDelete: "restrict" }
    ),
    paymentAttemptId: bigint("payment_attempt_id", { mode: "number" }).references(
      () => paymentAttempts.id,
      { onDelete: "restrict" }
    ),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("ix_donations_owner_id_desc").on(table.ownerUserId, table.id),
    index("ix_donations_payment_ref_upper").on(sql`upper(${table.paymentRef})`),
    uniqueIndex("ux_donations_payment_intent_id")
      .on(table.paymentIntentId)
      .where(sql`${table.paymentIntentId} is not null`),
    uniqueIndex("ux_donations_payment_attempt_id")
      .on(table.paymentAttemptId)
      .where(sql`${table.paymentAttemptId} is not null`),
    index("ix_donations_unclaimed_email")
      .on(sql`lower(${table.email})`)
      .where(sql`${table.ownerUserId} is null`),
    index("ix_donations_unclaimed_phone")
      .on(table.phone)
      .where(sql`${table.ownerUserId} is null`),
  ]
);

export const usersRelations = relations(users, ({ many }) => ({
  donations: many(donations),
  paymentIntents: many(paymentIntents),
  enquiries: many(enquiries),
  vouchers: many(vouchers),
  sponsors: many(sponsors),
  mediaItems: many(mediaItems),
  socialPosts: many(socialPosts),
}));

export const paymentIntentsRelations = relations(paymentIntents, ({ one, many }) => ({
  owner: one(users, { fields: [paymentIntents.ownerUserId], references: [users.id] }),
  attempts: many(paymentAttempts),
  refunds: many(refunds),
}));

export const paymentAttemptsRelations = relations(paymentAttempts, ({ one, many }) => ({
  intent: one(paymentIntents, {
    fields: [paymentAttempts.intentId],
    references: [paymentIntents.id],
  }),
  refunds: many(refunds),
}));

export const donationsRelations = relations(donations, ({ one }) => ({
  owner: one(users, { fields: [donations.ownerUserId], references: [users.id] }),
  paymentIntent: one(paymentIntents, {
    fields: [donations.paymentIntentId],
    references: [paymentIntents.id],
  }),
  paymentAttempt: one(paymentAttempts, {
    fields: [donations.paymentAttemptId],
    references: [paymentAttempts.id],
  }),
}));

export const enquiriesRelations = relations(enquiries, ({ one }) => ({
  owner: one(users, { fields: [enquiries.ownerUserId], references: [users.id] }),
}));

export const vouchersRelations = relations(vouchers, ({ one }) => ({
  creator: one(users, { fields: [vouchers.createdByUserId], references: [users.id] }),
}));

export type UserRow = typeof users.$inferSelect;
export type VoucherRow = typeof vouchers.$inferSelect;
export type SponsorRow = typeof sponsors.$inferSelect;
export type MediaItemRow = typeof mediaItems.$inferSelect;
export type SocialPostRow = typeof socialPosts.$inferSelect;
export type TestimonialRow = typeof testimonials.$inferSelect;
export type DonationRow = typeof donations.$inferSelect;
export type EnquiryRow = typeof enquiries.$inferSelect;
export type AuditLogRow = typeof auditLog.$inferSelect;
export type PaymentIntentRow = typeof paymentIntents.$inferSelect;
export type PaymentAttemptRow = typeof paymentAttempts.$inferSelect;
export type WebhookEventRow = typeof webhookEvents.$inferSelect;
export type RefundRow = typeof refunds.$inferSelect;
export type GatewayHealthRow = typeof gatewayHealth.$inferSelect;
export type OutboxEventRow = typeof outboxEvents.$inferSelect;
