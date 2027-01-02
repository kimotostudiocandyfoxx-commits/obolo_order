# PLANET-RECIPE-V2: how to build a new planet (and keep every planet the same where it should be)

Status: **DOCS ONLY, 2026-12-30. No code changed, no paid call, cost ¥0.** Read from the tip of `claude/solar-system-home-planets-ew766y` (`4085fe8b9`) with `git show` / `git grep`. Nothing was run in a browser, so "done" below means "the code and its tests say so", never "seen on an iPad".
Replaces `design/spec/new-planet-recipe.md` (2026-12-19, made when Mercury was built from Jupiter). That file stays as history; this file wins where they differ.
Companion: `PLANET-AUDIT-V2.md` (the table: every shared feature x Jupiter / Mercury / Saturn, with the alignment backlog).
Paths: `W/` = `apps/web/`, `C/` = `apps/core/src/`, `T/` = `packages/core-types/src/`.

## 0. The point in six lines

1. A planet is **data (L2) + a few planet-only pieces (L3) on top of a platform that is built once (L1)**.
2. The old recipe was written when the platform did not exist. Since then the Moon, the new core, the animal avatar and rider, the rocket, the Bluena follower, the Moon furniture, person-oshi, the uniform 88 h rule and Saturn's trike / race / bridge / house interior were built. Most were built **per planet** (Jupiter's meadow code, Saturn's own scene), so the same feature now exists twice, in slightly different forms.
3. Rule going forward: **before building a feature in a planet, look it up in section 2 (L1 list). If it is there, you call it, you do not rebuild it.**
4. Jupiter and Mercury are stable and nearly production-like; Saturn is newer and richer but still a closed-flag prototype. So we align **feature by feature to the best, newest implementation**, never "everything to Saturn" (section 6).
5. "Promote to shared" only when the second planet needs it (rule of two), except the items marked **now** in section 6 that the next planets certainly need.
6. Every new planet ends with the same "definition of done" (section 5) and the same check script, with Saturn's scene included in it.

---

## 1. What is outdated in the old recipe (step by step)

Verdict: **keep** = still right; **replace** = the idea stays, the how changed; **obsolete** = do not do it.

| Old step | Verdict | Why (what changed since 12/19) | Now see |
|---|---|---|---|
| (colour) `planetColor` in `W/lib/planet/planets.ts`, one of the 8 member colours | **keep** | Still the rule, enforced by `cfg.planetColor`. | §3 L2 |
| 1 Config: `PLANETS.<id>` | **keep + extend** | Still the single data entry, but it now also has to carry things that did not exist: release switch, rocket landing spot, Moon-furniture slot, ride/mount, entry route, scene type. Today those live in 6 other tables (see audit "release scatter"). | §3 L2, §4 step 1 |
| 2 Frame (`components/frame/planets/<id>.ts`) | **keep** | Unchanged; all 8 files exist. | §4 step 3 |
| 3 Characters: simplified friend kit (`lib/trip3d/friendKits.ts`) | **replace** | The kit was the way to show friends and the hero as a "member in a Bati". Since 12/29 the one avatar is the user's **animal** (`lib/avatar/spec`, `lib/animal3d`), and the rider on the vehicle is `lib/rider` (Jupiter, Mercury, trike). The Moon, the rocket landing/departure and Saturn already use the animal; the Jupiter/Mercury meadow hero and friends still use the kit. Friend kits stay only as the crowd fallback (cheap baked / instanced figure) until the animal crowd path replaces them. Venus/Pluto/Saturn kits (`cloudseat`, `crescent`, `ring`) already exist; do **not** make more kits for new planets: add a mount to `lib/rider`. | §2 row "Avatar / rider", §4 step 4 |
| 4 World: `components/planet/<style>/`, hooked in `MeadowCanvas` by `world.style` | **replace (split in two)** | Two valid scene types now exist. (a) **Plaza scene** = `MeadowCanvas` + a style pack (Jupiter, Mercury; also dunes/dome/library packs for Saturn/Venus/Pluto from the old path). (b) **Own scene** = Saturn's `components/saturn/*` (race on records). `MeadowCanvas.tsx` is 2,178 lines with per-planet branches and the planet-specific hooks (`currentPlanet().id === 'jupiter'` for the landing) are hard-coded; adding one more style there is no longer cheap. A new planet must choose its scene type up front and declare it in config. | §3, §4 step 5 |
| 5 Rooms: `components/interior/roomTheme.ts` | **keep, with a note** | Still right for Jupiter/Mercury-type planets (My-room + oshi rooms). Saturn's "room" is the house interior (`components/saturn/HouseInterior.tsx`), a planet-specific play space, not `InteriorRoom`. A planet must say which it has; both must show the same Moon furniture, followers and 88 h rule. | §4 step 6 |
| 6 Showtime: `lib/showtime/theme.ts`, `components/showtime/seat.ts` | **keep** | Unchanged. Saturn still has no dunes backdrop / ring sofa (theme falls back to meadow). | §4 step 8 |
| 7 Player: planned `components/planet/players/` | **replace** | That folder was never built. What exists: `lib/planet/songPlayer.ts` (Mercury) and Saturn's own `lib/saturnplay/voiceFlow.ts` + `SaturnPlay.tsx` card. Two timed-media players, not one. Venus (radio, long audio) would be a third. | §2 row "Timed-media player", §4 step 7 |
| 8 Explore (sky / sea) | **keep (optional, last)** | Unchanged: Jupiter clouds, Mercury sea; Saturn/Venus/Pluto `explore:false`. Do it last, owner approval first. | §4 step 12 |
| 9 Feeds: mock content from `lib/planet/feeds.ts` | **replace** | Content now comes from the core (`/v1/me/around`, `/v1/plazas/:id/:planet(/works|/flying)`, Saturn `orbs`). Mocks stay only as the lab's fake source, in the Saturn pattern (`SaturnSource` interface with `fakeFeed` and `coreSource`). Server rules (88 h, friends, oshi) are not re-implemented in the web. | §2 row "Content rules", §4 step 9 |
| 10 Check and show: `planet-check --planet <id> --screens`, frames to the owner | **keep + extend** | Right in spirit, but `scripts/planet-check.mjs` only probes the `MeadowCanvas` scenes and `lib/planet/conformance.ts` is a config check; it does not see Saturn's scene, followers, furniture, rocket or release switches. The first screenshots must now be **iPhone portrait**. | §5, §7 (backlog) |

Also obsolete from the old file: "Jupiter's path untouched, pixel-identical" as a **permanent** rule. It was a safety rule for building Mercury. For the alignment work (section 7) Jupiter and Mercury **may** change, one feature at a time, with a before/after capture.

---

## 2. The three layers

```
L3  planet-specific play   : only where the content needs it (Saturn trike race, Mercury reef / jelly, Jupiter butterflies+tree)
L2  per-planet data/config : one entry per planet: colour, names, kind, oshi words, world style, scene type, slots, release ...
L1  shared platform        : built once, called by every planet (this table)
```

### 2.1 L1: the shared platform (build once; planets only call it)

"Where" = the module that **should be the single owner** (existing file where one exists). "Gap" = known drift (details and file paths in the audit).

| L1 feature | Where it lives / should live | What a planet does | Known gap |
|---|---|---|---|
| **Avatar spec** (animal, colour, look, robe; one spec for all) | `W/lib/avatar/spec.ts`, `W/lib/core/memberLook.ts` (`memberLookOf`), `W/lib/animal3d/loadAnimal.ts`; server `C/chat/look.ts`, profile routes | Passes the spec; never invents its own look. | Meadow hero/friends still kit members; two animal loaders (`lib/animal3d`, `lib/chat3d/avatar.ts`). |
| **Rider on a vehicle (Bati)** | `W/lib/rider/rider.ts` (`createMount`, `createRider`, `MOUNT_TUNE`), `ridePose.ts`, `seatedSkin.ts`, `trikeMount.ts`; test `ridePose.test.ts`; QA `clipCheck.ts` | Adds **one mount form** (seat, foot anchors, tune) for its vehicle; the rider code is not copied. | Only `jupiter` / `mercury` / `trike` forms; Venus/Pluto/Mars/... need mounts; owner iPad check D1 (RIDER.md) still pending. |
| **Followers (Bluena + Bati follow you)** | `W/lib/follower/placement.ts` (pure), `W/components/follower/PlanetFollowers.tsx` (DOM layer), `W/components/moon3d/bluenaModel.ts` (3D object) | One line: `<PlanetFollowers scene=... anchor=... />`, or the 3D `createBluenaFollower` in an own scene. | Saturn uses the 3D object and no Bati chip; `MeadowLab` hard-codes `mercury : jupiter`. Two implementations of the same behaviour. |
| **Moon furniture at the My-entrance** | `W/lib/moon3d/planetFurniture.ts` (`PLANET_SLOTS`, `entranceFurniture`, `entranceSolid`, `planetScale`), `W/components/planet/planetFurniture.ts` (`mountPlanetFurniture`), `W/lib/moon3d/furnitureLayoutSource.ts` | Adds one `PLANET_SLOTS` entry (x, z, yaw, collider) and calls the mount (the plaza scene does it for every planet; own scenes call it). | Saturn's slot is `provisional` and **unused**: Saturn scales and shifts the group by hand (`FURN_SHIFT`). |
| **Rocket travel** | `W/lib/moon3d/destinations.ts` (+ `lib/moon3d/planets.ts` sky list), landing `W/components/meadow/rocketLanding.ts` + `lib/moon3d/landing.ts`, departure `rocketDeparture.ts`, pace `lib/moon3d/rocketSpeed.ts` (`ROCKET_SPEED` 1.25, `atRocketPace`), brush appear/vanish `components/meadow/plazaFx.ts` + `moon3d/BrushArrival.tsx` | Declares its landing spot and arrival route in config; offers departure from its sky planet / exit. | Landing exists only for Jupiter (`currentPlanet().id === 'jupiter'`, `LANDING_AT`); departure is Jupiter-only (`lib/moon3d/departure.ts` `rocketDepartOn`: "the others keep the carousel for now", Mercury leaves by the old warp carousel); Mercury is `released:false` in the rocket list; Saturn leaves with `router.push('/moon')`. |
| **88 h flying / inside** | `T/flying.ts` (`FLY_MS`, `isFlying`, `flyUntil`), `C/works/service.ts` (flying list, room), `C/plazas/service.ts` | Calls the routes; draws "flying" vs "inside" its own way. | The "eligible flying work" SQL is repeated in 4 places (works, friends, oshi, Saturn feed) with small differences (reports filter only in Saturn). |
| **Around / friends vs oshi** | `C/plazas/service.ts` (`/v1/me/around`), `C/oshi/service.ts` (`friendsWithFlying`, `oshiWithFlying`), owner rule 2026-12-30 (friend or oshi is around only while a work flies; strangers never, except Saturn's recent-strangers lane by design D8) | Reads `relation` on each member; chooses how to draw them. | Saturn composes its own pool (`C/saturn/feed.ts`). Deliberate difference (lanes, bands) but the base predicate should be shared. |
| **Works / post flow** | `C/works/create.ts` (`POST /v1/works`, `/:id/post`, `/unpost`), `W/lib/works/post.ts`, furniture launch `W/lib/moon3d/furnitureLaunch.ts`, voice text `T` `voiceTextOf` / `W/lib/saturnplay/voiceText.ts`, kind rules `T/planets.ts` (`kindRules`) | Adds its **kind** (and `kindRules`); posting is always "fly from the Moon furniture". | Web "make a voice / song" entry is not planet-owned; web recording code is `SaturnLesson.tsx` / `lib/mic/*` (not wired to works). |
| **Plaza routes (visit, list, rooms)** | `C/plazas/service.ts`, web `W/lib/core/corePlazaProvider.ts` (`CORE_PLANETS`), `W/lib/planet/plazas.ts`, `visit.ts` | Adds its id to the list; the same provider serves it. | `CORE_PLANETS = ['jupiter','mercury']` is a hand list; Saturn has no plaza provider (it reads `orbs` + `/v1/me/works`). |
| **Release switch** | today scattered (see audit) | **One place** in config (see §3). | 7 independent switches for Saturn. |
| **Camera + thumb-reach + yaw-rate rules** | rules in `SATURN-DESIGN.md` b2 / b8 (all UI in the lower 60 %, controls within thumb reach, bank <= 3 deg, no shake, no FOV push, ~1.4 s ease), code `W/lib/saturnplay/cameraDirector.ts`; Jupiter/Mercury follow camera in `MeadowCanvas`; Moon `moonWorld.ts` | Reads the rules; a planet with a vehicle uses the same limits. | Rules exist as prose + Saturn code only; Meadow's camera is separate code. |
| **Budgets** | draws < 45, triangles < 80k (planet-check uses 50 / 65k for the old plaza) | Measured per scene. | `planet-check` does not measure Saturn's scene (it reads `window.__saturn.stats()` by hand). |
| **Reduced motion** | `matchMedia('(prefers-reduced-motion)')` read in each scene; `FX_RICH` / `REDUCED_FX` in Meadow, `G.reduced` in Saturn | Must honour it in every moving thing. | Same rule, three separate readers. |
| **Telemetry (GL failure counts)** | `W/lib/gl/report.ts`, `beacon.ts`, `C/telemetry/gl.ts` | Calls `reportGlOk('<screen>')` once the 3D scene is up. | Only the temple start calls it. |
| **Conformance checks** | `W/lib/planet/conformance.ts` (+ test), `scripts/planet-check.mjs`, `design/spec/planet-conformance.md` | Must pass for the planet id. | Does not know the scene type, followers, furniture, rocket, release switch. |
| **Timed-media player** (3 s sample, 5 s teaser, full on tap, unlock on iOS) | `W/lib/planet/songPlayer.ts` | Sets `sample` / `consumedAt` in config. | Saturn has its own (`voiceFlow.ts`); Venus would be a third. |
| **Frames / cards / Showtime / rooms / warp / oshi door / growth** | `components/frame/*`, `components/showtime/*`, `lib/showtime/theme.ts`, `components/interior/*`, `components/planet/warp/*`, `meadow/oshiDoor.ts`, `lib/meadow/treeGrowth.ts` | Data + a painter each. | Saturn: frame done, no growth stages, no oshi-room (own sheet), no Showtime backdrop. |

### 2.2 L2: per-planet data (all of it in one `PlanetConfig` entry, plus the server mirror)

Colour (`planetColor`), names (`nameJa/nameEn`, `kind`, `kindJa`, `magic`, `home.name/oshiName`), frame `theme`, `ui`, **oshi words** (8, one list; Saturn's list must equal `T/genres.ts`), `sample` / `consumedAt`, `world { groundTexDir, style, wake, door, explore, sky, skyDisc }`, `showtime`, `growth`, `crowd`, `friendRadius`, `paint` (warp disc + wipe colours), `rider { form, friendKit, heroKeep }`, and the **new fields v2 adds** (§3). Server mirror: `T/planets.ts` (`planetOfKind`, `kindRules`, `releasedPlanets`, `FLAGGED_PLANETS`) and `C/planets/open.ts`.

### 2.3 L3: planet-specific play (build only what the content needs)

| Planet | L3 pieces (keep planet-only) |
|---|---|
| Jupiter | butterfly/frame crowd, My Tree growth art (`meadow/myTreeGrowth.ts`), sky exploration (clouds). |
| Mercury | reef style pack (`components/planet/reef/*`), jelly rider/kit, shell rooms, sea explore, song player use. |
| Saturn | trike race (`lib/saturnplay/drive|lanes|orbPlan|voiceFlow`), orb field, records + bridges (`config.ts` `BridgeSpec`, `components/saturn/world.ts`), house interior ramp (`HouseInterior.tsx`, `interiorWorld.ts`), voice card. |
| Venus/Mars/Uranus/Pluto/Neptune | decided in their own specs (`planet-venus.md`, `planet-pluto.md`, `PLANETS-SATURN-VENUS.md`); not yet. |

---

## 3. What a planet entry must contain in v2 (the config contract)

`PlanetConfig` (`W/lib/planet/planets.ts`) keeps its fields and **adds** (names are proposals; implementation is backlog item P1-1):

| New field | Meaning | Today it lives in |
|---|---|---|
| `release: 'closed' \| 'flagged' \| 'open'` + one `releaseFlag` name | the single release state; everything below derives from it | `PLANETS.<id>.available` (web), `released` in `lib/moon3d/planets.ts`, `CORE_PLANETS` (web), `releasedPlanets` / `FLAGGED_PLANETS` (`T/planets.ts`), `C/planets/open.ts`, `lib/saturnplay/flag.ts`, `showsNewHome` (`lib/planetHomes.ts`) |
| `scene: 'plaza' \| 'own'` + `entry` (route, gate) | which scene type (§1 step 4) and the route that opens it | `app/jupiter`, `app/mercury`, `app/saturn` each do their own gating |
| `sky { az, el, size }` + `icon` | where the planet hangs over the Moon; its destination icon | `lib/moon3d/planets.ts` (only 2 planets, own `PlanetId` type) |
| `landing { x, z, yaw, h }` | where the rocket sets down and the animal steps out | `LANDING_AT` constant in `rocketLanding.ts` (Jupiter only) |
| `furnitureSlot { x, z, yaw, r, heroH?, origin? }` | the Moon-furniture slot, including the planet's own world scale | `PLANET_SLOTS` (+ Saturn's hand-scale) |
| `ride { form, mount? }` | vehicle form for `lib/rider` | `rider.form` (a `RiderForm` of the OLD planet-mini) vs `lib/rider` `RideForm`: two vocabularies |
| `followers { mode: 'dom' \| 'scene3d', scene }` | how the pair follows | `FollowerScene` + hard-coded ternary in `MeadowLab.tsx` |
| `kindRules` pointer | work size / duration limits | `T/planets.ts` |

Rule: **a planet's id appears as a string literal only in its own entry, its own painters/frames, and its own L3 folder.** Anywhere else (`=== 'jupiter'`, `? 'mercury' : 'jupiter'`) is a bug in the making; the audit lists the current ones.

---

### 3.1 Status 2026-12-30: the registry and the cutover areas EXIST (code, tests green, defaults unchanged)

* `apps/web/lib/planet/registry.ts` = the planet registry (available, scene type `meadow|reef|saturn|none`, server state, core plaza provider, entry route + cutover area, sky/icon/route, rocket destination + landing + departure flags, furniture slot, follower mode, ride form, gl report). **Derived from it now:** `PlanetConfig.available`, the rocket sky list (`lib/moon3d/planets.ts`) and so `destinations.ts`, `ROCKET_DEPART_PLANETS`, `CORE_PLANETS`. **Asserted equal by `registry.test.ts`:** core-types `PLANET_IDS` / `releasedPlanets` / `FLAGGED_PLANETS`, the core flag name, `VISIT_PLANETS`, `PLANET_SLOTS`, `SCENE_BATI`, Saturn's `saturnPlayOn`, the old new-home list.
* Mercury (owner 2026-12-30): `available` and a rocket destination **now, by default** (`rocket.destination: 'always'`): the Moon's card lists Jupiter, Mercury, Earth; from Jupiter: Moon, Mercury, Earth; from Mercury: Moon, Jupiter, Earth. Target route = the 3D reef lab page `/lab/planet/mercury` (it now has `BrushArrival`, so the Moon's brush cover lifts there). The `mercuryReef` area only decides the PRODUCTION route `/mercury` (old world until its cutover). Departure from Mercury's sky planet uses the shared rocket card (`rocket.departure: true`, data only; unverified on screen). Mercury's landing is still missing (the Jupiter guard in `MeadowCanvas.tsx`).
* `apps/web/lib/core/newWorldAreas.ts`: `newWorldArea('jupiterMeadow')` etc. Master `NEXT_PUBLIC_NEW_WORLD=1` still turns on every area that follows it; `NEXT_PUBLIC_NEW_WORLD_AREAS=a,-b` flips single areas. A test fails when an area is added without a default and a flip condition.
* **Venus (2026-12-30)** has its registry entry (`scene: 'venus'`, area `venusHall`, all closed) and a v0 lab scene (`/lab/venus`, `components/venus/*`, `lib/venus/*`; VENUS-DESIGN-V2 section 15). `lib/perf/qualityTier.ts` (the avatar lane) is the shared quality tier; Venus adds `lib/venus/tier.ts` (start tier + Venus knobs).
* Conformance: hard items `reg.entry`, `reg.rocket`, `reg.decisions`, `reg.server`; soft WARN items `plat.landing / departure / furniture / followers / scene / gl / cutover` (today Saturn shows 7 WARN, Mercury 4).

## 4. Step-by-step recipe for a new planet

Order matters: platform wiring first (cheap, finds problems early), art last (costs money). Each step names the files to **touch** and what **not to build again**. Cost class: C0 code/data ¥0; C1 image; C2 GLB (budget per planet ¥400-500, see `PLANETS-SATURN-VENUS.md` §4.2).

| # | Step | Touch | Do NOT build again |
|---|---|---|---|
| 0 | **Read** the planet's spec (`design/spec/planet-<id>.md`, `moon-core/PLANETS-SATURN-VENUS.md`) and decide the **scene type** (plaza or own) and the **kind rules** with the owner. Open questions go to the owner before art. | doc only | — |
| 1 | **Config + server mirror**: the `PLANETS.<id>` entry (L2 table in §3), `T/planets.ts` `kindRules` for its kind, `C/works/create.ts` `MAIN_MEDIA`, a migration only if a new column is needed (add to the release list in the planet's design doc). Release stays **closed**. | `W/lib/planet/planets.ts`, `T/planets.ts`, `C/works/*`, `C/planets/open.ts` | A second list of planet ids, a private "open" flag, a private oshi-word list that the server does not mirror. |
| 2 | **Conformance first**: run `node scripts/planet-check.mjs --planet <id> --no-scenes`; fix every FAIL before any art. | `W/lib/planet/conformance.ts` only if a new lesson needs a new check | New ad-hoc checks outside the table. |
| 3 | **Frame** (one shape no other planet uses, cream plate, no true black). | `W/components/frame/planets/<id>.ts`, `themes.ts` | A frame engine. |
| 4 | **Avatar and vehicle**: add the planet's **mount form** to `lib/rider` (seat node, feet anchors, tune, pose) and run `clipCheck` for all 8 animals; add a QA lab entry. The crowd uses the shared baked/instanced figure path, not a new friend kit. | `W/lib/rider/rider.ts` (`RideForm`, `MOUNT_TUNE`), a `<id>Mount.ts` beside `trikeMount.ts`, `lib/rider/ridePose.ts` pose entry | A planet-private rider, a planet-private animal loader, a new friend kit (the 8 existing ones stay as fallback). |
| 5 | **World** by scene type. *Plaza*: a style pack `components/planet/<style>/` hooked by `world.style` (ground, My-object with growth 0-8, 8 oshi objects + doors via `oshiDoor.ts DOOR_PAINTERS`, wake). *Own scene*: `components/<id>/` with the pure state in `lib/<id>play/` (state machine tested without WebGL) and ONE `<Id>Play.tsx` that mounts the shared pieces below. | style pack or `components/<id>/` | The camera/thumb rules (read §2.1), the follower, the furniture mount, the rocket, the 88 h and relation rules. |
| 6 | **Shared pieces mounted into the scene** (each is one call): Moon furniture (`PLANET_SLOTS.<id>` + `mountPlanetFurniture` or the plaza's automatic mount), followers (`PlanetFollowers` or the shared 3D follower), reduced motion, `reportGlOk('<id>')`. | the scene file, `planetFurniture.ts` (slot only) | Hand scaling of the furniture group, a private Bluena object, a private reduced-motion reader. |
| 7 | **Rocket**: `landing` and `sky` in config; the scene calls the shared landing on arrival and the shared departure on exit. | `lib/moon3d/planets.ts` (or its replacement), `rocketLanding.ts` takes the planet's `landing` | A planet-private door or exit button to `/moon`. |
| 8 | **Rooms / Showtime**: either `InteriorRoom` themes (`interior/roomTheme.ts`) or the planet's own interior; Showtime background + seat (`lib/showtime/theme.ts`). | `roomTheme.ts`, `showtime/theme.ts`, `showtime/seat.ts` | A second "inside the room" 88 h or pin logic: the server already splits flying / inside. |
| 9 | **Content from the core**: use `/v1/me/around`, `/v1/plazas/...`, `/v1/me/works`; if the planet needs its own feed (Saturn orbs), build it on the **shared flying-work query** (backlog P1-5), keep the planet's ordering rule in its own file, and keep a `Source` interface with a fake for the lab (Saturn pattern). Add the planet to the plaza provider list if it uses plazas. | `C/<id>/*`, `W/lib/<id>play/coreSource.ts`, `corePlazaProvider.ts` | Re-implementing 88 h, blocks, friends/oshi relation, report holds. |
| 10 | **Player** only if the kind is not a picture: configure `sample` / `consumedAt`; use the shared timed-media player (backlog P2-2 promotes it); the planet's card UI is L3. | `W/lib/planet/songPlayer.ts` (until promoted), the planet's card | A third audio element / iOS unlock. |
| 11 | **Art** (C1/C2) last, within cap; image-first for the owner; record spend in the planet's ledger. | `public/<id>/*` | Regenerating assets that already exist (check `PLANETS-SATURN-VENUS.md` §1.3). |
| 12 | **Explore** (optional), after the owner approves the plaza. | `world.sky`, `lib/sky/islands.ts` | — |
| 13 | **Check and show** (section 5), then **flip the single release switch** only on the owner's word. | | |

---

## 5. Definition of done (copy into the planet's design doc and tick it)

**A. Build**
- [ ] `tsc --noEmit` and `vitest run lib/planet lib/rider lib/follower lib/moon3d` (+ the planet's own tests) pass; `node scripts/planet-check.mjs --planet <id> --no-scenes` has no FAIL, every WARN shown to the owner.
- [ ] No planet-id string literal outside the planet's own entry/folders (grep list in the PR).
- [ ] `release` is still **closed** until the owner says open; the closed planet draws nothing on the Moon (sky, furniture, destinations).

**B. Platform behaviours (each checked on the planet's own scene)**
- [ ] The user's animal rides the planet's vehicle (all 8 animals through `clipCheck`; 3 looks; robe patterns).
- [ ] Bluena and Bati follow (or Bati is the ride) and tapping them opens the shelf / Bati talk; they stay inside the viewport; hidden under full-screen covers.
- [ ] The Moon furniture stands at the planet's My-entrance in the member's chosen design; changing it on the Moon changes it here; it blocks nothing (path, rocket, door).
- [ ] Rocket both ways: lands in front of the My-entrance with the animal stepping out; the sky planet / exit opens the destination card (never listing this planet); one `ROCKET_SPEED` pace; reduced-motion version.
- [ ] 88 h: a work posted at t shows as flying until t+88:00:00, then appears inside; friends/oshi are around only while they have a flying work; strangers only where the planet's spec says so. Verified with the server clock moved (tests exist in core; add the web step).
- [ ] Work flow: a work of the planet's kind flies from the Moon furniture (`POST /v1/works/:id/post`), shows around the own My-object, then inside; text/genre/kind rules enforced by the core.
- [ ] Reduced motion honoured in every moving thing; no shake, no FOV push, bank <= 3 deg.

**C. iPhone-portrait-first screenshots (owner review frames)**
- [ ] 390x844 dsf 3 first; then 360x780, 430x932, iPad 820x1180. Frames: first view (arrival), the vehicle with the rider (3 animals), a friend/oshi item, the card/tap, the My-entrance with furniture, the room/interior, the rocket landing and the departure, error/empty states, reduced motion. Software GL only; say so, never claim "seen on an iPad".
- [ ] Owner frames approved (O items in `planet-conformance.md`).

**D. Performance**
- [ ] Draws < 45 and triangles < 80k in the busiest state of every scene (race + orbs, plaza + crowd, interior with the largest list); numbers recorded (`window.__<id>.stats()` or planet-check).
- [ ] At most 2 live WebGL contexts; no page errors; `reportGlOk` fires.
- [ ] Real-device frame time: **not measured by Claude**; list as an open item for the owner's iPad.

**E. Server / release list**
- [ ] Migrations listed in the planet's doc and in the release list (current list: `0020`-`0025`, Saturn's `0023_works_genre.sql`, `0024_saturn_feed.sql`; avatar proposals still hold `0022`: renumber before merge).
- [ ] Core flag default **off**; contract tests (web contract pins) green; `Deploy core (real)` needed before the web may call anything: noted for the owner.
- [ ] No paid generation without the owner's OK; spend ledger updated; no `.claude` settings changes.

---

## 6. Where Saturn's new pieces go (promote to shared vs stay Saturn-only)

Principle: **promote the interface, not the planet.** A piece is promoted when (1) it contains no planet words/ids, (2) the second consumer exists or is certain (Venus, Mars, ...), (3) it has pure tested logic separate from three.js. Otherwise it stays in the planet folder and is documented as L3.

| Saturn piece | Decision | Target | Why / condition |
|---|---|---|---|
| `lib/saturnplay/cameraDirector.ts` (one scalar, critically damped, FOV, bank cap, reduced motion) | **promote now** (extract, Saturn imports it) | `W/lib/camera/director.ts` | These are the platform camera rules; Jupiter/Mercury/Moon cameras should read the same limits; Mars/Neptune (racing/game) will need them. |
| `drive.ts`, `lanes.ts`, `orbPlan.ts`, `orbField.ts` (rails controller, lane taps, rows of 3) | **stay Saturn-only for now** | — | They encode "voice orbs on records". Promote only if a second planet adds a rails race (rule of two). Keep pure/tested so the lift is cheap. |
| `lib/saturnplay/voiceFlow.ts` + card | **promote its player core** later (P2-2) | merge into `lib/planet/songPlayer.ts` as one timed-media player (modes: sample, full-on-tap, explicit second-tap collect) | Venus needs long audio + resume; no third player. The card UI stays per planet. |
| `components/moon3d/bluenaModel.ts` use in `SaturnPlay` (3D follower placed in the camera frame, sized by camera distance) | **promote** | the follower module offers both modes (DOM / 3D) behind one `scene` + `mode` | Same behaviour must not exist twice. Saturn is the better 3D case; `PlanetFollowers` is the better DOM case. |
| Furniture hand-scale (`FURN_SHIFT`, `TRIKE_LEN / 2.9`) | **replace** with slot data (`heroH`, `origin`) | `lib/moon3d/planetFurniture.ts` | The slot must carry the planet's own scale; then Saturn's `PLANET_SLOTS.saturn` stops being "provisional". |
| `loadTrikeRider` pattern (GLB when it loads, procedural placeholder otherwise, rider appears when its model has loaded) | **promote the pattern** | `lib/rider` mount helpers (`createMount` accepts a loader + fallback) | Every new vehicle has the same "asset arrives later" situation. |
| `avatarThumb` icon atlas for orbs (`orbField.ts`) | **promote if** a second planet shows faces in objects | `lib/avatar/thumbQueue` consumer helper | Venus radio faces / Pluto book covers might want it; wait. |
| `BridgeSpec`, bridges, plinths, door route | **stay Saturn-only** | — | Specific to records. Only the *rule* ("a vehicle never drives on a bridge; camera ducks under a ceiling") goes to the camera doc. |
| `HouseInterior` / `interiorWorld.ts` / `interiorLayout.ts` (own voices on a helix; owner now wants a ride up a ramp) | **stay Saturn-only**; interface shared | the contract "interior shows the member's own posted works, newest first, 88 cap, Moon furniture + followers present" is L1 | Rebuild is in progress (owner 2026-12-30): follow section 5 B. |
| Showtime seat as a record player (`seatPiece.ts`, `showRing.ts`, `lib/saturnplay/showplayer.ts`; consts `ARM`, `NEEDLE`, `SEAT`, `SEAT_PARK`, `SEAT_ROUTE` in `config.ts`) | **stay Saturn-only now; promote the INTERFACE** | `PlanetConfig.showtime` gains an optional `seatSpot { x, z, yaw, park }` + a `seat: 'listening'` design key (registry agent owns `lib/planet/registry.ts`: NOT edited here; placement stays local until they add the field) | Jupiter / Mercury seats are tree-side seats inside the Meadow stage (`components/showtime/seat.ts`, `Showtime.tsx` + ContentProvider queue). Saturn's is world-space with its own machine (sit -> needle down -> run -> play per contact -> stand). Promote `stepPlayer` as a `ShowSequencer` when Venus / Mars need a hands-free show on a moving medium; the sofa / arm art stays per planet. The rider stays seated on the vehicle. |
| `SaturnSource` (real / fake) | **promote the idea** | a `PlanetSource` convention in the recipe | Lab always runs on a fake, real behind the flag. |
| `flag.ts` (`?saturn=1`, session, env) | **replace** by the `release` field and one flag helper | config | Do not copy it for Venus. |
| `genres.ts` (T) vs `SATURN_GENRES_LOCAL` (W) vs `oshiWords` | **single source** | `T/genres.ts` imported by web, or a generated file | Three lists kept equal by a test is a drift risk. |
| Moon-furniture slot, rocket landing for Saturn | **use shared, add data** | config | Not Saturn code at all. |

What **Jupiter/Mercury already do better** and Saturn should adopt: plaza provider + friends/oshi `relation` + visit others' plaza; `PlanetFollowers` DOM layer (tested at 360/390/430/iPad); the rocket landing/departure; frame + warp + Showtime + room set; `planet-check`.

---

## 7. Order of alignment work (summary; details, sizes and risks in `PLANET-AUDIT-V2.md`)

1. **Safety net first (S)**: extend `conformance.ts` / `planet-check` with Saturn's scene, the single release table, followers, furniture, rocket. Without it every later change is unobserved.
2. **One release and registry table (M)**: collapses 7 switches and 3 `PlanetId` types. Blocks Venus (otherwise Venus adds 7 more edits).
3. **Furniture slot carries scale (S)** and Saturn drops its hand-scale. Then **follower unification (M)**.
4. **Rocket generalised (M)**: landing from config, Mercury + Saturn in the destination list, Saturn exit by rocket.
5. **Server: one flying-work query (M)**; Saturn feed and around both use it; add the reports-hold decision.
6. **Promote the camera director (S)**; **one timed-media player (M)**.
7. **Avatar alignment, the big one (L)**: Jupiter/Mercury hero + crowd to the animal rider (needs the owner's D1 iPad approval first). Last, because it changes the look of stable planets.
8. **Then Venus** (and the rest) on the clean recipe.

Rule while aligning: one feature at a time, per planet before/after capture (iPhone 390x844), Jupiter and Mercury never changed more than one feature per commit, Saturn stays behind its closed flag throughout.

---

## 8. Owner decisions and open questions (2026-12-30)

1. **Venus type: PENDING (being re-asked in plainer words).** Default: plaza type (data + style pack, cloud-seat mount).
2. **DECIDED:** Saturn's old dunes plaza pack (`components/planet/dunes`, `/lab/planet/saturn`) is retired when My Saturn opens (backlog P2-7). Until then it stays the conformance target.
3. **Avatar alignment of Jupiter/Mercury: PENDING (being re-asked).** Default: a separate workstream behind a flag, finished before the release, with the owner's iPad check (D1). Does not block Venus.
4. **DECIDED:** growth stages for the My ~ place of EVERY planet, Saturn's My Record included: 8 stages by works count, thresholds 1-3-6-11-20-33-55-88 (unless the owner changes them); Jupiter's My Tree (`meadow/myTreeGrowth.ts`) is the reference. This is now an L1 contract: config `growth` + a per-planet stage visual set. Design note for later (not built): Saturn's gramophone house grows by plinth height and width, then props on it (mic stand, speaker boxes, pennants), then horn size and a brass ring; stage 0 = bare record with a small needle post. Needs an image-first owner pass.
5. **DECIDED:** Mercury is reachable by rocket. Connect it to Jupiter's platform features now, behind flags: registry/release table, rocket landing and departure, furniture slot, followers, 88 h. Keep the production `/mercury` route unchanged until the 3D reef route is ready; open together with the final release (backlog P1-7).

## What made My Uranus match its painting (2027-01-02)

The owner rejected Venus because code-built shapes did not look like the painting. Uranus used the method below and its start view is close to the goal painting. Use it for the other planets.

1. **Two goal paintings first:** the whole world, and the iPhone start view from the real camera. After every change put your own still beside the goal and list the differences.
2. **Everything visible is painted.** Large objects: turnaround sheet, then image-to-3D. Ground, sky, rope, wood and cloth: painted tiles and bands. Code only places, bends and animates.
3. **Leave thin parts out of the turnaround** (ropes, rings, flag cloth) and build them in code with a painted band. A chunky spiral stair did survive image-to-3D.
4. **Split the sheets with `scripts/profileart/uranus-split.py`.** The older splitter turned cream walls white and wiped small mouths.
5. **If the camera never turns, use painted cut-outs** for bushes, pots, clouds and far islands. They cost one draw and look more like the painting than models.
6. **Unlit materials plus a small colour correction** (`GRADE` in `components/uranusBalloon/kit.ts`): image-to-3D comes back paler, with greener leaves.
7. **Bend tall buildings as one piece** (`bendRigid`). Bending each vertex hides the back of a wide building behind its front.
8. **Compose the start view by hand:** path width, flowers, corner clouds and which balloons are whole in the picture. A random scatter only fills the rest.
9. **Three base models, eight places:** swap the painted patch colours in the shader.
10. **Order of work:** paintings, sheets, ride, hero building, side buildings, then props. Look at each result before paying for the next.

Cost for Uranus: about 701 yen (concepts, 21 images and 10 models).

## Layout rule for every planet (owner 2027-01-02)

"推しの〜 stands round マイ〜, eight of them, evenly; Jupiter and Mercury are right, use them as the reference." So on every planet:

* MY place at the centre (0, 0); exactly 8 oshi places in ONE even ring: 45 degrees apart, one radius, half-step offset so the south (start, path to the door) is a gap. Use `lib/planet/oshiRing.ts` (`oshiRingAt`), and add `isEvenOshiRing(OSHI_SITES)` to the planet's test.
* Far enough apart to read as separate places. Jupiter: ring radius 25 for a 9 high centre tree and 5.6 high oshi trees (2.8 centre heights). Not tighter than that; the visitor rides from one to the next.
* The start is at the south, just outside or in the ring's gap, looking through it at MY place (Jupiter: z 28 for radius 25).
* Never move, hide or cluster oshi places to fill the start picture. Fill it with scenery (cards, flowers, lamps) instead. This overrides earlier framing notes and the number of oshi buildings seen in the goal paintings.

## Light rims round cut-outs, and a flat rectangle above a video (found on Mars, 2027-01-02)

* **A light rim of single pixels round every cut-out.** Two causes, fix both. (1) `alphaToCoverage` writes the soft edge's alpha into the canvas, so the page colour behind the canvas shines through. Keep the canvas opaque: custom blending with source alpha factor 0 and destination alpha factor 1 (`keepOpaque` in `components/marsplay/mats.ts`). (2) The sheet's background colour is still in the edge pixels: bleed the colour outward from about 3 px inside the edge and save the WebP with `exact=True`, otherwise the colour under transparent pixels is lost (`key` in `scripts/marsplay/assets.py`).
* **A flat rectangle above a playing video** (headless Chromium, or Chromium without GPU compositing): the software compositor hides the WebGL canvas behind the opaque video at the upside-down place. Give the video a clip: `clipPath: 'inset(0 round 2px)'` (`components/marsplay/Film.tsx`). With GPU compositing it does not happen.
* **Shader colours are linear.** A pink stone edge written as (0.97, 0.8, 0.82) in the shader comes out nearly white; convert the picked colour first.


## What is the same as Jupiter, and what should differ (owner 2027-01-02, FINAL; wins over everything else in this file)

Owner: functions and mechanism follow Jupiter, so do not invent functions. But the INSIDE of the buildings does NOT follow Jupiter: each planet shows and opens its content in the way that suits its content and world. Everything identical would be dull.

**Same as Jupiter (the mechanism)**
- マイ〜 in the middle, eight 推しの〜 in the even ring; the door is the way in, for both.
- Posts younger than 88 h float outside, older ones are inside, at most 88.
- Outside, tap a work = the rider dashes to it and it opens as a card. **After 3 s it is kept in Bluena by itself; a tap keeps at once; any swipe throws it away** (owner 2027-01-02: as Jupiter, automatic, on all planets). A for-sale work is never kept by itself. No undo. With sound, the 3 s count from the end of the voice or sample. A game, film or book started from the card: the count waits, and closing it keeps the work, unless it is swiped away. The shared card does all this (`lib/planet/plaza/card.ts`).
- Who appears (me, friends, oshi; no strangers), visiting, 推す (one heart), which 88 a 推しの〜 holds (`lib/oshi/gallery.ts` bestAndRotating, no rank numbers), what an owner may do with their own works, growth steps, followers, rocket, Showtime.
- No card row at the oshi places, no extra menus. Few buttons, few words.

**Different on every planet (the experience)**
1. The inside: room, how works are displayed, how you choose, what happens when one opens. Own code per planet; Jupiter's room engine is NOT required.

| Planet | Works look like | How you choose | When you open one |
|---|---|---|---|
| Jupiter, Mercury | as built | as built | as built |
| Saturn | pattern A: orbs along the trike lane; pattern B: record sleeves on the shelf | ride past, or pull a sleeve out | the voice plays; in B the record goes on the gramophone and the needle drops |
| Venus | round record cookies in the wall niches | tap a cookie, or turn the dial of the cookie radio | the dial settles and the programme starts |
| Mars | framed posters, film cans | tap a poster | lights down, curtain opens, the film on the big screen |
| Uranus | the 3D works on a turning table | spin the table | it comes close, turn it with a finger |
| Neptune | closed game shells on the shelves | tap a shell | the shell opens on its hinge and you play in it |
| Pluto | books on the curved shelf wall | pull a book by its spine | the cover, then the book opens and you turn the pages |

   The only common points inside: a way out that is always visible (でる, top left, 44 px), tap outside puts a work back, a tap on the open work keeps it (nothing is kept by itself inside), a shelf shows all works up to 88 by moving along it (no separate list button), no opening act longer than about 1 s, reduced motion = a short fade.
2. How the ride feels: speed, weight, floating or rolling, the trail it leaves.
3. How fresh works move outside: butterflies flutter, orbs roll, cookies bob, frames hang, shells drift and breathe bubbles, books flap.
4. Going through the door: each planet's own short moment (curtain, bubble, snow, cloth).
5. Ground roundness, plaza size, camera height, light, weather, sound (see the feel sheet).
6. How マイ〜 looks as it grows (the steps are the same, the shapes are not).
7. One small thing to do that only this planet has, where the owner has approved it (Saturn: the race). Others only after the owner says yes.

### No card row at the oshi places (owner 2027-01-02)

On no planet does a row, fan, strip or grid of work cards appear on the screen when you arrive at a 推しの〜. It hid the buildings and was one more thing to learn. Arriving shows only what Jupiter shows at an oshi tree: the building with its door and the rider; the door is the way in.

* Works within 88 h: they float round the place as that planet's own THINGS in the 3D world (voice orb, cookie, framed film, small craft, closed shell, small book), a few at a time, never in front of the door. Tap and keep as with Jupiter's butterflies.
* Everything else: inside, in the planet's own way (section above).
* The taste card itself is small and sits low; it never covers the building.

## Same body feel, different character (2027-01-02)

Question from the owner: same ground roundness, plaza size and camera height everywhere, or a balance per planet? **What the hand and eye feel stays the same; what gives a planet its mood differs on purpose.** Targets and helpers: `apps/web/lib/planet/feel.ts`. Measuring: `scripts/planetfeel`.

**Always the same:** the animal is 12 % of the phone's height (10.8-13.2), riding and standing at a place; 4.5-6 s from one oshi place to the next; turn rate 1.6 rad/s and 0.86 s to cruise speed; the ring at least 2.8 centre heights; the same flow and button places. Exceptions: on Venus the visitor lies down, so the place view may be wider; Saturn's trike turns at 3 rad/s on its route; Jupiter and Mercury ride by holding the thumb and need only 1.3-1.7 s between neighbours (references, not changed).

**Differs on purpose:**

| planet | mood | radius in animals | ring wrap | camera (fov / pitch / height in animals) | ground edge: sky share |
|---|---|---|---|---|---|
| Jupiter, Mercury | reference | 21, 23 | 0.55 | 38 / 32 / 8 | 30 % |
| Saturn | giant, flattest, fastest | 117 | 0.16 | 50 / 15 / 3.8 | 39 % |
| Venus | soft, lazy, big sky | 40 outside a flat core | 0.36 | 47 / 19 / 6.3 | 41 % |
| Mars | lively town from a little above | 46 | 0.29 | 54 / 25 / 5.3 | 41 % |
| Uranus | toy planet, look up | 23 | 0.82 | 72 / 5 / 3.1 | 66 % |
| Neptune | floating, slow, bob | 75 | 0.24 | 38 / 18 / 7.6 | 50 % |
| Pluto | smallest, close, short sight | 25 | 0.99 | 64 / 17 / 4.4 | 56 % |

* **Never compare raw bend k.** Worlds use different units. Use the planet radius in animals `1 / (2 k a)` (a = height of the seated animal, 0.95 x `RIDER_H`) and the ring wrap `2 k R` (how far round the planet the oshi ring reaches).
* **Jupiter really runs at k 0.011**, not 0.006: `MeadowCanvas` sets `BEND0 = QP('bend', 0.011)` every frame. `JUPITER_K` in `sphereGround.ts` holds the unused 0.006, so everything made with `kFor` is about half as round as its comment says. At the ring Jupiter's ground has fallen 0.76 tree heights, not 0.42.
* **A lower camera needs clear sight lines.** On the way from place to place nothing tall may stand between the camera and the animal. Let it dissolve (Mars does) or keep it low. Check the "ride" picture, not only the start.

Measure again after every change of camera, bend, speed or ring: `TW=<node_modules with @tailwindcss/node> node scripts/planetfeel/build.mjs <build>`, then `node scripts/planetfeel/measure.mjs <build> <out>`. It takes four pictures per planet (start, riding, at a place, from above) and prints the table. `build.mjs --patch file.json` tries other numbers without touching the planet's files.
