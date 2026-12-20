# Old server inventory and staged migration plan (2026-12-20)

Status: **written, read-only survey; no app code changed, nothing deployed, production not touched.** Prepared for the owner's decision of 2026-12-20: the new Moon core becomes the future production backend; the old API is frozen; things move piece by piece; the story moves last; no old test data is migrated (DECISIONS #21).
Paths are relative to the repo root. `S` = `apps/api/src`, `W` = `apps/web`, `SH` = `packages/shared/src`, `C` = `apps/core/src`. Line refs are to the branch `claude/solar-system-home-planets-ew766y` as of 2026-12-20 (commit `debd649f` and later; line numbers drift, file names do not).
Companion files: `INVENTORY.md` (the earlier survey of what overlaps the core: still valid for work/plaza/collect duplicates), `CORE-DESIGN.md` §0, §14, `M1-PLAN.md`, `M2-NOTES.md`, `DECISIONS.md`.

---

## 0a. One-page summary (English)

**What the old server is.** One NestJS service (`apps/api`, ~45,000 lines, 33 modules, ~440 endpoints in 68 controllers, 64 database tables, 80 migrations, ~120 test files) on Cloud Run Tokyo, one Postgres (Cloud SQL), Redis (Upstash) for sessions and codes, files on R2 (moving from Bunny), plus four shared packages (`ai` 44 files, `shared` 119 files, `ledger`, `media`) and an optional music GPU service. The web app (one Vercel frontend, `apps/web`) talks to it through ONE client file (`W/lib/api/http.ts`, 355 calls) - this is the seam we use to switch features one by one.

**What is inside.** Seven families: (1) identity and the 11-day onboarding state (`users` is one 130-line god-table); (2) the painted look, Bati characters, head 3D (the biggest module, 8,660 lines); (3) Bati's brain, chat and rooms; (4) friends, chat, calls, push; (5) making and works for every kind (songs, videos, books, games, goods, radio, art, voice) plus per-planet post tables; (6) money: mana wallet, price book, Stripe, KOMOJU, the 8-yen pouch (off); (7) ops: admin tools, queue, R2 move, 94 GitHub workflows (most are art/lab runners).

**How tangled.** Every module imports `db/schema.ts` directly (30 of 33 modules), 28 import `auth`, 17 import `wallet` (money), 16 import `media`, 16 import `users`. `look` pulls in `wallet`, `media`, `users`, `voice`, `half`, `head3d`; `users` pulls in `look`, `billing`, `voice`. The story is NOT one module: it is spread over `users` (journey state in `users.journey_*` + the free-text `onboarding_json`), `half`, `craft/story-first`, `invites`, `voice/line-voice`, `buddy`, `look`, `billing` and ~25,000 lines of web scenes/scripts and ~91 MB of story assets.

**Recommendation in one line each.**
- KEEP-OLD-UNTIL-LATE: the story and everything it needs (journey state, Bati talk, look, half-moon, story-first, invites gift, line voices), the old login (until the core login is ready), planets that are paused (Saturn, Venus, Mars, Pluto, Neptune, Uranus code), all lab workflows.
- MOVE-TO-CORE (reuse code): `packages/ledger` rules, the cost/price formulas (`SH/manaPrice.ts`), Stripe/KOMOJU checkout and webhook code (`S/billing`), media storage layout and R2 backend (`packages/media`), head 3D pipeline, push, safety (blocks/reports).
- REBUILD-IN-CORE: login (email code + passkey), accounts/deletion/age, works (ONE table), plazas, collect, chat (already built in core), mana (already built in core, owns its own ledger).
- DROP (after confirming nothing reads them): the web mock prototypes `obolo.mercury.v1` etc., `mars_backstage`, old colour columns, tester/operator endpoints once the story is gone.

**Safest order (section 5).** S0 fence the old API (freeze rule, backup, baseline) -> S1 core serves Moon/plazas/works for Jupiter+Mercury (login still old, through the token bridge) -> S2 collect + core money in TEST mode -> S3 core chat, safety, core-side session hardening -> S4 real money (after legal) -> S5 planets resume one by one -> S6 Bati and Look as core modules -> S7 the story last, as a self-contained module with its own tables, script files untouched, and the login cutover at its end (so the old API needs no change at all) -> S8 retire the old API. Each stage has a switch (`NEXT_PUBLIC_CORE_URL` and `?core=1|0`, later per-feature flags) and a rollback that is one setting.

**Top risks.** (1) The old branch auto-deploys on release commits: any accidental edit to `apps/api` or `packages/*` reaches production. (2) Moving login early breaks the story (it reads the old session and the old `users` row): so login moves with the story. (3) Money in two places (old mana vs core mana) if a generator is called without the no-charge route. (4) Story state is in free-text JSON; moving it without a full key inventory loses progress. (5) Old and new data disagree about "who is whose friend" until chat moves. (6) Cost: two backends + two databases run in parallel for months.

**Decisions needed from the owner:** see section 9 (nine questions with recommended answers).

---

## 0b. 1ページまとめ（やさしい日本語）

**古いサーバーって、何をしているの？**
いまの本番サーバー（`apps/api`）は、「ぜんぶ入りの大きな箱」です。ログイン、バティとのおしゃべり、ルック（見た目）づくり、曲や絵や動画をつくる魔法、ダチとのトーク、マナ（お金のかわり）、お支払い、そして「物語（ストーリー）」まで、ぜんぶ1つの箱の中で、たがいにつながっています。部屋（モジュール）は33個、窓口（エンドポイント）は約440個、データの表は64個あります。

**なぜ「こわい」のか。**
部屋どうしが、ほぼ全部つながっています。たとえば「ルック」の部屋は、お金・ファイル・ユーザー・声の部屋を使います。「物語」は1つの部屋ではなく、ユーザー・バティ・声・お金・招待のあちこちにちらばっています。1か所を直すと、思わないところが動くことがあります。しかも、リリースのコミットを出すと、そのまま本番に出ます。

**これからのやり方（決まったこと）。**
- 新しい「コア」を、これからの本番にします。
- 古いサーバーは「さわらない（凍結）」。動かしたまま、新しい機能は足しません。
- 引っ越しは、**1つずつ**。いちばんややこしい**物語は最後**。
- 古いテストデータは**持っていきません**（本当のユーザーはまだいないので、かんたんになります）。

**引っ越しの順番（おすすめ）。**
0. 古いサーバーをかこう（凍結ルール・バックアップ・いまの状態をメモ）
1. 月・広場・作品をコアから出す（ログインはまだ古いまま）
2. 「あつめる」と、お金（マナ・ジェム・作品の購入）をコアで。まずはニセのお金でテスト
3. ダチとのトーク、通報の仕組みをコアで
4. 本物のお金（法律チェックのあと）
5. 土星・金星などの星を、1つずつ戻す
6. バティとルックをコアへ
7. **物語（いちばん最後）**：台本ファイルはそのまま、専用の表といっしょに、ひとかたまりで引っ越し。ログインの引っ越しも、物語といっしょに最後に（こうすると、古いサーバーに手を入れなくて済みます）
8. 古いサーバーをしまう

**安心のしくみ。** どの段階も、スイッチ（`?core=1` で試す、うまくいかなければ `?core=0` でもとどおり）で切りかえられて、もどせます。画面（Vercel）は1つのまま、機能ごとにコア／古いサーバーを選びます。

**さわってはいけないもの（おもなもの）。** 古いサーバーのコード（`apps/api`、`packages/*`）、物語のセリフJSON（`design/story-voices.json` など）、本番のデータベースとリリースの仕組み、お金の台帳。

**300人の有料テストへの影響。** 月の画面（コア）と、物語・バティ・ルック（古い）を**同時に**使う形でテストできます。ログインだけは、段階4までは古いものを使います。くわしくは第7章（いちばん安全なのは、お金の支払いだけは最後まで古い仕組みのまま、月の画面だけコアにする形）。

**オーナーに決めてほしいこと：** 第9章に9個、おすすめの答え付きで書きました。

---

## 1. How to read the module cards

| Field | Meaning |
|---|---|
| Status | **shipped** = code path is on by default in the API that production deploys (we cannot know from the repo whether real members use it); **flag-off** = shipped but a flag is off by default; **lab** = only labs / workflows / `/lab/*`; **parked** = live code for a planet that DECISIONS #4 paused; **dead?** = nothing found that reads it (to confirm with a grep-and-log check before deleting) |
| Recommendation | **KEEP-OLD-UNTIL-LATE** (stays frozen on the old API until its stage), **MOVE-TO-CORE** (reuse the code or logic), **REBUILD-IN-CORE** (new, simpler design in the core; old code is only a reference), **DROP** |
| Effort | working days for one engineer, rough; "story" items are the least certain |
| Callers | web screens/libs that call it, via `W/lib/api/http.ts` (line ranges of the 355 calls are given once in section 2.1) |

### 1.1 The modules at a glance (size, tests)

| Module (`S/…`) | Non-test lines | Test files | Tables it owns (schema.ts line) | One-word role |
|---|---|---|---|---|
| `look` | 8,660 | 26 | (writes `users`, `media_objects`) | look / Bati figures / persona |
| `media` | 4,563 | 8 | `media_objects` 402 | files, R2, cut-outs |
| `mv` | 3,065 | 4 | `mv_projects` 1092 | music-video making |
| `compose` | 2,627 | 5 | `songs` 731 | song making |
| `planets` | 2,353 | 12 | `planet_homes` 1412, `planet_work_meta` 1435, `continents` 1499, `continent_seen` 1521, `cast_choices` 813, `trip_passes` 1017 | planet homes, works, trips |
| `dachi` | 2,318 | 8 | `follows` 623, `deliveries` 641, `dachi_requests` 956, `dachi_messages` 1179, `dachi_groups` 1210, `dachi_group_members` 1225 | friends, talk, voice messages |
| `voice` | 2,194 | 11 | `line_voices` 1160 | Fish/ElevenLabs voices, story lines |
| `users` | 1,726 | 10 | `users` 40, `app_settings` 1084 | profile, journey, consent, delete |
| `db` | 1,663 | 0 | all 64 | schema + migrator |
| `wallet` | 1,446 | 4 | `wallets` 169, `mana_ledger` 186, `gen_costs` 267, `usage_accruals` 291, `storage_plans` 313, `fx_rates` 328, `make_cost_estimates` 339, `earnings_ledger` 348 | mana, cost, price book |
| `billing` | 1,415 | 2 | `payments` 223 | Stripe, KOMOJU, passes, gems |
| `buddy` | 1,289 | 7 | `buddy_profiles` 367, `buddy_messages` 379 | Bati brain and chat |
| `moon` | 1,484 | 8 | `moon_works` 1269, `spell_book` 1371, `work_homecomings` 1395, `bati_rooms` 1544, `bati_talk_messages` 1577 | Moon works, spells, rooms, talks |
| `half` | 1,062 | 3 | (writes `users.half_*`) | half-moon story chapter + intermediate magic |
| `craft` | 1,073 | 4 | `books` 1291, `games` 1317, `goods` 1344, `story_first_works` 793 | books, games, goods |
| `radio` | 750 | 0 | `radio_shows` 827, `radio_lives` 858, `radio_messages` 883 | Venus radio |
| `saturn` | 621 | 0 | `saturn_posts` 429, `saturn_plazas` 593, `saturn_plaza_members` 608 | Saturn voice posts, rooms |
| `jupiter` | 472 | 0 | `jupiter_roots` 529, `jupiter_posts` 550, `jupiter_replies` 576 | Jupiter tree posts |
| `head3d` | 735 | 1 | (writes `users.onboarding_json['look.head3d']`, `media_objects`) | 3D head via Tripo |
| `pouch` | 526 | 1 | `pouch_state` 1484, `work_purchases` 1466 | 8-yen market (flag off) |
| `infra` | 531 | 1 | - | Redis/KV, queue, email, LLM wiring |
| `invites` | 400 | 1 | `invites` 686 | invitations, gift |
| `jobs` | 497 | 0 | `jobs` 1124 | background making |
| `storage` | 532 | 1 | (uses `storage_plans`) | Bluena room fee |
| `comms` | 383 | 0 | `dm_messages` 908, `call_sessions` 929, `user_blocks` 974, `user_reports` 989 | "Earth comms" DMs/calls |
| `links` | 529 | 1 | - | link unfurl |
| `admin` | 306 | 0 | - | reports, suspend, R2 move, inviter |
| `auth` | 274 | 1 | - (Redis only) | email code, sessions |
| `finds` | 253 | 1 | `item_marks` 1249 | marks |
| `push` | 123 | 0 | `push_subscriptions` 1069 | web push |
| `mars` | 98 | 0 | `mars_backstage` 511 | Mars backstage |
| `diag`, `common` | 95 / 132 | 1 / 2 | - | mic diagnostics, helpers |

Other tables without a module of their own: `planet_posts` 470 + `planet_replies` 494 (Mercury/Mars posts, in `planets`), `star_events` 663, `work_hides` 1036, `person_hides` 1054, `bluena_saves` 762, `buddy_*` above.
Packages: `packages/shared` 119 files / 28,629 lines (92 tests; 248 imports from the API), `packages/ai` 44 files / 6,795 lines (37 tests; 87 imports), `packages/ledger` 188 lines (10 imports), `packages/media` 331 lines (6 imports). Core for comparison: `apps/core` 4,932 lines, `packages/core-types` 626 lines.

---

## 2. Cross-cutting facts

### 2.1 How the web calls the old server (the seam for switching)

All screens go through the `Api` interface (`W/lib/api/types.ts`); `W/lib/api/index.ts` picks `HttpApi` (`NEXT_PUBLIC_API_URL` set) or the in-browser `DemoApi` (empty URL = review/demo mode). `HttpApi` = `W/lib/api/http.ts`, 1,318 lines, 355 request sites. Because every call is one method on one object, a feature can be pointed at the core by replacing the implementation of its methods, one group at a time, without touching the screens (exactly what `W/lib/core/*` does for plazas behind `NEXT_PUBLIC_CORE_URL` + `?core=1`, `W/lib/core/flag.ts`).

| Route group | Web methods | `http.ts` lines | Main web callers (call counts) |
|---|---|---|---|
| `/auth` | 4 | 57-66 | `components/onboarding/EntryScreen.tsx`, `app/earth/EarthView.tsx`, `app/review/page.tsx`, `app/reset/page.tsx` |
| `/me` (profile, consent, delete, export) | ~8 | 70-73, 456, 805-808 | `components/ConsentGate.tsx`, `components/settings/AccountData.tsx`, `components/onboarding/StoryDay.tsx` |
| `/me/look`, `/me/bati/*`, `/me/puni`, `/me/butterfly`, `/me/sticker`, `/me/chat-*` | ~45 | 203-1104 | `components/look/LookGacha.tsx`, `LookSteps.tsx`, `components/bati/NewBatiSteps.tsx`, `components/onboarding/StoryDay.tsx`, `DemoDay.tsx`, `components/puni/PuniPicMaker.tsx`, `components/settings/ChatStyleSettings.tsx` |
| `/me/journey`, `/me/story`, `/me/lap2`, `/me/half`, `/me/inviter`, `/me/mv-hands`, `/me/order` | ~28 | 197-257, 578-631 | `components/onboarding/StoryDay.tsx`, `StoryPlayer.tsx`, `EclipseGuide.tsx`, `components/half/HalfMake.tsx`, `HalfSound.tsx`, `components/lap2/Lap2Story.tsx`, `components/HomeGate.tsx` |
| `/buddy` | 12 | 82-1101 | `components/atelier/AtelierChat.tsx`, `makers.ts`, `components/onboarding/BatiChat.tsx`, `components/bluena/BluenaCarousel.tsx` |
| `/moon` (works, rooms, talks, spells, craft) | 41 | 266-413 | `components/atelier/AtelierChat.tsx` (15), `makers.ts` (13), `talkSync.ts` (7), `lib/onboarding/storyFirst.ts` |
| `/compose`, `/mars/mv`, `/jobs`, `/media`, `/voice` | 15 / 15 / 3 / 9 / 10 | 179-724, 811-853 | `components/mercury/ComposeChat.tsx`, `components/atelier/makers.ts`, `lib/onboarding/lessonApi.ts`, `components/mars/*`, `lib/clip/useClip.ts`, `components/onboarding/StoryPlayer.tsx`, `app/voice/page.tsx` |
| `/dachi`, `/comms`, `/push` | 24 / 11 / 2 | 156-951, 745-781 | `components/dachi/GroupSheets.tsx`, `CardScan.tsx`, `OboloCardPanel.tsx`, `DachiThread.tsx`, `components/earth/Comms.tsx`, `lib/push.ts` |
| `/jupiter`, `/saturn`, `/venus`, `/bluena`, `/planets`, `/planet-home`, `/planet-works`, `/planet-continents`, `/oshi`, `/changeables`, `/me/cast`, `/finds`, `/storage` | 11 / 10 / 16 / 2 / 5 / 6 / 7 / 6 / 1 / 2 / 3 / 5 / 5 | 526-566, 685-742, 1126-1310 | `components/jupiter/PatapataWorld.tsx`, `components/saturn/*`, `components/venus/radio/*`, `components/mercury/MercuryWorld.tsx`, `lib/planetHome/usePlanetHome.ts`, `lib/planetTemplate/sky.ts`, `components/planetTemplate/LivePlanetHome.tsx`, `lib/finds/marks.ts`, `components/bluena/BluenaView.tsx` |
| `/billing`, `/pouch`, `/wallet`, `/mana` | 11 / 7 / 1 / 1 | 76-79, 634-664, 1242-1260 | `components/pay/OrderPassPay.tsx`, `components/ManaGemSheet.tsx`, `components/pouch/Pouch.tsx`, `components/ManaChip.tsx`, `lib/manaPrices.ts` |
| `/invites`, `/links`, `/diag`, `/admin`, `/me/tester` | 6 / 1 / 1 / (page) / 12 | 572-1116, 517, 434 | `app/earth/InviteCard.tsx`, `app/invite/[code]/InviteStory.tsx`, `components/TesterBar.tsx`, `app/admin/reports/page.tsx` |

### 2.2 Platform wiring (`S/infra`, `S/common`, `S/config.ts`, `S/main.ts`, `S/worker.ts`)

| Item | Facts |
|---|---|
| Runtime | NestJS 11 + Express 5; `S/main.ts` (API), `S/worker.ts` (BullMQ worker, only for `QUEUE_DRIVER=bullmq`; default `inline`; which driver production uses is not visible in the repo); `apps/api/Dockerfile`; Cloud Run service `obolo-api` (log query file `scripts/cloud-logs/query.txt`) |
| Config | `S/config.ts`: one zod `Env`, ~200 variables; "secret" values may be `PLACEHOLDER` so deploys succeed before keys exist |
| KV / Redis | `S/infra/kv.ts`: sessions `sess:<token>`, `susp:`, `deleted:`, `otp:<email>`, `otp-attempts:`, rate-limit counters, `look:paid:*`; in-memory fallback when `REDIS_URL` empty |
| Queue | `S/infra/queue.ts`: jobs inline / BullMQ / Cloud Tasks (`POST /internal/jobs/:name` verified by Google OIDC, `S/jobs/jobs.controller.ts` L44); job rows in `jobs` (schema L1124) |
| In-process timers | `moon/talks-purge.service.ts` (purge talks older than 88 days, every 6 h), `media/r2-move.service.ts` (Bunny -> R2 move; `R2_MIGRATE*`), `voice/line-voice.service.ts` + `voice/bati-voice.service.ts` + `compose/song-title-voice.service.ts` (OnModuleInit warm-ups/backfills) |
| DB | `S/db/schema.ts` (1,593 lines, 64 `pgTable`), `S/db/migrate.ts` (run on start when `MIGRATE_ON_START=true`, or `db:migrate`), read replica `DATABASE_READ_URL`, `apps/api/drizzle/0000_init.sql … 0079_trip_passes.sql` |
| Health | `GET /healthz`, `GET /readyz` (`S/health.controller.ts`) |
| Errors | `S/common/errors.ts` `apiError(status, CODE, message)` -> `{error:{code,message}}`; the web reads `error.code` (`NO_MANA`, `ACCOUNT_SUSPENDED`, `NOT_INVITED`, `NOT_YET` ...) - the core uses `{code, message}` (CORE-DESIGN §2: `{code, message}`), so error shapes differ and the adapter must map them |
| Cost log | `gen_costs` rows from `S/wallet/cost.service.ts` + `cost-scope.ts` (request-scoped tagging, `COST_RECORDING=true`) |

---

## 3. Module cards

Group A = identity and onboarding state; B = look and Bati; C = friends and talk; D = making and works; E = planets; F = money; G = ops. The story gets its own chapter (section 6) because it crosses A, B, C, D and F.

### A1. Login, sessions (`S/auth`)

| | |
|---|---|
| Purpose | Email one-time code login (6 digits, hashed in Redis, 10 min, 5 tries), 256-bit bearer session in Redis for 30 days, invite-only gate, payment providers' reviewer login |
| Endpoints | `POST /auth/request-code`, `/auth/verify`, `/auth/review-login`, `/auth/logout` (`S/auth/auth.controller.ts` L23-52); guard `S/auth/auth.guard.ts` L21-38 (checks session, `susp:` and `deleted:` flags, reviewer read-only) |
| Data | Redis only: `sess:<token>`, `otp:<email>`; reads `users`, `invites` |
| Callers | `components/onboarding/EntryScreen.tsx`, `app/earth/EarthView.tsx`, `app/review/page.tsx`, `app/reset/page.tsx` (via `http.ts` L57-66); every other call carries the bearer token (`W/lib/api/token.ts`, key `obolo.token`) |
| External | Redis (Upstash), email (Resend when `EMAIL_DRIVER=resend`, else `console`) |
| Cost | negligible |
| Tests | `S/auth/*.test.ts` (1 file) |
| Status | shipped; `EMAIL_DRIVER` default `console` and `AUTH_DEMO_SHOW_CODE` default false - real mail depends on production env (not visible in the repo) |
| Tangling | low in code (42-line guard), HIGH in meaning: every module trusts `req.userId` from this guard; the core trusts the same token through `GET /me` (`C/auth/bridge.ts`) |
| Recommendation | **REBUILD-IN-CORE** (email code + passkey + step-up + device list, CORE-DESIGN §14); keep old until S7 (the login moves with the story); S3 adds a core-side session registry and step-up on top of the bridge. Effort 5-7 days (+ passkeys after the final domain). An early cutover would need 2 exceptions in the old API (section 5.6) |

### A2. Accounts, profile, age, consent, deletion (`S/users`)

| | |
|---|---|
| Purpose | The member row and everything hung on it: profile, birth year, consent and guardian consent, journey (story) state, order/subscription mirror, atelier layout, DJ booth, voice fixes, account export and deletion, tester entrance |
| Endpoints | `GET/PATCH /me`, `/me/inviter`, `/me/consent`, `/me/atelier`, `/me/dj-booth`, `/me/mv-hands`, `/me/journey/*`, `/me/story/sys`, `/me/lap2/complete` (`S/users/users.controller.ts` L40-144); `GET /me/export`, `POST /me/delete` (`account.controller.ts` L27, L36); `/me/voice-fixes`, `/me/voice-fix/ai` (`voice-fix.controller.ts`); `/me/tester/*` x12 (`tester.controller.ts` L20-106) |
| Data | `users` (schema L40-167): ~70 columns incl. `birthdate`, `consent_*`, `guardian_consent_*`, `stripe_*`, `journey_day`, `journey_completed_at`, `rank`, `half_*`, `ordered_at`, `order_until`, `batis_json`, `onboarding_json` (untyped string map: story answers `dN.*`, `l2.*`, `look.*`, `sys.*`, `talk.me`, feature switches), `planet_figures`, voice model ids, `card_token` |
| Age | birth YEAR only (`mustHaveBirthYear`, `S/users/users.service.ts`; `SH/birthYear.ts`, `SH/access.ts`, `SH/pay.ts` monthly caps by school age); under-13 = no media consent; 13-15 guardian consent; under-18 guardian check before first payment (`pay_guardian_at`) |
| Deletion | `S/users/account.service.ts`: `DELETE_PLAN` L55-84 (26 tables), `scrubbedUser` L91, `deleteAccount` L217: cancels subscription, deletes rows in one transaction, empties the member row (money rows kept), deletes ElevenLabs voices and files (`media.removeAllOf`), sets `deleted:<id>` in Redis. **Works are hidden, not deleted** (contradicts the owner decision "delete user = delete works") |
| Callers | `components/onboarding/StoryDay.tsx`, `components/HomeGate.tsx`, `components/ConsentGate.tsx`, `components/settings/AccountData.tsx`, `components/TesterBar.tsx` (10 tester calls) |
| External | Stripe (cancel on delete), ElevenLabs (voice delete), R2/Bunny (files) |
| Tests | 10 files (journey eleven, journey wait/skip, tester, voice-fix, jump-fresh-look ...) |
| Status | shipped |
| Tangling | VERY HIGH: imports `look` (8), `billing` (4), `voice` (3), `wallet`, `media`, `dachi`, `half`; `users` is read/written by 20+ modules; it is the story's state machine (section 6) |
| Recommendation | Split: **REBUILD-IN-CORE** the identity part (id, display name, handle, birth year -> age band, consent, deletion registry per domain, export) - core `users` already holds id, handle, display name, age band (`CORE-DESIGN` §1); **KEEP-OLD-UNTIL-LATE** the journey/story columns and `onboarding_json`. Effort 6-8 days (core side), story columns move in S7 |

### A3. Invitations and gifts (`S/invites`, `S/admin/stand-in-inviter.controller.ts`)

| | |
|---|---|
| Purpose | Invite-only sign-up: an invitation (code, message, expiry `INVITE_TTL_DAYS`=14) turns an email into an account; the inviter's 88-mana "first gem" gift (story M-R355); admin issuance with `ADMIN_TOKEN`; a stand-in inviter for people with no inviter |
| Endpoints | `GET/POST /invites`, `GET /invites/:code`, `POST /invites/:code/accept`, `/invites/:code/cancel`, `/invites/gift/confirm`, `POST /admin/invites` (`S/invites/invites.controller.ts` L29-77); `POST /admin/stand-in-inviter` (L42) |
| Data | `invites` (L686); writes `users.invited_by_*`, `mana_ledger` reasons `invite_gift`, `starter_gem` |
| Callers | `app/earth/InviteCard.tsx` (4), `app/invite/[code]/InviteStory.tsx` (2); story day 1 |
| External | email (Resend), Stripe (`STRIPE_INVITE_PRICE_ID`) |
| Tests | 1 file |
| Status | shipped; **invite-only stays for the 300-person test** (DECISIONS #20) |
| Tangling | medium: touches `auth` (creates the user at verify), `billing`, `wallet`, `voice`, `media`; the invitation is the first story scene |
| Recommendation | **REBUILD-IN-CORE** the invitation list (a table `invites` + email) at S7 with login (until then new members come in through the old invitation); the story-day-1 "invite scene" stays in the story until S7. Effort 3 days |

### B1. Look, Bati figures, persona, chibi, planet figures (`S/look`, 37 files, 8,660 lines)

| | |
|---|---|
| Purpose | Painted look of the member: gacha candidates, steps, persona v7, chat poses, chibi/mini figures per planet (Saturn kororin, Mercury ships, Mars riders), Bati characters (up to 3 per member: egg, hatch, restyle, name, memory, role), puni picture, butterfly, sticker art, admin backfills |
| Endpoints | ~65: `POST /me/look/*` (`S/look/look.controller.ts` L39-378: candidates, refine, steps, gacha incl. stream, p7, base/back/fix/open, standee, chibi, restore), `/me/bati/*` (egg, hatch, pick, faces, restyle, switch, speech, half, new, memory, role, name), `/me/puni/*`, `/me/butterfly*`, `/me/sticker/art`, `/me/chat-poses`, `/me/chat-style*` (`chat-poses.controller.ts` L21-49), admin backfills (`chibi-backfill.controller.ts` L54-344, `repaint-r75.ts` L164) |
| Data | writes `users` (`look_json`, `puni_pic_url`, `chibi_pic_url`, `planet_figures`, `avatar_url`, `bati_*`, `batis_json`, `onboarding_json['look.*']`), `media_objects`; Redis `look:paid:*` counters |
| Callers | `components/look/LookGacha.tsx` (5), `LookSteps.tsx` (4), `components/bati/NewBatiSteps.tsx` (5), `components/onboarding/StoryDay.tsx` (10), `DemoDay.tsx`, `components/puni/PuniPicMaker.tsx`, `components/settings/ChatStyleSettings.tsx`, `lib/talk/useChatPoses.ts` |
| External | Runware (Seedream, FLUX, GPT-Image, Gemini), Gemini, Anthropic/Haiku (via Runware by default), ONNX models in-process (`onnxruntime-node`, `P7_SFACE_URL`, face check, `LOOK_SKIN_MODEL_URL`), R2/Bunny |
| Cost drivers | the largest AI spend per member: a look gacha pull ~ ¥25 (`lookGachaFirst`, absorbed), figures, chibi, retries (`cutRetry` absorbed); paid looks priced from the gem (`profileLook` in `SH/manaPrice.ts`) |
| Tests | 26 files (+ 37 `packages/ai` tests on prompts) |
| Status | shipped (persona v7 `PERSONA7=off` default, `BANK_VOICE=off`, `AC_PERSONA` lab); heavy lab history (`.github/workflows/look-*.yml`, `persona7-lab.yml`, `bati-ac-lab.yml`) |
| Tangling | VERY HIGH: imports `infra` 27, `db` 26, `media` 22, `wallet` 16 (charges mana inline), `users` 8; imported back by `users`, `buddy`, `voice`, `dachi`, `planets`, `head3d`, `half` |
| Recommendation | **KEEP-OLD-UNTIL-LATE** (S6) except the thin read model `head_assets` (the head record + tiers) which the core stores from S1. Move as a "Look" module: generators stay as black boxes behind the internal no-charge route (CORE-DESIGN §5a) so the core charges its own mana. Effort 15-25 days (largest single item after the story) |

### B2. Head 3D pipeline (`S/head3d`, spec `design/spec/user-head-pipeline.md`)

| | |
|---|---|
| Purpose | One 3D head per member from the confirmed look: painted views -> **Tripo** master (R) -> tiers R/M/S + cards via a deriver (`S/head3d/pipeline.ts`, `tripo.ts`, `deriver.ts`, `gates.ts`, `record.ts`, `HEAD3D_TRIPO_CALLS = 2`) |
| Endpoints | none of its own (a queue job after a confirmed look: `S/head3d/head3d.service.ts`); the web reads the record from `users.onboarding_json['look.head3d']` and `media_objects.kind='head3d'` |
| External | Tripo through Runware (`RunwareTripo`), Runware images, R2; `HEAD3D_TOOLS`, `HEAD3D_SCRIPT` |
| Cost | Tripo, 2 calls max per head; on testers only (`HEAD3D=testers`, default `off`) |
| Tests | 1 file; e2e workflow `head3d-e2e.yml` (15 fictional people) |
| Status | flag-off by default; skeleton proven in a lab workflow |
| Recommendation | **MOVE-TO-CORE**: the record is read from S1; the pipeline moves with Look at S6 (keep the pipeline code as a worker the core triggers); the core already has `head_assets` + `GET /v1/users/:id/head`. Effort 4-6 days |

### B3. Bati brain, chat, quota (`S/buddy`, `packages/ai`)

| | |
|---|---|
| Purpose | Bati = the companion: chat with memory (summary every N messages), act selection ("assist": which tool to open), picture on request, compass (spell suggestions), story-mode talk, Bluena search; quotas per day |
| Endpoints | `POST /buddy/assist`, `/buddy/chat`, `/buddy/chat/stream`, `/buddy/picture`, `/buddy/compass`, `/buddy/story` (NOT the onboarding story: it is the Uranus 「書く」 short-story tool, `S/buddy/story.service.ts`), `/buddy/bluena-query`; `GET/PATCH /buddy/profile`, `GET /buddy/messages`, `/buddy/quota`; `DELETE /buddy/memory` (`S/buddy/buddy.controller.ts` L31-122, `bluena-search.controller.ts` L36) |
| Data | `buddy_profiles` (L367: name, persona, memory summary), `buddy_messages` (L379: the free chat log); `users.bati_*` |
| Brain | `BATI_BRAIN` = `haiku-runware` (default: Claude Haiku 5.5 through Runware) / `claude-direct` (Anthropic key) / `gemini`; `createBuddyLlm` in `packages/ai/src/providers.ts` L477; `BatiBrainProvider` L111; fallbacks `FallbackProvider` L348; moderation `packages/ai/src/moderation.ts` |
| Daily caps | `BUDDY_FREE_DAILY` 30, `BATI_DAILY_CAP_MEMBER` 300, `DACHI_DAILY_CAP_FREE` 200, `BUDDY_SEARCH_DAILY`, `BUDDY_DRAW_DAILY`; overage in mana only when `BUDDY_OVERAGE_ENABLED` (default false); "rest" lines (`batiRestLine`) when a cap is reached; quota day boundary `QUOTA_TIMEZONE` (`SH`) - this is the "daily" chat limit |
| Callers | `components/atelier/AtelierChat.tsx` (3), `makers.ts`, `components/onboarding/BatiChat.tsx` (the Bati talk inside the story days), `components/bluena/BluenaCarousel.tsx` |
| External | Runware (Haiku, Gemini), Anthropic (direct, optional), Gemini API, OpenAI (optional) |
| Cost | per-message LLM cost small (`usage` accruals taken a whole mana at a time; `dachi` absorbed); the biggest risk is a chatty free member - the caps exist |
| Tests | 7 files + `packages/ai` buddy tests |
| Status | shipped |
| Tangling | high: imports `wallet`, `look` (memory, persona), `users`, `planets`, `media`; the story's Bati talk (`components/onboarding/BatiChat.tsx`) calls the same `/buddy/chat` |
| Recommendation | **KEEP-OLD-UNTIL-LATE** (S6) as a Bati module; core gets only a thin adapter earlier (M2 `threads/bati` chat in core already stores Bati threads; the model call goes to the old `/buddy/chat` or directly to the provider). Effort 8-12 days |

### B4. Moon rooms, talks, spells, works (`S/moon`)

| | |
|---|---|
| Purpose | The Moon as it exists today: `moon_works` (private works with versions), magic rooms + 88-day talk log, spell book, spells/lyrics/incant/compass, homecomings |
| Endpoints | `GET/POST/DELETE /moon/works*`, `/moon/homecomings*` (`moon-works.controller.ts` L18-58), `GET/PUT/DELETE /moon/rooms*`, `/moon/talks*` (`rooms.controller.ts` L29-74), `POST /admin/bati-talks/purge` (L94), `POST /moon/spell`, `/lyrics`, `/art-title`, `/incant` (`spell.controller.ts`), `/moon/compass`, `/moon/spellbook*` (`spell-tools.controller.ts`) |
| Data | `moon_works` L1269, `work_homecomings` L1395, `spell_book` L1371, `bati_rooms` L1544, `bati_talk_messages` L1577 (88-day purge, `talks-purge.service.ts`) |
| Callers | `components/atelier/AtelierChat.tsx`, `makers.ts`, `talkSync.ts`, `lib/onboarding/storyFirst.ts` |
| External | Gemini/Haiku (spell words), image models for art titles |
| Tests | 8 files |
| Status | shipped; the core replaces `moon_works` with `works` + `work_versions` |
| Recommendation | `moon_works`/homecomings: **REBUILD-IN-CORE** (done in M2: `C/works`, `C/routes/works-create.ts`); spells/lyrics/incant/compass services: **MOVE-TO-CORE (reuse prompts)** - they are small and stateless besides `spell_book`; rooms/talks: **KEEP-OLD-UNTIL-LATE** (they hold the Bati talk text, belongs to S6). Effort 5-7 days |

### B5. Voice and line voices (`S/voice`, Fish Audio, ElevenLabs)

| | |
|---|---|
| Purpose | Member voice models (Fish clone from the day-2 recording, ElevenLabs seed voice), Bati's fixed voices, TTS for chat and ダチ messages, speech-to-text (`transcribe`, `dictate`), **story line voices** (`line_voices` cache of pre-made lines with the member's name) |
| Endpoints | `GET /voice/status`, `POST /voice/register|seed|seed/clone|bati|transcribe|dictate|speak|lines|lines/now|bati-says`, `DELETE /voice/bati` (`S/voice/voice.controller.ts` L27-131); admin `POST /admin/voice-models-remake` |
| Data | `line_voices` L1160, `users.voice_*` columns, `media_objects` (voice kind) |
| Callers | `components/onboarding/StoryPlayer.tsx` (2), `EggVoiceStep.tsx`, `app/voice/page.tsx`, `components/saturn/SaturnLesson.tsx`, `components/story/VoiceSeed.tsx`, `lib/voicebank/bank2.ts` |
| External | Fish Audio (`FISH_API_KEY`, models via `FISH_*`), ElevenLabs (`ELEVENLABS_API_KEY`), Runware Gemini TTS, a Python Seed-VC tuner (`VOICE_TUNE_PYTHON`) inside the container |
| Cost | Fish by MB, ElevenLabs per call, TTS per character; per-member story lines are the largest part |
| Tests | 11 files |
| Status | shipped; `BANK_VOICE=off` default |
| Tangling | high: `look`, `users`, `wallet`, `media`, `admin`; the story depends on `lines`/`lines/now` |
| Recommendation | **KEEP-OLD-UNTIL-LATE** (S7 with the story; S6 for the general TTS used by Bati). Effort 6-8 days. The ~3,000 pre-made story voice files are static assets in `W/public/story/voices/lines` and move with the web, not the API |

### C1. Friends (ダチ), cards, groups, voice messages (`S/dachi`)

| | |
|---|---|
| Purpose | Mutual-follow friends, requests and the card/QR (`/dachi/<token>`), threads and messages (text, voice, kept works), reactions, group chat (`dachi_groups`), voice-message cleaning ("cute voice"), delivery of kept works to friends |
| Endpoints | ~45 under `/dachi` (`S/dachi/dachi.controller.ts` L46-372): list, inviter, threads, history, messages, kept, reactions, groups (+members, mute, read), voice (+live, version, cute, preview, tune), deliver, oshi, card (+renew, asks yes/no/block, token, token/ask); admin `POST /admin/voice-takes-cleanup` |
| Data | `follows` L623, `dachi_requests` L956, `dachi_messages` L1179, `dachi_groups` L1210, `dachi_group_members` L1225, `deliveries` L641, `users.card_token` |
| Callers | `components/dachi/GroupSheets.tsx`, `CardScan.tsx`, `OboloCardPanel.tsx`, `DachiThread.tsx`, `lib/dachi/*` |
| External | Fish/ElevenLabs (voice), push (VAPID) |
| Cost | voice mixing ~¥0.03-0.07 per message (`voiceMix`, taken in mana); text free |
| Tests | 8 files |
| Status | shipped (DMs keep going; `COMMS_MEMBERS_ONLY=true`) |
| Tangling | high: `voice` 8, `wallet` 6, `media`, `push`, `look`, `planets`, `comms`; the friend graph (`follows`) is read by the plaza visibility rules |
| Recommendation | **REBUILD-IN-CORE**: the core already has friends/chat (`C/chat/*`: 1-1, group, Bati threads, blocks, reports, read, mute; migrations `0001_friends_only.sql`, `0002_chat.sql`). Old ダチ stays for the story (KIMORIN is "always a ダチ", the inviter thread) until S7. A one-way mirror of mutual follows into core `friendships` is needed at S1 (M1 seeds them). Effort 5-8 days for the mirror + the voice-message feature port |

### C2. "Earth comms": DMs, calls (`S/comms`), push (`S/push`)

| | |
|---|---|
| Purpose | Earth comms: peer DMs (`dm_messages`), contacts, follow/block/report, Firebase custom token and Agora call tokens; web push subscriptions |
| Endpoints | `GET /comms/status|find|blocked|contacts|messages/:peer`, `POST /comms/follow/:id|block/:id|report|messages/:peer|messages/:peer/read|firebase-token` (`S/comms/comms.controller.ts` L19-76); `GET /push/key`, `POST /push/subscribe|unsubscribe` (`push.controller.ts`) |
| Data | `dm_messages` L908, `call_sessions` L929, `user_blocks` L974, `user_reports` L989, `push_subscriptions` L1069 |
| Callers | `components/earth/Comms.tsx` (9), `components/dachi/*`, `lib/push.ts` |
| External | Firebase (Admin SDK + web config), Agora (`AGORA_APP_ID`, `AGORA_APP_CERTIFICATE`), web-push (VAPID keys) |
| Tests | 0 |
| Status | shipped ("Earth" screen) but not part of the Moon work; Agora/Firebase need real keys |
| Recommendation | `comms` DMs: **DROP** after the core chat is live (core chat replaces 1-1); calls (Agora): **KEEP-OLD-UNTIL-LATE**, decide later whether calls are wanted; push: **MOVE-TO-CORE** (generic, 123 lines; core needs push for chat). Effort 2-3 days (push) |

### D1. Media, files, R2 (`S/media`, `packages/media`)

| | |
|---|---|
| Purpose | One row per file (`media_objects`), upload endpoints for photo/video/show/voice and a multipart "files" store, cut-outs (background removal: `cutout.ts`, `matte.ts`, `keying.ts`, `skin.ts`), key layout `<kind>/<shard>/<userId>/<uuid>.<ext>`, backends Bunny (legacy), R2 (`move_state`), Postgres bytea (dev); background Bunny -> R2 mover |
| Endpoints | `POST /media/photo|video|show|voice`, `GET /media/:id` (`media.controller.ts` L49-99); `/media/files` CRUD + multipart (`files.controller.ts` L47-85); admin `/admin/media/r2*` (`media-r2.controller.ts`) |
| Data | `media_objects` L402 (+ migrations 0047 media meta, 0054 R2) |
| Callers | `lib/clip/useClip.ts`, `components/atelier/makers.ts`, `AtelierChat.tsx`, `components/jupiter/PatapataWorld.tsx` |
| External | Cloudflare R2 (`R2_*`), Bunny Storage/CDN (`BUNNY_*`), `sharp`, ffmpeg transcode (`transcode.ts`) |
| Cost | storage + egress; R2 has no egress fee; the fee model (storage in mana) is DECISIONS #7 |
| Tests | 8 files |
| Status | shipped; Bunny->R2 move in progress |
| Tangling | 16 modules import it (it is the file layer for everything) |
| Recommendation | **MOVE-TO-CORE** the R2 backend + key layout + preset validation (done in `C/media`: "no server conversion" decision #6). The old `media_objects` rows are NOT migrated (no real users); the cut-out code (`cutout/matte/keying`) stays with `look` (B1) until S6. Effort 2-3 days (R2 adapter for core) |

### D2. Making endpoints (generation) and their prices

| Kind | Old endpoints | Provider | Mana price source | Callers | Status | Recommendation |
|---|---|---|---|---|---|---|
| Image/art ("アート魔法") | `POST /me/half/art` (`S/half/half-make.controller.ts` L29), `/buddy/picture` (`buddy.controller.ts` L94), Moon spells (`/moon/spell`), `Api.moonArt` via `makers.ts` | Runware (FLUX klein/Seedream/GPT-Image 2.5 "Sunburst"), Gemini image | `MAKE_COST` in `SH/manaPrice.ts` L773 (`manaPrices()` L758) | `components/atelier/makers.ts`, `AtelierChat.tsx` | shipped | **MOVE-TO-CORE (reuse prompts)** behind the no-charge route, S1-S2 (Jupiter) |
| Song ("ソング魔法") | `POST /compose/song|instrumental|sing|chat|design`, `/compose/songs/:id/*` (edit, tweak, voice, feat-kimorin, save) (`S/compose/compose.controller.ts` L39-200) | Runware music (default) or own GPU (`MUSIC_PROVIDER=runware|gpu`, `MUSIC_URL`), Fish/ElevenLabs/Seed-VC voice | `MAKE_COST.song*`, `SONG_VOICE_*` in `SH/songVoice.ts` | `components/mercury/ComposeChat.tsx`, `makers.ts`, `lib/onboarding/lessonApi.ts` | shipped | **MOVE-TO-CORE** (Mercury), S1-S2 |
| Voice | `POST /voice/speak`, `/me/half/voice`, `/me/half/seed` | Fish, ElevenLabs | `cuteVoice` etc. | see B5 | shipped | S6-S7 |
| Video / MV | `POST /mars/mv` + `/:id/render|story|cuts|move|pictures|edit|redraw|lyrics` (`S/mv/mv.controller.ts` L39-216); `/me/half/movie*` | Runware (cut pictures FLUX klein; Seedance 1.0 Pro Fast `bytedance:2@2` for ONE animated cut), Novita (legacy), Claude/Gemini planner, ONNX depth/parallax in-process | `MAKE_COST.mvCuts`, `mvPictures`, `HALF_MANA.animate` 10 | `components/mars/*`, `components/half/HalfMake.tsx` | shipped; Mars parked | **KEEP-OLD-UNTIL-LATE** (S5, Mars resumes) |
| Book / novel | `POST /moon/novel/chapter`, `/moon/books*`, `/me/half/book*` (`S/craft/craft.controller.ts` L36-55) | Claude/Gemini (`NOVEL_MODEL`) | `MAKE_COST.novel` | `AtelierChat.tsx` | shipped; Pluto parked | S5 |
| Game | `POST /moon/game`, `/moon/games*`, `/me/half/game` | `GAME_MODEL*` | `gameTrial` etc. | `HalfGameCraft.tsx` | shipped; Neptune parked | S5 |
| Goods / 3D (Uranus) | `POST /moon/goods`, `/me/half/craft`, `/me/atelier` | image models | `MAKE_COST.goods` | `components/uranus/Atelier.tsx` | shipped; Uranus parked, "Uranus is 3D data" (DECISIONS-LATEST §1) | S5, rebuild |
| Radio | `POST /venus/shows|lives*` (`S/radio/radio.controller.ts` L55-116) | TTS, songs | - | `components/venus/radio/Booth.tsx` | shipped; Venus parked | S5 |
| Jobs | `GET /jobs`, `GET /jobs/:id`, `POST /jobs/demo` | - | - | `makers.ts`, `AtelierChat.tsx` | shipped | **MOVE-TO-CORE** (core `/v1/making` already models job+charge) |

Pricing rule (old): cost (fee 3.6% + 8% margin, monthly FX `fx_rates`, `MANA_MARGIN`, `FX_USD_JPY`, `GPU_SECOND_JPY`, `CPU_SECOND_JPY`) -> mana in tenths; `GET /mana/prices` (`S/wallet/mana-prices.controller.ts` L13) serves the table to the web (`W/lib/manaPrices.ts`). The core uses the same idea (cost x 1.08, tenths) with its own table (`C/money/modelCosts.ts`, `formulas.ts`) - DECISIONS #7-8.

### D3. Works per planet (Jupiter, Mercury kept; others parked) (`S/jupiter`, `S/planets`, `S/saturn`, `S/radio`, `S/mars`, `S/craft`)

| Module | Endpoints (examples with lines) | Tables | Callers | Status | Recommendation |
|---|---|---|---|---|---|
| `jupiter` (472 lines) | `GET /jupiter/sky|roots|users`, `POST /jupiter/roots|posts|posts/:id/star|replies`, branches (`jupiter.controller.ts` L20-107) | `jupiter_roots` 529, `jupiter_posts` 550, `jupiter_replies` 576 | `components/jupiter/PatapataWorld.tsx` (10) | shipped, kept planet | **REBUILD-IN-CORE** (plaza + works, M1/M2); old posts not migrated; old endpoint read-only after S1 |
| `planets` posts (Mercury songs, Mars videos) | `GET /planets/:planet/sky|profiles/:id`, `POST /planets/:planet/posts|replies|star` (`planet-posts.controller.ts` L27-69); songs service `planet-songs.service.ts` | `planet_posts` 470, `planet_replies` 494 | `components/mercury/MercuryWorld.tsx`, `mars/MarsWorld.tsx`, `planets/RepliesSheet.tsx` | shipped | **REBUILD-IN-CORE** (Mercury M1/M2), Mars at S6 |
| `planets` homes/trips/continents | `/planet-home/:planet` (`GET`, `/trip`, `/person/:id`, `POST /visit`, `PUT /order`), `/oshi`, `/changeables`, `/planet-continents/:planet*`, `/planet-works/*` (save, safety), `/admin/planet-works-backfill` | `planet_homes` 1412, `planet_work_meta` 1435, `continents` 1499, `continent_seen` 1521, `trip_passes` 1017, `cast_choices` 813 | `lib/planetHome/usePlanetHome.ts`, `lib/planetTemplate/sky.ts`, `components/planetTemplate/LivePlanetHome.tsx`, `components/player/trip/PlanetTrip.tsx` | shipped | **REBUILD-IN-CORE**: plazas (`plazas` table), flying (derived from `posted_at`), one `works` table; continents/trips FREEZE until the owner explains (see INVENTORY B4) |
| `saturn` | `/saturn/posts*`, `/saturn/users/:id*`, `/saturn/plazas*` (`saturn.controller.ts` L23-144) | `saturn_posts` 429, `saturn_plazas` 593 (a CHAT ROOM, not a plaza), `saturn_plaza_members` 608 | `components/saturn/KororinWorld.tsx`, `PlazaMap.tsx`, `SaturnLesson.tsx` (story day 3) | parked; story day 3 uses it | KEEP-OLD-UNTIL-LATE; rebuild at S5 |
| `radio` (Venus) | see D2 | `radio_*` 827-883, `bluena_saves` 762 | `components/venus/radio/*` | parked | S5 |
| `mars` backstage | `GET/POST/DELETE /mars/backstage` | `mars_backstage` 511 | `components/mars/Backstage.tsx` | parked, **dead?** | DROP candidate |
| `finds` (marks) | `GET/POST /finds/marks`, `PUT /finds/mark-names`, `GET /finds/works|talks` | `item_marks` 1249 | `lib/finds/marks.ts` | shipped | **REBUILD-IN-CORE** as private marks on collects (M3) |
| Bluena (keeps) | `GET /bluena/kept`, `POST /bluena/keep/:postId` (`radio.controller.ts` L130-135), `/storage*` | `bluena_saves` 762, `storage_plans` 313 | `components/bluena/BluenaView.tsx` | shipped | **REBUILD-IN-CORE** (M3 collects, folders; storage fee already in core `C/money/storage.ts`) |
| `links` | `POST /links/unfurl` | - | `components/relic/PortalRelic.tsx` | shipped | **MOVE-TO-CORE** (stateless, guarded; 1 day) |

Tests: planets 12, craft 4, moon 8; jupiter/saturn/radio/mars 0.

### E1. Work safety, blocks, reports, hides (`S/planets/work-safety*`, `S/comms`, `S/admin/reports.controller.ts`)

| | |
|---|---|
| Purpose | Per-work hide and report; person hides; block; admin report review and **suspend a user** (`POST /admin/users/:id/suspend`, `reports.controller.ts` L123) |
| Endpoints | `POST /planet-works/:kind/:id/hide|report` (`work-safety.controller.ts` L25-31), `/comms/block|report`, `GET /admin/reports`, `POST /admin/reports/:id`, `POST /admin/users/:id/suspend` (L37-123); web `app/admin/reports/page.tsx` |
| Data | `work_hides` 1036, `person_hides` 1054, `user_blocks` 974, `user_reports` 989, `users.suspended_at` |
| Tests | work-safety 1 file; admin 0 |
| Recommendation | **MOVE-TO-CORE** the review tool idea: core has blocks + reports for chat; add work reports + an admin page in core at S3 before opening to 300 people. Old suspend keeps working through the bridge (`ACCOUNT_SUSPENDED`). Effort 3-4 days |

### F1. Wallet, mana, price book, cost (`S/wallet`, `packages/ledger`, `SH/manaPrice.ts`)

| | |
|---|---|
| Purpose | Mana wallet with hash-chained ledger (`mana-chain.ts`), spending and refunds, price book (cost + fee + margin, FX per month), small "usage" accruals taken a whole mana at a time, storage plans, access rules (free vs member), tester tools, operator reports (outstanding, margins, breakdown) |
| Endpoints | `GET /wallet` (`wallet.controller.ts` L17), `GET /mana/prices`, admin `GET /admin/mana/outstanding|margins|breakdown|fx`, `POST /admin/mana/check|refine`, `PUT /admin/mana/fx` (`mana-admin.controller.ts` L48-141) |
| Data | `wallets` 169, `mana_ledger` 186 (tenths since migration 0052), `gen_costs` 267, `usage_accruals` 291, `storage_plans` 313, `fx_rates` 328, `make_cost_estimates` 339, `earnings_ledger` 348 |
| Callers | `components/ManaChip.tsx`, `AtelierChat.tsx`, `StoryPlayer.tsx`, `lib/manaPrices.ts`, `StoryDay.tsx` |
| Rules package | `packages/ledger/src/index.ts` (188 lines, pure: `MANA_REASONS`, `assertFlowAllowed`, `splitRevenue`, `buddyQuotaDecision`, idempotency keys) - mana never leaves to JPY or another user |
| Tests | 4 + ledger 1 + shared price tests |
| Status | shipped, live money logic with real Stripe keys possible (test/live not visible in the repo) |
| Tangling | 17 modules import `wallet` (`look` 16, `craft`, `compose`, `dachi`, `billing`, `half`, `invites`, `storage`, `voice`...): **mana is spent inline inside every generator** - this is the main reason the generators cannot simply be called from the core |
| Recommendation | **REBUILD-IN-CORE** (done in `C/money/*`: one ledger, tenths, test/real separation, DECISIONS #8); old wallet stays alive only for the story and old generators until their module moves; `packages/ledger` rules and `SH/manaPrice.ts` formulas **MOVE-TO-CORE** (reuse). Key tangle fix: the internal no-charge route (3-5 days, in M2). Old mana balances are NOT migrated |

### F2. Payments (`S/billing`): Stripe and KOMOJU

| | |
|---|---|
| Purpose | The Order pass (¥88 a month; prepaid passes), Mana Gems (88/888/8888 yen = same mana), one-time payments with more methods, customer portal, guardian check for under 18, order notices, webhooks |
| Endpoints | `/me/order/checkout|confirm`, `/me/order`, `/billing/portal`, `/billing/gems/:id/checkout`, `/billing/gems/confirm`, `/billing/webhook` (Stripe) (`billing.controller.ts` L19-69); `/billing/providers|options`, `/billing/passes/:id/checkout`, `/billing/payments/confirm|:id`, `/billing/komoju/checkout`, `/billing/guardian`, `/billing/order-notice/told`, `/billing/webhook/komoju` (`pay.controller.ts` L28-94) |
| Data | `payments` 223 (provider stripe/komoju/demo), `users.stripe_*`, `order_until`, `pay_guardian_at`, `subscription_status` |
| Callers | `components/pay/OrderPassPay.tsx`, `ManaGemSheet.tsx`, `OrderSoonNotice.tsx`, `EclipseGuide.tsx`, `app/settings/order-*`, pages `/pay/return`, `/tokushoho` |
| External | Stripe (`STRIPE_*`), KOMOJU (`KOMOJU_*`) |
| Cost | Stripe/KOMOJU fees (3.6% assumed in the price rule: `STRIPE_FEE_RATE`) |
| Tests | 2 (one needs Postgres) |
| Status | shipped; test vs live mode unknown from the repo |
| Tangling | medium: `users`, `wallet`, `auth`, `push`; story day 9-11 is the "Eclipse" payment scene |
| Recommendation | **MOVE-TO-CORE (reuse code)** at S2 in test mode, S4 live: port `komoju.service.ts`, `methods.ts`, webhook verification; rebuild the subscription logic on the core ledger (`C/money/renewal.ts` exists). Until S4 the old Stripe keeps the story's Eclipse payment. Effort 10-14 days (M4) |

### F3. 8-yen market "pouch" (`S/pouch`)

Flag-off (`POUCH=off`), never used with real money; `POST /pouch/buy`, `PUT /pouch/price`, `GET /pouch/owned|sales`, test charge and test guardian (`pouch.controller.ts` L29-82); tables `pouch_state` 1484, `work_purchases` 1466; fee conflict `POUCH_FEE_BPS` 0 vs ledger 800 bps (see INVENTORY C5). **REBUILD-IN-CORE** (M4: earnings account, purchase transaction keyed by `work_id`, fee 8% incl. card fee - DECISIONS #12). Old code is reference only; **DROP** after M4. Effort inside M4.

### G1. Admin, review and operator tools (`S/admin`, `S/users/tester*`, `S/diag`, web `/review`, `/kakunin-*`, `/lab/*`)

| Tool | Where | What | Recommendation |
|---|---|---|---|
| Report review, suspend | `S/admin/reports.controller.ts` + `W/app/admin/reports/page.tsx` | queue of reports, suspend a user | MOVE-TO-CORE (E1) |
| Admin token routes | `ADMIN_TOKEN`: `POST /admin/invites`, `/admin/stand-in-inviter`, `/admin/mana/*`, `/admin/media/r2*`, `/admin/planets-readiness`, many `*-backfill` (look/chibi/mercury/mars), `voice-models-remake`, `title-voice-backfill`, `voice-takes-cleanup`, `bati-talks/purge` | one-off operator jobs run from GitHub Actions (Cloud Run job with the API's own service account, so the admin token stays in Google Cloud) | KEEP-OLD-UNTIL-LATE; core gets its own admin token and a small set (reconcile, ledger verify, payouts) |
| Tester entrance | `S/users/tester*.ts`, `TESTER_EMAILS`, `TESTER_ACCOUNT_IDS`, `W/components/TesterBar.tsx` | unlock all, jump a story day, skip waits, reset | KEEP-OLD-UNTIL-LATE (they are story tools); core uses `users.kind='test'` |
| Reviewer login | `POST /auth/review-login`, `REVIEW_LOGIN_PASSWORD`, `S/auth/reviewer.ts`, web `/review` | the payment providers' reviewers: a fixed read-only account | KEEP until S4 (needed for the live-payment review); then replicate in core |
| Story review pages | `W/app/kakunin-5798f28713/story`, `/story-assets`, `/review` (demo mode `isDemoMode`, `?real=1`) | play the story without a server (the `DemoApi`) or with it | KEEP (part of the story) |
| Mic diagnostics | `POST /diag/mic`, `GET /admin/diag/mic` (`S/diag/mic-diag.controller.ts`) | browser mic problems | DROP at S8 |

### G2. Cron, workflows, jobs, GPU music, logging and staging

| Item | Facts | Recommendation |
|---|---|---|
| Deploy API | `.github/workflows/deploy-api.yml`: Cloud Run `obolo-api`, on push to the working branch for paths `apps/api/**`, `packages/**`, **gated**: only a commit whose message starts `Release R` and contains `[release]` (made by `scripts/release.sh`), or manual, or `RELEASE_GATE=off` (L46-48). Releases R1..R133 listed in `RELEASE.md` | KEEP; this is the freeze lever (S0): the gate already means nothing deploys unless someone releases |
| Staging | `deploy-api-staging.yml` only when repo variable `STAGING_ENABLED=true` (L19), spec `design/launch/staging.md`; staging takes every push (no release gate) | decide in S0 whether staging is switched on for the old API (probably not: frozen) |
| Deploy core | `.github/workflows/deploy-core.yml`: manual + tag `core-test-v*` only, never on a branch push; needs `CORE_DEPLOY_ENABLED=true`; a test (`C/../test/workflows.test.ts`) fails if it ever deploys on push | KEEP; add a real (non-test) service at M5 |
| Scheduled work | ONLY `.github/workflows/mana-fx.yml` has a cron (`17 1 * * *`, daily margin report; GitHub fires crons only from the default branch, so on this working branch it is effectively manual). The 88-day talk purge runs INSIDE the API (`moon/talks-purge.service.ts`, every 6 h); `bati-talks-purge.yml` is manual. Cloud Tasks for queued jobs | MOVE: core has a nightly ledger check function with nothing scheduling it (`C/money/check.ts`, M2 notes) - needs Cloud Scheduler at M4 |
| Music GPU | `gpu/music/` (6 files: `app.py`, `render.py`, `svc_worker.py`, Dockerfile), Cloud Run with an NVIDIA L4, `deploy-music.yml` (release-gated as the API); used only if `MUSIC_PROVIDER=gpu` (default `runware`) | KEEP, separate service; core calls it by URL (`MUSIC_URL`, `MUSIC_TOKEN`) when wanted. Cost is zero when scaled to 0 and not selected |
| Lab/art workflows | ~60 of the 94 workflows are art/experiment runners (`*-lab.yml`, `story-*.yml`, `runware-*-test.yml`, `ui-art.yml`, `look-*`, `mv-*`, `cast-songs*.yml`, `voicebank*.yml`) with queue JSONs under `design/**` (`design/*-queue.json`); they cost money only when run | FREEZE; do not delete; never run from the core |
| CI | `ci.yml` (Postgres 16, build packages, tests), `smoke.yml`, `core-ci.yml` (paths `apps/core`, `packages/core-types`) | KEEP; add "api frozen" check (S0) |
| Logs | Cloud Run logs; the "cloud-logs" workflow (`.github/workflows/cloud-logs.yml`) prints Cloud Logging filters from `scripts/cloud-logs/query.txt` (runs when that file changes on a `claude/**` branch, or by hand): service `obolo-api`, `severity>=WARNING` and `httpRequest.status>=500` over `FRESHNESS=1d`; cost log in `gen_costs`; operator reports `GET /admin/mana/*` | KEEP for the old; core has structured logs + events table (`C/obs`, `ops/ALERTS.md`) |
| Release flags | `RELEASE_GATE` (variable; `off` = deploy every push), `STAGING_ENABLED` (variable) | KEEP unchanged during the freeze; document in the freeze rule (section 5.6) |

### H. Third-party services, in one table

| Service | Used by | Env names (never values) | Cost shape |
|---|---|---|---|
| Runware (images, music, LLM relay incl. Haiku and Gemini, TTS, Tripo, Seedance video) | look, mv, compose, buddy, half, head3d | `RUNWARE_API_KEY`, `LOOK_RUNWARE_KEY`, `MUSIC_RUNWARE_KEY`, `MV_RUNWARE_KEY`, `RUNWARE_*_MODEL` | per call; the main AI bill |
| Google Gemini (direct) | look, buddy fallback | `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_IMAGE_MODEL` | per token / image |
| Anthropic (direct, optional) | buddy, spells, novel | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `BATI_BRAIN` | per token |
| OpenAI (optional) | LLM fallback | `OPENAI_API_KEY`, `OPENAI_MODEL` | per token |
| Fish Audio | voice, songs, dachi voice | `FISH_API_KEY`, `FISH_MODEL`, `FISH_*_VOICE_ID` | per MB |
| ElevenLabs | voice seed, KIMORIN voice | `ELEVENLABS_API_KEY`, `KORORIN_ELEVEN_*` | per character |
| Tripo | head3d (through Runware) | (Runware key) | 2 calls per head |
| Novita | MV legacy painter | `NOVITA_API_KEY`, `NOVITA_*` | per image |
| Stripe | billing | `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID`, `STRIPE_INVITE_PRICE_ID` | ~3.6% |
| KOMOJU | billing | `KOMOJU_SECRET_KEY`, `KOMOJU_PUBLISHABLE_KEY`, `KOMOJU_WEBHOOK_SECRET`, `KOMOJU_API_BASE` | per payment |
| Cloudflare R2 / Bunny | media | `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BASE`, `R2_ENDPOINT`, `BUNNY_*` | storage; R2 no egress fee |
| Resend (email) | auth, invites, billing notices | `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_DRIVER` | per mail |
| Upstash Redis | auth, rate limits, queue (bullmq) | `REDIS_URL` | per command |
| Google Cloud (Run, SQL, Tasks, Secret Manager, Logging) | everything | `DATABASE_URL`, `DATABASE_READ_URL`, `CLOUD_TASKS_QUEUE`, `JOBS_TARGET_URL`, `JOBS_INVOKER_SA` | Cloud Run + Cloud SQL = the fixed monthly cost |
| Firebase | comms | `FIREBASE_*` | small |
| Agora | calls | `AGORA_APP_ID`, `AGORA_APP_CERTIFICATE` | per minute |
| Web push (VAPID) | push | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | none |
| Vercel | web | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_CORE_URL` | web hosting |
| Own music GPU (Cloud Run L4) | compose | `MUSIC_URL`, `MUSIC_TOKEN`, `MUSIC_PROVIDER` | zero if scaled to 0 |

Other variable names worth knowing (flags): `RELEASE_GATE`, `STAGING_ENABLED` (workflow variables), `POUCH` (off), `HEAD3D` (off|testers), `PERSONA7`, `BANK_VOICE`, `HALF_OPEN` (on), `PLANET_HOMES*`, `COMMS_MEMBERS_ONLY` (true), `QUEUE_DRIVER`, `MIGRATE_ON_START`, `COST_RECORDING`, `BUDDY_OVERAGE_ENABLED`, `TESTER_EMAILS`, `TESTER_ACCOUNT_IDS`, `REVIEW_LOGIN_PASSWORD`, `ADMIN_TOKEN`, `AUTH_DEMO_SHOW_CODE` (must be false in production).

### I. Shared packages

| Package | Contents | Used by | Recommendation |
|---|---|---|---|
| `packages/shared` (119 files, 28.6k lines) | DTO zod schemas, journey/story constants (`journey.ts`, `halfMoon.ts`, `lap2.ts`, `storyFirst.ts`, `inviteGift.ts`), mana price formulas (`manaPrice.ts`), age/pay rules, planet constants (`flying.ts`, `planets*.ts`, `moonWorks.ts`, `planetHome.ts`, `pouch.ts`), look/bati constants | API 248 imports; web | KEEP; the core deliberately does NOT import it (`packages/core-types`); copy only what is wanted (price formulas, 88h constants) |
| `packages/ai` (44 files) | LLM providers, prompts (bati, spell, lyrics, compass, mvPose, chatPose, mercuryShip, marsRider, acPersona, halfMake, songTweak, story), image/song/sing wrappers, moderation | API 87 imports | MOVE-TO-CORE when the first generator moves (S1-S2): import it as a package, do not copy |
| `packages/ledger` | pure mana/earnings rules | API 10, core idea | MOVE-TO-CORE (reuse) |
| `packages/media` | storage backends (Bunny, R2, Postgres bytea) | API 6 | MOVE-TO-CORE (R2 part) |
| `packages/core-types` | core DTOs, planets table, flying, fee, money | core + web adapter | the future shared contract |

---

## 4. Dependency map (who needs whom)

Measured from the imports of non-test files in `apps/api/src` (module -> modules it imports; the number is how many files do it). Platform modules everyone imports (`db`, `common`, `infra`, `auth`) are left out of the table.

| Module | Imports (besides db/common/infra/auth) | Imported by |
|---|---|---|
| `look` | media 22, **wallet 16**, users 8, voice 2, half 2, admin 2, head3d 1 | users, buddy, voice, dachi, planets, head3d, half, infra |
| `users` | **look 8**, billing 4, voice 3, wallet 2, media 1, dachi 1, half 1 | look, billing, auth, comms, head3d, invites, pouch, storage, wallet, half, voice, radio, planets |
| `wallet` | users 2, storage 1, billing 1, admin 1 | 17 modules (look 16, craft, compose, dachi, billing, half, invites, storage, voice, buddy, jobs, mv, users, pouch) |
| `billing` | wallet 4, users 4, push 1 | users, wallet, pouch, invites |
| `compose` | media 7, wallet 6, voice 4, jobs 3, planets 2, moon 1 | planets, jobs, half, mv |
| `craft` | planets 8, wallet 6, buddy 1, jobs 1, half 1 | planets |
| `dachi` | voice 8, wallet 6, media 3, push 3, look 2, planets 2, comms 1, users 1 | users, finds |
| `buddy` | wallet 3, look 2, media 1, users 1, planets 1 | craft |
| `half` | wallet 3, media 2, voice 2, users 2, compose 1, mv 1, jobs 1, push 1 | users, craft, look, mv, jobs |
| `mv` | media 3, compose 2, wallet 2, planets 1, half 1, jobs 1 | half, jobs |
| `planets` | compose 3, look 2, pouch 1, craft 1, users 1, media 1 | craft, jupiter, compose, dachi, radio, saturn, buddy, mv, pouch |
| `voice` | media 3, users 2, look 2, wallet 2 | compose, dachi, half, invites, saturn |
| `media` | storage 1 | 16 modules |
| `jupiter`, `saturn`, `radio`, `mars` | planets (2-3), voice (saturn) | web only |
| `head3d` | look 2, users 1, media 1 | look |
| `pouch` | planets 1, users 3, billing 1, wallet 1, push 1 | - |

Two facts matter for planning:
1. **16 modules write the `users` row** (`look` in 11 files, `half` 4, `billing` 3, `dachi` 3, `users` 3, `voice` 2, `admin` 2, and `auth`, `finds`, `head3d`, `invites`, `jupiter`, `media`, `planets`, `pouch`, `wallet`). Whoever owns the member row in the core cannot take it over while those writers still run.
2. **13 modules spend or grant mana** through `LedgerService` (`wallet` 5 files, `billing` 4, `look` 3, `craft` 3, `compose` 3, `half` 2, `buddy` 2, `users`, `storage`, `pouch`, `mv`, `jobs`, `invites`, `dachi`).

### 4.1 Clusters that cannot move alone

| Cluster | Members | Why one piece |
|---|---|---|
| **Money (M)** | `wallet`, `billing`, `pouch`, `storage`, gift part of `invites`, `packages/ledger`, `SH/manaPrice.ts` | every generator spends inline; the story gifts mana |
| **Look (L)** | `look`, `head3d`, cut-out part of `media`, face/skin ONNX models, `voice` voice-model parts, `users` look columns | `look` charges mana and writes `users` |
| **Planet works (P)** | `planets`, `jupiter`, `saturn`, `radio`, `mars`, `craft`, `compose`, `mv`, `finds`, `moon` works | each planet's posts + the maker that creates them |
| **Talk (T)** | `dachi`, `comms`, `push`, `buddy`, `moon` rooms/talks, `voice` TTS | friends + Bati talk + voice messages |
| **Story (S)** | journey in `users`, `half`, `craft/story-first`, `invites`, `voice/line-voice`, `look` (day 2), `billing` (Eclipse), `buddy` (BatiChat) + web scripts | spread over all of the above |
| **Identity (I)** | `auth`, `users` (identity part), `invites` | everything trusts `req.userId` |

```mermaid
flowchart LR
  Web[Web app on Vercel<br/>one Api interface] -->|old token + /me| Old[Old API frozen]
  Web -->|?core=1| Core[New core]
  Core -->|GET /me bridge| Old
  subgraph OLD[Old API clusters]
    I[Identity: auth + users]
    M[Money: wallet billing pouch storage]
    L[Look + head3d + media cut-outs]
    P[Planet works: planets jupiter saturn radio mars craft compose mv]
    T[Talk: dachi comms buddy voice push]
    S[Story: journey half story-first invites line voices]
  end
  S --> I
  S --> L
  S --> M
  S --> T
  L --> M
  L --> I
  P --> M
  P --> L
  T --> M
  T --> L
  M --> I
```

---

## 5. The migration plan

### 5.0 Principles (from the owner's decision)

1. The old API is **frozen**: no new features, only bug fixes the owner approves, and a short list of named "freeze exceptions" (section 5.6).
2. The core never touches the old database; the old API never touches the core database (CORE-DESIGN §0, principle 2). They meet only through HTTP: the token bridge (`GET /me`) today.
3. One piece at a time, each with a **switch** and a **rollback that is one setting**.
4. No old test data moves. Where a feature has users mid-way (the story), we **grandfather** them on the old side instead of copying.
5. The core owns money from the start (DECISIONS #8): never bridge balances.

### 5.1 Stages

| Stage | What moves to the core | Old API still does | Entry criteria | Exit criteria | Switch | Rollback | Effort |
|---|---|---|---|---|---|---|---|
| **S0 Fence and baseline** | nothing | everything | owner approved this plan | (a) written freeze rule (section 5.6) and a CI check that fails when `apps/api/**` or `packages/{shared,ai,ledger,media}/**` change without a named exception label; (b) database backup made and a restore tried once; (c) baseline taken: row counts per table (names and counts only) to confirm "no real users", production variable NAMES list compared with section 3.H, `RELEASE_GATE`/`STAGING_ENABLED` values written down, log queries for 5xx and slow requests saved; (d) core real database planned (separate instance before M5) | none | n/a | 1.5-3 days |
| **S1 Moon, plazas, works (Jupiter + Mercury)** = M1 + M2 | `users` (id, name, handle, age band), `friendships` mirror, `media`, `works`/`work_versions`, `plazas`, `head_assets`, create/post/take back, thin generators for art and song | login, sessions, mana for old features, story, Bati, look, friends, every other planet | S0 exit; core test service deployed (`deploy-core.yml`, tag `core-test-v*`); M1 acceptance on the iPad | seeded and then real invited test users can create, post, take back, see plazas for Jupiter and Mercury in the core; flag-off path unchanged (tests `off.test.ts`) | `NEXT_PUBLIC_CORE_URL` + `?core=1` (per browser) for the plaza; per-feature flags added for create (`core-create`) | `?core=0`, or unset `NEXT_PUBLIC_CORE_URL` and redeploy the web (the old screens read the old API as today; works made in the core stay in the core DB and are simply not shown) | M1 8-12 days + M2 12-17 days (CORE-DESIGN §11) |
| **S2 Collect + money in test mode** = M3 + M4 | `collects`, `folders`, the mana ledger (monthly grant, gem purchase, spend, storage fee), 8-mana purchase, earnings account, payout request (manual, marked TEST), invariants job, Stripe TEST keys | real money (the Order pass and gems of the old billing stay), old mana for old features | S1 exit; ledger invariants tests green; backup + restore drill (CORE-DESIGN §10) | a tester can buy gems with test cards, spend mana on a core making, buy a work for 8 mana, see sales; nightly ledger check scheduled (Cloud Scheduler) and green for 7 days | `core-money` flag; test banner; separate DB with `test` flag (DECISIONS #16) | disable the flag: core money screens hide; no real money was ever involved so nothing to refund | 15-21 days |
| **S3 Talk and safety** = MC chat + admin | 1-1 chat, group chat, Bati threads (storage only), blocks, reports, push; admin review page for reports and work reports; session registry + step-up on top of the bridge (no old change) | the story's own ダチ talk (inviter, KIMORIN), Bati brain calls, calls (Agora) | S2 exit; moderation rules (Q8) accepted (done) | friends see each other in the Moon ring and can chat in the core; reports reach an admin page; abuse path tested | `core-chat` flag | flag off: old `/dachi` screens (they still work as before) | 8-12 days (core chat code exists in `C/chat`) |
| **S4 Real money** = M5 | Stripe live, bank payout process, 18+ gate, terms/特商法/インボイス, refund policy, staged rollout (10 users, then more) | the story's Eclipse payment until S7 (see section 7) | legal sign-off L1-L12 (CORE-DESIGN §11 M5 row, OPEN-QUESTIONS); backup drill done; real core database on its own instance | first real ¥8 purchases between own accounts correct to the yen; a month of reconciliation clean | `CORE_ENV=real` service (separate from test) | stop selling (flag), refunds by the documented path; the old billing is untouched | 10 days + legal lead time |
| **S5 Planets resume, one at a time** | Saturn (voice), Pluto (book), Venus (radio), Mars (video), Uranus (3D data), Neptune (game): each = a kind in `works` + its maker (generator) + its plaza look | the story's practice scenes that use those planets (`SaturnLesson.tsx` day 3, `VenusLesson.tsx` day 7...) | previous planet accepted on the iPad by the owner | per planet: create, post, plaza, flying, money all through the core; old planet endpoints untouched | `core-planet-<name>` | flag off | 8-15 days per planet |
| **S6 Bati and Look** | Bati brain/chat/quota/memory/talks (88 days) and the Look module (gacha, steps, persona, chibi, head 3D pipeline) as core modules with their own tables | the story | S5 done (or at least Jupiter/Mercury makers done); Look tangle read through again (section 6.4 style inventory for `look`) | a new member can make a look and a Bati in the core; head record in `head_assets`; costs in core mana | `core-bati`, `core-look` | flags off: old `/me/look`, `/buddy` (still frozen but alive) | Bati 8-12 days, Look 15-25 days |
| **S7 Story (last)** + login cutover | the story module (section 6) and, at its end, core login (email code + passkey) with a legacy fallback to the old code login so old ids carry over | nothing it still needs | S6 done; the story inventory of section 6.4 finished; owner has explained the story rules (INVENTORY B10); grandfather rule decided | new members start the story in the core; members mid-story finish on the old side; login on the core with fallback | `core-story` per account (`story_home = old|core`); `core-login` | per-account flag back to `old`; dual-write (6.3) keeps the old record current until the last grandfathered member is done | 20-35 days (least certain) |
| **S8 Retire the old API** | - | read-only window, then stop | S7 stable for one full story cycle (11 days + waits) and one billing month | old Cloud Run service scaled to zero, database exported and archived, secrets rotated, workflows disabled, 94 workflows triaged | - | restore from export (documented) | 3-5 days |

Total effort sketch (one engineer): S0 2 + S1 22 + S2 18 + S3 10 + S4 10 (+ legal wait) + S5 about 50 for six planets + S6 30 + S7 28 + S8 4 = roughly 170 working days. Planets and Look can be done in parallel by two people. The first usable result for the 300-user test is **S1 + S2 + S3** (about 50 days), with the story and Look still on the old side (section 7).

### 5.2 What runs where, per stage

`O` = old API, `C` = core, `O>C` = old asks, core is the source for the new data, `bridge` = the core trusts the old token.

| Feature | S0 | S1 | S2 | S3 | S4 | S5 | S6 | S7 | S8 |
|---|---|---|---|---|---|---|---|---|---|
| Login / sessions | O | O (bridge) | O (bridge) | O (bridge) + core session registry | O (bridge) | O (bridge) | O (bridge) | **C** (legacy fallback to O) | C |
| Profile, age, consent | O | O + core copy of id/name/age band | same | same | same | same | same | C | C |
| Account deletion | O | O (core rows removed by a registry call) | same | same | same | same | same | C | C |
| Moon works (Jupiter, Mercury) | O | **C** | C | C | C | C | C | C | C |
| Other planets' works | O | O | O | O | O | **C** one by one | C | C | C |
| Collect, Bluena | O | O | **C** | C | C | C | C | C | C |
| Mana for core makings | - | C (stub) | **C** | C | C | C | C | C | C |
| Mana for old makings (look, story) | O | O | O | O | O | O | **C** | C | C |
| Real money (Order pass, gems) | O | O | O | O | **C** | C | C | C | C |
| Friends / chat | O | O + mirror | O | **C** | C | C | C | C | C |
| Bati chat and brain | O | O | O | O | O | O | **C** | C | C |
| Look, head 3D | O | O (record read from C) | O | O | O | O | **C** | C | C |
| Story (days 1-11, half moon, lap2) | O | O | O | O | O | O | O | **C** (grandfathered on O) | C |
| Admin / reports | O | O | O | **C** | C | C | C | C | C |
| Music GPU | O-side service | called by C by URL when wanted | same | same | same | same | same | same | C-side |

### 5.3 How the login bridge changes, and how user ids stay stable

| Phase | When | Who logs the member in | What the core does with the token | Ids |
|---|---|---|---|---|
| **0 today (in the repo)** | S0-S1 | old API: email code -> `sess:<token>` (Redis, 30 days) | `OldApiBridge.whoAmI(token)` calls `GET /me` on the old API, cache 60 s, refusals 10 s; keeps `{id, displayName, handle, birthYear}` and deliberately drops the email (`C/auth/bridge.ts`, `bridge.test.ts`); creates a core `users` row on first sight with the OLD `users.id` | core `users.id` = old uuid; seeded test users have fixed uuids; `scripts/link-old-user.ts` links one real old test account |
| **1 hardening** | S3 | still old | + keeps a **session registry** keyed by a hash of the token (device name, first/last seen) so the core can show a device list and refuse a token it has revoked, even though the old API would still accept it; + captures the email once (encrypted for sending, hashed for lookup) so the core can send its own step-up codes (fresh code within 10 minutes before money actions, CORE-DESIGN §14.3); no change in the old API | unchanged |
| **2 cutover** | end of S7 | core: email one-time code + optional passkey (needs the final domain); invite-only stays; unknown emails get the same silent answer | core issues its own sessions. **Legacy fallback:** if the email is not in the core, the core runs the old code login once (`POST /auth/request-code` + `/auth/verify` against the old API) and, on success, creates the core row with the old `users.id` (the old row id), so existing members keep their ids, works and friends. New members after the cutover get a new core uuid and **no old row** (the old API is no longer needed for them) | stable: bridged and fallback members keep the old uuid; new members get core uuids; the web already treats the id as an opaque uuid |
| **3 after S8** | S8 | core only | fallback removed | old ids remain valid forever (no re-keying) |

**Option Y (earlier cutover, not recommended):** move login at S4 so passkeys exist before real money. It needs two freeze exceptions in the old API (section 5.6, E2 and E3: the old guard accepts core sessions; the old guard creates a minimal old row for a core-only member, because the story and the look still read `users`), about 2-3 days plus tests, and it makes the story depend on the core's uptime a stage earlier. The recommended path (X: bridge until S7, core-side hardening at S3) needs no old-API change.

### 5.4 How the web switches per feature (one Vercel frontend)

- Build-time: `NEXT_PUBLIC_API_URL` (old API, as today) and `NEXT_PUBLIC_CORE_URL` (core). If the core URL is empty the core does not exist for this build (`W/lib/core/flag.ts`).
- Run-time: `?core=1` turns the core on for this browser session (remembered in `sessionStorage`), `?core=0` turns it off and wins; the flag tests are `W/lib/core/flag.test.ts`, `off.test.ts`.
- Per-feature flags (to add, same pattern): `core-create`, `core-money`, `core-chat`, `core-planet-<name>`, `core-bati`, `core-look`, `core-story`, `core-login`. Each is read once in `W/lib/core/flag.ts`; a feature is "on" only if the global flag AND its own flag are on.
- Where the switch sits: inside `getApi()` (`W/lib/api/index.ts`). Today it builds `HttpApi` or `DemoApi`; the core version wraps it: for each method group in section 2.1 it picks the old or the core implementation (the same pattern as `reviewStandIns` in that file). Screens do not change. Error codes are mapped in one place (old `{error:{code}}` vs core `{code}`).
- Stage order of the groups: plazas/works (`/moon`, `/planets`, `/jupiter`) -> `/storage`, `/finds`, `/bluena`, `/wallet`, `/mana`, `/billing`, `/pouch` -> `/dachi`, `/comms`, `/push` -> planets -> `/buddy`, `/me/look`, `/me/bati` -> `/me/journey`, `/me/story`, `/me/lap2`, `/me/half`, `/invites`, `/auth`.
- Review/demo mode (`NEXT_PUBLIC_API_URL` empty, `DemoApi`) keeps working untouched: it is how the owner reviews the story on the iPad without a server.

### 5.5 Rollback, stage by stage (summary)

| Stage | Roll back by | What can be lost |
|---|---|---|
| S0 | nothing to roll back (documents + a CI check) | - |
| S1 | `?core=0` / unset `NEXT_PUBLIC_CORE_URL` and redeploy the web | works made in the core are hidden, not lost (core DB) |
| S2 | `core-money` off | test money only |
| S3 | `core-chat` off (old `/dachi` is untouched) | messages written in the core chat stay in the core DB |
| S4 | stop selling; refund per policy; old billing unchanged | real money: handled by refunds, never by deleting |
| S5 | the planet's flag off | the planet's works made in the core |
| S6 | `core-bati` / `core-look` off | Bati talks and looks made in the core |
| S7 | per-account `story_home` back to `old`, while dual-write is on | progress made after a flip if dual-write has ended (so keep it until the grandfathered members are done) |
| S8 | restore from the archived export | n/a (last step, only after a full cycle) |

### 5.6 The freeze rule and the freeze exceptions

**Rule (to be committed in S0):** no new feature and no refactor in `apps/api`, `packages/shared`, `packages/ai`, `packages/ledger`, `packages/media`, `apps/api/drizzle`. A fix is allowed only for a production bug and needs the owner's OK and a named label. The deploy gate (`RELEASE_GATE` unset, commit message `Release R<n> ... [release]`) already means nothing reaches production by accident; keep it. Never run labs against production data. Do not run `gpu/music` deploys.

Packages shared with the core: `packages/core-types` is the core's own. The core must not import `packages/shared` (200 files, story constants inside); it may import `packages/ai` and `packages/ledger` **as libraries** (new versions of those packages are core's burden: so the first such import is itself a decision, see owner question 7).

| # | Exception | Needed when | Size | Without it |
|---|---|---|---|---|
| E1 | the internal no-charge route for the old generators (CORE-DESIGN §5a) | only if a heavy generator (MV, look) must be made from the core before S5/S6 | 3-5 days in old API | use core-native thin generators on `packages/ai` (recommended for art and song) |
| E2 | old `AuthGuard` accepts core sessions (`CORE_SESSION_URL`, off when unset), `S/auth/auth.guard.ts` L21-38 | only for Option Y | 1 day | the recommended path (X) needs no old change |
| E3 | old side creates a minimal `users` row for a core-only member | only for Option Y | 1-2 days | idem |
| E4 | a production bug fix | any time | small | - |

---

## 6. The story: why it is tangled, and the smallest safe move

### 6.1 What "the story" is made of

| Piece | Where | Size / notes |
|---|---|---|
| Script text (canonical now) | `W/public/story/P*.json` + `index.json` (`W/lib/story/parse.ts`); decisions `docs/story/decisions-dev.md` ("the script team is stopped: this repository's JSON is the master"); import notes `docs/story-import/*` | 91 MB of `W/public/story` incl. ~2,970 pre-made voice files in `voices/lines`, `voices/audition/*` (incl. `obolon`), `cast/`, `avatars/` |
| Scenes and day scripts | `W/lib/onboarding/day1.ts … day11.ts`, `days456.ts`, `days7to10.ts`, `after.ts`, `half.ts`, `outer.ts`, `newHomeScenes.ts`, `stories.ts` (list), `sceneDays.ts`, `chapters.ts`, `mv/` | 65 files, 11,026 lines, 38 test files |
| Players | `W/components/onboarding` (28 files, 9,776 lines; `StoryPlayer.tsx` alone 3,348, `StoryDay.tsx` 283), `W/components/story` (20 files, 5,694), `W/components/half`, `W/components/lap2`, plus planet lessons `SaturnLesson.tsx`, `VenusLesson.tsx` | calls ~45 old endpoints (look, bati, voice, compose, mv, half, journey, order, buddy) |
| Word-for-word check | `W/scripts/story-sync.ts` (reads the script JSON and every `dayN.ts`; writes `docs/story-import/sync.md`); `W/lib/story/*.test.ts` | the script and the code must stay identical; keep as is |
| Server state machine | `SH/journey.ts` (`JOURNEY_LAST_DAY` 10, `JOURNEY_PAYMENT` 11, `JOURNEY_DONE` 12, `SKIPPED_DAYS` [9, 10], `JOURNEY_WAIT_MS` 24 h, `journeyWaitSkippable`, `nextJourneyDay`, `planetOpenDay`), `SH/lap2.ts`, `SH/halfMoon.ts` (`HALF_MAGICS`, 88-minute clock, rank), `SH/storyFirst.ts`, `SH/inviteGift.ts`; service `S/users/users.service.ts` L378-496 (`completeJourneyDay`, `completeLap2`, `advanceJourney`, `jumpJourney`, `jumpMembersDay`) and `S/half/half.service.ts` | `users.journey_day` (default 12 = done), `journey_completed_at`, `rank`, `half_step`, `half_next_at`, `bati_egg_at`, `ordered_at`, `onboarding_json` (`dN.*`, `l2.*`, `sys.*`, `look.*`, `talk.me`, `f_wait_from`, `j.eight`, `f_d02_skipped` ...) |
| Story-owned tables | `story_first_works` (schema L793: first book day 8, first game day 9, free), `cast_choices` (L813), `line_voices` (L1160: the member's name in the lines), `invites` (L686: day 1 scene + gift) | 4 tables |
| Effects on other modules | day 2 finishing triggers the first-look confirmation charge (`users.controller.ts` L107-114 -> `look.confirmFirstLook`); `starter_gem` 88 mana; `invite_gift`; day 11 = the "Eclipse" payment (order ¥88: `ORDER_PRICE_JPY`); absorbed costs `storyFirst`, `lookGachaFirst` | money and look are inside the story |
| Characters | KIMORIN (voice from ElevenLabs/Fish, `KIMORIN_VOICE_URL`, `packages/ai/src/kimorin.ts`; songs "feat. KIMORIN" in `compose`), OBOLON (audition voices), the kaiser etc. (`WHO` map in `story-sync.ts`); the inviter or a stand-in (`NO_INVITER_NAME*`) | voices are static files + live TTS |
| Tester and review tools | `S/users/tester*.ts` (`/me/tester/*` x12: unlock all, jump, chapter, skip, reset), `POST /me/journey/jump` with `x-admin-token`, web `TesterBar.tsx`, `app/review`, `app/kakunin-5798f28713/story` + `/story-assets`, demo mode (`W/lib/onboarding/demoMode.ts`, `DemoApi` in `W/lib/api/demo.ts`, `?real=1`) | review mode needs no server |
| Assets and generation | workflows `story-assets|audio|images|stills|video|voices|media-r2.yml`, `kimorin-art.yml`, `cast-songs*.yml`, `days4-11-art-queue.json`, `design/story-voices*.json` (~60 round files; **never touch `design/story-voices.json`**) | all cost money when run |
| Time rules | 24 h wait between days (`JOURNEY_WAIT_MS`, a skip is allowed after most days, never into days 4 and 8), 88 minutes between half-moon magics on the server clock, egg hatch after 88 days, `l2.at` 24 h per members' day | server clock is the truth |

### 6.2 What makes it tangled

1. **There is no story module on the server.** The progress is columns in the `users` god-table plus an untyped string map `onboarding_json`, written by `users`, `look`, `half`, `voice`, `craft`, `invites`, `billing` (16 modules write `users`).
2. **The story spends and gives money** inside other modules (`wallet`, `billing`, `invites`, `look`): moving it means the core ledger must replace those effects, one by one, with idempotency.
3. **It is the demo of every other feature**: day 2 = look + voice clone + Bati birth, day 3 = Saturn, day 6 = MV, day 7 = Venus, day 8-9 = book and game, day 11 = payment. It calls ~45 endpoints that live in other clusters, so it must move after them.
4. **The scripts are code**: lines are TypeScript in the web and must equal a JSON master word for word (`story-sync`). Any data model change in the server must not change a line.
5. **Time is part of the state**: waits, skips, 88-minute clocks; a member mid-way cannot be moved without keeping those timestamps.
6. **Review mode and testers** depend on the same `Api` interface, and on endpoints (`/me/tester/*`, admin jump) that must exist in both worlds or be replaced by a core test tool.
7. **Documentation says "do not wire into core until the owner explains it"** (INVENTORY B10).

### 6.3 The smallest safe way to move it (recommended)

Move the story as a **self-contained module in the core with its own tables**, and move only what is *state and effect*, not what is *content*.

1. **Keep untouched:** the script JSON, `dayN.ts`, `story-sync`, the players, the voice and image files, the review pages, `DemoApi`. The web code changes only in the `Api` adapter (section 5.4) - plus one new interface `StoryPort` (read/advance/complete/skip/answers/effects) implemented once by the old API and once by the core.
2. **New core tables (prefix `story_`):** `story_state(user_id pk, journey_day, completed_at, wait_from, half_step, half_next_at, rank, ordered_at, egg_at, version)`; `story_answers(user_id, key, value, updated_at, pk(user_id,key))` (same keys as `onboarding_json`, so the player does not change; one row per key replaces the blob); `story_effects(user_id, effect, done_at, ledger_tx)` with unique `(user_id, effect)` for once-only effects (`starter_gem`, `invite_gift`, `first_look_confirm`, `story_first_book`, `story_first_game`, `eclipse_order`); `story_first_works` linking to core `works` ids.
3. **API:** the same operations under `/v1/story/*` (`journey/complete`, `advance` (with the 24 h rule and the skip rules from `SH/journey.ts`), `lap2/complete`, `half/*`, `sys`, `me` composition), with the rules copied from `SH/journey.ts` (a story-only copy; the pure constants file is small) and the tests from `S/users/journey-*.test.ts` ported as the acceptance suite.
4. **Bati chat inside the story:** an adapter. The story's Bati talk (`components/onboarding/BatiChat.tsx` -> `buddyChat`) goes through a `BatiPort`: old `/buddy/chat` before S6, core Bati after. It passes `context:'story'` and the day so the brain keeps its story voice (prompts in `packages/ai/src/prompts/bati.ts`, `story.ts`).
5. **Effects through the core ledger**, idempotent by `story_effects`; the old `starter_gem` and `invite_gift` are not replayed for members already given them on the old side.
6. **Staged cut:** (a) shadow-write: for testers only, the web writes progress to both sides; compare daily (a script lists differing days, keys and times); (b) new members (after the cutover date) start on the core (`story_home='core'`); (c) members already mid-story finish on the old side (**grandfathered**: story = ~11 days + waits + lap2 and half-moon chapters, so allow about 3-4 weeks plus the half-moon chapter); (d) keep dual-write to the old side until the last grandfathered member has finished, then stop; (e) retire the old story endpoints at S8.
7. **No data migration** is needed with this plan, which matches the owner's rule. If the owner prefers to convert mid-story members, a one-off script that copies `journey_*`, `half_*`, and `onboarding_json` for chosen users is a small, separate decision (it is a data migration of progress, not of test data).
8. **Tools:** the tester/jump/skip tools get a core twin (`/v1/test/story/*`, test environment only, same pattern as `/v1/test/mana`); the reviewer login is kept until payment-provider review is done (S4).

### 6.4 What to inventory further before touching it (checklist for S7)

| # | Inventory item | How | Output |
|---|---|---|---|
| 1 | every key used in `onboarding_json` (prefix, writer module, reader, type) | read-only count of key prefixes on a copy of the database (names and counts only, never values); static grep of `onboardingJson` in `S/` and `W/` | a key table (this is the typed `story_answers` schema) |
| 2 | which `Me` fields the web reads in story screens | grep `useMe`/`me.` in `components/onboarding`, `story`, `half`, `lap2`, `HomeGate.tsx` | the exact `Me` shape the core must return |
| 3 | every `getApi()` call inside story code, grouped by endpoint | the same script as in section 2.1, restricted to story files (`StoryDay` 10+, `StoryPlayer`, `lessonApi.ts` 8) | which generators the story calls and when (so S5-S6 precede S7) |
| 4 | day -> feature gates (`SH/access.ts`, `planetIsOpen`, `PLANET_OPEN_DAY`, `FAST_FORWARD_PLANETS`, `HomeGate`) | read and table | rules to copy |
| 5 | costs per member for the whole story (pre-made vs live TTS, look gacha, MV, song) | `gen_costs` grouped by kind for tester accounts; `MAKE_COST` | cost line for the 300 test |
| 6 | all time rules (waits, skips, clocks) with the exact comparisons and grace (`120_000` ms) | read `users.service.ts` L378-496 and `half.service.ts` | acceptance tests with a fake clock |
| 7 | which story steps need the member's `users` columns (voice ids, look, bati, planet figures) | table from section 3 A2/B1 | the S6 dependency |
| 8 | invitations: how an invitation becomes an account at day 1; stand-in inviter | `S/invites/*`, `S/admin/stand-in-inviter.controller.ts` | the new-member entry in core |
| 9 | the Eclipse payment step (day 11) with `billing` | `EclipseGuide.tsx`, `OrderPassPay.tsx` | where the real money enters |
| 10 | the owner's explanation of the story rules (INVENTORY B10 requires it) | a short call/notes | confirmation that the code rules equal the intent (11 days vs "8 days" in older notes) |

---

## 7. Effects on the planned 300-user paid test

Assumption (from DECISIONS #20 and SIGN-OFF): invite-only, 300 people, Jupiter and Mercury only, iPad first; "paid" means the ¥88 membership and mana as designed.

### 7.1 What can run on the old side while the Moon runs on the new side

| Flow | Where it runs in the test | Notes |
|---|---|---|
| Invitation, sign-up, login, the 11-day story, Bati, look, head 3D | **old** | unchanged; that is the safest for the test |
| Moon, plazas (Jupiter, Mercury), create, post, take back, collect, friends ring, chat | **core** (S1-S3) | reached by the same web build with the core flag |
| Mana spent on a Moon making | **core** mana | the core mana is separate from old mana (DECISIONS #8): the member sees one number only for the new screens; old screens (story, look) show old mana. **This is the main user-visible seam.** |
| Order pass and gems (real money) | old billing (as today) or core test money (section 7.3) | decide per scenario |
| Flows that need BOTH | (1) a new member: signs up on old (invite), then uses the Moon on core with the bridged token; (2) look/head: made on old, shown in the core plaza via `head_assets` (the core needs a way to learn the head: S1 uses a read of the old record through the bridge or a seed - **open item**); (3) friends: the ring in core needs the friend list from old `follows` (lazy mirror through the member's token, no old change); (4) account deletion: must remove the member from BOTH (old `/me/delete` + a core registry call; the core call must be triggered by the web after the old call succeeds, or by a core `DELETE /v1/me` that also tells the old API) |

### 7.2 Payment scenarios for the test

| Scenario | How | Pros | Cons |
|---|---|---|---|
| **A (recommended)** | ¥88 membership and gems keep going through the old billing (already in production, already reviewed by the payment providers). The core grants its own monthly mana when the bridge says the member is active (`GET /me` carries `subscriptionStatus`/`orderUntil`). Core money for purchases between members runs in TEST mode only; no real money flows through the core before S4 | smallest new legal and payment surface for the test; no second checkout | the core depends on a read of old `/me` for entitlement until S4; two mana numbers visible |
| B | testers do not pay in the test; the core's test money only | simplest | not a paid test |
| C | real money in both systems | - | two mana systems with real money: **rejected** |

### 7.3 Cost and hosting while both run

Repository facts: old = Cloud Run `obolo-api` (Tokyo) + Cloud SQL Postgres + Upstash Redis + R2 (and Bunny until the move is done) + Vercel + optional GPU music (Cloud Run L4, scaled to zero) + Runware/Gemini/Fish/ElevenLabs/Tripo pay-per-use + Resend + Stripe/KOMOJU fees; core = a second Cloud Run service (`obolo-core-test`, later a real one), a second database (on the same Cloud SQL instance in test; a **separate instance is required before M5**), no Redis yet (step-up state wants Redis later), R2 (own bucket/prefix `m/<shard>/<ownerId>/<mediaId>`), the same Vercel project.

| Cost line | While both run | Note |
|---|---|---|
| Cloud Run old | unchanged (frozen); stays at its present settings | do not raise min-instances for the test unless needed |
| Cloud Run core | + one service; scale to zero when idle; chat polling needs no min-instance; SSE would (CORE-DESIGN §13) | small |
| Cloud SQL | test: no extra instance; before S4: **+1 instance** (the largest new fixed cost); PITR and backups on for the real one | check the instance price in the GCP console; **not readable from the repo** |
| Redis | old only | add later for step-up if needed |
| R2 / egress | pay by storage, no egress fee; mana storage fee (2.5 mana/GB-month) is designed to cover it | one bucket per environment; staging and test buckets separate |
| AI providers | same keys; the new makings from the core use the same Runware account: tag costs per service (`cost_events` in core, `gen_costs` in old) so the owner can see the split | watch double counting |
| CI/CD | two pipelines (`ci.yml`, `core-ci.yml`), two deploy workflows | no extra paid service |
| Logging | Cloud Logging for both; separate service names (`obolo-api`, `obolo-core-test`) | alerts per service |
| People time | the real cost: every bug in the bridge is a cross-service bug | keep the bridge small |

The fixed monthly numbers (Cloud SQL instance, Cloud Run, Upstash, Vercel plan) are in the owner's billing consoles, not in the repo; section 9 asks the owner to read them once so the table can be filled with yen.

---

## 8. Top risks and the "do not touch" list

### 8.1 Risks

| # | Risk | Why | Mitigation |
|---|---|---|---|
| R1 | An accidental production deploy of old code | `deploy-api.yml` runs on pushes to the working branch for `apps/api/**` and `packages/**` (gated by the release commit message, or open when `RELEASE_GATE=off`) | S0 CI check; never edit those paths; keep the gate; this document and DECISIONS only touch `design/` |
| R2 | The login move breaks the story | the story reads `users` and the old session | do the login last (X); no old-API exceptions needed |
| R3 | Two mana ledgers confuse members or double charge | generators spend mana inline | core-native thin generators; the no-charge route only as exception E1; never bridge balances |
| R4 | Story progress lost or corrupted | state is a free-text map | S7 inventory first; shadow-write; grandfather mid-story members |
| R5 | Friend graph disagrees (old `follows` vs core `friendships`) | two stores until S3 | lazy mirror read through the token; core is the source after S3; one-way |
| R6 | Account deletion leaves data in one side | two databases | one deletion registry in the core that also calls the old `/me/delete`; test both |
| R7 | The old Stripe test/live mode or reviewer account is not what we think | not visible in the repo | S0: the owner confirms the production variable names and modes |
| R8 | Cost double-run and forgotten costly workflows | 94 workflows, ~60 art/lab runners that spend money | list them in S0; leave them manual |
| R9 | Hidden coupling through shared packages (`shared` 119 files) | the core must not import them | copy constants into `core-types` only when needed |
| R10 | Real users appear before S4 | "no real users exist yet" is an assumption | S0 row counts; if real members exist, plan their data separately (the owner's rule changes) |
| R11 | Legal (prepaid instrument, 特商法, minors) | M5 prerequisites | start the legal list early; do not take real money in the core before sign-off |

### 8.2 Things that must not be touched

| Item | Why |
|---|---|
| `apps/api/**`, `packages/shared`, `packages/ai`, `packages/ledger`, `packages/media`, `apps/api/drizzle/*` (never edit or renumber a migration) | frozen; a release commit would deploy it |
| `.github/workflows/deploy-api.yml`, `deploy-music.yml`, `RELEASE_GATE`, `scripts/release.sh`, `RELEASE.md` | the only door to production |
| `design/story-voices.json` and the story JSON/voice files under `apps/web/public/story` (while the story is live) | the script master and the voices |
| `users.onboarding_json` shapes and `journey_*` columns | the story state |
| Production database, secrets, Stripe/KOMOJU settings, `ADMIN_TOKEN`, `REVIEW_LOGIN_PASSWORD` | live |
| The 60 lab/art workflows (do not run them casually: they spend money; do not delete) | cost and history |
| `W/lib/api/http.ts` call signatures and `DemoApi` (change only by adding the core wrapper) | every screen depends on them |
| `apps/core/migrations/*` already applied to any deployed database | same rule as above for the core |

---

## 9. Owner decisions (with recommended answers)

| # | Question | Recommended answer | Why |
|---|---|---|---|
| 1 | Approve the order S0-S8 (story last, login with the story)? | **Yes** | zero old-API changes on the path; nothing the story needs moves before the story |
| 2 | Login: move with the story (X) or earlier at S4 for passkeys (Y)? | **X** (bridge until S7; session registry and step-up added in the core at S3) | Y costs two exceptions in the frozen API and couples the story to the core earlier |
| 3 | In the 300-user test, which side takes the real ¥88? | **A**: old billing keeps it; the core grants its own mana from the entitlement it reads; core purchases between members stay in TEST money until S4 | smallest new legal surface; avoids two real-money systems |
| 4 | Members mid-story at the cutover: grandfather them on the old side, or copy their progress? | **Grandfather** (new members start on the core) | no data migration; copy only if the owner asks |
| 5 | May the old API get ANY change (exceptions E1-E4)? | **Only E4 (production bug fixes)**; E1 only if a heavy generator is needed before S5/S6 | the whole plan is built to avoid them |
| 6 | Old test data (looks, works, mana): confirm nothing is migrated | **Confirm** (DECISIONS #17 + #21); S0 checks the row counts so we know what is dropped | simplifies S1-S8 |
| 7 | May the core import `packages/ai` and `packages/ledger` as libraries (reusing prompts, providers, pure rules)? | **Yes**, and never `packages/shared` | reuse without copying 200 files; the frozen packages then have two consumers, so the freeze rule must also cover "no breaking change" |
| 8 | Which old pieces to DROP at S8: DM `comms` (after core chat), `mars_backstage`, the mock prototypes `obolo.*.v1`, `diag` | **Drop them at S8, after one month of no use in the logs** | less to carry; each is already replaced or unused |
| 9 | Read the monthly numbers once (Cloud SQL instance, Cloud Run, Upstash, Vercel, AI provider invoices) so section 7.3 can show yen; also confirm production `EMAIL_DRIVER`, Stripe test/live mode and `QUEUE_DRIVER` | **Yes, before S0 exits** | R7 and R10; costs cannot be read from the repo |

---

## 10. What this inventory did not verify (honest list)

- Values of production environment variables, whether `EMAIL_DRIVER=resend`, whether Stripe/KOMOJU are in test or live mode, the queue driver, whether any real member exists: none of this is visible in the repository.
- "shipped" means the code path is on by default in the deployable API, not that members use it; "dead?" items are unconfirmed (no grep hit or doc says unused).
- Web caller counts come from method-name matching in `apps/web/{app,components,lib}` (excluding `lib/api/*` and tests), so a call through a wrapper can be missed.
- Effort numbers are rough working days for one engineer and widen with the number of unknowns (story, Look).
- Line numbers refer to commit `debd649f` and later and will move.
