// SEATED SKIN for the riders (RIDER.md section 5c): a second weight set for the robe skirt, derived from the published weights at load time (no GLB change, no extra bone, the 27-bone contract is untouched).
// Why: the published skin lets the thighs pull on the skirt (hem-edge vertices beside the legs carry leg weights, the dark trouser patches under the hem ride the 4 hem bones). That is right for walking, but when the rider SITS with the thighs
// raised / straight forward the thigh drags the hem corners across the 4-bone skirt, the triangles fold over (hem flips 8-18 %) and the dark trousers show through at the lap.
// Rule (label free, works on the skinIndex / skinWeight / position attributes alone):
//   1. a vertex that carries hem weight >= legMin loses ALL its leg weight (upperLeg / lowerLeg / foot); the rest is renormalised (the skirt now only follows the pelvis and the 4 hem bones, so the pose can drape it);
//   2. a vertex that was hem-DRIVEN in the published skin (hem weight > 0.5) and hangs below the hem line (rest y < hemY - patchDy: the dark trouser patches behind / between the thighs) leans `patchHips` towards the pelvis.
// Walking / idle / chat clips keep using the published geometry: only `createRider` swaps in the seated geometry (a clone sharing every attribute but skinIndex / skinWeight).
import * as THREE from 'three';

export type SeatSkinOpts = {
  /** a vertex with at least this much hem weight lets go of its legs */ legMin: number;
  /** model-space height of the hem line (rig hips y - 0.14: every fit has hips 0.34 / hem 0.20) and how far below it a hem-driven vertex counts as a trouser patch */ hemY: number; patchDy: number;
  /** share of a trouser patch that moves to the pelvis (0 = off; 0.5 / 0.9 measured WORSE than 0: the patch then tears against the thighs) */ patchHips: number;
  /** hem CORNERS: a leg-weighted vertex that shares a triangle with a hem-driven vertex, hangs at most cornerDy below the hem line and lies farther than cornerR from its leg axis (the cloth corner beside the thigh, not the trouser tube) is skirt, not leg:
   *  it is handed to the 4 hem bones by the angle round the body axis (the weights.mjs skirt rule). axis = { x0, dx, z } of the left leg from the rig dims (the right leg mirrors); null = rule off */
  /** share of the UPPER-leg weight a skirt vertex keeps (0 = none: the skirt only follows the pelvis / hem bones; > 0: the lap panels ride up a little with the thigh so it does not vanish into a hanging skirt). lowerLeg / foot weights are always removed */ legKeep: number;
  cornerR: number; cornerDy: number; axis: { x0: number; dx: number; z: number } | null;
};
export const SEAT_SKIN: SeatSkinOpts = { legMin: 0.02, hemY: 0.2, patchDy: 0.03, patchHips: 0, legKeep: 0.15, cornerR: 0.04, cornerDy: 0.09, axis: null };
const SECTORS: [number, string][] = [[Math.PI / 4, 'hemFL'], [(3 * Math.PI) / 4, 'hemBL'], [(5 * Math.PI) / 4, 'hemBR'], [(7 * Math.PI) / 4, 'hemFR']];
const isHem = (n: string) => n.startsWith('hem'); const isLeg = (n: string) => /^(upperLeg|lowerLeg|foot)/.test(n);

/** pure: new (index, weight) arrays (same layout, 4 influences per vertex). `names[j]` is the bone name of joint index j; `hipsJoint` the joint index of the pelvis. */
export function seatedSkin(index: ArrayLike<number>, weight: ArrayLike<number>, position: ArrayLike<number>, names: string[], o: Partial<SeatSkinOpts> = {}, tris?: ArrayLike<number>): { index: Uint16Array; weight: Float32Array; changed: number } {
  const T = { ...SEAT_SKIN, ...o }; const n = weight.length / 4; const J = Uint16Array.from(index as ArrayLike<number>), W = Float32Array.from(weight as ArrayLike<number>); const hips = names.indexOf('hips'); let changed = 0;
  // hem-driven vertices of the PUBLISHED skin, and the vertices that touch one (needs the triangle list for the corner rule)
  const hemDom = new Uint8Array(n), near = new Uint8Array(n); for (let i = 0; i < n; i++) { let h = 0; for (let k = 0; k < 4; k++) if (isHem(names[J[i * 4 + k]])) h += W[i * 4 + k]; hemDom[i] = h > 0.5 ? 1 : 0; }
  if (tris && T.axis) for (let t = 0; t < tris.length; t += 3) { const a = tris[t], b = tris[t + 1], c = tris[t + 2]; if (hemDom[a] + hemDom[b] + hemDom[c] > 0) { near[a] = near[b] = near[c] = 1; } }
  const idx = (nm: string) => names.indexOf(nm); const SI = SECTORS.map(([a, nm]) => [a, idx(nm)] as [number, number]);
  for (let i = 0; i < n; i++) {
    if (T.axis && near[i] && !hemDom[i]) { // hem corner
      let leg = 0, side = 0; for (let k = 0; k < 4; k++) { const nm = names[J[i * 4 + k]]; if (W[i * 4 + k] > 0 && isLeg(nm)) { leg += W[i * 4 + k]; side = nm.endsWith('L') ? 1 : -1; } }
      const x = position[i * 3], y = position[i * 3 + 1], z = position[i * 3 + 2];
      if (leg > 0.5 && y >= T.hemY - T.cornerDy && Math.hypot((x - T.axis.x0) * side - T.axis.dx, z - T.axis.z) > T.cornerR) {
        const th = (Math.atan2(x - T.axis.x0, z) + 2 * Math.PI) % (2 * Math.PI); const hw = SI.map(([a]) => { let d = Math.abs(th - a); d = Math.min(d, 2 * Math.PI - d); return Math.max(0, 1 - d / (Math.PI / 2)); }); const hs = hw.reduce((p, q) => p + q, 0) || 1;
        const acc = new Map<number, number>(); for (let k = 0; k < 4; k++) { const w = W[i * 4 + k]; if (w <= 0) continue; if (isLeg(names[J[i * 4 + k]])) SI.forEach(([, j], q) => acc.set(j, (acc.get(j) ?? 0) + (w * hw[q]) / hs)); else acc.set(J[i * 4 + k], (acc.get(J[i * 4 + k]) ?? 0) + w); }
        const top = [...acc.entries()].sort((p, q) => q[1] - p[1]).slice(0, 4); const sum = top.reduce((p, q) => p + q[1], 0); for (let k = 0; k < 4; k++) { J[i * 4 + k] = top[k]?.[0] ?? 0; W[i * 4 + k] = top[k] ? top[k][1] / sum : 0; } changed++; continue;
      }
    }
    let hem = 0, leg = 0; for (let k = 0; k < 4; k++) { const w = W[i * 4 + k]; if (w <= 0) continue; const nm = names[J[i * 4 + k]]; if (isHem(nm)) hem += w; else if (isLeg(nm)) leg += w; }
    if (hem <= 0) continue; const patch = hem > 0.5 && position[i * 3 + 1] < T.hemY - T.patchDy;
    if (leg > 0 && hem >= T.legMin) { let rest = 0; for (let k = 0; k < 4; k++) { const nm = names[J[i * 4 + k]]; if (isLeg(nm)) { W[i * 4 + k] = nm.startsWith('upperLeg') ? W[i * 4 + k] * T.legKeep : 0; } rest += W[i * 4 + k]; } if (rest > 0) for (let k = 0; k < 4; k++) W[i * 4 + k] /= rest; changed++; }
    if (patch && T.patchHips > 0 && hips >= 0) { let slot = -1; for (let k = 0; k < 4; k++) if (J[i * 4 + k] === hips && W[i * 4 + k] > 0) slot = k; if (slot < 0) for (let k = 0; k < 4; k++) if (W[i * 4 + k] === 0) { slot = k; break; } if (slot >= 0) { for (let k = 0; k < 4; k++) W[i * 4 + k] *= 1 - T.patchHips; J[i * 4 + slot] = hips; W[i * 4 + slot] += T.patchHips; changed++; } }
  }
  return { index: J, weight: W, changed };
}

const cache = new WeakMap<THREE.BufferGeometry, Map<string, THREE.BufferGeometry>>();
/** a clone of the skinned mesh's geometry with the seated weight set (shares position / normal / uv / index with the original: +16 B per vertex), cached per source geometry. The mesh is switched to it in place. */
export function useSeatedSkin(mesh: THREE.SkinnedMesh, o: Partial<SeatSkinOpts> = {}): THREE.BufferGeometry {
  const src = (mesh.geometry.userData.seatSource as THREE.BufferGeometry | undefined) ?? mesh.geometry; const key = JSON.stringify(o); let per = cache.get(src); if (!per) cache.set(src, (per = new Map())); let g = per.get(key);
  if (!g) {
    const names = mesh.skeleton.bones.map((b) => b.name); const sk = src.attributes.skinIndex, sw = src.attributes.skinWeight, p = src.attributes.position;
    const flat = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => { const out = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c); return out; }; // normalised Uint8 weights (GLB) -> floats
    const r = seatedSkin(flat(sk), flat(sw), flat(p), names, o, src.index ? Array.from(src.index.array as ArrayLike<number>) : undefined);
    g = new THREE.BufferGeometry(); for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index); g.groups = src.groups.map((x) => ({ ...x }));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(r.index, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(r.weight, 4));
    if (src.boundingBox) g.boundingBox = src.boundingBox.clone(); if (src.boundingSphere) g.boundingSphere = src.boundingSphere.clone();
    g.userData.seatSource = src; g.userData.seated = r.changed; per.set(key, g);
  }
  mesh.geometry = g; return g;
}

/** two-sided cloth (RIDER.md 5h): a folded / flipped triangle or an opening of the robe shell shows the cloth from inside instead of being culled into a see-through hole. The animal's ShaderMaterial has no lit back side: flip the shading normal for back faces. Idempotent. */
export function makeTwoSided<T extends THREE.Material>(m: T): T {
  m.side = THREE.DoubleSide; const sm = m as unknown as THREE.ShaderMaterial;
  if (sm.isShaderMaterial && typeof sm.fragmentShader === 'string' && !sm.fragmentShader.includes('gl_FrontFacing')) { sm.fragmentShader = sm.fragmentShader.replace('normalize(vN)', 'normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0)'); sm.needsUpdate = true; }
  return m;
}
