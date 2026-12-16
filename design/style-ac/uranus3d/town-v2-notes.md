# Uranus town v2 (tiny planet) — /lab/uranus-town

Open: `/lab/uranus-town` (`?lens=0..1` curve strength, shared trip parameter in `apps/web/lib/trip3d/lens.ts`; `?debug=1` fps/calls/tris; `?q=lo`; `?robe=teal`).
Budget seen at 390x780: 75-127 draw calls, 44-60k triangles, 6-12 shops drawn. Swiftshader here, so fps is not measurable; check on a phone with ?debug=1.

Rounds (frames in r1..r10):
1. r1/r2: flow works (hold-walk, shop, shelf, 3D showcase). Defects: paving continued past the plaza so an invisible wall stopped you; shops floated off the land; fountain head-on stood still; info text covered the exit button.
2. r6: land mask with a curb (the walkable shape is the planet's edge), street widened, shops on the land, info only with ?debug=1.
3. r7/r8: lens 0.15 / 0.8 compared; at 0.8 the bunting hung across the walker, now it shrinks away near you. r9: showcase per goods kind and shop exit; r10: fountain slide.
