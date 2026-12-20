# Moon-core: first design proposal (2026-12-20)

Status: DESIGN READY FOR SIGN-OFF (owner answered all open questions with おすすめどおり on 2026-12-20; legal items L1-L12 remain for the lawyer), updated 2026-12-20 with the owner's decisions (`DECISIONS.md`), the Moon screen (`MOON-UI.md`) and chat (§13). Nothing is built, and **nothing is built until the owner signs this design** (DECISIONS #5). Inputs: `INVENTORY.md` (this folder), `design/spec/user-data-model.md` (2026-12-19, owner decisions in its §7),
`design/spec/visit-plaza.md`, `design/RULEBOOK.md` (R-DATA-15/16/17, R-OPEN-13), `design/DECISIONS-LATEST.md`, `design/pouch/DESIGN.md`.
Scope: Moon (chat, make, Bluena private store) + plaza data (the My~ places) + collect + 8-yen buy + payout, wired first for **Jupiter and Mercury only**. Open decisions: `OPEN-QUESTIONS.md`.

## 0. Principles
1. **One source of truth per concept.** One `works` table, one `media` table, one `collects` table, one `ledger`. No copies between stores.
2. **Own deployable, own database.** New service `apps/core` (Cloud Run Tokyo, its own Postgres DB `obolo_core`, its own migrations folder `apps/core/migrations`). It never writes to the old DB and the old API never writes to it. Because the old branch auto-deploys to production (INVENTORY D1), core has its own workflow `deploy-core.yml` (manual + tag only) and a separate `core-test` environment with its own DB so test money cannot mix with real money.
3. **Same stack, smaller surface**: TypeScript, zod DTOs, Drizzle + Postgres 16, Cloud Run, R2 for files, Upstash Redis only if rate limits are needed. About 12 tables. Reuse pure code that is already good: `packages/ledger` (flow rules, idempotency keys, `splitRevenue`), `packages/media` (R2 backend), `SH/flying.ts` 88-hour maths (copied into `packages/core-types`, not imported from the 200-file `shared`).
4. **Login and sessions stay old for now (design decided, §14).** Core trusts the old API's session: it verifies the bearer token against the old `GET /auth/me` (cached 60 s) and uses the same `users.id` uuid. Core keeps its own `users` row (id, handle, display name, age band, lock, colour, kind). Login, OTP and sessions stay in the old API until the owner decides to move them. Payments, the subscription, gems and the mana ledger are NOT in the old API: core owns them (DECISIONS #8).
5. **Story is outside.** No story/onboarding table, field or endpoint in core. A frozen legacy bridge may read it later; core never depends on it.
6. **Server decides, client renders.** Time (88 h), relation (self/dachi/guest/blocked), price, fee: server only.
7. **Counts of keeps are internal.** No endpoint returns who kept or how many kept a work (rule: no ranking, creators never see keepers).

## 1. Entities (one table each)

Ids: UUID. Users keep the old uuid v4. Everything new is **UUIDv7** (time-sortable, good index locality). Money in integers: mana in tenths, earnings in hundredths of a yen. Times `timestamptz` UTC.

| Entity | Table | Key fields | Notes |
|---|---|---|---|
| User | `users` | `id` (= old users.id), `handle`, `display_name`, `birth_year` (int, nullable), `age_band` (generated: `u15`,`15-17`,`18+`; nullable = unknown), `friends_only` (boolean, default false: the one ダチのみ switch), `member_color` (8 ids), `kind` (`member`\|`npc`\|`test`), `status` (`active`\|`deleted`), `current_head_version`, `created_at` | ONE lock for all planets (decision 12/19). `ageClass` is never sent to other clients. |
| Friendship | `friendships` | `(user_id, friend_id)`, `status` (`requested`\|`mutual`), `created_at` | needed for the relation. M1: read-only mirror filled by a sync job from old `follows`; later the source. Blocks: `blocks (blocker_id, blocked_id)`. |
| Media | `media` | `id`, `owner_id`, `kind` (`image`\|`audio`\|`video`\|`model`), `mime`, `bytes`, `sha256`, `storage_key`, `state` (`pending`\|`ready`\|`deleted`), `meta` jsonb (w, h, seconds, poster_media_id) | immutable once `ready`. A work refers to media by id only, never a raw URL. |
| Work | `works` | `id`, `owner_id`, `kind` (8: `art voice song radio book video model3d game`, = web `WorkKind`), `title`, `cover_media_id`, `current_version`, `tags` text[], `category_id`, `posted_at` (null = private, in Bluena; set once when posted), `pinned` bool, `price_yen` (0 or 8), `check_state` (`unchecked`\|`ok`\|`held`), `created_at`, `deleted_at` | **ONE row per work, one stable id, never copied** (DECISIONS #1). The planet is NOT stored: it is derived from `kind` (art -> Jupiter, song -> Mercury, voice -> Saturn, video -> Mars, radio -> Venus, book -> Pluto, game -> Neptune, model3d -> Uranus; the table lives in `packages/core-types`, voice -> Saturn follows the old `saturn_posts` and `design/spec/planet-saturn.md`; fixed. Only Jupiter (art) and Mercury (song) are active now). "Posting" = setting `posted_at`. The 88 h flying life is computed: flying while `now < posted_at + 88 h`, then the work lives inside its My~ (no field, no cron). Not re-posted after the 88 h: the author makes a new work (DECISIONS #2). Look/bati/lookup Moon kinds are not works. |
| Work version | `work_versions` | `(work_id, version)`, `media_refs` jsonb `[{role, media_id}]`, `payload` jsonb (lyrics, pages, game entry), `origin` jsonb (thread/talk ids), `created_at` | edit = new version (old ones kept for the Moon's 戻す). `works.current_version` points at one. A buyer buys the work (keyed by `work_id`), not a version: they play `current_version`. Media is stored once; versions only point at it. |
| Plaza | `plazas` | `(user_id, planet)`, `rings` jsonb `[{id,name,order,workIds}]` (the `rings.v1` shape), `oshi` jsonb (<= 8 `{categoryId, word}`), `form` jsonb, `version` int, `last_visit_at`, `updated_at` | lazy: no row until written; every user has one on every planet (R-DATA-15). Growth stage is computed (`works count`), never stored. |
| Folder | `folders` | `id`, `user_id`, `planet`, `name`, `order` | max 8 per user per planet; each up to 88 collects (DECISIONS-LATEST §2). |
| Collect / Kept | `collects` | `(user_id, work_id)`, `planet` (where met), `folder_id` null = 未整理 inbox, `stars` 0-3 (private marker, not a rank), `source` (`plaza`\|`sofa`\|`visit`\|`trip`), `collected_at` | the ONLY keep store. Keeping is final (no undo). Works with `price_yen > 0` are never kept by a tap (purchase instead). |
| Purchase | `purchases` | `id`, `buyer_id`, `work_id` (the only work key), `seller_id` (snapshot), `price_yen` (8), `fee_hundredths` (64 = 0.64 yen), `seller_hundredths` (736 = 7.36 yen), `status` (`paid`\|`refunded`), `test` bool, `idempotency_key`, `created_at` | UNIQUE `(buyer_id, work_id)`: never bought twice; seller cannot buy own. |
| Ledger | `ledger_entries` | `id`, `account_id`, `unit` (`mana_tenths`\|`yen_hundredths`), `delta` (integer in that unit; mana is integer TENTHS, 0.1 precision; earnings are integer HUNDREDTHS of a yen, 0.01 precision), `balance_after`, `reason` (`monthly_grant`, `gem_purchase`, `making`, `storage`, `work_purchase`, `work_sale`, `refund`, `payout`, `expiry_reset`, ...), `ref_type`, `ref_id`, `idempotency_key` UNIQUE, `seq`, `prev_hash`, `hash`, `created_at` | append-only; ONE ledger, owned by core (DECISIONS #8); port of `mana_ledger` with the hash chain (`S/wallet/mana-chain.ts`), tenths handling (`splitMana`, migration 0052) and `assertFlowAllowed` from `@obolo/ledger`. |
| Account | `accounts` | `id`, `user_id` null for platform, `type` (`mana_monthly`\|`mana_gem`\|`earnings`\|`platform`\|`payment_clearing`), `unit`, `balance` CHECK >= 0 (not for clearing), `updated_at` | `mana_monthly` = the plan's 88 mana, reset at each renewal (no carry-over, DECISIONS #7); `mana_gem` = purchased gems (no expiry in test, L8); spend takes monthly first, then gems. Mana is spend-only, non-redeemable, never to another user. `earnings` = seller revenue in yen (payable). The old "pouch" IS the mana wallet: buying a work spends 8 mana. |
| Payout | `payouts` | `id`, `user_id`, `amount_yen` (whole yen: the balance rounded DOWN, the fraction stays), `fee_yen`, `status` (`requested`\|`approved`\|`paid`\|`failed`\|`cancelled`), `period`, `bank_ref`, `created_at`, `paid_at` | M5 only. Created by the user, approved by the operator (admin), paid manually or via provider. |
| Charge | `charges` | `id`, `user_id`, `provider` (`stripe`\|`test`), `provider_ref`, `amount_yen`, `gem_id` (gem88/gem888/gem8888), `status` (`open`\|`paid`\|`failed`\|`refunded`), `test` bool | Mana Gem purchase. Webhook-driven, idempotent on `(provider, provider_ref)`. Port source: `S/billing/pay.service.ts`, `komoju.service.ts`, `MANA_GEMS`. |
| Subscription | `subscriptions` | `id`, `user_id`, `provider`, `provider_ref`, `status`, `period_start`, `period_end`, `test` bool | the 88-yen month; each paid renewal writes `monthly_grant` +88 mana after the storage deduction (§5a). Port source: `S/billing/billing.service.ts`. |
| Cost event | `cost_events` | `id`, `user_id`, `job_ref`, `provider`, `cost_yen_tenths`, `price_tenths`, `created_at` | one row per paid making (cost recorded, price charged); audit for the 8% rule. |
| Storage day | `storage_days` | `(user_id, day)`, `bytes` | daily snapshot of billable bytes; the month's fee = average of the days x unit price. |
| Head asset | `head_assets` | `(user_id, version, tier)` tier `R`\|`M`\|`S`\|`card`, `media_id`, `fit` jsonb, `status` | one folder per version (`head/<shard>/<userId>/<v>/<tier>`); pointer `users.current_head_version`; old versions swept by rule 7 days. Output of the existing head3d pipeline; core stores, does not generate (M1). |
| Event log | `events` | `id`, `at`, `actor_id`, `type`, `ref`, `data` jsonb | audit + observability (see §9); not user data to display. |

In core: chat (§13). Not in core (stay old/frozen): push, billing subscription, story, voices, spells, the 60+ lab tables, continents/trips.

ダチのみ / visibility, one rule set (one function `viewerRelation(viewer, owner)` -> `self|dachi|guest|blocked`):
- Plaza readable if the owner's ダチのみ switch is off (`friends_only = false`) or the relation is `self` or `dachi`; else `403 {code:'FRIENDS_ONLY'}`. In a list a stranger gets a shell (`gated: true`, nothing inside); the web shows the calm note 「ダチだけ」 (no emoji) instead of the plaza.
- A work is visible to others only when `posted_at` is set and `deleted_at` is null. Unposted works (drafts, work in progress, things only I see) live in Bluena and are visible only to the owner. A My~ shows posted works only.
- Under-15 owners: ダチのみ forced ON (never stored as forced; computed at read time) (R-DATA-17, legal-review item L1).

## 2. API surface (REST, JSON, `/v1`)

Auth: `Authorization: Bearer <old session token>`. Writes accept `Idempotency-Key`. Errors `{code, message}` with stable codes. Cursor pagination `?cursor=&limit=` (<= 88).

| Need | Endpoint | Notes |
|---|---|---|
| plaza get | `GET /v1/plazas/:userId/:planet` | the shape in `user-data-model.md` §4 (`displayName, look{icon,figure,head3d}, stage, memberColor, oshi[], friendsOnly, relation, online, form, friends[<=12], feeds`). 403 `friends` when locked. `ageClass` NOT returned. |
| plaza of a figure (`ofWho`) | gone: figures carry the real `userId`; web `ofWho(who)` becomes `get(userId)`. | |
| plaza list | `GET /v1/plazas?planet=jupiter&near=me` | friends + suggestions (M1: friends + a few seeded NPC/test users). |
| plaza works | `GET /v1/plazas/:userId/:planet/works?ring=&cursor=` (inside, max 88) and `GET .../flying` (the 88 h posts) | `flying` = posted and `now < posted_at + 88 h`; inside = the rest of the posted works of the kinds of that planet. |
| edit own plaza | `PATCH /v1/plazas/me/:planet` `{rings?, oshi?, form?}` + `If-Match: <version>` | optimistic concurrency, 409 on mismatch |
| ダチのみ | `PUT /v1/me/friends-only` `{friendsOnly: boolean}` | one per user, all planets, default off; an under-15 user cannot switch it off (`403 AGE_RESTRICTED`) |
| me | `GET /v1/me`, `PATCH /v1/me` (display name, colour, frame shape) | |
| media upload | `POST /v1/media` -> `{mediaId, uploadUrl}` (presigned R2 PUT), `POST /v1/media/:id/complete` | server probes the file against the preset (validate only, never converts), checks size, mime, sha256, quota |
| work create (Moon) | `POST /v1/works` `{kind, title, versions[0]}` -> private work | called by the Moon create step with a finished job result |
| work version | `POST /v1/works/:id/versions`, `PUT /v1/works/:id/current` | |
| work post ("星へ飛ばす") | `POST /v1/works/:id/post` `{price?:0|8}` | no planet parameter: the planet comes from `kind`. Sets `posted_at=now` once, after the check (tags/safety). A posted work cannot be posted again (DECISIONS #2). Capacity of a My~ inside: 88; when a My~ holds more than 88 posted works inside, the oldest unpinned one leaves the My~ view and stays in Bluena (DECISIONS #9, Q5); the old "89th publish returns the oldest" rule is retired. |
| work take back ("月へもどす") | `POST /v1/works/:id/unpost` | hides it from the My~ (keeps `posted_at`, so it cannot be flown again); it does not come back (DECISIONS #9) |
| 88 h life | no endpoint, no cron: derived from `posted_at` (flying vs inside). | testable with a fake clock |
| work get/list | `GET /v1/works/:id`, `GET /v1/me/works?state=` | |
| delete work | `DELETE /v1/works/:id` | soft (`deleted_at`), media purged after 7 days; for a sold work see §5 (buyers lose the right to view; refund only from the seller's unpaid balance) |
| collect | `POST /v1/collects` `{workId, source, planet}` (idempotent, 409 `FOR_SALE` when priced); `PATCH /v1/collects/:workId` `{folderId?, stars?}`; `DELETE` (release); `GET /v1/me/collects?folder=&planet=` | creator never sees it |
| folders | `GET/POST/PATCH/DELETE /v1/me/folders` | max 8 per planet |
| mana | `GET /v1/me/mana` -> `{monthlyTenths, gemTenths, nextRenewalAt, history[]}`; `GET /v1/me/storage` -> `{usedBytes, monthEstimateTenths, unitTenthsPerGb}` (Bluena shows it in one line) | amounts in tenths, the client formats 0.1 |
| making price | `POST /v1/making/quote` -> `{priceTenths}`, `POST /v1/making` (Idempotency-Key; spends mana, then starts the generator job, refunds on failure) | M2 |
| gem | `POST /v1/charges` `{gemId}` -> checkout url (test provider in test env); subscription `POST /v1/subscription`; webhooks `POST /v1/webhooks/stripe` | M4 |
| buy 8 yen | `POST /v1/works/:id/purchase` (Idempotency-Key required) | one DB transaction (§5) |
| owned | `GET /v1/me/purchases` | |
| sales (private) | `GET /v1/me/sales` -> own earnings and per-work sale list | never exposed to others |
| payout | `POST /v1/me/payouts` `{amountYen}`; `GET /v1/me/payouts`; admin: `POST /v1/admin/payouts/:id/approve|paid|fail` | M5 |
| delete me | `DELETE /v1/me` | §7 |
| head | `GET /v1/users/:id/head` (viewer relation checked), `POST /v1/me/head/versions` (from the pipeline) | |
| ops | `GET /healthz`, `GET /v1/admin/ledger/verify` (hash-chain + balance = sum check) | |

Error codes (stable): `FRIENDS_ONLY`, `FOR_SALE`, `NOT_ENOUGH_BALANCE`, `ALREADY_OWNED`, `OWN_WORK`, `AGE_RESTRICTED`, `MONTH_CAP`, `MANA_SHORT`, `BAD_MEDIA_PRESET`, `FILE_TOO_LARGE`, `STEP_UP_REQUIRED`, `STALE_VERSION`, `PLAZA_FULL`, `NOT_FOUND`.

## 3. IDs and versioning rules
- `userId` = old uuid, forever. `workId`, `mediaId`, `folderId`, `purchaseId` = UUIDv7. `plazaId` = the pair; string form `<userId>:<planet>`. `planetId` = shared planet list (`jupiter`..`neptune`, plus `null` = Moon).
- **Nothing outside the provider builds an id from a name.** The mock ids (`mio`, `u:<name>`, `who:<n>`) never reach the server; the core adapter maps mock users to seeded `test`/`npc` rows with real uuids.
- Mutable documents carry `version` int (optimistic concurrency via `If-Match`). Media rows are immutable; a changed file = new media id + new work version.
- API versioned in the path (`/v1`); DB migrations numbered, expand-then-contract (add column, backfill, switch, drop later); no destructive migration without a verified backup.
- Money rows are never updated or deleted; fixes are new entries (reversal). Idempotency key format `scope:userId:ref` (reuse `idempotencyKey()` from `@obolo/ledger`).

## 4. Storage layout
```
R2 bucket obolo-core[-test]
  m/<shard>/<ownerId>/<mediaId>.<ext>           works media (shard = first 2 hex of ownerId)
  head/<shard>/<userId>/<version>/<tier>.glb|webp   head assets (own folder per version)
  tmp/<uploadId>                                 pending uploads, lifecycle 24 h
```
Storage is billed, not capped (DECISIONS #7): every stored byte of work media counts (`head/` files, chibi and plaza-generated files excluded); `storage_days` snapshots the billable bytes daily; the month's fee in mana tenths = ceil(average GB x unit tenths per GB-month); the unit = R2 cost per GB-month with the 8% rule (fee share first, then x 1.08), about 2.5 mana at 150 yen/USD (`STORAGE_GB_MONTH_USD` 0.015 in the old config; verify the current Cloudflare price; reviewed every 3 months and shown on screen). No free quota (decided). If mana is short, new works and uploads are refused (`MANA_SHORT`); posted works stay; 30-day grace, then the owner decides what to delete, never silent deletion. Cost basis: R2 has no egress fee and cost is linear in stored GB, so the fee covers it plus 8% at any scale. **The core never converts media.** The app's export (and the server's own generators) produce the preset; the core validates it at `POST /v1/media/:id/complete` by probing the file (ffprobe-style read, no re-encode) and rejects with `BAD_MEDIA_PRESET` (which field failed) or `FILE_TOO_LARGE` (the hidden safety cap, 200 MB). The stored size is the uploaded size. Presets (first proposal; numbers follow what the old system already uses in `SH/config.ts` `MEDIA_POLICY`, `S/media/transcode.ts` and `S/mv/render.ts`; owner/engineering confirm):

| Kind | Preset (accepted) | Already in the old system |
|---|---|---|
| video | container mp4 (faststart), H.264 (main/high), yuv420p, AAC audio, shorter side <= 720 px, <= 30 fps, video bitrate <= 1.5 Mbps (maxrate), audio <= 96-128 kbps, duration <= 60 s by default (per kind up to 180 s for MV, `MV_MAX_SECONDS`) | `MEDIA_POLICY.video` (720, 1500k, 96k, 60 s), MV render 720 px at 24 fps H.264 (`mv/render.ts`), upload re-encode (`media/transcode.ts`) |
| image | WebP (or JPEG), longer side <= 1600 px, no EXIF/GPS | `MEDIA_POLICY.photo` (1600, quality 80), done server-side today by `sharp` |
| audio (songs, radio, voice) | AAC in mp4/m4a (or mp3/opus), <= 160 kbps, <= 30 min (`CLIP_AUDIO_MAX_SECONDS`); a voice message <= 3 MB (`VOICE_MAX_BYTES`) | `mix.ts` writes AAC 160k; songs stored as audio/mp4 or audio/mpeg; recordings from `MediaRecorder` (`useRecorder.ts`) in webm/mp4 |
| poster/cover | WebP, <= 480 px square thumbnail or 1024 px cover | poster 480 px (`mv/render.ts`), generator output 1024 px |

The old upload path DOES convert (photos to WebP 1600, videos to 720p H.264 1.5 Mbps, trimmed) and allows imports through the Bluena clip sheet (`CLIP_MAX_BYTES`: photo 25 MB, video 100 MB, audio 30 MB, file 20 MB; `MEDIA_POLICY.video.maxUploadBytes` 120 MB). The core drops the conversion and the import door (see OPEN-QUESTIONS Batch B). Imported videos, if ever allowed, must be re-encoded to the preset on the device before upload.
Rules: key always contains `ownerId`, so deleting a user = list+delete the prefix (fast, provable). The DB row is the authority; an object without a row is swept. No raw public URL stored in a work; URLs are derived (`R2_PUBLIC_BASE` + key) or signed for sold works (the trailer is public 15 s, the full file is signed per buyer, 10 min). 

## 5. Money flow

```
 buyer's card -> [Stripe] -> charge (JPY, test mode in core-test)
        |                         (Stripe cannot take 8 yen alone: the minimum JPY charge is about 50 yen — verify —
        v                          so buying works from a prepaid balance is required, not optional)
   mana_gem(buyer) +N mana               ledger: reason 'gem_purchase', ref charge id
        |
        |  POST /works/:id/purchase  (ONE transaction, accounts locked in id order)
        v
   mana(buyer) -8.0 ----> earnings(seller) +7.36 yen     ledger: 'work_purchase' / 'work_sale'
                    \--> platform +0.64 yen (8% gross)    ledger: 'work_fee'
                         (of which the card fee ~0.29 was paid to the card company when the gem was bought; OBOLO keeps ~0.35 = 4.4%)
   purchases row (UNIQUE buyer+work)  + events row
        |
   month end: seller requests payout (>= minimum, after hold) -> operator approves -> bank transfer
        v
   earnings(seller) -amount - payout fee   ledger: 'payout'  -> payouts row 'paid'
```
Rules inherited from `@obolo/ledger` §3.2 (legal architecture, keep): mana is spend-only, non-redeemable and never moves to another user; earnings are the only money that can leave, and only by payout. Mana is an own-service prepaid instrument (自社専用, 自家型前払式支払手段; legal review L2, L10, L12).
- **Fee (DECISIONS #12)**: `MARKET_FEE_BPS = 800` (8% gross, incl. the card fee ~3.6%): seller 92% = 7.36 yen, platform 0.64 yen of which about 0.29 is the card fee and about 0.35 (4.4%) stays with OBOLO. ONE constant in `packages/core-types`, used by purchase, sales views, payout and tests; it matches the old `@obolo/ledger` `PLATFORM_FEE_BPS` (800); the old `POUCH_FEE_BPS_DEFAULT = 0` is retired and not ported. Precision: 0.01 yen per sale (hundredths); payouts round down to whole yen; the bank fee is covered by the minimum payout 3,000 yen (monthly, after the 14-day hold).
- **Hold**: earnings become payable 14 days after the sale. Payout is monthly; `earnings.available` (past the hold) vs `pending` (inside the hold) vs `paid out`. The buy screen states: 「作品がある間だけ観られる。作った人が消したら、観られなくなるよ」 (the right to view lasts while the work exists), DECISIONS #3.
- **Seller leaves / deletes a work that was bought** (decided, DECISIONS #16: the buyer gets the full price back in mana; the seller's UNPAID earnings drop by the creator share, 7.36 yen per 8 yen; OBOLO reverses its own 0.64 yen; the card-fee part, about 0.29 yen, is not recovered; paid-out amounts are never clawed back) the work is deleted and buyers lose the right to view it. Mechanics per purchase: the buyer gets the full 8 mana back (`refund` entry), the seller's pending/available earnings are reduced by 7.36 yen, OBOLO reverses its own 0.64 yen; if the seller's unpaid earnings are not enough for a purchase, that purchase is not refunded (newest purchases first); amounts already paid out are never clawed back. This replaces the earlier "refund from the platform" idea (risk of paying twice). Legal-review item L6.
- **Operator refunds** (mistakes, fraud) within 14 days, manual at first, same ledger entries.
- **Test mode**: `provider='test'` charges (no card), `test=true` on charge/purchase rows, separate DB `core-test`, a banner in the web, payouts mark `bank_ref='TEST'`. The ledger code path is identical to real mode (only the provider adapter differs). `accounts` of `kind=test` users cannot exist in the real DB.
- **Invariants checked nightly and in tests**: sum of ledger deltas = account balance; each purchase has exactly 3 entries (buyer mana -8.0; seller earnings +7.36 yen; platform +0.64 yen; the two yen entries sum to the 8-yen price); no negative mana; hash chain intact.
- **Daily buy limit** 88 per user (abuse guard, same value as the old `POUCH_BUYS_PER_DAY`); **trailer** 15 s (the old `POUCH_TRAILER_SECONDS`) for priced works.

### Structure (DECISIONS #14, #15): own-service mana, creator earnings in cash
- **Mana is own-service only**: not transferable, not cashable, not refundable except as law requires; one currency in the UI (1 mana = 1 yen; a work costs 8 mana). Two buckets: `mana_monthly` (resets each month) and `mana_gem` (no expiry in the test); spend order monthly first, then gem; monthly mana may buy works in the test, with the config switch `MONTHLY_MANA_BUYS_WORKS` (default on) to restrict to gem mana if legal review requires.
- **Buying a work consumes mana** for the right to view; OBOLO is the merchant of record for that right and the creator gets a revenue share: `earnings` +7.36 yen (92%), platform +0.64 yen. Earnings are a separate yen ledger, not transferable, not convertible to mana at first, paid out monthly (min 3,000 yen, 14-day hold, whole yen rounded down, identity check by the payment provider). No mana ever moves to another user.
- **Seller display**: the sales view shows 「8円が売れた / 手数料 −0.6円 / 入金 約7.4円」 (stored 0.64 / 7.36).
- **Terms and tax implications**: creators accept a revenue-share agreement (the platform pays a reward); buyers' terms say the right to view lasts while the work exists; consumption tax applies to the sale of the right to view and the invoice system (インボイス) must be handled for OBOLO's sales and for creator payments; see L10-L12 and L5.
- Old `S/pouch` naming ("pouch") is retired in favour of "mana".

## 5a. Mana: plan, gems, making cost, storage fee (DECISIONS #7, #8)
```
 88 yen/month plan --webhook--> storage fee of the month FIRST (mana_monthly, then mana_gem) -> reset mana_monthly -> grant +88.0 mana
 Mana Gem 88 / 888 / 8888 yen --webhook--> mana_gem +88.0 / 888.0 / 8888.0 (tenths: 880 / 8880 / 88880)
 making:  price = ceil( cost_yen / (1 - fee) x 1.08 x 10 ) / 10 mana   (spend monthly first, then gems; job fails -> refund entry)
 storage: ceil( avg GB x unit ) mana at month end / renewal   (unit about 2.5 mana per GB-month)
 work purchase: -8.0 mana from the buyer  -> seller earnings +7.36 yen, platform +0.64 yen (section 5)
```
- The 8% basis is decided: the payment processing fee is part of cost, then 8% is added (`fee` = 0.036 for Stripe cards today, `STRIPE_FEE_RATE`; KOMOJU methods have their own rates, to be put in config). One mana therefore buys about 1/1.12 = 0.89 yen of real cost.
- Precision: integer tenths everywhere; rounding up to 0.1 as in `SH/manaPrice.ts`.
- No carry-over: at each renewal `mana_monthly` is zeroed by an `expiry_reset` entry and 88.0 granted. Gems are untouched (L8 open).
- Ledger scope: ONE ledger in core; the old system's mana balances are ignored/reset (DECISIONS #8). Port sources: `SH/manaPrice.ts` (price rule with tenths), `S/wallet/ledger.service.ts` (spend/refund/tenths), `S/wallet/mana-chain.ts` (hash chain), `S/billing/*` (Stripe/KOMOJU gem checkout, webhooks, subscription), `SH/storage.ts` + `S/storage/*` (old Bluena storage tiers: included GB, 7-day grace, `STORAGE_*` config) as ideas only; the new rule is the metered fee.
- Integration risk (M2): the generators (images, songs, movies, voices) live in the old API and charge the OLD mana inside their services. The core must call them through an internal route that does not charge (service token plus a `noCharge` scope), record the model cost in `cost_events` (their `gen_costs` logging exists), and charge in core mana. Until that route exists nothing can be made from the core. Estimate 3-5 days inside M2.
- Market side (DECIDED, #12): 8% gross commission including the card fee (about 4.4% net); making side: cost incl. card fee plus 8%. Both never lose money.

## 6. Age rules (all flagged legal-review, R-OPEN-13; the core only has the slots)
| # | Item | Current conflicting sources | Core behaviour until reviewed |
|---|---|---|---|
| L1 | plaza visibility by age | R-DATA-17: under 15 always ダチのみ; 15-17 start with ダチのみ on, open with a guardian; 18+ free | store `age_band`; enforce only "under 15 => ダチのみ forced on"; the guardian flow is NOT built |
| L2 | mana = own-service prepaid instrument; earnings as payable; payout | `@obolo/ledger` header (自家型前払式支払手段, no 資金移動業), `docs/地球の銀行_調査メモ.md` | architecture kept; lawyer must confirm before M5 |
| L3 | who may buy / sell | `SH/pouch.ts`: buy from 13, sell 13-15 only with guardian; monthly caps 888 / 8,888 yen; R-DATA-17: "same idea" for 8 yen | **real-money buy/sell = 18+ only** at M5 launch (recommendation); test mode has no age gate |
| L4 | guardian consent method, age verification method | `users.guardian_consent_*`, `pouch_state.guardian_consent_at` (self-declared today) | not built; `birth_year` is self-declared, never trusted for money beyond the rule above |
| L5 | tax, invoice (インボイス), 源泉, 特商法 page | `/tokushoho` exists for subscriptions | before M5 |
| L6 | deleting a work that others bought; refunds only from the unpaid balance; the buy-screen wording | owner rule 2026-12-20 (DECISIONS #3, #16; supersedes `user-data-model.md` §7 #1 'open') | implement as stated in §5 and §7; lawyer to confirm before M5 |
| L10 | (a) Does the structure avoid funds-transfer licensing (資金移動業)? Mana is own-service prepaid, never moves between users; the creator is paid by OBOLO a reward (revenue share) in yen from OBOLO's own sales of the right to view | DECISIONS #14, #15 | lawyer's opinion before M5; the design keeps mana non-transferable and earnings a separate, non-convertible ledger |
| L11 | (b) Seller-of-record: wording of the creator revenue-share agreement and the buyer terms (right to view only while the work exists); consumption tax on the sale and on the reward; qualified invoice (インボイス) issuing and receiving; withholding obligations toward creators | DECISIONS #15 | contract templates, tax adviser; invoice numbers for creators or a statement that OBOLO issues on their behalf |
| L12 | (d) Under-18 buying and selling; monthly mana validity: monthly mana under 6 months may be exempt from the prepaid-instrument notification; gem mana without expiry may need notification once the unused balance passes the legal threshold (`@obolo/ledger` `PREPAID_FILING_THRESHOLD_JPY` 10,000,000 and alert 8,000,000 already exist) | DECISIONS #14, L3, L8 | gems do not expire in the test; watch the threshold from day one; lawyer decides before M5 |
| L9 | Bati replies use an external model; chat content with Bati is sent to an outside service | owner 2026-12-20; `S/buddy`, `@obolo/ai` | terms of use and privacy notice naming what is sent and to whom, provider retention/training terms; do not send other people's 1-1 or group chat to the model unless a user starts a Bati chat about it |
| L8 | do Mana Gems expire? monthly mana resets each month (owner decision); prepaid payment instrument rules (前払式支払手段, Payment Services Act) and consumer-law display of expiry | owner: monthly mana does not carry over; gems unreviewed | gems do NOT expire in the test; the lawyer decides before M5; show the reset date on screen either way |
| L7 | personal data of minors (heads/faces) | `user-head-pipeline.md`, privacy docs | viewer-relation check on head endpoints; nothing more |

## 7. Delete user = delete works
`DELETE /v1/me` (after a confirm step) runs a registry of per-domain delete handlers (the idea of `user-data-model.md` §3), in this order:
1. mark `users.status='deleted'` (reads return 404 immediately; old API session refused via its existing `deleted:<id>` flag).
2. works: hard delete rows + media (prefix delete in R2). For works that have purchases, run the §5 rule first (the §5 mechanics: buyer gets the full price back in mana, the leaver's unpaid earnings drop by 7.36 yen per purchase, OBOLO reverses 0.64, paid-out amounts are not clawed back), then delete.
3. collects, folders, plaza, friendships, head assets, media: hard delete. Others' collects of the deleted user's works are removed with the works.
4. money rows (`ledger_entries`, `purchases`, `charges`, `payouts`) are kept for the legal retention period with `user_id` replaced by a tombstone id; what remains of the unpaid earnings after refunds is paid out per terms (owner + legal).
5. Registry test: a table with a `user_id` column that is not in the registry fails CI.

## 8. Mapping of `user-data-model.md`
| `user-data-model.md` | Core |
|---|---|
| §2 ids (`userId`, `planetId`, `plazaId`, `workId`, `ringId`) | §3 (adds UUIDv7 rule, versions) |
| §3 registry | §7 registry with delete handlers, same test idea |
| `plazas (user_id, planet, lock, oshi_json, rings_json, ...)` | `plazas` (the switch moved to `users.friends_only`, as decided) |
| `users.plaza_lock`, `users.settings_json` | `users.friends_only`, `users.member_color`, `users.settings` jsonb (frame shape) |
| `bluena_saves + planet, folder, stars` | `collects` + `folders` |
| works adapter `works(user, planet)` over old tables | not needed for new data; read-only legacy adapter for Jupiter/Mercury history only (§10 step 7) |
| §4 real `PlazaProvider` shape | `GET /v1/plazas/:userId/:planet` identical shape |
| §5 migration steps 1-7 | replaced by milestones M1-M5 below (steps 1 and 7 become "do not touch old tables") |
| §7 owner decisions #1 delete works, #2 one ダチのみ switch, #3 per-work dachi dropped | adopted as is; #4 deliveries/old characters stay frozen |
| NPC `users.kind='npc'` | adopted (`users.kind`) |
| oshiTrees later | out of scope |

## 9. Web adapter plan (swap mocks behind a flag, no big bang)
Flag: `NEXT_PUBLIC_CORE_URL` (empty = mocks, exactly today's behaviour) AND per-session override `?core=1|0` for labs. Build-time default off. A single module `apps/web/lib/core/` holds everything:
- `client.ts` (fetch + token + idempotency + error codes), `types.ts` (zod DTOs from `packages/core-types`).
- `corePlazaProvider: PlazaProvider` — implements the existing interface in `lib/planet/plazas.ts` (`list/get/ofWho`); `ofWho(who)` resolves through a figure->userId map filled by `list`. `get()` is async upstream today? It is sync in the mock: the adapter keeps a small cache and a `prefetch(userId, planet)` called when a plaza/friend figure appears (the visit wipe already waits for `sceneReady`, so the fetch hides under it).
- `coreContentProvider: ContentProvider` for `lib/showtime/types.ts` (`load(ctx) -> {dachi, oshi, oshiTree}`) replacing `jupiterMockProvider` and the Jupiter-borrowing in `lib/planet/providers.ts` for Jupiter and Mercury only.
- `coreCollectStore` replacing `lib/interior/store.ts` `obolo.bluena.inbox` and rings (`obolo.interior.rings.v1.me`); first run uploads existing localStorage once, then the server is the source and the keys are removed.
- Core DTO for a work **is** `WorkRef` (`lib/planet/work.ts`) plus `price` and `state`, so `fromSkyPost`, `fromOshiPost`, `fromInteriorWork` adapters disappear instead of multiplying.
- Guarded by tests: the same provider contract tests run against the mock and against core's test server (contract test file shared).
- Planets other than Jupiter/Mercury keep `jupiterMockProvider` (paused, untouched).

## 10. Observability
- Structured JSON logs with `requestId`, `userId` (hashed prefix, never name/address), route, ms, error code. Cloud Run + Cloud Logging; alerts: 5xx rate, p95 > 800 ms, ledger verify failing, webhook failures, purchase transaction retries.
- `events` table for business events (publish, recall, collect, purchase, refund, payout state, delete-me) for audit and later analytics; no keeper identities exposed to creators.
- Money dashboard (operator only): charges, purchases, earnings pending/available, payouts due; reconciliation job nightly (ledger sum vs balances vs provider report).
- Test data: `kind=test` users and works are filterable and purged by one command in `core-test`.
- Backups: Cloud SQL automated + PITR on; restore drill before M4.

## 11. Staged plan

| M | Goal | Scope | Effort (one engineer + Claude) | Risk | Testable without real money? |
|---|---|---|---|---|---|
| **M1** data + plaza read (Jupiter, Mercury) | `apps/core` skeleton, DB, auth bridge, `users`, `friendships` mirror, `works`/`media`/`plazas`/`head_assets` read side, seed 6 test users with real uuids and 12 works each, `GET plazas/*`, works feeds, contract tests, web flag + `corePlazaProvider` + `coreContentProvider` | 8-12 working days | Medium: auth bridge to old API, figure->userId mapping, perf of first plaza paint | Yes, everything (no money) |
| **M2** Moon create + publish | media upload, `POST works`, versions, post (planet from kind, posted once, 88 h derived), take back, check, Moon UI calls core for Jupiter art and Mercury song only; **plus the mana ledger (monthly grant by the test provider, spend on making at cost x 1.08 in tenths, storage fee job) and the no-charge route to the old generators** (§5a); old job services produce files | 12-17 days | High: connecting old generators to core media and bypassing their old mana charge; the ledger must be right before anything is made | Yes (use generator stubs in CI, real generators in a manual run) |
| **MC** chat (see §13) | 1-1 + group + Bati chat storage, unread, history list, Moon friend ring data, port of the voice/work message kinds | 12-18 days | High: real-time, moderation, a big old surface to port; start after M1, parallel to M2/M3 | Yes (no money) |
| **M3** collect + kept | `collects`, `folders`, rings write, localStorage upload-once, Bluena inbox on server, internal keep counts for oshi 44 | 5-7 days | Low-medium: migration of browser data, idempotency | Yes |
| **M4** buy + payout in test mode | Mana Gem purchase and the 88-yen subscription through the payment provider (Stripe test keys first; port of `S/billing`), `charges` with the `test` provider, earnings account and the 8-mana purchase, purchase transaction, owned, private sales page, payout request/approve (manual, `TEST`), invariants job, reconciliation | 10-14 days | High (money correctness) but contained by invariants and the test env | **Yes: entire flow with fake money**; Stripe test keys optional for the charge webhook path |
| **M5** real money | Stripe live for charge, bank payout process, 18+ gate, terms/特商法/インボイス, refund policy live, legal sign-off L1-L12, staged rollout (10 users) | 10 days + legal lead time (weeks) | Highest: legal, tax, support | No: needs a real card and real bank transfer by design; use ¥8 purchases between your own accounts first |

Order dependency: M1 -> M2 -> M3 and MC (after M1) can overlap (M3 needs works); M4 needs M2; M5 needs M4 + legal. Nothing in M1-M4 touches the old API or the old DB except the read-only auth call. Exit criteria per milestone: contract tests green against mock and core, no console errors in the lab flows on iPad, rollback = flag off.

## 12. Former open technical points (all decided)
1. Moon creation costs mana in core: yes, from M2 (DECISIONS #7, #8; the old system no longer charges for core-made works).
2. Login/subscription: login and sessions stay old, the subscription and gems are core (DECISIONS #8, #9).
3. NPC/test users: seeded by script, labelled `kind=test`; NPC parked (OPEN-QUESTIONS Q21).

## 13. Chat (the Moon's main feature)

UI in `MOON-UI.md`. This section is the server side. Today's chat is split: 1-1 and groups on `dachi_messages` (voice-centred: a recorded voice cleaned on the device with the transcript as caption, or a work card, or words, or a 📎 file), an older `dm_messages` (text / voice), Bati chat on `bati_rooms` + `bati_talk_messages` (kept 88 days, purge in `S/moon/talks-purge.service.ts`), plus `buddy_*`, `call_sessions`, `deliveries`, story characters as members. Calls and Earth comms (`docs/earth-comms.md`, Firebase on the web) are separate.

### 13.1 What from the old chat is ported or rewritten
| Old part | Where | Decision |
|---|---|---|
| Group rules: max 8 members, name <= 20, admin = maker, invite own ダチ, leave, last one leaves = gone, blocked people never seen | `SH/dachiGroup.ts` (`GROUP_MAX_MEMBERS`, `GROUP_NAME_MAX`) | PORT the rules (copy constants and tests into `core-types`) |
| History order: newest first, pages of 20 (`DACHI_HISTORY_PAGE`, `historyOrder`, `historyPage`) | `SH/dachiVoice.ts` | PORT (pure, tested) |
| Per-member read marker for groups (`dachi_group_members.read_at`), 1-1 `read_at` per message | schema | REWRITE as one `read_state` per (user, thread): simpler unread counts |
| Message kinds voice / work / words / file | `dachi_messages.kind`, `work_json` | PORT kinds `text`, `voice`, `work` (a work reference = `work_id`, not a JSON copy), `image`; `file` later |
| Voice message pipeline (device-side cleaning, transcription caption) | `W/lib/dachi/voiceSend.ts`, `cleanTake.ts`, `S/dachi/voice-draft.service.ts` | KEEP as a client feature; core only stores audio media + caption |
| Reactions, kept (marks) | `talk-reactions.ts`, `kept.ts` | LATER (not in MC) |
| Story characters as members (kimorin/mikie/misako), `character`, `lineId` | `dachi_messages.character`, `S/dachi/*` | NOT ported (story, frozen) |
| `dm_messages` (older 1-1) | schema | FREEZE (two 1-1 stores exist today; the core has one) |
| Bati chat store + 88-day retention | `bati_rooms`, `bati_talk_messages` | REWRITE as thread type `bati` in the same tables; Bati's brain (`S/buddy`, `@obolo/ai`) stays a black box called by the Moon screen; the draft work it makes goes into core `works` unposted |
| Voices / cute voice / tune | `S/dachi/*voice*` | FREEZE |
| Block / report | `user_blocks`, `user_reports` | PORT as core `blocks` (already in §1) + `reports` |

### 13.2 Data model
| Table | Fields | Notes |
|---|---|---|
| `threads` | `id`, `type` (`dm`\|`group`\|`bati`), `name` (group), `created_by`, `last_message_at`, `last_message_id`, `deleted_at` | `dm` thread is unique per user pair (`pair_key = min(a,b):max(a,b)` UNIQUE); `bati` thread one per (user, `topic`) |
| `thread_members` | `(thread_id, user_id)`, `role` (`member`\|`admin`), `muted`, `joined_at`, `left_at`, `last_read_message_id`, `unread_count` (denormalised, updated in the send transaction) | unread = a counter per member; the Moon badge sums it |
| `messages` | `id` (UUIDv7: orders itself), `thread_id`, `sender_id` (null for Bati), `kind` (`text`\|`voice`\|`image`\|`work`\|`system`), `text`, `media_id`, `seconds`, `work_id`, `mood` (for the chat effect), `created_at`, `deleted_at` | sender cannot edit; delete = tombstone |
| `reports` | `id`, `reporter_id`, `message_id`/`user_id`, `reason`, `state` | feeds the operator list (port `S/admin/reports.controller.ts`) |

Friend ring on the Moon (`MOON-UI.md`) needs, per friend, `last_message_at` and `unread_count` of the dm thread: one query joining `friendships` and `thread_members` (index `(user_id, last_message_at DESC)`).

### 13.3 API
| Need | Endpoint |
|---|---|
| friends ring | `GET /v1/me/moon/friends?cursor=&limit=12` -> `[{userId, displayName, chibi, lastChatAt, band:'near'\|'mid'\|'far', unread}]`, nearest first, cursor streams more as the player walks out |
| history list | `GET /v1/me/threads?q=&unread=1&cursor=` (search by name and by message text for the user's own threads; group chats flagged `type=group` with up to 5 member heads) |
| open a thread | `POST /v1/threads/dm` `{friendId}` (get-or-create), `GET /v1/threads/:id/messages?before=&limit=30` (newest first; the client resumes at `last_read_message_id`) |
| send | `POST /v1/threads/:id/messages` (Idempotency-Key; text/voice/image/work) |
| read | `POST /v1/threads/:id/read` `{upToMessageId}` |
| groups | `POST /v1/threads/group`, `PATCH /v1/threads/:id`, `POST/DELETE /v1/threads/:id/members`, `PUT /v1/threads/:id/mute` |
| live | `GET /v1/stream` (Server-Sent Events: new message, unread change, typing) with a polling fallback `GET /v1/me/threads/changes?since=`; WebSocket only if SSE proves insufficient |
| moderation | `POST /v1/reports`, blocks via the `blocks` endpoints; a blocked pair sees no messages of each other (rule from `dachiGroup.ts`) |
| Bati | `POST /v1/threads/bati/messages` is a thin call into the existing Bati service; its reply is stored as a `messages` row (sender null) |

### 13.4 Retention, privacy, safety (decided, DECISIONS #10)
Recommended: 1-1 and group messages kept 400 days then purged (same job pattern as the Bati 88-day purge); Bati chat kept 88 days (existing rule, `docs/privacy/room-bookmarks.md`); deleting the account deletes the user's messages (tombstone text for the other side's context is not kept; groups show 「いなくなったダチ」). Message text is not read by operators except through reports. Images in chat go through the same media check as works. Chat is only between mutual ダチ and group members (no strangers), which keeps the moderation load small; under-15 rules (L1) apply to who may be added.

### 13.5 Cost and risk
- Storage and DB cost are small (text rows). Voice and image media dominate: the metered storage fee in mana (DECISIONS #7) and the 24 h upload cleanup.
- Real-time: SSE on Cloud Run needs `min-instances >= 1` and request timeouts raised to 3600 s; or polling every 5-10 s while a chat is open (cheaper, good enough for the first release). Recommendation: polling first, SSE in a later step.
- Risks: porting message kinds without losing the voice-clean pipeline; unread counters drifting (mitigated by recompute-on-open and a nightly check); moderation of images and text (reports + blocks + operator list before launch); two chat stores running in parallel during migration (old chat frozen read-only, new threads start empty: no data migration, DECISIONS #10).
- Effort: 12-18 days (milestone MC above), about half of it the Moon UI wiring.

## 14. Login, sessions, IDs (DECIDED 2026-12-20, owner accepted the recommendation; sign-up stays invite-only for the 300-person test, open sign-up is a later question)

### 14.1 What the old system already does (reuse through the token bridge)
| Piece | Where | State |
|---|---|---|
| Email one-time code: 6 digits, stored hashed (`otp:<email>`), valid 10 min, max 5 tries then the code is deleted, rate limits (code requests 20/h per IP, 5 per 15 min per email; verify 60/h per IP) | `S/auth/auth.service.ts`, `auth.controller.ts` (`request-code`, `verify`, `logout`), `S/common/rate-limit.ts` | works; core reuses it as is |
| Session: random 256-bit bearer token in Redis `sess:<token>` -> userId, 30 days (`SESSION_TTL_DAYS`); suspended (`susp:`) and deleted (`deleted:`) flags checked on every request | `S/auth/auth.guard.ts`, `S/infra/kv.ts` | works; the core bridge verifies this token |
| Email sending | `S/infra/email.ts`, `EMAIL_DRIVER=console|resend` | needs the real driver and a verified sender domain |
| Handle: unique text, `HANDLE_TAKEN` check on profile update | `S/users/users.service.ts` | exists, but no format rule, no change limit, no reserved words |

### 14.2 What is missing for a money app
1. **Open sign-up.** Accounts are created only from invitations today (`NOT_INVITED`); the owner wants email registration as the first step. `requestCode` also reveals whether an email is known (placeholder P-INV-3): must become silent (same answer for known and unknown emails).
2. **Passkeys.** Only a placeholder (P-AUTH-1) because the relying-party domain is not final: needs the final domain first.
3. **Step-up re-verification** (a fresh code or passkey within 10 minutes) before money actions: none exists.
4. **Email change** and **payout destination**: no flow exists (nothing found in `S/auth` or `S/users`).
5. **Session list and "log out everywhere"**: sessions are keyed by token only, no per-user index; needs a `sessions` table or a per-user set in Redis.
6. **Lockouts/alerts**: per-IP/email rate limits exist; no per-account lockout, no security email alerts.
7. Handle rules and change limit; display name stays free text.

### 14.3 Proposed design (pending owner)
- **Login = email + one-time code by email (no passwords) + optional passkey (Face ID / Touch ID).** No password means nothing to steal or reuse; passkeys resist phishing.
- **Step-up before money actions**: buying with real money (charge), payout request, change of payout destination, change of email. Re-verify with a code or a passkey; valid 10 minutes, per action class. Small 8-yen purchases from the existing pouch balance do not need step-up (the money was already put in with a step-up); a daily spend ceiling applies.
- **Email change**: needs a confirmation from the OLD address (link/code) and the NEW address (code), then a 72 h notice email to the old address with an undo link; during those 72 h payouts are held.
- **Payout destination change**: 72 h cooling period with an email alert to the account email; payouts to the new destination start after it.
- **Sessions**: a device list (name, first/last seen, coarse place) and "log out everywhere"; sessions older than 30 days expire; a new device login sends an email.
- **Rate limits and lockouts**: keep the existing limits; add a per-account lockout after repeated wrong codes (15 min), and a lockout alert email.
- **Recovery never bypasses these**: lost access to the email = manual operator process with identity checks and the same 72 h cooling; no "skip the code" path.
- **Sign-up for the test**: invite-only (the old `NOT_INVITED` rule stays, but unknown emails must get the same silent answer); open sign-up later.
- **IDs**: hidden internal uuid (system made, never shown) + a public display name (duplicates allowed) + an optional unique **handle** chosen by the user for finding ダチ: lowercase letters, digits, underscore, 3-20 chars, changeable at most once per 30 days, reserved words blocked (admin, obolo, support, ...), old handles are not reused for 90 days. The old `card_token` link keeps working for inviting.
- Core `users` gets `handle` + `handle_changed_at`; step-up state lives in Redis (`stepup:<userId>:<class>` with TTL).
- Effort: the core can reuse code login on day one (0 days); step-up + session list + email-change + payout cooling are part of M4 (about 5-7 extra days); passkeys need the final domain, planned for M5.
