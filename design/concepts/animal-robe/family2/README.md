# family2: puffier bear (B1-B3) and dog with the profile dog ears (D1, D2)

Files: `family2-B1|B2|B3|D1|D2.webp` (1024x1536), `contact-sheet.webp` (family bear/dog originals, new ones, profile dog ear mirror + figure ears), `spent-family2.json`.
Proportion: T1 (about 3.8 heads), as decided by the owner; refs = `taller-wolf-T1`, `taller-sheep-T1` (touch + proportion), the earlier family bear/dog (identity), and for the bear the cat1+rabbit1 heads (puffy cheeks), for the dog the profile figure ears.

## Dog ears: family vs profile (exact difference)
| | family dog (`../family/dog.webp`) | profile FIGURE dog ears (e.g. face-figure e02.D) | profile MIRROR dog ears (`mirror-ears/dog.webp`) |
|---|---|---|---|
| shape | long, wide, shaggy flaps hanging down past the cheeks | short-to-medium smooth flaps, rounded-oval tip, folded at the base | long fat cloud-puff flaps, splaying outward and down |
| colour | shaggy brown, some lighter streaks | solid warm cinnamon brown, darker brown rim | cream/peach with caramel-brown patches (spotted) |
| set position | at the sides of the head, from just above the eyes | HIGH on the upper side corners of the head, tilted ~30 deg outward | upper corners, far out wide, beyond the head ring |
| size | large (reach below the muzzle) | small, end about cheek height | large, as long as the ring is tall |
| inner | none visible | small pink inner at the fold | none |

Note the profile itself is inconsistent: the mirror (cream + spots) and the baked figure (solid brown) do not match each other. I used the FIGURE ears as the target (it is the member's actual character, `apps/core/src/figure/prompt.ts`: "a brown dog (floppy puppy ears)"). Recommendation: family follows profile (D1/D2), AND recolour the profile dog mirror to solid cinnamon brown with a pink inner fold so all three agree. Changing the figure ears instead is not advised (they are generated per user from the prompt).

## Mismatch table (family image ears vs `mirror-ears/<id>.webp`)
| animal | family image | profile mirror | verdict |
|---|---|---|---|
| cat | pointed, grey-lavender tabby, pink inner | pointed, lavender, pink inner | match |
| rabbit | long, white, pink inner, one tip drooping | long, both upright, pink body | minor: one ear bent (family) vs both straight; colour white vs pink |
| bear | round, brown, large, high-ish | round, brown, cream inner disc, smaller | minor: no cream inner, bigger (B1-B3 are smaller and set lower) |
| sheep | grey-brown floppy ears, pink inner, tan curly horns | cream floppy ears with pink inner, tan horns | mismatch: ear colour (dark vs cream) |
| wolf | blue-grey pointed, pale inner | blue-grey pointed, DARK grey inner | mismatch: inner colour |
| panda | BLACK round ears | white/cream round ears (prompt.ts also says cream) | mismatch: black vs white |
| tiger | orange round, pale inner | orange round, cream inner, stripes | match (stripes on ears missing in family) |
| dog | see above | see above | mismatch (fixed by D1/D2) |

## Prompts and cost
Task `family2` in `scripts/profileart/make.mjs` (object `V`, function `prompt`). Model `openai:gpt-image@2.5-sunburst`, high, 1024x1536, via dispatch-only `profileart-lab.yml`.
B1 ¥13.21, B2 ¥13.23, B3 ¥13.19, D1 ¥13.56, D2 ¥13.57 = **¥66.76** (cap ¥70; real cost ¥13.2-13.6/image, above the ¥10.6 estimate). No re-roll. A dry run (¥0) preceded it.
