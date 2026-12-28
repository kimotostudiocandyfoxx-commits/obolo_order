# Human 3D spike: QA sheets (iPhone portrait first, software GL / swiftshader)

`human-phone.jpg` (390x844 dsf 3: front, 3/4, side, back; then 360x780 and 430x932 dsf 2), `human-turn.jpg` / `human-turn.mp4` (turn, 4 people, colours / looks / contours change every 9 frames),
`human-skins.jpg` (12 tones), `human-ears.jpg` (8 ears, front + 60 deg), `human-hair.jpg` (bald + 5 styles, front + back), `human-covers.jpg` (2 beards, hijab, turban, front + 50 deg), `human-contours.jpg` (3 contours x 3 looks),
`human-looks.jpg` (3 looks x 3 tones), `human-colours.jpg` (8 robe colours), `human-vs-2d.jpg` (2D parts maker | 3D, same spec), `human-vs-animal.jpg` (human with dog / cat / rabbit / wolf ears next to that animal in 3D),
`human-lab-page.jpg` (the real lab component `/lab/human3d`, query examples), `human-turnaround-sheet.webp` (the paid GPT image sheet), `human-mask-labels.jpg` (UV region labels of the base).
Reproduce: `scripts/profileart/h3d-harness/run.sh`, `scripts/profileart/h3d-shots.mjs`, `h3d-cmp2d.mjs`, `h3d-parity.mjs`, `h3d-uvparity.mjs` (see ../PROFILE-HUMAN-3D.md section 9).

Round 6 (typical hair, cuteness vs animals): `h6-*.jpg` / `h6-common-turn.mp4`, start with `h6-phone-390x844.jpg` (see ../PROFILE-HUMAN-3D.md "Round 6"); reproduce with `scripts/profileart/h3q-shots.mjs` and `h3q-budget.mjs`.
