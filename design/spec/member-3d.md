# Member 3D figure (hood up, 4.3 heads) - 2026-12-16

> **OUTDATED in part (2026-12-19), see `design/spec/user-head-pipeline.md`:** the face decal / painted mouth-and-eye states on the 3D figure (owner: 3D heads keep one fixed expression; talking and expressions use the 2D 4.3-head art). The hood-up 4.3-head 3D body is not the member body (the robe body of `planet-mini-3d.md` is).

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

## Movement (2026-12-16): own skinned rig (path B)
- Tripo auto-rig + preset animations (idle, walk, run...) is Tripo's own API (rig-check free, rig about $0.25, retarget about $0.10 per clip); it is not in our Runware job set and needs a Tripo API key (tsk_...) which we do not have. Not tried. If a key is provided: upload the final shared body GLB to Tripo, rig once, compare how the robe/hood weights behave against path B.
- Path B: `scripts/model3d/decode_glb.mjs` -> `skin_weights.py` (capsule distance + 6 smoothing passes over the welded mesh, 4 influences) -> `build_rig.mjs` (14 bones: root, hips, spine, chest, neck, head, 2x upper arm, forearm/hand, thigh, foot; node `head_socket` under the head bone; clips idle, walk, run, wave, cheer; 30 fps). Output `apps/web/public/lab/member3d/member-rig.glb` (10,397 verts, 16k tris, 473 KB, one skinned mesh, one draw call).
- The head, hood and ears follow the head bone; a per-member head mesh attaches to `head_socket`. A headless body works unchanged (re-run the three scripts on it; joint positions are in `skin_weights.py`).
- Lab: clip picker (`?clip=idle|walk|run|wave|cheer`, `view=walk` for the follow camera). Frames: `design/style-ac/member3d/rig-*.jpg`.
- Seen from behind the legs are hidden by the robe: the walk reads through foot lift, hem swing, hip roll and bob. Cheer arms are limited to a V (about 120 deg) because the wide sleeves stretch when straight up.
