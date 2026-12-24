# Animal in the hooded robe: character concept set (6)

Owner request: "an animal wearing the hooded robe, at about the level of the Moon reference", but in THIS world's mood and painting touch (soft storybook gouache, pastel + cream, cute and kind), not the dark manga-ink look.

Files: `animal-fox|cat|rabbit|bear|wolf|sheep.webp` (1024x1536, plain cream background, full body, iPhone portrait) and `contact-sheet.webp` (3x2 grid + a row comparing the reference with the new fox).

| # | animal | robe colour | notes |
|---|---|---|---|
| 1 | white fox, nine-tail (guide / keeper) | coral | blue swirl cheek marks, 3-leaf forehead mark, blue ear insides, orange-tipped tails |
| 2 | cat | lavender | grey-lavender tabby, striped tail |
| 3 | rabbit | sakura pink | long ears, pink blush |
| 4 | bear cub | tamago yellow | honey-brown, waving paw |
| 5 | wolf pup | sky blue | blue-grey, crescent forehead mark, bushy tail |
| 6 | sheep | mint | wool tufts, curly pale horns |

Kept from the reference: round sunglasses (thin gold rim, as the member figures), hooded robe, blue gem clasp + two tassels, a small face marking, a distinctive tail. Robe cut = the member robe (cream lattice trim, dark trousers, brown boots).

## How
- Task `animal` in `scripts/profileart/make.mjs`, run through the dispatch-only `profileart-lab.yml` (run 51508517619; dry-run 51508377648 estimated ¥46.2).
- Model `openai:gpt-image@2.5-sunburst`, quality high, 1024x1536, 2 reference images: (1) `scripts/profileart/refs/ref-moon-fox.jpg` (the owner's picture, IDEA only), (2) `scripts/profileart/refs/ref-member-chibi.jpg` (member figure e03.D, robe cut + painting touch). No background cut (plain cream kept).
- Prompt (per animal): "Draw ONE full-body character: <animal description>. It is a real animal being standing upright on two legs, chibi proportions (about 3.5 heads tall) ... NOT a human ... FIRST reference = idea only, do NOT copy dark black-ink manga look ... SECOND reference = painting touch and robe cut ... round dark sunglasses with thin gold rim ... robe colour <colour> with cream trim ... plain flat soft cream background ... NO glow, NO bloom, no text ..." Full per-animal wording is in the `animal` block of make.mjs.

## Cost
6 images x ≈ ¥8.86 = **¥53.2** (provider cost fields, ¥155/USD; `design/concepts/moon/profile-art/spent-animal.json`). No re-roll needed.
