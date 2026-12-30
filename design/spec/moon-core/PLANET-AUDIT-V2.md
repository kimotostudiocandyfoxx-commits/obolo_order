# PLANET-AUDIT-V2: Jupiter / Mercury / Saturn against the shared platform

Status: **DOCS ONLY, 2026-12-30, cost ¥0, no code changed.** Read from `origin/claude/solar-system-home-planets-ew766y` at `4085fe8b9` with `git show` / `git grep` / `git ls-tree`. Nothing was run, no screen was looked at: every "done" means "the code and its tests say so". Companion to `PLANET-RECIPE-V2.md` (the recipe and the three-layer model).
Paths: `W/` = `apps/web/`, `C/` = `apps/core/src/`, `T/` = `packages/core-types/src/`.

**Status words:** **done** = same shared implementation as the best one; **partial** = some of it; **different** = a separate implementation of the same feature (drift risk); **missing** = nothing found. "J" Jupiter, "M" Mercury, "S" Saturn (My Saturn v1, closed flag).
**Sizes:** S = under 1 day, M = 1-3 days, L = a week or more (Claude working alone, ¥0). **Risk:** what could break in a stable planet.

## 0. Read this first (the ten findings)

1. **One feature, many switches.** Opening a planet is decided in 7 places: `PLANETS.<id>.available` (`W/lib/planet/planets.ts`), `released` in the rocket sky list (`W/lib/moon3d/planets.ts`, which has its **own** `PlanetId = 'jupiter' | 'mercury'`), `CORE_PLANETS` (`W/lib/core/corePlazaProvider.ts`), `releasedPlanets` / `FLAGGED_PLANETS` (`T/planets.ts`), `openPlanetsOf` (`C/planets/open.ts`, `SATURN_ENABLED`), `saturnPlayOn()` (`W/lib/saturnplay/flag.ts`), and `showsNewHome` (`W/lib/planetHomes.ts`). They already disagree: Mercury is `available: true` in the web config but `released: false` in the rocket list.
2. **The rocket exists for Jupiter only.** Landing: `MeadowCanvas.tsx` line ~1729 `currentPlanet().id === 'jupiter'`, `LANDING_AT` constant. Departure: `rocketDepartOn` is true for Jupiter only (`W/lib/moon3d/departure.test.ts`: "the others keep the carousel for now"). Mercury is not offered by the rocket card; Saturn leaves with `router.push('/moon')` (`W/components/saturn/SaturnReal.tsx`).
3. **The avatar is split.** The Moon, the rocket landing/departure (`createAnimalFig`) and Saturn's rider (`lib/rider`) use the user's **animal**. The Jupiter/Mercury plaza hero and friends are still `createPlanetMini` + friend kits with a kit member (`MeadowCanvas.tsx` ~1003, `lib/trip3d/friendKits.ts`). So on Jupiter the animal that steps out of the rocket is probably swapped for a kit figure when it takes over (to confirm on screen). `lib/rider` is used in production only by Saturn; for Jupiter/Mercury it is a lab (`/lab/rider`), owner iPad check D1 pending.
4. **Followers exist twice.** Jupiter/Mercury/rooms/temple: DOM sprites (`W/components/follower/PlanetFollowers.tsx`, tested at 4 sizes). Saturn: the Moon's 3D Bluena object placed by hand in its own camera frame (`SaturnPlay.tsx` + `components/moon3d/bluenaModel.ts`), no Bati chip. `FollowerScene` still lists `'saturn'` (unused) and `MeadowLab.tsx` hard-codes `planetId === 'mercury' ? 'mercury' : 'jupiter'`.
5. **Moon furniture: Saturn bypasses the slot table.** `PLANET_SLOTS.saturn` is `provisional` and unused; `SaturnPlay.tsx` scales the group by `TRIKE_LEN / 2.9` and adds `FURN_SHIFT` by hand. The shared mount is fine; the slot data cannot carry a planet's own world scale.
6. **The 88 h "eligible flying work" query is written four times** (`C/works/service.ts` flying list, `C/oshi/service.ts` `friendsWithFlying` and `oshiWithFlying`, `C/saturn/feed.ts` `loadCandidates`). The Saturn copy also excludes works with an **open report** (`reports.state = 'open'`); the around queries do not (to confirm whether that is intended).
7. **Two timed-media players.** `W/lib/planet/songPlayer.ts` (Mercury) and Saturn's `lib/saturnplay/voiceFlow.ts` + card. The planned `components/planet/players/` was never built.
8. **Saturn has three worlds in the repo:** the old common home (`components/planetHome/*`, `SaturnBallScene`), the Ring Dunes plaza style on the Meadow path (`components/planet/dunes/dunesWorld.ts`, 416 lines, used by `/lab/planet/saturn` and by `planet-check`), and My Saturn v1 (`components/saturn/*`, the real one). `scripts/planet-check.mjs` and `lib/planet/conformance.ts` only see the Meadow path, so Saturn's real scene is not covered by the conformance script.
9. **The planet ids and shared constants are duplicated:** `PLANET_IDS` (W, T, a third in `moon3d/planets.ts`), `GROWTH_THRESHOLDS` (W and T, kept equal by a comment), Saturn genres (`T/genres.ts`, `SATURN_GENRES_LOCAL` in `W/lib/saturnplay/config.ts`, `PLANETS.saturn.oshiWords`, kept equal by tests).
10. **Mercury's production route is still the old world:** `W/app/mercury/MercuryView.tsx` mounts the old `MercuryWorld`; the 3D reef is reachable at `/lab/planet/mercury` (the rocket list's route). Jupiter's `/jupiter` shows the 3D meadow only when gated (`jupiterMeadowOn`).

---

## 1. Feature table (rows = platform feature; columns = J / M / S)

Format per cell: **status**, files, then the recommended action in the last column (per row). "Align to X" = make the others behave like X.

### 1.1 Avatar, vehicle, followers, furniture

| # | Feature | Jupiter | Mercury | Saturn | Action |
|---|---|---|---|---|---|
| A1 | **User's animal avatar** (one spec, `memberLookOf`) | **different**: hero/friends = `createPlanetMini` + kit member (`W/components/meadow/MeadowCanvas.tsx` ~1003, `W/lib/trip3d/friendKits.ts`); landing/departure use the animal (`meadow/rocketLanding.ts`, `rocketDeparture.ts` via `moon3d/animalHero.ts`) | **different**: same as J, jelly form | **done**: animal from the profile spec (`SaturnReal.tsx` `useCoreLooks`, `components/saturn/trike.ts`, `lib/rider`) | **Align J and M to S/Moon** (animal rider). L. Blocked by owner D1 iPad approval (RIDER.md). Do last (section 3, P2-5). |
| A2 | **Rider on the vehicle** (`lib/rider`: `createMount`, `createRider`, `ridePose`, `seatedSkin`, `clipCheck`) | **partial**: lab only (`/lab/rider`, `W/components/lab/rider/RiderLab.tsx`), not in the plaza | **partial**: lab only (jelly bowl + arms/tint helpers `jellyArms.ts`, `jellyTint.ts`) | **done** for the trike (`W/lib/rider/trikeMount.ts`, `components/saturn/trike.ts` `loadTrikeRider`; GLB with placeholder fallback) | **Promote the pattern** (loader + placeholder fallback) into `createMount`; later wire J/M. `RideForm` = `'jupiter'\|'mercury'\|'trike'` vs planet config `RiderForm`: unify vocabularies (P1-1). S/M. |
| A3 | **Friends / crowd figures** | **done** (kit `winged`, instanced, <= 14 radius) | **done** (kit `jelly`) | **different**: orbs with face icons (`orbField.ts`, `avatarThumb` atlas); config says `friendKit: 'ring'` (kit exists in `friendKits.ts`, unused by the real scene) | **Leave** (planet-specific L3). Remove `ring` from the check once S decides; keep kits as fallback only. |
| A4 | **Followers: Bluena + Bati follow** (`W/lib/follower/placement.ts`, `W/components/follower/PlanetFollowers.tsx`) | **done** (`MeadowLab.tsx` line ~733, `scene='jupiter'`, anchor = hero point, mode `mount`) | **partial**: same layer but via the hard-coded ternary (`scene='mercury'`); `batiArtOf` has `/lab/bati/mercury.webp` | **different**: 3D `createBluenaFollower` placed in the camera frame, sized by camera distance, tap by screen pick; no Bati chip (`components/saturn/SaturnPlay.tsx`); `FollowerScene 'saturn'` is dead code | **Promote Saturn's 3D placement as the 3D mode of the follower module; keep DOM mode for plaza scenes; one `scene`/`mode` per planet in config.** M. Risk: low for J/M (DOM path unchanged). Replace the ternary with `currentPlanet().id` (S). |
| A5 | **Moon furniture at the My-entrance** (`W/lib/moon3d/planetFurniture.ts` `PLANET_SLOTS`; mount `W/components/planet/planetFurniture.ts`) | **done** (slot (-3.3, 4.6); mount for all plazas in `MeadowCanvas.tsx` line 744; collider in `MeadowLab.tsx`; tests `planetFurniture.test.ts` x2) | **done** (slot (-3.6, 8.0)) | **different**: slot `provisional` and **unused**; group hand-scaled `TRIKE_LEN / 2.9` + `FURN_SHIFT` (about (-5.0, 17.5)) in `SaturnPlay.tsx` ~line 50; the slot test keeps slots z < 9.5 so the real position cannot be a slot | **Add `heroH` + `origin` (or world offset) to the slot, Saturn uses `entranceFurniture`/`entranceSolid` without hand maths.** S. |
| A6 | **Rocket landing** (`meadow/rocketLanding.ts`, `lib/moon3d/landing.ts`, `LANDING_AT` (-6.5, 14, h 7.2)) | **done** (guard `currentPlanet().id === 'jupiter'`, own plaza only, `?rocketarrive`) | **missing** (no landing; the rocket list has Mercury `released:false`, route `/lab/planet/mercury`) | **missing** (arrives by route; no rocket) | **Landing spot from config; Mercury and Saturn use it.** M. Risk: the furniture slot and landing rocket were checked clear of each other for J/M only (`planetFurniture.test.ts`). Saturn: landing must clear the bridge ramp (z ~22.6) and the trike start (0, 29). |
| A7 | **Rocket departure** (`meadow/rocketDeparture.ts`, `lib/moon3d/departure.ts` `rocketDepartOn`, destination card `components/moon3d/PlanetJump.tsx`, `lib/moon3d/destinations.ts`) | **done** (sky planet tap, `PlanetWarp` -> `planet:rocketTap` -> card) | **different**: old warp carousel (`rocketDepartOn('mercury')` false) | **missing**: `onExit -> router.push('/moon')`; Saturn is not in `destinations`; no sky planet in My Saturn | **Generalise the departure to any plaza scene; Saturn gets an exit that plays the same departure (own spot).** M. |
| A8 | **Rocket pace + brush appear/vanish** (`lib/moon3d/rocketSpeed.ts` `ROCKET_SPEED` 1.25; `meadow/plazaFx.ts`, `moon3d/BrushArrival.tsx`) | **done** | **partial**: plaza friends use `createPlazaFx(... currentPlanet().id)` (per-planet palette); no rocket scenes | **missing** | Comes with A6/A7. S once A6/A7 exist. |
| A9 | **Camera rules (thumb reach, yaw rate, bank <= 3 deg, no shake, no FOV push)** | **different**: Meadow follow camera inside `MeadowCanvas.tsx` | **same as J** | **done, extracted**: `W/lib/saturnplay/cameraDirector.ts` (pure, tested), constants in `config.ts` `CAM` | **Promote `cameraDirector` to `W/lib/camera/director.ts`**; J/M read the same limits (no behaviour change). S. Risk: none if only moved. |

### 1.2 Server rules and data flow

| # | Feature | Jupiter | Mercury | Saturn | Action |
|---|---|---|---|---|---|
| B1 | **88 h flying / inside** (`T/flying.ts`; `C/works/service.ts`; `C/plazas/service.ts`) | **done** (kind `art`; routes `/v1/plazas/:id/jupiter(/works|/flying)`) | **done** (kind `song`; same routes) | **done but own pool**: `C/saturn/feed.ts` (`posted_at > now - 88 h`, bands 0-8-40-88 h, `saturn_seen`) | **Extract one SQL fragment / helper `flyingWorks(planet, viewer, relation)`** used by works, around, Saturn. M. Risk: touches reads of two released planets; protect with the existing boundary tests (87:59 / 88:00, `plaza.test.ts`, `seedAround.test.ts`, `oshiPeople.test.ts`, `saturn.test.ts`). |
| B2 | **Around / friends vs oshi** (owner rule 2026-12-30; `C/plazas/service.ts`, `C/oshi/service.ts`) | **done** (`GET /v1/me/around?planet=jupiter`, `members[].relation`) | **done** | **partial**: friends + oshi people + oshi genres + recent strangers (deliberate: D8; `ぐち` never to strangers); no `relation` in the DTO beyond `source` | **Leave the lane design (L3); share the base predicate and relation lookup (B1).** Decide: reports hold in around (see finding 6). |
| B3 | **Works / post flow** (`C/works/create.ts`: create, `/post`, `/unpost`; `W/lib/works/post.ts`; furniture launch) | **done** (art) | **partial**: song kind rules exist (`T/planets.ts`); real song generator not connected (CONSISTENCY-PLAN F7, Music GPU) | **partial**: server done (kind `voice`, `genre`, `PATCH /v1/works/:id/genre`, kindRules 60 s / 2 MB); **no web voice-create to `POST /v1/works` found** (recording code is `SaturnLesson.tsx`, `lib/mic/*`, `app/voice`); posting would fly through the Moon furniture like the others | **Leave posting through furniture (shared).** Saturn needs its web "make a voice" step wired (P2). M. |
| B4 | **Plaza routes / visit others** (`W/lib/core/corePlazaProvider.ts`, `lib/planet/plazas.ts`, `visit.ts`) | **done** (`CORE_PLANETS`) | **done** | **missing by design?**: no plaza provider; others reached as orbs, own works via `/v1/me/works?state=posted` (`coreSource.ownVoices`) | **Decide** if Saturn ever lets you visit a person's record (open question); if yes, add to the provider. Replace `CORE_PLANETS` by config. S. |
| B5 | **Avatar spec in DTOs / thumbnails** (`T` `avatarSpecOf`, `W/lib/avatar/spec.ts`, `thumb.ts`, `thumbQueue.ts`) | **done** (around, rings) | **done** | **done** (orb face icons from the same spec) | **Leave.** |
| B6 | **Release switch** (see finding 1) | `available: true`; core `releasedPlanets` | `available: true` but rocket list `released:false`; core released | `available: false`; core `FLAGGED_PLANETS` + `SATURN_ENABLED` (default off); web `saturnPlayOn()`; `PLANET_SLOTS.saturn.provisional` | **One `release` field in config, others derived or asserted equal by a test.** M. Blocks Venus. |
| B7 | **Telemetry** (`W/lib/gl/report.ts`, `beacon.ts`, `C/telemetry/gl.ts`) | **missing** (only `TempleStart.tsx` reports) | **missing** | **missing** | Call `reportGlOk('<scene>')` in each 3D scene. S. |
| B8 | **Constants** (`PLANET_IDS`, `GROWTH_THRESHOLDS`, genres) | W/T duplicated | — | genres in 3 places | **T is the single source; web imports or a test asserts equality.** S. |

### 1.3 Scenes, content, checks

| # | Feature | Jupiter | Mercury | Saturn | Action |
|---|---|---|---|---|---|
| C1 | **Scene** | **done**: Meadow plaza (`MeadowCanvas.tsx` 2,178 lines, `MeadowLab.tsx` 840); entry gated (`app/jupiter/JupiterView.tsx`, `jupiterMeadowOn`) | **done in lab**: reef pack `components/planet/reef/*`; production `/mercury` still the old `MercuryWorld` | **own scene**: `components/saturn/*` (SaturnPlay 198 lines + world/orbField/trike/HouseInterior/interiorWorld) + `lib/saturnplay/*` (pure logic, 44 -> 67 unit tests, 16 e2e) ; dunes pack unused by the real scene | **Declare `scene` in config; leave L3.** Mercury: move the production route to the 3D reef when the owner opens it (P3). |
| C2 | **Growth stages (My-object grows with works inside)** | **done** (`meadow/myTreeGrowth.ts`, tests) | **done** (reef shell/islet) | **missing**: My Record is one fixed object; `growth` config exists but no stage art | **Open question to owner**; if wanted, a stage 0-8 contract in L1. M. |
| C3 | **Rooms** (`components/interior/InteriorRoom.tsx`, `roomTheme.ts`, `oshi/OshiTreeRoom.tsx`) | **done** | **done** (shell theme) | **different**: house interior `HouseInterior.tsx` / `interiorWorld.ts` / `lib/saturnplay/interiorLayout.ts` (helix of own voices; owner has asked to rebuild it as a ride up a ramp, 2026-12-30); no oshi room (oshi = record cottages with a genre sheet) | **Leave (L3).** Contract: own posted works newest first, cap 88, furniture + followers present. |
| C4 | **Showtime** (`lib/showtime/theme.ts`, `components/showtime/seat.ts`) | **done** | **done** (reef + shell seat) | **partial**: config `showtime: { background: 'dunes' }`; theme falls back to meadow; no ring sofa | **Leave until needed (P3).** |
| C5 | **Frame / warp disc / paint** (`components/frame/planets/<id>.ts`, `planet/warp/*`) | **done** | **done** | **done** (frame `saturn.ts`, `paint` in config) | **Leave.** |
| C6 | **Timed-media player** (`lib/planet/songPlayer.ts`) | n/a | **done** (song) | **different**: `lib/saturnplay/voiceFlow.ts` + card, HTMLAudioElement unlocked on first touch, explicit second-tap collect | **Merge into one player with modes** before Venus. M. |
| C7 | **Reduced motion** | **done** (`FX_RICH` / `REDUCED_FX` in Meadow; rocket scenes take `reduced`) | **done** (same) | **done** (`G.reduced`, camera director 0.6 s cut) | **Leave; later one shared reader** (S). |
| C8 | **Budgets** (< 45 draws, < 80k tris) | plaza 47 / 59.6k (12/19; old limits 50 / 65k) | plaza 35 / 51.2k | race 26 / 52k, sky 25 / 58k, interior 19 / 14k, furniture +1 draw (software GL, `window.__saturn.stats()`) | Add Saturn scenes to `planet-check`. M (P1-2). |
| C9 | **Conformance** (`lib/planet/conformance.ts`, `scripts/planet-check.mjs`) | **done** (0 warnings, 12/19) | **done** | **partial**: data items run; scenes measure the dunes plaza, not My Saturn; no checks for followers / furniture / rocket / release | **Extend** (P1-2). |
| C10 | **Entry route** | `/jupiter` gated meadow | `/mercury` old world; 3D at `/lab/planet/mercury` | `/saturn` -> `SaturnView.tsx`: `saturnPlayOn()` ? `SaturnReal` : old home | **One `entry` pattern in config** (P1-1). |
| C11 | **Tests** | `planetFurniture`, `placement`, `rocket*`, `conformance`, `planets` | same + `songPlayer` | `saturnplay.test.ts`, `interiorLayout.test.ts`, e2e `saturn-play.spec.ts`; no test for follower/furniture/rocket in Saturn | Add after P1 items. |

---

## 2. Drift hot spots (where "same thing, slightly different" is most likely)

| Spot | Files | Why dangerous |
|---|---|---|
| Release / registry | `W/lib/planet/planets.ts`, `W/lib/moon3d/planets.ts`, `corePlazaProvider.ts`, `T/planets.ts`, `C/planets/open.ts`, `lib/saturnplay/flag.ts`, `lib/planetHomes.ts` | Venus would add a 7th copy of each. Already inconsistent for Mercury. |
| Followers | `PlanetFollowers.tsx` vs `SaturnPlay.tsx` Bluena block | Same owner rule ("Bluena follows on every planet"), two code paths with different tap/size/placement. |
| Furniture | `PLANET_SLOTS` vs `SaturnPlay.tsx` hand maths | A design swap on the Moon works in both, but a slot fix does not reach Saturn. |
| 88 h SQL | `works/service.ts`, `oshi/service.ts`, `saturn/feed.ts` | A change to the rule (e.g. reports hold, test rows) must be made 4 times. |
| Rocket | `MeadowCanvas.tsx` jupiter guard, `departure.ts` | The Moon <-> planets feel differs per planet; Mercury/Saturn feel unfinished. |
| Avatar | `MeadowCanvas.tsx` kit hero vs `lib/rider` animal | The signature owner promise "same look everywhere" is not true on Jupiter/Mercury yet. |
| Two animal loaders | `W/lib/animal3d/loadAnimal.ts` vs `W/lib/chat3d/avatar.ts` (`animalProto`, no look/kazari) | Noted in CONSISTENCY-PLAN F1; affects chat, not planets. |

## 3. Prioritised alignment backlog

Priority: **P1** = do before building Venus/Mars/...; **P2** = soon, before the planet that needs it; **P3** = nice to have. "Blocks" = which next planet it blocks if skipped.

| ID | Item | Align to / promote | Size | Risk | Blocks |
|---|---|---|---|---|---|
| **P1-1** | **DONE 2026-12-30 (registry + cutover areas, see recipe 3.1; call-sites left below).** **One planet release + registry table.** Add `release`, `scene`, `entry`, `sky`, `icon`, `landing`, `furnitureSlot`, `ride`, `followers` to `PlanetConfig`; derive `moon3d/planets.ts` (kill its own `PlanetId`), `destinations.ts`, `CORE_PLANETS`, web `released`; add a test that web and `T/planets.ts` agree; replace `flag.ts` by the field. | new: config (best parts: J/M entry + S flag) | M | Medium: touches the Moon sky/destinations for J/M; guard with `destinations.test.ts`, `planets.test.ts`, conformance. Keep J/M `open`. | **Venus, Mars, all** (each would add 7 edits) |
| **P1-2** | **PARTLY DONE 2026-12-30 (registry hard items + platform soft WARN items in `conformance.ts`; Saturn scene perf probe in planet-check still open).** **Conformance + planet-check cover Saturn's real scene** and the new platform items (release agree, followers present, furniture slot used, rocket landing/departure present for an open planet, `reportGlOk`, no planet-id literal outside allowed files). Replace the dunes-plaza probe for Saturn by `/lab/saturn?manual=1` stats. | extend S's `window.__saturn.stats()` pattern to a common `window.__planet.stats()` | M | Low | all (safety net) |
| **P1-3** | **Furniture slot carries world scale/origin**; Saturn drops the hand maths; `PLANET_SLOTS.saturn` becomes real. | align S to J/M | S | Low (J/M data unchanged) | Venus/Mars (they have own-scene or plaza choice) |
| **P1-4** | **Follower unification:** one module, `mode: 'dom' \| 'scene3d'`; Saturn uses the shared 3D mode (promoted from `SaturnPlay.tsx`); `MeadowLab` ternary -> `currentPlanet().id`; remove dead `'saturn'` scene or implement it. | promote Saturn's 3D placement, keep J/M DOM | M | Low-medium (rendering order in Saturn; tap targets) | Venus (plaza -> DOM, ok), any own scene |
| **P1-5** | **One flying-work query on the server** (`flyingWorks`), used by `works/service.ts`, `oshi/service.ts`, `saturn/feed.ts`; decide the reports-hold rule once. | new shared fragment; boundary tests exist | M | Medium: reads of two released planets; run `plaza.test.ts`, `seedAround.test.ts`, `oshiPeople.test.ts`, `saturn.test.ts` + a SQL-level snapshot | Mars/Neptune feeds; Venus (radio flying) |
| **P1-6** | **Rocket generalisation:** landing spot and sky/icon from config; Mercury and Saturn land and depart with the same code; Saturn's exit plays the departure; Saturn and Mercury appear in `destinations` when open. | align M and S to J | M | Medium: `MeadowCanvas.tsx` big file; the Jupiter landing must stay identical (before/after capture). Saturn: landing vs bridge ramp and trike start. | Venus (arrival), all |
| **P1-7** | **Growth stages for ALL My ~ places** (owner 2026-12-30): one L1 contract (config `growth`, thresholds 1-3-6-11-20-33-55-88, Jupiter My Tree as reference), per-planet stage visuals; Saturn My Record needs a stage set (design note in recipe §8, not built). | align all to J; Mercury already done | M (contract) + art per planet | Medium: touches J/M My-object code only if the contract is extracted | all new planets |
| **P1-8** | **Mercury connect behind flags** (owner 2026-12-30): registry/release, rocket landing + departure, furniture slot, followers (replace ternary), 88 h; production `/mercury` route unchanged until the 3D reef is ready; open with the final release. | align M to J | M (folds into P1-1/3/4/6) | Medium | Mercury release |
| **P2-1** | **Promote `cameraDirector`** to `lib/camera/director.ts` (move only). | S -> shared | S | None | Mars/Neptune (vehicles) |
| **P2-2** | **One timed-media player** (modes sample / full-on-tap / explicit second tap collect / resume); merge `voiceFlow` core with `songPlayer`. | merge S + M | M | Medium (Mercury song playback; iOS audio unlock) | Venus (long audio + resume) |
| **P2-3** | **Single source for constants** (`PLANET_IDS`, `GROWTH_THRESHOLDS`, genres). | `T` | S | Low | — |
| **P2-4** | **`reportGlOk` in Meadow and Saturn scenes.** | shared `lib/gl` | S | None | — |
| **P2-5** | **Avatar alignment of Jupiter/Mercury** (hero and crowd to the animal rider; friends crowd = baked/instanced animal figure; removes the likely swap after the rocket landing). | align J/M to S/Moon | **L** | **High**: changes the look of the two stable planets; needs the owner's D1 iPad approval; one planet at a time with before/after; perf (`rider/crowd-budget.json`) | none (but it is the "same look everywhere" promise) |
| **P2-6** | **Saturn web "make a voice" -> `POST /v1/works`** (record, genre pick, post through the furniture). | uses shared works flow | M | Low; needs the owner's flow decision | Saturn release |
| **P2-7** | **Retire Saturn's old dunes plaza pack when My Saturn opens** (owner decided 2026-12-30); until then it is the conformance target. | owner decision | S | low | — |
| **P3-1** | Mercury production route to the 3D reef; Jupiter gate removal when the owner opens them. | — | S-M | owner call | — |
| **P3-2** | Saturn Showtime backdrop + ring sofa; Saturn oshi room (if wanted). | — | M | — | — |
| **P3-3** | Shared reduced-motion reader; one animal loader (`chat3d/avatar.ts` vs `animal3d/loadAnimal.ts`). | — | S / M | low | — |
| **P3-4** | Add the Jupiter `oshiWords` list to config (currently the shared categories) and `friendRadius`/`crowd` for Saturn/Mercury if they differ. | — | S | none | — |

Suggested order: P1-2 and P1-1 first (safety net, then the table), then P1-3, P1-4, P1-6, P1-5 in any order (they touch different files), then P2-1..P2-4, then P2-2, P2-6, and last P2-5. Venus can start after **P1-1, P1-2, P1-3** if it is a plaza planet; P1-4 and P1-6 are needed for its follower and rocket arrival to be "free".

## 4. What was not checked (honest list)

- No screen, no device, no test run. Mercury's/Jupiter's behaviour on a real iPad is as described in their own docs, not re-seen.
- Whether the Jupiter plaza really shows a visible figure swap after the rocket landing (code says the animal figure hides and the kit rider appears: `MeadowCanvas.tsx` ~1424, `rocketLanding.ts` `heroHidden`): to confirm on screen.
- Whether keep-from-room, furniture launch and `POST /v1/works/:id/post` are exercised with a real core end to end (CONSISTENCY-PLAN §11 says no e2e names the 88 h clock jump on the web).
- Sizes S/M/L are Claude-only estimates, no meetings, no owner review time, no real-device tuning.
- The Saturn house interior is being rebuilt (owner 2026-12-30, ride up a ramp instead of scrolling); the audit describes the version on the branch.

## 5. Cutover groundwork (2026-12-30, owner: "move everything to the new world, timing is yours")

**Done (code, `apps/web`):** `lib/planet/registry.ts`, `lib/core/newWorldAreas.ts` (+ tests), derived lists, `JupiterView`, `app/page.tsx`, `app/moon/page.tsx`, `lib/core/flag.ts` now ask `newWorldArea(...)`. Defaults unchanged.

**Call-sites still to switch (files owned by other lanes were not edited):**
| File | Now | Switch to |
|---|---|---|
| `components/meadow/MeadowCanvas.tsx` ~1729 | `currentPlanet().id === 'jupiter'` (landing) | `registryOf(id).rocket.landing` |
| `components/meadow/MeadowLab.tsx` ~733 | `planetId === 'mercury' ? 'mercury' : 'jupiter'` | `registryOf(planetId).followers.scene` |
| `lib/saturnplay/flag.ts`, `app/saturn/SaturnView.tsx` | own env / session flag | `newWorldArea('saturnScene')` (keep `?saturn=1` session override) |
| `components/saturn/SaturnPlay.tsx` | hand-scaled furniture, own Bluena, `onExit -> /moon` | shared slot with scale, shared follower 3D mode, rocket departure |
| `lib/planet/visitLink.ts` `VISIT_PLANETS`, `components/planet/VisitButton.tsx`, `components/temple/StartEntry.tsx` | own list / `NEW_WORLD` | `corePlanetIds()`, `newWorldArea('jupiterMeadow' / 'templeEntry')` |
| `app/mercury/MercuryView.tsx`, `lib/planetHomes.ts` callers | old world / old home switch | `sceneLive('mercury')` once the reef route exists; retire with `oldScreensRetired` |
| core: `T/planets.ts`, `C/planets/open.ts` | separate package | stay; asserted equal by `registry.test.ts` |

**Proposed cutover order (each = one area flip, owner iPad check first, rollback = unset the env):**
1. `moonEntry` + `friendsChat3d` + `templeEntry` together (the Moon is the front door) after the production smoke test of the core.
2. `rocketJourneys` + `jupiterMeadow` (Jupiter already has landing/departure; needs the avatar alignment done and the common-home gaps decided).
3. `mercuryReef` after P1-8 (landing, departure, furniture, followers, 88 h) and the 3D reef route; opened with the final release.
4. `saturnScene` after SATURN_ENABLED + migrations 0023/0024, house interior, make-a-voice flow; the old dunes pack is retired in the same step.
5. `oldScreensRetired` after a trial period with none of the above rolled back.

**Update 2026-12-30 (Mercury in the rocket list, owner decision):** done: Mercury is a destination by default; `/lab/planet/<id>` mounts `BrushArrival`; Mercury departure uses the shared card (`ROCKET_DEPART_PLANETS` = registry). **Still open (P1-6):** Mercury landing (needs the `currentPlanet().id === 'jupiter'` guard in `MeadowCanvas.tsx` ~1729 replaced by `registryOf(id).rocket.landing`, a landing spot in config, and a check that the spot clears the conch / My Island and the furniture slot at (-3.6, 8.0)); the departure clamp in `MeadowCanvas` (`clamp`: "keep clear of My Tree (0,0), d >= 9") was written for My Tree, check it against the larger conch on screen; Saturn is not a destination (no sky entry, no landing).
