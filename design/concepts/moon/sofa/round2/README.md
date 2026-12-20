# Crescent sofa redo (no "banana"), image reference = sofa/sofa3.webp

Workflow `mooncon-lab.yml` round=4 (max_yen 30), run 50596650312; Gemini Nano Banana v1 (`google:4@1`) via Runware, 1024x1024, seed 20261220, reference passed as `inputs.referenceImages` (a data URI of `sofa/sofa3.webp` only; the owner's picture is not used). Key only from the GitHub secret.

**Actual cost: 3 x 6.04 = 18.1 yen** (cap 30). sofa3 (round 3, ¥6.04) is kept as view 4.

Files: `s2front.webp`, `s2side.webp`, `s2back.webp`, `sofa3.webp` (top-down, copy), `sheet.webp` (order: front, side, back, sofa3), `log.md`, `spent.json`.

## Prompt (script SOFA4 / SHOTS4)
"Draw EXACTLY the same sofa as in the reference picture (identical shape, proportions, colours, cushion and feet): a thick, soft, rounded crescent-moon-shaped upholstered hammock sofa with a seat cushion and a low curved back, cream and pale-gold pastel, small rounded feet, hand-painted watercolour and flat look with thin warm brown ink outline. Show it from a different camera: <front three-quarter view | pure side view | back three-quarter view>. Isolated on a plain flat light cream-white background so it can be cut out, only a soft flat grey ground shadow under it. ONLY the sofa: no table, no people, no characters, no box, no scene, no text, no glow, no bloom."

## Notes
Same sofa in all 4 (same cream colour, cushion, feet, outline). But s2front and s2side came out as near copies of sofa3 (same top-down-ish 3/4 camera), so only s2back is a truly new angle (and it matches). A true front/side needs a second pass with stronger camera wording. Mishap: the first run wrote to design/concepts/moon/ (workflow had no round-4 branch); files were moved here and the round-1 sheet/log/spent restored.
