/**
 * The dash to an oshi tree before going in (client R123): the player flies fast to stand right in front of the tree (eased, 0.5-0.8 s,
 * the meadow camera follows the player), then the enter wipe plays. Pure path math (`approachPath`, tested) + a tiny rAF driver.
 */
export type Spot = { x: number; z: number };
/** where to stop: on the line from the tree toward the player, `gap` from the trunk; and how long the dash takes */
export function approachPath(from: Spot, tree: Spot, gap = 3.6, front?: Spot): { to: Spot; ms: number; face: number; via: Spot | null } {
  let dx = front ? front.x : from.x - tree.x, dz = front ? front.z : from.z - tree.z;
  let d = Math.hypot(dx, dz);
  if (d < 1e-3) (dx = 0), (dz = 1), (d = 1);
  const to = { x: tree.x + (dx / d) * gap, z: tree.z + (dz / d) * gap };
  // the door side (owner 12/19): coming from behind the tree, curve round its side instead of flying through the trunk
  let via: Spot | null = null;
  const ax = from.x - tree.x, az = from.z - tree.z, al = Math.hypot(ax, az) || 1;
  if (front && (ax * dx + az * dz) / (al * d) < 0.2) {
    const px = -dz / d, pz = dx / d, side = ax * px + az * pz >= 0 ? 1 : -1;
    via = { x: tree.x + px * side * gap * 1.5 + (dx / d) * gap * 0.4, z: tree.z + pz * side * gap * 1.5 + (dz / d) * gap * 0.4 };
  }
  const dist = Math.hypot(to.x - from.x, to.z - from.z) * (via ? 1.3 : 1);
  return { to, via, ms: Math.round(Math.min(via ? 950 : 800, Math.max(500, 380 + dist * 14))), face: Math.atan2(tree.x - to.x, -(tree.z - to.z)) };
}
/** a point on the dash at eased time e (straight, or a quadratic curve through `via`'s side) */
export function dashPoint(from: Spot, p: { to: Spot; via: Spot | null }, e: number): Spot {
  if (!p.via) return { x: from.x + (p.to.x - from.x) * e, z: from.z + (p.to.z - from.z) * e };
  const u = 1 - e;
  return { x: u * u * from.x + 2 * u * e * p.via.x + e * e * p.to.x, z: u * u * from.z + 2 * u * e * p.via.z + e * e * p.to.z };
}
/** the oshi trees' doors face the fixed camera (south, +z): the dash ends standing in front of the door */
export const DOOR_FRONT: Spot = { x: 0, z: 1 };
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** drive a meadow state there (it keeps its own loop: we only write the position each frame); `done` when standing in front */
export function dashToTree(st: { x: number; z: number; vx: number; vz: number; face: number; dash?: unknown }, tree: Spot, done: () => void, reduce = false, front?: Spot) {
  const from = { x: st.x, z: st.z };
  const p = approachPath(from, tree, 3.6, front);
  if (reduce) return void (Object.assign(st, { x: p.to.x, z: p.to.z, vx: 0, vz: 0, face: p.face }), done());
  const t0 = performance.now();
  st.dash = null;
  const step = () => {
    const t = Math.min(1, (performance.now() - t0) / p.ms);
    const e = easeInOut(t);
    const q = dashPoint(from, p, e);
    st.x = q.x;
    st.z = q.z;
    st.vx = st.vz = 0;
    st.face = p.face;
    if (t < 1) requestAnimationFrame(step);
    else done();
  };
  requestAnimationFrame(step);
}
