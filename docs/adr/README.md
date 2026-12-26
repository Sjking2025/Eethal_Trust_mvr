# Architecture Decision Records

| ADR | Title | Status | Date |
|-----|-------|--------|------|
| [ADR-001](ADR-001-multi-gateway-failover.md) | Unified 3-Gateway Payment Adapter (Razorpay, BillDesk, Paytm) with 2-Option Failover | Accepted | 2026-12-25 |
| [ADR-002](ADR-002-postgres-sot-transactional-outbox.md) | PostgreSQL (`et_trust`) as ACID Source of Truth with Transactional Outbox to Firestore | Accepted | 2026-12-25 |
| [ADR-003](ADR-003-hybrid-donor-auth-and-80g.md) | Hybrid Firebase Donor Auth (Google, Email/OTP + Guest Claiming) and Server-Verified 80G Receipts | Accepted | 2026-12-25 |
| [ADR-004](ADR-004-utr-permissions-session-flush.md) | Mandatory UTR Validation, Phone-OTP Rule Parity, and Full Session PII Flush on Logout | Accepted | 2026-12-25 |
| [ADR-005](ADR-005-savepoint-settlement-and-scoped-intent-tokens.md) | Savepoint Capture Settlement, Post-Rollback Expiry Persistence & Scoped Guest Intent Tokens | Accepted | 2026-12-25 |
| [ADR-006](ADR-006-circuit-breaker-ssrf-and-retry-contracts.md) | Hybrid `gateway_health` Circuit Breaker Cache, Outbound SSRF Guard & Uniform `Retry-After` Contracts | Accepted | 2026-12-25 |
| [ADR-007](ADR-007-mandatory-verified-auth-and-donor-stewardship.md) | Top-Bar Sign-In Ordering, Mandatory Verified Donor Authentication & Stewardship Data Lineage | Accepted | 2026-12-26 |
| [ADR-008](ADR-008-editorial-graphics-system-and-scroll-motion.md) | Vector Editorial Graphics System, Scroll-Synced Roadmap Geometry & Motion Invariants | Accepted | 2026-12-26 |
