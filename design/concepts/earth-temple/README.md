# Temple on Earth (地球の神殿) concept art (2026-12-24)
Four iPhone-portrait background directions for the secret society's hideout / operator place (invite friends, mana gems, mana history, help and rules).
Made by `.github/workflows/profileart-lab.yml` (dispatch only, task `temple`, code in `scripts/profileart/make.mjs`), Runware model `openai:gpt-image@2.5-sunburst`, quality high, 1024x1536 (2:3). No workflow change. Originals and the run log also sit in `design/concepts/moon/profile-art/` (temple1-4.webp, spent-temple.json, log.md).

- temple1.webp: moonlit round stone shrine on a green hill, huge Moon above (Earth seen from below).
- temple2.webp: underground library-hall, floating paper lanterns, round window onto the planets, round rug.
- temple3.webp: rooftop tea-house observatory, telescope, paper charms, low tea table.
- temple4.webp: cave temple, pool reflecting planets, flat stone platform.
- sheet-earth-temple.webp: row 1 = the four pictures; row 2 = 9:19.5 phone mock (centre crop 709x1536) with title, altar spot and three plain button rectangles (ともだちを よぶ / マナ / しつもん・きまり, drawn locally with PIL, labels in ASCII on the sheet).

## Shared prompt (prefix, then one scene line)
STYLE: "Painted in the OBOLO storybook look: soft watercolour and gouache, flat colour shapes with dry-brush edges, thin warm brown ink outlines, gentle paper grain, soft cream and indigo palette, calm and gentle but not childish."
BASE: "A portrait-format background painting for a phone app screen, a calm scene with NO characters. The lower third of the picture is a quiet, simple, open and uncluttered area (floor, grass or water in soft flat colour) where buttons will be placed later. In the middle of the picture there is a clear, empty, flat spot for a small central altar-desk, left free. The mood is a secret society hideout: warm, cosy, gentle, a little mysterious, NOT scary, NOT religious (no crosses, no real religious symbols, no torii, no statues of people), young and soft."
Scenes: see `scripts/profileart/make.mjs` (task `temple`). HARD suffix: no glow/bloom/lens flare/blur/neon, no text, letters, people, faces, emoji, watermark.

## Cost
Dry-run estimate 48 yen (4 x 12 assumed). Real run: 4 x 6.6 = 26.43 yen (cap set 80 yen; task cap 150). Dry-run cost 0. No re-rolls.

## Notes
- Painting is slightly more detailed/realistic than the lab's flat mirror art, and the lanterns in 2 and 3 have a soft lit look (painted, not post-bloom). Moon-phase banners appear in 1, 2, 4 (nice society motif, no real religion).
- 1024x1536 centre-cropped to 9:19.5 loses the left/right ~160 px each; keep important things in the middle 70 percent.
