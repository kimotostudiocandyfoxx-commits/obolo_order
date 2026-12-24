# final-t1: the remaining animals at proportion T1 (about 3.8 heads)

Owner decisions: touch/construction of wolf+sheep, proportion T1, bear = B2, dog = D2.
Files: `t1-cat1|cat2|rabbit1|rabbit2|panda|tiger|fox.webp` (1024x1536, cream background, full body, hood down),
`contact-sheet-family-T1.webp` (3x3: wolf T1, sheep T1, dog D2, bear B2, cat, rabbit, panda, tiger, fox),
`contact-sheet-cat-rabbit.webp` (cat v1/v2, rabbit v1/v2), `ref-*.webp` (the 4 approved references), `prompt-t1-*.txt`, `spent-t1-stage1|2.json`.

## How
Task `t1` in `scripts/profileart/make.mjs` (object `D`), via dispatch-only `profileart-lab.yml`, model `openai:gpt-image@2.5-sunburst`, high, 1024x1536.
Refs per image: wolf T1, sheep T1, bear B2, dog D2 (family, touch, proportion), the animal's own family image (`scripts/profileart/refs/fam-*.jpg`, identity), and for the fox also the owner's fox reference (`ref-owner-fox.jpg`: face swirls, blue ears, white tails only).
Robes: cat lavender, rabbit sakura pink, panda coral, tiger fuji violet, fox deeper coral-rose. Ears: cat pointed, rabbit long, panda cream-white round with black inner/edge, tiger small round orange with darker rim and stripe marks.
Stage 1 (cat1, rabbit1, panda) was judged good, so the shared prompt was not changed for stage 2.

## Cost
Stage 1: cat1 14.21 + rabbit1 14.19 + panda 14.21 = 42.61 yen. Stage 2: tiger 14.19 + fox 15.28 + cat2 14.21 + rabbit2 14.25 = 57.92 yen. Total **100.53 yen** (cap 110), no re-roll. Two dry runs (0 yen) first.

## Known deviations
- Fox tail fan is still slightly wider than body+robe (tails peek out about equally on both sides); tips are softly orange as asked.
- Tiger ear stripe marks are faint at this size.
- Panda ears: cream ring with black patches reads as dark-edged round ears; the black eye patches are large and merge with the sunglasses.
- Rabbit v2 paws hang at the sides (unlike family rabbit2) as asked; cat v1/rabbit v1 keep the family faces.
