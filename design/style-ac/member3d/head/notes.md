# Per-member 3D head fitted into a shared body (experiment, 2026-12-16)

Verdict: the 3D head wins over the 2D decal. Images: `turntable-3members-0-45-90-180.jpg` (p1/p5/p7 at 0/45/90/180), `talking-states-p1.jpg`, `raw-tripo-heads.jpg`, `body-views-hood-down.jpg`.

## What works
- Head from 4 painted hood-down head views (`scripts/model3d/compose_head.py`, white bg, same scale) -> Tripo 3.1 (faceLimit 20k, 19.4-20k tris, 2048 tex). Hair, ears, glasses, profile all correct from 0/45/90/180; much better than a decal at the sides. Tripo front is +x, so fit with yaw -90.
- Fit in `apps/web/public/lab/member3d-head/viewer.html` + `fit.js` (standalone; capture driver `scripts/model3d/headfit/cap.mjs`): body head triangles removed by ellipsoid + colour test, head mesh cut at the chin (white garment triangles dropped), put on the collar. Look: unlit colour map, shader params (posterise, brush, paper grain, per-instance tint, rim shadow, distance-faded ink hull) exist in `fit.js` but were NOT compared yet.
- Talking: the existing painted state atlas (`rig/member-43d/faces/<id>-front-states.webp`) is projected onto the head along its forward axis (follows the mesh, fades past ~50 deg). Registration is automatic: ortho render of the head (`reg.mjs`) + template match of mouth patch (NCC 0.92-0.97) + Hough circles for the irises (`reg.py`), data in `states.json`. Mouth visemes (a/o/i/e/smile/surprise) look right at 0 and 30 deg. Blink = shader skin lid over the registered eyes + lash line (looks OK; the painted blink patches do NOT fit Tripo's eyes, do not use them). p5 has no eye states.
- Shared body: Seedream Flash hood-down blank-head views (3 images, 9 yen) -> Tripo body (47 yen) -> 8k tris (`body-8k.glb`, 118 KB). Hood folded behind the neck, head cut off cleanly; works first try.

## What failed / open
- Neck seam: garment remnants and a ragged edge at the neck cut for p5/p7 (a small white/grey fringe) and a chin flat cut if the plane is too high. Needs a per-member cut height and a neck stub. A connected-component filter for floating specks (p5 grey specks) wrongly deleted face pieces: disabled (`window.__dropFrag`).
- Ears are baked into the head (painted heads include ears); separate ear meshes need earless head views (about 11 yen each).
- No skinning/motion set, no effects comparison, no Hunyuan rapid fit (p5-rapid.glb: 49.7k tris, sharp front, muddy back, shoulders included) done.
- The body is a hoodie; the new decision is a robe: reuse the method, not this body.

## Cost (yen)
Heads: Tripo about 47 each x3 = 141, Hunyuan 3.1 rapid p5 about 35 (all estimates from the pipeline doc; the run log was not committed). Painted heads about 11/member (earlier). Body: 9 + 47. Total spent here about 232. Per member: 47 (head) + 11 (painted) = 58; 300 members = 17,400. Head LOD: decimate to 2-4k with `optimize.mjs --tris 3000`; unique mesh per member = one draw call each: use only for the nearest 6-12, others ball/billboard.

## Rerun
1. `python3 scripts/model3d/compose_head.py <id> <ears> <dir>`; add jobs to `design/style-ac/member3d/head/jobs.json`; push (workflow member3d-head-lab) -> `out/lite/*.glb`.
2. `python3 scripts/model3d/head_states_base.py`; render ortho with `headfit/reg.mjs`, then `headfit/reg.py <id> ortho.png '<json from reg.mjs>'`.
3. `node scripts/model3d/headfit/cap.mjs cfg.json out.jpg` (cfg: setup{body,byaw,cut,id,head,hyaw,faceH,hy,states}, views[{yaw,fy,fh,state,blink}]); paths in the scripts are /tmp/claude-0/wt-m3head.
