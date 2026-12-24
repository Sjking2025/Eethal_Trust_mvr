import { eq } from "drizzle-orm";
import { db } from "../db/index.ts";
import { runPaymentTx, type DbTx } from "../db/paymentTypes.ts";
import { clamp, requireRow, writeAuditLog } from "../db/queryHelpers.ts";
import {
  CIRCUIT_STATES,
  gatewayHealth,
  PAYMENT_GATEWAYS,
  type CircuitState,
  type GatewayHealthRow,
  type PaymentGateway,
} from "../db/schema.ts";
import type { GatewayHealthSnapshot } from "./types.ts";

const FAILURE_THRESHOLD = 5;
const FAILURE_WINDOW_MS = 5 * 60 * 1000;
const OPEN_COOLDOWN_MS = 60 * 1000;
const HEALTH_CACHE_TTL_MS = 5_000;

interface HealthCacheEntry {
  readonly expiresAtMs: number;
  readonly snapshots: ReadonlyMap<PaymentGateway, GatewayHealthSnapshot>;
}

let healthCache: HealthCacheEntry | null = null;

function asCircuitState(raw: string): CircuitState {
  return CIRCUIT_STATES.find((s) => s === raw) ?? "closed";
}

function asGateway(raw: string): PaymentGateway | null {
  return PAYMENT_GATEWAYS.find((g) => g === raw) ?? null;
}

export function invalidateGatewayHealthCache(): void {
  healthCache = null;
}

/**
 * Computes effective circuit availability from a persisted `gateway_health` row,
 * automatically promoting expired `open` circuits (`openedUntil <= now`) to `half_open`.
 *
 * @param row - Persisted `gateway_health` row
 * @param now - Reference timestamp
 * @returns Effective availability and remaining retry-after seconds
 */
export function evaluateCircuitAvailability(
  row: Pick<GatewayHealthRow, "circuitState" | "openedUntil">,
  now: Date
): { readonly available: boolean; readonly effectiveState: CircuitState; readonly retryAfterSec: number } {
  const state = asCircuitState(row.circuitState);
  if (state !== "open") {
    return { available: true, effectiveState: state, retryAfterSec: 0 };
  }
  const openUntilMs = row.openedUntil?.getTime() ?? 0;
  const remainingMs = openUntilMs - now.getTime();
  if (remainingMs > 0) {
    return {
      available: false,
      effectiveState: "open",
      retryAfterSec: Math.ceil(remainingMs / 1000),
    };
  }
  return { available: true, effectiveState: "half_open", retryAfterSec: 0 };
}

function toSnapshot(row: GatewayHealthRow, now: Date): GatewayHealthSnapshot | null {
  const gw = asGateway(row.gateway);
  if (!gw) return null;
  const state = asCircuitState(row.circuitState);
  const { effectiveState } = evaluateCircuitAvailability(row, now);
  return {
    gateway: gw,
    circuitState: state,
    effectiveState,
    consecutiveFailures: row.consecutiveFailures,
    openedUntil: row.openedUntil,
    lastFailureAt: row.lastFailureAt,
    lastSuccessAt: row.lastSuccessAt,
    lastErrorCode: row.lastErrorCode,
  };
}

function defaultSnapshot(gateway: PaymentGateway): GatewayHealthSnapshot {
  return {
    gateway,
    circuitState: "closed",
    effectiveState: "closed",
    consecutiveFailures: 0,
    openedUntil: null,
    lastFailureAt: null,
    lastSuccessAt: null,
    lastErrorCode: "",
  };
}

/**
 * Loads health snapshots for all configured gateways, serving fresh reads from the
 * short (`5s`) in-memory cache so open-circuit rejections finish well below `50ms`.
 *
 * @param options - Optional clock and cache bypass toggle
 * @returns Map keyed by `PaymentGateway`
 */
export async function getAllGatewayHealth(
  options: { readonly nowFn?: () => Date; readonly bypassCache?: boolean } = {}
): Promise<ReadonlyMap<PaymentGateway, GatewayHealthSnapshot>> {
  const now = (options.nowFn ?? (() => new Date()))();
  if (!options.bypassCache && healthCache && now.getTime() < healthCache.expiresAtMs) {
    return healthCache.snapshots;
  }

  const rows = await db.select().from(gatewayHealth);
  const map = new Map<PaymentGateway, GatewayHealthSnapshot>();
  for (const gw of PAYMENT_GATEWAYS) {
    map.set(gw, defaultSnapshot(gw));
  }
  for (const row of rows) {
    const snap = toSnapshot(row, now);
    if (snap) map.set(snap.gateway, snap);
  }

  healthCache = {
    expiresAtMs: now.getTime() + HEALTH_CACHE_TTL_MS,
    snapshots: map,
  };
  return map;
}

async function lockHealthRowTx(
  tx: DbTx,
  gateway: PaymentGateway
): Promise<GatewayHealthRow> {
  await tx
    .insert(gatewayHealth)
    .values({ gateway, circuitState: "closed", consecutiveFailures: 0 })
    .onConflictDoNothing({ target: gatewayHealth.gateway });

  const [row] = await tx
    .select()
    .from(gatewayHealth)
    .where(eq(gatewayHealth.gateway, gateway))
    .for("update");
  return requireRow(row, "lockHealthRowTx");
}

function computeNextFailureState(
  current: GatewayHealthRow,
  now: Date
): { readonly nextFailures: number; readonly nextState: CircuitState; readonly openedUntil: Date | null } {
  const { effectiveState } = evaluateCircuitAvailability(current, now);
  if (effectiveState === "half_open") {
    return {
      nextFailures: Math.max(FAILURE_THRESHOLD, current.consecutiveFailures + 1),
      nextState: "open",
      openedUntil: new Date(now.getTime() + OPEN_COOLDOWN_MS),
    };
  }
  const withinWindow =
    current.lastFailureAt !== null &&
    now.getTime() - current.lastFailureAt.getTime() <= FAILURE_WINDOW_MS;
  const nextFailures = withinWindow ? current.consecutiveFailures + 1 : 1;
  if (nextFailures >= FAILURE_THRESHOLD) {
    return {
      nextFailures,
      nextState: "open",
      openedUntil: new Date(now.getTime() + OPEN_COOLDOWN_MS),
    };
  }
  return { nextFailures, nextState: "closed", openedUntil: null };
}

/**
 * Records a transient gateway failure under row lock (`FOR UPDATE`), opening the circuit
 * for `60s` after `5` consecutive failures within `5m` (or immediately if `half_open`).
 *
 * @param gateway - Target payment gateway
 * @param errorCode - Short sanitized diagnostic code
 * @param nowFn - Optional clock override
 * @returns Updated `GatewayHealthSnapshot`
 * @nist au-2 "Audit events"
 */
export async function recordGatewayFailureTx(
  gateway: PaymentGateway,
  errorCode: string,
  nowFn: () => Date = () => new Date()
): Promise<GatewayHealthSnapshot> {
  const now = nowFn();
  const cleanCode = clamp(errorCode, 80);

  const updated = await runPaymentTx("recordGatewayFailureTx", async (tx) => {
    const current = await lockHealthRowTx(tx, gateway);
    const { nextFailures, nextState, openedUntil } = computeNextFailureState(current, now);
    const [row] = await tx
      .update(gatewayHealth)
      .set({
        circuitState: nextState,
        consecutiveFailures: nextFailures,
        openedUntil,
        lastFailureAt: now,
        lastErrorCode: cleanCode,
        updatedAt: now,
      })
      .where(eq(gatewayHealth.gateway, gateway))
      .returning();

    if (nextState === "open" && current.circuitState !== "open") {
      await writeAuditLog(
        {
          action: "gateway.circuit_opened",
          resourceType: "gateway_health",
          resourceId: gateway,
          metadata: { consecutiveFailures: nextFailures, errorCode: cleanCode },
        },
        tx
      );
    }
    return requireRow(row, "recordGatewayFailureTx:update");
  });

  invalidateGatewayHealthCache();
  return toSnapshot(updated, now) ?? defaultSnapshot(gateway);
}

/**
 * Resets a gateway circuit back to `closed` after a successful upstream operation.
 *
 * @param gateway - Target payment gateway
 * @param nowFn - Optional clock override
 * @returns Updated `GatewayHealthSnapshot`
 */
export async function recordGatewaySuccessTx(
  gateway: PaymentGateway,
  nowFn: () => Date = () => new Date()
): Promise<GatewayHealthSnapshot> {
  const now = nowFn();

  const updated = await runPaymentTx("recordGatewaySuccessTx", async (tx) => {
    const current = await lockHealthRowTx(tx, gateway);
    const [row] = await tx
      .update(gatewayHealth)
      .set({
        circuitState: "closed",
        consecutiveFailures: 0,
        openedUntil: null,
        lastSuccessAt: now,
        lastErrorCode: "",
        updatedAt: now,
      })
      .where(eq(gatewayHealth.gateway, gateway))
      .returning();

    if (current.circuitState !== "closed") {
      await writeAuditLog(
        {
          action: "gateway.circuit_closed",
          resourceType: "gateway_health",
          resourceId: gateway,
          metadata: { previousState: current.circuitState },
        },
        tx
      );
    }
    return requireRow(row, "recordGatewaySuccessTx:update");
  });

  invalidateGatewayHealthCache();
  return toSnapshot(updated, now) ?? defaultSnapshot(gateway);
}
