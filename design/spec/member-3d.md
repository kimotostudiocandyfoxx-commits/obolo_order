# Member 3D figure (hood up, 4.3 heads) - 2026-12-16

Lab: `/lab/member3d` (`apps/web/components/lab/member3d`). Models: `apps/web/public/lab/member3d/member-hero.glb` (16,000 tris, 437 KB, 2048 WebP) and `member-lod5k.glb` (5,000 tris, 177 KB, 1024 WebP). Frames: `design/style-ac/member3d/frame{1,2,3}-*.jpg`.

## Recipe that worked
1. `scripts/model3d/compose_member.py`: four single views (front, left = mirrored side, back, right = side) cut from the painted hood-up turnaround (`rig/m43/art/up-turn3.jpg` + `turn3.alpha.png`), face = blank skin oval (`design/style-ac/member3d/views`, 3/4 view kept as a reference).
2. Tripo 3.1 multi-view (`member-B-tripo` in `model3d/jobs.json`, 4 images, faceLimit 20000): about 47 yen.
3. Keep **Tripo's own texture** (method B), not the painted re-bake (method C): the re-bake ghosted the front (tassels, brooch beads) onto the back and the thin cloak, and blurred hands and boots (painted views are only about 400 px wide). `bake.py --nobake` for the canonical pose, `yaw.mjs` 180 to face +z, `optimize.mjs`/`finalize.mjs` for 16k/5k, WebP, meshopt.
4. Runtime: unlit colour map (painted look). Recolour = HSV tint mask from the texture (red wool only; brooch, trim, boots, skin stay). Skin tone = second mask. Ears = 5 separate extruded meshes on hood sockets found by a ray at the hood top. Face = decal plane on the head pivot, per-view painted face windows `rig/member-43d/faces/<id>-{front,q3,side}.webp`.

## Face (honest)
- 0 deg: good, reads as a painted face in the hood opening, also close up (the window is 204 px, a little soft at full zoom).
- 45 deg: good with the plane turned to the camera (slightly flat, cheek edge a little hard); if the plane stays on the front it floats off the head.
- 90 deg: nothing to show; the hood wall hides the face (blank skin edge only). Same for the old method. 180 deg: no face needed.
- Best for a talking figure: keep the chat camera within about 40 deg, a camera-facing decal plane on the head pivot (per-view window, mirrored by side) over the blank oval, mouth/eyes as atlas states on the plane (the rig already has them). A head texture on the mesh would need a UV face region and per-member bake and cannot do mouth movement cheaply.

## Known defects
- The long thin trim strip at the open robe front reads as a spike from the side (it is in the art too).
- Hands are simple (5-finger detail is lost at 16k); boots slightly rounded.
- Hair strands next to the face come from the painted head; per-member hair is not in the mesh (hood hides most of it).
- Not skinned: walk is a body bob/sway only (no leg motion).
