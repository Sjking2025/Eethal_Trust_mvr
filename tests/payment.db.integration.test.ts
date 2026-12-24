import "dotenv/config";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveDbSslConfig } from "../src/db/index.ts";

const hasDbEnv = Boolean(
  process.env["SQL_HOST"] &&
    process.env["SQL_DB_NAME"] &&
    process.env["SQL_USER"] &&
    process.env["SQL_PASSWORD"]
);

describe.skipIf(!hasDbEnv)(
  "Module 1.1 Live PostgreSQL (`et_trust`) Constraint Enforcement",
  () => {
    let client: pg.Client;

    beforeAll(async () => {
      client = new pg.Client({
        host: process.env["SQL_HOST"],
        database: process.env["SQL_DB_NAME"],
        user: process.env["SQL_USER"],
        password: process.env["SQL_PASSWORD"],
        ssl: resolveDbSslConfig(),
      });
      await client.connect();
    });

    afterAll(async () => {
      await client.end();
    });

    async function withRolledBackTx(fn: (c: pg.Client) => Promise<void>) {
      await client.query("BEGIN");
      try {
        await fn(client);
      } finally {
        await client.query("ROLLBACK");
      }
    }

    async function expectPgCode(
      c: pg.Client,
      expectedCode: string,
      queryText: string,
      params: unknown[] = []
    ) {
      await c.query("SAVEPOINT sp_expect");
      let caughtCode: string | undefined;
      try {
        await c.query(queryText, params);
      } catch (err) {
        caughtCode = (err as { code?: string }).code;
      } finally {
        await c.query("ROLLBACK TO SAVEPOINT sp_expect");
        await c.query("RELEASE SAVEPOINT sp_expect");
      }
      expect(caughtCode).toBe(expectedCode);
    }

    it("enforces partial unique single-capture per intent (23505) and anti-orphan RESTRICT FKs (23001)", async () => {
      await withRolledBackTx(async (c) => {
        const intentRes = await c.query<{ id: number }>(
          `INSERT INTO payment_intents (
            intent_code, idempotency_key, request_fingerprint,
            donor_name, email, phone, currency, amount, amount_minor,
            fund_label, preferred_gateway, expires_at
          ) VALUES (
            'ET-INT-TEST-1', '11111111-1111-4111-8111-111111111111', 'fp-1',
            'Asha Test', 'asha@example.org', '+919820012345', 'INR', '1850.00', 185000,
            'Where Needed Most', 'razorpay', now() + interval '30 minutes'
          ) RETURNING id`
        );
        const intentId = intentRes.rows[0]!.id;

        // Duplicate idempotency_key rejected (23505)
        await expectPgCode(
          c,
          "23505",
          `INSERT INTO payment_intents (
            intent_code, idempotency_key, request_fingerprint,
            donor_name, email, phone, currency, amount, amount_minor,
            fund_label, preferred_gateway, expires_at
          ) VALUES (
            'ET-INT-TEST-2', '11111111-1111-4111-8111-111111111111', 'fp-2',
            'Asha Test', 'asha@example.org', '+919820012345', 'INR', '1850.00', 185000,
            'Where Needed Most', 'razorpay', now() + interval '30 minutes'
          )`
        );

        // First captured attempt succeeds
        await c.query(
          `INSERT INTO payment_attempts (
            intent_id, attempt_no, gateway, status, gateway_order_id, amount_minor, currency
          ) VALUES ($1, 1, 'razorpay', 'captured', 'order_rzp_1', 185000, 'INR')`,
          [intentId]
        );

        // Second captured attempt on SAME intent blocked at PostgreSQL engine level (23505)
        await expectPgCode(
          c,
          "23505",
          `INSERT INTO payment_attempts (
            intent_id, attempt_no, gateway, status, gateway_order_id, amount_minor, currency
          ) VALUES ($1, 2, 'billdesk', 'captured', 'bd_order_1', 185000, 'INR')`,
          [intentId]
        );

        // Parent delete blocked by ON DELETE RESTRICT so attempts can never become orphans (23001)
        await expectPgCode(
          c,
          "23001",
          `DELETE FROM payment_intents WHERE id = $1`,
          [intentId]
        );
      });
    });

    it("enforces CHECK constraints, webhook replay deduplication, and unique online donation settlement", async () => {
      await withRolledBackTx(async (c) => {
        // Invalid currency/amount/gateway rejected by CHECK (23514)
        await expectPgCode(
          c,
          "23514",
          `INSERT INTO payment_intents (
            intent_code, idempotency_key, request_fingerprint,
            donor_name, email, phone, currency, amount, amount_minor,
            fund_label, preferred_gateway, expires_at
          ) VALUES (
            'ET-INT-BAD', '22222222-2222-4222-8222-222222222222', 'fp-bad',
            'Bad', 'bad@example.org', '+919820012345', 'EUR', '100.00', 10000,
            'General', 'razorpay', now() + interval '30 minutes'
          )`
        );

        // Webhook event deduplication by (gateway, gateway_event_id)
        await c.query(
          `INSERT INTO webhook_events (
            gateway, gateway_event_id, event_type, signature_valid, raw_payload_hash
          ) VALUES ('razorpay', 'evt_test_1', 'payment.captured', true, 'hash_1')`
        );
        await expectPgCode(
          c,
          "23505",
          `INSERT INTO webhook_events (
            gateway, gateway_event_id, event_type, signature_valid, raw_payload_hash
          ) VALUES ('razorpay', 'evt_test_1', 'payment.captured', true, 'hash_1')`
        );

        // Multiple manual NULL payment_intent_id donations allowed, duplicate intent link blocked
        const intentRes = await c.query<{ id: number }>(
          `INSERT INTO payment_intents (
            intent_code, idempotency_key, request_fingerprint,
            donor_name, email, phone, currency, amount, amount_minor,
            fund_label, preferred_gateway, expires_at
          ) VALUES (
            'ET-INT-DON', '33333333-3333-4333-8333-333333333333', 'fp-don',
            'Donor', 'donor@example.org', '+919820012345', 'INR', '1600.00', 160000,
            'General', 'paytm', now() + interval '30 minutes'
          ) RETURNING id`
        );
        const intentId = intentRes.rows[0]!.id;

        await c.query(
          `INSERT INTO donations (
            receipt_no, payment_ref, donor_name, email, phone, currency, amount, fund_label, mode_label, verification_status, payment_intent_id
          ) VALUES
            ('AST/2026-27/M1', 'UTRTEST111111', 'Manual 1', 'm1@example.org', '+919820012345', 'INR', '1000.00', 'General', 'UPI QR', 'Pending UTR', NULL),
            ('AST/2026-27/M2', 'UTRTEST222222', 'Manual 2', 'm2@example.org', '+919820012345', 'INR', '1000.00', 'General', 'UPI QR', 'Pending UTR', NULL),
            ('AST/2026-27/O1', 'pay_1', 'Online 1', 'o1@example.org', '+919820012345', 'INR', '1600.00', 'General', 'Paytm', 'Verified', $1)`,
          [intentId]
        );

        await expectPgCode(
          c,
          "23505",
          `INSERT INTO donations (
            receipt_no, payment_ref, donor_name, email, phone, currency, amount, fund_label, mode_label, verification_status, payment_intent_id
          ) VALUES ('AST/2026-27/O2', 'pay_2', 'Online 2', 'o1@example.org', '+919820012345', 'INR', '1600.00', 'General', 'Paytm', 'Verified', $1)`,
          [intentId]
        );
      });
    });
  }
);
