import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DecodedIdToken } from "firebase-admin/auth";

const {
  verifyIdTokenMock,
  upsertIdentityUserMock,
  countUnclaimedMock,
  claimGuestRecordsTxMock,
  listDonationsCursorMock,
  isAdminUserMock,
  writeAuditLogMock,
} = vi.hoisted(() => ({
  verifyIdTokenMock: vi.fn(),
  upsertIdentityUserMock: vi.fn(),
  countUnclaimedMock: vi.fn(),
  claimGuestRecordsTxMock: vi.fn(),
  listDonationsCursorMock: vi.fn(),
  isAdminUserMock: vi.fn(),
  writeAuditLogMock: vi.fn(),
}));

vi.mock("../src/lib/firebase-admin.ts", () => ({
  BOOTSTRAPPED_ADMIN_EMAIL: "dna.callus@gmail.com",
  adminAuth: {
    verifyIdToken: verifyIdTokenMock,
  },
}));

vi.mock("../src/db/queries.ts", async () => {
  const actual = await vi.importActual<typeof import("../src/db/queries.ts")>(
    "../src/db/queries.ts"
  );
  return {
    ...actual,
    upsertIdentityUser: upsertIdentityUserMock,
    countUnclaimedForIdentity: countUnclaimedMock,
    claimGuestRecordsTx: claimGuestRecordsTxMock,
    listDonationsCursor: listDonationsCursorMock,
    isAdminUser: isAdminUserMock,
    writeAuditLog: writeAuditLogMock,
  };
});

import { requestIdMiddleware } from "../src/lib/errors.ts";
import { createAuthV1Router } from "../src/routes/v1/auth.ts";
import { extractAuthIdentity } from "../src/middleware/auth.ts";
import { maskPan, normalizePhoneTail10 } from "../src/db/queries.ts";

function buildTestApp() {
  const app = express();
  app.use(requestIdMiddleware);
  app.use(express.json());
  app.use(createAuthV1Router());
  return app;
}

function makeDecodedToken(overrides: Partial<DecodedIdToken> = {}): DecodedIdToken {
  return {
    aud: "eethal-trust-2026",
    auth_time: 1_700_000_000,
    exp: 1_900_000_000,
    firebase: {
      identities: {},
      sign_in_provider: "google.com",
    },
    iat: 1_700_000_000,
    iss: "https://securetoken.google.com/eethal-trust-2026",
    sub: "uid-donor-1",
    uid: "uid-donor-1",
    email: "donor@example.org",
    email_verified: true,
    ...overrides,
  } as DecodedIdToken;
}

function makeDbUser(overrides: Record<string, unknown> = {}) {
  return {
    id: 42,
    uid: "uid-donor-1",
    email: "donor@example.org",
    phone: "",
    displayName: "Asha",
    role: "user",
    emailVerified: true,
    authProvider: "google.com",
    lastLoginAt: new Date("2026-12-25T00:00:00Z"),
    createdAt: new Date("2026-12-25T00:00:00Z"),
    updatedAt: new Date("2026-12-25T00:00:00Z"),
    ...overrides,
  };
}

describe("Identity & Privacy Helpers", () => {
  it("normalizes valid 10+ digit phones and rejects short prefixes", () => {
    expect(normalizePhoneTail10("+91 98765 43210")).toBe("9876543210");
    expect(normalizePhoneTail10("09876543210")).toBe("9876543210");
    expect(normalizePhoneTail10("12345")).toBeNull();
  });

  it("masks PAN numbers cleanly without exposing full tax ID", () => {
    expect(maskPan("abcde1234f")).toBe("******234F");
    expect(maskPan("")).toBe("");
    expect(maskPan("123")).toBe("****");
  });

  it("never grants bootstrapped admin to unverified email tokens", () => {
    const id = extractAuthIdentity(
      makeDecodedToken({
        email: "dna.callus@gmail.com",
        email_verified: false,
      })
    );
    expect(id.isBootstrappedAdmin).toBe(false);
    expect(id.isVerified).toBe(false);
  });

  it("marks Phone OTP users as verified identities", () => {
    const id = extractAuthIdentity(
      makeDecodedToken({
        uid: "phone-uid-1",
        email: undefined,
        email_verified: false,
        phone_number: "+919876543210",
        firebase: { identities: {}, sign_in_provider: "phone" },
      })
    );
    expect(id.isVerified).toBe(true);
    expect(id.providerId).toBe("phone");
  });
});

describe("Auth v1 API Routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    writeAuditLogMock.mockResolvedValue({ id: 1 });
    isAdminUserMock.mockResolvedValue(false);
  });

  it("rejects unauthenticated requests with 401 and request_id envelope", async () => {
    const app = buildTestApp();
    const res = await request(app).post("/api/v1/auth/session");

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
    expect(typeof res.body.error.request_id).toBe("string");
  });

  it("blocks unverified email users from claiming or reading receipts", async () => {
    const app = buildTestApp();
    verifyIdTokenMock.mockResolvedValue(
      makeDecodedToken({
        uid: "uid-unverified",
        email: "newuser@example.org",
        email_verified: false,
        firebase: { identities: {}, sign_in_provider: "password" },
      })
    );
    upsertIdentityUserMock.mockResolvedValue(
      makeDbUser({ id: 11, uid: "uid-unverified", emailVerified: false, authProvider: "password" })
    );

    const sessionRes = await request(app)
      .post("/api/v1/auth/session")
      .set("Authorization", "Bearer valid-token");
    expect(sessionRes.status).toBe(200);
    expect(sessionRes.body.data.user.isVerified).toBe(false);
    expect(sessionRes.body.data.unclaimedCount).toBe(0);

    const claimRes = await request(app)
      .post("/api/v1/auth/claim-donations")
      .set("Authorization", "Bearer valid-token")
      .send({ source: "manual" });
    expect(claimRes.status).toBe(403);
    expect(claimRes.body.error.code).toBe("EMAIL_NOT_VERIFIED");

    const mineRes = await request(app)
      .get("/api/v1/donations/mine")
      .set("Authorization", "Bearer valid-token");
    expect(mineRes.status).toBe(403);
    expect(mineRes.body.error.code).toBe("EMAIL_NOT_VERIFIED");
  });

  it("syncs session, claims guest receipts idempotently, and enforces claim rate limits", async () => {
    const app = buildTestApp();
    verifyIdTokenMock.mockResolvedValue(makeDecodedToken());
    upsertIdentityUserMock.mockResolvedValue(makeDbUser());
    countUnclaimedMock.mockResolvedValue(2);
    claimGuestRecordsTxMock.mockResolvedValue({
      claimedDonations: 2,
      claimedEnquiries: 1,
    });

    const sessionRes = await request(app)
      .post("/api/v1/auth/session")
      .set("Authorization", "Bearer verified-token");
    expect(sessionRes.status).toBe(200);
    expect(sessionRes.headers["cache-control"]).toBe("no-store, private");
    expect(sessionRes.body.data.user.isVerified).toBe(true);
    expect(sessionRes.body.data.unclaimedCount).toBe(2);

    const firstClaim = await request(app)
      .post("/api/v1/auth/claim-donations")
      .set("Authorization", "Bearer verified-token")
      .send({ source: "manual" });
    expect(firstClaim.status).toBe(200);
    expect(firstClaim.headers["cache-control"]).toBe("no-store, private");
    expect(firstClaim.body.data).toEqual({
      claimedDonations: 2,
      claimedEnquiries: 1,
      unclaimedCount: 0,
    });

    // Exhaust 5/min claim limit -> 6th returns 429
    for (let i = 0; i < 4; i += 1) {
      const okRes = await request(app)
        .post("/api/v1/auth/claim-donations")
        .set("Authorization", "Bearer verified-token")
        .send({});
      expect(okRes.status).toBe(200);
    }

    const rateLimited = await request(app)
      .post("/api/v1/auth/claim-donations")
      .set("Authorization", "Bearer verified-token")
      .send({});
    expect(rateLimited.status).toBe(429);
    expect(rateLimited.body.error.code).toBe("RATE_LIMITED");
  });

  it("paginates verified donor receipts and masks PAN when requested", async () => {
    const app = buildTestApp();
    verifyIdTokenMock.mockResolvedValue(makeDecodedToken());
    upsertIdentityUserMock.mockResolvedValue(makeDbUser());
    listDonationsCursorMock.mockResolvedValue({
      items: [
        {
          id: 99,
          receiptNo: "ET-80G-2026-099",
          paymentRef: "pay_1",
          ownerUserId: 42,
          donorName: "Asha",
          email: "donor@example.org",
          phone: "+919876543210",
          pan: "ABCDE1234F",
          city: "Chennai",
          currency: "INR",
          amount: 1850,
          frequency: "once",
          fundId: "general",
          fundLabel: "Where Needed Most",
          modeLabel: "Razorpay",
          verificationStatus: "Verified",
          createdAt: new Date("2026-12-25T00:00:00Z"),
        },
      ],
      nextCursor: 88,
    });

    const badQuery = await request(app)
      .get("/api/v1/donations/mine?limit=999")
      .set("Authorization", "Bearer verified-token");
    expect(badQuery.status).toBe(422);
    expect(badQuery.body.error.code).toBe("VALIDATION_ERROR");

    const okRes = await request(app)
      .get("/api/v1/donations/mine?limit=1&maskPan=true")
      .set("Authorization", "Bearer verified-token");
    expect(okRes.status).toBe(200);
    expect(okRes.headers["cache-control"]).toBe("no-store, private");
    expect(okRes.body.data[0].pan).toBe("******234F");
    expect(okRes.body.meta).toEqual({ limit: 1, next_cursor: 88 });
  });
});
