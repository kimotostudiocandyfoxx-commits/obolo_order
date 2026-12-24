# MONBAN P2: true orthographic SIDE view, round 2

## What was wrong with the previous sides
- `monban-P2-side.webp` (original): a real profile but only 71% of the front width and a bit slim.
- `monban-P2-side-thick.webp` (thick attempts): depth ~101% of the front width = a fat, bloated, unnatural body; the figure was also turned slightly toward the camera (hood opening wide with the eye emblem showing, the front banner panel drawn broad instead of as an edge-on strip, sleeve pushed to the front). Owner feedback: too thick, unnatural; thickness must not be forced.
- Owner brief changed mid-task: aim for a small increase over the slim original, ~55-70% of the front width, look natural first.

## Candidates (model `openai:gpt-image@2.5-sunburst`, high; workflow `profileart-lab.yml`, task `monban-side2` in `scripts/profileart/make.mjs`; refs = P2 front + P2 back [+ guide for S4])
| file | strategy | depth vs front width | look |
|---|---|---|---|
| monban-P2-side2-S1.webp | prompt only, faces LEFT | 73% | natural, clean profile. Prompt asked 78% (first run, before the brief changed) |
| monban-P2-side2-S2.webp | prompt only, faces RIGHT | 79% | natural, a touch fuller; prompt asked 78% |
| monban-P2-side2-S3.webp (+ `-S3-crop.webp`) | ONE 3-view sheet (front, side, back, 1536x1024), side cropped | 66% | natural; same hand, same line weight as its own front/back; hem/hood proportion matches P2 front (w/h 0.559 vs 0.567) |
| monban-P2-side2-S4.webp | prompt + silhouette guide (`silhouette-guide-62pct.webp`, PIL, depth 62%) | 63% | slimmer, narrower hem, hood sits high, slightly elongated: less charming |

`contact-sheet.webp`: front, back, S1-S4 at the same height, labelled, plus silhouette overlays (blue front, orange side). Width ratios are measured on cropped silhouettes normalised to the same height. The overlay IoU (0.21-0.25 for all) is low by nature (front vs side silhouettes differ in the hood/sleeve shapes) and the cream robe is close to the background colour so masks have holes: use it only as a relative hint; the width ratio and the eye are the judge.

All four: eye emblem not visible (only a small gold mark inside the hood opening, S1/S3/S4), one sleeve + paw in profile, front banner a thin strip with tassel, pendant at the chest edge, bell skirt. Heights match the front (same scale after normalising).

## Prompt (shared, see `make.mjs` task `monban-side2`)
Identity block + P2 proportion + "BODY VOLUME: depth about 62 percent of the front width, modest natural, NOT bloated; soft bell/cocoon, flat orthographic, no three-quarter turn" + "exact orthographic SIDE PROFILE, camera exactly 90 degrees to the right of the front, faces LEFT (S2: RIGHT); hood = deep cowl, dark crescent behind the cream rim, eye NOT visible; ONE sleeve with paw in the middle; front panel as thin edge-on strip with tassel; pendant barely visible" + cream background/style block. S3 adds the 3-view sheet layout. S4 adds the guide-image instruction. S1/S2 were generated with 78% text in the first run (the task was then cancelled after S2 when the owner changed the brief, S3/S4 re-run with 62%).

## Cost
Run 51528954572 (78% text, cancelled after S2): S1 ¥10.80 + S2 ¥10.80 (a third image, S3, may have been in flight when cancelled; if billed it is ≤ ¥10.8, not visible in the logs). Run 51529317997 (62% text): S3 ¥8.79 + S4 ¥12.79 = ¥21.58. Dry-run 51528856697 ¥0. **Total ¥43.2 certain, ≤ ¥54 worst case (cap ¥60).** No Tripo.

## Recommendation
**S3** (66%, from the single turnaround sheet): looks natural and charming, matches the owner's revised depth, same style/scale as its own front and back, and the front in the same sheet matches P2. Runner-up **S1** (73%, facing left) if a bit more body is wanted. S2 is the same idea facing right; S4 (guide) over-slimmed the body, so the guide did not help. Use `-S3-crop.webp` as the side plane (note: it comes from the sheet render; if the 3D rebuild wants strict identical colours to P2 front/back, S1 is the better drop-in because it was drawn against the P2 images directly).
