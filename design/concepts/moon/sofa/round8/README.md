# Two-person crescent bed-sofa: 3 patterns x 3 models (round 8)

Workflow `mooncon-lab.yml` round=10 (max_yen 150), run 50598917989, Runware only, 1024x1024, words only (no references), random seeds, key only from the GitHub secret. (An earlier dispatch, run 50598807520, failed at once with `unsupportedDimensions` for Nano Banana 2 at 1344x768 - rejected before generation, no cost, no files.)

Models (short name = folder): `nano-banana-2` = `google:4@3` (Gemini 3.1 Flash Image); `seedream-5-pro` = `bytedance:seedream@5.0-pro`; `gpt-image-2-5` = `openai:gpt-image@2.5-sunburst`, quality high. Earlier rounds used `google:4@1` (Nano Banana v1, ~¥6/img). Other Google ids Runware lists (not used): `google:4@2` Nano Banana Pro, `google:nano-banana@2.1`, `google:gemini-nano-banana@3`, `google:nano-banana@2-lite` (cost not in the repo table).

## Actual cost (Runware cost x 155 yen/USD): total ¥79.7 (cap 150)
| model | n1 cradle-boat | n2 hammock-like | n3 headboard, high view | sum |
|---|---|---|---|---|
| nano-banana-2 | 10.69 | 10.69 | 10.69 | 32.1 |
| seedream-5-pro | 7.46 | 7.46 | 7.46 | 22.4 |
| gpt-image-2-5 (high) | 8.42 | 8.43 | 8.44 | 25.3 |

Files: `<model>/n1.webp n2.webp n3.webp sheet.webp` (per model, 3 tiles), `sheet.webp` (overall: rows = nano-banana-2, seedream-5-pro, gpt-image-2-5; columns = n1 n2 n3), `log.md`, `spent.json`.

## Prompt (script BED10 / BED10_RULES / SHOTS10; same for all models, pattern sentence differs)
"A large crescent-moon-shaped BED-SOFA for TWO people to lie on side by side, stretched out, with heads and shoulders raised so that they look diagonally UP at about 45 degrees (not 90 degrees sideways, not upright like a chair). It is a wide, deep, long daybed-sofa, about 2.5 metres long and 1.8 metres deep, shaped like a thick crescent moon lying on its back like a cradle or a boat: the sofa body is the crescent, the sloped back is the thick inner wall of the crescent rising at about 45 degrees at the head end, the foot end low. The outer shell is smooth, firm, cream-white (NOT puffy outside) with a few small hanging flat star and crescent charms. The inside lying surface is a deep quilted, puffy, fluffy plush lavender-and-cream mattress with two big plush pillows at the head end and a soft folded blanket. Mystical, cute, hand-painted watercolour and flat look like a storybook, thin warm brown ink outline, a few tiny flat white brush-dab sparkles. NO plinth, no base. A tiny round side stool with a small box on it stands next to it for scale. <pattern> NO people drawn. Isolated on a plain flat light cream-white background so it can be cut out, only a soft flat grey ground shadow. No glow, no bloom, no blur, no text, no face on the moon."
Patterns: n1 = crescent cradle-boat daybed, side-front 3/4; n2 = more hammock-like, softly sagging mattress suspended in a wide smooth crescent frame, 3/4; n3 = bed-like with a wrapping crescent headboard, mattress in front, high 3/4 from above.

## Honest notes
- All nine read as a crescent-moon bed-sofa lying like a boat (no plinth, no chair), cream smooth shell + quilted lavender mattress, charms, stool with box. Big step up from earlier rounds. No people, no text, no glow.
- Best two-person lounger with a ~45 degree sloping head wall: GPT image (row 3): widest, deepest, long quilted mattress with two pillows and a thick inner wall rising at the head end; n1 and n3 are the clearest. Nano Banana 2 n3 and Seedream n1 are the cutest and have the tallest head wall (more chair-like, closer to 60-70 degrees).
- Nano Banana 2 n2 and Seedream n2 are the hammock-like ones; NB2 n2 looks like a reclined bed on a rocking crescent (not suspended); Seedream n2 is nicest as a sagging, low crescent.
- Backgrounds: GPT's are pure white and cleanest for cut-out; Seedream's are slightly warm cream; NB2 has a grey cast shadow that is the largest.
