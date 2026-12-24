# Profile art concepts (2026-12-22)
Made by `.github/workflows/profileart-lab.yml` (dispatch only) running `scripts/profileart/make.mjs`. Runware only.
- mirror1-5.webp: round mirror candidates (GPT image high 1024 + RemBG cut, transparent). sheet-mirror.webp = contact sheet (1-3 top row, 4-5 bottom). Spend 42.61 yen.
- dir-<style>-<animal>.webp: animal style directions on FLUX.2 klein 4B (plush / felt / storybook x cat / sheep / tiger). sheet-directions.webp (rows: plush, felt, storybook). Spend 1.53 yen.

## Round 2
- cloud1-5.webp + sheet-mirror2.webp: cloud-puff mirrors in lavender / blue / pink / mint / peach (spend 42.8 yen). cloud3 and cloud4 have a see-through glass area (cut removed it) and cloud3/cloud5 have leftover blotches inside the glass; cloud1 and cloud2 are clean.
- dir2-<superdeform|sticker|pastelbaby>-<cat|sheep|tiger>.webp + sheet-directions2.webp: generic mascot directions (1.53 yen).
- bati-<morph|fur|hood>-<cat|sheep|tiger>.webp + sheet-bati.webp: new pink Bati as animal, FLUX.2 klein 4B with bati-original.webp as reference image (1.53 yen). Reference tile first.

## Round 3: eight animal-ear mirrors
- mirror-ears-<dog|cat|bear|rabbit|sheep|wolf|panda|tiger>.webp (1024 px, transparent) + sheet-mirror-ears.webp (order: dog cat bear rabbit / sheep wolf panda tiger). Preview of the idea: earsprev-*.webp / sheet-earsprev.webp (klein, 0.98 yen).
- Glass circle is identical in all 8 (cloud1's own glass is pasted in, opaque): centre x=512, y=620, radius 225 px (use 223 for a safe inner mask).
- Made from cloud1.webp as reference with the glass painted flat magenta, then cut, normalised and the glass replaced. Spend: 8 x about 9.8 yen + re-roll of wolf and panda = 98.08 yen.

## Round 4: fawn deer mirror (2026-12-24)
- mirror-ears-deer.webp: the fawn deer replaces the panda in the 8 ear mirrors (large leaf-shaped honey-tan ears with pink insides, same glass circle). Made by the ears task, ANIMALS=deer, 9.88 yen. Shipped as apps/web/public/lab/profile/mirror-ears/deer.webp; panda.webp was removed.
