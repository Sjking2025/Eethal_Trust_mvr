import crypto from "node:crypto";
import { ConfigurationError } from "../lib/errors.ts";

const HEX_PATTERN = /^[0-9a-f]+$/i;

function assertSecret(secret: string): void {
  if (secret.trim().length === 0) {
    throw new ConfigurationError("Gateway signing secret must not be empty.");
  }
}

/**
 * Compares two hex digests in constant time, guarding equal byte lengths and
 * valid even-length hex encoding prior to `crypto.timingSafeEqual`.
 *
 * @param actualHex - Caller-supplied hex digest
 * @param expectedHex - Server-computed reference hex digest
 * @returns True if and only if both digests match in constant time
 * @nist sc-13 "Cryptographic protection"
 */
export function timingSafeHexEqual(actualHex: string, expectedHex: string): boolean {
  const cleanA = actualHex.trim().toLowerCase();
  const cleanB = expectedHex.trim().toLowerCase();
  if (
    cleanA.length === 0 ||
    cleanA.length !== cleanB.length ||
    cleanA.length % 2 !== 0 ||
    !HEX_PATTERN.test(cleanA) ||
    !HEX_PATTERN.test(cleanB)
  ) {
    return false;
  }
  const bufA = Buffer.from(cleanA, "hex");
  const bufB = Buffer.from(cleanB, "hex");
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Compares two UTF-8 strings (e.g. Base64 signatures) in constant time.
 *
 * @param actual - Caller-supplied token/signature string
 * @param expected - Server-computed reference string
 * @returns True when byte buffers match identically
 */
export function timingSafeUtf8Equal(actual: string, expected: string): boolean {
  const bufA = Buffer.from(actual.trim(), "utf8");
  const bufB = Buffer.from(expected.trim(), "utf8");
  return bufA.length > 0 && bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Computes lowercase hex HMAC-SHA256 over string or raw Buffer payload.
 *
 * @param payload - Message payload (raw bytes recommended for webhooks)
 * @param secret - Gateway signing secret
 * @returns Lowercase hex HMAC digest
 * @throws {ConfigurationError} When secret is blank
 */
export function hmacSha256Hex(payload: string | Buffer, secret: string): string {
  assertSecret(secret);
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

/**
 * Computes Base64 HMAC-SHA256 digest over string or raw Buffer payload.
 *
 * @param payload - Message payload
 * @param secret - Gateway signing secret
 * @returns Base64 HMAC digest
 * @throws {ConfigurationError} When secret is blank
 */
export function hmacSha256Base64(payload: string | Buffer, secret: string): string {
  assertSecret(secret);
  return crypto.createHmac("sha256", secret).update(payload).digest("base64");
}
