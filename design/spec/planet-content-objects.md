# Planet content objects (how each planet's works travel with the member and Bati)

> **OUTDATED in part (2026-12-19), see `design/DECISIONS-LATEST.md`:** Uranus is 3D data (not goods / balloon parcels); the content object of every planet is its winged round frame (the planet's own record, film, shell ...).

Client 2026-12-17. On every planet the member (mini) and Bati are joined by the **content** of that planet: the work a
person made. This spec fixes what each content looks like as an object, how magical it looks, where it sits, how it
behaves at the three moments (outside / tap preview / kept into Bluena), and how it is built.

Concepts: `design/style-ac/planetmini/b34/` (GPT Image 2.5, image first, refs = Bati Moon design + the liked jelly).
Sheets:
- `rounds/r36-content-magic-levels.jpg` — per planet: A strongly magical | B tangible | C hybrid
- `rounds/r36-content-placements.jpg` — per planet: 3 placements around the rider (3/4 game camera)
- `rounds/r36-content-moments-saturn.jpg` — the 3 moments (art, song, game) and the 3 Saturn ride-on variants

Critic notes (Gemini via Runware): `b34/out/c34-content-abc.md`, `c34-placement.md`, `c34-moments-saturn.md`.

## 1. Content type per planet (from the code, not guessed)

| Planet | Content (work kind) | Source | How the planet home already shows it (`line`) |
| --- | --- | --- | --- |
| Jupiter | art (`art`) | `packages/shared/src/finds.ts` `KIND_HOME_PLANET` | art flies as **butterflies** round the tree; the tree's atelier keeps your art (`planetHomeConfig.ts`) |
| Mercury | song (`song`) | same | songs arrive as **sound boats** (音船) round your island |
| Mars | video / MV (`video`) | same | people come with their video on a **disc of light** over your theatre |
| Venus | radio show (`radio`) | same | shows drift round your booth as **radio waves**; heard when near |
| Uranus | goods (`goods`) | same | goods arrive on **balloons** over your shop |
| Pluto | story / book (`novel`, `book`) | same | stories fly in as **glowing books** round your library |
| Neptune | game (`game`) | same | games float as **bubbles** round your game hut |
| Saturn | voice (`voice`) | same | friends' **kororin** fall onto your **record**; poke/flick/throw and they speak, then go into the groove |
| Moon | — (the atelier: making happens here, works fly out to their planet) | `planetHomeConfig.ts`, `lib/planetHomes.ts` | no content object of its own |

No unknown content types. One question for the user is in §8.

## 2. Magic level (the design axis)

| | A strongly magical | B tangible (no magic) | C hybrid |
| --- | --- | --- | --- |
| Look | spell circle under it, ink-glyph ribbons, rune marks | the clean object only, gentle float | the object + ONE thin ink ribbon |
| Reads as its content (critic avg) | 5.8 | **6.4** | 5.6 |
| Clean at small size (critic avg) | 4.5 | **5.9** | 4.9 |
| Cost / weight | particles + extra textures per object | one card or small mesh | one card + one ribbon line |

**Recommendation: B at rest, the magic only when something happens.**
- At rest (outside, flying, in a crowd) every object is the tangible B object: silhouettes stay clean at distance and in groups.
- The C ink ribbon appears only on **tap** (the preview unrolls from a ribbon) and on **keep** (Bluena's brush-stroke trail pulls it in).
- The A spell circle is kept for one rare moment: a work's first arrival on its planet (its debut). It is not used on objects that are just travelling.
- Reasons:
  - **Readability:** B scores best in the critic and holds up at small size.
  - **Consistency:** the only magic marks are the ink brush strokes the world already uses (morphs, Bluena, Jupiter).
  - **Cost:** no idle particles. Low crowd weight: one draw per object, instanced.
- Faces: content objects have **no face**. Only Bati has a face, so the partner stays the one character. Several concepts drew faces on objects; drop them.

## 3. The objects and their placement (recommended, one per planet)

Placement is per content, not fixed to the right hand. In all of them:
- The member's **uchiwa is in the left hand**, and nothing covers the member's face, the uchiwa or Bati's face.
- **Far away**, an object shows only its silhouette plus one icon colour.
- **Close up**, it shows the painted detail.

| Planet | Object (B) | Where it sits | Motion | Far icon | Tap preview (short, light) |
| --- | --- | --- | --- | --- | --- |
| Jupiter | small framed painting with two soft wings (the same winged card as the tree gallery) | above and a little in front of the right shoulder, facing the camera; several works circle slowly like butterflies | slow wing flap, gentle bob; orbit when 2+ | gold frame square | flies to the viewer, grows, the painting shows full; one ink ribbon frames it |
| Mercury | open round music box showing a tiny spinning record (critic: a closed box reads as a candy dish, so keep it open) | orbiting the member at waist height | orbit 6 s, small notes (painted dots) trail behind | round box + note | the lid opens, the record spins, a 5 s clip plays, notes rise as ink dots |
| Mars | little floating screen (rounded TV/cinema card) showing a still of the video | in front of Bati, below the member's chin, tilted to the camera | bob; the picture pans slowly | rounded rectangle, blue screen | the screen comes forward and plays a few seconds, muted until sound is tapped |
| Venus | round vintage microphone (or a small radio) | rides on Bati's front rim beside the member's right hand | soft painted sound-wave arcs every few seconds | microphone silhouette | the mic leans in, a short voice clip plays, wave arcs widen |
| Uranus | a gift parcel hanging from a tiny round balloon | above and behind the member (matches "goods arrive by balloon") | balloon sway, slow spin of the tag | parcel + balloon | the parcel drops into view and opens; the goods item (mug, tote...) shows |
| Pluto | small storybook that flaps its covers like wings | beside the member at head height, right side; several books orbit | flap like a bird, small loops | book shape | the book opens in front of the viewer and shows the first page/cover; the page turns once |
| Neptune | a soap bubble holding a little game controller (matches "games float as bubbles") | bubbles rise behind the member (2-3 small ones) | rise, wobble, pop-and-reform at the top | round bubble with a controller | the bubble floats in front and grows; the game's cover plays its attract loop |
| Saturn | a vinyl record (voice) | **under** the member and Bati: they ride it like a board (see §4); picked-up records orbit Bati's ring | the board glides and tilts; ring records spin | black disc + pastel label | the record lifts, spins, and the kororin voice plays |

The 3 options studied per planet are in `r36-content-placements.jpg`. Where I overrode the critic's placement pick:
- **Jupiter:** I chose one card above the shoulder, plus an orbit only when there are several works. The critic preferred the orbit in every case. A single card reads larger; an orbit of one is noise.
- **Pluto:** I chose a single book flapping beside, plus an orbit only for several. The critic preferred the swarm, for the same reason.

## 4. Saturn: the member and Bati ride on the content (the ground race)

Saturn's records are picked up on the ground during a race. Three variants (concepts in `r36-content-moments-saturn.jpg`):

| Variant | Fun | Readable | Feasible (simple 3D) |
| --- | --- | --- | --- |
| 1 **record board**: Bati ball (with its ring) and the member ride on top of a big record like a hover board | 6 | 7 | 7 |
| 2 rolling ball: the Bati ball rolls over records on the track and collects them onto its ring | 6 | 5 | 5 |
| 3 record wheel: a record rolls on its edge like a unicycle wheel under the ball | 6 | 6 | 6 |

**Recommendation: variant 1 (record board), plus the ring from variant 2.** The board is the content the player rides, tilting into turns. Records picked up on the track fly into Bati's ring and orbit there (score = records on the ring). It keeps the kororin-like ball with its ring, and the board is one flat disc mesh (cheap, stable camera).

## 5. The three moments (tap rules)

These follow the tap rules agreed for the planets:
- **tap a person:** fly to them and preview their work;
- **tap another person:** go there, nothing is kept;
- **double tap:** fly there and keep the work.

1. **Outside (idle):** the B object at its placement, slow motion, far icon at distance. No ribbons, no particles.
2. **Tap (preview):** one thin ink ribbon (the C accent) curls out of the object. The object flies to about 0.6 m in front of the camera and plays the short preview from §3 (3-6 s, or loops while it stays). Tapping another person goes there; the object returns to its owner.
3. **Double tap (keep):** Bluena (the small white puck with the blue globe screen) appears at the bottom-right. A painted brush-stroke trail (ink, no glow) sweeps from Bluena to the object, the object shrinks along the stroke into Bluena, and the owner flutters away (their butterfly form).

Jupiter's tree gallery reuses the same winged card for art. Inside the tree, the art itself has wings, lines up and flies; tapping one brings it to the front, large.

## 6. How it is built (2D first, 3D only where it pays)

| Planet | Build | Why |
| --- | --- | --- |
| Jupiter | painted card (the work's own image in a painted frame) + 2 wing cards, instanced; flap in the vertex shader | the art IS the picture; same as the tree gallery |
| Mercury, Venus, Uranus, Pluto, Neptune | one painted sprite card per object type (from the B concept art), camera-facing with a slight tilt; the work's cover/still goes into a slot (music box record label, screen, parcel tag, book cover, bubble) | 0 yen per work; one texture atlas for all object types; instanced |
| Mars | sprite card of the screen frame + the video still as the screen texture (video element only in the preview) | the still is free; video decode only on tap |
| Saturn | 3D: one flat record disc mesh (label texture = the voice's cover colour) under the Bati ball; ring records are small instanced discs | it is ridden and seen from low angles, so it needs volume |

- **Cost:**
  - Object sprites: 8 B objects, cut from the concept sheets or redrawn once as clean 1024 sprites, about ¥30.
  - Saturn: the record board as one Tripo build (¥47) or code geometry (¥0, a flat disc; recommended).
- **Weight:** one draw call per object type (instanced cards) and at most 24 objects near the camera. The far icons are the same cards at a smaller size (mip).
- **Polish:** the painted ink outline on every card (the same `inkMat` look), soft cast-shadow blobs, a slight wobble, no glow.

## 7. Next steps (after the user's answers)

1. Redraw the 8 B objects as clean sprite sheets in the same style: Mercury as an open music box, and no faces on the objects.
2. Add them to the planet mini lab: a content row, placements per planet, and the tap preview and keep animation with Bluena's brush stroke.
3. Saturn: build the record board and the ring pickup in the lab's Saturn ride.

## 8. Moon: no content (decided)

Client 2026-12-17: the Moon shows **no content object and no disc** (works in progress can be many per person). On the
Moon it is Bati and the member only. The disc (§9) applies to the 8 content planets; Saturn keeps the ride-on record and
also gets the disc if it reads well.

## 9. The content shown by magic: a round thumbnail disc (client 2026-12-17; replaces the small objects at rest)

The small objects (§3) do not read on a phone. On every content planet (not the Moon) the content is a **large round
"hologram" disc**, as if shown by magic: it sits above and a little behind the pair, faces the camera, shows the
work's thumbnail, and its outline is a hand-painted **ink-brush ring** (dry brush, drawn in stroke by stroke, drifting
slowly; no glow).

- Concepts: `rounds/r37-disc-concepts.jpg` (b35: Jupiter, Mercury, Saturn; idle / tap preview / keep).
- Critic c35: the ring tells the type 6-7, it does not cover faces 6-7, the 3 moments are clear 6-7. Its fixes:
  - Mercury: bolder notes and grooves (done in the lab).
  - Jupiter: a brush or scroll motif on the rim, to read as art.
  - Saturn: drop the ground record from the disc concept (the race ride stays; the disc carries the waveform).
- Lab demo: `/lab/planet-mini?content=disc` (`components/lab/planetmini/contentDisc.ts`). Rows for idle, tap
  (preview), double tap (keep) and 1/8/12 people. Sheet: `rounds/r37-disc-lab.jpg`.

**(a) Size and placement**
- The target's disc has a radius of about 0.6 of the member's height, which reads as big as the pair.
- Its centre sits above the head (1.1 R above it in landscape, 1.25 R in portrait) and 0.45 m behind the pair, away from the camera. It is drawn behind them, so it never covers the member's face, the uchiwa or Bati's face.
- Landscape: shifted a little to the side away from the uchiwa. Portrait: straight above.
- The camera frames the pair plus the disc.

**(b) Ring per type (one family)**
- The base is the same for every planet: one ink-brush ring in the type's colour, with a fine ink line inside and outside it.
- One mark per type:

| Planet | Mark on the ring |
| --- | --- |
| Jupiter | gilded frame ring + tiny wings |
| Mercury | groove rings + bold notes |
| Mars | film perforations |
| Venus | wave arcs |
| Uranus | ribbon bow |
| Pluto | page edges |
| Neptune | bubbles and shell scallops |
| Saturn | record grooves + a label dot |

**(c) Level of detail (LOD) with 8-12 people**
- The tapped or targeted person gets the big disc.
- The next 3 nearest (closer than 9 m) get a small disc (R 0.26) with the thumbnail.
- The next 4 (closer than 12 m) get only a tiny ring in the type's colour.
- Everyone further away gets nothing.

**(d) Tap preview:** the disc comes to the centre in front of the camera and grows. The picture plays (in the app: the clip, song, video or voice; in the lab: a slow pan), and the ring spins a little faster.

**(e) Keep (double tap):** the ring unwinds (the stroke reveal runs backwards) into one painted brush-stroke trail. The trail pulls the disc, shrinking, along a curve into Bluena at the bottom right. Bluena is drawn as a white puck with a blue globe.

**(f) Cost and weight**
- Each visible disc is 2 draws: one textured circle plus one ring quad. The ring is a tiny shader (reveal, drift, opacity).
- The ring textures are 8 canvases made once.
- Thumbnails load lazily, only for discs at the small size or bigger.
- At most 4 thumbnails are on screen.

**(g) How it combines with §3**
- At rest, the disc replaces the small objects.
- The tangible objects come back only inside a moment, if wanted: on a debut, or as the shape the disc folds into while it is pulled into Bluena.
- Saturn keeps the record ride (§4) and also shows its disc above (waveform).
- The Moon shows nothing (§8).

### 9.1 Update (client 2026-12-17): real brush ring, one placement for all

- **Ring:** painted like a real brush.
  - Each stroke is thick in the middle and thin at the ends, built from bristle lines with dry gaps at the edges.
  - A faint ink bleed sits under the stroke (darker, not a glow).
  - 2-3 overlapping strokes in slightly different tones, plus paper grain and a few splatter dabs.
  - The stroke draws in with a slight wobble.
- **Thumbnail:** sits inside a soft painted paper vignette.
- **Placement, one rule on every planet (portrait and landscape alike):**
  - The centre is 0.75 R + 0.12 m above the head and 0.4 m behind it (away from the camera).
  - Same radius ratio everywhere. It is a halo-like backdrop and never covers a face or the uchiwa.
  - Uranus: the balloon sits in front of the disc. This is accepted: the disc stays behind it.
- Sheet: `rounds/r41-disc-brush-placement.jpg`.
