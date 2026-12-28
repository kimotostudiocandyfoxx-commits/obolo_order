# Start flow (first person -> fitting room -> overhead -> rocket): pictures, video, numbers

Made by `apps/web/e2e/templestart.spec.ts` against `/lab/templestart` (design: `design/spec/moon-core/TEMPLE-START.md`). Software GL (swiftshader): frame rates are not device numbers, draw / triangle counts are.
iPhone portrait 390x844 @3x first (`p390-*`, resized to 780 px wide here), then 360x780 @2x (`p360-*`), 430x932 @3x (`p430-*`), 820x1180 @2x (`p820-*`).

- `contact-390-1-gate-to-fitting.webp`, `contact-390-2-fitting-to-launch.webp`: the whole flow on one phone-width sheet each.
- `contact-sizes-360-430-820.webp`: gate, reception, hall booth, fitting room, overhead at the other sizes.
- `p390-full-flow.webm`: the video of the full flow at 390 (gate, MONBAN, hall, fitting room, exit rise, rocket, launch; the test jumps with `teleportRig` where noted in the spec).
- `numbers-p390.json`: renderer.info per scene (draws, triangles, textures).
- `fallback-2d.webp`: the existing 2D profile flow (`?flow=2d`).

| Scene | Draws | Triangles | Textures |
|---|---|---|---|
| gate FP (+ MONBAN) | 29 | 84,184 | 24 |
| hall FP (+ booth) | 34 | 55,751 | 18 |
| fitting room (alone) | 11 | 31,646 | 27 |
| overhead (+ animal, MONBAN, booth) | 38 | 80,041 | 36 |

Budget: <= 45 draws (met), <= 80k triangles (gate 84k and overhead 80.04k are over: MONBAN ~10k and the avatar ~15k are in them), textures <= 1024 (met).
Reproduce: `E2E_BASE=http://localhost:3881 PW_CHROMIUM=<chrome> pnpm exec playwright test e2e/templestart.spec.ts --workers=1` (a dev server on that port).
Concept images for the fitting room (not these pictures): `design/concepts/moon/profile-art/gate-fr*.webp`, contact sheet `fitting-concepts-contact.webp`.
