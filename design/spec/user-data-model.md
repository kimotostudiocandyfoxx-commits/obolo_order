# Per-user data model: IDs, data domains, plazas (2026-12-19)

Status: **design; owner decisions 2026-12-19 recorded in §7** (no code changed). Owner request 2026-12-19: user IDs and every user's data cleanly separated and easy to
manage — paying users may change looks / forms freely, every user has a plaza on every planet, visiting / warping is by user id, NPC
characters come later. Owner-readable version: `user-data-model-owner-ja.md`. Rules it obeys: `design/RULEBOOK.md`,
`design/DECISIONS-LATEST.md` (newest wins). Age / consent items are **R-OPEN-13: not designed here, not to be built**.

---

## 1. What exists today (survey of `apps/api`, `packages/*`, `apps/web/lib`)

### 1.1 Identity
| Item | Where | Shape | Notes |
|---|---|---|---|
| User id | `users.id` | uuid v4 (random) | stable, opaque, never changes; every per-user row points at it |
| Handle | `users.handle` | unique text | changeable; not an id (never put in a URL that must last) |
| Card token | `users.card_token` | unique random token | `/dachi/<token>` invitation link; renewable (old one dies) |
| Session | `obolo.token` (browser) + server session | opaque | refused after account deletion (`deleted:<userId>` KV flag) |
| Mock ids (web) | `lib/planet/plazas.ts` | `'mio'`, `'sola'`… and `u:<name>`, `who:<n>` | lab only; names double as ids — must not reach the server |

### 1.2 Per-user data today (server)

Legend — **Del**: what account deletion (`AccountService.deleteAccount`: `DELETE_PLAN` rows + scrubbed `users` row + `media.removeAllOf`
+ ElevenLabs voices) does; **〔写〕**: what 〔写真を消す〕 (`LookService.removeLook`) does; **Q**: counted in the storage quota.

| Domain | Where (table / key) | Owner field | Del | 〔写〕 | Q |
|---|---|---|---|---|---|
| Profile (name, reading, bio, birthdate, country, locale, consents) | `users` columns | `id` | scrubbed (row kept for money records) | — | — |
| Look (worn look, history, standee, icon, chibi, back, talk faces, kept sets, Persona v7, AC persona, ship / mini / rider / poses) | `users.avatar_url`, `chibi_pic_url`, `planet_figures`, `onboarding_json['look.*' / 'talk.me' / 'dN.look']` + files | `users.id` | scrubbed + files removed | removed (fixed 12/19: every URL in `look.*`) | yes |
| 3D head (tiers R/M/S/cards, versions) | `onboarding_json['look.head3d']` + `media_objects` kind `head3d` (`head3d/<shard>/<user>/<v>/<tier>`) | `users.id` | files removed | all versions removed | **no** (own line `head3dUsage`, 12/19) |
| Old characters (puni, kororin, butterfly, Bati eggs / batis, NEO form) | `users.*` columns, `batis_json` | `id` | scrubbed | — | files yes |
| Voices (models, recordings) | `users.voice_*`, ElevenLabs / Fish | `id` | scrubbed + ElevenLabs removed | — | files yes |
| Files | `media_objects` (kind: voice, image, audio, avatar, bati, photo, video, poster, show, file, head3d) key `<kind>/<shard>/<userId>/<uuid>.<ext>` | `user_id` | rows marked deleted + objects removed | own URLs | yes (not head3d) |
| Works, Jupiter | `jupiter_roots` (private sources), `jupiter_posts` (+ `scope` planet / dachi / mine), `jupiter_replies` | `user_id` | posts **kept**, hidden by `users.deleted_at`; replies deleted | — | files |
| Works, Saturn / Mercury / Mars / radio / Moon / books / games / goods / MV / songs | `saturn_posts`, `planet_posts` (`planet`), `mars_backstage`, `radio_*`, `moon_works`, `books`, `games`, `goods`, `mv_projects`, `songs` | `user_id` | kept, hidden (files gone) | — | yes |
| Work metadata (tags, visibility, check, price) | `planet_work_meta` (kind, work_id) | `user_id` | kept | — | — |
| Planet home (last visit, order of works, record colour, continent favourites) | `planet_homes` (user, planet) | `user_id` | **kept** (not in DELETE_PLAN) | — | — |
| Collected works (Bluena) | `bluena_saves` (user, kind, post_id, trip planet / lane, watched) | `user_id` | deleted | — | — |
| Stars / marks | `star_events`, `item_marks` | `user_id` | deleted | — | — |
| Purchases (8 円) | `work_purchases`, `mana_ledger`, `earnings_ledger`, `payments`, `wallets` | buyer / maker id | **kept** (law) | — | — |
| Friends | `follows` (mutual = ダチ), `dachi_requests`, `dachi_groups`, `dachi_group_members`, `user_blocks`, `person_hides`, `work_hides` | both ids | deleted | — | — |
| Messages | `dachi_messages`, `dm_messages`, `buddy_*`, `bati_rooms`, `bati_talk_messages`, `deliveries`, `call_sessions` | ids | deleted | — | — |
| Discovery history | `continent_seen` (user, planet, key), `trip_passes`, `work_homecomings` | `user_id` | partly (continent_seen yes; trip_passes / homecomings **kept**) | — | — |
| Journey / story | `users.journey_*`, `rank`, `half_*`, `story_first_works`, `cast_choices` | `user_id` | partly | — | — |
| Billing | `users.stripe_*`, `subscription_status`, `order_until`, `storage_plans`, `pouch_state`, `usage_accruals` | `user_id` | subscription cancelled; ledgers kept | — | — |
| Short-lived KV (Redis) | `look:paid:*`, `look:tries:*`, `bati:egg:*`, `voice-take:*`, `talks-day:*`, `otp:*`, `rl:*`, `deleted:<user>`… | key contains user id | expire by TTL; not swept on deletion | — | — |

### 1.3 Per-user data today (web mock layer, browser only)
| Domain | Key / module | Server-ready? |
|---|---|---|
| Plaza of a user (name, oshi 8 + words, works count, online, ダチのみ, age class, figure, member colour) | `lib/planet/plazas.ts` `PlazaProvider` (`list`, `get(userId, planet)`, `ofWho`) — mock + generated-from-id | shape yes, ids no (`'mio'`, `u:<name>`, `who:<n>`) |
| Member colour | `UserPlaza.memberColor` (`lib/planet/memberColor.ts`: 8 ids, `memberColorOf(userId)` default, `?mcolor=` lab override); own mock = わかば | shape yes |
| My-○○ rings / folders | `obolo.interior.rings.v1.me` `{ works, rings: [{ id, name, order, workIds }] }`; older `obolo.interior.v2.me` | shape yes; `me` only, no planet in the key |
| Bluena inbox (visitors' keeps) | `obolo.bluena.inbox` `[{ workId, collectedAt, folderId, stars }]` | shape yes; no planet, no author id |
| Pushed oshi trees | `trip-jupiter-pushed-v1` (Jupiter only) | needs planet + server |
| Tree / island growth | `lib/meadow/treeGrowth.ts` from works count (`growthStage`), neutral stage for visitors | derived, no storage needed |
| Frame shape (丸 / 四角) | `obolo.frameShape` | per-user setting, should be server |
| Planet states | `obolo.jupiter.v1`, `obolo.mercury.v1`, `obolo.mars.v1`, `obolo.venus.v1`, `obolo.films.v1` … | old prototypes |
| Visit hand-off | `obolo.visitNext` (session) | client only (fine) |

### 1.4 Old server parts vs the new design (proposal only; the owner will explain story links later)
| Old part | Conflict / duplicate | Proposal |
|---|---|---|
| Per-planet work tables (`jupiter_posts`, `saturn_posts`, `planet_posts`, …) with different columns | the new design has ONE work shape for all planets (`lib/planet/work.ts` WorkRef) | **keep** the tables (they hold real data and money links), add one read view / adapter `works(user, planet)`; new planets write through one `works` API |
| `scope` on posts (planet / dachi / mine) + `planet_work_meta.visibility` | two visibility places; new rule: the **plaza** switch 「ダチのみ」, works are public or private (Moon) | **change**: keep `mine` = private on the Moon; plaza lock decides who sees the rest; retire per-work `dachi` later (ask the owner) |
| `planet_homes.order_json` (the old home arrangement) | My-○○ rings (`rings.v1`) replace it | **change**: `planet_homes` becomes the plaza row (user, planet) and gains `rings_json` (or a `plaza_rings` table) |
| `jupiter_branches` (4 branch names on `users`) | rings with names replace branches | **drop** after rings ship |
| `bluena_saves` (collected works) | matches 「集める」; lacks `planet` | **keep**, add `planet` and `folder` / `stars` (from the web inbox shape) |
| `deliveries` (ダチに届ける, 88 h in 推し) | overlaps the 88-hour flying of new posts | **ask the owner** (story) |
| Old characters (puni, kororin, butterfly, NEO form, batis) | new look = painted look + 3D head + planet forms | **keep** read-only until the story decides; stop writing new ones per planet |
| `continents` / `continent_seen` | the sky / sea islands of the trips | **keep** (discovery history) |
| `follows` mutual = ダチ, `dachi_requests` | matches ダチ; needed for 「ダチのみ」 | **keep** (the viewer relation) |
| `users.birthdate`, `guardian_consent_*`, `pay_guardian_at`, `pouch_state.guardian_consent_at` | age rules R-DATA-17 differ (13/16 vs 15/18) | **open (R-OPEN-13)**: don't change |
| Works not deleted on account deletion (hidden by `deleted_at`), `planet_homes` / `trip_passes` / `work_homecomings` kept | leaves rows with dead file URLs | **change**: the registry (§3) gives each domain an explicit delete rule |

---

## 2. IDs

| Id | Shape | Rule |
|---|---|---|
| `userId` | uuid (today's `users.id`) | the ONE key of every per-user row, file path and cache key; opaque; never a name or handle; public in plaza URLs is fine (it says nothing) |
| `planetId` | `'jupiter' \| 'saturn' \| 'mercury' \| 'venus' \| 'pluto' \| 'mars' \| 'uranus' \| 'neptune'` (+ `'moon'` for private) | `@obolo/shared` planets list; never a display name |
| `plazaId` | the pair `(userId, planetId)`; string form `<userId>:<planetId>` for URLs / caches | every user has one on every planet (created lazily on first read, no row needed until something is stored) |
| `workId` | uuid of the work in its store + `kind` | already so (`planet_work_meta (kind, work_id)`) |
| `ringId` | short random id inside a plaza (`AUTO_RING` = the auto-fill ring) | stable across renames |
| `version` ids (look `v`, head3d `v`) | short random | a new look / head = a new folder; old ones swept by rule |
| NPC (later) | a normal `users` row with `kind = 'npc'` (new column), no login | same plazas, works, figures; filtered by `kind` where needed; never counted as a member |

The web mock ids (`mio`, `u:<name>`, `who:<n>`) map to real ids only through the provider; nothing outside `PlazaProvider` may build
an id from a name.

## 3. The per-user data registry (one place that knows every domain)

A small server module `apps/api/src/userdata/registry.ts` (to build) lists every per-user domain once. Each entry declares:

```
{ domain: 'head3d', owner: 'user_id', store: 'media:head3d/<shard>/<userId>/<v>/' | 'table:bluena_saves' | 'json:onboarding.look.*',
  scope: 'user' | 'user×planet' | 'user×version',
  quota: 'member' | 'head3d' | 'none',
  visibility: 'self' | 'plaza' | 'dachi' | 'public',
  retention: 'account' | 'look' | 'version+7d' | 'ttl' | 'law',
  onRemoveLook?: handler, onDeleteAccount: handler, onExport: handler }
```

- **Generic flows:** account deletion = run every `onDeleteAccount`; 〔写真を消す〕 = every `onRemoveLook`; a new look / head version =
  `retention: 'version+7d'` sweep; data export (later, the privacy law's request) = every `onExport`. A test fails when a table with a
  `user_id` column is not in the registry (no domain can be forgotten again).
- **Storage separation:** every file under `<kind>/<shard>/<userId>/…` (already); per-version kinds add `/<version>/`. DB rows always
  carry `user_id` (and `planet` where per planet). No shared rows hold another user's personal data.
- **Quota lines:** `member` (uploads and works), `head3d` (system-made, outside the quota, 12/19), `none`. Each line is a SUM over its
  rows (`media_objects` by kind), shown to the operator; only `member` blocks new uploads.
- **Visibility per domain:** `self` (Moon, settings, history), `dachi` (a plaza with 「ダチのみ」), `plaza` (what a visitor of an open
  plaza sees), `public`. The viewer relation is computed once per request: `self | dachi | guest | blocked`. Age-based rules: **open
  (R-OPEN-13), not built**; the registry only has the slot.

### Domains of the new foundation (missing today → to add)
| Domain | Scope | Store (proposal) | Visibility | Retention |
|---|---|---|---|---|
| Plaza (per planet) | user×planet | `planet_homes` grows into `plazas (user_id, planet, oshi_json, rings_json, frame_shape?, updated_at)` | owner edits; visitors read | account |
| My-○○ rings / folders | user×planet | `plazas.rings_json` `[{ id, name, order, workIds }]` (the `rings.v1` shape) | plaza | account |
| Tree / island growth stage | derived from works count (`growthStage`) | none (computed) | own: real; visitor: neutral (owner default) | — |
| 「ダチのみ」 switch | user (one switch) or user×planet | `users.friends_only` (one switch, default off, RULEBOOK R-DATA-16; the core is built this way, `apps/core`) | self | account |
| Oshi trees + words (8 per planet) | user×planet | `plazas.oshi_json` `[{ categoryId, word }]` | plaza | account |
| Works per planet | user×planet | existing tables via one `works(user, planet)` adapter | public / plaza | account (delete, not only hide) |
| Collected works (集める) | user×planet | `bluena_saves` + `planet`, `folder`, `stars` | self | account |
| Moon (private works, folders) | user | existing `moon_works` + Bluena folders | self | account |
| Look versions | user×version | `onboarding_json['look.*']` → later `looks (user_id, v, …)` | plaza | look |
| 3D head versions | user×version | `look.head3d` + `media head3d` (done) | plaza (viewer relation TODO) | version+7d |
| Frame shape (丸 / 四角) | user | `users.settings_json.frameShape` | self | account |
| Rider / friend-kit choice (planet forms) | user×planet | `plazas.form_json` | plaza | account |
| Visit history / collect history | user | `visits (user_id, plaza_id, at)` capped, `bluena_saves.created_at` | self | 400 days |
| Online flag | user | KV `online:<userId>` with TTL (heartbeat) | plaza (ダチ only if ダチのみ is on) | ttl |
| Member colour (one of 8 soft colours, owner 12/19, DECISIONS-LATEST §5c) | user (one for every planet) | `users.settings_json.memberColor` (id: `sakura`…`ruri`; るり replaced すな 12/19; the same 8 colours are the planets' colours, `PlanetConfig.planetColor`, not tied to the user's colour); default = deterministic from the user id until chosen | plaza (visitors see it on the host's My-○○) | account |
| **`oshiTrees` — user-made oshi trees (LATER, NOT BUILT; owner idea 12/19, DECISIONS-LATEST §5d)** | user (creator) × planet | `oshi_trees (id, creator_user_id, planet, category / content kind, word, leaf_color, fan_shape, created_at)`; `word` = typeset text, `leaf_color` = an id of the fixed palette (like the member colours), `fan_shape` = an id of a preset set. **No image generation for the fan face**: the app typesets word + colour + preset shape | plaza / public (to decide with the feature) | account (creator) — what happens to a tree others gather in when its creator leaves: open |

## 4. The real PlazaProvider (what the server must return)

`GET /plazas/:userId/:planet` (viewer from the session):

```
{ userId, planet, displayName,
  look: { icon, figure, head3d?: { v, r?, m, s, cards, fit } },   // URLs only after the viewer-relation check
  stage: number,                     // tree / island growth; visitors get NEUTRAL_STAGE unless the owner decides otherwise
  memberColor: 'sakura' | 'coral' | 'tamago' | 'wakaba' | 'mint' | 'sky' | 'fuji' | 'ruri',   // tints the host's My-○○ lead part
  oshi: [{ categoryId, word }],      // up to 8
  friendsOnly: boolean, relation: 'self' | 'dachi' | 'guest',
  online: boolean,                   // shown only to whom may see the plaza
  form: { rider?, kit? },
  friends: [{ userId, displayName, look: { icon, card } }],   // the host's figures in the plaza (≤ 12)
  feeds: { inside: '/plazas/:userId/:planet/works?ring=…', flying: '/plazas/:userId/:planet/flying' } }
```

- Locked and the viewer not ダチ → `403 { reason: 'friends' }` (the client's calm note, `canVisit`).
- `GET /plazas/:userId/:planet/works?ring=<id>&cursor=` → the works inside (88 max), `GET …/flying` → 88-hour posts.
- `PATCH /plazas/me/:planet` (rings, oshi words, form), `PUT /me/friends-only`, `POST /me/collect { workId, kind }` (集める).
- Mapping from the mock: `mockPlazaProvider.get(userId, planet)` → `GET /plazas/:userId/:planet`; `list(planet)` → `GET /plazas?planet=&near=me`
  (friends + suggestions); `ofWho(who)` → gone (figures carry real `userId`); `UserPlaza.worksCount` → `stage`; `visibility` → `friendsOnly`;
  `dachi` → `relation`; `ageClass` → **not sent** (R-OPEN-13); `who` / `roomKey` → `look` / feeds.

## 5. Migration plan (smallest first)

1. **Registry + test** (no behaviour change): list today's domains (§1.2) with their current delete rules; the test that every
   `user_id` table is listed. Fixes found by it: delete (not hide) works and `planet_homes` / `trip_passes` / `work_homecomings` on account
   deletion — owner OK needed (works bought by others stay playable? → ask).
2. **Plaza row:** add `plazas` (or extend `planet_homes`) with `rings_json`, `oshi_json`, `form_json`; `users.friends_only`,
   `users.settings_json`. Read endpoint `GET /plazas/:userId/:planet` behind a flag; web `PlazaProvider` gets a real implementation.
3. **Rings and collects to the server:** `obolo.interior.rings.v1.me` and `obolo.bluena.inbox` upload once, then the server is the source;
   `bluena_saves` gains `planet`, `folder`, `stars`.
4. **Works adapter** `works(user, planet)` over the existing tables; new planets write through it.
5. **Viewer relation** in every plaza / feed / head endpoint (`self | dachi | guest | blocked`); age rules stay open.
6. **NPCs:** `users.kind = 'npc'` + seed plazas; excluded from member counts and billing.
7. Retire old parts the owner confirms (branches, old home order, per-work `dachi` scope).

## 6. Risks / open
- **R-OPEN-13 (legal):** age bands, guardian consent, who may see minors' plazas / heads — the registry has the slot, nothing is built.
- Deleting works on account deletion vs buyers' rights (8 円 purchases): owner + legal.
- Hidden-not-deleted rows today keep dead file URLs; harmless but untidy until step 1.
- Mock ids built from names (`u:<name>`) must never be sent to the server; step 2 replaces them.
- One ダチのみ switch for all planets (RULEBOOK) vs per-planet: proposal = one switch (simpler, as decided); per planet only if the owner asks.

## 7. Owner decisions (2026-12-19; also in DECISIONS-LATEST §5b)

| # | Question | Status |
|---|---|---|
| 1 | A leaving user's works: hide or delete | **decided: delete** (registry `onDeleteAccount` deletes works rows + files). Works bought for 8 円: **open — legal check** (buyers' access vs deletion) |
| 2 | 「ダチのみ」 lock: one or per planet | **decided: one per user, all planets** (`users.friends_only`) |
| 3 | Per-work 「ダチだけ」 visibility (`scope = dachi`, `planet_work_meta.visibility`) | **decided: dropped**, the ダチのみ switch decides; `mine` (Moon-private) unchanged. Migration: existing `dachi`-scoped works → treat as public under the plaza lock (or Moon-private if the owner prefers: ask at migration time) |
| 4 | Old characters, 「ダチに届ける」 (`deliveries`) | **open** until the owner explains the story; kept read-only, nothing removed |

### 7a. Later (not built): users create their own oshi trees (owner idea, 2026-12-19)

- Domain `oshiTrees` (registry entry above): each tree has a **word** (typeset text), a **leaf colour** from the fixed palette (as the
  member colours), a **fan (uchiwa) shape** from a preset set, the **creator's user id**, its **category / content kind**, and
  **created-at**.
- **Decided: no image generation for the fan face.** The fan is word + colour + preset shape, typeset by the app (no paid generation,
  nothing to moderate as an image).
- Creating a tree **may cost a small fee** (friction against mass creation); the age / legal rules (R-OPEN-13, not built) and monthly
  caps apply. **Open (owner decisions):** the fee, limits per user, what the tree collects, visibility, what happens when the creator
  leaves.
- Status: **later, not built.** No code changes now.
