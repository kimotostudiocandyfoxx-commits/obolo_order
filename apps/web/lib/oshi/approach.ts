/**
 * The dash to an oshi tree before going in (client R123): the player flies fast to stand right in front of the tree (eased, 0.5-0.8 s,
 * the meadow camera follows the player), then the enter wipe plays. Pure path math (`approachPath`, tested) + a tiny rAF driver.
 */
export type Spot = { x: number; z: number };
/** where to stop: on the line from the tree toward the player, `gap` from the trunk; and how long the dash takes */
export function approachPath(from: Spot, tree: Spot, gap = 3.6): { to: Spot; ms: number; face: number } {
  let dx = from.x - tree.x, dz = from.z - tree.z;
  let d = Math.hypot(dx, dz);
  if (d < 1e-3) (dx = 0), (dz = 1), (d = 1);
  const to = { x: tree.x + (dx / d) * gap, z: tree.z + (dz / d) * gap };
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  return { to, ms: Math.round(Math.min(800, Math.max(500, 380 + dist * 14))), face: Math.atan2(tree.x - to.x, -(tree.z - to.z)) };
}
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** drive a meadow state there (it keeps its own loop: we only write the position each frame); `done` when standing in front */
export function dashToTree(st: { x: number; z: number; vx: number; vz: number; face: number; dash?: unknown }, tree: Spot, done: () => void, reduce = false) {
  const from = { x: st.x, z: st.z };
  const p = approachPath(from, tree);
  if (reduce) return void (Object.assign(st, { x: p.to.x, z: p.to.z, vx: 0, vz: 0, face: p.face }), done());
  const t0 = performance.now();
  st.dash = null;
  const step = () => {
    const t = Math.min(1, (performance.now() - t0) / p.ms);
    const e = easeInOut(t);
    st.x = from.x + (p.to.x - from.x) * e;
    st.z = from.z + (p.to.z - from.z) * e;
    st.vx = st.vz = 0;
    st.face = p.face;
    if (t < 1) requestAnimationFrame(step);
    else done();
  };
  requestAnimationFrame(step);
}
