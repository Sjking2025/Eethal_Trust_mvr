import type { NextFunction, Request, Response } from "express";
import type { DecodedIdToken } from "firebase-admin/auth";
import { adminAuth, BOOTSTRAPPED_ADMIN_EMAIL } from "../lib/firebase-admin.ts";
import {
  ForbiddenError,
  getRequestId,
  sendApiError,
  UnauthorizedError,
} from "../lib/errors.ts";
import {
  isAdminUser,
  normalizePhoneTail10,
  upsertIdentityUser,
  writeAuditLog,
} from "../db/queries.ts";
import type { UserRow } from "../db/schema.ts";

export interface AuthIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  phoneNumber: string;
  providerId: string;
  isVerified: boolean;
  isBootstrappedAdmin: boolean;
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken | undefined;
  dbUser?: UserRow | undefined;
  authIdentity?: AuthIdentity | undefined;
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
  return typeof rawName === "string" ? rawName.trim() : "";
}

function readProviderId(decoded: DecodedIdToken): string {
  const provider: unknown = decoded.firebase?.sign_in_provider;
  return typeof provider === "string" && provider.length > 0 ? provider : "firebase";
}

export function extractAuthIdentity(decoded: DecodedIdToken): AuthIdentity {
  const email = (decoded.email ?? "").trim().toLowerCase();
  const emailVerified = Boolean(decoded.email_verified);
  const phoneNumber =
    typeof decoded.phone_number === "string" ? decoded.phone_number.trim() : "";
  const phoneVerified = normalizePhoneTail10(phoneNumber) !== null;

  return {
    uid: decoded.uid,
    email,
    emailVerified,
    phoneNumber,
    providerId: readProviderId(decoded),
    isVerified: emailVerified || phoneVerified,
    isBootstrappedAdmin: isBootstrappedAdmin(emailVerified, email),
  };
}

async function syncDecodedUser(
  decoded: DecodedIdToken,
  recordLogin = false
): Promise<{
  identity: AuthIdentity;
  dbUser: UserRow;
  isAdmin: boolean;
}> {
  const identity = extractAuthIdentity(decoded);
  const displayName = readTokenDisplayName(decoded);
  const dbUser = await upsertIdentityUser({
    uid: decoded.uid,
    email: identity.email,
    phone: identity.phoneNumber,
    displayName,
    emailVerified: identity.emailVerified,
    authProvider: identity.providerId,
    ...(identity.isBootstrappedAdmin ? { forceRole: "admin" as const } : {}),
    recordLogin,
  });

  return {
    identity,
    dbUser,
    isAdmin: hasStaffPrivilege(identity.emailVerified, identity.email, dbUser.role),
  };
}

export function createRequireAuth(options: { recordLogin?: boolean } = {}) {
  const recordLogin = Boolean(options.recordLogin);
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    const token = extractBearerToken(req);
    if (!token) {
      sendApiError(res, new UnauthorizedError("Unauthorized: Missing or empty token"), req);
      return;
    }

    try {
      const decoded = await adminAuth.verifyIdToken(token);
      req.user = decoded;
      req.authIdentity = extractAuthIdentity(decoded);

      try {
        const synced = await syncDecodedUser(decoded, recordLogin);
        req.dbUser = synced.dbUser;
        req.authIdentity = synced.identity;
        req.isAdmin = synced.isAdmin;
      } catch (syncError) {
        console.error(
          `[${getRequestId(req)}] Failed to sync authenticated user in PostgreSQL:`,
          syncError
        );
        req.isAdmin = req.authIdentity.isBootstrappedAdmin;
      }

      next();
    } catch (error) {
      console.error(`[${getRequestId(req)}] Error verifying Firebase ID token:`, error);
      sendApiError(res, new UnauthorizedError("Unauthorized: Invalid or expired token"), req);
    }
  };
}

export const requireAuth = createRequireAuth();

export const requireVerifiedIdentity = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!req.authIdentity || !req.user) {
    sendApiError(res, new UnauthorizedError(), req);
    return;
  }

  if (!req.authIdentity.isVerified) {
    void writeAuditLog({
      actorUserId: req.dbUser?.id ?? null,
      actorUid: req.authIdentity.uid,
      action: "auth.unverified_blocked",
      resourceType: "auth",
      resourceId: req.path,
      requestId: getRequestId(req),
      metadata: { providerId: req.authIdentity.providerId },
    }).catch((auditError) => {
      console.error(
        `[${getRequestId(req)}] Failed to write auth.unverified_blocked audit log:`,
        auditError
      );
    });

    sendApiError(
      res,
      new ForbiddenError(
        "Please verify your email address (or sign in with Phone OTP / Google) before accessing or claiming receipts.",
        "EMAIL_NOT_VERIFIED"
      ),
      req
    );
    return;
  }

  next();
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
    const synced = await syncDecodedUser(decoded, false);
    req.dbUser = synced.dbUser;
    req.authIdentity = synced.identity;
    req.isAdmin = synced.isAdmin;
  } catch (error) {
    console.warn(
      `[${getRequestId(req)}] optionalAuth falling back to anonymous access:`,
      error instanceof Error ? error.message : String(error)
    );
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
    const identity = req.authIdentity;
    if (!decoded || !identity) {
      sendApiError(res, new UnauthorizedError(), req);
      return;
    }

    if (identity.isBootstrappedAdmin) {
      req.isAdmin = true;
      next();
      return;
    }

    try {
      const allowed =
        identity.emailVerified && (await isAdminUser(decoded.uid, identity.email));
      if (!allowed) {
        sendApiError(
          res,
          new ForbiddenError("Forbidden: Staff admin access required"),
          req
        );
        return;
      }
      req.isAdmin = true;
      next();
    } catch (error) {
      sendApiError(res, error, req, "requireAdmin");
    }
  });
};
