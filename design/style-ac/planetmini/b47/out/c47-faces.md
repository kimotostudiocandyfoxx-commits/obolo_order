# c47-faces

### Evaluation & Ratings

| Dimension | Score (0-10) | Summary |
| :--- | :---: | :--- |
| **1. Single Face / Ghosting** | **6/10** | Only one primary face is visible, though minor texture smudges on the body surface resemble faint artifacts. |
| **2. Eye Crispness** | **5/10** | Eyes soften and distort as the viewing angle increases due to surface curvature and UV stretching. |
| **3. Target Accuracy** | **5/10** | Overall proportions deviate moderately; eyes are slightly undersized, and Neptune's facial plane is tilted too far upward. |

---

### Key Fixes

- **Pluto Face Placement & Texturing:** Clean up diffuse surface smudges on the outer rim. Enlarge the eyes slightly, make the blush softer and rounder, and lower the mouth curvature to match the reference.
- **Neptune Projection:** Re-orient Neptune's face decal forward rather than upward on the top slope to avoid extreme perspective flattening at lower angles.
- **Angle Crispness:** Increase texture resolution or use screen-space/decal mapping to prevent texture blurring and elliptical stretching at oblique angles (30°–60°).

usage: {"completion_tokens":269,"completion_tokens_details":{"reasoning_tokens":534},"extra_properties":{"google":{"traffic_type":"ON_DEMAND"}},"prompt_tokens":3427,"total_tokens":4230}
