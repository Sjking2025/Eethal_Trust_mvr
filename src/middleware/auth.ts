import type { NextFunction, Request, Response } from "express";
import type { DecodedIdToken } from "firebase-admin/auth";
import { adminAuth, BOOTSTRAPPED_ADMIN_EMAIL } from "../lib/firebase-admin.ts";
import { getOrCreateUser, isAdminUser } from "../db/queries.ts";

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: {
    id: number;
    uid: string;
    email: string;
    displayName: string;
    role: string;
  };
  isAdmin?: boolean;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized: Missing token" });
    return;
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({ error: "Unauthorized: Empty token" });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    const email = (decoded.email ?? "").toLowerCase();
    const displayName = typeof decoded.name === "string" ? decoded.name : "";
    const emailVerified = Boolean(decoded.email_verified);

    try {
      const dbUser = await getOrCreateUser(
        decoded.uid,
        email,
        displayName,
        emailVerified && email === BOOTSTRAPPED_ADMIN_EMAIL ? "admin" : undefined
      );
      req.dbUser = dbUser;
      req.isAdmin =
        (emailVerified && email === BOOTSTRAPPED_ADMIN_EMAIL) ||
        (emailVerified && (dbUser.role === "admin" || dbUser.role === "staff"));
    } catch {
      req.isAdmin = emailVerified && email === BOOTSTRAPPED_ADMIN_EMAIL;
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
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    next();
    return;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    next();
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    const email = (decoded.email ?? "").toLowerCase();
    const displayName = typeof decoded.name === "string" ? decoded.name : "";
    const emailVerified = Boolean(decoded.email_verified);
    const dbUser = await getOrCreateUser(
      decoded.uid,
      email,
      displayName,
      emailVerified && email === BOOTSTRAPPED_ADMIN_EMAIL ? "admin" : undefined
    );
    req.dbUser = dbUser;
    req.isAdmin =
      (emailVerified && email === BOOTSTRAPPED_ADMIN_EMAIL) ||
      (emailVerified && (dbUser.role === "admin" || dbUser.role === "staff"));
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

    if (verified && email === BOOTSTRAPPED_ADMIN_EMAIL) {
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
