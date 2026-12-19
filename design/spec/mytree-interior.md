# Inside My Tree: the exhibition room (draft, 2026-12-18)

> **OUTDATED in part (2026-12-19), see `design/DECISIONS-LATEST.md`:** §1 / §1.4 keep with a 2 s undo (keeping is final, no undo), §3a one ring of 8 folder trees on the Moon for every kind (now: up to 8 folder trees per planet, inside that planet's My-○○ on the Moon).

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
- `stage`: derived from the count of works inside (published and older than 88 h), with thresholds 1, 3, 6, 11, 20, 33, 55, 88 → room tier 1–8 (owner 2026-12-19: 20 replaces 22; the same stage grows My Tree outside, `lib/planet/planets.ts` growthStage, `components/meadow/myTreeGrowth.ts`).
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

## 11. As built: phase 1 in the meadow lab (2026-12-18)
Lab: `/lab/trip-jupiter?world=meadow` (tap My Tree's door, or fly into it). Code: `apps/web/lib/interior/*` (pure model and ring math, 28 tests), `apps/web/components/interior/*` (scene, gestures, card, hints). Small additive hooks in `MeadowLab.tsx` (mount the room, fly-in door, exit at the door) and `InkWipe.tsx` (an optional `colors` prop for the gold and cream wipe).

**URL flags**
- `?interior=old`: the old gallery (`TripGallery`) instead of the room.
- `?start=interior`: start inside.
- `?visit=friend1|friend2`: visitor mode of a friend's room (mock).
- `?works=0`: the empty nook.
- `?movein=replay`: replay the moving-in flights.
- `?interior=reset`: a fresh mock room.
- `?debug=1`: draw calls, triangles and atlases.
- `?hero=live|off`: the live hero rig, or no hero.
- `?dpr=1`: fixed pixel ratio, for measuring.
- `?shape=square`: square works.
- `?hints=1`: show the first-visit hand hints again.

**Floors are folders (client decision 2026-12-18; replaces "8 floors x 11")**
- The owner makes up to **8 floors** and decides which works go on each floor and how many (1 to 88 on a floor).
- The only hard limit is **88 displayed works in total**. Publishing already stops at 88 published works, and `syncRoom` also caps the display at 88.
- **Floor 1 is the entry.** The owner orders the floors in the order visitors should see them; swiping up goes to floor 2, 3, and so on.
- Each floor has a **name** of up to 8 characters, set from preset chips (お気に入り, さいしん, らくがき, キャラ, ふうけい, たからもの, れんしゅう, きせつ) or free text.
- An empty floor is removed automatically. A new floor is made by moving a work to it ("べつの階へ" → "あたらしい階をつくる"), so an empty floor never exists.
- Deleting a floor moves its works to the floor before it (floor 1's works go to the next floor), with undo.
- **Arrivals:** a work that turns 88 h old lands on the auto floor **「ついたばかり」** at the end, newest first, after any pins there. If 8 floors already exist, it lands on the last floor. The owner sorts arrivals into folders later.
  - Recommendation: keep it this way. Arrivals never disturb the curated entry floor, and the moving-in flight has an obvious place to go.
- **Pins** work per floor: pinned works come first on their floor, in pin order. Unpinning puts the work in the first place after the pins. A work moved to another floor loses its pin.
- **Data:** `RoomState = { works: InteriorWork[], floors: { id, name, workIds[] }[] }`, with `works` as in §3 (`planetId|null`, `publishedAt`, `pinned`). The order of `floors` is the visiting order. `syncRoom` is the one normaliser. It drops works that are not inside and drops duplicates, places arrivals, puts pins first, removes empty floors, and enforces at most 8 floors and at most 88 works.
- **Growth (one source of truth, owner 12/19):** `stageOf(worksCount)` (lib/meadow/treeGrowth.ts) over the works inside ALL the rings (cap 88) is the stage the tree outside shows (own and visited plazas, the Showtime home tree) and the room's decoration; a visited user's room is generated with exactly their plaza `worksCount` (lib/interior/mock `plazaRoom`), checked by `growth.match` in lib/planet/conformance.ts. Back outside with more works plays the stage-up. The stage (1, 3, 6, 11, 20, 33, 55, 88; owner 2026-12-19) follows the total displayed count and sets the size of the lanterns and the extra plants. The number of floors only sets the height of the building.

**Showing any number of works on a floor** (`lib/interior/ring.ts`)
- Up to 12 works: a closed **carousel ring** with `max(n, 6)` places, so a small floor is a partial ring with a work on each side of the front.
- More than 12: a **cover-flow window** on the same arc. Only the front ±3 works are shown, the edges fade, and it wraps around. A slim **scrubber** with "12 / 40" jumps anywhere.
- Frames stay the same size whatever the count. The front frame is 15 % bigger; frames toward the back are smaller and fade into the room's haze. The floors above and below are dimmed (`uDim`).

**Gesture-first (client feedback 2026-12-18: as few buttons and words as possible)**
There are no buttons or menus for floors, editing or leaving. Everything is done by touch:

| Gesture | What it does |
| --- | --- |
| Swipe sideways | Turns the floor's carousel; a throw carries on through several works. |
| Swipe down / up | Pages floors. The room follows the finger: swipe DOWN = the floor above, swipe UP = the floor below (client 2026-12-18). The floor's name shows on a painted ink plate (number and name) for about 1.7 s, then fades. A row of tiny dots on the right shows the position. |
| Tap a side work | Brings it to the front. |
| Tap the front work | Opens the big card. |
| Push up past floor 1 (the lowest floor) | Out by the door; a door icon at the bottom grows and turns gold past 120 px. |
| The small corner icon (bottom left), then pick | Round or square works. It used to be a long-press on the room, which opened it by accident. This is the shared winged-frame setting (`lib/frame/shape`, key `obolo.frameShape`), the same as in the meadow and Showtime. |

- **The card (pattern A, the meadow card's parts):**
  - visitor: tap = keep to Bluena (flies into the pouch, +1, **no undo**, client 2026-12-18); any swipe throws it off in that direction;
  - owner: swipe up = pin or unpin (a pin stamps onto the card); long-press = two icon buttons (pin, Moon = 月へもどす); other swipes close it.
- **Owner edit (no edit button):**
  - long-press a work: every frame wiggles and the work lifts onto the finger;
  - drop it on another place of the ring = reorder (the nearest frame's place; pins stay first);
  - hold it at the top or bottom edge = the next floor up or down; hold it at the left or right edge = the ring turns;
  - on the top floor a dashed **+** plate appears at the top: drop there = a new floor at the top, named with the next free preset;
  - drop it on the Moon icon (top right, shown only while dragging), or flick it up = back to the Moon, with an icon-only undo (a ring timer, 4 s);
  - in edit mode the floor plate stays visible: long-press it = rename (8 characters, preset chips);
  - tap the room or the check icon = done;
  - a floor emptied by moves disappears, which is how a floor is deleted.
- **First visit (once per viewer):** a painted hand shows the sideways swipe and the up/down swipe in turn until the first touch, and a soft up-chevron at the bottom of floor 1 shows the way out (push up). There is no text.
- **Words left on screen:**
  - the work title under the front frame;
  - the floor plate for a moment;
  - the empty-room line;
  - the moving-in toast.
- **Round works are the default** (the works are square pictures cut by a mask):
  - Round: a hand-painted wood-gold brush ring with streaks, a thin cream mat and a gold line.
  - Square: a rounded-square mat showing the whole picture. The card follows the setting (a ring or a square mat).
- **Visitor:** browse, and keep via the card. A friend's floors are browsed with the same swipes.

**Look**
- All room textures are painted at runtime on canvas, so there are no image downloads:
  - honey-wood boards and a shelf with pots and ivy;
  - a rug with a leaf border;
  - a domed rafter ceiling;
  - a bark column with ivy;
  - a cream paper lantern with pink blossoms on every floor;
  - mossy daises with blossoms;
  - a gold-wood rail;
  - a round window with a meadow view, a round door, plants and a mushroom stool;
  - drifting cream paint-dab petals.
- Frames are painted in the fragment shader: a rounded-rectangle wood-gold rim with an ink edge, a cream mat, a gold aperture line and the work from the atlas with a soft inner shadow. Painted feather wings flap gently in the vertex shader.
- Small silver paint-dab sparkles around the front frame. No glow and no bloom.
- Each floor has a painted name plate on its dais (shown on the neighbouring floors; the current floor's name is on the HUD plate).
- The hero (the member on winged Bati) is baked once into a 12-frame flipbook and drawn as one card, low left, clear of the front work. It flies up and down with the camera between floors.

**Measured** (390 x 844, dpr 1, swiftshader, with the meadow unmounted)

| View | Draw calls | Triangles |
| --- | --- | --- |
| Floor 1, mock room (5 floors, 72 works) | 13–15 | 9.2–9.8k |
| Visitor (2 floors) | 14 | 4.1k |
| Empty nook | 12 | 2.2k |

- Thumbnail atlases: at most 3 live (the current floor ±1), each 1024² (16 cells of 256 px, a ring buffer for windows). They are released two floors away.
- The live hero rig would add about 20k triangles and 7 draws; that is why it is baked.

**Open questions**
- Where to keep the Moon-room link once the Moon screen exists (a top-right token for now).
- Whether visitors should start at floor 1 or at the owner's chosen floor.
- Drag-to-reorder is built. Next: a drop indicator (a gap opening on the ring) while dragging, and haptics on lift and drop where the device allows.
- How the 「どの星に飛ばす？」 creation prompt and the send-89th notice look (model and tests are done: `sendWork` bumps the oldest unpinned work with undo, and all 88 pinned blocks sending).
- The floor sign texture uses the web font only if it is loaded; otherwise a system rounded font.

**Shared winged frame kit (2026-12-18, `design/spec/winged-frame.md`)**
- The room's frames are now the kit, drawn in WebGL in `components/interior/frameLook.ts`, still with one draw call per floor:
  - the generated polished wooden ring (`public/frame/jupiter/frame.webp`) sits over the picture (hole 0.43 D);
  - the painted wings (`wing.webp`) are placed by `FRAME_GEO` and flap round their root like the DOM kit;
  - the square shape draws the kit's rounded-square wood ring with the whole picture.
- The front frame's title is on the kit's cream name plate over the lower edge.
- The big card is the DOM `WingedContainer` (ring, plate, wings), zooming out of the room frame.
- The lifted work (edit drag) is a small `WingedContainer`. It shows the **padlock** while it hovers the Moon, because it would become private. Private works never appear in the room itself; they are on the Moon.
- Budgets are unchanged: 13–15 draw calls and under 10k triangles at dpr 1. The kit's two textures are loaded once.

**Audit fixes (2026-12-18):**
- The player is drawn smaller.
- An open card hides its source frame and the 3D plates.
- Plates and titles use the frame title face (Kaisei Decol).
- Wings fade when a frame turns edge-on.
- The HUD scales on iPad.
- The round/square choice moved to a corner icon.
- Mock titles match their pictures.
- Keeping is final for visitors (no undo).
- No UI or data path shows who kept a work.

**Edit drag feel (R123):**
- The lifted work stays large (0.88 of its ring frame, the kit frame). It follows the finger 1:1 with a slight lag (about 60 ms damping) and a speed tilt, rides a little above the finger so the thumb never hides it, and casts a soft shadow (`DragGhost.tsx`, positions written per frame).
- While dragging, the ring opens a gap at the place under the finger (`previewGap`), and the other frames slide apart.
- Holding at an edge shows a filling ring with an arrow before the floor change or turn.
- The Moon and the + plate light up when the work is over them.
- On drop the frame glides into its gap (or back home when there is no place), then the room takes it and turns to it.
- With reduced motion there is no lag, tilt or glide.

## 12. Rings you arrange yourself (owner 2026-12-19; flag on in the lab, `?rings=0` gives the folder floors of §11)
Code: `lib/interior/rings.ts` (pure, 11 tests), `lib/interior/store.ts` (`loadRings` / `saveRings`), `components/interior/InteriorRoom.tsx` (`RINGS`, `OPS`), `roomScene` `blankPlates`. The scene and the card are the same; only the data rules and the nameplate change. It is the shared room, so every planet's My-○○ room gets it.

**What happens (Japanese summary)**
- はじめは輪が1つだけ。88時間たった作品は、いちばん下のこの輪に自動で入りつづける。
- 表札ははじめ空白（文字なし）。`RINGS_CONFIG.defaultPlateText` を 'NEW' にすれば切りかえられる。
- 表札をタップすると、その場で名前を入れられる（1行、8文字まで、空のままでもよい）。持ち主だけ。訪問者はタップできない。
- 作品を長押しで持ち上げて、上か下のはしで止めると、上や下の輪へ移る。一番下の輪にも行ける。乗った輪の表札が金色のふちで光る。
- いちばん上の輪の、さらに上で止めると、新しい輪ができて作品がそこへ入る（表札は空白）。輪は8つまで。
- 部屋に飾れるのは全部で88作品まで（R-DATA-06）。そのため1つの輪も88をこえない。
- 手で動かした作品はその場所のまま。自動で入るのは一番下の輪だけ。
- 空になった輪は、表札が空白のときだけ消える。名前のある輪と一番下の輪は残る。

**Data:**
- Stored as `{ works, rings: [{ id, name, order, workIds }] }` under `obolo.interior.rings.v1.me`, a lab mock until the server.
- The auto-fill ring has id `auto`, always `order` 0.
- A friend's mock floors become rings (the first is their auto-fill ring).

**Input:**
- The plate is focusable: Enter or Space names the ring. In the field, Enter saves and Esc cancels.
- Arrows and the other keys work as before.

**Reduced motion:** the drag has no lag or glide (DragGhost, as before).

Frame: `design/style-ac/tripjup/mytree-rings.jpg` (phone on top, iPad below: one ring, lift above the top, new blank ring, tap the plate and type, named, carry a work up a ring, the plate lights, dropped).
