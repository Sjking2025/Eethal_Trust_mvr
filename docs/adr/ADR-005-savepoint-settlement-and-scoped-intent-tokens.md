# ADR-005: Savepoint Capture Settlement, Post-Rollback Expiry Persistence & Scoped Guest Intent Tokens

**Status:** Accepted  
**Date:** 2026-12-25  
**Deciders:** Sanjay R., Eethal Trust Engineering Team (`Milestone v2.2 — Phase 1`)

## Context

Implementing Phase 1's ACID payment ledger (`et_trust`), concurrency tests, and outbox/expiry workers exposed three concrete boundary constraints: (1) throwing `ConflictError("INTENT_EXPIRED")` after updating `status = 'expired'` inside `db.transaction()` caused PostgreSQL to roll back the status transition; (2) unhandled unique-index races (`23505`) inside a transaction immediately abort the PG transaction block unless isolated; and (3) unauthenticated donors polling `/api/v1/payments/intents/:id` require proof scoped strictly to one checkout session without weakening fail-closed security or leaking PAN/card metadata.

## Decision

1. **`SAVEPOINT`-Isolated Settlement & Out-of-TX Expiry State:** Lock `payment_intents` (`SELECT ... FOR UPDATE`) before touching child tables. Guard `payment_attempts.status = 'captured'` with a named `SAVEPOINT sp_attempt_capture` so any concurrent SQLSTATE `23505` rolls back only the conflicting statement and deterministically queues `refund_pending` + `refunds` + `outbox_events` (`execute_gateway_refund`) without aborting the parent transaction or issuing a second `donations` row. When `preparePaymentAttemptTx()` detects an overdue intent and throws `ConflictError("INTENT_EXPIRED")`, persist `status = 'expired'` outside the rolled-back transaction (with a predicate preserving any terminal `captured` state), while `expiryWorker.ts` probes upstream `fetchOrderStatus` before expiring so stealth captures settle safely.
2. **Scoped Fail-Closed HMAC Guest Intent Tokens & PII Redaction:** Issue `v1` HMAC-SHA256 tokens (`src/lib/intentToken.ts`) bound strictly to `(intentId, intentCode)` with a `2h` default TTL and constant-time verification (`crypto.timingSafeEqual`). Production requires a `>= 32`-character `INTENT_TOKEN_SECRET` (fail closed via `ConfigurationError`), while dev/test uses a process-local random fallback rather than a static secret string. All `gatewayMeta`, `webhook_events.payload`, and `>=500` logs strip card/CVV/PIN/token keys and redact/mask PAN (`src/lib/pii.ts`), and Firestore projections mask PAN (`maskPan()`).
3. **`FOR UPDATE SKIP LOCKED` Outbox Isolation:** `outboxWorker.ts` claims due jobs inside a short transaction (`for("update", { skipLocked: true })`) and releases DB locks before invoking external Firestore or gateway refund APIs, retiring transient failures with jittered exponential backoff up to `dead_letter`.

## Alternatives Considered

### Alternative 1: Store Static Fallback Signing Secret & Catch Top-Level Transaction Rollbacks
- **Pros:** Fewer lines of code (`no SAVEPOINT`, single `.env` check).
- **Cons:** Hardcoded fallback secrets create security vulnerabilities if `NODE_ENV` is misconfigured; catching `23505` without `SAVEPOINT` leaves PostgreSQL in `25P02` aborted transaction state (`current transaction is aborted`), forcing a full retry round-trip or failing to queue the duplicate-capture auto-refund.
- **Why not:** Breaks atomic guarantee that late secondary captures immediately convert into queued auto-refunds in one ACID commit.

### Alternative 2: Use Browser Cookies or `localStorage` UUIDs Without HMAC Signing for Guest Status Polling
- **Pros:** Simpler client storage without header signing.
- **Cons:** Guessing sequential numeric `intentId` exposes donor PII across sessions (IDOR), and cookie state complicates logout/shared-kiosk isolation (`ADR-004`).
- **Why not:** Cryptographically scoped `X-Intent-Token` enforces strict single-intent authorization.

## Consequences

### Positive
- Concurrent multi-gateway capture races deterministically yield `1` Verified 80G receipt and `1` queued auto-refund without aborted transactions or orphan rows (`41/41` live `et_trust` + unit tests passing).
- Production startup fails fast on weak DB config (`readDbPoolConfig`) or missing `INTENT_TOKEN_SECRET`, and `npm audit --omit=dev` reports `0` runtime advisories after isolating CLI tools into `devDependencies`.

### Negative
- Requires managing `INTENT_TOKEN_SECRET` alongside PostgreSQL and gateway credentials in production deployment environments.

### Risks & Mitigations
- **Risk:** Upstream `fetchOrderStatus` timeout during expiry sweep could cause a stealth capture to be marked `expired`. **Mitigation:** `expiryWorker.ts` catches per-candidate probe errors and skips expiration (`skipped += 1`), preserving pending/reconcilable state until the next sweep.
