import { asc, desc, eq, or } from "drizzle-orm";
import { db } from "./index.ts";
import {
  CURRENCY_CODES,
  DONATION_FREQUENCIES,
  DONATION_VERIFICATION_STATUSES,
  donations,
  ENQUIRY_STATUSES,
  enquiries,
  MEDIA_CATEGORIES,
  MEDIA_TYPES,
  mediaItems,
  SOCIAL_PLATFORMS,
  socialPosts,
  sponsors,
  STAFF_ROLES,
  testimonials,
  users,
  VOUCHER_STATUSES,
  vouchers,
  type CurrencyCode,
  type DonationFrequency,
  type DonationRow,
  type DonationVerificationStatus,
  type EnquiryRow,
  type EnquiryStatus,
  type MediaCategory,
  type MediaItemRow,
  type MediaType,
  type SocialPlatform,
  type SocialPostRow,
  type SponsorRow,
  type StaffRole,
  type TestimonialRow,
  type UserRole,
  type UserRow,
  type VoucherRow,
  type VoucherStatus,
} from "./schema.ts";

export type BoundaryPayload = Record<string, unknown>;

export interface VoucherItem extends Omit<VoucherRow, "amountInr"> {
  amountInr: number;
}

export interface DonationItem extends Omit<DonationRow, "amount"> {
  amount: number;
}

export interface StaffUserSummary {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: string;
  createdAt: Date;
}

function sanitizeError(context: string, error: unknown): Error {
  console.error(`${context}:`, error);
  return new Error("Database operation failed. Please try again later.", {
    cause: error,
  });
}

function clamp(val: unknown, max: number): string {
  return String(val ?? "").trim().slice(0, max);
}

function readString(
  payload: BoundaryPayload,
  key: string,
  max: number,
  fallback = ""
): string {
  const raw = payload[key];
  if (raw === undefined || raw === null || raw === "") {
    return clamp(fallback, max);
  }
  return clamp(raw, max);
}

function readEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T
): T {
  const str = String(value ?? "");
  return (allowed as readonly string[]).includes(str) ? (str as T) : fallback;
}

function readPositiveAmount(value: unknown, min: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return min;
  return Math.max(min, parsed);
}

function readDisplayOrder(payload: BoundaryPayload, fallback = 10): number {
  const raw = payload["order"] ?? payload["displayOrder"];
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function requireRow<T>(row: T | undefined, context: string): T {
  if (row === undefined) {
    throw new Error(`${context}: expected database row to be returned.`);
  }
  return row;
}

function buildVoucherValues(payload: BoundaryPayload) {
  const code = readString(payload, "voucherCode", 40).replace(/[^a-zA-Z0-9_-]/g, "-");
  const amt = readPositiveAmount(payload["amountInr"], 1);
  return {
    voucherCode: code,
    date: readString(payload, "date", 20),
    category: readString(payload, "category", 30),
    particulars: readString(payload, "particulars", 320),
    particularsTa: readString(payload, "particularsTa", 320),
    recipient: readString(payload, "recipient", 140),
    mode: readString(payload, "mode", 60),
    amountInr: amt.toFixed(2),
    status: readEnum<VoucherStatus>(payload["status"], VOUCHER_STATUSES, "Settled"),
  };
}

function buildSponsorValues(payload: BoundaryPayload) {
  return {
    name: readString(payload, "name", 120),
    nameTa: readString(payload, "nameTa", 140),
    sector: readString(payload, "sector", 80),
    note: readString(payload, "note", 200),
    website: readString(payload, "website", 200),
    displayOrder: readDisplayOrder(payload, 10),
  };
}

function buildMediaValues(payload: BoundaryPayload) {
  return {
    title: readString(payload, "title", 140),
    titleTa: readString(payload, "titleTa", 160),
    type: readEnum<MediaType>(payload["type"], MEDIA_TYPES, "photo"),
    category: readEnum<MediaCategory>(payload["category"], MEDIA_CATEGORIES, "education"),
    caption: readString(payload, "caption", 400),
    captionTa: readString(payload, "captionTa", 440),
    location: readString(payload, "location", 100, "Trust Campus"),
    dateLabel: readString(payload, "dateLabel", 40),
    duration: readString(payload, "duration", 20),
    imageUrl: readString(payload, "imageUrl", 600, "preset:hero"),
  };
}

function buildSocialValues(payload: BoundaryPayload) {
  return {
    platform: readEnum<SocialPlatform>(payload["platform"], SOCIAL_PLATFORMS, "Instagram"),
    handle: readString(payload, "handle", 80, "@eethaltrust"),
    excerpt: readString(payload, "excerpt", 500),
    excerptTa: readString(payload, "excerptTa", 550),
    timeLabel: readString(payload, "timeLabel", 40, "Today"),
    metric: readString(payload, "metric", 80),
    postUrl: readString(payload, "postUrl", 400),
    imageUrl: readString(payload, "imageUrl", 600, "preset:hero"),
    displayOrder: readDisplayOrder(payload, 10),
  };
}

function buildTestimonialFields(payload: BoundaryPayload) {
  const name = readString(payload, "name", 120);
  const derivedInitials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "ET";

  return {
    name,
    nameTa: readString(payload, "nameTa", 140),
    initials: readString(payload, "initials", 4, derivedInitials),
    accent: readString(payload, "accent", 20, "#2D5A45"),
    role: readString(payload, "role", 120),
    roleTa: readString(payload, "roleTa", 140),
    location: readString(payload, "location", 100),
    locationTa: readString(payload, "locationTa", 120),
    since: readString(payload, "since", 60, "Supporter"),
    sinceTa: readString(payload, "sinceTa", 80),
    quote: readString(payload, "quote", 600),
    quoteTa: readString(payload, "quoteTa", 650),
    displayOrder: readDisplayOrder(payload, 10),
  };
}

// ── Users (atomic Firebase UID sync) ──
export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName = "",
  forceRole?: UserRole
): Promise<UserRow> {
  try {
    const cleanEmail = clamp(email, 160).toLowerCase();
    const cleanName = clamp(displayName, 120);
    const result = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        displayName: cleanName,
        role: forceRole ?? "user",
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: cleanEmail,
          ...(cleanName ? { displayName: cleanName } : {}),
          ...(forceRole ? { role: forceRole } : {}),
          updatedAt: new Date(),
        },
      })
      .returning();
    return requireRow(result[0], "getOrCreateUser");
  } catch (error) {
    throw sanitizeError("Database user upsert failed", error);
  }
}

export async function isAdminUser(uid: string, email: string): Promise<boolean> {
  try {
    const cleanEmail = clamp(email, 160).toLowerCase();
    const rows = await db
      .select({ role: users.role })
      .from(users)
      .where(or(eq(users.uid, uid), eq(users.email, cleanEmail)));
    return rows.some((r) => r.role === "admin" || r.role === "staff");
  } catch (error) {
    throw sanitizeError("Database admin lookup failed", error);
  }
}

export async function listStaffUsers(): Promise<StaffUserSummary[]> {
  try {
    return await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        displayName: users.displayName,
        role: users.role,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(or(eq(users.role, "admin"), eq(users.role, "staff")))
      .orderBy(asc(users.email));
  } catch (error) {
    throw sanitizeError("Database listStaffUsers failed", error);
  }
}

export async function upsertStaffByEmail(
  email: string,
  displayName: string,
  role: string
): Promise<UserRow> {
  try {
    const cleanEmail = clamp(email, 160).toLowerCase();
    const cleanRole = readEnum<StaffRole>(role, STAFF_ROLES, "staff");
    const emailPrefix = cleanEmail.split("@")[0] ?? "staff";
    const cleanName = clamp(displayName || emailPrefix, 120);

    const [existing] = await db
      .select()
      .from(users)
      .where(eq(users.email, cleanEmail))
      .limit(1);

    if (existing) {
      const [updated] = await db
        .update(users)
        .set({ displayName: cleanName, role: cleanRole, updatedAt: new Date() })
        .where(eq(users.id, existing.id))
        .returning();
      return requireRow(updated, "upsertStaffByEmail:update");
    }

    const [inserted] = await db
      .insert(users)
      .values({
        uid: `pending:${cleanEmail}`,
        email: cleanEmail,
        displayName: cleanName,
        role: cleanRole,
      })
      .returning();
    return requireRow(inserted, "upsertStaffByEmail:insert");
  } catch (error) {
    throw sanitizeError("Database upsertStaffByEmail failed", error);
  }
}

export async function updateStaffRole(
  id: number,
  role: string,
  displayName?: string
): Promise<UserRow | null> {
  try {
    const cleanRole = readEnum<StaffRole>(role, STAFF_ROLES, "staff");
    const [updated] = await db
      .update(users)
      .set({
        role: cleanRole,
        ...(displayName !== undefined ? { displayName: clamp(displayName, 120) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning();
    return updated ?? null;
  } catch (error) {
    throw sanitizeError("Database updateStaffRole failed", error);
  }
}

export async function demoteStaffById(id: number): Promise<UserRow | null> {
  try {
    const [updated] = await db
      .update(users)
      .set({ role: "user", updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return updated ?? null;
  } catch (error) {
    throw sanitizeError("Database demoteStaffById failed", error);
  }
}

// ── Vouchers ──
export async function listVouchers(): Promise<VoucherItem[]> {
  try {
    const rows = await db
      .select()
      .from(vouchers)
      .orderBy(desc(vouchers.date), desc(vouchers.id))
      .limit(150);
    return rows.map((r) => ({ ...r, amountInr: Number(r.amountInr) }));
  } catch (error) {
    throw sanitizeError("Database listVouchers failed", error);
  }
}

export async function insertVoucher(
  payload: BoundaryPayload,
  userId?: number
): Promise<VoucherItem> {
  try {
    const [row] = await db
      .insert(vouchers)
      .values({
        ...buildVoucherValues(payload),
        createdByUserId: userId ?? null,
      })
      .returning();
    const created = requireRow(row, "insertVoucher");
    return { ...created, amountInr: Number(created.amountInr) };
  } catch (error) {
    throw sanitizeError("Database insertVoucher failed", error);
  }
}

export async function editVoucher(
  id: number,
  payload: BoundaryPayload
): Promise<VoucherItem | null> {
  try {
    const [row] = await db
      .update(vouchers)
      .set({
        ...buildVoucherValues(payload),
        updatedAt: new Date(),
      })
      .where(eq(vouchers.id, id))
      .returning();
    return row ? { ...row, amountInr: Number(row.amountInr) } : null;
  } catch (error) {
    throw sanitizeError("Database editVoucher failed", error);
  }
}

export async function deleteVoucher(id: number): Promise<VoucherRow | null> {
  try {
    const [row] = await db.delete(vouchers).where(eq(vouchers.id, id)).returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeError("Database deleteVoucher failed", error);
  }
}

// ── Sponsors ──
export async function listSponsors(): Promise<SponsorRow[]> {
  try {
    return await db
      .select()
      .from(sponsors)
      .orderBy(asc(sponsors.displayOrder), asc(sponsors.id))
      .limit(80);
  } catch (error) {
    throw sanitizeError("Database listSponsors failed", error);
  }
}

export async function insertSponsor(
  payload: BoundaryPayload,
  userId?: number
): Promise<SponsorRow> {
  try {
    const [row] = await db
      .insert(sponsors)
      .values({
        ...buildSponsorValues(payload),
        createdByUserId: userId ?? null,
      })
      .returning();
    return requireRow(row, "insertSponsor");
  } catch (error) {
    throw sanitizeError("Database insertSponsor failed", error);
  }
}

export async function editSponsor(
  id: number,
  payload: BoundaryPayload
): Promise<SponsorRow | null> {
  try {
    const [row] = await db
      .update(sponsors)
      .set({
        ...buildSponsorValues(payload),
        updatedAt: new Date(),
      })
      .where(eq(sponsors.id, id))
      .returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeError("Database editSponsor failed", error);
  }
}

export async function deleteSponsor(id: number): Promise<SponsorRow | null> {
  try {
    const [row] = await db.delete(sponsors).where(eq(sponsors.id, id)).returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeError("Database deleteSponsor failed", error);
  }
}

// ── Media Items ──
export async function listMediaItems(): Promise<MediaItemRow[]> {
  try {
    return await db.select().from(mediaItems).orderBy(desc(mediaItems.id)).limit(100);
  } catch (error) {
    throw sanitizeError("Database listMediaItems failed", error);
  }
}

export async function insertMediaItem(
  payload: BoundaryPayload,
  userId?: number
): Promise<MediaItemRow> {
  try {
    const [row] = await db
      .insert(mediaItems)
      .values({
        ...buildMediaValues(payload),
        createdByUserId: userId ?? null,
      })
      .returning();
    return requireRow(row, "insertMediaItem");
  } catch (error) {
    throw sanitizeError("Database insertMediaItem failed", error);
  }
}

export async function editMediaItem(
  id: number,
  payload: BoundaryPayload
): Promise<MediaItemRow | null> {
  try {
    const [row] = await db
      .update(mediaItems)
      .set({
        ...buildMediaValues(payload),
        updatedAt: new Date(),
      })
      .where(eq(mediaItems.id, id))
      .returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeError("Database editMediaItem failed", error);
  }
}

export async function deleteMediaItem(id: number): Promise<MediaItemRow | null> {
  try {
    const [row] = await db.delete(mediaItems).where(eq(mediaItems.id, id)).returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeError("Database deleteMediaItem failed", error);
  }
}

// ── Social Posts ──
export async function listSocialPosts(): Promise<SocialPostRow[]> {
  try {
    return await db
      .select()
      .from(socialPosts)
      .orderBy(asc(socialPosts.displayOrder), desc(socialPosts.id))
      .limit(60);
  } catch (error) {
    throw sanitizeError("Database listSocialPosts failed", error);
  }
}

export async function insertSocialPost(
  payload: BoundaryPayload,
  userId?: number
): Promise<SocialPostRow> {
  try {
    const key = readString(
      payload,
      "externalKey",
      80,
      `soc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    );
    const [row] = await db
      .insert(socialPosts)
      .values({
        externalKey: key,
        ...buildSocialValues(payload),
        createdByUserId: userId ?? null,
      })
      .returning();
    return requireRow(row, "insertSocialPost");
  } catch (error) {
    throw sanitizeError("Database insertSocialPost failed", error);
  }
}

export async function editSocialPost(
  id: number,
  payload: BoundaryPayload
): Promise<SocialPostRow | null> {
  try {
    const [row] = await db
      .update(socialPosts)
      .set({
        ...buildSocialValues(payload),
        updatedAt: new Date(),
      })
      .where(eq(socialPosts.id, id))
      .returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeError("Database editSocialPost failed", error);
  }
}

export async function deleteSocialPost(id: number): Promise<SocialPostRow | null> {
  try {
    const [row] = await db.delete(socialPosts).where(eq(socialPosts.id, id)).returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeError("Database deleteSocialPost failed", error);
  }
}

// ── Testimonials ──
export async function listTestimonials(): Promise<TestimonialRow[]> {
  try {
    return await db
      .select()
      .from(testimonials)
      .orderBy(asc(testimonials.displayOrder), asc(testimonials.id))
      .limit(40);
  } catch (error) {
    throw sanitizeError("Database listTestimonials failed", error);
  }
}

export async function insertTestimonial(payload: BoundaryPayload): Promise<TestimonialRow> {
  try {
    const key = readString(
      payload,
      "externalKey",
      80,
      `test_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    );
    const [row] = await db
      .insert(testimonials)
      .values({
        externalKey: key,
        ...buildTestimonialFields(payload),
      })
      .returning();
    return requireRow(row, "insertTestimonial");
  } catch (error) {
    throw sanitizeError("Database insertTestimonial failed", error);
  }
}

export async function editTestimonial(
  id: number,
  payload: BoundaryPayload
): Promise<TestimonialRow | null> {
  try {
    const [row] = await db
      .update(testimonials)
      .set({
        ...buildTestimonialFields(payload),
        initials: readString(payload, "initials", 4, "ET"),
        updatedAt: new Date(),
      })
      .where(eq(testimonials.id, id))
      .returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeError("Database editTestimonial failed", error);
  }
}

export async function deleteTestimonial(id: number): Promise<TestimonialRow | null> {
  try {
    const [row] = await db.delete(testimonials).where(eq(testimonials.id, id)).returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeError("Database deleteTestimonial failed", error);
  }
}

// ── Donations ──
export async function insertDonation(
  payload: BoundaryPayload,
  ownerUserId?: number
): Promise<DonationItem> {
  try {
    const amt = readPositiveAmount(payload["amount"], 10);
    const [row] = await db
      .insert(donations)
      .values({
        receiptNo: readString(payload, "receiptNo", 40),
        paymentRef: readString(payload, "paymentRef", 40),
        ownerUserId: ownerUserId ?? null,
        donorName: readString(payload, "donorName", 120),
        email: readString(payload, "email", 160),
        phone: readString(payload, "phone", 32),
        pan: readString(payload, "pan", 12),
        city: readString(payload, "city", 80),
        currency: readEnum<CurrencyCode>(payload["currency"], CURRENCY_CODES, "INR"),
        amount: amt.toFixed(2),
        frequency: readEnum<DonationFrequency>(
          payload["frequency"],
          DONATION_FREQUENCIES,
          "once"
        ),
        fundId: readString(payload, "fundId", 40, "general"),
        fundLabel: readString(payload, "fundLabel", 140),
        modeLabel: readString(payload, "modeLabel", 120),
        verificationStatus: "Pending UTR",
      })
      .returning();
    const created = requireRow(row, "insertDonation");
    return { ...created, amount: Number(created.amount) };
  } catch (error) {
    throw sanitizeError("Database insertDonation failed", error);
  }
}

export async function editDonationVerification(
  id: number,
  status: string
): Promise<DonationItem | null> {
  try {
    const cleanStatus = readEnum<DonationVerificationStatus>(
      status,
      DONATION_VERIFICATION_STATUSES,
      "Pending UTR"
    );
    const [row] = await db
      .update(donations)
      .set({ verificationStatus: cleanStatus })
      .where(eq(donations.id, id))
      .returning();
    return row ? { ...row, amount: Number(row.amount) } : null;
  } catch (error) {
    throw sanitizeError("Database editDonationVerification failed", error);
  }
}

export async function listDonationsForUser(
  ownerUserId: number,
  isAdmin: boolean
): Promise<DonationItem[]> {
  try {
    const rows = isAdmin
      ? await db.select().from(donations).orderBy(desc(donations.createdAt)).limit(100)
      : await db
          .select()
          .from(donations)
          .where(eq(donations.ownerUserId, ownerUserId))
          .orderBy(desc(donations.createdAt))
          .limit(50);
    return rows.map((r) => ({ ...r, amount: Number(r.amount) }));
  } catch (error) {
    throw sanitizeError("Database listDonationsForUser failed", error);
  }
}

// ── Enquiries ──
export async function insertEnquiry(
  payload: BoundaryPayload,
  ownerUserId?: number
): Promise<EnquiryRow> {
  try {
    const [row] = await db
      .insert(enquiries)
      .values({
        ticketId: readString(payload, "ticketId", 30),
        ownerUserId: ownerUserId ?? null,
        name: readString(payload, "name", 120),
        email: readString(payload, "email", 160),
        phone: readString(payload, "phone", 32),
        topic: readString(payload, "topic", 80),
        message: readString(payload, "message", 1500),
        status: "Open",
      })
      .returning();
    return requireRow(row, "insertEnquiry");
  } catch (error) {
    throw sanitizeError("Database insertEnquiry failed", error);
  }
}

export async function listEnquiriesForUser(
  ownerUserId: number,
  isAdmin: boolean
): Promise<EnquiryRow[]> {
  try {
    return isAdmin
      ? await db.select().from(enquiries).orderBy(desc(enquiries.createdAt)).limit(100)
      : await db
          .select()
          .from(enquiries)
          .where(eq(enquiries.ownerUserId, ownerUserId))
          .orderBy(desc(enquiries.createdAt))
          .limit(50);
  } catch (error) {
    throw sanitizeError("Database listEnquiriesForUser failed", error);
  }
}

export async function editEnquiryStatus(
  id: number,
  status: string
): Promise<EnquiryRow | null> {
  try {
    const cleanStatus = readEnum<EnquiryStatus>(status, ENQUIRY_STATUSES, "Open");
    const [row] = await db
      .update(enquiries)
      .set({ status: cleanStatus, updatedAt: new Date() })
      .where(eq(enquiries.id, id))
      .returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeError("Database editEnquiryStatus failed", error);
  }
}
