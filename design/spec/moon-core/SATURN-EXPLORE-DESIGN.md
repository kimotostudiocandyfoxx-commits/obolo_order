# Saturn EXPLORE mode (record race courses in the sky): design

Status 2026-12-30. **P4 (the server part) is BUILT** (core, flag closed, no migration; details in SATURN-DESIGN.md "EXPLORE server"): `mode=explore` genre / host feeds, `explore/courses`, shapes, limits, seed voices. Differences from §5 as written: the shape (`shape` 0-2 + `seed`) IS served on every explore page (the owner asked the server to return it; the client may still derive it with the same hash32), the host route's error is `NOT_FRIEND` (403, new code), cursors carry `m` / `k`. The rest of this file is still design. **Design only (the other phases): no code, **Perf sample (390x844, dpr 2, swiftshader, course race with rider + Bluena + orbs): 21 draws / ~50k triangles (budget 36 / 60k).** Evidence: media in /dev/shm/satexp-media (kept until delivered). ¥0, no paid generation, no workflow dispatch, no release.** Written so building can start at once (P0 needs no owner answer). Builds on `SATURN-DESIGN.md` (D2/D4/D15, b6 "expedition", b8 camera, Q5 decided, Phase 2 section), `SATURN-GENRES.md` (8 genre ids), `PLANET-RECIPE-V2.md` (row 8 "Explore", step 12), `../sea-explore.md` + `../sky-explore.md` (the Jupiter / Mercury trips), `../planet-warp.md`. Paths: `W/` = `apps/web/`, `C/` = `apps/core/src/`.

Owner wish (summary): going outside My Saturn switches to an explore mode like Jupiter / Mercury. Here it is a trip to find NEW favourite (推し) records. The Bati trike sprouts wings from its sides and takes off. From Saturn's big sky the user sees MANY record race courses and picks one. In explore mode the records are not round discs: like Mario Kart courses, each record is stretched and bent into a long winding course that makes one lap.

Decisions carried over (do not re-ask): Mario-Kart style; pick an orb -> its voice plays at once; tap again during or within ~5 s after play = stored in Bluena; no stamps / reactions / ranking; no 24 h concept; 60 s clip cap; the text is always shown with the voice; 8 genres (たべもの food, ペット pet, ぐち vent, リタイア retire, 推し活 fan, ゲーム game, ひとりごと murmur, 声あそび voiceplay); public random genre records (one record per genre made from public voices; never ぐち from strangers); a friend's record is reached with a "このダチの レコードへ いく" button; the 88 h window; Saturn's "recent strangers" lane stays as it is (home only).

---

## 0. Summary of the key decisions

1. **Same shell, own scenes.** Reuse the Jupiter / Mercury explore *logic* (flow reducer, endless chunk field, rise / sink effects, wipes, map, home token, `exploreOn()` flag, place saving). Saturn gets its **own sky canvas and course scene** because the flier is a trike and the destination is a race course, not a plaza. No edit to `SkyCanvas.tsx` (Jupiter and Mercury must not change).
2. **Leaving = THREE permanent take-off ramps on the cliff edge** (owner 2026-12-30; replaces the single far-horizon ramp. Later optional idea, NOT now: ramps appearing with the brush effect). Originally: a take-off ramp (the "long course in the far distance" of image A, D4) plus a **とびたつ** button that drives there by itself. From a course, **そらへ** lifts off in place.
3. **Wings only in the sky** (and during take-off / landing). The trike body stays wingless. Wings are soft pink with a soft rose rim, no black outline, same family as the Jupiter Bati wings.
4. **Sky = the Jupiter free flight (turn-then-go) over an endless field of floating record courses**, plus tap-to-fly and a bottom row of genre chips so no genre is hard to reach.
5. **A course is a closed spline generated from a seed** (pure function, unit-tested), 3 lanes wide, curvature limited so the speed profile keeps the **yaw rate <= 0.38 rad/s**. The race code is a **parallel copy** of the home drive (`lib/saturnplay/course/*`); My Saturn is not touched.
6. **Record feel** = long groove texture with 3 lane bands and gaps, a raised vinyl rim, a **round genre label in the infield** (the stretched record's label), and a **tonearm start gate**.
7. **Server**: one new mode on the existing feed (`mode=explore`), one small course-list route, **no migration required** (an optional index is 0026 if a measured query needs it).
8. **Art**: at most 3 concept images (¥25.8 of the ≈¥107 left); everything else procedural (¥0). The unrun `saturnL` kit job is **not** run now.

---

## 1. Flow and states

### 1.1 State machine (pure reducer, extends the shape of `W/lib/sky/flow.ts`)

```
HOME (My Saturn, existing SaturnPlay)
  | drive up the take-off ramp, or tap とびたつ (auto-drives to the ramp)
  v
TAKEOFF  ~3.3 s cutscene on the nearest of the 3 cliff ramps: wings sprout -> speed up -> climb arc -> brush wipe
  v
SKY      free flight over the course field, wings out, courses below
  | tap 降りる over a course / tap a course (autopilot) / tap a genre chip (autopilot)
  v
DESCEND  autopilot glide + wings fold at the end ~1.6 s, wipe
  v
COURSE   race (own scene): start gate -> endless laps, no forced end
  | tap そらへ (lift off in place: wings sprout, climb, wipe)       | home token / back button
  v                                                                  v
SKY (at that course's place)                                   LAND_HOME (sky -> glide to the ramp, wings fold, wipe) -> HOME
```

- **Visit a friend** (button elsewhere in the app, `/saturn?visit=<userId>`): HOME -> TAKEOFF (short) -> wipe -> COURSE (the friend's course) directly, no sky stop. Leaving that course goes to SKY like any course.
- Events: `leaveHome`, `takeoffDone`, `land{to}`, `descendDone`, `leaveCourse`, `home`, `back`, `visit{host}`. Same safety rules as the Jupiter reducer: `back` from sky or course goes straight home; unknown events are ignored; **only one 3D scene lives at a time** (the previous canvas is disposed before the next mounts, because of the iOS WebGL context limit).
- **Place saving**: the Jupiter `Place` (mode, at, x, z, 30 min TTL, validated) generalised: `mode: 'sky' | 'course'`, `at` = course instance id; reload returns to the sky/course or home.
- **No fail state, no timer, no score**, calm end states as in b3: a dry course shows the pennant "いまは ぜんぶ きいたよ" and the user flies on.

### 1.2 The exact trigger for leaving My Saturn (DECIDED 2026-12-30)

My Saturn's edge is a **CLIFF** (radius `CLIFF.edge` = 112 u from My Record; the ground beyond falls away, a cream rail with brass posts runs along it, a sea of soft clouds lies below; nobody can fall). **Three permanent take-off ramps** jut out of the cliff on the far (north, -z) side: **centre, left, right** (at -38 / 0 / +38 degrees, `RAMPS` in `W/lib/saturnplay/explore/takeoff.ts`). Each is a record-road ramp (flat 14 u over the cliff edge, then a smooth rise of 3.6 u to the end at 40 u), with the tonearm-gate arch and pennants at its start, cream rims and brass posts: the same look family as the bridges (EX2 / EX3 concept images), visible from the sky and race views. They stand outside every record rim and plinth (test: >= rim + 6 u).

| Trigger | What happens | Notes |
|---|---|---|
| **とびたつ button** (visible when parked or roaming, above the はしる / いえ buttons) | the trike auto-drives (route round the rims, then straight in) to the pre-arch point of the **nearest ramp**, then TAKEOFF | `nearestRamp`; the home's route machinery (`routeAround`, `routeTag 'ramp'`) |
| **Driving into the cliff elsewhere** | the trike stops softly at `CLIFF.stop` (106 u); the button is usable there | `clampToCliff`; the way out is open only on a ramp mouth |
| **At the ramp** | the wings sprout on the flat, the trike speeds up the rise, leaves the end and climbs (3.3 s), the veil closes -> SKY | `takeoffAt` |
| **From a course: そらへ** | lift off in place (wings sprout, climb, veil) | as designed (4.8) |

The rim rule (hold outward at the world rim) is dropped: the cliff replaces it.

**Coordination with the Saturn scene agent (a9c2923afb6cad92b):** the explore pieces live in `takeoffAddon.ts` and only touch the home scene through the `explore` prop of `SaturnPlay` (5 guarded hook lines). The cliff is built from the ground (`dunes` vertices beyond 112 u are lowered; `mesas` / `cypress` instances beyond 90 u are hidden) so `world.ts` is not edited; if the scene agent moves the dunes / mesas / sand radius, tell this lane (the numbers are `CLIFF` and `RAMPS`).

### 1.3 Shared with Jupiter / Mercury vs Saturn-only

| Shared (reuse as is, or generalise a name) | Saturn-only (new) |
|---|---|
| `lib/sky/flow.ts` reducer pattern (rename island -> place), place saving | Saturn flow table above (`lib/saturnplay/explore/flow.ts`, wraps / copies the reducer with the TAKEOFF / DESCEND names) |
| `lib/sky/field.ts` endless chunk field (`CHUNK` 110, `MIN_SAME`, `MIN_GAP`, `HOME_CLEAR`, seeded, memoised) with a Saturn pool | `SaturnSky` canvas (the flier is the winged trike; Saturn palette; rings; no cloud banks) |
| `lib/sky/islands.ts` identity pool pattern -> `courseIdentities('saturn')` | `CourseScene` (race) + `lib/saturnplay/course/*` |
| `lib/sky/rise.ts` rise / sink of new / vanishing items with the brush strokes | Course generator, speed profile, ribbon mesh, label, tonearm gate |
| `SkyWipe` / `BrushWipe`, `SkyMap`, home token, `paperUi` HUD pieces, `skySound` | Winged trike (wings, unfold / flap), take-off ramp, `とびたつ` / `そらへ` buttons |
| `exploreOn()` in `lib/planet/current.ts` (`?explore=1` / `?explore=0`, config `world.explore`) | Feed mode `explore`, genre chips row, course LOD in the sky |
| Silver paint-dab trail (no glow), one HTMLAudioElement unlocked by the first touch (kept across scene changes) | |

Not shared on purpose: `SkyCanvas.tsx` (1k+ lines, built around the member lying on the winged Jupiter Bati via `createPlanetMini`). A trike flier would force Saturn branches into Jupiter's and Mercury's path. `SaturnSky` imports only the pure libs and the HUD parts.

Registry / flags: `lib/planet/registry.ts` saturn entry has `sky: null` (that field is the planet's place over the Moon, unrelated). Explore is gated by **a new cutover area `saturnExplore`** in `lib/core/newWorldAreas.ts` (default false, `followsMaster: false`, "needs `saturnScene` on"), the lab flag `?explore=1`, and `PLANETS.saturn.world.explore` (today false; set true behind the area). The recipe row 8 rule "Saturn/Venus/Pluto `explore:false`" is updated by P5.

---

## 2. The winged Bati (trike in flight)

- **Body stays wingless** everywhere in My Saturn and on courses (D5). Wings exist only in TAKEOFF, SKY, DESCEND, and the lift-off from a course.
- **Look**: a pair of soft-pink wings, the **same family as the Jupiter Bati wings** (`bati-jupiter-v5`, built in `createPlanetMini`): same petal-like butterfly silhouette and the **soft rose rim**, painted, **no black outline**, no glow. P2 first reads the Jupiter wing geometry / texture and copies the colours and rim treatment instead of re-inventing; only the attachment differs. They grow from the **two sides of the pink jelly body** just behind the handlebar column (hip height of the seat), mirrored, base hidden under a small soft pink "bud" so no seam shows.
- **Folded / unfolded animation** (single scalar `u` 0..1, pure function, tested):
  - `u = 0`: wings absent (scale 0, hidden: zero draw cost).
  - 0 -> 0.3: the jelly body bulges slightly on both sides (squash, 6 %), a bud appears.
  - 0.3 -> 1: the wings unroll from the bud (petal curl open), overshoot <= 8 %, settle at **35 degrees above horizontal**; total sprout **0.9 s** (fold-back 0.8 s on landing, reverse order).
  - Flapping (u = 1): amplitude +-14 degrees at 0.8 Hz while flying, slowing to a glide (+-4 degrees) when the user is not steering; amplitude scales with speed. **Reduced motion**: the wings fade in over 0.4 s, no flap (a fixed pose), no body squash.
- **Rider, mount, glasses**: the rider keeps the trike seat pose (`trikeMount.ts`, `TRIKE_TUNE`); the glasses are the shared `lib/rider/glasses.ts` rig on the head, unchanged. In flight the whole trike pitches <= 8 degrees (nose up on climb) and banks <= 10 degrees into turns (the `lean` group already exists for the race); the **camera never rolls** in the sky (horizon level). The record-disc wheels stay on, spin at 20 % rate, and tuck 6 degrees forward.
- **Bluena (follower, `followers: scene3d` for Saturn)**: in flight Bluena rides as a small floating companion at the rear-right quarter with a 0.4 s lag and a soft bob, with its own tiny flutter (no new wings; it keeps its current look). During TAKEOFF it lifts with the trike; on a course it returns to the ground follower. P2 checks the follower API (`lib/follower`) for a "flight" offset set; if there is no hook, the offset is a per-scene constant.
- Wings are **procedural geometry plus a painted canvas texture** (rose-rim gradient, soft inner pink), two meshes sharing one material: <= 2 draws, < 1.5k triangles, ¥0. A Tripo wing model is not needed.

---

## 3. The sky scene

### 3.1 What the user sees
Saturn's big sky: the same lavender-to-apricot gradient and giant soft rings of the `saturnM` backdrop idea, a low golden haze plane far below, and **floating record courses** drawn as small tilted ribbons (each one the real course geometry at low resolution, see 4.9), each with its pastel genre colour, its round label (with the genre icon) in the infield, and a soft word plate floating above it ("たべもの"). Plain genre word only, no counts, no order (SATURN-GENRES §1).

### 3.2 How many, layout
- The endless chunk field of `field.ts`, one course per chunk (probability ~0.85), chunk 110 u. Courses are drawn at **sky scale ~0.4** so a footprint stays <= 60 u (about 55 % of a chunk) and never overlaps (the field's `MIN_GAP` rule applies to the scaled footprint).
- **Live cap 9** courses in the frustum (about 6-9 appear at the Jupiter camera distance); further ones are not instantiated. Rise / sink by the shared brush effect as they enter / leave range.
- Pool identity = genre x variant. 7 public genres (ぐち excluded, 3.6) x 3 shape variants = 21 identities; `MIN_SAME` keeps two copies of one identity apart. A genre the user has as 推し gets pool weight x2 (so their favourite genres are seen more often, no marking of "popularity") and a tiny 推し mark on its word plate (the 推し icon the home already uses).
- Sleeping courses: if the server says a genre is not awake (3.5, too few eligible voices), its course is drawn desaturated with closed label and a soft "ねむってる" plate; it can be flown over but 降りる is hidden. Empty sky is never shown (the chunk simply picks another genre).

### 3.3 Selection UX (one hand, thumb)
- **Flight controls = Jupiter's** (turn-then-go, thumb low on the screen, fixed altitude, limited pitch): the owner already knows them, shared code, nothing new to learn.
- **降りる chip** appears (same chip) when the trike is within ~35 u of a course's start gate or over its ribbon. Tap = DESCEND.
- **Tap a course** (anywhere on it or its word plate): autopilot flight to it (cancel by touching the stick area), chip appears on arrival.
- **Genre chips row** (7 small icons with the word, a horizontal row above the thumb area, scrolls if needed, same chrome as the island map chips): tapping one flies to the **nearest instance of that genre** (the field is deterministic, so the client can search chunks outward). This guarantees every genre is reachable in under 10 s even on a first visit.
- Sky camera = the shared `skyCam` pose (looking down ~35-45 degrees, FOV ~40 portrait). No speed FOV push, no shake. Camera focus sits ahead of the flier, the flier low in the frame (thumb area free).
- HUD: home token (flies there by autopilot, lands on the ramp), map (shared `SkyMap` with genre-coloured dots), back button. Nothing else.

### 3.4 How each source appears
| Source | In the sky | On the course |
|---|---|---|
| **Genre records** (public random) | The 7 courses above (the decided "genre records, not people's records") | Orbs = public voices of that genre in the 88 h window, poster's icon inside each orb (as home) |
| **A friend's record** | **Not in the sky.** Reached by the "このダチの レコードへ いく" button (profile / friend list / chat), which starts TAKEOFF -> course directly (Q5). Each friend's course shape is unique and stable (seed = hash of their user id) | The friend's own voices (<= 88 h first, then their older posted works, no ranking), mutual ダチ only, `FRIENDS_ONLY` respected |
| **Friends' and oshi people's voices** | Inside genre courses: **at most 1 per row** of a mutual ダチ's voice of that genre when one exists, so the friend slot of home survives, under the same 88 h plaza rule | `source` badge is not shown to the user (the card shows icon, name, text, as home) |
| **Recent strangers lane** | Stays on **My Saturn only** (unchanged). On a genre course nearly every voice is a stranger's already, so no separate lane exists there | n/a |

### 3.5 Labels, scale, LOD, budgets
- **Word plates**: one small floating plate per course from a **single 8-word atlas** (one draw for all plates, billboards, the shared fan-text approach `lib/sky/fanText.ts`). Icons: procedural canvas glyphs for v1 (simple shapes in the genre pastel), ¥0.
- **LOD** per course: far (> ~90 u from the flier): flat ribbon, 24 samples, no walls, no orbs (~300 tris, 1 draw); near (<= 90 u): 64 samples + rim + label (~1.5k tris); nearest 2: add the tonearm gate and 3 sample orb dots (instanced, 1 draw). Course meshes are built once per identity (same shape reused by every instance) and shared geometry is not cloned.
- **Budget (sky, 390x844, dpr 1)**: <= 28 draws, <= 60k triangles (the Mercury sea trip measured 21-22 draws / 52-58k, so this has headroom): backdrop 2, haze 1, rings 1, courses <= 9 + 2 + 2, plates 1, flier 4-5 (trike, rider, wings 2, Bluena), dabs 1.
- One WebGL context; dpr 1; no post-processing.

### 3.6 Genre rules in the sky
- **ぐち has no public course** (rule: never ぐち from strangers; also the soft reading of SATURN-GENRES §4). A user's own ぐち lives on their friends' course for friends. The genre chips row therefore shows 7 chips.
- Genre course availability (`awake`) comes from the server (5.2), never a number.

---

## 4. Course geometry

### 4.1 A record becomes a course
A genre course is "a record unrolled": a closed ribbon of vinyl (3 groove lanes), a raised rim along both edges, the round label in the infield, a tonearm over the start gate. Think of the round My Record bent and stretched into a loop.

### 4.2 Constants (starting values; tuned on a real phone like the home)
`laneW 2.2` (3 lanes = 6.6), shoulder 0.6 each side, guard wall at +-4.1 from the centre line (low rim, 0.8 u high), `cruise 6.5 u/s` (PLAY), `maxYawRate 0.38 rad/s` (PLAY), lap length **L 260-420 u** (a lap ~45-70 s), rows every 33 u (`PLAY.rowGap`), spawn 36 u ahead, max 2 rows alive (as home).

### 4.3 The procedural generator (`lib/saturnplay/course/generate.ts`, pure, deterministic)
Input: `seed: uint32`, `variant` (archetype index). Output: `Course { seed, length, closed: true, pts[] (arc-length samples, 1 u apart): x, z, y, tangent heading, curvature kappa, bankRoll; start: s0; label: {cx, cz, r}; hash }`.

1. **Archetype** (from variant, with the seed adding jitter): `wobble-oval`, `kidney`, `one-hairpin`, `paperclip` (two hairpins with two straights), `clover` (3 soft lobes), `snake` (S-curve and return). Each defines the number of control points (8-12), harmonic mix for the radius, and a pinch pattern (alternating near / far control points) for hairpins.
2. **Control points** on a star-shaped ring: angle `phi_i` strictly increasing (+ small jitter < 40 % of the gap), radius `rho_i = R0 * (1 + noise_i)` with `R0` chosen so L lands in range. Star-shaped with `rho > 0` and monotonic `phi` makes a simple closed curve by construction (no self-crossing, no bridges needed).
3. **Closed centripetal Catmull-Rom** (the A7 plan, `CatmullRomCurve3`-style, in pure maths here so it tests without three.js), resampled by arc length to 1 u.
4. **Curvature repair**: compute `kappa(s)` by finite differences on the samples; if `max |kappa| > 1/Rmin` (`Rmin = 9 u`, so the inner lane radius stays >= 5.7 u) run up to 40 relaxation passes (Laplacian smoothing of positions only where over the limit, re-fit to the closed length). If still over, the attempt fails.
5. **Validation** (all must hold): closed within 1e-6; tangent continuous across the seam; `L` in 260-420; `max |kappa| <= 1/9`; **self-clearance**: any two samples more than 25 u apart in `s` are at least 12.5 u apart in space (2 x half-width 4.1 + gap 4.3), so walls never touch the next stretch and the chase camera never sees through a wall into another segment; at most one stretch of > 120 degrees of turning per 25 u, and at most 2 such hairpins per lap (hairpin limit); total absolute turning <= 3 x 2 pi per lap (no dizzy corkscrews); winding = +-1.
6. **Retry**: attempt k uses `seed + k * 0x9E3779B9`; amplitude x0.85 each attempt, up to 12; the last resort is a guaranteed-valid "rounded bean" built from two arcs and two straights with a seed-driven asymmetry. The function never throws and never returns an invalid course (tested over thousands of seeds).
7. **Direction**: clockwise or anticlockwise from `seed` bit 0 (curves are both left and right).
8. **Label placement**: pole-of-inaccessibility search on a coarse grid (cell 2 u) for the point farthest from the centre line; the label radius = `min(16, inscribed - 5)`; if the infield is too narrow (< 8) the label sits on the start line only.
9. **Elevation (optional, flag, off in P0-P4)**: `y(s) = a1 sin(2 pi s/L + p1) + a2 sin(4 pi s/L + p2)`, amplitude <= 3 u, slope <= 6 degrees; closed by construction. On in P5 only after the perf and comfort check. **Banking**: road roll `phi(s) = clamp(0.8 * kappa(s) * v^2 / 9.8, +-5 degrees)`, a visual cross-section tilt only (the lanes' height = `d * sin(phi)`).
10. **Speed profile** (precomputed per course): `sdot_max(s) = 0.32 / |kappa_smooth(s)|` (kappa smoothed over 8 u and looked ahead 8 u, so the trike slows before a bend); target `sdot = min(cruise_along, sdot_max)`. The vehicle speed on lane offset `d` is `sdot * (1 - kappa * d)` (inner lanes slower, outer faster, like the home's outer-lane rule). A hairpin of R 9 is taken at ~3.4 u/s on the centre line; a gentle bend keeps 6.5. **The curve takes 0.32 rad/s of the 0.38 cap; 0.06 is the reserve for lane changes.**
11. A **geometry hash** (rounded samples) is part of the output, so tests can pin a few seeds ("golden" shapes) and any generator change shows up as a deliberate diff.

### 4.4 Surface and mesh
- **Ribbon** extruded along the samples: 6 lateral cells (3 lanes + 2 shoulders + rim), longitudinal step 1 u at race LOD (about 400 x 6 x 2 = **4.8k tris**), UV `v = s / 8` (the groove tile repeats), `u` across. Built once per course in a worker-free pass (<= 6 ms on a phone); disposed on leaving.
- **Texture** (procedural canvas, ¥0, then possibly image-driven in P5): dusty-plum vinyl, fine lilac groove lines running **along** the direction of travel (as on a record), the three lanes as three dense groove bands separated by two slightly wider smooth "track gaps", a faint glossy sheen by a normal-ish gradient across the width (no glow). Groove streaming past the camera is the speed cue (b8: no FOV push).
- **Rim and guard**: a raised, bevelled vinyl lip on both edges (the record's rim, 0.8 u), honey-brass posts every 12 u with cream pennant strings (one instanced draw) - the same dressing as image G.
- **Label (infield)**: the round genre label disc (genre pastel, word, icon) at the pole of inaccessibility, with a small brass spindle in its middle. From the sky it reads as "a record whose label stayed in the middle while the groove was pulled out".
- **Start / finish gate = tonearm**: a slender brass tonearm arches over the road at `s = 0` (counterweight on the outside, headshell above the middle lane), the needle tip touching a small ring on the road. Each pass triggers a soft "tick" and the tonearm dips 2 degrees: this is the lap marker (no lap counter shown, no timing). Laps are endless.
- **Orbs**: reuse `orbField.ts` visuals (pearl orb on a brass stand, avatar icon inside); rows of 3 at `s`, lane `d = lane * laneW`, spawned dynamically by the same plan as home (`orbPlan` logic, `s`-based), air orbs for the jump as home.
- **Scenery** (kept >= 10 u from the wall): the dune / haze ground plane, a few instanced sandstone mesas and rings in the sky. Budget (course): **<= 40 draws, <= 70k triangles** (home cap is 45 / 80k; the course adds ribbon 4.8k + rim 3k + posts instanced 1k + gate 1k).

### 4.5 Mapping the home drive (circle) to a spline
`lib/saturnplay/course/drive.ts` is a parallel, pure copy of the `plate` branch of `drive.ts`; My Saturn's drive is not edited (no regression risk; the home keeps its tests). Mapping:

| Home (plate) | Course |
|---|---|
| `theta` (angle) | `s` (arc length, wraps mod L) |
| `r` radius, `rMid`, `laneW`, `laneRadius(p, lane)` | `d` lateral offset from the centre line, lane target `d = lane * laneW` (lane -1 outer .. +1 inner becomes -1 left / +1 right by the local side of the curve; default lane = the lane that is the OUTSIDE of the first bend, as the home's outer-lane default) |
| `polar(p, theta, r)` | `pos = C(s) + d * N(s)` (+ `y`, bank) |
| heading from velocity | `heading = tangentHeading(s) + atan2(d_dot, s_dot)` (as the home gets it from the velocity vector) |
| `cruiseAt(r) = min(cruise, maxYawRate * r)` | `cruiseAlong(s, d)` from the speed profile (4.3-10) |
| critically damped spring on `r` (`laneOmega` 13) | the same spring on `d`, walls clamp `d` to +-3.5 (the shoulders), no leaving over the rim |
| `laneCur = (rMid - r)/laneW` | `laneCur = d / laneW` |
| `leave` / `leaving` / rim hysteresis | **removed**; leaving = the そらへ button (lift-off in place) |
| `exitClear` / bridge zone rules | not needed (no bridges in the course, no forbidden arc), except "no jump within 6 u after the gate" |
| `jump` arc in theta | the same fixed auto-landing arc, measured in `s` |
| `PLAY.hold` coast, `paused` idle, `reduced` | unchanged |
| `yawRate`, `laneVel` outputs for the camera | unchanged |

**Yaw rate**: the heading rate is `kappa * sdot` (curve) plus the lane-change term. The curve part is capped at 0.32 by the speed profile in every lane (the cap is on `sdot`, so inner lanes obey it too); the lane-change part uses the same lane ease as the home. The P1 test measures the **camera's** low-passed yaw rate over whole laps with lane changes in the worst bends and requires <= 0.38 rad/s; the trike body may show a brief lane-change yaw as at home.

### 4.6 Camera director adaptation (`lib/saturnplay/course/cameraDirector.ts`, pure)
Same b8 rig minus the sky <-> chase scalar (the course is always the chase view; the entry from the sky is the wipe, not a dive). Changes from the home camera:
- Chase offsets as home (height 3.0, behind 6.4, ahead 9.5, FOV 62, lane follow 60 %), but **behind** is measured **along the spline** (the point at `s - behind`) and the **look-at is the point at `s + ahead` on the spline** (not along the tangent), so the camera looks into the bend instead of off the road.
- The home's constant "outward" offset (1.6 u away from the record centre) becomes **"outside of the current bend"**: `sign(-kappa_smooth) * 1.6`, low-passed over 0.6 s, 0 on straights. The curve reads gently and the inside wall never sits between camera and trike.
- Heading follows the trike with the same lag (0.55 s): a 0.38 rad/s turn leaves ~12 degrees of lag, fine. Bank <= 3 degrees, low-passed 0.5 s; **no shake, no head-bob, no radial blur, no auto-zoom, horizon level**.
- **Clipping guard**: the camera height 3.0 clears the 0.8 u walls; the clearance rule of 4.3-5 keeps other stretches of the course >= 12.5 u away, so the camera (<= 6.4 u behind) never ends up beyond another wall; P1 tests the minimum distance from camera to any geometry other than its own stretch over 200 seeds x 1 lap x all three lanes. Scenery stays >= 10 u from the road.
- Reduced motion as home (0.6 s veil, fixed pose, no bank, slower lane ease).

### 4.7 Presentation and rules reused unchanged
Voice presentation (`voiceFlow.ts`): the poster's round face + the voice's TEXT + genre chip above the bike (never on the lane), plays at once on pick, tap on the card within play or ~5 s after = Bluena (`collectWindow 5`), swipe = skip (not collected), 60 s cap, one voice at a time, no forced end, endless laps, calm "ぜんぶ きいたよ" pennant when dry. Lane change (tap left / right third of the lower half, or swipe), up-swipe jump, hold = coast, outer lane default: all as home. The row order rotates the slot plan (no ranking). Nothing is collected without the second tap.

### 4.8 Leaving a course
**そらへ** (bottom, thumb) = LIFT-OFF in place: the trike keeps its speed, wings sprout (0.9 s) as it rises along an arc over the wall, the camera pulls up into the sky pose, wipe to SKY at that course's place. The home token and the back button also leave (home token = SKY then LAND_HOME). No waiting for the start gate.

### 4.9 Sky miniature = the same geometry
The sky draws the course from the **same generator output** at the LOD of 3.5 (coarser sampling), so the course you pick is the course you get; label and gate placement come from the same data.

### 4.10 The plaza and the genre hall (owner 2026-12-30; BUILT)

The INSIDE of every course is a plaza (hiroba) with ONE small building at its middle where that course's works accumulate (the same idea as Jupiter's tree / Mercury's centre piece): the **genre hall** of a genre course, the **friend's own hall** of a host course.

- **Generator** (`W/lib/saturnplay/course/generate.ts`): `COURSE.minInfield = 13` (the pole of inaccessibility is at least 13 u from the centre line, so the plaza radius `r = min(22, inscribed - 5) >= 8` and the plaza edge is >= 5 u from the line); `validateCourse` rejects a smaller infield (reason `infield`), a retry or the stadium fallback follows. Every course now carries `plaza { cx, cz, r, accessS, side, dist }`: the **access** is the sample nearest to the plaza middle, `side` = the side of travel that faces it (the inner lane). Tests over 2000 seeds (infield, clearance >= 5 u, access = nearest sample, validator rejects a small infield). Golden shapes did not change (the new rule never bit the pinned seeds); the measured minimum infield over 400 seeds was 20 u, so the rule is a guard, not a filter.
- **Layout** (`explore/hall.ts`, `HALL`): the hall stands on a plinth of radius 3.6 at the middle; the genre name plate (canvas) is inlaid between hall and ring (`plateR` 4.9); the **parking ring** (a brass ring, `parkR` 6.6 from the middle) is where the trike stops, facing the hall; the plaza floor is the Tier A label medallion; a cream curb ring runs round the plaza with an opening toward the access.
- **Growth** (`hallStage(works)`): thresholds **1-3-6-11-20-33-55-88** -> stage 1..8; stage 0 (no works, or the course sleeps) = the foundation plinth only. Additive pieces in this order: cottage with honey dome, door + windows + flag, balcony + small flower horn, left annex, right annex, turntable roof with tonearm, four lamp posts, brass spire with pennants. Tier A palette (cream / honey / brass / pink), no glow, no black outline; 2 draws (body, brass), about 4k triangles at stage 8. The count is never shown: only the building's size tells. `CourseAwake.stage?` (0..8) is the server's coarse size class (never a count); the fake feed serves one per genre and `FAKE_HOST_STAGE`.
- **Access** (`course/plazaDrive.ts`, pure, tested): the race and the plaza coexist because the race drive is untouched. The **ひろば** button (bottom, beside そらへ) puts the trike on the inner lane; just before the access (5 u) it leaves the line on a cubic Bezier (continuous heading, yaw <= 2.6 rad/s) through the **opening in the inner rim** (6.8 u long; rim, posts, pennants and rail are left out there) and a short road strip to the parking ring, slows to a stop and parks facing the hall. The camera blends from the spline pose to a plaza pose (behind the trike, looking at the hall) over ~0.5 s; the course camera, clearance and yaw tests are unchanged. **レースへ** reverses the same curve (heading = the tangent), ends on the road facing the travel direction and the race resumes (eased entry). そらへ works from the plaza too.
- **Works at the hall:** tap the hall while parked = the next up to 5 voices of the feed stand round it as orbs (no menu); tap an orb = it plays at once, a second tap stores it in Bluena (the same card as the race); an empty feed shows the calm "いまは ぜんぶ きいたよ". Race orb rows pause while in the plaza.
- **Sky miniature** (`skyWorld.ts`): the course miniature (one merged mesh, still one draw per course) carries a silhouette of the hall at its middle that grows with the stage (plate -> cream body -> pink annexes from stage 4 -> brass spire at 8); a sleeping course shows the plate only.
- **Budgets measured:** course race with plaza and a stage-8 hall: **24 draws / 58k triangles** (limit 36 / 60k; the hall is 2 draws); the sky stays inside 28 / 60k.


### 4.11 Quality review of the course and sky scenes + the image pass (2027-01-01; findings only, art NOT changed until the owner picks)

Owner: the race courses look low quality from the sky. Design is decided with images first: jobs **saturnXC1** (4 looks of one course rising from the cloud sea), **saturnXC2** (4 more shapes with the hall plaza: paperclip / kidney / stadium / clover), **saturnXC3** (3-frame rise-up strip) and **saturnXC4** (the iPhone sky-flight view) in `scripts/profileart/saturn-jobs.json` (8.6 yen each, 34.4 yen for the four; not run). The rise-up language to reuse is the Jupiter / Mercury island one (`lib/sky/rise.ts`): a new item RISES from below the cloud layer / sea with cream dry-brush strokes leading it (RISE_LEAD 0.13), overshoots a little and settles (1.15 s), a leaving one sinks (0.75 s); reduced motion = a short plain grow.

Findings, most valuable first (each is cheap unless marked):
1. **Sky miniature road is a flat tint** (`skyWorld.ts`): no groove, lane bands or cream dashes, so it reads as a paper strip. Fix: map the course road texture (lane bands, dashes) onto the miniature ribbon with the rim on a cream patch of the same texture (still 1 draw per course).
2. **The course floats on nothing**: no base under it and no shadow on the clouds. Fix: a rounded candy-island slab under the ribbon (striped pastel sides, merged into the same mesh) + a soft shadow blob on the cloud sea (1 instanced draw for all).
3. **Appearance is a plain scale-in** (`rangeScale`): replace with the island rise (rise from under the clouds with overshoot, cloud puffs curling round the base, the brush strokes) per XC3.
4. **Infield reads empty from above**: only a small silhouette. Fix: plaza paving disc in the genre tint with the curb ring, the hall silhouette a little bigger, 3-4 instanced candy trees / flowers / hills round the course (one instanced draw, Tier A trees atlas).
5. **No posts or pennants in the sky view**: add every 3rd post with a brass ball and a short pennant string (merged; 20-30 posts per course).
6. **Cloud sea** is a flat pink plane with cream blobs: add a painted cloud layer (two layered alpha planes scrolling slowly, lilac belly shading), soft banks toward the horizon, darker cloud shadow under courses.
7. **Distance**: courses pop in at the range edge and fog is short; fade by sinking into the clouds (rise in reverse) and raise the haze toward apricot.
8. **Edges**: the 96-sample miniature shows polygon kinks on bends (128 samples for the nearest 2) and the rim is a hard extrusion: give the rim a rounded profile.
9. **Race scene**: the road texture is a canvas (grooves read as streaks): use the Tier A vinyl groove + sheen; rim needs a bevel and a honey pipe rail; the ground outside the wall is bare sand: candy hills / trees / flowers (instanced) and an island edge with a soft cast shadow; the plaza floor is a stretched medallion: cream paving tile pattern with planters and a bench; distance haze toward apricot.
10. **Hall**: primitive cylinders; replace by the Tripo candy-rock hall (saturnVQmesa3vD -> T11, growth kit) when approved; keep the stage pieces as the growth overlays.
Budget note: 1, 2, 5 are inside one merged mesh per course (no extra draws); 2's shadows and 4's props are 2 instanced draws for the whole sky (sky is 24 draws / 47k triangles now, limit 28 / 60k).

**BUILT after the owner's pick of the XC2 sheet (2027-01-01):** an ELEVATED vinyl ribbon on a stone viaduct over the cloud sea. `course/style.ts` (pure, tested: `ROAD_TINT` per genre, `TREE_OF` / `TREE_TINT`, `STONE`, `archPlan`, `treePlan`), `deckWorld.ts` (stone wall down both edges to the sea with round arch openings every 16-19 u; the low tier keeps the wall, drops the openings), `cloudWorld.ts` (cloud clusters, pastel egg hills, trees), `ribbonGeo.ts` (shared strip helpers).
- **Race scene** (`courseWorld.ts`): pastel road in the genre's tint with cream dashes and edges, cream rim + brass posts + pennant garland, checkered start under the gate post with a gramophone horn, paved plaza with a petal pattern + genre trees (pink blossom / evergreen / autumn / lilac / ...) + the growing hall, the cloud sea (16 u below the road) with clouds, candy rocks and egg hills around. 28 draws / 57k triangles.
- **Sky miniature** (`skyWorld.ts`): the same look at low sample count (52), posts, paving with a petal ring, trees, hall silhouette; clouds curl round each base; candy rocks and egg hills stand in the clouds (2 instanced draws); **rise / sink** with the Jupiter / Mercury island language (`lib/sky/rise.ts`: rise with overshoot 1.15 s, sink 0.75 s, reduced motion = plain grow). 28 draws / 56k triangles (cap 9 courses live).
- Tiers: low = fewer clouds / props / trees, wall without openings. Still procedural (no new paid art); the XC2 / XC1 pictures can become texture sources later (saturn-tile.mjs) if the owner wants paintings instead of flat colours.


---

## 5. Data and server

### 5.1 Feed modes (extend `C/saturn/routes.ts`, `feed.ts`)
`GET /v1/planets/saturn/orbs` today: `mode=home` only (anything else = 400). Extend the enum:

| Query | Meaning |
|---|---|
| `mode=home` | unchanged |
| `mode=explore&genre=<id>&course=<instanceId>&cursor=&rows=` | a **genre course**: public voices of that genre. `genre` is one of the 7 public ids (`vent` -> 400). `course` (<= 64 chars) only seeds the shuffle so two instances differ and one instance is stable for 3 h |
| `mode=explore&host=<userId>&cursor=&rows=` | a **friend's course**: mutual ダチ only (else 403 `NOT_FRIEND`), the host's voices, <= 88 h first then older posted voices; `genre` and `host` are mutually exclusive (400) |

Response: the same `OrbFeedDto` (`{ rows:[{ rowId, orbs:[OrbDto x1-3] }], cursor }`), `OrbDto.source` extended with `'genre' | 'host'` (type in `packages/core-types/src/saturn.ts`, mirrored in `W/lib/saturnplay/types.ts`). Rows 1-6, cursor opaque (a new `mode` field in the cursor, so a cursor cannot be replayed across modes), no repeats within a session (existing `ex` list), per-author round-robin (max 1 orb per author per 3 rows), the three recency bands, seeded shuffle `seed = viewer + course + 3 h bucket + cursor`, **no popularity / count signal anywhere**. Audio fetching on pick, `seen` / `picked` / `collect` routes **unchanged** (they key on `workId`).

### 5.2 The course list
`GET /v1/planets/saturn/explore/courses` -> `{ genres: [{ genre: 'food' | ..., awake: boolean }] }` (7 entries, fixed order = genre order, never sorted by anything). `awake` = at least 9 eligible voices exist for this viewer right now (3 rows). **No counts are returned.** Cache 300 s per viewer (in-memory TTL; a stale value only affects the colour of a course). Friend courses are not listed (button route only); the friend route's availability is the existing friend list. Shape seeds are **not served**: genre course seed = `hash32(genre + ':' + variant)` and the friend's = `hash32(hostUserId)` computed identically in client and tests (so P0 has no server dependency).

### 5.3 How the public genre pool is assembled (`loadExplorePool`, next to `loadCandidates`)
Eligible = `works.kind='voice'`, `genre = X`, posted <= 88 h (`FLY_MS`), not taken back, `check_state` clean, **no open report** (a reported voice stays held until an admin review, same as home), audio ready, not blocked in either direction, **not the viewer's own**, not in the viewer's `saturn_seen` (88 h + 12 h TTL), and the author's plaza open to strangers (`mayEnter('guest', effectiveFriendsOnly(owner, now))`). That last check already encodes both **ダチのみ authors** and **under-15 authors** (`friendsOnly` is forced on for under-15s), so they never reach a public course; P4 adds an explicit test for both so a later change to `relation.ts` cannot silently open them. **ぐち is never served in a stranger pool** (`STRANGER_HIDDEN_GENRES`; the explore route refuses `genre=vent` and the host route only works for mutual ダチ). Friends' voices of that genre are added with at most 1 per row (the friend slot). Per recency band read as at home, then the existing round-robin / cursor machinery.
Public pool size is small early on; the `awake` flag and the calm end state cover it. Seeding launch content (our synthetic voices) is an owner question (Q3 below).

### 5.4 Rate limits and cost
Same `pre` handler as the home feed. Add a per-viewer cap of 60 requests / minute for `mode=explore` (rows <= 6 per page, so ~6 pages per course session) and 12 / minute for the course list. One page = one indexed query per band (<= 3) + the viewer's seen set (already read at home).

### 5.5 Migrations
**None required.** Highest existing core migration is `0025_member_oshi.sql`; the next free number is **0026**. Reserved only if EXPLAIN on a realistic dataset shows a seq scan: `0026_saturn_explore_idx.sql` = `CREATE INDEX IF NOT EXISTS works_voice_genre_posted_idx ON works (genre, posted_at DESC) WHERE kind = 'voice'` (check first whether `0023_works_genre.sql` already created an equivalent). (`apps/api/drizzle` has its own series, 0060+, and is not involved.)

### 5.6 Privacy checklist (all tested in P4)
Never ぐち from strangers; never ダチのみ / under-15 authors in a public genre course; blocked and closed / reported hidden; own voices excluded; the friend route only for mutual ダチ; no author counts or "who collected" information; the course list returns booleans only. Known, accepted (as home): `mediaUrl` of listed orbs is a public storage URL inside the 88 h; the signed short-lived audio route stays on the backlog. Explore lists more strangers' items than home, so reconsider the signed route before real opening (P5 risk list).

### 5.7 Web side and the fake feed
- `SaturnSource` gets `exploreRows(args: { genre?: GenreId; host?: string; course: string; cursor: string | null; rows: number })` and `exploreCourses(): Promise<{ genre: GenreId; awake: boolean }[]>`; `coreSource.ts` maps them to 5.1 / 5.2.
- `fakeFeed.ts`: deterministic by `(genre, course, page)`: 7 genres, two of them "sleeping" (to test the state), the fake friend `fake-friend-1` with a host course (mutual), the fake authors / animals / texts already present; voices as short tone WAVs. Same page number always gives the same rows (the existing rule).
- Lab pages: `/lab/saturn?explore=1` (flow), `&course=<genre>-<variant>` (jump straight to a course), `&sky=1` (sky), `&seed=<n>` (any seed in the generator preview), `&elev=1`, `&calm=1`.

---

## 6. Art needs and budget

Saturn art cap ¥500, spent ≈¥393, **≈¥107 left**; ~¥8.6 per concept image. The `saturnL` job (`scripts/profileart/saturn-jobs.json`: "course kit sheet: ramp, hairpin, bridge, loop, orb lanes") exists, **unrun**, and is **not needed for v1**: the course is procedural and has no bridges / loops. Keep it for the later "bridges and loops" extension; if the owner wants that look soon, it replaces image 3 below.

**Proposed: at most 3 concept images, ¥25.8 total (≈¥81 stays unspent), all `approved:false` until the coordinator flips them, one per run:**
1. **Sky overview** (`saturnX1`): portrait, the winged trike seen from behind low in the frame; below and ahead 6-8 floating course records (kidney, paperclip, three-lobed) each with a round pastel label in the middle and a soft genre word plate; Saturn's rings and a lavender-to-apricot sky. Refs: `refA`, `refG`, the `saturnM` sky. Decides: sky mood, course scale, label look.
2. **Winged Bati take-off** (`saturnX2`): the trike on the ramp with the tonearm-gate arch, wings half-unfolded (soft pink, rose rim, no black outline), rider with glasses, Bluena beside it. Refs: the trike sheet (H-series), a Jupiter Bati wing reference. Decides: wing silhouette and the sprout moment.
3. **Course close-up** (`saturnX3`): low chase view of a winding course: vinyl groove lanes, track gaps, rim and brass posts with pennants, orb rows of three, the tonearm gate and the round label in the infield. Refs: `refG`, `refB`/`refN` gameplay images. Decides: groove texture, rim, gate (replaces the hand-made guess).

**Procedural / ¥0**: course ribbon, groove and label textures (canvas), genre icons (canvas glyphs, v1), wings (geometry + painted canvas), tonearm gate, posts and pennants, word-plate atlas, take-off ramp, sky gradient (a coarse stand-in until the `saturnM` backdrop is run, or the existing sky assets), all sounds already in `skySound`. **No Tripo jobs**; no workflow dispatch is done by this document.

---

## 7. Build plan

All phases land behind `saturnExplore` (new cutover area, default off) and `?explore=1`; My Saturn stays pixel-identical when the flag is off (before / after capture per phase).

| Phase | Deliverable | Tests | Effort | Depends on |
|---|---|---|---|---|
| **P0** Geometry generator | `lib/saturnplay/course/generate.ts` (+ `speed.ts`, `frame.ts`: position / tangent / normal at `(s, d)`, `labelSpot`), seed hashing (genre + variant, host id), 6 archetypes, retry + fallback, golden seeds | Property tests over >= 2000 seeds: closed, seam continuity, length range, `kappa` limit, self-clearance, hairpin limit, total turning, winding, label fits, determinism / hash, **speed profile keeps curve yaw <= 0.32 in all 3 lanes**, never throws | 1-1.5 days | nothing (start now) |
| **P1** Course race in the lab, fake feed | `course/drive.ts`, `course/cameraDirector.ts`, `course/orbPlan.ts` (s-based plan), `components/saturn/CourseScene.tsx` + `courseWorld.ts` (ribbon, rim, posts, label, tonearm gate, orbs), voice card / collect reuse, lab `/lab/saturn?explore=1&course=...`, `?seed=` preview, fake `exploreRows` | Drive: lap time, lane clamp, no leaving, jump arc, orb spacing, camera yaw <= 0.38 over laps with lane changes, camera-to-geometry clearance over 200 seeds, reduced-motion path; perf sample (draws, tris) at 390x844 | 3 days | P0 |
| **P2** Wings and take-off transition | Wing model (procedural), `u` fold/flap pure functions, `trike.ts` wing group, flight pose, Bluena flight offset, take-off ramp + `とびたつ` (`driveToRamp`), TAKEOFF cutscene and its reverse (landing), `そらへ` lift-off, reduced-motion path | Pure: fold curve, flap, pitch / bank caps; flow reducer; ramp route test (never cuts a record rim); visual frames (phone + iPad) | 2 days | P1 not needed; parallel with P1 |
| **P3** Sky selection scene | `SaturnSky` canvas, field pool (genre x variant), course LOD meshes from the P0 generator, word-plate atlas, genre chips, 降りる / tap / chip autopilot, rise / sink, map, home token, DESCEND + wipes, Saturn flow reducer + place saving | Flow tests, field / pool tests (no ぐち, MIN_SAME, live cap 9), nearest-genre search, budget capture <= 28 draws / 60k tris, frames | 3-4 days | P0, P2 |
| **P4** Server feed + real data | `mode=explore` (genre / host), `loadExplorePool`, course list route, cursor mode field, rate caps, `coreSource` mapping, core-types updates, optional 0026 index | Core tests in the pattern of `saturn.test.ts`: no ぐち for strangers, `vent` -> 400, ダチのみ and under-15 authors never public, blocked / reported hidden, own excluded, `seen` excluded, no repeats across pages, host route mutual only (403 otherwise), cursor cannot cross modes, `awake` boolean only, rate limit | 2 days | none (parallel with P1-P3) |
| **P5** Integration + perf pass | Flow wiring in `SaturnView` behind `saturnExplore`, registry / area / recipe row 8 update, friend button entry (`?visit=`), real-device tuning (offsets, comfort), elevation flag decision, scene-switch memory / context disposal, audio element continuity, e2e (`saturn-play.spec`: take off, pick a course, race, pick an orb, collect, lift off, land home), `planet-check --planet saturn` | e2e + perf on a real iPad (not done for any planet yet) | 2-3 days | P1-P4 |

Total about 13-16 working days; with P0 / P2 / P4 in parallel the critical path is P0 -> P1 -> P3 -> P5 (~9-11 days). P0 can start immediately.

### Risks
- **Yaw rate on tight curves**: mitigated by generator limits (Rmin 9, hairpin count) plus the speed profile with look-ahead; the risk is that a 3.4 u/s hairpin feels like braking. Tune `Rmin` / look-ahead on a phone; hairpins are rare by design.
- **Camera clipping**: chase camera near walls or other stretches. Mitigated by the 12.5 u clearance rule, outside-of-bend offset, spline-based look-at; tested by sampling.
- **Mobile perf**: ribbon + rim + posts + orbs + trike + Bluena inside 40 draws / 70k tris; the sky with 9 courses inside 28 / 60k; one WebGL context at a time (dispose before mount). Measure on a real iPad.
- **Motion comfort**: sky flight and wing flap. Fixed altitude, limited pitch, level camera, no speed FOV push, body bank only, reduced-motion path for every transition (wings fade, veil cut).
- **Scene hand-offs**: three scenes (home, sky, course) with audio, follower and flow state; mitigated by the pure reducer with tests, one audio element kept alive, place saving.
- **Early empty pools**: few public voices per genre in the first weeks -> sleeping courses. Mitigated by `awake`, a calm end state, and the seed-content question.
- **Course sameness**: 6 archetypes x seeds can still feel alike; the 3 variants per genre and unique friend shapes help; more archetypes are cheap to add.
- **Signed audio route not built**: see 5.6.

---

## 8. Open questions for the owner (recommended answers)

1. **Take-off place.** Is a take-off ramp on the far horizon of My Saturn (plus a とびたつ button) the right "outside"? *Recommended: yes. The ramp is the long far course of image A; the button drives there by itself.*
2. **Sky flight style.** Free flight like Jupiter (turn-then-go) plus tap-to-fly and genre chips, or a simpler slow rail where you only swipe left / right to choose? *Recommended: free flight like Jupiter (you already know it, shared code) with the chips so any genre is one tap away.*
3. **Few voices at the start.** Public genre courses may be nearly empty in the first weeks. Should we seed each genre course with our own sample voices (clearly ours, same 60 s rule) until real ones come, or let courses "sleep" when empty? *Recommended: let them sleep (honest, no fake people); seed only if the first test group finds the sky empty.*
4. **ぐち.** Keep ぐち out of the sky completely (it exists only on a friend's course for friends)? *Recommended: yes, 7 public genres in the sky.*
5. **Course shape.** Each genre has 3 fixed shapes (you learn "my favourite course"), voices change; or should shapes change every day? *Recommended: fixed 3 shapes per genre; each friend's course has its own fixed shape.*
6. **Art money.** Approve up to 3 concept images (about ¥26 of the ≈¥107 left): sky overview, winged take-off, course close-up? The bridges / loops kit (`saturnL`) waits until later. *Recommended: yes to the 3; do not run `saturnL` now.*

### 4.11a Check -> fix -> re-check rounds (XC2 look, iPhone 390x844 dsf3, tier=mid; stills in /tmp/claude-0/satm13/r0..r3)

- **Round 1 (vs XC2 painting):** cloud sea read as a flat pink desert (painting: billowing cream/lilac clouds); race pennants muddy tan/grey; road groove streaks too strong; stone read tan. Fix: painted seamless cloud-billow texture on the sea planes (`seaTexture`, sky repeat 20 = 120 u so the 120-u snap never pops, race repeat 15), pennants cycle pink/mint/butter/lilac, grooves and bright streaks at ~1/3 contrast on pastel roads, lighter sandstone palette.
- **Round 2:** sea blotches still too faint at sky distance, viaduct piers too deep next to the road. Fix: stronger/deeper lilac+blush blotches; sky pier base -31 -> -23.
- **Round 3:** cloud puffs showed hexagon silhouettes -> puff cluster segments 7x5 -> 8x5 (+1.3k tris, sky stays <= 60k; race rim 10.5-11.5k, puffs 5.1k). Open for round 4 (needs the kit art): road/stone tile textures, real arch/pier/post/gate/rock/puff-island modules, painted far-sky course cards.
- **Round 4-6 (kit art landed):** plaza floor = painted petal disc (tinted by genre); viaduct walls in the race scene = painted brick tile with box uv from world position (`boxUV`, 13 u per repeat; no stretching on any curve); start gate = the painted gramophone gate (`kit-hgate-lo`, 900 tris, modelled facing +x so it is turned 90 deg; the tonearm gate and the drawn strip are hidden once it loads); mesas = painted rock cluster (`kit-rocks-lo`, 766 tris, 6 in the race, 5 in the sky, uniform scale, 1 draw). Loaders fall back to the procedural pieces if a file is missing. Dropped: the painted road tile (its dashes do not match the lanes; the drawn road stays), piers/posts/curved bays (fixed-length modules would need 3 stacked columns per pier = +30k tris; the drawn arcade already reads well at this scale). Budgets measured at 390x844 dpr3: sky 59.1k tris / 28 draws, race 57.2k / 28 draws. Open: course cards on far miniatures (needs a free draw), stone brick on the sky miniature walls.
