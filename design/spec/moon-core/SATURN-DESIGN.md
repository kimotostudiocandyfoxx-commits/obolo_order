# SATURN-DESIGN: 土星 (voice planet), decision-ready spec

Status 2026-12-29. **Design only: no code, ¥0, no paid generation.** Consolidates the owner's Saturn decisions after reviewing the 7 concept images (owner: 「めちゃくちゃいい感じ」). It builds on, and where stated overrides, `PLANETS-SATURN-VENUS.md` (inventory, gaps) and `../planet-saturn.md` (world, frame, template rules). Paths: `W/` = `apps/web/`, `C/` = `apps/core/src/`, `T/` = `packages/core-types/src/`.

Concept images (moved here, owner-reviewed): `design/concepts/saturn/saturn{A..G}.webp` (all 1536-px class paintings, ledger `design/concepts/moon/profile-art/spent-saturn.json` = ¥64.11 of ¥80).

| Image | What it shows | Role in this spec |
|---|---|---|
| A | My Saturn from above: big round My Record with gramophone house, 8 small pastel round favourite records with mic-cottages, riders on Bati circling, a long course far away, sky rings | **Layout reference (decided)** |
| B | rear view of a rider on a Bati-bike on the round record | drive-camera reference |
| C | My Record portrait: honey-wood gramophone house, scalloped brass flower horn, tonearm boardwalk, mic-shaped friend houses, pennants, orbs scattered | **My Record design (decided)** |
| D | close-up of pearly orbs in 3 lanes (floating, soft shadows below, sound-wave glyphs inside), rider reaching for one | orb placement/lanes reference; glyphs replaced by avatar icons; the brass stands come from G |
| E | warm sunset variant of A | optional time-of-day mood |
| F | design sheet of two Bati-bikes | **Bati-bike source (decided, see note)** |
| G | expedition: long bending record road on bridges with loops, pennants, orbs on brass stands, far gramophone house with friends' faces in glass bubbles | **expedition course reference; the face-in-bubble on brass base at the far house is the orb-with-icon reference** |

**Note on F (please confirm):** the owner wrote "F's left design" with the brass flower horn on the handlebar and a pearl headlamp. In the file, the design WITH the horn and pearl headlamp is the **right-hand** one (the left one has small fluffy wings and a curl on the forehead and no horn). This spec follows the described features (horn + pearl headlamp, no wings), i.e. the right-hand design. See Q1.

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
| D7 | **Voice orbs (ボイス玉)** sit on the track like image D: pearly orbs on small brass stands, **3 across in lanes**; pick 1 of 3 and its voice plays. **Each orb shows the poster's ICON (avatar head) INSIDE the orb** (little character faces in glass bubbles on brass bases, as in image G's far house) | owner | decided |
| D8 | My Course content = followed friends + 推し (favourites) + recent voices within **88 h** | owner | decided |
| D9 | Saturn is a **voice** planet. Collect = tap; the voice plays to the end, then **auto-collects into Bluena** (swipe = stop and skip, not collected) | DECISIONS §3, R-PLAY-12, owner | decided |
| D10 | Send to a friend = the existing Bluena work-card in chat; creators never see who collected; no ranking anywhere | DECISIONS | decided |
| D11 | **First-launch age gating is deferred until the app is complete.** This spec designs NO age tiers. (The adult-only first launch recommended in PLANETS memo §5/Q1 is superseded; keep only the existing per-planet data gate flag, default closed.) | owner | decided |
| D12 | Frame stays the mic-grille ring (not a record); the record is a world object | planet-saturn.md §4 | unchanged |
| D13 | Kororin (old voice-ball character) is retired from the product; the new item is called ボイス玉 | PLANETS memo Q13 (see Q6) | recommended, confirm |
| D14 | Saturn art budget = ¥400 total (ledger ¥64.11 spent); concept batches first, Tripo models gated separately (see (c)) | owner / coordinator | decided (split is a recommendation) |

---

## (b) Game design

### b1. Loop (one session, ~5-10 min, no fail state, no score, no timer)
1. **Arrive** (warp or from the Moon, same landing as Jupiter/Mercury) on My Saturn (image A). The user's animal sits on their Bati-bike beside the house door.
2. **Drive**: tap "はしる" (or just tap anywhere); the trike rolls onto the round My Record and auto-runs round it. The ride is on rails (a groove = a lane).
3. **Rows of orbs** come up ahead: **3 orbs across** (3 lanes). The player nudges to a lane and rolls through the orb they want.
4. **Playback card** opens from the orb (see b4). The voice plays to the end, then **auto-collects into Bluena** with a quiet toast. Swipe = stop and skip (not collected).
5. The other two orbs of that row drift away softly (they may come back later in another row; nothing is "missed").
6. The next row appears after the card closes + ~2 s. Repeat.
7. **Optional**: ride out to a favourite record (推しレコード) to hear its genre; or take the **expedition** to another person's place (b6). End any time with the back button; nothing is lost.

### b2. Controls (portrait, one hand, thumb zone)
- Speed is automatic (cruise). No steering of the circle: the record is the road.
- **Lane change**: tap the left third / right third of the lower half of the screen (one lane per tap), or swipe left/right anywhere. The middle third is "stay". Lane change eases over ~0.35 s and **snaps**: if the player does nothing the trike keeps its lane and the nearest orb is picked up by gentle magnet (radius 0.6 lane) so nobody can miss by timing.
- **Hold** (finger down 0.3 s) = coast slowly (accessibility, "ゆったり"); release = cruise.
- **Pick** = automatic when the trike reaches the orb; a tap on an orb also works (jump-assist: the trike drifts to that lane).
- Everything within the bottom 60 % of the screen; the card's skip is a swipe or the small bar at the top of the card (thumb-reachable alternative: a large "つぎへ" button).
- Honour reduced-motion: no camera shake, slower lane ease.

### b3. Orb pick rules: lanes, sources, 88 h window, ordering and fairness
**Eligible voices** (server decides, see (d)): `works.kind = 'voice'`, posted (`posted_at`) **within 88 h** (`isFlying`, `FLY_MS`), not taken back, `check_state` clean, author not blocked / not hidden by the viewer, author's plaza `friendsOnly` respected (`mayEnter`), not already heard by this viewer (collected or skipped) within the window, never the viewer's own voices (own voices are replayed from My Record's house, not as orbs).

**Sources and My Course mix** (per row of 3, a "slot plan" that falls back to any other source if one is empty, so lanes are never empty):
| Slot | Pool | Note |
|---|---|---|
| friend | voices of the viewer's mutual friends/ダチ (`friendships.status='mutual'`; "followed friends" = this graph, see Q2) | most weight |
| 推し | voices matching the viewer's oshi (8 oshi spots, genre word / favourite people, see Q3) | each favourite record also has its own mini-course of this pool only |
| recent | public voices of anyone else on Saturn within the window | discovery slot, **max 1 per row** |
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
- **End**: auto-collect, toast "ブルーナに あつめたよ", card shows 3 gentle actions: **おくる** (send to a friend = Bluena work-card sheet), **スタンプ** (reaction, b5), **つぎへ**. Closing with nothing is fine.
- One voice at a time, only after tap/pick. Never a crowd of voices; ambient bed is music-free wind + far choir hum.
- Audio failure / offline: orb shakes softly and returns; no error dialogs.

### b5. Collect, send, reactions
- **Collect**: the existing Bluena `collects` row (final, DECISIONS §3); folders as for art/songs; the creator never sees who.
- **Send**: voice card in chat via the existing work-card (plays inline, 60 s).
- **Reactions (no ranking)**: a small fixed set of soft stamps (e.g. ♡ ありがとう / 🎧 きいたよ / 😂 / 🌙) sent to the creator privately as a notification line. **No counts, no totals, no public display, no sort by reactions.** Whether the creator sees WHO stamped is a policy question (Q4; recommended: the stamper's icon is shown, since stamps are explicit, but collecting stays anonymous).

### b6. My Course vs expedition (hybrid)
| | **My Course (home)** | **Expedition (遠征)** |
|---|---|---|
| Ground | round My Record (big) + round favourite records, spinning; lanes = groove rings | **long bending record road** (image G): bridges, curves, loops, pennants, brass posts |
| Content | friends + 推し + recent <= 88 h (b3) | the HOST's voices: first their flying (<=88 h) ones, then works inside their My Record (<=88 oldest unpinned out), shown as orbs with the host's icon; the host's friends' faces appear in bubbles at the destination house as in G |
| Length | endless loop (closed circle), you stop when you want | finite: 8-14 rows (~60-90 s of driving + listening time), ends at the host's gramophone house, then "かえる" |
| Start | tap はしる | tap the far course in the distance (image A), or "えんせい" in the menu: pick a friend (friends first) or "ぐうぜん" (random public host); a short take-off flight (2-3 s) |
| Social | you and friends can be seen riding (sprites) | you are a guest: the host sees "だれかが あそびにきた" only if they are a friend (visit rules as for Jupiter/Mercury; `FRIENDS_ONLY` gate respected) |
| Rules | same lanes, controls, card, collect | same; friends-only plazas stay gated shells |
Recommended **both** (the owner's "両取り"): it keeps the cheap, always-ready round home (matches the wooden/round templates of other planets and the around-the-house oshi layout) and the fun long course only where it is a trip.

### b7. Pacing
- Cruise ~9 world units/s on a record of radius ~40 (a lap ~28 s); one row every ~5 s of road (~45 u) so ~5-6 rows per lap; rows stop spawning while a card is open.
- Voices avg ~20-30 s: a lap with 3-4 picks is ~2 min; a session is ~8-15 voices. After 20 voices in a row a gentle "ひとやすみ?" pennant appears (no lock).
- Expedition: ~90 s of road + listens; the road is generated in 2-3 chunks ahead of the trike.
- Difficulty is flat on purpose: no obstacles, no collisions, no fail.

---

## (c) Visual / 3D asset plan and budget

Cost classes (from the PLANETS memo): **C0** code/procedural ¥0; **C1** one 2D image ≈ ¥8-11 each at GPT-image high (ledger average ¥9.2); **C2** one Tripo GLB ≈ ¥46.5 (from recent runs; the memo's older ¥66 is the upper estimate); audio unpriced, owner approves.

| # | Asset | Source | Class | Rough ¥ | Depends on |
|---|---|---|---|---|---|
| A1 | **Round record world ground**: spinning lathe disc, groove ring tile (grooves = lanes), cream label ring in vertex colour, <= 600 tris | procedural + painted tile (existing `public/lab/planet/saturn/tex/c-ground.webp` or a procedural canvas tile) | C0 (opt. C1 for a groove tile) | 0 (opt. 9) | none |
| A2 | **Gramophone house** (image C): honey-wood cabinet cottage, round arched door, round window, brass knobs, turntable on top, **scalloped brass flower horn**, tonearm boardwalk; <= 6k tris | Tripo from image C. Needs a multi-view sheet first (front/side/back/top) so Tripo is not guessing the back. Alternative: procedural cabinet + lathe horn + only the horn as C0 (cheaper, less charming) | C1 + C2 | ≈ 9 + 46.5 (job J) | D3 |
| A3 | **Favourite records x8**: small pastel record discs, mic-shaped cottage each (ribbon, ball, condenser, headset...), pennants, door | procedural (lathe discs + per-mic code), merged 1-2 draws, <= 3k tris all | C0 | 0 | A1 |
| A4 | **Voice orb with avatar icon inside** | shell: 2-layer procedural icosphere (outer pearly translucent shell, ~320 tris, pastel tint per poster, subtle gradient/iridescent texture; **no glow/bloom**, matte-pearl); brass stand: lathe (~120 tris); **icon: `avatarThumb(spec, 128, {framing:'head'})`** (`W/lib/avatar/thumb.ts`, device-baked, cached, transparent) drawn on a camera-facing sprite quad INSIDE the shell (renderOrder before the shell, shell `depthWrite:false`, slight refraction offset by uv shift; fallback `avatarThumbFallback`: member-colour silhouette while the bake is pending). All visible orbs' icons are packed in ONE atlas texture (<= 16 cells x 128 px) so the sprites are 1 instanced draw; shells 1 instanced draw; stands 1 instanced draw. Concept first: 1 image (orb-with-icon, glass bubble on brass base, like G's far house) | C1 (concept) + C0 | ≈ 9 | thumb API; D7 |
| A5 | **Bati-bike TRIKE 3D**: chubby pink jelly body, brass flower horn on handlebar, pearl headlamp, saddle, 1 front + 2 rear record-disc wheels | design: re-do sheet F as a trike (+ orthographic front/side/back/top for Tripo). 3D: Tripo for the **body only** (wheel wells); wheels (3 discs, spinning), handlebar, horn, headlamp = procedural for animation. Reuse Bati face/materials (`bati-*.glb` pipeline, `createMount` in `W/lib/rider`) | C1 x2 + C2 | ≈ 20 + 46.5 | D5 |
| A6 | **Rider pose on the trike**: seated, hands on handlebar, feet on footrests, tail out the back | reuse the rider lab (`lib/rider/rider.ts`, `ridePose.ts`, `bakeRider.ts`): add a `trike` mount form (seat node, height field, IK foot plant, `clipCheck`); sprite bake for friends (`bakeRiderSprite`). Placeholder trike (3 discs + capsule) first so the pose work does not wait for Tripo | C0 | 0 | A5 placeholder, RIDER D1 iPad approval |
| A7 | **Expedition course**: long record road on a spline: extruded ribbon with groove tile along the length (UV = distance), bridges/piers, loops, banked curves; brass posts and pennant strings (instanced); chunked + streamed, 2-3 chunks live | procedural from `CatmullRomCurve3` + a few authored "tile pieces" (straight, bend, bridge, loop) | C0 | 0 | A1 tile |
| A8 | **Sky with rings** + dunes/mesa scatter: existing painted sky cards `public/ac/sky/saturn/c0..c6,plate` + a ring mesh (known gap G10) + instanced low-poly rock mesas and cypress | existing + C0 | C0 | 0 | none |
| A9 | **Others on trikes** (crowd): friends riding the loop | baked 2D rider-on-trike sprite atlas (RIDER §6), 1 instanced draw | C0 | 0 | A6 |
| A10 | **UI**: voice card, waveform ring (canvas), lane hint, stamps, pennant toasts | DOM + canvas, shared template | C0 | 0 | timed-media player |
| A11 | **Audio**: home bed (`design/bgm/saturn-home-source.mp3`, origin to record), wind/choir bed, trike hum, orb pick chime, card open/close | existing + (opt.) generation | audio | unpriced; owner approves | licence note (PLANETS memo Q11) |
| A12 | Optional: sunset time-of-day (image E) | recolour of the same assets (lights + sky card) | C0 | 0 | A8 |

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
- **Orb feed endpoint** (new): `GET /v1/planets/saturn/orbs?mode=home|visit&host=<userId>&cursor=<opaque>&rows=6`. Returns `{ rows: [{ rowId, orbs: [ {workId, source:'friend'|'oshi'|'recent'|'host', author:{userId, displayName, avatarSpec}, postedAt, flyingLeftMs, durationMs, sizeClass:1|2|3, tint, caption?} x3 ] }], cursor }`. The audio URL is NOT in the list; it is fetched on pick (`GET /v1/works/:id/audio` signed, short-lived), so unpicked orbs cost no bandwidth and blocked/expired voices cannot leak.
  - **Composition**: the rules of b3 (slot plan rotation F-O-R, author round-robin, three recency bands, seeded shuffle, exclusions). Implemented as a pure function `composeRows(pools, seed, seen)` (unit-testable, clock injected like `flyingSince(now)`), fed by three queries: mutual friends' voices (`friendships` mutual, same as `listPlazas`), oshi pool, recent public pool, all `posted_at > flyingSince(now)`.
  - **88 h window**: `flyingSince(clock())`, the same arithmetic as `T/flying.ts` (87:59 in, 88:00 out). A voice that expires while its orb is on screen finishes normally (grace until pick is resolved; the audio URL check uses a 5 min grace).
  - **visit mode**: host's voices (`flying` first, then the inside list <= 88), `mayEnter(relation, friendsOnly)` enforced, blocked pairs never see each other.
  - **Rate/cost**: rows are small JSON; ~1 query set per cursor page (6 rows = 18 orbs max); cacheable per (viewer, seed bucket) for 60 s.
- **New data**: `saturn_seen(viewer_id, work_id, action 'heard'|'skipped', at)` with an 88 h TTL sweep (or computed filter); optional `works.category_id` (nullable, the oshi category chosen at posting) so a favourite record can show its genre pool (Q3); stamps table `voice_stamps(work_id, from_user, stamp, at)` with no aggregate endpoint. No ranking fields anywhere.
- **Collect/send** unchanged (`C/bluena`, chat work-card); the web "send/post" caller (CONSISTENCY-PLAN G11) is a prerequisite shared with every planet.

### d2. Client scene architecture (planet template)
Data-driven per `new-planet-recipe.md`; Saturn is `PlanetConfig` + a world painter + one ride controller:
```
W/components/planet/dunes/            (stub exists)
  DunesWorld.ts      ground dunes, rock mesas (instanced), sky cards + ring mesh, fog, light (warm, matte)
  RecordGround.ts    lathe disc(s), groove tile, label ring, spin; used by My Record and 推しレコード
  GramophoneHouse.ts house GLB + code-driven horn sway, tonearm boardwalk, door
  OshiRecords.ts     8 mic-cottage records (procedural), pennants, word flags
  CourseRoad.ts      spline ribbon chunks for the expedition; piers/posts/pennants instanced
  OrbField.ts        instanced shells + stands + avatar-icon atlas; pick/pop/drift animations
  Drive.ts           rails controller: lane change, cruise, coast, magnet pick, input (tap/swipe/hold)
  TrikeRider.ts      createMount('trike') + createRider() from W/lib/rider; hero live, others baked sprites
W/components/planetTemplate/saturn/  VoiceCard (avatar icon + waveform ring), toasts, expedition picker (DOM)
W/lib/planet/planets.ts              PLANETS.saturn: world.style 'dunes', rider.form 'trike', ride {lanes:3, cruise:9, rowGap:45}, available flag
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
Expedition swaps the dunes/oshi/house for 2-3 road chunks (+~4k each), keeping totals under budget. Crowd = baked sprites (RIDER §7: 2 live + rest baked rule; here only the hero is live). Measure on a real iPad (not done for any planet yet); `rider/crowd-budget.json` is the reference harness.

### d4. Build order (with dependencies)
0. **Prerequisites (other tracks, do not start Saturn code before these)**: Jupiter/Mercury wired end to end (web 飛ばす action + Bluena item shape, CONSISTENCY-PLAN G8/G11); the single avatar loader + `avatarThumb` in production use (G3); the rider look approved on an iPad (RIDER D1); the shared template extraction (kind rules table, timed-media player, per-planet gate flag) proven on Mercury; 88 h lifecycle e2e (W5).
1. **Owner answers (e) + concept batches 1-2** (jobs H1/H2/H3/I/N then J/K/L/M): trike sheets, orb-with-icon concept, house multi-view; owner picks. *(no code dependency; can run now)*
2. **Core voice kind**: `kindRules`, `MAIN_MEDIA.voice`, duration probe, planet flag; tests (create, caps, `PLANET_NOT_OPEN` when flag closed). *(needs 0)*
3. **Orb feed + seen table**: `composeRows` pure function + endpoint + clock tests (87:59/88:00, blocked, friends-only, fairness: round-robin, band shares, no repeats). *(needs 2)*
4. **Scene shell with placeholders**: `DunesWorld`, `RecordGround`, placeholder trike + rider pose lab (`trike` form, clipCheck, iPad D1-style approval of the seat). *(needs 0 rider; parallel with 3)*
5. **OrbField with avatar icons** against a fake feed, then the real feed; atlas + fallback; perf sample. *(needs 3, 4, avatarThumb)*
6. **Drive + voice card + auto-collect + send + stamps** (timed-media `full-on-tap`, waveform ring, swipe skip, Bluena toast). *(needs 5, player)*
7. **My Record look**: swap placeholder for the gramophone house (Tripo, tranche 2) + 8 oshi mic-cottages + favourite mini-courses. *(needs concept pick; art in parallel with 5-6)*
8. **Expedition**: `CourseRoad` chunks, visit mode feed, take-off/landing, host house + friends' bubbles. *(needs 6; visit rules from Jupiter/Mercury plaza code)*
9. **Trike Tripo swap**, crowd sprites, sky rings mesh, audio, sunset mood. *(needs tranche 2 approval)*
10. **Gate + QA**: `planet-check --planet saturn`, perf on iPad, e2e (post a voice from a second user, +87:59/+88:00, pick, collect, send), then legal items L-V1.. (PLANETS memo §5) before any real opening. Venus follows afterwards (shares the player/template).

---

## (e) Open questions for the owner (recommended answers)

| # | Question | Recommended |
|---|---|---|
| Q1 | F: confirm the bike is the design WITH the brass horn + pearl headlamp (right-hand in the file), as a 3-wheeler. | **Yes** (follows the described features; wings stay off) |
| Q2 | "Followed friends" = the existing mutual ダチ list only, or a new one-way follow? | **Mutual ダチ only** (no new follow system, no follower counts) |
| Q3 | 推し = the 8 oshi genre words (朗読 / ASMR / ...) as they exist today, or favourite PEOPLE? | **Both, kept simple**: each favourite record is a genre word (existing), and a voice can carry that genre at posting time; favourite people are just friends. Revisit people-oshi later |
| Q4 | Stamps: does the creator see who stamped? | **Yes for stamps (explicit), never for collecting**; no counts |
| Q5 | Expedition host choice: friends first, plus a random public host ("ぐうぜん")? | **Yes**; friends-only plazas stay closed |
| Q6 | Orb name: ボイス玉 in UI, ころりん only as story nickname? | **Yes** |
| Q7 | Home My Course: should the user also see recent voices from strangers (the "recent" slot, max 1 per row)? | **Yes**, but only public/open plazas and the slot can be turned off in settings |
| Q8 | Clip cap 60 s on the card; longer voices play whole only in rooms. | **60 s** |
| Q9 | Art money: run concept batch 1 first, then batch 2, then decide the two Tripo models (≈ ¥93) after you pick? | **Yes** |
| Q10 | Age gating: confirmed deferred (no tiers here, planet flag stays closed until the app is complete)? | **Yes** |
| Q11 | Sunset variant (image E) as the evening mood of the same world? | **Yes**, free (lights + sky card) |
