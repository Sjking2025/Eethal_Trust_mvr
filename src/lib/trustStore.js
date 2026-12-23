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
import { apiJson } from "./apiClient";
import { GALLERY_ITEMS, LEDGER_ENTRIES, MEDIA, SOCIAL_POSTS, SPONSORS } from "../data/trustData";

function safeId(prefix) {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, "");
}

function clamp(str, max) {
  return String(str || "").trim().slice(0, max);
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

// ── Public Read: Vouchers ──
export async function fetchPublicVouchers() {
  try {
    const data = await apiJson("/api/public/vouchers");
    if (Array.isArray(data?.items) && data.items.length > 0) {
      return data.items.map(normalizeSqlRow);
    }
  } catch {
    // Graceful fallback to Firestore
  }
  const path = "vouchers";
  try {
    const q = query(collection(db, path), orderBy("date", "desc"), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ docId: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createVoucher(payload, uid) {
  try {
    const data = await apiJson("/api/vouchers", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (data?.item) return normalizeSqlRow(data.item);
  } catch {
    // Fallback to Firestore
  }
  const docId = safeId("vch");
  const path = `vouchers/${docId}`;
  const data = {
    voucherCode: clamp(payload.voucherCode, 40).replace(/[^a-zA-Z0-9_-]/g, "-"),
    date: clamp(payload.date, 20),
    category: payload.category,
    particulars: clamp(payload.particulars, 320),
    ...(payload.particularsTa ? { particularsTa: clamp(payload.particularsTa, 320) } : {}),
    recipient: clamp(payload.recipient, 140),
    mode: clamp(payload.mode, 60),
    amountInr: Math.max(1, Number(payload.amountInr) || 0),
    status: payload.status,
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, "vouchers", docId), data);
    return { docId, ...data };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateVoucher(docId, payload) {
  if (isSqlNumericId(docId)) {
    const data = await apiJson(`/api/vouchers/${docId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return data?.item ? normalizeSqlRow(data.item) : null;
  }
  const path = `vouchers/${docId}`;
  const patch = {
    voucherCode: clamp(payload.voucherCode, 40).replace(/[^a-zA-Z0-9_-]/g, "-"),
    date: clamp(payload.date, 20),
    category: payload.category,
    particulars: clamp(payload.particulars, 320),
    particularsTa: clamp(payload.particularsTa, 320),
    recipient: clamp(payload.recipient, 140),
    mode: clamp(payload.mode, 60),
    amountInr: Math.max(1, Number(payload.amountInr) || 0),
    status: payload.status,
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, "vouchers", docId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeVoucher(docId) {
  if (isSqlNumericId(docId)) {
    await apiJson(`/api/vouchers/${docId}`, { method: "DELETE" });
    return;
  }
  const path = `vouchers/${docId}`;
  try {
    await deleteDoc(doc(db, "vouchers", docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── Public Read: Sponsors ──
export async function fetchPublicSponsors() {
  try {
    const data = await apiJson("/api/public/sponsors");
    if (Array.isArray(data?.items) && data.items.length > 0) {
      return data.items.map(normalizeSqlRow);
    }
  } catch {
    // Fallback to Firestore
  }
  const path = "sponsors";
  try {
    const q = query(collection(db, path), orderBy("order", "asc"), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ docId: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSponsor(payload, uid) {
  try {
    const data = await apiJson("/api/sponsors", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (data?.item) return normalizeSqlRow(data.item);
  } catch {
    // Fallback to Firestore
  }
  const docId = safeId("spn");
  const path = `sponsors/${docId}`;
  const data = {
    name: clamp(payload.name, 120),
    ...(payload.nameTa ? { nameTa: clamp(payload.nameTa, 140) } : {}),
    sector: clamp(payload.sector, 80),
    note: clamp(payload.note, 200),
    ...(payload.website ? { website: clamp(payload.website, 200) } : {}),
    order: Number.isFinite(Number(payload.order)) ? Number(payload.order) : 10,
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, "sponsors", docId), data);
    return { docId, ...data };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSponsor(docId, payload) {
  if (isSqlNumericId(docId)) {
    const data = await apiJson(`/api/sponsors/${docId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return data?.item ? normalizeSqlRow(data.item) : null;
  }
  const path = `sponsors/${docId}`;
  const patch = {
    name: clamp(payload.name, 120),
    nameTa: clamp(payload.nameTa, 140),
    sector: clamp(payload.sector, 80),
    note: clamp(payload.note, 200),
    website: clamp(payload.website, 200),
    order: Number.isFinite(Number(payload.order)) ? Number(payload.order) : 10,
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, "sponsors", docId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeSponsor(docId) {
  if (isSqlNumericId(docId)) {
    await apiJson(`/api/sponsors/${docId}`, { method: "DELETE" });
    return;
  }
  const path = `sponsors/${docId}`;
  try {
    await deleteDoc(doc(db, "sponsors", docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── Public Read: Media Items ──
export async function fetchPublicMedia() {
  try {
    const data = await apiJson("/api/public/media");
    if (Array.isArray(data?.items) && data.items.length > 0) {
      return data.items.map(normalizeSqlRow);
    }
  } catch {
    // Fallback to Firestore
  }
  const path = "media_items";
  try {
    const q = query(collection(db, path), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ docId: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createMediaItem(payload, uid) {
  try {
    const data = await apiJson("/api/media", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (data?.item) return normalizeSqlRow(data.item);
  } catch {
    // Fallback to Firestore
  }
  const docId = safeId("med");
  const path = `media_items/${docId}`;
  const data = {
    title: clamp(payload.title, 140),
    ...(payload.titleTa ? { titleTa: clamp(payload.titleTa, 160) } : {}),
    type: payload.type === "video" ? "video" : "photo",
    category: ["education", "nutrition", "community"].includes(payload.category)
      ? payload.category
      : "education",
    caption: clamp(payload.caption, 400),
    ...(payload.captionTa ? { captionTa: clamp(payload.captionTa, 440) } : {}),
    location: clamp(payload.location, 100),
    dateLabel: clamp(payload.dateLabel, 40),
    ...(payload.duration ? { duration: clamp(payload.duration, 20) } : {}),
    imageUrl: clamp(payload.imageUrl || "preset:hero", 600),
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, "media_items", docId), data);
    return { docId, ...data };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMediaItem(docId, payload) {
  if (isSqlNumericId(docId)) {
    const data = await apiJson(`/api/media/${docId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return data?.item ? normalizeSqlRow(data.item) : null;
  }
  const path = `media_items/${docId}`;
  const patch = {
    title: clamp(payload.title, 140),
    titleTa: clamp(payload.titleTa, 160),
    type: payload.type === "video" ? "video" : "photo",
    category: ["education", "nutrition", "community"].includes(payload.category)
      ? payload.category
      : "education",
    caption: clamp(payload.caption, 400),
    captionTa: clamp(payload.captionTa, 440),
    location: clamp(payload.location, 100),
    dateLabel: clamp(payload.dateLabel, 40),
    duration: clamp(payload.duration, 20),
    imageUrl: clamp(payload.imageUrl || "preset:hero", 600),
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, "media_items", docId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeMediaItem(docId) {
  if (isSqlNumericId(docId)) {
    await apiJson(`/api/media/${docId}`, { method: "DELETE" });
    return;
  }
  const path = `media_items/${docId}`;
  try {
    await deleteDoc(doc(db, "media_items", docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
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
  try {
    const data = await apiJson("/api/donations", {
      method: "POST",
      body: JSON.stringify(record),
    });
    if (data?.item) return normalizeSqlRow(data.item);
  } catch {
    // Fallback to Firestore
  }
  const docId = safeId("don");
  const path = `donations/${docId}`;
  const data = {
    receiptNo: clamp(record.receiptNo, 40),
    paymentRef: clamp(record.paymentRef, 40),
    ownerId: uid,
    donorName: clamp(record.donorName, 120),
    email: clamp(record.email, 160),
    phone: clamp(record.phone, 32),
    ...(record.pan ? { pan: clamp(record.pan, 12) } : {}),
    ...(record.city ? { city: clamp(record.city, 80) } : {}),
    currency: record.currency === "USD" ? "USD" : "INR",
    amount: Math.max(10, Number(record.amount) || 0),
    frequency: record.frequency === "monthly" ? "monthly" : "once",
    fundId: clamp(record.fundId, 40),
    fundLabel: clamp(record.fundLabel, 140),
    modeLabel: clamp(record.modeLabel, 120),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, "donations", docId), data);
    return { docId, ...data };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchDonationsCloud(uid, isAdmin) {
  try {
    const data = await apiJson("/api/donations");
    if (Array.isArray(data?.items) && data.items.length > 0) {
      return data.items.map(normalizeSqlRow);
    }
  } catch {
    // Fallback to Firestore
  }
  const path = "donations";
  try {
    const q = isAdmin
      ? query(collection(db, path), orderBy("createdAt", "desc"), limit(50))
      : query(collection(db, path), where("ownerId", "==", uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ docId: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ── Private Enquiries (Owner / Admin only) ──
export async function saveEnquiryCloud(record, uid) {
  try {
    const data = await apiJson("/api/enquiries", {
      method: "POST",
      body: JSON.stringify(record),
    });
    if (data?.item) return normalizeSqlRow(data.item);
  } catch {
    // Fallback to Firestore
  }
  const docId = safeId("enq");
  const path = `enquiries/${docId}`;
  const data = {
    ticketId: clamp(record.ticketId, 30),
    ownerId: uid,
    name: clamp(record.name, 120),
    email: clamp(record.email, 160),
    phone: clamp(record.phone, 32),
    topic: clamp(record.topic, 80),
    message: clamp(record.message, 1500),
    status: "Open",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, "enquiries", docId), data);
    return { docId, ...data };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchEnquiriesCloud(uid, isAdmin) {
  try {
    const data = await apiJson("/api/enquiries");
    if (Array.isArray(data?.items) && data.items.length > 0) {
      return data.items.map(normalizeSqlRow);
    }
  } catch {
    // Fallback to Firestore
  }
  const path = "enquiries";
  try {
    const q = isAdmin
      ? query(collection(db, path), orderBy("createdAt", "desc"), limit(50))
      : query(collection(db, path), where("ownerId", "==", uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ docId: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateEnquiryStatus(docId, status) {
  if (isSqlNumericId(docId)) {
    const data = await apiJson(`/api/enquiries/${docId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    return data?.item ? normalizeSqlRow(data.item) : null;
  }
  const path = `enquiries/${docId}`;
  try {
    await updateDoc(doc(db, "enquiries", docId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ── Public Read: Social Feed Posts ──
export async function fetchPublicSocialPosts() {
  try {
    const data = await apiJson("/api/public/social");
    if (Array.isArray(data?.items) && data.items.length > 0) {
      return data.items.map(normalizeSqlRow);
    }
  } catch {
    // Fallback to Firestore
  }
  const path = "social_posts";
  try {
    const q = query(collection(db, path), orderBy("order", "asc"), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ docId: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSocialPost(payload, uid) {
  try {
    const data = await apiJson("/api/social", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (data?.item) return normalizeSqlRow(data.item);
  } catch {
    // Fallback to Firestore
  }
  const docId = safeId("soc");
  const path = `social_posts/${docId}`;
  const validPlatform = ["Instagram", "YouTube", "LinkedIn", "Facebook"].includes(payload.platform)
    ? payload.platform
    : "Instagram";
  const data = {
    platform: validPlatform,
    handle: clamp(payload.handle || "@eethaltrust", 80),
    excerpt: clamp(payload.excerpt, 500),
    ...(payload.excerptTa ? { excerptTa: clamp(payload.excerptTa, 550) } : {}),
    timeLabel: clamp(payload.timeLabel || "Today", 40),
    metric: clamp(payload.metric || "Published by staff", 80),
    ...(payload.postUrl ? { postUrl: clamp(payload.postUrl, 400) } : {}),
    imageUrl: clamp(payload.imageUrl || "preset:hero", 600),
    order: Number.isFinite(Number(payload.order)) ? Number(payload.order) : 10,
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, "social_posts", docId), data);
    return { docId, ...data };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSocialPost(docId, payload) {
  if (isSqlNumericId(docId)) {
    const data = await apiJson(`/api/social/${docId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return data?.item ? normalizeSqlRow(data.item) : null;
  }
  const path = `social_posts/${docId}`;
  const validPlatform = ["Instagram", "YouTube", "LinkedIn", "Facebook"].includes(payload.platform)
    ? payload.platform
    : "Instagram";
  const patch = {
    platform: validPlatform,
    handle: clamp(payload.handle || "@eethaltrust", 80),
    excerpt: clamp(payload.excerpt, 500),
    excerptTa: clamp(payload.excerptTa, 550),
    timeLabel: clamp(payload.timeLabel || "Today", 40),
    metric: clamp(payload.metric || "Published by staff", 80),
    postUrl: clamp(payload.postUrl, 400),
    imageUrl: clamp(payload.imageUrl || "preset:hero", 600),
    order: Number.isFinite(Number(payload.order)) ? Number(payload.order) : 10,
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, "social_posts", docId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeSocialPost(docId) {
  if (isSqlNumericId(docId)) {
    await apiJson(`/api/social/${docId}`, { method: "DELETE" });
    return;
  }
  const path = `social_posts/${docId}`;
  try {
    await deleteDoc(doc(db, "social_posts", docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── Admin Team Management ──
export async function fetchAdminsCloud() {
  try {
    const data = await apiJson("/api/admins");
    if (Array.isArray(data?.items) && data.items.length > 0) {
      return data.items.map(normalizeSqlRow);
    }
  } catch {
    // Fallback to Firestore
  }
  const path = "admins";
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ docId: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addAdminCloud(payload, addedByUid) {
  try {
    const data = await apiJson("/api/admins", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (data?.item) return normalizeSqlRow(data.item);
  } catch {
    // Fallback to Firestore
  }
  const cleanEmail = clamp(payload.email, 160).toLowerCase();
  const path = `admins/${cleanEmail}`;
  const data = {
    email: cleanEmail,
    displayName: clamp(payload.displayName || cleanEmail.split("@")[0], 120),
    role: payload.role === "admin" ? "admin" : "staff",
    addedBy: addedByUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, "admins", cleanEmail), data);
    return { docId: cleanEmail, ...data };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAdminCloud(docId, payload) {
  if (isSqlNumericId(docId)) {
    const data = await apiJson(`/api/admins/${docId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return data?.item ? normalizeSqlRow(data.item) : null;
  }
  const path = `admins/${docId}`;
  const patch = {
    displayName: clamp(payload.displayName, 120),
    role: payload.role === "admin" ? "admin" : "staff",
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, "admins", docId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeAdminCloud(docId) {
  if (isSqlNumericId(docId)) {
    await apiJson(`/api/admins/${docId}`, { method: "DELETE" });
    return;
  }
  const path = `admins/${docId}`;
  try {
    await deleteDoc(doc(db, "admins", docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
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
    await updateDoc(doc(db, "donations", docId), {
      verificationStatus,
      updatedAt: serverTimestamp(),
    });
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
    const id = `sponsor_${i + 1}`;
    batch.set(doc(db, "sponsors", id), {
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
