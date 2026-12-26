import { PAYMENT_GATEWAYS, type CurrencyCode, type PaymentGateway } from "../db/schema.ts";
import { err, ok, ValidationError, type AppError, type Result } from "../lib/errors.ts";
import { evaluateCircuitAvailability, getAllGatewayHealth } from "./circuitBreaker.ts";
import { GatewayCircuitOpenError } from "./retry.ts";
import type {
  GatewayHealthSnapshot,
  GatewayOptionView,
  PaymentGatewayAdapter,
} from "./types.ts";

const GATEWAY_DISPLAY_LABELS = {
  razorpay: "Razorpay",
  billdesk: "BillDesk",
  paytm: "Paytm",
} as const satisfies Record<PaymentGateway, string>;

const CURRENCY_GATEWAY_ORDER: Record<CurrencyCode, readonly PaymentGateway[]> = {
  INR: ["razorpay", "billdesk", "paytm"],
  USD: ["razorpay"],
};

export interface GatewaySelectionOptions {
  readonly currency: CurrencyCode;
  readonly excludeGateways?: readonly PaymentGateway[];
  readonly bypassCache?: boolean;
  readonly nowFn?: () => Date;
}

/**
 * Coordinates 3 payment gateway adapters (`razorpay`, `billdesk`, `paytm`) with
 * currency compatibility checks, `< 50ms` circuit-breaker gating, and 2-option failover ordering.
 */
export class PaymentRouter {
  private readonly adapters: ReadonlyMap<PaymentGateway, PaymentGatewayAdapter>;

  constructor(adapters: readonly PaymentGatewayAdapter[] = []) {
    const map = new Map<PaymentGateway, PaymentGatewayAdapter>();
    for (const adapter of adapters) {
      map.set(adapter.gateway, adapter);
    }
    this.adapters = map;
  }

  getAdapter(gateway: PaymentGateway): PaymentGatewayAdapter | undefined {
    return this.adapters.get(gateway);
  }

  /**
   * Lists ordered gateway options for checkout or 2-option failover, placing healthy
   * configured gateways first and filtering excluded failed gateways.
   *
   * @param options - Currency, excluded failed gateways, and cache settings
   * @returns Ordered array of `GatewayOptionView` descriptors
   */
  async getAvailableOptions(
    options: GatewaySelectionOptions
  ): Promise<readonly GatewayOptionView[]> {
    const now = (options.nowFn ?? (() => new Date()))();
    const healthMap = await getAllGatewayHealth({
      nowFn: () => now,
      ...(options.bypassCache !== undefined ? { bypassCache: options.bypassCache } : {}),
    });
    const excluded = new Set(options.excludeGateways ?? []);
    const eligible = CURRENCY_GATEWAY_ORDER[options.currency].filter(
      (gw) => !excluded.has(gw)
    );

    const views = eligible.map((gw) =>
      this.buildOptionView(gw, healthMap.get(gw), now)
    );
    return [...views].sort((a, b) => Number(b.available) - Number(a.available));
  }

  /**
   * Verifies currency support, adapter configuration, and circuit-breaker availability
   * in `< 50ms` via cached `gateway_health` state before calling upstream APIs.
   *
   * @param gateway - Selected gateway ID
   * @param currency - Donation currency (`INR` | `USD`)
   * @param options - Optional cache bypass or clock override
   * @returns `Result<PaymentGatewayAdapter, AppError>` (`GatewayCircuitOpenError` with alternatives on open)
   * @nist ac-3 "Access enforcement (currency & gateway eligibility)"
   * @nist sc-5 "Denial-of-service protection (open-circuit fast-fail)"
   */
  async selectAdapterForCheckout(
    gateway: PaymentGateway,
    currency: CurrencyCode,
    options: { readonly bypassCache?: boolean; readonly nowFn?: () => Date } = {}
  ): Promise<Result<PaymentGatewayAdapter, AppError>> {
    if (!CURRENCY_GATEWAY_ORDER[currency].includes(gateway)) {
      return err(
        new ValidationError(`${currency} contributions are not supported via ${gateway}.`)
      );
    }

    const now = (options.nowFn ?? (() => new Date()))();
    const healthMap = await getAllGatewayHealth({
      nowFn: () => now,
      ...(options.bypassCache !== undefined ? { bypassCache: options.bypassCache } : {}),
    });
    const view = this.buildOptionView(gateway, healthMap.get(gateway), now);
    const adapter = this.adapters.get(gateway);

    if (!adapter || !view.configured) {
      const alternatives = this.findAvailableAlternatives(currency, gateway, healthMap, now);
      return err(new GatewayCircuitOpenError(gateway, 0, alternatives));
    }
    if (!view.available) {
      const alternatives = this.findAvailableAlternatives(currency, gateway, healthMap, now);
      return err(new GatewayCircuitOpenError(gateway, view.retryAfterSec, alternatives));
    }
    return ok(adapter);
  }

  private buildOptionView(
    gateway: PaymentGateway,
    snapshot: GatewayHealthSnapshot | undefined,
    now: Date
  ): GatewayOptionView {
    const adapter = this.adapters.get(gateway);
    const configured = Boolean(adapter?.isConfigured());
    const availability = snapshot
      ? evaluateCircuitAvailability(
          { circuitState: snapshot.circuitState, openedUntil: snapshot.openedUntil },
          now
        )
      : { available: true, effectiveState: "closed" as const, retryAfterSec: 0 };

    return {
      gateway,
      label: GATEWAY_DISPLAY_LABELS[gateway],
      configured,
      available: configured && availability.available,
      circuitState: availability.effectiveState,
      retryAfterSec: availability.retryAfterSec,
    };
  }

  private findAvailableAlternatives(
    currency: CurrencyCode,
    failedGateway: PaymentGateway,
    healthMap: ReadonlyMap<PaymentGateway, GatewayHealthSnapshot>,
    now: Date
  ): readonly PaymentGateway[] {
    return PAYMENT_GATEWAYS.filter((gw) => {
      if (gw === failedGateway) return false;
      if (!CURRENCY_GATEWAY_ORDER[currency].includes(gw)) return false;
      return this.buildOptionView(gw, healthMap.get(gw), now).available;
    });
  }
}
