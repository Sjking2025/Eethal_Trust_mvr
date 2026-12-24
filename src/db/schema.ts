import { relations, sql } from "drizzle-orm";
import {
  bigserial,
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    uid: text("uid").notNull().unique(), // Firebase Auth UID
    email: text("email").notNull().default(""),
    phone: text("phone").notNull().default(""),
    displayName: text("display_name").notNull().default(""),
    role: text("role").notNull().default("user"), // 'user' | 'staff' | 'admin'
    emailVerified: boolean("email_verified").notNull().default(false),
    authProvider: text("auth_provider").notNull().default("google.com"),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("ix_users_email_lower").on(sql`lower(${table.email})`),
    index("ix_users_phone").on(table.phone),
  ]
);

export const vouchers = pgTable("vouchers", {
  id: serial("id").primaryKey(),
  voucherCode: text("voucher_code").notNull().unique(),
  date: text("date").notNull(), // YYYY-MM-DD
  category: text("category").notNull(), // 'nutrition' | 'education' | 'community' | 'health' | 'operations'
  particulars: text("particulars").notNull(),
  particularsTa: text("particulars_ta").notNull().default(""),
  recipient: text("recipient").notNull(),
  mode: text("mode").notNull(),
  amountInr: numeric("amount_inr", { precision: 12, scale: 2 }).notNull(),
  status: text("status").notNull().default("Settled"), // 'Settled' | 'Audited' | 'In Progress'
  createdByUserId: integer("created_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const sponsors = pgTable("sponsors", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  nameTa: text("name_ta").notNull().default(""),
  sector: text("sector").notNull(),
  note: text("note").notNull(),
  website: text("website").notNull().default(""),
  displayOrder: integer("display_order").notNull().default(10),
  createdByUserId: integer("created_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const mediaItems = pgTable("media_items", {
  id: serial("id").primaryKey(),
  title: text("title").notNull().unique(),
  titleTa: text("title_ta").notNull().default(""),
  type: text("type").notNull().default("photo"), // 'photo' | 'video'
  category: text("category").notNull().default("education"),
  caption: text("caption").notNull().default(""),
  captionTa: text("caption_ta").notNull().default(""),
  location: text("location").notNull().default("Trust Campus"),
  dateLabel: text("date_label").notNull().default(""),
  duration: text("duration").notNull().default(""),
  imageUrl: text("image_url").notNull().default("preset:hero"),
  createdByUserId: integer("created_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const socialPosts = pgTable("social_posts", {
  id: serial("id").primaryKey(),
  externalKey: text("external_key").notNull().unique(),
  platform: text("platform").notNull(), // 'Instagram' | 'YouTube' | 'LinkedIn' | 'Facebook'
  handle: text("handle").notNull().default("@eethaltrust"),
  excerpt: text("excerpt").notNull(),
  excerptTa: text("excerpt_ta").notNull().default(""),
  timeLabel: text("time_label").notNull().default("Today"),
  metric: text("metric").notNull().default(""),
  postUrl: text("post_url").notNull().default(""),
  imageUrl: text("image_url").notNull().default("preset:hero"),
  displayOrder: integer("display_order").notNull().default(10),
  createdByUserId: integer("created_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const testimonials = pgTable("testimonials", {
  id: serial("id").primaryKey(),
  externalKey: text("external_key").notNull().unique(),
  name: text("name").notNull(),
  nameTa: text("name_ta").notNull().default(""),
  initials: text("initials").notNull().default("ET"),
  accent: text("accent").notNull().default("#2D5A45"),
  role: text("role").notNull(),
  roleTa: text("role_ta").notNull().default(""),
  location: text("location").notNull(),
  locationTa: text("location_ta").notNull().default(""),
  since: text("since").notNull(),
  sinceTa: text("since_ta").notNull().default(""),
  quote: text("quote").notNull(),
  quoteTa: text("quote_ta").notNull().default(""),
  displayOrder: integer("display_order").notNull().default(10),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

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
    currency: text("currency").notNull().default("INR"), // 'INR' | 'USD'
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    frequency: text("frequency").notNull().default("once"), // 'once' | 'monthly'
    fundId: text("fund_id").notNull().default("general"),
    fundLabel: text("fund_label").notNull(),
    modeLabel: text("mode_label").notNull(),
    verificationStatus: text("verification_status").notNull().default("Pending UTR"), // 'Pending UTR' | 'Verified' | 'Rejected'
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("ix_donations_owner_id_desc").on(table.ownerUserId, table.id),
    index("ix_donations_payment_ref_upper").on(sql`upper(${table.paymentRef})`),
    index("ix_donations_unclaimed_email")
      .on(sql`lower(${table.email})`)
      .where(sql`${table.ownerUserId} is null`),
    index("ix_donations_unclaimed_phone")
      .on(table.phone)
      .where(sql`${table.ownerUserId} is null`),
  ]
);

export const enquiries = pgTable(
  "enquiries",
  {
    id: serial("id").primaryKey(),
    ticketId: text("ticket_id").notNull().unique(),
    ownerUserId: integer("owner_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull().default(""),
    topic: text("topic").notNull(),
    message: text("message").notNull(),
    status: text("status").notNull().default("Open"), // 'Open' | 'Replied' | 'Closed'
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("ix_enquiries_owner_id_desc").on(table.ownerUserId, table.id),
    index("ix_enquiries_unclaimed_email")
      .on(sql`lower(${table.email})`)
      .where(sql`${table.ownerUserId} is null`),
  ]
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    actorUserId: integer("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    actorUid: text("actor_uid").notNull().default(""),
    action: text("action").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id").notNull().default(""),
    requestId: text("request_id").notNull().default(""),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("ix_audit_log_action_created").on(table.action, table.createdAt),
    index("ix_audit_log_actor_created").on(table.actorUserId, table.createdAt),
  ]
);

export const usersRelations = relations(users, ({ many }) => ({
  donations: many(donations),
  enquiries: many(enquiries),
  vouchers: many(vouchers),
  sponsors: many(sponsors),
  mediaItems: many(mediaItems),
  socialPosts: many(socialPosts),
}));

export const donationsRelations = relations(donations, ({ one }) => ({
  owner: one(users, { fields: [donations.ownerUserId], references: [users.id] }),
}));

export const enquiriesRelations = relations(enquiries, ({ one }) => ({
  owner: one(users, { fields: [enquiries.ownerUserId], references: [users.id] }),
}));

export const vouchersRelations = relations(vouchers, ({ one }) => ({
  creator: one(users, { fields: [vouchers.createdByUserId], references: [users.id] }),
}));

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

export type UserRow = typeof users.$inferSelect;
export type VoucherRow = typeof vouchers.$inferSelect;
export type SponsorRow = typeof sponsors.$inferSelect;
export type MediaItemRow = typeof mediaItems.$inferSelect;
export type SocialPostRow = typeof socialPosts.$inferSelect;
export type TestimonialRow = typeof testimonials.$inferSelect;
export type DonationRow = typeof donations.$inferSelect;
export type EnquiryRow = typeof enquiries.$inferSelect;
export type AuditLogRow = typeof auditLog.$inferSelect;
