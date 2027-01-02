# VENUS POLISH BACKLOG (2027-01-01): goal paintings vs the scene now

Goal paintings: venusX8 (My Hall establishing), Z6 (cone/mushroom house + booth), D6 (sweet-shop radio station), W3 (lying view), F1 (floor), X7 / Y2 (oshi halls). Stills: `/tmp/claude-0/venus-media17/{before,after1,after2,after3}` (same five compositions, `scripts/venusplay/polish-shots.mjs`: overview, bowl with booth and tower, lying, oshi lying, floor). Value H/M/L, cost S/M/L, paid = needs generated art.

| # | Change X to Y because Z | value | cost | paid | state |
|---|---|---|---|---|---|
| 1 | Ground tints yellow-apricot to cotton-candy pink (and a lilac valley tone) because the scene read washed, flat and yellow against the pink goal | H | S | no | done (batch 1) |
| 2 | Sky: orange painted sky graded to pink at the horizon and lilac overhead, below-horizon glow pink because the goal sky is lavender / peach with layered pink clouds | H | S | no | done (batch 1-2; graded in the sky shader, mix 0.5) |
| 3 | Flat cream band at the horizon to a painted cloud bank (30 big puff sprites around the camera) because the bent ground drops below the painted horizon | H | S | no | done (batch 1) |
| 4 | Thin wooden poles to shorter brass posts with a brass ball, deeper sagging garlands with candy-coloured pennants because the goal has chunky brass posts and low swags | M | S | no | done (batch 1); the real look (candy-striped posts) needs a model: P1 |
| 5 | Thin My Hall rim to a fluffy cloud wall (puff ring on the rim) because the goal bowl is cushioned by big puffs | H | M | sprites done (F3) | partly: 12 puffs on the rim; a continuous wall needs a rim mesh / texture: P2 |
| 6 | Empty bowl floor to a garden of pastel mushrooms and cushions round the booth because every goal has them | H | S | no (P1 later) | done (batch 3: 16 mushrooms, 14 cushions, 2 draws) |
| 7 | Grey-brown orb shells to pearly pastel bubbles (warm fill, more genre colour) because the goal orbs are glossy pearls | M | S | P3 for the painted sheet | quick fix done; painted bubble look: P3 |
| 8 | Candy props: cupcakes, big macarons, lollipop posts, striped posts, macaron speakers on stands, sweet-shop counter (D6) | H | M-L | yes (P1 then Tripo or sprites) | todo |
| 9 | Wide pale stairs down into the bowl (goal: a broad cloud stair on the entrance side) instead of a plain slope | M | M | no / P2 | todo |
| 10 | Model texture saturation (Saturn `candyBoost`): the cone tower and donut GLBs are fine, the booth / oshi sweets could take +8% saturation | L | S | no | todo |
| 11 | Soft contact shadows / AO under buildings, booth and rider (goal has soft grounding) | M | M | no | todo: blob shadow decals, 1 draw |
| 12 | Paper grain / painterly overlay: a screen-space paper texture at 6% multiply (goal has visible paper grain) | M | S | small texture | todo |
| 13 | Rim light / warm sun side on the buildings (goal has a soft low sun) | M | M | no | todo (emissive-free: vertex colour gradient) |
| 14 | Particles: a few slow sparkles / petals / tiny stars near My Hall (goal has floating stars and bubbles) | M | S | no | todo, instanced, 1 draw |
| 15 | UI chips (ゆったり, buttons, hall labels): cream pill with a brass border and softer type, matching the sweets look | M | S | no | todo |
| 16 | Camera: the ride camera looks a little low and flat; the goal is a higher 3/4 view with the island readable | M | S | no | todo (lookCam tune) |
| 17 | Scale: the cone tower is about 4x the rider in the goal vs 3.4x now; the donut booth could be 15% larger | L | S | no | todo |
| 18 | Far floating islands: the goal shows small floating halls in the sky (the oshi halls are on the same plane) | L | L | no | later |
| 19 | Lying view: orbs a little larger and nearer, soft cloud edges at the bottom of the frame (goal W3 has a cloud lip) | M | S | no | todo |
| 20 | Interior art (S2I concept: waffle walls, strawberry dome, spiral shelf of discs) instead of the procedural stand-in | H | M-L | yes (S2I as panels / model) | todo |

## Batches
1. Ground tints, sky grade, horizon cloud bank, brass posts and candy garlands (stills `after1`).
2. Sky grade softened, orb fill, brass ball size (`after2`).
3. Rim puffs, mushroom and cushion garden, house puffs moved off the door (`after3`).

## Paid art jobs (Venus cap 1250; ledger per `spent-venus.json`)
`venusP1` candy prop sheet, `venusP2` rim cloud wall + stairs close-up, `venusP3` pearl radio orb sheet (8.6 yen each, MAX_YEN 40 for the three).
