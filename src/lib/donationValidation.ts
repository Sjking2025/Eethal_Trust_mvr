import { z } from "zod";
import { CURRENCY_CODES, DONATION_FREQUENCIES } from "../db/schema.ts";

const SYNTHETIC_PREFIX_RE = /^(UPI|NEFT|WIRE|ANK)-[A-Z0-9]{4,10}$/i;
const UTR_FORMAT_RE = /^[A-Za-z0-9][A-Za-z0-9\-_/]{5,39}$/;
const PAN_FORMAT_RE = /^[A-Za-z]{5}\d{4}[A-Za-z]$/;
const INDIAN_MOBILE_RE = /^[6-9]\d{9}$/;

function isIndianMobileNumber(rawPhone: string): boolean {
  let digits = rawPhone.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  return INDIAN_MOBILE_RE.test(digits);
}

export const donorCommonFields = {
  donorName: z
    .string()
    .trim()
    .min(2, "Donor full name must be at least 2 characters.")
    .max(120),
  email: z.string().trim().email("Enter a valid email address.").max(160),
  phone: z
    .string()
    .trim()
    .max(32)
    .refine(
      (v) => v.replace(/\D/g, "").length >= 8 && v.replace(/\D/g, "").length <= 15,
      {
        message: "Enter a valid 8–15 digit phone / WhatsApp number.",
      }
    ),
  countryCode: z.string().trim().max(10).optional().default(""),
  pan: z
    .string()
    .trim()
    .max(12)
    .optional()
    .default("")
    .refine((v) => v === "" || PAN_FORMAT_RE.test(v), {
      message: "PAN format should be ABCDE1234F.",
    }),
  city: z.string().trim().max(80).optional().default(""),
  currency: z.enum(CURRENCY_CODES).default("INR"),
  amount: z.coerce
    .number()
    .finite()
    .max(100_000_000, "Contribution amount exceeds maximum limit."),
  frequency: z.enum(DONATION_FREQUENCIES).default("once"),
  fundId: z.string().trim().min(2).max(40).default("general"),
  fundLabel: z.string().trim().min(2, "Fund purpose is required.").max(140),
};

export function addCurrencyAmountIssues(
  data: {
    currency: "INR" | "USD";
    amount: number;
    city: string;
    phone: string;
    countryCode?: string;
  },
  ctx: z.RefinementCtx
): void {
  const min = data.currency === "USD" ? 10 : 100;
  if (data.amount < min) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["amount"],
      message:
        data.currency === "USD"
          ? "Minimum FCRA wire contribution is $10."
          : "Minimum INR contribution is ₹100.",
    });
  }
  if (data.currency === "INR") {
    const cleanCountry = (data.countryCode || "").trim().toUpperCase();
    const looksIndian =
      cleanCountry === "IN" ||
      data.phone.trim().startsWith("+91") ||
      !/^\+/.test(data.phone.trim());
    if (looksIndian && !isIndianMobileNumber(data.phone)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["phone"],
        message: "Enter a valid 10-digit Indian mobile number starting with 6–9 (+91).",
      });
    }
  }
  if (data.currency === "USD" && data.city.trim().length < 2) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["city"],
      message: "Country / City is required for FCRA international transfers.",
    });
  }
}

export const manualDonationSchema = z
  .object({
    receiptNo: z.string().trim().min(4).max(40).optional(),
    paymentRef: z
      .string()
      .trim()
      .min(6, "UTR / bank reference must be at least 6 characters.")
      .max(40, "UTR / bank reference cannot exceed 40 characters.")
      .refine((v) => UTR_FORMAT_RE.test(v), {
        message:
          "Enter a valid alphanumeric UTR / NEFT / SWIFT reference (at least 6 characters).",
      })
      .refine((v) => !SYNTHETIC_PREFIX_RE.test(v), {
        message:
          "Placeholder reference IDs are not allowed. Enter the real UTR from your payment app.",
      }),
    ...donorCommonFields,
    modeLabel: z.string().trim().min(2, "Payment mode is required.").max(120),
  })
  .superRefine(addCurrencyAmountIssues);

export type ManualDonationInput = z.infer<typeof manualDonationSchema>;
