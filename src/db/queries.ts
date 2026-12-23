import { asc, desc, eq, or } from "drizzle-orm";
import { db } from "./index.ts";
import {
  donations,
  enquiries,
  mediaItems,
  socialPosts,
  sponsors,
  testimonials,
  users,
  vouchers,
} from "./schema.ts";

function sanitizeError(context: string, error: unknown): Error {
  console.error(`${context}:`, error);
  return new Error("Database operation failed. Please try again later.", {
    cause: error,
  });
}

function clamp(val: unknown, max: number): string {
  return String(val ?? "").trim().slice(0, max);
}

// ── Users (atomic Firebase UID sync) ──
export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName = "",
  forceRole?: string
) {
  try {
    const cleanEmail = clamp(email, 160).toLowerCase();
    const cleanName = clamp(displayName, 120);
    const result = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        displayName: cleanName,
        role: forceRole || "user",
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
    return result[0];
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

export async function listStaffUsers() {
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
) {
  try {
    const cleanEmail = clamp(email, 160).toLowerCase();
    const cleanRole = role === "admin" ? "admin" : "staff";
    const cleanName = clamp(displayName || cleanEmail.split("@")[0], 120);

    const existing = await db
      .select()
      .from(users)
      .where(eq(users.email, cleanEmail))
      .limit(1);

    if (existing.length > 0) {
      const updated = await db
        .update(users)
        .set({ displayName: cleanName, role: cleanRole, updatedAt: new Date() })
        .where(eq(users.id, existing[0].id))
        .returning();
      return updated[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid: `pending:${cleanEmail}`,
        email: cleanEmail,
        displayName: cleanName,
        role: cleanRole,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    throw sanitizeError("Database upsertStaffByEmail failed", error);
  }
}

export async function updateStaffRole(id: number, role: string, displayName?: string) {
  try {
    const cleanRole = role === "admin" ? "admin" : "staff";
    const updated = await db
      .update(users)
      .set({
        role: cleanRole,
        ...(displayName !== undefined ? { displayName: clamp(displayName, 120) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    throw sanitizeError("Database updateStaffRole failed", error);
  }
}

export async function demoteStaffById(id: number) {
  try {
    const updated = await db
      .update(users)
      .set({ role: "user", updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    throw sanitizeError("Database demoteStaffById failed", error);
  }
}

// ── Vouchers ──
export async function listVouchers() {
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

export async function insertVoucher(payload: Record<string, unknown>, userId?: number) {
  try {
    const code = clamp(payload.voucherCode, 40).replace(/[^a-zA-Z0-9_-]/g, "-");
    const amt = Math.max(1, Number(payload.amountInr) || 0);
    const [row] = await db
      .insert(vouchers)
      .values({
        voucherCode: code,
        date: clamp(payload.date, 20),
        category: clamp(payload.category, 30),
        particulars: clamp(payload.particulars, 320),
        particularsTa: clamp(payload.particularsTa, 320),
        recipient: clamp(payload.recipient, 140),
        mode: clamp(payload.mode, 60),
        amountInr: amt.toFixed(2),
        status: ["Settled", "Audited", "In Progress"].includes(String(payload.status))
          ? String(payload.status)
          : "Settled",
        createdByUserId: userId ?? null,
      })
      .returning();
    return { ...row, amountInr: Number(row.amountInr) };
  } catch (error) {
    throw sanitizeError("Database insertVoucher failed", error);
  }
}

export async function editVoucher(id: number, payload: Record<string, unknown>) {
  try {
    const amt = Math.max(1, Number(payload.amountInr) || 0);
    const [row] = await db
      .update(vouchers)
      .set({
        voucherCode: clamp(payload.voucherCode, 40).replace(/[^a-zA-Z0-9_-]/g, "-"),
        date: clamp(payload.date, 20),
        category: clamp(payload.category, 30),
        particulars: clamp(payload.particulars, 320),
        particularsTa: clamp(payload.particularsTa, 320),
        recipient: clamp(payload.recipient, 140),
        mode: clamp(payload.mode, 60),
        amountInr: amt.toFixed(2),
        status: ["Settled", "Audited", "In Progress"].includes(String(payload.status))
          ? String(payload.status)
          : "Settled",
        updatedAt: new Date(),
      })
      .where(eq(vouchers.id, id))
      .returning();
    return row ? { ...row, amountInr: Number(row.amountInr) } : null;
  } catch (error) {
    throw sanitizeError("Database editVoucher failed", error);
  }
}

export async function deleteVoucher(id: number) {
  try {
    const [row] = await db.delete(vouchers).where(eq(vouchers.id, id)).returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeError("Database deleteVoucher failed", error);
  }
}

// ── Sponsors ──
export async function listSponsors() {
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

export async function insertSponsor(payload: Record<string, unknown>, userId?: number) {
  try {
    const [row] = await db
      .insert(sponsors)
      .values({
        name: clamp(payload.name, 120),
        nameTa: clamp(payload.nameTa, 140),
        sector: clamp(payload.sector, 80),
        note: clamp(payload.note, 200),
        website: clamp(payload.website, 200),
        displayOrder: Number.isFinite(Number(payload.order ?? payload.displayOrder))
          ? Number(payload.order ?? payload.displayOrder)
          : 10,
        createdByUserId: userId ?? null,
      })
      .returning();
    return row;
  } catch (error) {
    throw sanitizeError("Database insertSponsor failed", error);
  }
}

export async function editSponsor(id: number, payload: Record<string, unknown>) {
  try {
    const [row] = await db
      .update(sponsors)
      .set({
        name: clamp(payload.name, 120),
        nameTa: clamp(payload.nameTa, 140),
        sector: clamp(payload.sector, 80),
        note: clamp(payload.note, 200),
        website: clamp(payload.website, 200),
        displayOrder: Number.isFinite(Number(payload.order ?? payload.displayOrder))
          ? Number(payload.order ?? payload.displayOrder)
          : 10,
        updatedAt: new Date(),
      })
      .where(eq(sponsors.id, id))
      .returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeError("Database editSponsor failed", error);
  }
}

export async function deleteSponsor(id: number) {
  try {
    const [row] = await db.delete(sponsors).where(eq(sponsors.id, id)).returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeError("Database deleteSponsor failed", error);
  }
}

// ── Media Items ──
export async function listMediaItems() {
  try {
    return await db.select().from(mediaItems).orderBy(desc(mediaItems.id)).limit(100);
  } catch (error) {
    throw sanitizeError("Database listMediaItems failed", error);
  }
}

export async function insertMediaItem(payload: Record<string, unknown>, userId?: number) {
  try {
    const [row] = await db
      .insert(mediaItems)
      .values({
        title: clamp(payload.title, 140),
        titleTa: clamp(payload.titleTa, 160),
        type: payload.type === "video" ? "video" : "photo",
        category: ["education", "nutrition", "community"].includes(String(payload.category))
          ? String(payload.category)
          : "education",
        caption: clamp(payload.caption, 400),
        captionTa: clamp(payload.captionTa, 440),
        location: clamp(payload.location || "Trust Campus", 100),
        dateLabel: clamp(payload.dateLabel, 40),
        duration: clamp(payload.duration, 20),
        imageUrl: clamp(payload.imageUrl || "preset:hero", 600),
        createdByUserId: userId ?? null,
      })
      .returning();
    return row;
  } catch (error) {
    throw sanitizeError("Database insertMediaItem failed", error);
  }
}

export async function editMediaItem(id: number, payload: Record<string, unknown>) {
  try {
    const [row] = await db
      .update(mediaItems)
      .set({
        title: clamp(payload.title, 140),
        titleTa: clamp(payload.titleTa, 160),
        type: payload.type === "video" ? "video" : "photo",
        category: ["education", "nutrition", "community"].includes(String(payload.category))
          ? String(payload.category)
          : "education",
        caption: clamp(payload.caption, 400),
        captionTa: clamp(payload.captionTa, 440),
        location: clamp(payload.location || "Trust Campus", 100),
        dateLabel: clamp(payload.dateLabel, 40),
        duration: clamp(payload.duration, 20),
        imageUrl: clamp(payload.imageUrl || "preset:hero", 600),
        updatedAt: new Date(),
      })
      .where(eq(mediaItems.id, id))
      .returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeError("Database editMediaItem failed", error);
  }
}

export async function deleteMediaItem(id: number) {
  try {
    const [row] = await db.delete(mediaItems).where(eq(mediaItems.id, id)).returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeError("Database deleteMediaItem failed", error);
  }
}

// ── Social Posts ──
export async function listSocialPosts() {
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

export async function insertSocialPost(payload: Record<string, unknown>, userId?: number) {
  try {
    const platform = ["Instagram", "YouTube", "LinkedIn", "Facebook"].includes(
      String(payload.platform)
    )
      ? String(payload.platform)
      : "Instagram";
    const key = clamp(
      payload.externalKey || `soc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      80
    );
    const [row] = await db
      .insert(socialPosts)
      .values({
        externalKey: key,
        platform,
        handle: clamp(payload.handle || "@eethaltrust", 80),
        excerpt: clamp(payload.excerpt, 500),
        excerptTa: clamp(payload.excerptTa, 550),
        timeLabel: clamp(payload.timeLabel || "Today", 40),
        metric: clamp(payload.metric || "", 80),
        postUrl: clamp(payload.postUrl, 400),
        imageUrl: clamp(payload.imageUrl || "preset:hero", 600),
        displayOrder: Number.isFinite(Number(payload.order ?? payload.displayOrder))
          ? Number(payload.order ?? payload.displayOrder)
          : 10,
        createdByUserId: userId ?? null,
      })
      .returning();
    return row;
  } catch (error) {
    throw sanitizeError("Database insertSocialPost failed", error);
  }
}

export async function editSocialPost(id: number, payload: Record<string, unknown>) {
  try {
    const platform = ["Instagram", "YouTube", "LinkedIn", "Facebook"].includes(
      String(payload.platform)
    )
      ? String(payload.platform)
      : "Instagram";
    const [row] = await db
      .update(socialPosts)
      .set({
        platform,
        handle: clamp(payload.handle || "@eethaltrust", 80),
        excerpt: clamp(payload.excerpt, 500),
        excerptTa: clamp(payload.excerptTa, 550),
        timeLabel: clamp(payload.timeLabel || "Today", 40),
        metric: clamp(payload.metric || "", 80),
        postUrl: clamp(payload.postUrl, 400),
        imageUrl: clamp(payload.imageUrl || "preset:hero", 600),
        displayOrder: Number.isFinite(Number(payload.order ?? payload.displayOrder))
          ? Number(payload.order ?? payload.displayOrder)
          : 10,
        updatedAt: new Date(),
      })
      .where(eq(socialPosts.id, id))
      .returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeError("Database editSocialPost failed", error);
  }
}

export async function deleteSocialPost(id: number) {
  try {
    const [row] = await db.delete(socialPosts).where(eq(socialPosts.id, id)).returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeError("Database deleteSocialPost failed", error);
  }
}

// ── Testimonials ──
export async function listTestimonials() {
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

export async function insertTestimonial(payload: Record<string, unknown>) {
  try {
    const key = clamp(
      payload.externalKey || `test_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      80
    );
    const name = clamp(payload.name, 120);
    const initials = clamp(
      payload.initials ||
        name
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() || "")
          .join("") ||
        "ET",
      4
    );
    const [row] = await db
      .insert(testimonials)
      .values({
        externalKey: key,
        name,
        nameTa: clamp(payload.nameTa, 140),
        initials,
        accent: clamp(payload.accent || "#2D5A45", 20),
        role: clamp(payload.role, 120),
        roleTa: clamp(payload.roleTa, 140),
        location: clamp(payload.location, 100),
        locationTa: clamp(payload.locationTa, 120),
        since: clamp(payload.since || "Supporter", 60),
        sinceTa: clamp(payload.sinceTa, 80),
        quote: clamp(payload.quote, 600),
        quoteTa: clamp(payload.quoteTa, 650),
        displayOrder: Number.isFinite(Number(payload.order ?? payload.displayOrder))
          ? Number(payload.order ?? payload.displayOrder)
          : 10,
      })
      .returning();
    return row;
  } catch (error) {
    throw sanitizeError("Database insertTestimonial failed", error);
  }
}

export async function editTestimonial(id: number, payload: Record<string, unknown>) {
  try {
    const name = clamp(payload.name, 120);
    const [row] = await db
      .update(testimonials)
      .set({
        name,
        nameTa: clamp(payload.nameTa, 140),
        initials: clamp(payload.initials || "ET", 4),
        accent: clamp(payload.accent || "#2D5A45", 20),
        role: clamp(payload.role, 120),
        roleTa: clamp(payload.roleTa, 140),
        location: clamp(payload.location, 100),
        locationTa: clamp(payload.locationTa, 120),
        since: clamp(payload.since || "Supporter", 60),
        sinceTa: clamp(payload.sinceTa, 80),
        quote: clamp(payload.quote, 600),
        quoteTa: clamp(payload.quoteTa, 650),
        displayOrder: Number.isFinite(Number(payload.order ?? payload.displayOrder))
          ? Number(payload.order ?? payload.displayOrder)
          : 10,
        updatedAt: new Date(),
      })
      .where(eq(testimonials.id, id))
      .returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeError("Database editTestimonial failed", error);
  }
}

export async function deleteTestimonial(id: number) {
  try {
    const [row] = await db.delete(testimonials).where(eq(testimonials.id, id)).returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeError("Database deleteTestimonial failed", error);
  }
}

// ── Donations ──
export async function insertDonation(payload: Record<string, unknown>, ownerUserId?: number) {
  try {
    const amt = Math.max(10, Number(payload.amount) || 0);
    const [row] = await db
      .insert(donations)
      .values({
        receiptNo: clamp(payload.receiptNo, 40),
        paymentRef: clamp(payload.paymentRef, 40),
        ownerUserId: ownerUserId ?? null,
        donorName: clamp(payload.donorName, 120),
        email: clamp(payload.email, 160),
        phone: clamp(payload.phone, 32),
        pan: clamp(payload.pan, 12),
        city: clamp(payload.city, 80),
        currency: payload.currency === "USD" ? "USD" : "INR",
        amount: amt.toFixed(2),
        frequency: payload.frequency === "monthly" ? "monthly" : "once",
        fundId: clamp(payload.fundId || "general", 40),
        fundLabel: clamp(payload.fundLabel, 140),
        modeLabel: clamp(payload.modeLabel, 120),
        verificationStatus: "Pending UTR",
      })
      .returning();
    return { ...row, amount: Number(row.amount) };
  } catch (error) {
    throw sanitizeError("Database insertDonation failed", error);
  }
}

export async function editDonationVerification(id: number, status: string) {
  try {
    const allowed = ["Pending UTR", "Verified", "Rejected"];
    const cleanStatus = allowed.includes(status) ? status : "Pending UTR";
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

export async function listDonationsForUser(ownerUserId: number, isAdmin: boolean) {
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
export async function insertEnquiry(payload: Record<string, unknown>, ownerUserId?: number) {
  try {
    const [row] = await db
      .insert(enquiries)
      .values({
        ticketId: clamp(payload.ticketId, 30),
        ownerUserId: ownerUserId ?? null,
        name: clamp(payload.name, 120),
        email: clamp(payload.email, 160),
        phone: clamp(payload.phone, 32),
        topic: clamp(payload.topic, 80),
        message: clamp(payload.message, 1500),
        status: "Open",
      })
      .returning();
    return row;
  } catch (error) {
    throw sanitizeError("Database insertEnquiry failed", error);
  }
}

export async function listEnquiriesForUser(ownerUserId: number, isAdmin: boolean) {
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

export async function editEnquiryStatus(id: number, status: string) {
  try {
    const cleanStatus = ["Open", "Replied", "Closed"].includes(status) ? status : "Open";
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
