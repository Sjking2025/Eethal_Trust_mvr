# ADR-001: Unified 3-Gateway Payment Adapter (Razorpay, BillDesk, Paytm) with 2-Option Failover

**Status:** Accepted
**Date:** 2026-12-25
**Issue:** N/A (Phase 0 Baseline)

## Context

Eethal Trust currently generates synthetic client-side `ANK-*` donation references in `src/pages/DonatePage.jsx` with manual UTR review. Relying on a single online payment gateway exposes donations to provider outages, bank-rail downtime, or regional card/UPI failures. Donors need three independent payment processors (`Razorpay`, `BillDesk`, `Paytm`) plus the Ripple UPI QR direct option, with seamless switching to either of the remaining two gateways if any one fails—without double charges, duplicate donations, or checkout latency spikes.

## Decision

We implement a single `PaymentGatewayAdapter` TypeScript interface returning `Result<T, AppError>` across `razorpay`, `billdesk`, and `paytm`, coordinated by a circuit-breaker router (`closed | open | half_open`) and an explicit `payment_intents` -> `payment_attempts` lineage:

1. **Idempotency & No Duplications:** Every `POST /api/v1/payments/intents` call requires a client-supplied UUID `idempotency_key` (`UNIQUE` in `payment_intents`), and every `failover` attempt increments `attempt_no` under `UNIQUE(intent_id, attempt_no)` so double-clicks, network retries, or tab refreshes return the existing intent/attempt cleanly.
2. **Pre-Failover Lock & No Double Charge:** Before allowing a failover attempt on Gateway B or C, the server locks the parent `payment_intents` row (`SELECT ... FOR UPDATE`), verifies no attempt is already `captured`, and runs `fetchOrderStatus` against the prior gateway. Only one captured attempt is permitted per intent (`ux_payment_attempts_one_captured_per_intent` partial unique index). Any late capture webhook arriving after another gateway already captured is recorded on its own `payment_attempts` row, blocked from creating a second `donations` receipt, and **automatically enqueues an idempotent gateway refund job in `outbox_events` while marking the duplicate attempt `refund_pending`**.
3. **Routing & Speed/Performance:** `razorpay` serves as the default primary online gateway (and exclusive processor for `USD` donations unless FCRA routing is added to secondary gateways), while `INR` donors can switch immediately to `billdesk` or `paytm` or Ripple UPI QR. Gateway checkout scripts lazy-load on selection, HTTP/SDK calls enforce `AbortSignal` timeouts (`<= 5s`), and cached `gateway_health` circuit state lets unhealthy gateways fail fast in `<50ms`.

## Alternatives Considered

### Option 1: Single Payment Gateway (Razorpay Only)
- **Pros:** Fastest initial build; one merchant dashboard and one webhook format.
- **Cons:** Single point of failure during bank/gateway downtime; violates requirement for 3 selectable options with 2 fallbacks.
- **Why not:** Does not survive single-provider outages.

### Option 2: Separate Ad-Hoc Endpoints and UI Flows per Gateway
- **Pros:** Each gateway can expose custom fields without an abstraction layer.
- **Cons:** Duplicates validation, error handling, retry logic, and checkout state across three code paths (`coding-standards` DRY violation) and breaks shared intent failover.
- **Why not:** High maintenance burden and split-brain failover state.

### Option 3 (chosen): Unified `PaymentGatewayAdapter` + Circuit-Breaker Failover Router
- **Pros:** Uniform `Result<T, AppError>` contract, shared Zod validation and raw-body webhook pipeline, safe intent-locked failover across all 3 gateways, and phased delivery (primary gateway E2E first, then secondary adapters in parallel).
- **Cons:** Requires strict state-machine locking and reconciliation to avoid late-webhook double-capture.
- **Why not:** Chosen option.

## Rationale

An adapter interface + parent `payment_intents` model isolates gateway-specific cryptography (Razorpay HMAC-SHA256, BillDesk JWS, Paytm Checksum) while guaranteeing uniform error handling, rate limiting, and atomic anti-double-capture enforcement.

## Consequences

**Positive:**
- Zero re-typing for donors during gateway failure; resilient across bank/UPI rails.
- Clean separation of concerns across `src/payments/adapters/` and `src/routes/`.

**Negative / Trade-offs:**
- Three merchant onboarding/compliance cycles and three webhook verification formats to test and maintain.

**Risks & Mitigations:**
- **Risk:** Timed-out primary gateway completes via late webhook after secondary gateway captures. **Mitigation:** Pre-failover `fetchOrderStatus` check, unique partial index `ux_payment_attempts_one_captured_per_intent`, and explicit `refund_pending` alert/auto-refund workflow.
- **Risk:** Async SDK script failures bypassed by React `ErrorBoundary`. **Mitigation:** Wrap dynamic script loading and checkout promises in explicit `try/catch` + `AbortSignal` timeouts feeding the failover sheet.
