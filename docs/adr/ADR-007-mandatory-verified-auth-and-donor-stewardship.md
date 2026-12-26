# ADR-007: Top-Bar Sign-In Ordering, Mandatory Verified Donor Authentication & Stewardship Data Lineage

**Status:** Accepted
**Date:** 2026-12-26
**Issue:** N/A (Supersedes guest-checkout allowance in ADR-003 and ADR-005 for new donations)

## Context

`ET_prod` must guarantee two product and compliance requirements as the Trust scales recurring donors and 1-year child sponsorships:
1. Only authenticated, identity-verified donors may initiate online payments or submit manual UPI/bank/FCRA donation records (`TopBar` places **Sign in** immediately before **Donate**).
2. The Trust needs verified donor identity, reachable phone/email details, and contribution lineage (`owner_user_id`, `fund_id`, sponsorship tier, and communication consent) for financial analytics, stewardship follow-up calls, and sharing ongoing child/programme impact updates with sponsors (e.g., 1-year child scholarship donors).

Previously, `ADR-003` and `ADR-005` permitted unauthenticated guest submissions on `POST /api/donations` (`optionalAuth`), relying on browser `localStorage` receipts and optional post-payment claiming. That allowed anonymous/unverified submissions, fragmented analytics, and unreachable donor records.

## Decision

1. **Top-Bar Action Ordering:** Render a state-aware `<TopBarAuthButton />` immediately before the primary **Donate** button in `TopBar` (`src/components/Shell.jsx`), surfacing `"Sign in"`, `"Verify email"`, or the verified donor identity cleanly across desktop and mobile.
2. **Browsable Discovery + Hard Verified Auth Gate on Donation Actions (Option 1):** Keep `/donate` publicly readable so visitors can inspect Sponsorship Tiers, Sponsorship Benefits, allocation splits, and Trust credentials, while locking **both** Online Checkout and Direct UPI/Bank/FCRA submission behind a shared `<DonationAuthGate>` until `authReady && user && isVerified` (Google Sign-In, Verified Email/Password, or Phone OTP).
3. **Fail-Closed API Boundary:** Upgrade `POST /api/donations` (`server.ts`) — and all upcoming Phase 2 `Module 2.3` payment intent/failover/verify routes (`/api/v1/payments/*`) — from `optionalAuth` to `requireAuth, requireVerifiedIdentity`, returning `401 UNAUTHORIZED` or `403 EMAIL_NOT_VERIFIED` in the standard error envelope. Remove unauthenticated client `localStorage` donation persistence while retaining `/api/v1/auth/claim-donations` solely for historical unclaimed records.
4. **Stewardship & Analytics Data Capture:** Bind every new `donations` and `payment_intents` row at creation to verified `owner_user_id`, normalized donor phone/email, selected `fund_id`/tier, and (as Phase 2/3 expands) DPDP communication/follow-up consent (`FR-006`) to power sponsor impact reporting and stewardship outreach.

## Alternatives Considered

### Option 1 (chosen): Browsable `/donate` + Hard Verified Auth Gate Before Payment/Submission
**Description:** Visitors can navigate to `/donate` freely (including shared campaign deep links like `/donate?tier=tier-child-year`), while Online Checkout and Direct QR/Bank receipt forms require verified sign-in before submission and API writes reject unauthenticated callers.
**Pros:**
- Highest conversion: donors see exact sponsorship value (`₹22,000` full year scholarship, `86%` direct allocation) before authenticating.
- Preserves deep-linkability (`/donate?tier=...&fund=...`) and PWA/router simplicity without fragile redirect interceptors.
- 100% of donation writes in PostgreSQL (`et_trust`) carry verified `owner_user_id` and reachable contact details for stewardship calls and impact updates.
**Cons:**
- Logged-out users reach `/donate` before signing in; mitigated cleanly by placing **Sign in** before **Donate** in `TopBar` and presenting a clear `<DonationAuthGate>` inside the payment panel.

### Option 2: Pre-Navigation Modal Intercept on Donate CTA
**Description:** Intercept clicks on every "Donate" button across the app and force `AuthModal` before navigating to `/donate`.
**Pros:**
- Immediate signal that login is mandatory before clicking into the donate screen.
**Cons:**
- Hurts donor conversion by throwing an auth wall before showing sponsorship tiers, benefits, or 80G trust credentials.
- Does not protect direct URL visits (`/donate` or campaign links) unless coupled with a full route guard anyway, creating redirect complexity across tabs and SSR/PWA navigation.

### Option 3: Continue Allowing Guest Checkout + Post-Payment Claiming (ADR-003 Baseline)
**Description:** Allow anonymous submissions and ask donors to sign in later to claim receipts.
**Pros:**
- Zero login friction on first checkout.
**Cons:**
- Creates unverified donor contact records, unclaimed orphan history, incomplete analytics for recurring/scholarship outreach, and violates the requirement that only logged-in users may donate.

## Rationale

Option 1 combines frictionless transparency discovery with fail-closed server authentication and complete donor lineage in `et_trust`. Because `firestore.rules` already enforces `isVerified() && ownerId == request.auth.uid` on `/donations`, tightening `server.ts` and the `/donate` UI to the same verified invariant eliminates security drift, ensures reliable donor analytics and follow-up reachability for 1-year child sponsorships, and minimizes long-term maintenance complexity.

## Consequences

**Positive:**
- Zero anonymous/unverified donation records enter `et_trust` (`owner_user_id` populated on 100% of new contributions).
- Trust staff gain reliable donor contact + sponsorship history to share annual child progress updates and impact breakdowns.
- Clean separation between public browsing (`/programs`, `/transparency`, `/donate` preview) and authenticated transactional state.

**Negative / Trade-offs:**
- Requires donors to complete Firebase sign-in (Google, Email verification, or Phone OTP) prior to first contribution.
- Guest intent tokens (`X-Intent-Token` from `ADR-005`) become defense-in-depth secondary binding alongside verified owner JWTs rather than standalone anonymous access.

**Risks & Mitigations:**
- **Risk:** Drop-off during email verification wait. **Mitigation:** Highlight 1-click Google Sign-In and Phone OTP in `AuthModal` for fast onboarding alongside verified email, and pre-fill verified user details into the donation form automatically.
- **Risk:** Communication outreach without explicit opt-in under India's DPDP Act. **Mitigation:** Pair follow-up calls/WhatsApp impact updates with explicit consent capture (`FR-006` / `FR-011`) stored alongside donor/intent records.
