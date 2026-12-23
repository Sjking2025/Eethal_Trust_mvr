# Security Specification — Ankur Seva Trust

## Data Invariants
1. `vouchers`, `sponsors`, and `media_items` are intentionally public-read showcase collections, strictly admin-write only (`isAdmin()`).
2. `donations` and `enquiries` contain PII (`email`, `phone`, `pan`) and MUST NEVER be readable by non-owners or unauthenticated users (`isOwner(ownerId) || isAdmin()`).
3. All writes require `request.auth != null && request.auth.token.email_verified == true`.
4. All document IDs are validated with `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
5. All timestamps (`createdAt`, `updatedAt`) MUST equal `request.time`.
6. No shadow fields allowed — `hasAll` + `hasOnly` enforced on every `create`, and `affectedKeys().hasOnly(...)` on every `update`.

## Bootstrapped Admin Identity
- Primary owner admin email: `dna.callus@gmail.com` (verified via `request.auth.token.email_verified == true`), plus optional documents in `/admins/{uid}`.

## Dirty Dozen Adversarial Payloads (all MUST return PERMISSION_DENIED)
1. Unauthenticated write to `/vouchers/v1`.
2. Signed-in non-admin creating a voucher in `/vouchers/v2`.
3. Signed-in user with `email_verified: false` claiming admin email `dna.callus@gmail.com`.
4. Admin injecting a shadow field `{ isVerified: true }` on `/vouchers/v3`.
5. Admin forging a client timestamp `createdAt: "2020-01-01"` instead of `request.time`.
6. Non-owner reading another user's `/donations/{id}` record (PII leak).
7. Non-owner listing `/donations` without scoping to `ownerId == request.auth.uid`.
8. Donor creating a `/donations/{id}` with `ownerId` spoofed to another UID.
9. Donor injecting `amount: -500` or string `"1000"` in `/donations/{id}`.
10. Donor updating an immutable donation receipt after creation.
11. Non-admin updating enquiry status to `"Closed"` on `/enquiries/{id}`.
12. Creating a document with an oversized ID (>128 chars) or invalid characters in `/sponsors/{bad$id}`.
