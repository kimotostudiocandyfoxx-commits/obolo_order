# SATURN-DESIGN: 土星 (voice planet), decision-ready spec

Status 2026-12-29 (rev 2: **owner answers Q1-Q11 are FINAL, see (e)**; camera/race mode added in b8; build order reordered to **MY SATURN first, expedition later**). **Design only: no code, ¥0, no paid generation.** Consolidates the owner's Saturn decisions after reviewing the concept images (owner: 「めちゃくちゃいい感じ」). It builds on, and where stated overrides, `PLANETS-SATURN-VENUS.md` (inventory, gaps) and `../planet-saturn.md` (world, frame, template rules). Paths: `W/` = `apps/web/`, `C/` = `apps/core/src/`, `T/` = `packages/core-types/src/`.

## Build status (2026-12-29): Phase 1 WEB "My Saturn v1" is BUILT behind the closed flag (placeholders; lab on a fake feed)

Branch `claude/solar-system-home-planets-ew766y`. Cost ¥0, no paid generation. **Closed**: `/saturn` shows the old screen unless `?saturn=1` (kept for the session) or `NEXT_PUBLIC_SATURN_ENABLED=1`; the core's `SATURN_ENABLED` is false too. QA: **`/lab/saturn`** (fake feed; `?manual=1` hands the clock to `window.__saturn.step(sec)`; `?animal= &color= &look= &mood=evening &calm=1 &oshi=food,game &pages= &norider=1 &bag=full &dpr=`).

| d5 item | State | Where |
|---|---|---|
| world: painted sky (saturnM, world-fixed backdrop), dunes, mesas + cypress (instanced), ONE round My Record (painted vinyl: grooves = 3 lanes, cream label), gramophone house with scalloped flower horn (procedural), 8 pastel favourite records + mic cottages + word flags, posts + pennants, evening mood (E) | **done (procedural placeholders)** | `W/components/saturn/world.ts`, `paint.ts` |
| trike with the user's animal (3 record-disc wheels spin, flower horn, pearl lamp) | **placeholder** (procedural body; rider = `lib/rider` `createRider` on a placeholder Mount). Swap to the asset lane's GLB trike + `createTrikeMount` in ONE function (`loadTrikeRider`, `components/saturn/trike.ts`) once `lib/rider/trikeMount.ts` + `public/saturn/trike-body.glb` land in origin | `components/saturn/trike.ts` |
| rails controller: parked -> roam onto the record (radius test, 0.5 u hysteresis) -> auto-run on 3 lane rings (cruise 9 u/s, enter ease 3 -> 9 over 1.5 s) -> lane change (tap left/right third of the lower half, swipe; eased ~0.35 s, critically damped, no overshoot) -> hold = coast -> leave over the rim -> park | **done, pure + tested** | `W/lib/saturnplay/drive.ts`, `lanes.ts` |
| camera director: ONE scalar t (critically damped, ~1.4 s down / ~1.2 s up, interruptible), spherical arc, FOV 46 -> 60, bank <= 3 deg (race only), lane lag 60 %, no shake, reduced motion (0.6 s veil cut, fixed pose, no bank/FOV) | **done, pure + tested** | `W/lib/saturnplay/cameraDirector.ts` |
| OrbField: rows of 3 along the lane rings, 2 rows alive, ~45 u ahead, magnet 0.6 lane, others drift, back to the queue when you leave; **3-4 instanced draws** (pearly shells, poster's head icons from ONE 4x4 atlas of `avatarThumb(spec,128,{framing:'head'})` with silhouette fallback, brass stands, shadow blobs) | **done** | `W/lib/saturnplay/orbPlan.ts`, `components/saturn/orbField.ts` |
| voice card: icon in a pearl frame, name, genre chip, thin progress bar; **plays at once; a tap stores it; no tap = fades ~5 s after the end**; swipe / つぎへ = skip; minimal 'ブルーナに入れました' | **done, pure + tested** | `W/lib/saturnplay/voiceFlow.ts`, `components/saturn/SaturnPlay.tsx` |
| core: `GET orbs`, `POST orbs/:id/picked` at pick, `/heard` at the end (mark-only), `/seen {skipped}`, `POST /collect` (explicit tap), `GET/PUT oshi-genres` | **wired (real mode), contract f84e11b1c** | `W/lib/saturnplay/coreSource.ts` |
| 推し: tap a favourite record (sky view) -> sheet: follow / unfollow that genre (PUT oshi-genres), 'そこへいく' drives onto it | **done (minimal)** | `SaturnPlay.tsx` |
| budgets | measured, see PERF below | |

| Bati + Bluena follow the rider (owner: no Bluena button anywhere) | **mounted**: `<PlanetFollowers scene="saturn" anchor=...>` with the rider's projected screen point (Bati chip at the trike's flank, Bluena over the shoulder; tap Bluena = the existing shelf, tap Bati = Bati talk); hidden while a voice card or the 推し sheet is open; shown in the new world or with `?followers=1` | `SaturnPlay.tsx`, `W/components/follower/PlanetFollowers.tsx` |
| GLB swap (asset lane): Tripo trike body + procedural wheels / horn / lamp, gramophone house, mic cottage (instanced x8) | **done**, falls back to the procedural placeholders when a GLB does not load (`window.__saturn.state().trike / house` says which) | `components/saturn/trike.ts`, `world.ts` `useGlb` |
| tests | 44 unit tests (`lib/saturnplay/saturnplay.test.ts`: drive, lanes, camera director, orb plan incl. favourite records, voice flow, fake feed, core mapping, flag, genre pin) + 10 e2e on the lab in manual time (`e2e/saturn-play.spec.ts`, all pass against the offline harness) | |
| PERF (software GL, 390x844 and 360 / 430 / iPad, race mode, 3 orbs + the GLB house / cottages + the rider) | **21-22 draws, ~72-78k triangles (dunes grid 60x60)** (budget <= 45 / <= 80k), 20-22 textures, no post-process. Sky view: ~25 draws (8 word flags). Real-device frame time NOT measured (no iPad here) | `window.__saturn.stats()` |

QA recipe (no Next build): `scripts/saturnplay/build.sh <outdir>` (esbuild bundle of the lab + Tailwind classes + asset symlinks), serve the dir, open `lab.html?manual=1&animal=dog&followers=1`; `scripts/saturnplay/shots.mjs` (pictures), `video.mjs` (frame-by-frame video in manual time), e2e: `SATURN_LAB=http://host/lab.html E2E_BASE=http://host playwright test e2e/saturn-play.spec.ts`. Camera offsets were re-tuned for the 1.7 u trike (height 3.0 / behind 6.4, `CAM.chase`): the b8 numbers (2.2 / 5.5) put the middle lane's orbs behind the rider's head.

**Owner feedback round 2026-12-29 (all applied):** (1) the normal camera is now Jupiter's follow camera (FOV 38, pitch 33 deg, distance 42 = Jupiter's 30 scaled to the 1.7 u rider, look-at 12 u ahead of the rider, `CAM.sky`); (2) the ground is Jupiter's sphere (`components/meadow/look.ts` `bend`: y -= k d^2 round the look-at; k 0.0056 sky / 0.004 race, applied to every world material and the orb shader, by hand to the trike / rider / flags); (3) My Record is much smaller (R 15.4, label 7.1 = just outside the house, lane rings 10.8 +/- 2.2), the favourite records R 8 on a ring of 38, rows ONE at a time (the lap is ~80 u), orbs scaled down on the small records; (4) the constant right turn is gentle: the default lane is the OUTERMOST (r 13.0), the yaw rate is capped at 0.38 rad/s (`PLAY.maxYawRate`: outer lane 4.9 u/s, inner slower), the camera heading lags 0.55 s and sits 1.6 u outside the lane, FOV 62, bank <= 3 deg. Measured yaw rate on every lane <= 0.38 rad/s (unit test prints it: about 22 deg/s). Camera and body: the owner's final scooter-style trike (`trike-body.glb`, no fins) is loaded as is.

**Owner feedback round 3 (2026-12-29, all applied):** (1) **Bluena** is the Moon's own 3D object (`createBluenaFollower`, `components/moon3d/bluenaModel.ts`) drawn inside the Saturn scene, floating left-behind the rider with the Moon's follow lag; tap it (screen pick) = the existing shelf via `openBluena()`; `<BluenaButton shared hideButton />` mounts the shelf. **No Bati follower on Saturn** (the ride is Bati). `PlanetFollowers.tsx` itself is untouched, so the other planets are not affected. Shown in the new world or with `?followers=1`. (2) **Entrance road**: a planked boardwalk from the sand (z 26) up a short ramp, over the lanes, to the house door (z 5.6), width 3.4, low honey walls both sides (the wall over the lanes is hidden in race mode, where the lane runs across the road), and a **tonearm with a needle** at the record's rim (pivot post, curved arm, headshell, counterweight; 1 draw). The trike follows the road's centre line (`driveToHouse`, route waypoints round the rim, 5.5 u/s on the road), so it cannot leave the road; the ground tap on the house / road or the **いえ** button starts it. At the door the **enter hook** fires (`state.at === 'house'`, a calm "つぶやきの てんじ / じゅんびちゅう" sheet): **the exhibition interior (past murmurs / voices, like Jupiter's room) is NOT built yet**. (3) **No slowdown on pick**: the drive no longer gets `paused` while a card is open (hold is the only coast); a unit test and an e2e test check the speed is unchanged. (4) **Voice presentation**: no bottom card. A round avatar face (device-baked head) floats ABOVE the bike (CSS pulse + bob while speaking, no glow) with the voice's TEXT beside it and a hairline progress; tap = store in Bluena ("ブルーナに入れました"), no tap = fades, swipe = skip. Every voice has text: `Orb.text` (the feed's text / caption; the core DTO has no text field yet, so real mode shows the calm genre placeholder until it does), the fake feed has lines. (5) **Thumb reach**: the rider sits in the lower third (sky look-at 13.5 u ahead, race look-at 9.5 u ahead), はしる / いえ / おりる are at the bottom, only ゆったり stays top-right. Not built, on hold for the owner: lane-swipe-only controls and jump.

**Controls (owner-approved 2026-12-29): 3 lanes + swipe-up jump.** Swipe left / right anywhere = one lane (eased ~0.35 s, snaps; the OUTER lane stays the default); tap the left / right SCREEN EDGE (outer 22 %, below the top strip) or the left / right third of the lower half = the same; swipe up (mostly vertical, >= 40 px) = **jump**: a fixed auto-landing arc (0.95 s, 2.3 u high; reduced motion 0.6 s / 1.2 u), the speed is untouched, no fail / penalty / ranking, it never leaves the lane or the road; refused while parked / roaming / leaving and **on the house road (no lane change, no jump, no falling: the road is a centre-line route)**. **Air orbs:** in every third row one of the 3 orbs floats 2.4 u above its lane (same pearl look); it can be picked only while the trike is in the air (height >= 1.0), a ground orb only while it is not (< 0.8), so a jump over the ground orbs picks nothing and every row still gives a ground pick. A finger that moves > 14 px is never a "hold"; `touchmove` is `preventDefault`ed and `overscroll-behavior: none` so iOS pull / back gestures do not interfere (the system edge-swipe back cannot be blocked by a web page, hence the edge tap zones are 22 %, not 0). Tests: 57 unit (jump arc symmetric, same speed, refused cases, reduced, air-orb rules, edge taps, swipe-up mapping) + 14 e2e incl. a real mouse swipe-up and an air-orb pick in manual time.

**Moon furniture (owner 2026-12-29):** the member's Moon furniture linked to Saturn (`mountPlanetFurniture`, `lib/moon3d/planetFurniture.ts`) stands left of the entrance road, on the sand just outside My Record's rim (world about (-4.0, 19.7)): the Saturn scene scales the group by 1.7/2.9 (plaza hero 2.9 vs our rider 1.7) and shifts it by `FURN_SHIFT`; `PLANET_SLOTS.saturn` itself stays (-5, 5) because the furniture module's own test keeps every slot near its My-planet (z < 9.5), which cannot be left of the road-side of a record this size. Clear of the road wall (x -2), the tonearm (right side) and the trike start. It follows the Moon's layout (design swap). Scatter (mesas / cypress) is kept off the road. A still: `s390-sky.jpg`.

**Round 4 (owner 2026-12-29, all applied): a real BRIDGE, the race runs UNDER it, Bluena visible.**
- **Bluena** is ON by default in My Saturn (no `?followers=1` needed), the Moon's own 3D object (`createBluenaFollower`), placed left-behind-above the rider in the CAMERA's frame (the Moon's follow offset put it off-screen under the chase camera) and sized by the camera distance (scale 2.0-6.5); it lags with its own spring and bobs. Tap = the shelf (screen pick, `openBluena()`). E2E checks it is inside the viewport in the sky view and in the race view. No Bati follower; no Bluena button.
- **Bridge** (`BRIDGE` in `lib/saturnplay/config.ts`, `buildBridge` in `components/saturn/world.ts`): a fan-shaped planked deck, 3.4 wide at the house, 6.2 at the ramp foot, LOW HANDRAILS (0.55 high, brass posts) on both sides, thick honey underside, two piers outside the rim, a ramp from the sand (z 30) up to the flat deck (top 4.0) that runs over the record's lanes; the house stands on a cream PLINTH (r 7.1, 3.7 high) so the deck meets its door. The tonearm + needle stand right of the ramp. The trike takes it ONLY by the いえ route (a centre-line route on the deck, rails never reached) and its y/pitch follow `deckY`.
- **The race passes UNDER the bridge, never on it:** on the record the trike is in `plate` mode at plate height, the deck underside is 3.55 (clearance 3.25 over the record vs rider ~1.9 and chase camera 3.0), the planet bend is centred on the TRIKE in race mode (a bend centred on the look-at sagged the deck onto the camera), and the ramp + piers outside the rim fade to 18 % in race mode (the camera sits out there). Coming in from the sand the trike steps aside and enters the lanes beside the ramp; a leave / いえ request waits until the way out is clear of the bridge arc (`BRIDGE_ZONE`, theta = PI/2 +- 0.62); no jump that would be in the air under the deck and no air orb inside the arc; the jump height is clamped to 0.3 there as a safety net. Unit tests: the fan widths, the flat deck height, clearance numbers, three laps on every lane never end the race, the sand approach never touches the ramp, leave waits for the clear arc, jump refused near the bridge, the bridge route stays on the centre line.
- **Voice text** (core b9d2401c6: `text` on every orb, never empty): `coreSource.ts` reads `orb.text` and keeps the genre placeholder only as a fallback.
- Budgets: race mode with orbs about 23-24 draws and at most 60k triangles (the 8 favourite cottages are drawn only near the look-at: sorted instances + `count`).

Known gaps: the pennants of the records read as flat triangles from the low camera (placeholder look); the favourite records use the same feed filtered by genre on the client (the server has no per-genre mode yet, so a rare genre can show the calm end); lane taps and the follower sprites share the lower screen (the sprites stop the pointer, so a tap on a sprite is never a lane tap).

Not in this slice (as scoped): the GLB trike / house / cottages swap (asset lane), real-device tuning of the b8 offsets (no iPad here), audio beds, `おくる`, the Bluena toast text from the web Bluena lane, expedition (D15). Sound: voice playback uses one HTMLAudioElement unlocked by the first touch (iOS); the app's DM-voice 'おとをけす' preference is NOT applied to Saturn yet (it is a different feature).

## Build status (2026-12-29): Phase 1 SERVER side is BUILT (core + shared types; Saturn flag CLOSED; no web scene yet)

Branch `claude/solar-system-home-planets-ew766y`. Scope of this slice (cost ¥0, no art): everything of d4 step 1 and step 2 on the server, plus the explicit-tap collect and the words. **Nothing is switched on**: `SATURN_ENABLED` defaults to `false`, so every voice / Saturn route answers `PLANET_NOT_OPEN` (404) until the owner opens it. The web scene (d4 steps 3-6) is another track.

| d4 step | State | Where |
|---|---|---|
| 1. Core voice kind | **done** | `MAIN_MEDIA.voice` (`C/works/create.ts`), `kindRules` table (`T/planets.ts`: 60 s, 2 MB, mp4/aac/mpeg/ogg), `works.genre` (migration `0023_works_genre.sql`), `genre` in `WorkCreateBody` / `WorkDto`, `PATCH /v1/works/:id/genre`, per-planet flag `SATURN_ENABLED` (`C/planets/open.ts`, `isPlanetOpen`) |
| 2. Orb feed + seen table | **done** | pure `composeRows` (`C/saturn/compose.ts`), `GET /v1/planets/saturn/orbs?mode=home&cursor=&rows=`, `saturn_seen` + `saturn_oshi_genres` (migration `0024_saturn_feed.sql`), `POST .../orbs/:workId/seen`, `GET/PUT /v1/me/saturn/oshi-genres` |
| 6 (server half). hear / collect | **done** | `POST .../orbs/:workId/picked` / `.../heard` only remember (never collect); `POST .../collect` (the explicit second tap, also while playing) collects through the existing Bluena `collectWork` (idempotent); skipping never collects |
| the 8 genre words | **done** | `T/genres.ts` (ids, words, colours, tints; fixed order), `PLANETS.saturn.oshiWords` replaced on the web (same order; `C/test/saturn.test.ts` keeps the two equal) |
| 3, 4, 5, 6 (UI), 7, 8, 9 | not started here | web scene / art / QA tracks |

**Release list (Deploy core (real) needed before the web may call anything of this):** `0020_mana_lots.sql`, `0021_avatar_look.sql`, the avatar proposals that still hold `0022` (`avatar_robe` in PROFILE-3D, `avatar_human` in PROFILE-HUMAN-PARTS, `avatar_kazari` in CONSISTENCY-PLAN: **three docs propose 0022; none is merged, `h9-work` has an unmerged `0022_avatar_human.sql`**), then **`0023_works_genre.sql`** and **`0024_saturn_feed.sql`** (this slice; the voice text needs NO further migration). The numbers were chosen as the next unused after the highest proposal; the two files are independent of every 0022 candidate (they only touch `works` and two new tables), so if the 0022 owners renumber, only these file names may need to move (the migration runner orders by name and applies any file not yet applied; a file's text must never change after it ran). Flags to set later on the core service: `SATURN_ENABLED=true` (opens Saturn) and `COLLECT_CORE_ENABLED=true` (the collect route needs the Bluena shelf; answers `FEATURE_DISABLED` otherwise).

Concept images: `design/concepts/saturn/saturn{A..G}.webp` (owner-reviewed) and the batch-1 set `design/concepts/moon/profile-art/saturn-saturn{H1,H2,H3,I,N}.webp` (**12 images exist**; ledger `design/concepts/moon/profile-art/spent-saturn.json`; cap ¥400).

| Image | What it shows | Role in this spec |
|---|---|---|
| A | My Saturn from above: big round My Record with gramophone house, 8 small pastel round favourite records with mic-cottages, riders on Bati circling, a long course far away, sky rings | **Layout reference (decided)** |
| B | rear view of a rider on a Bati-bike on the round record | drive-camera reference |
| C | My Record portrait: honey-wood gramophone house, scalloped brass flower horn, tonearm boardwalk, mic-shaped friend houses, pennants, orbs scattered | **My Record design (decided)** |
| D | close-up of pearly orbs in 3 lanes (floating, soft shadows below, sound-wave glyphs inside), rider reaching for one | orb placement/lanes reference; glyphs replaced by avatar icons; the brass stands come from G |
| E | warm sunset variant of A | optional time-of-day mood |
| F | design sheet of two Bati-bikes | **Bati-bike source (decided, see note)** |
| G | expedition: long bending record road on bridges with loops, pennants, orbs on brass stands, far gramophone house with friends' faces in glass bubbles | **expedition course reference (LATER phase); the face-in-bubble on brass base at the far house is the orb-with-icon reference** |
| H1 | Bati-trike design sheet (batch 1; `saturn-saturnH1.webp`) | trike design: 1 front + 2 rear record wheels, flower horn, pearl headlamp |
| H2 | Bati-trike orthographic / hero views (`saturn-saturnH2.webp`) | source for the 3D trike (front/side/back/top for Tripo, later) |
| H3 | rider (animal) seated on the trike (`saturn-saturnH3.webp`) | rider pose reference (seat, hands on handlebar, feet, tail) |
| I | voice orb with the poster's avatar icon inside a glass bubble on a brass base (`saturn-saturnI.webp`) | **orb design reference (D7)** |
| N | gameplay still (`saturn-saturnN.webp`) | orbs-in-3-lanes / low chase-camera look reference (b8) |

Image E is also the owner's chosen **evening mood** (D16). The planned batch-2 jobs J-M (house multi-view, favourite-record plaza, course kit, sky) are NOT yet generated; see (c).

**Note on F (DECIDED, owner confirmed):** the design WITH the brass flower horn and pearl headlamp is the **right-hand** bike in the file F. That is final, as a 3-wheeler (1 front, 2 rear). No wings. See Q1.

---

## (a) Decisions table

| # | Decision | Source | Status |
|---|---|---|---|
| D1 | Saturn = voice planet (声), work kind `voice`, make tool ボイス魔法, centre マイレコード, oshi = 推しレコード x8, plaza = マイサターン, member colour たまご `#F2CF7A` | PLANETS memo §1.1 | decided earlier |
| D2 | **Hybrid world**: home = ROUND records that simply spin; the expedition (遠征) to other people's places = a long, bending race-course record road | owner (this + earlier) | decided |
| D3 | **My Record design = image C**: honey-wood gramophone-cabinet house, scalloped brass flower horn on a round record, tonearm boardwalk to the door, mic-shaped friend/oshi houses, pennant strings. Overrides `planet-saturn.md` §2 only in look (it already chose variant d, turntable + tonearm boardwalk; C is that variant drawn) | owner | decided |
| D4 | **My Saturn layout = image A**: big round My Record centre, small round pastel favourite records (推しレコード) around it, riders circling on Bati, a long course visible in the far distance (= the expedition entrance), Saturn rings in the sky | owner | decided |
| D5 | **Bati-bike is a TRICYCLE**: ONE front wheel, TWO rear wheels, wheels = record discs; chubby pink jelly body, brass flower horn on the handlebar, pearl headlamp, no wings. Overrides `planet-saturn.md` §3 (ringed-ball Bati) and PLANETS memo §3.1 mount option 1 (sit in the ring dip) | owner | decided |
| D6 | The user rides the Bati-bike (their own profile animal on it; same rider approach as Jupiter/Mercury, `RIDER.md`) | owner | decided |
| D7 | **Voice orbs (ボイス玉), reference images D, G, I** sit on the track like image D: pearly orbs on small brass stands, **3 across in lanes**; pick 1 of 3 and its voice plays. **Each orb shows the poster's ICON (avatar head) INSIDE the orb** (little character faces in glass bubbles on brass bases, as in image G's far house) | owner | decided |
| D8 | My Course content = **mutual ダチ** + **推し (= the poster's GENRE at posting time)** + **recent** (strangers allowed) voices within **88 h** | owner (Q2, Q3, Q7) | decided |
| D9 | Saturn is a **voice** planet. Collect = tap; the voice plays to the end; it goes into Bluena **only when the user taps again (explicit second tap)**; doing nothing = not collected; swipe = stop and skip (not collected). *Owner change 2026-12-29: replaces the earlier auto-collect.* | DECISIONS §3, R-PLAY-12, owner | decided |
| D10 | Send to a friend = the existing Bluena work-card in chat; creators never see who collected; no ranking anywhere | DECISIONS | decided |
| D11 | **First-launch age gating is deferred until the app is complete.** This spec designs NO age tiers. (The adult-only first launch recommended in PLANETS memo §5/Q1 is superseded; keep only the existing per-planet data gate flag, default closed.) | owner | decided |
| D12 | Frame stays the mic-grille ring (not a record); the record is a world object | planet-saturn.md §4 | unchanged |
| D13 | Kororin (ころりん) is retired; the on-screen name is **ボイス玉** only | owner (Q6) | **decided** |
| D14 | Saturn art budget = ¥400 total; concept batches first, Tripo models gated separately (see (c)). Owner: spend what is needed to raise quality, within ¥400 | owner / coordinator | decided (split is a recommendation) |
| D15 | **Priority: build MY SATURN first** (home, round records, orbs, race camera). **Expedition mode is designed later and is explicitly DEFERRED** (documented in b6, not in the first build) | owner | decided |
| D16 | Evening mood = image E (sunset variant of the same world); age gating deferred until the app is complete | owner (Q10, Q11) | decided |
| D17 | **No stamps / reactions of any kind** for now (removed from this spec; nothing like it is planned in the app at present) | owner (Q4) | decided |
| D18 | **Camera / mode switch**: normal mode = the usual camera from the sky; when the user's trike rides ONTO a record, it switches automatically to RACE MODE (camera descends to a low chase camera behind the trike); leaving the record plate returns it to the sky camera (b8) | owner | decided |
| D19 | Voice clip cap = **60 s** | owner (Q8) | decided |

---

## (b) Game design

### b1. Loop (one session, ~5-10 min, no fail state, no score, no timer)
1. **Arrive** (warp or from the Moon, same landing as Jupiter/Mercury) on My Saturn (image A). The user's animal sits on their Bati-bike beside the house door.
2. **Drive**: the user steers/taps the trike onto the round My Record (or taps "はしる" to auto-roll on). **The moment the trike is on the record plate, race mode starts automatically** (the camera descends from the sky to a low chase camera behind the trike, b8). The ride is on rails (a groove = a lane). Riding off the record's edge returns to the sky camera.
3. **Rows of orbs** come up ahead: **3 orbs across** (3 lanes). The player nudges to a lane and rolls through the orb they want.
4. **Playback card** opens from the orb (see b4). The voice plays to the end; **it goes into Bluena only on an explicit second tap** (a quiet toast then); doing nothing leaves Bluena untouched. Swipe = stop and skip (not collected).
5. The other two orbs of that row drift away softly (they may come back later in another row; nothing is "missed").
6. The next row appears after the card closes + ~2 s. Repeat.
7. **Optional**: ride out to a favourite record (推しレコード) to hear its genre. (The expedition to other places is a LATER phase, b6.) End any time with the back button; nothing is lost.

### b2. Controls (portrait, one hand, thumb zone)
- Speed is automatic (cruise). No steering of the circle: the record is the road.
- **Lane change**: tap the left third / right third of the lower half of the screen (one lane per tap), or swipe left/right anywhere. The middle third is "stay". Lane change eases over ~0.35 s and **snaps**: if the player does nothing the trike keeps its lane and the nearest orb is picked up by gentle magnet (radius 0.6 lane) so nobody can miss by timing.
- **Hold** (finger down 0.3 s) = coast slowly (accessibility, "ゆったり"); release = cruise.
- **Pick** = automatic when the trike reaches the orb; a tap on an orb also works (jump-assist: the trike drifts to that lane).
- Everything within the bottom 60 % of the screen; the card's skip is a swipe or the small bar at the top of the card (thumb-reachable alternative: a large "つぎへ" button).
- Reduced-motion option: see b8 (no bank, no speed FOV push, instant-fade camera hand-over, slower lane ease). There is never any camera shake.

### b3. Orb pick rules: lanes, sources, 88 h window, ordering and fairness
**Eligible voices** (server decides, see (d)): `works.kind = 'voice'`, posted (`posted_at`) **within 88 h** (`isFlying`, `FLY_MS`), not taken back, `check_state` clean, author not blocked / not hidden by the viewer, author's plaza `friendsOnly` respected (`mayEnter`) for friend/推し slots (strangers' voices are shown in the recent slot only if their plaza is public), not already heard by this viewer (collected or skipped) within the window, never the viewer's own voices (own voices are replayed from My Record's house, not as orbs).

**Sources and My Course mix** (per row of 3, a "slot plan" that falls back to any other source if one is empty, so lanes are never empty):
| Slot | Pool | Note |
|---|---|---|
| friend | voices of the viewer's **mutual ダチ** (`friendships.status='mutual'`; Q2 decided: no one-way follow) | most weight |
| 推し | voices whose **genre** (chosen by the poster at posting time, e.g. food, pets, 愚痴, リタイ...; Q3 decided) matches one of the viewer's 8 oshi genre spots | each favourite record also has its own mini-course of this pool only |
| recent | public voices of anyone else (strangers included, Q7 decided: on by default) within the window | discovery slot, **max 1 per row**. Optional settings switch "しらない人のこえ" on/off: **only if cheap (one client flag filtering the slot); otherwise skip**. A user who does not want strangers just stays on My Saturn |
Rows rotate the slot plan (F-O-R, O-R-F, R-F-O) so the lane position is not a ranking either.

**Ordering without ranking** (no likes, plays, followers or popularity anywhere in the feed):
- Per viewer a **seeded shuffle** (seed = viewer id + 3 h time bucket + cursor), stable across a reload.
- **Author round-robin**: an author's second orb appears only after every other eligible author in the pool had one; max 1 orb per author per 3 rows.
- **Recency bands**: the 88 h window is split in three bands (0-8 h, 8-40 h, 40-88 h) and each band gets an equal share, so brand-new voices do not bury older ones (older ones still expire soon and deserve a listen).
- Already-heard voices are excluded (server `saturn_seen`, 88 h TTL; collected rows already exist in `collects`).
- Size/colour/shape of an orb never encode anything but the poster's tint (pastel per member colour hash) and a slight size by clip length class (short / medium / long, three sizes only).
- A calm end state: when the pool is dry the road shows a "いまは ぜんぶ きいたよ" pennant and the player can ride to a favourite record or expedition. No spinner, no "come back later" pressure.

### b4. Playback UX
- On pick: the orb floats to the screen centre and grows into the **voice card** (the Saturn tap card): the **poster's avatar icon large in a round pearl frame**, display name, optional creator caption, a **waveform ring** that traces round the icon while it plays (spec §5 of `planet-saturn.md`), elapsed ring only, no numbers beyond a soft "0:23".
- Plays to the end (clip cap 60 s on the card). The trike coasts (idle bob) behind the card; new rows are paused while the card is open.
- **Skip**: swipe the card away or tap "つぎへ" (stops audio, not collected). Skipped orbs are logged in `saturn_seen`.
- **End** (owner change 2026-12-29: collect on explicit second tap, NOT automatic): the card shows an あつめる button; the second tap collects, toast "ブルーナに あつめたよ", card shows 2 gentle actions: **おくる** (send to a friend = Bluena work-card sheet), **つぎへ**. Closing with nothing is fine.
- One voice at a time, only after tap/pick. Never a crowd of voices; ambient bed is music-free wind + far choir hum.
- Audio failure / offline: orb shakes softly and returns; no error dialogs.

### b5. Collect, send (no reactions)
- **Collect**: the existing Bluena `collects` row (final, DECISIONS §3); folders as for art/songs; the creator never sees who.
- **Send**: voice card in chat via the existing work-card (plays inline, 60 s).
- **No stamps / reactions (D17, owner Q4)**: nothing like stamps, hearts or counts exists on Saturn or elsewhere in the app for now. The only responses to a voice are collect (anonymous) and send to a friend.

### b6. My Course vs expedition (hybrid) — **EXPEDITION IS DEFERRED (D15): documented, not in the first build**
| | **My Course (home)** | **Expedition (遠征)** |
|---|---|---|
| Ground | round My Record (big) + round favourite records, spinning; lanes = groove rings | **long bending record road** (image G): bridges, curves, loops, pennants, brass posts |
| Content | mutual ダチ + 推し(genre) + recent <= 88 h (b3) | **GENRE records, not individual people's records** (Q5): the road carries voices of one genre (random public pool of that genre, orbs with each poster's icon). Exception: the friend-button route visits that friend's own record (their flying <=88 h voices, then inside works). Details of the destination house/friend bubbles (image G) to be designed in the later phase |
| Length | endless loop (closed circle), you stop when you want | finite: 8-14 rows (~60-90 s of driving + listening time), ends at the host's gramophone house, then "かえる" |
| Start | ride onto the record | tap the far course in the distance (image A) or "えんせい": **basically PUBLIC RANDOM** (Q5). To visit a friend's record the user taps that friend (anywhere in the app: friend list, profile, chat) and a **"このダチの レコードへ いく"** button appears there; a short take-off flight (2-3 s) |
| Social | you and friends can be seen riding (sprites) | you are a guest; a friend's record opens only for mutual ダチ (`FRIENDS_ONLY` gate respected); genre records are public |
| Rules | same lanes, controls, card, collect | same; friends-only plazas stay gated shells |
**Decided: both (the owner's "両取り")**, My Saturn first: it keeps the cheap, always-ready round home (matches the wooden/round templates of other planets and the around-the-house oshi layout) and the fun long course only where it is a trip. **Race mode (b8) is the same on both**: the course road simply continues the same camera rules.

### b7. Pacing
- Cruise ~9 world units/s on a record of radius ~40 (a lap ~28 s); one row every ~5 s of road (~45 u) so ~5-6 rows per lap; rows stop spawning while a card is open.
- Voices avg ~20-30 s: a lap with 3-4 picks is ~2 min; a session is ~8-15 voices. After 20 voices in a row a gentle "ひとやすみ?" pennant appears (no lock).
- Expedition (deferred phase): ~90 s of road + listens; the road is generated in 2-3 chunks ahead of the trike.
- Difficulty is flat on purpose: no obstacles, no collisions, no fail.

### b8. Camera and play modes (owner, D18) — NEW

**Two modes, switched automatically (no button):**
| | **Normal mode** | **Race mode** |
|---|---|---|
| When | trike (user) is NOT on a record plate: roaming My Saturn, visiting 推しレコード surroundings, near the house | trike is ON a record plate (My Record or an 推しレコード) |
| Camera | the usual sky camera looking down (image A framing) | **low chase camera** behind the trike (image B/N framing): down to near ground level behind the rear wheels, as in a typical racing game |
| Entry | trike crosses the record's rim (radius test on the plate, with ~0.5 u hysteresis so edge wobble cannot flip-flop) | exit: trike crosses back over the rim -> camera rises back to the sky view |

**Transition design (no motion sickness):**
- One continuous camera rig with 3 values driven by a single scalar `t` (0 = sky, 1 = chase): height, pull-back distance, look-at target. Position follows a smoothed arc (not a straight dive); `t` eases with a critically-damped / smoothstep curve, **~1.4 s down, ~1.2 s up**, no overshoot, interruptible mid-way (if the user turns round at the rim, `t` just reverses from where it is).
- Look-at blends from the plate centre (sky) to a point ~6 u ahead of the trike (chase); roll stays 0 during the transition.
- **FOV**: sky ~40 deg vertical (portrait), chase ~58-62 deg portrait; FOV eased with the same `t`. No speed-based FOV push (it is a nausea trigger); speed feel comes from motion parallax (groove texture streaming, orb rows approaching, pennants/posts passing) not from FOV.
- **Bank**: the camera banks at most ~3 deg into curves, low-pass filtered (~0.5 s), only while in race mode; the trike body leans a little more (~8 deg) than the camera. **No shake, no head-bob, no radial blur, no auto-zoom.** The horizon stays level.
- **Chase offsets (starting values, tune on a real device)**: height 2.2 u above the plate, 5.5 u behind the rear axle, trike at ~42 % from the screen bottom, look-at 6 u ahead. Lane change shifts the camera laterally at 60 % of the trike's lateral move (the camera lags softly, never snaps).
- **Reduced-motion option** (OS flag + a settings toggle "ゆったりカメラ"): transition becomes a ~0.6 s cross-fade-style cut to a fixed chase height (no arc, no bank, no FOV change), lane ease slower, no streaming of parallax decoration beyond what the road needs.
- Audio: a soft whoosh-free cue (the wind bed deepens slightly in chase mode); no loud sting on entry/exit.

**Lane visibility from the low camera (3 lanes, phone portrait):**
- The plate's groove rings are the lanes: at chase height three lanes must read clearly. Lane width ~2.2 u each (total ~6.6 u, ~60-70 % of the screen width at ~5.5 u behind); faint cream lane lines slightly brighter than the groove, with a soft centre-mark glyph for the lane the trike is in.
- Rows spawn **~45 u ahead along the groove**, so on a closed circle they arrive curving in from the horizon; the plate radius (~40 u) means the horizon wraps, so the camera yaw follows the tangent and the visible stretch is ~30 u (orbs become visible ~4-5 s before pickup at 9 u/s).
- **Orb size / readability**: orb shell 1.5 u diameter (size class 1-3 = 1.2 / 1.5 / 1.8 u); at 30 u it is still >= 36 px wide on a 390-px portrait screen; the avatar icon inside draws at 128 px atlas, so it is recognisable from ~14 u (≈ 1.5 s before pickup). Brass stand 0.6 u. Orbs never overlap the lane gap (>= 0.3 u clearance). Far orbs fade in over the last 20 u of visibility (no pop-in).
- **Speed feel**: cruise 9 u/s stays (b7); in race mode a gentle ease-in over the first 1.5 s after entry (3 -> 9 u/s) so the camera drop and the speed-up do not stack.

**Orb rows on a CIRCULAR record (arrival along the groove lanes):**
- The 3 lanes are three concentric groove rings of the record (radii e.g. R-2.2, R, R+2.2 around the plate's mid radius). A row is an arc segment: 3 orbs at the same angle on the 3 rings; rows are spaced ~45 u of arc (= 6-7 rows around a ~40 u radius ring, only 2-3 alive at a time). New rows spawn at the far end of the visible arc and are removed after pickup/drift-away, so the circle never shows the same row twice in one lap.
- The record spins slowly (idle) and the rows ride on the plate with it, so near the house the world is calm; the **trike's cruise is relative to the plate** (the rows approach at cruise speed), keeping the speed constant whatever the spin.
- An 推しレコード is a smaller plate: same rules with a single row at a time and 1 lane count of 3 compressed (lane 1.6 u); its camera uses the same chase offsets scaled down 0.8.

**Render budget in race mode:** same as d3 (<= 45 draws, <= 80k tris); in chase mode the sky and far dunes are cheaper (distant), the record plate and orbs are the focus: orbs <= 9 visible, icons from the atlas, fog hides the arc beyond ~30 u. No post-process (no bloom/blur).

---

## (c) Visual / 3D asset plan and budget

Cost classes (from the PLANETS memo): **C0** code/procedural ¥0; **C1** one 2D image ≈ ¥8-11 each at GPT-image high (ledger average ¥9.2); **C2** one Tripo GLB ≈ ¥46.5 (from recent runs; the memo's older ¥66 is the upper estimate); audio unpriced, owner approves.

| # | Asset | Source | Class | Rough ¥ | Depends on |
|---|---|---|---|---|---|
| A1 | **Round record world ground**: spinning lathe disc, groove ring tile (grooves = lanes), cream label ring in vertex colour, <= 600 tris | procedural + painted tile (existing `public/lab/planet/saturn/tex/c-ground.webp` or a procedural canvas tile) | C0 (opt. C1 for a groove tile) | 0 (opt. 9) | none |
| A2 | **Gramophone house** (image C): honey-wood cabinet cottage, round arched door, round window, brass knobs, turntable on top, **scalloped brass flower horn**, tonearm boardwalk; <= 6k tris | Tripo from image C. Needs a multi-view sheet first (front/side/back/top) so Tripo is not guessing the back. Alternative: procedural cabinet + lathe horn + only the horn as C0 (cheaper, less charming) | C1 + C2 | ≈ 9 + 46.5 (job J) | D3 |
| A3 | **Favourite records x8**: small pastel record discs, mic-shaped cottage each (ribbon, ball, condenser, headset...), pennants, door | procedural (lathe discs + per-mic code), merged 1-2 draws, <= 3k tris all | C0 | 0 | A1 |
| A4 | **Voice orb with avatar icon inside** | shell: 2-layer procedural icosphere (outer pearly translucent shell, ~320 tris, pastel tint per poster, subtle gradient/iridescent texture; **no glow/bloom**, matte-pearl); brass stand: lathe (~120 tris); **icon: `avatarThumb(spec, 128, {framing:'head'})`** (`W/lib/avatar/thumb.ts`, device-baked, cached, transparent) drawn on a camera-facing sprite quad INSIDE the shell (renderOrder before the shell, shell `depthWrite:false`, slight refraction offset by uv shift; fallback `avatarThumbFallback`: member-colour silhouette while the bake is pending). All visible orbs' icons are packed in ONE atlas texture (<= 16 cells x 128 px) so the sprites are 1 instanced draw; shells 1 instanced draw; stands 1 instanced draw. Concept first: 1 image (orb-with-icon, glass bubble on brass base, like G's far house) | C1 (concept) + C0 | ≈ 9 | thumb API; D7 |
| A5 | **Bati-bike TRIKE 3D** (design = image F right-hand + H1/H2): chubby pink jelly body, brass flower horn on handlebar, pearl headlamp, saddle, 1 front + 2 rear record-disc wheels | design: re-do sheet F as a trike (+ orthographic front/side/back/top for Tripo). 3D: Tripo for the **body only** (wheel wells); wheels (3 discs, spinning), handlebar, horn, headlamp = procedural for animation. Reuse Bati face/materials (`bati-*.glb` pipeline, `createMount` in `W/lib/rider`) | C1 x2 + C2 | ≈ 20 + 46.5 | D5 |
| A6 | **Rider pose on the trike**: seated, hands on handlebar, feet on footrests, tail out the back | reuse the rider lab (`lib/rider/rider.ts`, `ridePose.ts`, `bakeRider.ts`): add a `trike` mount form (seat node, height field, IK foot plant, `clipCheck`); sprite bake for friends (`bakeRiderSprite`). Placeholder trike (3 discs + capsule) first so the pose work does not wait for Tripo | C0 | 0 | A5 placeholder, RIDER D1 iPad approval |
| A7 | **Expedition course (LATER phase, D15)**: long record road on a spline: extruded ribbon with groove tile along the length (UV = distance), bridges/piers, loops, banked curves; brass posts and pennant strings (instanced); chunked + streamed, 2-3 chunks live | procedural from `CatmullRomCurve3` + a few authored "tile pieces" (straight, bend, bridge, loop) | C0 | 0 | A1 tile |
| A8 | **Sky with rings** + dunes/mesa scatter: existing painted sky cards `public/ac/sky/saturn/c0..c6,plate` + a ring mesh (known gap G10) + instanced low-poly rock mesas and cypress | existing + C0 | C0 | 0 | none |
| A9 | **Others on trikes** (crowd): friends riding the loop (optional, after v1) | baked 2D rider-on-trike sprite atlas (RIDER §6), 1 instanced draw | C0 | 0 | A6 |
| A10 | **UI**: voice card, waveform ring (canvas), lane hint, pennant toasts | DOM + canvas, shared template | C0 | 0 | timed-media player |
| A11 | **Audio**: home bed (`design/bgm/saturn-home-source.mp3`, origin to record), wind/choir bed, trike hum, orb pick chime, card open/close | existing + (opt.) generation | audio | unpriced; owner approves | licence note (PLANETS memo Q11) |
| A12 | Evening mood (image E, decided D16) | recolour of the same assets (lights + sky card) | C0 | 0 | A8 |

### Asset status (rev 3, 2026-12-29): the three Tripo props are cleaned and in the lab
The three Tripo jobs `saturnT1..T3` (¥46.5 each, ledger `spent-saturn.json`, raw GLBs inside `design/concepts/moon/profile-art/spent-saturn-model-saturnT*.json`) are unpacked, cleaned and live under `W/public/saturn/`. Lab: **`/lab/saturn-assets`** (`W/components/lab/saturn/SaturnAssetsLab.tsx`; `?m=trike|body|house|cottage&rider=none|dog|cat|rabbit|fox|...&views=front,q34,side,back&cols=1&markers=1&focus=x,y,z,r`). Pictures: `saturn-assets/` next to this file (iPhone 390x844 dsf 3 first, then 360x780, 430x932, iPad). **Units: 1.0 = one rider figure height (the profile animals are 1.0 tall); every model has its base on y = 0, is centred on x/z (pivot = the middle of the building / body), the front (door / face) is +z.**

| Asset | File | Tris / draws | Size (x, y, z) | Notes |
|---|---|---|---|---|
| Trike BODY (pink jelly + saddle, no wheels / horn / handlebar / lamp) | `trike-body.glb` + `trike-body.anchors.json` | 5954 tris / 1 draw (1 mesh, 1 material, 1024 JPEG, 250 KB), single connected piece | 0.79 x 0.64 x **1.0 long** | X-mirror pulled (`--sym 1`): mean error 0.4 % of the length (was 1.25 %), max 5 % (the tail nub). The Tripo body keeps its small wing flaps (the owner's "no wings" is NOT met by the model: they are part of the baked body, see "Open" below) |
| Trike PROCEDURAL parts (`W/lib/saturn/trikeParts.ts`, `trike.ts` assembles) | none (code) | 3 wheels x 1 draw (408 tris each: vinyl lip, brass hub, 2 label faces, ONE canvas texture 256 px) + 1 merged accessories mesh (handlebar + stem + pink grips, scalloped 8-petal flower horn on a goose-neck, pearl headlamp: 2098 tris, vertex colours) | wheels: front r 0.15 / w 0.10, rear r 0.19 / w 0.09 | **whole trike = 5 draws / 9276 tris** (planned in d3: 4 draws / 5 k; the body alone is 5.95 k because the task cap was 6 k; the total frame budget of 80 k is untouched) |
| My Record HOUSE (gramophone cabinet + horn + window, door, shrubs; no record, boardwalk reduced to the door step) | `my-record-house.glb` + `.anchors.json` | 4253 tris / 1 draw (1 mesh, 1024 JPEG, 324 KB), one piece | 2.6 x **3.6** x 2.8 | door ~1.05 high, cabinet radius ~0.95; the model is doll-house scaled |
| Favourite-record COTTAGE (mic dome cottage, door, bunting posts, flag) | `fav-cottage.glb` + `.anchors.json` | 3133 tris / 1 draw (1 mesh, 1024 JPEG, 297 KB); pieces: cottage + 2 posts / flag (all grounded) | 2.6 x **1.9** x 2.1 | the pastel disc under it is NOT in the model (cut) |

**Anchors (`trike-body.anchors.json`, body frame = the GLB frame, y = 0 is the body bottom; `groundY` -0.10 = the ground plane: the body is lifted 0.10 above the road, the assembled `root` puts the ground at y = 0):**
`seat` (0, 0.50, -0.20) (the cushion; the rider's pelvis rides on it) · `handlebar` (0, 0.70, 0.20) span 0.50, grips (+-0.25, 0.70, 0.20) · `horn` base (0, 0.72, 0.20), mouth radius 0.17, neck 0.15 (the bell mouth faces forward / up and a little to the rider's left) · `headlamp` (0, 0.70, 0.29) pearl radius 0.065, faces +z · `footrest` (+-0.28, 0.42, -0.02) · wheels: **front** (0, 0.05, 0.40) r 0.15 / w 0.10, **rear L / R** (+-0.33, 0.09, -0.20) r 0.19 / w 0.09 (axle along x, wheel bottoms at `groundY`). House / cottage: `door` (pos, width, height), `stepOff`, horn mouth (house), in `my-record-house.anchors.json` / `fav-cottage.anchors.json`. `?markers=1` in the lab draws them.

**Rider on the trike (A6, minimal):** `W/lib/rider/trikeMount.ts` `createTrikeMount(trike)` wraps the assembled trike as the rider `Mount` (seat node on the cushion anchor, the body as the height field), `RideForm` gained `'trike'` (`MOUNT_TUNE.trike`, `TRIKE_TUNE` in `ridePose.ts`: thighs forward / out, knees bent, hands forward to the handlebar, boots on the body); the existing seated skin is used unchanged, no hem work. With the rider the scene is 8 draws / 21 k tris (the skinned animal is 1 draw / 11.9 k). Checked on dog, cat, rabbit and fox (front, 3/4, side, back).

**Scripts (all `scripts/profileart/`, no paid calls):** `saturn-unpack.mjs` (JSON -> raw GLB), `saturn-process.mjs` (one mesh / material, texture <= 1024 JPEG, yaw, `--axis`, `--cutbelow`, new: `--keep N` pieces, `--clip r,ymax,cx,cz,any`, `--pivotband a,b`, `--sym 1`, `--scale S`; the winding check now rotates the source normals with the yaw), `saturn-qa.mjs` (pieces, floaters, winding, mirror error, UV range), `saturn-compare.py` (concept | render), `saturn-harness/` (esbuild bundle + playwright shots). Commands used: trike `--axis 1 --yaw -90 --sym 1 --tris 6000`; house `--axis 0 --yaw -90 --keep 1 --clip 0.4,0.2,0,0,1 --pivotband 0.3,0.5 --scale 3.6`; cottage `--axis 0 --yaw -90 --cutbelow 0.14 --keep 3 --pivotband 0.45,0.55 --scale 1.9`. All three raw models came with the front on +x: yaw -90 puts it on +z.

**Open / for the owner or the next lane:** (1) the Tripo trike body carries small wing flaps and a baked pearl strap on each side (the concept H2 has small wings too, the written decision says no wings): delete them by painting / mesh edit or accept; (2) the house keeps short plank stubs at the door step and behind the cabinet (the J concept's tonearm boardwalk is to be built procedurally from `stepOff`; the stubs hide under it); (3) the cottage has a second (back) door baked in; (4) the horn bell and the wheels are first-pass procedural art (shape / colour to be judged by the owner); (5) no animation or wheel-spin test on a device, draw / triangle counts are from the lab (software GL), not a phone.

### Faithful-to-H3 pass (rev 4, owner: "H3 is the best, reproduce it faithfully; tyres not black")
Pictures: `saturn-assets/faithful/` (iPhone 390x844 dsf 3 first: `compare-H3-*`, `compare-H2-*` concept | render at the same angle `cq` = az 50 / el 20, `turnaround-*`, `rider-{fox,dog,cat,rabbit}-*`, `head-closeup-*`; 360 / 430 / iPad extras). Lab: `?views=cq` is the concept angle.
**Differences found (render vs H3) and what was done at ¥0:**
| Difference | Fix |
|---|---|
| tyres black | vinyl is now dusty cocoa-rose (`#a07787`) with fine light / dark groove lines, big iridescent pink-lilac-cream label (radius 0.56 of the disc), brass hub (0.2 r) |
| wheels too small / thin; front not fat | front r 0.18 w 0.17 tucked under the face, rear r 0.23 w 0.15 (`groundY` -0.14: the body rides higher so the wheels read as in H3) |
| face was CREAM / white (H3: pink all over, only cheeks) | `scripts/profileart/saturn-recolor.mjs`: texels of the front-low triangles that are light + weakly coloured are pulled to the body pink (shading kept), eyes / mouth untouched; global saturation x1.08 |
| horn small / thin pipe, mouth facing up | mouth radius 0.21, pipe radius 0.03, mouth axis lower (50 deg) and turned 0.2 rad to the rider's left, darker throat |
| handlebar straight, grips not pink-swept | each half is a curved brass tube swept back / down with a pink grip and round pink knob; anchors `grip` moved to (+-0.26, 0.70, 0.13) |
| headlamp upright, floating | tilted 0.45 rad up, sits on the tuft (y 0.73) |
| rider too small | `MOUNT_TUNE.trike.height` 1.0 -> 1.2 |
| fox tails hidden inside the saddle | new `RideTune.tailLift` (rad, + = up), trike = 1.0: the (3) tails fan up behind the saddle |
**Still NOT faithful (body shape is Tripo T1):** the body is flatter and less round than H3, the tuft and the face (eyes) are smaller, the fins are small flaps, the saddle edge is higher at the back, the quilting is missing, the fox tails are small and have no blue tips (sakura colour tint). A paid redo is PREPARED, not dispatched (see below).
**Prepared paid redo (jobs `saturnH5` + `saturnT1b` in `scripts/profileart/saturn-jobs.json`, refs `saturn-refs/refH3.jpg` + `refH2.jpg`; dry run OK: `DRY=1 ANIMALS=saturnH5,saturnT1b` = ¥55.1, ledger 281.04 + 55.1 = 336 of 400):**
1. image edit (¥8.6): `gh workflow run profileart-lab.yml --ref claude/solar-system-home-planets-ew766y -f task=saturn -f animals=saturnH5 -f max_yen=15 -f dry=0` -> `design/concepts/moon/profile-art/saturn-saturnH5.webp` (body-only front / side / back turnaround matching H3 / H2 exactly: pink face, tuft, fins, striped band + pearl badge, cream saddle; no wheels / horn / handlebar / rider). Look at it first.
2. `node scripts/profileart/saturn-split.mjs design/concepts/moon/profile-art/saturn-saturnH5.webp scripts/profileart/saturn-refs/views/trike-body2 row3 front,side,back` and commit the 3 views.
3. Tripo (¥46.5, one job per run): `gh workflow run profileart-lab.yml --ref <branch> -f task=saturn -f animals=saturnT1b -f max_yen=60 -f dry=0` -> `spent-saturn-model-saturnT1b.json`; then `node scripts/profileart/saturn-unpack.mjs <dir>`, `saturn-process.mjs ... trike-body.glb --axis 1 --yaw -90 --sym 1 --tris 6000`, `saturn-recolor.mjs` only if the face is cream, re-fit `trike-body.anchors.json` with `?markers=1`.

**Rev 5 (owner: body longer, NO side dents / wheel arches, NO wings / fins; H5 still had them):** `saturnH5` (¥8.6, spent) is superseded by job **`saturnH6`** (refs H3 + H5; prompt: longer ~1.5:1 loaf, smooth solid jelly, no hollows / arches / notches / contour lines, no wings / fins / flaps, keep pink face, tuft, striped band + pearl badge, cream quilted saddle) and Tripo **`saturnT1c`** (views `trike-body3-*`). Dispatch: `gh workflow run profileart-lab.yml --ref claude/solar-system-home-planets-ew766y -f task=saturn -f animals=saturnH6 -f max_yen=15 -f dry=0`; then `node scripts/profileart/saturn-split.mjs design/concepts/moon/profile-art/saturn-saturnH6.webp scripts/profileart/saturn-refs/views/trike-body3 row3 front,side,back`, commit, then `... -f animals=saturnT1c -f max_yen=60`. Ledger 290.28 -> ~299 (H6) -> ~345.4 of 400 (T1c). **For the later body swap:** the new GLB has no fins, so the lab / procedural parts must not add any; with no wheel arches the wheels are simply placed against the flanks (re-fit `trike-body.anchors.json`: longer body => seat, handlebar and wheel z values change; keep length 1.0 unit and re-measure width).

**Rev 6 (owner feedback 3: H6 is still a boxy rounded loaf):** the owner's reference is the scooter-like pink body in his H3 variant (`saturn-refs/refOwner3.jpg`): (1) the striped lilac / cream band with the pearl badge runs DIAGONALLY, rear high -> front low under the face; (2) the rear end tapers and points obliquely UP (small smooth pointed tail, part of the silhouette, not a fin); (3) the face / front is a slanted cowl (nose sloping down-forward), not a vertical wall; plus longer, no dents, no wings. Job **`saturnH7`** (refs: owner picture + refH3 only; H5 / H6 deliberately NOT used) and Tripo **`saturnT1d`** (views `trike-body4-*`) are prepared. Dispatch: `gh workflow run profileart-lab.yml --ref claude/solar-system-home-planets-ew766y -f task=saturn -f animals=saturnH7 -f max_yen=15 -f dry=0`; split: `node scripts/profileart/saturn-split.mjs design/concepts/moon/profile-art/saturn-saturnH7.webp scripts/profileart/saturn-refs/views/trike-body4 row3 front,side,back`; then `-f animals=saturnT1d -f max_yen=60`. Ledger ~299 -> ~308 (H7) -> ~354 of 400 after T1d (H6 / T1c are superseded: do not run T1c). In the scooter body the wheels are real (front tucked under the cowl, large rear wheels outside the body), the stripe must stay on the GLB texture.

**Rev 7 (owner on H7: wheels need recesses):** H7 (¥8.6, spent) has the right scooter body; the owner wants SHALLOW SMOOTH wheel wells at the REAR flanks (rear wheels tuck in, as in the H3 reference) and a small CHIN recess under the face for the front wheel (the earlier "no dents" meant only the odd contour hollows / wings). Job **`saturnH8`** (refs: owner picture, refH3, refH7; prompt = keep H7 exactly, only these two recesses, still no wings / fins) and Tripo **`saturnT1e`** (views `trike-body5-*`) are prepared; T1d is superseded (do not run it). Dispatch: `gh workflow run profileart-lab.yml --ref claude/solar-system-home-planets-ew766y -f task=saturn -f animals=saturnH8 -f max_yen=15 -f dry=0`; split `node scripts/profileart/saturn-split.mjs design/concepts/moon/profile-art/saturn-saturnH8.webp scripts/profileart/saturn-refs/views/trike-body5 row3 front,side,back`; then `-f animals=saturnT1e -f max_yen=60`. Ledger ~309 -> ~318 -> ~364 of 400. With real wells the wheel anchors go INTO the wells (axle at the well centre, wheel bottom at `groundY`).

### Asset status rev 8 (2026-12-29): the trike body is now the H8 scooter (Tripo `saturnT1e`)
`public/saturn/trike-body.glb` is replaced by the Tripo model made from the owner-approved H8 turnaround (¥46.5, `spent-saturn-model-saturnT1e.json`; the earlier jelly-blob body T1 is retired): 5886 tris / 1 draw / 1024 JPEG / 243 KB, one piece, 0.52 wide x 0.45 high x **1.0 long**, front +z (raw front was +x: `--axis 1 --yaw -90 --sym 1 --tris 6000`, mirror error mean 0.31 % / max 4.7 %, the pointed tail is kept), pink face (no recolour needed), diagonal lilac / cream band with a pearl badge on each flank, quilted cream saddle, tuft, shallow rear wheel wells and a chin recess, NO fins. Anchors (`trike-body.anchors.json`, `groundY` -0.05): seat (0, 0.40, -0.13); wheels front (0, 0.09, 0.37) r 0.14 / w 0.12, rear (+-0.22, 0.15, -0.25) r 0.20 / w 0.12 (in the wells); handlebar (0, 0.49, 0.20) span 0.44, grips (+-0.22, 0.46, 0.13); horn base (0, 0.51, 0.20) mouth r 0.16; headlamp (0, 0.50, 0.27) r 0.055. Procedural parts as in rev 4 (soft cocoa-rose tyres, 5 draws / 9.3 k tris for the whole trike). **Sunglasses:** the same `public/lab/rider/bati-glasses.glb` as the Jupiter / Mercury / Moon Bati, `GLASSES_TUNE.trike` (ex 0.21, ey 0.50, er 0.125, tilt 0.55, push 0.1; `attachGlasses(root, 'trike', {}, [bodyMesh])` measures the BODY only), lab `?glasses=0` turns them off. Rider on it: `MOUNT_TUNE.trike.height` 0.95 (the body is smaller now). Pictures: `saturn-assets/scooter/`. Open: the glasses plane is flat on a slanted face (a little proud in the side view); the pointed tail is stiff for the fox tails (they fan up over it); no device measurement.

**Rev 9 (owner: tyres looked chipped and too big; horn must come out of the white lamp, no curved pipe):** (1) **Tyres** are now complete from every side: a 7-point rounded tyre profile with a 32-block TREAD STRIP (second band of the wheel texture, 256 x 288), closed label discs on BOTH sides, a brass hub flush with the faces, ONE double-sided material; edge colour cocoa (`#8a6070`) so they never read as a pink block. All three wheels are about 22 % smaller: front r 0.11 / w 0.10 at (0, 0.06, 0.38), rear r 0.155 / w 0.10 at (+-0.22, 0.105, -0.25), wheel bottoms still on `groundY` -0.05 (checked front, side, rear, top, 3/4, low and the race view `?views=race`). (2) **Horn**: the goose-neck pipe is gone; the 8-petal scalloped bell grows straight out of the pearl lamp through a short brass collar on top of the lamp ring (`horn.pos` = the lamp's top, (0, 0.552, 0.268)); the handlebar, stem and grips are unchanged and the rider's hands still reach them. (3) **Glasses**: `GLASSES_TUNE.trike` = ex 0.21, ey 0.50, er 0.125, tilt 0.45, push 0.22 (lenses follow the slanted face, no longer proud of it; the flat frame is inherently edge-on in a pure side view, the temples reach the face). Shared API unchanged (`accessories()` keeps its signature; `neck` is ignored).

### Budget: Saturn art cap (owner total ¥400, already set in the ledger/jobs file)
- Ledger today: **¥64.11 spent**; `spent-saturn.json` and `saturn-jobs.json` now carry **`totalCapYen` 400, `perRunCapYen` 100** (the owner's Saturn budget, matches the ¥400 per-planet cap in DECISIONS-LATEST). So no cap raise is needed; this section sets how the ¥336 left is split. `approved` stays false in the committed file; the coordinator flips it per run.
- **Tranche 1, concept images, already queued as 9 jobs (≈ ¥77 at ¥8.6 est., ledger average ¥9.2 so ≈ ¥83)**: batch 1 `saturnH1/H2/H3` (Bati-trike sheet, orthographic hero views, rider on trike), `saturnI` (orb with avatar icon inside, glass bubble on a brass base), `saturnN` (gameplay still); batch 2 `saturnJ` (gramophone house, front/side/back/top for Tripo), `saturnK` (mini favourite-record plaza), `saturnL` (course kit: road pieces), `saturnM` (sky). These cover A1-A5, A7, A8 art needs; asset A6 and the rest need no image.
- **Tranche 2, 3D (only after the owner picks from tranche 1): two Tripo models**, trike body ≈ ¥46.5 and gramophone house ≈ ¥46.5 = **≈ ¥93** (memo's older ¥66 each is the upper estimate = ¥132). A re-roll needs fresh approval. Optional third (ring sofa for Showtime, ≈ ¥46.5) is NOT needed for this loop.
- Expected total Saturn art: ¥64 + ≈¥83 + ≈¥93-132 = **≈ ¥240-280**, inside ¥400, leaving ≈ ¥120-160 buffer (re-rolls, an orb-with-icon second pass, audio if the owner approves). Everything else is C0.
- **Recommendation**: do not run all nine at once; run batch 1 (≈ ¥43), get the owner's pick of the trike and the orb, then batch 2 (≈ ¥34), then Tripo. Guard in `saturn.mjs` stays (explicit `ANIMALS=` ids). **Nothing was run or edited in this task** (no spend).

> Script check: after the move the images are `design/concepts/saturn/saturnA.webp`..`G`; `saturn.mjs`'s `made()` originally looked for `FINAL/saturn-<id>.webp` (= `saturn-saturnA.webp`), which would no longer match. It now also checks `FINAL/<id>.webp` (all 7 jobs report "made"), and the `@jobid` reference resolver looks in both places.

---

## (d) Tech / data

### d1. Core
- **Kinds/media**: add `voice` to `MAIN_MEDIA` in `C/works/create.ts` (`{kind:'audio', role:'audio'}`), a per-kind rules table beside `planetOfKind` in `T/planets.ts` (`kindRules.voice = {mainMedia:'audio', maxSeconds:60, maxBytes:~2 MB (60 s mono ~64 kbps ≈ 0.5 MB, cap 4x)}`), the probe reads duration at upload (core validates, never converts, DECISIONS #6; the app export decides the file). `releasedPlanets` gains `'saturn'` **behind a per-planet server flag, default closed** (D11: no tiers designed). Core tests currently expect `PLANET_NOT_OPEN` for Saturn (`C/test/plaza.test.ts`): they flip under the flag.
- **Orb feed endpoint** (new): `GET /v1/planets/saturn/orbs?mode=home&cursor=<opaque>&rows=6` (**`mode=visit&host=<userId>` / `genre=<word>` belong to the deferred expedition phase**). Returns `{ rows: [{ rowId, orbs: [ {workId, source:'friend'|'oshi'|'recent', author:{userId, displayName, avatarSpec}, postedAt, flyingLeftMs, durationMs, sizeClass:1|2|3, tint, caption?} x3 ] }], cursor }`. The audio URL is NOT in the list; it is fetched on pick (`GET /v1/works/:id/audio` signed, short-lived), so unpicked orbs cost no bandwidth and blocked/expired voices cannot leak.
  - **Composition**: the rules of b3 (slot plan rotation F-O-R, author round-robin, three recency bands, seeded shuffle, exclusions). Implemented as a pure function `composeRows(pools, seed, seen)` (unit-testable, clock injected like `flyingSince(now)`), fed by three queries: mutual friends' voices (`friendships` mutual, same as `listPlazas`), oshi pool, recent public pool, all `posted_at > flyingSince(now)`.
  - **88 h window**: `flyingSince(clock())`, the same arithmetic as `T/flying.ts` (87:59 in, 88:00 out). A voice that expires while its orb is on screen finishes normally (grace until pick is resolved; the audio URL check uses a 5 min grace).
  - **visit mode (deferred phase)**: genre pool (public random) or, via the friend button, that friend's voices (`flying` first, then the inside list <= 88), `mayEnter(relation, friendsOnly)` enforced, blocked pairs never see each other.
  - **Rate/cost**: rows are small JSON; ~1 query set per cursor page (6 rows = 18 orbs max); cacheable per (viewer, seed bucket) for 60 s.
- **New data**: `saturn_seen(viewer_id, work_id, action 'heard'|'skipped', at)` with an 88 h TTL sweep (or computed filter); **`works.genre`** (nullable word, the genre chosen by the poster at posting time; a voice carries its genre, Q3) so a favourite record can show its genre pool and the 推し slot can match. **No stamps table (D17).** No ranking fields anywhere. The genre vocabulary: owner's examples are food, pets, 愚痴, リタイ... while the code has 8 placeholder words (朗読 / ASMR / アフレコ / 声劇 / モノマネ / ナレーション / 早口ことば / ボイスメモ); **the final 8 genre words still need to be fixed with the owner** (list kept in `oshiWords`, easy to swap).
- **BUILT (Phase 1 server, see the status block)** with these exact decisions:
  - **Per-kind rules** (`T/planets.ts` `kindRules`): voice = main file audio (role `audio`), `maxSeconds` 60, `maxBytes` 2,000,000, mimes `audio/mp4 | audio/aac | audio/mpeg | audio/ogg` (the same containers as songs). They are checked **when the work is created**, from the already probed media (`media.meta.seconds`, `media.bytes`, `media.mime`): 61 s = 422 `BAD_MEDIA_PRESET` (`details.reason voice_too_long`), over 2 MB = 413 `FILE_TOO_LARGE`. The generic upload preset (30 min) is untouched, so the same upload can still be a song. Price: the existing 0/8 rule applies unchanged (nothing for Saturn is for sale in v1).
  - **Genre**: `works.genre` nullable text, CHECK = the 8 ids and only on `kind='voice'` (the DB does not force it, because older fixtures insert voices without one; the API does): a new voice without a pick gets `murmur` (ひとりごと); a genre on any other kind is a 400; the author may fix it with `PATCH /v1/works/:id/genre` (the voice keeps its place and its 88 h). `WorkDto.genre` is returned for voices only (art / songs are unchanged byte for byte); `MediaDto` for a voice is the existing `{t:'voice', src, sec}`.
  - **Moderation hook / known gap**: `checkNewWork` now also receives `kind`, `genre` and an optional `transcript`. There is **no speech-to-text**, so a voice's audio is never machine-checked (like song lyrics today: only title and tags are seen) and every new voice is `ok`. The safety net is human: report (a voice with an OPEN report is withheld from the feed until its report leaves `open`: reviewed / dismissed / actioned), block (either direction hides it), the admin queue (the existing `reports.work_id` flow), plus the ぐち rule text on the web. A transcript check plugs into `checkNewWork` (return `held`) without changing a caller.
  - **Gate**: `SATURN_ENABLED` (default false) -> `openPlanetsOf(cfg)` -> `isPlanetOpen(planet, extra)` used by work create / post / read, the plaza routes (`assertReleased(planet, extra)`) and all Saturn routes. **No age tiers exist anywhere in this slice** (D11).
  - **Orb feed** `GET /v1/planets/saturn/orbs?mode=home&cursor=&rows=` (`rows` 1-6, default 6; only `mode=home`, anything else is a 400; the expedition's `visit` / genre modes are the deferred phase). Answer `{ rows:[{ rowId, orbs:[OrbDto x1-3] }], cursor }`; `OrbDto = { workId, source:'friend'|'oshi'|'recent', author:{userId, displayName, avatarSpec|null}, genre, durationSec, postedAt, flyUntil, sizeClass:1|2|3, mediaUrl }` (all epoch ms; `flyUntil - now` is the 88 h remaining). `avatarSpec` = `avatarSpecOf({animal: avatarId, colour: memberColor, look: avatarLook})` for animal avatars, **`robe` is not included yet** (there is no robe column until `avatar_robe` lands; add it to `loadCandidates` then), `null` for other avatars (the web draws the silhouette). `mediaUrl` = the same public-base + storage-key URL every work uses (R2 public bucket): **the signed short-lived `GET /v1/works/:id/audio` of the design is NOT built**; until it is, an unpicked orb's file URL is visible to the app (a posted voice is public inside its 88 h anyway). A calm end state is `cursor: null` with fewer rows (or none).
  - **Text with every voice (owner OK 2026-12-29: 「マイ土星の声に文字の項目を足して良い」)**: a voice ALWAYS carries a short text that the card and the orb show with it. No migration: it lives in the version payload (`work_versions.payload.text`, next to `sec`). `POST /v1/works` (kind `voice`) takes `text` (at most 140 characters, 400 above; sanitised: control / zero-width characters out, whitespace folded, trimmed); empty or missing = the genre's calm default (`VOICE_DEFAULT_TEXT`, e.g. ひとりごと -> 「ひとりごと、ぽつり」), so an orb never has an empty text; a voice stored without text (older rows) also reads as the default. `text` on any other kind is a 400. Returned as `text` on every `OrbDto` and as `media.text` of the voice `WorkDto`. The text is NOT moderated by a machine (same gap as titles/lyrics); the report flow covers it. Editing the text after posting is not built.
  - **Who is eligible** (SQL, `C/saturn/feed.ts`): `kind='voice'`, posted within 88 h (`posted_at > now - 88 h`), not taken back / deleted / `held`, author active, not the viewer, no block in either direction, **no open report**, audio file ready, not in `saturn_seen` for this viewer, and for a stranger the author's plaza open to strangers (`mayEnter` with the under-15 forced ダチのみ). Pools are bounded and read per recency band in a seeded order (`md5(id || seed)`), never by any popularity field.
  - **Composition** = the pure `composeRows(now, candidates, seenSet, seed, viewer, opts)` (`C/saturn/compose.ts`): 3 lanes per row; slot plan rotates F-O-R, O-R-F, R-F-O by absolute row number; friend = mutual ダチ only; 推し = the viewer's followed genres (any author); recent = strangers, **max 1 per row while a friend / 推し voice can still fill a lane**; an empty slot falls back (friend, then 推し, then recent) and when only strangers exist they fill the lanes (a documented relaxation: lanes are never empty); ぐち never comes through the strangers' slot (a stranger's ぐち reaches only viewers who follow ぐち); author round-robin (fewest orbs so far first, never twice in a row, at most 1 per author per 3 rows, kept across pages); three recency bands (0-8 / 8-40 / 40-88 h) get equal shares; picks are drawn with a seeded generator (seed = viewer id + 3 h bucket). Inputs are only author, genre, time and the friend flag: no like / play / follower field exists.
  - **Paging**: the opaque cursor carries the seed bucket, the rows served (slot rotation), the ids served this session (capped at 150) and the authors of the last two rows; a reload without a cursor gives the same road within a 3 h bucket.
  - **`saturn_seen(user_id, work_id, action heard|skipped, seen_at)`**: one row per viewer and voice; a skipped row can become heard, never the other way. Rows older than 100 h (88 h + 12 h) are swept opportunistically on each write (`sweepSeen` is there for a job); the 88 h limit itself is computed from `works.posted_at`. `POST .../orbs/:workId/seen {action?: 'skipped'|'heard'}` only remembers; **`POST .../orbs/:workId/picked`** (send it when the orb is picked: the voice plays AT ONCE, like a Mario Kart item, and is consumed) and **`POST .../orbs/:workId/heard`** (it played to the end) both only remember (`saturn_seen` action `heard`; answer `{heard:true}`; NEVER collect; owner change 2026-12-29: no auto-collect; if the user does nothing the voice simply vanishes after a few seconds and is not collected). **`POST .../orbs/:workId/collect` is the explicit second tap**, also valid WHILE the voice is still playing: it collects through the existing Bluena `collectWork` (so not your own, not for sale, a stranger's ダチのみ plaza stays closed), idempotent, and answers `{collected, already, reason?}`. It is allowed for a voice the viewer picked (or heard) within the last 10 minutes: a purely technical grace for network lag / app suspend, **not a product deadline**, and the voice's own 88 h is irrelevant once it is picked; otherwise 409 `STATE_CONFLICT` (`details.reason not_picked`), unless it is already on the shelf (then `already:true`, so retries are safe). A full bag or shelf (`BAG_FULL` / `SAVED_LIMIT`) does not fail the call (`collected:false` + `reason`; the voice stays consumed). Needs `COLLECT_CORE_ENABLED` (else `FEATURE_DISABLED`); `picked` / `heard` do not. Dedupe: heard / skipped = not offered again; collected = in Bluena. Skipping never collects. The Bluena shelf shows a kept voice as `kind:'voice'`, `planet:'saturn'`, `audioUrl`.
  - **推し genres**: `saturn_oshi_genres(user_id, genre)`, `GET/PUT /v1/me/saturn/oshi-genres` `{genres:[ids]}` (PUT replaces the set, a repeat counts once, at most 8, always answered in the fixed genre order). Account purge deletes a member's rows of both new tables.
- **Collect/send** unchanged (`C/bluena`, chat work-card); the web "send/post" caller (CONSISTENCY-PLAN G11) is a prerequisite shared with every planet.

### d2. Client scene architecture (planet template)
Data-driven per `new-planet-recipe.md`; Saturn is `PlanetConfig` + a world painter + one ride controller:
```
W/components/planet/dunes/            (stub exists)
  DunesWorld.ts      ground dunes, rock mesas (instanced), sky cards + ring mesh, fog, light (warm, matte)
  RecordGround.ts    lathe disc(s), groove tile, label ring, spin; used by My Record and 推しレコード
  GramophoneHouse.ts house GLB + code-driven horn sway, tonearm boardwalk, door
  OshiRecords.ts     8 mic-cottage records (procedural), pennants, word flags
  CourseRoad.ts      (DEFERRED) spline ribbon chunks for the expedition; piers/posts/pennants instanced
  RaceCamera.ts      sky <-> chase camera rig (b8): scalar t, ease, FOV, bank, reduced-motion
  OrbField.ts        instanced shells + stands + avatar-icon atlas; pick/pop/drift animations
  Drive.ts           rails controller: plate enter/exit detection (hysteresis), lane change, cruise, coast, magnet pick, input (tap/swipe/hold)
  TrikeRider.ts      createMount('trike') + createRider() from W/lib/rider; hero live, others baked sprites
W/components/planetTemplate/saturn/  VoiceCard (avatar icon + waveform ring), toasts (DOM); expedition picker deferred
W/lib/planet/planets.ts              PLANETS.saturn: world.style 'dunes', rider.form 'trike', ride {lanes:3, cruise:9, rowGap:45, camera:'sky-chase'}, available flag
```
- Orb icon pipeline: feed gives `avatarSpec` -> `avatarThumb(spec, 128, {framing:'head'})` (queued by `BakeQueue`, memory+Cache API, key includes animal/colour/look/robe) -> packed into the orb atlas via `copyTexSubImage`/canvas atlas (ImageBitmap -> `texSubImage2D`); the queue is warmed one page ahead so icons exist when rows spawn; pending = silhouette. Needs the single avatar loader (CONSISTENCY-PLAN G3) so riders and icons are one source of truth.
- Player: generalise `lib/planet/songPlayer.ts` into the timed-media player with mode `full-on-tap` (+ `sample` for teasers) and the waveform-ring canvas.
- Rider: add `trike` to `MOUNT_TUNE`/`createMount` (seat on the saddle, `seatZ`, footrest anchors, handlebar hand anchors); pose `ride1-trike`; QA with `clipCheck` for all 8 animals (tails, hems) before Tripo is paid for, using the placeholder trike.

### d3. Performance budgets
Target (owner): **<= 45 draws, <= 80k triangles**. Planned (phone/iPad portrait, My Course):
| Part | Draws | Tris |
|---|---|---|
| sky (card + rings) | 2 | 2k |
| dunes + mesas + trees (instanced) | 3 | 8k |
| round record + 8 oshi records + discs | 3 | 4k |
| gramophone house + horn | 2 | 6k |
| oshi cottages + pennants + flags | 3 | 4k |
| orbs (shells + stands + icon atlas), <= 9 visible | 3 | 6k |
| hero trike (body, 3 wheels, horn/lamp) | 4 | 5k |
| hero rider (skinned animal, RIDER §7) | 1 | 11.5k |
| crowd on trikes (baked sprites, <= 12) | 1 | 0.1k |
| road/lane markers, posts | 2 | 2k |
| **Total (target)** | **~24** | **~49k** |
Expedition (deferred) swaps the dunes/oshi/house for 2-3 road chunks (+~4k each), keeping totals under budget. Crowd = baked sprites (RIDER §7: 2 live + rest baked rule; here only the hero is live). Measure on a real iPad (not done for any planet yet); `rider/crowd-budget.json` is the reference harness.

### d4. Build order (with dependencies) — MY SATURN FIRST (D15)

**Phase 1: MY SATURN (build now, in this order)**
0. **Prerequisites (other tracks)**: Jupiter/Mercury wired end to end (web 飛ばす action + Bluena item shape, CONSISTENCY-PLAN G8/G11); the single avatar loader + `avatarThumb` in production use (G3); the rider look approved on an iPad (RIDER D1); shared template extraction (kind rules table, timed-media player, per-planet gate flag) proven on Mercury; 88 h lifecycle e2e (W5).
1. **Core voice kind** (**DONE, server, 2026-12-29**): `kindRules`, `MAIN_MEDIA.voice`, 60 s duration probe, `works.genre`, planet flag (default closed); tests (create, caps, genre, `PLANET_NOT_OPEN` when closed). *(needs 0)*
2. **Home orb feed + seen table** (**DONE, server, 2026-12-29**): `composeRows` pure function + `GET /v1/planets/saturn/orbs?mode=home` + `saturn_seen`; clock tests (87:59/88:00, blocked, friends-only, strangers in recent slot, round-robin, band shares, no repeats). *(needs 1)*
3. **Scene shell with placeholders**: `DunesWorld`, `RecordGround` (round record + 8 round 推しレコード), placeholder trike (3 discs + capsule) + rider pose on it (`trike` form, clipCheck for 8 animals, iPad approval of the seat). *(needs rider track; parallel with 2)*
4. **RaceCamera + Drive**: plate enter/exit -> sky <-> chase transition, lanes, cruise, magnet pick, reduced-motion path; tune on a real phone (b8 offsets). *(needs 3)*
5. **OrbField with avatar icons** against a fake feed, then the real feed; atlas + fallback; perf sample at chase camera. *(needs 2, 3, avatarThumb)*
6. **Voice card + collect-on-second-tap + send** (timed-media `full-on-tap`, waveform ring, swipe skip, Bluena toast, 60 s cap). *(needs 4, 5, player)*
7. **My Record look**: swap the placeholder for the gramophone house (concept batch 2 J, then Tripo) + mic-cottages + evening mood (image E). *(art in parallel with 4-6; needs owner's pick)*
8. **Trike Tripo swap**, sky rings mesh, audio. *(needs tranche 2 approval)*
9. **Gate + QA for My Saturn**: `planet-check --planet saturn`, perf on iPad, e2e (post a voice with a genre from a second user, +87:59/+88:00, pick, collect, send), then legal items (PLANETS memo §5) before any real opening.

**Phase 2: EXPEDITION (DEFERRED, owner: think about it only after My Saturn is done)**
10. Design pass first (genre-record roads, friend-button entry, take-off/landing, destination house per image G), then `CourseRoad` chunks, `mode=visit` / genre feed, friend "このダチの レコードへ いく" button (profile/friend list/chat), crowd sprites, race camera on the road. Not scheduled; no code until the owner opens this phase. Venus follows after (shares player/template).

### d5. MY SATURN v1 scope (what ships first)
**In v1** (checklist):
- [ ] My Saturn world: sky with rings, dunes, ONE big round My Record with gramophone house, 8 small round 推しレコード (genre words) with mic-cottages, evening mood (E) as time-of-day option
- [ ] Bati-trike (placeholder first, final model later), the user's animal riding it
- [ ] Automatic mode switch: sky camera <-> low chase camera on entering/leaving a record (b8), reduced-motion option
- [ ] 3-lane orb rows along the groove lanes; auto-pickup with magnet; tap-orb assist
- [ ] Orbs show the poster's avatar icon inside (atlas, silhouette fallback)
- [x] (server only) My Course feed: mutual ダチ + 推し(genre) + recent (strangers allowed, 1 per row), 88 h window, author round-robin, no repeats (`saturn_seen`): `GET /v1/planets/saturn/orbs`
- [ ] Voice card (icon, name, waveform ring), play to the end (<= 60 s), collect to Bluena only on an explicit second tap, swipe/つぎへ skip, send to a friend
- [x] (server only) Poster picks a genre when posting a voice: `genre` in `POST /v1/works` (default `murmur`); the picker UI is the web's
- [ ] Budgets: <= 45 draws, <= 80k tris, no post-process

**NOT in v1**: expedition (genre roads, friend-record visit button), crowd of other riders, stamps/reactions (none planned), age gating, optional stranger on/off switch (only if it turns out a trivial client flag), ranking of any kind.

**Dependencies for v1**: (1) placeholder trike + rider `trike` mount; (2) `avatarThumb` + avatar loader for icon orbs; (3) core `voice` kind with 60 s cap and `works.genre`; (4) feed endpoint for My Saturn only (friends + 推し(genre) + recent incl. strangers, 88 h window, `saturn_seen`); (5) timed-media player + Bluena collect/send path; (6) the final 8 genre words from the owner.

---

## (e) Owner answers (FINAL, all DECIDED 2026-12-29)

| # | Question | Owner's answer | Status |
|---|---|---|---|
| Q1 | Which Bati-bike? | The **right-hand F design** (brass flower horn + pearl headlamp), as a **3-wheeler (1 front, 2 rear)** | **DECIDED** |
| Q2 | "Followed friends" = ? | **Mutual ダチ only** (no one-way follow) | **DECIDED** |
| Q3 | 推し = ? | The poster's **GENRE at posting time** (e.g. food, pets, 愚痴, リタイ..., the 8 genre words); a voice carries its genre | **DECIDED** (final 8 words still to be fixed, see d1) |
| Q4 | Stamps/reactions? | **None at all for now**; removed from this spec; nothing like it is planned in the app | **DECIDED** |
| Q5 | Expedition destinations | Basically **public random**; to go to a friend's record, tap that friend and a "go to this friend's record" button appears; on expeditions **genre records** appear, not individual people's records | **DECIDED** (phase deferred, b6) |
| Q6 | Orb name | **ボイス玉** on screen (no ころりん) | **DECIDED** |
| Q7 | Strangers' "recent" slot | Include by default (expeditions are mostly strangers anyway); users who dislike it stay on their own My Saturn; settings switch only if cheap | **DECIDED** |
| Q8 | Clip cap | **60 s** | **DECIDED** |
| Q9 | Art money | Budget **¥400**; spend what is needed for quality (batch 1 done, batch 2 then Tripo after owner picks) | **DECIDED** |
| Q10 | Age gating | **Deferred until after the app is complete** | **DECIDED** |
| Q11 | Evening mood | **Image E** | **DECIDED** |
| Q12 | Play/camera (new) | Auto race mode on the record with a low chase camera; back to sky camera when leaving the record (b8) | **DECIDED** |
| Q13 | Priority | **My Saturn first**; expedition after (d4) | **DECIDED** |

No open owner questions remain for My Saturn v1 except the final 8 genre words (a content list, not a blocker for building: placeholder words stay until then).
