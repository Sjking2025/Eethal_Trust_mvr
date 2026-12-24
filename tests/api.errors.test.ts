import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import {
  asyncHandler,
  ConflictError,
  DatabaseError,
  err,
  getUserMessage,
  mapPgErrorToAppError,
  NotFoundError,
  ok,
  RateLimitError,
  requestIdMiddleware,
  sendApiError,
  ServiceUnavailableError,
  terminalErrorMiddleware,
  ValidationError,
  withRetry,
} from "../src/lib/errors.ts";
import { GatewayCircuitOpenError } from "../src/payments/index.ts";
import { requireRow } from "../src/db/queryHelpers.ts";
import { securityHeadersMiddleware } from "../src/middleware/security.ts";
import {
  maskEmail,
  maskPhone,
  redactSensitiveText,
  sanitizeGatewayMetadata,
} from "../src/lib/pii.ts";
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

  it("maps PostgreSQL SQLSTATE codes cleanly and retries only transient faults", async () => {
    const dupErr = mapPgErrorToAppError({ code: "23505" }, "testDup");
    expect(dupErr).toBeInstanceOf(ConflictError);
    expect(dupErr.code).toBe("DUPLICATE_RECORD");
    expect(dupErr.statusCode).toBe(409);

    const fkErr = mapPgErrorToAppError(
      new Error("wrapped", { cause: { code: "23001" } }),
      "testFk"
    );
    expect(fkErr).toBeInstanceOf(ConflictError);
    expect(fkErr.code).toBe("FOREIGN_KEY_CONFLICT");

    const checkErr = mapPgErrorToAppError({ code: "23514" }, "testCheck");
    expect(checkErr).toBeInstanceOf(ValidationError);

    const truncErr = mapPgErrorToAppError({ code: "22001" }, "testTrunc");
    expect(truncErr).toBeInstanceOf(ValidationError);

    const rangeErr = mapPgErrorToAppError({ code: "22003" }, "testRange");
    expect(rangeErr).toBeInstanceOf(ValidationError);

    const lockErr = mapPgErrorToAppError({ code: "40001" }, "testLock");
    expect(lockErr).toBeInstanceOf(ServiceUnavailableError);

    const timeoutErr = mapPgErrorToAppError({ code: "57014" }, "testTimeout");
    expect(timeoutErr).toBeInstanceOf(ServiceUnavailableError);

    const connErr = mapPgErrorToAppError({ code: "08001" }, "testConn");
    expect(connErr).toBeInstanceOf(ServiceUnavailableError);

    expect(() => requireRow(undefined, "testRequireRow")).toThrow(DatabaseError);
    expect(() => requireRow(undefined, "testRequireRow")).toThrow(/expected database row/);
    expect(getUserMessage("MISSING_EXPECTED_ROW")).not.toContain("MISSING_EXPECTED_ROW");

    const controller = new AbortController();
    controller.abort();
    await expect(
      withRetry(async () => "never", { signal: controller.signal })
    ).rejects.toThrow();

    const unknownDbErr = mapPgErrorToAppError(
      new Error("SELECT * FROM secret_sql"),
      "testGeneric"
    );
    expect(unknownDbErr).toBeInstanceOf(DatabaseError);
    expect(unknownDbErr.message).not.toContain("secret_sql");

    expect(ok(42)).toEqual({ ok: true, value: 42 });
    expect(err(dupErr)).toEqual({ ok: false, error: dupErr });
    expect(getUserMessage("DUPLICATE_RECORD")).not.toContain("23505");
    expect(getUserMessage("GATEWAY_CIRCUIT_OPEN")).toContain("temporarily busy");
    expect(getUserMessage("GATEWAY_TIMEOUT")).toContain("timed out");
    expect(getUserMessage("PAYMENT_DECLINED")).toContain("declined");
    expect(getUserMessage("INVALID_SIGNATURE")).toContain("signature");

    let transientAttempts = 0;
    const sleepMock = vi.fn(async () => {});
    const recovered = await withRetry(
      async () => {
        transientAttempts += 1;
        if (transientAttempts < 3) {
          throw { code: "40001" };
        }
        return "settled";
      },
      { maxAttempts: 3, baseDelayMs: 10, sleep: sleepMock }
    );
    expect(recovered).toBe("settled");
    expect(sleepMock).toHaveBeenCalledTimes(2);

    let nonRetriedAttempts = 0;
    await expect(
      withRetry(
        async () => {
          nonRetriedAttempts += 1;
          throw dupErr;
        },
        { maxAttempts: 3, baseDelayMs: 10, sleep: sleepMock }
      )
    ).rejects.toBe(dupErr);
    expect(nonRetriedAttempts).toBe(1);
  });

  it("applies SEC headers and converts malformed JSON bodies via terminalErrorMiddleware", async () => {
    const app = express();
    app.disable("x-powered-by");
    app.use(requestIdMiddleware);
    app.use(securityHeadersMiddleware);
    app.use(express.json());
    app.post("/api/ping", (_req, res) => res.json({ ok: true }));
    app.get("/api/circuit-open", () => {
      throw new GatewayCircuitOpenError("razorpay", 42, ["billdesk", "paytm"]);
    });
    app.get("/api/rate-limit", () => {
      throw new RateLimitError(30);
    });
    app.get("/api/boom", () => {
      throw new Error("Gateway fault Bearer secret.jwt.token PAN ABCDE1234F");
    });
    app.use("/api", (req, res) => {
      sendApiError(res, new NotFoundError("Route", req.originalUrl), req);
    });
    app.use(terminalErrorMiddleware);

    const badJsonRes = await request(app)
      .post("/api/ping")
      .set("Content-Type", "application/json")
      .set("X-Forwarded-Proto", "https")
      .send('{"broken":');

    expect(badJsonRes.status).toBe(422);
    expect(badJsonRes.body.error.code).toBe("VALIDATION_ERROR");
    expect(badJsonRes.headers["x-content-type-options"]).toBe("nosniff");
    expect(badJsonRes.headers["x-frame-options"]).toBe("DENY");
    expect(badJsonRes.headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(badJsonRes.headers["x-dns-prefetch-control"]).toBe("off");
    expect(badJsonRes.headers["permissions-policy"]).toBe(
      "camera=(), microphone=(), geolocation=()"
    );
    expect(badJsonRes.headers["cross-origin-opener-policy"]).toBe(
      "same-origin-allow-popups"
    );
    expect(badJsonRes.headers["cross-origin-resource-policy"]).toBe("same-site");
    expect(badJsonRes.headers["content-security-policy"]).toBe(
      "frame-ancestors 'none'; base-uri 'self'"
    );
    expect(badJsonRes.headers["strict-transport-security"]).toBe(
      "max-age=31536000; includeSubDomains"
    );
    expect(badJsonRes.headers["x-powered-by"]).toBeUndefined();

    const api404 = await request(app).get("/api/nonexistent");
    expect(api404.status).toBe(404);
    expect(api404.body.error.code).toBe("NOT_FOUND");

    const circuitRes = await request(app).get("/api/circuit-open");
    expect(circuitRes.status).toBe(503);
    expect(circuitRes.headers["retry-after"]).toBe("42");
    expect(circuitRes.body.error.code).toBe("GATEWAY_CIRCUIT_OPEN");
    expect(circuitRes.body.error.details.alternatives).toEqual(["billdesk", "paytm"]);

    const limitRes = await request(app).get("/api/rate-limit");
    expect(limitRes.status).toBe(429);
    expect(limitRes.headers["retry-after"]).toBe("30");
    expect(limitRes.body.error.code).toBe("RATE_LIMITED");

    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const boomRes = await request(app).get("/api/boom");
      expect(boomRes.status).toBe(500);
      expect(boomRes.body.error.code).toBe("INTERNAL_ERROR");
      expect(boomRes.body.error.message).not.toContain("ABCDE1234F");
      const logged = String(consoleSpy.mock.calls[0]?.[0] ?? "");
      expect(logged).toContain("[REDACTED_TOKEN]");
      expect(logged).toContain("[REDACTED_PAN]");
      expect(logged).not.toContain("ABCDE1234F");
      expect(logged).not.toContain("secret.jwt.token");
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it("redacts gateway secrets and masks PII before DB persistence or logging", () => {
    expect(maskEmail("donor@example.org")).toBe("d***@example.org");
    expect(maskPhone("+91 98765 43210")).toBe("********3210");
    expect(
      redactSensitiveText(
        "Failed PAN ABCDE1234F auth Bearer xyz123 callback https://x.in/cb?signature=abc&ok=1"
      )
    ).toBe(
      "Failed PAN [REDACTED_PAN] auth Bearer [REDACTED_TOKEN] callback https://x.in/cb?signature=[REDACTED]&ok=1"
    );

    const sanitized = sanitizeGatewayMetadata({
      orderId: "order_123",
      card_number: "4111111111111111",
      cvv: "999",
      signature: "hmac_secret",
      nested: {
        pan: "ABCDE1234F",
        vpa: "asha@okaxis",
        phone: "+919876543210",
        deep1: { deep2: { deep3: { tooDeep: true } } },
      },
    });

    expect(sanitized["orderId"]).toBe("order_123");
    expect(sanitized["card_number"]).toBe("[REDACTED]");
    expect(sanitized["cvv"]).toBe("[REDACTED]");
    expect(sanitized["signature"]).toBe("[REDACTED]");
    expect((sanitized["nested"] as Record<string, unknown>)["pan"]).toBe("******234F");
    expect((sanitized["nested"] as Record<string, unknown>)["vpa"]).toBe("a***@okaxis");
    expect((sanitized["nested"] as Record<string, unknown>)["phone"]).toBe("********3210");
  });
});
