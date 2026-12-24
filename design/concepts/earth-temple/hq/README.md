# Temple on Earth: HQ concept (crystal dome, hall, rocket, Monban)

Re-make of the owner's old dark gold-black HQ design in the current gentle world style
(soft storybook gouache, pastel, daytime, vast meadow). Concept art only, not wired into the app.
1024x1536 source, key elements in the middle 70 % width (9:19.5 phones crop the sides), open lower third.

| file | what | reference used (LAYOUT only) |
|---|---|---|
| exterior.webp | crystal-dome HQ alone in a great meadow, rocket + soft ring at the back of the dome, stone path to the gate | owner aerial view (dome in a ring of spires, rocket with halo at the back, lit path to gate) |
| gate.webp | arrival at the arch gate with ringed-planet emblem, friendly towers, path in the grass, clear sky for a title | frame of the "本部に到着しました" video (title text painted out of the reference before sending) |
| hall.webp | interior hall from the entrance, glass ceiling, halo-ring emblem on the far wall, rocket on a low platform at the far end, matte pale floor | owner golden-hall image (halo emblem, columns, steps) |
| monban.webp | cute round hooded gatekeeper, lavender/cream cloak, one eye emblem, no face, in the hall, open space below for a dialogue box | owner MONBAN image (UI/text cropped out) |
| sheet-hq.webp | contact sheet + 9:19.5 phone mock (title, altar spot, 3 buttons, dialogue box drawn locally) | - |

Reference images (downscaled copies) live in `scripts/profileart/ref-hq/`, passed as `inputs.referenceImages`
to GPT image; the prompt says to use them for composition only and repaint colours/mood completely.

## How it was made
Lab workflow `profileart-lab.yml` (dispatch only), task `hq` in `scripts/profileart/make.mjs`
(`HQ_IDS` env can re-roll a subset). Model `openai:gpt-image@2.5-sunburst`, quality high, 1024x1536, one try per image.
Raw outputs are also at `design/concepts/moon/profile-art/hq-*.webp` (the workflow only saves there).

Prompt = STYLE (storybook gouache, pastel palette) + BASE (reference is layout only; bright daytime, cream/lavender/mint/pink/pale sky blue/pale gold;
no glow/bloom/flare/neon/mirror glare/crowds/text; key elements in middle 70 %; open quiet lower third) + per-image scene text
(see the `hq` task in make.mjs for the exact strings) + HARD negatives.

## Cost
Dry-run estimate 4 x ¥7.5 = ¥30. Actual run: ¥7.66 + ¥7.43 + ¥7.62 + ¥7.65 = **¥30.35**. No re-rolls (0 of the allowed 2 rounds used).
