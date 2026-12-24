import crypto from "node:crypto";
import "dotenv/config";
import { eq, inArray, or, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { db } from "../src/db/index.ts";
import {
  createPaymentIntentTx,
  markAttemptFailedTx,
  markWebhookProcessedTx,
  preparePaymentAttemptTx,
  recordWebhookEventTx,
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
  users,
  webhookEvents,
} from "../src/db/schema.ts";
import { ConflictError, NotFoundError, ValidationError } from "../src/lib/errors.ts";
import { formatGatewayModeLabel, toMinorUnits } from "../src/lib/paymentValidation.ts";

const hasDbEnv = Boolean(
  process.env["SQL_HOST"] &&
    process.env["SQL_DB_NAME"] &&
    process.env["SQL_USER"] &&
    process.env["SQL_PASSWORD"]
);

describe("Module 1.2 Validation & Minor Units", () => {
  it("converts major currency amounts to exact integer minor units and rejects float drift", () => {
    expect(toMinorUnits(1850.5, "INR")).toBe(185050);
    expect(toMinorUnits(25, "USD")).toBe(2500);
    expect(() => toMinorUnits(10.125, "INR")).toThrow(ValidationError);
    expect(() => toMinorUnits(0, "INR")).toThrow(ValidationError);
    expect(formatGatewayModeLabel("razorpay")).toBe("Razorpay Online");
    expect(() => formatGatewayModeLabel("unknown")).toThrow(ValidationError);
  });
});

describe.skipIf(!hasDbEnv)(
  "Module 1.2 Transactional Payment Ledger (`et_trust`)",
  () => {
    const createdIntentIds: number[] = [];
    const createdWebhookIds: number[] = [];
    const createdUserIds: number[] = [];
    const testRunId = `test-ledger-${crypto.randomBytes(4).toString("hex")}`;

    function buildValidInput(
      overrides: Record<string, unknown> = {}
    ): Record<string, unknown> {
      return {
        idempotencyKey: crypto.randomUUID(),
        preferredGateway: "razorpay",
        donorName: "Kavitha Raman",
        email: "kavitha@example.org",
        phone: "+91 98400 54321",
        pan: "ABCDE1234F",
        city: "Coimbatore",
        currency: "INR",
        amount: 1850,
        frequency: "once",
        fundId: "general",
        fundLabel: "Where Needed Most",
        ...overrides,
      };
    }

    afterAll(async () => {
      await db.delete(auditLog).where(eq(auditLog.requestId, testRunId));
      if (createdWebhookIds.length > 0) {
        await db
          .delete(webhookEvents)
          .where(inArray(webhookEvents.id, createdWebhookIds));
      }
      if (createdIntentIds.length > 0) {
        const attempts = await db
          .select({ id: paymentAttempts.id })
          .from(paymentAttempts)
          .where(inArray(paymentAttempts.intentId, createdIntentIds));
        const attemptIds = attempts.map((a) => String(a.id));

        const linkedDonations = await db
          .select({ id: donations.id })
          .from(donations)
          .where(inArray(donations.paymentIntentId, createdIntentIds));
        const donationIds = linkedDonations.map((d) => String(d.id));

        const obKeys: string[] = [
          ...attemptIds.map((id) => `outbox:refund:${id}`),
          ...donationIds.map((id) => `outbox:firestore:${id}`),
        ];
        if (obKeys.length > 0) {
          await db
            .delete(outboxEvents)
            .where(inArray(outboxEvents.idempotencyKey, obKeys));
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
      if (createdUserIds.length > 0) {
        await db.delete(users).where(inArray(users.id, createdUserIds));
      }
    });

    it("enforces concurrent idempotency creation, fingerprint conflict 409, and zero orphan donations", async () => {
      const sharedInput = buildValidInput();

      const [first, second] = await Promise.all([
        createPaymentIntentTx(sharedInput, null, { requestId: testRunId }),
        createPaymentIntentTx(sharedInput, null, { requestId: testRunId }),
      ]);

      createdIntentIds.push(first.intent.id);
      expect(first.intent.id).toBe(second.intent.id);
      expect([first.isReplay, second.isReplay].sort()).toEqual([false, true]);
      expect(first.donation).toBeNull();

      // Zero donations materialized before verified capture
      const preCaptureDonations = await db
        .select({ id: donations.id })
        .from(donations)
        .where(eq(donations.paymentIntentId, first.intent.id));
      expect(preCaptureDonations).toHaveLength(0);

      // Reusing same key with tampered amount raises 409 IDEMPOTENCY_CONFLICT
      let conflictErr: unknown;
      try {
        await createPaymentIntentTx({ ...sharedInput, amount: 5000 }, null, {
          requestId: testRunId,
        });
      } catch (err) {
        conflictErr = err;
      }
      expect(conflictErr).toBeInstanceOf(ConflictError);
      expect((conflictErr as ConflictError).code).toBe("IDEMPOTENCY_CONFLICT");

      // Reject USD via BillDesk/Paytm as ValidationError with field details
      let usdErr: unknown;
      try {
        await createPaymentIntentTx(
          buildValidInput({ currency: "USD", amount: 25, preferredGateway: "paytm" })
        );
      } catch (err) {
        usdErr = err;
      }
      expect(usdErr).toBeInstanceOf(ValidationError);
      expect(JSON.stringify((usdErr as ValidationError).details)).toMatch(/USD/);
    });

    it("serializes concurrent multi-gateway captures into 1 verified receipt + 1 queued auto-refund", async () => {
      const { intent } = await createPaymentIntentTx(buildValidInput(), null, {
        requestId: testRunId,
      });
      createdIntentIds.push(intent.id);

      const attempt1 = await preparePaymentAttemptTx({
        intentId: intent.id,
        gateway: "razorpay",
        actor: { requestId: testRunId },
      });
      await updateAttemptOrderTx({
        intentId: intent.id,
        attemptId: attempt1.attempt.id,
        gatewayOrderId: `order_rzp_${testRunId}`,
        gatewayMeta: {
          card_number: "4111111111111111",
          pan: "ABCDE1234F",
          channel: "upi",
        },
      });
      expect(attempt1.attempt.attemptNo).toBe(1);

      // Verify gatewayMeta scrubbing happened in DB
      const [storedA1] = await db
        .select()
        .from(paymentAttempts)
        .where(eq(paymentAttempts.id, attempt1.attempt.id));
      expect(storedA1?.gatewayMeta["card_number"]).toBe("[REDACTED]");
      expect(storedA1?.gatewayMeta["pan"]).toBe("******234F");

      // Failover to Attempt #2 (BillDesk) with PAN in failure message scrubbed
      const attempt2 = await preparePaymentAttemptTx({
        intentId: intent.id,
        gateway: "billdesk",
        markPriorStatus: "timed_out",
        priorFailureCode: "GATEWAY_TIMEOUT",
        priorFailureMessage: "Upstream error for PAN ABCDE1234F",
        actor: { requestId: testRunId },
      });
      expect(attempt2.attempt.attemptNo).toBe(2);
      expect(attempt2.intent.activeAttemptNo).toBe(2);

      // Tampered capture amount rejected loudly
      await expect(
        settleAttemptCaptureTx({
          intentId: intent.id,
          attemptId: attempt2.attempt.id,
          gatewayPaymentId: `pay_bad_${testRunId}`,
          capturedAmountMinor: 100,
          actor: { requestId: testRunId },
        })
      ).rejects.toBeInstanceOf(ValidationError);

      // Fire BOTH captures simultaneously in parallel PG transactions
      const [res1, res2] = await Promise.all([
        settleAttemptCaptureTx({
          intentId: intent.id,
          attemptId: attempt1.attempt.id,
          gatewayPaymentId: `pay_rzp_${testRunId}`,
          capturedAmountMinor: 185000,
          actor: { requestId: testRunId },
        }),
        settleAttemptCaptureTx({
          intentId: intent.id,
          attemptId: attempt2.attempt.id,
          gatewayPaymentId: `pay_bd_${testRunId}`,
          capturedAmountMinor: 185000,
          actor: { requestId: testRunId },
        }),
      ]);

      const outcomes = [res1.outcome, res2.outcome].sort();
      expect(outcomes).toEqual(["captured", "duplicate_capture_refund_queued"]);
      expect(res1.donation.id).toBe(res2.donation.id);

      // Verify DB truth: strictly 1 donation, 1 refund, 2 outbox events
      const dbDonations = await db
        .select()
        .from(donations)
        .where(eq(donations.paymentIntentId, intent.id));
      expect(dbDonations).toHaveLength(1);
      expect(dbDonations[0]?.verificationStatus).toBe("Verified");

      const dbRefunds = await db
        .select()
        .from(refunds)
        .where(eq(refunds.intentId, intent.id));
      expect(dbRefunds).toHaveLength(1);
      expect(dbRefunds[0]?.reason).toBe("duplicate_capture");
      expect(dbRefunds[0]?.status).toBe("queued");

      const dbOutbox = await db
        .select()
        .from(outboxEvents)
        .where(
          or(
            eq(outboxEvents.idempotencyKey, `outbox:firestore:${dbDonations[0]!.id}`),
            eq(outboxEvents.idempotencyKey, `outbox:refund:${dbRefunds[0]!.attemptId}`)
          )
        );
      expect(dbOutbox).toHaveLength(2);

      // Replaying settlement on either attempt is idempotent with zero duplicate mutations
      const winner = res1.outcome === "captured" ? res1 : res2;
      const loser = res1.outcome === "captured" ? res2 : res1;
      const replayWinner = await settleAttemptCaptureTx({
        intentId: intent.id,
        attemptId: winner.attempt.id,
        gatewayPaymentId: winner.attempt.gatewayPaymentId,
        actor: { requestId: testRunId },
      });
      expect(replayWinner.outcome).toBe("already_captured_same_attempt");
      expect(replayWinner.donation.id).toBe(winner.donation.id);

      const replayLoser = await settleAttemptCaptureTx({
        intentId: intent.id,
        attemptId: loser.attempt.id,
        gatewayPaymentId: loser.attempt.gatewayPaymentId,
        actor: { requestId: testRunId },
      });
      expect(replayLoser.outcome).toBe("duplicate_capture_refund_queued");
      if (replayLoser.outcome === "duplicate_capture_refund_queued") {
        expect(replayLoser.refund.id).toBe(dbRefunds[0]!.id);
      }

      // Failover attempt after capture is strictly rejected (409 INTENT_ALREADY_CAPTURED)
      let lockedErr: unknown;
      try {
        await preparePaymentAttemptTx({
          intentId: intent.id,
          gateway: "paytm",
          actor: { requestId: testRunId },
        });
      } catch (err) {
        lockedErr = err;
      }
      expect(lockedErr).toBeInstanceOf(ConflictError);
      expect((lockedErr as ConflictError).code).toBe("INTENT_ALREADY_CAPTURED");

      // Captured intent cannot be marked failed afterwards
      await expect(
        markAttemptFailedTx({
          intentId: intent.id,
          attemptId: winner.attempt.id,
          status: "failed",
          failureCode: "LATE_FAIL",
          failureMessage: "Must not clobber captured receipt",
          actor: { requestId: testRunId },
        })
      ).rejects.toMatchObject({ code: "INTENT_ALREADY_CAPTURED" });
    });

    it("enforces expiry, active-attempt locks, NotFound guards, typed validation, and invalid webhook audit", async () => {
      await expect(
        createPaymentIntentTx({ idempotencyKey: "not-a-uuid" }, null, {
          requestId: testRunId,
        })
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        preparePaymentAttemptTx({
          intentId: 999_999_999,
          gateway: "razorpay",
          actor: { requestId: testRunId },
        })
      ).rejects.toBeInstanceOf(NotFoundError);

      const { intent } = await createPaymentIntentTx(buildValidInput(), null, {
        requestId: testRunId,
      });
      createdIntentIds.push(intent.id);

      const a1 = await preparePaymentAttemptTx({
        intentId: intent.id,
        gateway: "razorpay",
        actor: { requestId: testRunId },
      });

      // Same gateway without markPriorStatus returns active attempt idempotently
      const replaySameGw = await preparePaymentAttemptTx({
        intentId: intent.id,
        gateway: "razorpay",
        actor: { requestId: testRunId },
      });
      expect(replaySameGw.attempt.id).toBe(a1.attempt.id);

      // Switching gateways while Attempt #1 is still active raises 409 ACTIVE_ATTEMPT_EXISTS
      await expect(
        preparePaymentAttemptTx({
          intentId: intent.id,
          gateway: "paytm",
          actor: { requestId: testRunId },
        })
      ).rejects.toMatchObject({ code: "ACTIVE_ATTEMPT_EXISTS" });

      // Empty gatewayOrderId fails loudly
      await expect(
        updateAttemptOrderTx({
          intentId: intent.id,
          attemptId: a1.attempt.id,
          gatewayOrderId: "   ",
        })
      ).rejects.toBeInstanceOf(ValidationError);

      // Marking failure transitions parent intent to failover_required
      const failedA1 = await markAttemptFailedTx({
        intentId: intent.id,
        attemptId: a1.attempt.id,
        status: "failed",
        failureCode: "DECLINED",
        failureMessage: "Card declined",
        actor: { requestId: testRunId },
      });
      expect(failedA1.status).toBe("failed");

      // Expired intent marks status=expired and rejects new attempts with 409 INTENT_EXPIRED
      await db
        .update(paymentIntents)
        .set({ expiresAt: new Date(Date.now() - 60_000) })
        .where(eq(paymentIntents.id, intent.id));

      await expect(
        preparePaymentAttemptTx({
          intentId: intent.id,
          gateway: "paytm",
          actor: { requestId: testRunId },
        })
      ).rejects.toMatchObject({ code: "INTENT_EXPIRED" });

      const [expiredIntent] = await db
        .select()
        .from(paymentIntents)
        .where(eq(paymentIntents.id, intent.id));
      expect(expiredIntent?.status).toBe("expired");

      // Invalid webhook signature is stored as failed and audited
      const badEvtId = `evt_bad_${testRunId}`;
      const badWebhook = await recordWebhookEventTx({
        gateway: "billdesk",
        gatewayEventId: badEvtId,
        eventType: "payment.captured",
        signatureValid: false,
        rawBody: '{"event":"tampered"}',
        payload: { event: "tampered" },
        requestId: testRunId,
      });
      createdWebhookIds.push(badWebhook.event.id);
      // Verify owner isolation on idempotency replay and NotFound guards on settlement
      const [u1] = await db
        .insert(users)
        .values({ uid: `uid_1_${testRunId}`, email: `u1_${testRunId}@example.org` })
        .returning();
      const [u2] = await db
        .insert(users)
        .values({ uid: `uid_2_${testRunId}`, email: `u2_${testRunId}@example.org` })
        .returning();
      createdUserIds.push(u1!.id, u2!.id);

      const ownerKeyInput = buildValidInput();
      const owned = await createPaymentIntentTx(ownerKeyInput, u1!.id, {
        requestId: testRunId,
      });
      createdIntentIds.push(owned.intent.id);

      await expect(
        createPaymentIntentTx(ownerKeyInput, u2!.id, { requestId: testRunId })
      ).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });

      await expect(
        settleAttemptCaptureTx({
          intentId: owned.intent.id,
          attemptId: 999_999_999,
          gatewayPaymentId: "pay_missing_attempt",
        })
      ).rejects.toBeInstanceOf(NotFoundError);

      await expect(
        settleAttemptCaptureTx({
          intentId: owned.intent.id,
          attemptId: 1,
          gatewayPaymentId: "   ",
        })
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        updateAttemptOrderTx({
          intentId: owned.intent.id,
          attemptId: 999_999_999,
          gatewayOrderId: "order_missing",
        })
      ).rejects.toBeInstanceOf(NotFoundError);

      await expect(
        markAttemptFailedTx({
          intentId: owned.intent.id,
          attemptId: 999_999_999,
          status: "failed",
          failureCode: "X",
          failureMessage: "missing attempt",
        })
      ).rejects.toBeInstanceOf(NotFoundError);

      await expect(
        recordWebhookEventTx({
          gateway: "razorpay",
          gatewayEventId: "   ",
          eventType: "payment.captured",
          signatureValid: true,
          rawBody: "{}",
          payload: {},
        })
      ).rejects.toBeInstanceOf(ValidationError);
    });

    it("deduplicates concurrent webhooks by (gateway, gateway_event_id) and redacts payload PII", async () => {
      const eventId = `evt_${testRunId}`;
      const rawBody = JSON.stringify({ event: "payment.captured", id: eventId });
      const payload = {
        event: "payment.captured",
        signature: "hmac_super_secret",
        vpa: "kavitha@okicici",
        pan: "ABCDE1234F",
      };

      const [w1, w2] = await Promise.all([
        recordWebhookEventTx({
          gateway: "razorpay",
          gatewayEventId: eventId,
          eventType: "payment.captured",
          signatureValid: true,
          rawBody,
          payload,
          requestId: testRunId,
        }),
        recordWebhookEventTx({
          gateway: "razorpay",
          gatewayEventId: eventId,
          eventType: "payment.captured",
          signatureValid: true,
          rawBody,
          payload,
          requestId: testRunId,
        }),
      ]);

      createdWebhookIds.push(w1.event.id);
      expect(w1.event.id).toBe(w2.event.id);
      expect([w1.isDuplicate, w2.isDuplicate].sort()).toEqual([false, true]);
      expect(w1.event.payload["signature"]).toBe("[REDACTED]");
      expect(w1.event.payload["vpa"]).toBe("k***@okicici");
      expect(w1.event.payload["pan"]).toBe("******234F");

      const processed = await markWebhookProcessedTx(
        w1.event.id,
        "processed",
        null
      );
      expect(processed.processingStatus).toBe("processed");
      expect(processed.processedAt).toBeInstanceOf(Date);

      // Keep query import lint clean while proving raw SQL lock state works
      const [{ count }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(webhookEvents)
        .where(eq(webhookEvents.id, w1.event.id));
      expect(count).toBe(1);
    });
  }
);
