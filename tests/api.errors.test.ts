import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import {
  asyncHandler,
  NotFoundError,
  requestIdMiddleware,
  sendApiError,
  ValidationError,
} from "../src/lib/errors.ts";
import {
  donationVerificationSchema,
  enquiryCreateSchema,
  enquiryStatusSchema,
  staffCreateSchema,
} from "../src/lib/requestSchemas.ts";

describe("Unified API Error Envelopes & Request Schemas", () => {
  it("validates enquiry creation, enquiry status, donation verify, and staff payloads with Zod", () => {
    const validEnquiry = enquiryCreateSchema.parse({
      ticketId: "ENQ-10001",
      name: "Karthik",
      email: "karthik@example.org",
      phone: "+91 98400 12345",
      topic: "CSR Partnership",
      message: "Would like to sponsor midday meals for 100 students.",
    });
    expect(validEnquiry.ticketId).toBe("ENQ-10001");

    expect(() =>
      enquiryCreateSchema.parse({
        ticketId: "ENQ-1",
        name: "A",
        email: "bad",
        phone: "123",
        message: "short",
      })
    ).toThrow();

    expect(enquiryStatusSchema.parse({ status: "Replied" }).status).toBe("Replied");
    expect(() => enquiryStatusSchema.parse({ status: "Unknown" })).toThrow();

    expect(
      donationVerificationSchema.parse({ verificationStatus: "Verified" })
        .verificationStatus
    ).toBe("Verified");
    expect(() =>
      donationVerificationSchema.parse({ verificationStatus: "FakeStatus" })
    ).toThrow();

    expect(
      staffCreateSchema.parse({ email: "staff@eethal.org", role: "staff" }).role
    ).toBe("staff");
    expect(() => staffCreateSchema.parse({ email: "not-an-email" })).toThrow();
  });

  it("formats ValidationError, NotFoundError, and ZodError into standard { error: { code, message, request_id } } envelopes", async () => {
    const app = express();
    app.use(requestIdMiddleware);
    app.use(express.json());

    app.post(
      "/test/enquiries",
      asyncHandler(async (req, res) => {
        const parsed = enquiryCreateSchema.parse(req.body);
        res.status(201).json({ item: parsed });
      })
    );

    app.get(
      "/test/items/:id",
      asyncHandler(async (req, res) => {
        const n = Number(req.params["id"]);
        if (!Number.isInteger(n) || n <= 0) {
          throw new ValidationError("Invalid Item ID.");
        }
        throw new NotFoundError("Item", n);
      })
    );

    app.use((req, res) => {
      sendApiError(res, new NotFoundError("Route", req.path), req);
    });

    const zodRes = await request(app).post("/test/enquiries").send({ name: "X" });
    expect(zodRes.status).toBe(422);
    expect(zodRes.body.error.code).toBe("VALIDATION_ERROR");
    expect(typeof zodRes.body.error.request_id).toBe("string");
    expect(Array.isArray(zodRes.body.error.details)).toBe(true);

    const badIdRes = await request(app).get("/test/items/abc");
    expect(badIdRes.status).toBe(422);
    expect(badIdRes.body.error.code).toBe("VALIDATION_ERROR");

    const notFoundRes = await request(app).get("/test/items/99");
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body.error.code).toBe("NOT_FOUND");
  });
});
