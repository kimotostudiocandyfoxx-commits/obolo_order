# 冥王星 Pluto: design (book) — draft 2026-12-19, design only, no code

Owner table: 本 book / ブック魔法 / マイ図書館 (centre) / 推し図書館 (x8), plaza = マイプルート, **consumedAt 'later'** (the tap card shows
a taste; the book is read in the rooms / on the Moon, then kept in a folder or released; R-PLAY-12). Frame: the book (placeholder).
Template rules unchanged. Boards: `design/style-ac/planetmini/p3boards/out/pluto-{a,b,c}.webp`.

## 1. World (3 art directions; recommended **A**, C as the second)

| | A Snowy Lilac Bookland (rec.) | B Paper Forest | C Starry Reading Lake |
|---|---|---|---|
| Ground | soft lilac snowfield, rounded drifts | cream paper ground with ink hatching, page trees | frozen lavender lake, snowy shores |
| Sky | deep periwinkle, tiny white paint-dot stars | lilac | dusk, white dot stars |
| Palette | lilac, snow cream, periwinkle, pale gold, plum brown | cream paper, ink blue, lilac, rose, sepia | lavender, ice blue, cream, pale gold |
| Ambience | snow hush, a page turning now and then | paper rustle | soft ice creaks |

Why A: Pluto is the small cold planet; a quiet snowy evening fits "reading", it is the calmest of the family (Jupiter = sunny meadow,
Mercury = bright sea) and cheap (ground recolour + a snow tile). The stars are tiny flat white dabs (R-LOOK-02), no glow. Wake: soft
footprint-like snow puffs. C's frozen lake is lovely but reads close to Mercury's water; B's paper world is the most original but the
priciest (many paper props).

## 2. マイ図書館 and the 8 oshi homes

- **Owner 12/19**: A and C liked for mood, but nothing moon-like (the Moon is a real place): no big pale sphere, no crescent building,
  no craters. Mood = **snowfall**, snow-covered lilac land, **lilac / pink sky (never navy)**, books. Round 2 boards
  `design/style-ac/planetmini/p3r2/out/plu-{a,b}.webp` (a snowfall over the book-tower library: **chosen by the owner 12/19**; no more boards; b came out close to
  a, without the lake). The Moon rule also applies to the vehicle: the crescent Bati is a sled-like rider only (finished form).

- **Home**: a **tower library made of a stack of giant books** (pastel spines, round windows on the spines, a round door at the bottom,
  a small reading balcony, the exit window at the top). Tripo GLB from the board (<= 6k tris).
- **Oshi homes**: 8 procedural **single-book cottages** standing upright, the half-open cover as a roof, each a different colour and
  binding; merged, 1 draw (<= 2.5k tris).
- **Word style**: a **ribbon bookmark** hanging from the top of each book cottage, the word painted on it (shared painter; vertical
  text is NOT needed: one horizontal line on a wide ribbon tag).
- **Placeholder words** (8): ファンタジー / 恋愛 / ミステリー / 詩 / エッセイ / 絵本 / ホラー / マンガ.
- **Doors**: round door with a brass page-corner hinge; all enterable.
- **Growth (8)**: 0 one small book on a snow mound; 1-3 a short stack; 4-6 a stack tower with a balcony; 7-8 a tall tower with a
  crescent-moon reading lamp (unlit) on top. GLBs at 0 / 4 / 8.

## 3. Vehicle kit (no wings, no jelly)

Hero form is finished: **the crescent-moon Bati** (`bati-pluto-single.glb`, one face, a tiny star on the tip), the member sits in the hollow.
- **Tier R** hero as built (<= 16k), **Tier M** ~5k.
- **Tier S** (`friendKit: 'crescent'`): a swept crescent (a torus arc of 9 x 6 segments, thick in the middle, tapered tips) + a tiny star
  (8 tris) as the moving part; member in the hollow, robe + hands + face as the jelly kit; motion: the crescent rocks like a cradle, the
  star bobs; **~460 tris**, 2 draws.

## 4. Winged frame

Placeholder 'book' ring (unique among planets). Recommended look **A: page-edge ring** — a thick round stack of cream page edges with a
lilac ribbon bookmark hanging down; the cover sits in the round hole (jacket clip = circle; covers are portrait, so the clip centres the
cover's upper middle, title area). Alternatives: B a wreath of tiny books, C an open-book cradle under the art. For sale: figure-8, the
windows show the cover and the first line.

## 5. Player and UI (reuse first)

- **Tap card**: a **taste**: the cover in the frame + the first 1-2 lines of the text typed in under it for ~3 s (no audio), then
  auto-collect. Reuse the card + `sample.tapSec`; new: the line strip (the lyric strip component reused with text instead of timing).
- **Enjoy (rooms / Moon)**: the **book reader**: one page at a time, cream paper, Kaisei Decol / a reading face; horizontal text,
  font size 2 steps, **resume page** per reader. Gesture: inside the open book, **horizontal swipe turns pages**; past the last page it
  moves to the next work (keeps R-PLAY-09's "next" meaning); pull down to close. Picture books / manga = image pages, same reader.
  New work: the reader (~3 days), page data (works as pages: text or images), position storage.
- **Showtime**: shows the cover and first page for ~8 s per post (no audio).

## 6. Showtime, explore, wipe, rooms

- Showtime: background `'snow'` (blurred snowfield + book tower), seat **book-stack armchair** (a soft chair on two big books) —
  rider tiers above.
- Explore (later): floating snowy islets with book towers + ribbon words in a starry dusk; gate off.
- Wipe palette: lilac, snow cream, periwinkle, pale gold, plum.
- My-○○ room: a round **library** (shelves round the wall, the works as framed covers on the shelves, a reading nook); oshi room: a
  small reading room with one shelf wall.

## 7. Perf plan, risks, art vs code

- Plaza: world <= 10k, home 6k, oshi homes 2.5k, ribbons 1 draw, friends 12 x 460 = 5.5k, hero <= 16k: ~35 draws / ~48k (budget 50 / 65k).
- Risks: text works need moderation and a text format (plain / ruby); long novels (paging, fonts loading slices); dark-ish palette
  against the "bright cute" rule (keep lilac light, never navy); manga overlaps Mars (video) / Jupiter (art) — decide.
- **Art** (cap ¥400): home + GLB (~¥66), snow tile (~¥4), frame page ring + ribbon (~¥8), armchair (~¥66), growth (~¥130).
  **Code**: book cottages, doors, wake, friend kit, taste strip, reader, position storage, room painters.

## 8. Open questions (recommended answers)

1. World direction? -> **decided 12/19: A Snowy Lilac Bookland, variant a (snowfall over the book-tower library)**.
2. Horizontal or vertical text in the reader? -> **horizontal first** (web-novel habit of 15-20 year olds); vertical later as an option.
3. Page turn gesture inside a book? -> **horizontal swipe turns pages**, past the end = next work (rule note for the rulebook).
4. Manga and picture books on Pluto? -> **yes** (image pages in the same reader); illustration singles stay Jupiter.
5. Book length limit? -> **up to 100 pages / 40,000 characters** per work now.
6. Placeholder words OK (ファンタジー / 恋愛 / ミステリー / 詩 / エッセイ / 絵本 / ホラー / マンガ)? -> yes, placeholders.
