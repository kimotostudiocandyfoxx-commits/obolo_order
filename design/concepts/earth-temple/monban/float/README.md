# MONBAN floating (shorter hem, hovering) - concept

Owner brief: shorten the skirt-like hem and make MONBAN float. Two directions, each front + true side view.

| file | idea |
|---|---|
| `monban-float-FL1-front.webp` / `-FL1-side.webp` | **FL1 no feet**: short bell hem, no legs, no feet, hovering, soft contact shadow |
| `monban-float-FL2-front.webp` / `-FL2-side.webp` | **FL2 boots only**: same hem, two small brown round-toe boots floating under the hem (no legs between) |
| `contact-sheet.webp` | current MONBAN (P2 standing) vs FL1 front/side vs FL2 front/side, labelled, same scale |

Pipeline: dispatch-only workflow `profileart-lab.yml`, task `monban-float` in `scripts/profileart/make.mjs` (model `openai:gpt-image@2.5-sunburst`, high, 1024x1536). Front refs = P2 front + S3 side crop (`scripts/profileart/refs/monban-S3-side.webp`); side refs = the new floating front + S3 side. Originals also sit in `design/concepts/moon/profile-art/` (lab output location).

Prompt core (shared): MB_ID identity block + P2 2.6-head proportion + "robe hem MUCH SHORTER, about knee height of the former robe (lose ~22% of robe length), soft gently flared bell hem with cream border and small gold tassels, fluttering slightly; the figure FLOATS about half a body width above the ground; total height incl. gap stays about the same" + one soft flat grey-lavender contact shadow, no floor line + FL1 "NO LEGS and NO FEET AT ALL" / FL2 "exactly two small brown round-toe boots just below the hem, NO legs, NO ankles, empty air between" + cream background, no glow. Side: exact orthographic side facing LEFT, depth ~66% of front width, same scale and hover gap.

## Cost
Dry run 51539792471: ¥0 (estimate ¥43). Real run 51540376078: FL1 front ¥9.26, FL1 side ¥9.29, FL2 front ¥9.31, FL2 side ¥9.33 = **¥37.2** (cap ¥50). No re-rolls. No Tripo.

## Reading the result
- Hem is visibly shorter and still a bell, but not drastically (the former robe reached the ground; now it ends mid-air, roughly 20% shorter). Since the figure is lifted, it is drawn ~80% as big as the standing one on the same canvas height (height incl. gap and shadow is the same). For 3D, keep the real body height and just lift it.
- Hover gap is ~20-25% of body width in the generated art (asked: ~half); a larger gap is easy in 3D if wanted.
- Side views are consistent with the fronts (66% depth, one sleeve with paw, thin banner strip, pendant at the chest edge). In FL1 side one hem tassel at the back sits slightly lower than the hem line; in FL2 side one tassel hangs detached beyond the hem. Both read as fluttering, minor.

## What 3D would need
- Remove the lower robe length (hem ~ knee-equivalent), keep a bell hem with a slightly wavy edge; no leg geometry.
- Root the model ~0.5 body-width above the floor (the origin stays at the floor so collision/placement keep working); FL2 adds two boot meshes (same boot mesh as the animal family) anchored to the root, ~0.1 body-height below the hem, with a tiny phase offset from the body bob.
- Idle animation: cheap vertical bob (sin, ~±2-3% of height, ~0.4 Hz), hem/tassel sway driven by vertex shader or 2-3 bones (hem ring, tassels), optional slow yaw wobble of 1-2 degrees.
- Shadow: a flat blob/decal on the floor (radial gradient, no real shadow map needed) that scales/fades inversely with the bob (smaller and lighter when high). Keep it soft and matte, no glow.
- No new textures beyond the shortened hem; the existing robe texture is reused (UV trim at the hem).
