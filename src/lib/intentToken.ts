import crypto from "node:crypto";
import {
  ConfigurationError,
  err,
  ForbiddenError,
  ok,
  UnauthorizedError,
  ValidationError,
  type Result,
} from "./errors.ts";

const TOKEN_VERSION = "v1";
const DEFAULT_INTENT_TOKEN_TTL_MS = 2 * 60 * 60 * 1000;
const MIN_TOKEN_TTL_MS = 1_000;
const MIN_SECRET_LENGTH = 32;
const EPHEMERAL_SECRET_BYTES = 32;

declare global {
  var _ephemeralIntentTokenSecret: string | undefined;
}

export interface IntentTokenClaims {
  readonly v: typeof TOKEN_VERSION;
  readonly intentId: number;
  readonly intentCode: string;
  readonly iat: number;
  readonly exp: number;
}

export interface IssueIntentTokenOptions {
  readonly intentId: number;
  readonly intentCode: string;
  readonly ttlMs?: number;
  readonly nowMs?: number;
  readonly secretOverride?: string;
}

export interface VerifyIntentTokenOptions {
  readonly expectedIntentId?: number;
  readonly expectedIntentCode?: string;
  readonly nowMs?: number;
  readonly secretOverride?: string;
}

/**
 * Resolves the HMAC signing key for guest payment intent tokens.
 * Fails closed in production if `INTENT_TOKEN_SECRET` is unset or shorter than 32 chars.
 * In dev/test, generates a process-local random secret rather than shipping a static key.
 *
 * @param env - Environment dictionary override for testing
 * @returns Signing secret string
 * @throws {ConfigurationError} When production secret is missing or weak
 * @nist ia-5 "Authenticator management"
 * @nist sc-13 "Cryptographic protection"
 */
export function resolveIntentTokenSecret(
  env: NodeJS.ProcessEnv = process.env
): string {
  const configured = (env["INTENT_TOKEN_SECRET"] ?? "").trim();
  if (configured.length >= MIN_SECRET_LENGTH) {
    return configured;
  }
  if (env["NODE_ENV"] === "production") {
    throw new ConfigurationError(
      `INTENT_TOKEN_SECRET must be set to at least ${MIN_SECRET_LENGTH} characters in production.`
    );
  }
  if (configured.length > 0) {
    throw new ConfigurationError(
      `INTENT_TOKEN_SECRET must be at least ${MIN_SECRET_LENGTH} characters when provided.`
    );
  }
  if (!global._ephemeralIntentTokenSecret) {
    global._ephemeralIntentTokenSecret = crypto
      .randomBytes(EPHEMERAL_SECRET_BYTES)
      .toString("hex");
  }
  return global._ephemeralIntentTokenSecret;
}

function signSegment(payloadB64: string, secret: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(`${TOKEN_VERSION}.${payloadB64}`)
    .digest("base64url");
}

function isTimingSafeEqualUtf8(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseClaimsJson(rawJson: string): IntentTokenClaims | null {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!isPlainObject(parsed)) return null;
    const v = parsed["v"];
    const intentId = parsed["intentId"];
    const intentCode = parsed["intentCode"];
    const iat = parsed["iat"];
    const exp = parsed["exp"];
    if (
      v !== TOKEN_VERSION ||
      typeof intentId !== "number" ||
      !Number.isInteger(intentId) ||
      intentId <= 0 ||
      typeof intentCode !== "string" ||
      intentCode.length === 0 ||
      typeof iat !== "number" ||
      !Number.isFinite(iat) ||
      typeof exp !== "number" ||
      !Number.isFinite(exp)
    ) {
      return null;
    }
    return { v, intentId, intentCode, iat, exp };
  } catch {
    // Caller verifyIntentToken() surfaces typed UnauthorizedError("INVALID_INTENT_TOKEN")
    return null;
  }
}

/**
 * Issues a short-lived HMAC-SHA256 token scoped strictly to one payment intent ID & code
 * so unauthenticated donors can poll status without exposing broader history or unmasked PAN.
 *
 * @param options - Intent identifiers, optional TTL/clock overrides
 * @returns Signed token string and expiration timestamp
 * @throws {ValidationError | ConfigurationError}
 * @nist ac-3 "Access enforcement"
 */
export function issueIntentToken(options: IssueIntentTokenOptions): {
  readonly token: string;
  readonly expiresAt: Date;
} {
  if (!Number.isInteger(options.intentId) || options.intentId <= 0) {
    throw new ValidationError("intentId must be a positive integer.");
  }
  const cleanCode = options.intentCode.trim();
  if (!cleanCode) {
    throw new ValidationError("intentCode is required.");
  }

  const secret = options.secretOverride ?? resolveIntentTokenSecret();
  const nowMs = options.nowMs ?? Date.now();
  const ttlMs = Math.max(MIN_TOKEN_TTL_MS, options.ttlMs ?? DEFAULT_INTENT_TOKEN_TTL_MS);
  const exp = nowMs + ttlMs;

  const claims: IntentTokenClaims = {
    v: TOKEN_VERSION,
    intentId: options.intentId,
    intentCode: cleanCode,
    iat: nowMs,
    exp,
  };
  const payloadB64 = Buffer.from(JSON.stringify(claims), "utf8").toString("base64url");
  const signature = signSegment(payloadB64, secret);
  return {
    token: `${TOKEN_VERSION}.${payloadB64}.${signature}`,
    expiresAt: new Date(exp),
  };
}

/**
 * Verifies an `X-Intent-Token` signature in constant time, enforces expiration,
 * and checks optional `(intentId, intentCode)` binding without throwing.
 *
 * @param rawToken - Token submitted in request header
 * @param options - Expected intent binding and clock/secret overrides
 * @returns `Result<IntentTokenClaims, UnauthorizedError | ForbiddenError>`
 */
export function verifyIntentToken(
  rawToken: string,
  options: VerifyIntentTokenOptions = {}
): Result<IntentTokenClaims, UnauthorizedError | ForbiddenError> {
  const parts = rawToken.trim().split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION || !parts[1] || !parts[2]) {
    return err(new UnauthorizedError("Invalid intent token format.", "INVALID_INTENT_TOKEN"));
  }

  const secret = options.secretOverride ?? resolveIntentTokenSecret();
  const expectedSig = signSegment(parts[1], secret);
  if (!isTimingSafeEqualUtf8(parts[2], expectedSig)) {
    return err(
      new UnauthorizedError("Invalid intent token signature.", "INVALID_INTENT_TOKEN")
    );
  }

  const decoded = Buffer.from(parts[1], "base64url").toString("utf8");
  const claims = parseClaimsJson(decoded);
  if (!claims) {
    return err(new UnauthorizedError("Malformed intent token payload.", "INVALID_INTENT_TOKEN"));
  }

  const nowMs = options.nowMs ?? Date.now();
  if (claims.exp <= nowMs) {
    return err(new UnauthorizedError("Intent token has expired.", "INTENT_TOKEN_EXPIRED"));
  }

  if (
    (options.expectedIntentId !== undefined &&
      claims.intentId !== options.expectedIntentId) ||
    (options.expectedIntentCode !== undefined &&
      claims.intentCode !== options.expectedIntentCode)
  ) {
    return err(
      new ForbiddenError("Intent token is not authorized for this payment.", "FORBIDDEN")
    );
  }

  return ok(claims);
}
