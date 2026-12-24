# Wolf + sheep, taller proportions (頭身を大きくした版)

Owner request: keep the loved wolf/sheep (animal-wolf.webp / animal-sheep.webp, ~3.3 heads) but see slightly higher head-counts. Same touch, face, sunglasses, markings, colours, costume; only the proportion changes.

| id | head-count | contact sheet column |
|----|-----------|----------------------|
| T1 | ~3.8 | 2 |
| T2 | ~4.3 | 3 |
| T3 | ~4.8 | 4 |

Files: `taller-{wolf,sheep}-{T1,T2,T3}.webp` (1024x1536), `contact-sheet.webp` (row 1 wolf, row 2 sheep; columns original, T1, T2, T3), `spent-taller.json`.

## How
Workflow `profileart-lab.yml`, task `taller` (scripts/profileart/make.mjs), model `openai:gpt-image@2.5-sunburst` quality high, 1024x1536, one reference image each (scripts/profileart/refs/animal-wolf.jpg / animal-sheep.jpg) for identity + touch. Run 51518977556 (an earlier dispatch, 51518195751, was cancelled by GitHub's concurrency queue before it started: no cost).

Prompt skeleton (per image; full text in make.mjs):
> Draw ONE full-body FINAL character illustration, front-facing, standing straight with the hood DOWN: this is EXACTLY the same character as in the reference picture, {animal description}. Keep the face, round gold-rimmed black sunglasses, markings, fur/wool, touch, colours and costume EXACTLY as in the reference ... ONLY THE PROPORTION CHANGES: the figure is now {about 3.8 / 4.3 / 4.8 heads tall}, {proportion text}. The head gets smaller relative to the body; the robe length, trousers, boots and sleeves grow in proportion ... Still cute, kind and soft storybook ... Plain flat soft cream background ...

## Cost
6 images, ¥8.59-8.62 each, total **¥51.60** (cap ¥70, dry-run estimate ¥58.2). No re-rolls.
