# ADR-003: Hybrid Firebase Donor Auth (Google, Email/OTP + Guest Claiming) and Server-Verified 80G Receipts

**Status:** Accepted
**Date:** 2026-12-25
**Issue:** N/A (Phase 0 Baseline)

## Context

`src/lib/authContext.jsx` currently supports only Google popup sign-in, while `src/pages/DonatePage.jsx` allows unauthenticated donations that store receipts in browser `localStorage` and cannot be securely retrieved later without risking PII leaks (`email`, `phone`, `pan`). Forcing mandatory login before donating hurts impulse donor conversion, yet unauthenticated PII endpoints violate `security_spec.md` and `/modern-security-standards`.

## Decision

We adopt a hybrid donor identity model:
1. **Multi-Provider Firebase Auth:** Support Google Sign-In, Email/Password (with `emailVerified` enforcement), and Phone OTP for donors without Google accounts.
2. **Guest-Allowed Checkout + Scoped Receipt Token:** Donors may complete an online gateway payment without signing in first (preventing checkout drop-off), receiving a short-lived HMAC-signed intent status token (`intent_access_token`) scoped strictly to `GET /api/v1/payments/intents/:id` (with `pan` masked) for immediate 80G PDF download and safe status polling.
3. **Transactional Post-Payment Claiming (No Duplications):** Upon signing in with a verified email (`decoded.email_verified === true`) or verified Firebase `phone_number`, `POST /api/v1/auth/claim-donations` atomically attaches matching unclaimed `donations` and `payment_intents` (`WHERE owner_user_id IS NULL`) to the authenticated user inside one DB transaction without duplicating rows.
4. **Server-Truth 80G Verification:** Official `Verified` 80G receipts are unlocked only after server-verified gateway capture; manual Bank/UPI transfers remain `Pending UTR` until staff verification.

## Alternatives Considered

### Option 1: Mandatory Login Before Any Donation
- **Pros:** Every `payment_intent` has a `user_id` from creation; simpler history ownership.
- **Cons:** High donor abandonment on mobile and among first-time Indian UPI/card givers.
- **Why not:** Hurts charitable conversion unnecessarily when post-payment claiming solves ownership cleanly.

### Option 2: Fully Anonymous Donations with Public Lookup by Receipt Number
- **Pros:** Zero auth complexity.
- **Cons:** Exposes donor PII (`email`, `phone`, `pan`) to enumeration/IDOR attacks, violating `security_spec.md`.
- **Why not:** Fails PII and NIST `ac-3`/`ia-2` security requirements.

## Rationale

Hybrid auth preserves frictionless giving while ensuring PII (`donations`, `payment_intents`, `enquiries`) is never exposed across unverified or cross-user requests.

## Consequences

**Positive:**
- High conversion at checkout plus secure authenticated donor receipt history.
- Enforces `emailVerified` / verified phone claims before PII exposure.

**Negative / Trade-offs:**
- Requires secure short-lived intent status tokens for guest polling immediately post-redirect and a claiming endpoint.

**Risks & Mitigations:**
- **Risk:** Account takeover via unverified email claiming someone else's donations. **Mitigation:** Require `decoded.email_verified === true` (or Firebase `phone_number` claim) and rate-limit `/api/v1/auth/claim-donations`.
