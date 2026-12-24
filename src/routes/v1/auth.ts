import { Router, type Response } from "express";
import { z } from "zod";
import {
  claimGuestRecordsTx,
  countUnclaimedForIdentity,
  listDonationsCursor,
  maskPan,
  writeAuditLog,
} from "../../db/queries.ts";
import { asyncHandler, getRequestId, UnauthorizedError } from "../../lib/errors.ts";
import {
  createRequireAuth,
  requireAuth,
  requireVerifiedIdentity,
  type AuthRequest,
} from "../../middleware/auth.ts";
import { createRateLimiter } from "../../middleware/rateLimit.ts";

const donationsQuerySchema = z.object({
  cursor: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  maskPan: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

const claimBodySchema = z
  .object({
    source: z.enum(["manual", "auto_after_login"]).optional(),
  })
  .optional();

function buildUserResponse(req: AuthRequest) {
  const identity = req.authIdentity;
  const dbUser = req.dbUser;
  const role = dbUser?.role ?? (req.isAdmin ? "admin" : "user");
  const isAdmin = Boolean(req.isAdmin);
  return {
    id: dbUser?.id ?? null,
    uid: identity?.uid ?? req.user?.uid ?? "",
    email: identity?.email ?? "",
    phone: identity?.phoneNumber ?? dbUser?.phone ?? "",
    displayName: dbUser?.displayName ?? "",
    role,
    emailVerified: Boolean(identity?.emailVerified),
    isVerified: Boolean(identity?.isVerified),
    isAdmin,
    isStaff: isAdmin || role === "staff",
    providerId: identity?.providerId ?? "firebase",
  };
}

/**
 * Mounts versioned v1 identity, receipt claiming, and donor receipt history endpoints.
 */
export function createAuthV1Router(): Router {
  const router = Router();
  const requireSessionAuth = createRequireAuth({ recordLogin: true });

  const sessionRateLimit = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 30,
    keyPrefix: "v1-auth-session",
  });

  const claimRateLimit = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 5,
    keyPrefix: "v1-auth-claim",
    keyFn: (req) => {
      const authReq = req as AuthRequest;
      return authReq.user?.uid || req.ip || "unknown";
    },
  });

  async function handleSessionSync(req: AuthRequest, res: Response): Promise<void> {
    if (!req.authIdentity || !req.user) {
      throw new UnauthorizedError();
    }

    const requestId = getRequestId(req);
    const unclaimedCount = req.authIdentity.isVerified
      ? await countUnclaimedForIdentity(
          req.authIdentity.email,
          req.authIdentity.emailVerified,
          req.authIdentity.phoneNumber
        ).catch((err) => {
          console.error(`[${requestId}] countUnclaimedForIdentity fallback to 0:`, err);
          return 0;
        })
      : 0;

    if (req.method === "POST") {
      await writeAuditLog({
        actorUserId: req.dbUser?.id ?? null,
        actorUid: req.authIdentity.uid,
        action: "auth.session_sync",
        resourceType: "user",
        resourceId: String(req.dbUser?.id ?? req.authIdentity.uid),
        requestId,
        metadata: {
          providerId: req.authIdentity.providerId,
          isVerified: req.authIdentity.isVerified,
        },
      }).catch((err) => {
        console.error(`[${requestId}] Failed to write auth.session_sync audit log:`, err);
      });
    }

    res.setHeader("Cache-Control", "no-store, private");
    res.status(200).json({
      data: {
        user: buildUserResponse(req),
        unclaimedCount,
      },
    });
  }

  router.post(
    "/api/v1/auth/session",
    sessionRateLimit,
    requireSessionAuth,
    asyncHandler(async (req, res) => {
      await handleSessionSync(req as AuthRequest, res);
    })
  );

  router.get(
    "/api/v1/auth/me",
    sessionRateLimit,
    requireAuth,
    asyncHandler(async (req, res) => {
      await handleSessionSync(req as AuthRequest, res);
    })
  );

  router.post(
    "/api/v1/auth/claim-donations",
    requireAuth,
    requireVerifiedIdentity,
    claimRateLimit,
    asyncHandler(async (req, res) => {
      const authReq = req as AuthRequest;
      if (!authReq.dbUser || !authReq.authIdentity) {
        throw new UnauthorizedError();
      }
      claimBodySchema.parse(req.body);

      const claimed = await claimGuestRecordsTx({
        userId: authReq.dbUser.id,
        uid: authReq.authIdentity.uid,
        email: authReq.authIdentity.email,
        emailVerified: authReq.authIdentity.emailVerified,
        phone: authReq.authIdentity.phoneNumber,
        requestId: getRequestId(req),
      });

      res.setHeader("Cache-Control", "no-store, private");
      res.status(200).json({
        data: {
          ...claimed,
          unclaimedCount: 0,
        },
      });
    })
  );

  router.get(
    "/api/v1/donations/mine",
    requireAuth,
    requireVerifiedIdentity,
    asyncHandler(async (req, res) => {
      const authReq = req as AuthRequest;
      if (!authReq.dbUser) {
        throw new UnauthorizedError();
      }

      const parsed = donationsQuerySchema.parse(req.query);
      const result = await listDonationsCursor({
        ownerUserId: authReq.dbUser.id,
        ...(parsed.cursor !== undefined ? { cursorId: parsed.cursor } : {}),
        limit: parsed.limit,
      });

      const items = parsed.maskPan
        ? result.items.map((item) => ({ ...item, pan: maskPan(item.pan) }))
        : result.items;

      res.setHeader("Cache-Control", "no-store, private");
      res.status(200).json({
        data: items,
        meta: {
          limit: parsed.limit,
          next_cursor: result.nextCursor,
        },
      });
    })
  );

  return router;
}
