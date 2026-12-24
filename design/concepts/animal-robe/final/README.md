# Final robed animals (8 profile animals + white fox keeper)

Profile animals (packages/core-types ANIMAL ids): dog, cat, bear, rabbit, sheep, wolf, panda, tiger. 9th = white fox (guide/keeper, not a profile animal).

## Direction (owner choice): fox variant A + C
A balanced chibi (~3 heads, smaller head, bigger roomy robe, small paws together in front, slight head tilt) + C simple sticker (reduced detail, one band of cream trim, flat gouache, thin-to-medium wobbly warm brown brush outline around the whole figure, no white halo). Same robe construction + blue gem clasp with two tassels + thin gold round sunglasses on all. Hood DOWN, cream background, 1024x1536.

Files: `dog|cat|bear|rabbit|panda|tiger|fox.webp` = new A+C. `wolf.webp`, `sheep.webp` = the OLD images (owner liked them; NOT regenerated, budget). `contact-sheet-3x3.webp`, `contact-sheet-old-vs-new.webp` (rows: old / B2 mochi / A+C; wolf+sheep have no A+C). `b2-mochi/` = the first, superseded run (B2 mochi + D charm) for all 9, kept for reference (it is cute and has waving paws; owner switched direction after it was paid).

| id | robe | identity reference | style reference |
|---|---|---|---|
| cat, rabbit, bear, fox | lavender, sakura, tamago, coral | `scripts/profileart/refs/animal-<id>.jpg` | `ref-foxAC.jpg` (fox A left, fox C right) |
| dog, panda, tiger | wakaba, coral, fuji | none (text description only) | `ref-foxAC.jpg` |
| wolf, sheep | sky, mint | old image kept | - |

## How
- `scripts/profileart/make.mjs`: task `finalac` (A+C; per-animal description + signature feature in the `A` object), task `final` (B2 mochi, superseded). Dispatch-only `profileart-lab.yml`, `animals=` input selects a subset. Model `openai:gpt-image@2.5-sunburst`, high, 1024x1536.
- Prompt skeleton: "Draw ONE full-body FINAL character: <animal + signature features>. FIRST reference = identity (keep it exactly) ... the reference with two foxes: combine the LEFT one's balanced chibi proportions (smaller head, bigger roomy robe, paws together, slight tilt) with the RIGHT one's simple sticker finish (one band of trim, flat colour, wobbly brown outline around the whole figure, NO white halo) ... round sunglasses thin gold rim, robe colour X, hood down, blue gem clasp two tassels ... tail must not crowd the frame ... plain flat cream background, NO glow, no text." Full text in make.mjs / dry-run `prompt-finalac-<id>.txt` logic.
- Signature features: dog floppy ears + curled tail; cat pointed ears, whisker dots, striped tail; bear round ears, round belly, tiny tail; rabbit long ears with top margin, pink insides, cotton tail; panda black ears + eye patches around sunglasses; tiger orange stripes, round ears, striped tail; fox smaller nine-tail with orange tips, blue swirls.

## Cost (provider cost fields, ¥155/USD)
- B2 mochi run (9 images, superseded, already complete when the direction changed): ¥92.06 (`b2-mochi/spent-final.json`)
- A+C stage 1 fox, cat, rabbit, bear: ¥38.86 (`stage1-log/spent-stage1.json`)
- A+C stage 2 dog, panda, tiger: ¥23.33 (`stage1-log/spent-stage2.json`)
- **Total ¥154.25 of the ¥160 cap.** No re-roll possible within the cap.
