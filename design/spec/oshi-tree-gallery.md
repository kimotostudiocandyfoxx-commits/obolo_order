# Inside an oshi tree: the tree's curated gallery (2026-12-18, prototype)

The client approved making oshi trees a gallery like My Tree on 2026-12-18. The roles split:

| Where | What it is | Shows |
| --- | --- | --- |
| Outside (meadow / island) | **Collect** | The butterflies round the tree: the tree's newest posts (younger than 88 h). Tap a butterfly to keep it to Bluena, as before. |
| Inside (tap the tree) | **Enjoy** | The tree's curated **best 88** posts, on floors by popularity. |

## Experience
- **Entering (R123):** tap the tree.
  - The player first **dashes** to stand right in front of it: fast and eased, 0.5–0.8 s, with the camera following (`lib/oshi/approach.ts`). Then the gold brush wipe takes you inside. This applies to meadow ring trees and to island trees.
  - The room opens at the **entrance (bottom) floor**. There is **no automatic rise**: the user climbs by swiping down (the floor above).
  - The tree's **uchiwa word** hangs at the entrance in Jupiter's word face (Yusei Magic, from `components/frame` themes).
  - The word is big for about 4 s on entering. It then hangs small at the top of the screen on every floor, as the marker of whose tree this is.
  - Each tree's room has its own colour: the walls, floor, dome, haze and background take a stronger wash of the tree's crown colour, so it never reads as My Tree.
- **Floors:** popularity tiers of 11, read-only.

  | Floor | Ranks |
  | --- | --- |
  | Top | 1–11 |
  | Next floor down | 12–22 |
  | … | … |
  | Entrance (lowest) | the last ranks |

  - **No rank numbers anywhere** (client decision): no medals, no floor plate text, only the quiet floor dots. The front work shows only its title on the frame kit's cream plate.
- **Gestures:** the same as My Tree.
  - Swipe sideways to turn the carousel. Swipe **down** for the floor above (better ranks), **up** for the floor below. Push **up past the lowest floor** to leave. On the **top floor**, a round **skylight** in the dome is the other way out: one more swipe down (the same direction as climbing) goes up and out through it, and a skylight icon grows while you pull. From **any** floor, a **long upward pull (half the screen)** leaves at once. Leaving never takes many swipes.
  - Tap a side work to bring it to the front.
  - Tap the front work for card A: tap the card to keep it to Bluena (no undo); swipe to dismiss.
  - Round or square (the shared `obolo.frameShape` setting) is a quiet corner icon at the bottom left. Tap it, then pick a shape: two deliberate taps. It no longer opens by accident on a long-press.
  - The first-visit hand hints are shared with My Tree.
- **Fresh posts inside:** up to 4 of the tree's fresh posts fly round the room as small winged frames, on purpose, as interior life.
  - They are **3D frames in the scene** (`setFlyers`), depth-tested, so the lantern, column or ring hides them when they pass behind it, and near ones hide far ones.
  - Each has its own seeded orbit, height, pace and size.
  - Tap one for its card.
- **推す:** one heart icon (top right), the only control. In the meadow it pushes or unpushes the category tree (8 max; a visitor plants it round their own My Tree). On islands it follows or unfollows the tree.
- **Not here:** no edit, pin, move, Moon or rename. No text buttons.

## Which 88 (client decision 2026-12-18: `bestAndRotating`)
- Only posts already past 88 h are in the room. Younger ones are the butterflies outside, and a few flutter inside.
- **44 best:** the posts kept to Bluena most (all time), ties by the newer post. They live on the **upper floors**.
- **44 rotating:** the posts that most recently passed 88 h, newest first.
  - Each newcomer pushes the oldest rotating one out (FIFO), so the lower floors keep cycling and new creators get in.
  - If one half is short, the other fills the room.
- **No ranks:** no numbers, no medals, no floor text. The floors simply hold the works.
- **Privacy:** keep counts are used only in aggregate to pick the best. Nothing stores or shows who kept a work: not to the creator, not to anyone. The lab inbox stores only the work id.
- **Keeping is final:** a visitor's keep has no undo, here and everywhere. The owner's Moon-return undo in My Tree stays.
- The rule stays a pluggable `Selector` (`lib/oshi/gallery.ts`).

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

## Audit fixes (2026-12-18, shared with My Tree)
- **Player:** drawn small and low-left indoors (about 0.5 of the old size); it no longer covers a quarter of an iPad screen.
- **Open card:** the work's own frame steps out of the ring and the 3D floor plates hide, so the picture never shows twice and the name chip never collides with a plate. The veil is a little deeper.
- **Type:** titles, plates and the author chip use the frame title face (frame e, Kaisei Decol) through `titleFamily()`. The 3D plates are repainted once the face has loaded.
- **Wings:** they fade out as a frame turns edge-on, so there are no long white blades on the side frames.
- **iPad:** HUD icons, floor dots, the heart, the corner control, the undo and the door scale with the viewport (`hudScale`, up to 1.5x).
- **Mock titles:** they now match their pictures (`lib/trip3d/artTitles.ts`), shared by the interior, the oshi gallery, the meadow tap card and Showtime.

## Doors: the only way in (2026-12-19)
- **Look:** every oshi tree (the 8 plaza ring trees, the sky islands' ring trees and the island's centre tree) has a painted round wooden door at the trunk base. It has a honey-plank door, a bark root arch with an ink outline, a tiny round window, a knob and a cream step (`components/meadow/oshiDoor.ts`). The doors face the fixed camera (south). They are depth-tested (R-LOOK-11) and fade with their tree.
- **Arms:** on the plaza, the uchiwa arms now grow from the trunk's side (`rootFlank`, `?armflank=`), so they no longer cross the door.
- **Cost:** one instanced card for all doors (1 draw, 2 triangles per door) and one 256x320 canvas painted once.
- **Planet hook:** `PlanetConfig.world.door` chooses `DOOR_PAINTERS[style]`. The default is `'wood'`; `'shell'` is a sample scallop door for a sea planet.
- **Tap rule:** priority is seat > butterfly / friend (its frame, then the figure) > door > nothing. Tapping the trunk or crown of an oshi tree does nothing.
  - The door's hit box is generous: at least 52x60 px, and 1.2x the door's size on screen. A butterfly over the door still wins.
  - My Tree keeps its whole-tree tap.
- **Enter:** the old tree-tap result moved to the door (`?treepanel` still shows the panel).
  - The dash always ends in front of the door, curving round the trunk when the player is behind the tree (`approachPath(..., DOOR_FRONT)`).
  - Then the wipe plays. Reduced motion jumps straight there.
- **Keys:** Tab / [ ] cycles the focus ring through the doors as well as the friends' frames. Enter on a focused door goes in. Enter with nothing focused goes in through the nearest door within 6 units.
- **Flags:** `?doors=0` hides the doors and restores the old arm roots and the whole-tree tap. Mercury's reef islands have their own modelled doors (reefWorld), so they get no card and keep the whole-island tap until reefWorld exposes its door spots. The priority seat > friend still holds there.

## Skylight fix, the richer room and the window exit (2026-12-19)
- **Skylight fix:** the window's top was cut off. The old card stood partly behind the dome surface, so the dome hid its top.
  - The window is now its own mesh (`components/interior/skylight.ts`), set lower and nearer (`SKY` in roomScene) so the whole disc is in front of the dome.
  - On the top floor the camera tilts up a little (`up`) so the window shows above the ring at 390x844, 820x1180, square and landscape.
- **Richer look (shared with My Tree):** `components/interior/paintBrush.ts` adds a painted pass with no new draws. `?roomlook=flat` restores the old flat paint.
  - **Brush and wood:** gouache strokes following a soft flow, wood grain, knots and moss on the walls, floor, dome, trunk and lantern paper.
  - **Light:** flat light shafts and a soft vignette on the wall bands.
  - **Ink lines:** warm-brown ink on the shelf, baseboard, rug, rafters and lantern rims.
  - **Dais and rail:** they now carry painted textures. The dais has a moss top, a wood rim with knots and an ink rim line; the rail is gold wood with an ink edge.
  - **Ink silhouettes:** the trunk, dais, lanterns and caps get ink silhouette rims in the shader (`inkRim`), so there is no hull draw.
  - **Tint:** the per-tree tint stays.
- **Exit cinematic:** on the top floor, one more downward swipe plays the exit (`roomScene.exitWindow`, about 1.45 s):
  1. The camera glides up to the skylight with the player riding just ahead.
  2. The two sashes swing open outward. They turn in the vertex shader, still one draw.
  3. The camera closes in until the painted daylight fills the view, and a daylight wash covers the last third.
  4. The Van Gogh scene wipe returns to the plaza, in front of the tree's door.
  - A touch skips it. Reduced motion gives a 0.25 s fade. The bottom push and the long pull exits are unchanged. `?cinems=` stretches it for frame captures.

## Doors inside the trunk; My-○○ window exit (2026-12-19)
- **Doors:** the door was wider than the trunk, so it looked as if it stuck out. Now the door card is smaller (1.2 x 1.5) and a door tree's trunk is 1.5x stouter, with bigger root buttresses (`TRUNK_K`). The door sits inside the trunk silhouette on all 8 plaza trees and the island trees.
  - The hit box (at least 52x60 px) and the dash target are unchanged.
  - Mercury's shell doors are set into the shells by the Mercury work (reefWorld `doors`).
- **My-○○ rooms:** My Tree's room (own or visited) and every planet's My-○○ room (InteriorRoom) now have the same top-floor skylight and window exit as the oshi rooms.
  - It is the same code path: `roomScene` `skylight: true` and `exitWindow`. The window art comes from `createSkylight(keep, PAINT.skylight)`, so the Mercury shell room's brass porthole (roomTheme `skylight`) is used there too.

## Flyers stay behind the ring (2026-12-19)
- **Problem:** the owner saw small, far-sized flyers drawn in front of the large ring frames (Mercury shell room).
- **Cause:** it was not a depth or sort bug. The flyers and frames are opaque cut-outs in WebGL, depth-tested and depth-written (`alphaToCoverage`). The flyers really did orbit through the front of the ring, but they are drawn smaller than the ring frames, so size and depth disagreed.
- **Fix:** flyers now sweep only round the far side of the room, behind the ring, at radius 2.75 to 4.4 (`flyerXZ` in `lib/interior/ring.ts`, tested). What looks small is also farther, and the nearer frames hide it.
  - This covers the Jupiter and Mercury oshi rooms. The My-○○ rooms have no flyers.
  - `?flyarc=full` restores the old orbit for comparison.
- **Also checked:**
  - Wings and plates are in the same depth-tested mesh.
  - The hero card is depth-tested; it does not write depth and is drawn last.
  - The pouch, heart and HUD are DOM above the canvas.
- **Frame:** `design/style-ac/tripjup/room-flyers-behind.jpg`.
