# My Moon plaza: 6 concept images (world feel)

Made 2026-12-20 by workflow `.github/workflows/mooncon-lab.yml` (dispatch only) running `scripts/mooncon/make.mjs`.
Model: Gemini Nano Banana (`google:4@1`) through Runware only, text-to-image, 1344x768, no reference pictures. Key = GitHub secret `RUNWARE_API_KEY` (never printed).

**Actual cost: 6 x about 6.04 yen = 36.3 yen** (Runware `cost` x 155 yen/USD; cap was 40 yen; one try each, no re-rolls).

Files: `a1 a2` (A: lunar dome plaza), `b1 b2` (B: quiet night plaza, Earth far away), `c1 c2` (C: hills and trees in moon colours), `sheet.webp` (contact sheet, a1 a2 b1 / b2 c1 c2 order is a1 a2 b1 on top, b2 c1 c2 below), `log.md`, `spent.json`.

## Prompts
Every picture = scene text + shared blocks, all in `scripts/mooncon/make.mjs` (SHOTS, CENTRE, PEOPLE, JA, STYLE). Shared style block:

'Painted in the OBOLO storybook look: soft watercolour and gouache, flat colour shapes with dry-brush edges, thin warm brown ink outlines, gentle paper grain, calm and cosy. ' +
  'Hard rules: NO glow, NO bloom, NO lens flare, NO soft blurry light, NO neon. Light is only crisp flat semi-transparent colour bands with dry-brush edges plus a few tiny flat white brush-dab sparkles. ' +
  'No text anywhere except the one speech bubble line if asked, no UI, no buttons, no watermark, no emoji, no real people, no ranking.'

Scene lines: A = white-grey regolith, craters, dome-like open structure; B = night plaza with the Earth as a flat painted disc, no glow; C = gentle hills and round trees recoloured in moon colours (the Jupiter meadow feel). 'a1,b1,c1' carry the bubble 「今日の絵見た？」, 'a2,b2,c2' carry 「こんばんは」.

## Notes
The speech-bubble Japanese is not reliably rendered by the model (garbled kanji): treat the bubbles as placeholders and draw real text in the app, not in the image.
