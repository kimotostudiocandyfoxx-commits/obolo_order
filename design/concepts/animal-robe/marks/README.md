# Animal-specific signature marks (replaces the blue-swirl test in ../swirl/)

Owner feedback: blue swirls look unnatural except on wolf/bear/dog. Base images = the ORIGINAL approved images (no swirls): wolf taller-wolf-T1, bear family2-B2, dog family2-D2, cat t1-cat1, rabbit t1-rabbit1, panda t1-panda, tiger t1-tiger, sheep taller-sheep-T1. Fox is unchanged (blue swirls + forehead leaf).
Model openai:gpt-image@2.5-sunburst, high, 1024x1536, workflow profileart-lab.yml task `marks` (scripts/profileart/make.mjs holds the exact per-animal prompts; shared frame: "EDIT the FIRST reference picture: keep EVERYTHING exactly the same ... the ONLY change is a small new face mark, hand-painted in the same soft gouache touch, small, tasteful, in colours that belong to this animal, never overlapping the sunglasses: <mark> Do NOT change anything else. No glow, no blur, no text").

| animal | mark | colour |
|---|---|---|
| wolf | cheek spirals (fox swirl style as 2nd reference) | pale silver-white, moon blue-grey edge |
| bear | cheek spirals | golden-tan / honey, chestnut edge |
| dog | cheek spirals | cream-caramel, brown edge |
| cat | tabby "M" cluster with a tiny crescent moon on forehead, 3 whisker-dot freckles per cheek | grey-lavender / dark grey-brown |
| rabbit | small clover on forehead, 2-3 tiny dots per cheek beside the blush | sakura pink |
| panda | pair of bamboo leaves (V) on forehead, 2-3 grey dots per white cheek | muted bamboo green, soft grey |
| tiger | 3-stripe crown cluster on forehead, 2 short stripes per cheek | dark stripe brown |
| sheep | small curled-wool spiral on forehead wool, rosy dots on cheeks | dusty rose |
| tiger alt (tiger2) | flame-like forehead stripe + cream-white spot clusters on cheeks | stripe brown |
| sheep alt (sheep2) | small cloud mark on forehead + soft rose cheek blush | rose pink |

Files: `marks-<id>.webp`, `contact-sheet-marks.webp` (3x3 + fox), `alternates-tiger-sheep.webp`.

## Cost
Run 1 (8 images) ¥70.24, run 2 (2 alternates) ¥16.87. Total ¥87.11 (≈¥8.4-9.4 each). Cap ¥100. No other re-rolls. Copies also in design/concepts/moon/profile-art/.
