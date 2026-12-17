# c-w1t

### Evaluation Scores (0–10 Scale)

*Note: Scores are calibrated toward the center of the scale (median baseline).*

| Metric | Before | After |
| :--- | :---: | :---: |
| **Fidelity to Target W1 Look** | 3.5 | 5.8 |
| **Absence of Blown-out Colours** | 3.2 | 6.4 |
| **Smooth Rounded Outline** | 4.0 | 5.3 |
| **Fit with Painted Sky & Ground** | 3.8 | 6.1 |
| **Cuteness / Premium Feel** | 3.5 | 5.6 |

---

### 6 Key Remaining Defects in AFTER and Fixes

1. **Floating / Double Outlines on Canopy**
   * *Defect:* Outlines appear disjointed, offset, and double-rendered along the foliage edges.
   * *Fix:* Re-tune edge-detection depth and normal thresholds; clamp outline passes to single silhouette passes.

2. **Lack of Visible Gouache Bristle Marks**
   * *Defect:* Foliage surfaces remain smooth, flat digital gradients rather than opaque, physical paint dabbed on paper.
   * *Fix:* Blend layered brushstroke normal maps and an opacity-mottled macro texture into the albedo.

3. **Flat, Low-Detail Trunk and Door**
   * *Defect:* Bark is rendered as a muddy beige wash without the target's rich, warm brown grain and hollow depth.
   * *Fix:* Paint vertical fibrous bark strokes and carve out dark, warm umber crevices around the door frame.

4. **Weak Volumetric 3-Tone Separation**
   * *Defect:* Leaf masses blend together into a single flat shape, lacking clear highlights and shadow clusters.
   * *Fix:* Define distinct light, mid, and core-shadow values per foliage ball to sculpt volume.

5. **Muddy, Muted Olive Tones**
   * *Defect:* Desaturation corrected the blown-out yellow but swung too gray, losing the target's golden warmth.
   * *Fix:* Warm up mid-tone greens with yellow-ochre undertones and tint shadows with warm mossy shades.

6. **Harsh Geometric Foliage Silhouette**
   * *Defect:* Clustered canopy shapes still reveal underlying low-poly faceted edges beneath the soft stroke.
   * *Fix:* Use rounded vertex normal smoothing and apply a leafy alpha-tested silhouette card overlay.

usage: {"completion_tokens":549,"completion_tokens_details":{"reasoning_tokens":732},"extra_properties":{"google":{"traffic_type":"ON_DEMAND"}},"prompt_tokens":3512,"total_tokens":4793}
