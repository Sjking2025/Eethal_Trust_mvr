import "dotenv/config";
import express, { type NextFunction, type Request, type Response } from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  deleteMediaItem,
  deleteSocialPost,
  deleteSponsor,
  deleteTestimonial,
  deleteVoucher,
  demoteStaffById,
  editDonationVerification,
  editEnquiryStatus,
  editMediaItem,
  editSocialPost,
  editSponsor,
  editTestimonial,
  editVoucher,
  insertDonation,
  insertEnquiry,
  insertMediaItem,
  insertSocialPost,
  insertSponsor,
  insertTestimonial,
  insertVoucher,
  listDonationsForUser,
  listEnquiriesForUser,
  listMediaItems,
  listSocialPosts,
  listSponsors,
  listStaffUsers,
  listTestimonials,
  listVouchers,
  maskPan,
  updateStaffRole,
  upsertStaffByEmail,
  type BoundaryPayload,
} from "./src/db/queries.ts";
import {
  optionalAuth,
  requireAdmin,
  requireAuth,
  requireVerifiedIdentity,
  type AuthRequest,
} from "./src/middleware/auth.ts";
import {
  asyncHandler,
  getRequestId,
  NotFoundError,
  requestIdMiddleware,
  sendApiError,
  terminalErrorMiddleware,
  UnauthorizedError,
  ValidationError,
} from "./src/lib/errors.ts";
import {
  donationVerificationSchema,
  enquiryCreateSchema,
  enquiryStatusSchema,
  staffCreateSchema,
  staffUpdateSchema,
} from "./src/lib/requestSchemas.ts";
import { createRateLimiter } from "./src/middleware/rateLimit.ts";
import { securityHeadersMiddleware } from "./src/middleware/security.ts";
import { createAuthV1Router } from "./src/routes/v1/auth.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const donationSubmitRateLimit = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 10,
  keyPrefix: "donations-submit",
});

const enquirySubmitRateLimit = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 10,
  keyPrefix: "enquiries-submit",
});

const app = express();
app.disable("x-powered-by");
if (process.env["TRUST_PROXY"] === "1" || process.env["TRUST_PROXY"] === "true") {
  app.set("trust proxy", 1);
}
app.use(requestIdMiddleware);
app.use(securityHeadersMiddleware);
app.use(express.json({ limit: "1mb" }));
app.use(createAuthV1Router());

function parseIdOrThrow(
  raw: string | string[] | undefined,
  entityName: string
): number {
  const s = Array.isArray(raw) ? raw[0] : raw;
  const n = Number(s);
  if (!Number.isInteger(n) || n <= 0) {
    throw new ValidationError(`Invalid ${entityName} ID.`);
  }
  return n;
}

function isPlainRecord(value: unknown): value is BoundaryPayload {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readBodyObject(req: Request): BoundaryPayload {
  const rawBody: unknown = req.body;
  return isPlainRecord(rawBody) ? rawBody : {};
}

function registerPublicListRoute<T>(
  routePath: string,
  listItems: () => Promise<T[]>
): void {
  app.get(
    routePath,
    asyncHandler(async (_req: Request, res: Response) => {
      const rows = await listItems();
      res.json({ items: rows });
    })
  );
}

interface CrudRouteConfig<TItem, TDeleted = TItem> {
  basePath: string;
  entityName: string;
  create: (payload: BoundaryPayload, userId?: number) => Promise<TItem>;
  update: (id: number, payload: BoundaryPayload) => Promise<TItem | null>;
  remove: (id: number) => Promise<TDeleted | null>;
}

function registerAdminCrudRoutes<TItem, TDeleted = TItem>(
  config: CrudRouteConfig<TItem, TDeleted>
): void {
  const { basePath, entityName, create, update, remove } = config;

  app.post(
    basePath,
    requireAdmin,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      const created = await create(readBodyObject(req), req.dbUser?.id);
      res.status(201).json({ item: created });
    })
  );

  app.put(
    `${basePath}/:id`,
    requireAdmin,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      const id = parseIdOrThrow(req.params["id"], entityName);
      const updated = await update(id, readBodyObject(req));
      if (!updated) {
        throw new NotFoundError(entityName, id);
      }
      res.json({ item: updated });
    })
  );

  app.delete(
    `${basePath}/:id`,
    requireAdmin,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      const id = parseIdOrThrow(req.params["id"], entityName);
      const deleted = await remove(id);
      if (!deleted) {
        throw new NotFoundError(entityName, id);
      }
      res.json({ ok: true });
    })
  );
}

// ── Health check (no eager DB probe) ──
app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// ── Auth user sync & role check ──
app.get("/api/auth/me", requireAuth, (req: AuthRequest, res: Response) => {
  res.setHeader("Cache-Control", "no-store, private");
  res.json({
    uid: req.user?.uid,
    email: req.authIdentity?.email ?? req.user?.email ?? "",
    phone: req.authIdentity?.phoneNumber ?? "",
    emailVerified: Boolean(req.authIdentity?.emailVerified ?? req.user?.email_verified),
    isVerified: Boolean(req.authIdentity?.isVerified),
    isAdmin: Boolean(req.isAdmin),
    isStaff: Boolean(req.isAdmin || req.dbUser?.role === "staff"),
    role: req.dbUser?.role ?? "user",
    providerId: req.authIdentity?.providerId ?? "firebase",
    id: req.dbUser?.id ?? null,
  });
});

// ── Public Read Endpoints ──
registerPublicListRoute("/api/public/vouchers", listVouchers);
registerPublicListRoute("/api/public/sponsors", listSponsors);
registerPublicListRoute("/api/public/media", listMediaItems);
registerPublicListRoute("/api/public/social", listSocialPosts);
registerPublicListRoute("/api/public/testimonials", listTestimonials);

// ── Donations (public submit w/ optional auth; private read) ──
app.post(
  "/api/donations",
  donationSubmitRateLimit,
  optionalAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = readBodyObject(req);
    // Attach ownership immediately ONLY for verified donor identities; unverified email accounts
    // stay unclaimed until email verification + explicit /api/v1/auth/claim-donations.
    const verifiedOwnerId =
      req.authIdentity?.isVerified && req.dbUser ? req.dbUser.id : undefined;

    const created = await insertDonation(body, verifiedOwnerId, {
      actorUid: req.authIdentity?.uid ?? "",
      requestId: getRequestId(req),
    });
    res.setHeader("Cache-Control", "no-store, private");
    res.status(201).json({ item: created });
  })
);

app.get(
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

app.patch(
  "/api/donations/:id/verify",
  requireAdmin,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseIdOrThrow(req.params["id"], "donation");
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
    res.json({ item: updated });
  })
);

// ── Enquiries (public submit w/ optional auth; private read) ──
app.post(
  "/api/enquiries",
  enquirySubmitRateLimit,
  optionalAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = enquiryCreateSchema.parse(readBodyObject(req));
    const verifiedOwnerId =
      req.authIdentity?.isVerified && req.dbUser ? req.dbUser.id : undefined;
    const created = await insertEnquiry(parsed, verifiedOwnerId);
    res.status(201).json({ item: created });
  })
);

app.get(
  "/api/enquiries",
  requireAuth,
  requireVerifiedIdentity,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!req.dbUser) {
      throw new UnauthorizedError();
    }
    res.setHeader("Cache-Control", "no-store, private");
    const rows = await listEnquiriesForUser(req.dbUser.id, Boolean(req.isAdmin));
    res.json({ items: rows });
  })
);

app.patch(
  "/api/enquiries/:id/status",
  requireAdmin,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseIdOrThrow(req.params["id"], "enquiry");
    const parsed = enquiryStatusSchema.parse(readBodyObject(req));
    const updated = await editEnquiryStatus(id, parsed.status);
    if (!updated) {
      throw new NotFoundError("Enquiry", id);
    }
    res.json({ item: updated });
  })
);

// ── Admin CMS CRUD Endpoints ──
registerAdminCrudRoutes({
  basePath: "/api/vouchers",
  entityName: "Voucher",
  create: insertVoucher,
  update: editVoucher,
  remove: deleteVoucher,
});

registerAdminCrudRoutes({
  basePath: "/api/sponsors",
  entityName: "Sponsor",
  create: insertSponsor,
  update: editSponsor,
  remove: deleteSponsor,
});

registerAdminCrudRoutes({
  basePath: "/api/media",
  entityName: "Media item",
  create: insertMediaItem,
  update: editMediaItem,
  remove: deleteMediaItem,
});

registerAdminCrudRoutes({
  basePath: "/api/social",
  entityName: "Social post",
  create: insertSocialPost,
  update: editSocialPost,
  remove: deleteSocialPost,
});

registerAdminCrudRoutes({
  basePath: "/api/testimonials",
  entityName: "Testimonial",
  create: (payload) => insertTestimonial(payload),
  update: editTestimonial,
  remove: deleteTestimonial,
});

// ── Admin CMS: Staff Team ──
app.get(
  "/api/admins",
  requireAdmin,
  asyncHandler(async (_req: AuthRequest, res: Response) => {
    const rows = await listStaffUsers();
    res.json({ items: rows });
  })
);

app.post(
  "/api/admins",
  requireAdmin,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = staffCreateSchema.parse(readBodyObject(req));
    const created = await upsertStaffByEmail(
      parsed.email,
      parsed.displayName,
      parsed.role
    );
    res.status(201).json({ item: created });
  })
);

app.put(
  "/api/admins/:id",
  requireAdmin,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseIdOrThrow(req.params["id"], "staff");
    const parsed = staffUpdateSchema.parse(readBodyObject(req));
    const updated = await updateStaffRole(id, parsed.role, parsed.displayName);
    if (!updated) {
      throw new NotFoundError("Staff account", id);
    }
    res.json({ item: updated });
  })
);

app.delete(
  "/api/admins/:id",
  requireAdmin,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = parseIdOrThrow(req.params["id"], "staff");
    const updated = await demoteStaffById(id);
    if (!updated) {
      throw new NotFoundError("Staff account", id);
    }
    res.json({ ok: true });
  })
);

// ── Vite dev middleware or production static serving ──
const isProduction = process.env["NODE_ENV"] === "production";
const port = Number(process.env["PORT"] || 3000);

async function startServer(): Promise<void> {
  app.use("/api", (req: Request, res: Response) => {
    sendApiError(res, new NotFoundError("Route", req.originalUrl), req);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "spa",
    });
    // HMR WebSocket is disabled in this preview environment; preserve Vite's
    // CSS/module helpers while skipping the failing WebSocket connect call.
    app.get("/@vite/client", async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await vite.transformRequest("/@vite/client");
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code
          .replace(
            "transport.connect(createHMRHandler(handleMessage));",
            "/* HMR WebSocket disabled */"
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            "else return;"
          );
        res.status(200).type("application/javascript").send(patched);
      } catch (err) {
        console.warn("[vite] Failed to transform /@vite/client:", err);
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.use((req: Request, res: Response) => {
      if (req.method === "GET" && !req.path.startsWith("/api/")) {
        res.sendFile(path.join(distPath, "index.html"));
        return;
      }
      sendApiError(res, new NotFoundError("Route", req.path), req);
    });
  }

  app.use(terminalErrorMiddleware);

  app.listen(port, "0.0.0.0", () => {
    console.log(`Eethal Trust server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err: unknown) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
