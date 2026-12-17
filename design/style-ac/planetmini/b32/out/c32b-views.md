# c32b-views

### Mars (UFO Saucer)
* **Consistency:** 8/10
* **Problems:**
  * **Leg arrangement / symmetry:** Front, side, and back views all show the exact same symmetrical 3-nub silhouette (left, center, right). For a true 3-legged tripod rotated 90° and 180°, the leg projections must change; here, it is drawn identically from every angle.
  * **Perspective:** Angled slightly downward (3/4 elevation) rather than pure orthographic, causing the top rim opening to vary slightly in depth.

---

### Neptune (Open Clam)
* **Consistency:** 4/10
* **Problems:**
  * **Major back-view orientation error:** `neptune-back` shows the *inside* of the top shell and the pearl fully visible, even though the bottom shell correctly shows its back. From behind, the outer back of the top shell should occlude both the pearl and the shell interior.
  * **Left view occlusion:** In `neptune-left`, only the far half/hinge is clear; the pearl floats without a clearly defined seating groove relative to the front view.

---

### Jupiter (Winged Bun)
* **Consistency:** 6/10
* **Problems:**
  * **Missing near-side elements (side view):** Facing left in `jupiter-left`, the near wing (creature’s left wing) and near antenna are completely omitted, showing only the far-side wing/antenna behind the body.
  * **Wing attachment / depth conflict:** In both front and back views, the wings sit *behind* the main body outline. In a true back view, the wings should overlap or attach to the front/surface facing the camera.

---

### Uranus (Balloon / Jellyfish)
* **Consistency:** 8.5/10
* **Problems:**
  * **Tentacle rotation mismatch:** The back view tentacle silhouettes match the front view almost directly (middle tentacle still curves to the left), rather than mirroring as expected under a 180° rotation.
  * **Side profile asymmetry:** In `uranus-left`, the bell cap bulges backward noticeably more than suggested by the round front/back silhouettes.

usage: {"completion_tokens":487,"completion_tokens_details":{"reasoning_tokens":1401},"extra_properties":{"google":{"traffic_type":"ON_DEMAND"}},"prompt_tokens":13222,"total_tokens":15110}
