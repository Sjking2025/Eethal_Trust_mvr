# ADR-002: PostgreSQL (`et_trust`) as ACID Source of Truth with Transactional Outbox to Firestore

**Status:** Accepted
**Date:** 2026-12-25
**Issue:** N/A (Phase 0 Baseline)

## Context

`ET_prod` originally wrote to Express/PostgreSQL with a client-side Firestore fallback in `src/lib/trustStore.js`. For real money movement, webhook deduplication, and immutable 80G tax receipts, inline dual writes from client or server risk split-brain state, orphan records, or duplicate donations if one datastore succeeds and the other fails mid-request.

## Decision

PostgreSQL 19 (`et_trust`) is the sole ACID source of truth for `payment_intents`, `payment_attempts`, `webhook_events`, `refunds`, `gateway_health`, `donations`, `audit_log`, and `outbox_events`:

1. **Zero Orphan Records & Strict Relational Integrity:** All child ledger tables enforce `NOT NULL` + `ON DELETE RESTRICT` foreign keys (`payment_attempts.intent_id -> payment_intents.id`, `refunds.attempt_id -> payment_attempts.id`). Online gateway checkouts never pre-insert an unverified `donations` row at checkout initiation; instead, the verified `donations` row (`receipt_no`, `payment_intent_id UNIQUE`) is inserted/settled **atomically inside the same PostgreSQL transaction** that marks `payment_attempts.status = 'captured'` and `payment_intents.status = 'captured'`. Abandoned `payment_intents` past `expires_at` transition cleanly to `expired` without touching `donations`.
2. **Database-Enforced Anti-Duplication & Idempotency:** Unique partial index `ux_payment_attempts_one_captured_per_intent` guarantees at most one captured attempt per intent; `UNIQUE(gateway, gateway_event_id)` on `webhook_events` guarantees replay-safe webhook ingestion.
3. **Speed, Outbox Sync & Raw-Body Webhooks:** Hot-path reads use covering/partial indexes (`ix_payment_intents_status_expires`, `ix_webhook_events_unprocessed`, `ix_outbox_events_pending`) and bounded `pg` pool/statement timeouts. Firestore read-model updates run asynchronously via `outbox_events` (`FOR UPDATE SKIP LOCKED`), never inline. Webhook routes mount `express.raw()` ahead of `express.json()` so HMAC/JWS signatures verify exact raw bytes before touching PostgreSQL.

## Alternatives Considered

### Option 1: Firestore as Primary Ledger with Cloud Functions
- **Pros:** Tight Firebase Auth rules integration; zero local SQL setup.
- **Cons:** Lacks multi-table ACID foreign keys, `SELECT ... FOR UPDATE`, partial unique constraints, and `pgcrypto`/SQL audit triggers needed for financial reconciliation.
- **Why not:** Weak relational invariants for multi-attempt payment failover and 80G audit trails.

### Option 2: Synchronous Dual-Write (Postgres + Firestore in Same Request)
- **Pros:** Immediate consistency when both succeed.
- **Cons:** Network failure on the second write leaves Postgres and Firestore permanently out of sync without distributed two-phase commit.
- **Why not:** Split-brain failure mode flagged across all engineering roles.

## Rationale

`et_trust` is running locally on PostgreSQL 19 and provides native transactional locking, engine-enforced single-capture constraints, and clean separation of `et_app_rw` vs. `et_migrator` privileges (`/postgres-patterns`, `/database-standards`).

## Consequences

**Positive:**
- Guaranteed atomic single capture and replay-safe `webhook_events` deduplication.
- No browser-forged `Verified` donation records.

**Negative / Trade-offs:**
- Production deployment requires a managed PostgreSQL instance (`et_trust`) and an outbox relay worker.

**Risks & Mitigations:**
- **Risk:** Global `express.json()` corrupts raw body bytes before HMAC/JWS verification. **Mitigation:** Mount `express.raw()` exclusively on `/api/v1/webhooks/:gateway` before `express.json()`.
- **Risk:** Firestore dashboard cache lags behind Postgres by a few seconds. **Mitigation:** Donor UI polls canonical `/api/v1/payments/intents/:id` directly from `et_trust`.
