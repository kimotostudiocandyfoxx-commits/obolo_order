# Uranus town v2 (tiny planet) — /lab/uranus-town

Open: `/lab/uranus-town` (`?lens=0..1` curve strength, shared trip parameter in `apps/web/lib/trip3d/lens.ts`; `?debug=1` fps/calls/tris; `?q=lo`; `?robe=teal`).
Budget seen at 390x780: 75-127 draw calls, 44-60k triangles, 6-12 shops drawn. Swiftshader here, so fps is not measurable; check on a phone with ?debug=1.

Rounds (frames in r1..r10):
1. r1/r2: flow works (hold-walk, shop, shelf, 3D showcase). Defects: paving continued past the plaza so an invisible wall stopped you; shops floated off the land; fountain head-on stood still; info text covered the exit button.
2. r6: land mask with a curb (the walkable shape is the planet's edge), street widened, shops on the land, info only with ?debug=1.
3. r7/r8: lens 0.15 / 0.8 compared; at 0.8 the bunting hung across the walker, now it shrinks away near you. r9: showcase per goods kind and shop exit; r10: fountain slide.

## v3 (2026-12-16): endless planet, no walls
Request: no invisible walls, no straight-street feel; the tiny planet wraps for ever.
- World = chunks. `apps/web/lib/trip3d/chunks.ts` (shared, generic: hash2, rng, cellsAround, CellCache) + `components/lab/uranusTown/townWorld.ts` (the town's layout). 16-unit cells, each a plaza (fountain + 4 shops), a lane (2+2 shops, bunting), a garden or an open green, all from hash(i, j): same every visit, nothing stored. Cell (0,0) is the home plaza. Other planets: write their own `build(i, j)` and reuse chunks.ts + the lens bend (bend.ts / lens.ts) unchanged. The Jupiter worker's `lib/trip3d/world` did not exist on the branch when this was done; if it lands, move chunks.ts into it.
- Constant cost: 12 pooled shop slots (re-dressed with the nearest shops), 4 fountains, 3 instanced decor meshes (lamps, planters, bunting, rebuilt every 5 units), clouds/balloons wrap round the walker, the ground plane follows the walker in whole tiles. 134 calls, 25k triangles at 390x780.
- Collision only with what is visible (a shop's body, a fountain basin); a blocked step slides along the face, head-on turns to the nearer side. No curb, no land edge. `townWorld.test.ts`: 120 random walks never stick, every door is reachable.
- Way back: 「広場へもどる」 with an arrow and distance appears when 24+ units from the plaza (ink wipe, camera cut). The home fountain is 1.35x as a landmark.
- Showcase is now the shared goods viewer (`components/goods3d`). Tap-to-door walk swings the camera to look the way you go and at the door to face the shop; decor near the camera shrinks away; far paving blends to a blurred average (no smear at high lens) and has a patchwork tone so it does not repeat; landscape pulls the camera back and uses fov 42; shop pictures and lamp/planter resized (7.3 MB -> about 5 MB), the 2D rig loads after the town is up.
- Defects by round: r1 camera inside a shop wall, walking into shop bodies; r2 empty start view, huge planter/lamp at the lens; r3 slits between shops trapped the walker (lane spacing widened, test added); r4 walker ran up the lens on a tap-walk (camera swing); r5 landscape crowded (wider camera). Remaining: swiftshader cannot judge fps (check ?debug=1 on a phone), shop shells are still code boxes (waiting for apps/web/public/models3d/<planet>/manifest.json, none on the branch yet), walker back view is a flat robe cone.
- Modeller's buildings: `public/models3d/uranus/shop-A/B/C.glb` (manifest.json) now join the painted fronts as shop kinds 6-8 (about a third of shops), unlit with their own texture, collision box from their bounds, door assumed centre of the +z face (to be checked against the models' real front; balloons-A/B/C are not used yet, the home lab's balloon is still the sky balloon). Lamp posts and shop props are not delivered yet.
