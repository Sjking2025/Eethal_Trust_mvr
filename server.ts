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
import { requestIdMiddleware } from "./src/lib/errors.ts";
import { createAuthV1Router } from "./src/routes/v1/auth.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(requestIdMiddleware);
app.use(express.json({ limit: "1mb" }));
app.use(createAuthV1Router());

function parseId(raw: string | string[] | undefined): number | null {
  const s = Array.isArray(raw) ? raw[0] : raw;
  const n = Number(s);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function isPlainRecord(value: unknown): value is BoundaryPayload {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readBodyObject(req: Request): BoundaryPayload {
  const rawBody: unknown = req.body;
  return isPlainRecord(rawBody) ? rawBody : {};
}

function readBodyString(body: BoundaryPayload, key: string): string {
  const val = body[key];
  return typeof val === "string" ? val.trim() : "";
}

function sendDbError(res: Response, label: string, error: unknown): void {
  console.error(`${label}:`, error);
  res.status(500).json({ error: "Unable to complete request. Please try again." });
}

function registerPublicListRoute<T>(
  routePath: string,
  listItems: () => Promise<T[]>
): void {
  app.get(routePath, async (_req: Request, res: Response) => {
    try {
      const rows = await listItems();
      res.json({ items: rows });
    } catch (err) {
      sendDbError(res, `GET ${routePath}`, err);
    }
  });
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

  app.post(basePath, requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const created = await create(readBodyObject(req), req.dbUser?.id);
      res.status(201).json({ item: created });
    } catch (err) {
      sendDbError(res, `POST ${basePath}`, err);
    }
  });

  app.put(`${basePath}/:id`, requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const id = parseId(req.params["id"]);
      if (!id) {
        res.status(400).json({ error: `Invalid ${entityName} ID.` });
        return;
      }
      const updated = await update(id, readBodyObject(req));
      if (!updated) {
        res.status(404).json({ error: `${entityName} not found.` });
        return;
      }
      res.json({ item: updated });
    } catch (err) {
      sendDbError(res, `PUT ${basePath}/:id`, err);
    }
  });

  app.delete(`${basePath}/:id`, requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      const id = parseId(req.params["id"]);
      if (!id) {
        res.status(400).json({ error: `Invalid ${entityName} ID.` });
        return;
      }
      const deleted = await remove(id);
      if (!deleted) {
        res.status(404).json({ error: `${entityName} not found.` });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      sendDbError(res, `DELETE ${basePath}/:id`, err);
    }
  });
}

// ── Health check (no eager DB probe) ──
app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// ── Auth user sync & role check ──
app.get("/api/auth/me", requireAuth, (req: AuthRequest, res: Response) => {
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
app.post("/api/donations", optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = readBodyObject(req);
    if (!body["receiptNo"] || !body["donorName"] || !body["email"] || !body["amount"]) {
      res.status(400).json({ error: "Missing required donation fields." });
      return;
    }
    const created = await insertDonation(body, req.dbUser?.id);
    res.status(201).json({ item: created });
  } catch (err) {
    sendDbError(res, "POST /api/donations", err);
  }
});

app.get(
  "/api/donations",
  requireAuth,
  requireVerifiedIdentity,
  async (req: AuthRequest, res: Response) => {
    try {
      if (!req.dbUser) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const rows = await listDonationsForUser(req.dbUser.id, Boolean(req.isAdmin));
      res.json({ items: rows });
    } catch (err) {
      sendDbError(res, "GET /api/donations", err);
    }
  }
);

app.patch("/api/donations/:id/verify", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params["id"]);
    if (!id) {
      res.status(400).json({ error: "Invalid donation ID." });
      return;
    }
    const body = readBodyObject(req);
    const updated = await editDonationVerification(
      id,
      readBodyString(body, "verificationStatus") || "Pending UTR"
    );
    if (!updated) {
      res.status(404).json({ error: "Donation not found." });
      return;
    }
    res.json({ item: updated });
  } catch (err) {
    sendDbError(res, "PATCH /api/donations/:id/verify", err);
  }
});

// ── Enquiries (public submit w/ optional auth; private read) ──
app.post("/api/enquiries", optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = readBodyObject(req);
    if (!body["ticketId"] || !body["name"] || !body["email"] || !body["message"]) {
      res.status(400).json({ error: "Missing required enquiry fields." });
      return;
    }
    const created = await insertEnquiry(body, req.dbUser?.id);
    res.status(201).json({ item: created });
  } catch (err) {
    sendDbError(res, "POST /api/enquiries", err);
  }
});

app.get(
  "/api/enquiries",
  requireAuth,
  requireVerifiedIdentity,
  async (req: AuthRequest, res: Response) => {
    try {
      if (!req.dbUser) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const rows = await listEnquiriesForUser(req.dbUser.id, Boolean(req.isAdmin));
      res.json({ items: rows });
    } catch (err) {
      sendDbError(res, "GET /api/enquiries", err);
    }
  }
);

app.patch("/api/enquiries/:id/status", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params["id"]);
    if (!id) {
      res.status(400).json({ error: "Invalid enquiry ID." });
      return;
    }
    const body = readBodyObject(req);
    const updated = await editEnquiryStatus(id, readBodyString(body, "status") || "Open");
    if (!updated) {
      res.status(404).json({ error: "Enquiry not found." });
      return;
    }
    res.json({ item: updated });
  } catch (err) {
    sendDbError(res, "PATCH /api/enquiries/:id/status", err);
  }
});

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
app.get("/api/admins", requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await listStaffUsers();
    res.json({ items: rows });
  } catch (err) {
    sendDbError(res, "GET /api/admins", err);
  }
});

app.post("/api/admins", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const body = readBodyObject(req);
    const email = readBodyString(body, "email");
    if (!email || !email.includes("@")) {
      res.status(400).json({ error: "Valid email address is required." });
      return;
    }
    const created = await upsertStaffByEmail(
      email,
      readBodyString(body, "displayName"),
      readBodyString(body, "role") || "staff"
    );
    res.status(201).json({ item: created });
  } catch (err) {
    sendDbError(res, "POST /api/admins", err);
  }
});

app.put("/api/admins/:id", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params["id"]);
    if (!id) {
      res.status(400).json({ error: "Invalid staff ID." });
      return;
    }
    const body = readBodyObject(req);
    const rawDisplayName = body["displayName"];
    const updated = await updateStaffRole(
      id,
      readBodyString(body, "role") || "staff",
      typeof rawDisplayName === "string" ? rawDisplayName : undefined
    );
    if (!updated) {
      res.status(404).json({ error: "Staff account not found." });
      return;
    }
    res.json({ item: updated });
  } catch (err) {
    sendDbError(res, "PUT /api/admins/:id", err);
  }
});

app.delete("/api/admins/:id", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params["id"]);
    if (!id) {
      res.status(400).json({ error: "Invalid staff ID." });
      return;
    }
    const updated = await demoteStaffById(id);
    if (!updated) {
      res.status(404).json({ error: "Staff account not found." });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    sendDbError(res, "DELETE /api/admins/:id", err);
  }
});

// ── Vite dev middleware or production static serving ──
const isProduction = process.env["NODE_ENV"] === "production";
const port = Number(process.env["PORT"] || 3000);

async function startServer(): Promise<void> {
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
      } catch {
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
      res.status(404).json({ error: "Not found" });
    });
  }

  app.listen(port, "0.0.0.0", () => {
    console.log(`Eethal Trust server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err: unknown) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
