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
| `FACE_FIGURE_ENABLED` | the photo -> figure generation job (stage 2B, `FACE-FIGURE.md`); needs the two face flags too. `FIGURE_GENERATOR` = `fake` (test environment only) or `runware` (needs `RUNWARE_API_KEY` + `FIGURE_ROBE_REF_PATH` + the `sharp` package). Limits: `FIGURE_DAILY_LIMIT` 3, `FIGURE_TOTAL_CAP_YEN` (default 0 = nothing runs), `FIGURE_USER_CAP_YEN` 12, `FIGURE_MAX_PHOTO_BYTES` 6 MB. `dev:local` switches the job ON with the fake generator (`FIGURE_FAKE_DELAY_MS` 4000, `FIGURE_FAKE_FAIL`), files served from memory at `/dev-media/` | false |
| `AUTH_NATIVE_ENABLED` | core's own e-mail-code login (section 5); needs `AUTH_PEPPER` | false |
| `AUTH_SIGNUP_ENABLED` | may a NEW account be created, **only with a valid single-use invite code** (off = existing accounts only) | false |
| `MAIL_REAL_ENABLED` | send login mail through the real provider (needs `MAIL_API_KEY`, `MAIL_FROM`); off = console sender, test environment only | false |

Face features need BOTH `FACE_PHOTO_ENABLED` and `LEGAL_GATE_L1_L12_PASSED`. A flag value other than `true` / `false` stops the process at start.

## 4. Deployed staging (a plan only; nothing deployed, no money spent)

The core is separate from the old API and from production (own service, own database). A deployed "core-test" lets the owner try the Moon on the iPad against a real server. Options, cheapest first (prices are rough, from memory; check before choosing):

| Option | What | Rough monthly cost | Notes |
|---|---|---|---|
| A. Existing GCP project: Cloud Run service `obolo-core-test` + a NEW DATABASE in the EXISTING Cloud SQL instance | what `M1-IPAD-CHECK.md` describes | about 0 extra for the database (shared instance), Cloud Run scale-to-zero is in the free tier at test traffic; a few hundred yen at most | Lowest effort (workflows `core-ci.yml`, `deploy-core.yml` and the Dockerfile exist). Same instance as the old DB: separate database + own user, never the old credentials. A separate instance is required before real money (M5). |
| B. Cloud Run + a small separate Cloud SQL instance | cleaner isolation | about 1,500-2,500 yen (smallest shared-core instance + storage) | Use when a bug in the test could load the old DB. |
| C. Cloud Run + a free serverless Postgres (e.g. Neon / Supabase free tier) | no GCP database | 0 yen while within the free tier | Another vendor and another place for data to leak from; fine for fictional test data only; sleeps when idle (first request slow). |
| D. Skip deployed staging; use `dev:local` | iPad on the same Wi-Fi reaches the Mac/PC running it | 0 | Fine for UI work; no one else can try it; not close to production (no Cloud Run limits). |

**Update 2026-12-23 (stage 2A): the code and `deploy-core.yml` are ready for option A (own R2 bucket, e-mail-code login, invite-only sign-up, real mail, CPU always on). The owner-only steps, costs and the cutover proposal are in `STAGING-RUNBOOK.md`; nothing is deployed yet.** **Decision (owner): keep `dev:local` for now; option A is the plan; nothing is deployed.** Staging must keep `CORE_ENV=test`, `CORE_DEV_AUTH=off` (login through the token bridge or a seeded test account) once real people try it, and the face flags false.

## 5. Core-native login (no old API): e-mail one-time code

Off by default (`AUTH_NATIVE_ENABLED`). With it on, the core logs people in itself; a token the core does not know still falls through to the old-login bridge only if `OLD_API_URL` is set (the real environment no longer needs it once native login is on). `x-dev-user` stays a test-environment-only shortcut.

### Routes (errors: `{code, message, details:{field, reason}}`)

| Route | Request | Answer |
|---|---|---|
| `POST /v1/auth/code/request` | `{ "email": "a@b.jp", "inviteCode": "ABCDE-FGHJK" }` (`inviteCode` optional; only needed for a NEW account) | `200 { "ok": true, "resendAfterSeconds": 60 }`. **The same answer for a known address, an unknown one and (signup off) one that may not sign up.** Malformed address `400 BAD_REQUEST {email, invalid}`. Limits `429 RATE_LIMITED` with `details.reason` `resend_too_soon` (60 s between codes), `too_many_codes` (5 per address per hour), `too_many_requests` (20 per client address per hour). |
| `POST /v1/auth/code/verify` | `{ "email": "a@b.jp", "code": "123456" }` | `200 { "token", "expiresAt", "userId", "isNewAccount" }`. EVERY failure (wrong, expired, used, unknown address, signup closed, locked) is the same `401 UNAUTHENTICATED {code, invalid_code}`. |
| `POST /v1/auth/logout` | bearer | `200 { "ok": true }`, the session is revoked |

* The token goes in `Authorization: Bearer <token>` on every core route (43 characters, 30-day session; the same shape the existing guard accepts). New account: `isNewAccount: true`, the display name is a placeholder, `GET /v1/me/profile` says `complete:false`, so the client shows the profile step next.
* Code: 6 digits, valid 10 minutes, one use, a newer code replaces older ones, 5 wrong tries kill the code. Sign-up and login are the same two calls.
* Storage: the address itself is NOT stored: only HMAC-SHA256(pepper, address) for lookup; codes are stored as HMAC, session tokens as SHA-256. A test environment makes `kind:'test'` users, the real one never holds test rows.
* Mail is sent in the background, so a slow or failing provider changes neither the answer nor its timing. Failed sends are logged without the address or code.
* Limits are counted for every address alike (also for unknown ones, where no mail is sent). There is no per-client limit on `verify` itself; the 5-try code lock plus the hourly code limits bound guessing to 25 guesses per address per hour (1 in 40,000). Set Fastify `trustProxy` when deployed behind Cloud Run so the client address is the real one (not built; today `req.ip` is the direct peer).
* **Passkey later:** `auth_identities(kind, identifier_hash)` already allows `kind='passkey'`, and `sessions.method` allows `'passkey'`; a passkey adds its two routes (register / assert) and rows, nothing else changes. Not built. Step-up for money (DECISIONS #9) is not built either.
* Open (owner / legal): invite-only vs open sign-up (`AUTH_SIGNUP_ENABLED`); account recovery when the e-mail is lost (none yet); the guardian-permission check mark is self-declared (**legal L4**).

### Mail sender and provider options (nothing signed up, nothing paid, nothing sent)

`MailSender` is one small interface (`src/auth/mail.ts`). Today: `ConsoleMailSender` (prints the mail, test environment only; the config refuses it with `CORE_ENV=real`), `MemoryMailSender` (tests), and `ResendMailSender` (plain `fetch` to Resend's HTTP API, built only with `MAIL_REAL_ENABLED=true`). **The Resend sender is tested against a fake only; it has never talked to the live service**: send one test mail before relying on it. Any provider needs a sending domain with SPF / DKIM DNS records (a domain cost, about 1,500-3,000 yen a year, is separate). Rough prices from memory, check before choosing:

| Provider | Free / entry | Beyond | Notes |
|---|---|---|---|
| Resend | about 3,000 mails a month free (100 a day cap) | about 20 USD a month for 50,000 | simplest API; what the adapter targets |
| Amazon SES | none to speak of | about 0.10 USD per 1,000 mails | cheapest at volume; AWS account, production-access request, a different API (needs its own adapter class) |
| Postmark | small trial | from about 15 USD a month (10,000 mails) | good delivery reputation; own adapter |
| SendGrid / Mailgun | trials, free plans change often | paid tiers | own adapter |
| Own SMTP (e.g. a Workspace relay) | depends on the plan | daily caps | needs an SMTP client dependency; not recommended for login mail |

At the 300-person test, a few thousand mails a month is the upper bound, inside the free tier of the first row.

### Invite-only sign-up (owner decision)

* With `AUTH_SIGNUP_ENABLED=true`, a **new** account is created at `verify` only if the code row remembers an invite that is still open (unused, unexpired); the invite is then claimed in the same transaction (single use; two people racing for one invite: exactly one account). An existing account logs in without an invite, and a presented invite is not used up by it.
* The invite is only REMEMBERED (as an HMAC) at `request`, never judged there: the answer is identical for an invited, an uninvited and a malformed-invite address (tested). Mail goes only to existing accounts and to addresses presenting an open invite, so someone without one just never receives a mail, and cannot learn anything from the answer; at `verify` every failure is the same 401. An invite is not tied to an address (it is a bearer code, 10 characters = 50 bits, shown `XXXXX-XXXXX`, case / hyphen / space insensitive); give each to one person over a channel you trust.
* **Minting is admin only; there is no endpoint** (`/v1/auth/invites` is a 404, tested): `pnpm --filter @obolo/core mint-invites -- --count 10 --days 30 --note "first 300"` run with the server's environment (`DATABASE_URL`, `CORE_ENV`, `AUTH_PEPPER`). It prints the codes once; only their HMAC is stored (table `invites`: note, expiry, used_at, used_by). A lost code cannot be shown again: mint another. `dev:local` mints 3 and prints them at start.
* Not built: revoking an unused invite (delete the row by hand for now), listing invites, an admin screen.

## 6. Catalogues (masks, full masks, animals / ears, glasses shapes)

All menus live in ONE place, `packages/core-types/src/profile.ts` (`MASK_IDS`, `FULLMASK_IDS`, `ANIMAL_IDS` (also the ears), `GLASSES_IDS`, `GLASSES_WEARS`). **To add a choice: add its id to that list** (lower-case letters, digits, hyphens, 2-24 characters), add the art; the options endpoint, the PUT validation and the screens pick it up, and the database needs no change (the glasses list check was dropped in migration 0010). Never remove or rename an id members may have chosen. The owner wants MANY hide-the-face choices, so expect these lists to grow often. A new kind of thing (accessories) needs a new list and new profile fields.

## 7. Future face-photo route: requirements (not built)

The original photo must be discarded right after the stylised result is made; no external service may retain or train on it; nothing runs before both face flags are on. Derived face data (stylised result, 3D head) may count as personal information: **legal item for the lawyer**, as is the self-declared guardian check mark for minors (L4). Details in `PROFILE-CONTRACT.md` ("Face photo: requirements").

## 6. Stage 1 journey on one machine (login -> profile -> Moon chat), local only

Everything below is off by default and local: no deploy, no money, no real photo (the test photo is a drawn cartoon, labelled).

* **Run it by hand:** `FACE_PHOTO_ENABLED=true LEGAL_GATE_L1_L12_PASSED=true pnpm --filter @obolo/core dev:local` (prints the invite codes and, when a login code is requested, the 6-digit code in its own terminal); `NEXT_PUBLIC_CORE_URL=http://127.0.0.1:8081 pnpm --filter @obolo/web exec next dev -p 3851`; open `http://localhost:3851/lab/login` (the page turns the core flag on for the browser session; other lab pages need `?core=1`). Sign up needs an invite code (the printed ones). The face flags are switched on ONLY for this local test core; they stay false everywhere else.
* **Run it automatically:** `flock /tmp/claude-0/heavy.lock node scripts/e2e/stage1-journey.mjs` starts both servers (own process groups, stopped by pid), logs in with the printed code and a dev invite, completes the adult profile flow with a synthetic photo, reloads, logs out and in again, and records an iPhone-portrait (390x844, dsf 3) video plus stills (`OUT`, default `/tmp/claude-0/stage1-out`).
* **Web side:** `lib/profile/coreAdapter.ts` (same `get()` / `put()` as the localStorage mock; the mock stays the default, the core one is picked only with `NEXT_PUBLIC_CORE_URL` + `?core=1`), `lib/core/{session,request,authClient,useCoreLooks}.ts`, `app/lab/login`, `lib/profile/look.ts` (saved profile -> robe recolour + ears + round sunglasses on the stand-in chibi; `FlatFigure` `acc`, `MoonChatView` `looks`).
* **Token storage (decision, stage 1):** the bearer token is kept in `localStorage` under its own key `obolo.core.session` (never the old API's `obolo.token`). An httpOnly cookie is not possible while the core is another origin and sets no cookies; memory-only would log the member out on every reload. Cost: page script can read it; the lab ships no third-party script, the session is revocable (`POST /v1/auth/logout`), dropped on logout / 401 / expiry, and never logged or put in a URL. When web and core are deployed under one site, move it to an httpOnly SameSite=Lax cookie set by the core (only `session.ts` and `request.ts` change).
* **Codes are printed only by the console mail sender** (test environment; the config refuses it with `CORE_ENV=real`). Nothing in the web logs a code, address or token.
* **Friends' looks:** the ring (`GET /v1/me/moon/friends`) and chat members now carry `robeStyle`, `avatar`, `glassesId`, `glassesWear`, `earsId` (always present, nullable; backward compatible), so a friend is drawn without a second request. `dev:local` gives its seeded fictional friends a look.
* **No drift between the two copies of the profile rules:** the web does not depend on `@obolo/core-types` (that would be a `package.json` + lockfile change, which is the owner's call). `apps/core/test/webProfile.contract.test.ts` runs the web adapter against the real server and pins colours, robe styles, glasses, ears, name rules and the birth / tier function against core-types. (It already found one drift: the web's `sheep` ears were missing from core's list; added.)
* **Scope:** adult path only (owner 2026-12-22); the under-18 code is untouched and not tested further.

## 7. Stage 2B: the figure job on one machine (fake generator, no money)

`FACE_PHOTO_ENABLED=true LEGAL_GATE_L1_L12_PASSED=true pnpm --filter @obolo/core dev:local` now also runs the figure job with the FAKE generator (a fixed drawn chibi after 4 s; `FIGURE_FAKE_FAIL=true` makes it fail to try the failed state). Automatic check: `flock /tmp/claude-0/heavy.lock env M3D_TOOLS=<folder with node_modules/sharp> node scripts/e2e/stage2b-figure.mjs` (the stage 1 journey plus: photo sent when the animal is chosen, figure shown in the chat, robe recoloured from the figure's own pixels). The REAL generator is validated only by the dispatch-only lab run (`chibi2d-glasses-lab.yml`, mode F) on synthetic photos; see `FACE-FIGURE.md`.
