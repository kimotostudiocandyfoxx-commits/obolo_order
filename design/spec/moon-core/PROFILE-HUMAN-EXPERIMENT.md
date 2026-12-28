> **HUMAN AVATAR SCRAPPED (owner, 2026-12-28).** The human avatar type was never released and was removed from the product (web maker, `humanSpec` / avatar kind `human`, migration 0022, the 3D human). This document is kept as a research archive. What was learned and reused: the visual-hull hair pipeline (sheet -> hull -> projected atlas) and its QA gates (`scripts/profileart/h7`, `h9`, now behind the animal hair work, ANIMAL-HAIR-3D.md), the style-matching ideas (soft palette, thin warm outline, felt grain; `lib/human3d/styleMatch.ts` is kept as shared), the ear-fit idea (a fit table per head situation, used by the animal hair ear holes), and the glasses / looks overlays. Archive: this doc, `design/concepts/moon/human-parts/` and `profile-art`, `scripts/profile/hparts-*`, `scripts/profileart/h3d*` and git history (code: `git log -- apps/web/lib/profile/human apps/web/lib/human3d`).

# Experiment: the profile-animal look on (synthetic) humans

Owner idea (2026-12): what happens if the felt-like chibi look of the 8 profile animals (PROFILE-DEFAULT.md, `design/concepts/animal-robe/`) is applied to the fictional people we already made (various countries / genders / ages)? Status: PREP ONLY. Nothing generated, ¥0 spent, `approved` is false in the jobs file. All faces are AI-painted fictional people; no real person's photo is used anywhere.

## 1. Who exists (synthetic people)
| id | country / gender / age impression | identity ref (512 px face) | source |
|---|---|---|---|
| p1 | Japan, f, ~17, long straight black hair + blunt bangs | concepts4/refs/p1-face.jpg | personas/people (+ persona7 stand-ins) |
| p2 | Black (African diaspora), m, ~16, tight curls, very dark skin | concepts4/refs/p2-face.jpg | same |
| p3 | Southeast Asia, f, ~28, chin-length bob | concepts4/refs/p3-face.jpg | same |
| p4 | Japan, m, ~20s, short black hair | concepts4/refs/p4-face.jpg | same |
| p5 | Latin America, f, ~45, wavy dark hair with grey | concepts4/refs/p5-face.jpg | same |
| p6 | Europe, m, ~52 (listed 50s), grey hair, stubble beard | concepts4/refs/p6-face.jpg | same |
| p7 | Japan, f, ~72, short white hair, round glasses | concepts4/refs/p7-face.jpg | same |
| p8 | South Asia, non-binary, 20s, teal undercut, nose stud | concepts4/refs/p8-face.jpg | same |
| q1 | West Africa, f, ~25, very dark skin, big afro | concepts7/refs/q1-face.jpg | persona v7 edge cases |
| q2 | Nordic, f, ~23, very fair, freckles, waist-long platinum hair | concepts7/refs/q2-face.jpg | same |
| q3 | Caribbean, m, ~32, dreadlocks, moustache | concepts7/refs/q3-face.jpg | same |
| q4 | Middle East, f, ~30, deep green hijab | concepts7/refs/q4-face.jpg | same |
| q5 | Sikh (India/diaspora), m, ~40, navy turban, long black beard | concepts7/refs/q5-face.jpg | same |
| q6 | South Asia, m, ~65, bald, long white beard | concepts7/refs/q6-face.jpg | same |
| q7 | Latin America, f, ~33, vitiligo, high ponytail | concepts7/refs/q7-face.jpg | same |
| q8 | East Asia, m, ~15, pink hair with a fringe over the left eye | concepts7/refs/q8-face.jpg | same |
| q9 | Europe, m, ~72, receding white hair, grey flat cap | concepts7/refs/q9-face.jpg | same |
| q10 | Black, f, ~24, box braids, winged liner, dark lipstick | concepts7/refs/q10-face.jpg | same |
Definitions: `design/style-ac/persona-system/concepts7/tools/people.py` (descriptions, cases). The persona7 production assets (`apps/api/assets/persona7/c01-f ... c21-m, kh`) are the same kind of synthetic people used as body/face-swap tests; they carry only masks and landmarks (no country/age text), so the p/q faces above are the identity sources (clean frontal 512 px faces). Demo-cast docs (`design/cast/*`) are story characters, not people references.

## 2. Chosen 8 (goal: coverage of skin tone, hair, head covering, age, gender; each gets a different member colour)
| id | why | robe colour |
|---|---|---|
| p1 | East Asian teen girl: long straight hair + bangs (hair must frame the face under a hood-down robe) | sakura |
| p2 | Black teen boy: tight curls, dark skin vs a pastel robe | wakaba |
| p6 | European man ~50: beard + grey hair, light skin | ruri |
| p7 | Elderly Japanese woman: age, white hair, glasses replaced by the sunglasses | tamago |
| p8 | South Asian non-binary: teal undercut, androgynous (gender-neutral check) | mint |
| q1 | West African woman: very dark skin + big afro (volume vs hood) | coral |
| q4 | Middle Eastern woman: hijab kept (head covering) | fuji |
| q5 | Sikh man: turban + long beard kept (hardest silhouette) | sky |
Left out for the first pass (covered by similar cases, add later): p3, p4, p5, q2, q3, q6-q10 (q7 vitiligo and q10 braids are good second-round stress tests). 4 f, 3 m, 1 non-binary; ages 16 to 72.

## 3. Design decisions (recommendation in bold)
1. Sunglasses: **always ON (same as the animals and as the earlier member chibis).** It is the brand mark of the profile family and hides the hardest part to simplify (human eyes read as "realistic" fast). Cost: the per-person eye shape is lost; identity then rides on skin tone, hair, beard, head covering, face shape, age lines. Optional A/B later: 2 people with sunglasses pushed up / eyes shown (2 extra images, ~¥17); not in the first pass.
2. Face simplification: no nose (one tiny shadow dot at most), no drawn eyebrows (as the animal base), small soft smile line (not the cat-like omega mouth: it would read as an animal), soft round cheeks with faint blush, small simple ears. Felt-like plush finish like the animals, not photo and not flat anime.
3. Costume identical: hood DOWN behind the neck, open hooded robe in ONE member colour, cream diamond-lattice trim (hem, cuffs, front, hood edge), pale pearl clasp + cream cords + 2 tassels, dark charcoal trousers, LARGE white boots with colour cuff / laces / sole line, round gold-rimmed sunglasses. Hands: small human hands in the person's skin tone (the animals have paws).
4. Proportions: about 3.8 heads, big round head. Style references = 2 approved animals (cat, dog front images in `scripts/profileart/a3d-refs/`) so touch + proportion match; the 3rd reference is the identity face. Prompt says do not copy animal ears / fur / tails.
5. Head coverings (hijab, turban) are KEPT (member choice, as in persona v7); the hood lies folded behind them.
6. The 3 looks (soft / normal / bold): **do not generate looks in this experiment; they are ¥0 procedural overlays on the base, so they can follow if the base works.** Mapping for humans: soft = faint pink cheek blush + 3 short lashes per lens (fits sunglasses); normal = round pink swirl cheeks (same sprite, anchors from the lens centres); bold = tapered dark brow accent above each lens + member-colour wolf-style swirl. Needs `looks-measure` anchors per person (lens centres + cheek position) and a human skin-aware "blush off" fill; the recolour region map (robe / trim / boots) would be built by the same OKLCH-window method as the animals. Human faces have no painted blush region, so soft/normal just add sprites on bare skin (easier than the animals).
7. 2D only vs 3D: **2D only for the experiment (¥69).** 3D (3-view sheet + Tripo ¥46.5) only for 2 people if the 2D result is liked, to see whether Tripo copes with hair / beard / robe like it did for the animals (animals needed paw / tail fixes; humans have no tail but hair volume and beards are new risks). Chosen for 3D: p1 (long hair, the simple case) and p6 (beard, the harder case).

## 4. Prompt design (generated, 8 x ~2.3k chars; `scripts/profileart/human-jobs.json`)
`BODY` (family / touch / proportion / costume) + `FACE` (identity from ref 3, simplification rules) + `THIS PERSON: <description from people.py>` + robe colour name and hex (from `palettes.json`) + `TAIL` (margins, no glow / text / photo / 3D / vector). Model `openai:gpt-image@2.5-sunburst`, quality high, 1024x1536, refs = cat-front, dog-front, `<id>-face.jpg`, no background cut (cream kept, as the animals). Re-generate the file with `node scripts/profileart/human-jobs-gen.mjs`.
Eye-check list after a run (owner / me): same person recognisable (skin tone, hair, beard, cover), felt look matches the animals, 3.8 heads, sunglasses round + gold, no nose / brows, clasp + trim + boots right, hands natural (2 hands, 5 fingers, no extras), robe colour right, no photoreal face.

## 5. Workflow / files (dispatch-only, NO paid run was made)
- `scripts/profileart/human.mjs` (copy of a3d.mjs mechanics), hooked in `make.mjs` as `TASK=human`; jobs `scripts/profileart/human-jobs.json` (generator `human-jobs-gen.mjs`); workflow `.github/workflows/profileart-lab.yml` (new `stage` input; sparse checkout now also pulls the two face-ref folders). Outputs `human-<id>.webp`, ledger `spent-human.json` (checked before every paid call, a made job is never paid twice).
- Guards: a non-dry run REFUSES unless `"approved": true` is committed in human-jobs.json AND `ANIMALS=<explicit ids>` is given; `STAGE` 1 = first pass, 2 = re-rolls (`<id>-r2`), 3 = 3D (sheet + Tripo, needs the front crop and side/back split into `scripts/profileart/human-refs/` first, free via a3d-split.mjs). Run cap = `max_yen`.
- Dry-run (local, `DRY=1`): stage 1 = 8 jobs, ¥68.8, refs all present, prompts 2.3-2.4k chars; stage 2 = ¥68.8; stage 3 = ¥113.0. A dry run in Actions: dispatch task=human, dry=1.

## 6. Cost estimate (¥155/USD; GPT image high 1024x1536 observed ¥8.43-8.48 with refs, estimated ¥8.6; the owner's ¥7.6 figure would make the numbers ~12% lower)
| item | yen |
|---|---|
| (a) first pass, 8 people, 2D only | 8 x 8.6 = **¥68.8** (¥60.8 at ¥7.6) |
| (b) + one retry round | typical 3 of 8 re-rolled = ¥25.8, worst case all 8 = ¥68.8, so (a)+(b) = **¥95 typical, ¥138 worst** |
| (c) optional 3D, 2 people | 2 x (sheet 9.5 + Tripo 47) = **¥113** (+ ¥47 per Tripo re-roll) |
| Proposed caps | stage 1 run cap ¥75; total cap `totalCapYen` 150 for 2D (a+b); raise to 275 only if 3D is approved |

## 7. Needed from the owner
1. OK to spend (a) ¥69 now, and the retry budget (b) up to ¥69, total cap ¥150.
2. Confirm the people list (or swap, e.g. add q7 vitiligo / q10 braids / q2 Nordic) and sunglasses ON for all.
3. After seeing the 2D: whether to go on to looks overlays (free) and / or 3D for p1 + p6 (¥113, total cap to ¥275).
To run once approved: commit `"approved": true`, dispatch `profileart-lab.yml` task=human, stage=1, animals=p1,p2,p6,p7,p8,q1,q4,q5, max_yen=75.

## 8. Results (2026-12-27, owner-approved stage 1, 2D only)
Runs: 52053555060 (6 made, q4 + q5 skipped by the ¥75 run cap) and 52053901947 (q4, q5). **Actual cost ¥11.77-11.90 per image (not the estimated ¥8.6): 8 images = ¥94.91 of the ¥150 total cap** (ledger `design/concepts/moon/profile-art/spent-human.json`). No retry round was needed (¥55 left; a re-roll costs about ¥11.9).
Sheets: `design/concepts/moon/human-exp/human-contact-2col.jpg` (iPhone portrait, 2 columns, all 8), `human-vs-animals.jpg` (cat, dog, sheep, wolf over p1, p6, q4, q5). Images: `design/concepts/moon/profile-art/human-<id>.webp`.
| id | verdict |
|---|---|
| p1 | good: long black hair + bangs framing the face, pink robe; small flower pin next to the clasp (minor) |
| p2 | good: dark skin + tight curls, green robe |
| p6 | good, but the mouth is the animal-style omega "w" under the beard (should be a plain smile line); beard + grey hair kept |
| p7 | good: white hair, age feel; the round glasses became the sunglasses as planned |
| p8 | good: teal undercut + nose stud; mouth is the omega "w" (same minor flaw) |
| q1 | good: very dark skin + big afro, coral robe |
| q4 | good: green hijab kept, lilac robe, hood folded behind |
| q5 | good: navy turban + long beard kept, sky robe |
All 8: felt look and 3.8 heads match the animals, gold round sunglasses, pearl clasp + tassels, lattice trim, big white boots with colour cuffs, 2 hands, no nose / brows / text / glow. Identity reads through hair / skin / beard / head covering.
Recommendation: the look works, continue with free look overlays (soft / normal / bold) on the human bases; fix the omega mouth on p6 and p8 (one ¥11.9 re-roll each, or a free paint-over) first. 3D (p1 + p6, ¥113 + total cap raise to 275) is optional and only after the owner likes the overlays; p1 is the safer first test.

## 9. Omega-mouth version (owner request: keep the animals' ω mouth)
Stage 4 jobs `p1-om, p2-om, p7-om, q4-om` (same prompt, mouth = small ω of two soft arcs; `human-jobs-gen.mjs` OMEGA variant). Run 52055254592: ¥47.8 (4 x ¥11.94-11.95); **ledger ¥142.70 of ¥150** (¥7.3 left, not enough for another image). Images `design/concepts/moon/profile-art/human-<id>-om.webp`; sheet `design/concepts/moon/human-exp/human-omega-contact-2col.jpg` (smile vs ω per person, last row p6 | p8 already ω).
| id | verdict |
|---|---|
| p1 | ω clear and cute; look, hair, pink robe, flower pin unchanged; identity kept |
| p2 | ω clear and cute; unchanged otherwise |
| p7 | ω clear; identity kept, a bit more cheek wrinkles around the mouth and a slightly creamier background (minor) |
| q4 | ω clear and cute; hijab and lilac robe unchanged |
Recommendation: the ω version suits the family best (matches the animals, reads cuter, nothing else drifted); use ω for all humans. p6/p8 already have it; q1/q5 would need ¥23.9 more (over the cap) or a free paint-over.
