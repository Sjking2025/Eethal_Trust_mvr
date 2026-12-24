import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { readDbPoolConfig, resolveDbSslConfig } from "../src/db/index.ts";
import {
  checkInList,
  donations,
  gatewayHealth,
  outboxEvents,
  PAYMENT_ATTEMPT_STATUSES,
  PAYMENT_GATEWAYS,
  PAYMENT_INTENT_STATUSES,
  paymentAttempts,
  paymentIntents,
  refunds,
  webhookEvents,
} from "../src/db/schema.ts";

describe("Module 1.1 Payment Schema Invariants", () => {
  it("defines all three payment gateways and state machine enums", () => {
    expect(PAYMENT_GATEWAYS).toEqual(["razorpay", "billdesk", "paytm"]);
    expect(PAYMENT_INTENT_STATUSES).toContain("captured");
    expect(PAYMENT_INTENT_STATUSES).toContain("failover_required");
    expect(PAYMENT_ATTEMPT_STATUSES).toContain("refund_pending");
  });

  it("enforces fail-fast DB config validation, checkInList guard, and TLS selection", () => {
    expect(() => checkInList(paymentIntents.status, [])).toThrow(RangeError);

    expect(() =>
      readDbPoolConfig({ NODE_ENV: "production" } as NodeJS.ProcessEnv)
    ).toThrow(/Missing required PostgreSQL configuration/);

    const validCfg = readDbPoolConfig({
      NODE_ENV: "production",
      SQL_HOST: "pg.internal.trust",
      SQL_USER: "et_app",
      SQL_PASSWORD: "secret",
      SQL_DB_NAME: "et_trust",
    } as NodeJS.ProcessEnv);
    expect(validCfg.ssl).toEqual({ rejectUnauthorized: true });

    expect(
      resolveDbSslConfig({
        NODE_ENV: "production",
        SQL_HOST: "localhost",
      } as NodeJS.ProcessEnv)
    ).toBe(false);
    expect(
      resolveDbSslConfig({
        SQL_SSL: "true",
        SQL_HOST: "localhost",
      } as NodeJS.ProcessEnv)
    ).toEqual({ rejectUnauthorized: true });
  });

  it("enforces partial unique single-capture index and anti-orphan RESTRICT FKs on payment_attempts", () => {
    const cfg = getTableConfig(paymentAttempts);
    const indexNames = cfg.indexes.map((idx) => idx.config.name);
    expect(indexNames).toContain("ux_payment_attempts_intent_attempt_no");
    expect(indexNames).toContain("ux_payment_attempts_one_captured_per_intent");
    expect(indexNames).toContain("ux_payment_attempts_gateway_order");

    const intentFk = cfg.foreignKeys.find(
      (fk) => fk.reference().columns[0]?.name === "intent_id"
    );
    expect(intentFk?.onDelete).toBe("restrict");
  });

  it("enforces replay-safe webhook uniqueness, pending outbox index, and donation intent uniqueness", () => {
    const whCfg = getTableConfig(webhookEvents);
    expect(whCfg.indexes.map((i) => i.config.name)).toContain(
      "ux_webhook_events_gateway_event"
    );
    expect(whCfg.indexes.map((i) => i.config.name)).toContain(
      "ix_webhook_events_related_intent"
    );

    const obCfg = getTableConfig(outboxEvents);
    expect(obCfg.indexes.map((i) => i.config.name)).toContain(
      "ix_outbox_events_pending"
    );

    const donCfg = getTableConfig(donations);
    expect(donCfg.indexes.map((i) => i.config.name)).toContain(
      "ux_donations_payment_intent_id"
    );
    expect(donCfg.indexes.map((i) => i.config.name)).toContain(
      "ux_donations_payment_attempt_id"
    );

    const refCfg = getTableConfig(refunds);
    expect(refCfg.indexes.map((i) => i.config.name)).toContain("ix_refunds_intent_id");
    expect(refCfg.foreignKeys.every((fk) => fk.onDelete === "restrict")).toBe(true);

    const ghCfg = getTableConfig(gatewayHealth);
    expect(ghCfg.columns.map((c) => c.name)).toContain("circuit_state");

    const piCfg = getTableConfig(paymentIntents);
    expect(piCfg.checks.length).toBeGreaterThanOrEqual(6);
  });
});
