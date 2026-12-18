# Inside My Tree: the exhibition room (draft, 2026-12-18)

The player's My Tree on Jupiter (artworks) has a round door. Inside is the owner's **exhibition room**: the artworks they have **sent (飛ばす) to Jupiter** that are older than 88 hours, shown as framed works with small wings that flap gently.

**Moon vs planets (client decision 2026-12-18):**
- Everything the user makes lives **privately on the Moon**. The Moon has one private room per planet type, all linked: My Tree (art), My Island/My Shop (goods), My Library (books), My Record (voice), My Shell (games), My Theatre (video) and so on.
- A **planet shows only what the user chose to send there**. Sending = publishing.
- A work can be **recalled to the Moon (月へもどす)** at any time.
- There is **no hide state**. Deleting is only possible on the Moon.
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
   - **Owner:** the card shows small controls (pin, move, 月へもどす) instead of keep.
5. **Exit.** Tap the door chip (bottom-left) or swipe down past the first ring; the ink wipe plays back to the meadow at the door.

## 2. Controls (thumb-friendly)
- One-thumb gestures:
  - vertical drag scrolls the spiral or rings with page snap;
  - horizontal drag rotates the room;
  - tap opens a frame.
- No free flight inside, so it never feels lost.
- **Bottom bar:**
  - visitor: door, page dots and a "newest" jump;
  - owner: door, edit toggle and **月の部屋** (a link door to the private Moon room of this planet type).
- **Edit mode (owner):**
  - drag a frame to reorder within the room;
  - pin and unpin with a small pin chip (pinned go to the top ring);
  - **月へもどす** (recall to the Moon): the work stops being public and goes back to the Moon. There is undo, and nothing is deleted;
  - done to leave.

## 3. Data model (single source of truth, no copies)
- **Every work:** `{workId, ownerId, kind, createdAt, planetId|null, publishedAt|null, pinned, order}`.
  - `planetId = null` means private on the Moon. `planetId = 'jupiter'` means published to Jupiter.
  - A work is published to at most one planet: the planet of its kind (art → Jupiter, songs → Mercury, video → Mars, …).
- **Planet display** = the owner's works with that `planetId`. There are no copies and no separate display list.
  - Up to **88 published** items. Pinned items come first, then `order`; the default order is newest first.
  - If publishing would exceed 88, the oldest unpinned published work returns to the Moon (`planetId = null`), with a toast and undo. Nothing is deleted.
- **88-hour rule (published works):** for the first 88 h after `publishedAt` the work flies outside in the meadow as a winged mini. After that it lives inside the tree.
- **Moving in.** When a work passes 88 h, it flies from the meadow into the door on the owner's next visit (at most 3 animations, the rest arrive silently). It takes the first free place after the pins.
- `stage`: derived from the count of works inside (published and older than 88 h), with thresholds 1, 3, 6, 11, 22, 33, 55, 88 → room tier 1–8.
- **Visitors** see published works only, in the owner's order.
- **Creation flow:**
  - new works start **private** (Moon);
  - right after making one, a sheet asks 「どの星に飛ばす？」, showing the planet that matches the work's kind, with 「あとで」 to skip;
  - a per-planet toggle 「新しい作品を自動で飛ばす」 (default off).
- **Recall:** 「月へもどす」 from the planet room or the Moon sets `planetId = null`, with undo.
- **Delete:** only from the Moon, with a confirm.

## 3a. The Moon: own works + 8 folder trees (client decision 2026-12-18)
- **A planet's My Tree never shows other people's works.** Every user's planet My Tree shows only their own published works.
- **Visitors may keep** a published work into Bluena (tap the card).

**Moon scene:**
- **Centre: the player's own My Tree.** All of their own works live here, private and published alike, with send (飛ばす) and recall (月へもどす) chips.
- **Ring of 8 folder trees** around it, holding **collected works of other people**, kept via Bluena.
  - Each folder tree has a user-set name shown on its uchiwa: presets (推し絵, 癒し, 風景, 友だち, 宝物…) or custom text, plus a colour and an icon.
  - Each folder tree has its own interior room: the same room engine in **collection mode**. The works there are other people's; the owner can reorder them, move them between folders, or remove them (back to the inbox).
- **Sorting happens on the Moon, not during the trip** (as before). Keeping during play puts the work into the Bluena **inbox (未整理)**.
  - On the Moon a 「どの木にしまう？」 sheet sorts it into a folder and rates it 1–3 stars.
  - A suggested folder (by category or creator) is the one-tap default.
- **Visual language:** the Moon ring is in a silver/night tint, so the planets' daylight **oshi ring** and the Moon's **folder ring** are never confused.

**Data:**
- `collected`: `{workId, collectedAt, folderId|null, stars}`. `folderId = null` means the inbox.
- `folders[8]`: `{id, name, colour, icon, order}`.
- **Capacity:** up to 88 displayed per folder; overflow stays in the inbox with a notice.
- **Own works** use the model in §3 (`planetId|null`).

**Phase 1 (paid test):** a **2D Moon screen** with these tabs:
- 自分の作品: own works, each with a send or recall chip;
- the 8 folder tabs, named and coloured;
- 未整理: the inbox, with the 「どの木にしまう？」 sheet.

**Later:** the 3D Moon scene (centre tree and 8 folder trees, each with its room).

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
- **Owner:** edit mode (pin, reorder, 月へもどす), the Moon-room link and a "moving in" notice.
- **Visitor:** browse only, keep to Bluena (tap the card, it goes to the inbox), no edit chips. Visitors only ever see the owner's own published works.
- **Friend visits** use the visitor mode of the friend's tree (`ringPublic` only matters outside).

## 7. Edge cases
- **0 works older than 88 h:** an empty nook with one lantern and a painted easel. The hint reads "88時間たった作品がここに飾られるよ" and points to the window, where the newest work is flying outside.
- **Sending the 89th work:** the oldest unpinned published work returns to the Moon, with a toast and undo.
- **All 88 pinned:** sending is blocked with a gentle notice (unpin or recall one first).
- **Very tall or wide artworks:** fit inside the frame with cream mats; the card shows the full image.

## 8. Risks
- **Readability of small frames:** use page snap and 12 frames per page, so each frame is large enough. Tap to open.
- **Motion sickness from a rotating room:** rotate only on the player's drag (no auto-spin), and keep the camera fixed in the centre.
- **Load time:** the room is small; preload its mesh while the player is near the door.
- **Edit errors:** add undo on recall and on reorder; nothing is ever deleted from a planet.
- **Too empty early on:** tiers 1–3 are cosy small rooms on purpose (see §4), plus the moving-in animation as a reward.

## 9. Phased plan
- **Phase 1 (300-user test):**
  - tiers 1–3 only;
  - enter and exit with the ink wipe;
  - one ring of 12 with page snap;
  - visitor card A with keep;
  - owner pin and 月へもどす;
  - the creation prompt 「どの星に飛ばす？」;
  - the 2D Moon screen (自分の作品 / 8 folders / 未整理) with send/recall chips and the 「どの木にしまう？」 sheet;
  - moving-in animation;
  - empty-nook hint.
- **Phase 2:** tiers 4–8, reorder by drag, the auto-send toggle, friend visits with the visitor mode everywhere, and the 3D Moon scene (centre My Tree + 8 folder trees, night tint) with folder rooms in collection mode.
- **Phase 3:** seasonal decorations, per-planet variants (Uranus shop interior, Saturn record room, Neptune shell) reusing the same room engine and data.

## 10. Concept round result (r68)
- **Variants** (`rounds/r68-mytree-interior-variants.jpg`, Gemini out of 60):
  - **v3, carousel ring around a central lantern: 55, picked.** Turning the ring with a horizontal swipe brings each work to a front "hero" slot. It is the cheapest to build (a cylinder room plus one instanced frame ring) and the best for thumbs.
  - v1, spiral: 43.5. Beautiful, but browsing it needs awkward vertical 3D panning.
  - v2, library shelves: 40.5. Too many props.
- **Room layout, so §2 changes:** one carousel ring per page, 12 frames per ring.
  - A **horizontal swipe turns the ring** and snaps a work to the front.
  - A **vertical swipe changes ring** (page); higher tiers stack more rings around a taller lantern column.
  - The front frame is about 15% bigger and the back frames are softly faded.
  - Frames use rounded-rectangle mats, so works are never cropped to an oval.
  - The player sits low-left and never covers the active work.
- **Follow-ups** (`rounds/r68-mytree-interior-followups.jpg`): stage 1 vs stage 8, visitor + card, the Moon scene (own tree in the centre with 8 folder trees around it), the 2D Moon screen (phase 1) and the 「どの木にしまう？」 sheet. Gemini's fixes:
  - simplify the stage 8 background (fewer balconies and figures);
  - bigger tap targets with backed labels on the Moon folder trees;
  - move the Moon 2D folder chips lower, within thumb reach;
  - more padding between the 8 options in the folder sheet;
  - the same HUD positions in every mode.
- Not yet rendered: owner mode, the moving-in strip and the send/recall frames (about ¥30 more).
