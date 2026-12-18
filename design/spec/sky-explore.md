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
