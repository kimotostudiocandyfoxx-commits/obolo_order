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
* **New core read**: `GET /v1/me/around?planet=jupiter|mercury` (`plazas/service.ts aroundFriends`, core-types `AroundDto`): ONLY the viewer's mutual, active, unblocked friends, each with look fields (animal / colour / look / robe, same as ring / chat member), `online`, `insideCount` (<= 88) and the `flying` works (newest first). Strangers never appear, whatever their ダチのみ says.
* **Leak guard**: `WorksDeps.testRows` (app.ts sets `cfg.CORE_ENV === 'test'`): when false, `listPlazas` lists only `npc` rows that are not flagged test, `loadOwner` answers 404 for a test-flagged owner, `aroundFriends` joins out test rows. (Before: the list read `kind in ('test','npc')` in any environment; harmless only because the real database holds no such rows, which startup also checks.)
* **Tests** (`apps/core/test/seedAround.test.ts`, vitest + PGlite, injected clock; `seed.test.ts` updated): cast composition; around = exactly the friends; look fields; flying / inside counts per member; Mercury; friend-of-friend isolation; the 88 h border at 87:59:59 / 88:00:00 / +-1 ms; re-seed later moves times and duplicates nothing; taken back leaves at once; ダチのみ / under-15 / closed / blocked / pending; plaza list shells and order; test rows invisible with `testRows:false`; visit data (section 4).

## 3. How the web should read "around my tree" (for the later web lane)

| Need | Call | Notes |
|---|---|---|
| Friend riders + their flying works around My Tree | `GET /v1/me/around?planet=jupiter` | one request; the rider is drawn from `avatar` + `memberColor` + `avatarLook` + `avatarRobe` (`memberLookOf` -> `spec`), no second request. `flying[]` = the works to show orbiting / on the meadow; `insideCount` = the friend's tree growth. |
| A friend's room (works >= 88 h) | `GET /v1/plazas/:userId/jupiter/works?limit=88&cursor=` (+ `?ring=`) | pinned first, then newest; cap 88; held / taken-back / deleted / private never |
| Their tree (stage, rings, oshi words) | `GET /v1/plazas/:userId/jupiter` | `worksCount`, `stage`, `rings`, `oshi`, `relation`, `gated` |
| Oshi | not a per-member follow in the core | "oshi" on Jupiter / Mercury = the 8 `oshi` category trees INSIDE a plaza (`plazas.oshi`); on Saturn = the viewer's followed genres (`saturn_oshi_genres`). There is no "follow this person" row, so "neither friend nor oshi" reduces to "not a friend" for people. If the owner wants followed PEOPLE, that is a new table (open question O1). |

Web wiring facts and gaps are in section 5. Rule for the meadow: friends are drawn from `/v1/me/around`; do NOT build the friend riders from `/v1/plazas` (that list also holds the seeded "guest" strangers in the test environment).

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
O1. "Oshi" as followed PEOPLE (a follow table) or only the 8 oshi category trees inside a plaza? Today only the latter exists. O2. Which production option (section 7.1)? O3. Old tester list: provide the allowlist (ids) for the dry run.
