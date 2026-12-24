# Family set: every animal in the wolf/sheep touch

Owner decision: `../animal-wolf.webp` and `../animal-sheep.webp` are right. These 9 images re-draw the other animals in that same touch (felt-like fur with fine pencil/gouache strokes, old-storybook look, ~3.3 heads, round gold sunglasses, hooded open robe in one colour with cream lattice trim, blue gem clasp + 2 tassels, charcoal trousers, brown boots, cream background). The flat A+C look (`../final/`) and B2 mochi are NOT used.

Files: `dog|bear|panda|tiger|fox|cat1|cat2|rabbit1|rabbit2.webp` (1024x1536), `wolf-orig.webp`/`sheep-orig.webp` (copies of the originals for comparison), `contact-sheet-family.webp` (originals + 7 animals + cat v1 + rabbit v1), `contact-sheet-catrabbit.webp` (cat v1/v2, rabbit v1/v2).

| id | robe | refs (in order) |
|---|---|---|
| dog | soft yellow-green | wolf, sheep (no identity image) |
| bear | tamago yellow | wolf, sheep, animal-bear |
| panda | coral | wolf, sheep |
| tiger | fuji violet | wolf, sheep |
| fox (white, 5 tails) | sakura pink | wolf, sheep, animal-fox |
| cat1 rounder face | lavender | wolf, sheep, animal-cat |
| cat2 longer face, pointed ears, tall tail | lavender | wolf, sheep, animal-cat |
| rabbit1 rounder face | sakura pink | wolf, sheep, animal-rabbit |
| rabbit2 long ears, visible cotton tail | sakura pink | wolf, sheep, animal-rabbit |

Refs are `scripts/profileart/refs/animal-*.jpg`. Prompts: task `family` in `scripts/profileart/make.mjs` (one shared prompt "copy the wolf/sheep touch exactly ... third family member", plus per-animal description in object `D`). Model `openai:gpt-image@2.5-sunburst`, high, 1024x1536, via dispatch-only `profileart-lab.yml` (task=family, animals=...). Raw outputs/logs also sit in `design/concepts/moon/profile-art/family-*.webp` and `log.md` (written by the workflow).

## Cost (provider cost fields)
- Stage 1 (dog, bear, cat1): ¥35.54 (`spent-stage1.json`); rabbit1 was skipped by the ¥45 cap guard and run in stage 2.
- Stage 2 (rabbit1, tiger, panda, fox, cat2, rabbit2): ¥71.11 (`spent-stage2.json`).
- **Total ¥106.65 of ¥110.** Per image ¥10.6-12.5 (more than the ¥9.7 estimate). No re-roll was needed or possible.
