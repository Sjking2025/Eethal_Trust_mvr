# ADR-004: Mandatory UTR Validation, Phone-OTP Rule Parity, and Full Session PII Flush on Logout

**Status:** Accepted
**Date:** 2026-12-25
**Issue:** N/A (Auth & Direct Transfer Security Baseline)

## Context

Traditional QR (`?tab=direct`), domestic NEFT/RTGS, and FCRA wire donations previously allowed empty UTR inputs by generating synthetic `UPI-*` / `NEFT-*` / `WIRE-*` references, while `saveDonationCloud` fell back to Firestore even on server `4xx` rejections. Simultaneously, `firestore.rules` gated `isVerified()` strictly on `email_verified == true` (excluding Phone OTP donors), and signing out left `localStorage` and React component PII visible on shared devices.

## Decision

1. **Mandatory UTR & Server Authority:** Reject blank or synthetic payment references across `DonationReceiptModal`, `manualDonationSchema`, and `firestore.rules` (`>= 6` alphanumeric chars, no `UPI-`/`NEFT-`/`WIRE-`/`ANK-` placeholders), enforce upper-case duplicate UTR rejection (`409 DUPLICATE_UTR`) for non-rejected receipts, require `city` for `USD` FCRA wires, and force `verificationStatus = 'Pending UTR'` server-side.
2. **4xx Fallback Guard:** `trustStore.js` and page submit handlers never fall back to Firestore or `localStorage` when the primary REST API returns `4xx` (`!(err instanceof ApiRequestError && err.status < 500)`).
3. **Donor Phone-OTP Parity vs. Admin Privilege:** Donor verification accepts `email_verified || verifiedPhone` in both Express (`requireVerifiedIdentity`) and `firestore.rules` (`isVerified()`), while staff/admin privileges remain restricted strictly to verified email accounts.
4. **Full Active-Session PII Flush:** Authenticated donors never mirror transactions in `localStorage`; signing out (or switching accounts) bumps `sessionEpoch`, runs `flushActiveSessionStorage()`, clears all form/table/modal React state, and private API endpoints emit `Cache-Control: no-store, private`.

## Alternatives Considered

### Option 1: Optional UTR with Client Fallback Prefix Generation
- **Pros:** Fewer form fields required from donors.
- **Cons:** Enables duplicate or un-reconcilable claims and bypasses server UTR deduplication on fallback.
- **Why not:** Breaks financial reconciliation and 80G audit integrity.

### Option 2: Cache Logged-In Receipts in `localStorage` Across Logouts
- **Pros:** Faster initial render when offline.
- **Cons:** Exposes donor name, email, phone, PAN, and receipt history to the next person using a shared device.
- **Why not:** Violates PII privacy requirements (`security_spec.md`, `/modern-security-standards`).

## Consequences

**Positive:**
- Zero spoofed or duplicate bank/QR UTR entries; parity across Email, Google, and Phone OTP donors.
- Zero residual PII left in DOM, browser storage, or HTTP cache after sign-out.

**Negative / Trade-offs:**
- Donors using direct UPI/bank transfer must enter a valid 6+ char UTR before generating their provisional `Pending UTR` PDF receipt.

**Risks & Mitigations:**
- **Risk:** Offline donors lose provisional receipt history across sign-out. **Mitigation:** Re-logging in via Google, Email, or Phone OTP immediately re-fetches authoritative records from `et_trust` (`/api/v1/donations/mine`).
