# Final set 2: member-colour robes + new fox + no-nose tests

## Member colours (apps/web/lib/planet/memberColor.ts, MEMBER_COLOR_IDS)
sakura #F5889E, coral #F5AC6A (a light apricot ORANGE, not red), tamago #FBD76A, wakaba #BBCD82, mint #5CC9C6, sky/そら #A9D9F2, fuji #D1B5F7, ruri #6591F2.
Robe target = the mid-tone of the recolour code's "full" style (robeRecolour.ts: L clamp .70-.86, C .05-.095 x1.1 at the member hue): sakura #E792A2, coral #EFAF76, tamago #EACF7F, wakaba #BCCC8B, mint #6BC7C4, sky #ADD8EF, fuji #CFB7F1, ruri #7E9DE0.

## One-to-one assignment
| animal | colour | why |
|---|---|---|
| rabbit | sakura | pink on white fur, soft and girlish (unchanged robe) |
| sheep | coral | warm apricot on cream wool and dark face, reads clearly orange (not red, so no clash with the red fox) |
| bear | tamago | warm egg-yellow on brown fur (unchanged) |
| dog | wakaba | sage-olive green next to brown/cream fur, calmer than the earlier lime |
| deer | mint | turquoise-mint is the complement of caramel fur with pink ears, clear contrast |
| tiger | sora | pale sky blue is the complement of the orange fur, soft, not loud |
| cat | fuji | lavender matches the grey-lavender tabby (unchanged) |
| wolf | ruri | cobalt-soft blue echoes the blue-grey fur and the moon (unchanged) |
Coral had to be used (8 colours, 8 animals); it is orange, distinct from the fox's red. Fox is not a member colour: red-vermilion robe, own design.
Regenerated (edit on final-set/clasp-*.webp: change only the robe body colour, keep cream trim, pearl clasp, tassels, boots, trousers): dog, sheep, deer, tiger. Cat, bear, rabbit, wolf keep their images (their hues were already within the member tint).

## Fox
F-a: rounder face + vermilion robe (about #E0604F); F-b: even rounder. Both keep swirls, leaf, ear insides, ears, tails. Main fox = F-b without the forehead leaf (nn-fox, edit of F-b).

## No-nose tests (rabbit-nn, bear-nn): nose and muzzle removed, smooth mochi-round face contour.

Files: set2-<animal>.webp (9 finals), contact-sheet-final-set2.webp (3x3), swatch-strip.webp, variants-fox-rabbit-bear.webp (fox old / F-a / F-b / final, rabbit and bear current vs no-nose), fox-a/-b/-old, rabbit-nn, bear-nn.
Prompts: tasks `robe` and `nn` in scripts/profileart/make.mjs (workflow profileart-lab.yml), gpt-image@2.5-sunburst high 1024x1536.

## Cost
robe 4 images ¥33.76, fox F-a + F-b ¥17.04, nn (fox, rabbit, bear) ¥25.27. Total ¥76.07 (≈¥8.4 each). No re-rolls.
