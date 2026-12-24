import "dotenv/config";
import { and, eq, inArray } from "drizzle-orm";
import { expectTypeOf } from "vitest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../src/db/index.ts";
import { auditLog, gatewayHealth, type PaymentGateway } from "../src/db/schema.ts";
import { ConfigurationError, ok, ValidationError, type AppError, type Result } from "../src/lib/errors.ts";
import {
  assertSecureGatewayUrl,
  evaluateCircuitAvailability,
  fetchGatewayWithRetry,
  GatewayCancelledError,
  GatewayCircuitOpenError,
  GatewayTimeoutError,
  GatewayUpstreamError,
  getAllGatewayHealth,
  hmacSha256Base64,
  hmacSha256Hex,
  invalidateGatewayHealthCache,
  PaymentRouter,
  recordGatewayFailureTx,
  recordGatewaySuccessTx,
  timingSafeHexEqual,
  timingSafeUtf8Equal,
  type PaymentGatewayAdapter,
  type VerifyPaymentOutcome,
} from "../src/payments/index.ts";

const hasDbEnv = Boolean(
  process.env["SQL_HOST"] &&
    process.env["SQL_DB_NAME"] &&
    process.env["SQL_USER"] &&
    process.env["SQL_PASSWORD"]
);

function makeStubAdapter(
  gateway: PaymentGateway,
  configured = true
): PaymentGatewayAdapter {
  return {
    gateway,
    isConfigured: () => configured,
    createOrder: async (input) =>
      ok({
        gateway,
        gatewayOrderId: `ord_${gateway}_1`,
        amountMinor: input.amountMinor,
        currency: input.currency,
        checkoutPayload: {},
      }),
    verifyClientCallback: async (input) =>
      ok({
        status: "pending",
        gatewayOrderId: input.gatewayOrderId,
      }),
    verifyWebhook: async () =>
      ok({
        gateway,
        gatewayEventId: "evt_1",
        eventType: "payment.captured",
        gatewayOrderId: "ord_1",
        outcome: null,
        payload: {},
      }),
    fetchOrderStatus: async (input) =>
      ok({ status: "pending", gatewayOrderId: input.gatewayOrderId }),
    initiateRefund: async () => ok({ gatewayRefundId: "rfnd_1", status: "queued" }),
  };
}

describe("Module 2.1 Payment Adapter Contracts, Crypto & Retry", () => {
  it("verifies HMAC-SHA256 digests in constant time and rejects invalid/mismatched inputs", () => {
    const secret = "rzp_test_secret_123456";
    const digestHex = hmacSha256Hex("order_1|pay_1", secret);
    expect(timingSafeHexEqual(digestHex.toUpperCase(), digestHex)).toBe(true);
    expect(timingSafeHexEqual("deadbeef", digestHex)).toBe(false);
    expect(timingSafeHexEqual("zzzz", "zzzz")).toBe(false);

    const digestB64 = hmacSha256Base64("payload", secret);
    expect(timingSafeUtf8Equal(digestB64, digestB64)).toBe(true);
    expect(timingSafeUtf8Equal("", "")).toBe(false);

    expect(() => hmacSha256Hex("abc", "   ")).toThrow(ConfigurationError);
  });

  it("enforces HTTPS-only and blocks SSRF/private/credential URLs fail-closed", async () => {
    expect(assertSecureGatewayUrl("https://api.razorpay.com/v1/orders").hostname).toBe(
      "api.razorpay.com"
    );
    expect(() => assertSecureGatewayUrl("not-a-url")).toThrow(ConfigurationError);
    expect(() => assertSecureGatewayUrl("http://api.razorpay.com/v1/orders")).toThrow(
      /HTTPS/
    );
    expect(() =>
      assertSecureGatewayUrl("https://key:secret@api.razorpay.com/v1/orders")
    ).toThrow(/credentials/);
    expect(() => assertSecureGatewayUrl("https://169.254.169.254/latest/meta-data")).toThrow(
      /SSRF/
    );
    expect(() => assertSecureGatewayUrl("https://127.0.0.1/internal")).toThrow(/SSRF/);
    expect(() => assertSecureGatewayUrl("https://localhost/internal")).toThrow(/SSRF/);

    const blockedFetch = vi.fn(async () => new Response("nope", { status: 200 }));
    const res = await fetchGatewayWithRetry({
      gateway: "razorpay",
      url: "http://api.razorpay.com/v1/orders",
      fetchImpl: blockedFetch,
    });
    expect(res.ok).toBe(false);
    expect(blockedFetch).not.toHaveBeenCalled();
    if (!res.ok) {
      expect(res.error).toBeInstanceOf(ConfigurationError);
    }
  });

  it("retries transient upstream errors when retriable=true, never retries 4xx or non-retriable calls, and bounds timeouts", async () => {
    const sleepMock = vi.fn(async () => {});
    let calls = 0;

    const recovered = await fetchGatewayWithRetry({
      gateway: "razorpay",
      url: "https://api.razorpay.com/v1/orders/ord_1",
      retriable: true,
      maxAttempts: 3,
      baseDelayMs: 5,
      sleep: sleepMock,
      fetchImpl: async () => {
        calls += 1;
        if (calls < 3) {
          return new Response("upstream error", { status: 502 });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    });
    expect(recovered.ok).toBe(true);
    expect(calls).toBe(3);
    expect(sleepMock).toHaveBeenCalledTimes(2);

    // Caller abort maps to non-retriable REQUEST_CANCELLED (499), not 504 timeout
    const callerController = new AbortController();
    callerController.abort();
    const cancelled = await fetchGatewayWithRetry({
      gateway: "razorpay",
      url: "https://api.razorpay.com/v1/orders/ord_1",
      retriable: true,
      init: { signal: callerController.signal },
    });
    expect(cancelled.ok).toBe(false);
    if (!cancelled.ok) {
      expect(cancelled.error).toBeInstanceOf(GatewayCancelledError);
      expect(cancelled.error.code).toBe("REQUEST_CANCELLED");
      expect(cancelled.error.statusCode).toBe(499);
    }

    // 400 client error must NOT retry even when retriable=true
    let clientCalls = 0;
    const clientFail = await fetchGatewayWithRetry({
      gateway: "paytm",
      url: "https://securegw.paytm.in/order/status",
      retriable: true,
      maxAttempts: 3,
      sleep: sleepMock,
      fetchImpl: async () => {
        clientCalls += 1;
        return new Response("bad request", { status: 400 });
      },
    });
    expect(clientFail.ok).toBe(false);
    expect(clientCalls).toBe(1);
    if (!clientFail.ok) {
      expect(clientFail.error).toBeInstanceOf(GatewayUpstreamError);
    }

    // Abort / timeout maps to GatewayTimeoutError (504)
    const timeoutRes = await fetchGatewayWithRetry({
      gateway: "billdesk",
      url: "https://uat.billdesk.com/pg/v1_2/orders",
      timeoutMs: 200,
      retriable: false,
      fetchImpl: async (_url, init) => {
        await new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(init.signal?.reason ?? new DOMException("Timed out", "TimeoutError"));
          });
        });
        return new Response("unreachable");
      },
    });
    expect(timeoutRes.ok).toBe(false);
    if (!timeoutRes.ok) {
      expect(timeoutRes.error).toBeInstanceOf(GatewayTimeoutError);
      expect(timeoutRes.error.statusCode).toBe(504);
    }

    // Type-level check on VerifyPaymentOutcome & Result
    expectTypeOf<
      Extract<VerifyPaymentOutcome, { status: "captured" }>["gatewayPaymentId"]
    >().toEqualTypeOf<string>();
    expectTypeOf<ReturnType<PaymentGatewayAdapter["fetchOrderStatus"]>>().toEqualTypeOf<
      Promise<Result<VerifyPaymentOutcome, AppError>>
    >();
  });
});

describe.skipIf(!hasDbEnv)(
  "Module 2.1 Circuit Breaker & Currency Router (`et_trust`)",
  () => {
    beforeEach(async () => {
      invalidateGatewayHealthCache();
      await db
        .update(gatewayHealth)
        .set({
          circuitState: "closed",
          consecutiveFailures: 0,
          openedUntil: null,
          lastFailureAt: null,
          lastErrorCode: "",
        })
        .where(inArray(gatewayHealth.gateway, ["razorpay", "billdesk", "paytm"]));
    });

    afterAll(async () => {
      invalidateGatewayHealthCache();
      await db
        .update(gatewayHealth)
        .set({
          circuitState: "closed",
          consecutiveFailures: 0,
          openedUntil: null,
          lastFailureAt: null,
          lastErrorCode: "",
        })
        .where(inArray(gatewayHealth.gateway, ["razorpay", "billdesk", "paytm"]));
      await db
        .delete(auditLog)
        .where(
          and(
            eq(auditLog.resourceType, "gateway_health"),
            inArray(auditLog.action, ["gateway.circuit_opened", "gateway.circuit_closed"])
          )
        );
    });

    it("trips open after 5 failures within 5m, resets window after >5m, recovers via half_open, and caches fast-fail reads", async () => {
      const t0 = 1_750_000_000_000;
      const clock = (offsetMs: number) => () => new Date(t0 + offsetMs);

      // 2 failures, then gap > 5m resets counter back to 1
      await recordGatewayFailureTx("billdesk", "UPSTREAM_502", clock(0));
      const f2 = await recordGatewayFailureTx("billdesk", "UPSTREAM_502", clock(10_000));
      expect(f2.consecutiveFailures).toBe(2);
      expect(f2.circuitState).toBe("closed");

      const afterGap = await recordGatewayFailureTx(
        "billdesk",
        "UPSTREAM_504",
        clock(6 * 60 * 1000)
      );
      expect(afterGap.consecutiveFailures).toBe(1);
      expect(afterGap.circuitState).toBe("closed");

      // 4 more consecutive failures within window -> 5th trips circuit OPEN
      await recordGatewayFailureTx("razorpay", "TIMEOUT", clock(0));
      await recordGatewayFailureTx("razorpay", "TIMEOUT", clock(1_000));
      await recordGatewayFailureTx("razorpay", "TIMEOUT", clock(2_000));
      await recordGatewayFailureTx("razorpay", "TIMEOUT", clock(3_000));
      const tripped = await recordGatewayFailureTx("razorpay", "TIMEOUT", clock(4_000));
      expect(tripped.circuitState).toBe("open");
      expect(tripped.consecutiveFailures).toBe(5);

      // Open circuit blocks immediately via cache until 60s cooldown passes
      const healthMap = await getAllGatewayHealth({ nowFn: clock(10_000) });
      const rzp = healthMap.get("razorpay")!;
      expect(rzp.effectiveState).toBe("open");

      // After 60s cooldown, circuit promotes to half_open and failure re-opens immediately
      const halfOpenEval = evaluateCircuitAvailability(
        { circuitState: tripped.circuitState, openedUntil: tripped.openedUntil },
        new Date(t0 + 65_000)
      );
      expect(halfOpenEval.available).toBe(true);
      expect(halfOpenEval.effectiveState).toBe("half_open");

      const reOpened = await recordGatewayFailureTx("razorpay", "HALF_OPEN_FAIL", clock(65_500));
      expect(reOpened.circuitState).toBe("open");
      expect(reOpened.openedUntil?.getTime()).toBe(t0 + 65_500 + 60_000);

      // Success closes the circuit back cleanly
      const recovered = await recordGatewaySuccessTx("razorpay", clock(66_000));
      expect(recovered.circuitState).toBe("closed");
      expect(recovered.consecutiveFailures).toBe(0);
    });

    it("enforces currency constraints and returns 2-option failover alternatives on open circuit in <50ms", async () => {
      const router = new PaymentRouter([
        makeStubAdapter("razorpay", true),
        makeStubAdapter("billdesk", true),
        makeStubAdapter("paytm", true),
      ]);

      // USD permits strictly razorpay
      const usdOpts = await router.getAvailableOptions({ currency: "USD" });
      expect(usdOpts.map((o) => o.gateway)).toEqual(["razorpay"]);

      const usdPaytm = await router.selectAdapterForCheckout("paytm", "USD");
      expect(usdPaytm.ok).toBe(false);
      if (!usdPaytm.ok) {
        expect(usdPaytm.error).toBeInstanceOf(ValidationError);
      }

      // Excluding razorpay in INR yields remaining 2 failover options
      const failoverOpts = await router.getAvailableOptions({
        currency: "INR",
        excludeGateways: ["razorpay"],
      });
      expect(failoverOpts.map((o) => o.gateway)).toEqual(["billdesk", "paytm"]);

      // Open razorpay circuit -> cached fast-fail returns GATEWAY_CIRCUIT_OPEN (503) + 2 alternatives
      const tNow = Date.now();
      for (let i = 0; i < 5; i += 1) {
        await recordGatewayFailureTx("razorpay", "503", () => new Date(tNow + i * 100));
      }
      // Prime cache once cleanly
      await getAllGatewayHealth({ nowFn: () => new Date(tNow + 1_000) });

      const startMs = performance.now();
      const gated = await router.selectAdapterForCheckout("razorpay", "INR", {
        nowFn: () => new Date(tNow + 1_500),
      });
      const elapsedMs = performance.now() - startMs;

      expect(elapsedMs).toBeLessThan(50);
      expect(gated.ok).toBe(false);
      if (!gated.ok) {
        expect(gated.error).toBeInstanceOf(GatewayCircuitOpenError);
        expect(gated.error.statusCode).toBe(503);
        expect((gated.error.details as { alternatives: string[] }).alternatives).toEqual([
          "billdesk",
          "paytm",
        ]);
      }
    });
  }
);
