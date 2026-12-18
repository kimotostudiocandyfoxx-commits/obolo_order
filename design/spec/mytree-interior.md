# Inside My Tree: the exhibition room (draft, 2026-12-18)

The player's My Tree on Jupiter (artworks) has a round door. Inside is the owner's **exhibition room**: their artworks older than 88 hours, shown as framed works with small wings that flap gently.
- Builds on `world-growth.md` (vault vs display, 88 displayed items, 8 growth stages) and `trip-playbook.md` §11 (the "go inside" gallery pattern, ink wipe, `TripGallery.tsx`, `works.ts`).
- The tap card is pattern A (R118 meadow tap card).
- Concept screens: `design/style-ac/planetmini/rounds/r68-mytree-interior-*.jpg` (b72–b74).

## 1. Flow
1. **Enter.**
   - In the meadow, tap My Tree's round door (`pickHome` hit test on the trunk) or fly into it.
   - A short brush-ink wipe plays (`InkWipe.tsx`). The outside 3D pauses (`paused`) and the small room scene loads.
2. **Inside.**
   - The camera stands in the middle of the round room.
   - The player sees the current "page" of 12 frames on the wall: one ring of the spiral, or one shelf or carousel ring, depending on the chosen variant.
   - A small window shows the meadow; the round door is behind the camera.
3. **Browse.** Swipe up or down to move along the rings (page snap); swipe sideways to turn the room. Frames flap their wings slowly; nothing glows.
4. **Tap a frame.** It flies forward and opens the **round card A**: the artwork in a brush ring, the author tag on top, the title banner at the bottom.
   - **Visitor:** tap the card to keep it in Bluena (+1 with a 2 s undo, the same as the meadow); swipe it away to close.
   - **Owner:** the card shows small controls (pin, hide, move) instead of keep.
5. **Exit.** Tap the door chip (bottom-left) or swipe down past the first ring; the ink wipe plays back to the meadow at the door.

## 2. Controls (thumb-friendly)
- One-thumb gestures:
  - vertical drag scrolls the spiral or rings with page snap;
  - horizontal drag rotates the room;
  - tap opens a frame.
- No free flight inside, so it never feels lost.
- **Bottom bar:**
  - visitor: door, page dots and a "newest" jump;
  - owner: door, edit toggle and **金庫** (vault, jumps to the Moon vault list).
- **Edit mode (owner):**
  - drag a frame to reorder within the room;
  - pin and unpin with a small pin chip (pinned go to the top ring);
  - hide with an eye chip (a hidden work moves to the vault list and is not deleted);
  - done to leave.

## 3. Data model
Uses the `world-growth.md` lists:
- `display`: up to 88 items `{workId, pinned, order, hidden}`. By default the newest come first and pins sit on top. Only works older than 88 h are eligible; younger ones fly outside as winged minis and are not counted.
- `vault`: unlimited, own works plus collected items. Hidden display items go back to the vault.
- `stage`: derived from the displayed count with thresholds 1, 3, 6, 11, 22, 33, 55, 88 → room tier 1–8.
- A visitor sees `display` minus hidden, in the owner's order.
- **Moving in.** When a work turns 88 h old, its winged mini flies from the meadow into the door on the owner's next visit (one short animation per batch, at most 3 shown, the rest arrive silently). It takes the first free slot after the pins.

## 4. Room tiers (growth)
| Tier | Works | Room |
| --- | --- | --- |
| 1 | 1–2 | A tiny nook, one lantern, a few frames |
| 2 | 3–5 | Small round room, one ring started |
| 3 | 6–10 | One full ring (12 slots), a window |
| 4–5 | 11–32 | Two or three rings, a branch arch |
| 6–7 | 33–87 | A taller hall, roots and branches arching, a lantern ladder |
| 8 | 88 | Grand hall, all rings, the top ring framed by a painted crown |

- Tiers are one room mesh with parts switched on per tier: rings, arches and lanterns.
- No new scene per tier, so there are no loading jumps.

## 5. Performance plan
- **Static room mesh:** at most about 5k triangles for all tiers together. Parts are toggled, painted textures are baked, with one lantern light that is painted, not a real light.
- **Frames:**
  - instanced cards: one frame quad, one wing pair (2 quads), and a thumbnail from an atlas;
  - only the current page of 12 plus the neighbour pages (36) are visible or updated;
  - wings flap in the vertex shader.
- **Thumbnails:**
  - one atlas per page of 12 at 256 px;
  - the full image only for the open card;
  - textures load lazily per page and are released two pages away.
- **Target:** under 40 draw calls and under 20k triangles in the room at dpr 1, with the outside scene paused.

## 6. Owner vs visitor
- **Owner:** edit mode, vault jump, a "moving in" notice, and the full order of their own works including hidden ones (dimmed in edit mode).
- **Visitor:** browse only, keep to Bluena (tap the card), no edit chips; hidden works are not shown.
- **Friend visits** use the visitor mode of the friend's tree (`ringPublic` only matters outside).

## 7. Edge cases
- **0 works older than 88 h:** an empty nook with one lantern and a painted easel. The hint reads "88時間たった作品がここに飾られるよ" and points to the window, where the newest work is flying outside.
- **Exactly 88 displayed with a new one moving in:** the oldest unpinned item moves to the vault, with a small toast and undo for the owner.
- **All items pinned:** new works wait in the vault until a slot frees up, and the owner sees a gentle notice.
- **Very tall or wide artworks:** fit inside the frame with cream mats; the card shows the full image.

## 8. Risks
- **Readability of small frames:** use page snap and 12 frames per page, so each frame is large enough. Tap to open.
- **Motion sickness from a rotating room:** rotate only on the player's drag (no auto-spin), and keep the camera fixed in the centre.
- **Load time:** the room is small; preload its mesh while the player is near the door.
- **Edit errors:** add undo on hide and on reorder; nothing is ever deleted from here.
- **Too empty early on:** tiers 1–3 are cosy small rooms on purpose (see §4), plus the moving-in animation as a reward.

## 9. Phased plan
- **Phase 1 (300-user test):**
  - tiers 1–3 only;
  - enter and exit with the ink wipe;
  - one ring of 12 with page snap;
  - visitor card A with keep;
  - owner pin and hide;
  - moving-in animation;
  - empty-nook hint.
- **Phase 2:** tiers 4–8, reorder by drag, the vault jump, friend visits with the visitor mode everywhere.
- **Phase 3:** seasonal decorations, per-planet variants (Uranus shop interior, Saturn record room, Neptune shell) reusing the same room engine and data.
