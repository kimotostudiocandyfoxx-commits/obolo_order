# Animal + hair experiment (free rough composite, ¥0)

Owner idea: drop the separate "human" type; put hair on the 8 animals (mochi fur head, sunglasses, ω mouth). Test: existing puffy-mochi hair/cover sprites (human-parts/puffy-mochi/parts) scaled onto the 2D animal art (apps/web/public/profile-default/<animal>.webp, read-only). Scale = animal head width at cheek / 665 (mochi head), crown aligned to the animal's crown, hair colour = flat dark brown multiply-tint, fur colour NOT recoloured (default art). Glasses and ears (masks from alpha + dark-blob detection) re-pasted on top. Rough: no redraw, no hairline blend.

Sheets (iPhone portrait, 2 columns, left = animal+hair, right = human maker, same style; styles: short, long+bangs, bob, afro, bun, twintails, hijab, beanie):
- sheet-cat-vs-human.jpg, sheet-dog-vs-human.jpg, sheet-rabbit-vs-human.jpg
- sheet-sheep-wolf.jpg (4 styles each; head params for these are least tuned)
- sheet-closeup-ears.jpg (ears in front of hair vs hair over ears; dog/cat/rabbit, bob + twintails)
All under design/concepts/moon/animal-hair/.

## Verdict: PROMISING-WITH-REDRAW

What works (even unretouched): hair + sunglasses + fur face reads as one "kemonomimi" family and is cute at 390pt; short/bob/bangs on cat and rabbit look like a character, not a costume. The big mochi human head vs the small animal head: hair scales fine.

Main issues
1. Fur vs hair join: hair sprite has a hard painted edge against fur; no fluffy hairline. Most visible on dog (brown fur, brown hair merge into a mud-coloured mass) and on the white cat/rabbit forehead (hard edge is fine on white, ok-ish).
2. Ears: "ears in front" = ears poke through the fringe, which looks natural (kemonomimi) for cat/rabbit/dog; "hair over ears" looks like a wig hiding the ears, only acceptable for dog floppy ears. Recommendation: ears in front by default. Ear masks were auto-detected and leave fur fragments/notches; a real version needs per-animal ear layers.
3. Wide styles (twintails, bob, afro, long) are cut by the sprite bounds / clip square edges; need rescale + side-lock handling, since the animal head is narrower than the mochi head, bob and afro come out shoulder-wide and look heavier than the human version.
4. Sheep (wool + horns + dark face) and wolf/koala/hamster/deer with big side features: hair either hides the wool or looks like a headband; sheep/koala are the worst fits. Hijab/beanie: beanie ok, hijab covers animal cheek fur and looks odd (stress test fails; needs a redraw).
5. Fur-colour clash: member colour recolours fur; hair colour is independent so a colour pair can clash (e.g. orange dog + brown hair). Needs hair palette limits.
6. Compared to the human maker: human keeps the better silhouette variety and hairline; animal+hair is cuter but less "personal" (no skin tone / beard / marks).

## What a proper version needs
- Redraw: per animal x style hair fitted with fur-soft hairline, ear gaps and per-style ear layer. Matrix 8 animals x 8 styles = 64 cells (+ hijab/beanie = 16 more). Cheap path: ~3 style families shared by shape (short/bob/long) and only fixing the 3 narrow-head animals.
- Per-animal fit table (scale / dy / ear gap / hairline blend), initial numbers used here (head w, crown y): dog 440/150, cat 490/205, rabbit 480/262, sheep 420/140 (poor), wolf 470/200 (rough); deer, hamster, koala not tried (hamster/koala wide round heads need own scale; deer antlers conflict with crown).
- Paid estimate at ~¥3.5 per medium edit: 64 cells x 1 pass = ¥224; with ~2 retries per cell ≈ ¥450-700; plus 16 covering cells ≈ ¥110-170. A narrow first slice (3 animals x 6 styles, 18 cells) ≈ ¥65-130.
- 3D: hair as shell/cards meshes anchored to the animal3d head (crown bone + ear sockets); hair mesh needs per-animal head radius scale and ear cut-outs. The human hair shells (human3d) can be reused with a per-animal scale/offset, which is much cheaper than 2D redraw, so a 3D-first route is the plausible way to unify.

## Recommendation
(A) Humans stay + animals get hair as optional accessories — start with cat, rabbit, dog and 4 styles (short, bob, long+bangs, bun), ears-in-front. Do not do (B) now: sheep/koala/deer fits and loss of human skin/marks/beard make a full replacement premature. Revisit (B) after a 3D hair-shell prototype on animal3d heads. (C) is the fallback if the redraw slice looks uncanny at the hairline.

## Update: 3D follow-up (done)
The 3D route was tried: see `ANIMAL-HAIR-3D.md` (verdict GOOD for painted-sheet hair retargeted onto the 3D animals; free procedural shells BAD; Tripo not separable). Sheets in `animal-hair-3d/`.
