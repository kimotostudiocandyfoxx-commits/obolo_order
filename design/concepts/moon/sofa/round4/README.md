# Upright crescent chair (round 4)

Workflow `mooncon-lab.yml` round=6 (max_yen 30), run 50597302918. Gemini Nano Banana v1 (`google:4@1`) via Runware, 1024x1024, seed 20261220. The 3/4 view `s4_34` was generated first from words only; the other three used it (our own generated image) as the single reference. No earlier sofa image and no owner photo used. Key only from the GitHub secret. Output only in this folder.

**Actual cost: 4 x 6.04 = 24.2 yen** (cap 30).

Files: `s4side.webp`, `s4front.webp`, `s4_34.webp`, `s4back.webp`, `sheet.webp` (order: side, front, 3/4, back), `log.md`, `spent.json`.

## Prompt (script CHAIR / CHAIR_RULES / SHOTS6)
"<view>. An UPRIGHT giant crescent moon standing on its edge like a deep armchair or cradle swing: a thick, chunky, smooth rounded crescent body in cream-white pastel, the crescent standing vertically with its opening facing to the right, the two soft rounded tips pointing up and down-forward. Inside the curve at the bottom is a flat soft seat cushion in a slightly darker cream, so a person could sit in the curve leaning back against the inner wall of the crescent. A low rounded base plinth at the bottom. Hand-painted watercolour and flat look with a thin warm brown ink outline. NO face on the moon. Isolated on a plain flat light cream-white background so it can be cut out, only a soft flat grey ground shadow under it. ONLY the chair: no table, no people, no characters, no scene, no text, no glow, no bloom."
Views: front 3/4 from the open side (no ref); true side profile; front looking into the opening; back 3/4 (these three prefixed with "Draw EXACTLY the same chair as in the reference picture").

## Notes
All four are clearly the same chair (shape, cream colour, seat cushion, plinth). BUT the reference pulled every view to the same camera: they are all almost the same 3/4 view from the open side, so the "side", "front" and "back" views are NOT true distinct angles (the back looks like the front). Fix idea: generate side/front/back without the reference but with the finished description of this chair, or add stronger wording and 2-3 attempts each.
