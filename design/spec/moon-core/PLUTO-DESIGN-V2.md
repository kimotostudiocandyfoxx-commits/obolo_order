# PLUTO-DESIGN-V2: 冥王星 (books): a snowfall world, My Library, eight book places, the snow sled

Status: **DESIGN + closed lab skeleton, 2027-01-01. ¥0 spent, nothing connected to production.** Pluto is built behind switches like Venus (registry `available: false`, server `closed`, cutover area `plutoLibrary` off and never following the master switch).
**Replaces** the 12/19 plan (`design/spec/planet-pluto.md`, `planet-pluto-owner-ja.md`) for structure; what this file does not mention stays as there (frame = book ring, 8 oshi words, 100 pages / 40,000 characters, horizontal text first, swipe to turn pages, `consumedAt 'later'`). Owner decisions 2027-01-01: art cap **¥600**, theme = **snowfall**, content = **books**, wants the dropped Venus **mushroom house** tried as a library (mushroom = bookshelf / library), and other good ideas generated as images for comparison.
Companions: `PLANET-RECIPE-V2.md` (the recipe), `PLANET-AUDIT-V2.md`, `VENUS-DESIGN-V2.md` (the template this follows), `RIDER.md`.
Paths: `W/` = `apps/web/`, `C/` = `apps/core/src/`, `T/` = `packages/core-types/src/`.

## 0a. Owner clarification 2027-01-01 (wins over everything below)

Pluto is built **like every other planet**: Jupiter = pictures, Mercury = songs, **Pluto = books**, and the stage is a snowy Pluto. **In the middle of My Pluto stands the mushroom-shaped My Library** (enterable, past works inside). **Around it, friends' and oshi's posts from the last 88 hours (books) appear in the open world** as book objects (friends / oshi only while a book flies, no strangers, exactly like the Jupiter / Mercury plaza). **Around My Library stand the 8 oshi libraries in a ring.** The books are the member's own written works (stories, poems, essays, picture books, manga). The earlier "own scene vs plaza" wording is only about the code: the player sees the plaza described here.

## 0. The theme found in the specs, in plain words

* **Pluto = books.** Kind `book` (`planetOfKind` already maps book -> pluto), magic name ブック魔法, planet colour 藤 (`fuji`, lilac), `consumedAt 'later'`: the tap card only shows a **taste** (cover + the first one or two lines, about 3 s), the book is read later in the rooms / on the Moon and kept or released (R-PLAY-12).
* **What "books" are:** a member's own **written works**: stories, poems, essays (this is where **book reviews / recommendations** live: エッセイ), picture books and manga (image pages in the same reader). Up to **100 pages / 40,000 characters** per work. Original works only; the member's own text. (Owner wording "book reviews / recommendations / stories as the fan content": reviews and recommendations fit エッセイ, stories fit ファンタジー / 恋愛 / ミステリー / ホラー, see question 1 for a separate "recommendation" tag.)
* **Mood:** the 12/19 owner pick was the **Snowy Lilac Bookland**: snowfall over a book-tower library, **lilac / pink sky (never navy)**, and **nothing moon-like** (no big pale sphere, no crescent building, no craters; the old crescent Bati is retired for the building/vehicle look, see section 5). Soft cute pastel storybook style, matte, **no glow, no black outline, no emoji, no "AI" word in the UI, minimal text**, face-free window layouts (round or arched panes spaced apart, never arranged like a face).
* **Names:** マイ図書館 (My Library, the player's own place) and 推し図書館 (the eight favourite places). Working words for the eight (`PLANETS.pluto.oshiWords`, owner-approved placeholders): ファンタジー / 恋愛 / ミステリー / 詩 / エッセイ / 絵本 / ホラー / マンガ.

## 1. Where Pluto sits in the platform (recipe v2 layers)

| Layer | Pluto |
|---|---|
| L1 shared (call, never rebuild) | animal avatar + `lib/rider` (add one mount `sled`), followers (`PlanetFollowers`, scene `pluto` added to `FollowerScene` / `SCENE_BATI`), Moon furniture slot (`PLANET_SLOTS.pluto`, provisional; the Moon piece `books` already exists in `lib/moon3d/furniture.ts`), rocket (landing, departure), 88 h rule + around + friends/oshi (`/v1/me/around`), works/post flow, plaza routes, telemetry, camera rules, budgets, reduced motion, conformance, registry, growth contract, shared quality tier |
| L2 data | `PLANETS.pluto` (exists: kind `book`, colour `fuji`, words, `wake 'snow'`, `paint`), registry entry (section 16, **done**) |
| L3 Pluto-only play | the snow glade and the sled ride, the eight book places (sit at the bench, a fan of books), the **book reader** (page turns, resume page), the shelf-wall interior, the taste card, the snowfall |

Rule of two: nothing is promoted from Saturn / Venus unless it carries no planet words. The camera limits, the tier and the timed-media rules are read, not copied.

## 2. Scene type: own scene (not the plaza pack)

**Decision: OWN scene** `components/pluto/*` with pure state in `lib/pluto/*` (same as Venus / Saturn), mounted at `/pluto` once the area opens, at `/lab/pluto` now. Reasons: `MeadowCanvas.tsx` is 2,178 lines with per-planet branches (recipe §1 step 4); the old `components/planet/library` pack (book cottages, snow wake) stays only as the conformance target until cutover (like Saturn's dunes pack) and is retired with it; the Pluto play (sled to a book place, sit, pick from a fan, enter the library) is not a plaza walk. Followers use the shared DOM layer (`PlanetFollowers`, `scene 'pluto'`), the Moon furniture the shared mount, the rocket the shared landing.

## 3. The world and its scale (proposed frozen numbers, `lib/pluto/config.ts`)

Units = plaza units (the animal is drawn `RIDER_H` 2.2 tall here; the plaza hero is 2.9).

| Thing | Proposed | Notes |
|---|---|---|
| Ground | a snowy lilac-pink plain with soft rounded drifts (height <= 0.4), ONE displaced grid, painted tile later (`plutoG1` / `G2`) | light, never navy; snow pines (instanced) and lantern posts around |
| Sky | light lilac / pink / periwinkle dusk dome (`plutoS1` panel later); small flat white snowflakes falling | snow is flat white dots, no glow, no bloom |
| **My place = the GLADE** | round, shallow hollow, rim radius **22**, depth **1.5**, flat floor radius **9**, cosine wall (slope under 8 deg); the library stands on the floor; snow falls thicker here | "snow-globe" feel, a cosy hollow, NOT a bowl you lie in (that is Venus) |
| My Library (building) | **the MUSHROOM library in the exact centre**: footprint half-width **3.2** (cap wider, about 4.6 at stage 8), about **9** tall at stage 8, entrance toward +z, door at (0, 3.4), stand spot (0, 5.6), tap radius 2.2 | stand-in is built as a mushroom; the final look is refined by the image rounds (M1 mushroom variants; B1 / B2 / B3 are comparison ideas only) |
| **Plaza of flying books** | friends' / oshi's books posted < 88 h drift on two rings round the library inside the glade: inner ring radius **12** (6 books, height 3.4), outer radius **17** (8 books, height 4.6), slow orbit and a small bob (`lib/pluto/around.ts`, 14 at tier high / 10 mid / 6 low) | the newest takes the inner ring; tap a floating book = the taste card (same rule as the places) |
| **Oshi libraries x8** | each a small mushroom library on a clearing: rim radius **9**, floor radius **4**, a tiny dip 0.5; a small book building + a **bench** at (0, 3.6); a blank ribbon bookmark with the genre word; ring of 8 at radius **58** from My Library, 45 degree steps, the first straight north (-z) | not enterable in v1 (section 4) |
| Sled | cruise **6 u/s**, turn rate cap **1.5 rad/s**, brake about 0.6 s, walk **3 u/s** | tune in the lab, freeze after the owner's iPad pass |
| Enter a glade | rim crossing (hysteresis 1.2) -> the sled folds into the Bati companion, the animal walks to the bench / the door (auto-walk, about 2.5 s, no loading) | |
| Moon furniture | `PLANET_SLOTS.pluto` left of the library steps (provisional until seen on screen) | shared mount |

## 4. My Library (mushroom, centre), the entrance building, the inside (past works), the eight places

**My place (マイ図書館)** = the glade + the library + lanterns; it **grows in 8 stages** (section 8). **The entrance building is enterable** (owner rule for every planet): walk to the arched door (usable from stage 2) -> the inside.

**The inside (past works):** a round reading hall whose **wall is a curved shelf**: **8 columns x 11 rows = 88 = the My-plaza cap**. Past works (posted and inside, newest first) stand as **books with their spines out**, newest lowest and nearest the door (`lib/pluto/archive.ts`: slot = n % 8, row = n / 8); drag sideways turns the round wall, drag up/down climbs; the view shows 5 columns x 3 rows. Tap a spine = the **reader** opens (one page at a time, cream paper, horizontal text, 2 font sizes, swipe left/right turns pages, resume page remembered per work, close = back to the shelf). Spine colour = the genre colour, a tiny blank emblem, a small date tag. Exit button `でる` returns to the glade at the door. Moon furniture and followers present. The 88 h rule: my own works that are **flying** (< 88 h) float round the library with the friends' books (mine marked by a small ribbon), works **inside** (>= 88 h) are on the shelves; the split comes from the server (`flying` vs `inside`), never computed by the web.
Lab status: a CSS/DOM stand-in (`PlutoInterior.tsx`) exercises the logic; the real interior is a 3D room from the concept sheets `plutoI1..I5` (shelf wall on a cylinder, round window with snow, rug, reading chair, stove, ladder).

**Eight oshi libraries (推し図書館):** small mushroom libraries on clearings in a ring round My Library. Interaction (tested in the lab): ride in -> dismount -> walk to the **bench** -> a **fan of up to 8 books** of that genre opens at the bottom of the screen (the friends' / oshi's books with a work **flying < 88 h**, newest first; owner rule 2026-12-30) -> tap a book = the **taste card** (cover colour, title, author, the first 1-2 lines, about 3 s on screen) -> **tap the same book again = keep it in Bluena** (explicit second tap, the Saturn / Venus rule; doing nothing keeps nothing; question 2) -> `のる` returns to the sled. The look of the small libraries is **mushroom** like My Library (the lab draws them as small mushrooms in the genre colour); other looks for comparison: **book cottages** (open-book A-frame with a blank ribbon bookmark, the old spec), **mushroom reading nooks** (owner request), igloo / lantern huts, and so on (`plutoM2`, `O1`, `O2`). Not enterable in v1 (no per-place interior; an optional later door-less shelf beside the bench); each shows its word on a ribbon / flag and a small dim mark of the genre.

## 5. Vehicle and the rider (animal on a Bati mount)

* The user's **current animal** rides; the vehicle is a **snow sled form of the existing Bati body**: the Bati face and rig stay (`public/saturn/trike-body.glb` family and the glasses fit in `lib/rider/glasses.ts`), the sled part is a **new body** without a second face (lesson of Venus `venusH1`: the deck sheet drew a face; the sheets `plutoV1` are face-free on purpose).
* **Owl pattern (owner 2027-01-01, wants to SEE it):** a **soft round snowy-owl Bati** (round fluffy body, small wings, ear tufts, tiny beak; it keeps the Bati's own face) with the animal seated on its back; sheet `plutoV3` (6 variants, fox rider, front / 3/4) and `plutoV4` (snow sled, snowball, book-boat, penguin, reindeer, book glider, lantern balloon). The vehicle is chosen from these; the mount code (`lib/rider` form, seat node, hand anchors) is the same work whatever the body is, and an owl needs wing / tuft motion as rig-free procedural flaps.
* Candidates (image round `plutoV1`, 6 face-free ideas): **book-cover sled with a ribbon bookmark tail (recommended: it is the theme and is cute)**, snowball sled, ice-skate boot, hot-cocoa mug sled, paper-boat sled, page toboggan. `plutoV2` shows a fox on the book sled (side, front 3/4, back, getting off) to fix seat, scale and pose.
* New mount form **`sled`** in `lib/rider` (RegistryEntry `ride: 'sled'` is added; `RideForm` gets it when the mount is built): a SEATED pose on the sled body (sits like Jupiter / Mercury / trike), two hand anchors on the front curl, lean into turns (roll up to 8 degrees, bank <= 3 deg on the camera), scarf / tail / ear lag; `clipCheck` for all 8 animals. **Rig / pose lane needs:** a seated-on-sled pose (legs forward, hands on the rim), the dismount (0.8 s) and the mount (0.8 s), a **sitting-on-a-bench idle** for the oshi place (a seated idle exists for vehicles; the bench sit is a variant), and **reading idle** (book in hands) as a nice-to-have. No skin changes. The lab uses a standing idle on a box sled as a stand-in.
* Crowd (friends/oshi in the glade): baked / instanced animal on a sled, not a new friend kit (the old `crescent` kit stays a fallback only; do not make more kits).

## 6. Camera (shared rules + one Pluto tweak)

The plaza follow camera (FOV 38, no shake, no FOV push, bank <= 3 deg, about 1.4 s ease), all touch targets in the lower 60 % of the screen, controls within thumb reach. At a book place the camera settles about 14 % closer on the place (1.2 s ease; a cut under reduced motion). Inside the library the DOM / 3D room keeps the same limits (no head-bob, no inertia surprises). Reduced motion: snow keeps falling but slower and without sideways sway, beats halve, the camera does not ease.

## 7. Content: the reader, the taste, keep, and what a "book" work is

* **Work shape:** kind `book`; `text` (one-line title, shown on the spine and the card), `genre` (one of the 8 ids, reuse `works.genre`), **pages**: text pages (plain text; ruby is a later option) or image pages (picture books, manga, up to 100), an optional cover image (without one a **procedural cover** in the genre colour + the title is drawn; no generated art).
* **Taste** (tap card, `sample`): cover + first 1-2 lines (each at most 22 chars) for ~3 s, no audio; **keep = second tap** (Saturn / Venus rule, question 2). The old plaza tap card may keep the 3 s taste + auto-keep (old spec) for the plaza-type planets; Pluto uses the explicit second tap in the places and the shelf (one rule across the new planets).
* **Reader** (`lib/pluto/reader.ts`, tested): paginate (about 420 characters per page, breaks at a newline or a full stop), horizontal swipe = page (mostly horizontal, 40 px), **resume page** per reader and work (localStorage in the lab, the core later), limits 100 pages / 40,000 characters, font steps 1 / 1.2. Past the last page: the next work on the shelf (keeps the "next" meaning). Close = pull down / button.
* **Where it is read:** the library interior (own past works), Bluena's shelf (kept books, with the resume page), the Moon (later). Picture books / manga use the same reader with image pages.
* **Making books:** unchanged design: ブック魔法 in the Moon furniture flow (`POST /v1/works` + pages, post flies it from the Moon furniture); the maker (Bati make tool / a simple page editor) is a separate lane, not part of this scene.

## 8. Growth: the My Library MUSHROOM, 8 stages (additive, thresholds 1-3-6-11-20-33-55-88)

Same rule for every planet: each stage keeps the previous and adds a visible piece; stages 4 and 8 add a real new silhouette. The piece names are **look-neutral** (`lib/pluto/config.ts` `GROWTH_PIECES`), and the lab draws them on the mushroom (built, stills 12-*):

| Stage | Works | Beat (what it becomes per look) |
|---|---|---|
| 0 | 0 | a seed: one tiny mushroom on a snow mound |
| 1 | 1 | the stem and a small snow cap (no door yet) |
| 2 | 3 | the **door** (arched, brass knob, two snowy steps): enterable from here |
| 3 | 6 | round windows with warm lamp panes (spaced, face-free) |
| 4 | 11 | the wide spotted cap (a new silhouette) and a taller stem |
| 5 | 20 | a balcony / outside stair with a rail |
| 6 | 33 | an annex: a small second mushroom beside it |
| 7 | 55 | lantern posts, ribbon bookmark banners, more windows |
| 8 | 88 | the crown: a star lantern + flag (no moon, no crescent) and the grand silhouette |

Art: stages 0 / 4 / 8 as Tripo models of the picked mushroom, the rest as procedural add-ons (sheet `plutoX1` mushroom growth shows the nine steps; `plutoX2` book-tower growth is a comparison only). The oshi libraries do not grow (snow, lamps and their word only).

## 9. Friends, oshi, the 88 h rule, followers, showtime, rocket, explore

* **Who appears:** only members with a **book flying (< 88 h)**, friend or oshi, via the shared `GET /v1/me/around?planet=pluto` and the shared flying-work query (audit P1-5). Strangers: none at first (uniform rule; decision shared with Venus, question 3). They appear as **floating book objects round My Library** (section 3, the plaza, 14 / 10 / 6 by tier), as sleds gliding round the glade (plaza crowd, <= 8 by tier), and as **books in the fan** of the matching oshi library.
* **Moon furniture:** slot at the library's left (provisional); design synced from the Moon (the `books` piece).
* **Followers:** Bluena floats over the shoulder, Bati is the sled (`mount` mode, like Jupiter / Mercury); hidden under the reader overlay.
* **Showtime:** a **snow background** (`'snow'`, blurred snowfield + library) and a **book-stack armchair** seat; the show shows the cover and the first page for ~8 s per post (no audio), hands-free, friends' and oshi's books one after another (`showSec`). Not built in the lab.
* **Rocket:** `rocket.destination: 'never'` until the landing and the furniture slot are done, then `'always'`. Landing in front of the library steps (spot in the registry `landing` later), clear of the slot and the sled start. `plutoL1` is the mood image. Blocked like Venus on the Jupiter-only `LANDING_AT` constant (recipe §6).
* **Explore (later, optional):** floating snowy islets with book towers and ribbon words; gate off.

## 10. Server, flag, migrations (design only; nothing in `apps/core` or `packages/` is changed yet)

| Need | Design | Where | Migration |
|---|---|---|---|
| planet gate | `PLUTO_ENABLED` (default false), `FLAGGED_PLANETS` += `pluto`, `openPlanetsOf`; all Pluto routes answer `PLANET_NOT_OPEN` while off; registry `server: 'closed' -> 'flagged'` | `C/config.ts`, `C/planets/open.ts`, `T/planets.ts` | none |
| kind `book` rules | `kindRules.book`: cover image optional (`mainMedia` must allow "no main file" or text; generalise `KindRules`), `maxPages 100`, `maxChars 40000`, image pages <= 100 each <= the art size limit; the core validates, never converts | `T/planets.ts`, `C/works/create.ts` (`MAIN_MEDIA.book`) | none |
| pages | table `work_pages (work_id, idx int, kind 'text'|'image', body text null, media_id null, primary key (work_id, idx))`, `ON DELETE CASCADE`; `PUT /v1/works/:id/pages` (whole list, own work, before posting), `GET /v1/works/:id/pages` (own, or visible: flying / inside / collected) | `C/works/pages.ts` | **0027_pluto_books.sql** |
| genre | reuse `works.genre` (0023): ids `fantasy romance mystery poem essay picture horror manga`, words as `PLANETS.pluto.oshiWords`; new `T/plutoGenres.ts`, a test keeps web `lib/pluto/config.ts`, the planet config and core equal; `PATCH /v1/works/:id/genre` generalised to `genreIdsOf(kind)` (shared with Venus) | `T`, `C/works/create.ts` | none |
| title / one line | `workTextOf(kind)` (shared with Venus); shown on the spine and the card | `T`, `C/works/mapping.ts` | none |
| resume page | `book_positions (user_id, work_id, page int, updated_at, primary key (user_id, work_id))`, `GET/PUT /v1/me/books/:workId/position` (clamped to the page count, only for works the user may read); purged in `purgeUser` | `C/books/*` | **0027** |
| place shelf feed | `GET /v1/planets/pluto/shelf?genre=<id>&limit=8`: that genre among friends + oshi with a book flying (< 88 h), newest first, on the shared flying query; each item `{ workId, genre, title, author { userId, displayName, avatarSpec }, pages, postedAt, cover? , firstLines[2] }` | `C/pluto/feed.ts` | none |
| keep | `POST /v1/bluena/collect` as today (kind `book`, with the resume position); the explicit second tap calls it | existing | none |
| moderation | text works need the report / hold flow and a word filter for minors' genres (恋愛 / ホラー); see section 11 | `C/reports` | maybe a flag column later |

**Release list:** add `0027_pluto_books.sql` after Venus's proposed `0026_radio_positions.sql` (and after `0025`; `0022` is still contested for the avatar proposals). **Tests to write with it:** kindRules + genre equality, routes closed (`PLANET_NOT_OPEN`), the 87:59 / 88:00 boundary through the shared query, page limits (100 pages / 40,000 chars rejected above), resume clamp + ownership, purge. Web: swap `fakeSource` for a `coreSource` (same interface `PlutoSource`, `lib/pluto/types.ts`).

## 11. Legal and safety points (before any opening; the legal list for Venus L-V1..L-V7 is the model)

1. **Copyright of text:** only the member's own original writing; no uploading of other people's novels or lyrics; terms + a report path. Book **reviews / recommendations** may quote only short passages; no real commercial **book covers** as the cover image (copyright / trademark): the recommended default is the procedural cover, with the member's own drawing as an option.
2. **Minors and sensitive genres** (恋愛, ホラー, ミステリー): word filter + report hold; sensitive genres visible to friends only in the strangers lane if the owner later adds one (shared decision with Venus, age tiers are deferred, owner D11).
3. **Personal data in text:** members may write real names / contact details in a story: the report flow and a "do not post contact details" note; no indexing outside the app.
4. **Fonts:** the reader font must be licensed for embedding (an OFL Japanese font; record it in the licence file).
5. **No generated-art claims:** procedural covers and the member's own art only; no "AI" word in any UI string.
6. **Data:** pages and positions are personal data: purge on account deletion (`purgeUser`), no third-party analytics on text.

## 12. Performance budgets (target <= 36 draws / <= 60k triangles; ceiling 45 / 80k; planned ~25 draws / ~54k)

| Part | Draws | Tris |
|---|---|---|
| snow ground (displaced grid, 9 glades cut in) | 1 | 20k (tier grid step 2.4 / 3 / 4) |
| sky dome | 1 | 0.7k |
| pines, lantern posts (instanced) | 1-2 | 3k |
| My Library (one merged mesh or one GLB) + growth add-ons | 2-3 | 3k-8k |
| 8 oshi places (one merged or one base GLB instanced x8, per-instance tint) | 2-3 | 6k-24k (LOD 1k beyond 40 u) |
| Moon furniture at the library | 1 | 0.7k |
| hero animal on the sled | 3 | 12.5k |
| crowd on sleds (<= 8 baked / instanced) | 2 | 4k |
| snowfall (one Points, tier 300 / 600 / 900 flakes) | 1 | 0 |
| FX / wake puffs / sprites | 2 | 1k |

**Measured** (lab, software GL, 390x844 dsf 3, stage 8, ride, mushroom + floating books): **9 draws, 47.8k triangles at tier mid** (earlier book-stack stand-in: 30.9k / 43.5k / 59.9k at low / mid / high; the rider is 12.2k of that). Real-device frame time is NOT measured. The quality tier is the shared `lib/perf/qualityTier.ts` (Pluto knobs in `lib/pluto/tier.ts`: flakes, pines, ground step).

## 13. Procedural (¥0) vs image (¥) vs Tripo (¥)

| Piece | Class |
|---|---|
| glade terrain, snow, pines, lanterns, sled stand-in, bench, snow, growth add-ons, shelf wall, reader, covers (procedural), fan | procedural / code, ¥0 (built in the lab) |
| concept images (section 15) | image, about ¥8.6 each |
| ground tile, path tile, sky panel | image (3 jobs), then the free tiling script |
| My Library hero (chosen look), ONE oshi base mesh (instanced x8 with tint), the sled body | Tripo about ¥46.5 each, only after the owner picks, views split + committed first |

Estimate: 30 concept images about ¥258, 4 gated sheets about ¥34, up to 4 Tripo about ¥186 = about ¥452, under the **¥600 cap** with about ¥148 for re-rolls.

## 14. Phases (Claude-only effort; S under 1 day, M 1 to 3 days, L a week+)

| Phase | Content | Effort | Needs |
|---|---|---|---|
| **P0** | this design; the image rounds R1-R6 (section 15); the owner picks the library look, the oshi look, the sled; freeze section 3 numbers after a lab pass | S + owner (about ¥258) | owner picks |
| **P1** | registry + area (**done**); `PLUTO_ENABLED`, `kindRules.book`, `work_pages`, positions, genre, shelf feed (core tests); migration number decided | M-L | audit P1-5 shared query helps |
| **P2** | world shell in the lab (**built as stand-ins**); replace the stand-ins by the chosen designs (procedural first, GLB after P5); `sled` mount in `lib/rider` + its pose lab (seated, bench sit, dismount) | L | rig lane for poses |
| **P3** | book places: fan, taste card, second-tap keep, real source behind the flag (the lab version **is built**); the reader on real pages; the interior as a 3D room | L | P1 server |
| **P4** | growth 8 stages in the chosen look, Moon furniture slot checked, followers on screen, rocket landing + departure, showtime (snow background + book-stack armchair), rooms | L | audit P1-3, P1-4, P1-6, P2-2 |
| **P5** | Tripo models after the owner's pick, frame (page ring), conformance run, iPad check by the owner, release prep (still closed) | M + owner | owner iPad |

## 15. Paid art: the prepared concept rounds (NOTHING is spent: `approved: false`, the coordinator flips it per run)

File `scripts/profileart/pluto-jobs.json` (dry run OK: `TASK=pluto DRY=1 ANIMALS=... node scripts/profileart/make.mjs <out>`), ledger `design/concepts/moon/profile-art/spent-pluto.json`, cap **¥600**, per run **¥150**. Images est ¥8.6 (measured 7.8 to 9.9; **MAX_YEN >= 12 per image in a run**), Tripo est ¥46.5 (one per run). Refs live in `scripts/profileart/pluto-refs/` (the 12/19 chosen board `snowTower.jpg`, `bookland.jpg`, and the owner's mushroom-nooks screenshot `mushroomNooks.jpg`). All prompts are face-free (no people, no eyes on objects, windows spaced apart), no text, no glow, no moon shapes, light lilac-pink sky.

| Run | Ids | MAX_YEN | What |
|---|---|---|---|
| **R1** | plutoM1, plutoM2, plutoB1, plutoB2, plutoB3 | 60 | **M1 mushroom LIBRARY x6** (cap = snowy roof, stem = shelves, arched door, stairs, flag; owner request), **M2 eight themed mushroom reading nooks** (oshi genres), **B1 six other ideas** (lantern cabin, igloo dome, book tower, tree house, cocoa hut, lighthouse of books), **B2 six more** (open-book house, conservatory, page windmill, teapot, paper-lantern pagoda, snow-globe hut), **B3 book-tower refresh x4** |
| R2 | plutoW1, plutoW3, plutoW2, plutoH1, plutoH2 | 60 | **W1 = the owner's composition** (mushroom My Library in the centre, floating 88 h books, ring of 8 mushroom oshi libraries, snow, lilac sky), **W3 = the same as a phone portrait**, W2 = mushroom village alternative; **My place 4 variants** (snow-globe glade ideas); My place portrait view |
| R3 | plutoV1, plutoV2, plutoG1, plutoG2, plutoS1 | 60 | **vehicle ideas x6** (face-free), fox-on-sled views, ground tile, path tile, sky panel |
| **R3b** | plutoV3, plutoV4 | 24 | **owl-shaped Bati x6** with the fox rider seated (front / 3/4), and **other vehicle ideas x7** (snow sled, snowball, book-boat, penguin, reindeer, book glider, lantern balloon), all with a plain Bati face |
| R4 | plutoO1, plutoO2, plutoO3, plutoO4 | 48 | 8 oshi **book cottages**, 8 oshi places in other shapes, one oshi place with the fan of books, 8 floating book objects |
| R5 | plutoI1, plutoI2, plutoI3, plutoI4, plutoI5 | 60 | interior concepts (library hall, mushroom interior, shelf close-up, reader page mood, cocoa-hut interior) |
| R6 | plutoX1, plutoX2, plutoF1, plutoL1 | 48 | growth strips 0-8 (mushroom, book tower), winged frame (book ring), rocket landing |

Total images **30 = about ¥258**. **Gated** (`hold: true`, run only when named, after the owner picks): `plutoZ1` library 4-view, `plutoZ2` oshi nook 4-view, `plutoZ3` sled 4-view, `plutoZ4` interior set (edit the prompt to the picked design first; then `node scripts/profileart/saturn-split.mjs design/concepts/moon/profile-art/pluto-<id>.webp scripts/profileart/pluto-refs/views/<name> grid2 front,side,back,top` and commit the views); then Tripo `plutoT1` (library), `plutoT2` (ONE oshi base, 8 instances), `plutoT3` (sled body), `plutoT4` (optional second building). Run order recommendation: R1 first (the owner asked for the mushroom library and other ideas), R2 + R3 next, pick, then R4 (narrowed to the picked oshi style), R5, R6, then the gated sheets and Tripo.

## 16. Registry, areas, status (built, closed)

* `W/lib/planet/registry.ts` `pluto`: `available false`, `scene 'pluto'`, `server 'closed'`, `coreProvider false`, `entry { route '/pluto', area 'plutoLibrary' }`, `sky null`, `rocket never / no landing / no departure`, `furnitureSlot 'provisional'`, `followers dom/pluto`, `ride 'sled'`, `glReport true`. `SceneType` gained `'pluto'`; `FollowerScene` / `SCENE_BATI` gained `pluto` (mount); `PLANET_SLOTS.pluto` provisional; `newWorldAreas.plutoLibrary` (default off, never follows the master; flip condition written) + its row in the test table; registry test: pluto is never a rocket destination.
* Conformance: the hard `reg.*` items pass; soft WARN `plat.landing / departure / furniture / cutover` until built (the same four WARN as Venus).

## 17. Build status (2027-01-01): a closed ¥0 lab skeleton with stand-ins

| Piece | State | Where |
|---|---|---|
| pure logic: frozen numbers, terrain height + sites, sled / walk state machine (ride -> dismount -> walk -> nook / door -> mount), snowfall (deterministic, wraps round the camera, calm mode), shelf slots + view window, reader (paginate, taste, limits, resume, swipe), fake feed, tier | done, **21 unit tests** | `W/lib/pluto/*` |
| scene: snow plain with 9 glades, dusk sky, pines, snowfall (1 Points), **My Library = the mushroom stand-in in the centre** (grows 0..8 by `?stage=`), **8 mushroom oshi libraries in the ring** (one merged mesh), **friends' / oshi's 88 h books floating round the library** (1 instanced draw, `around.ts`), sled stand-in + the user's animal standing on it, book fan + taste card + second-tap keep at a place, shelf-wall interior (DOM) + reader | done (procedural stand-ins, closed) | `W/components/pluto/*` |
| lab route | done | `/lab/pluto` (`?animal= &color= &look= &manual=1 &stage=0..8 &start=ride|nook|door &calm=1 &tier=low|mid|high &norider=1 &own=N &inside=1 &empty=1`) |
| QA harness | done | `scripts/plutoplay/{build.sh,entry.tsx,shots.mjs}`, `window.__pluto` (step, state, stats, go, tp, enter, leave, stage, tapBook, door), `window.__plutoIn` (state, scrollTo, open, turn, close) |
| stills | iPhone 390x844 dsf 3, 360x780 calm low, iPad 820x1180: growth 0 / 2 / 5 / 8, riding, walking, a book place with the taste card and the kept toast, the shelf, the reader | `/tmp/claude-0/pluto-media1/` |

**Not done (next):** the real looks (image rounds); the seated sled pose, bench sit and dismount pose (rig lane); the Bati face on the sled; followers seen on screen (the lab page mounts `PlanetFollowers scene="pluto"`, not checked by eye); Moon furniture mount in the scene; rocket landing / departure; Showtime; the core (flag, kind rules, pages, positions, shelf feed); the 3D interior; real cover / page images; crowd of sleds; painted ground / sky tiles (after R3); quality tier auto-downgrade controller wiring; real-device frame time.

## 18. Defaults decided (the owner found the questions confusing; these stand unless he says otherwise)

1. Books = the member's own written works (stories, poems, essays incl. book reviews / recommendations, picture books, manga). No separate "recommendation" kind; no real commercial covers (procedural covers by default).
2. Keeping a book from a place or from the floating books = tap it (taste card), **tap the same book again** (same as Saturn / Venus). Nothing is kept by doing nothing.
3. Who appears: friends and oshi only while a book flies (< 88 h); no strangers.
4. Centre building = the **mushroom My Library**; the other ideas (book tower, cabin, igloo, ...) are images for comparison only.
5. Vehicle = decided after the sheets `plutoV1..V4`; default the **book-cover snow sled** on the existing Bati, the owl Bati is the main alternative.
6. Oshi libraries are not enterable in v1 (bench + fan of books); a door later if wanted.
7. Limit 100 pages / 40,000 characters.
8. Pluto stays closed until the legal list (section 11) is reviewed; adults first when opened.

## 19. CHOSEN look (owner 2027-01-01: "this feeling, make My Library and the surrounding oshi libraries")

Reference: the M1 sheet (`scripts/profileart/pluto-refs/chosenM1.jpg`; the chosen variant crop `chosenLibrary.jpg`): six snowy mushroom libraries with fluffy snow caps, cream stems, arched wooden doors on snowy stone steps, round / arched windows, brass flag poles, lanterns.

**My Library = the top-left variant** (lilac spotted cap, tall cream stem widening to the base, a timber SPIRAL STAIR with a rail up the right side to a small balcony under the cap, a round window low and a tall arched one higher, arched door, flag). Why: it is the only one that is **enterable by an outside stair** (the walk to the door and the balcony give growth beats and a path), its windows are **uneven and stacked, so they do not read as a face**, and it has the tallest silhouette, readable from the whole ring. Runner-up: the bottom-middle blue one (also a spiral stair). **Avoid the top-middle** (two mirrored arched windows beside a centred door and an awning read as a face; if ever used, break the symmetry). The prompts for every sheet say: small round or arched windows, unevenly placed, never a mirrored pair.

**The 8 oshi libraries = 4 Tripo base shapes used twice each** (tint + topping variants in code, instanced, like the Venus donuts and the Saturn hybrid plan): `OSHI_LOOK` in `lib/pluto/config.ts` (tested).

| Genre | Base (from the sheet) | Tint (genre hex) | Topping |
|---|---|---|---|
| ファンタジー fantasy | base1: leaf-green cap + bookshelf annex (top-right) | #8f9be0 | stars |
| 絵本 picture book | base1 | #f3cf7a | stripes / awning |
| 恋愛 romance | base2: scalloped peach cap + book cart (bottom-left) | #f09ab4 | bows |
| エッセイ essay | base2 | #d9c3a0 | teacup |
| ミステリー mystery | base3: lodge + chimney (bottom-right) | #9a7fc8 | lantern |
| マンガ manga | base3 | #9fd4b8 | panels |
| 詩 poem | base4: blue cap + stair (bottom-middle) | #86c0e6 | leaves |
| ホラー horror | base4 | #a7a0bd | pumpkin lantern |

Budget: one base = about 3k triangles; 8 instances are 2 to 4 draws, about 24k (LOD 1k beyond 40 u); My Library 3k + growth add-ons. The lab keeps the procedural mushrooms as the stand-in and the growth kit; the GLBs replace them behind `?glb=0|1` like Venus (house at stage >= 4, oshi bases at once).

**Growth of My Library (additive, sheet `plutoX3`):** 0 bud on a snow mound, 1 stem + small cap, 2 full stem + wide cap, 3 door + steps, 4 windows, 5 balcony, 6 spiral stair, 7 bookshelf annex, 8 flag + lanterns + thick snow. (The engine's `GROWTH_PIECES` beats map onto these; the stair becomes its own piece when the GLB lands.)

**Jobs (all `hold: true` Z / T jobs run only when named):** `plutoZ1` My Library 4-view; `plutoZ2..Z5` one 4-view sheet per oshi base; `plutoX3` growth strip; `plutoI6` interior concept in this style; ground / sky are `plutoG1 G2 S1` (R3); then Tripo `plutoT1` (library), `plutoT2..T5` (bases 1-4). Views are split with `saturn-split.mjs ... grid2 front,side,back,top` and committed before each Tripo job; one Tripo per run until the parallel workflow lands. Run lists: section 15 (runs R7 `plutoX3,plutoI6`, R8 `plutoZ1..Z5`).

## 20. CHOSEN vehicle: the PENGUIN BATI (owner 2027-01-01, sheet plutoV6 top-left)

A pink glossy jelly Bati in a round penguin shape (curled tuft, cream belly patch, two small flipper fins, little feet, the Bati face) wearing the Bati sunglasses, the user's current animal seated on its back (scarf stays with the rider). Replaces the snow sled everywhere in this file (section 5: read "penguin Bati" for "sled"); the owl / reindeer / sled sheets stay as alternatives.
* **Mount form `penguin`** in `lib/rider` (`plutoPenguinMount.ts`, `RideForm`, `MOUNT_TUNE.penguin`, `GLASSES_TUNE.penguin`; registry `ride: 'penguin'`): the Tripo body `public/pluto/penguin.glb` (`plutoZ6` body-alone 4-view -> `plutoT6`) when it exists, a procedural jelly-sphere stand-in until then (face +z, seat sunk 0.2 on the back, 13 meshes, about 6k triangles; the GLB will be one draw about 4k). Glasses are mounted by the engine (`attachGlasses`, lenses cover the eye discs: checked front and 3/4 on iPhone stills `/tmp/claude-0/pluto-media2/02..04`; retune ex / ey / er on the GLB stills).
* **Scene:** `components/pluto/penguin.ts` (the Bati + rider + glasses), used by `PlutoPlay` (penguin rides, rider hidden on foot, the Bati trails as a companion).
* **Rig lane:** the seat is the existing seated pose (legs together, like the Venus cloud); a penguin-specific pose (flipper-aware arm placement) is optional polish.

## 21. GLBs integrated (2027-01-02, run 53231096571: plutoT1..T5, ¥46.5 each)
* Files: `apps/web/public/pluto/{library,base1,base2,base3,base4}.glb` (1.09-1.2 MB each, 2.9k-3.0k triangles, ONE textured mesh each, 2048 px atlas; unpack with `scripts/profileart/pluto-unpack.mjs`). Loader `components/pluto/glb.ts`; world swap in `world.ts`; `?glb=0` = procedural only, `?glbyaw=library:-1.57,base1:...` = QA yaw override.
* **Orientation (measured on stills):** every model needs yaw **-90 deg** (front to +z, stair on +x as in the sheet); the library is scaled to **9 tall**, the bases to **5.2 tall**; the 8 bases face the centre (`yaw = atan2(-x, -z)`).
* **Growth hybrid (as decided for Venus):** the procedural mushroom kit grows stages 0-3 (bud, stem, cap, door); the library GLB takes over from **stage 4** and grows in size 0.8 -> 1.0 over stages 4-8 (it already carries the stair, balcony, annex, flag; extra procedural add-ons can still be added per stage).
* **Oshi bases:** 4 instanced meshes (2 hosts each), one draw each. The Tripo atlas is muted and has no cap mask, so the tint is a soft pastel cast of the genre colour (genre hex blended 55 % to white, strength 0.25-0.8 by saturation; bright snow and warm brown wood are excluded), not a hard recolour.
* Measured (mid tier, iPhone 390x844, software GL, stage 8, stand-in penguin + rider): 29 draws, 74.9k triangles (over the 54k target, under the 80k ceiling: the stand-in penguin is 18.9k and drops to one 4k draw with the Tripo body; the 8 bases are 24k, LOD 1k beyond 40 u is still to do).

## 22. The ground is a SPHERE (owner 2027-01-01: "like the other planets")
* **Shared approach, promoted:** every planet bends its flat world with ONE vertex-shader patch (`components/meadow/look.ts` `bend()` / `BEND`: `y -= k * |xz - focus|^2`, focus = the player; Jupiter, Mercury, Saturn and the Moon use it). The pure numbers are now one tested module, `lib/planet/sphereGround.ts` (`kFor(heroH, rel)`, `PLUTO_K`, `bendDrop`, `sphereRadius`, `horizonOf(eyeH, k)`, `rayOnSphere` for picking), with a test that pins it to the shader helper `bendY`. Venus and Neptune call the same module and `bend()`.
* **Pluto:** `PLUTO_K = 0.003` (sphere radius about 167 units; Jupiter's 0.006 is scaled for a 2.9 hero, Pluto's hero is 2.2, so this is a gentler curve on purpose: the ring of 8 libraries at 58 units drops about 10, less than a library's height, so all 9 places stay on the visible ground). Eye 17 above the player: the horizon is about 24 degrees below level, at about 75 units.
* **What is bent:** the ground grid, the stand-in and GLB library, the 8 oshi bases (instanced), the pines, the flying books and the snowfall (the bend patch handles instancing and Points), each material with its own program key (`pl-*`); the tinted instances chain their own shader patch. Things at the focus (the rider, the penguin) need no correction: the drop is 0 there. `frustumCulled` is off for the big world meshes (their flat bounds would cull them wrongly). Taps use `rayOnSphere`, not the flat plane. Fog 40-190, ground plane 130 wide (past about 100 units the sphere is below the horizon), so high tier went from 91k to 74k triangles.
* **Measured** (iPhone 390x844 dsf 3, software GL, stage 8, stand-in penguin + rider, GLBs on): 29 draws; 56k / 64.5k / 74.3k triangles at tier low / mid / high (ceiling 80k; the stand-in penguin is 18.9k and shrinks with its GLB). Stills: `/tmp/claude-0/pluto-media3/`.

## 23. Stronger sphere, penguin GLB, LOD (2027-01-02)
* **Curvature = Jupiter's, hero-relative:** `PLUTO_K = kFor(2.2)` = 0.0079 (sphere radius about 63). Because a gentle curve did not read on Venus, the **camera was rebuilt to show the limb**: the limb's sag at the sides of the view is about `sqrt(h k) tan^2(half fov)`, so a wide field of view and a high eye make it an obvious dome: `CAM = { up 14, back 14, aimY 0, aimZ 2, fov 70 }` (`?cam=up,back,aimY,aimZ,fov` overrides it for QA; 16/20/62 and 22/26/56 were tried and read flatter). The horizon dips 35 degrees below level at about 42 units. To keep the 9 places on the visible ground the **ring is now 34 units** (drop about 9, one library height) and turned by 22.5 degrees so no place stands on the start lane; the glades are smaller (My Library R 18, oshi R 7); the start is (0, 27); the flying-book rings are 9.5 / 14. A test pins the limb sag, the ring drop and the start clearance. No Jupiter still at the same framing: the harness does not run MeadowCanvas; the curve constant is Jupiter's per hero height.
* **Penguin Bati GLB** (`plutoT6`, 4.0k triangles, `public/pluto/penguin.glb`): yaw -90 degrees (face on +z, belly patch in front), length 1.15; the seat sits 0.14 behind the middle so the curled tuft stays in front of the rider; the glasses (`GLASSES_TUNE.penguin`) cover both eye discs exactly (checked with glasses on / off at dsf 3). The companion (walking) no longer keeps the riding lean.
* **LOD:** each oshi base has a reduced copy (`simplifiedGlb`, SimplifyModifier, about 550-650 triangles, same texture); hosts within 40 units use the full 3k mesh, the others the small one, swapped per instance (8 draws -> 8 draws, far hosts 5x cheaper).
* **Measured** (iPhone 390x844 dsf 3, software GL, stage 8): 18 draws; 46.9k / 55.2k / 65.0k triangles at tier low / mid / high (target 54k, ceiling 80k). Stills + an animated ride: `/tmp/claude-0/pluto-media4/`.

## 24. Making the sphere READ (2027-01-02, owner: "as clearly as Jupiter")
* **Comparison:** the Jupiter meadow rendered by the offline harness at the same phone size (`scripts/profileart/rider/meadowHarness.tsx`, planet=jupiter) next to Pluto: `/tmp/claude-0/pluto-media5/10-jupiter-vs-pluto.jpg` (+ `00-jupiter-reference.png`). Jupiter reads as a planet because of what sits on the curve: a big landmark, a wide winding path that runs up and over the hill, a strokey painted ground and a low horizon arc. A flat pink plane with nothing on it did not.
* **Painted ground:** the generated tiles `plutoG1` (snow drifts) and `plutoG2` (trampled trail with footprints), made seamless with `saturn-tile.mjs tile` (`public/pluto/ground.webp`, `path.webp`, 512 px), blended in the fragment shader by a world-sized trail mask; the mask is painted from `lib/pluto/paths.ts` (start trail to the door 5 wide, a spoke to each oshi library, a ring trail at 26; tested distance field). Shading makes the sphere read: brighter under the player, cooler and bluer toward the limb (a soft lilac haze band, no glow).
* **Painted sky:** `plutoS1` (`public/pluto/sky.webp`) on the dome, u = |azimuth| mirrored, v = elevation -40..+60 deg, so its snow dots and cloud banks fill the sky and its pine hills sit hidden behind the limb.
* **Scatter across the whole sphere:** pines (45 / 90 / 100 by tier), snow mounds (28 / 60 / 70), lamp posts along the start and ring trails (14 / 28 / 36), floating books; all instanced and bent, so the far ones sink under the limb; the ring of oshi bases dips with distance (LOD beyond 40 u). The library is drawn 12 tall.
* **Measured** (390x844 dsf 3, software GL, stage 8): 20 draws; 51.9k / 65k / about 70k triangles at tier low / mid / high (ceiling 80k). Stills `/tmp/claude-0/pluto-media5/`.

## 25. Landmark, trail, shadows, interior (2027-01-02, later)
* The library is drawn **15 tall** (was 12) and the start is (0, 25): it now fills about a third of the phone screen like Jupiter's tree; the start trail is 6.5 wide with a bright cream centre and bluer drifts either side (shader contrast, the trampled-snow tile `path.webp` lifted 1.5x); floating books shrink to 0.3 of their size near the camera; soft lilac **contact shadows** (one instanced draw) sit under the library, the oshi places and the lamp posts. Side by side with Jupiter: `/tmp/claude-0/pluto-media6/` (`01-start.png`, the Jupiter reference is `pluto-media5/00-jupiter-reference.png`).
* **Interior (DOM stand-in, cozy storybook):** warm cream wall, the mushroom's gill ribs fanning from the top of the dome, a pink cap band, a round snowy window with a timber frame, two flat warm wall lamps (no glow), a wooden spiral stair climbing the right side, the curved shelf wall of past works (spines in the genre colours, a timber shelf board), a rose rug, and the reader as a cream page with a lilac ribbon bookmark. Flow checked: ride -> door -> inside -> shelf drag -> reader -> close -> out (`20-ride-door-inside.webp`). The real 3D interior is still the next step.

## 26. The real 3D interior and tier numbers (2027-01-02, later)
* **3D room** (`components/pluto/room.ts`, used by `PlutoInterior.tsx`; the DOM reader, exit and the `window.__plutoIn` API are unchanged): a round stem room (radius 8) whose wall is a curved shelf of 11 rows; the 88 works stand as thick volumes in their genre colour (8 per row, work n at column n % 8, row n / 8, newest lowest) among thin pastel filler spines; a timber spiral stair climbs the wall, a rose rug, a reading chair and a table with an open book stand on the floor, flat warm wall lamps (no glow), a round snowy window, and the domed ceiling with 24 gill ribs. Drag turns the room and climbs the rows; a tap on a volume (raycast) opens the reader; the title and genre of the volume in front show as a chip. About 12 draws, no textures.
* **Measured** (390x844 dsf 3, software GL, stage 8, stand-in-free: penguin + library + bases GLBs): **21 draws; 48.6k / 55.5k / 63.0k triangles at tier low / mid / high** (target 25 draws / 54k, ceiling 45 / 80k); tier knobs: ground step 4.4 / 3.6 / 3, pines 40 / 70 / 90, mounds 24 / 40 / 55, lamps 14 / 28 / 36, flying books 6 / 10 / 14.
* Sphere: the limb haze was strengthened (blue-lilac mix 0.68 from 22 units); side by side with Jupiter at the same framing: `/tmp/claude-0/pluto-media7/10-jupiter-vs-pluto.jpg`.

## 27. Sphere look, three rounds (2027-01-02, later)
* Round 1: curvature x1.2 over Jupiter's hero-relative k (`PLUTO_K = kFor(2.2, 1.2)` ~ 0.0095, sphere radius ~53), the camera wider and higher (fov 80, up 16, back 14) so the limb sags visibly at the phone's sides, the oshi ring at 31, ground tile contrast pushed (lilac valleys, more saturated strokes). Round 2: a darker trail with blue edges read as smudges, rejected. Round 3 (pushed): the trail is a warm sand-peach path against the cool lilac snow, exactly Jupiter's warm-path-on-cool-ground contrast, with soft edges. Side by side: `/tmp/claude-0/pluto-media8/10-jupiter-vs-pluto.jpg`.
* Grading: cool lilac shadows in the drifts, warm peach path, painted pastel sky, no glow, no black (the only dark pixels are the Bati's glasses lenses, by design).
* Budget (390x844 dsf 3): 19 draws; 43.8k / 46.9k / 58.2k triangles at tier low / mid / high (mid is under the 54k target). Not done: a climbable stair / following camera in the interior (decoration only).

## 28. Honest audit against the goal paintings (2027-01-02) and what it needs
Side by side (`/tmp/claude-0/pluto-media9/a3-vs-goal.jpg`: phone | goal `plutoW3` | iPad). **Still angular / placeholder:** the **pines** (low-poly cones, far fewer and smaller than the painted forest: the biggest gap), the **lamp posts** (now rounded but single posts; the painting has lantern + fence pairs), the **snow mounds** (plain hemispheres; the painting has fluffy bushes with pink and lilac berries), the **floating books** (rounded slabs, not painted open books), the **drifts** (tile texture is right but more saturated lilac than the near-white painted snow), **no fence / book stack / sign**, the **trail** (warm flat band, no wheel tracks), the **procedural library below stage 4** and **distant scenery** (only the sky strip's mountains). **Fixed free:** painted sky now all round (the sky panel mirrored into a seamless 2048 strip, mountains above the limb, zenith fade, seam streak fixed), lighter snow tone, rounded lamps and books with page blocks. **Needs painted art:** plutoC1 (8 snowy trees), plutoC2 (8 props), plutoC3 (8 floating books), plutoS2 (wide panorama strip), all alpha cut-out sheets (RemBG) drawn as instanced cards by `components/pluto/cards.ts` (the engine already loads `public/pluto/trees.webp` and replaces the pines when it exists). Est 8.9 each (35.3 total); the ledger is 574.4 of 600, so the cap must go to at least 612, recommended 700.

## 29. State of Pluto (2027-01-02, end of the look rounds)

**Done and in the lab (`/lab/pluto`, closed behind the registry flag):**
* Sphere ground as clear as Jupiter (`lib/planet/sphereGround.ts`), painted snow ground and a snow-white trail with lilac wheel tracks, a round clearing at the library door, painted dusk sky (mountains sit just above the limb).
* My Library = the Tripo mushroom GLB (flag pole cut and rebuilt in code: pole, ball, pennant; cap smoothed), 4 oshi libraries standing whole on lifted terraces (about a third of the main height, doors to the camera), 4 more round the back; friends' / oshi's 88 h books float higher round the cap; penguin Bati with sunglasses, rider seat.
* Painted cut-out cards (`components/pluto/cards.ts`, sheets `trees.webp` / `props.webp` / `books.webp`): dense trees (flanks, rows up the back slope, lower corners), layered snowy and berry bushes framing the lane, a short mirrored fence on an arc round the clearing front with lantern posts at its ends, book stack at the door.
* Rigid bend for everything that stands (`components/pluto/rigid.ts`); terrain lift (`liftOf` in `lib/pluto/terrain.ts`) instead of flattening the sphere.
* Cost (iPhone start view, offline harness): 19 draws, about 53k triangles mid, 51k low, 61k high.

**Open:**
* The oshi libraries on a narrow phone are still small and the mid-distance forest is thinner than plutoW3; the fence spans are flat cards, not a modelled span.
* The cap's Tripo mesh is low-poly: subdivided + smoothed in the loader, still slightly uneven in texture.
* Interior and reader are still the 3D stand-in / DOM; the painted backdrop job **`plutoR1`** (portrait, about 8.6 yen) is prepared in `scripts/profileart/pluto-jobs.json` and waits for the coordinator's run; then wire it into `PlutoInterior.tsx` as the wall, reader card over the empty lower third.
* Server side (`0027_pluto_books.sql`, real feed) stays a proposal; the lab uses the fake feed.
* Not yet on a real iPad by the owner; measure on device after the next push.

### 29a. Layout rule (owner 2027-01-02, later that day)
The 8 oshi places stand in ONE even ring (`oshiRingAt`, 45 degrees, half-step offset) at radius 52 (2.8 x the library's drawn height of about 18.3), all the same size (scale 1.15, about a third of the main height), with equal small mounds (0.6) and no terraces or back slope; `isEvenOshiRing(OSHI_SITES)` is in the Pluto test. The curvature is Jupiter's RELATIVE value (`PLUTO_K = JUPITER_K * 9 / 18.3`, so the ring drops as much relative to the library as Jupiter's 25 does to its tree). The ring trail runs through the eight places, a spoke leads from the library to each. The start stays close to the library (z 17) and its view is filled with forest, bushes, lamps and the fence arc, not with libraries. QA: arrival views at all 8 (`pluto-media14/w-all8.jpg`) and a top view (`v4-top.png`, `?fog=0&cam=210,1,0,0,75`).

## 30. STATE (handover, 2027-01-02, evening; replaces section 29 where they differ)

**What plays in `/lab/pluto`** (closed everywhere else; lab feed):
* **Ride:** hold = ride, let go = stop, tap a house / book / bench = the penguin goes there by itself. Houses are solid: the way bends round them (`aimOf` in `lib/pluto/ride.ts`), the rider parks left of the door, walks over and goes in. A point inside a house = that house.
* **Clear sight:** the forest is planted so that nothing stands on a trail and nothing tall stands just south of one (`roomFor` in `lib/pluto/paths.ts`, camera numbers in `SIGHT`: change them together with the riding camera). Away from the trails a card that would hide the rider, or where the rider will be in 0.7 s, fades out softly (`Cards.clear` in `components/pluto/cards.ts`: a small sorted transparent pass). No dither. Behind My Library or an oshi house the building turns to glass.
* **Arrival:** the camera leaves the rider about 20 units before the house and glides to the picture of the place (`PLACE` in `PlutoPlay.tsx`); the rider is never outside the picture.
* **Cover:** `SnowCover` (lilac evening, painted trees, falling snow) until models, sheets, feed and rider are complete; the same one in front of a room until its painting is decoded. The old stand-in models are deleted. The outside stays alive (paused) behind a room, so coming out shows at once.
* **Shared layer, steps 1 to 4:** card with automatic keep, dash, maker and visiting, pouch, map, home, keys, benches with Showtime (`BookShow.tsx`: cover, then the book opens and turns its pages), sleeping seat line, followers outside and in rooms, rocket landing and departure (`rocket.landing: true`), Moon furniture left of the steps (`FURNITURE_AT`).
* **Rooms:** painted, as accepted. New: a tap on somebody else's open book keeps it (a line at the foot says so), a tap beside it closes it, every page fits its sheet (`paginateFit`; before, the last lines were cut off), other people's rooms can be read but not rearranged.
* **Growth:** stages 0 to 3 are a small painted mushroom that grows, 4 to 8 the big one.
* **Sheets:** trees, props and books lost their grey outline (`scripts/plutoplay/clean-edges.py`).

**Tools:** `scripts/plutoplay/build.sh <dir>`, serve it, `lab.html?manual=1&tier=mid` with `window.__pluto` (step, door, seat, tapBook, tp, stage, stats, parts); `film.mjs` steps every clock by hand; `scripts/planetfeel` for the feel.

**Measured** (`scripts/planetfeel`, iPhone portrait): animal 12.2 % riding, 12.7 % at a place; 5.3 s from one oshi library to the next; turn 1.6 rad/s, full speed in 0.85 s; radius 25 animals, ring wrap 0.99, pitch 17, fov 64, sky 56 %: all in the bands of `lib/planet/feel.ts`. 39k triangles and about 20 draws with the present animals, 48k with `?animalv3=1` (ceiling 80k).

**With the v3 animals:** dog, rabbit, wolf, cat, hamster, koala, deer, sheep looked at on the penguin from behind, from the side and from the front, and on the bench: nothing pokes through. The cat's tail sinks with its lower half into the penguin's back. (`fox` is not a choosable animal in the lab: it falls back to the dog.)

**Weak or open:**
* The bench: nobody has a real sitting clip on foot, so the riding pose is borrowed (`BENCH_TUNE` in `penguin.ts`). In the long robe it reads only half as sitting.
* The lower third of the arrival picture is plain snow with tracks.
* The oshi models' own flag poles (brown stump and cloth, two on base4) are still Tripo's; My Library's was replaced in code.
* Picture books and manga show a small painted winter scene until members' own pictures exist.
* Server side (`0027_pluto_books.sql`, real feed) is a proposal; explore (step 5) is not built; not yet seen on a real iPhone.
