# Planet conformance: every planet checked the same way (2026-12-19)

Owner decision (12/19): before the remaining 6 planets (two batches of 3), every lesson from Jupiter and Mercury becomes a check that
runs the same way on every planet, so nothing is forgotten. Rules: RULEBOOK (R-*), `design/DECISIONS-LATEST.md`, the Mercury gap audit
(12/19). No new game rules here (R-BASE-04).

**How to run**
- Data (no browser, seconds): `cd apps/web && npx vitest run lib/planet/conformance.test.ts` (part of the normal test run), or
  `node scripts/planet-check.mjs --planet all --no-scenes` for the table.
- Everything for one planet (dev server running): `node scripts/planet-check.mjs --planet <id> --base http://localhost:<port> [--screens]`.
  Prints PASS / FAIL / WARN / n/b (not built) per item, draws and triangles per scene, screenshots in `scripts/screens/out/planet-<id>-*.png`.
- A planet still on Jupiter's borrowed world (`world.placeholder`) is **not built**: its strict items show n/b, never FAIL.
- **Check kinds:** **A** = automatic (vitest, fails the build when hard), **S** = scene / perf probe (planet-check), **M** = screen matrix
  (planet-check --screens / scripts/screens/run.mjs), **O** = owner frame review (screenshots sent to the owner; the owner rules).
  Soft automatic items print WARN (owner review), never FAIL.

## 1. Config completeness (lib/planet/planets.ts)

| Item | Check | Kind | From |
|---|---|---|---|
| Names: 惑星名, content, magic, マイ○○ / 推し○○ (working names) | `cfg.names` | A | owner table 12/19, R-BASE-06 |
| Template counts 88 / 8 / 88 / 88 h, growth thresholds 1-3-6-11-20-33-55-88 | `cfg.counts` | A | R-PLANET-02, growth 12/19 |
| Its own frame theme exists (no silent Jupiter fallback) | `cfg.theme` | A | R-LOOK-08 |
| Rider: its own Bati / member form; a known friend kit | `cfg.rider` | A | R-PLANET-01, planet-characters.md 12/19 |
| Its own simplified friend kit (built planets) | `cfg.friendkit` | A | planet-characters.md §2 12/19 |
| 8 unique oshi words, ONE list for sails / fans, rooms, seat Showtime, minimap | `cfg.words` | A | Mercury audit #1 12/19 |
| Words short enough for one line on a sail / uchiwa | `cfg.wordlen` | A soft | K-Pop one line (iPad feedback 12/18) |
| Timed kinds: tap sample 3 s, for-sale teaser 5 s, full only where enjoyed | `cfg.sample` | A | DECISIONS §3a 12/19 |
| Enjoyed now / later (`consumedAt`) in the config, matching the kind (art / voice = tap, the rest = later) | `cfg.consumed` | A | DECISIONS §3 12/19 (encoded, audit r2) |
| Its own planet colour (`planetColor`), one of the 8 member colours, no two planets alike | `cfg.planetColor` | A | DECISIONS §5c 12/19 |
| A plaza's My-○○ size = the works inside it (plaza data = room = stage) | `growth.match` | A | owner 12/19 |
| Its own ground tiles / style / wake (not Jupiter's) | `cfg.look` | A | R-PLANET-01/03 |
| Its own sky disc, or another planet as painted (the warp target); never Jupiter tinted | `cfg.disc` | A soft | Mercury audit #8, planet-warp.md 12/19 |
| Showtime background and seat match the world | `cfg.showtime` | A | R-PLAY-11, Mercury audit #3 |
| Exploration: gate hidden, or its own explore scene with its own islands; never Jupiter's sky | `cfg.explore`, `cfg.skyisl` | A | Mercury audit #6, sea-explore.md 12/19 |
| Door, growth art, wipe palette, ambience sound per planet | — | O | Mercury audit #7, #9, #12 12/19 |
| Warp entry (the planet picker) lists the planet | — | O | warp worker, 12/19 |

## 2. Frame (the winged frame kit, components/frame)

| Item | Check | Kind | From |
|---|---|---|---|
| Frame shape not shared with another planet | `frame.unique` | A soft + O | R-PLANET-05 12/19, R-OPEN-07 |
| Cream round name plate (shape and colour shared) | `frame.plate` | A soft | R-LOOK-09, Mercury audit #10 |
| No true black in the ring | `frame.noblack` | A soft | R-LOOK-01 |
| For sale = flat 8 yen, one source (`SALE_PRICE`) | `frame.sale8` | A | R-DATA-14 12/19 |
| Jacket / art fits the hole (no white corners, square fits the inner circle) | screenshots | O | record edge 50 %, jacket in the label (12/19) |
| Figure-8 sale frame reads at a glance; padlock on private works | screenshots | O | R-DATA-14, R-LOOK-06 |

## 3. Plaza (マイ＜惑星名＞)

| Item | Check | Kind | From |
|---|---|---|---|
| Phone 390x844 and iPad 820x1180 default view: <= 50 draws, <= 65k triangles | `plaza-phone`, `plaza-ipad` | S | R-PERF-04; 65k cap 12/19 |
| No page errors; the scene reports ready; at most 2 live WebGL contexts | every scene | S | R-PERF-02, audit leaks 12/18 |
| Friend radius / crowd size (6-12 visible, fewer when heavy; disappear after a keep, next one appears) | screenshots + `?friends3d=` | O | 12/19 (Mercury 80k) |
| Seats do not cover doors; shells / trees sit on the ground (no floating) | screenshots | O | Mercury audit #11, 12/19 (floating shells) |
| Sail / uchiwa words painted by the shared word painter, readable, not clipped by the mast | screenshots | O | Mercury audit #15 |
| Depth: nearer always hides farther | screenshots | O | R-LOOK-11 12/19 |

## 4. Cards and tap

| Item | Check | Kind | From |
|---|---|---|---|
| Card lengths: art ~1.5-2 s, voice to the end, later kinds the 3 s / 5 s samples; auto-collect unless swiped | config (`cfg.sample`) + O | A / O | R-PLAY-02/03, DECISIONS §3 |
| Tap priority: friend over seat / door (a tap on a friend never opens a seat) | screen matrix tap scene | M | Mercury audit #11, #18 |
| Mini bust + name under the card; tap the mini = visit their plaza | screenshots | O | R-PLAY-13 12/19 |

## 5. Rooms (My-○○, oshi-○○)

| Item | Check | Kind | From |
|---|---|---|---|
| Room <= 40 draws / 20k tris; oshi room <= 20 / 20k | `room`, `oshiroom` | S | R-PERF-04 |
| Depth order of the frames; no flying works inside; rings / floors as the template | screenshots | O | 12/19 (records flying in front), R-LOOK-11 |
| Title plate never empty; titles of the planet's kind | screenshots | O | Mercury audit #2 |

## 6. Showtime

| Item | Check | Kind | From |
|---|---|---|---|
| Theme: the planet's background and seat (config) | `cfg.showtime` | A | R-PLAY-11 |
| Scene budget, no errors | `showtime` | S | R-PERF-04 |
| The creator rider's face is not covered by the frame; no foreground blobs | screenshots | O | 12/19 (face hidden), Mercury audit #5 |

## 7. Sky / explore, warp, screens, look

| Item | Check | Kind | From |
|---|---|---|---|
| Explore scene (if on): <= 30 draws / 80k tris, only posts <= 88 h outside | `explore` + feed tests | S / A | DECISIONS §6, R-DATA-13 |
| Screen matrix: phone-s, phone, phone-land, tablet, square-800, desktop, tv-1080 (clipping, overlaps, tap sizes, scroll) | `--screens` | M | R-SCREEN-01/04 |
| No emoji, no "AI" word in names / words and in template UI strings; no bloom / glow passes | `ui.noemoji`, static scan | A | R-LOOK-02/03 |
| Fonts: the planet's word / title faces (or the shared default) load | screenshots | O | R-LOOK-09 |
| Reduced motion stops bob / flutter / wings | screenshots with reduced motion | O | Mercury audit #17 |

## 8. Status today (2026-12-19)

First full run (software GL, phone 390x844 / iPad 820x1180, `planet-check --planet <id>`):

| Scene | Jupiter | Mercury | Budget |
|---|---|---|---|
| plaza phone | **FAIL** 55 draws / 88.6k | **FAIL** 39 / 89.1k | 50 / 65k |
| plaza iPad | **FAIL** 53 / 80.7k | **FAIL** 37 / 81.1k | 50 / 65k |
| room | PASS 13 / 3.0k | PASS 12 / 3.0k | 40 / 20k |
| oshi room | PASS 13 / 14.7k | PASS 13 / 14.7k | 20 / 20k |
| Showtime | PASS 25 / 24.0k | PASS 25 / 27.0k | 60 / 90k |
| explore | **FAIL** 30 / 87.4k (sky at home start) | PASS 21 / 57.6k (sea) | 30 / 80k |

The plaza FAILs are the known 65k target (the crowd / distance streaming work); they turn green when that lands.

- Jupiter: built, all automatic items pass.
- Mercury: built; WARN `cfg.disc` (Jupiter's disc tinted) and `cfg.consumed` (template gap).
- Saturn, Venus, Pluto, Mars, Uranus, Neptune: not built (Jupiter's world borrowed); WARN Uranus `frame.plate` (pale blue plate).
- `cfg.consumed` is WARN on every planet until the template encodes `consumedAt`.

**Update (audit r2, 12/19, `design/spec/audit-r2.md`):** every scene of Jupiter and Mercury now PASSES (plaza phone 47 / 59.6k and
35 / 51.2k, iPad 47 / 59.6k and 35 / 50.5k); `cfg.consumed` is encoded on all planets, `cfg.disc` accepts the painted warp target, the
Uranus plate is cream: 0 warnings on every planet.
