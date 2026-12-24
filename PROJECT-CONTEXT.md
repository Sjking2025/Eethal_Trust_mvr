# Project Context — Eethal Trust (`ET_prod`)

- **Project & Purpose:** Eethal Trust (`ஈதல் அறக்கட்டளை`) bilingual (English/Tamil) charitable trust platform featuring a horizontal campus tour, open ledger, gallery, staff CMS, and instant 80G donation receipts.
- **Tech Stack:** React 19 + Vite 8 + Framer Motion + PWA frontend; Express 5 + strict TypeScript + Drizzle ORM + PostgreSQL 19 (`et_trust`) backend; Firebase Auth & Firestore.
- **Current Phase:** `v2.1` Phase 0 (`project-init` complete, `et_trust` base tables pushed, Ripple UPI QR live; preparing SRS, ADRs, `vitest`, Auth + 3-Gateway Payment Integration).
- **Key Constraints:** Zero double-charges across Razorpay, BillDesk, Paytm, and Ripple UPI QR; `et_trust` PostgreSQL as ACID source of truth; raw-body HMAC/JWS webhooks; full EN/TA parity and WCAG AA accessibility; `tsc --noEmit`, `eslint .`, `vite build`, and `vitest` must pass.
- **Definition of Done:** Verified multi-provider Auth, resilient 3-gateway checkout with 2-option failover, atomic capture locks, verified 80G PDF receipts, and passing automated + security checks.
