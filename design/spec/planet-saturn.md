# 土星 Saturn: design (voice) — draft 2026-12-19, design only, no code

Owner table: 声 voice / ボイス魔法 / マイレコード (centre) / 推しレコード (x8), plaza = マイサターン, **consumedAt 'tap'** (the voice is
enjoyed on the tap card: it plays to the END, then auto-collects; a swipe stops it and skips; R-PLAY-12, DECISIONS §3). Template rules
unchanged (R-PLANET-02). Steps follow `new-planet-recipe.md`; checks `planet-conformance.md`. Boards: `design/style-ac/planetmini/p3boards/out/saturn-{a,b,c}.webp`.

## 1. World (3 art directions; recommended **A**)

| | A Ring Dunes (rec.) | B Echo Canyon | C Speech-Bubble Meadow |
|---|---|---|---|
| Ground | soft golden sand dunes, wind ripples (paint tile) | pastel sandstone terraces, echo caves | lilac-gold dusk meadow |
| Sky | pale lavender, Saturn's own rings arcing overhead (one painted band card) | rings low on the horizon | twilight, floating cream speech balloons |
| Palette | butter gold, sand cream, apricot, soft lilac, warm brown | peach, rose sandstone, mint, cocoa | lilac dusk, honey, pale pink, mint |
| Ambience | soft wind, far choir hum (no words) | echo drips | evening crickets |

Why A: it reads "Saturn" at once (the rings), it is warm and open like Jupiter's meadow but sand, not grass, and not sea like Mercury's
reef; the cheapest to run (one ground mesh recolour + a sand tile, like the reef). Light: warm late-afternoon sun, matte, no glow.
Wake: small curved sound-ripple dabs on the sand behind movers (code, the reef's `wake` slot). Sky disc: Jupiter as painted (warp target).

## 2. マイレコード and the 8 oshi records (owner 12/19: board A + "the house stands on a record")

- **Owner direction (12/19)**: world A Ring Dunes. **マイレコード = a giant vinyl record lying on the dunes** with the **gramophone
  house** (round cottage, round door, the big cream-and-brass horn) standing at its centre like a turntable spindle. The record's
  surface is where the other users' contents gather: friends ride along the grooves, their works (winged frames) sit on the tracks.
  The record is a **world object**, not a frame: Mercury keeps the record-shaped frame; Saturn's frame is the mic grille (§4).
  Variants (`design/style-ac/planetmini/p3r2/out/sat-{a..d}.webp`): a flat disc with groove paths, b disc sunk like a stage with sand
  steps, c concentric terraces, d turntable with a tonearm boardwalk to the door. Recommendation: **d** (reads best as a record player; the tonearm boardwalk is the path to the door), a as the cheapest second.
- **Build**: the record = one lathe disc (grooves painted in a tile, label ring in vertex colour, <= 600 tris); the house a Tripo GLB
  (<= 6k). The grooves are the friends' paths (the friends' wander circles snap to groove radii); the works flying outside ride the
  tracks slowly round the house (same 88 h rule, R-DATA-13).
- **Oshi records** (推しレコード x8): a smaller record disc each with a procedural **microphone cottage** at its centre (ribbon, ball,
  condenser, stand mic, headset ...), merged 1 draw (<= 3k tris for all 8 with the discs).
- **Word style**: a small wooden mic-flag (the plate hangs from a mic-stand arm), the shared word painter.
- **Placeholder words** (8): 朗読 / ASMR / アフレコ / 声劇 / モノマネ / ナレーション / 早口ことば / ボイスメモ.
- **Doors**: round wooden door + step (the reef door kit recoloured honey brown), every oshi record enterable.
- **Growth (8 stages) = the record grows**: 0 a small single (7-inch) disc with a little horn sprout; each stage adds **grooves /
  rings** (wider disc, more tracks) and the house and horn grow: 1-3 single -> EP size, 4-6 LP with a label ring and a second horn,
  7-8 a huge LP with a ring arch over the house. Works displayed inside are drawn as tiny dabs on the tracks (one per work, up to 88),
  so the count you see matches the stage. Disc radius / groove count are code (no new art per stage); the house GLB at 0 / 4 / 8.

## 3. Vehicle kit (no wings, no jelly)

Hero form is finished: **the ringed ball Bati** (createPlanetMini 'saturn', `bati-moon-v2.glb` + ring), the member sits in the dip on top.
- **Tier R** (hero): full form as built, <= 16k tris (simplify if the seams stay clean; else `heroKeep`).
- **Tier M** (visited owner / Showtime rider): the full form simplified to ~5k.
- **Tier S** (friends, `friendKit: 'ring'`): a 10x8 squashed ball + a 16-segment flat torus ring (tilted 20°), robe + hands + face as the
  jelly kit; motion: the ring turns slowly (vertex shader), the ball bobs; **~520 tris**, 2 instanced draws (ball, ring).

## 4. Winged frame (must not be a record; R-PLANET-05)

Recommended **A: microphone grille ring** — a round soft-gold mesh grille rim with a thin tilted orbit band crossing it; the work's
jacket sits inside the round hole (the "jacket clip": a circular clip, no square corners). Alternatives: **B cassette reel** (six spokes
+ a tape loop round the rim), **C sound-wave rim** (the edge rises and falls like a waveform). For sale: the shared figure-8 with the two
small windows showing a **5 s** teaser waveform (the voice plays only after unwrapping); padlock on private works.

## 5. Player and UI (reuse first)

- **Tap card** = the voice plays to the end (cap proposal: 60 s clips; see §8), a live **waveform ring** traces round the frame while it
  plays, then auto-collect. Swipe = stop + skip. Code: generalise `lib/planet/songPlayer.ts` into a timed-media player (one audio element,
  settings-aware) with a mode `full-on-tap`; `sample` stays for the for-sale teaser (5 s). New: the waveform ring (canvas, ~1 day).
- **Rooms / Showtime**: the same player, the whole clip; Showtime advances when the clip ends (tap = keep + next at once, R-PLAY-10).
- **Captions** (optional): if a work has a transcript, the Mercury lyric strip (`SongLyric`) shows it; else nothing.
- Reuse: tap card, auto-keep, frame kit, plate, rooms, Showtime, warp, visit — all unchanged.

## 6. Showtime, explore, wipe, rooms

- Showtime: background `'dunes'` (blurred sand + rings), seat **ring sofa** (a curved bench shaped like a segment of the ring, Tripo or
  lathe code); rider = tiers R/M/S above.
- Explore (later): style `'dunes'`: floating sand mesas in a golden haze, each with a mic landmark + flag word; gate off until approved.
- Wipe palette: honey gold, sand cream, lilac, apricot, brown (config `paint.wipe` already near this).
- My-○○ room: a round **listening room** (horn-shaped ceiling, cushions, frames on the curved wall); oshi room: a small mic booth with
  padded walls. `roomTheme.ts` painters (code).

## 7. Perf plan, risks, art vs code

- Plaza target (phone and iPad): **<= 50 draws, <= 65k tris**: world (ground + dunes + rings card) <= 10k, home GLB 6k, oshi homes 2.5k,
  flags 1 draw, friends 12 x 520 = 6.2k, hero <= 16k (+ member body), blobs / frames as the template. Expect ~36 draws / ~50k.
- Risks: voice clips longer than the tap card can hold (audio length cap); a crowd of auto-playing voices (only the tapped one plays);
  hero ring seam on simplify; the ring sky card covering the sky disc.
- **Art** (Runware / Tripo, cap ¥400): home picture + Tripo GLB (~¥66), ground tile (~¥4), sky rings card (~¥4), frame ring + mic flag
  (~¥8), ring sofa (~¥66), growth key stages 0 / 4 (~¥130). **Code**: oshi mic cottages, doors, wake, friend kit, waveform ring, player
  mode, room painters, explore style.

## 8. Open questions (recommended answers)

1. World direction? -> **A Ring Dunes**.
2. Home object for マイレコード? -> **decided 12/19**: the gramophone house standing at the centre of a giant record (the record is the plaza object; the frame stays the mic grille).
3. Frame shape? -> **A mic grille ring** (B cassette as 2nd).
4. Max voice length on the tap card? -> **60 s**; longer works show the first 60 s on the card and play whole in the rooms.
5. Captions for voices? -> **optional transcript** shown with the lyric strip; no automatic transcription now.
6. Placeholder words OK (朗読 / ASMR / アフレコ / 声劇 / モノマネ / ナレーション / 早口ことば / ボイスメモ)? -> yes, as placeholders.
