# M1 plan: data + plaza read for Jupiter and Mercury (for engineers)

Status: SIGNED 2026-12-20. Run 1 (T1-T6 incl. seed and core-side contract tests) done on the working branch, see section 10; web adapter, observability polish and acceptance (T9-T12) remain. Original text: do not start until the owner has signed (`SIGN-OFF.md`, DECISIONS #5, #19). Inputs: `CORE-DESIGN.md` (§0-§4, §9, §10, §14), `DECISIONS.md`, `MOON-UI.md`. Estimate: 8-12 working days.
Goal: the web shows real plazas, friends and works for Jupiter and Mercury from a new core service, behind a flag, with the mock path unchanged when the flag is off. Read side only (no money, no chat, no creation).

## 1. Scope (exact)
In:
- New `apps/core` service (TypeScript, Node 22, Fastify + zod + Drizzle + Postgres 16; NestJS is acceptable if the team prefers consistency with `apps/api`, decide in T1 and do not mix).
- New package `packages/core-types`: zod DTOs for every response below, `planetOfKind` table (art -> jupiter, song -> mercury, voice -> saturn, video -> mars, radio -> venus, book -> pluto, game -> neptune, model3d -> uranus; only jupiter and mercury active), 88 h maths (`isFlying`, `flyUntil`, copied from `packages/shared/src/flying.ts`, not imported), `MARKET_FEE_BPS = 800` (unused in M1 but created here so it has one home), error codes, `releasedPlanets = ['jupiter','mercury']`.
- Own Postgres database `obolo_core_test` (separate database; same Cloud SQL instance is acceptable for the test environment, a separate instance is required before M5) and migrations in `apps/core/migrations`.
- Tables: `users`, `friendships`, `blocks`, `media`, `works`, `work_versions`, `plazas`, `head_assets`, `events` (shapes in `CORE-DESIGN.md` §1; money, chat, collect tables are NOT created in M1).
- Token bridge to the old login (`CORE-DESIGN.md` §0.4, §14.1).
- Read API: `GET /healthz`, `GET /v1/me`, `GET /v1/plazas/:userId/:planet`, `GET /v1/plazas?planet=&near=me`, `GET /v1/plazas/:userId/:planet/works?ring=&cursor=`, `GET /v1/plazas/:userId/:planet/flying`, `GET /v1/works/:id`, `GET /v1/users/:id/head`, `PUT /v1/me/plaza-lock`, `PATCH /v1/plazas/me/:planet` (rings, oshi, form, with `If-Match`). The lock and plaza edit are the only writes.
- Seed script for test users and works for Jupiter and Mercury (section 4).
- Web adapter in `apps/web` behind `NEXT_PUBLIC_CORE_URL` and `?core=1|0` (section 5).
- Contract tests, CI job, deploy workflow, observability basics.
Out (explicitly): creation/posting/unposting, collect, chat, mana/ledger, payments, payout, storage fee, media upload (media rows are seeded), step-up/passkeys, open sign-up, friendship mirror from the old system (M1 friendships are seeded or linked by an admin script; the mirror job comes with MC), other planets, story.

## 2. Repo layout and files to create
```
packages/core-types/          package.json (@obolo/core-types), src/{plaza.ts,work.ts,user.ts,errors.ts,planets.ts,flying.ts,fee.ts,index.ts}, src/*.test.ts
packages/core-types/contract/ plazaProvider.contract.ts   shared contract suite (runs against the mock and the core)
apps/core/
  package.json (@obolo/core), tsconfig*.json, drizzle.config.ts, Dockerfile
  src/main.ts, src/app.ts, src/config.ts (zod env, same style as apps/api/src/config.ts), src/db/{db.ts,schema.ts,migrate.ts}
  src/auth/{bridge.ts,guard.ts,devAuth.ts}   token bridge, request guard, test-only dev auth
  src/relation.ts      viewerRelation(viewer, owner) -> self|dachi|guest|blocked
  src/plazas/{routes.ts,service.ts}, src/works/{routes.ts,service.ts}, src/users/{routes.ts,service.ts}, src/heads/routes.ts
  src/obs/{log.ts,events.ts}
  src/*.test.ts, test/{setup.ts,contract.test.ts}
  migrations/0000_init.sql ...
  scripts/seed-test.ts, scripts/link-old-user.ts
apps/web/lib/core/    flag.ts, client.ts, corePlazaProvider.ts, coreContentProvider.ts, mapping.ts, *.test.ts
.github/workflows/    core-ci.yml (paths apps/core, packages/core-types), deploy-core.yml (manual + tag only)
design/spec/moon-core/  (this folder; update the plan status when done)
```
Existing files to touch (small): `apps/web/lib/planet/plazas.ts` (export a `getPlazaProvider()` selector; keep `mockPlazaProvider` exported), the call sites that import `mockPlazaProvider` directly (find with grep; route them through the selector), `apps/web/lib/planet/providers.ts` (selector for Jupiter/Mercury), `pnpm-workspace.yaml` needs no change (globs cover the new folders), root `package.json` scripts (`dev:core`).

## 3. Order of tasks
| # | Task | Days | Done when |
|---|---|---|---|
| T1 | Skeleton: `packages/core-types`, `apps/core` (server, config, `/healthz`, logging), vitest, Dockerfile, local Postgres via the CI-style service | 1 | `pnpm --filter @obolo/core test` and `dev:core` run; `/healthz` ok |
| T2 | Schema + migrations for the M1 tables; Drizzle schema; `events` helper | 1 | migration applies on an empty DB and is repeatable; schema test |
| T3 | Token bridge + guard: verify the bearer token with the old API (cache 60 s); create the core `users` row on first sight with the old `users.id`; `devAuth` only when `CORE_ENV=test` and `CORE_DEV_AUTH=on` | 1 | valid old token -> 200 `/v1/me`; bad/expired/deleted -> 401; dev auth impossible in a real environment |
| T4 | `viewerRelation` + plaza read (`GET /v1/plazas/:userId/:planet`), lock rule (403 `FRIENDS_ONLY`), `ageClass` never returned, under-15 forced lock rule stored but no age UI | 1.5 | table-driven tests for self/dachi/guest/blocked x open/friends |
| T5 | Works read: inside list (max 88, paged), flying list (derived from `posted_at`, fake-clock tests), `GET /v1/works/:id`; the planet comes from `kind` | 1.5 | 88 h boundary tests (87:59, 88:00); private works never returned to others |
| T6 | Heads: `GET /v1/users/:id/head` (record from `head_assets`, URLs only after the relation check); plaza edit `PATCH` + `PUT /v1/me/plaza-lock` | 1 | version conflict returns 409 `STALE_VERSION` |
| T7 | Seed script (section 4) + `link-old-user.ts` (maps one real old test account to a core user) | 1 | `pnpm --filter @obolo/core seed` fills a fresh DB; idempotent |
| T8 | Contract suite in `packages/core-types/contract`: run against `mockPlazaProvider` and against the core (HTTP) | 1 | same suite green on both |
| T9 | Web adapter (section 5) + flag + tests | 2 | flag off: no network call, identical to today; flag on: plaza of a seeded friend opens |
| T10 | CI (`core-ci.yml`) and deploy workflow (`deploy-core.yml`), Cloud Run service `obolo-core-test`, secrets, first manual deploy | 1 | manual run deploys; a push to the working branch deploys NOTHING |
| T11 | Observability basics (section 6) | 0.5 | logs searchable by requestId; 5xx counter visible |
| T12 | iPad check with the owner on a preview, fix list, update `CORE-DESIGN.md` for anything that changed | 1 | acceptance list (section 8) all ticked |

## 4. Seed data
- 6 test users with real uuids and `kind=test` (names like the mock: ミオ, ソラ, ハル, ミナ, ユキ, リク), 1 test viewer; friendships: a few mutual, one locked (`friends`) plaza, one under-15 style locked plaza (data only).
- Per user: a plaza row for jupiter and mercury (oshi list <= 8 words, rings from the `rings.v1` shape), 12-20 works each: Jupiter `art` (covers from existing `apps/web/public` mock art copied into the test R2 bucket under `m/<shard>/<ownerId>/<mediaId>.webp`), Mercury `song` (cover + short audio sample, AAC), `posted_at` spread so some are inside 88 h (flying) and some older (inside the My~).
- Heads: reuse one existing head record per user if available (`head_assets`), else `status=none` and the web falls back as today (`pickChibi2d`).
- Idempotent (upsert by deterministic uuid v5 from the user name), refuses to run unless `CORE_ENV=test`.

## 5. Web adapter
- Flag: `NEXT_PUBLIC_CORE_URL` (empty = off, build-time) and `?core=1|0` override (read once, kept in sessionStorage; `?core=0` always wins). A visible small label while core is on in the lab.
- `corePlazaProvider` implements `PlazaProvider` (`list/get/ofWho`, `apps/web/lib/planet/plazas.ts`). The mock `get` is synchronous, the core is not: the adapter keeps a cache, `prefetch(userId, planet)` is called when a figure/butterfly/mini appears (the visit wipe already waits for `sceneReady`), `get` returns the cached plaza or `null` while loading; `ofWho(who)` resolves through a figure->userId map filled by `list`. Mapping core DTO -> `UserPlaza` in `mapping.ts` (`oshi` -> `oshiTrees`, `lock` -> `visibility`, `relation==='dachi'` -> `dachi`, `stage` -> `worksCount` stage; `ageClass` is filled with a constant, never shown).
- `coreContentProvider` implements `ContentProvider` (`apps/web/lib/showtime/types.ts`) for Jupiter and Mercury only; other planets keep `jupiterMockProvider`.
- The core work DTO is `WorkRef` (`apps/web/lib/planet/work.ts`) plus `price`/`posted`, so no new adapter chain.
- Token: `client.ts` sends the same bearer token as `lib/api/token.ts`; no login UI change.
- Tests: mapping tests, flag tests, the contract suite from T8.

## 6. Observability basics
Structured JSON logs (pino) with `requestId`, route, status, ms, hashed user prefix (never name/email); `GET /healthz` (DB ping) and `/readyz`; an `events` row for lock/plaza edits; Cloud Run default metrics and one log-based alert on 5xx; `CORE_ENV` and git SHA in every log line.

## 7. Risks and mitigations
| Risk | Mitigation |
|---|---|
| Token bridge: exact old endpoint for "who am I" not confirmed (this plan assumes an authenticated `me` route in `apps/api/src/users`; the alternative is a read-only look-up of the old Redis `sess:<token>` key, which couples the two systems) | T3 starts by confirming the route; if it needs a tiny new old-API endpoint, that is a separate reviewed change to the old API (it auto-deploys to production) |
| Old API auto-deploys from the working branch | core uses its own workflow, own paths, manual/tag only; no change to `deploy-api.yml` |
| Sync `get` in `PlazaProvider` vs async core | prefetch + cache; contract tests on timing; wipe already waits |
| First plaza paint latency on iPad | one request returns the whole plaza shape; cache headers; measure in T12 |
| Seed media in R2 test bucket and URLs | test bucket with public base; deterministic keys |
| Scope creep (collect/chat/money) | explicit Out list; no tables for them in M1 |
| Test accounts mixing with real | separate DB, `CORE_ENV` guard on seed/dev auth, `kind=test` rows |

## 8. Acceptance checks
1. Flag off (no `NEXT_PUBLIC_CORE_URL`, no `?core=1`): web behaves exactly as before; no request to the core; existing tests pass.
2. Flag on, signed in with an old test account linked by `link-old-user.ts`: own plaza, a friend's plaza and a stranger's plaza open on Jupiter and Mercury; names, oshi words, works count and online flag come from the core.
3. A plaza locked to ダチのみ by a non-friend returns 403 `FRIENDS_ONLY` and the web shows the calm note.
4. Flying vs inside lists follow `posted_at + 88 h` (tests with a fake clock; manual check with seeded boundary works).
5. `ageClass` never appears in any response (test).
6. Contract suite green against the mock and the core.
7. CI green; a push to the working branch deploys neither API nor core by accident; `deploy-core.yml` deploys only on manual run/tag.
8. `/healthz` ok on Cloud Run; logs show requestId; no secret or email in logs.
9. Dev auth and seed refuse to run with `CORE_ENV` other than `test`.
10. Owner tries it on the iPad and signs the M1 result; rollback = remove `NEXT_PUBLIC_CORE_URL`.

## 9. Decisions engineers must take in T1 (record them in this file)
Fastify vs NestJS; exact old "who am I" route; Cloud SQL database in the existing instance (test) vs a new instance; R2 test bucket name and public base; migration tool (Drizzle Kit as in `apps/api`).

## 10. Decisions taken in T1-T6 (2026-12-20, run 1)
- **Framework**: Fastify 5 + zod 4 + Drizzle ORM 0.45 + `pg` (not NestJS; one style, small surface). Logging is Fastify's pino with a `requestId`, one `req` line per request.
- **Migrations**: hand-written numbered SQL in `apps/core/migrations` applied by `src/db/migrate.ts` (each file once, each in a transaction, text hash recorded in `_migrations`, an edited applied file is an error). Drizzle is used for typed queries only; `test/schema.test.ts` proves the Drizzle schema and the migrated tables have the same columns. Reason: CHECK constraints and partial indexes are clearer in SQL, and the same files run on PGlite (tests) and Postgres 16.
- **Old "who am I" route (T3, confirmed)**: `GET /me` on the old API (`apps/api/src/users/users.controller.ts`, `@Controller('me')` + `@Get()`, guarded by `AuthGuard`; returns `Me` with `id`, `displayName`, `handle`, `birthYear`). NOT `/auth/me` (that route does not exist). Its errors are `{ error: { code, message } }` with 401 `UNAUTHENTICATED` / `ACCOUNT_DELETED` and 403 `ACCOUNT_SUSPENDED`. No change to `apps/api` is needed. Known side effect on the old side: `GET /me` also runs its normal Order-pass catch-up, exactly as when the app opens. The e-mail in the answer is ignored and never stored.
- **Database**: separate database `obolo_core_test` (own Postgres database; the instance is the owner's choice, a separate instance before M5). `core_meta.env` marks a database `test` or `real`; startup refuses a mismatch, and the real environment refuses to start if any row has `test = true`.
- **Age band**: not a stored generated column (Postgres cannot use "now" there); computed from `birth_year` at read time with the LOWER possible age (`ageBandOf`). Never sent to clients.
- **Taken back**: `works.taken_back_at` was added now (M1 never writes it) so reads can already hide it and keep `posted_at`.
- **Error body**: `{ code, message }` as in CORE-DESIGN section 2 (the old API uses `{ error: { code, message } }`; the web adapter must read the core's shape).
- **Plaza list**: `GET /v1/plazas?planet=&near=me` returns the viewer's mutual friends (order they became ダチ) then seeded `test`/`npc` users; a locked plaza of a non-friend is a shell (`locked: true`, nothing inside is revealed). `GET /v1/plazas/:userId/:planet` does not return a `friends[]` or `feeds` field in M1.
- **Seed media**: rows and bucket keys only; the files live in `apps/web/public` (covers `art/cover-*.jpg`, song sample `dj-demo/mercury-pop.mp3`) and the seed writes `seed-media-manifest.json` (key -> source file) for the owner-approved upload into the test bucket. Heads: none seeded (`status: none`).
