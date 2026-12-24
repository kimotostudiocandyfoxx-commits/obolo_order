# Animal robe, HOOD UP (6)

The same six characters as `../animal-*.webp` (fox, cat, rabbit, bear, wolf pup, sheep), now with the robe's hood pulled up like the owner's reference. Same animal, fur, sunglasses, robe colour, clasp and tail. Face fully visible; ears come out through two openings in the hood (sheep: wool tuft at the hood edge, curly horns out through the hood; rabbit: long ears with extra top margin; fox: wide tail kept inside the side margins).

Files: `hood-fox|cat|rabbit|bear|wolf|sheep.webp` (1024x1536, cream background, full body) and `contact-sheet.webp` (hood-up row, then the hood-down original below it, for each half of the set).

## How
- Task `hood` in `scripts/profileart/make.mjs`, run through the dispatch-only `profileart-lab.yml` (dry-run 51512327258 estimated ¥53.4; real run 51512406767, max_yen 60).
- Model `openai:gpt-image@2.5-sunburst`, quality high, 1024x1536, 2 reference images: (1) `scripts/profileart/refs/animal-<id>.jpg` (the existing hood-down character, IDENTITY), (2) `ref-moon-fox.jpg` (owner's picture, hood-up IDEA only).
- Prompt: "Redraw the character from the FIRST reference picture (a <animal> in a hooded robe with round dark sunglasses) as the very same character, but now wearing the robe's HOOD UP: the hood is pulled over its head like a cowl, framing the face, with <per-animal ear/horn wording>. Keep EXACTLY the same animal design, fur colours and markings, sunglasses, robe colour and cream lattice trim, blue gem clasp with two tassels, trousers, boots, tail, the same soft storybook gouache touch ... smooth and painterly, not matte felt. The SECOND reference only shows the idea of the hood pulled up ... do NOT copy its dark black-ink manga look ... The whole face stays fully visible and cute ... Keep <per-animal markings and tail visible>. Strictly front-facing, full body with a comfortable margin ... plain flat cream background ... NO glow, no text." Per-animal wording is in the `hood` block of make.mjs (rabbit: at least 6% free above the ear tips).

## Cost
6 images x ≈ ¥9.6 = **¥57.58** (provider cost fields, ¥155/USD; `spent-hood.json`). No re-roll needed (hard cap ¥70).
