import crypto from "node:crypto";
import { z } from "zod";
import { PAYMENT_GATEWAYS, type CurrencyCode, type PaymentGateway } from "../db/schema.ts";
import { addCurrencyAmountIssues, donorCommonFields } from "./donationValidation.ts";
import { ValidationError } from "./errors.ts";

export const onlineIntentCreateSchema = z
  .object({
    idempotencyKey: z
      .string()
      .trim()
      .uuid("Idempotency-Key must be a valid UUID v4 identifier."),
    preferredGateway: z.enum(PAYMENT_GATEWAYS).default("razorpay"),
    ...donorCommonFields,
  })
  .superRefine((data, ctx) => {
    addCurrencyAmountIssues(data, ctx);
    if (data.currency === "USD" && data.preferredGateway !== "razorpay") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["preferredGateway"],
        message: "USD contributions are supported only through Razorpay.",
      });
    }
  });

export type OnlineIntentCreateInput = z.infer<typeof onlineIntentCreateSchema>;

/**
 * Canonical 80G receipt labels indexed by supported gateway tuple.
 */
export const GATEWAY_MODE_LABELS = {
  razorpay: "Razorpay Online",
  billdesk: "BillDesk Online",
  paytm: "Paytm Online",
} as const satisfies Record<PaymentGateway, string>;

/**
 * Exhaustiveness guard enforcing compile-time coverage of discriminated unions.
 *
 * @param value - Unhandled union value (`never`)
 */
export function assertNever(value: never): never {
  throw new ValidationError(`Unhandled variant: ${String(value)}`);
}

/**
 * Type guard verifying a raw gateway string belongs to the supported gateway tuple.
 *
 * @param value - Raw gateway string identifier
 * @returns True if value is one of `PAYMENT_GATEWAYS`
 */
export function isPaymentGateway(value: string): value is PaymentGateway {
  return Object.hasOwn(GATEWAY_MODE_LABELS, value);
}

/**
 * Parses and validates an online checkout payload, raising a typed `ValidationError`
 * rather than leaking raw schema-library errors across non-HTTP boundaries.
 *
 * @param payload - Untrusted checkout input object
 * @returns Validated `OnlineIntentCreateInput`
 * @throws {ValidationError} When donor, currency, gateway, or UUID checks fail
 * @nist si-10 "Information input validation"
 */
export function parseOnlineIntentInput(
  payload: Readonly<Record<string, unknown>>
): OnlineIntentCreateInput {
  const normalizedPan =
    typeof payload["pan"] === "string" ? payload["pan"].trim().toUpperCase() : "";
  const parsed = onlineIntentCreateSchema.safeParse({
    ...payload,
    pan: normalizedPan,
  });
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));
    throw new ValidationError("Request validation failed", details);
  }
  return parsed.data;
}

/**
 * Converts a major-unit currency amount (INR/USD) to integer minor units (paise/cents)
 * and rejects sub-minor fractional values to eliminate float rounding drift.
 *
 * @param amount - Positive decimal amount in major units
 * @param _currency - Supported currency code
 * @returns Exact safe integer in minor units
 * @throws {ValidationError} When amount is non-positive or exceeds 2 decimals
 * @nist si-10 "Information input validation"
 */
export function toMinorUnits(amount: number, _currency: CurrencyCode): number {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new ValidationError("Contribution amount must be a positive finite number.");
  }
  const scaled = amount * 100;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > 1e-6 || !Number.isSafeInteger(rounded) || rounded <= 0) {
    throw new ValidationError("Amount precision cannot exceed two decimal places.");
  }
  return rounded;
}

/**
 * Computes a lowercase hex SHA-256 digest of a UTF-8 string or raw byte buffer.
 *
 * @param raw - Input text or raw HTTP payload bytes
 * @returns 64-char hex digest
 */
export function sha256Hex(raw: string | Buffer): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

/**
 * Builds a canonical SHA-256 request fingerprint so reusing an Idempotency-Key
 * with altered donor/amount/gateway details fails loudly with 409 IDEMPOTENCY_CONFLICT.
 *
 * @param parsed - Validated online intent payload
 * @param amountMinor - Integer amount in minor currency units
 * @returns Deterministic SHA-256 hex fingerprint
 */
export function computeIntentFingerprint(
  parsed: OnlineIntentCreateInput,
  amountMinor: number
): string {
  const normalized = {
    donorName: parsed.donorName.trim(),
    email: parsed.email.trim().toLowerCase(),
    phone: parsed.phone.trim(),
    pan: parsed.currency === "INR" ? parsed.pan.trim().toUpperCase() : "",
    city: parsed.city.trim(),
    currency: parsed.currency,
    amountMinor,
    frequency: parsed.frequency,
    fundId: parsed.fundId.trim(),
    preferredGateway: parsed.preferredGateway,
  };
  return sha256Hex(JSON.stringify(normalized));
}

/**
 * Maps a gateway identifier to its canonical 80G receipt mode label without unsafe casts.
 *
 * @param gateway - Stored gateway string identifier
 * @returns Human-readable payment mode label
 * @throws {ValidationError} When the gateway identifier is unrecognized
 */
export function formatGatewayModeLabel(gateway: string): string {
  if (!isPaymentGateway(gateway)) {
    throw new ValidationError(`Unsupported payment gateway: ${gateway}`);
  }
  return GATEWAY_MODE_LABELS[gateway];
}

/**
 * Generates a unique public-facing payment intent reference code (`ET-INT-...`).
 *
 * @returns Intent reference string
 */
export function generateIntentCode(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `ET-INT-${ts}-${suffix}`;
}

/**
 * Generates a unique online 80G receipt number (`AST/2026-27/ONL-...`).
 *
 * @returns Formatted receipt identifier
 */
export function generateOnlineReceiptNo(): string {
  const suffix = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `AST/2026-27/ONL-${suffix}`;
}
