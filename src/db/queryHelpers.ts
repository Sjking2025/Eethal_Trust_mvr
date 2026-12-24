import { db } from "./index.ts";
import { auditLog, type AuditLogRow } from "./schema.ts";

export type BoundaryPayload = Record<string, unknown>;

export interface AuditLogInput {
  actorUserId?: number | null;
  actorUid?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  requestId?: string;
  metadata?: Record<string, unknown>;
}

export function sanitizeError(context: string, error: unknown): Error {
  console.error(`${context}:`, error);
  return new Error("Database operation failed. Please try again later.", {
    cause: error,
  });
}

export function clamp(val: unknown, max: number): string {
  return String(val ?? "").trim().slice(0, max);
}

export function readString(
  payload: BoundaryPayload,
  key: string,
  max: number,
  fallback = ""
): string {
  const raw = payload[key];
  if (raw === undefined || raw === null || raw === "") {
    return clamp(fallback, max);
  }
  return clamp(raw, max);
}

export function readEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T
): T {
  const str = String(value ?? "");
  return (allowed as readonly string[]).includes(str) ? (str as T) : fallback;
}

export function readPositiveAmount(value: unknown, min: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return min;
  return Math.max(min, parsed);
}

export function readDisplayOrder(payload: BoundaryPayload, fallback = 10): number {
  const raw = payload["order"] ?? payload["displayOrder"];
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function requireRow<T>(row: T | undefined, context: string): T {
  if (row === undefined) {
    throw new Error(`${context}: expected database row to be returned.`);
  }
  return row;
}

export function normalizePhoneTail10(rawPhone: string): string | null {
  const digits = rawPhone.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : null;
}

export function maskPan(pan: string): string {
  const clean = pan.trim().toUpperCase();
  if (clean.length < 6) return clean ? "****" : "";
  return `${"*".repeat(clean.length - 4)}${clean.slice(-4)}`;
}

export async function writeAuditLog(
  input: AuditLogInput,
  executor: Pick<typeof db, "insert"> = db
): Promise<AuditLogRow> {
  try {
    const [row] = await executor
      .insert(auditLog)
      .values({
        actorUserId: input.actorUserId ?? null,
        actorUid: clamp(input.actorUid ?? "", 128),
        action: clamp(input.action, 80),
        resourceType: clamp(input.resourceType, 60),
        resourceId: clamp(input.resourceId ?? "", 128),
        requestId: clamp(input.requestId ?? "", 64),
        metadata: input.metadata ?? {},
      })
      .returning();
    return requireRow(row, "writeAuditLog");
  } catch (error) {
    throw sanitizeError("Database writeAuditLog failed", error);
  }
}
