# Moon-core: first design proposal (2026-12-20)

Status: PROPOSAL. Nothing built. Inputs: `INVENTORY.md` (this folder), `design/spec/user-data-model.md` (2026-12-19, owner decisions in its §7),
`design/spec/visit-plaza.md`, `design/RULEBOOK.md` (R-DATA-15/16/17, R-OPEN-13), `design/DECISIONS-LATEST.md`, `design/pouch/DESIGN.md`.
Scope: Moon (make, private store) + plaza data + collect + 8-yen buy + payout, wired first for **Jupiter and Mercury only**.

## 0. Principles
1. **One source of truth per concept.** One `works` table, one `media` table, one `collects` table, one `ledger`. No copies between stores.
2. **Own deployable, own database.** New service `apps/core` (Cloud Run Tokyo, its own Postgres DB `obolo_core`, its own migrations folder `apps/core/migrations`). It never writes to the old DB and the old API never writes to it. Because the old branch auto-deploys to production (INVENTORY D1), core has its own workflow `deploy-core.yml` (manual + tag only) and a separate `core-test` environment with its own DB so test money cannot mix with real money.
3. **Same stack, smaller surface**: TypeScript, zod DTOs, Drizzle + Postgres 16, Cloud Run, R2 for files, Upstash Redis only if rate limits are needed. About 12 tables. Reuse pure code that is already good: `packages/ledger` (flow rules, idempotency keys, `splitRevenue`), `packages/media` (R2 backend), `SH/flying.ts` 88-hour maths (copied into `packages/core-types`, not imported from the 200-file `shared`).
4. **Identity stays old for now.** Core trusts the old API's session: it verifies the bearer token against the old `GET /auth/me` (cached 60 s) and uses the same `users.id` uuid. Core keeps its own `users` row (id, handle, display name, age band, lock, colour, kind). Login, OTP, Stripe subscriptions stay in the old API until the owner decides to move them.
5. **Story is outside.** No story/onboarding table, field or endpoint in core. A frozen legacy bridge may read it later; core never depends on it.
6. **Server decides, client renders.** Time (88 h), relation (self/dachi/guest/blocked), price, fee: server only.
7. **Counts of keeps are internal.** No endpoint returns who kept or how many kept a work (rule: no ranking, creators never see keepers).

## 1. Entities (one table each)

Ids: UUID. Users keep the old uuid v4. Everything new is **UUIDv7** (time-sortable, good index locality). Money in integer yen. Times `timestamptz` UTC.

| Entity | Table | Key fields | Notes |
|---|---|---|---|
| User | `users` | `id` (= old users.id), `handle`, `display_name`, `birth_year` (int, nullable), `age_band` (generated: `u15`,`15-17`,`18+`; nullable = unknown), `plaza_lock` (`open`\|`friends`), `member_color` (8 ids), `kind` (`member`\|`npc`\|`test`), `status` (`active`\|`deleted`), `current_head_version`, `created_at` | ONE lock for all planets (decision 12/19). `ageClass` is never sent to other clients. |
| Friendship | `friendships` | `(user_id, friend_id)`, `status` (`requested`\|`mutual`), `created_at` | needed for the relation. M1: read-only mirror filled by a sync job from old `follows`; later the source. Blocks: `blocks (blocker_id, blocked_id)`. |
| Media | `media` | `id`, `owner_id`, `kind` (`image`\|`audio`\|`video`\|`model`), `mime`, `bytes`, `sha256`, `storage_key`, `state` (`pending`\|`ready`\|`deleted`), `meta` jsonb (w, h, seconds, poster_media_id) | immutable once `ready`. A work refers to media by id only, never a raw URL. |
| Work | `works` | `id`, `owner_id`, `kind` (8: `art voice song radio book video model3d game`, = web `WorkKind`), `title`, `cover_media_id`, `current_version`, `tags` text[], `category_id`, `state` (`private`\|`published`\|`removed`), `planet` (null when private), `published_at`, `fly_until` (= published_at + 88 h), `pinned` bool, `price_yen` (0 or 8), `check_state` (`unchecked`\|`ok`\|`held`), `created_at`, `deleted_at` | the Moon copy and the planet copy are the SAME row; "飛ばす" = `state=published, planet=x`. `kind` is fixed at creation. Looks/bati/lookup (Moon kinds that are not works) are NOT works: they are `head_assets`/profile, kept in the old system until the owner says. |
| Work version | `work_versions` | `(work_id, version)`, `media_refs` jsonb `[{role, media_id}]`, `payload` jsonb (lyrics, pages, game entry), `origin` jsonb (thread/talk ids), `created_at` | edit = new version (old ones kept for the Moon's 戻す). `works.current_version` points at one. A buyer buys the work, not a version: they play `current_version`. |
| Plaza | `plazas` | `(user_id, planet)`, `rings` jsonb `[{id,name,order,workIds}]` (the `rings.v1` shape), `oshi` jsonb (<= 8 `{categoryId, word}`), `form` jsonb, `version` int, `last_visit_at`, `updated_at` | lazy: no row until written; every user has one on every planet (R-DATA-15). Growth stage is computed (`works count`), never stored. |
| Folder | `folders` | `id`, `user_id`, `planet`, `name`, `order` | max 8 per user per planet; each up to 88 collects (DECISIONS-LATEST §2). |
| Collect / Kept | `collects` | `(user_id, work_id)`, `planet` (where met), `folder_id` null = 未整理 inbox, `stars` 0-3 (private marker, not a rank), `source` (`plaza`\|`sofa`\|`visit`\|`trip`), `collected_at` | the ONLY keep store. Keeping is final (no undo). Works with `price_yen > 0` are never kept by a tap (purchase instead). |
| Purchase | `purchases` | `id`, `buyer_id`, `work_id`, `seller_id` (snapshot), `price_yen`, `fee_yen`, `seller_yen`, `status` (`paid`\|`refunded`), `test` bool, `idempotency_key`, `created_at` | UNIQUE `(buyer_id, work_id)`: never bought twice; seller cannot buy own. |
| Ledger | `ledger_entries` | `id`, `account_id`, `delta_yen`, `balance_after`, `reason`, `ref_type`, `ref_id`, `idempotency_key` UNIQUE, `seq`, `prev_hash`, `hash`, `created_at` | append-only; port of `mana_ledger` with the hash chain (`S/wallet/mana-chain.ts`) and `assertFlowAllowed`. |
| Account | `accounts` | `id`, `user_id` null for platform, `type` (`pouch`\|`earnings`\|`platform`\|`payment_clearing`), `balance_yen` CHECK >= 0 (not for clearing), `updated_at` | `pouch` = prepaid balance the buyer spends (spend-only, non-redeemable, never to another user); `earnings` = seller revenue (payable). |
| Payout | `payouts` | `id`, `user_id`, `amount_yen`, `fee_yen`, `status` (`requested`\|`approved`\|`paid`\|`failed`\|`cancelled`), `period`, `bank_ref`, `created_at`, `paid_at` | M5 only. Created by the user, approved by the operator (admin), paid manually or via provider. |
| Charge | `charges` | `id`, `user_id`, `provider` (`stripe`\|`test`), `provider_ref`, `amount_yen`, `status` (`open`\|`paid`\|`failed`\|`refunded`), `test` bool | チャージ (pouch top-up). Webhook-driven, idempotent on `(provider, provider_ref)`. |
| Head asset | `head_assets` | `(user_id, version, tier)` tier `R`\|`M`\|`S`\|`card`, `media_id`, `fit` jsonb, `status` | one folder per version (`head/<shard>/<userId>/<v>/<tier>`); pointer `users.current_head_version`; old versions swept by rule 7 days. Output of the existing head3d pipeline; core stores, does not generate (M1). |
| Event log | `events` | `id`, `at`, `actor_id`, `type`, `ref`, `data` jsonb | audit + observability (see §9); not user data to display. |

Not in core (stay old/frozen): chat, groups, push, billing subscription, story, voices, spells, the 60+ lab tables, continents/trips.

Lock / visibility, one rule set (one function `viewerRelation(viewer, owner)` -> `self|dachi|guest|blocked`):
- Plaza readable if `owner.plaza_lock = open` or relation in (`self`,`dachi`); else `403 {reason:'friends'}`.
- A work is visible to others only when `state=published`. `private` works (padlock) only to the owner.
- Under-15 owners: lock forced `friends` (R-DATA-17, legal-review item L1).

## 2. API surface (REST, JSON, `/v1`)

Auth: `Authorization: Bearer <old session token>`. Writes accept `Idempotency-Key`. Errors `{code, message}` with stable codes. Cursor pagination `?cursor=&limit=` (<= 88).

| Need | Endpoint | Notes |
|---|---|---|
| plaza get | `GET /v1/plazas/:userId/:planet` | the shape in `user-data-model.md` §4 (`displayName, look{icon,figure,head3d}, stage, memberColor, oshi[], lock, relation, online, form, friends[<=12], feeds`). 403 `friends` when locked. `ageClass` NOT returned. |
| plaza of a figure (`ofWho`) | gone: figures carry the real `userId`; web `ofWho(who)` becomes `get(userId)`. | |
| plaza list | `GET /v1/plazas?planet=jupiter&near=me` | friends + suggestions (M1: friends + a few seeded NPC/test users). |
| plaza works | `GET /v1/plazas/:userId/:planet/works?ring=&cursor=` (inside, max 88) and `GET .../flying` (the 88 h posts) | `flying` = `published` and `now < fly_until`; inside = the rest of published. |
| edit own plaza | `PATCH /v1/plazas/me/:planet` `{rings?, oshi?, form?}` + `If-Match: <version>` | optimistic concurrency, 409 on mismatch |
| lock | `PUT /v1/me/plaza-lock` `{lock:'open'|'friends'}` | one per user |
| me | `GET /v1/me`, `PATCH /v1/me` (display name, colour, frame shape) | |
| media upload | `POST /v1/media` -> `{mediaId, uploadUrl}` (presigned R2 PUT), `POST /v1/media/:id/complete` | server checks size, mime, sha256 |
| work create (Moon) | `POST /v1/works` `{kind, title, versions[0]}` -> private work | called by the Moon create step with a finished job result |
| work version | `POST /v1/works/:id/versions`, `PUT /v1/works/:id/current` | |
| work publish ("飛ばす") | `POST /v1/works/:id/publish` `{planet, price?:0|8}` | sets `published_at=now`, `fly_until=+88 h`; runs the check (tags/safety) first; **89th rule**: if the plaza already has 88 published unpinned works on that planet, the oldest unpinned returns to private in the same transaction (`state=private`, event logged) |
| work recall ("月へもどす") | `POST /v1/works/:id/recall` | back to private; keeps its undo |
| 88 h expiry | no endpoint, no cron: state is derived (`now < fly_until` = flying, else inside). A nightly job only refreshes caches/counters. | testable with a fake clock |
| work get/list | `GET /v1/works/:id`, `GET /v1/me/works?state=` | |
| delete work | `DELETE /v1/works/:id` | soft (`deleted_at`) then purge job removes media after 7 days unless sold (see §7) |
| collect | `POST /v1/collects` `{workId, source, planet}` (idempotent, 409 `FOR_SALE` when priced); `PATCH /v1/collects/:workId` `{folderId?, stars?}`; `DELETE` (release); `GET /v1/me/collects?folder=&planet=` | creator never sees it |
| folders | `GET/POST/PATCH/DELETE /v1/me/folders` | max 8 per planet |
| pouch | `GET /v1/me/pouch` -> `{balanceYen, monthLeftYen?, history[]}` | |
| charge | `POST /v1/charges` `{amountYen}` -> checkout url (test provider in test env) ; webhook `POST /v1/webhooks/stripe` | |
| buy 8 yen | `POST /v1/works/:id/purchase` (Idempotency-Key required) | one DB transaction (§5) |
| owned | `GET /v1/me/purchases` | |
| sales (private) | `GET /v1/me/sales` -> own earnings and per-work sale list | never exposed to others |
| payout | `POST /v1/me/payouts` `{amountYen}`; `GET /v1/me/payouts`; admin: `POST /v1/admin/payouts/:id/approve|paid|fail` | M5 |
| delete me | `DELETE /v1/me` | §7 |
| head | `GET /v1/users/:id/head` (viewer relation checked), `POST /v1/me/head/versions` (from the pipeline) | |
| ops | `GET /healthz`, `GET /v1/admin/ledger/verify` (hash-chain + balance = sum check) | |

Error codes (stable): `FRIENDS_ONLY`, `FOR_SALE`, `NOT_ENOUGH_BALANCE`, `ALREADY_OWNED`, `OWN_WORK`, `AGE_RESTRICTED`, `MONTH_CAP`, `STALE_VERSION`, `PLAZA_FULL`, `NOT_FOUND`.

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
Rules: key always contains `ownerId`, so deleting a user = list+delete the prefix (fast, provable). The DB row is the authority; an object without a row is swept. No raw public URL stored in a work; URLs are derived (`R2_PUBLIC_BASE` + key) or signed for sold works (the trailer is public 15 s, the full file is signed per buyer, 10 min). Sold works' files are not quota-counted for the seller; storage quota = later.

## 5. Money flow

```
 buyer's card -> [Stripe] -> charge (JPY, test mode in core-test)
        |                         (Stripe cannot take 8 yen alone: the minimum JPY charge is about 50 yen — verify —
        v                          so buying works from a prepaid balance is required, not optional)
   pouch(buyer) +N                       ledger: reason 'charge', ref charge id
        |
        |  POST /works/:id/purchase  (ONE transaction, accounts locked in id order)
        v
   pouch(buyer) -8 ----> earnings(seller) +(8 - fee)      ledger: 'work_purchase' / 'work_sale'
                    \--> platform +fee                     ledger: 'work_fee'
   purchases row (UNIQUE buyer+work)  + events row
        |
   month end: seller requests payout (>= minimum, after hold) -> operator approves -> bank transfer
        v
   earnings(seller) -amount - payout fee   ledger: 'payout'  -> payouts row 'paid'
```
Rules inherited from `@obolo/ledger` §3.2 (legal architecture, keep): pouch is spend-only and non-redeemable; pouch to another user is forbidden; earnings are the only money that can leave, and only by payout. The pouch is a 自家型前払式支払手段 (the old design's reading; legal review L2).
- **Fee**: configurable `FEE_BPS`, default 0 (owner 12/13). The inventory's 800 bps (`PLATFORM_FEE_BPS`) is the older economy and is NOT used.
- **Refund** (recommended policy, owner decides): a purchase can be refunded by the operator within 14 days (no self-service at first): `purchases.status=refunded`, pouch +8, earnings -8 (if earnings were already paid out, the platform absorbs the 8 yen). Card refunds via Stripe are separate and touch the pouch only if the money is unspent.
- **Hold**: earnings become payable 14 days after the sale (covers refunds/chargebacks); `earnings.available` vs `pending` shown to the seller.
- **Test mode**: `provider='test'` charges (no card), `test=true` on charge/purchase rows, separate DB `core-test`, a banner in the web, payouts mark `bank_ref='TEST'`. The ledger code path is identical to real mode (only the provider adapter differs). `accounts` of `kind=test` users cannot exist in the real DB.
- **Invariants checked nightly and in tests**: sum of ledger deltas = account balance; each purchase has exactly 3 balanced entries; no negative pouch; hash chain intact.
- **Daily buy limit** 88 per user (abuse guard, same as `POUCH_BUYS_PER_DAY`); **trailer** 15 s (`POUCH_TRAILER_SECONDS`) for priced works.

## 6. Age rules (all flagged legal-review, R-OPEN-13; the core only has the slots)
| # | Item | Current conflicting sources | Core behaviour until reviewed |
|---|---|---|---|
| L1 | plaza visibility by age | R-DATA-17: under 15 always ダチのみ; 15-17 start locked, open with a guardian; 18+ free | store `age_band`; enforce only "under 15 => lock=friends"; the guardian flow is NOT built |
| L2 | pouch = prepaid payment instrument; earnings as payable; payout | `@obolo/ledger` header (自家型前払式支払手段, no 資金移動業), `docs/地球の銀行_調査メモ.md` | architecture kept; lawyer must confirm before M5 |
| L3 | who may buy / sell | `SH/pouch.ts`: buy from 13, sell 13-15 only with guardian; monthly caps 888 / 8,888 yen; R-DATA-17: "same idea" for 8 yen | **real-money buy/sell = 18+ only** at M5 launch (recommendation); test mode has no age gate |
| L4 | guardian consent method, age verification method | `users.guardian_consent_*`, `pouch_state.guardian_consent_at` (self-declared today) | not built; `birth_year` is self-declared, never trusted for money beyond the rule above |
| L5 | tax, invoice (インボイス), 源泉, 特商法 page | `/tokushoho` exists for subscriptions | before M5 |
| L6 | deleting a work that others bought | `user-data-model.md` §7 #1 open | see §7 |
| L7 | personal data of minors (heads/faces) | `user-head-pipeline.md`, privacy docs | viewer-relation check on head endpoints; nothing more |

## 7. Delete user = delete works
`DELETE /v1/me` (after a confirm step) runs a registry of per-domain delete handlers (the idea of `user-data-model.md` §3), in this order:
1. mark `users.status='deleted'` (reads return 404 immediately; old API session refused via its existing `deleted:<id>` flag).
2. works: for each work, if it has **no purchases** -> hard delete rows + media (prefix delete in R2). If it **has purchases** -> policy P (owner decision, OWNER-JA #3): recommended **P = refund buyers 8 yen to their pouch (reversal entries) and then hard delete**; alternative P' = keep the file for buyers only, author hidden, until legal review says how long.
3. collects, folders, plaza, friendships, head assets, media: hard delete. Others' collects of the deleted user's works are removed with the works.
4. money rows (`ledger_entries`, `purchases`, `charges`, `payouts`) are kept for the legal retention period with `user_id` replaced by a tombstone id; unpaid earnings are paid out or forfeited per terms (owner + legal).
5. Registry test: a table with a `user_id` column that is not in the registry fails CI.

## 8. Mapping of `user-data-model.md`
| `user-data-model.md` | Core |
|---|---|
| §2 ids (`userId`, `planetId`, `plazaId`, `workId`, `ringId`) | §3 (adds UUIDv7 rule, versions) |
| §3 registry | §7 registry with delete handlers, same test idea |
| `plazas (user_id, planet, lock, oshi_json, rings_json, ...)` | `plazas` (lock moved to `users.plaza_lock`, as decided) |
| `users.plaza_lock`, `users.settings_json` | `users.plaza_lock`, `users.member_color`, `users.settings` jsonb (frame shape) |
| `bluena_saves + planet, folder, stars` | `collects` + `folders` |
| works adapter `works(user, planet)` over old tables | not needed for new data; read-only legacy adapter for Jupiter/Mercury history only (§10 step 7) |
| §4 real `PlazaProvider` shape | `GET /v1/plazas/:userId/:planet` identical shape |
| §5 migration steps 1-7 | replaced by milestones M1-M5 below (steps 1 and 7 become "do not touch old tables") |
| §7 owner decisions #1 delete works, #2 one lock, #3 per-work dachi dropped | adopted as is; #4 deliveries/old characters stay frozen |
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
| **M2** Moon create + publish | media upload, `POST works`, versions, publish with the 88 h rule and the 89th rule, recall, check, Moon UI calls core for Jupiter art and Mercury song only; old job services produce files | 8-12 days | Medium-high: connecting old generators (jobs) to core media; two flows for a while | Yes (use generator stubs in CI, real generators in a manual run) |
| **M3** collect + kept | `collects`, `folders`, rings write, localStorage upload-once, Bluena inbox on server, internal keep counts for oshi 44 | 5-7 days | Low-medium: migration of browser data, idempotency | Yes |
| **M4** buy + payout in test mode | accounts, ledger (port), `charges` with the `test` provider, purchase transaction, owned, private sales page, payout request/approve (manual, `TEST`), invariants job, reconciliation | 10-14 days | High (money correctness) but contained by invariants and the test env | **Yes: entire flow with fake money**; Stripe test keys optional for the charge webhook path |
| **M5** real money | Stripe live for charge, bank payout process, 18+ gate, terms/特商法/インボイス, refund policy live, legal sign-off L1-L7, staged rollout (10 users) | 10 days + legal lead time (weeks) | Highest: legal, tax, support | No: needs a real card and real bank transfer by design; use ¥8 purchases between your own accounts first |

Order dependency: M1 -> M2 -> M3 can overlap (M3 needs works); M4 needs M2; M5 needs M4 + legal. Nothing in M1-M4 touches the old API or the old DB except the read-only auth call. Exit criteria per milestone: contract tests green against mock and core, no console errors in the lab flows on iPad, rollback = flag off.

## 12. Open technical points for the owner's later answer
1. Whether Moon creation (AI making) costs balance in core (today "mana" costs): recommendation = free in M1-M4 (generators keep charging the old mana), unify at M5.
2. When to move login/subscription into core (recommendation: after M5, not before).
3. NPC/test users: who writes them (recommendation: seeded by script, labelled `kind=test|npc`).
