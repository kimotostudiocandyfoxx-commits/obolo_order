# c63-rank

### Pattern Evaluations & Scores (Scale: 0–10, Compressed)

| Pattern | Cuteness | Readability (1/8 Screen) | Low-Poly Feasibility | Consistency (Head/Jupiter) | Crowd Variety | Overall Score | Brief Summary |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **p0 (Head-on-Sphere)** | 6.5 | 7.2 | 7.4 | 6.8 | 5.0 | **6.6** | High silhouette clarity and minimal poly overhead, though visually repetitive. |
| **p1 (Prone Hugger)** | 6.8 | 6.2 | 5.3 | 6.2 | 6.0 | **6.1** | Charming interaction, but dual-body silhouette clutters at small scale. |
| **p2 (Capsule in Cape)** | 6.4 | 6.1 | 5.2 | 6.0 | 5.8 | **5.9** | Clean nested silhouette; moderate geometry cost for body and cape. |
| **p3 (Poncho Cone)** | 6.2 | 5.8 | 5.4 | 5.7 | 5.5 | **5.7** | Soft shapes read comfortably, though cloth adds subtle poly overhead. |
| **p4 (Peg Doll Mochi)** | 6.0 | 5.6 | 5.2 | 5.6 | 5.6 | **5.6** | Distinct seated pose; limb separation risks clutter at distance. |
| **p6 (Teardrop Star)** | 6.1 | 5.4 | 5.1 | 5.4 | 4.8 | **5.4** | Good low-center silhouette, but wider footprint reduces crowd packing. |
| **p5 (Egg Harness)** | 5.2 | 5.0 | 4.5 | 5.2 | 5.2 | **5.0** | Harness straps and segmentation create noisy silhouettes at 1/8 height. |

---

### Overall Ranking

1. **Pattern 0**
2. **p1**
3. **p2**
4. **p3**
5. **p4**
6. **p6**
7. **p5**

**Recommendation:** **Choose Pattern 0.** It strictly satisfies the tight poly budget (single sphere + flat planes) and preserves face readability at small crowd scales better than multi-part rider mounts.

---

### Pattern 0 Risks

* **Flat Wing Profiles:** Double-sided alpha card wings turn razor-thin or invisible when viewed edge-on, requiring billboard rotation or slight geometry curvature.
* **Neck-to-Ball Junction:** Direct intersection between the detailed chibi head and the abstract sphere can appear severed or floating without a soft collar or shadow rim.
* **Identity Erasure:** Omitting torsos and outfits strips out member body customization, placing all individuality on hair and skin tone.
* **Player-Mount Disparity:** If the main player reclines atop a large creature, friends reduced to flying heads on small baubles create an inconsistent world hierarchy.

usage: {"completion_tokens":716,"completion_tokens_details":{"reasoning_tokens":818},"extra_properties":{"google":{"traffic_type":"ON_DEMAND"}},"prompt_tokens":4666,"total_tokens":6200}
