# Fox cheek swirls on the other 8 animals (TEST)

Each approved animal image was used as reference 1 (edit target), the fox face crop (`scripts/profileart/refs/swirl-foxface.jpg`) as reference 2 (swirl style only).
Model: openai:gpt-image@2.5-sunburst, quality high, 1024x1536, via `profileart-lab.yml` task `swirl` (scripts/profileart/make.mjs).

Sources: wolf taller-wolf-T1, sheep taller-sheep-T1, dog family2-D2, bear family2-B2, cat t1-cat1, rabbit t1-rabbit1, panda t1-panda, tiger t1-tiger. The fox is the original t1-fox.

Files: `swirl-<animal>.webp`, `contact-sheet-swirl.webp` (3x3 incl. fox), `before-after-wolf-tiger-panda.webp`.

## Prompt (shared; `${N}` = one sentence per animal, see make.mjs)
EDIT the FIRST reference picture: keep EVERYTHING exactly the same (same character, identity, face, markings and stripes, proportions, pose, robe, colours, boots, tail, drawing touch, cream background, position and size, same sunglasses). The ONLY change: add ONE small BLUE SPIRAL SWIRL painted on EACH cheek, a mirror pair, exactly like the two cheek swirls of the fox in the SECOND reference picture (style only: simple round spiral of about two turns, soft slightly hand-painted brush stroke, same cobalt blue as the robe's gem clasp, small, about one third of a lens wide). Place each on the cheek below and slightly outside the sunglasses, beside the muzzle, symmetrical. ${N} No forehead mark, nothing else changed; the second picture is a fox, copy only its swirl style. No glow, no blur, no text.

Per-animal ${N}: sheep = slightly lighter-edged blue on dark brown face; bear = thin cream outline if fur is dark; panda = on the white cheek fur below the black patches; tiger = on the pale cheek patch with thin light cream outline; others = on the cheeks (cat between stripes and whiskers, rabbit on/beside the blush).

## Cost
One pass each, no re-rolls. Stage 1 (wolf, cat, tiger) ¥28.03; stage 2 (sheep, dog, bear, rabbit, panda) ¥46.71. Total ¥74.74 (about ¥9.34 per image; dry-run had estimated ¥14.3 each). Cap ¥130.
(Copies of the webp also sit in design/concepts/moon/profile-art/ where the workflow saves them.)
