# Project Context — Eethal Trust (`ET_prod`)

- **Project & Purpose:** Eethal Trust (`ஈதல் அறக்கட்டளை`) bilingual (English/Tamil) charitable trust platform featuring a horizontal campus tour, open ledger, gallery, staff CMS, and instant 80G donation receipts.
- **Tech Stack:** React 19 + Vite 8 + Framer Motion + PWA frontend; Express 5 + strict TypeScript + Zod + Drizzle ORM + PostgreSQL 19 (`et_trust`) backend; Firebase Auth & Firestore (`eethal-trust-2026`); Vitest test suite.
- **Current Phase:** Auth, Mandatory UTR & Baseline Hardening Complete on `development` (`ADR-001`–`004` Accepted, `docs/srs-v2.1.md` Confirmed, Multi-Provider Auth + Guest Claiming + Session PII Flush live, 20/20 Vitest tests green); next is `release-plan` → Milestones `v2.2`–`v2.5` (3-Gateway Online Payments).
- **Key Constraints:** Zero double-charges/orphan donations across Razorpay, BillDesk, Paytm, and mandatory-UTR Ripple UPI QR; `et_trust` as ACID source of truth; raw-body HMAC/JWS webhooks; full logout PII flush (`no-store`); WCAG AA EN/TA parity; `tsc`, `eslint`, `vitest`, and `vite build` must pass.
- **Definition of Done:** Verified multi-provider Auth, resilient 3-gateway checkout with 2-option failover, atomic capture locks, verified 80G PDF receipts, and passing security/a11y audits.
