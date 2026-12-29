# FURNITURE-LAUNCH: 月の家具から惑星へ「とばす」

Status: **IMPLEMENTED (lab + Moon plaza, on by default, `?furn=0` turns it off), 2026-12-29; unified with the decoration placement (§11). Cost ¥0 (no paid generation; placeholder 3D built by code).**
Owner decision (2026-12-29): "とばす" works through **furniture on the Moon**. The sofa has 8 furniture spots and there are 8 planets: **one furniture = one planet**. To fly a Bluena work to a planet you use that planet's furniture. Chat (Bati talk) gets **no** direct fly button. Auto-walk from the button is the recommended form and was accepted.
Companion: `CONSISTENCY-PLAN.md` flows F7 (send to Jupiter / Mercury) and F8 (88 h flight), `PLACEMENT.md` (the decorative placement that uses the same 8 spots), `MOON-ARRIVAL.md` (the hero), `DECISIONS.md` (D2 no re-posting, D3 own works only).

## 0. 日本語のまとめ

* 月のソファのまわりの8か所に、**惑星ごとの家具を最初から1つずつ置く**。家具と惑星は**固定のひも付け**（ユーザーは付け替えも移動もできない）。
* **「とばす」の2つの入口**：(1) ブルーナで作品を開く→「とばす」ボタン。主人公が**自動で歩いて**その作品の惑星の家具まで行き、家具から作品が**小さな弧を描いて空へ飛んでいく**。(2) 家具を直接タップ→その惑星に飛ばせる**自分の作品の一覧**が出る→1つ選ぶ。
* 作品の**種類が惑星を決める**（絵→木星、曲→水星、声→土星、ラジオ→金星 …）。飛ばせるのは**自分で作った作品だけ**（集めた作品は飛ばせない）。
* いま公開済みなのは**木星と水星だけ**。ほかの6つの家具は「**ねむっている**」（暗く、やわらかい布がかかっている、押しても飛ばせない。出る言葉は「まだ ねむっている」だけ）。公開された日に、データ1行（`PLANETS[...].available`）で起きる。
* バティとの会話には飛ばすボタンを**付けない**。絵を作った直後に小さな案内（「とばしに いく」）だけ出して、ブルーナのその作品を開く。
* 家具の絵は**今はコードで作った仮のもの（無料）**。本物の3Dは1つ約¥46.5（Tripo）×9で約¥420、これは**使っていない**（§9）。

## 1. The 8 pieces (ids from `lib/planet/planets.ts` PLANET_IDS; data: `lib/moon3d/furniture.ts`)

The ring is solar order from the sun, clockwise seen from above, starting at the front-right spot: **s1 Jupiter, s2 Saturn, s3 Uranus, s4 Neptune, s5 Pluto, then inward s6 Mars, s7 Venus, s8 Mercury**. The two released planets stand at the two FRONT spots (the first view of a phone), so the pieces that work are the ones in reach. Pieces are drawn 1.25x bigger than their modelled shape (`FURN_SCALE`): about knee-to-hip high on the hero, easy to hit with a thumb.

| Spot | id | Planet | Work kind accepted | Theme (placeholder) | Drawn h / footprint r | State today |
|---|---|---|---|---|---|---|
| s1 | `furn-jupiter` | jupiter | `art` | potted plant (pot, leaves, a pink flower) | 1.00 / 0.375 | **active** |
| s2 | `furn-saturn` | saturn | `voice` | record player (box, platter, tonearm) | 0.625 / 0.425 | sleeping |
| s3 | `furn-uranus` | uranus | `model3d` | crystal on a pedestal | 1.125 / 0.325 | sleeping |
| s4 | `furn-neptune` | neptune | `game` | tiny arcade cabinet | 1.19 / 0.375 | sleeping |
| s5 | `furn-pluto` | pluto | `book` | stack of books | 0.75 / 0.35 | sleeping |
| s6 | `furn-mars` | mars | `video` | movie projector on a tripod | 1.06 / 0.375 | sleeping |
| s7 | `furn-venus` | venus | `radio` | radio with an antenna | 0.875 / 0.375 | sleeping |
| s8 | `furn-mercury` | mercury | `song` | jelly lamp | 1.06 / 0.35 | **active** |

* The user's examples map exactly: record-themed furniture -> Saturn; potted plant -> Jupiter. Mercury got the jelly lamp (its friends ride a jellyfish kit, `FRIEND_KITS`); a music box is the alternative if the owner prefers.
* The kind each piece accepts is **read from `PLANETS[planet].kind`**, not typed twice. If several kinds ever map to one planet, the piece of the planet that accepts the kind is chosen (`furnitureOfKind`).
* Spot layout: the 8 spots of `lib/moon3d/itemPlacement.ts` (radius 6.1 round the sofa centre, 45 degree steps, phase 15.5). They were already searched clear of the rocket, the summon pad, the hero start and its lanes, the sofa's cloud ring (2.3) and the friends' band (7.7); the pieces fit inside the spot rings (r 0.55). Nothing new is placed.
* **Decoration placement == furniture (owner 2026-12-29): one system.** The 8 spots are the furniture's places. `?place=1` no longer switches the furniture off or starts a second system; the old catalog placement runs only with `?place=legacy` (debugging aid) and is not mounted by default. See §11.

## 2. States

| State | Look | Tap | Hero collides |
|---|---|---|---|
| active | full colour model | opens the picker | yes (a disc of footprint + walker radius) |
| sleeping | dim round base under a soft night-blue cloth with a small tassel, same footprint and height (nothing changes in the room when it wakes) | shows the one quiet line "まだ ねむっている" (2.2 s), no picker, no launch | yes |

The state is **pure data**: `stateOf(piece) = PLANETS[planet].available ? 'active' : 'sleeping'`. Core agrees: `POST /v1/works/:id/post` answers `PLANET_NOT_OPEN` for a kind whose planet is not released (`assertReleased`), so a stale client cannot cheat. Previews: `?furnstate=all` wakes every piece, `?furnstate=none` lets all sleep.

## 3. Interactions

1. **Tap a piece** (the pick runs after the friends, Bati, the Bluena and before the summon pad and the sofa; hit area = the piece's base-to-top line, at least 30 px radius):
   * sleeping -> the quiet line.
   * active -> the **picker**: a flat cream card at the bottom: the planet icon and name, up to 6 of the member's OWN works of that kind that were never posted (big thumbnails + title), a back button. Empty -> "とばせるものが ない". Choosing one starts the launch (§5).
2. **"とばす" in a Bluena item's detail** (the opened item of the Moon's seated browser, `OpenedView`; the button shows only for the member's own works whose kind has an awake piece, `canFly`): the detail closes, a seated member is stood up first, the hero auto-walks to that piece (§5). `OpenedView` takes an optional `onFly`, so the compact Bluena sheet (another lane) can show the same button by passing it.
3. **Chat (Bati talk)**: no fly button. After an image is made in chat, show a small hint pill "とばしに いく" (`FURN_TEXT.hint`) that opens that item in Bluena; the button there does the rest. The wording is ready; mounting it in the chat belongs to the Bati image -> Bluena lane (B1).
4. **Not possible in v1**: moving, relinking or removing a default piece; flying a collected work (D3); posting twice (D2: a work posted once can never be posted again, "とんでいる / もう おわった" both read as already posted).

## 4. Words (minimal Japanese, no emoji, no "AI")

`FURN_TEXT` in `lib/moon3d/furniture.ts` (tested for no emoji / no "AI"): sleeping "まだ ねむっている"; empty "とばせるものが ない"; button "とばす"; done "とんでいった"; chat hint "とばしに いく"; errors §7.

## 5. The launch sequence (pure state machine: `lib/moon3d/furnitureLaunch.ts`)

`idle -> walking -> posting -> flying -> done -> idle`, any step can end in `error`; one launch at a time.

1. **start** (item + piece): refused at once (no walking) when: the piece sleeps, the item is not own / not the piece's kind, the item was posted before, or `navigator.onLine === false`.
2. **walking**: the hero auto-walks to the piece's **stand point** (`standPoint`: 0.95 from the piece on the camera side so the hero is seen; the next free side if another solid is there). Gait speed = the sit approach's (`sitSpeed`: a far piece is run to, a near one walked to, the legs follow the ground speed, it arrives at a walk). The path goes round the sofa, the rocket, the pad, other pieces and friends (`planRun` + `clearWay`, never the chat dome circle); solids push the hero out; a hero pressed against something for over a second gives that waypoint up. On arrival the hero **turns to face the piece** (10 rad/s ease).
   * Cancel: any steering press, a held key, an opening pad, a chat or the rocket's play cancels the walk (nothing is posted). Once `posting` starts it cannot be cancelled.
3. **posting**: the item (a small card: paper-white frame, planet-coloured centre; a disc for songs) pops in over the piece and bobs; the core call `POST /v1/works/:id/post` (`lib/works/post.ts`, own works only) is made **only now**. A failure shows the error line and the card goes away: **a launch that did not happen is never animated**.
4. **flying** (core said yes; `lib/moon3d/furnitureFly.ts`, 1.7 s): pop (0.16 of the time), then ease-in along a small arc up and away toward the planet's place in the plaza sky (`lib/moon3d/planets.ts sky.az`: Jupiter to the left, Mercury to the right), 15 units up, 22 back, shrinking to 70 %, fading out in the last 20 %; a trail of up to 12 flat paint dabs (planet colour fading to cream). **No glow, no bloom**: opaque / alpha-blended basic materials only.
5. **done**: the minimal line "とんでいった" for 2.2 s; controls were never taken away (the hero can be steered at once after arriving).
* Core side effects are the existing ones: `posted_at` set once, the 88 h flight around the member's own tree starts (F8), the work's Bluena entry shows "flying". Free (`price 0`); the price (8) is a separate later choice.

## 6. Where the code is

| What | File |
|---|---|
| registry, kinds, states, `canFly`, picker filter, stand point, words | `apps/web/lib/moon3d/furniture.ts` (+ test) |
| launch state machine | `apps/web/lib/moon3d/furnitureLaunch.ts` (+ test) |
| fly / hover poses | `apps/web/lib/moon3d/furnitureFly.ts` (+ test) |
| the member's works for the pickers (B1's `lib/bluena/api.ts listBluena`, own works with their flight state) | `apps/web/lib/moon3d/furnitureSource.ts` (+ test) |
| core call (`POST /v1/works/:id/post`, mock with the same answers) | `apps/web/lib/works/post.ts` (+ test) |
| procedural meshes (all 8 merged in ONE geometry) | `apps/web/components/moon3d/furnitureModel.ts` (+ test) |
| scene part (mesh, colliders, picking, hover, fly-away) | `apps/web/components/moon3d/furnitureWorld.ts` |
| world hooks (option `furniture`, pick `{kind:'furniture'}`, the hero's walk, API `world.furniture`) | `apps/web/components/moon3d/moonWorld.ts` (additive) |
| tap effect `openFurniture` | `apps/web/lib/moon3d/tapLogic.ts` |
| page wiring (hook + picker + line) | `useFurniture.ts`, `FurnitureUI.tsx`, `Moon3DLab.tsx`; "とばす" in `DomeBrowseOverlay.tsx` |
| lab | `/lab/moonfurniture` (demo works, state links, forced failures) |

Page flags: `?furn=0` off; `?furnstate=all|none`; `?furndemo=1` demo works in the pickers (default on the lab page); `?postfail=NETWORK|ALREADY_POSTED|PLAZA_FULL` forces the mock's answer (lab).

## 7. Error cases

| Case | Where it is caught | What the member sees |
|---|---|---|
| offline before starting | `start` (`navigator.onLine`) | "つながらない", no walk |
| offline during the post (`NETWORK`) | `post` answer | the card goes away, "つながらない" |
| already flying / flown / taken back (item posted before) | picker hides it; `start` refuses (`already-posted`); core `ALREADY_POSTED` | "もう とんでいる" |
| kind not accepted by this piece / not own / collected | picker filters; `start` refuses; core `NOT_FOUND` | "みつからない" |
| planet not released | sleeping piece; `start`; core `PLANET_NOT_OPEN` | "まだ ねむっている" |
| My-planet room full of pinned works | core `PLAZA_FULL` | "いっぱい" |
| session ended | core `UNAUTHENTICATED` | "ログインが ひつよう" |
| anything else | | "できなかった" |
| the walk cannot start (not on the plaza, rocket playing) | `goTo` false | "できなかった" |
| the member steers during the walk | cancel | nothing, controls are theirs |
| a second launch while one runs | state machine | ignored |

Error lines last 2.8 s and are `role="status"` (polite live region).

## 8. Accessibility, reduced motion, tiers

* Every target in the picker is at least 56 px high (thumbnails 92-112 px); the piece's hit radius is at least 30 px (the `pickPx` of the plaza is 46); Escape closes the picker; items are buttons with a label "title とばす"; the lines are live regions; nothing depends on colour alone (the quiet / error lines have words).
* **Reduced motion** (`prefers-reduced-motion` or `?reduced=1`): the walk stays (it is the member's own movement, short), the hover does not bob, the fly-away is **0.5 s: the card rises 1.4 units straight up while it fades out, no arc, no trail, no shrink**.
* Tier / age: **none now** (no age gate, no tier difference). The post call is the existing free one; selling (price 8) is a later, separate step and is not exposed here.

## 9. Art plan and costs (nothing spent)

Today: procedural placeholders, vertex colours, no texture, one draw for all eight. Measured (swiftshader, iPhone portrait): furniture **4,064 triangles and 1 draw** (+1 draw and about 130 triangles while the card flies); the whole plaza **about 39.7k triangles / 21-22 draws** against the budget of 80k / 45. A sleeping piece is a cheap cloth shape (about 450 triangles each).

Later, real models (the placement system's rules: at most 2,500-3,000 triangles, at most 200 KB, one 512 px texture; the id and footprint stay, only `theme` -> a GLB path changes):

| Item | Count | Unit | Cost |
|---|---|---|---|
| Concept sheet per piece (one picture each, planet colour, pastel brush look) | 8 | at the existing image rate (to be confirmed before spending) | not estimated here |
| Tripo model of each awake piece | 8 | about ¥46.5 | about ¥372 |
| One shared "sleeping cloth" model (or keep the procedural cloth: ¥0) | 1 | about ¥46.5 | ¥46.5 or ¥0 |
| Retry allowance (about 1 in 2 needs a second try) | | | up to about ¥420 more |
| **Total, one pass** | 9 | | **about ¥420** (about ¥840 with retries) |

Order proposed: Jupiter and Mercury first (they are awake), then each other planet one release before its planet opens. Owner input needed per piece: only taste (the theme list in §1, especially Mercury: jelly lamp or music box).

## 10. Open points / not done

* Evidence images at 390x844 dsf 3 (and 360 / 430, iPad) are in `design/concepts/moon/furniture-launch/` (see the list in CONSISTENCY-PLAN §10); the first view of a portrait phone shows only the Jupiter piece (the Mercury piece is off the left edge), so the 8 pieces are shown with the debug overview camera (`world.debugCam`).
* The card shows a flat colour, not the work's own picture yet (a thumbnail texture on the card is a small later step; the data is in the picker item).
* The flight state comes from B1's Bluena client (`lib/bluena/api.ts`: `listBluena`, `BrowseItem.fly` = ready / posted / back); the picker and the "とばす" button hide posted and taken-back works. A stale detail can still press "とばす" on a work posted from another device a moment ago: the core answers `ALREADY_POSTED` and the line says so (no harm). `furniture.canFly` follows B1's `canFly` (own works only, D3) and adds the piece's awake state; B1's `flyTarget` knows only art and song, the registry covers all 8 kinds.
* Decorative placement (`?place=1`) and the furniture share the 8 spots; the owner decides later whether decorations get their own spots.
* The chat hint pill is specified, not mounted (B1's lane owns the chat's made-image message).
* Not verified on a real iPad; swiftshader only.

## 11. One system: furniture == decoration placement (owner 2026-12-29)

Owner: 「飾りの置き場所イコール家具」. Decoration spots and furniture are the same thing. A member can rotate a piece in 45 degree steps like any decoration, and later swap which design sits there; a piece linked to a planet can only stand on that planet's spot.

* **Rotation**: 8 steps of 45 degrees, the very same `ROT_STEPS` of `lib/moon3d/itemPlacement.ts`; yaw = the spot's facing + turns x 45 degrees (`furnitureLayout.ts rotate / yawOf`). Two round buttons in the edit sheet (left / right) and 8 dots showing the step. Persisted.
* **Swap**: each planet has a list of designs (`FurnitureDef.variants`, first = default): Jupiter plant / bonsai, Mercury jelly lamp / music box (the other six have one until their planet opens). A swap changes the drawing only: planet link, accepted kind, launch and picker stay identical ("same function").
* **The rule** `canPlace(planet, spot)`: true only for the planet's own spot (`wrong-planet` for any other, `no-spot`, `no-piece`). v1 offers no move at all (default pieces stay on their spots); `tryMove` / `useFurniture.tryPlace` refuse every other spot and show the guide line "ここは ちがう ほしの ばしょ" without changing the layout. A future "move" UI must go through `canPlace`.
* **Edit mode**: a round button at the top right ("かざる" / "おわり"; `?place=edit` starts in it). In edit mode a tap on a piece opens its edit sheet instead of the launch picker; launching works as before outside edit mode.
* **Persistence**: `FurnLayout { v:1, items: { [planet]: { variant, rot } } }` in localStorage `moon3d.furn.layout.v1` (`loadLayout / saveLayout`, bad values repaired by `parseLayout`). Core-side storage (per member, with the placement doc) is a later step; the shape is per-planet so it maps to the core's placements 1:1.
* **Rendering**: still ONE merged geometry, one draw; a turn or swap rebuilds that geometry (`world.furniture.setLayout`), no new draw.
* **Legacy catalog placement** (`placementWorld`, `PlacementUI`, 16-item catalog): left in the code behind `?place=legacy`, not mounted by default. Folding its extra items in as further designs of a planet is possible later (the catalog items need a planet link first); not done.
* Evidence (iPhone 390x844 dsf 3): `design/concepts/moon/furniture-launch/40..46-*.jpg`: edit button, edit sheet, turned 90 degrees and swapped to the bonsai, overview after turning Jupiter and Mercury, persisted after reload, picker still working.
* Tests: `furnitureLayout.test.ts` (rotation wrap and yaw, swap, the rule for all 8x8 planet/spot pairs, persistence and repair), `furnitureModel.test.ts` (second designs, rebuild on turn / swap), `furniture.test.ts` (flags).

## 12. The Moon furniture at every planet's "My ~" entrance (owner 2026-12-29)

Owner: the piece linked to a planet stands at the LEFT of the entrance of that planet's "My ~" (Jupiter: My Tree, Mercury: My Island, later Saturn: My Record), in the design the member chose on the Moon; swapping the design on the Moon changes the planet-side piece too.

| What | Where |
|---|---|
| slots, what stands where, rules (pure, tested) | `apps/web/lib/moon3d/planetFurniture.ts` (`PLANET_SLOTS`, `entranceFurniture`, `entranceSolid`, `planetScale`) |
| the mesh (one mesh, one draw, 300-700 triangles, decoration only) | `apps/web/components/planet/planetFurniture.ts` (`mountPlanetFurniture`) |
| the layout source (pluggable) | `apps/web/lib/moon3d/furnitureLayoutSource.ts` (`localLayoutSource`, `setFurnLayoutSource`) |
| mount (guarded, additive) | `components/meadow/MeadowCanvas.tsx` one line after the seats; collider in `components/meadow/MeadowLab.tsx` |

* **Data-driven**: the design = `themeOf(layout, piece)` (`furnitureLayout.ts`), the piece = `furnitureOfPlanet(planet)`; a planet whose piece still sleeps (not released) draws nothing; a planet with no slot draws nothing. Own plaza only (`visitContext() === null`; a friend's My ~ shows nothing of yours), not on sea-trip islands, `?moonfurn=0` hides it.
* **Scale**: the same as the Moon: modelled shape x `FURN_SCALE` (1.25) avatar heights, the planet's hero is 2.9 units, so the plant is about as tall as the hero.
* **Orientation (decided)**: the planet-side piece keeps its OWN fixed orientation (`slot.yaw`, facing the plaza camera and whoever walks up the path); the Moon's 45 degree turn is NOT synced. Why: the Moon turn is relative to the sofa and means how the member likes their room; a piece turned away from the entrance would look broken on the planet. Only the design is synced.
* **Positions** (My ~ at (0, 0), entrance toward +z, left = -x): Jupiter (-3.3, 4.6), Mercury (-3.6, 8.0), both with a 1.25 walk collider. Checked (test): left of the entrance, in front of the tree, more than 8 units from the sofa (right side, 18 degrees), the walk path along x 0 stays free (edge at 2.05 from it), and the landing rocket (`LANDING_AT` (-6.5, 14), 7.2 tall) is 9+ units away, so nothing collides with the rocket, the door or the hero's start. No edit to `rocketLanding.ts`.
* **Live sync**: read on mount; re-read when the layout source fires: a save on this page (`furnLayoutChanged` event, fired by `saveLayout`), another tab (`storage`), and the page coming back to the front (`visibilitychange`, `pageshow`). A member who swaps on the Moon and returns to the planet sees the new design; one that is already looking at the planet in another tab sees it change live. Only a changed design rebuilds the mesh.
* **Core-side save (later)**: provide another `FurnLayoutSource { read, subscribe }` and call `setFurnLayoutSource`; nothing in the scenes changes. The Moon's `useFurniture` would save through the same store.
* **Budget**: +1 draw, +about 300-700 triangles per planet plaza.
* **Saturn (for the Saturn lane)**: `PLANET_SLOTS.saturn` is defined and marked `provisional` (My Record's entrance is not built yet). The generic mount already runs in `MeadowCanvas` for every planet (Saturn's plaza is a `MeadowCanvas` dressed as dunes) and Saturn's piece (record player) appears the day `PLANETS.saturn.available` becomes true. To send the Saturn agent: "Check `PLANET_SLOTS.saturn` in `lib/moon3d/planetFurniture.ts` on screen at iPhone 390x844 against My Record's entrance: set `x, z` to the left of the entrance, keep it clear of the new path and the low walls at the entrance, and the sleeve for the trike's start; adjust `r` (collider). If My Record is not drawn by `MeadowCanvas`, call `mountPlanetFurniture({ scene, planet: 'saturn', material })` from your scene and `entranceSolid('saturn')` for the collider. Do not edit anything else; until the planet is released nothing is drawn."
* Evidence (iPhone 390x844 dsf 3): `design/concepts/moon/furniture-launch/50..53` (Jupiter plant / bonsai, Mercury jelly lamp / music box), `58` (before: plant; the Moon's edit sheet swapping to the bonsai; after: Jupiter shows the bonsai), `54..57` (360x780, 430x932, iPad Jupiter and Mercury).
* Tests: `lib/moon3d/planetFurniture.test.ts` (design follows the layout, sleeping / no slot = nothing, rotation not synced, slots clear of sofa / path / landing rocket, the pluggable source and its events), `components/planet/planetFurniture.test.ts` (one mesh at the slot, live redraw, dispose, Moon scale, Mercury music box).
