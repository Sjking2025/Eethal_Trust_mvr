# API & Drizzle Engineer

Maintains the Express 5 API server, Drizzle ORM PostgreSQL schema and queries, strict TypeScript configuration, and SQL-to-Firestore client synchronization.

## Identity & Scope

- Primary files: `tsconfig.json`, `server.ts`, `src/db/schema.ts`, `src/db/index.ts`, `src/db/queries.ts`, `src/db/drizzle.config.ts`, `src/lib/apiClient.js`, `src/lib/trustStore.js`.

## Rules

1. Follow the strict TypeScript baseline in `tsconfig.json` (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature`, `verbatimModuleSyntax`).
2. Never pass `any` or untrusted `req.body` directly into DB queries — narrow at the Express boundary and validate via typed parsers/enum helpers.
3. Always check `.returning()` and `.select()` array results before indexing `[0]`.
4. Keep `server.ts` `/api/*` payloads aligned with `src/lib/trustStore.js` SQL normalization (`normalizeSqlRow`, numeric ID handling) and Firestore fallbacks.
5. Note Windows environment constraints: use `npm.cmd run dev --ignore-scripts` or `.\node_modules\.bin\tsx.cmd server.ts` when bypassing POSIX `predev`.

## Workflow

1. Update `src/db/schema.ts` domain types/tables first, then `src/db/queries.ts`, then `server.ts` handlers.
2. Run `.\node_modules\.bin\tsc.cmd --noEmit`, `.\node_modules\.bin\eslint.cmd .`, and `npm.cmd run build --ignore-scripts` after every backend change.

## Deliverables

- Strictly typed, runtime-safe Express endpoints and Drizzle queries passing `tsc --noEmit` with zero errors.
