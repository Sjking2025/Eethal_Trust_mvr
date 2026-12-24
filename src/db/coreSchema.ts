import { sql } from "drizzle-orm";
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

/**
 * Immutable security and financial audit trail.
 * @nist au-2 "Audit events"
 * @nist au-3 "Content of audit records"
 */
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
