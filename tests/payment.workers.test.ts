import crypto from "node:crypto";
import "dotenv/config";
import { and, eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";
import { db } from "../src/db/index.ts";
import {
  createPaymentIntentTx,
  preparePaymentAttemptTx,
  settleAttemptCaptureTx,
  updateAttemptOrderTx,
} from "../src/db/paymentQueries.ts";
import {
  auditLog,
  donations,
  outboxEvents,
  paymentAttempts,
  paymentIntents,
  refunds,
} from "../src/db/schema.ts";
import {
  ConfigurationError,
  ForbiddenError,
  ok,
  ServiceUnavailableError,
  UnauthorizedError,
} from "../src/lib/errors.ts";
import {
  issueIntentToken,
  resolveIntentTokenSecret,
  verifyIntentToken,
} from "../src/lib/intentToken.ts";
import { runExpirySweepBatch } from "../src/workers/expiryWorker.ts";
import { runOutboxBatch } from "../src/workers/outboxWorker.ts";
import { startPollingWorker } from "../src/workers/workerRunner.ts";

const hasDbEnv = Boolean(
  process.env["SQL_HOST"] &&
    process.env["SQL_DB_NAME"] &&
    process.env["SQL_USER"] &&
    process.env["SQL_PASSWORD"]
);

describe("Module 1.3a Scoped Guest Intent Token & Polling Runner", () => {
  it("fails closed in production without strong INTENT_TOKEN_SECRET", () => {
    expect(() =>
      resolveIntentTokenSecret({ NODE_ENV: "production" } as NodeJS.ProcessEnv)
    ).toThrow(ConfigurationError);

    expect(() =>
      resolveIntentTokenSecret({
        NODE_ENV: "development",
        INTENT_TOKEN_SECRET: "too-short",
      } as NodeJS.ProcessEnv)
    ).toThrow(ConfigurationError);

    const prodSecret = "0123456789abcdef0123456789abcdef";
    expect(
      resolveIntentTokenSecret({
        NODE_ENV: "production",
        INTENT_TOKEN_SECRET: prodSecret,
      } as NodeJS.ProcessEnv)
    ).toBe(prodSecret);
  });

  it("issues and verifies timing-safe scoped tokens, blocking tampered, expired, or wrong-intent tokens", () => {
    const secret = "test-secret-key-with-more-than-32-chars!!";
    const baseMs = 1_750_000_000_000;
    const { token } = issueIntentToken({
      intentId: 77,
      intentCode: "ET-INT-ABC",
      nowMs: baseMs,
      ttlMs: 60_000,
      secretOverride: secret,
    });

    const verified = verifyIntentToken(token, {
      expectedIntentId: 77,
      expectedIntentCode: "ET-INT-ABC",
      nowMs: baseMs + 10_000,
      secretOverride: secret,
    });
    expect(verified.ok).toBe(true);

    // IDOR binding mismatch -> ForbiddenError
    const wrongIntent = verifyIntentToken(token, {
      expectedIntentId: 999,
      nowMs: baseMs + 10_000,
      secretOverride: secret,
    });
    expect(wrongIntent.ok).toBe(false);
    if (!wrongIntent.ok) {
      expect(wrongIntent.error).toBeInstanceOf(ForbiddenError);
    }

    // Expired -> UnauthorizedError
    const expired = verifyIntentToken(token, {
      expectedIntentId: 77,
      nowMs: baseMs + 60_001,
      secretOverride: secret,
    });
    expect(expired.ok).toBe(false);
    if (!expired.ok) {
      expect(expired.error).toBeInstanceOf(UnauthorizedError);
      expect(expired.error.code).toBe("INTENT_TOKEN_EXPIRED");
    }

    // Tampered signature -> UnauthorizedError
    const tampered = `${token.slice(0, -4)}xxxx`;
    const badSig = verifyIntentToken(tampered, {
      nowMs: baseMs + 1_000,
      secretOverride: secret,
    });
    expect(badSig.ok).toBe(false);
    if (!badSig.ok) {
      expect(badSig.error).toBeInstanceOf(UnauthorizedError);
    }
  });

  it("awaits in-flight batch cleanly on graceful stop()", async () => {
    let completed = false;
    const handle = startPollingWorker({
      name: "test-graceful",
      intervalMs: 10_000,
      onTick: async () => {
        await new Promise((r) => setTimeout(r, 40));
        completed = true;
      },
    });
    await handle.stop();
    expect(completed).toBe(true);
  });
});

describe.skipIf(!hasDbEnv)(
  "Module 1.3b/c Outbox SKIP LOCKED & Expiry Reconciliation (`et_trust`)",
  () => {
    const testRunId = `test-wrk-${crypto.randomBytes(4).toString("hex")}`;
    const createdIntentIds: number[] = [];
    const createdOutboxIds: number[] = [];

    function buildValidInput() {
      return {
        idempotencyKey: crypto.randomUUID(),
        preferredGateway: "razorpay",
        donorName: "Surya Narayanan",
        email: "surya@example.org",
        phone: "+91 98400 77889",
        pan: "ABCDE1234F",
        city: "Madurai",
        currency: "INR",
        amount: 1600,
        frequency: "once",
        fundId: "general",
        fundLabel: "Where Needed Most",
      };
    }

    afterAll(async () => {
      await db.delete(auditLog).where(eq(auditLog.requestId, testRunId));
      if (createdOutboxIds.length > 0) {
        await db
          .delete(outboxEvents)
          .where(inArray(outboxEvents.id, createdOutboxIds));
      }
      if (createdIntentIds.length > 0) {
        await db
          .delete(auditLog)
          .where(
            and(
              eq(auditLog.resourceType, "payment_intent"),
              inArray(auditLog.resourceId, createdIntentIds.map(String))
            )
          );
        const attempts = await db
          .select({ id: paymentAttempts.id })
          .from(paymentAttempts)
          .where(inArray(paymentAttempts.intentId, createdIntentIds));
        const linkedDonations = await db
          .select({ id: donations.id })
          .from(donations)
          .where(inArray(donations.paymentIntentId, createdIntentIds));
        if (linkedDonations.length > 0) {
          await db
            .delete(auditLog)
            .where(
              and(
                eq(auditLog.resourceType, "donation"),
                inArray(auditLog.resourceId, linkedDonations.map((d) => String(d.id)))
              )
            );
        }
        const extraOutboxKeys = [
          ...attempts.map((a) => `outbox:refund:${a.id}`),
          ...linkedDonations.map((d) => `outbox:firestore:${d.id}`),
        ];
        if (extraOutboxKeys.length > 0) {
          await db
            .delete(outboxEvents)
            .where(inArray(outboxEvents.idempotencyKey, extraOutboxKeys));
        }
        await db
          .delete(donations)
          .where(inArray(donations.paymentIntentId, createdIntentIds));
        await db
          .delete(refunds)
          .where(inArray(refunds.intentId, createdIntentIds));
        await db
          .delete(paymentAttempts)
          .where(inArray(paymentAttempts.intentId, createdIntentIds));
        await db
          .delete(paymentIntents)
          .where(inArray(paymentIntents.id, createdIntentIds));
      }
    });

    it("claims outbox jobs with FOR UPDATE SKIP LOCKED (no double dispatch) and dead-letters persistent failures", async () => {
      const { intent } = await createPaymentIntentTx(buildValidInput(), null, {
        requestId: testRunId,
      });
      createdIntentIds.push(intent.id);
      const a1 = await preparePaymentAttemptTx({
        intentId: intent.id,
        gateway: "razorpay",
        actor: { requestId: testRunId },
      });
      const settled = await settleAttemptCaptureTx({
        intentId: intent.id,
        attemptId: a1.attempt.id,
        gatewayPaymentId: `pay_ob_${testRunId}`,
        actor: { requestId: testRunId },
      });

      const syncedIds: number[] = [];
      const [obRow] = await db
        .select()
        .from(outboxEvents)
        .where(eq(outboxEvents.idempotencyKey, `outbox:firestore:${settled.donation.id}`));
      expect(obRow).toBeDefined();
      createdOutboxIds.push(obRow!.id);

      // Run TWO workers concurrently -> SKIP LOCKED guarantees strictly 1 execution
      const [b1, b2] = await Promise.all([
        runOutboxBatch({
          firestoreSyncHandler: async (donationId) => {
            syncedIds.push(donationId);
          },
        }),
        runOutboxBatch({
          firestoreSyncHandler: async (donationId) => {
            syncedIds.push(donationId);
          },
        }),
      ]);

      expect(b1.sent + b2.sent).toBe(1);
      expect(syncedIds).toEqual([settled.donation.id]);

      const [sentRow] = await db
        .select()
        .from(outboxEvents)
        .where(eq(outboxEvents.id, obRow!.id));
      expect(sentRow?.status).toBe("sent");

      // Persistent refund dispatch failure transitions to retry -> dead_letter & redacts error PII
      const [dlJob] = await db
        .insert(outboxEvents)
        .values({
          eventType: "execute_gateway_refund",
          aggregateType: "payment_attempt",
          aggregateId: String(a1.attempt.id),
          idempotencyKey: `test-dl-${testRunId}`,
          payload: {
            refundId: 99,
            intentId: intent.id,
            attemptId: a1.attempt.id,
            gateway: "razorpay",
            gatewayPaymentId: "pay_dl",
            amountMinor: 160000,
            currency: "INR",
          },
          status: "pending",
          nextRunAt: new Date(Date.now() - 1000),
        })
        .returning();
      createdOutboxIds.push(dlJob!.id);

      const failDispatcher = vi.fn(async () => ({
        ok: false as const,
        error: new ServiceUnavailableError("Gateway down Bearer topsecret.token"),
      }));

      // Attempt 1 -> retried
      const r1 = await runOutboxBatch({
        maxAttempts: 2,
        baseBackoffMs: 10,
        nowFn: () => new Date(),
        refundDispatcher: failDispatcher,
      });
      expect(r1.retried).toBe(1);

      // Force due again & Attempt 2 -> dead_letter
      await db
        .update(outboxEvents)
        .set({ nextRunAt: new Date(Date.now() - 1000) })
        .where(eq(outboxEvents.id, dlJob!.id));

      const r2 = await runOutboxBatch({
        maxAttempts: 2,
        baseBackoffMs: 10,
        nowFn: () => new Date(),
        refundDispatcher: failDispatcher,
      });
      expect(r2.deadLettered).toBe(1);

      const [deadRow] = await db
        .select()
        .from(outboxEvents)
        .where(eq(outboxEvents.id, dlJob!.id));
      expect(deadRow?.status).toBe("dead_letter");
      expect(deadRow?.lastError).toContain("[REDACTED_TOKEN]");
      expect(deadRow?.lastError).not.toContain("topsecret.token");

      const dlAudit = await db
        .select()
        .from(auditLog)
        .where(
          and(
            eq(auditLog.action, "outbox.dead_letter"),
            eq(auditLog.resourceId, String(dlJob!.id))
          )
        );
      expect(dlAudit).toHaveLength(1);
      if (dlAudit[0]) {
        await db.delete(auditLog).where(eq(auditLog.id, dlAudit[0].id));
      }
      expect(ok(true).ok).toBe(true);
    });

    it("expires uncaptured stale intents and reconciles stealth upstream captures cleanly", async () => {
      // 1) Overdue uncaptured intent -> expires & times out active attempt
      const { intent: staleIntent } = await createPaymentIntentTx(
        buildValidInput(),
        null,
        { requestId: testRunId }
      );
      createdIntentIds.push(staleIntent.id);
      const staleAttempt = await preparePaymentAttemptTx({
        intentId: staleIntent.id,
        gateway: "paytm",
        actor: { requestId: testRunId },
      });
      await updateAttemptOrderTx({
        intentId: staleIntent.id,
        attemptId: staleAttempt.attempt.id,
        gatewayOrderId: `ptm_stale_${testRunId}`,
      });

      // 2) Overdue stealth-captured intent -> reconciles into Verified donation!
      const { intent: stealthIntent } = await createPaymentIntentTx(
        buildValidInput(),
        null,
        { requestId: testRunId }
      );
      createdIntentIds.push(stealthIntent.id);
      const stealthAttempt = await preparePaymentAttemptTx({
        intentId: stealthIntent.id,
        gateway: "billdesk",
        actor: { requestId: testRunId },
      });
      await updateAttemptOrderTx({
        intentId: stealthIntent.id,
        attemptId: stealthAttempt.attempt.id,
        gatewayOrderId: `bd_stealth_${testRunId}`,
      });

      // Make both past expiresAt
      const past = new Date(Date.now() - 120_000);
      await db
        .update(paymentIntents)
        .set({ expiresAt: past })
        .where(inArray(paymentIntents.id, [staleIntent.id, stealthIntent.id]));

      const sweep = await runExpirySweepBatch({
        batchSize: 10,
        fetchOrderStatus: async ({ gatewayOrderId }) => {
          if (gatewayOrderId === `bd_stealth_${testRunId}`) {
            return {
              captured: true,
              gatewayPaymentId: `pay_stealth_${testRunId}`,
              capturedAmountMinor: 160000,
            };
          }
          return { captured: false };
        },
      });

      expect(sweep.expired).toBeGreaterThanOrEqual(1);
      expect(sweep.reconciledCaptured).toBe(1);

      const [expiredRow] = await db
        .select()
        .from(paymentIntents)
        .where(eq(paymentIntents.id, staleIntent.id));
      expect(expiredRow?.status).toBe("expired");

      const [reconciledRow] = await db
        .select()
        .from(paymentIntents)
        .where(eq(paymentIntents.id, stealthIntent.id));
      expect(reconciledRow?.status).toBe("captured");

      const [reconciledDonation] = await db
        .select()
        .from(donations)
        .where(eq(donations.paymentIntentId, stealthIntent.id));
      expect(reconciledDonation?.verificationStatus).toBe("Verified");
      expect(reconciledDonation?.paymentRef).toBe(`pay_stealth_${testRunId}`);

      // 3) Upstream probe timeout skips expiring the errored intent without stalling batch siblings
      const { intent: errorIntent } = await createPaymentIntentTx(
        buildValidInput(),
        null,
        { requestId: testRunId }
      );
      createdIntentIds.push(errorIntent.id);
      const errAttempt = await preparePaymentAttemptTx({
        intentId: errorIntent.id,
        gateway: "razorpay",
        actor: { requestId: testRunId },
      });
      await updateAttemptOrderTx({
        intentId: errorIntent.id,
        attemptId: errAttempt.attempt.id,
        gatewayOrderId: `rzp_err_${testRunId}`,
      });
      await db
        .update(paymentIntents)
        .set({ expiresAt: past })
        .where(eq(paymentIntents.id, errorIntent.id));

      const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      try {
        const errSweep = await runExpirySweepBatch({
          batchSize: 10,
          fetchOrderStatus: async () => {
            throw new Error("Upstream gateway 504 timeout");
          },
        });
        expect(errSweep.skipped).toBeGreaterThanOrEqual(1);
      } finally {
        errSpy.mockRestore();
      }
      const [stillPending] = await db
        .select()
        .from(paymentIntents)
        .where(eq(paymentIntents.id, errorIntent.id));
      expect(stillPending?.status).toBe("pending");
    });
  }
);
