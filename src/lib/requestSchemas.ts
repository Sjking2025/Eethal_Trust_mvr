import { z } from "zod";
import {
  DONATION_VERIFICATION_STATUSES,
  ENQUIRY_STATUSES,
  STAFF_ROLES,
} from "../db/schema.ts";

export const enquiryCreateSchema = z.object({
  ticketId: z.string().trim().min(4).max(30),
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(120),
  email: z.string().trim().email("Enter a valid email address.").max(160),
  phone: z
    .string()
    .trim()
    .max(32)
    .refine((v) => v.replace(/\D/g, "").length >= 8 && v.replace(/\D/g, "").length <= 15, {
      message: "Enter a valid 8–15 digit phone / WhatsApp number.",
    }),
  topic: z.string().trim().min(2).max(80).default("General Enquiry"),
  message: z
    .string()
    .trim()
    .min(10, "Message must be at least 10 characters.")
    .max(1500),
});

export const enquiryStatusSchema = z.object({
  status: z.enum(ENQUIRY_STATUSES),
});

export const donationVerificationSchema = z.object({
  verificationStatus: z.enum(DONATION_VERIFICATION_STATUSES),
});

export const staffCreateSchema = z.object({
  email: z.string().trim().email("Enter a valid staff email address.").max(160),
  displayName: z.string().trim().max(120).optional().default(""),
  role: z.enum(STAFF_ROLES).default("staff"),
});

export const staffUpdateSchema = z.object({
  displayName: z.string().trim().max(120).optional(),
  role: z.enum(STAFF_ROLES).default("staff"),
});
