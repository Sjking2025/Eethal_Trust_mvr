import { Router, type Request, type Response } from "express";
import {
  editDonationVerification,
  insertDonation,
  listDonationsForUser,
  maskPan,
  type BoundaryPayload,
} from "../../db/queries.ts";
import {
  asyncHandler,
  getRequestId,
  UnauthorizedError,
  ValidationError,
} from "../../lib/errors.ts";
import { donationVerificationSchema } from "../../lib/requestSchemas.ts";
import {
  requireAdmin,
  requireAuth,
  requireVerifiedIdentity,
  type AuthRequest,
} from "../../middleware/auth.ts";
import { createRateLimiter } from "../../middleware/rateLimit.ts";

function isPlainRecord(value: unknown): value is BoundaryPayload {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readBodyObject(req: Request): BoundaryPayload {
  const rawBody: unknown = req.body;
  return isPlainRecord(rawBody) ? rawBody : {};
}

function parsePositiveId(raw: string | string[] | undefined, entityName: string): number {
  const rawStr = Array.isArray(raw) ? raw[0] : raw;
  const parsed = Number(rawStr);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new ValidationError(`Invalid ${entityName} ID.`);
  }
  return parsed;
}

/**
 * Builds the Express router for donor-authenticated manual donation recording,
 * private receipt lookup, and staff verification.
 *
 * All write/read endpoints enforce verified authentication (`ADR-007`) so every
 * donation record carries verified `ownerUserId`, reachable contact info, and
 * sponsorship lineage with zero anonymous/unclaimed leakage.
 *
 * @returns Configured Express router mounted at application root
 * @nist ia-2 "Identification and authentication"
 * @nist ac-3 "Access enforcement"
 * @nist au-2 "Audit events"
 */
export function createDonationsRouter(): Router {
  const router = Router();

  const donationSubmitRateLimit = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 10,
    keyPrefix: "donations-submit",
  });

  router.post(
    "/api/donations",
    donationSubmitRateLimit,
    requireAuth,
    requireVerifiedIdentity,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      if (!req.dbUser || !req.authIdentity?.isVerified) {
        throw new UnauthorizedError("Verified donor session required to record a donation.");
      }

      const body = readBodyObject(req);
      const created = await insertDonation(body, req.dbUser.id, {
        actorUid: req.authIdentity.uid,
        requestId: getRequestId(req),
      });

      res.setHeader("Cache-Control", "no-store, private");
      res.setHeader("Location", `/api/donations/${created.id}`);
      res.status(201).json({ item: created });
    })
  );

  router.get(
    "/api/donations",
    requireAuth,
    requireVerifiedIdentity,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      if (!req.dbUser) {
        throw new UnauthorizedError();
      }
      res.setHeader("Cache-Control", "no-store, private");
      const rows = await listDonationsForUser(req.dbUser.id, Boolean(req.isAdmin));
      const shouldMaskPan = req.query["maskPan"] === "true";
      const items = shouldMaskPan
        ? rows.map((row) => ({ ...row, pan: maskPan(row.pan) }))
        : rows;
      res.json({ items });
    })
  );

  router.patch(
    "/api/donations/:id/verify",
    requireAdmin,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      const id = parsePositiveId(req.params["id"], "donation");
      const parsed = donationVerificationSchema.parse(readBodyObject(req));
      const updated = await editDonationVerification(
        id,
        parsed.verificationStatus,
        {
          actorUserId: req.dbUser?.id ?? null,
          actorUid: req.authIdentity?.uid ?? "",
          requestId: getRequestId(req),
        }
      );
      res.setHeader("Cache-Control", "no-store, private");
      res.json({ item: updated });
    })
  );

  return router;
}
