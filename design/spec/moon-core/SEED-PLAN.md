# SEED-PLAN: a fictional cast to prove "my tree / my Jupiter" (stage 1 = core-test environment only)

Owner request (2026-12-29): the Jupiter meadow will hold the common-home items (works, friends, oshi), so we need MANY fictional members made with the NEW profile (animal x colour x look x robe), each with posts and info, and automatic checks that: a friend's posts younger than 88 h are around "my tree", after 88 h they are in that person's room (their tree), people who are neither friend nor oshi do not appear, and old tester accounts never show. Each member also has THEIR OWN Jupiter / tree that a visitor can fly to. Cost: 0 JPY. Stage 1 touches the core-test environment and PGlite tests only. **Stage 2 (production) is NOT done and needs the owner's explicit OK** (section 6).

## 1. What existed before

| Piece | Where | State |
|---|---|---|
| Seed of fictional users / works / plazas / friends | `apps/core/src/seed/seed.ts` (+ `mockAlign.ts`, `seedChat.ts`), `scripts/seed-test.ts`, `test/seed.test.ts` | 6 named members (ミオ ソラ ハル ミナ ユキ リク) + the viewer, shaped like the web mock (works inside, flying, hidden extras, rings). No avatar, no robe, 2 friends of the viewer. |
| Guards | `assertSeedAllowed(CORE_ENV)`, `scripts/seed-test.ts` (`guardEnvironment(h,'test')`), `db.ts guardEnvironment(h,'real')` = `assertNoTestRows` at startup, config refuses dev auth outside test, native sign-up writes `kind: 'test'` only when `CORE_ENV=test` | in place |
| 88 h rule | core-types `FLY_MS`; `works/service.ts` `listFlying` (`postedAt > now-88h`) and `insideRows` (`postedAt <= now-88h`, pinned first, newest first, cap 88) | in place; **exactly 88:00:00 is inside** |
| Visit another member's plaza | core `GET /v1/plazas`, `/:userId/:planet`, `/works` (rings, paging), `/flying`; web `lib/planet/visit.ts`, `MeadowLab` (`?plaza=<userId>`), `lib/core/corePlazaProvider.ts` | see section 5 |

## 2. What stage 1 adds

* **Cast of 28** (`SEED_USERS`, deterministic uuid v5, `kind 'test'`, `test = true`, fictional names, no photos): the first 7 plus 21 new. Every one has the NEW avatar stored in the profile columns (`avatar_id` animal, `member_color`, `avatar_look`, `avatar_robe` of migration 0022; classic robe = NULL, `robe_style 'full'`, birth, `profile_completed_at`). Together: all 8 animals, 5 robes, 3 looks, 8 colours.
* **Groups** (exported `VIEWER_FRIENDS`, `VIEWER_STRANGERS`): friends of the viewer `mio sola nagi kana tomo rin poro hana kou mugi sen yoru` (+ `yuu` closed, `ban` blocked); strangers `haru mina yuki riku aoi mei ren ibu kuro mizu yuzu pochi taro`; `pen` = asked, not accepted (one-way row). ダチのみ: `sola sen ibu yuzu` and the under-15 `taro` (forced on). Friends among the others (nagi-aoi, kana-mei, mio-haru) prove that a friend of a friend is not mine.
* **Controlled posts** (`plan` per member, hours before the injected clock): flying (< 88), the border (87.9 h, 87.95 h, exactly 88.0 h), inside (100-300 h), private (null), taken back, held by the check, deleted. Mercury songs for `nagi rin aoi pochi`. The first six keep the web-mock plans.
* **New core read**: `GET /v1/me/around?planet=jupiter|mercury` (`plazas/service.ts aroundFriends`, core-types `AroundDto`): the viewer's mutual, active, unblocked friends (`relation: 'friend'`) and, since section 9, the people the viewer oshi'd (`relation: 'oshi'`), each with look fields (animal / colour / look / robe, same as ring / chat member), `online`, `insideCount` (<= 88) and the `flying` works (newest first). The list key is `members` (stage 1 called it `friends`; nothing consumed it). Strangers who are neither never appear, whatever their ダチのみ says.
* **Leak guard**: `WorksDeps.testRows` (app.ts sets `cfg.CORE_ENV === 'test'`): when false, `listPlazas` lists only `npc` rows that are not flagged test, `loadOwner` answers 404 for a test-flagged owner, `aroundFriends` joins out test rows. (Before: the list read `kind in ('test','npc')` in any environment; harmless only because the real database holds no such rows, which startup also checks.)
* **Tests** (`apps/core/test/seedAround.test.ts`, vitest + PGlite, injected clock; `seed.test.ts` updated): cast composition; around = exactly the friends; look fields; flying / inside counts per member; Mercury; friend-of-friend isolation; the 88 h border at 87:59:59 / 88:00:00 / +-1 ms; re-seed later moves times and duplicates nothing; taken back leaves at once; ダチのみ / under-15 / closed / blocked / pending; plaza list shells and order; test rows invisible with `testRows:false`; visit data (section 4).

## 3. How the web should read "around my tree" (for the later web lane)

| Need | Call | Notes |
|---|---|---|
| Friend riders + their flying works around My Tree | `GET /v1/me/around?planet=jupiter` | one request; the rider is drawn from `avatar` + `memberColor` + `avatarLook` + `avatarRobe` (`memberLookOf` -> `spec`), no second request. `flying[]` = the works to show orbiting / on the meadow; `insideCount` = the friend's tree growth. |
| A friend's room (works >= 88 h) | `GET /v1/plazas/:userId/jupiter/works?limit=88&cursor=` (+ `?ring=`) | pinned first, then newest; cap 88; held / taken-back / deleted / private never |
| Their tree (stage, rings, oshi words) | `GET /v1/plazas/:userId/jupiter` | `worksCount`, `stage`, `rings`, `oshi`, `relation`, `gated` |
| Oshi | `GET /v1/me/oshi`, `PUT` / `DELETE /v1/me/oshi/:userId` | section 9. Oshi = genre (Saturn `saturn_oshi_genres`, the 8 `oshi` trees inside a plaza) AND people (`member_oshi`, migration 0025). Oshi people come in `/v1/me/around` with `relation: 'oshi'`. |

Web wiring facts and gaps are in section 5. Rule for the meadow: friends AND oshi people are drawn from `/v1/me/around` (`members[].relation`); do NOT build the friend riders from `/v1/plazas` (that list also holds the seeded "guest" strangers in the test environment).

## 4. Visiting someone's plaza (what the core guarantees, tested)

* Each seeded member with a plan has their OWN plaza: `displayName`, `memberColor`, `worksCount` = works inside, `stage = growthStage(worksCount)`, `oshi`, `rings` (seeded rings split like the web mock; ring `workIds` are exactly the visible ones, `?ring=` returns them in ring order, each work in one ring only).
* Works >= 88 h ARE the room; works < 88 h are only in `/flying`; the move happens when the clock passes exactly 88 h (`tomo` 87.95 h flips 3 minutes later, nothing is written).
* Capacity 88: the 89th inside work pushes the oldest unpinned one out; a pinned work stays first; `worksCount` caps at 88 and the stage at its maximum.
* Taken back leaves the room and the count at once. Held work: hidden from visitors, still shown to its owner. Private and deleted: never.
* Access: friend -> in (also ダチのみ); non-friend -> 403 `FRIENDS_ONLY` on plaza, room and flying ring; open stranger -> in, relation `guest` (same room, only reachable by id, not part of "around"); closed account and blocked pair -> 404 (both ways); under-15 owner -> ダチのみ forced.

## 5. Web: who does the visit, mock or core, and the meadow (read-only survey of the fetched tip; no web code changed)

* The mechanism the owner remembers exists: tap a friend / butterfly -> card, the mini user (their bust) at the card's lower left, second tap -> the escort flight (`components/transition/escortFx.ts`) -> the plaza is swapped under the streaks and the visitor stands at the host's door (`design/spec/visit-plaza.md`; state machine `lib/planet/visit.ts`; host `components/meadow/MeadowLab.tsx`, `?plaza=<userId>`, history per hop, HUD home icon, name banner 「<名前>のジュピター」).
* Data source: `getPlazaProvider()` (`lib/planet/plazas.ts`). With the core flag on, `CoreGate` -> `installCore()` (`lib/core/install.ts`) installs `createCorePlazaProvider` (`lib/core/corePlazaProvider.ts`): `GET /v1/plazas?planet=&near=me` then per plaza `/works` (all pages, cap 88) and `/flying`; `installRoomSource` feeds the room, `installHostShow` the sofa, `installContentProviders` the friends' pool. Flag off = the mock (`mockPlazaProvider`). Only jupiter and mercury are core planets (`CORE_PLANETS`).
* Gaps found:
  1. **Tree stage of a visited plaza is computed from the mock rooms**: `MeadowLab.stageFor` uses `ringsView(loadRings(plazaOwnerKey(g.userId, g.worksCount)))`. With the core installed the room source answers `plazaOwnerKey` lookups only if keyed by userId; verify that the visited tree's stage equals the core `stage` (the core also sends it in `PlazaDto.stage`; simplest fix: use `PlazaDto.stage` / `worksCount` from the provider for a core plaza).
  2. **The friend list for the meadow includes strangers** (`/v1/plazas` = friends first, then test / npc "guests"): switch the meadow's friend riders to `/v1/me/around` or filter `relation === 'dachi'` (`UserPlaza.dachi`).
  3. **Riders are not drawn from the new avatar yet**: `plazaFromCore` keeps `memberColor` only; no animal / look / robe on `UserPlaza`. The visit "mini user" and the sofa host should call `memberLookOf` (`spec`) with the around / profile fields.
  4. **`MeadowLab` visits through the provider's list only**: a core member that is not in the viewer's list cannot be visited from the UI (fine for production, where the list is friends only).
  5. **Furniture at the My Tree entrance** (owner's request for 家具 linked to the Moon): no code for it exists at the fetched tip; when the furniture agent adds it, the visited plaza must read the HOST's furniture (a core placement read for another member: `GET /v1/me/placements` is own only today).
  6. Mercury (`My Island`) uses the same provider; the island visit is not covered by a web check.
* Not wired by this stage: `MeadowCanvas.tsx` (the rocket / furniture agents edit it). Wiring plan for the later web lane: (a) `lib/core/aroundProvider.ts` calling `/v1/me/around` once per planet with `installCore`; (b) feed friend riders + flying works from it; (c) use `PlazaDto.stage` for the visited tree; (d) pass `spec` into the mini user bust and the host; (e) e2e: seeded core, visit `nagi`, expect tree stage, 3 flying, 2 inside, ring order, then clock jump 6 min and the work moves into the room.

### Still needed at the web level (checklist)
1. Provider for `/v1/me/around`; meadow friends from it (no strangers). 2. Visited tree stage from the core. 3. Animal / look / robe riders (friend, mini user, host). 4. Room shows `/works` order (pinned first, rings). 5. Flying ring disappears at 88:00 without a reload (poll or `flyUntil`). 6. 3D meadow visit of another member (MeadowCanvas) after the rocket / furniture agents land. 7. e2e against a seeded core with an injectable clock. 8. Old tester accounts: no TesterBar in the new-world screens (already hidden there).

## 6. Old tester accounts: how they are marked and how they are hidden

* **Core**: `users.kind` ('member' | 'test' | 'npc') and `users.test`. Rows with `kind 'test'` / `test = true` exist ONLY in the core-test database: native sign-up and dev auth write them only when `CORE_ENV=test` (`auth/native.ts: isTest(d) ? 'test' : 'member'`); the real core refuses dev auth and the seed, and at start-up `guardEnvironment(h,'real')` -> `assertNoTestRows` refuses to run if the real database has any row flagged test. With this stage, the plaza routes also hide test rows when `testRows` is false.
* **Old API testers** (`apps/api/src/users/tester.ts isTester`): an ALLOWLIST in the old server's environment (`TESTER_EMAILS` / `TESTER_ACCOUNT_IDS`), never stored on the account; it drives `Me.tester` and the web `TesterBar` pill (hidden on the new-world screens). When such an account reaches the core (bridge `upsertFromOld`) it becomes an ordinary `kind 'member'`, `test false` row. **Nothing in the core marks it**, so in the REAL environment an old tester account is indistinguishable from a member and could appear to a real user who befriended it (the core has no directory; only mutual friends see each other, plus `npc`).
* **Hiding mechanism** (stage 2, operator-only): decide the list by id (from the old API allowlist `TESTER_ACCOUNT_IDS`, or by e-mail through the same log-hash lookup the cast cleanup uses, `cast/seed.ts` old-account stage), then close each with the SAME path as closing an account: `closeAccount(d, id, 'admin')` (`status 'deleted'`, `deleted_at`; from then on `loadOwner` 404, ring / around / list exclude it, chat shows a closed member) followed by `purgeUser` (removes media / rows; the existing admin route `POST /v1/admin/accounts/:id/delete` does both and writes an audit row). A softer step before deleting: `setSuspended` (`admin/routes.ts`, `accounts.suspend`), reversible. Mutual friendship rows to real members are removed by the purge.

## 7. Stage 2 (PRODUCTION): LATER, only with the owner's explicit OK. NOT executed.

Principles: nothing here runs automatically; no workflow is dispatched by an agent; operator-only; dry run first; real members and cast untouched.
1. **Decide** what production should hold: (a) the fictional cast in the REAL environment is a policy change (today the real DB must hold no test rows and the seed refuses `real`). Options: A. none (production shows only real friends; verify with the core-test environment, recommended); B. a SEPARATE staging core with its own database (`CORE_ENV=test`, option A in `CORE-TEST-ENV.md`) for the owner's iPad; C. real-environment cast as `kind 'npc'` (like the demo cast アイ: `cast/seed.ts`) with a new `seed:cast-real` operator command. Recommend B, then C only if the owner wants lively meadows for first users.
2. **Dry run**: a read-only report (counts per group, ids shortened, which would be created / closed), same style as the cast dry stage. Needs the owner's "go" per group.
3. **Dispatch**: operator runs the workflow by hand (never an agent), one stage at a time, `really` flag off first.
4. **Old testers**: dry list of ids -> owner confirms -> suspend (reversible) -> after a week close + purge. Refuse the owner's own account, the cast, and any account with a finished 3D head (the cast cleaner already refuses these).
5. **Reset**: re-running the seed refreshes times (idempotent upserts); a full reset of the fictional cast = `closeAccount` + `purgeUser` for the seed ids (never a TRUNCATE).
6. **Checks before / after**: counts of users by kind / test flag (real: test = 0); `/v1/me/around` for a real viewer returns only real friends; no row of the cast reachable by a real viewer (`/v1/plazas/:id` 404); friendships and chat threads of old testers gone; audit rows present; money / ledger untouched (the seed holds none).

## 8. Open questions for the owner
O1. (ANSWERED 2026-12-29: oshi includes people; built, section 9.) O2. (ANSWERED: a separate staging core, section 10.) O3. Old tester list: provide the allowlist (ids) for the dry run.

## 9. Person oshi (owner decision 2026-12-29: oshi is also a PERSON, one direction) - ported from the OLD API

The old API already had it (`apps/api`, built for Jupiter and every planet). **Owner decision (2026-12-29, final): 推し and ダチ are SEPARATE, and the core version is built FRESH and simple, not ported.** The old API is only a rules reference (9.1). Friends stay exactly as the core has them: explicit, mutual, only through friend code / QR / link; a mutual oshi NEVER makes a friendship. Read before writing: `planets/planet-home.service.ts` (`feed`, `reachWhere`, `aroundWhere`, `farWhere`, `oshiList`, `push`, `unpush`, `person`), `planet-home.controller.ts` (`rateLimit('oshi:<user>', 60, 600)`), `common/child.ts` (`dachiOf`, `viewerIsYoung`, `scopeSeen`, `notPersonHidden`), and the tests `moon-to-planet.pg.test.ts` (the profile seen by a dachi / a 推し, work scopes) and `work-scope.pg.test.ts`.

### 9.1 The old rules, written down
* **Data:** `follows (follower_id, followee_id)`. **dachi = mutual follows**; **推し = a one-way follow** (the follower sees the followee's works; the followee is not told and sees nothing).
* **Who can be pushed (`push`):** not yourself (400); the person must exist (404); a **young** viewer (under `CHILD_AGE` 15, or no birth year yet) cannot push anyone who is not already a dachi; nobody can push a **young maker** who is not a dachi (403 `CHILD`); **blocked either way** (403 `BLOCKED`). Idempotent. Rate limit 60 per 10 minutes per member (`oshi:<id>`), on push and unpush.
* **Unpush:** a dachi cannot be removed from the list (409 `DACHI`: they are in by themselves; ending the dachi is another act). Otherwise idempotent.
* **List (`oshiList`):** everybody the viewer follows (up to 500), newest first, **dachi marked and sorted first**; closed accounts left out.
* **Around the home (`feed.around`):** works flown in the last 88 h of **dachi (always)** and **推し (only for a viewer who is not young, and never a young maker who is not a dachi)**, not hidden by the viewer, not blocked, not person-hidden (reported); each tagged `rel: 'dachi' | 'oshi'` (dachi first by the SQL, then newest).
* **Far scenery (`feed.far`):** a few STRANGERS' public works (never Saturn, never for a young viewer, never a young maker's). **The core deliberately does not have this** (owner: strangers never appear).
* **What an oshi sees vs a dachi (`scopeSeen`, work scope `planet | dachi | mine`):** a dachi sees `planet` + `dachi` works; an oshi who is not a dachi sees `planet` works only; a stranger `planet` only; blocked nothing; `mine` only the maker.
* **A person's profile (`person`):** the past works of someone who reaches your home (no 88 h limit), same scope rule.
* **Trip lanes:** a young viewer, or a planet without far scenery, gets dachi + 推し instead of strangers.

### 9.2 Old vs core (what was ported, what is stricter, what differs: for the owner)
| Topic | Old API | Core (this port) | Difference / why |
|---|---|---|---|
| dachi | mutual follows | explicit mutual friendship (`friendships`; friend link / code / QR only) | **separate by owner decision**: following each other never makes friends (tested) |
| 推し data | `follows` | `member_oshi` (migration 0025), `GET /v1/me/oshi`, `PUT` / `DELETE /v1/me/oshi/:userId` | fresh table, one direction only |
| list | all follows incl. dachi (dachi first), newest first, max 500 | only the people followed, newest first, paged (`?limit=` 100 default / 200 max, `cursor`), `friend` marks one who is also a friend, max 8888 | friends are not mixed into the oshi list |
| follow a friend | already two follows | allowed (a row is kept), around shows the person once, as `friend` | independent |
| unfollow | 409 for a dachi | always 204 (idempotent); the friendship is untouched | separate |
| follow a stranger | allowed (not young, not blocked) | only when their plaza is open to strangers; **ダチのみ stranger 403 `FRIENDS_ONLY`**; closed / unknown / blocked 404 | **stricter** (the ダチのみ switch exists only in the core) |
| young viewer | cannot push non-dachi; sees dachi only | viewer under 15 or with no birth year: 403 `AGE_RESTRICTED` reason `under_15` for strangers; oshi people never shown to them | same rule |
| young maker | never reaches a non-dachi | their ダチのみ is forced on, so a non-friend gets 403; their works never reach strangers | same effect |
| blocked | 403 `BLOCKED` | 404 (same as a closed account, nothing leaks) | core hides rather than says |
| closed account | left out of the list | left out; purge removes follow rows both ways | same |
| rate limit | 60 / 600 s on push and unpush | 60 NEW follows / 600 s (429 `RATE_LIMITED`); unfollow unlimited | same intent |
| around | dachi + 推し works < 88 h, `rel` `dachi` / `oshi` | `GET /v1/me/around`: friends then oshi people, `relation` `friend` / `oshi`; flying (< 88 h) + inside count | name `friend` for `dachi` |
| far strangers | a few strangers' public works on Jupiter etc. | **none** | owner rule: strangers never appear (Saturn keeps its design lane, section 9.4) |
| work scope `planet / dachi / mine` | per work | **per plaza**: the ダチのみ switch (open = everybody incl. oshi; ダチのみ = friends only); posted / private / taken back / held per work | the core has no per-work `dachi` scope. An old "dachi-only work in an open plaza" has no core equivalent; stricter = make the plaza ダチのみ. A 推し sees exactly what any stranger can open |
| oshi sees a `ダチのみ`-scope / friends-only work? | no (planet only) | no (the whole plaza is closed to them) | same (stricter at plaza level) |
| reported person hidden (`person_hides`), hidden works (`work_hides`) | one-way hide by the viewer | **not ported** (the core has blocks and reports, no per-viewer hide) | listed; ask if wanted |
| a person's profile / past works | `person()` no 88 h limit | the visited plaza: room works >= 88 h, flying < 88 h (existing plaza routes) | same data, core routes |
| notification | none | none (no message, event or count; no "who oshis me") | same |

### 9.3 The core design (as built)
**Cap 8888 followed people (owner 2026-12-29); 60 new follows per 10 minutes unchanged.** Efficiency with up to 8888: every feed reads the followed people with ONE SQL subquery (`oshiVisibleSql`: join `member_oshi` and `users`, active / open plaza / not blocked / not a friend / viewer 15+), never one query per person. `GET /v1/me/oshi` is paged (newest first, stable `created_at, oshi_id` order, offset cursor, 100 default, 200 max) and answers the friend flag with one query per page. `GET /v1/me/around` takes the oshi people who have a work flying (< 88 h) on this planet in ONE grouped query (`oshiWithFlying`, newest post first, at most 100 members per call counting friends) and only then loads those few members; an oshi person with no flying work is not listed around (their room is visited, not shown around). Saturn: the viewer's oshi people are one `w.owner_id IN (subquery)` candidate query with the existing `LIMIT 300` and the seeded order, and the 'is this author an oshi person' flag is one query over the few loaded authors. Index `member_oshi_user_new_idx (user_id, created_at DESC, oshi_id DESC)` serves the list, the cap count and the rate count; the primary key `(user_id, oshi_id)` serves the follow lookup; `member_oshi_oshi_idx (oshi_id)` serves account deletion. (0025 was edited before any deploy to add the index.)
Table `member_oshi (user_id, oshi_id, test, created_at, PK(user_id, oshi_id), CHECK user_id <> oshi_id)`, migration `0025_member_oshi.sql` (additive). Code: `apps/core/src/oshi/service.ts`, routes in `app.ts`, core-types `OSHI_PEOPLE_MAX = 88`, `OshiPersonDto`, `OshiPeopleDto`, `AroundMember.relation`.
**One visibility rule for every feed** (`activeOshiIds`): a followed person counts only while they are active, not blocked either way, not a hidden test row, their plaza is open to strangers now (= what an oshi may see is exactly what any stranger may open: public posts only, never a ダチのみ plaza, never chat / Bluena / friends-only things), and the viewer is 15 or older. A friend is handled as a friend.

### 9.4 Feeds
* `GET /v1/me/around?planet=jupiter|mercury`: friends first (order of friendship), then oshi people (newest first); each has `relation`, the flying works (< 88 h, newest first), `insideCount`. Their room (>= 88 h) = the existing `GET /v1/plazas/:userId/:planet/works` (an open plaza is readable by anyone, so no new access rule). Strangers who are neither never appear, whatever their ダチのみ.
* Saturn home feed (`GET /v1/planets/saturn/orbs?mode=home`): an oshi person's voices are candidates in the `oshi` slot (genre oshi and person oshi share it), treated like a friend for "strangers never get ぐち"; never `recent`. **Saturn is a discovery planet by design** (3 lanes friend / oshi / recent, at most 1 stranger per row): that `recent` lane is kept (a stranger's voice, never ぐち, never a ダチのみ / under-15 author, `source: 'recent'`). One switch removes it (`maxRecentPerRow = 0`): decided: kept (see Decisions).

### 9.5 Seed and tests
Seed `VIEWER_OSHI_PEOPLE` = kuro mizu pochi (open strangers: appear as `oshi`), ibu (ダチのみ now: dormant), ban (blocked), yuu (closed); aoi mei ren oshi the VIEWER (nothing changes for the viewer); kuro <-> mizu; mio -> kuro. Tests (`oshiPeople.test.ts`, `seedAround.test.ts`): matrix friend / oshi / stranger / stranger-who-oshis-me / dormant / blocked / closed / pending / under-15 maker / under-15 viewer; the 88 h border for an oshi person; friend no-op and 409; rate; limit; refusals; quietness; Saturn (friend, oshi source, oshi ぐち, stranger only `recent`, dormant none, remove -> stranger).

**Web (types only).** `apps/web/lib/core/types.ts`: `CoreAround`, `CoreAroundMember` (`relation`), `CoreOshiPeople`; routes `GET /v1/me/oshi`, `PUT` / `DELETE /v1/me/oshi/:userId`. No screen touched.

**Release list.** Deploy core (real) before the web release: `0020_mana_lots`, `0021_avatar_look`, `0022_avatar_robe`, `0023_works_genre`, `0024_saturn_feed`, **`0025_member_oshi`**.

## 10. Stage 2 staging plan (DOCUMENTATION ONLY: nothing below has been run or created)

Owner decision (2026-12-29): the fictional cast goes into a SEPARATE staging core with its own database, NOT the real database.

### 10.1 Why not the real database (plain words)
1. The real core refuses test rows on purpose (start-up check); putting fictional people in would need that guard removed, and a guard that is off one day protects nothing on the next.
2. Real members would meet fictional ones (friends lists, Saturn's "recent" lane, chat limits, counts of members). Cleaning them out later is a deletion on live data.
3. Real money tables (mana, ledger, settlement) share the database; test money and real money must never mix.
4. A wrong seed run (a bad id, a double run) on the real database cannot be undone by a restart; on a separate one you delete the database and begin again.
5. The 88 h and growth checks need the clock moved; that is only possible in a place where nobody real is.

### 10.2 What is created (names follow the existing real core)
| Thing | Real (today) | Staging (new) |
|---|---|---|
| Cloud Run service | `obolo-core` | `obolo-core-test` (min instances 0, max 1-2, same image, `CORE_ENV=test`) |
| Jobs | `obolo-core-migrate`, `obolo-core-admin` | `obolo-core-test-migrate`, `obolo-core-test-admin` (the seed job runs the seed script once) |
| Database | Cloud SQL `obolo-core-pg2`, database `obolo_core` | recommended: a NEW database `obolo_core_test` in the SAME instance (about 0 extra yen; the app marks it `CORE_ENV=test` in `core_meta` and refuses to open a database marked real, and the reverse); stronger isolation = a small separate instance (about 1,500-2,500 yen/month, option B) |
| Secret Manager | `obolo-core-database-url`, `-auth-pepper`, `-resend-api-key`, `-r2-*` | `obolo-core-test-database-url`, `-auth-pepper` (different value), mail stays console or a separate sender, `-r2-*` of a SEPARATE bucket |
| Object storage | the core's R2 bucket | a separate bucket (or a prefix with its own keys); the seed copies the picture / audio files from `apps/web/public` (the seed writes `seed-media-manifest.json` for that) |
| Service accounts | `obolo-core-runtime` | `obolo-core-test-runtime`, allowed ONLY the test secrets and the test database (cannot read real ones) |
| Env flags | `CORE_ENV=real`, `CORE_DEV_AUTH=off`, sign-up invite-only | `CORE_ENV=test`, `CORE_DEV_AUTH=off` (a deployed service never takes dev login), `AUTH_NATIVE_ENABLED=true`, invite-only sign-up, `SATURN_ENABLED=true`, `COLLECT_CORE_ENABLED=true`, face / figure off |
| Workflow | `deploy-core.yml` (manual or `core-v*` tag) | a copy `deploy-core-test.yml` with `SERVICE=obolo-core-test`, `CORE_ENV=test`, manual only, the test secrets (to be written; not written yet) |
| Who can reach it | everyone with the web | the web build of the owner's check points at it (`NEXT_PUBLIC_CORE_URL` of a separate Vercel preview / the lab with `?core=1`); the service URL is unlisted; sign-up needs an invite minted from the test admin job |

### 10.3 Order (dry run first, every step reversible)
1. (owner) Approve the plan and the cost; create the Cloud SQL database, secrets, bucket, service accounts (CORE-SETUP-JA.md style; about 30 minutes in the console, or Claude writes the `gcloud` commands and the owner runs them).
2. (Claude) Write `deploy-core-test.yml` (copy of the real one, section 10.2) and a seed job (`node dist/seed/run.js`: the existing `scripts/seed-test.ts` compiled; it already refuses unless `CORE_ENV=test` AND the database is marked test). PR for review; no run.
3. (owner) Run the workflow by hand (Actions -> Deploy core (test) -> Run workflow). Migrations run as the job first; the log says `checks passed`.
4. (owner) Run the seed job once with `DRY=1` (Claude adds a dry mode: prints counts per group and writes nothing). Read the counts: 28 members, the groups, the posts.
5. (owner) Run the seed job for real; run it twice to prove idempotence (counts unchanged).
6. (owner) Mint one invite from the test admin job, sign up on the staging web with the owner's own e-mail (a real person in the test environment). (Claude, later) a one-line operator command `befriend-cast` that makes the owner's new account a friend of the friends group and gives it oshi people like the seeded viewer, so the owner sees the same world as the tests.
7. Checks (section 11) on the iPad. Then keep it, or reset (10.5).

### 10.4 Cost and risk
* Cost: about 0 to a few hundred yen per month with a new database in the existing instance and scale-to-zero (option A); +1,500-2,500 yen with a separate instance (B). Real mail (a few sends), bucket storage of the cast's pictures (tens of MB). No paid generation anywhere in the seed.
* What could go wrong: (1) the test service pointed at the real database URL by a wrong secret: prevented by the `core_meta` env mark and by the real database's `assertNoTestRows` at its next start (it would refuse to start, which is the loud failure we want); fix = restore secrets, clean the rows with `closeAccount` + purge. (2) real mail sent to fictional addresses: the cast has no auth identities (no e-mail), so nothing can be sent to them. (3) the owner's staging account mixing with a real account of the same e-mail: separate pepper and database = separate accounts. (4) cost surprise: scale-to-zero, max instances 1-2, budget alert. (5) the staging web build leaking into production: separate preview URL, `NEXT_PUBLIC_CORE_URL` only on that project.

### 10.5 Reset path
Seed again (idempotent upserts refresh every time to "now", so flying works fly again), or full reset = for every seeded id `closeAccount` + `purgeUser` (the same code as account deletion), then seed; last resort = drop the database `obolo_core_test` and run the migration job again (it is only fictional data). Never a TRUNCATE; never anything pointing at `obolo_core`.

### 10.6 Who does what
| Owner (console, secrets, money, runs) | Claude (code, docs, tests) |
|---|---|
| approve plan and cost; create DB / bucket / secrets / service accounts; run the deploy and seed workflows; sign up on staging; look on the iPad | `deploy-core-test.yml`, seed job + dry mode, `befriend-cast`, the checklists, the web preview env note; read logs the owner pastes; fix what the checks find |

### 10.7 Old tester accounts: see section 12 ("finding the old testers without a list"). Nothing is run.

## 11. What carries over from staging to production, and the minimal production smoke test

**Carries over (same code + same migrations = same logic):** every rule tested in PGlite or staging that is code or SQL: the 88 h border, who is around (friend / oshi / never stranger), ダチのみ / under-15 / blocked / closed rules, rings and capacity, growth stage, person oshi, the Saturn feed composition, the avatar spec and robe storage, account closing, test-row guards. The migrations run on the real engine in staging first, so a migration that fails on Postgres shows up there (PGlite is Postgres compiled to WASM, close but not identical). A fix made after a staging finding reaches production only when the SAME commit is deployed to production: a fix is code, it is not "copied"; deploy the real core from that commit.

**Does NOT carry over (must be checked separately in production):** production DATA (real members, real counts, old rows with NULLs and old shapes that the migration meets for the first time: take a backup / run migrations on a copy first); FLAGS and ENV (`CORE_ENV`, feature flags like `SATURN_ENABLED`, `NEW_WORLD`, planet-open lists, mail / payment providers, dev auth off); SECRETS and permissions (a missing secret fails only in the real service); SCALE (real traffic, connection limits of the shared Cloud SQL instance, cold starts, rate limits); real mail and real payments (staging uses console mail and test money); the media bucket and its public base URL / CORS; the web build's `NEXT_PUBLIC_*` values; real devices.

**Minimal production smoke test for the release (read-only unless said, a few minutes, no fictional data):**
1. `Deploy core (real)` log says migrations applied (`0020`..`0025`) and `checks passed`; `GET /readyz` and `/health` ok; startup did not refuse (`assertNoTestRows`).
2. `GET /v1/profile/options` lists `avatarLooks`, `avatarRobes`.
3. Sign in as the owner (real account): `GET /v1/me/profile` complete; `GET /v1/me/around?planet=jupiter` answers 200 with `members` (empty or real friends only; no `test` rows possible).
4. (once, owner) PUT the profile with look + robe, GET it back; the fitting-room flow on a throw-away real account: reception PUT + avatar PUT.
5. `PUT/GET/DELETE /v1/me/oshi/:id` with a real friend: 200 / list / 204; the friend is NOT notified (no chat message appears).
6. Saturn (if open): `GET /v1/planets/saturn/orbs` 200.
7. Old web still works with the new core (nothing removed): login, plaza, chat open.
8. Rollback ready: previous Cloud Run revision noted; migrations are additive so a rollback of code is safe.

### Decisions (owner, 2026-12-29; were open questions O3-O5)
* **O3 cutoff day = today (2026-12-29 UTC).** It is the default of the old-tester scan's `cutoff_day` input (the owner can still change it in the form). The scan workflow is NOT written or dispatched yet; it waits for the owner's "go".
* **O4 Saturn keeps the "recent strangers" lane as is** (`maxRecentPerRow` unchanged; never ぐち, never ダチのみ / under-15 authors).
* **O5 no mark on the meadow rider for oshi people.** Oshi riders look like friend riders (`relation` stays in the data only).

## 12. Finding the old testers without a list (plan; code and tests exist, NOTHING was run or dispatched)

(Referred to as "7b" in the owner thread; it lives here because section 7 is the production overview.)

**Premise (owner):** there are no real members yet and the owner cannot list the old tester ids. So in the REAL core database every account except the owner's own login(s) is an old tester or a half-made account. We do not need a list: we need the owner's own account(s), and a scan that proves nothing else could be real.

### 12.1 How the core and the old API relate (checked)
* The real core has its OWN database (`obolo_core`); the old API has its own (`obolo`, same Cloud SQL instance). They are not joined. `OLD_API_URL` is NOT set on the real core, so the old-login bridge (`auth/bridge.ts`, `upsertFromOld`, `scripts/link-old-user.ts`) is off there: no old-API account can have a row in the real core by itself. `link-old-user` refuses to run unless `CORE_ENV=test`.
* So the old testers inside the REAL core DB are only accounts made through the core's own e-mail-code sign-up (invite-only): the owner's tests, half-made profiles, the demo cast. The old API's `TESTER_EMAILS` / `TESTER_ACCOUNT_IDS` allowlist (`apps/api/src/users/tester.ts`) is not stored on any account and does not exist in the core; it does not need a list for this task.
* The OLD API database may hold its own accounts (the older app). Those are outside the core: this scan does not touch them and nothing here deletes them. If they should go too, that is a separate old-API task (read-only count first); tell me and I will plan it. Nothing in the new world reads them.

### 12.2 What was built (read-only)
`apps/core/src/admin/testerScan.ts` `scanOldTesters(db, opts)` + `test/testerScan.test.ts` (PGlite). It only SELECTs.
* Input: the owner's login e-mail(s) (hash lookup, exactly like login and the cast job; never stored or returned) and / or the first 8 characters of the owner's user id; `cutoffDay` (required): the day the first real member could exist; `maxOthers` (default 30).
* Output (masked): per account `id8` (first 8 characters of the id), created DAY, kind, status, avatar summary (`animal/colour/look/robe` or kind), counts of works, mutual friends, open chats, messages sent, PAID orders, last-seen DAY, flags `owner` / `cast`. No name, no e-mail, no full id.
* Proposal = every account that is not an owner, not the demo cast and not already closed. It is WITHHELD (`safe: false`, `proposed: []`) when any stop fires:
  1. no owner account was identified (or an e-mail / prefix matched nothing, or a prefix matched several);
  2. an account was created on or after the cutoff day (it may be a real member);
  3. an account was last seen on or after the cutoff day (in use);
  4. an account has a PAID order (real money: never proposed);
  5. two ordinary members (not owner / cast / test / npc) are friends with each other (looks like real use);
  6. more accounts would be proposed than `maxOthers` (something is not as expected).

### 12.3 The dispatch form (draft, to be added later as `.github/workflows/old-testers-scan.yml`; NOT added now)
Pattern = `seed-demo-cast.yml`: `workflow_dispatch` only (a test, `workflows.test.ts`, pins that operator workflows never run from push / schedule / PR), a Cloud Run JOB `obolo-core-scan` built from the commit, same service account and Cloud SQL as the cast job, the address masked from the first log line, read only through environment variables.
```
inputs:
  owner_email:        masked; the e-mail you log in with (leave empty if you give the prefix)
  owner_user_prefix:  OR the first 8 characters of your user id
  owner_email_2 / owner_user_prefix_2: optional second login of yours
  cutoff_day:         YYYY-MM-DD, e.g. the day before the first real person could have signed up (required)
  max_others:         default 30
job: node dist/admin/testerScanCli.js   (reads env, prints the masked table + proposal + stops; exit code 0 = safe, 3 = stopped; writes nothing)
```
The CLI wrapper (`testerScanCli.ts`) and the workflow file are the small remaining pieces; they are written when the owner says go (they need no secret beyond what the cast job already has).

### 12.4 The steps and who does them
| # | Step | Who | Writes? |
|---|---|---|---|
| 1 | Approve this plan; tell me the cutoff day (the day before the first real person could exist; if unsure, "today") | owner | no |
| 2 | Add the CLI wrapper + workflow (PR) | Claude | no |
| 3 | Actions -> "Scan old testers" -> Run workflow: type your login e-mail in the form (it is masked in the log; or the 8-character id prefix) and the cutoff day | owner | no (READ-ONLY) |
| 4 | Read the masked table: your account marked `owner`, the demo cast marked `cast`, the proposal. If a stop fired, paste the log to me; I explain it and fix the input or the rule. Nothing is ever proposed while a stop is open | owner + Claude | no |
| 5 | Say "suspend these": a second, separate run (`stage=suspend`, the proposed id8 list as input, re-checked by the same scan inside the job; refuses if the scan is not `safe`) -> `status 'suspended'`, sessions revoked, every plaza / around / oshi / Saturn query stops showing them. Reversible with `unsuspend`. Audit row per account. Before / after counts printed | owner runs, Claude writes the stage | yes, reversible |
| 6 | Wait (a week is plenty; nobody real exists, so the only check is that nothing you use broke) | owner | no |
| 7 | Say "close and purge": a third run (`stage=close`), the same re-check, `closeAccount(admin)` + `purgeUser` (removes media, rows, friendships, chats, oshi rows), audit row, before / after counts, anonymous tombstones remain like the cast reset | owner runs | yes, permanent |
| 8 | Check: scan again: only the owner (+ cast if kept) remains; `users` by kind; no orphan rows (the purge test) | Claude reads the log | no |

Safety properties: each writing stage re-runs the scan and refuses unless `safe`; takes an explicit id8 list (never "all"); skips the owner and the cast; cannot touch an account with a finished 3D head (the cast cleaner's rule); never runs from push / schedule; production access only through the owner's dispatch (Claude never touches the real database or the workflow run).

### 12.5 What the owner must do vs what Claude does (summary)
Owner: say go; give the cutoff day; type his login e-mail (masked) into the dispatch form three times at most (scan, suspend, close); read the table; say "suspend" and later "close". Claude: write and test the code and the workflow, explain every stop, never run or dispatch anything.

### Decision (owner 2026-12-30): ONE rule for "who is around me in the plaza"
In the plaza views (My Jupiter / My Mercury `GET /v1/me/around`, Saturn's home feed) a member, friend OR oshi, appears only while they have at least one work posted within 88 h (flying). Friends with nothing flying are NOT in `around` any more (stage 1 listed friends always). Nothing else changes: the friends list / routes, a friend's plaza (`GET /v1/plazas/:id/:planet`, `/works` room >= 88 h, `/flying`) stay readable at any time; strangers never appear. Core: `friendsWithFlying` + `oshiWithFlying` (one grouped query each). Tests: `seedAround.test.ts` (hana and yoru are friends, not around, still visitable; 87:59:59.999 around and not in the room, 88:00:00 not around and in the room), `oshiPeople.test.ts` (uniform rule). Web paths that would lose a way to visit a non-posting friend: see the report of 2026-12-30 (proposal: visit through the friends list `/v1/friends`, not through around / the plaza list).

Friend visit button (owner 2026-12-30): a quiet 「たずねる」 on each friend row (/friends = lab/dachi) and on a friend's profile (planetTemplate/Profile.tsx) opens `/jupiter?plaza=<id>` (`?meadow=1&` added while NEW_WORLD is off); shown whether or not the friend has a flying work (around lists only members with a flying work). Code: lib/planet/visitLink.ts, components/planet/VisitButton.tsx.
