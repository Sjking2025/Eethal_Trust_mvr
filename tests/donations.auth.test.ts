import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DecodedIdToken } from "firebase-admin/auth";

const {
  verifyIdTokenMock,
  upsertIdentityUserMock,
  insertDonationMock,
  listDonationsForUserMock,
  editDonationVerificationMock,
  isAdminUserMock,
  writeAuditLogMock,
} = vi.hoisted(() => ({
  verifyIdTokenMock: vi.fn(),
  upsertIdentityUserMock: vi.fn(),
  insertDonationMock: vi.fn(),
  listDonationsForUserMock: vi.fn(),
  editDonationVerificationMock: vi.fn(),
  isAdminUserMock: vi.fn(),
  writeAuditLogMock: vi.fn(),
}));

vi.mock("../src/lib/firebase-admin.ts", () => ({
  BOOTSTRAPPED_ADMIN_EMAIL: "dna.callus@gmail.com",
  adminAuth: {
    verifyIdToken: verifyIdTokenMock,
  },
}));

vi.mock("../src/lib/firebase.js", () => ({
  auth: {
    authStateReady: vi.fn(async () => undefined),
    currentUser: null,
  },
  db: {},
  handleFirestoreError: vi.fn(),
  OperationType: { CREATE: "create", LIST: "list" },
}));

vi.mock("../src/db/queries.ts", async () => {
  const actual = await vi.importActual<typeof import("../src/db/queries.ts")>(
    "../src/db/queries.ts"
  );
  return {
    ...actual,
    upsertIdentityUser: upsertIdentityUserMock,
    insertDonation: insertDonationMock,
    listDonationsForUser: listDonationsForUserMock,
    editDonationVerification: editDonationVerificationMock,
    isAdminUser: isAdminUserMock,
    writeAuditLog: writeAuditLogMock,
  };
});

import { requestIdMiddleware, terminalErrorMiddleware } from "../src/lib/errors.ts";
import { createDonationsRouter } from "../src/routes/v1/donations.ts";
import { saveDonationCloud } from "../src/lib/trustStore.js";

function buildTestApp() {
  const app = express();
  app.use(requestIdMiddleware);
  app.use(express.json());
  app.use(createDonationsRouter());
  app.use(terminalErrorMiddleware);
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
    id: 77,
    uid: "uid-donor-1",
    email: "donor@example.org",
    displayName: "Meena Sundaram",
    role: "user",
    createdAt: new Date("2026-12-25T00:00:00.000Z"),
    updatedAt: new Date("2026-12-25T00:00:00.000Z"),
    ...overrides,
  };
}

describe("ADR-007 Mandatory Verified Auth on Donations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    writeAuditLogMock.mockResolvedValue(undefined);
    isAdminUserMock.mockResolvedValue(false);
    upsertIdentityUserMock.mockResolvedValue(makeDbUser());
  });

  it("rejects unauthenticated POST /api/donations with 401 UNAUTHORIZED", async () => {
    const res = await request(buildTestApp())
      .post("/api/donations")
      .send({ amount: 1850, paymentRef: "435812349876" });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
    expect(insertDonationMock).not.toHaveBeenCalled();
  });

  it("rejects unverified email sessions on POST /api/donations with 403 EMAIL_NOT_VERIFIED", async () => {
    verifyIdTokenMock.mockResolvedValue(
      makeDecodedToken({
        uid: "uid-unverified",
        sub: "uid-unverified",
        email_verified: false,
        firebase: { identities: {}, sign_in_provider: "password" },
      })
    );
    upsertIdentityUserMock.mockResolvedValue(makeDbUser({ id: 88, uid: "uid-unverified" }));

    const res = await request(buildTestApp())
      .post("/api/donations")
      .set("Authorization", "Bearer valid-unverified-token")
      .send({ amount: 1850, paymentRef: "435812349876" });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("EMAIL_NOT_VERIFIED");
    expect(insertDonationMock).not.toHaveBeenCalled();
  });

  it("accepts verified donor donations on POST /api/donations and binds ownerUserId", async () => {
    verifyIdTokenMock.mockResolvedValue(makeDecodedToken());
    insertDonationMock.mockResolvedValue({
      id: 901,
      receiptNo: "ET/2026-27/0901",
      paymentRef: "435812349876",
      ownerUserId: 77,
      donorName: "Meena Sundaram",
      email: "donor@example.org",
      phone: "+91 98200 12345",
      pan: "ABCDE1234F",
      city: "",
      currency: "INR",
      amount: 22000,
      frequency: "once",
      fundId: "general",
      fundLabel: "Full Year Scholarship",
      modeLabel: "Direct UPI Transfer (QR / VPA)",
      verificationStatus: "Pending UTR",
    });

    const res = await request(buildTestApp())
      .post("/api/donations")
      .set("Authorization", "Bearer valid-verified-token")
      .send({
        receiptNo: "ET/2026-27/0901",
        paymentRef: "435812349876",
        donorName: "Meena Sundaram",
        email: "donor@example.org",
        phone: "+91 98200 12345",
        pan: "ABCDE1234F",
        city: "",
        currency: "INR",
        amount: 22000,
        frequency: "once",
        fundId: "general",
        fundLabel: "Full Year Scholarship",
        modeLabel: "Direct UPI Transfer (QR / VPA)",
      });

    expect(res.status).toBe(201);
    expect(res.headers["cache-control"]).toBe("no-store, private");
    expect(res.headers["location"]).toBe("/api/donations/901");
    expect(res.body.item.ownerUserId).toBe(77);
    expect(insertDonationMock).toHaveBeenCalledWith(
      expect.objectContaining({ paymentRef: "435812349876" }),
      77,
      expect.objectContaining({ actorUid: "uid-donor-1" })
    );
  });

  it("masks PAN on GET /api/donations?maskPan=true for verified donors", async () => {
    verifyIdTokenMock.mockResolvedValue(makeDecodedToken());
    listDonationsForUserMock.mockResolvedValue([
      {
        id: 901,
        receiptNo: "ET/2026-27/0901",
        pan: "ABCDE1234F",
        amount: 22000,
      },
    ]);

    const res = await request(buildTestApp())
      .get("/api/donations?maskPan=true")
      .set("Authorization", "Bearer valid-verified-token");

    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store, private");
    expect(res.body.items[0].pan).toBe("******234F");
  });

  it("fails fast on saveDonationCloud when no verified uid is supplied", async () => {
    await expect(saveDonationCloud({ amount: 1850 }, "")).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
    });
  });
});
