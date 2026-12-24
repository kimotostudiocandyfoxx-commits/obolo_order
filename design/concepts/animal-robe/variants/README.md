# Fox, 4 "more lovable" directions (hood down)

Owner request: make the robed animals something everybody likes (smaller face / bigger body, or a better idea). Shown on the FOX only. Same identity everywhere: white fox, round sunglasses, blue gem clasp + two tassels, blue cheek swirls and forehead mark, blue ear insides, fluffy tail fan, coral robe with cream lattice trim.

Files: `fox-A|B|C|D.webp` (1024x1536, cream background) and `contact-sheet.webp` (owner reference, current fox, A-D).

| | direction | what changes |
|---|---|---|
| A | balanced chibi (~3 heads) | smaller head, fuller body in a roomy robe, legs hidden by the hem, small paws in the sleeves, head tilt |
| B | mochi mascot (~1.7 heads) | round bean body, robe like a cocoon with the hem pooling, tiny paws/feet, puffy cheeks, huge tail fan |
| C | simple sticker (~2.2 heads) | simpler robe trim, flat colour, thick wobbly brown brush outline around the whole figure (die-cut look) |
| D | expressive pose (~2.5 heads) | waving paw, open happy "ah" mouth with tongue, ears tilted, head tilt, blush, tail curled round the feet; sunglasses stay on |

No extra accessory was added (none improved readability; the clasp + tassels stay the signature).

## How
- Task `foxvar` in `scripts/profileart/make.mjs`, run through the dispatch-only `profileart-lab.yml` (dry-run 51513642826 estimated ¥38.4; real run 51513827897, max_yen 42). Workflow input `animals=A,B` re-rolls a subset.
- Model `openai:gpt-image@2.5-sunburst`, quality high, 1024x1536, 2 references: (1) `scripts/profileart/refs/animal-fox.jpg` (identity), (2) `ref-moon-fox.jpg` (owner's picture, idea of small face on a larger robed body only; no manga look, no Moon background).
- Prompt = "Redraw the white fox character from the FIRST reference as the very same character (identity list) ... but with new LOVABLE proportions ..." + the per-direction text (A-D, see the `V` object in make.mjs) + "Keep the face markings clear ... soft storybook gouache, pastel and cream ... full body inside the picture with a margin ... plain flat cream background ... NO glow, no text".

## Cost
4 x ≈ ¥9.61 = **¥38.44** (provider cost fields, ¥155/USD; `spent-foxvar.json`). No re-roll (cap ¥50).
