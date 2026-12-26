# Software Requirements Specification (SRS) — Eethal Trust (`ET_prod`) v2.1

**Version:** 2.1 (Confirmed — Gate `G-02` Approved)  
**Date:** 2026-12-25  
**Target Branch:** `development`  
**ADRs Referenced:** [ADR-001](adr/ADR-001-multi-gateway-failover.md), [ADR-002](adr/ADR-002-postgres-sot-transactional-outbox.md), [ADR-003](adr/ADR-003-hybrid-donor-auth-and-80g.md)

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the functional, architectural, security, data-integrity, and performance requirements for **Eethal Trust (`ET_prod`) v2.1**: upgrading the platform with **multi-provider donor authentication** and a **resilient 3-gateway payment architecture (`Razorpay`, `BillDesk`, `Paytm`) with 2-option failover and Ripple UPI QR fallback**, backed by PostgreSQL 19 (`et_trust`) as the sole ACID ledger.

### 1.2 Scope
- **In Scope:**
  - Multi-provider Firebase donor authentication (Google Sign-In, Email/Password with email verification, Phone OTP) and authenticated donor dashboard (`/donate/receipts` / profile modal).
  - Guest-allowed donation checkout with short-lived scoped receipt tokens and post-payment atomic donation claiming (`POST /api/v1/auth/claim-donations`).
  - Unified `PaymentGatewayAdapter` contract and failover orchestrator supporting **Razorpay**, **BillDesk**, and **Paytm** (user chooses either of the remaining 2 if any gateway fails or times out, plus existing **Ripple UPI QR** direct fallback).
  - Server-authoritative 80G verification, atomic `donations` settlement, raw-body webhook ingestion, circuit breaker health tracking, automatic late-capture refund outbox, and asynchronous Postgres-to-Firestore outbox sync.
  - Bilingual (English / Tamil) UI parity, WCAG AA accessibility, and `vitest` + `supertest` automated test suite.
- **Out of Scope (v2.1):**
  - Automated NACH/e-Mandate bank pulls beyond gateway-hosted recurring checkout links.
  - Multi-tenant white-labeling for external NGOs.
  - Automated tax-filing uploads to the Indian Income Tax portal (Form 10BD generation remains a separate export/staff workflow).

### 1.3 Problem Statement
Currently, `src/pages/DonatePage.jsx` creates synthetic client-side `ANK-*` payment references in `Pending UTR` status and relies on local browser storage or Google-only sign-in (`src/lib/authContext.jsx`). Production charitable fundraising requires:
1. Instant server-verified 80G receipts rather than synthetic client references.
2. Zero single-provider outage risk across Indian payment rails (UPI, cards, netbanking) via 3 independent gateways (`Razorpay`, `BillDesk`, `Paytm`).
3. Strict transactional guarantees: **idempotency, no orphan records, no duplicate donations, and zero double charges**.

### 1.4 Definitions & Acronyms
- **`et_trust`:** Local/production PostgreSQL 19 ACID database.
- **Intent (`payment_intents`):** Logical donor checkout request identified by a unique `idempotency_key`, tracking currency, amount, fund, and final settlement status.
- **Attempt (`payment_attempts`):** Concrete processor order/transaction created under one intent for a specific gateway (`razorpay`, `billdesk`, or `paytm`).
- **Failover:** Donor-initiated or circuit-assisted transition from a failed/timed-out attempt on Gateway A to either healthy alternative (Gateway B or C) or Ripple UPI QR under the **same** parent intent.
- **80G Receipt:** Indian Income Tax exemption receipt issued only after server-verified capture (or staff UTR confirmation for manual transfers).

### 1.5 Audience
Trust administrators, backend/frontend engineers, QA reviewers, and security auditors executing the Paadhai delivery workflow (`release-plan` → `dev-test` → `dev-implement` → `dev-audit` → `dev-release`).

---

## 2. Overall Description

### 2.1 Product Perspective
`ET_prod` v2.1 extends the existing Express 5 + React 19 + Vite 8 application without breaking public pages (`TrustLedger`, `MediaGallery`, `Social`, `Sponsors`, `Contact`, existing `/donate?tab=direct` Ripple UPI QR, or `/admin` CMS). `et_trust` already hosts 8 core tables (`users`, `donations`, `enquiries`, `media_items`, `social_posts`, `sponsors`, `testimonials`, `vouchers`); v2.1 adds relational payment, webhook, refund, outbox, circuit-breaker, and audit tables via forward-only Drizzle SQL migrations.

### 2.2 User Roles & Permissions
| Role | Capabilities | Auth Mechanism |
|------|--------------|----------------|
| **Guest Donor** | Browse funds, submit manual UTR donation, initiate online gateway checkout, switch failover gateways, view/download masked 80G receipt for current session | Short-lived HMAC `intent_access_token` |
| **Authenticated Donor (`user`)** | All guest capabilities + multi-provider login (Google / Email / Phone OTP), view own receipt history (`/api/v1/donations/mine`), claim guest receipts, download unmasked own 80G PDFs | Firebase ID token (`email_verified` or `phone_number`) synced to `users` |
| **Trust Staff (`staff` / `admin`)** | Verify/reject manual `Pending UTR` donations, inspect reconciled gateway health, manually resolve flagged `refund_pending` alerts, manage ledger/CMS | Firebase Auth + Postgres `users.role IN ('staff', 'admin')` |

### 2.3 Assumptions & Dependencies
- PostgreSQL 19 (`et_trust`) is running locally (`SQL_HOST=localhost`) and managed in production with TLS and separated `et_migrator` vs. `et_app_rw` roles.
- Merchant sandbox/test credentials for Razorpay, BillDesk (UAT JOSE keys), and Paytm are supplied exclusively via environment variables (`.env`), never committed to git or exposed in client responses.
- System clock synchronization (NTP) is assumed for webhook replay windows and JWT/JWS timestamp checks.

---

## 3. Functional Requirements

### FR-1: Multi-Provider Firebase Donor Authentication
- **Priority:** P0 (Must Have)
- **Description:** Extend `src/lib/authContext.jsx` and `AuthModal` to support Google Sign-In, Email/Password sign-up/sign-in (requiring verified email for receipt access), and Phone OTP (with visible reCAPTCHA container handling and formatted error feedback). Keep Firebase ID token sync via `POST /api/v1/auth/session` / `GET /api/v1/auth/me`.
- **Acceptance Criteria:**
  1. Unverified email/password accounts (`email_verified === false`) receive HTTP `403` (`EMAIL_NOT_VERIFIED`) when calling `GET /api/v1/donations/mine` or `POST /api/v1/auth/claim-donations`, with a clear UI action to resend verification email.
  2. Signing in via Phone OTP or verified Email/Google synchronizes a single normalized row in `users` (`uid UNIQUE`) without duplicating existing user records across auth refreshes.

### FR-2: Atomic Post-Payment Receipt Claiming & Donor History
- **Priority:** P0 (Must Have)
- **Description:** Allow authenticated donors to view all their captured and pending donations and claim past guest donations matching their verified email or verified phone number.
- **Acceptance Criteria:**
  1. `POST /api/v1/auth/claim-donations` runs inside a PostgreSQL transaction updating `donations` and `payment_intents` only `WHERE owner_user_id IS NULL` and verified identity matches (`LOWER(email) = LOWER(token.email)` when `email_verified = true`, or exact normalized `phone` when `token.phone_number` exists), returning claimed count with zero duplicated rows.
  2. `GET /api/v1/donations/mine` uses cursor/keyset pagination (`limit <= 50`), returns only records where `owner_user_id = req.user.id`, and masks PAN except when explicitly downloaded by the verified owner.

### FR-3: Idempotent Payment Intent Creation (No Duplications, No Orphans)
- **Priority:** P0 (Must Have)
- **Description:** `POST /api/v1/payments/intents` validates donor payload via Zod, enforces a required client UUID `idempotency_key`, persists a `payment_intents` row and first `payment_attempts` row (`attempt_no = 1`) in one ACID transaction, and never inserts into `donations` prior to capture.
- **Acceptance Criteria:**
  1. Re-submitting the same `idempotency_key` with identical amount/fund/currency returns HTTP `200` with the existing `intent_id`, active attempt checkout parameters, and `intent_access_token` without calling the upstream gateway again.
  2. Re-using an existing `idempotency_key` with a mismatched amount, currency, or fund returns HTTP `409` (`IDEMPOTENCY_CONFLICT`).
  3. Online checkout initiation creates **0** rows in `donations`; a `donations` record is inserted **only** when capture succeeds (preventing orphan/abandoned donation rows).

### FR-4: Unified 3-Gateway Adapter & Checkout Execution
- **Priority:** P0 (Must Have)
- **Description:** Implement `PaymentGatewayAdapter` (`createOrder`, `verifyClientCallback`, `verifyWebhook`, `fetchOrderStatus`, `initiateRefund`) across `Razorpay`, `BillDesk`, and `Paytm`, returning typed `Result<T, AppError>`. Server computes exact paise/cents integer amounts from validated numeric INR/USD input.
- **Acceptance Criteria:**
  1. `INR` intents support selecting `razorpay` (default), `billdesk`, or `paytm` (subject to circuit health); `USD` intents default and restrict online card/wallet rails to `razorpay` (unless secondary gateways are explicitly enabled via feature flag).
  2. Client never supplies server receipt status, gateway fees, or signature overrides; `verify` rejects invalid/tampered gateway signatures with HTTP `400` (`INVALID_SIGNATURE`) and records an immutable row in `audit_log`.

### FR-5: 2-Option Interactive Failover & Anti-Double-Charge Lock
- **Priority:** P0 (Must Have)
- **Description:** If an attempt fails synchronously, hits the 5-second SDK load/API `AbortSignal` timeout, is cancelled by the donor, or targets an `open` circuit gateway, the UI presents the **remaining 2 online gateways** plus **Ripple UPI QR** (`?tab=direct` / inline tab) with donor fields preserved. Choosing another gateway calls `POST /api/v1/payments/intents/:id/failover`.
- **Acceptance Criteria:**
  1. Before creating `attempt_no + 1`, the server executes `SELECT ... FOR UPDATE` on `payment_intents(id)`, aborts with HTTP `409` (`INTENT_ALREADY_CAPTURED`) if any attempt is already `captured`, and calls `fetchOrderStatus` on the prior attempt's gateway (marking the intent `captured` and returning the existing receipt if the prior gateway actually succeeded).
  2. The Postgres partial unique index `ux_payment_attempts_one_captured_per_intent` makes two concurrent captures on the same intent physically impossible at the database engine level (`23505` conflict handled gracefully).

### FR-6: Raw-Body Replay-Safe Webhook Ingestion & Auto-Refund Guard
- **Priority:** P0 (Must Have)
- **Description:** `POST /api/v1/webhooks/:gateway` (`razorpay | billdesk | paytm`) mounts `express.raw({ type: '*/*' })` prior to global `express.json()`, verifies cryptographic signatures (HMAC-SHA256 / JOSE JWS / Paytm Checksum), deduplicates via `webhook_events (gateway, gateway_event_id)`, and transitions state atomically.
- **Acceptance Criteria:**
  1. Duplicate webhook deliveries with the same `(gateway, gateway_event_id)` return HTTP `200` idempotently without re-running state transitions or creating duplicate donations/outbox entries.
  2. If a capture webhook arrives for Attempt A after Attempt B already captured the parent intent, Attempt A is marked `refund_pending`, **zero** duplicate `donations` rows are created, an admin alert is written to `audit_log`, and an idempotent refund task is queued in `outbox_events` (`payload.idempotency_key = "refund:" + attempt.id`) for automated execution via `refunds`.

### FR-7: Transactional Receipt Settlement, 80G Verification & Outbox Sync
- **Priority:** P0 (Must Have)
- **Description:** When either `POST /api/v1/payments/verify` or a verified capture webhook confirms settlement, the server runs one PostgreSQL transaction that updates `payment_attempts`, updates `payment_intents`, generates a unique monotonic `receipt_no` (`ET-80G-...`), inserts into `donations` (`verification_status = 'Verified'`, `payment_intent_id UNIQUE`), writes an `audit_log` entry, and enqueues an `outbox_events` row (`sync_donation_firestore`).
- **Acceptance Criteria:**
  1. Simultaneous arrival of client `verify` and provider webhook results in **exactly one** `donations` row and **exactly one** `outbox_events` sync event (serialized cleanly by row lock and unique constraints).
  2. Background outbox relay processes pending events with `SELECT ... FROM outbox_events ... FOR UPDATE SKIP LOCKED`, exponential backoff retries on Firestore failures, and dead-letter capping (`status = 'dead_letter'` after max attempts) without rolling back Postgres financial truth.

### FR-8: Circuit Breaker & Expired Intent Hygiene
- **Priority:** P1 (Should Have)
- **Description:** Maintain `gateway_health` per gateway (`closed | open | half_open`), opening a circuit for 60s when rolling 5-minute failure/timeout rate exceeds threshold (`>= 5` consecutive 5xx/timeout errors). Run a periodic sweep marking `expires_at < now()` intents (with no `captured` attempt) as `expired` and reconciling `pending`/`authorized` attempts via `fetchOrderStatus` before closing.
- **Acceptance Criteria:**
  1. When a gateway circuit is `open`, `POST /api/v1/payments/intents` or `/failover` fails fast in `< 50ms` with HTTP `503` (`GATEWAY_CIRCUIT_OPEN`) and suggests the remaining 2 healthy gateways without hanging on upstream timeouts.
  2. Stale sweep never expires an intent whose gateway `fetchOrderStatus` reports `captured`; instead it reconciles and issues the verified receipt.

### FR-9: Bilingual (EN/TA) Error UX & Accessibility
- **Priority:** P1 (Should Have)
- **Description:** All payment status banners, failover options, error messages, and 80G verification badges render in both English and Tamil, preserve donor form state on error, and satisfy WCAG AA keyboard/screen-reader accessibility.
- **Acceptance Criteria:**
  1. Internal stack traces, SQL errors, or provider secrets never reach HTTP responses or React UI; typed error codes map to localized EN/TA guidance (`data-testid` / `aria-live="polite"` regions).
  2. Failover modal/sheet supports full keyboard navigation (`Tab`, `Escape` focus return) and `Ripple` UPI QR fallback works offline from gateway availability.

### FR-10: Production Admin Reconciliation & Manual UTR Compatibility
- **Priority:** P1 (Should Have)
- **Description:** Preserve existing manual Bank/UPI (`POST /api/v1/donations/manual` / `Pending UTR`) support cleanly alongside automated online checkouts, and expose an authenticated admin view (`/api/v1/admin/payments/reconcile` / `/health`) for inspecting `refund_pending`, `dead_letter` outbox items, and gateway circuit states.
- **Acceptance Criteria:**
  1. Manual UTR submissions continue writing `Pending UTR` donations only upon explicit user submission of a valid UTR format (`>= 6` alphanumeric chars) and require admin `Verified` approval before unlocking official 80G confirmation.
  2. Admin reconciliation endpoints reject non-admin tokens with HTTP `403` and log every manual override (`action = 'manual_reconcile'`) to `audit_log`.

---

## 4. Technical Stack

| Layer | Technology | Installed / Planned Version | Rationale |
|-------|------------|-----------------------------|-----------|
| **Frontend** | React + Vite + Framer Motion | `react@19.3.1`, `vite@8.4.2`, `framer-motion@15.0.3` (installed) | Existing stack; supports lazy gateway SDK loaders and Ripple QR canvas (`qrcode@1.5.4`) |
| **Backend API** | Express + strict TypeScript (`tsx`) | `express@5.3.0`, `typescript@5.x` (installed) | Existing server; `express.raw()` isolated cleanly before `express.json()` |
| **Validation & Crypto** | Zod + JOSE | `zod`, `jose` (**planned install**) | Strict boundary runtime schemas and BillDesk JOSE JWS/JWE verification |
| **Database & ORM** | PostgreSQL 19 (`et_trust`) + Drizzle ORM | `drizzle-orm@0.45.4`, `pg` (installed) | ACID transactions, `FOR UPDATE`, partial unique indexes, `SKIP LOCKED` outbox |
| **Auth & Projection** | Firebase Auth + Firebase Admin SDK + Firestore | `firebase@13.5.1`, `firebase-admin@14.7.0` (installed) | Multi-provider donor OTP/Email/Google auth + async Firestore read projection |
| **Gateways** | Razorpay, BillDesk, Paytm APIs | Official REST + HMAC/JOSE/Checksum adapters (**planned**) | 3 independent processors behind unified `PaymentGatewayAdapter` |
| **PDF Receipts** | `pdf-lib` | `pdf-lib@1.17.1` (installed) | Server/client verifiable 80G PDF generation |
| **Testing** | Vitest + Supertest + Testing Library | `vitest`, `@vitest/coverage-v8`, `supertest` (**planned install**) | Matches `.paadhai.json` `test_cmd`; enables deterministic adapter/webhook/DB concurrency tests |

---

## 5. Architecture Overview

### 5.1 Layered Module Architecture
```
[DonatePage / AuthModal / FailoverSheet]
   │  UUID idempotency_key + Zod validated payload
   ▼
[Express 5 API (src/routes/v1/*)]
   ├─ /api/v1/webhooks/:gateway  ──► express.raw() ──► Adapter.verifyWebhook()
   ├─ /api/v1/payments/intents   ──► PaymentOrchestrator + CircuitBreakerRouter
   ├─ /api/v1/auth/*             ──► Firebase Auth Middleware + Claim Tx
   └─ /api/v1/admin/*            ──► RBAC (admin/staff) + Reconciliation
   │
   ▼  Result<T, AppError> + Typed Adapters
[src/payments/adapters/{razorpay,billdesk,paytm}.ts]
   │
   ▼  ACID Transactions (SELECT ... FOR UPDATE + Partial Unique Index)
[PostgreSQL 19: et_trust]
   ├── payment_intents ──< payment_attempts ──< refunds
   ├── donations (UNIQUE payment_intent_id)
   ├── webhook_events (UNIQUE gateway, gateway_event_id)
   ├── gateway_health · audit_log
   └── outbox_events (SKIP LOCKED worker) ──► Async Firestore Projection & Refund Execution
```

### 5.2 Intent State Machine (`payment_intents.status`)
- `created` → `pending` (first attempt initiated) → `captured` (terminal success, `donations` settled)
- `pending` → `failover_required` (attempt failed/timed out/cancelled) → `pending` (Attempt `n+1` on Gateway B/C)
- `created | pending | failover_required` → `expired` (after TTL `expires_at` & pre-expiry `fetchOrderStatus` confirms non-capture)
- `captured` → `partially_refunded | refunded` (only via explicit refund ledger entries)

---

## 6. Non-Functional Requirements

### 6.1 Performance & Speed
- **NFR-1 (Intent API Latency):** `POST /api/v1/payments/intents` local validation + Postgres persistence shall complete in **P95 < 150ms** (total response time **< 1200ms** including primary gateway `createOrder`, failing fast at **<= 5000ms** `AbortSignal` timeout).
- **NFR-2 (Fast-Fail Circuit Overhead):** Open-circuit rejection shall complete in **< 50ms** with zero outbound HTTP calls.
- **NFR-3 (Status & Receipt Polling):** `GET /api/v1/payments/intents/:id` shall execute an indexed primary-key lookup in **P95 < 50ms**.
- **NFR-4 (Frontend Bundle Budget):** Gateway JS SDKs (Razorpay `checkout.js`, Paytm JS Checkout, BillDesk redirect/SDK) shall load dynamically on demand so initial route JS payload (`dist/`) increases by **< 25 KB gzipped** on first paint.

### 6.2 Stability, Error Handling & Idempotency
- **NFR-5 (Typed Error Contract):** All API errors return `{ "error": { "code": string, "message": string, "details"?: [...], "request_id": string } }` with semantic HTTP codes (`400`, `401`, `403`, `404`, `409`, `422`, `429`, `500`, `502`, `503`).
- **NFR-6 (No Orphan Records):** Every child record (`payment_attempts`, `refunds`) enforces `NOT NULL` + `ON DELETE RESTRICT` FK constraints; failed/abandoned online checkouts write **0** rows to `donations`.
- **NFR-7 (Zero Double Charge & No Duplications):** Enforced simultaneously by client UUID `idempotency_key`, row-level `SELECT ... FOR UPDATE`, pre-failover `fetchOrderStatus`, partial unique index `ux_payment_attempts_one_captured_per_intent`, `donations.payment_intent_id` uniqueness, and automatic `outbox_events` refund queuing on late secondary captures.
- **NFR-8 (Bounded Retries):** Outbound non-destructive gateway calls (`fetchOrderStatus`) retry up to 2 times with exponential backoff + jitter; state-mutating `createOrder` calls forward gateway-specific idempotency headers/references and never blind-retry on ambiguous 5xx without first running `fetchOrderStatus`.

### 6.3 Security & Compliance
- **NFR-9 (Webhook & Signature Integrity):** Constant-time cryptographic verification on raw bytes; reject payloads without valid signature or timestamp window (`HTTP 400`).
- **NFR-10 (PII & Secrets Protection):** `donations.pan` and personal contact fields are omitted or masked (`XXXXX1234X`) in unauthenticated polling responses; secrets read strictly from env vars (`RAZORPAY_KEY_SECRET`, `BILLDESK_PRIVATE_KEY`, `PAYTM_MERCHANT_KEY`); zero hardcoded fallback secrets in production (`NODE_ENV=production` fails startup if signing secrets are absent).
- **NFR-11 (Rate Limiting & Abuse Defense):** Sliding-window rate limiting on `POST /api/v1/payments/intents` (e.g., `10 req/min/IP`), `POST /api/v1/auth/claim-donations` (`5 req/min/user`), and `POST /api/v1/payments/verify` (`20 req/min/IP`).
- **NFR-12 (Auditability):** Immutable `audit_log` records all intent state transitions, failover switches, signature rejections, admin reconciliations, and refund dispatches with `request_id` correlation.

### 6.4 Accessibility & Localization
- **NFR-13:** All new auth/payment modals, failover selectors, and status announcements provide complete English + Tamil translations, `aria-live` status updates, and `>= 4.5:1` contrast across standard and Liquid Glass surfaces.

---

## 7. Constraints
1. **Single ACID Source of Truth:** Firestore must never accept client-written `Verified` payment mutations; only the server `outbox_events` worker projects anonymized/owner-scoped donation updates.
2. **Database Roles & Migrations:** Schema evolution uses forward-only Drizzle migrations (`drizzle-kit generate` / `migrate`), bigints for new ledger keys, `timestamptz`, and `numeric(12,2)` for INR/USD amounts.
3. **Express 5 Body Parsing Order:** `express.raw()` must be attached exclusively to webhook routes before global `express.json()`.
4. **Windows Local Toolchain:** Project scripts in `.paadhai.json` use `npm.cmd` / `npx.cmd` with `--ignore-scripts` for dev/build to avoid PowerShell script execution and POSIX `predev` incompatibilities.
5. **Gateway Phasing Constraint:** Vertical slice testing enforces Milestone 1 (`Auth + Razorpay E2E + Core Failover Engine + Test Harness`) to green tests before enabling BillDesk and Paytm production paths.

---

## 8. Open Questions & Pre-Implementation Decisions

| # | Question | Default Assumption Used in SRS | Required Before |
|---|----------|-------------------------------|-----------------|
| **OQ-1** | Are sandbox/UAT credentials available now for **Razorpay**, **BillDesk (JOSE)**, and **Paytm**, or should we run mocked contract tests first and plug UAT keys per gateway as obtained? | Build deterministic mocked contract/signature/failover tests in `vitest` first (`dev-test`), then wire live sandbox keys via `.env` per gateway milestone | Milestone 2 (`Razorpay` live sandbox) |
| **OQ-2** | For local development when the app starts (`tsx server.ts`), should the transactional outbox + expired-intent worker run in-process on a clean interval with graceful `SIGTERM` shutdown? | Yes — run lightweight in-process worker inside `server.ts` with `SKIP LOCKED` and configurable `ENABLE_OUTBOX_WORKER=true` | Milestone 1 |
| **OQ-3** | Does Eethal Trust currently hold active FCRA approval for **USD** online donations via BillDesk/Paytm as well as Razorpay? | Route `USD` strictly to `razorpay` (verified card/international flow) while `INR` supports all 3 gateways + Ripple UPI QR | Milestone 3 |

---

## 9. Master Requirements Specification (v1.0) Traceability

The full 20-section **Trust Website — Master Requirements Specification** (project overview, 12 product objectives, 9 user/admin roles, 15-module IA, visual identity `#DDE8D5`/`#FFF8E9`/`#F4C95D`/`#DB795F`, 6-scene homepage storyboard, `FR-001`–`FR-012`, 2026–27 **Form 113 & Form 114** statutory tax-certificate guard, 8-step donation lifecycle, DPDP Act compliance, 7 E2E acceptance journeys, 10–16 week schedule, indicative budget, client inputs, 2-release strategy, and 10-gate Definition of Completion) is stored in [master-srs-v1.0.md](master-srs-v1.0.md).

| Master SRS Area | Mapping to `ET_prod` v2.1+ |
|---|---|
| **FR-001 – FR-004** (Trust, Governance, Activities, Stories) | Live across `HomeTour`, `ProgramsPage`, `GalleryPage`, `AdminPage` CMS |
| **FR-005 – FR-009** (Donation Types, Form, Gateways, Status, Bank/UPI QR) | `DonatePage` + `DonationReceiptModal` (`UpiQrCode` Ripple QR) + Phase 2–3 (`Razorpay`, `BillDesk`, `Paytm`) |
| **FR-010 – FR-012** (Ack, Email/WhatsApp, Form 113/114 Tax Cert) | Server-verified 80G PDF (`receiptPdf.js`); WhatsApp Business API & Form 113/114 statutory sign-off tracked as Release 2 / client compliance gates |
| **Sections 11, 13, 14, 20** (Admin RBAC/MFA, WCAG 2.2 AA, DPDP Act, 10 Launch Gates) | `requireAdmin` + `audit_log` + Phase 4 (`Milestone v2.5`) security, accessibility & least-privilege DB audit |
