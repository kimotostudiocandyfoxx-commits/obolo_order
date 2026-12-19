# Audit round 2: Mercury vs Jupiter, and a cheap-look sweep of both (2026-12-19)

Round 1 (the Mercury gap list, 25 items) was mostly closed by R128-R130. This round re-checked the current head
(`claude/solar-system-home-planets-ew766y` after `ea0e7aeb`), feature by feature and against RULEBOOK v1.8 / DECISIONS-LATEST, with
`scripts/planet-check.mjs` (data + scenes) and phone 390x844 / iPad 820x1180 frames of both planets. No new game rules, no image
spend (¥0), no glow, no emoji. Owner list in plain Japanese: `design/spec/audit-r2-owner-ja.md`.

## 1. Where things stand (planet-check, software GL; draws / triangles)

| Scene | Jupiter | Mercury | Budget |
|---|---|---|---|
| plaza phone | PASS 47 / 59.6k | PASS 35 / 51.2k | 50 / 65k |
| plaza iPad | PASS 47 / 59.6k | PASS 35 / 50.5k | 50 / 65k |
| room | PASS 13 / 3.0k | PASS 12 / 3.0k | 40 / 20k |
| oshi room | PASS 12 / 14.7k | PASS 12 / 14.7k | 20 / 20k |
| Showtime | PASS 24 / 19.6k | PASS 24 / 18.7k | 60 / 90k |
| explore | PASS 30 / 47.2k (sky) | PASS 21 / 32.9k (sea) | 30 / 80k |

Data checks after this round: Jupiter 19/19, Mercury 19/19, the 6 borrowed planets 13 pass + 6 not built, **0 warnings**.
The default view meets the budget. Standing next to an oshi island on the iPad, Mercury reaches 66.7k triangles, just over 65k (the budget is set for the default view only; watch it).

Round-1 items confirmed fixed by others: one oshi-word list (sails, rooms, seat Showtime, minimap), song titles on every plate (none
empty), Showtime on the blurred sea with shell seats, no sofa corner blobs, per-planet wipe palettes, shell seats beside the doors,
seat taps not stealing friend taps, My Island growth (r77 parts) on by default, sea trip with sails, cream plate / plum vinyl,
TV-sized Showtime buttons.

## 2. Fixed in this round (commits on branch `maudit2`, not yet pushed: holding for "R130 out")

| # | What | Planets | Files |
|---|---|---|---|
| 1 | `consumedAt` ('tap' / 'later') in every planet config (DECISIONS §3, R-PLAY-12); the conformance item is now strict and checked against the content kind | all | `lib/planet/planets.ts`, `lib/planet/conformance.ts` |
| 2 | The sky-disc check accepts another planet shown as painted (Mercury's sky shows Jupiter as the warp target, decided 12/19); it still flags a tinted borrowed disc | all | `lib/planet/conformance.ts` |
| 3 | Uranus name plate made cream (R-LOOK-09) | Uranus | `components/frame/planets/uranus.ts` |
| 4 | **A thin dark crease crossed the plaza path at every texture tile.** Cause: the blur faded the band at the tile's ends. Fix: the band now runs past the ends. | Jupiter + Mercury | `components/meadow/look.ts` `pathTex` |
| 5 | **A vertical seam ran down the front of every room dais** (the lathe's first and last columns had different normals); those normals are now shared | Jupiter + Mercury rooms | `components/interior/roomScene.ts` `shade` |
| 6 | **The My Island room window was Jupiter's wooden window** (wood grain, ivy), only tinted. It is now repainted as a brass porthole. | Mercury | `components/planet/reef/shellRoom.ts` |
| 7 | A **visitor** no longer sees a blank dark ring nameplate (it only makes sense to the owner, who taps it to name the ring) | all | `components/interior/InteriorRoom.tsx` |
| 8 | **Song player** (DECISIONS §3a): the tap card plays an automatic **3 s** sample from the song's first chorus, and a for-sale work plays a **5 s** teaser. The sample fades out on a collect, a swipe or a close. In the My Island room and the oshi rooms the front work's **whole song** plays after a 0.65 s settle (a visitor's unbought for-sale work plays only its teaser). One audio element, the app's mute and mix apply, `?song=off`. The lab jackets map to the cast songs (`castSongsMore.json`: mp3 + timed lyrics). Verified in the browser: tap card = sapon song-2, room = shari song-2, oshi room = kaiser song-3, Jupiter = no audio. | Mercury | `lib/planet/songPlayer.ts` (+ test), `MeadowTapCard.tsx`, `InteriorRoom.tsx`, `OshiTreeRoom.tsx` |
| 9 | **Sea ambience**: a soft procedural surf (no file, ¥0), with slow swells about every 7 s and every 19 s. It plays on the Mercury plaza and on the sea trip, which used Jupiter's high-altitude wind before. It follows the same settings as the wind and starts on the first touch. | Mercury | `components/sky/skySound.ts`, `SkyLab.tsx` |

Tried and reverted: sinking the sea-trip islands lower (`SEA_Y`). It made no visible difference to the sand wall (see §4).

Checks: `tsc --noEmit` clean; `vitest run lib/planet components/frame components/interior components/meadow lib/interior`: all
pass except the pre-existing `lib/planetTemplate/sfxSamples.test.ts`, which fails because `docs/sfx/LICENSES.md` is not in the repo. That failure has nothing to do with this round.

## 3. Needs the owner (recommended answer first)

| # | Question | Recommendation |
|---|---|---|
| A | Showtime on a song planet: DECISIONS lists Showtime as a "whole song" place, but Showtime is fast sorting (R-PLAY-10, auto-advance). Whole songs would make each post last minutes. | Showtime plays the **chorus (about 15 s)** per post; whole songs only in the rooms and on the Moon. (Not built until answered.) |
| B | Show one line of lyrics under the front record in the rooms while the song plays (timed lyrics already exist). | Yes. Kaisei, one line, under the name plate. |
| C | The owner's own blank ring nameplate is a dark empty patch at the top of the room. | Keep it, but paler, with a small pen mark, so it reads as "name me" rather than as something broken. |
| D | The plaza 〔おうち〕 and 〔ちず〕 buttons still say 「（試作）」. | おうち = back to my own plaza / My-○○ door; ちず = the minimap opened large. |
| E | Jupiter's plaza is silent (only the sky has wind). | Yes to a very quiet meadow breeze, like Mercury's surf. |
| F | On the iPad, Mercury's sky planet sits behind the conch's bunting and mast. | Move Mercury's disc a little lower and to the left (per-planet numbers, R-LOOK-13). |
| G | On the sea trip, the sand islands show a thin wall at their edge, so they look like cookies set on the water. | Add a foam rim and a soft shallow-water ring round each island (no cost; about half a day). |

## 4. Deferred (and why)

- **Showtime song playback**: waits for answer A.
- **Moon hub** (gathering every My-○○, folder trees, release): the shared foundation for every 'later' planet. It is planned with the owner; not part of this sweep.
- **Ducking**: the surf keeps playing quietly under a room song. There is no ducking bus yet; add one when the Showtime song player comes.
- The sea-trip island wall (G) and the sky-disc placement (F): they wait for the owner's answers.
- The iPad view next to an oshi island (66.7k triangles): it is only over budget at that spot. Watch it once the crowd streaming tuning lands.

## 5. Frames

The before / after frames are in this session's scratchpad (`audit2/before-after.jpg`, which shows the path crease on both planets, the brass porthole and the dais seam) and in `scripts/screens/out/planet-*.png` after `planet-check --planet <id> --base ...`.

## 6. Owner answers A-G (2026-12-19: all as recommended) and what was built

| # | Built | Where |
|---|---|---|
| A | Showtime on a song planet plays each post's **chorus, 15 s** (a for-sale post its 5 s teaser); the post stays at least that long before the auto-advance; a collect / skip moves on at once; whole songs only in the rooms and on the Moon (`SONG_SAMPLE.showSec`, `fullIn` without Showtime; DECISIONS §3a) | `components/showtime/Showtime.tsx`, `lib/planet/planets.ts`, conformance `cfg.sample` |
| B | One lyric line under the front record while its whole song plays (title face, cream fill, warm-brown outline, one line shrinking to fit, under the plate; two-line titles push it down) | `components/frame/SongLyric.tsx`, `lib/planet/songPlayer.ts songLine()`, both rooms |
| C | The owner's unnamed ring plate: pale (32 %) with a small pen mark, no words | `components/interior/InteriorRoom.tsx` |
| D | 〔おうち〕 on my own plaza glides back to the start in front of my My-○○ (about 1 s, reduced motion at once; visiting = home as before); 〔ちず〕 opens the round map big (same painter, any tap closes); no 「（試作）」 left in the plaza or the trip lab | `components/meadow/MeadowLab.tsx`, `components/trip3d/TripLab.tsx` |
| E | Jupiter's (the meadow template's) plaza: a very quiet procedural breeze; both plaza ambiences step down to 30 % under a playing song (`onSongPlaying`) and go silent while hidden | `components/sky/skySound.ts startBreeze`, `components/sky/SkyLab.tsx` |
| F | Mercury's sky planet up-left of the conch (`u 0.2, v 0.2, size 0.15`, 58 px on a phone, above the 56 px tap minimum). It cannot sit lower: the far cloud band keeps the sky band short. The template spot had it behind the bunting and mast. The HUD and pouch logic still holds, and the planet stays visible, so no token is needed. Lab `?discu=&discv=` | `lib/planet/planets.ts`, `components/meadow/MeadowCanvas.tsx` |
| G | Sea-trip islets: the islet's own outline laid flat on the water twice, a white foam rim (1.06x) hugging the sand and a light shallow-water veil (1.22x) over the painted water. Both are unlit flat paint, curved with the globe, and do not bob. The edge now reads as wet sand running into surf (+2 draws; explore 23 draws / 52k triangles, budget 30 / 80k) | `components/sky/SkyCanvas.tsx` |

Verified in the browser (phone 390x844, iPad 820x1180):
- Lyrics show in the room (shari song-2: 「シャリシャリ ビート 白く光る」) and in the oshi room (kaiser song-3).
- The pale pen plate shows for the owner.
- The home glide ends at the start (0, 28).
- The big map opens on both planets.
- Showtime plays a song per post.
- The sky disc is clear of the conch.
- The foam rim shows on the sea trip.
