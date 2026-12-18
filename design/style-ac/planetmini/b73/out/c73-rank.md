# c73-rank

### Evaluation & Scores (0–10)

| Criterion | v1: Spiral Room | v2: Library Wall | v3: Central Carousel |
| :--- | :---: | :---: | :---: |
| **Cute** | **8.5** (Whimsical flight, winged circles) | **8.0** (Mushroom seat, ladder, warm lamp) | **9.0** (Petal lantern, carousel toy-box charm) |
| **Premium** | **8.0** (Airy Ghibli verticality) | **7.0** (Cozy, but feels like cluttered clutter) | **9.0** (Curated gallery centerpiece, clean focus) |
| **Readable Artworks** | **6.0** (Scattered at extreme depth/angles) | **6.5** (Upper tier tilted; shelf lip occludes) | **8.5** (Hero frame is frontal, eye-level, large) |
| **Cheap 3D (<5k tris)** | **6.5** (Curved spiral walls cost tris & UV space) | **5.0** (Dozens of shelf props, books, ladder rungs) | **9.0** (Simple cylinder room + 6x instanced frame ring) |
| **Gouache Meadow Vibe**| **9.0** (Organic trunk, wild vines, window vista) | **7.5** (More indoor study than nature hollow) | **9.5** (Carved florals, paper lantern, sunny vistas) |
| **Thumb Browsing** | **5.5** (Requires awkward 3D vertical panning) | **6.5** (Requires 2D grid/pan-zoom navigation) | **10.0** (Natural 1D horizontal swipe to rotate & snap) |
| **Total Score** | **43.5 / 60** | **40.5 / 60** | **55.0 / 60** |

---

### Ranking
1. **1st Place: v3 (Central Carousel)** — Absolute fit for mobile UX and budget constraints.
2. **2nd Place: v1 (Spiral Room)** — Gorgeous artistic concept, but painful camera navigation on mobile.
3. **3rd Place: v2 (Library Wall)** — Too asset-heavy for <5k tris and lacks unique exhibition staging.

---

### Winner: Picture v3 (Carousel Ring)
**Why:** It solves both technical and UX bottlenecks simultaneously: a single radial swipe rotates the artwork into a perfectly framed "hero" slot, while instancing one frame mesh 6 times around a shared pivot keeps draw calls and vertex counts well within the low-end mobile threshold.

---

### 3 Fixes for v3

1. **Reposition the Player Avatar:** The character on the flying cloud currently sits directly in front of the active center artwork and occludes the title card (`星のうみ`). Drop the avatar to a lower-left ground idle or pull the camera slightly above the character’s shoulder.
2. **Loosen Crop / Adopt Soft Rounded-Rect Frames:** The heavy oval crop cuts off the edges of landscape art (e.g., the rice terraces). Shift to a squircle / rounded-rectangle canvas mat inside the winged frame to support both portrait and landscape uploads without awkward cropping.
3. **Depth Fog & Focus Hierarchy:** To prevent visual noise from the rear frames crossing behind the pillar, scale the front-most active frame up by ~15% and apply a slight soft depth-of-field/tint fade to the back three inactive frames.

usage: {"completion_tokens":782,"completion_tokens_details":{"reasoning_tokens":1474},"extra_properties":{"google":{"traffic_type":"ON_DEMAND"}},"prompt_tokens":3385,"total_tokens":5641}
