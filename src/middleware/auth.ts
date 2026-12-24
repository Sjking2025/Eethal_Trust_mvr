import type { NextFunction, Request, Response } from "express";
import type { DecodedIdToken } from "firebase-admin/auth";
import { adminAuth, BOOTSTRAPPED_ADMIN_EMAIL } from "../lib/firebase-admin.ts";
import { getOrCreateUser, isAdminUser } from "../db/queries.ts";
import type { UserRow } from "../db/schema.ts";

export interface AuthRequest extends Request {
  user?: DecodedIdToken | undefined;
  dbUser?: UserRow | undefined;
  isAdmin?: boolean | undefined;
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  return token.length > 0 ? token : null;
}

function isBootstrappedAdmin(emailVerified: boolean, email: string): boolean {
  return emailVerified && email === BOOTSTRAPPED_ADMIN_EMAIL;
}

function hasStaffPrivilege(emailVerified: boolean, email: string, role?: string): boolean {
  if (!emailVerified) return false;
  return email === BOOTSTRAPPED_ADMIN_EMAIL || role === "admin" || role === "staff";
}

function readTokenDisplayName(decoded: DecodedIdToken): string {
  const rawName: unknown = decoded["name"];
  return typeof rawName === "string" ? rawName : "";
}

async function syncDecodedUser(decoded: DecodedIdToken): Promise<{
  dbUser: UserRow;
  isAdmin: boolean;
}> {
  const email = (decoded.email ?? "").toLowerCase();
  const displayName = readTokenDisplayName(decoded);
  const emailVerified = Boolean(decoded.email_verified);
  const dbUser = await getOrCreateUser(
    decoded.uid,
    email,
    displayName,
    isBootstrappedAdmin(emailVerified, email) ? "admin" : undefined
  );
  return {
    dbUser,
    isAdmin: hasStaffPrivilege(emailVerified, email, dbUser.role),
  };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: "Unauthorized: Missing or empty token" });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    const email = (decoded.email ?? "").toLowerCase();
    const emailVerified = Boolean(decoded.email_verified);

    try {
      const synced = await syncDecodedUser(decoded);
      req.dbUser = synced.dbUser;
      req.isAdmin = synced.isAdmin;
    } catch {
      req.isAdmin = isBootstrappedAdmin(emailVerified, email);
    }

    next();
  } catch (error) {
    console.error("Error verifying Firebase ID token:", error);
    res.status(401).json({ error: "Unauthorized: Invalid token" });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  const token = extractBearerToken(req);
  if (!token) {
    next();
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    const synced = await syncDecodedUser(decoded);
    req.dbUser = synced.dbUser;
    req.isAdmin = synced.isAdmin;
  } catch {
    // Allow unauthenticated fallback for public routes
  }
  next();
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  await requireAuth(req, res, async () => {
    const decoded = req.user;
    if (!decoded) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const email = (decoded.email ?? "").toLowerCase();
    const verified = Boolean(decoded.email_verified);

    if (isBootstrappedAdmin(verified, email)) {
      req.isAdmin = true;
      next();
      return;
    }

    try {
      const allowed = verified && (await isAdminUser(decoded.uid, email));
      if (!allowed) {
        res.status(403).json({ error: "Forbidden: Staff admin access required" });
        return;
      }
      req.isAdmin = true;
      next();
    } catch (error) {
      console.error("Admin check failed:", error);
      res.status(500).json({ error: "Unable to verify staff permissions." });
    }
  });
};
