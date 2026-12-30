# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

- IMPORTANT: Whenever making any changes, always ensure CLAUDE.md stays up to date.
- Whenever you come up with an idea for how to improve CLAUDE.md, alert the human user and confirm if they want to add it
- When you correct me on the same thing twice, suggest a CLAUDE.md rule that would prevent it.
- If you spot anything in CLAUDE. md that's outdated or contradictory or useless, flag it to the human user for removal.

## Project

Motori is a Finnish marketplace for buying and selling motorcycles, riding gear, and parts. Rentals and the garage app (talli) were removed on purpose in December 2026; do not add them back. Lean MVP — prefer minimal, direct solutions over abstractions and premature generalisation. UI copy is Finnish.

## Monorepo layout

pnpm workspace: `apps/*` are deployable apps, `packages/*` are shared libraries. Packages never import from apps.

- `apps/motori` — the app (routes, components, app-specific lib code, migrations)
- `packages/db` (`@motori/db`) — `createDb`/`createMigrator` + BetterAuth table types
- `packages/server` (`@motori/server`) — server-only subpath exports: cron, csrf, rate-limit, security-headers, nonce, log (incl. OpenObserve stream), email, email-wrapper, image-storage, image-upload, image-url (re-exported into the client-reachable `validators.ts`, so it stays import-free), uploads-route, password-strength, the `createAuth` factory, session, require-verified-email. The app's `session.ts` must stay in the app for client-bundle pruning of the eager `auth` singleton.
- `packages/ui` (`@motori/ui`) — shared theme, wordmark, button, input, select, textarea, confirm-dialog, and `cn`. The app bundles Instrument Sans for body text and Bricolage Grotesque for headings and prices. Use `reflector` for a lime fill with ink text.

## Commands

Always use `pnpm` (not npm/bun — lockfile is pnpm-lock.yaml).

- `pnpm dev` — one command (`scripts/dev.sh`) that brings up the dev stack (Postgres via docker compose) **and** runs the app at http://localhost:3000. **Ctrl+C stops everything**, containers included (a trap runs `docker compose down`). `pnpm dev:down` is a manual teardown if ever needed. To run the app without the containers: `pnpm --filter motori dev`.
- `pnpm build` / `pnpm start` — build and serve the `motori` app. The Dokku Procfile uses these root scripts. The build also regenerates `routeTree.gen.ts`.
- `pnpm typecheck` — fans out to every workspace package via `pnpm -r typecheck`
- `pnpm lint` / `pnpm lint:fix` — Biome, run repo-wide from the root (tabs, 100-col, strict rules incl. `noExplicitAny`, `noConsole` warn, `noNonNullAssertion`)
- `pnpm test` — fans out to every workspace package via `pnpm -r test` (Vitest). Run a single file inside the app: `pnpm --filter motori test -- path/to/file.test.ts`
- `node scripts/check-i18n-keys.mjs` — lists translation keys that are unused or are in only one of `fi` and `en`. It is not in CI. It reads the source as text, so search for a key before you remove it.
- `pnpm test:e2e` / `pnpm test:e2e:ui` — dispatches to the `motori` app's Playwright config. For a local run, Playwright builds and starts the production server with `DISABLE_EMAIL_VERIFICATION=true`, or reuses a running server. Use `MOTORI_E2E_PORT=3011 pnpm test:e2e` for local checks. When serving an existing build, build it with `BETTER_AUTH_URL=http://localhost:3011` and serve it on port 3011. Restart a reused server between runs: it caches makes for 5 minutes, and the e2e setup recreates them.

### Database

Postgres 17 via `docker-compose up -d db` (port 5433, user/pass/db = `motori`). Copy `.env.example` → `.env`.

- `pnpm db:migrate` — runs migrations in `apps/motori/src/lib/db/migrations/` (numbered `NNN_*.ts`, Kysely migrator from `@motori/db`)
- `pnpm db:seed` — dev seed (10 listings, single login user, wipe-and-reseed)
- `pnpm db:codegen` — regenerates `apps/motori/src/lib/db/schema.generated.ts` from live DB via `kysely-codegen`

After schema changes: add a new migration file, run `db:migrate`, then `db:codegen`.

## Architecture

**Stack:** TanStack Start (SSR + file-based routing) + React 19 + Kysely (Postgres) + BetterAuth + Tailwind v4 + Cloudflare R2 (S3-compatible, EU jurisdiction, `region: "auto"`, via `@aws-sdk/client-s3`) + sharp (server-side image optimisation).

### Routing

File-based under `apps/motori/src/routes/`. `routeTree.gen.ts` is generated. Do not edit it by hand; commit changes produced by the route generator. `__root.tsx` owns the HTML shell, fonts, and 404 component. Motori’s shared navigation is in `components/nav/`. The header, tab bar, and sticky action bar heights are defined in `styles/app.css`. Dynamic segments use `$param` (e.g. `listings/$listingId.tsx`); the trailing-underscore variant `$listingId_.edit.tsx` is a sibling route, not nested.

Call `requireAdmin()` inside every admin server function. The guard on the `/admin` route does not cover a direct call. On the account page, check admin access with the same predicate as `requireAdmin`. Auth responses omit the role for regular members. Use `data-page-primary` on a page’s lime action so the header and tab bar show Myy as an outline.

The home route `/` searches all listing categories. On `/`, `/varusteet`, and `/varaosat`, `city` filters the listing query. On the sale map, `city` selects the Leaflet panel. Map pins count all matching listings, and the selected city’s panel paginates its own results. Load more keeps the visible range in the URL cursor. Read that range and its counts from the same database snapshot so Back and reload preserve the feed. Earlier keyset links remain valid. Motori loads standard tiles directly from `tile.openstreetmap.org` and displays linked OpenStreetMap attribution on the map. Its image CSP allows that host.

Hydration signal: `__root.tsx` sets `data-hydrated="true"` on `<html>` after mount — e2e tests must wait for this before interacting, otherwise clicks fire before React attaches handlers and forms do native submits.

For new or updated Playwright tests, keep selectors, form actions, navigation, and readiness in page objects under `apps/motori/e2e/pages/`. Reuse an existing page object before adding one. Keep behavior assertions and request capture in the test. Do not add a shared base class or general form engine. Fill a complete city name; `CitySelect` commits an exact match without keyboard selection.

### SSR / client boundary

TanStack Start ships `apps/motori/src/start.ts`, `apps/motori/src/router.tsx`, and the route tree to **both** server and client bundles. `.server(...)` strips the _callback_ but **not module-top-level code or imports**.

- Never put `node:*` imports or `new`-constructed node primitives at module top level in any file the client can reach. Vite stubs `node:async_hooks` / `node:crypto` etc. to `{}` on the client, so `new AsyncLocalStorage()` becomes `new undefined()` and crashes hydration.
- If a server-only value (e.g. a per-request nonce) needs to flow into a shared module, lazy-import it inside the `.server` callback and expose it via a server-only side channel — guard registration with `if (typeof window === "undefined")`. See `packages/server/src/nonce.ts` for the pattern.
- Verify with `pnpm build` and `grep -l AsyncLocalStorage apps/motori/.output/public/assets/*.js` (or whatever node-only symbol you're worried about). The client chunks must not contain it.
- `pnpm dev` is not a substitute. Vite serves source modules differently in dev — a file that crashes the production client bundle can run fine under HMR.
- These rules apply equally to `@motori/server`: it's a set of standalone subpath exports (`./csrf`, `./log`, `./log/middleware`, …), never a barrel `index.ts` re-exporting everything. A barrel would let one node-only export (e.g. the pino/AsyncLocalStorage log module) drag the rest into any client trace that imports anything from the package.

**`build.rollupOptions.external` for `pg`.** `apps/motori/src/lib/auth.ts` imports `db` at module level (required by BetterAuth's Kysely adapter), and `session.ts` imports `auth` — so every route that checks the session transitively pulls `pg` into the client bundle trace. `apps/motori/vite.config.ts` marks `pg`, `pg-pool`, `pg-connection-string`, `pgpass`, and `split2` as external to suppress client-bundle warnings. This is safe because these packages are never valid client code. A future refactor of `auth.ts` to a lazy pattern (see GitHub issue) would eliminate the need for this config.

**CSP and inline scripts.** CSP is set in `packages/server/src/security-headers.ts`. Prod uses `script-src 'self' 'nonce-XXX'`; dev keeps `'unsafe-inline' 'unsafe-eval'` for Vite HMR. Motori imports Zod from `~/lib/zod` so the browser skips its runtime compiler probe before creating a schema. The per-request nonce is generated by `nonceMiddleware` (`packages/server/src/nonce.ts`, must run before `securityHeadersMiddleware`) and injected into TanStack's emitted scripts via `createRouter({ ssr: { nonce } })`. Every additional inline `<script>` in `__root.tsx` must read the nonce from `router.options.ssr?.nonce`. Smoke-test changes with `pnpm build && node apps/motori/.output/server/index.mjs` and check DevTools for CSP violations — dev's `unsafe-inline` fallback hides prod-only breakage.

**Route head metadata.** Entries in `head().meta[]` are already rendered as `<meta>` — don't pass `tagName: "meta"`, it leaks as a DOM attribute and triggers React's "unknown prop" warning. Use `tagName` only for non-meta tags that need to live in `<head>` (e.g. `link`).

### Database layer (`apps/motori/src/lib/db/`)

`@motori/db` (`packages/db/`) provides the reusable pieces — `createDb` (Kysely + `pg` pool factory) and `createMigrator` — plus the BetterAuth table type definitions. The app-specific schema stays in the app:

- `schema.ts` — hand-written Kysely table interfaces and the `Database` union. This is the source of truth for queries (not `schema.generated.ts`, which is a codegen snapshot for inspection).
- BetterAuth tables use **camelCase** columns (externally dictated). App tables use **snake_case**.
- `updated_at` DB defaults fire only on INSERT — every UPDATE must explicitly set `updated_at: new Date()` in application code. Exception: fire-and-forget increments (e.g. `view_count`) where bumping `updated_at` would pollute sort order or sitemap `lastmod`.
- Money is stored as EUR **cents** (integer).
- `createDb` parses `numeric` into a JS number, so use `numeric` only for small values (money stays integer cents). `listing_sale.power_kw` is kW `numeric(5,1)`. Its hv conversion and display format are in `apps/motori/src/lib/power.ts`.
- `listing.search_vector` is a `tsvector` maintained by a DB trigger; never write to it from app code.
- `Generated<T>` columns (e.g. booleans with DB defaults, `view_count`) must be omitted on insert to use the default.

### Auth

BetterAuth with Kysely adapter. The config itself is a factory, `createAuth` (`packages/server/src/auth.ts`), parameterised over `db` and the three email-sending callbacks; the app wires it up in `apps/motori/src/lib/auth.ts` (passes `db` and Resend-backed senders) and `apps/motori/src/lib/auth-client.ts` (client). Auth routes mounted under `apps/motori/src/routes/api/auth/`. Email verification can be disabled via `DISABLE_EMAIL_VERIFICATION=true` (used by Playwright).

Users can also sign in with a 6-digit email code (BetterAuth `emailOTP`, client helpers in `apps/motori/src/lib/email-code.ts`). A correct code creates the account if the address is new and confirms the address. Such an account has no password. When an unconfirmed password account signs in with a code, BetterAuth removes its password and old sessions; keep this, because it stops someone who registered another person's address. Codes are stored hashed and never logged, also not by the mock email in local development. The e2e helper `setSignInCode` shows how to set a known code in the database.

A new account from a code has no `profile` row until the user gives a name on `/taydenna-profiili`. `startConversationServer` refuses such a user, because every read of a conversation needs both profiles. Pass a `redirect` value from the URL through `redirectPath` (`apps/motori/src/lib/redirect-path.ts`), which accepts only paths inside the app.

One user must never see another user's pages in the same tab. The router keeps loader data after a page closes, so sign-out does a full page load, and every sign-in without a page load must call `router.clearCache()`. Responses for a signed-in user are `no-store`, so that Back shows nothing private after sign-out. Do not copy loader data into `useState`, because the page then misses the router's later data.

The session cookie is host-only, so other hosts under `motori.fi` (for example `logs.motori.fi`) never receive it. Keep it that way.

### Security

Every POST `createServerFn` must include, in order:

1. `csrfMiddleware()` — validates the `Origin` header against `BETTER_AUTH_URL` (see `packages/server/src/csrf.ts`).
2. `rateLimitMiddleware(max, windowSec, prefix)` — per-IP fixed-window limiter (see `packages/server/src/rate-limit.ts`). Admin actions, profile settings and profile completion use `csrfOnly()` (`apps/motori/src/lib/middleware.ts`) and have no rate limit.
3. `requireVerifiedEmail()` where the action requires a verified account.

`/api/cron` is a plain route handler, not a `createServerFn`, so it has its own per-IP limit inside `runCronTasks` (`packages/server/src/cron.ts`) instead of `rateLimitMiddleware`.

Validate enum and union inputs from the client with `createServerFn().validator()`. TypeScript types do not protect against crafted requests at runtime.

Image URLs from the client must pass `isValidImageUrl()` before they are stored (`${STORAGE_PUBLIC_URL}/` prefix or `/api/uploads/`; see Storage).

Public listing loaders return whether a phone number can be shown. Fetch the number only when a buyer selects “Näytä puhelinnumero”. The phone lookup checks that the listing is active and that the seller still shares the number. On listing pages the buyer’s contact button uses reflector and the navigation’s Myy action uses an outline.

### New listing (`/ilmoitukset/uusi`)

The form is open to everyone. A signed-out seller confirms an email code as the last step, and the listing is published on the same page. Before that, the server gets only the email address. Photo upload and `createListingFn` still need a confirmed email. `components/listings/seller-account.tsx` owns the account steps and remembers each finished step, so a retry never asks for a new code. It never overwrites an existing profile name.

Condition, motorcycle type and description are optional; a missing condition or type is `null` and must stay empty in the edit form. The sale title is generated (`lib/sale-title.ts`) until the seller edits it. A make or model that the seller types in is only a name (`lib/pending-names.ts`) until publishing creates the row.

The draft is in IndexedDB for 14 days (`lib/listing-draft.ts`). It must never hold the name, the email address or the code. Photos are stored as bytes, because WebKit can refuse to store a `File`.

### Business accounts

Only an admin can turn a profile into a business, on `/admin/users`. A database check requires a name and a Y-tunnus for a business, and keeps the business fields empty for a private profile. Buyers see the business name instead of the display name.

An admin adds a listing for a business on `/admin/users/$userId/ilmoitus`. The business owns the listing and its photos. The table `admin_added_listing` holds the admin's id, and only admin pages may read it. An admin cannot accept the terms for the business: `getSeller` asks the user for them at the next sign-in or listing. The upload route accepts another owner's id only when `canUploadFor` allows it.

### Email alerts for saved searches

The daily cron task `saved-search-alerts` (`lib/saved-search-alerts.server.ts`) sends each user at most one email with the new listings in their saved searches. `matchingListings` in `lib/listings-search.server.ts` is the only definition of a match. The search page and the job both use it.

`saved_search.alerted_at` means that the job has handled every listing up to that time. Compare it in SQL, because a JS `Date` drops the microseconds. The job claims a row in `saved_search_alert_send` before it sends, so two runs within 20 hours cannot both send. A failed send keeps the claim and leaves `alerted_at` unchanged, so the next day's email has the same listings.

`/api/unsubscribe` has no CSRF check or rate limit on purpose: mail providers post to it without an `Origin` header, and the signed token is the only authorization. A GET must never turn alerts off, because mail scanners open links. A new `BETTER_AUTH_SECRET` breaks the links in emails that are already sent. Set `sensitive` in `sendEmail` for every email that contains a token or a code.

The e2e spec runs the job in the test process, with a local server in place of Resend.

### Statistics

The server counts visits and listing views. Do not add an analytics script to the browser: it probably needs consent in Finland, even without cookies. `lib/visits.server.ts` decides what counts as a visit, and `lib/listing-numbers.server.ts` does the same for listing views and phone number views. Owners, admins and bots do not count.

The tables `site_daily_stat` and `listing_daily_stat` hold only daily totals. Never store or log the visitor hash, an IP address or a user agent for statistics. If you change what is counted or kept, update section 9 of `/tietosuoja`. `day` is the calendar day in Finland; compare it in SQL. A new public route is a type error in `visits.server.ts` until you add it to `PAGES`.

Only the owner and admins see `phone_view_count`. Public pages select `listingColumns` (`lib/listings-owner.ts`), so a new `listing` column stays private until you add it there.

### Bill of sale (`/kauppakirja`)

A public bill-of-sale editor. Only public vehicle fields and price are read from a sale listing; names and other party data must never be read from a session or owner profile. Typed fields stay in context-keyed `sessionStorage` and must never be sent to a server function. Clear stores a blank draft for the same context so reload cannot reapply listing values. The editor renders only in the browser (`ClientOnly`) and reads the saved draft in its first render. Catch every storage access.

Each group in the contract schema (`apps/motori/src/lib/sale-contract.ts`) is one section of the document, and `fieldNames` is the only list of its fields. The form (`components/sale-contract/form.tsx`) and the printed document (`components/sale-contract/document.tsx`) are separate components. Preview and print use the same document. It is always Finnish and reads `fi/contract.ts` directly. `styles/sale-contract.css` holds only the A4 document and print rules; the screen UI uses Tailwind with `print:hidden`.

### Messages (`/viestit`)

An open message stream means that the user is looking at the conversation, and then the server sends no email. A hidden page must therefore close its stream and must not mark messages read. An email goes out only when the recipient has read all earlier messages from that sender. The list of open streams is in the memory of one process (`lib/messages-bus.ts`). Older-message pagination passes a message UUID (`beforeCursor`) and compares `(created_at, id)` in SQL, because a JS `Date` drops microseconds.

### Safety advice (`/turvallinen-kauppa`)

The page is only in Finnish, like the terms and privacy pages. Check facts about ownership, financing and registration on traficom.fi before you change them. Users cannot hide the safety reminder in conversations, on purpose.

### SEO / canonical URLs

`SITE_URL` in `apps/motori/src/lib/constants.ts` is derived from `BETTER_AUTH_URL` — no separate env var. All canonical links, `og:url`, and sitemap entries use this constant.

### Storage

Cloudflare R2, EU jurisdiction, through the S3 API (`@aws-sdk/client-s3`, `region: "auto"`, `forcePathStyle: true`). Three buckets, one S3 API token per consumer scoped to only the buckets it needs (token list, retention rules, alerts: `DEPLOY.md` §13):

- **`motori-images`** — the app's `STORAGE_BUCKET`, public only through the custom domain `https://images.motori.fi` (= `STORAGE_PUBLIC_URL`; the `r2.dev` URL stays disabled). Listing photos. Never store non-public data here.
- **`motori-backups`** — **private**, the encrypted nightly Postgres dumps (`DEPLOY.md` §8).
- **`motori-observability`** — **private**, OpenObserve's parquet (`DEPLOY.md` §11).

Env vars: `STORAGE_ENDPOINT`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY`, `STORAGE_PUBLIC_URL`. `STORAGE_ENDPOINT` doubles as the switch: unset (dev, CI) means local disk. The endpoint contains the Cloudflare account id; the repository is public, so never commit it and write `<ACCOUNT_ID>` in examples (`DEPLOY.md` §13). Bucket configuration (lifecycle, lock, custom domain) is done with wrangler from a laptop, never from the JS SDK and never from the VPS; see `infra/r2/`.

Image uploads go through `POST /api/images/upload` — the server receives the file, optimises it with sharp (1600px main WebP + 400px thumbnail WebP), and stores both via `optimizeAndUpload()` from `@motori/server/image-storage` (`packages/server/src/image-storage.ts`). When `STORAGE_ENDPOINT` is set, `S3Storage` is used; otherwise `LocalStorage` saves to `/uploads/` for dev. Image URLs are validated by `isValidImageUrl()` (`@motori/server/image-url`, re-exported from the app's `validators.ts`): a URL must start with `${STORAGE_PUBLIC_URL}/` (the trailing slash matters; it rejects look-alike hosts) or with `/api/uploads/`, the local-disk path used when `STORAGE_ENDPOINT` is unset.

An edit deletes the objects of removed images after the commit. The cron task `purge-removed-listing-images` deletes the objects and rows of listings removed more than 30 days ago. Both only delete keys under `listings/<listing owner id>/` (code: `apps/motori/src/lib/listing-images.server.ts`).

`pnpm images:orphans` lists objects under `listings/` that no `listing_image` row points to. It skips objects younger than 24 h. It is a dry run unless you pass `--delete --expect <N>`, where `<N>` is the count from the dry run.

### Logging

The pino core lives in `packages/server/src/log/` (`pino.ts` root logger + OpenObserve sink, `context.ts` AsyncLocalStorage-based `withLogContext`, `middleware.ts` for `loggingMiddleware`), exposed via the `@motori/server/log`, `@motori/server/log/pino`, `@motori/server/log/context`, `@motori/server/log/middleware` subpath exports. The app wraps it with its own typed logger at `apps/motori/src/lib/log/index.ts`, pairing `createLog()` with the app's event catalog in `apps/motori/src/lib/log/events.ts`.

Structured logging via pino with AsyncLocalStorage context (`withLogContext`) — request-scoped bindings flow through without passing a logger. Use `log.info/warn/error/debug` for free-form, `log.event(name, fields)` for the typed event catalog in `events.ts`. Do not `console.log` (Biome warns). `loggingMiddleware` (registered in `apps/motori/src/start.ts`) binds `requestId`/`method`/`path` per request and logs each request's `status`+`durationMs` (>1000ms at `warn`). `getRequestId()` reads the current request's id from the log context; it's rendered on 500 pages (`__root.tsx` errorComponent) so bug reports can be correlated.

Logs optionally ship to a self-hosted **OpenObserve** instance: when `OPENOBSERVE_URL` is set, `createRootLogger` (`packages/server/src/log/pino.ts`) adds an in-process `pino.multistream` sink (`packages/server/src/log/openobserve-stream.ts`) that batches records and POSTs them to OO's native JSON ingest, alongside the unchanged stdout sink. The sink is best-effort — if OO is down the app is unaffected and Dokku stdout remains the durable log source. PII redaction applies to the OO sink too (it runs in the pino core before any stream). Deploy/runbook: `DEPLOY.md` §11. Traces (Phase 2) and metrics (Phase 3) are tracked as GitHub issues.

## GitHub

Use the `gh` CLI for all GitHub interactions — never open the web UI for things `gh` can do.

**Issues** are the feature backlog and bug tracker. Labels: `bug`, `enhancement`, `p1`, `p2`, `auth`, `i18n`, `deferred`. Common commands:

- `gh issue list` — browse open issues
- `gh issue list -l p1` — filter by label
- `gh issue create --title "..." --label enhancement,p2` — open a new issue
- `gh issue view <number>` — read an issue with full body

**CI** runs on every PR and push to `main` (`.github/workflows/ci.yml`). Five parallel jobs: `build`, `lint`, `format`, `typecheck`, `test` (unit). Plus an `e2e` job sharded 2-way that spins up a Postgres 17 service container, runs migrations, builds, then runs Playwright against Chromium and selected iPhone 15 mobile WebKit tests. The e2e job runs inside the official Playwright container image (browsers and system deps preinstalled, so nothing downloads at job time) — when bumping `@playwright/test`, bump the `mcr.microsoft.com/playwright` image tag in `ci.yml` to the same version. E2e failures upload a `playwright-report` artifact (7-day retention). CI uses `.env.ci` (not `.env.example`) — keep that file in sync when adding required env vars. On `main`, a `deploy` job runs `scripts/deploy.sh` (`just deploy` uses the same script). The script fails on a stale deploy lock and checks that `/api/health` returns the pushed commit as `version`. The job opens a "Deploy failed" issue if any step fails (`DEPLOY.md` §5b).

**Runner and action versions.** Every workflow job runs on `ubuntu-24.04`. The pin makes a runner image upgrade a reviewed change. Every external action uses a major tag whose `action.yml` declares `runs.using: node24`; check this before you change an action version. The jobs that need dependencies call the local setup action `.github/actions/setup/action.yml`, which installs pnpm, Node and the dependencies. CI reads the Node version from `mise.toml`, so a Node bump is one edit there. Dependabot (`.github/dependabot.yml`) looks for action updates every week in each folder listed under `directories`; add the folder of every new local action there. The workflows use major tags, so each action update is a major bump. It comes as its own PR, and `dependabot-auto-merge.yml` leaves it for manual review.

## Conventions

- Minimal comments. Only write a comment when the WHY is non-obvious (hidden constraint, subtle invariant, workaround). The existing `schema.ts` and `__root.tsx` show the style.
- No premature abstraction; three similar lines beats a helper.
- Use reflector lime as a fill with ink text. Use at most one lime action per screen. Motori’s card animations respect `prefers-reduced-motion`. Keep text and borders on light surfaces in ink or muted colours.
- Colour tokens in `packages/ui/src/theme.css` (`ring`, `destructive`, `success`, `warning`) are tuned to pass WCAG AA on the tinted surfaces they are used on (`bg-*/10`–`/20`), not just on white. Compute the contrast ratio before lightening any of them.
- Production deploy runbook: `DEPLOY.md`. Design specs and implementation plans produced via the superpowers skills go under `docs/superpowers/` (specs in `docs/superpowers/specs/`, plans in `docs/superpowers/plans/`).
- Commits: no `Co-Authored-By` lines.
- Issues and feature tracking: GitHub Issues on this repo (labels: `bug`, `enhancement`, `p1`, `p2`, `auth`, `i18n`). Use `gh issue list` to browse, `gh issue create` to add new ones.
- Dont consider your work done, until all tests, format, lint and build pass
