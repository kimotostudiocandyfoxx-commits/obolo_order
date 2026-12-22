# Moon furniture / interior: 10 concept items (Phase 1, concepts only)

Pictures: `sheetA.png` / `.webp` (items 1-5) and `sheetB.png` / `.webp` (items 6-10), 1536x1024, GPT Image 2.5 (high) via Runware, workflow `furniture-concepts.yml`. Labelled versions: `contact-sheetA.png`, `contact-sheetB.png`. Spend: 2 sheets, see `spent.json` / `log.md` (¥21.31 in total, cap ¥30, no retries).
Style references used as inputs: moon sofa `sofa/round5/s5a.webp`, pink shell pad `rocket/refs/ref-shell.webp`, chubby door-rocket concept `rocket/1_chubby_pastel.webp`.

Units: A = avatar height = 1. Footprint = collider radius at scale 1 (spot ring holds `footprintR x scale <= 0.55`, validator limit 0.5). Estimates are design targets (the final numbers are measured after modelling). Position = place in the sheet.

| # | sheet / position | Japanese name | id (proposed) | design intent (one line) | footprint r (A) | height (A) | tri target | idle (optional) |
|---|---|---|---|---|---|---|---|---|
| 1 | A top-left | くものクッション | `cloud-cushion` | A puffy three-lobed cream cloud floor cushion with a lavender underside; the softest, safest "sit here" shape. | 0.40 | 0.22 | 1,200 | `bob`: a hair of lift, like breathing |
| 2 | A top-centre | ほしのぬいぐるみ | `plush-star` | A chubby butter-yellow sewn plush star with a pink stitched patch, sitting on its two lower points; the mascot-adjacent hug toy. | 0.30 | 0.55 | 1,500 | `sway`: a slow rocking lean |
| 3 | A top-right | まるいローテーブル | `quilt-table` | A low round table under a lavender quilted cloth with a scalloped hem on a cloud-shaped base; matches the stitched floor. | 0.42 | 0.45 | 1,500 | none |
| 4 | A bottom-left | みかづきほんだな | `crescent-shelf` | A chubby upright crescent moon on a round base whose inner curve holds three shelves with fat pastel books and one star. | 0.40 | 0.95 | 2,800 | none |
| 5 | A bottom-right | みかづきブランコ | `crescent-swing` | A cream crescent seat with a lavender cushion hanging from two thick ropes in a sturdy cream arch; the most recognisable silhouette. | 0.50 | 1.30 | 3,000 | `sway`: slow pendulum lean of the whole item (see note 1) |
| 6 | B top-left | つきのランプ | `moon-lamp` | A matte cream crescent on a short lavender stem and round base; painted, NOT lit (no bloom, no emissive). | 0.22 | 0.75 | 1,200 | `spin`: very slow turn |
| 7 | B top-centre | ぼうえんきょう | `telescope` | A chubby cream-and-lavender toy telescope tilted up on fat rounded tripod legs with a star patch; the sky-watching item. | 0.38 | 0.85 | 2,200 | none (or a tiny `sway`) |
| 8 | B top-right | つきのはな | `moon-flower` | A stitched lavender pot with a pink patch and one big cream crescent-shaped moon flower on a thick stem with two leaves. | 0.26 | 0.65 | 2,000 | `sway`: the flower nods |
| 9 | B bottom-left | ポスト | `moon-mailbox` | A cream arched post box with a lavender roof, a pink star door badge and a small flag, on a short post and round base; a hook for messages later. | 0.28 | 0.85 | 1,800 | none |
| 10 | B bottom-right | ミニわくせい | `mini-planet` | A striped pink-and-cream toy planet with a lavender ring on a curved cream arm and round base, like a desk globe. | 0.28 | 0.75 | 1,800 | `spin` (see note 2) |

Notes
1. The placement rules allow ONE mesh and ONE material per item and idle motion is a whole-item matrix wobble done by the plaza (no skeletons / no animation clips). So the swing seat cannot swing separately from its frame; a whole-item sway of a few degrees is the honest option, or no idle.
2. Same for the planet: `spin` turns the whole item (arm and base too). It reads fine if it is very slow and small, but a "planet spins on a fixed stand" look needs a second mesh; that would be a small change to the item rules (owner decision, not assumed here).
3. Colours: all 10 stay in the plaza palette (cream, lavender, soft pink, butter yellow; green only on the flower leaves). No text, no glow, no emissive anywhere; the lamp is painted cream only.

## Design reasoning

- Variety by role: seating (1, 5), soft toy (2), table (3), storage (4), light (6), sky-watching (7), plant (8), message hook (9), a "gently moving" sky object (10); plus the swing and the star as play items.
- Sized to the placement system: every item has a base or a compact blob that fits a 0.55 ring; the tallest (swing 1.3 A) stays under the 2.0 A cap. Footprints use the avatar as the yardstick: cushion and table are "sit / put things" scale, the lamp and pot are knee-to-hip high.
- Simple rounded silhouettes: every piece has a "fat" outline that survives at phone size (a phone sees only about 2.4 A across at the hero's depth). Thin things that Tripo tends to melt (ropes, flag, ring, books) were kept thick and few in the drawing.
- Repeats the world's motifs: crescent (4, 5, 6, 8), stitched dashes and patches (2, 3, 6, 7, 8, 9), clouds (1, 3), the planet disc (10), the shell-pink star badge (9).
- Texture budget: each item is mostly 2-3 flat colours, which suits one 512 baked texture (or even vertex-colour-like flat areas).
