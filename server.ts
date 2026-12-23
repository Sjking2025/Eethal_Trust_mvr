import "dotenv/config";
import express, { type Request, type Response } from "express";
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
} from "./src/db/queries.ts";
import {
  optionalAuth,
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from "./src/middleware/auth.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: "1mb" }));

function parseId(raw: string | string[] | undefined): number | null {
  const s = Array.isArray(raw) ? raw[0] : raw;
  const n = Number(s);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function sendDbError(res: Response, label: string, error: unknown) {
  console.error(`${label}:`, error);
  res.status(500).json({ error: "Unable to complete request. Please try again." });
}

// ── Health check (no eager DB probe) ──
app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// ── Auth user sync & role check ──
app.get("/api/auth/me", requireAuth, (req: AuthRequest, res: Response) => {
  res.json({
    uid: req.user?.uid,
    email: req.user?.email ?? "",
    emailVerified: Boolean(req.user?.email_verified),
    isAdmin: Boolean(req.isAdmin),
    role: req.dbUser?.role ?? "user",
    id: req.dbUser?.id ?? null,
  });
});

// ── Public Read Endpoints ──
app.get("/api/public/vouchers", async (_req: Request, res: Response) => {
  try {
    const rows = await listVouchers();
    res.json({ items: rows });
  } catch (err) {
    sendDbError(res, "GET /api/public/vouchers", err);
  }
});

app.get("/api/public/sponsors", async (_req: Request, res: Response) => {
  try {
    const rows = await listSponsors();
    res.json({ items: rows });
  } catch (err) {
    sendDbError(res, "GET /api/public/sponsors", err);
  }
});

app.get("/api/public/media", async (_req: Request, res: Response) => {
  try {
    const rows = await listMediaItems();
    res.json({ items: rows });
  } catch (err) {
    sendDbError(res, "GET /api/public/media", err);
  }
});

app.get("/api/public/social", async (_req: Request, res: Response) => {
  try {
    const rows = await listSocialPosts();
    res.json({ items: rows });
  } catch (err) {
    sendDbError(res, "GET /api/public/social", err);
  }
});

app.get("/api/public/testimonials", async (_req: Request, res: Response) => {
  try {
    const rows = await listTestimonials();
    res.json({ items: rows });
  } catch (err) {
    sendDbError(res, "GET /api/public/testimonials", err);
  }
});

// ── Donations (public submit w/ optional auth; private read) ──
app.post("/api/donations", optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = req.body ?? {};
    if (!body.receiptNo || !body.donorName || !body.email || !body.amount) {
      res.status(400).json({ error: "Missing required donation fields." });
      return;
    }
    const created = await insertDonation(body, req.dbUser?.id);
    res.status(201).json({ item: created });
  } catch (err) {
    sendDbError(res, "POST /api/donations", err);
  }
});

app.get("/api/donations", requireAuth, async (req: AuthRequest, res: Response) => {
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
});

app.patch("/api/donations/:id/verify", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid donation ID." });
      return;
    }
    const updated = await editDonationVerification(
      id,
      String(req.body?.verificationStatus ?? "Pending UTR")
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
    const body = req.body ?? {};
    if (!body.ticketId || !body.name || !body.email || !body.message) {
      res.status(400).json({ error: "Missing required enquiry fields." });
      return;
    }
    const created = await insertEnquiry(body, req.dbUser?.id);
    res.status(201).json({ item: created });
  } catch (err) {
    sendDbError(res, "POST /api/enquiries", err);
  }
});

app.get("/api/enquiries", requireAuth, async (req: AuthRequest, res: Response) => {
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
});

app.patch("/api/enquiries/:id/status", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid enquiry ID." });
      return;
    }
    const updated = await editEnquiryStatus(id, String(req.body?.status ?? "Open"));
    if (!updated) {
      res.status(404).json({ error: "Enquiry not found." });
      return;
    }
    res.json({ item: updated });
  } catch (err) {
    sendDbError(res, "PATCH /api/enquiries/:id/status", err);
  }
});

// ── Admin CMS: Vouchers ──
app.post("/api/vouchers", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const created = await insertVoucher(req.body ?? {}, req.dbUser?.id);
    res.status(201).json({ item: created });
  } catch (err) {
    sendDbError(res, "POST /api/vouchers", err);
  }
});

app.put("/api/vouchers/:id", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid voucher ID." });
      return;
    }
    const updated = await editVoucher(id, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: "Voucher not found." });
      return;
    }
    res.json({ item: updated });
  } catch (err) {
    sendDbError(res, "PUT /api/vouchers/:id", err);
  }
});

app.delete("/api/vouchers/:id", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid voucher ID." });
      return;
    }
    const deleted = await deleteVoucher(id);
    if (!deleted) {
      res.status(404).json({ error: "Voucher not found." });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    sendDbError(res, "DELETE /api/vouchers/:id", err);
  }
});

// ── Admin CMS: Sponsors ──
app.post("/api/sponsors", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const created = await insertSponsor(req.body ?? {}, req.dbUser?.id);
    res.status(201).json({ item: created });
  } catch (err) {
    sendDbError(res, "POST /api/sponsors", err);
  }
});

app.put("/api/sponsors/:id", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid sponsor ID." });
      return;
    }
    const updated = await editSponsor(id, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: "Sponsor not found." });
      return;
    }
    res.json({ item: updated });
  } catch (err) {
    sendDbError(res, "PUT /api/sponsors/:id", err);
  }
});

app.delete("/api/sponsors/:id", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid sponsor ID." });
      return;
    }
    const deleted = await deleteSponsor(id);
    if (!deleted) {
      res.status(404).json({ error: "Sponsor not found." });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    sendDbError(res, "DELETE /api/sponsors/:id", err);
  }
});

// ── Admin CMS: Media Items ──
app.post("/api/media", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const created = await insertMediaItem(req.body ?? {}, req.dbUser?.id);
    res.status(201).json({ item: created });
  } catch (err) {
    sendDbError(res, "POST /api/media", err);
  }
});

app.put("/api/media/:id", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid media ID." });
      return;
    }
    const updated = await editMediaItem(id, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: "Media item not found." });
      return;
    }
    res.json({ item: updated });
  } catch (err) {
    sendDbError(res, "PUT /api/media/:id", err);
  }
});

app.delete("/api/media/:id", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid media ID." });
      return;
    }
    const deleted = await deleteMediaItem(id);
    if (!deleted) {
      res.status(404).json({ error: "Media item not found." });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    sendDbError(res, "DELETE /api/media/:id", err);
  }
});

// ── Admin CMS: Social Posts ──
app.post("/api/social", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const created = await insertSocialPost(req.body ?? {}, req.dbUser?.id);
    res.status(201).json({ item: created });
  } catch (err) {
    sendDbError(res, "POST /api/social", err);
  }
});

app.put("/api/social/:id", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid social post ID." });
      return;
    }
    const updated = await editSocialPost(id, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: "Social post not found." });
      return;
    }
    res.json({ item: updated });
  } catch (err) {
    sendDbError(res, "PUT /api/social/:id", err);
  }
});

app.delete("/api/social/:id", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid social post ID." });
      return;
    }
    const deleted = await deleteSocialPost(id);
    if (!deleted) {
      res.status(404).json({ error: "Social post not found." });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    sendDbError(res, "DELETE /api/social/:id", err);
  }
});

// ── Admin CMS: Testimonials ──
app.post("/api/testimonials", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const created = await insertTestimonial(req.body ?? {});
    res.status(201).json({ item: created });
  } catch (err) {
    sendDbError(res, "POST /api/testimonials", err);
  }
});

app.put("/api/testimonials/:id", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid testimonial ID." });
      return;
    }
    const updated = await editTestimonial(id, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: "Testimonial not found." });
      return;
    }
    res.json({ item: updated });
  } catch (err) {
    sendDbError(res, "PUT /api/testimonials/:id", err);
  }
});

app.delete("/api/testimonials/:id", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid testimonial ID." });
      return;
    }
    const deleted = await deleteTestimonial(id);
    if (!deleted) {
      res.status(404).json({ error: "Testimonial not found." });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    sendDbError(res, "DELETE /api/testimonials/:id", err);
  }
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
    const email = String(req.body?.email ?? "").trim();
    if (!email || !email.includes("@")) {
      res.status(400).json({ error: "Valid email address is required." });
      return;
    }
    const created = await upsertStaffByEmail(
      email,
      String(req.body?.displayName ?? ""),
      String(req.body?.role ?? "staff")
    );
    res.status(201).json({ item: created });
  } catch (err) {
    sendDbError(res, "POST /api/admins", err);
  }
});

app.put("/api/admins/:id", requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Invalid staff ID." });
      return;
    }
    const updated = await updateStaffRole(
      id,
      String(req.body?.role ?? "staff"),
      typeof req.body?.displayName === "string" ? req.body.displayName : undefined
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
    const id = parseId(req.params.id);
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
const isProduction = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT || 3000);

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "spa",
    });
    // HMR WebSocket is disabled in this preview environment; preserve Vite's
    // CSS/module helpers while skipping the failing WebSocket connect call.
    app.get("/@vite/client", async (_req: Request, res: Response, next) => {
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

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
