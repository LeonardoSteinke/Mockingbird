# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Overview

Mockingbird is a self-hosted API mock server. A **project** has **routes**; a route has several **responses** and exactly one is live. Switching the live response takes one click. Every **call** is recorded and streamed to the owner over SSE.

UI vocabulary: Projeto/Project, Rota/Route, Resposta/Response, respondendo/live, Chamada/Call. Never "endpoint", "scenario" or "log" on screen. The Prisma model for a route is still named `Endpoint`.

Sources of truth: `docs/refazer/ESPECIFICACAO.md` (API contract, mock rules, limits) and `docs/refazer/DESIGN.md` (tokens, components, copy, acceptance criteria). Change the contract there first.

## Commands (from the root)

```bash
npm install
npm run dev                                    # API on 3000, site on 5173 (SQLite)
npm run --workspace=backend test               # set TEST_POSTGRES_URL to include the migration tests
npm run --workspace=backend typecheck
npm run --workspace=frontend test
npm run --workspace=frontend lint
npm run --workspace=frontend e2e               # Playwright; CHROMIUM_PATH uses an installed Chromium
npm run --workspace=frontend photos            # screenshots of every screen
docker compose up -d --build                   # PostgreSQL; see docs/INSTALACAO.md
```

## Backend (`app/backend`, Express 5, TypeScript ESM, Prisma, zod)

- `app.ts` builds the app without opening a port; `server.ts` listens and shuts down; `migrate.ts` runs before it in Docker.
- `accounts`, `projects`, `routes`, `calls`, `transfer`: one router per subject. `schemas.ts` validates input; `errors.ts` maps failures to `{ error, code }`, and the site translates `code`.
- `identities.ts` (sign in with GitHub, optional) and `providers.ts` (one entry per service); `egress.ts` is the CONNECT proxy of `docker-compose.isolado.yml`. `User.password` is null for accounts without one.
- `mock.ts` serves `/mock/:token/*`, `paths.ts` matches `:params`, `mockHeaders.ts` and `security.ts` block dangerous headers.
- `callRecorder.ts` batches and prunes calls (500 per project); `callHub.ts` fans out SSE.
- `PUBLIC_MODE=true` (`limits.ts`, `shield.ts`, `bodyBudget.ts`) adds per-account quotas, temporary IP blocks and plain-text mocks on browser navigation. Without it, nothing may change for existing installs.
- `import/` parses OpenAPI and the native format in a worker with memory and time limits. Never fetch external `$ref`s.

Rules that must not regress:

- Mocks share the site's origin: keep CSP `sandbox`, `nosniff` and blocked headers on every mock response, errors included.
- A bad request, route or import must never crash the process, and recording a call must not delay the mock.
- Sign-in cookies stay under `/api/auth`, so mocks never receive them. Never merge accounts by name or e-mail, and call `confirmOwner` before anything that grants access or cannot be undone.
- Every route checks the owner; someone else's resource is a 404.
- Mock addresses, accounts and data of existing installations survive upgrades. Published migrations are never edited; new ones run inside `BEGIN`/`COMMIT`.

## Frontend (`app/frontend`, React 19, Vite, Tailwind 4, TanStack Query, wouter)

- `pages/project` is the workspace; `lib/` holds logic without React; `lib/contract.ts` mirrors the API types.
- `i18n/pt.ts` and `i18n/en.ts` must have the same keys (enforced by types).
- Yellow means "responding now" and nothing else.
- Unsaved bodies are never lost silently. Received bodies and headers are untrusted: render as text.
- CodeMirror loads on demand; keep the first load under 200 KB compressed.
- SSE is read with `fetch`, because `EventSource` cannot send `Authorization`.

## Docker

Each image builds from its own `package-lock.json` (see `docs/DESENVOLVIMENTO.md`). `docker-compose.local.yml` publishes a port without a reverse proxy. The API sits behind `/api`, stripped by the proxy, which needs `client_max_body_size 12m`.

## Documentation

User-visible, install or API change? Update README, `docs/`, this file and the pictures in `docs/telas` in the same change. The repository is public: no IPs, domains, e-mails or personal names.
