# c-w1w4

| Dimension | Current (Baseline) | W1 (Storybook Gouache) | W4 (Thick Oil + Shodo) |
| :--- | :---: | :---: | :---: |
| **Premium Feel** | 5 | 5 | 6 |
| **Cuteness / Storybook Charm** | 6 | 6 | 5 |
| **Unity (World Cohesion)** | 6 | 5 | 4 |
| **Distinctiveness** | 4 | 5 | 6 |
| **Feasibility on Mobile** | 6 | 6 | 4 |

### Recommendation
**Commit to W1 (Storybook Gouache).** It preserves the readable, soft silhouette crucial for a cute flying title while offering a distinct picture-book aesthetic that runs cleanly on mobile screens without the visual noise of heavy impasto.

---

### W1: Top 5 Defects & Fixes

1. **Overexposed Canopy Highlights**
   * *Defect:* Mid and far shots exhibit blown-out yellow foliage that loses form.
   * *Fix:* Lower ambient intensity and clamp the top highlight tone value.
2. **Foreground-to-Skybox Disconnect**
   * *Defect:* The flat gouache shading separates sharply from the detailed space skybox.
   * *Fix:* Apply a uniform paper grain overlay across all render passes, including the background.
3. **Distant Outline Aliasing**
   * *Defect:* Fine brown silhouettes become fragmented and jittery at distance.
   * *Fix:* Fade outline opacity based on camera distance (depth-based falloff).
4. **Harsh Tone Quantization**
   * *Defect:* Stepping across the tree trunk looks like low-bit banding rather than painted gouache.
   * *Fix:* Soften tone-ramp thresholds with slight dither or smoothstep transitions.
5. **Character Integration**
   * *Defect:* The smooth character looks composited over the flat-shaded tree.
   * *Fix:* Add subtle warm ambient bounce lighting from the foliage onto the character.

---

### W4: Top 5 Defects & Fixes

1. **High-Frequency Visual Clutter**
   * *Defect:* Thick impasto normals create distracting speckle noise on small screens.
   * *Fix:* Attenuate normal map strength and high-frequency relief on mobile LODs.
2. **Incoherent Shodo Edge Lines**
   * *Defect:* Dark ink lines float erratically around interior foliage geometry.
   * *Fix:* Restrict ink outlines to silhouette boundaries and depth discontinuities only.
3. **Scale Invariance Artifacts**
   * *Defect:* Dry-brush edge widths remain uniform, dominating the distant shots.
   * *Fix:* Scale stroke width inversely with distance to prevent silhouette overcrowding.
4. **Tone Heaviness Fighting Cuteness**
   * *Defect:* Saturated dark strokes detract from the gentle storybook mood.
   * *Fix:* Shift ink line color from harsh dark charcoal to deep sepia or navy.
5. **Ground Texture Readability**
   * *Defect:* Heavy relief maps on the stone path compete with flight path navigation.
   * *Fix:* Flatten normal intensity on walkable and navigable surfaces.

usage: {"completion_tokens":710,"completion_tokens_details":{"reasoning_tokens":761},"extra_properties":{"google":{"traffic_type":"ON_DEMAND"}},"prompt_tokens":3525,"total_tokens":4996}
