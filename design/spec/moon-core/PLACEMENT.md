# Placing decorative 3D items in the Moon plaza (PLACEMENT)

Status: mechanism built behind `?place=1` (off by default until the owner approves). The operators' default catalog comes first; user-made models come later (not built).
Code: `apps/web/lib/moon3d/itemPlacement.ts` (pure model), `placementCatalog.ts`, `placementStore.ts`, `placementController.ts`; `apps/web/components/moon3d/placementWorld.ts`, `placementItems.ts`, `PlacementUI.tsx`, `placementSetup.ts`; `scripts/moonassets/validate-item.mjs`.
(`lib/moon3d/placement.ts` already exists and is the FRIENDS' placement; the item model is `itemPlacement.ts`.)

All distances are in avatar heights (A = 1 hero height), +x = the camera's right, +z = toward the camera, like `rocket.ts` and `summon.ts`.

## 1. The model

Three nouns.

- **Spot**: one of 8 fixed places on the plaza floor (a painted ring, radius 0.55). A spot holds at most one item per owner. Spots never move; this is what keeps every placement valid against the sofa, the pad, the rocket and the walking lanes without checking free-form positions.
- **Catalog item**: what can be placed (id, Japanese name, measured size, footprint, height, scale, idle animation, source). Operators' items now, user items later.
- **Placed item**: `{ spot, item, owner, rot, at }`. `rot` = turns of 45 degrees (0..7, 8 directions, the 「まわす」 button cycles through them) added to the spot's own yaw (the spot faces the first-view camera); saved docs of schema v1 stored quarter turns 0..3 and are migrated on read by x2. One doc per user: `{ v: 1, owner, items[] }`.

### 1.1 The spots (coordinates, tested)

**Owner decision 2026-12-22: 8 spots EVENLY AROUND THE MOON SOFA** (replaces the earlier hand-placed 8). They sit on one ring of radius **R = 6.1** A round the sofa's centre (0, 0), at equal 45 degree steps, phase 15.5 degrees (angle measured from +z, the way the sofa faces, toward +x; x = R sin a, z = R cos a). `SPOT_RING` / `spotAngleDeg` / `SPOTS` in `lib/moon3d/itemPlacement.ts`. No spot has a radial offset.

| spot | angle (deg) | x | z | worst clearance (A) of the spot ring + item (r 0.55) to the sofa ring / pad / rocket / lanes |
|---|---|---|---|---|
| s1 | 15.5 | 1.630 | 5.878 | 0.34 (start-pad, phone) |
| s2 | 60.5 | 5.309 | 3.004 | 1.39 (pad, phone) |
| s3 | 105.5 | 5.878 | -1.630 | 3.25 (sofa, phone) |
| s4 | 150.5 | 3.004 | -5.309 | 3.25 (sofa, phone) |
| s5 | 195.5 | -1.630 | -5.878 | 3.25 (sofa, phone) |
| s6 | 240.5 | -5.309 | -3.004 | 3.25 (sofa, phone) |
| s7 | 285.5 | -5.878 | 1.630 | 0.43 (rocket, wide) |
| s8 | 330.5 | -3.004 | 5.309 | 0.45 (rocket, tablet) |

How R and the phase were chosen (a search over R 3.0 to 6.6 and the phase 0 to 45 degrees; all 3 rocket places, the pad collider (1.27), the rocket colliders (1.42 to 1.48), the hero's start (0.5, 5.17) and its two lanes (half width 0.4), the cloud ring (2.3), the friends' band (anchors start at 7.7)): the front half of the sofa is crowded (the pad at 35 degrees, the rocket at -10 to -52 degrees, the start at 5 degrees, all 3.7 to 4.9 from the centre), so a perfectly even ring has no collision-free solution closer than about R = 5.8; R = 6.1 with phase 15.5 clears every landmark by at least 0.34 (the closest is the start -> pad lane at s1), the back spots are 3.8 A outside the cloud ring. Alternative if the owner wants the items closer to the sofa: R = 4.6 with phase 12 and a radial offset of +1.45 / +1.35 on s1 and s8 (and +0.15 on s2); not built.
s1 (15.5 degrees) is the front-right spot behind the hero's start and the only one in a phone's first view (its ring is at the bottom right); s8 (330.5) is front-left beyond the rocket; s3 to s6 are behind and to the sides of the sofa. Number order: clockwise seen from above (front-right, right, back-right, back, back-left, left, left-front, front-left).
Plan view: `design/concepts/moon/furniture/phase2/renders/spots-plan.png`.

Keep-clear rules (all checked by `itemPlacement.test.ts` for the 3 screen classes x the 3 rocket sizes):
- the sofa's cloud ring (radius 2.3 round the centre);
- the summon pad's collider (`padColliderR`) and the rocket's collider (`rocketColliderR`), for every `?rocketsize` and screen class: gap >= 0.25 for the default size, >= 0.05 for the larger variants;
- the hero's two walking lanes (start -> sofa approach, start -> pad rim), half width 0.4;
- friends' anchors start at 7.7 A from the centre (they fly); every spot is within 6.6 A of the centre;
- spots are at least 0.3 apart ring to ring.
A spot's ring must hold the item: `footprintR x scale <= 0.55`.

### 1.2 Who sees what (visibility rules)

1. The viewer's own items are always drawn (at most 8, one per spot).
2. (Off in the first release: `othersMax = 0`.) On spots where the viewer has nothing, friends' items may be drawn: at most the 3 nearest to the hero, one per spot (the newest wins a shared spot). A friend's item never hides the viewer's own item.
3. Nothing is drawn further than 14 A from the hero; the total never exceeds 12 instances.
4. The server (later) only sends items that passed review, from friends the viewer may see, minus blocked / hidden / reported ones.

Decided: the first release draws only the viewer's own items (decision 2 below).

### 1.3 Limits (hard, in code: `ITEM_LIMITS`, `PLACE_BUDGET`, `VISIBLE`)

| what | limit |
|---|---|
| placed items per user | 8 (= the spots) |
| triangles per item | 3000 (operators / generated), 1500 (the code-built placeholders) |
| bytes per item | 200 KB |
| textures per item | 1, at most 512 x 512, power of two, embedded |
| item height | 0.15 to 2.0 A (default scale applied) |
| footprint radius | at most 0.5 A (ring 0.55) |
| triangles added to the frame | 20,000 (the plaza is about 33,500 of an internal 65,000) |
| draw calls added | 10 (the plaza is 21 of 50) |
| texture memory added | 8 MB (raised from 4 MB on 2026-12-22: one 512 texture counts 1.33 MB, one 256 texture 0.33 MB; five 512 kinds + two 256 kinds fit) |
| drawn at once | own (<= 8) + friends' (<= 3) = 12 instances |

## 2. Item metadata

```ts
CatalogItem = {
  id: string;            // stable, 'cloud-puff'
  name: string;          // Japanese, the only text the UI shows for an item
  category: 'seat' | 'light' | 'plush' | 'plant' | 'sign' | 'decor';
  tris: number; bytes: number;           // MEASURED (a test rebuilds every shape and compares)
  texture: { size: number; bytes: number } | null;
  footprintR: number;    // collider radius at scale 1 (A); 0 = flat, no collider
  height: number;        // A at scale 1
  scale: number;         // default scale
  pivot: 'base' | 'center';   // origin at the centre of the base (stands on the floor) or at the centre
  anim: 'none' | 'sway' | 'bob' | 'spin';   // idle done by the plaza (no skeletons in items)
  tags: string[];
  source: 'builtin' | 'generated' | 'user';
  shape: string;         // builtin: the code key; generated / user: the GLB path
}
```
Idle animations are done by the plaza as a tiny matrix wobble per instance (sway = a slow lean about the base, bob = a hair of lift, spin = a slow turn); reduced motion turns them off. Items carry no skeleton or animation clip.

## 3. UX

### 3.1 How a user places (recommended: option A)

- A small round brush button, top left, switches **edit mode** (the plaza's cream paper and brown ink line; an icon only: a hand-drawn spot ring with a plus; in edit mode a check mark).
- In edit mode every spot shows a flat hand-painted ring on the floor (a wobbly dashed brush circle with a small plus; the ring of a spot that already holds an item is paler; the open spot is rose). The hero can still walk; nothing else changes.
- Tap a ring, or the item on it: a small paper **sheet** opens on the side of the screen the spot is not on (so the spot stays in view). It holds a horizontal row of the catalog's items (a picture and the Japanese name only). Choosing a card **tries the item on the spot at once**, in place, in the real plaza. Buttons, icons only: turn a quarter (arrow), take away (bin, only when the spot holds your item), close (x), keep (check).
- Keep saves (optimistic: the plaza shows it at once, a failed save rolls back and flashes a small "!"). Close or a tap anywhere else on the floor closes the sheet and takes the try-on away. The edit button again leaves edit mode.
- Changing = tap the item again, choose another card, keep. Removing = tap the item, the bin.
- No new text beyond the item names. Labels for assistive tech (aria): かざる / おわり (edit on / off), まわす, かたづける, とじる, きめる.

### 3.2 The options (owner decision D1)

| | how | for | against |
|---|---|---|---|
| **A (built)** | edit-mode button, then tap a ring or an item | no conflict with walking (a hold already means "walk"); the rings teach where things can go; works with mouse, touch, keyboard; nothing can be changed by accident | one extra tap to enter edit mode |
| B | long press on a placed item, a small menu appears (like messaging apps) | the most "familiar" gesture for "remove / unsend" | in this plaza a hold is the walk control (140 ms), so a long press would need a longer threshold and would fight the walk; invisible, nothing says empty spots exist |
| C | tap a placed item at any time to open a small menu | fastest for changing | an accidental tap rearranges the room; taps on the floor near items already mean "walk there" and friends' taps |

Recommendation: A, plus B as a shortcut later (a 600 ms press on one of your own items enters edit mode on that spot), once the walk threshold conflict is settled. B alone is rejected: it hides the empty spots.

### 3.3 Interaction safety (verified)

The edit tap is checked first only while edit mode is on and the plaza view is showing; any other tap falls through to the existing ones (friends, sofa, pad, rocket, sky planets) untouched. With edit mode off (the default state, and the only state when the flag is off) the hook returns false immediately. Items are not tap targets outside edit mode. The sheet is a DOM layer above the canvas, so its taps cannot steer the hero.

## 4. Models: where they come from

- Now: six procedural placeholders built from merged vertex-coloured parts (no texture, one shared toon material, no emissive, no bloom): `cloud-puff` (840 tris), `plush-star` (280), `moon-lantern` (404), `stitch-pouf` (580), `mini-planet` (468), `moon-flowers` (940). Total 3,512 tris for all six, 0 KB of textures. They are placeholders in the pastel storybook style to prove the system.
- Batch 1 (2026-12-22): three generated models sit BESIDE the placeholders (くものクッション / ほしのぬいぐるみ / つきのランプ, `source: 'generated'`, GLBs in `apps/web/public/lab/moon/items/`, loader `placementGlb.ts`, one textured toon material per generated kind, one instanced draw each); the placeholders are marked （かり） until the owner approves replacing them. Report: design/concepts/moon/furniture/phase2/BATCH1.md.
- Next: generated models (Tripo) replace them by id. Loader seam: `kindOf()` in `placementWorld.ts` builds from `SHAPES[item.shape]`; for generated items it becomes `loadGlb(item.shape)` once per kind (preloaded when the sheet opens or when the item is first drawn), then the same instanced path. GLBs are validated with `validate-item.mjs` before they enter the catalog.
- Later: user uploads, same loader, same validator, plus review (section 5).

## 5. Validation of user uploads (future; the script exists now)

`node scripts/moonassets/validate-item.mjs model.glb [--unit 1] [--builtin] [--json]` prints triangles, bytes, textures, bounding box and PASS / FAIL (exit 0 / 1 / 2). It is dependency-free and the server runs the same rules. Its limits are kept equal to `ITEM_LIMITS` by a test.

| rule | value |
|---|---|
| format | one self-contained GLB 2.0, plain (no Draco, meshopt, quantization, lights, emissive-strength) |
| triangles | <= 3000 |
| bytes | <= 200 KB |
| textures | <= 1, embedded, <= 512 x 512, power of two, PNG / JPEG / WebP |
| external files | none (every buffer and image inside the GLB) |
| mesh set | 1 mesh, 1 material, triangles only (no points / lines) |
| skins, animations, cameras | none |
| emissive | none (no glow in the plaza) |
| size | height 0.15 to 2.0 A, reach <= 0.85 A from the origin (footprint ring 0.5), base near y = 0 and centred (warnings, the importer re-grounds) |

Content review and safety (the app has children as users):
1. Automated first: the validator; a decode + render of the model from 4 sides and the texture into a contact sheet; an image classifier on the contact sheet; text detection on the texture (no readable text, names, numbers, URLs on items); a geometry check for degenerate or absurd shapes.
2. Pre-publication review: a user's item is visible to **its owner only** (state `pending`) until it is approved by a human reviewer from the contact sheet; approved items are visible to friends; rejected items show the owner a neutral "can't use this" with no details about the reviewer.
3. Report and hide: on any friend's item, a long press (edit mode) offers two icon buttons, hide this item (instant, local, permanent for that viewer) and report. N (e.g. 2) reports from different users hide the item for everyone pending re-review. Reports are rate-limited and reviewed by operators. Blocking a user hides all their items.
4. Provenance: user items record the uploader, the validator report and the reviewer; a takedown removes the item from every placement at once (placements keep the spot, the plaza simply draws nothing).
5. Quotas per user: 12 uploads total, 3 pending at once, 1 upload per hour, 8 placed. A parental switch (account level) can turn off seeing other people's user items altogether (operators' catalog items still show).
6. Never trusted: ids, owners and numbers in stored docs are re-validated on read (`parseDoc` drops anything unknown, clamps `rot`, forces `owner`).

## 6. Performance policy

- **Instancing**: one `InstancedMesh` per item kind (capacity 12), so N copies of a kind = one draw. All kinds share ONE toon material; textures (later, one per item at most) are 512 max.
- **Draw calls**: one per kind in use (at most the catalog size, budget 10), plus one for the rings in edit mode.
- **Hard caps**: 12 instances drawn (own first, then the 3 nearest friends'), nothing beyond 14 A from the hero, 20,000 triangles, 8 MB of textures added. `canPlace` refuses an item that would break the triangle / draw / texture budget (`reason: 'budget'`).
- **Culling**: by distance (above) and by the world's normal frustum culling is switched off for these meshes (their bounds are the whole plaza); the instance count is what is limited.
- **Shadows**: reuse the world's shared blob shadow batch (one draw already paid); its capacity grows from 24 to 40 only when the flag is on.
- **Colliders**: a round `solids` entry (footprint x scale + the walker's radius) per drawn item with a footprint; they follow the drawn set, so they appear and vanish with the items. The chat camera's obstacle circles are computed once at the start and do not include items (items are small and out of the duo chat's usual line; decision D4).
- **Bend**: items go through the plaza's globe-bend shader like everything else; they stand at y = 0 in world space, so they sit on the floor everywhere.
- **Measured** (headless Chromium, software GL, 390 x 844; steady state): flag off 21 draws / 33.5k tris; flag on, 0 items: the same; 4 items: +4 draws / +2.2k tris; 8 items (6 kinds): +6 draws / +4.7k tris; edit mode adds 1 draw and 16 tris (the rings). Within the budget by a wide margin.

## 7. Data schema and the API seam

Stored doc (per owner), also the server's row shape:
```json
{ "v": 2, "owner": "u_123", "items": [ { "spot": "s1", "item": "cloud-puff", "owner": "u_123", "rot": 2, "at": 1766400000000 } ] }
```
Server tables (sketch): `moon_catalog_items(id, name, category, tris, bytes, tex_size, footprint_r, height, scale, anim, tags, source, shape_url, status)`, `moon_placements(owner, spot, item, rot, at)` with primary key (owner, spot), `moon_uploads(id, owner, glb_url, report_json, status, reviewer, reviewed_at)`, `moon_reports(item, reporter, reason, at)`.

`PlacementStore` (the seam, `lib/moon3d/placementStore.ts`) is shaped like the REST API so the real client replaces the mock in one place (`placementSetup.ts`):

| method | HTTP | notes |
|---|---|---|
| `list(owner)` | `GET /v1/moon/placements/{owner}` | the owner's doc |
| `place(owner, spot, item, rot)` | `PUT /v1/moon/placements/{owner}/{spot}` | the server validates again (limits, quota, budget, spot, item approved); returns the doc or a `reason` (`no-spot`, `no-item`, `bad-item`, `too-big`, `quota`, `budget`) |
| `remove(owner, spot)` | `DELETE /v1/moon/placements/{owner}/{spot}` | idempotent |
| `others(viewer)` | `GET /v1/moon/plaza/{viewer}/others` | friends' approved items the viewer may see, already filtered (blocked, hidden, reported) |
| catalog (later) | `GET /v1/moon/catalog` | items with `shape_url` and content hash |
| uploads (later) | `POST /v1/moon/uploads`, `GET /v1/moon/uploads/{id}` | status `pending / approved / rejected` |

Today: `createLocalStore` (localStorage, own items) and `createMockServerStore` (a fake server in localStorage with a tiny latency, the same validation, optional demo friends via `?placedemo=1`, injectable failures). Default is the mock server. `?placestore=local` selects the plain local store. Storage that is blocked or missing is survived (the session still works, items are just not remembered). The controller is optimistic and rolls back on a refusal or a network failure.

## 8. Flags

- `?place=1` the whole feature (default off; with it absent, no placement code runs and the plaza is as before).
- `?placedemo=1` the mock server also returns four friends' items.
- `?placestore=local` use the plain local store instead of the mock server.

## 9. The operators' catalog: proposal and cost

### 9.1 Proposed 20 (names for the sheet in Japanese; all <= 3000 tris, one 512 texture, <= 200 KB)

| # | item | Japanese | note |
|---|---|---|---|
| 1 | cloud puff seat | くものクッション | exists as a placeholder |
| 2 | plush star | ほしのぬいぐるみ | exists as a placeholder |
| 3 | tiny moon-sign lamp (painted, no bloom) | つきのランプ | exists as a placeholder (lantern) |
| 4 | small crescent swing | みかづきブランコ | the most recognisable silhouette |
| 5 | telescope on a tripod | ぼうえんきょう | |
| 6 | flower pots with moon flowers | つきのはな | exists as a placeholder |
| 7 | moon-shaped mailbox | ポスト | a natural future hook for messages |
| 8 | mini planet model on a stand | ミニわくせい | exists as a placeholder |
| 9 | stitched cushion | ぬいめのクッション | the pouf placeholder |
| 10 | beanbag | ビーズクッション | |
| 11 | paper lantern | ちょうちん | painted, no emissive |
| 12 | easel with a painting | イーゼルとえ | |
| 13 | rocking moon-horse | ゆれるつきのうま | idle sway |
| 14 | mushroom stool | きのこのスツール | |
| 15 | star garland on two posts | ほしのガーランド | |
| 16 | standing clock with crescent hands | つきのとけい | |
| 17 | small felt tent | フェルトのテント | |
| 18 | cloud-sheep plush | くものひつじ | |
| 19 | rocket model on a stand | ロケットのもけい | echoes the landmark |
| 20 | tiny round table with a tea set | おちゃのテーブル | |

### 9.2 Suggested priority for the first 8

1. くものクッション (a seat: most useful, softest silhouette)
2. ほしのぬいぐるみ (the cutest, strong colour)
3. つきのランプ (the plaza's identity; gives a tall item for variety)
4. みかづきブランコ (the hero piece)
5. ぼうえんきょう (a tall, readable shape that suits the Moon)
6. つきのはな (a small plant, a different colour family)
7. ポスト (a landmark-sized item that later connects to messages)
8. ミニわくせい (ties to the planet-jump sky)
The first 8 cover: 2 seats, 2 tall, 2 small, 1 plush, 1 sign: no two spots look alike and each fits a ring of 0.55.

### 9.3 Cost estimate (Tripo, estimates only, nothing was generated)

Model about 46.5 yen each; the 3-view image about 8 to 12 yen each (so 54.5 to 58.5 yen per item first try).

| items | first try (low - high) | with a 50% retry rate (about 1.5 x) |
|---|---|---|
| 8 | 436 - 468 yen | about 650 - 700 yen |
| 12 | 654 - 702 yen | about 980 - 1,050 yen |
| 20 | 1,090 - 1,170 yen | about 1,640 - 1,760 yen |

Add the local cleanup (the existing process scripts: simplify to 3000, bake one 512 texture, ground and centre, then `validate-item.mjs`) at no model cost. Everything is under 2,000 yen for the whole proposed catalog.

## 10. Verification (headless Chromium, software GL)

- `tsc --noEmit`: clean for the app (the only message is the pre-existing `packages/ai` -> `@obolo/shared` unbuilt-package error). `vitest`: all of `lib/moon3d` and `components/moon3d` pass (the placement tests add the model, store, controller, catalog and validator suites).
- Stills: iPhone 390 x 844 at dsf 3 first, then 360 x 640, 430 x 932, iPad portrait 820 x 1180 and landscape 1180 x 820, each with 8 items placed, edit mode on (rings) and the sheet open on a spot in view. Spots in view on the first screen: phones: s6 only; iPad portrait: s6, s2, s4; iPad landscape: all 8.
- Walk test (virtual time): the hero held against five items from five sides stops exactly at each collider (item footprint x scale + the walker, 0.49 to 0.73 A); a teleport into an item is pushed out to the collider's rim; the pad and rocket colliders are unaffected.
- Perf (390 x 844, steady state): flag off 21 draws / 33,457 tris / 53 programs; `?place=1` with 0 items the same (+1 program); 4 items 25 draws / 35,617 tris; 8 items 27 draws / 38,201 tris; edit mode +1 draw. The plaza's friends pop in and out, so single frames read up to 3 draws / ~10k tris higher in every row alike.
- Flag off: `createMoonWorld` gets `place: null`, the pointer hook is skipped, no placement module code runs, the shadow batch stays 24, and the HUD numbers equal the run before this work (21 draws / 33,457 tris).

## 11. Owner decisions (accepted 2026-12-22, recommendations followed)

1. **UX = A**: an edit-mode button, tap a floor ring or an item, a sheet. A long-press shortcut (B) may come later, not now.
2. **First release shows ONLY the user's own items**: `VISIBLE.othersMax = 0` in code. Friends' items (nearest 3) come once the real API and the report flow exist; `?placedemo=1` plus the controller's `othersMax` option still exercise the rule in tests.
3. **The phone's first view** shows only s1 (the bottom-right ring); the others come into view as the hero walks.
4. **The duo-chat camera ignores items**: accepted.
5. **Default-on date for `?place=1`: NOT decided.** It stays off by default until after a real-device check.
6. **Generating the first 8 catalog items (about 450 to 700 yen): NOT approved yet**; decided after the real-device check. Nothing is generated.

## 10. Decisions of 2026-12-22 (owner: all as recommended)
1. One mesh / one material per item stays: idle motion is a whole-item sway, bob or spin. Heavy items target about 2,500 triangles (the 20,000 added-triangle budget stays: eight 2,500-triangle items fill it exactly).
2. Texture budget raised to 8 MB (`PLACE_BUDGET.textureBytes`). Simple items may use a 256 texture (power of two, <= 512 is the rule).
3. The moon lamp does not spin; it has the same very slow, small whole-item sway as the other swaying items (about 2-3 degrees, period 7-9 s).
4. The default placed scale of every catalog item is about 1.3 (the model is authored at its own size, the catalog `scale` enlarges it); `footprintR x scale <= 0.55` is still tested, the collider is `footprintR x scale`.
5. Round 3: all 10 generated models (batch 1-3) are in the catalog; three sizes of texture (five 512, five 256) so that any 8 kinds fit the 8 MB budget. Cut tops came from Tripo clipping objects that fill the picture; the 3-view pictures are now padded to 60 % of the canvas (`scripts/moonassets/furniture-split.mjs`). Report: design/concepts/moon/furniture/phase2/ROUND3.md.
6. Layout and rotation (owner, after seeing the placement): the 8 spots are an even ring of 45 degree steps round the sofa (section 1.1); rotation is selectable in 45 degree steps (8 directions): `rot` is an integer 0..7, `PlacementDoc.v` is now 2 and `parseDoc` migrates v1 docs (rot 0..3) by x2 so old placements keep their direction. Free placement is not wanted for now.
