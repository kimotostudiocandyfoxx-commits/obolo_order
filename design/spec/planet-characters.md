# Planet characters: the simplified plaza kits (pipeline)

2026-12-19. How a planet gets the **light, simplified** Bati + member that its friends ride in the plaza (マイ＜惑星名＞), next to the
finished full models (createPlanetMini FORMS, `/lab/planet-mini`). Jupiter (winged) and Mercury (jelly) are done; Saturn, Mars, Venus,
Pluto, Uranus and Neptune follow the same steps. Rules: RULEBOOK R-PLANET-01 (forms are per planet), R-LOOK-01/02/04, R-LOOK-11 (depth),
R-PERF-04 (budgets).

## 1. What is shared and what a planet supplies

| Part | Shared (lib/trip3d/friendKits.ts `createFriendKits`) | Per planet |
|---|---|---|
| Member | the member's own head (scale 0.5): real 3D head for the 3 nearest, else a head card from the **8-angle yaw atlas** (baked once from the real head); tiny robe body from `RobeSpec` (one shared atlas, one row per spec); skin-coloured hand nubs (skin read from the head texture); no neck | where the robe / hands / neck sit on its Bati |
| Bati | instanced: **1 body draw + 1 "wings" draw** per kit whatever the crowd; per-friend accent tint (`instanceColor`); flap / pulse rate and phase per friend (`aFlap`) in the vertex shader | the body geometry, the moving parts ("wings": wings, tentacles, ribbons ...), the colour rule, the motion |
| Around it | magic circle on the back (tap pop anchor `circleOf`), contact shadow (MeadowCanvas blob draw), head fade card -> 3D | — |
| Hero | createPlanetMini full form, `rider.form` | `rider.heroKeep` if its painted mesh cracks when simplified |

Hook: `PlanetConfig.rider.friendKit` (lib/planet/planets.ts, `FRIEND_KITS`); MeadowCanvas passes it as `createFriendKits({ form })`.
Lab override: `?fkit=winged|jelly`. A planet without its own kit keeps `'winged'`.

## 2. Steps for a new planet (about half a day, ¥0: procedural only)

1. **Read the finished form**: `/lab/planet-mini?planet=<id>&view=front|q3|behind` (member + Bati). Note: how the member sits (in / on /
   lying), where the hands are, the face on the Bati, the moving parts, the main colours.
2. **Add the id** to `FRIEND_KITS` and set `rider.friendKit` for the planet.
3. **Write two geometry builders** in friendKits.ts, figure units (1 = figure height, the head's neck at `neck`, head height 0.31):
   - `<id>Body()`: one merged mesh with `aPart` (0 Bati = instance tint, 1 robe = atlas uv, 2 eyes / mouth, 3 skin, 4 blush) and
     `aShade` (-1..1 darker / lighter); low-poly primitives (lathe, squashed spheres), `plush()` normals. Close every opening the
     camera can look into (no see-through: R-LOOK-11).
   - `<id>Moving()`: the moving parts with `aSide` (side or phase) and `aT` (0 root .. 1 tip) for the shader.
4. **Material**: copy `jellyMat` / `tentacleMat` (parts colouring, robe atlas row, shader motion from `uFlapT * aFlap.x * rate + aFlap.y`).
   Opaque only, alphaTest at most (no transparency sorting), no glow (emissive lift <= 0.3 of the base colour).
5. **Branch** in `createFriendKits`: body / moving geometry, the two materials, `neck`, the colour rule in `update()` (keep Jupiter's
   path untouched: its output must stay pixel-identical).
6. **Hero**: check it in the plaza (below); set `rider.heroKeep` when the runtime simplifier shows seams on its painted Bati.

## 3. Budgets

| Item | Budget | Jupiter winged | Mercury jelly |
|---|---|---|---|
| Body (Bati + robe + hands + face) | <= 600 tris | 382 | 480 |
| Moving parts | <= 250 tris | 4 (2 wing cards) | 216 (6 tentacles) |
| Kit total per friend | 300-800 tris | 386 | 696 |
| Draws for the whole crowd | body 1 + moving 1 + head cards 1 + circles 1 + up to 3 full heads | same | same |
| Textures | shared only (robe atlas, wing paint); no per-friend textures | wing webp | none extra |
| Friends drawn 3D | 6-24 visible (lab default up to 48 kits, `?friends3d=N`) | | |

## 4. File layout

- `apps/web/lib/planet/planets.ts`: `FRIEND_KITS`, `rider.friendKit`, `rider.heroKeep`
- `apps/web/lib/trip3d/friendKits.ts`: geometry builders, materials, the branch in `createFriendKits`
- `apps/web/components/meadow/MeadowCanvas.tsx`: passes `form` (and `?fkit=`), skips the hero simplify when `heroKeep`
- `design/style-ac/mchars/`: check sheets (Mercury: `mercury-characters-sheet.jpg`, `jupiter-before-after.jpg`)

## 5. Checks (before "done")

1. `/lab/planet/<id>?debug=1&sky=off&friends3d=12` at phone 390x844 and iPad 820x1180: draws / triangles before (`&fkit=winged`) and
   after; 12 friends visible; the debug fps.
2. Near look: `&dist=9&pitch=18&off=hero` with four friends moved in front (`__meadow.st.friends[i].ax/az`): face, hands on the Bati,
   no gaps, no see-through, motion.
3. Hero: `&dist=13&pitch=12`, hero at (0, 36), `st.face` 0 / PI/2 / PI: scale against the friends, motion, seams, outline.
4. Tap a friend: the frame card pops, `__meadowTap` fires, after ~1 s `st.collected` grows (auto-keep). The winged frames over the
   friends stay.
5. Depth: friends behind islands / the My-○○ are hidden by them (all opaque, depth-written).
6. **Jupiter pixel-identical**: a deterministic capture (rAF and performance.now replaced by a stepper, seeded Math.random, st.t pinned)
   of `/lab/trip-jupiter?world=meadow&sky=off&q=hi&off=hero` before and after: 0 differing pixels. (The hero's own animation is not
   deterministic even base vs base, so the hero is checked by eye.)
7. `tsc --noEmit`, `vitest run lib/planet lib/trip3d`.

## 6. Mercury notes (done 2026-12-19)

- Jelly: 14-sided lathe bell with 7 soft skirt lobes and a rolled rim, a closed floor in the opening and an underside; the robe sits in
  the opening (rim at the chest), both hands on the front rim; dot eyes, a small smile, blush. Colour: the hero's pink opal drawn 35 %
  toward the friend's accent, soft lilac / sky patches (opal) in the shader, crown and skirt lifted. The bell (and its face) pulses at
  0.45 x the flap rate; six tentacles sway with a travelling wave.
- Hero: the full jelly (`mercury-slime.glb`) is kept unsimplified (`heroKeep`): the simplifier left a dark streak on its back (uv seam),
  +~3.9k tris. Its motion is the form's breathing squash, sped up with the hero's speed like Jupiter's wing beat.
