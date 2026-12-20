# Moon assets (Tripo v3.1 through Runware)

- Pictures: ../models/round1 (GPT Image 2.5, quality high, owner's references in ../refs). Hero picture only went into Tripo (one image each).
- `sofa-raw.glb` / `cloudring-raw.glb`: raw Tripo output (19.6k / 11.8k tris, textured). `tripo-log.json`: cost.
- Processed (scripts/moonassets/process.mjs): apps/web/public/lab/moon/sofa.glb (8k tris, 3.0 long) and cloudring.glb (3k tris, 4.4 wide). 1 unit = 1 avatar height.

## Sofa B (reference ref_sofa2)
- Pictures: ../models/round1b (sofab_hero / sofab_back / sofab_top, GPT Image 2.5 high, ¥31.5). One Tripo v3.1 call with sofab_hero only: `sofa_b-raw.glb` (19.9k tris, $0.30 = ¥46.5; `sofa_b-response.json` holds the Runware task id and result urls).
- Processed: `process.mjs ... --tris 8000 --len 3 --yaw180` -> apps/web/public/lab/moon/sofa_b.glb (draped-blanket front faces +z like sofa A).
