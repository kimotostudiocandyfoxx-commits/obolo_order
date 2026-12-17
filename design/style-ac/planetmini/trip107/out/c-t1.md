# c-t1

### Evaluation Matrix (0–10)

| Criterion | 1. 3D Brush Crowns | 2. Painted Cards | 3. Petal Sprites (A) | 4. Dabs & Branches (B) | 5. Wash Hybrid (C) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Beauty** | 6.0 | **9.5** | 6.5 | 6.0 | 4.5 |
| **Painterly Premium Feel** | 5.5 | **9.5** | 6.0 | 5.5 | 4.0 |
| **Match Sky & Ground** | 6.5 | **9.0** | 6.0 | 5.5 | 4.5 |
| **Tree Structure & Branching** | 7.0 | **9.0** | 4.5 | 4.5 | 3.5 |
| **Close-Up Hold (t1-near)** | 4.0 | **9.0** | 3.5 | 3.5 | 3.0 |
| **Total (out of 50)** | **29.0** | **46.0** | **26.5** | **25.0** | **19.5** |
| **Rank** | **#2** | **#1** | **#3** | **#4** | **#5** |

---

### Top-2 Variants: Concrete Defects & Fixes

#### Rank 1: Variant 2 (Painted Illustration Trees / 2.5D Cards)
1. **Flat Billboard Planarity during Camera Orbit:** When the camera pitches or orbits during flight, cards risk looking like paper cutouts.  
   *Fix:* Implement multi-plane parallax (cross/star arrangement or 2.5D layered shells) with camera-facing normal blending to retain lighting volume.
2. **Hard-Edged Alpha Sorting / Cutout Artifacts:** Near branches cut abruptly across sky gradients.  
   *Fix:* Use soft alpha-to-coverage (dithered MSAA transparency) with painted edge-feathering on the texture atlas.
3. **Character Contact Shadow Detachment:** Fairy characters hover over branches without convincing ground contact in `t1-near`.  
   *Fix:* Add baked localized ambient occlusion (AO) decals and painted foot-contact shadows on perching surfaces.
4. **Scale Inconsistency across Distances:** The transition between far (golden oak in `t1-far`) and near (pink jacaranda in `t1-near`) breaks visual continuity.  
   *Fix:* Unify color palette and foliage typology so LOD transitions keep trunk silhouette and leaf-mass hue consistent.
5. **Static Canvas Look:** High-res hand-painted cards feel frozen compared to animated avatar wings.  
   *Fix:* Add subtle vertex-shader wind sway with vertex-color masking (stiff trunk, swaying outer canopy fronds).
6. **Depth Sorting Clutter with Flying NPCs:** Overlapping NPCs collide visually with background branches due to identical value/contrast.  
   *Fix:* Apply slight depth-fog / atmospheric wash between character flight depth and tree card planes.

---

#### Rank 2: Variant 1 (Current 3D Brush-Stroke Crowns)
1. **Stepped "Shelf / Rock Strata" Look Up Close (`t1-near`):** Horizontal leaf-plane clusters resemble stepped wooden planks or shale rock rather than foliage.  
   *Fix:* Curve and bend card geometry along natural branch droop curves; avoid pure horizontal stepping.
2. **Disconnected Floating Brush Dabs:** Strokes appear suspended in air with no clear connection to the trunk/limbs.  
   *Fix:* Anchor cluster origins strictly to modeled secondary and tertiary branch splines.
3. **Harsh Specular and Lighting Discordance:** 3D normals create artificial faceted shading that contradicts the flat painterly skybox.  
   *Fix:* Transfer spherical smooth normals (Tree Normal editing) to give the entire foliage mass a soft, pillowy light response.
4. **Severe Edge Repetition:** Identical rectangular brush-stamp silhouettes repeat noticeably across the crown silhouette.  
   *Fix:* Introduce 3–4 randomized alpha-cutout variations with uneven, painterly silhouettes.
5. **Washed-out Muddy Values at Distance (`t1-far`):** High-frequency brush clutter blends into an undifferentiated greenish mush.  
   *Fix:* Bake high-contrast painterly shadow/highlight clumps into vertex color / albedo at far LODs.
6. **Harsh Visual Seam with Character Sprites:** Hand-drawn character sprites clash with rigid 3D polygon foliage intersections.  
   *Fix:* Add screen-space depth-fade soft intersections between avatars and foliage geometry.

---

### Final Decision: Which Direction to Commit To?

**Commit decisively to Variant 2 (Painted Illustration Trees).**

* **Why:** Variant 2 is the only option that matches the game’s core asset tier—the planetary skybox, illustrated terrain, and anime-storybook butterfly avatars. 
* **Variants 3, 4, and 5 fail** because particulate dabs lose foliage volume at distance (looking like confetti noise) and collapse into shapeless gray/white soapy suds up close (`t1-near`). 
* **Variant 1 fails** up close due to planar geometric slicing. 
* **Execution Path:** Use **Variant 2’s 2.5D layered illustration cards** combined with subtle vertex-wind shaders, soft normal smoothing, and parallax depth planes. This achieves a bespoke Studio Ghibli aesthetic while maintaining lightweight mobile performance.

usage: {"completion_tokens":1251,"completion_tokens_details":{"reasoning_tokens":1078},"extra_properties":{"google":{"traffic_type":"ON_DEMAND"}},"prompt_tokens":3537,"total_tokens":5866}
