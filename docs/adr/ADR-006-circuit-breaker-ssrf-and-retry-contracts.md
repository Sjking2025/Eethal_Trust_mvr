# ADR-006: Hybrid `gateway_health` Circuit Breaker Cache, Outbound SSRF Guard & Uniform `Retry-After` Contracts

**Status:** Accepted  
**Date:** 2026-12-25  
**Deciders:** Sanjay R., Eethal Trust Engineering Team (`Milestone v2.3 — Module 2.1`)

## Context

In `ET_prod`'s 3-gateway router (`razorpay`, `billdesk`, `paytm`), checking gateway circuit health synchronously from PostgreSQL on every request adds avoidable query load, while keeping circuit state purely in memory causes split-brain outages across processes or deployments. Meanwhile, outbound gateway fetch helpers need protection against HTTPS downgrade/SSRF misconfigurations, unread non-2xx socket leaks, caller abort misclassification (`499` vs `504`), and missing `Retry-After` headers on `503` circuit-open responses.

## Decision

1. **PostgreSQL `gateway_health` + Short-Lived Invalidated Read Cache:** Store durable circuit states (`closed | open | half_open`), `consecutiveFailures`, `openedUntil`, and `@nist au-2` audit events (`gateway.circuit_opened`, `gateway.circuit_closed`) under `FOR UPDATE` row locks (`src/payments/circuitBreaker.ts`), paired with a `5s` in-memory TTL cache invalidated immediately on every state write so open circuits reject in `< 50ms`. Cooldown expiry automatically promotes `open -> half_open` both on read and inside `computeNextFailureState()`, so a single failed probe re-opens for `60s`.
2. **Fail-Closed Outbound Security & Bounded Transport Hygiene:** Execute `assertSecureGatewayUrl()` (`https:` required, no embedded credentials, private/loopback/IMDS SSRF hosts blocked) before opening outbound sockets (`src/payments/retry.ts`), bound requests with `AbortSignal.timeout(5s)`, cancel non-2xx response streams before retrying strictly `retriable: true` endpoints, and classify caller cancellation cleanly as `GatewayCancelledError` (`499 REQUEST_CANCELLED`) rather than an upstream `504` timeout.
3. **Uniform `Retry-After` & Safe User Message Contracts:** Extract `readRetryAfterSec()` in `src/lib/errors.ts` so both `429 RateLimitError` and `503 GatewayCircuitOpenError` emit HTTP `Retry-After` headers and populate donor-safe messages in `getUserMessage()`.

## Alternatives Considered

### Alternative 1: Pure In-Memory Circuit Breaker Map
- **Pros:** Zero database tables or row locks.
- **Cons:** Circuit state resets on process restart and diverges across horizontal worker/web instances, violating auditability.
- **Why not:** Loses durable `@nist au-2` outage history and cross-process consistency.

### Alternative 2: Synchronous PostgreSQL Query on Every Checkout Pre-Check
- **Pros:** Zero in-memory cache invalidation logic.
- **Cons:** Adds database round-trips to the hot `< 50ms` fail-fast path even when a gateway is already known open.
- **Why not:** Caching reads for `5s` with immediate write invalidation delivers `< 1ms` fast-fail while preserving ACID state transitions.

## Consequences

### Positive
- Open-circuit failover routes return remaining 2 healthy gateways (`alternatives`) in `< 50ms` with standard `503 Retry-After` semantics.
- Eliminates keep-alive socket leaks on non-2xx retries and closes outbound SSRF/plaintext HTTP vectors fail-closed.

### Negative / Trade-offs
- Multi-instance deployments share persistent `gateway_health` state via Postgres with up to `5s` read cache convergence lag on external node updates.

### Risks & Mitigations
- **Risk:** Clock skew on `openedUntil` if DB and app servers drift. **Mitigation:** Circuit transitions evaluate cooldown consistently from server clock / Postgres timestamps and reset cleanly on `recordGatewaySuccessTx()`.
