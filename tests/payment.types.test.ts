import { expectTypeOf } from "vitest";
import { describe, expect, it } from "vitest";
import type {
  CreatePaymentIntentResult,
  RecordWebhookEventResult,
  SettleAttemptCaptureParams,
  SettleAttemptCaptureResult,
} from "../src/db/paymentTypes.ts";
import type { PaymentGateway, RefundRow } from "../src/db/schema.ts";
import type { AppError, Result } from "../src/lib/errors.ts";
import {
  assertNever,
  GATEWAY_MODE_LABELS,
  type OnlineIntentCreateInput,
} from "../src/lib/paymentValidation.ts";
import { sanitizeGatewayMetadata } from "../src/lib/pii.ts";

describe("Module 1.2 Compile-Time Type Contracts", () => {
  it("preserves discriminated union shapes on Result, settlement, and webhooks", () => {
    expectTypeOf<Result<number, AppError>>().toEqualTypeOf<
      | { ok: true; value: number }
      | { ok: false; error: AppError }
    >();

    type RefundQueued = Extract<
      SettleAttemptCaptureResult,
      { outcome: "duplicate_capture_refund_queued" }
    >;
    expectTypeOf<RefundQueued["refund"]>().toEqualTypeOf<RefundRow>();

    type FirstCaptured = Extract<SettleAttemptCaptureResult, { outcome: "captured" }>;
    expectTypeOf<FirstCaptured["refund"]>().toEqualTypeOf<null>();

    expectTypeOf<RecordWebhookEventResult["isDuplicate"]>().toEqualTypeOf<boolean>();
    expectTypeOf<CreatePaymentIntentResult["isReplay"]>().toEqualTypeOf<boolean>();
  });

  it("enforces exhaustive gateway mode label mapping and readonly input contracts", () => {
    expectTypeOf(GATEWAY_MODE_LABELS).toExtend<Record<PaymentGateway, string>>();
    expectTypeOf<OnlineIntentCreateInput["currency"]>().toEqualTypeOf<"INR" | "USD">();
    expectTypeOf<OnlineIntentCreateInput["preferredGateway"]>().toEqualTypeOf<
      "razorpay" | "billdesk" | "paytm"
    >();

    expectTypeOf<SettleAttemptCaptureParams["gatewayMeta"]>().toEqualTypeOf<
      Readonly<Record<string, unknown>> | undefined
    >();
    expectTypeOf<Parameters<typeof sanitizeGatewayMetadata>[0]>().toEqualTypeOf<
      Readonly<Record<string, unknown>>
    >();

    // Exhaustive switch check with assertNever compiles cleanly across all gateways
    const check = (gw: PaymentGateway): string => {
      switch (gw) {
        case "razorpay":
        case "billdesk":
        case "paytm":
          return GATEWAY_MODE_LABELS[gw];
        default:
          return assertNever(gw);
      }
    };
    expect(check("paytm")).toBe("Paytm Online");
  });
});
