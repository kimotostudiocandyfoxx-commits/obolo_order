# Core test environment: run it locally, in CI, and (later) deployed

Scope: `apps/core` only. Nothing here deploys anything or spends money. The deployed staging runbook already exists in `M1-IPAD-CHECK.md` (Cloud SQL + Cloud Run, owner steps); this file adds the local / CI part and the hosting options.

## 1. Tests (no Postgres, no Docker)

```
pnpm install --frozen-lockfile --filter "@obolo/core..."
pnpm --filter @obolo/core-types build
pnpm --filter @obolo/core typecheck
pnpm --filter @obolo/core test
```

The tests run on PGlite (Postgres compiled to WASM, in the test process), with every migration applied to a fresh database per test file. Nothing connects to any real or cloud database. The web adapter contract tests (`test/webAdapter*.contract.test.ts`, `webChat*.contract.test.ts`) read `apps/web/lib`, so a sparse checkout needs `apps/web/lib` (code only, about 9 MB). `test/seed.test.ts` "writes a media manifest" needs `apps/web/public` (the seed reads file sizes); in a sparse checkout without it that ONE test fails, which is expected there and passes in full checkouts and CI.

## 2. A running core on your machine (no Postgres install, no Docker)

```
pnpm --filter @obolo/core dev:local
```

Starts the whole core on `http://127.0.0.1:8081`: PGlite in the process, all migrations, the fictional test seed (6 people + a viewer, chat threads), dev auth. Sign in by sending `x-dev-user: <uuid>`; the seeded viewer is printed at start (he has no profile yet, so the profile step can be tried: `GET /v1/me/profile` then `PUT /v1/me/profile`). Data lives in memory and is gone when the process stops; `PGLITE_DIR=/some/folder` keeps it. Always `CORE_ENV=test`, listens on 127.0.0.1 only. `PROFILE_WRITE_ENABLED` is ON here (the lab needs it), the two face flags are OFF unless you export them.

Pointing the web at it: `NEXT_PUBLIC_CORE_URL=http://127.0.0.1:8081` and `?core=1` (the web adapter is off otherwise). The test CORS policy already allows `http://localhost:<port>`.

A real Postgres (only if you want one): `DATABASE_URL=postgres://… CORE_ENV=test CORE_DEV_AUTH=on pnpm --filter @obolo/core dev` (see `.env.example`); `main.ts` migrates automatically in `CORE_ENV=test`. CI does exactly this against Postgres 16 in `core-ci.yml` (migrations + seed), besides the PGlite tests.

## 3. Flags (all OFF by default)

| Flag | Meaning | Default |
|---|---|---|
| `CORE_DEV_AUTH` | `x-dev-user` login, test environment only (the config refuses it with `CORE_ENV=real`) | off |
| `PROFILE_WRITE_ENABLED` | `PUT /v1/me/profile` writes (GET always works and reports `writable`) | false |
| `FACE_PHOTO_ENABLED` | face avatar / photo step may exist | false |
| `LEGAL_GATE_L1_L12_PASSED` | the lawyer list (SIGN-OFF.md) is cleared; the owner flips it, nobody else | false |

Face features need BOTH of the last two. A flag value other than `true` / `false` stops the process at start.

## 4. Deployed staging (a plan only; nothing deployed, no money spent)

The core is separate from the old API and from production (own service, own database). A deployed "core-test" lets the owner try the Moon on the iPad against a real server. Options, cheapest first (prices are rough, from memory; check before choosing):

| Option | What | Rough monthly cost | Notes |
|---|---|---|---|
| A. Existing GCP project: Cloud Run service `obolo-core-test` + a NEW DATABASE in the EXISTING Cloud SQL instance | what `M1-IPAD-CHECK.md` describes | about 0 extra for the database (shared instance), Cloud Run scale-to-zero is in the free tier at test traffic; a few hundred yen at most | Lowest effort (workflows `core-ci.yml`, `deploy-core.yml` and the Dockerfile exist). Same instance as the old DB: separate database + own user, never the old credentials. A separate instance is required before real money (M5). |
| B. Cloud Run + a small separate Cloud SQL instance | cleaner isolation | about 1,500-2,500 yen (smallest shared-core instance + storage) | Use when a bug in the test could load the old DB. |
| C. Cloud Run + a free serverless Postgres (e.g. Neon / Supabase free tier) | no GCP database | 0 yen while within the free tier | Another vendor and another place for data to leak from; fine for fictional test data only; sleeps when idle (first request slow). |
| D. Skip deployed staging; use `dev:local` | iPad on the same Wi-Fi reaches the Mac/PC running it | 0 | Fine for UI work; no one else can try it; not close to production (no Cloud Run limits). |

Recommendation: A, when the owner is ready; until then D for UI work. **Question for the owner: A, B, C or D?** Staging must keep `CORE_ENV=test`, `CORE_DEV_AUTH=off` (login through the token bridge or a seeded test account) once real people try it, and the face flags false.
