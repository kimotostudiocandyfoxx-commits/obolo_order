# Planet world-look patterns (Mercury, Mars, Uranus, Saturn)

Client 2026-12-17: "show me how the other planets could look before we fit Jupiter to them". Four patterns per planet.

How they were made:
- **Reference images:** each planet's current member + Bati render only, cropped from `planetmini/rounds/r54-all-planets-front-45.jpg` (`planetmini/w1/src/<planet>-rider.jpg`).
- **Text:** a 5-line description of the planet's content and how it is played. The look was not specified.
- **Design:** Gemini 3.8 Flash wrote 4 concepts per planet: layout, objects, movement, palette, atmosphere, UI and image prompt. Files: `planetmini/w1/out/d-<planet>.md`, parsed copies in `planetmini/w2/concepts/`.
- **Render:** GPT Image 2.5 (`openai:gpt-image@2.5-sunburst`), 1024x1536 portrait, in-game view. Files: `planetmini/w2/out/<planet>-<n>.webp`.
- **Ranking:** a Gemini critic ranked each planet's 4 (`planetmini/w2/out/rank-<planet>.md`). A family check against Jupiter is in `planetmini/w2/out/family.md`.
- **Cost:** about ¥66 for 16 pictures; the Gemini passes were close to ¥0.

Sheets:
- `mercury-patterns.jpg`, `mars-patterns.jpg`, `uranus-patterns.jpg`, `saturn-patterns.jpg`: the badge on each picture is the critic's rank.
- `all-16-overview.jpg`: all 16 on one sheet.

The hero's face, hair and Bati shape held in all 16 pictures. Only ME-4 shows the hero from behind.

## Mercury (songs)
| # | Pattern | Critic rank | Note |
| --- | --- | --- | --- |
| ME-1 | Groovy Terraces: twilight terraces made of records, gramophone tower | **1** | Strongest identity, so "music planet" reads at once. Many props, so medium cost. |
| ME-2 | Furin Cove: lagoon, wind-chime towers, paper sound boats | 2 | Cutest and cheapest (a water plane plus a few props). Feels calm. |
| ME-3 | Echo Caldera: red sandstone amphitheatre, brass horns | 3 | Dramatic, but it reads like Mars. Heaviest to build. |
| ME-4 | Score Shallows: washi music-paper ribbons in clouds | 4 | Dreamy, but the hero is seen from behind. Sparse. |

My pick is ME-1. ME-2 is the fallback if we want the simpler, cheaper world.

## Mars (videos)
| # | Pattern | Critic rank | Note |
| --- | --- | --- | --- |
| MA-1 | Canyon Drive-In: red canyon with a rock-arch screen | 3 | Reads as "Mars" best. Cheap (terrain plus rock cards). The video idea is only in the arch screen. |
| MA-2 | Projector Alley: lantern alley, film-strip road, cinema | 2 | Reads as "videos" best. Cosy and dense. |
| MA-3 | Studio Heights: pastel film backlot | 4 | Modern set gear breaks the fantasy. |
| MA-4 | Mirage Lagoon: mirror water, canvas cycloramas | **1** | Most beautiful and simple. It reads more as a water planet (Mercury or Neptune) than as videos. |

My pick is MA-2, or MA-1 if a red planet matters more. I disagree with the critic's MA-4 on planet identity.

## Uranus (goods street, My Shop)
| # | Pattern | Critic rank | Note |
| --- | --- | --- | --- |
| UR-1 | Pastel Mews: canal street with awnings and goods on display | 2 | The clearest "shopping street": goods are visible and readable. It is close to the existing uranus-town direction. |
| UR-2 | Atelier Terrace: modern rooftop boutiques | 4 | Grey and mall-like. Breaks the family. |
| UR-3 | Amber Steps: cliffside bazaar at golden hour | 3 | Warm and grand. Heavy and crowded. |
| UR-4 | Origami Wharf: floating paper piers over lavender clouds | **1** | Most magical, and it suits a balloon Bati. The goods read less clearly. |

My pick is UR-1 as the base, with UR-4's sky and floating feel for the edges and the skyline.

## Saturn (voices, record ride)
| # | Pattern | Critic rank | Note |
| --- | --- | --- | --- |
| SA-1 | Groove Caldera: sunset canyon of record terraces | 2 | Epic, and the closest sister to Jupiter. Heavy. |
| SA-2 | Neo Groove Street: a record rail through a twilight town | **1** | The coolest for 15-20 year olds. The track is clear. |
| SA-3 | Pastel Ribbon Meadow: pastel hills, record clearing | 3 | Cute and the lightest to run, but it skews young. |
| SA-4 | Celestial Needle Reef: midnight floating records | 4 | Dark and cluttered. |

My pick is SA-2.

Note: the critics' "improve" lists sometimes suggest glowing lanterns or glowing track markers. Ignore those, because the house rule is brush and ink, no glow.

## Jupiter is special: family without copying the trees
I agree with the client. Trees are the hardest thing to model, and the other planets do not need Jupiter's painted card trees. Each planet should have its own hero shape:
- Mercury: records and gramophones.
- Mars: screens and lanterns.
- Uranus: shop awnings and balloons.
- Saturn: the record track.

These rules keep the planets one family:
1. The same chibi member and pastel Bati in every world, unchanged.
2. Warm umber ink outlines and gouache with paper grain on everything. No black vector lines, no glossy plastic or glass.
3. A warm light key: golden hour, dusk or lantern light, all painted, never glowing. Each planet's own palette sits on top.
4. One HUD kit across the app: parchment, paper and ivory tokens.

These patterns fit the family without copying Jupiter: ME-1, MA-2, UR-1 (or UR-3) and SA-1 or SA-2. These break it: MA-3 and UR-2 (modern set gear and concrete) and SA-3 (looks like a preschool book).

For the client's idea of simplifying the worlds: ME-2, MA-1, UR-4 and SA-3 are the easiest to simplify. Each is built from a few big shapes over water, terrain or cloud.
