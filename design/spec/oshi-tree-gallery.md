# Inside an oshi tree: the tree's curated gallery (2026-12-18, prototype)

The client approved making oshi trees a gallery like My Tree on 2026-12-18. The roles split:

| Where | What it is | Shows |
| --- | --- | --- |
| Outside (meadow / island) | **Collect** | The butterflies round the tree: the tree's newest posts (younger than 88 h). Tap a butterfly to keep it to Bluena, as before. |
| Inside (tap the tree) | **Enjoy** | The tree's curated **best 88** posts, on floors by popularity. |

## Experience
- **Entering:** tap the tree. A short gold brush wipe plays and you are inside the tree.
  - The room opens at the **entrance floor** and **rises** floor by floor (about 0.34 s each) to the **top floor**, where the best works are. This is a reveal.
  - A touch skips straight to the top. With reduced motion it jumps there.
  - The tree's **uchiwa word** hangs at the entrance in Jupiter's word face (Yusei Magic, from `components/frame` themes).
  - The word is big for about 2.6 s on entering, then rests on the entrance (lowest) floor.
  - The walls, floor, dome and haze take the tree's crown colour as a soft wash; the painting stays warm.
- **Floors:** popularity tiers of 11, read-only.

  | Floor | Ranks |
  | --- | --- |
  | Top | 1–11 |
  | Next floor down | 12–22 |
  | … | … |
  | Entrance (lowest) | the last ranks |

  - **No rank numbers anywhere** (client decision): no medals, no floor plate text, only the quiet floor dots. The front work shows only its title on the frame kit's cream plate.
- **Gestures:** the same as My Tree.
  - Swipe sideways to turn the carousel. Swipe **down** for the floor above (better ranks), **up** for the floor below. Push **up past the lowest floor** to leave. From **any** floor, a **long upward pull (half the screen)** leaves at once; the door icon shows while pulling. Leaving never takes many swipes.
  - Tap a side work to bring it to the front.
  - Tap the front work for card A: tap the card to keep it to Bluena (no undo); swipe to dismiss.
  - Long-press the room to switch round or square (the shared `obolo.frameShape` setting).
  - The first-visit hand hints are shared with My Tree.
- **Fresh posts inside:** up to 4 of the tree's fresh posts flutter in the upper part of the room as small winged frames. Tap one for its card.
- **推す:** one heart icon (top right), the only control. In the meadow it pushes or unpushes the category tree (8 max; a visitor plants it round their own My Tree). On islands it follows or unfollows the tree.
- **Not here:** no edit, pin, move, Moon or rename. No text buttons.

## Which 88 (client decision 2026-12-18)
- **The rule:** the posts kept to Bluena most (all time), ties by the newer post, then by id (`byKeeps`).
- It stays a pluggable `Selector = (posts, n, now) => OshiPost[]` in `lib/oshi/gallery.ts`, so a later variant (a time window, seasons) is one function.

## Build (prototype)
- **Code:**
  - `lib/oshi/gallery.ts`: selectors, tiers, fresh posts, start floor; tested in `gallery.test.ts`.
  - `lib/oshi/mock.ts`: deterministic lab posts per tree; long-tailed keep counts; a few fresh.
  - `components/oshi/OshiTreeRoom.tsx`: the room. It is built on My Tree's engine (`components/interior/roomScene.ts`), which gained `tint` and `numberSigns` options, plus `InteriorCard` (visitor), the hand hints and the frame kit.
- **Wiring:**
  - **Meadow** (`MeadowLab`): tapping an oshi tree goes inside it. `?treepanel=old|a|b` keeps the old panel for comparison. Leaving puts the player just in front of that tree.
  - **Sky islands** (`IslandLab`): tapping a tree, or the island's centre tree, goes inside. The island canvas closes while inside (one WebGL context) and comes back without its arrival animation. `?treepanel=old|a|b` keeps the TreePanel / TreePanel2 variants.
- **Loading:** only on entering. The 8 ring trees × 88 posts are never preloaded. A tree's posts and atlases load when you go in, and only the current floor ±1 has a thumbnail atlas (16 cells, 1024²).
- **Budgets** (390 x 844, dpr 1, swiftshader): 11–15 draw calls and 14.5–15.1k triangles with 8 floors, at most 3 atlases. Reduced motion stops the flutter and wing flap (frame kit CSS) and the word sway.
- **Lab:**
  - `/lab/trip-jupiter?world=meadow&start=oshitree&tree=ramen` (any category id; add `&sky=off` for the plain meadow, `&debug=1` for numbers, `&shape=square`);
  - an island: `?world=meadow&start=ramen`, then tap the centre tree.

## Open questions
- Island sub-trees use the lab mock by sub id; the server provides real per-tree posts.
- Should the uchiwa word stay visible on every floor (small) rather than only on the entrance floor?
