const PAN_INLINE_REGEX = /\b[A-Z]{5}[0-9]{4}[A-Z]\b/g;
const BEARER_REGEX = /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi;
const QUERY_SECRET_REGEX =
  /([?&](?:key|secret|token|signature|checksum|password|auth)=)[^&\s]+/gi;

const STRIP_KEY_NAMES = new Set([
  "card",
  "card_number",
  "cardnumber",
  "cvv",
  "cvc",
  "cvv2",
  "pin",
  "mpin",
  "otp",
  "password",
  "secret",
  "key_secret",
  "apikey",
  "api_key",
  "token",
  "access_token",
  "refresh_token",
  "authorization",
  "checksum",
  "signature",
  "x-razorpay-signature",
  "bd-traceid",
]);

const MASK_KEY_NAMES = new Set(["pan", "vpa", "upi_id", "payer_vpa", "email", "phone", "mobile"]);

/**
 * Masks an Indian PAN tax ID to its last 4 characters (`******234F`).
 * @nist sc-13 "Cryptographic / privacy protection"
 */
export function maskPan(pan: string): string {
  const clean = pan.trim().toUpperCase();
  if (clean.length < 6) return clean ? "****" : "";
  return `${"*".repeat(clean.length - 4)}${clean.slice(-4)}`;
}

export function maskEmail(email: string): string {
  const clean = email.trim().toLowerCase();
  const atIndex = clean.indexOf("@");
  if (atIndex <= 0) return clean ? "***" : "";
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex + 1);
  return `${local[0]}***@${domain}`;
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return digits ? "****" : "";
  return `${"*".repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
}

/**
 * Redacts inline PAN numbers, Bearer tokens, and secret query parameters from logs.
 * @nist au-3 "Safe audit & error log content"
 */
export function redactSensitiveText(text: string): string {
  return text
    .replace(PAN_INLINE_REGEX, "[REDACTED_PAN]")
    .replace(BEARER_REGEX, "Bearer [REDACTED_TOKEN]")
    .replace(QUERY_SECRET_REGEX, "$1[REDACTED]");
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Recursively strips card/PIN/CVV/secret fields and masks donor PII before
 * persisting gateway metadata or webhook payloads to PostgreSQL JSONB columns.
 * @nist si-10 "Information input validation"
 * @nist ac-3 "Least-data persistence"
 */
export function sanitizeGatewayMetadata(
  input: Readonly<Record<string, unknown>>,
  maxDepth = 4
): Record<string, unknown> {
  function sanitizeRecord(
    record: Readonly<Record<string, unknown>>,
    depth: number
  ): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [rawKey, entryVal] of Object.entries(record)) {
      const normalizedKey = rawKey.trim().toLowerCase();
      if (STRIP_KEY_NAMES.has(normalizedKey)) {
        out[rawKey] = "[REDACTED]";
        continue;
      }
      if (MASK_KEY_NAMES.has(normalizedKey) && typeof entryVal === "string") {
        if (normalizedKey === "pan") {
          out[rawKey] = maskPan(entryVal);
        } else if (
          normalizedKey === "email" ||
          normalizedKey.includes("vpa") ||
          normalizedKey === "upi_id"
        ) {
          out[rawKey] = maskEmail(entryVal);
        } else {
          out[rawKey] = maskPhone(entryVal);
        }
        continue;
      }
      out[rawKey] = sanitizeValue(entryVal, depth + 1);
    }
    return out;
  }

  function sanitizeValue(value: unknown, depth: number): unknown {
    if (typeof value === "string") {
      return redactSensitiveText(value.slice(0, 1024));
    }
    if (typeof value !== "object" || value === null) {
      return value;
    }
    if (depth >= maxDepth) {
      return "[TRUNCATED]";
    }
    if (Array.isArray(value)) {
      return value.slice(0, 50).map((item) => sanitizeValue(item, depth + 1));
    }
    if (!isPlainRecord(value)) {
      return String(value);
    }
    return sanitizeRecord(value, depth);
  }

  return sanitizeRecord(input, 0);
}
