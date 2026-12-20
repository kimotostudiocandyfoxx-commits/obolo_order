# Moon-form Bati: 4 candidates (2026-12-20)

Owner: very small, palm-sized, cute; roughly oval; the face exactly as the Bati that travels with the player on every planet. ("顔は核" read as "the face is the same as the regular Bati face"; the old spiky Bati is NOT used.)

- Reference given to the model: `design/style-ac/planetmini/r18/out/bati-base-rose.webp` (the current planet Bati: pink mochi slime, two-lobed tuft, dot eyes with catch-light, cat-like omega mouth, rosy cheeks).
- Model: `openai:gpt-image@2.5-sunburst` via Runware, quality high, 1024x1024, reference image as input (it worked; Seedream fallback was not needed).
- Script / workflow: `scripts/mooncon/bati.mjs`, `.github/workflows/moon-bati-lab.yml` (dispatch only, key from the GitHub secret).
- Cost: 4 x about 9.24 yen = **36.97 yen** (cap 50).

Common prompt: front three-quarter hero of the Moon form of Bati, same character and face as the reference, very small palm-sized roughly oval body, a small soft crescent-moon cushion beside it for scale, no person, plain flat light cream background, flat hand-painted watercolour/gouache, no glow, no text, no emoji.

| file | variant |
|---|---|
| moonbati1.webp | plain oval body |
| moonbati2.webp | oval with a tiny crescent-moon ornament on the tuft |
| moonbati3.webp | oval with a subtle moon-craters pattern |
| moonbati4.webp | oval curled up in the curve of a small crescent |

`sheet.webp` is the contact sheet (1 2 / 3 4). Full prompts: `scripts/mooncon/bati.mjs` (BASE + variant text).
