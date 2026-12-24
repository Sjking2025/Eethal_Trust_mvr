const KEYS = {
  donations: "ankur_donations_v1",
  enquiries: "ankur_enquiries_v1",
  checklist: "ankur_prereq_checks_v1",
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in sandboxed contexts
  }
}

export function getDonations() {
  return readJson(KEYS.donations, []);
}

export function saveDonation(record) {
  const next = [record, ...getDonations()].slice(0, 20);
  writeJson(KEYS.donations, next);
  return next;
}

export function getEnquiries() {
  return readJson(KEYS.enquiries, []);
}

export function saveEnquiry(record) {
  const next = [record, ...getEnquiries()].slice(0, 20);
  writeJson(KEYS.enquiries, next);
  return next;
}

/**
 * Removes all donor/enquiry PII and active session caches on logout
 * while preserving non-sensitive UI preferences (e.g. language).
 */
export function flushActiveSessionStorage() {
  try {
    localStorage.removeItem(KEYS.donations);
    localStorage.removeItem(KEYS.enquiries);
    localStorage.removeItem("emailForSignIn");
  } catch {
    // Ignore storage errors in sandboxed contexts
  }
  try {
    sessionStorage.clear();
  } catch {
    // Ignore sessionStorage errors in sandboxed contexts
  }
}

export function getChecklistState() {
  return readJson(KEYS.checklist, {});
}

export function saveChecklistState(state) {
  writeJson(KEYS.checklist, state);
}

export function generateReceiptNumber() {
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `AST/2026-27/${rand}`;
}

export function generateTicketId() {
  const rand = Math.floor(10000 + Math.random() * 90000);
  return `ENQ-${rand}`;
}
