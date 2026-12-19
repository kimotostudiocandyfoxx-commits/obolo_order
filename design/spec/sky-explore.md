# Sky exploration: finding new oshi outside the garden (draft, 2026-12-18)

The client's idea: outside the home garden, the player is lifted above the clouds, looks down on floating islands, and lands on one to find new posts and new oshi trees. This spec turns that idea into a buildable plan.
- Concept screens: `design/style-ac/planetmini/rounds/r67-sky-explore-*.jpg` (b70 design pass, b71 renders).
- Related specs: `world-style-w1.md` (look), `world-growth.md` (rings, 88 rule, vault), `trip-jupiter-simple.md` (home garden).

## 1. Flow
1. **Home garden.** The round garden plate has My Tree, the ring of up to 8 oshi trees in the front plaza, and friends.
2. **Step out.** The player flies onto the cloud sea past the rim. The main gate is the clear way out; the rest of the rim is soft and also works.
3. **Lift-off (about 2 s, skippable).**
   - A painted cloud puff bursts up and the camera pulls back and up.
   - The player rises above the cloud layer.
   - A few tiny silver paint-dab sparkles trail the wings (no glow).
4. **Sky (high altitude).**
   - Same controls as home (turn-then-go, thumb low on screen), but the flight height is fixed high and pitch is limited (no motion sickness).
   - The camera looks down at about 35–45°.
   - Islands float below. Each shows one big tree holding a big uchiwa with its category word.
5. **Land.**
   - Fly over an island and tap the **降りる** chip, or fly down into its cloud ring.
   - A short descent, then the island scene loads.
6. **Island.** The template is the same as home, so the player already knows it:
   - a big main tree in the centre (its fan has the category, e.g. ラーメン);
   - 8 smaller trees around it in a ring, one per sub-concept (e.g. 家系, 味噌, 豚骨…), each with its own fan;
   - the butterflies (posts) of each sub-concept gather around that tree.
7. **Actions on an island.** These reuse the home interactions:
   - **Tap a butterfly:** fly to it and view the post; tap twice to keep it in Bluena.
   - **Tap a tree:** opens the tree panel:
     - **推す** (push): follow this sub-concept; its posts start appearing as butterflies in your home plaza;
     - **持ち帰る** (take home): plant this tree in your home ring;
     - **閉じる**.
8. **Return home.**
   - The **home** token on the HUD (a short lift and glide back, with a fast-travel fade).
   - Or fly off the island edge (back to the sky), then home.

## 2. Data model
- **Island** = one category (`categoryId`), e.g. ramen, kpop, games, cats, music, anime, travel, sports. It has:
  - its display word for the fan (2–4 kana/kanji);
  - a colour accent and fan style (`u1`–`u6`, from `apps/web/public/lab/meadow/uchiwa/uchiwa.json`);
  - a sky position (fixed layout, see §4).
- **Island trees** = 8 sub-concepts per category (`subId`, a word for the fan, an optional icon tint). The centre tree is the category itself.
- **Posts** are tagged with `categoryId` and, optionally, `subId`. Posts without a sub tag gather at the centre tree.
- **Butterflies on an island** come from a query (§4):
  - the latest posts for each sub-concept, at most about 6 per tree;
  - newest first, but posts older than 88 h are still allowed here, because islands are discovery, not the home rule.
- **Empty trees.** A sub-tree with no posts:
  - shows a calm "sleeping" state (closed fan, a few seed butterflies of the category's sample art);
  - is never hidden, so the island layout stays stable.
- **Home ring** is the existing `pushed` list:
  - up to 8 entries of `{categoryId, subId?, plantedAt, fanStyle}`;
  - **持ち帰る** writes into this list;
  - **推す** (push) marks a sub-concept as followed (feed). Taking a tree home implies pushing it.
- **Seed content for the 300-user paid test:**
  - 3–4 islands with full sub-trees;
  - 6–12 seeded posts per sub-tree (made by us with synthetic people);
  - real posts appear as soon as users tag them.

## 3. Swap rules (8-slot ring)
- The ring holds at most 8 trees.
- If **持ち帰る** is tapped while the ring is full, the **swap picker** opens:
  - a 3×3-style grid that mirrors the ring layout (8 mini trees with their fan words, the centre is My Tree);
  - the player picks one to replace;
  - an **元に戻す** (undo) chip shows for about 5 s.
- A replaced tree goes back to its island; nothing is lost. The player can take it again later, and their posts and Bluena keep everything.
- No duplicates: taking home a tree you already have only shows "もう庭にあるよ".

## 4. Sky layout, LOD and streaming
- **Fixed sky layout:**
  - home garden at the centre;
  - islands on two rings around it (inner ring 4 islands, outer ring 4–8), at distances that make a flight 8–15 s long;
  - the layout is the same for everyone, so friends can say "the ramen island to the north".
- **Sky scene budget:**
  - only the cloud sea, a skybox painting, and islands as **sprites** (one painted card per island: the island silhouette plus the big tree plus the fan);
  - the fan word is drawn into the card's texture;
  - near islands (within about 2 island widths) swap to a light 3D version (big tree and rim, no sub-trees).
  - Target: under 40k triangles and under 30 draw calls.
- **Island scene:**
  - loads one island at a time (the same engine as home: 9 trees, butterflies, the player and friends);
  - unloads the sky meshes while on an island and keeps the sky card textures cached;
  - target the same budget as home (about 75k triangles at dpr 1).
- **Readability:**
  - fans on far island cards are scaled up (a minimum on-screen size), so the word reads at any distance;
  - the word is 2–4 characters, dark umber on cream;
  - the text texture is drawn at 2× resolution, with mipmaps and anisotropy, so it doesn't blur (this also fixes the blurry-text issue on home fans).

## 5. Search
- The **search** token opens a bottom sheet:
  - a keyword box;
  - tag chips (popular sub-concepts and recent searches);
  - a results list grouped by island → tree → posts.
- Results highlight the island (and the tree) on a mini sky map.
- **ここへ飛ぶ** (fly there) does a fast travel:
  - a short painted cloud wipe, landing at the island with the tree's fan wobbling once;
  - if a result is a post, the camera ends near its butterfly.
- Nothing in search uses the word "AI", and there are no emoji.

## 6. Sky map
- The **map** token opens a painted parchment cloud map:
  - home garden marked, islands as illustrated pins with their fan words;
  - a player marker, plus islands you have pushed marked with a small ribbon.
- Tap a pin to see the island preview card (category, number of new posts) and **ここへ飛ぶ**.

## 7. Navigation summary
- **Home:** HUD token (always).
- **Fast travel:** from search and the map.
- **Free flight:** same controls, fixed high altitude in the sky, the normal low height on islands and at home.
- **Back:** fly off an island edge to return to the sky.

## 8. Risks
- **Too much to read from the sky.** Mitigate with big fan cards with 2–4 characters and distinct island tree tints (Gemini's note).
- **Empty islands in the 300-user test.** Mitigate with seeded content and the sleeping-tree state.
- **Load time when landing.** Mitigate by preloading the island's textures while the player hovers over it, and keeping island scenes the same template (shared assets, only fan words and tints change).
- **Motion sickness.** Mitigate with a fixed altitude, limited pitch and short cutscenes that can be skipped.
- **Swap regret.** Mitigate with the undo chip and the fact that nothing is lost on swap.
- **Sub-concept taxonomy work.** 8 per category needs editing. Start with 3–4 categories and let usage guide the rest.
- **Performance on older iPads.** Sky as sprites, one island at a time, dpr 1.

## 9. Phased plan
- **Phase 1 (for the paid test):**
  - 3–4 islands (e.g. ラーメン, Kポップ, ゲーム, ねこ) with seeded posts;
  - sky with fixed layout and sprite islands;
  - lift-off and return;
  - island template reused from home;
  - tree panel with 推す / 持ち帰る and the swap picker;
  - home token.
- **Phase 2:** search sheet and sky map with fast travel; more islands (8); real post tagging by sub-concept.
- **Phase 3:**
  - friend presence on islands (see who is there);
  - seasonal islands;
  - island-specific small landmarks (one per island);
  - better LOD (3D near islands).

## 10. From the concept screens (r67) — fixes to carry into the build
Gemini review in `planetmini/b71/out/c71-review.md`. Sky view **s1a** is preferred over s1b, because no foreground island covers the view and every island is easy to tap.
1. **Small tree fans:** keep words to 2–4 characters, make the fan 15 % wider, and add a thin dark stroke on the glyphs (island sub-trees and swap grid).
2. **Make islands obviously tappable:**
   - a small wooden name tag under the tree, and a soft altitude shadow;
   - a hitbox bigger than the art.
3. **Orientation:** a small compass on the sky HUD that matches the map and the search mini-map.
4. **Sky map states:** visited, unvisited (dimmer) and pushed (ribbon).
5. **Swap picker:**
   - **やめる** is a secondary (flat) button;
   - an empty slot shows a dashed outline with a plus sign.

## 11. Phase 1 as built (lab, 2026-12-18)
Lab: `/lab/trip-jupiter?world=meadow` (the sky is on by default there; `?sky=off` = the plain meadow as before). Test entry points:
`?start=sky`, `?start=ramen|kpop|game|cat` (straight onto an island), `?debug=1` (draws / triangles / fps). Frames:
`design/style-ac/tripjup/sky-explore-phase1.jpg`.
- **Code** (new files): `lib/sky/` (pure, tested in `sky.test.ts`): `islands.ts` (layout + data), `posts.ts` (post -> tree assignment,
  mock posts), `ring.ts` (take home / swap / undo), `flow.ts` (home / lift / sky / descend / island state machine), `sky.ts` (flight,
  autopilot, descent), `island.ts` (an island as a meadow state), `store.ts` (localStorage). `components/sky/`: `SkyLab.tsx` (the
  orchestrator: one 3D scene at a time), `SkyCanvas.tsx`, `skyLook.ts`, `LiftClouds.tsx`, `IslandLab.tsx`, `IslandParts.tsx` (tree panel,
  swap picker, undo chip), `SkyMap.tsx`, `ui.tsx`. Small additive edits to shared files: `MeadowLab` (`onLeave` prop),
  `MeadowCanvas` (`island` prop, `TreeSpot.word/crown` used), `uchiwaSprites` (per-tree `scale`), `world.ts` (`TreeSpot` optional
  `word/crown/sleep`, the ring passes a taken tree's word), `categoryTrees.ts` (`PushedTree` optional `subId/word`), the lab page.
- **Leaving home**: the gate's そとへ出る, or flying onto the last stepping cloud. **Lift-off** (~2 s, tap to skip): three layers of
  brush-painted clouds rush down the screen (you rise), cover it while the meadow closes and the sky opens, then part; the sky camera
  keeps rising from the island top through mid-air cloud cards to cruise height.
- **Sky**: cloud sea (painted tile on a bent plane + plush 3D cloud clumps near you), mid-air cloud cards (depth), horizon band,
  Jupiter. Flight = the meadow's hold-to-move (camera never turns, north is up), fixed height 120 (islands' tops at 22), pitch 50 deg,
  cruise 24 u/s with a gentle glide. The island the screen shows under you counts as "under you" (`SkyState.look`, the high slanted
  camera's offset), so the 降りる chip, fly-to and the descent match what you see. Islands: instanced floating discs (lobed grass top,
  lip, clay bands to a point, cloud puffs below, soft shadow on the sea), the big tree, 8 small crowns in the ring colours (home: your
  ring), bushes; one card atlas for the 4 uchiwa words (the painted u1/u3/u4/u6 fans cropped, the bundled round ExtraBold, ink stroke,
  mip bias) and the wooden name tags (〇〇のジュピター / 〇〇のマーキュリー: islandLabel, lib/planet/plazas.ts; the own plaza: マイジュピター, マイマーキュリー ...), camera-facing, never smaller than ~6 % of the distance (readable from
  afar), drawn on top. Off-screen islands: a word chip with an arrow at the screen edge. HUD: compass + "北東にKポップの島", home token
  (autopilot home and land), map token. Tap an island = autopilot there; over it = 〇〇の島に降りる (or tap it again).
- **Layout**: home (0,0); ラーメン N (8.5 s), Kポップ E (8.5 s), ゲーム W-NW (14 s), ねこ SE (13.4 s), soft sky edge at 540.
- **Descent**: 1.3 s autopilot down to the island (cards give way), then the ink wipe into the island scene.
- **Island scene** = the home meadow renderer and rules (`MeadowCanvas`) on the island's layout: the big category tree where My Tree is
  (procedural, the island colour, a 1.35x uchiwa with the island word), the 8 sub trees on the ring with their words, ~2-7 butterflies
  each (a post each; tap = fly there + the meadow's tap card, pattern A: tap the card = keep, swipe = dismiss), posts that match no sub at the centre tree.
  One tree per island has no posts: pale lavender-grey crown, no butterflies, the panel says おやすみ中. The gate / last stepping
  cloud / the そら token = lift back to the sky above that island; the home token = lift straight home.
- **Sub trees** (fixed): ラーメン: とんこつ, 家系, つけ麺, 味噌, 二郎系, 激辛, 屋台, お取り寄せ; Kポップ: ダンス, ボーカル, ライブ, MV,
  ファンアート, 推しグッズ, 韓国語, コスメ; ゲーム: RPG, 対戦, パズル, レトロ, 実況, ドット絵, ボドゲ, サントラ; ねこ: 子ねこ, 三毛,
  黒ねこ, おひるね, 肉球, ねこ飯, 保護ねこ, ねこ絵 (each with a few keys / synonyms).
- **Post -> tree** (`treeOf`, pure): 3 points per tag equal to a sub's id / word / key, 1 per key found in the title (NFKC, case-folded);
  best wins (ties: ring order), none -> the centre tree; newest 6 per sub tree, 8 at the centre. Mock posts come from the cast's art,
  synthetic names.
- **Tree panel**: 推す (follow; `sky-followed-v1`), 持ち帰る (take home; also follows), 閉じる; a dup shows もう庭にあるよ. **Swap
  picker** when the ring is full: the ring as a mini ring round My Tree (dashed + for empty slots), やめる as a flat secondary, then a
  5 s もどす chip. The ring is the existing pushed list (`trip-jupiter-pushed-v1`; first use stores the 8 trees the meadow shows), so
  home updates at once (the taken tree's word shows on its uchiwa at home). Visited islands: `sky-visited-v1`.
- **Sky map**: parchment, north up, compass, dotted lines from home, the home gate, pins with the fan words (visited: full + check;
  not yet: dimmer; one of its trees in your garden: ribbon), you; tap a pin: card with direction / seconds and ここへ飛ぶ (autopilot).
- **Cost** (software rendering, 390x844, dpr 1, q=hi): home 43-44 draws / ~70k tris (unchanged); sky 23 draws / ~75k (hero ~20k,
  crowns ~20k, bushes 10k); island 41-46 draws / 60-68k (no My Tree GLB; +1 draw for the big fan). One WebGL context at a time
  (each scene closes with forceContextLoss).

### Open questions / rough edges (phase 1)
1. The tap card on islands is the meadow's `MeadowTapCard` (pattern A). It shows the meadow's mock work for the butterfly, not the
   island's tagged post (`IslandScene.posts`); a small additive `workOf(friendId)` prop on the card would show the real post. Keeping a
   post on an island counts only in that visit (Bluena is not wired here yet).
2. The rest of the home rim does not lift you off yet (only the gate and the stepping clouds). Easy to add if wanted.
3. The ring's first-use seed stores the meadow's 8 placeholder trees, so the swap picker always opens until real pushed data exists.
4. The island's start view looks up the path at the big tree (as at home); the ring trees come into view only as you fly in. A wider
   first look (or a short orbit on arrival) may read better.
5. Islands' crowns are the procedural lumps; the big tree has no landmark of its own yet (phase 3: one per island).
6. The descent ends very close to the big crown before the wipe; a gentler camera there would help.
7. Not measured on the iPad yet; sky triangles could drop ~15k by culling far islands' ring crowns.

## 12. Quality pass (R119 follow-up, 2026-12-18): issue list
Critical review of the whole journey (game feel, readability, navigation, comfort, sound, transitions, cost, edge cases). Frames:
`design/style-ac/tripjup/sky-explore-quality-before-after.jpg` (top row before, bottom row after).

### Fixed (loops 1-3)
1. **Tap card showed mock art on islands** -> `MeadowTapCard` takes an optional `workOf(friendId, who)` (additive); islands pass the
   butterfly's real tagged post (art, title, poster). Respawned butterflies fall back to the meadow's mock work.
2. **Only the gate lifted off** -> anywhere on the home rim: hold the finger outward at the edge for 0.7 s (`lib/sky/rim.ts`, tested);
   the gate and its last stepping cloud still work.
3. **Swap picker always opened (placeholder ring)** -> the sky ring starts EMPTY on first run (持ち帰る plants into a free slot);
   `?ringdemo=full` seeds the meadow's 8 placeholder trees to try the picker.
4. **Island arrival hid the ring** -> an establishing shot: the camera starts high over the island's middle (big tree + all 8 trees),
   then swoops down behind the player in ~3.4 s (fog follows the distance).
5. **Descent ended inside the crown** -> it stops ~36 units above the island top; the cards give way during the descent.
6. **Dark-blue return wipe** -> `BrushWipe`: cream / soft-gold dry-brush strokes sweep in and out (the meadow's parchment palette).
7. **Flat cloud sea** -> low cloud banks lying on the sea (soft painted clusters, drifting west), mid-air clouds drifting east
   (parallax), the flier's soft shadow on the cloud banks where it shows under the figure, 16 painted butterflies drifting between the
   islands (one draw).
8. **Islands looked alike** -> per-island grass/clay tint and outline stretch (ramen warm, K-pop pink, game mint, cat cream).
9. **Sound** -> wind at altitude (quiet procedural breeze with gusts, under the app's mute / effects level, paused when the tab is
   hidden); brush-kit sounds: lift-off `transition`, landing `appear`, 推す `confirm`, planting `reward`.
10. **First-time hints** (once each, tap to close): sky 'うちわの文字を読んで、行きたい島をえらぼう'; island
    '木をタップすると、推したり庭に持ち帰ったりできるよ'.
11. **Navigation** -> edge chips are tappable (fly there), show a check for visited islands, stay between the HUD and the land chip,
    and hide while you are over an island (focus on landing). Over an island its fan steps up and aside so it never covers the figure.
12. **Back button** -> one history entry while away; back from the sky or an island lifts you straight home.
13. **Reduced motion** (`prefers-reduced-motion`) -> a short gentle lift (0.9 s), quick intro, no island bob, calm butterflies.
14. **Cold start** -> the sky canvas fades in when the flier is ready (no empty-sky flash on `?start=sky`).
15. Lift-off clouds: fewer, softer brush streaks (read as rain before).

### Done after R119 (no user decision needed)
- The island's big fan shares the ring's sprite atlas (`createUchiwaSprites` grows rows for > 8 trees: 2048 x 2560 for 9 instead of a
  second 2048 x 2048 canvas, ~-12 MB; one draw).
- Far islands (> 420 units from the view, deep in the haze) drop their 3D pieces; only their fan and name tag stay, as flat cards
  (sky near one island: 26 draws / ~41k tris instead of ~75k).
- Adaptive pixel ratio in the sky (device ratio max 2 -> 1.5 -> 1.25 -> 1 -> 0.85 while under 45 fps, back up over 57; `?dpr=` fixes).
- Bluena keeps are one trip-wide list (`lib/sky/kept.ts`, localStorage `sky-kept-v1`): the pouch count is the same at home and on the
  islands and survives scene swaps; island keeps count by post (the same post kept twice counts once).
- Resume after a reload: the sky / island and position are saved every second per tab (`sky-place-v1`, sessionStorage), checked
  (`validPlace`: known island, finite numbers, inside the sky, < 30 min old), else home; `?start=home` forces home.
- A wooden sign over each island's gate: the island's name and 'この先 そらへ'.
- Long fan words go on two lines, split where the script changes (`lib/sky/fanText.ts`: お取り / 寄せ, 推し / グッズ, ファン / アート), same
  crisp font and strokes.

### Recommended next (not done)
- The island's big fan sits high at the top right of the start view; a lower arm for the centre tree would frame it better.

### Needs the user's decision
- **Ring placeholders at home**: the meadow still shows 8 sample trees round My Tree when the stored ring is empty. Keep them as
  demo content, or show empty planting spots (dashed rings) until the player plants trees from islands?
- **Sky height / camera**: 120 high, pitch 50 deg (spec suggested 35-45). Steeper reads islands better from above; flatter shows more
  horizon. Try `?skypitch=42` vs `50`.
- **Wind ambience** on by default, or only after a sound toggle?
- **Island arrival**: the establishing shot from above (now) vs landing straight behind the player (faster).
- **Butterflies in the sky**: generic painted butterflies now; should they be real posts (tappable, 'news from far islands')?

## 13. R119 play feedback: endless field, speed parity, 360 lift-off (2026-12-18)
Client: islands too far apart, the sky slower than the home meadow, islands should keep appearing wherever you fly (browsing, not
searching), and lifting off from anywhere on the home rim. Frames: `design/style-ac/tripjup/sky-endless-flight.jpg` (a 12 s flight NE,
one frame every 1.5 s).
- **Endless field** (`lib/sky/field.ts`, tests in `field.test.ts`): the cloud sea is cut into 110-unit chunks; each chunk places 0-2
  islands from a seed (chunk coords + the user's seed, `sky-seed-v1`; `?seed=` for tests), anywhere in the chunk (no lanes), radius
  13-19, look variants (tint shift, outline stretch, rotation, cloud ring). Rules, all deterministic and independent of query order:
  no island within 50 of home; a clear gap of 40 between rims (the stronger of two by a seeded priority stays); no two of the same
  identity within 170 (an island picks the first identity in its weighted preference order not taken by a stronger kept neighbour,
  recursively along rising priority, memoised; if all are taken it is left out). Identity pool = the 4 islands with weights
  (`Pool`; later per-user recommendation weights). `nearestOf(identity, x, z)` = 'fly to category X' (ring-by-ring search, tested).
  Instance ids `ramen@cx_cz_k`: visited / discovered / resume keep them; a bare identity (`?start=ramen`) = its nearest instance to home.
- **Speed parity** (`paritySpeed`, `skyCruise()`): the meadow moves 15 u/s seen from 30 units; the sky's island plane is ~175 units
  from its camera, so the cruise is ~87 u/s (cap 110, reduced motion 70 %, `?skyspeed=` factor). The meadow's feel: speed from the
  finger's distance (35-100 %), the same get-up-to-speed / stop / turn rates as at its 2x speed; the camera follow keeps the same lag.
- **Spacing**: chunk 110 = the meadow's oshi-tree spacing seen from the sky camera, so islands come by at the meadow's pace (~1-1.5 s
  between neighbours, several in view, the next ones on the horizon). NOTE vs the 3-5 s target: at parity speed, 3-5 s would mean
  5-8 screen widths between islands (you would see one rarely); the meadow-pace spacing reads as 'one after another'. `?skychunk` is not
  a flag (constant); tune CHUNK if the user wants fewer.
- **Camera**: pitch 56, distance 76, lens 48 (wider than the meadow's: a portrait screen holds 1-3 islands across, more toward the
  horizon), the figure in the thumb zone. Flags `?skypitch=` `?skydist=` `?skyfov=`.
- **Streaming / LOD**: islands within ~300 of a point ahead of the view are real 3D (at most 7 + home, hysteresis +50,
  `updateLive`, tested); islands to ~420 show their fan + name tag cards (bent with the globe); beyond, the edge chips. Decorations
  (cloud clumps, banks, mid-air clouds, butterflies) are wrapped sets round you; the sea follows in whole tiles. Origin rebasing: all
  drawing is relative to an origin that moves in 2000-unit steps (flying 250 000 units out renders the same).
- **Navigation**: edge chips = the 3 nearest off-screen islands + 'ホームへ（方角）' always (tap = autopilot there); the compass hint names
  the nearest island, or '〇〇の島の上'. Home token = autopilot home + land. Sky map = the islands you have discovered (flown within
  700) near you (decluttered, up to ~1500 away) + home (or an arrow to it), ここへ飛ぶ, ホームへ飛ぶ.
- **360 lift-off**: hold outward at any point of the home rim for 0.7 s (or the gate / its last stepping cloud). At the rim a small
  chip 'そとへ向けて押しつづけると そらへ' fills while you push. The sky starts above that rim point, facing outward (the gate = south).
- **Cost** (software rendering, dpr 1): sky 26-27 draws / 66-75k tris while flying (hero ~20k); island scenes and home unchanged.

## 14. iPad feedback (2026-12-18): no signboards, held uchiwa, one-line words, soaring lift-off
Frames: `design/style-ac/tripjup/sky-soar-uchiwa.jpg`.
- **No signboards in the sky**: the round fan cards and the wooden 〇〇の島 tags are gone; the uchiwa says what an island is.
- **Held uchiwa**: each live island's big tree holds its fan like the meadow's oshi trees (`createUchiwaSprites`: the painted cut-out
  sprites, the stretched painted arm from the trunk with the bark colour, the bundled round font), one sprite set = ONE draw: 2 slots
  per island kind, a slot follows the island it is lent to (`y` = the island top, `hidden` slots draw nothing; both additive options
  of the shared sprite code). `?skyfan=` scales them (default 6 = readable from the sky camera). Hidden during the descent.
- **One-line words** (`lib/sky/fanText.ts fanFit`, tested; shared by meadow + sky + islands): one line whenever it reads (the font
  shrinks a little first: K-Pop, ラーメン, Kポップ stay on one line); a long word that would get too small wraps where the script changes.
- **Soaring lift-off** (`MeadowCanvas` `soar` prop, home and islands): no invisible wall: holding outward at the rim (any direction) or
  reaching the gate's last stepping cloud lifts the flier at once; puffy clouds push up from under the rim round its sides and far side
  (never between it and the camera) and part; the camera rises after it; past a third it commits and carries on, then the lift-off
  clouds take over (released early it settles back). Cost: +1 draw, 32 triangles (16 cloud cards, the meadow's own cloud texture).
  Reduced motion: a 0.25 s soar, no cloud cards. The rim cue chip is gone (the soar is the feedback).
- **Island keeps**: the 5 s もどす chip after 持ち帰る / swap is gone; the planting sound and a short note remain.
- Cost: sky 26-27 draws / ~70-76k tris; home 45-46 / ~72k; island 40-45 / 60-68k.

## 15. 'Rich without heavier' pass (R121 iPad feedback, 2026-12-18)
Sheets: `design/style-ac/tripjup/sky-cloud-styles.jpg` (the same sky view + a soar frame in each cloud style a-d),
`design/style-ac/tripjup/sky-planet-fan-isle.jpg` (planet styles current / a / b / c, sky fan holds thin / long / old, island clouds on / off).
- **One ground paint**: sky islands now use the meadow's ground: the ink-wash tile (set c, colour-preserving) on the grass top
  (`skyLook.paintTop`, flat in object space, fading down the lip), the meadow's brushed clay bands on the sides (`brushCliff`), its
  leafy crown dapple (15), no per-island tints (variety from the outline, trees and fans), and the meadow's soft brown outline
  (inverted hulls) on island rims and big crowns.
- **Cloud styles** `?skycloud=a|b|c|d` (default a until the client picks; `components/sky/skyPaint.ts`): a gouache puffs (lilac shade,
  dry-brush strokes, soft painted rim), b ink wash (layered translucent washes, bleeding edges), c flat toon with a soft lilac line,
  d storybook dabs. One painter for the cloud sea tile (now twice as fine), the low banks, the mid-air clouds (smaller, softer), the
  horizon band, the soar clouds and the lift-off cover.
- **No cut clouds**: every cloud card is feathered to transparent well inside its canvas (elliptical mask); the horizon band no longer
  depth-tests against the sea (it was sliced by it); the fog is the horizon's own colour, so the cloud sea melts into the sky instead of
  ending in a straight edge.
- **Planet styles** `?skyplanet=a|b|c` (default = current until picked; home meadow and sky): a gouache banding with wavy strokes and a
  soft lilac shadow side, b storybook flat bands with a shade crescent and an outline, c soft gradient sphere with dabs.
- **Island clouds** `?islandcloud=1` (default) / `0`: 7 soft painted cloud cards hugging each island's rim, one draw (2 triangles a card).
- **Sky fan hold** `?skyfan=thin` (default: fan 2/3 the size, forearm thinned 45 %, reach x2.1) | `long` (smaller fan, thinner, x2.8) |
  `old`; additive `opts { slim, reach }` on the shared uchiwa sprites (the meadow keeps 0.22 / 1).
- **Soar clouds**: 24 cards in two layers (near ring + bigger far ring) in the chosen cloud style, feathered; the lift-off cover is
  painted in the same style, without the streaks.
- **Cost** (software rendering, dpr 1, same sky view): before 26-27 draws / 70-76k tris; after 28-29 draws / 71-72k tris (+2 outline
  draws, +1 island-cloud draw; the ring's small crowns 240 -> ~120 triangles pay for the outlines). Soar: same 1 draw, 48 tris.
- Other cheap-look causes found: the cloud-sea tile was too coarse (blurry big ovals up close) -> twice as fine; the mid-air clouds
  were too large and opaque -> smaller, 78 %; per-island candy tints on the grass -> removed. Not done here: the tree panel redesign
  (the client's image 2: a panel that makes you want to push the tree, its posts as the winged round frames) and the tap-card position
  consistency (the card worker's component).

## 16. Cloud style a kept; seams hunted; floating fans (2026-12-18)
Frame sheet: `design/style-ac/tripjup/sky-fan-float-seams.jpg`. Client: cloud style a (the default) stays; the cheap look in flight was
cut edges / lines; the sky fan need not touch the root.
- **Seams found in a recorded flight (home soar -> lift -> 5 s of flight, frames every 0.3-0.5 s) and their causes:**
  1. Vertical lines inside cloud-sea lumps: the sea tile's lumps are painted with their copies across the tile edges, but each copy drew
     its own random glints / dry-brush strokes, so the two sides of the tile seam did not match. Fix: every lump carries its own seed;
     its copies paint the same strokes (`Lump[3]`), and copies now reach 1.6 radii past the edge.
  2. Horizon clouds sliced flat: the horizon band depth-tested against the cloud sea; now drawn without the depth test (last pass).
  3. Cloud cards with straight edges (lumps running off the canvas): every card is feathered inside its canvas (last pass).
  4. The cloud sea ending in a straight line at the horizon: fog = the horizon colour (last pass).
  5. Big soft blobs near the camera (mid-air clouds too high, so magnified and blurry): lowered to 30-54 (between the islands and you).
- **Floating fans** `?skyfan=float` (new default; `thin` / `long` / `old` stay): in the sky the fan floats above and beside the crown
  on a short slim painted handle (the rest of the painted forearm is not drawn: a soft cut along the arm), a small gap from the tree,
  bobbing gently (~3 % of the tree height); the side still follows the shared safe-area rule. Same single draw.
- Cost: sky 29-30 draws / ~71k tris (up to ~80k for a moment with home + 7 islands live).


## 17. Audit fixes (sky / island, 2026-12-18)
Frame sheet: `design/style-ac/tripjup/sky-audit-fixes.jpg`.
1. **Hints = the real gestures, few words** (shown once): sky 「島をタップで、そこへ飛ぶよ」; island 「ちょうをタップで作品 / 木をタップで中へ」
   (with `?treepanel=` 「木をタップで推す」). The old island hint promised 持ち帰る, which the tree gallery no longer offers.
2. **No broken words**: every sky / island hint wraps only between BudouX phrases (`Phrased` in `components/sky/ui.tsx`: keep-all + `<wbr>`).
3. **Edge chips**: home + the 2 nearest off-screen islands, placed in that order; a chip that would touch one already placed slides along
   its screen edge, or is left out (40 sampled positions: 0 overlaps, at most 3 chips). Home chip = house icon + 「ホーム」 (the arrow
   shows the way; no 「（南）」).
4. **Banner**: 「北東にKポップ」 only while no island is on the screen (with the dense field that is rare); the 「〇〇の島の上」 banner is
   gone (the 降りる chip says it).
5. **Keeping is final**: the island's 5 s もどす chip and the ring undo helpers are removed (`lib/sky/ring.ts`); feedback = sound + note.
6. **Islands have an underside**: the meadow edge in miniature (grass lip rolling over, three clay walls that bulge and step in, a steep
   rocky cone), deeper (`?skyisledepth=`, default 1 x radius; `?skyisle=old` the first one). The rim cloud cards moved below the lip (they
   veiled the island top). **Home from the sky** matches the meadow: the sand path to the gate, the gate posts, flowers, more rim bushes
   (every island also gets a few flowers): one extra instanced draw (dots).
7. **Oshi trees** (island + meadow): the leaf-cluster paint tile on the canopies was tried and rejected after R123 (it read as the floor
   paint on the leaves): crowns are plain again by default, the paint stays on the ground; `?crownpaint=a..e` for experiments only. On islands the fan floats beside the crown on a short handle at mid-crown height, like the sky (the
   curled painted arm read as a croissant); `?islandfan=arm` keeps the arm. The home meadow's fans are unchanged.
8. **One scene wipe**: the gold brush bands of the oshi tree's door (`components/sky/SkyWipe.tsx`) for the descent, the lift-off and the
   way home. It holds until the next scene has drawn with the rider in (`window.__sky.ready` / `window.__meadow.ready`, at most 2.6 s): no
   more bare blue sky or pop-in after the cover. The sky's fans wait for the rise (a huge fan passed the low camera). `?lift=clouds` /
   `?wipe=cream` keep the old lift clouds / cream wipe.
9. **iPad**: the HUD clusters, chips, hints, land chip and notes scale with the screen (`hudScaleOf`: 1 on a phone, up to 1.45).
10. **Empty states**: one painted motif (a sleepy cloud) + one line (`PaintedEmpty`): the sky map with nothing found yet, a sleeping tree.
11. **Rider from above** (proposal, `?skyrider=tilt` only): leaning the rider toward the camera shows the member at the meadow's 3/4
    angle, but Bati's wings turn edge-on (thin lines), so the upright rider stays the default.
- Cost (software GL, 390 x 844): sky 30-31 draws / ~77-88k tris (+1 draw, ~+8k tris: deeper islands with their hulls, home dots and
  bushes); island 38-44 / 60-63k (unchanged).
