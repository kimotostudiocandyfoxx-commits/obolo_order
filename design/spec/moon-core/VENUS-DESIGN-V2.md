# VENUS-DESIGN-V2: 金星 (radio) on the new platform: clouds, a DJ booth, the My Hall bowl

## STATUS (2027-01-01, end of the sweets integration) - read this first
Venus is a **closed lab build** (`/lab/venus`): registry entry `venus` (`server: closed`, area `venusHall`, all closed); nothing is connected to production.

**Done (in the scene, mid tier about 53-59k tris, 19-22 draws, iPhone portrait)**
- World: cotton-candy cloud floor (venusF2 tile, round lumps, painted puff sprites venusF3 as yaw billboards, instanced, soft grow-in), painted sky (seam fixed), My Hall bowl R22, 8 donut 推しホール.
- My Hall: ice-cream CONE TOWER (venusT7, GLB, enterable: door path, stair rise, interior room with a spiral archive of past programmes, drag to climb, player overlay) growing 0-8 (bud kit for 0-1, the tower scaled from stage 2); round cream DJ booth (booth.glb, venusT5) beside it.
- 推しホール: donut rings (venusT6) with the bowl dip, stair gap facing My Hall, visitors walk round outside the ring, through the gate and lie in the hole; a sweets building beside each (4 Tripo bases shop / puff / macaron / crepe x2 tints, sections 31.2); the 3 nearest halls draw the real models, the others a 250-tri proxy.
- Rider: the old cloud-bodied Bati (`venuscloud` mount), face and rider both +z, glasses on the eyes; radio player, hands-free Showtime, orb field, plaza crowd (fake feed), quality tiers.
**In progress / rough**
- Interior is a procedural stand-in (waffle walls, pink dome, flat discs; the Z4 / S2I concept is not built); the lying view shows the donut's cream glaze at the bottom but the ring wall and the scoop-sized discs are plain.
- Donut ring: no collision (the gate is only the walk path, a free ride still passes through the ring); sweets buildings have no LOD below 3k (proxy only beyond the 3 nearest halls).
- Growth of the oshi sweets (they are fixed); My Hall booth at stages 0-4 is still the old mushroom booth kit (the chosen donut booth needs venusS2K + venusT12).
- Floor: the puff sprites are 72 mid / 110 high; venusF1 was the look reference only.
**Missing before Venus could open (nothing of this is built)**
- Server: `VENUS_ENABLED` flag (default off) + `PLANET_SERVER` release; radio work kind (`kindRules.radio`, `MAIN_MEDIA.radio`, `text`), genre list and `PATCH /v1/works/:id/genre`, migration (0026 was reserved: check the next free number), resume position table and routes, hall feed on the shared flying query; legal list L-V1..L-V7 reviewed (music rights, voice data).
- Real data: friends / oshi crowd and orbs from the real feed (the lab uses a fake feed), `ownPast` from `GET /v1/me/works?state=posted`, oshi creator past works.
- Rocket: landing and departure flow for Venus (registry `rocket` is `never`), sky list.
- Pose lab: standing / lying / cloud-seat poses for the animal on the cloud Bati (stand-in bowl tune), the walking companion, Showtime pose.
- Tests: venus e2e and Visual CI baselines for the new scene.
**Needs an owner decision**
- Chocolate donut booth as a real model (venusS2K 8.6 yen + venusT12 46.5 yen; ledger is 1072.28 of 1100, T12 needs the cap at about 1130) or keep the round cream booth.
- Interior art: a paid pass from the S2I concept (model or painted panels), or keep the procedural waffle room.
- Cone tower vs cream-puff tower is decided (cone); the 4 extra oshi shapes (parfait, cookie jar, teacup, lollipop) stay tint variants unless more Tripos are paid.

Status: **DESIGN ONLY, 2026-12-30. No code, ¥0, no paid generation, nothing connected to production.** Venus is built behind switches like Saturn (closed server flag, closed web area, `available: false`).
**Replaces** the 12/19 plan (`design/spec/planet-venus.md`, `planet-venus-owner-ja.md`, and the Venus parts of `PLANETS-SATURN-VENUS.md` §3.2). Where they disagree, this file wins; what it does not mention stays as in the old plan (frame = radio dial, 3 s sample rule, 60 min limit, resume, no live radio). Owner approved starting Venus on 2026-12-30.
Companions: `PLANET-RECIPE-V2.md` (how a planet is built, three layers), `PLANET-AUDIT-V2.md`, `SATURN-DESIGN.md` (the sibling), `RIDER.md` (rider pose lab).
Paths: `W/` = `apps/web/`, `C/` = `apps/core/src/`, `T/` = `packages/core-types/src/`.

## STATE OF VENUS (2027-01-03, goal-picture round) - short list

**Works (lab, manual clock, iPhone and iPad stills checked):**
- My Hall on the Tripo pancake platform (T19, walk height baked from the mesh in `lib/venus/platformField.ts`): ride up the stairs, dismount, lie on the rug, look up at the radio orbs; cone tower with the door; booth, speakers (pink and mint), cake stand, rug and cushions as painted GLBs; posts and bunting on two tiers; whipped-cream swirls with pearls (full model for the two near ones, simplified 730-tri model scattered), pearl orbs with brass rings.
- Painted world: sky panorama + overhead sky (venusV1 / V2, one shader, no sprites), 3 rings of cloud-bank cards (V3), cloud-sea ground tile (V4), bent sphere ground, warm matte light. Budget: about 77k triangles, 13 draws at the start view.
- 8 oshi halls as donut rings with sweets buildings (near = full GLB, far = about 1k-tri LOD), lying inside a donut, the ring turned 15 degrees (`OSHI_RING_ROT`).
- Painted interior (venusIN1): drag-scroll room, door, cookie-radio, 27 painted record cookies on the shelf wall (genre sprite from venusCK1), list of all programmes up to the 88 cap, player opens from any cookie. Player = painted cookie radio (venusRP1) with the dial, -15 / play / +15 / speed on its panel. The 3D spiral stays behind `?inside3d=1`.
- Cloud Bati (animal on a cloud, glasses tuned), growth stages, rocket landing data, the member's own Moon furniture beside the start.

**Sample data (not real):**
- The radio feed (`fakeFeed`, `source.ownPast()`, friends and oshi halls' flying works) is fake; the 88 h rule, followers and crowd are computed from it, not from the server.
- The player engine is the fake clock engine (`createFakeEngine`); no audio is played. Resume points use local storage only.
- Genre of each hall, work titles and durations are made up; the record cookies show the genre only (no per-work art).

**Needed before members can use it:**
1. Server: one flying-works query for Venus (own + friends + oshi, 88 h, genre), own past programmes (up to 88), growth stage count, reports hold; release and registry table entry (Venus is not released anywhere yet; only the lab route mounts it).
2. Real audio engine behind `RadioEngine` (stream URL, background playback, resume sync, speed), with the Bluena rules.
3. Real-device checks: iPhone (low tier and the newest), iPad, and an older Android: frame rate, memory with all GLBs loaded (about 12 MB of GLB and WebP), thermal behaviour in a 10 minute session, safe-area of the UI, the drag-scroll interior, audio interruptions.
4. Rocket and explore-mode connection (destination list, landing from config), the owner's iPad approval for the animal avatar alignment.
5. Decide the leftover art: the low-poly far hall texture is softer than the near one; the oshi halls use one donut model with tints; the Moon furniture radio at the start is the member's own design.

## 0. The vision in plain words (owner, 2026-12-30)

* Theme: **clouds made into a DJ booth / FM / radio station.** The planet's Bati is a cloud.
* What Saturn calls マイレコード is **マイホール (My Hall)** on Venus; the 8 favourite places are **推しホール**. (This reverses the 12/19 names マイドーム / 推しドーム: see question 4.)
* My Hall is **not a roofed dome.** It is a **gentle bowl-shaped depression in the cloud**: a circular, soft cloud basin, with a **cute DJ booth in the middle**.
* **Outside the bowl** the user rides the **cloud skateboard** (the cloud Bati, ridden like a skateboard) gliding through the cloud town.
* **Entering a bowl** (My Hall or an 推しホール): the user **gets off the board, walks a little, and lies down on the cloud slope.** **Floating radio orbs (ラジオ玉)** bob in the sky above; the user picks what to listen to. Leaving the bowl: back on the board.
* So it is close to Saturn: Saturn = ride onto a record and the race starts; Venus = enter the bowl and you dismount and lie down. But Venus is the **plaza type** (decision A: data + style pack on the shared plaza scene), not an own-scene game like Saturn.

## 1. Where Venus sits in the platform (layers, recipe v2)

| Layer | Venus |
|---|---|
| L1 shared (call, do not rebuild) | animal avatar + `lib/rider` (add one mount), followers (`PlanetFollowers`), Moon furniture slot, rocket (landing, departure), 88 h rule + around + friends/oshi (`/v1/me/around`), works/post flow, plaza routes, telemetry, camera rules, budgets, reduced motion, conformance, registry, growth contract |
| L2 data | one `PLANETS.venus` entry (already exists: kind `radio`, `consumedAt 'later'`, colour コーラル `coral`, words, `world.style 'dome'` to be re-pointed, `paint`), registry entry (§11) |
| L3 Venus-only play | the **bowl** (dismount, lie down, look up), the **radio orbs** in the sky, the **radio player** (long audio, resume), the cloud skateboard stance/pose, the DJ booth and its growth set |

**Rule of two applies:** nothing here is promoted from Saturn unless Saturn's piece already has no planet words (camera director, timed-media player core). Saturn's race code (`drive`, `lanes`, `orbPlan`) is NOT reused: Venus has no race.

## 2. The world and its scale (proposed frozen numbers)

World = the old "A Cloud Terrace Radio Town": sunset apricot / cream cloud tops, warm peach sky, paper pennant strings between plain antenna poles, **matte, no glow, no neon** (R-LOOK). Units = plaza units (the hero is 2.9 tall, like Jupiter/Mercury; Saturn's own scene scales by 1.7/2.9).

| Thing | Proposed | Notes |
|---|---|---|
| Cloud ground | rolling cloud terraces, a `cloud-top` ground tile (existing `W/public/lab/planet/venus/tex/` as a start) | must not read as Jupiter's white sky clouds: warm apricot, terraces, soft shadows |
| **My Hall bowl** | rim radius **R 22**, depth **3.6** at the centre, flat pedestal r 4.5, then a cosine wall, max slope about **18 deg** (walkable, restful to lie on), rim softened over 4 u so there is no hard edge | at the centre a flat **pedestal radius 4.5** with the booth |
| DJ booth (My Hall) | width **5.0**, height **4.6** (about 1.6 hero heights), a round cloud desk, a little mixing deck, a tube-radio top with a dial window, two cloth speakers, a short antenna with a pennant | growth set, §6 |
| **Lying ring** | radius **9 to 15** from the centre, slope facing the sky; lying spots = free anywhere on the ring (tap the slope) | the user lies on the inner slope, head toward the booth, so the booth is at their feet and the sky is in front |
| **推しホール x8** (owner 2026-12-30: also BOWLS like My Hall, just smaller) | rim radius **R 10**, depth **1.8**, flat pedestal r 2.2, max slope about 20 deg, booth width **1.5** (tube radio in the genre's colour), height **2.7** with the antenna; each with its own theme mark on the booth (the genre) and a small antenna pennant with the word | ring of 8 at radius **52** from My Hall, 45 degree steps, each on its own cloud islet with a short cloud path |
| Between halls | cloud town: low antenna poles, pennant strings, small cloud terraces (instanced) | the board's playground |
| **Skateboard** | cruise **7 u/s** (about 2.4 hero heights per second), turn rate cap **1.6 rad/s**, brake to a stop in about 0.8 s, walking **3 u/s** (the shared plaza walk) | tune in the lab; the numbers freeze after the owner's iPad pass |
| Dismount | enters when the board crosses the rim line (hysteresis 0.6 u): the board folds into the cloud Bati and follows like the Moon's Bati; the animal walks (auto-walk, as the Moon furniture does) to the nearest slope spot | no loading, about 2.5 s |
| Lying | the animal lies back on the slope; the camera goes **first person** (eye height of the lying animal) looking up at the sky; pitch 55 deg up as the rest pose | §5 |
| Moon furniture | `PLANET_SLOTS.venus` **left of the My Hall entrance** (the path on the near rim) | like Jupiter/Mercury; the registry says `defined` only after the on-screen check |

The camera for riding and walking = the shared plaza follow camera (same limits as Jupiter/Mercury: no shake, no FOV push). Only the lying camera is new.

## 3. The bowl: dismount, lie down, choose (the Venus play)

1. **Ride** the cloud skateboard (tap/drag to steer like the plaza hero; one thumb). Entering a bowl rim = the board folds, the animal walks in.
2. **Lie down** on the slope (automatic; tap the slope to move to another lying spot). The camera becomes **first person looking up**: the sky above the bowl, cloud rim framing the view, the booth's antenna and pennants at the edge of sight. Soft radio static that tunes into a jingle as you settle (sound, own-source only).
3. **Radio orbs** float and bob in the sky above: **up to 9 visible** at once, on three rows (built: heights 8 / 13 / 18 u above the eye, 20 / 18 / 16 u away, elevation about 22 / 36 / 48 degrees; a portrait phone shows about 3 at once, the rest are found by looking around), slow drift, never overlapping. Each orb: a glass cloud-bubble with the host's face icon (`avatarThumb`, the same atlas path Saturn uses), a small genre mark, and a one-line title (the work's `text`).
4. **Pick = tap an orb**: it drifts down toward the listener and starts playing at once (the same "picked plays at once" rule as Saturn D9). **Tap it again = keep it in Bluena** (explicit second tap; doing nothing = not kept; swipe away = skip). Ends by itself.
5. **Look around**: drag to turn (yaw +-70 deg, pitch 15 to 75 deg, rest 38 deg), eased, no inertia surprises. **Thumb-safe: the only controls are the sky itself and one small "おき上がる" (stand up) button at the bottom centre.** No sliders, no lists. New orbs rise in from the horizon as played ones drift off.
6. **Stand up** (the button, or tap outside the bowl view's rim zone): the animal stands, the board returns, riding resumes.
7. In an **推しホール** the same, but the orbs come only from that genre (the hall's word); My Hall's orbs are the friends / oshi / recent mix of the planet (§8).

**Reduced motion:** no bobbing, orbs fade in place, the camera does not ease (a short cut), no drift. **Sound:** a quiet dial-sweep when a new orb group arrives; no sting.

## 4. The rider: an animal on the cloud skateboard

* **Owner feedback 2026-12-30: use the EXISTING Bati** (the trike-style Bati body that is already built, `public/saturn/trike-body.glb`, with its face, rig and the Bati glasses fit `GLASSES_TUNE` in `lib/rider/glasses.ts`) and make a **Venus cloud version** of it: no wheels, no horn, no wings, recoloured toward cream and standing in a deck of cloud puffs. **No new separate cloud-Bati character.** The user's CURRENT animal is layered on top by the existing rider code (`createRider` + `createTrikeMount`, the same as Saturn / Jupiter). Later the stance becomes a standing **skateboard stance** (new pose). This is a **new mount form** in `W/lib/rider` (`cloudboard`): seat/stand node, two foot anchors, a stance pose (knees bent, arms out for balance, lean into turns), `clipCheck` for all 8 animals (tails, hems, robe over a standing pose).
* **Needs a new ride-pose lab** (like `/lab/rider`): standing stance, lean while turning, the dismount walk, the **lying pose** (the rig has idle/walk/run/turn + emotes; no seated / lying pose yet: this is new rig work, coordinate with the rig lane). Cost ¥0 (procedural / pose data).
* **Crowd (friends/oshi in the plaza)**: baked or instanced animal on the board (the shared crowd path; **not** a new friend kit: `cloudseat` already exists as a fallback only).
* Owner earlier chose the plaza type A; the rider is the animal standing on the board; nothing is "sunk in the puffs" any more (the old kit idea).

## 5. Camera rules (the shared rules, plus the lying camera)

* Ride / walk: the plaza follow camera (FOV 38 follow, no shake, no FOV push, bank <= 3 deg).
* **Lying camera (new, Venus-only):** eye at the lying animal's head height; yaw limit +-70 deg, pitch 25 to 80 deg; critically damped 0.4 s follow; **never faster than 90 deg/s** (yaw-rate rule); no head-bob; FOV 60; the horizon is not visible except at the lowest pitch; the transition (stand -> lie) is one eased move of about 1.2 s (1.0 s reduced: a cut). Looks away from the booth by default so the sky and orbs fill the screen.
* Thumb reach: everything touchable is in the lower 60 % of the screen or is the sky itself; the stand-up button is 56 px at the bottom centre (tablet 72 px).

## 6. Growth: My Hall, 8 stages (G1-style additive)

Same rule for every planet (thresholds 1-3-6-11-20-33-55-88 works inside, Jupiter's My Tree is the reference): **additive**, each stage keeps the previous and adds a visible piece; stages 4 and 8 add a real new silhouette. Proposed:

| Stage | Works | The hall gains |
|---|---|---|
| 0 | 0 | the bowl exists, the pedestal holds one tiny pink mushroom on a cushion (the booth is now the MUSHROOM booth, section 22; the old tube-radio stage table below is superseded) |
| 1 | 1 | a small desk (the DJ booth's base) with a mic |
| 2 | 3 | the mixing deck and a first cloth speaker |
| 3 | 6 | the second speaker, a pennant string to the rim |
| 4 | 11 | the **tube-radio top** with the dial window (the booth reads as a radio), a short antenna |
| 5 | 20 | a cloud **tier** around the pedestal (a low step), cushions on the slope |
| 6 | 33 | a taller antenna with a second pennant string, small lights (matte lamps, no glow) |
| 7 | 55 | a second cloud tier, a "ON AIR" sign (plain painted plaque, no glow, no emoji), a ring of small antennas on the rim |
| 8 | 88 | the grand booth: big dial window, two big speakers, a crown antenna cluster with pennants |

Art: stages 0 / 4 / 8 as three models (or procedural composition from a shared kit, preferred first), the rest are props added in code. The 推しホール booths do not grow (a fixed small booth); they only show the genre mark. (The coordinator confirms this the way Saturn's growth set is decided; recipe §8 item 4.)

## 7. The radio player, rooms, and Bluena rules

* **In the bowl** (§3): picking an orb plays at once; second tap keeps it (Saturn D9 rule). Question 1 asks whether this is right for radio.
* **In the rooms and on the Moon** (the place where shows are enjoyed, `consumedAt 'later'`): the **radio player**: whole show, max **60 min** per programme, **resume where you stopped** (per user and work), **dial needle seek** (drag the needle on a dial ring), **+-15 s**, speed **1x / 1.25x / 1.5x**, Media Session (lock-screen controls). Built as modes of the one timed-media player (audit P2-2), not a third player.
* **Tap card (the other planets' way)** = a **3 s taste** that auto-collects unless swiped (R-PLAY-02/03, `SONG_SAMPLE`). Re-check against current Bluena rules: Saturn changed to explicit-second-tap-to-keep (owner 2026-12-29). Venus has TWO entrances to a work (the bowl and the plaza card): recommend the **bowl uses the Saturn rule**, the plaza tap card keeps the 3 s taste + auto-keep, and both end in Bluena as kind `radio` with the resume position. Bluena collect/send/unsend rules unchanged (`C/bluena`, work cards in chat open the show in the Bluena sheet).
* My Hall room (the studio, `InteriorRoom` theme) and 推し room (a small listening booth): the shared room set with a Venus painter; Moon furniture and followers present. The own-works list = the member's posted shows (cap 88, 88 h rule: flying vs inside from the server).

## 8. Friends, oshi, the 88 h rule, followers, showtime, rocket, explore

* **Who appears (88 h):** only members with a work posted within 88 h (flying), friend or oshi, via the shared `GET /v1/me/around?planet=venus` and the **shared flying-work query** (audit P1-5). Strangers: the Saturn-like "recent" lane is a decision (question 2); recommended **no strangers** at first (uniform rule). They appear as: figures on boards riding around the My Hall rim (plaza crowd, <= 12), AND their shows as orbs in the bowl.
* **Moon furniture slot** at the My Hall entrance, left side (§2). The furniture design follows the Moon's layout (shared mount).
* **Followers:** Bluena floats over the shoulder, Bati is the ride (`mount` mode, like Jupiter/Mercury): the shared DOM layer (`scene 'venus'`; add to `FollowerScene` / `SCENE_BATI`). While lying: they rest low and stay out of the sky view (hidden under the lying camera except Bluena's small sprite at the bottom).
* **Showtime seat:** the **cloud cushion / sofa = the lying spot**. Showtime on Venus = lie down and the orbs of friends/oshi play **hands-free, one after another** (15 s per work, `showSec`), the "TV time" function; the bowl's lying spot is the seat. Shared Showtime theme (`background 'clouds-sunset'`, `seat 'cloud'`-family) otherwise.
* **Rocket:** Venus becomes a destination **later** (registry `rocket.destination: 'never'` until its landing and furniture slot are done; then `'always'`). Landing = in front of the My Hall entrance, on the near rim, clear of the furniture slot and the board start.
* **Explore (later, optional):** cloud-top islets drifting at sunset, each with a small hall + pennant; gate off until the owner asks.

## 9. Performance budgets (target <= 36 draws, <= 60k triangles; ceiling 45 / 80k)

| Part | Draws | Tris |
|---|---|---|
| cloud ground + terraces (displaced mesh, bowls cut in) | 2 | 12k |
| sky card + far cloud bands | 2 | 2k |
| My Hall booth (growth stage <= 8) + props | 3 | 7k |
| 8 推しホール booths + marks + pennants (merged / instanced) | 3 | 6k |
| antennas, poles, pennant strings (instanced) | 2 | 3k |
| Moon furniture at the entrance | 1 | 0.7k |
| hero animal on the board | 3 | 12.5k (animal 11.5k + board) |
| crowd: friends/oshi on boards (<= 12 baked / instanced) | 2 | 5k |
| cloud wake puffs, contact shadows | 2 | 1k |
| **Bowl mode only:** radio orbs (<= 9, instanced shells + face atlas + marks) | 3 | 4k |
| FX / sprites | 2 | 1k |
| **Total (target)** | **~25** | **~54k** |

The lying view draws less (the crowd and the far hall markers drop). Software GL only in QA; real-device frame time is not measured by Claude. No post-process, no bloom.

## 10. Procedural (¥0) vs image (¥) vs Tripo (¥)

| Piece | Class | Note |
|---|---|---|
| bowl terrain, cloud terraces, wake, poles, pennants, antennas, 推しホール booths, orbs, board shape, lying/standing pose data, cushions | **procedural / code, ¥0** | the cloud ground tile exists |
| world concept images (§12) | **image, about ¥70** | batch 1 |
| frame (radio dial), pennant, cloud-top ground tile | image C1 (about ¥4 to 8 each, within the earlier ¥20) | the frame decision stands |
| DJ booth hero (stage 4 and 8) | **Tripo C2, about ¥66 each, only after the owner picks the reference image** | stage 0 is procedural |
| cloud skateboard (the Bati board) | Tripo C2 about ¥66, or a procedural reshape of `venus-cloud.glb` first | try procedural first |
| growth props | procedural kit | |
| BGM / jingles | audio, unpriced here; record provider and licence; owner approves | existing `design/beats/ride/rvenus-*` candidates |

Estimate: about ¥70 + ¥130 (two booth models) + ¥66 (board, if needed) + ~¥20 small = **about ¥290 to 350**, under the ¥400 / ¥500 per-planet cap. Nothing is spent without the owner's OK.

## 11. Registry, config and server needs

**Registry entry (`W/lib/planet/registry.ts`, do not edit yet)** and what to add when P1 starts:
`scene: 'meadow'` (plaza type; world style `'hall'`, a new style pack replacing the old roofed `dome` pack, `components/planet/hall/`), `server: 'flagged'` (add to `FLAGGED_PLANETS`, `VENUS_ENABLED` in `C/config`, `C/planets/open.ts`), `coreProvider: true` (plaza data via the core) once the around feed serves `radio`, `entry: { route: '/venus', area: 'venusHall' }` (new cutover area, default off, **does not follow the master**, flip = server flag on + owner opens), `sky` entry (icon + position) added only when it becomes a destination, `rocket: { destination: 'never' -> 'always', landing, departure }`, `furnitureSlot: 'provisional' -> 'defined'`, `followers: { mode: 'dom', scene: 'venus' }`, `ride: 'cloudboard'` (new `RideForm`), `glReport`. `available` stays **false**. Conformance: the `reg.*` hard items and `plat.*` soft items run for Venus automatically; add a soft `plat.bowl` later if wanted.

**Server (`C/`, `T/`)**
* work kind `radio` (`planetOfKind` already maps radio -> venus); `kindRules.radio`: audio, **max 3600 s**, max size about 40 MB (60 min mono 64 kbps is about 29 MB), mimes as songs; `MAIN_MEDIA.radio` in `C/works/create.ts`.
* **genre**: reuse `works.genre` (migration 0023) with a Venus genre list (the 8 words below, ids fixed like `T/genres.ts`); a `PATCH /v1/works/:id/genre` for radio works; the web `oshiWords` list must equal it (one source of truth, audit P2-3).
* **text**: a title / one-line description per work (like the voice `text`), shown on the orb.
* **resume position**: a new small table (user id, work id, seconds, updated) + `GET/PUT /v1/me/radio/:workId/position`; a new migration (number after the current highest; see the release list: 0022 is still contested).
* **hall feed**: orbs for My Hall (friends / oshi flying < 88 h, plus the strangers decision) and per-genre for each 推しホール: build on the **shared flying-work query** (audit P1-5) and keep Venus's ordering in its own file.
* flag `VENUS_ENABLED` default **off**; no age tiers designed here (deferred, owner D11); the legal list L-V1..L-V7 in `PLANETS-SATURN-VENUS.md` §5 still applies before any opening (voice, music rights, minors' words such as 恋バナ / 怖い話).
* **Working words** (the 8 halls, placeholders until the owner names them): 深夜ラジオ / 恋バナ / お悩み相談 / 雑談 / 推し語り / 怖い話 / 勉強ラジオ / おやすみ (already in `PLANETS.venus.oshiWords`).
* Making radio (ラジオ魔法): the Bati make tool and the DJ maker are separate lanes (old plan C stays "the maker inside A, own works only").

## 12. Art plan: batch 1, about 8 world concept images (about ¥70), image-first

Reference-driven order: images first, owner picks, then 3D. Each image keeps the matte, no-glow, no-emoji, no-text rules; portrait first (iPhone).

1. **My Hall from above**: the circular cloud bowl, the booth in the middle, the 8 small bowls around on cloud islets, sunset.
2. **My Hall from the rim**: the bowl's gentle slope, the booth, the cloud town and antennas behind, a skateboarder arriving.
3. **Lying view (first person)**: sky above the bowl rim, floating radio orbs with faces, pennants at the edge, soft sunset.
4. **The cloud skateboard**: the Bati cloud as a board, an animal riding (side, 3/4, back); the dismount pose.
5. **The DJ booth sheet**: stage 0, 4, 8 growth line-up (tube-radio top, speakers, antennas, tiers).
6. **推しホール set**: 4 of the 8 small halls, each with its theme mark and pennant word.
7. **The cloud town**: poles, pennant strings, cloud terraces, wake puffs (ground language).
8. **Radio orb sheet**: the orb in 4 genres, the face inside, the glass-cloud bubble, no glow.

## 13. Phases (Claude-only effort; S under 1 day, M 1 to 3 days, L a week+)

| Phase | Content | Effort | Needs |
|---|---|---|---|
| **P0** | this design; batch-1 images; the owner picks the world look; freeze the numbers in §2 after a lab pass | S + owner (about ¥70) | owner OK on the images |
| **P1** | registry + area `venusHall` + closed server flag; `kindRules.radio`, `MAIN_MEDIA.radio`, genre list, `text`, hall feed on the shared flying query; resume table + routes (core tests) | M-L | audit P1-5 (shared query) helps; migration number decided |
| **P2** | world shell in the lab (`/lab/planet/venus`): bowl terrain, My Hall + 8 halls procedural, cloud wake, board mount in `lib/rider` + the standing / dismount pose lab (new) | L | rig lane for poses |
| **P3** | the bowl: dismount, lying pose, first-person look camera, radio orbs, tap-to-play, second-tap keep, stand up; fake feed for the lab, real source behind the flag | L | P1 server |
| **P4** | growth 8 stages, Moon furniture slot, followers, rocket landing + departure, showtime (lie = seat), rooms with the radio player (one timed-media player, resume) | L | audit P1-3, P1-4, P1-6, P2-2 |
| **P5** | Tripo booth / board after the owner's pick, frame dial, conformance run, iPad check by the owner, release prep (still closed) | M + owner | owner iPad |

P0 and P1 can run now; P2 can start as soon as P0 numbers are approved. Venus stays closed and `available: false` until the owner opens it.

## 14. Open questions for the owner (recommended answers)

1. **In the bowl, how should a radio orb play?** Recommended: it plays at once and a **second tap keeps it** (like Saturn), because lying down is the listening posture; the plaza tap card keeps the old 3 s taste with auto-keep. Alternative: always the 3 s taste in the bowl too.
2. **Who can appear in the bowl and the plaza?** Recommended: **friends and oshi only while they have a work flying (< 88 h)**, no strangers at first. Alternative: add Saturn's "recent strangers" lane (with the sensitive genres kept for friends only).
3. **Showtime on Venus:** recommended: **lying in the bowl IS Showtime** (friends' and oshi's orbs play one after another, hands-free, 15 s each). Alternative: a separate cloud sofa outside the bowl.
4. **Names:** 12/19 chose マイドーム / 推しドーム; the new vision says マイホール / 推しホール (the shape is a bowl). Recommended: **マイホール / 推しホール** now, and update the config names.
5. **Opening rules:** voice and radio are personal data and music-rights sensitive: recommended: keep Venus closed until the legal list (L-V1..L-V7) is reviewed, and open to adults first when the owner opens it. OK?

## 15. Build status (2026-12-30, owner: "start building as far as possible without paid art"): v0 is BUILT, closed, lab only

Closed everywhere: `available: false`, server `closed` (no `VENUS_ENABLED` yet), cutover area `venusHall` off (never follows the master), no route in the app, no Moon sky entry. Cost 0 JPY, no paid generation. Branch `claude/solar-system-home-planets-ew766y`.

| Piece | State | Where |
|---|---|---|
| registry entry (`scene: 'venus'`, area `venusHall`, followers `dom/venus`, ride `cloudboard`, slot provisional, `glReport`) | done, tests + conformance (4 WARN: landing, departure, furniture, cutover) | `W/lib/planet/registry.ts`, `W/lib/core/newWorldAreas.ts`, `W/lib/follower/placement.ts` (scene `venus`), `W/lib/moon3d/planetFurniture.ts` (`PLANET_SLOTS.venus` provisional) |
| names マイホール / 推しホール in the planet config | done (owner 2026-12-30) | `W/lib/planet/planets.ts` |
| pure logic: frozen numbers, bowl height function, ride / dismount / walk / lie / rise state machine, lying camera (90 deg/s cap), radio orb plan (tap = plays, second tap = keep), radio resume / dial / +-15 s / speeds, fake feed, growth pieces (8 stages additive) | done, 25 unit tests | `W/lib/venus/*` |
| quality tier: Venus reads the SHARED module `W/lib/perf/qualityTier.ts` (tier type, dpr caps; added by the avatar lane) and adds its own start tier + knobs (orbs, crowd, ground step) | done | `W/lib/venus/tier.ts` |
| scene: procedural cloud terraces with the 9 bowls, sky dome, cloud skyline, pole ring with pennant strings, My Hall DJ booth that grows 0..8, 8 small booths + word flags, Moon furniture, floating radio orbs with face icons | done (procedural, no textures) | `W/components/venus/{world,booth,orbField,VenusPlay,VenusLab}.tsx/ts` |
| cloud skateboard: the existing Bati body (trike GLB) + cloud deck + the current animal on top; the animal walks (shared `createAnimalFig`) and lies back in the bowl (a tilted stand-in pose); the Bati trails as a companion | done as a placeholder pose | `W/components/venus/board.ts` |
| lab route | done | `/lab/venus` (`?animal= &color= &look= &manual=1 &stage=0..8 &start=ride|bowl|lie &calm=1 &tier=low|mid|high &norider=1`) |
| QA harness | done | `scripts/venusplay/{build.sh,entry.tsx,shots.mjs}`, `window.__venus` (step, state, stats, go, enter, tapOrb, tapPlaying, stand, lookBy, cam, stage) |

**Measured** (software GL, 390x844, tier mid, ride + bowl): **12 to 14 draws, 36k to 43k triangles** (target <= 25 / 54k, ceiling 45 / 80k); the grown booth is 4.4k triangles in 2 draws. Real-device frame time is NOT measured.
**Evidence:** `/dev/shm/venus-media/` (iPhone 390x844 dsf 3 stills, a 22 s video of ride -> bowl -> dismount -> lie -> orb -> keep -> stand -> ride out, growth stages 0-8, iPad 820x1180, 360x780 calm).
**Not done yet (next):** standing skateboard stance and a real lying pose (pose lab with the rig lane); the Bati glasses fit; the Venus cloud variant of the Bati as a proper asset (now a tint + puffs); the radio player UI (dial ring, +-15 s, speed) using the pure rules; hall feed on the core (needs `kindRules.radio`, genre, text, resume table, `VENUS_ENABLED`); rocket landing / departure; Showtime (lying = seat); rooms; the followers DOM layer is wired in the Next lab page only (`app/lab/venus/page.tsx`), not seen on screen; real audio; crowd of friends on boards; sky `icon` for the Moon; painted ground texture and world art (paid, only after the owner's go; the W1-W8 images are the reference).

## 16. Paid art: prepared jobs (owner approved paid art for Venus incl. 3-view sheets, 2026-12-30). NOTHING is spent: `approved: false` in the file, the coordinator dispatches

File `scripts/profileart/venus-jobs.json` (dry run OK: `DRY=1 ANIMALS=... node scripts/profileart/venus.mjs <out>`). Ledger now **¥70.53 of ¥200** (W1-W8 made); remaining **¥129.47**; per-run cap ¥150. Images are measured at ¥7.8 to ¥9.9 each (est 8.6); a Tripo model is est ¥46.5. Tripo jobs need their 3 views committed first (one Tripo job per run).

| Prio | Job id | What | Est ¥ | Needs |
|---|---|---|---|---|
| P1 | `venusG1` | seamless **cloud-terrace ground tile** (1024 sq) | 8.6 | then `scripts/profileart/saturn-tile.mjs tile` |
| P1 | `venusG2` | seamless **bowl slope surface tile** (1024 sq) | 8.6 | same |
| P1 | `venusH2` | **DJ booth 3-view sheet** (grid2: front, side, back, top) | 8.6 | then `saturn-split.mjs ... venus-refs/views/booth grid2 front,side,back,top`, commit the views |
| P1 | `venusT2` | **DJ booth 3D** (Tripo, 6000 faces) | 46.5 | the 3 views |
| P2 | `venusS1` | **sky panel** for the lying view (portrait, low contrast) | 8.6 | |
| P2 | `venusH4` | **favourite-hall details sheet** (8 small bowls, 8 radios; reference for procedural, no 3D) | 8.6 | |
| P3 | `venusH1` | **cloud skateboard deck 3-view sheet** (row3; deck only, the existing Bati stands on it) | 8.6 | then split `... venus-refs/views/deck row3 front,side,back` |
| P3 | `venusT1` | **cloud deck 3D** (Tripo, 4000 faces) | 46.5 | the 3 views |

Not 3D on purpose (best value): the radio orbs (a sphere + face card, procedural), the 8 small booths (procedural, `venusH4` is only a look reference), the growth pieces (procedural kit; only stage 8 comes from the Tripo booth), poles, pennants, puffs. **Totals:** P1 = **¥72.3**; P1 + P2 = **¥89.5**; all = **¥144.6**. Fits the remaining ¥129.47 up to P1 + P2 (¥89.5, leaves ¥40 for two re-rolls of a sheet). **The cap must be raised for the two Tripo models together with everything else:** ¥70.53 + ¥144.6 = ¥215.1, so the minimum is ¥216; **proposed total cap ¥240** (room for one extra re-roll sheet or a Tripo re-roll is ¥46.5 more: ¥262 if you want one Tripo re-roll). Without a raise, run P1 + P2 and decide the cloud deck (P3) later.

## 17. Core design: radio feed and flag (design only; nothing in `apps/core` or `packages/` is changed yet)

Everything below mirrors how Saturn's voice was built (SATURN-DESIGN d1) and uses the shared pieces listed in the recipe; reads go through the ONE flying-work query (audit P1-5).

| Need | Design | Where | Migration |
|---|---|---|---|
| planet gate | `VENUS_ENABLED` (default false), `FLAGGED_PLANETS` += `venus`, `openPlanetsOf`; all Venus routes answer `PLANET_NOT_OPEN` while off | `C/config.ts`, `C/planets/open.ts`, `T/planets.ts` | none |
| kind `radio` | `kindRules.radio = { mainMedia: 'audio', role: 'audio', maxSeconds: 3600, maxBytes: 45_000_000, mimes: as voice }` (60 min mono 64 kbps is about 29 MB); `MAIN_MEDIA.radio`; core validates, never converts | `T/planets.ts`, `C/works/create.ts` | none |
| genre (the 8 halls) | reuse `works.genre` (0023): ids `late love advice chat fan scary study sleep`, words as `PLANETS.venus.oshiWords`; new `T/venusGenres.ts` (ids, words, colours), a test keeps web `lib/venus/config.ts`, the planet config and core equal (like `saturn.test.ts`); `PATCH /v1/works/:id/genre` accepts the kind's ids (generalise `isSaturnGenreId` to `genreIdsOf(kind)`) | `T`, `C/works/create.ts` | none |
| text (title / one line) | the voice `text` field generalised to `workTextOf(kind)` (never empty, shown on the orb) | `T`, `C/works/mapping.ts` | none |
| resume position | table `radio_positions (user_id, work_id, seconds real, updated_at, primary key (user_id, work_id))`, `ON DELETE CASCADE`; `GET /v1/me/radio/:workId/position`, `PUT` `{ seconds }` (clamped 0..duration; only for works the user may hear: own, collected, or visible flying / inside); purged in `purgeUser` | `C/radio/*` | **0026_radio_positions.sql** |
| hall feed | `GET /v1/planets/venus/orbs?hall=my|<genreId>&cursor=&limit=`: My Hall = friends + oshi with a programme flying (< 88 h), newest first (owner question 2 decides strangers); a favourite hall = that genre among the same people (or any public author if the owner wants Saturn's rule); each orb `{ workId, genre, title, author { userId, displayName, avatarSpec }, durationSec, postedAt, source }` | `C/venus/feed.ts` on the shared flying query | none |
| picked / heard / skipped / keep | `POST .../orbs/:id/picked` (plays at once, never collects), `/heard`, `/seen {skipped}`, `/collect` (the explicit second tap, through `collectWork`); seen rows so a heard programme is not offered again for 88 h | `C/venus/routes.ts` | **0026** also adds `radio_seen (user_id, work_id, action, at)` (or reuse `saturn_seen` generalised: owner / lane decision) |
| crowd | the authors of the same feed (flying only), capped by the tier | web only | none |
| making / posting | unchanged: the Moon furniture flies an own `radio` work (`POST /v1/works/:id/post`); the maker (ラジオ魔法, Bati make) is a separate lane | | none |

**Release list:** add `0026_radio_positions.sql` (positions + seen) after `0025`; the avatar proposals still hold `0022`. **Tests to write with it:** `kindRules` + genre equality, routes closed (`PLANET_NOT_OPEN`), 87:59 / 88:00 boundary through the shared query, resume clamp + ownership, purge. Web: swap `fakeSource` for a `coreSource` (same interface `VenusSource`).

## 18. Brief for the rig lane: the standing board stance and the lying pose

The rider is the user's animal (27-bone rig, `ANIMAL-RIG.md`; clips today: idle, walk, run, turn, emotes; no seated or lying pose; the Venus lab uses a seated pose on the Bati and a tilted idle as stand-ins). Needed, for all 8 animals, no skin changes:

1. **Board stance ("ride-board")**: standing on the cloud deck, feet 0.28 of the body height apart, one slightly ahead, knees bent 20 to 25 degrees, pelvis low and over the deck centre, torso leaning 6 degrees forward, arms out 25 degrees for balance, head level; tail low and free. Procedural (`ridePose.ts`-style absolute angles + lag channels): lean into a turn (roll up to 10 degrees, pelvis counter-lean), a small knee bob with speed, ear / tail lag. Feet planted by IK on the deck height field (`buildHeightField`). `clipCheck` budget as for the other rides (hem flips <= 10 %).
2. **Dismount** (0.8 s): the weight shifts, one foot steps off, the board folds into the Bati; blends into the normal walk.
3. **Lie down** (1.2 s) and **lying idle**: on the back on a slope of up to 20 degrees, head uphill, legs slightly bent and relaxed, hands behind the head or on the chest, tail out to the side, ears relaxed; a slow breathing idle (pelvis +- 1 cm, chest +- 2 cm); the head may turn with the look camera (yaw +- 25 degrees). The pelvis follows the ground normal (a pitch from the slope, supplied by the scene).
4. **Stand up** (1.0 s): sit-up, push to stand, then the walk.
Special care: the hamster and the rabbit neck (owner's watch list), the koala's thick arms, hoods and hems on the back; no clipping of the hood into the cloud. Deliver as functions of (pose params, slope pitch) like `ridePose`, plus a lab like `/lab/rider` with the 4 states.

## 19. Status update (2026-12-30, later): built since section 15

* **Radio player UI** on the pure rules: `components/venus/RadioPlayer.tsx` (dial ring with a drag needle, play / pause, -15 / +15, 1x / 1.25x / 1.5x, resume "つづきから"), lab `/lab/venus?player=1` with a fake engine (`window.__radio`); helpers `angleOfPoint`, `formatTime`, `createFakeEngine`. Checked: play, +-15, speed, flush, **resume after a reload** (saved 140 s, reopened at 140 s).
* **Showtime = lying hands-free**: button ショータイム while lying; the orbs play one after another (gap 1.6 s, at most 15 s each, nothing kept), `stepShowtime` (pure, tested); off when standing.
* **Plaza crowd on the fake feed**: friends / oshi (flying only) ride round the halls just outside the rims (`lib/venus/crowd.ts`, `components/venus/crowdField.ts`, 2 draws, tier-capped); a stand-in plush figure on a cloud deck until the animal crowd path.
* **Bati glasses** mounted on the Venus Bati with the Saturn trike fit (`attachGlasses(..., 'trike')`, `?glasses=0` off). Fit not checked from the front (the lab camera shows the back).
* Measured now (390x844, mid tier, lying + crowd): 17 draws, about 49k triangles (target <= 25 / 54k).
* **Rocket landing / departure for Venus: NOT built, blocked** on `components/meadow/rocketLanding.ts` having the Jupiter landing spot as a constant (`LANDING_AT`) and its caller living in `MeadowCanvas.tsx` (the avatar lane is editing it). Registry `rocket` stays `never / false / false`. Needed: `landing { x, z, yaw, h }` in the registry, `createLanding` taking the site, a Venus hook in `VenusPlay`, the destination `sky` entry (icon) and the Moon side.

## 20. Paid art arrived (run 52688437340, ledger about ¥122 of ¥200): what is done with it (2026-12-30)

| Made | State |
|---|---|
| `venusG1` cloud ground, `venusG2` bowl surface | **in the scene.** Made seamless with the free script (`saturn-tile.mjs tile`, edge difference 3.6 / 3.2, limit 6) -> `apps/web/public/venus/ground.webp`, `bowl.webp` (about 48 KB each). They ride on the procedural vertex colours as detail (tile / its mean colour), the bowl tile blends in inside the bowls; tile sizes 21 and 12 world units. `?art=0` shows the procedural look. |
| `venusS1` sky panel | **in the scene** as the sky dome texture (`public/venus/sky.webp`, mirrored 5x round the horizon, painted lilac to apricot upward); the lying view is now the painted sky. |
| `venusH4` favourite-hall sheet | **used as the reference** for the 8 small halls: each has its own radio body (box, round, tall, cube, portable with a handle ...), a turntable on top, three brass posts, two flower planters and a cushion, in one merged draw. |
| `venusH2` DJ booth sheet | **split into views** (`scripts/profileart/venus-refs/views/booth-front|side|back|top.jpg`, committed). **`venusT2` (Tripo DJ booth, ¥46.5) is ready to dispatch**; the sheet is clean (the same booth in all 4 views, no text). |
| `venusH1` cloud deck sheet | **a face problem, T1 stays on hold:** the FRONT view shows a Bati face (eyes, cheeks, small mouth) and the deck reads as a cute cloud creature lying flat. The existing Bati (with its own face) stands on the deck, so a modelled deck with a second face would give two faces; the side and back views have no face. Also the three views are not strict orthographic. Recommended: re-roll the sheet as `venusH1b` (¥8.6, prompt: "deck only, NO face, NO eyes, NO creature, plain cloud puffs") before paying ¥46.5 for T1; or skip T1 and keep the procedural puff deck (it already works under the Bati). Cap needed for T1 is still >= ¥216. |

Measured (390x844, tier mid, painted ground + sky, crowd, 8 detailed halls): 15 to 17 draws, about 51k to 58k triangles at the peak (target <= 25 / 54k: the peak is a little over on triangles; the grown booth is 4.4k and the 8 halls about 6k; the ground grid is 11k at tier high, tier low and mid use fewer).

## 21. DJ booth redesign: the donut idea (owner 2026-12-30) and the prepared concept jobs

**Jobs added to `scripts/profileart/venus-jobs.json` (not run; the coordinator dispatches; dry run OK):** `venusD1` donut-booth sheet (4 variants, fox DJ inside), `venusD2` four other soft-cute booth ideas (cloud-sofa console, radio-shaped pod, round stage with a swing mic, mushroom / cushion cluster), `venusD3` close-up of the picked donut variant from the bowl rim and from the lying view (run after D1, needs `venusD1` committed). Est ¥8.6 each = ¥25.8; ledger is **¥174.41 of ¥200** (T2 spent), so **D1 + D2 (¥17.2) fit, D3 does not by estimate; recommend raising the total cap to ¥240** (room for D3, a D1/D2 re-roll and one more Tripo or sheet).

**Opinion on the donut idea (5 lines):**
1. **It fits the gameplay:** a ring console (outer radius about 3.8, hole about 1.3 to 1.5, one gap with a small step toward the entrance) sits on the existing r 4.5 pedestal; the animal stands or sits in the open middle as the DJ; the bowl slope, the lying ring and the orbs are unchanged.
2. **Use of the middle:** standing in the centre is the My Hall "on air" spot (own works: the ring shows the member's posted programmes as small discs / dials, cap 88); it adds no new controls (walk in through the gap).
3. **Visits:** friends / oshi see the HOST's animal idle in the centre as the resident DJ (like the host in their plaza); visitors lie in the bowl and hear the host's flying programmes (88 h rule), the gap is closed to them (walk collider), so nothing changes for the 88 h rule or the lying camera.
4. **Growth 0-8 adapts well and stays additive:** stage 0 a tiny radio on a cushion; stages 1 to 3 the ring grows as an arc (90, 180, 270 degrees) with desk pieces, stage 4 the tube-radio becomes the arched back with the dial, 5 to 8 tiers, speakers, lamps, antennas and the crown on the ring; about 1 day to rebuild procedurally (same draws, a little more triangles).
5. **The Tripo booth already made (T2, ¥46.5) is not wasted:** it stays the "classic" stage-8 option, or its radio top and antenna crown are reused as the back piece of the ring (kit-bash with a procedural ring); a full donut 3D would need a new sheet and Tripo (about ¥55) only after the owner picks a variant.

## 22. The MUSHROOM DJ booth (owner 2026-12-30: "the mushroom DJ booth is good, go with it"; venusD2 bottom-right) - supersedes the tube-radio booth and the donut idea

**Design:** a cluster of big soft pastel mushrooms and cushions on My Hall's pedestal. In the middle a BIG pink spotted mushroom whose flat cap is the DJ console (two turntables and a brass mixer panel); left an apricot mushroom with a turntable and the brass microphone arm (an elbow reaching over the console, a dotted round mic); right a tall rose speaker mushroom with a round brass-rimmed cloth grille, a thin antenna and a string of tiny pennants; a small knob mushroom at the front right; a lavender mushroom with a turntable; pastel cushions (sage, rose, lilac, cream) and cloud puffs around the base. The animal DJ can stand behind the console (the sheet shows the fox there).

**Growth 0-8 (built, additive, ONE piece per stage):** 0 one tiny mushroom on a cushion; 1 + the big console mushroom; 2 + two turntables and the mixer; 3 + the apricot mushroom with a turntable and the mic arm; 4 + the speaker mushroom; 5 + the knob mushroom; 6 + the lavender turntable mushroom; 7 + the cushions; 8 + the antenna with pennants and a ring of tiny mushrooms. `lib/venus/config.ts` `GROWTH_PIECES` / `PIECES_AT`, `components/venus/booth.ts` `buildBooth`.
**Built numbers:** one merged draw, **7.6k triangles at stage 8** (about 6 wide, 4.3 tall, on the r 4.5 pedestal); whole frame at stage 8 with painted ground, sky, crowd and the 8 detailed halls: **14 draws, 54.5k triangles** (target <= 25 / 54k; right at the limit, so the next saving is the ground grid or the puffs). The procedural booth is the fallback and the growth kit; the Tripo model is the full-grown hero (below). The earlier tube-radio booth code and the classic Tripo booth (`venusT2`, already paid) are OUT of the scene; the T2 GLB stays in the repo as an option (its radio top could still be a kit-bash piece).

**Paid jobs (`venus-jobs.json`, total cap raised to ¥260; ledger ¥193.55; dry run OK; coordinator dispatches). Run order:**
1. `venusM1` - clean 4-view sheet of the mushroom booth alone (grid2: front, side, back, top; ref `@venusD2`; no animal): est ¥8.6.
2. Split it: `node scripts/profileart/saturn-split.mjs design/concepts/moon/profile-art/venus-venusM1.webp scripts/profileart/venus-refs/views/mushroom grid2 front,side,back,top`, commit the views (I will do this when M1 is on origin).
3. `venusT3` - Tripo mushroom booth (faceLimit 3000, views front / side / back): est ¥46.5. Tripo returns ONE mesh, so the pieces are not separable: the growth pieces stay procedural and T3 is the stage-8 hero.
4. Optional `venusM2` - growth sheet 0-8 (9 steps, one image): est ¥8.6.
Total ¥63.7 against ¥66.45 left under the new cap (actual image costs ran ¥7.8 to ¥9.9, so keep M2 for last).

## 23. Hall mushroom house (enterable archive behind the booth)

Owner rule: like every planet the My Hall must have a door you can walk into and see past works inside; it must grow by stage; a second, enterable house-mushroom stands BEHIND the booth mushroom.

### 23.1 Placement and exterior
- Position (hall-local units): x 0, z -12.5 (north slope, behind the booth). Flat terrace pad r 4.2 blended into the bowl over 6.5 (`HOUSE`, `groundHeight` in `lib/venus/bowl.ts`); stem r 2.0.
- Door: arched honey-orange, with a brass knob and one low rounded step, at (0,-10.5); stand spot (0,-9.3), tap radius 1.6. Two round brass-rimmed portholes beside it.
- Footprint at stage 8: cap about 8 wide (r 3.9), about 4.8 tall incl. antenna; about 2.9k tris, 1 merged mesh.
- Growth (additive, same 0-8 thresholds 1-3-6-11-20-33-55-88 as the booth), `HOUSE_AT` in `config.ts`: bud, cap, door (usable from stage 2: `houseHasDoor`), windows, wideCap, annexL, annexR, antenna, balcony.

### 23.2 Enter / exit flow (lib/venus state machine)
- Tap the door or the `いえ` button: rider dismounts at the bowl rim (new mode `stand`), walks a waypoint path round the booth (`doorPath`, radius 6.4) to the door, mode `enter`, then `doorDone` fires `onHouse` and the interior scene mounts. Before stage 2 the door is shown closed and tap shows a hint.
- Exit button `でる` returns to the hall in `stand` mode at the door; `のる` remounts the board. Reduced motion: shorter enter beat.
- Showtime and lying run only outdoors in the bowl; the house is a separate scene, so nothing plays in the background while inside (the player overlay opened inside the house is its own explicit action).

### 23.3 Interior (VenusInterior.tsx, own scene, 7 draws and about 2.6k tris with 40 items)
- Round stem room, gill-rib dome, central column, one spiral shelf ribbon (`lib/venus/archive.ts`: 8 slots per turn, rise 2.2 per turn, radius 4.4, cap 88 items, window 3..10 drawn, room r 6.2). Past programmes are upright discs (orbs for non-disc kinds) with date plaque labels, newest nearest the door.
- Vertical drag climbs the spiral (scroller with inertia); tapping the front disc shows title, genre, date, length and opens the radio player (`ひらく`); `でる` leaves.
- Source: `VenusSource.ownPast()` (fake feed `fakePast(n)` now; real source: `GET /v1/me/works?state=posted`, kind radio, newest first, same 88 cap).

### 23.4 推しホール (8 small bowls)
Keep simple: no house. Each 推しホール gets an open nook (no door): a small mushroom shelf beside the pedestal showing that creator's last 8 programmes as orbs, same `ownPast` shape for the creator (`creatorPast(id)`). Optional later: a tiny door-less house mushroom if the owner wants interiors there too.

### 23.5 Status and open items
Built (lab only, closed): exterior, growth, terrace, door flow, interior, fake feed. Open: real `ownPast` core endpoint, date plaque texture (labels are canvas text now), interior art pass from venusM4, optional Tripo exterior (venusT4).

### 23.6 Paid jobs prepared (not run)
venusM3 (house 4-view sheet, est 8.6), venusM4 (interior concept, 8.6), venusM5 (house growth sheet, 8.6), venusT4 (optional Tripo house exterior, 46.5; needs the M3 views split and committed first). Ledger 248.73 of cap 260; see the hand-back report for totals.

## 24. Design-by-image-first exploration (owner 2026-12-30: total Venus art cap 1000 yen, no more confirmations, no procedural placeholder designs)

Review of venusM3 (house 4-view sheet, run done): consistent front/side/back/top, arched honey door with step, two round brass portholes, wide spotted rose cap over a cream stem, brass balcony rail under the cap, flag on top, two annex mushrooms and cloud puffs. Good base, usable for a modeller as is; the first pass looked weak only because the in-engine house was untextured procedural. Rule from now: no new procedural house geometry until a generated design is chosen; engine work is logic and flows only.

Job order (est 8.6 yen per image; MAX_YEN = 12 per image in the run; ledger 257.33 before these):
- Run 1 house: venusX1 (6 silhouettes), venusX2 (door/window study), venusX3 (growth hint strip), venusX16 (booth+house hybrid), venusM4 (interior concept).
- Run 2 interior and growth: venusX4 (3 interior angles), venusX5 (interior composition 2), venusM5 (house 9-step growth), venusM2 (booth 9-step growth), venusD3 (mushroom booth close-up, rewritten from the donut one).
- Run 3 推しホール and My Hall: venusX6 (8 mushroom nooks), venusX7 (single nook scene), venusX8 (My Hall establishing).
- Run 4 polish and ride: venusX9 (sky), venusX10 (ground), venusX11 (cloud deck no face, H1b), venusX12 (skateboard rider view).
- Run 5 UI and extras: venusX13 (radio player mood), venusX14 (ラジオ玉 12 variants), venusX15 (rocket landing).
- Gated Tripo (46.5 each, only after designs are approved, one per run): venusT4 (house), later nook/orb if wanted. venusT1 (deck) needs the H1b-based views first.
Total for runs 1-5 about 172 yen estimated, so the ledger reaches about 430 of 1000, leaving about 570 for re-rolls and 3 to 6 Tripo jobs.

## 25. More donut DJ booth designs (owner 2026-12-31; mushroom stays chosen for now)
Jobs (est 8.6 yen each, run 4 together with MAX_YEN 48): venusD4 (4 chocolate-glaze pop donut booths), venusD5 (4 other sweet donuts: strawberry, cream-filled, rainbow sprinkles, matcha/pastel), venusD6 (donut booth in a sweet-shop radio-station My Hall scene), venusD7 (donut/mushroom hybrid, 3 variants). All use the mushroom booth (@venusD2) and the fox as refs.

## 26. CHOSEN My Hall design (owner 2026-12-31: "go with this"; reference `scripts/profileart/venus-refs/chosen-house-booth.jpg`, from the venusX16 hybrid, variant 1)
Supersedes the mushroom booth cluster (§22) and the house of §23.1 for look; donut sheets stay as alternatives (and are now the 推しホール, §27).

- **House**: tall cream stem-house widening toward the base, pink spotted cap with fluted gill rim, brass-ringed round cross-bar window, arched honey door with brass knob in a pale arch frame, a curved stone STAIR with a brass rail spiralling up the RIGHT (+x) side, a small pink mushroom at the left, brass flagpole with a pink flag on the cap.
- **Booth** (in front of the house): round cream pedestal with brass studs and a low base step, two turntables and a grid-button mixer on top, a brass rail post with a curved arm holding a hanging brass mesh mic ball, two big round speaker pods, cloud puffs and small pink / lavender / sage mushrooms around.
- **Art pipeline**: Z1 house 4-view then Tripo T4; Z2 booth 4-view then Tripo T5; Z3 growth sheet (9 steps); Z4 interior; Z5 close-ups; Z6 establishing scene. One Tripo per run, views split and committed first.
- **GLB integration plan**: two static GLBs (house with stair, booth) replace the procedural ones at stage 8 look; GROWTH PIECES stay separate procedural meshes toggled by stage (`HOUSE_AT`): cap, left annex mushroom, flag, extra stair treads and rail segments, booth speakers, mic arm, small mushrooms, cloud puffs. Because Tripo returns one mesh, before the GLB lands the stages are drawn from the procedural kit; after it lands, stage 8 shows the GLB and lower stages show the kit scaled/tinted to match (or hide the GLB behind a "closed" scale). Decide when the models are seen.
- **Stair path and door**: the door is at the stair; the walk goes rim -> round the booth (ring r 6.4) -> stair foot (3.4,-8.2) -> second tread (2.3,-8.9) -> door stand (0,-9.3). Built now as stand-in waypoints (`HOUSE.stair`, `stairRise` 0.6 for the renderer); when the GLB lands, replace the waypoints by the GLB's stair centreline (empty nodes `stair_0..n`, `door`), add a ground-height lift along the treads, and keep the stair rail as collision (the rider cannot leave the path while on the stair).
- **Perf**: house + booth as two GLBs ≤ 3k tris each (T4/T5 faceLimit 3000), one draw each; growth pieces merged per stage.

## 27. 推しホール = DONUT halls (owner 2026-12-31: "make the 推しホール with the donut")
- **Form**: each of the 8 is a small ring-shaped donut about 20 m across (rim radius 10 as before) around a shallow cloud bowl (depth 1.8) in the hole; visitors lie in the hole, the host animal idles in the middle (venusY5). A small DJ nook (turntable, mic arm, macaron speakers), a 3-step stair at the front, a brass flag. My Hall stays the chosen mushroom house + round booth.
- **Theme mapping** (genre id: theme, accent hex kept from `VENUS_GENRES`): late 深夜ラジオ: blueberry (indigo glaze, star sprinkles) #7c86c8; love 恋バナ: strawberry pink icing, white drizzle #f08aa4; advice お悩み相談: matcha #8cc7a6; chat 雑談: lemon honey drizzle #f3b562; fan 推し語り: chocolate with cherry and cream #e87d6f; scary 怖い話: caramel cookie crumble (purple drizzle accent) #a283c9; study 勉強ラジオ: cream-filled, powdered sugar, sky-blue icing #6fb5d6; sleep おやすみ: lavender cream #b9a6dd.
- **Growth 0-8 (additive, one donut per hall)**: plain ring, plump ring with bowl, icing, drizzle, sprinkles, turntable nook plus a speaker, cream and fruit, flag plus cherry, second speaker plus stair plus puffs (sheet venusY3).
- **Perf**: ONE shared Tripo base mesh (venusT6 from venusY1 views, 3k tris) rendered as an InstancedMesh of 8 with per-instance colour (icing tint via the vertex-colour or a mask texture; the toppings (sprinkles, drizzle, cream, fruit) are a second small instanced procedural kit per theme). 8 donuts = 2 to 4 draws and about 30k tris total at most; only the 3 nearest halls draw toppings (LOD), others the base only.
- **Engine**: the current radio-shape halls stay until the base GLB (T6) exists; a lathe-torus stand-in would be thrown away, so it is not built now (owner may ask for it).
- **Jobs**: Y1 base 4-view, Y2 eight themed halls ring, Y3 growth strip, Y4 lying visitor first-person, Y5 host animal idle; then Tripo T6.

## 28. GLB integration plan (house T4, booth T5, donut T6) - written 2027-01-01 after the Z1/Z2/Y1 sheets were split
Views checked: Z1 house and Y1 donut clean; Z2 booth usable (side pod slightly off). Tripo outputs: one mesh each (3k faces), baked colours, no separable parts.

1. **Assets**: `public/venus/house.glb`, `booth.glb`, `donut.glb` (committed by the art job like the Saturn models; Draco or none, each under about 300 KB). Loader `components/venus/glb.ts` (GLTFLoader, cached, returns a normalised group: origin at the base centre, height scaled to world units: house stem ~7 tall incl. cap, booth ~3.4 wide, donut outer radius 10). Colour: keep the baked texture with `MeshBasicMaterial`/unlit-soft like the painted ground, no lighting differences.
2. **Growth with one-piece models**: the GLB is the stage 8 look. Stages 0-7 are drawn by scaling the GLB uniformly (0.35 at stage 0 up to 1 at stage 7) is NOT additive, so instead: stages 0-3 use the procedural bud/cap kit (existing `buildHouse`, recoloured to the GLB palette), stage 4-7 cross-fade nothing: swap to the GLB at stage 5 with pieces hidden behind per-stage scale pop, and the procedural pieces that are not in the GLB (flag at 7, extra stair rail at 6, annex mushrooms, cloud puffs, brass ring) stay additive procedural. Decision needed after seeing the GLB: if it is clean, show the GLB from stage 2 and drive growth by procedural add-ons only.
3. **Stair path**: replace `HOUSE.stair` by the GLB centreline: author empty anchors in the model pipeline (not possible from Tripo), so derive them in code from the sheet: stair spiral starts at the front-right of the stem (foot at angle about 40 deg right of the door axis, radius 3.4), climbs about 0.6 to the door landing; a ground-height lift along the two treads (`stairRise`) and stair rail collision (keep the walker within 0.5 of the centreline, radius check in `ride.ts`) are engine tasks once the model scale is known.
4. **Door hit area / interior**: keep the current door tap radius and scene swap; the interior remains its own scene (separate art later from Z4).
5. **Booth**: swap the procedural booth for the GLB at stage 8; the turntables/mixer stay procedural overlays only if the Tripo mesh loses them (check the GLB).
6. **Donut halls (T6)**: one `InstancedMesh` of 8 using the GLB geometry with per-instance colour (tint the icing region by a vertex-colour mask if Tripo gives one; otherwise instanced procedural topping kit recoloured per theme over a neutral base: the base art is plain glaze so tint works well). Bowl dip stays in `groundHeight` (OSHI_BOWL), the GLB ring sits on the rim. LOD: toppings only on the 3 nearest halls.
7. **Budget**: house 3k + booth 3k + 8x3k donut = 30k tris for the set (instancing shares geometry but not triangle count); the outdoor ride scene target stays under 54k: drop distant donuts to a 1k LOD (decimate in the loader) beyond 60 u.
8. **Order of work** once the GLBs land: glb.ts loader + lab route `?glb=1` comparing procedural vs GLB (stills on iPhone portrait), then stair path lift, then growth decision, then donut instancing.

## 29. Exploration: My Hall as a DONUT (owner 2027-01-01; the mushroom house stays the current choice)
Jobs (est 8.6 each, face-free, enterable, with the donut DJ booth beside): venusDH1 standing donut (4), venusDH2 sideways donut (4), venusDH3 donut-related building beside the booth (4: shop, cream puff, cone tower, macaron), venusDH4 full scene for the best idea, venusDH5 interior concept. Run 1: DH1, DH2, DH3 (MAX_YEN 40); run 2: DH4, DH5 (MAX_YEN 30) once a favourite is named (DH4 currently draws the standing donut; re-roll it for the chosen variant).

## 30. GLB integration built (2027-01-01): what was decided and measured
- Files: `apps/web/public/venus/{house,booth,donut}.glb` (extracted from the Tripo run records; 0.74 / 1.0 / 0.91 MB, 2954 / 2960 / 2926 tris, one textured mesh each). Loader and donut instancing: `components/venus/glb.ts`; world swap in `world.ts`; `?glb=0` = procedural only, `?glbyaw=house:1.57,booth:...` = QA yaw override.
- Orientation measured on stills: all three need yaw -90 deg (front to +z). House scaled to 7.2 tall (stair side = +x, matches the chosen sheet), booth 3.2 tall, donut 10.8 tall (about 24 wide, hole about 5 in radius) sunk 1.9 into the bowl so the ring top stands about 2.5 above the lying eye.
- **Growth hybrid (decided)**: the procedural kit grows stages 0-3 (bud, cap, door, windows), the house GLB takes over from stage 4 (`GLB_FROM.house`), the booth GLB from stage 5 (`GLB_FROM.booth`); the GLBs already carry the annex mushrooms, flag, rail and cloud puffs, so no separate add-ons are drawn at stage 8 (extra procedural pieces can still be added later per stage).
- **Stair lift**: `houseLift` (bowl.ts) raises the rider's y smoothly by `HOUSE.stairRise` 1.4 over the last 2.6 u before the door spot (0.2,-10.0); walk waypoints (3.4,-8.6) and (2.0,-9.3). No rail collision is needed yet because the walk to the door is automated (the rider cannot walk freely in stand mode); a free walk would need a corridor limit.
- **Donut halls**: one InstancedMesh of 8 (`donutHalls`), icing tinted per genre in the shader (pale low-saturation pixels only), low quality tier keeps the old radio-shaped halls. Word banners float above each ring. Visitors lie on the pedestal inside the hole (`lieSpotOf`, oshi radius <= 2.2) instead of up the slope. The rider can still ride through the ring (no collision or entrance gap yet).
- Measured (mid tier, iPhone 390x844): 12-16 draws, 55-59k tris peak (the 54k target is slightly exceeded; ceiling 80k). The 8 donuts are about 23k tris, no LOD yet.
- Fixed while here: the painted sky had a streaked column at the azimuth north (per-vertex atan2 u tore the seam); u now comes from the sphere's own uv x6 (even mirrored tiles), and the painted sky fades to its zenith tone above 0.72 elevation.
- Open: donut LOD (1k) and entrance gap, tint quality check on all 8, a door sill marker on the GLB stair, interior art from Z4, `booth.glb` turntable overlays if needed.

## 31. SWEETS direction (owner 2027-01-01, venusDH3 chosen; reference `scripts/profileart/venus-refs/chosen-sweets.jpg`) - REVISED the same day
Clarification: My Hall is NOT the donut-shop house. The donut-shop house moves to the 推しホール set. The mushroom house stays as an alternative only.

### 31.1 My Hall composition
Chocolate-glaze donut booth (ring with turntables, arch mic, macaron speakers; the current `booth.glb` from venusT5 stays unless the owner wants the booth itself to be the donut: then a new Tripo from the D4 chocolate variant, 46.5 yen) beside ONE enterable sweet building on the north terrace (the HOUSE slot, door, interior spiral archive as §23), with a small sprout version at its right as the growth seed.
**My Hall building = ICE-CREAM CONE TOWER** (recommended and chosen): waffle-cone body with a spiral outer stair winding to the door (the same spiral idea as the inside archive shelf, so the outside stair can become the path), pink strawberry scoop roof with drips, cherry and wafer stick, a small striped awning over an arched door, a brass flag. Tall landmark, readable from the whole bowl. Alternative: cream-puff tower.
Jobs: venusS2H (4-view) then Tripo venusT7; venusS2G growth strip; venusS2I interior (waffle honeycomb walls, scoop dome).

### 31.2 The 8 oshi sweets (non-enterable small halls, door art only), each beside its small donut bowl (venusT6 retinted)
Hybrid with 4 Tripo bases, each used twice (tint plus topping variant): 
| genre | sweet | base | tint |
|---|---|---|---|
| fan 推し語り | donut-shop house, chocolate and cherry | donut shop (T8) | #e87d6f |
| sleep おやすみ | lavender lollipop / lavender donut shop variant | donut shop (T8) retinted | #b9a6dd |
| love 恋バナ | strawberry cream-puff tower | cream puff (T9) | #f08aa4 |
| late 深夜ラジオ | blueberry parfait (cream puff retinted indigo) | cream puff (T9) retinted | #7c86c8 |
| advice お悩み相談 | matcha macaron stack | macaron (T10, extra) | #8cc7a6 |
| scary 怖い話 | caramel cookie jar (macaron retinted caramel, purple drizzle) | macaron retinted | #a283c9 |
| chat 雑談 | honey crepe / pancake stack | crepe (T11, extra) | #f3b562 |
| study 勉強ラジオ | sky-blue teacup (crepe retinted) | crepe retinted | #6fb5d6 |
The sheets venusS2A (the 4 bases) and venusS2B (parfait, cookie jar, teacup, lollipop as the 4 secondary designs) show the intended look; in the hybrid the secondary four are tint and topping variants of their base (exact shape differences only if the cap allows more Tripos). Windows are small, round, spread apart (face-free).

### 31.3 Growth 0-8 of the hall building (cone tower)
sprout on a puff, cone tip, cone body, spiral stair begins, arched door with awning, round windows, pink scoop roof, drips and wafer stick, cherry and flag (sheet venusS2G). The oshi sweets do not grow; their bowl donut shows toppings per §27.

### 31.4 Perf
Hall tower 3k + booth 3k + 8 donuts instanced (about 23k) + 8 oshi buildings from 4 bases (about 24k): about 55k over the 54k target: LOD 1k for donuts and oshi buildings beyond 40 u.

### 31.5 Jobs and money
Images 8.6 each: S2H, S2G, S2I (cone tower), S2A, S2B (oshi overview), S2C (donut shop 4-view), S2D (cream puff 4-view), S2E, S2F (macaron, crepe 4-view, extras). Tripo 46.5: T7 cone tower (hall), T8 donut shop, T9 cream puff, T10 macaron, T11 crepe (extras).
Ledger 743.93; cap 1000 leaves 256. Fitting plan about 200: S2H, S2A, S2B, S2I, S2G, S2C, S2D (60.2) + T7, T8, T9 (139.5) = 199.7 (ledger about 943.6); macaron and crepe bases stay procedural in that plan. Full plan: 309.9 more, cap about 1090 to 1100. Not raised.

## 32. Floor: cotton-candy mokomoko (owner 2027-01-01: pinkish cotton-candy cloud, cream-pink base with lavender and peach accents)
- **Hybrid**: painted tile (G1 now; F2 later) + gentle lumps in the height function + instanced puff clusters.
- **Lumps** (`lumpAt`, bowl.ts, built): round cumulus domes, big lobe about 9 across and 0.5 high plus small one about 4 across and 0.16 high, added to the terrace relief and faded to 0 near every bowl rim (`terrace`) and by the house pad blend, so bowls and the house terrace are unchanged; the rider, camera and props use the same height function. Tops are tinted cotton-candy cream-pink in the vertex colours.
- **Puff clusters** (`puffField`, world.ts, built): one InstancedMesh of 3-sphere clumps (about 170 tris each): 24 on mid, 40 on high, none on low (texture only); on bowl rims, behind the house and scattered on the plain, cream / pink / lilac / peach tints; they grow in and out with camera distance (full at 70 u, gone at 115 u) and only the visible ones are drawn (packed at the front, `im.count`). The skyline puffs dropped from 96 to 22 (16 on low). Net about +4k tris on mid.
- **Measured (mid, iPhone portrait)**: 16-18 draws, 64-70k tris at the start view, mostly the donut halls (23k) and the GLB set; above the 54k target but under the 80k ceiling; the sweets set will need the LOD in §31.4.
- **Art to swap in**: venusF2 tileable texture replaces `ground.webp` (the script that tiles G1 does the same), venusF3 sprites replace the sphere clusters (billboard quads, 1 draw), venusF1 picks the look (pick one of 4 and tune the tint constants `C.cotton`, the puff tints).

## 33. The Venus Bati = the old cloud-bodied Bati (owner 2027-01-01), mount form `venuscloud`
- Model: `public/lab/planet-mini/venus-cloud.glb` (meshopt, 5k tris, its painted colours, sculpted face, belt with blue gem; no cream tint). Mount: `lib/rider/venusCloudMount.ts` (`createVenusCloudMount`, constants `VENUS_CLOUD`), tune `MOUNT_TUNE.venuscloud` (rider sits sunk into the cloud, legs together inside the puffs), registry ride key `venuscloud`, `board.ts` uses it instead of the trike plus puff deck.
- Facing: the model's face looks toward its +x; the body is turned by -90 degrees about y so the face, the rider and the direction of travel are all +z (tested, stills front/side/back confirm).
- Glasses: `GLASSES_TUNE.venuscloud` (ex 0.145, ey 0.57, er 0.04, scale 0.78) sits on the sculpted eyes.
- Robe patches seen in the comparison: they remain with the seated skin off, so they are not the mount; they look like block artefacts of the animal material's region-weight textures (avatar lane asset), seen on every rider at close zoom; not changed here.
- Open: a walking-companion pose tune (the Bati is the small trailing cloud on foot), pose lab for the seated rider (bowl tune stand-in), and the cotton-candy tint stays off by owner preference.

## 34. Sweets GLBs integrated (2027-01-01)
- Files `apps/web/public/venus/{cone,shop,puff,macaron,crepe}.glb` (each about 2.9-3.0k tris, yaw -90 deg puts the door on +z for all five), `components/venus/sweets.ts` (donut ring + sweets building per hall, near/far swap by camera distance: `NEAR_HALLS` high 4, mid 3, low 0), `tintedSet` in glb.ts (pale pixels take the genre tint). Config: `OSHI_BOWL` R 13 (the ring is 24 wide, the bowl rim lies just outside), `DONUT`, `OSHI_SWEETS`, `SWEETS_OUT` 18.5, `oshiPath` (ride.ts, tested).
- Cone tower as the HOUSE: door (0,-10.2), stand (0,-9.5), three steps (rise 0.5); scale 0.4 at stage 2 to 1.0 at stage 8 (`GLB_FROM.house` 2).
- Floor art: `ground.webp` = venusF2 tiled (edge difference 3.4 / 3.9), `puffs.webp` = venusF3 cut to alpha by `scripts/profileart/venus-puffs.mjs`.
- Jobs added: venusS2K (chocolate donut booth 4-view) and venusT12 (its Tripo).

## 35. Sphere ground (owner 2027-01-01: every planet's ground is a small sphere; strengthened the same day)
Venus has its OWN bend uniforms (Saturn and the meadow keep the shared `components/meadow/look` BEND): drop = K * max(0, |xz - focus| - R0)^2 with K 0.0045 and R0 18 (`VBEND`, `venusBendY`, `bendScene`, world.ts). The focus is the rider, pulled to the centre of the hall it is in or approaching (`bendFocus`, blended over 12 units), so a whole bowl sits in the flat core and stays as designed; the rider's own height is therefore never changed (its y is the ground height, the bend is a render transform), and the crowd is lifted by `venusBendY` on the CPU. For an eye 8 above the ground the horizon is about 46 units away: the halls (r 52) show their tops and the sweets buildings sink under the curve; the sky view shows the rounded limb. The outer ring is 70-520 with 16 rows, and the sky below the horizon fades to the plain horizon glow.

## 36. PANCAKE PLATFORMS, whipped-cream ground and the fresh palette (owner 2027-01-01)
- **Halls** are no longer bowls: `hallLift` (bowl.ts) gives My Hall three stacked discs (foot 31, tops 26 / 21 / 15 at 1.3 / 2.6 / 3.8, soft edges over 3.2 units) and four broad steps on the +z (arrival) side; the small halls one disc (foot 16.5, flat top to 12.5, lift 1.4) carrying the donut ring (sunk 2.4 below the top so the hole is the lying floor) and the sweets building beside it. Ride up, dismount at the foot, walk up, lie on the flat top (My Hall lying spot 7.5-11 from the centre between booth and house; small halls in the donut hole). The house (cone tower) and the booth stand on the top; `HOUSE_PAD_Y` is the top. Tests: platforms flat on top, monotone away from the steps, rim slope under 0.85 (steps 0.6, small halls 0.55).
- **Palette**: no orange sunset. Sky dome = the painted sky's luminance (cloud structure) coloured by a gradient (pale sky-blue overhead, lilac, pink-white at the horizon); fog pale lilac; lights neutral white; ground vertex colours whipped-cream white with lilac shadows and golden pancake edges; the painted ground tile is desaturated to structure only; puff sprites and the horizon cloud bank tinted cool. Final colours wait for the owner's pick from the sky sheet (venusR6).
- **Ground**: whipped-cream soft-serve swirl peaks (34 mid / 52 high) and 90 jellybeans (2 instanced draws) on top of the mokomoko lumps; the sphere bend stays. The painted whipped-cream tile (venusR4) and a Tripo peak module replace the stand-ins after the concept images.
- **Concept jobs**: venusR1 to venusR6 (world overview portrait, My Hall pancake stage wide and portrait, whipped-cream ground 4 looks, oshi mini-platform, 4 sky palettes).

## 37. Mint / lavender sky and the stacked-pancake look (owner picked venusR6 bottom-left, 2027-01-02)
- **Sky**: `public/venus/sky.webp` is the R6 bottom-left panel (mint / turquoise to soft lavender, white-pink and lilac clouds); mapping is linear in elevation from -20 degrees (5 px per degree both ways, u x2) so clouds are not stretched; the cloud sea of the painting sits at the horizon; the outer ring is removed (the bent ground sinks into the painted cloud sea). Fog lavender, hemisphere mint-white, ground shadows lilac, UI chips lilac / white.
- **Pancakes**: syrup drips (88 / 48 per edge) and cream beads on the three My Hall edges and the small halls' rims (`pancakeEdges`), golden slopes, pale treads and golden risers on the steps, a cream-pink path from the start, candy-striped posts with pink balls on the second terrace, stars, soft lilac contact shadows, sparkles, paper grain overlay (CSS multiply 9%), a lying pad of 8 plump cushions south of the booth, spotted mushrooms.
- **Budget (mid, iPhone)**: about 69k tris, 30 draws (over the 25-draw goal, under the 80k ceiling): near halls 2 (mid) / 3 (high), peaks 20 / 40, jellybeans 50 / 80.
- **Waiting for art**: venusF4 (new-palette puff sprites), venusF5 (whipped-cream tile), venusI1 (waffle wall texture) replace the orange puff atlas, `ground.webp` and the canvas waffle.

## 38. Steps, thicker pancake edges, art swapped in, interior, stronger sphere (2027-01-02)
- **Steps**: `hallLift` now has 8 real treads on the +z side (risers smoothed over 0.6), plus a small vertex-coloured mesh (`stairsMesh`, pale treads, rose risers, about 330 tris) sitting 0.04 above them; the layer edges are steeper (smoothstep 2.4) and golden; drips are rounded pentagons (120 / 56 per edge).
- **Art landed and swapped in**: F4 (new-palette puff sprites) -> `puffs.webp`, F5 (whipped-cream tile, tiled to 1024) -> `ground.webp` (the shader keeps its hue now), I1 (waffle) -> `waffle.webp` used on the interior walls.
- **Interior**: waffle CONE room (the wall widens toward a strawberry scoop dome with a cream drip ring and a cherry), painted waffle texture, camera from near the middle of the room. Still flat discs on the shelf.
- **Sphere**: K 0.008, flat core 33 (the whole My Hall platform), focus still pulled to the current hall: the high view shows the rounded limb and the small halls sinking under the curve.
- **Budget**: about 71k tris, 30 draws on mid (over the 25-draw goal, under the 80k ceiling); empty instanced sets no longer draw.

## 39. Draws and interior polish (2027-01-02)
Draw calls on mid are now 25 (was 30): the garden, the whipped-cream peaks and jellybeans, the posts with balls and garlands, and the pancake edges with the steps are each BAKED into one static vertex-coloured mesh (`bakeStatic`); tris about 72k (under the 80k ceiling). Interior: round shaded record cookies (lathe), finer waffle cells, a wider camera (fov 78) so a disc is about 40% of the screen width; spotted mushrooms. Still open against the goals X8 / D6: the fluffy cloud wall round the platform and the candy props (sweets stall, cupcakes, macaron speakers on stands) wait for the P1 / P2 art.

## STATE (handover, 2027-01-02, second round)

Everything below is pushed on `claude/solar-system-home-planets-ew766y`. Venus is still closed in the registry (`available: false`); it lives in the lab (`/lab/venus`, `lab.html` in the harness).

### What works
- **Measured** (`scripts/planetfeel`): animal 11.3 % riding, 5.9 s to the next hall, sky 40 %, pitch 19. Rebuilt animals (`?animalv3=1`) checked on the cloud and lying: wolf, sheep, dog, no tail or robe clips.
- **Mechanism as Jupiter (shared plaza layer):** hold = ride, let go = stop, keys and focus ring; halls are solid and nothing starts by riding close. Tap a cookie = dash there, the card opens (5 s taste, then the 3 s). Tap a door = My Hall: on foot through the tower's door; a favourite's: to the front of its steps, the view flies over the donut to the door, cream puff, room. Tap the rug or a donut's cloud bed = walk up, lie down, Showtime. No のる, no おき上がる, no labels.
- **Cookies:** 8 round My Hall at all times (`MY_COOKIES`), 8 round the favourite's hall the rider is at; a kept one leaves, the others stay in place. Friends ride round the halls in painted clouds with their own animal and carry one of their programmes: tap = the rider follows them and it opens.
- **Visit:** the guest's own fresh programmes float round the hall, their older ones stand in the tower (`useMyPlace` with `owner: false`, no owner tools), their growth stage.
- **Showtime:** painted pastel sky (`skyUp.webp`, recoloured from venusV2: the blue opening is lilac to cream), coming programmes bob as cookies, the playing one comes to the middle and turns; tap / swipe as shared.
- **Followers:** outside (hidden in Showtime) and in both rooms.
- **Look:** feel targets (`lib/planet/feel.ts`): bend 0.006 / flat core 22, camera back 20, up 10, fov 42, cruise 6; lower half of the start picture with swirls, macarons, cake, cupcake, lollipop and cloud cards; the code-built radio (Moon furniture) is gone; whiter cloud Bati; clear lane (`LANE`: what stands between camera and rider dissolves); pastel wipe colours (`PLANETS.venus.paint.wipe`).

### Open
Start picture against the goal picture (`scripts/profileart/venus-refs/owner-goal.jpg`), what still differs:
1. The cloud plain is a flat painted tile with cloud cards on it; in the goal it is heaped cotton clouds and swirls everywhere. More relief costs triangles (start 79.4k of 80k on mid with the rebuilt animals, which are about 5.7k heavier; at a hall 58k).
2. The goal is wide: both outer oshi halls and the side speakers are in frame. On a phone in portrait the ring's halls are outside the picture at the start (they must not be moved).
3. The platform's texture (image-to-3D, 1024 px) is softer than the painting when the rider is close, and its cream is greyer.
4. The sky is full of pink and lilac cloud banks; the goal has more open blue-lilac between them.
No paid picture is needed for these; the budget is the limit, not the art.

Other open points:
5. The donut at an oshi hall has no notch for its steps (needs a mesh edit); the visitor walks over the wall (`oshiWallLift`).
6. Shared Moon furniture at the entrance is not shown on Venus (the code-built radio did not fit); it needs painted models before it can come back.
7. Sounds of the scene are not made (only the shared UI sounds).
8. No e2e test of the scene itself; `e2e/plaza-kit.spec.ts` passes 4 of 4 with `PLAZA_PLANET=venus` in the harness.
9. Explore (step 5) is not started: `EDGE` in `config.ts` is where the plaza ends.
10. 42 draws on mid at the start with followers and crowd (the old goal was 25).

### File map
- Scene: `apps/web/components/venus/world.ts` (ground, sky, props, oshi signs, path stones, deco posts, cloud cards, cookies), `sweets.ts` (halls, buildings, stage sets), `glb.ts` (GLB loader + tint shaders), `VenusPlay.tsx` (ride, camera, taps, seats, doors, rocket), `cookieField.ts` (all record cookies, one draw), `crowdField.ts` (friends riding round, one draw), `VenusShow.tsx` (Showtime), `ui.tsx` (colours, the cookie), `VenusLab.tsx` (lab page, visit, rooms, followers), `VenusInteriorPainted.tsx` (My Hall inside), `VenusOshiRoom.tsx` (oshi room), `RadioPlayer.tsx`.
- Rules: `lib/venus/config.ts` (halls, genres, `OSHI_BOWL`, `SWEETS_OUT`), `bowl.ts` (ground height, `oshiWallLift`), `ride.ts` (ride, goals, going round halls), `cookies.ts` (places and seats of the cookies), `crowd.ts`, `fakeFeed.ts`, `venus.test.ts`.
- Assets: `public/venus/*` (glb, webp, masks); art jobs `scripts/profileart/venus-jobs.json`, results `design/concepts/moon/profile-art/venus-*`.
- Harness: `scripts/venusplay/` (`build.sh`, `entry.tsx`, `entry-glb.tsx`, `glb-views.mjs`, `stub-unread.tsx`).

### How to build the lab, shoot and film
- Worktree (sparse, never touch /home/user/obolo_order): currently `/tmp/claude-0/venuswt41`, branch `venus-work41`; /dev/shm is emptied by a restart, so commit and push often. Make a new one with `git worktree add`, then `git sparse-checkout init --no-cone; git sparse-checkout set '/apps/web/' '/apps/core/src/planets/' '/scripts/' '/packages/' '/design/spec/moon-core/' '/package.json'`. Never `git sparse-checkout disable`. Link node_modules from an existing checkout for vitest/tsc.
- Build: `WT=<worktree> bash scripts/venusplay/build.sh /tmp/claude-0/venus-out41` (esbuild, needs TOOLS dir with esbuild/three/react; default `/tmp/claude-0/a3d-tools`). Serve: `python3 -m http.server 8931 -d /tmp/claude-0/venus-out41 &` (kill by pid, never pkill). Open `lab.html?manual=1&animal=dog`. GLB lab: `ENTRY=entry-glb.tsx` build, then `glb-views.mjs`.
- Shoot / film: Playwright chromium at `/opt/pw-browsers/chromium-1243`, `playwright-core` from `/opt/node-tools`, flags `--use-angle=swiftshader --enable-unsafe-swiftshader`. `window.__venus` (step, state, stats, parts, go, tp, seat, door, stand, cam, stage; `state()` gives the screen points of cookies, doors, seats and riders), `window.__venusScene`, `window.__venusCamera`, `window.__venusShot(x,y,z,lx,ly,lz,fov)`, `window.__venusRocket`, `window.__venusOshiRoom`. Manual clock: `__venus.step(1/15)` per frame, screenshot each, `ffmpeg -f concat` with durations. URL flags: `?rocketarrive=1`, `?start=oshi-<genre>`, `?oshiroom=<genre>`, `?inside=1&own=40`, `?plaza=mio`, `?followers=1`.
- Paid art: the coordinator dispatches; I only prepare jobs and ids. Tipcheck: `bash scripts/tipcheck.sh <branch>` (run it in the background with a long timeout; it often hits the time limit).

- Kit check in Venus's words: `ENTRY=entry-kit.tsx WT=<wt> bash scripts/venusplay/build.sh <dir>`, make the script path absolute in its `lab.html` (`src=/lab.js`), `python3 scripts/venusplay/kit-serve.py <dir> <port>`, then Playwright on `e2e/plaza-kit.spec.ts` with `PLAZA_PLANET=venus` and that base URL.

### Traps met
- The builds seemed to lag one command behind when started in the same command as file edits: always check the bundle (`grep` a new string in `lab.js`) before trusting a still.
- three.js MeshBasic with `instanceColor` multiplies the whole mesh (this tinted steps and dough); the glaze shader cancels it at `color_fragment`.
- Textures arrive linear in the shader: test colours after `pow(c, 0.4545)`.
- esbuild cannot tell `UnreadMark.tsx` from `unreadMark.ts` (stubbed in the harness). Process env keys used by the kit are defined in `build.sh`.
- The fake feed used a 2023 timestamp, so nothing was "fresh"; it now uses `Date.now()` for live orbs.
- Halls are solid in `ride.ts`: only a goal (`goTo`, a tapped seat or door) takes the visitor off the cloud. `setTarget` turns a point inside a hall into free ground.
- The sky dome's vertex colours were multiplied over the painting (that was the strong blue and the purple band); it has none now.
- Commit trailers: `Co-Authored-By` + `Claude-Session` lines from the system attribution; no model IDs in commit subjects; `[skip ci]` only for docs/scripts/assets commits; fetch + merge before push; never delete the local branch before the push succeeded.
- Owner rules to keep: no emoji in UI, no "AI" word, no glow, no black outlines in art prompts; oshi halls come from `oshiRingAt`; inside does NOT follow Jupiter; outside follows the shared layer.
