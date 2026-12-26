import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "./firebase";
import { ApiRequestError, apiJson } from "./apiClient";
import {
  GALLERY_ITEMS,
  LEDGER_ENTRIES,
  MEDIA,
  SOCIAL_POSTS,
  SPONSORS,
} from "../data/trustData";

const VALID_MEDIA_CATEGORIES = ["education", "nutrition", "community"];
const VALID_SOCIAL_PLATFORMS = ["Instagram", "YouTube", "LinkedIn", "Facebook"];

function safeId(prefix) {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, "");
}

function clamp(str, max) {
  return String(str || "").trim().slice(0, max);
}

function parseDisplayOrder(order, fallback = 10) {
  const parsed = Number(order);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeSqlRow(row) {
  return {
    ...row,
    docId: String(row.id ?? row.docId),
    order: row.displayOrder ?? row.order ?? 10,
  };
}

function isSqlNumericId(docId) {
  return /^\d+$/.test(String(docId || ""));
}

function shouldFallbackToFirestore(error) {
  return !(error instanceof ApiRequestError && error.status < 500);
}

/**
 * Queries the REST API first and falls back to Firestore when the SQL API
 * is unavailable or empty. Never masks 4xx auth/validation rejections.
 */
async function fetchWithSqlFallback(apiPath, firestorePath, buildFirestoreQuery) {
  try {
    const data = await apiJson(apiPath);
    if (Array.isArray(data?.items) && data.items.length > 0) {
      return data.items.map(normalizeSqlRow);
    }
  } catch (error) {
    if (!shouldFallbackToFirestore(error)) {
      throw error;
    }
    console.warn(`SQL read unavailable (${apiPath}), falling back to Firestore:`, error?.message || error);
  }
  try {
    const snap = await getDocs(buildFirestoreQuery(collection(db, firestorePath)));
    return snap.docs.map((d) => ({ docId: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, firestorePath);
  }
}

async function createWithSqlFallback(apiPath, collectionName, docId, payload, buildDoc) {
  try {
    const data = await apiJson(apiPath, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (data?.item) return normalizeSqlRow(data.item);
  } catch (error) {
    if (!shouldFallbackToFirestore(error)) {
      throw error;
    }
    console.warn(`SQL write unavailable (${apiPath}), falling back to Firestore:`, error?.message || error);
  }
  const path = `${collectionName}/${docId}`;
  const docData = {
    ...buildDoc(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, collectionName, docId), docData);
    return { docId, ...docData };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

async function updateWithSqlFallback(
  apiPath,
  collectionName,
  docId,
  payload,
  buildPatch,
  method = "PUT"
) {
  if (isSqlNumericId(docId)) {
    const data = await apiJson(`${apiPath}/${docId}`, {
      method,
      body: JSON.stringify(payload),
    });
    return data?.item ? normalizeSqlRow(data.item) : null;
  }
  const path = `${collectionName}/${docId}`;
  const patch = {
    ...buildPatch(),
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, collectionName, docId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function removeWithSqlFallback(apiPath, collectionName, docId) {
  if (isSqlNumericId(docId)) {
    await apiJson(`${apiPath}/${docId}`, { method: "DELETE" });
    return;
  }
  const path = `${collectionName}/${docId}`;
  try {
    await deleteDoc(doc(db, collectionName, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function buildVoucherFields(payload, includeEmptyOptional = false) {
  const particularsTa = clamp(payload.particularsTa, 320);
  return {
    voucherCode: clamp(payload.voucherCode, 40).replace(/[^a-zA-Z0-9_-]/g, "-"),
    date: clamp(payload.date, 20),
    category: payload.category,
    particulars: clamp(payload.particulars, 320),
    ...(includeEmptyOptional || payload.particularsTa ? { particularsTa } : {}),
    recipient: clamp(payload.recipient, 140),
    mode: clamp(payload.mode, 60),
    amountInr: Math.max(1, Number(payload.amountInr) || 0),
    status: payload.status,
  };
}

function buildSponsorFields(payload, includeEmptyOptional = false) {
  const nameTa = clamp(payload.nameTa, 140);
  const website = clamp(payload.website, 200);
  return {
    name: clamp(payload.name, 120),
    ...(includeEmptyOptional || payload.nameTa ? { nameTa } : {}),
    sector: clamp(payload.sector, 80),
    note: clamp(payload.note, 200),
    ...(includeEmptyOptional || payload.website ? { website } : {}),
    order: parseDisplayOrder(payload.order, 10),
  };
}

function buildMediaFields(payload, includeEmptyOptional = false) {
  const titleTa = clamp(payload.titleTa, 160);
  const captionTa = clamp(payload.captionTa, 440);
  const duration = clamp(payload.duration, 20);
  return {
    title: clamp(payload.title, 140),
    ...(includeEmptyOptional || payload.titleTa ? { titleTa } : {}),
    type: payload.type === "video" ? "video" : "photo",
    category: VALID_MEDIA_CATEGORIES.includes(payload.category)
      ? payload.category
      : "education",
    caption: clamp(payload.caption, 400),
    ...(includeEmptyOptional || payload.captionTa ? { captionTa } : {}),
    location: clamp(payload.location, 100),
    dateLabel: clamp(payload.dateLabel, 40),
    ...(includeEmptyOptional || payload.duration ? { duration } : {}),
    imageUrl: clamp(payload.imageUrl || "preset:hero", 600),
  };
}

function buildSocialFields(payload, includeEmptyOptional = false) {
  const excerptTa = clamp(payload.excerptTa, 550);
  const postUrl = clamp(payload.postUrl, 400);
  return {
    platform: VALID_SOCIAL_PLATFORMS.includes(payload.platform)
      ? payload.platform
      : "Instagram",
    handle: clamp(payload.handle || "@eethaltrust", 80),
    excerpt: clamp(payload.excerpt, 500),
    ...(includeEmptyOptional || payload.excerptTa ? { excerptTa } : {}),
    timeLabel: clamp(payload.timeLabel || "Today", 40),
    metric: clamp(payload.metric || "Published by staff", 80),
    ...(includeEmptyOptional || payload.postUrl ? { postUrl } : {}),
    imageUrl: clamp(payload.imageUrl || "preset:hero", 600),
    order: parseDisplayOrder(payload.order, 10),
  };
}

// ── Public Read & Admin CRUD: Vouchers ──
export function fetchPublicVouchers() {
  return fetchWithSqlFallback("/api/public/vouchers", "vouchers", (col) =>
    query(col, orderBy("date", "desc"), limit(100))
  );
}

export function createVoucher(payload, uid) {
  return createWithSqlFallback(
    "/api/vouchers",
    "vouchers",
    safeId("vch"),
    payload,
    () => ({ ...buildVoucherFields(payload, false), createdBy: uid })
  );
}

export function updateVoucher(docId, payload) {
  return updateWithSqlFallback("/api/vouchers", "vouchers", docId, payload, () =>
    buildVoucherFields(payload, true)
  );
}

export function removeVoucher(docId) {
  return removeWithSqlFallback("/api/vouchers", "vouchers", docId);
}

// ── Public Read & Admin CRUD: Sponsors ──
export function fetchPublicSponsors() {
  return fetchWithSqlFallback("/api/public/sponsors", "sponsors", (col) =>
    query(col, orderBy("order", "asc"), limit(50))
  );
}

export function createSponsor(payload, uid) {
  return createWithSqlFallback(
    "/api/sponsors",
    "sponsors",
    safeId("spn"),
    payload,
    () => ({ ...buildSponsorFields(payload, false), createdBy: uid })
  );
}

export function updateSponsor(docId, payload) {
  return updateWithSqlFallback("/api/sponsors", "sponsors", docId, payload, () =>
    buildSponsorFields(payload, true)
  );
}

export function removeSponsor(docId) {
  return removeWithSqlFallback("/api/sponsors", "sponsors", docId);
}

// ── Public Read & Admin CRUD: Media Items ──
export function fetchPublicMedia() {
  return fetchWithSqlFallback("/api/public/media", "media_items", (col) =>
    query(col, limit(60))
  );
}

export function createMediaItem(payload, uid) {
  return createWithSqlFallback(
    "/api/media",
    "media_items",
    safeId("med"),
    payload,
    () => ({ ...buildMediaFields(payload, false), createdBy: uid })
  );
}

export function updateMediaItem(docId, payload) {
  return updateWithSqlFallback("/api/media", "media_items", docId, payload, () =>
    buildMediaFields(payload, true)
  );
}

export function removeMediaItem(docId) {
  return removeWithSqlFallback("/api/media", "media_items", docId);
}

export function resolveMediaSrc(imageUrl) {
  if (!imageUrl) return MEDIA.hero;
  if (imageUrl.startsWith("preset:")) {
    const key = imageUrl.replace("preset:", "");
    return MEDIA[key] || MEDIA.hero;
  }
  return imageUrl;
}

// ── Private Donations (Owner / Admin only) ──
export async function saveDonationCloud(record, uid) {
  if (!uid || typeof uid !== "string" || !uid.trim()) {
    throw new ApiRequestError("Verified sign-in is required before recording a donation.", {
      status: 401,
      code: "UNAUTHORIZED",
    });
  }
  try {
    const data = await apiJson("/api/donations", {
      method: "POST",
      body: JSON.stringify(record),
    });
    if (data?.item) return normalizeSqlRow(data.item);
  } catch (error) {
    if (!shouldFallbackToFirestore(error)) {
      throw error;
    }
    console.warn("SQL donation insert unavailable, falling back to Firestore:", error?.message || error);
  }
  const docId = safeId("don");
  const path = `donations/${docId}`;
  const data = {
    receiptNo: clamp(record.receiptNo, 40),
    paymentRef: clamp(record.paymentRef, 40).toUpperCase(),
    ownerId: uid || "",
    donorName: clamp(record.donorName, 120),
    email: clamp(record.email, 160).toLowerCase(),
    phone: clamp(record.phone, 32),
    ...(record.pan ? { pan: clamp(record.pan, 12).toUpperCase() } : {}),
    ...(record.city ? { city: clamp(record.city, 80) } : {}),
    currency: record.currency === "USD" ? "USD" : "INR",
    amount: Math.max(10, Number(record.amount) || 0),
    frequency: record.frequency === "monthly" ? "monthly" : "once",
    fundId: clamp(record.fundId, 40),
    fundLabel: clamp(record.fundLabel, 140),
    modeLabel: clamp(record.modeLabel, 120),
    verificationStatus: "Pending UTR",
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, "donations", docId), data);
    return { docId, ...data };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function fetchDonationsCloud(uid, isAdmin) {
  return fetchWithSqlFallback("/api/donations", "donations", (col) =>
    isAdmin
      ? query(col, orderBy("createdAt", "desc"), limit(50))
      : query(col, where("ownerId", "==", uid), limit(30))
  );
}

// ── Private Enquiries (Owner / Admin only) ──
export function saveEnquiryCloud(record, uid) {
  return createWithSqlFallback(
    "/api/enquiries",
    "enquiries",
    safeId("enq"),
    record,
    () => ({
      ticketId: clamp(record.ticketId, 30),
      ownerId: uid,
      name: clamp(record.name, 120),
      email: clamp(record.email, 160),
      phone: clamp(record.phone, 32),
      topic: clamp(record.topic, 80),
      message: clamp(record.message, 1500),
      status: "Open",
    })
  );
}

export function fetchEnquiriesCloud(uid, isAdmin) {
  return fetchWithSqlFallback("/api/enquiries", "enquiries", (col) =>
    isAdmin
      ? query(col, orderBy("createdAt", "desc"), limit(50))
      : query(col, where("ownerId", "==", uid), limit(30))
  );
}

export async function updateEnquiryStatus(docId, status) {
  if (isSqlNumericId(docId)) {
    const data = await apiJson(`/api/enquiries/${docId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    return data?.item ? normalizeSqlRow(data.item) : null;
  }
  return updateWithSqlFallback("/api/enquiries", "enquiries", docId, { status }, () => ({
    status,
  }));
}

// ── Public Read & Admin CRUD: Social Feed Posts ──
export function fetchPublicSocialPosts() {
  return fetchWithSqlFallback("/api/public/social", "social_posts", (col) =>
    query(col, orderBy("order", "asc"), limit(40))
  );
}

export function createSocialPost(payload, uid) {
  return createWithSqlFallback(
    "/api/social",
    "social_posts",
    safeId("soc"),
    payload,
    () => ({ ...buildSocialFields(payload, false), createdBy: uid })
  );
}

export function updateSocialPost(docId, payload) {
  return updateWithSqlFallback("/api/social", "social_posts", docId, payload, () =>
    buildSocialFields(payload, true)
  );
}

export function removeSocialPost(docId) {
  return removeWithSqlFallback("/api/social", "social_posts", docId);
}

// ── Admin Team Management ──
export function fetchAdminsCloud() {
  return fetchWithSqlFallback("/api/admins", "admins", (col) => query(col, limit(50)));
}

export function addAdminCloud(payload, addedByUid) {
  const cleanEmail = clamp(payload.email, 160).toLowerCase();
  return createWithSqlFallback("/api/admins", "admins", cleanEmail, payload, () => ({
    email: cleanEmail,
    displayName: clamp(payload.displayName || cleanEmail.split("@")[0], 120),
    role: payload.role === "admin" ? "admin" : "staff",
    addedBy: addedByUid,
  }));
}

export function updateAdminCloud(docId, payload) {
  return updateWithSqlFallback("/api/admins", "admins", docId, payload, () => ({
    displayName: clamp(payload.displayName, 120),
    role: payload.role === "admin" ? "admin" : "staff",
  }));
}

export function removeAdminCloud(docId) {
  return removeWithSqlFallback("/api/admins", "admins", docId);
}

// ── Donation Verification (Admin only) ──
export async function updateDonationVerification(docId, verificationStatus) {
  if (isSqlNumericId(docId)) {
    const data = await apiJson(`/api/donations/${docId}/verify`, {
      method: "PATCH",
      body: JSON.stringify({ verificationStatus }),
    });
    return data?.item ? normalizeSqlRow(data.item) : null;
  }
  const path = `donations/${docId}`;
  try {
    await updateDoc(doc(db, "donations", docId), { verificationStatus });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ── Testimonials (Public Read / Admin Write via Cloud SQL) ──
export async function fetchPublicTestimonials() {
  const data = await apiJson("/api/public/testimonials");
  return Array.isArray(data?.items) ? data.items.map(normalizeSqlRow) : [];
}

export async function createTestimonial(payload) {
  const data = await apiJson("/api/testimonials", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return data?.item ? normalizeSqlRow(data.item) : null;
}

export async function updateTestimonial(docId, payload) {
  const data = await apiJson(`/api/testimonials/${docId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  return data?.item ? normalizeSqlRow(data.item) : null;
}

export async function removeTestimonial(docId) {
  await apiJson(`/api/testimonials/${docId}`, { method: "DELETE" });
}

// ── Explicit User-Triggered Seed (<= 10 docs per collection) ──
export async function seedSampleCloudData(uid) {
  const batch = writeBatch(db);
  for (const entry of LEDGER_ENTRIES.slice(0, 6)) {
    const id = entry.id.replace(/[^a-zA-Z0-9_-]/g, "-");
    batch.set(doc(db, "vouchers", id), {
      voucherCode: id,
      date: entry.date,
      category: entry.category,
      particulars: entry.particulars,
      recipient: entry.recipient,
      mode: entry.mode,
      amountInr: entry.amountInr,
      status: entry.status,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  SPONSORS.slice(0, 7).forEach((s, i) => {
    batch.set(doc(db, "sponsors", `sponsor_${i + 1}`), {
      name: s.name,
      sector: s.sector,
      note: s.note,
      order: i + 1,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
  const presetKeys = ["hero", "classroom", "kitchen", "library", "garden", "evening"];
  GALLERY_ITEMS.slice(0, 6).forEach((item, i) => {
    batch.set(doc(db, "media_items", `media_${i + 1}`), {
      title: item.title,
      type: item.type,
      category: item.category,
      caption: item.caption,
      location: item.location,
      dateLabel: item.date,
      ...(item.duration ? { duration: item.duration } : {}),
      imageUrl: `preset:${presetKeys[i] || "hero"}`,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
  const socialPresetKeys = ["kitchen", "classroom", "garden", "library"];
  SOCIAL_POSTS.slice(0, 4).forEach((post, i) => {
    batch.set(doc(db, "social_posts", `social_${i + 1}`), {
      platform: post.platform,
      handle: post.handle,
      excerpt: post.excerpt,
      timeLabel: post.time,
      metric: post.metric,
      imageUrl: `preset:${socialPresetKeys[i] || "hero"}`,
      order: i + 1,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, "seed_batch");
  }
}
