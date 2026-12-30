> **Superseded 2026-12-30 by `moon-core/VENUS-DESIGN-V2.md`** (the My Hall bowl, cloud skateboard, DJ booth). Kept as history; names マイドーム / 推しドーム and the roofed dome are replaced.

# 金星 Venus: design (radio) — draft 2026-12-19, design only, no code

Owner table: ラジオ radio / ラジオ魔法 / マイドーム (centre; was マイホール, owner 12/19) / 推しドーム (x8), plaza = マイビーナス, **consumedAt 'later'** (the tap card
plays a short taste; the show is enjoyed in the rooms / on the Moon, where it is kept in a folder or released; R-PLAY-12). Frame: the
radio dial (decided v1.1). Template rules unchanged. Boards: `design/style-ac/planetmini/p3boards/out/venus-{a,b,c}.webp`.

## 1. World (3 art directions; recommended **A**)

| | A Cloud Terrace Radio Town (rec.) | B Sunset Antenna Hills | C Rose Garden Bandstand |
|---|---|---|---|
| Ground | soft apricot / cream cloud tops, rounded cloud terraces | rose-gold hills, a sandy path | rose garden, hedges, a lily pond |
| Sky | low sunset, warm peach, cloud banks below the rim | big low sun, pink sky | peach sky, cloud banks |
| Palette | apricot, rose, cream, coral, warm brown | rose gold, dusty pink, peach, sage | rose, cream, mint, lavender |
| Ambience | soft radio static that tunes into a gentle jingle when you near a hall (no words) | wind in wires | birds, fountain |

Why A: Venus is the cloud planet and its Bati is the cloud; a plaza **on** cloud tops is unlike Jupiter's grass and Mercury's sea, and
the paper pennant strings between antenna poles say "radio" without screens or neon. Light: warm sunset, matte; antennas are plain
painted poles (no glow, no blinking). Wake: small cloud puffs behind movers. Ground = the meadow mesh recoloured + a cloud-top tile.

## 2. マイドーム and the 8 oshi domes

- **Owner 12/19**: world A (clouds) chosen; the home is a **dome**. Round 2 boards `design/style-ac/planetmini/p3r2/out/ven-{a,b,c}.webp`:
  a tube radio with a dome top (**chosen by the owner 12/19**), b glass-and-brass dome (see-through glass = sorting risk,
  R-LOOK-11), c speaker-cloth dome with knob doors. **Naming** (working, R-BASE-06): **マイドーム / 推しドーム chosen 12/19** (a place,
  the dome shape, a concert-venue feel that suits 推し culture); マイラジオ reads as "my shows", マイ放送局 / マイステーション are
  clear but stiff (ステーション also reads as a train station).

- **Home**: a round **radio hall** shaped like a vintage tube radio — domed hall, a big round tuning-dial window on the front, a cloth
  speaker band, a round door, a short antenna on top with the exit window. Tripo GLB from the board (<= 6k tris).
- **Oshi homes**: 8 procedural **transistor-radio cottages** on small cloud islets, each a different radio body (box, round, tall, cube,
  pocket ...) with a telescopic antenna; merged, 1 draw (<= 2.5k tris).
- **Word style**: a small **canvas pennant** on the antenna (the shared word painter), one line.
- **Placeholder words** (8): 深夜ラジオ / 恋バナ / お悩み相談 / 雑談 / 推し語り / 怖い話 / 勉強ラジオ / おやすみ.
- **Doors**: round door with a little dial knob, rose wood; every oshi home enterable.
- **Growth (8)**: 0 a single little radio on a cloud puff; 1-3 a kiosk; 4-6 a hall with a dial window; 7-8 the big domed hall with a
  second antenna and a pennant string. GLBs at 0 / 4 / 8.

## 3. Vehicle kit (no wings, no jelly)

Hero form is finished: **the cloud Bati** (`venus-cloud.glb`, feet tucked into the cloud).
- **Tier R** hero as built (<= 16k), **Tier M** ~5k simplified.
- **Tier S** (`friendKit: 'cloudseat'`): four puff spheres (the existing `cloudBody` puffs, **without** its wings) with the member sunk
  to the waist, robe + hands + face as the jelly kit; motion: the puffs breathe out of phase, two wisp cards trail (the "moving" draw);
  **~420 tris**, 2 draws. Not the Jupiter cloud sofa (Showtime seat) and not the Jupiter mix-kit cloud (that one has wings).

## 4. Winged frame

Decided: **the radio dial**. Recommended look **A**: cream dial face, fine tick marks round the rim, a small red pointer, two small
radio-wave arcs on top; the cover art sits in the round hole (jacket clip = circle). Alternatives: B speaker-cloth ring with a knob,
C half dial / half speaker dots. For sale: figure-8, the windows show the show's cover and a 5 s teaser.

## 5. Player and UI (reuse first)

- **Tap card**: a **3 s taste** (the `SONG_SAMPLE` pattern: `tapSec 3`, `saleSec 5`), with the dial pointer sweeping while it plays,
  then auto-collect. Reuse `songPlayer.ts` (generalised timed-media player) as is.
- **Enjoy (rooms / Moon)**: the **radio player**: the whole show, a dial-shaped seek ring (drag the pointer), ±15 s, speed 1x / 1.25x /
  1.5x, **resume where you stopped** (new: playback position per user and work). Chapters if the work has them. Lock-screen audio
  (Media Session) for long shows. New work: the dial player UI (~2 days) + position storage (data, see §8).
- **Showtime**: plays a 15 s segment per post (`showSec`), like Mercury.
- Reuse: card, auto-keep, frame kit, Moon triage, rooms, warp, visit.

## 6. Showtime, explore, wipe, rooms

- Showtime: background `'clouds-sunset'`, seat a **speaker sofa** (a soft round sofa with a cloth speaker front) — not Jupiter's cloud
  sofa, which would read the same on a cloud world.
- Explore (later): cloud-top islets drifting at sunset, each with a radio hall + pennant; gate off.
- Wipe palette: apricot, cream, rose, coral, brown.
- My-○○ room: a round **radio studio** (dial windows, a desk mic, cushions); oshi room: a small listening booth.

## 7. Perf plan, risks, art vs code

- Plaza: world <= 10k, home 6k, oshi homes 2.5k, pennants 1 draw, friends 12 x 420 = 5k, hero <= 16k: ~35 draws / ~48k (budget 50 / 65k).
- Risks: long audio files (size, streaming, storage cost); resume needs new user data; cloud ground may look like Jupiter's sky clouds
  (keep it warm apricot, terraces, not white lumps); hero cloud over cloud ground needs a contact shadow tint.
- **Art** (cap ¥400): home + GLB (~¥66), cloud-top tile (~¥4), frame dial + pennant (~¥8), speaker sofa (~¥66), growth stages (~¥130).
  **Code**: radio cottages, doors, wake, friend kit, dial player, position storage, room painters.

## 8. Open questions (recommended answers)

1. World direction? -> **decided 12/19: A Cloud Terrace Radio Town, home variant a (dome-top tube radio), names マイドーム / 推しドーム**.
2. Radio show length limit? -> **up to 60 min** per work (storage); the tap card only plays 3 s.
3. Resume position per listener? -> **yes** (it is what makes long shows usable; small data: user, work, seconds).
4. Live radio (real time)? -> **no, recorded shows only** now (live is a new game rule: owner later).
5. Frame look? -> **A dial with pointer**.
6. Placeholder words OK (深夜ラジオ / 恋バナ / お悩み相談 / 雑談 / 推し語り / 怖い話 / 勉強ラジオ / おやすみ)? -> yes, placeholders.
