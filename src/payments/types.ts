import type {
  CircuitState,
  CurrencyCode,
  PaymentGateway,
} from "../db/schema.ts";
import type { AppError, Result } from "../lib/errors.ts";

export interface GatewayHealthSnapshot {
  readonly gateway: PaymentGateway;
  readonly circuitState: CircuitState;
  readonly effectiveState: CircuitState;
  readonly consecutiveFailures: number;
  readonly openedUntil: Date | null;
  readonly lastFailureAt: Date | null;
  readonly lastSuccessAt: Date | null;
  readonly lastErrorCode: string;
}

export interface GatewayOptionView {
  readonly gateway: PaymentGateway;
  readonly label: string;
  readonly configured: boolean;
  readonly available: boolean;
  readonly circuitState: CircuitState;
  readonly retryAfterSec: number;
}

export interface CreateOrderInput {
  readonly intentCode: string;
  readonly attemptNo: number;
  readonly amountMinor: number;
  readonly currency: CurrencyCode;
  readonly donorName: string;
  readonly email: string;
  readonly phone: string;
  readonly callbackUrl?: string;
}

export interface CreateOrderOutput {
  readonly gateway: PaymentGateway;
  readonly gatewayOrderId: string;
  readonly amountMinor: number;
  readonly currency: CurrencyCode;
  readonly checkoutPayload: Readonly<Record<string, unknown>>;
  readonly gatewayMeta?: Readonly<Record<string, unknown>>;
}

export interface ClientCallbackInput {
  readonly gatewayOrderId: string;
  readonly rawBody: Readonly<Record<string, unknown>>;
  readonly expectedAmountMinor: number;
  readonly expectedCurrency: CurrencyCode;
}

export type VerifyPaymentOutcome =
  | {
      readonly status: "captured";
      readonly gatewayOrderId: string;
      readonly gatewayPaymentId: string;
      readonly capturedAmountMinor: number;
      readonly gatewayMeta?: Readonly<Record<string, unknown>>;
    }
  | {
      readonly status: "pending";
      readonly gatewayOrderId: string;
      readonly gatewayMeta?: Readonly<Record<string, unknown>>;
    }
  | {
      readonly status: "failed";
      readonly gatewayOrderId: string;
      readonly failureCode: string;
      readonly failureMessage: string;
      readonly gatewayMeta?: Readonly<Record<string, unknown>>;
    };

export interface WebhookVerifyInput {
  readonly rawBody: Buffer;
  readonly headers: Readonly<Record<string, string | undefined>>;
}

export interface NormalizedWebhookEvent {
  readonly gateway: PaymentGateway;
  readonly gatewayEventId: string;
  readonly eventType: string;
  readonly gatewayOrderId: string;
  readonly outcome: VerifyPaymentOutcome | null;
  readonly payload: Readonly<Record<string, unknown>>;
}

export interface OrderStatusProbeInput {
  readonly gatewayOrderId: string;
  readonly attemptNo: number;
  readonly intentCode: string;
  readonly expectedAmountMinor: number;
  readonly expectedCurrency: CurrencyCode;
}

export interface RefundRequestInput {
  readonly idempotencyKey: string;
  readonly gatewayPaymentId: string;
  readonly amountMinor: number;
  readonly currency: CurrencyCode;
  readonly reason: string;
}

export interface RefundOutput {
  readonly gatewayRefundId: string;
  readonly status: "queued" | "processing" | "succeeded";
  readonly gatewayMeta?: Readonly<Record<string, unknown>>;
}

export interface PaymentGatewayAdapter {
  readonly gateway: PaymentGateway;
  isConfigured(): boolean;
  createOrder(input: CreateOrderInput): Promise<Result<CreateOrderOutput, AppError>>;
  verifyClientCallback(
    input: ClientCallbackInput
  ): Promise<Result<VerifyPaymentOutcome, AppError>>;
  verifyWebhook(
    input: WebhookVerifyInput
  ): Promise<Result<NormalizedWebhookEvent, AppError>>;
  fetchOrderStatus(
    input: OrderStatusProbeInput
  ): Promise<Result<VerifyPaymentOutcome, AppError>>;
  initiateRefund(input: RefundRequestInput): Promise<Result<RefundOutput, AppError>>;
}
