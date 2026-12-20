# Moon-core inventory: what exists today (2026-12-20)

Status: read-only survey of the OLD system, no code changed (written before the new-core decisions; it describes what exists today: terms such as pouch, fee 0, free quota and old chat refer to the old system. The current design is in `DECISIONS.md` and `CORE-DESIGN.md`, which win on any difference). Branch `claude/solar-system-home-planets-ew766y` (origin tip at survey time).
Purpose: owner decided to pause every planet except Jupiter and Mercury and to build a NEW clean core (Moon + data + server + money)
beside the old one. This file answers "what is there, what overlaps, what do we keep".

How to read:
- **Status**: `LIVE` = deployed code path on by default (the API auto-deploys from this branch, `.github/workflows/deploy-api.yml`), but
  whether real members use it is NOT knowable from the repo; `FLAG-OFF` = code live, switched off by default (`POUCH=off`); `LAB` = browser
  mock / `/lab/*` route / Actions lab workflow only; `DEAD?` = nothing reads it any more (to be confirmed by a grep-and-delete pass, not now).
- **Verdict**: KEEP (stays as is, core uses it), PORT (re-implement or copy the idea into the new core), FREEZE (stays running, read-only,
  nothing new built on it), DELETE-LATER (only after the core replaces it and the owner agrees). Nothing is deleted by this task.
- Paths are relative to the repo root. `S` = `apps/api/src`, `W` = `apps/web`, `SH` = `packages/shared/src`.

Scale: ~40,000 tracked files (most are art/design assets); API = 80 SQL migrations (`apps/api/drizzle/0000..0079`), one Drizzle schema file of
1,593 lines with ~75 tables (`S/db/schema.ts`), ~60 workflows. This is why "which system is the right one?" is a real problem.

---

## A. Verdict summary (read this first)

| Area | Verdict in one line |
|---|---|
| Identity / session (`users`, auth) | KEEP the login for now; core reuses `users.id` (uuid) as the user id, never the other columns |
| Per-planet work tables (7 stores) | FREEZE (read-only adapter for Jupiter/Mercury history); PORT the idea into ONE `works` table |
| `moon_works` | PORT (it is the right idea: private work with versions) into core `works` + `work_versions` |
| Plaza (`planet_homes`, web `UserPlaza` mock) | PORT: new `plazas` table; `saturn_plazas` is a different thing (chat rooms) and is FREEZE |
| Collect (`bluena_saves`, web `obolo.bluena.inbox`) | PORT into `collects` + `folders` (server is the only source) |
| 8-yen purchase (`work_purchases`, pouch) | PORT the ledger rules and the idempotent buy transaction; FLAG-OFF today, never used with real money |
| Ledgers / wallet (`@obolo/ledger`, `mana_ledger`, `earnings_ledger`, `wallets`) | KEEP the pure rules package; PORT table shape to the core (new DB) |
| Payments (Stripe, KOMOJU, `payments`) | PORT SOURCE: core owns the subscription, Mana Gems and the mana ledger (DECISIONS #8); the old API keeps running for old members |
| Payout (出金) | does not exist; NEW in core (M5) |
| Story / onboarding days (`users.journey_*`, `onboarding_json`, `design/story*`, `lib/onboarding/day*.ts`) | FREEZE as legacy, do NOT wire into core until the owner explains it |
| Music GPU / Deploy API / Vercel / CI | KEEP (deploy method reused); Music GPU stays a separate service the Moon create step calls |
| Head3d pipeline | KEEP (spec + skeleton); core stores its output as `head_assets` |
| Labs (`/lab/*`, `.github/workflows/*-lab.yml`, `design/**/queue*.json`) | FREEZE; most of the 60 workflows are art/experiment runners, not product |

---

## B. Full inventory

### B1. Moon creation ("月で作る"), drafts, daily unlocks

| What | Where | What it does | Status | Overlaps / conflicts | Verdict |
|---|---|---|---|---|---|
| Moon screen | `W/app/moon/page.tsx` -> `W/components/atelier/MoonHome` (ダチ talk + the companion "bati" makes things by magic) | the only creation entry; `?kind=song|video|art` | LIVE | `/moon/atelier` is a redirect shell (old 月の工房) | KEEP UI, PORT behaviour behind core API |
| Moon works API | `S/moon/moon-works.controller.ts`, `moon-works.service.ts`; table `moon_works` (migration 0041) | list/create/add version/set face/delete version/delete work; `homecomings` | LIVE | duplicates the per-planet stores (B2); kinds 12 (`MOON_WORK_KINDS` in `SH/moonWorks.ts`: look, bati, lookup, image, voice, art, song, video, radio, novel, game, goods) vs web `WorkKind` 8 vs `PLANET_WORK_KINDS` 7 | PORT |
| Move to planet ("飛ばす") | `S/planets/planet-works.service.ts`, `S/planets/moon-to-planet*.pg.test.ts`, `S/planets/moon-only.ts` (403 `MADE_ON_MOON` on old posting doors, all 8 planets on by default via `PLANET_HOMES_ON_BY_DEFAULT`) | copies a Moon work into the planet's own table and sets `planet_work_meta` | LIVE | copy semantic: the work exists TWICE (moon_works + planet store) | PORT as a state change, not a copy |
| Spells / tools | `S/moon/spell*.ts`, `incant.service.ts`, `lyrics.service.ts`, `art-title.service.ts`, `spell-book.service.ts` (`spell_book`, 0049-0050, 0071) | the "magic" prompts: voice, art, song, movie, radio, book, game, craft | LIVE | many tool services under `S/craft`, `S/compose`, `S/mv`, `S/half`, `S/buddy` do the same job per kind | FREEZE; core calls them as black boxes in M2 |
| Daily unlocks | `SH/halfMoon.ts` (`HALF_MAGICS`, 88 min after the one before; rank new/half/full), `W/lib/atelier/unlock.ts`, `S/half/*` | one new magic every 88 minutes, server clock | LIVE | story-bound (rank names, tutorial "made once") | FREEZE (story) |
| Drafts / jobs | `S/jobs/*`, table `jobs` (0023), `W/lib/jobs.ts`, `W/lib/atelier/jobs.ts` (localStorage `obolo.atelier.jobs.v1`) | async making with progress | LIVE | web keeps its own job list in localStorage | KEEP (core only needs "job -> result media") |
| Craft kinds | `S/craft/*` (books, games, goods; tables `books`, `games`, `goods` 0048, 0062), `S/compose/*` (songs; table `songs` 0007), `S/mv/*` (movies; `mv_projects`) | make each kind | LIVE | each has its own table and its own cover/URL columns | FREEZE; their OUTPUT (files) is what core stores |
| Look / persona | `S/look/*` (~60 files), `SH/look*.ts`, `lookGacha*` | painted look, gacha, persona v7, chibi, poses | LIVE | `users.onboarding_json['look.*']` blob vs `users.avatar_url` vs `planet_figures` | FREEZE, except head assets (B11) |

### B2. Works storage and media

| What | Where | What it does | Status | Overlaps / conflicts | Verdict |
|---|---|---|---|---|---|
| `moon_works` | `S/db/schema.ts` L1268; migration 0041 | `id, user_id, kind, versions_json[], active, origin_json, materials_json` | LIVE | see duplicate models table below | PORT |
| `jupiter_posts` (+ `jupiter_roots`, `jupiter_replies`) | schema L528-590; `S/jupiter/*` | art / photo / video posts, `url, poster_url, text, title, filter, branch, scope, star_count` | LIVE (Jupiter is a kept planet) | | FREEZE + read adapter |
| `planet_posts` | schema L469; `S/planets/planet-posts.*` | Mercury songs and Mars videos: `planet, kind, source_id, url, poster_url, seconds, scope` | LIVE | `songs` table also holds songs | FREEZE + read adapter |
| `saturn_posts` | schema L428; `S/saturn/*` | voice posts: `voice_audio_url, photo_url, plaza_id, room, scope` | LIVE but Saturn paused | | FREEZE |
| `radio_shows/lives/messages`, `books`, `games`, `goods`, `mv_projects`, `songs`, `mars_backstage` | schema L826-906, 1290-1370, 1091, 730, 510 | per-kind stores | LIVE (planets paused) | each its own columns | FREEZE |
| Work metadata | `planet_work_meta` (0056, 0069); `S/planets/work-safety.*` | tags, mood, bpm, visibility, `check_state` (unchecked/ok/held), `price_jpy` | LIVE | `scope` on 4 stores AND `visibility` here | PORT the idea (check_state, price) |
| Media files | `media_objects` (schema L401), `S/media/*`, `packages/media` (Bunny + R2 backends, Postgres bytea for dev); migration 0054 R2, `.github/workflows/media-r2.yml`, `r2-check.yml` | one row per file; `kind` voice, image, audio, avatar, bati, photo, video, poster, show, file, head3d; key `<kind>/<shard>/<userId>/<uuid>.<ext>` | LIVE | files move Bunny -> R2 (`move_state`); many stores keep a raw `url` text instead of a `media_id` | KEEP storage layout idea; PORT as `media` table with FK only |
| Music GPU | `gpu/music/*`, `.github/workflows/deploy-music.yml` (Cloud Run + NVIDIA L4; deploys only on a `[release]` commit), `S/compose/music.client.ts`, config `MUSIC_PROVIDER=runware|gpu` (default runware) | instrumentals for Mercury | LIVE (provider default is Runware, GPU optional) | | KEEP, separate service |
| AI providers | `packages/ai`, config: Runware, Gemini, Claude, Fish, ElevenLabs, Tripo | generation | LIVE | cost log `gen_costs` | KEEP |
| Web work type | `W/lib/planet/work.ts` `WorkRef` (+ adapters `fromSkyPost`, `fromOshiPost`, `fromInteriorWork`, ShowItem, trip3d Work) | the ONE web work type (`id, kind, planet|null, authorId, cover, media{art|voice|audio|video|text|model3d|game}, publishedAt, price`) | LAB (mock data) | five older web post types still exist | KEEP as the contract the core DTO copies |

### B3. User / profile / auth / session

| What | Where | What it does | Status | Overlaps / conflicts | Verdict |
|---|---|---|---|---|---|
| `users` | schema L39 (130 lines: profile, billing, journey, characters, voice, consents) | uuid v4 id, handle, card_token, birthdate, guardian_consent_*, stripe_*, journey_*, onboarding_json blob | LIVE | one god-table; `onboarding_json` holds look + flags + story | KEEP table; core takes only `id` |
| Auth | `S/auth/*` (OTP email, reviewer login), KV sessions, `W/lib/auth.tsx`, `W/lib/api/token.ts` (`obolo.token`) | login, session, refuse deleted accounts (`deleted:<id>` KV) | LIVE | | KEEP |
| Account deletion | `S/users/account.service.ts` `DELETE_PLAN` (rows) + `media.removeAllOf` + ElevenLabs voices | deletes personal rows; works are hidden not deleted; money rows kept | LIVE | contradicts owner decision "delete works" (see `user-data-model.md` §7) | PORT with the new rule |
| Testers | `S/users/tester*.ts`, `S/wallet/testers.ts`, `W/lib` `obolo.tester.v1` | per-account switches (`sys.pouch`) | LIVE | | PORT as `users.kind = 'test'` + a flag table |
| Web demo mode | `W/lib/api/index.ts` (no `NEXT_PUBLIC_API_URL` -> in-browser `DemoApi`), `demo.ts`, `demoBati.ts` | the web runs with no server | LAB/preview | a third data source besides server and mocks | KEEP only for design review |

### B4. Plaza / visit / data providers

| What | Where | What it does | Status | Overlaps / conflicts | Verdict |
|---|---|---|---|---|---|
| `PlazaProvider` + mock | `W/lib/planet/plazas.ts` (`UserPlaza`, `mockPlazaProvider.list/get/ofWho`, `plazaFromSearch`, `canVisit`, `VISIT_NEXT_KEY`), spec `design/spec/visit-plaza.md` | 6 named mock users + a generated plaza for any id; ids `'mio'`, `'sola'`, `u:<name>`, `who:<n>` | LAB | names double as ids; `ageClass` stored in the shape | PORT: same interface, real implementation behind a flag |
| Visit state machine | `W/lib/planet/visit.ts` (+ test), `W/components/meadow/MeadowLab.tsx`, `components/transition/escortFx.ts` | pure state: tap mini -> wipe -> plaza swap; `?plaza=<userId>` | LAB | | KEEP |
| Showtime content | `W/lib/showtime/types.ts` `ContentProvider.load(ctx) -> {dachi, oshi, oshiTree}`, `jupiterProvider.ts` mock; `W/lib/planet/providers.ts` borrows Jupiter's mock for every other planet | what flies in the plaza | LAB | | PORT behind a flag (`coreContentProvider`) |
| Mercury / Mars / Venus mocks | `W/lib/mercury`, `W/lib/mars`, `W/lib/venus`, localStorage `obolo.mercury.v1`, `obolo.mars.v1`, `obolo.venus.v1`, `obolo.jupiter.v1`, `obolo.films.v1` | old prototypes | LAB / DEAD? | superseded by the planet-home spec | FREEZE, DELETE-LATER |
| Planet home (server) | table `planet_homes` (0042, 0055), `S/planets/planet-home.*` (`GET /`, `/trip`, `/person/:id`, `POST /visit`, `PUT /order`) | per user x planet: last visit, work order, record colour, favourite continents | LIVE | name "plaza" collision: `saturn_plazas` (0011) is a Saturn chat room, `planet_homes` is the user's place, web `UserPlaza` is the mock | PORT into `plazas` |
| Continents / trips | `continents`, `continent_seen`, `trip_passes` (0063, 0079), `S/planets/continents.*`, `W/lib/trip3d`, `W/lib/sky` | sky islands + discovery history | LIVE | `deliveries` (88 h to ダチ) overlaps the 88 h fly rule | FREEZE until the owner explains |
| Planet registry | `W/lib/planet/planets.ts`, `SH/planets*.ts`, `HomePlanet`, `PLANET_HOMES_*` env | which planets exist / are "new home" | LIVE | server and web each mirror a flag | KEEP (planet ids are shared) |
| Member colour, frame shape | `W/lib/planet/memberColor.ts`, localStorage `obolo.frameShape` | 8 colours; round/square frame | LAB | frame shape is browser-only | PORT to `users.settings` |

### B5. Collect / Bluena inbox / kept

| What | Where | What it does | Status | Overlaps / conflicts | Verdict |
|---|---|---|---|---|---|
| Server saves | table `bluena_saves` (PK user, kind, post_id; `trip_planet`, `trip_lane`, `watched_at`), `S/finds`, `S/radio` (0033), `S/planets` trip | "keep a work" | LIVE | no `planet`, `folder`, `stars` columns; `kind` = store-specific | PORT into `collects` |
| Browser inbox | `W/lib/interior/store.ts` key `obolo.bluena.inbox` `[{workId, collectedAt, folderId, stars}]`; rings `obolo.interior.rings.v1.me` (`W/lib/interior/rings.ts`), room `obolo.interior.v2.me`, `obolo.interior.seen.me` | lab collect + folders (My-○○ rings) | LAB | same concept as `bluena_saves`, different shape; `me` only | PORT; delete the mock after the server is the source |
| Bluena page | `W/app/bluena/page.tsx`, `W/lib/bluena/*` (find, edit, music, orb), `S/buddy/bluena-search.controller.ts` | shelf and search of kept things | LIVE | | KEEP UI |
| Stars / marks | `star_events`, `item_marks` (0039), `SH` stars | 1-3 personal marks; star on posts | LIVE | creators must NEVER see who kept; star_count on posts is a public counter | FREEZE; core keeps only private marks |
| Send to ダチ | `S/dachi/*`, `kept-send.test.ts`, `deliveries` (0031) | give a kept work to a friend | LIVE | | FREEZE |
| Trip slots | `TRIP_SLOTS`, `bluena_saves.trip_*` | 3 per planet trip | LIVE | | FREEZE |

### B6. 8-yen purchase, payments (Stripe etc.), test payments

| What | Where | What it does | Status | Overlaps / conflicts | Verdict |
|---|---|---|---|---|---|
| Pouch / 8-yen market | `S/pouch/*` (`GET /pouch`, `POST test-charge`, `test-guardian`, `buy`, `PUT price`, `GET owned`, `GET sales`), `SH/pouch.ts` (`WORK_PRICE_JPY = 8`, `POUCH_BUYS_PER_DAY = 88`, `POUCH_TRAILER_SECONDS = 15`), `design/pouch/DESIGN.md`, web `/pouch/sales`, `/lab/pouch`, `W/lib/work/sale.ts` | one-tap buy: buyer pouch -8, maker 売上 +8, row in `work_purchases`, one transaction | FLAG-OFF (`POUCH=off`; testers switch `sys.pouch`) | fee: `SH/pouch.ts` `POUCH_FEE_BPS_DEFAULT = 0` vs `@obolo/ledger` `PLATFORM_FEE_BPS = 800` | PORT |
| `work_purchases` | schema L1465 (0077) | PK (buyer, kind, work_id), `maker_id`, `price_jpy`, `maker_jpy` | FLAG-OFF | `kind` + `work_id` pair is store-specific | PORT |
| Wallet | `wallets` (mana + earnings balances, non-negative checks), `S/wallet/ledger.service.ts`, `mana-chain.ts` (SHA-256 hash chain per user, 0034) | spend rules, tamper evidence | LIVE | "mana" name is old; pouch shows it as yen (1 mana = 1 yen) | PORT shape, rename |
| `@obolo/ledger` | `packages/ledger/src/index.ts` (+ test) | pure rules: Ledger A (spend-only, non-redeemable, non-transferable) and B (earnings JPY); `assertFlowAllowed`, `splitRevenue`, idempotency keys | LIVE (tested) | | KEEP unchanged, reuse |
| Stripe + KOMOJU | `S/billing/*` (checkout, webhooks, `pay.service.ts`, `komoju.service.ts`, `methods.ts`), table `payments` (0070; provider stripe/komoju/demo), config `STRIPE_*`, `KOMOJU_*`; web `/pay/return`, `/settings/order-pass`, `/tokushoho` | subscription ("order pass"), mana gems, one-time pay, under-18 monthly cap | LIVE per code; test/live mode of the keys is NOT visible in the repo | two providers; `billing.service` and `pay.service` overlap | PORT SOURCE for core gem/subscription checkout and webhooks (old API keeps running) |
| Test payments | `POST /pouch/test-charge`, `payments.provider = 'demo'`, `mana_ledger.reason = 'demo_grant'`, `S/billing` demo mode | no real money | LIVE for testers | | PORT as core "test mode" (separate DB) |
| Mana prices | `S/wallet/price-book.ts`, `mana-prices.controller.ts`, `W/lib/manaPrices.ts`, `docs/マナの値段.md` | cost of making things | LIVE | Moon creation cost is a separate economy from the 8 yen | FREEZE for M1-M4 |

### B7. Payouts / earnings

| What | Where | What it does | Status | Overlaps / conflicts | Verdict |
|---|---|---|---|---|---|
| Earnings ledger | `earnings_ledger` (L347), `wallets.earnings_balance_jpy`, `SH/pouch.ts` sales views, web `/pouch/sales` (private 売上 page) | records `work_sale` | FLAG-OFF | `EARNINGS_SOURCES` includes royalties/tips/92% share (old plan) | PORT |
| Earnings -> mana | `planEarningsConversion` (`@obolo/ledger`, +10% bonus), reason `earnings_conversion` | turn 売上 into pouch balance | LIVE (tested) | legally the only exit built | PORT as an option |
| Payout to a bank | NOT BUILT. `SH/pouch.ts` comment: "Paying 売上 out is not built yet (needs the lawyer / tax checks)"; research in `docs/地球の銀行_調査メモ.md` | - | none | | NEW in core (M5), after legal |

### B8. Ranking / oshi stats

| What | Where | What it does | Status | Overlaps / conflicts | Verdict |
|---|---|---|---|---|---|
| No ranking shown | `design/DECISIONS-LATEST.md` §3 "No ranks" (2026-12-19): no rank numbers or rankings are ever shown; creators never see who kept | - | rule | `star_count` columns exist on posts; web `WorkRef.keeps` is internal ("oshi 44 best") | KEEP the rule; core stores counts internally only, no public endpoint |
| Oshi trees | `W/lib/oshi/*`, `design/spec/oshi-tree-gallery.md`, `UserPlaza.oshiTrees` (8 per planet) | which categories a user pushed + their word | LAB | `PUSHED` localStorage `trip-jupiter-pushed-v1` | PORT as `plazas.oshi_json` |
| Oshi 88 = 44 most kept + 44 rotating | DECISIONS-LATEST | needs a keep count per work | LAB | counts must not leak | PORT (internal) |
| Member rank (new/half/full moon) | `SH/halfMoon.ts`, `users.rank` | story progress, not a leaderboard | LIVE | name "rank" | FREEZE |

### B9. Friends / groups / chat

| What | Where | What it does | Status | Overlaps / conflicts | Verdict |
|---|---|---|---|---|---|
| ダチ (mutual follow) | `follows`, `dachi_requests` (0008, 0072), `S/dachi/*`, `W/lib/dachi/*`, card token link `/dachi/<token>` | the relation behind the 「ダチのみ」 switch | LIVE | web mock `UserPlaza.dachi` | KEEP as the source for the relation in M1 (read adapter), PORT later |
| Groups, chat, DMs, calls | `dachi_groups*`, `dachi_messages`, `dm_messages`, `call_sessions`, `bati_rooms`, `bati_talk_messages`, `S/dachi`, `S/buddy`, `S/comms`, `SH/dachi*.ts` | talk | LIVE | | FREEZE (not part of core) |
| Blocks / reports / hides | `user_blocks`, `user_reports`, `person_hides`, `work_hides`, `S/admin/reports.controller.ts`, `S/planets/work-safety.*` | safety | LIVE | | KEEP; core must respect blocks (viewer relation) |
| Push | `push_subscriptions`, `S/push/*` | notifications | LIVE | | KEEP |

### B10. Story / onboarding days

| What | Where | What it does | Status | Overlaps / conflicts | Verdict |
|---|---|---|---|---|---|
| Journey state | `users.journey_*`, `SH/journey.ts` (`JOURNEY_LAST_DAY = 10`, `JOURNEY_PAYMENT = 11`, `JOURNEY_DONE = 12`; skipped days 9, 10), migrations 0002, 0024, 0030, 0064 (7 -> 8 -> 11 days) | gates features by day | LIVE | the brief says "days 1-8"; code is 1-11 | FREEZE |
| Day scripts | `W/lib/onboarding/day1.ts ... day11.ts` (+ `after.ts`, `chapters.ts`), `W/lib/story/*`, `W/app/review`, `/kakunin-5798f28713/*` (story review pages) | scripted scenes | LIVE | | FREEZE |
| Story content | `design/story*/`, `docs/story*/`, `docs/story-bible.md`, `design/story-voices*.json` (~60 round files; do not touch `design/story-voices.json`), `story-*.yml` workflows | text, voices, stills, video | assets | | FREEZE |
| Story-owned data | `story_first_works`, `cast_choices`, `users.half_*`, `SH/storyFirst.ts`, `SH/inviteGift.ts` + `invites` | first book/game for free, cast choice, invite gift | LIVE | story gifts touch the money ledger (`starter_gem`, `invite_gift`) | FREEZE; core must never depend on them |

### B11. DB schema / migrations / ORM

| What | Where | What it does | Status | Overlaps / conflicts | Verdict |
|---|---|---|---|---|---|
| Drizzle + Postgres | `S/db/schema.ts`, `S/db/migrate*.ts`, `apps/api/drizzle/0000_init.sql ... 0079_trip_passes.sql` (+ `meta`), read replica `DATABASE_READ_URL` | one DB for everything | LIVE | story, social, money, works, labs in one schema | FREEZE; core gets its OWN database and its own migrations |
| KV / queue | Redis (Upstash), `S/infra/kv.ts`, `queue.ts` (jobs, sessions, rate limits, `look:paid:*`, `otp:*`) | | LIVE | | KEEP |
| Firebase | `firebase/firestore.rules`, `W/lib/comms/firebase.ts` (+ `apps/web/package.json` dependency; used by the comms/call types in `lib/api`) | web-side client for Earth comms (`docs/earth-comms.md`); not part of works/money | LIVE? (not verified) | | FREEZE |
| Head 3D | `S/head3d/*` (Tripo -> tiers R/M/S/cards), `media_objects.kind = 'head3d'`, spec `design/spec/user-head-pipeline.md`, `HEAD3D=testers` flag, `.github/workflows/head3d-e2e.yml` | one rich head per user, derived tiers | skeleton behind flag | stored in `onboarding_json['look.head3d']` AND `media_objects` | KEEP pipeline, PORT record to `head_assets` |

### B12. Deploy, CI

| What | Where | Status | Notes | Verdict |
|---|---|---|---|---|
| Deploy API | `.github/workflows/deploy-api.yml`: Cloud Run Tokyo; triggers on push to `main` AND `claude/solar-system-home-planets-ew766y` (paths `apps/api/**`, `packages/**`) or manual; staging via `deploy-api-staging.yml` (only if `STAGING_ENABLED`) | LIVE | the working branch deploys to the production API: any API change here reaches production | KEEP method; core gets its own workflow and service |
| Vercel (web) | `apps/web/vercel.json`, `scripts/vercel-ignore.sh`, `docs/deploy.md` | LIVE | preview URL per branch; `NEXT_PUBLIC_API_URL` empty -> demo mode | KEEP |
| Music GPU | `deploy-music.yml` (release-pinned `[release]` commit, `scripts/release.sh`, `RELEASE.md`) | LIVE | | KEEP |
| CI | `ci.yml` (Postgres 16, build packages, tests), `smoke.yml`, `gentests.yml`, `m43-qa.yml`, `look-gacha-e2e.yml`, `head3d-e2e.yml` | LIVE | | KEEP |
| Lab / art runners | ~50 workflows (`*-lab.yml`, `story-*.yml`, `runware-*-test.yml`, `ui-art.yml`...) and `design/**/*-queue.json` | LAB | cost money when run | FREEZE |
| GCP setup | `scripts/gcp-setup.sh`, `scripts/*` | | | KEEP |

### B13. Shared types (`packages/shared`)

~210 files in `SH/`. The ones the core cares about:
`flying.ts` (`PLANET_FLY_HOURS = 88`, `isFlying`, `backHomeAt`, `PLANET_WORK_KINDS`), `moonWorks.ts` (`MOON_WORK_KINDS`, `WorkVersion`, `WorkOrigin`), `planetHome.ts` (home DTOs, `price`), `pouch.ts` (price, age bands, view DTOs), `pay.ts` (monthly caps by school age), `access.ts`, `birthYear.ts`, `journey.ts` (story), `halfMoon.ts` (story), `planets*.ts`. Verdict: KEEP; the core gets a NEW small package `packages/core-types` (zod DTOs) so it does not import the 200-file shared pile.

---

## C. Duplicate / conflicting data models (exact differences)

### C1. "A work" exists in 4 server shapes + 3 web shapes + 3 kind lists

| Model | File | Key / kind | Media columns | Visibility | Time fields | Extra |
|---|---|---|---|---|---|---|
| `moon_works` | `S/db/schema.ts` L1268 | `id`; `kind` in `MOON_WORK_KINDS` (12) | `versions_json: WorkVersion[]`, `materials_json` | none (always private) | `created_at` | `active` version, `origin_json` (talk), no price, no planet |
| `jupiter_posts` | L549 | `id`; `kind` text | `url`, `poster_url` (raw URLs) | `scope` planet/dachi/mine | `created_at` = fly start | `root_id`, `filter`, `branch`, `title`, counters |
| `planet_posts` | L469 | `id`; `planet` mercury/mars, `kind` song/video | `url`, `poster_url`, `seconds` | `scope` | `created_at` | `source_id` -> `songs`/`mv_projects` |
| `saturn_posts` | L428 | `id` | `voice_audio_url`, `voice_media_id` FK, `photo_url` | `scope` + `room` (0/1) | `created_at` | `plaza_id`, reply/repost, `ai_generated` |
| radio/books/games/goods/songs/mv | L826 / 1290 / 1316 / 1343 / 730 / 1091 | `id` | each own cover/url | `scope` on books/games/goods/radio | `published_at` on radio, `flown_at` on books | per-kind facts |
| `planet_work_meta` | L1434 | PK (`kind`, `work_id`) — `kind` = `PLANET_WORK_KINDS` (7: saturn_post, jupiter_post, planet_post, radio_show, goods, book, game) | none | `visibility` dachi/public + `check_state` | | `price_jpy`, tags, bpm |
| web `WorkRef` | `W/lib/planet/work.ts` | `id`; `kind` art/voice/song/radio/book/video/model3d/game (8) | `Media` union | `planet: PlanetId | null` (null = private) | `createdAt`, `publishedAt` | `price` 8/null; adapters from 5 older web types (`Post`, `OshiPost`, `InteriorWork`, `ShowItem`, trip `Work`) |

Differences that bite: three different kind vocabularies (12 / 7 / 8) with no mapping table; media as raw URL text (cannot be deleted by id) vs `media_id` FK vs `versions_json`; a "published" work is a COPY of the Moon work (two ids); the money key `(kind, work_id)` depends on the store, so a Moon->planet copy changes the id a buyer paid for.

### C2. Visibility
`scope` (`planet|dachi|mine`, `WORK_SCOPES`, `scopeVisible`) on jupiter/planet/saturn/radio/books/games/goods  vs  `planet_work_meta.visibility` (`dachi|public`, default `PLANET_WORK_DEFAULT_VISIBILITY`, `effectiveVisibility`) with `check_state` hold  vs  owner decision 2026-12-19: ONE plaza lock 「ダチのみ」 per user (`users.plaza_lock`, not built) and `mine` = Moon-private. Per-work 「ダチだけ」 is dropped (`user-data-model.md` §7 #3).

### C3. "Plaza" (3 meanings)
`saturn_plazas` + `saturn_plaza_members` (0011): a Saturn chat room.  `planet_homes` (0042): the user's place per planet (last visit, order, colours).  Web `UserPlaza` (`W/lib/planet/plazas.ts`): the visitable place (oshi 8, lock, age class, online). Only the third is what the owner means.

### C4. Collect
`bluena_saves` (server): `(user_id, kind, post_id)`, trip fields, no folder/stars/planet.  `obolo.bluena.inbox` (browser): `{workId, collectedAt, folderId, stars}`, no planet or author.  `item_marks` (0039): per-item marks.  `star_events`: public stars on posts.  `deliveries`: give-to-friend.

### C5. Money
- `wallets.mana_balance` + `mana_ledger` ("mana", hash-chained) = the pouch; `earnings_ledger` + `wallets.earnings_balance_jpy` = 売上; `payments` = provider rows; `work_purchases` = right to play.
- Fee conflict: `SH/pouch.ts` `POUCH_FEE_BPS_DEFAULT = 0` (owner 12/13: maker gets all 8 yen) vs `@obolo/ledger` `PLATFORM_FEE_BPS = 800` (8%; "92% shares") and `EARNINGS_SOURCES` with royalties/tips from the older economy.
- Age conflict: `POUCH_MARKET_MIN_AGE = 13`, junior 13-15 may sell only with guardian (`pouch_state.guardian_consent_at`), caps 888 / 8,888 yen a month (`monthlyPayCapOf`) vs RULEBOOK R-DATA-17 (under 15 always ダチのみ; 15-17 start locked; 18+ free; same idea for 8-yen) vs the brief's "15+". All of it is R-OPEN-13 (legal), nothing is authoritative.
- 88 appears four times with different meanings: 88 h flying (`PLANET_FLY_HOURS`), 88 minutes between magics (`HALF_MAGICS`), 88 works per ring/inside and the 89th publish returning the oldest, `POUCH_BUYS_PER_DAY = 88`.

### C6. User data in three places
`users` columns, `users.onboarding_json['look.*' | 'talk.me' | 'dN.look' | 'sys.*']` (untyped blob, includes feature switches and story flags), and `users.planet_figures` (jsonb) / `media_objects`. Web mirrors in localStorage (`obolo.frameShape`, `obolo.tester.v1`, `obolo.heard.v1`, ...). `user-data-model.md` §1.2 lists them; it proposes a registry, not built.

---

## D. Single biggest risks found
1. The working branch auto-deploys to the production API (`deploy-api.yml` push trigger). Core work must live in a new app/service with its own workflow, not in `apps/api`.
2. The money rules exist but were never used with real money (`POUCH=off`); fee (0 vs 8%) and ages (13 / 15 / 18) are inconsistent.
3. `work_purchases` is keyed by the per-store work id, so a purchased work breaks if the Moon->planet copy model changes.
4. Account deletion hides rather than deletes works (decision says delete); buyers' rights unresolved (legal).
5. Payout has no code at all.
