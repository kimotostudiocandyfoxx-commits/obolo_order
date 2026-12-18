# c68-rank

### Evaluation & Comparison

| Concept | Cute (0–10) | Readability (0–10) | Low-Poly (≤300△) | Variety (0–10) | Uncanny-Free (0–10) | Total (/50) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **1. Cloud Puff** | 9 | 8 | 9 | 8 | 9 | **43** |
| **2. Butterfly** | 8 | 9 | 8 | 9 | 7 | **41** |
| **3. Origami Crane** | 8 | 8 | 10 | 8 | 6 | **40** |
| **4. Dandelion** | 7 | 6 | 8 | 6 | 5 | **32** |

---

### Ranking & Verdict

1. **Rank 1: Cloud Puff** (Winner) — Natural, soft "vehicle" framing that eliminates any "floating severed head" effect. Extremely readable front/back silhouettes and trivial to model within 300 triangles.
2. **Rank 2: Butterfly** — Striking, colorful silhouettes with immense pattern variety, though the tiny body face can visually compete with the player's face.
3. **Rank 3: Origami Crane** — Best natural fit for low-poly planar geometry, but the high neck/tail creates messy overlap and occludes faces in 3/4 and side angles.
4. **Rank 4: Dandelion** — The thin vertical stem creates an awkward visual split (hair vs. parachute), reads poorly at small scale, and risks looking like a growth sprouting out of the scalp.

**Recommendation:** Proceed with **Cloud Puff**. It provides the cleanest visual resting place for the detailed character head, fits low-poly constraints with ease, and avoids all uncanny/severed-head pitfalls from every camera angle.

---

### One Actionable Fix for Each

* **Cloud Puff:** Slightly increase the size and flap amplitude of the tiny side wings so its flight mechanic is immediately legible from a top-down crowd camera.
* **Butterfly:** Remove the smiling face on the lower sphere/abdomen; two stacked smiling faces (player face + caterpillar face) read as bizarre at tiny scales.
* **Origami Crane:** Lower the forward neck angle by 15–20° to prevent the crane's head from obstructing the character's chin and mouth in front-facing and 3/4 angles.
* **Dandelion:** Replace the thin stem with a harness, cap, or soft tuft base that cradles the head rather than appearing to sprout directly out of the character's crown.

usage: {"completion_tokens":597,"completion_tokens_details":{"reasoning_tokens":167},"extra_properties":{"google":{"traffic_type":"ON_DEMAND"}},"prompt_tokens":8854,"total_tokens":9618}
