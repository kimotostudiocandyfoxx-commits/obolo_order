// Pure helpers of the summon-pad shell post pipeline (summon-shell-process.mjs): split the lid from the bowl, find the hinge, measure the modelled open angle, rim colour weights.
// Coordinates (after the yaw): y up, the hinge at the BACK (-z), the bowl's front toward +z. Plain arrays only, so apps/web/lib/moon3d/summonShellMath.test.ts can test them.

/** centroid of triangle t of (positions, indices) */
export function centroid(pos, idx, t) {
  const c = [0, 0, 0];
  for (let k = 0; k < 3; k++) { const i = idx[t * 3 + k]; for (let a = 0; a < 3; a++) c[a] += pos[i * 3 + a] / 3; }
  return c;
}
/** the height of the bowl's rim: the highest centroid among the triangles in the FRONT part (z above `frontZ`), where only the bowl stands (the lid stands at the hinge side) */
export function frontRimY(pos, idx, frontZ) {
  let m = -Infinity;
  for (let t = 0; t < idx.length / 3; t++) { const c = centroid(pos, idx, t); if (c[2] > frontZ && c[1] > m) m = c[1]; }
  return m;
}
/** 1 = lid, 0 = bowl, per triangle: the lid is everything whose centroid is above the rim (plus a hair) */
export function classifyLid(pos, idx, rimY, eps = 0.004) {
  const out = new Uint8Array(idx.length / 3);
  for (let t = 0; t < out.length; t++) out[t] = centroid(pos, idx, t)[1] > rimY + eps ? 1 : 0;
  return out;
}
/** a self-contained copy of the chosen triangles: { pos, nor, uv, col, idx } with vertices remapped; attrs are flat arrays with the given component counts */
export function subset(attrs, idx, keepTri, want) {
  const map = new Map(), out = { idx: [] }; for (const k of Object.keys(attrs)) out[k] = [];
  for (let t = 0; t < idx.length / 3; t++) {
    if (keepTri[t] !== want) continue;
    for (let k = 0; k < 3; k++) {
      const i = idx[t * 3 + k];
      let j = map.get(i);
      if (j === undefined) { j = map.size; map.set(i, j); for (const [name, { arr, n }] of Object.entries(attrs)) for (let a = 0; a < n; a++) out[name].push(arr[i * n + a]); }
      out.idx.push(j);
    }
  }
  return out;
}
/** the hinge line of the lid: the mean (y, z) of its lowest 5 % of vertices (the open lid's edge that meets the bowl) */
export function hingeOf(lidPos) {
  const n = lidPos.length / 3, ys = [];
  for (let i = 0; i < n; i++) ys.push([lidPos[i * 3 + 1], lidPos[i * 3 + 2]]);
  ys.sort((a, b) => a[0] - b[0]);
  const k = Math.max(3, Math.floor(n * 0.05));
  let y = 0, z = 0; for (let i = 0; i < k; i++) { y += ys[i][0]; z += ys[i][1]; }
  return { y: y / k, z: z / k };
}
/** the modelled open angle (rad) of the lid, from +z (flat over the bowl, shut = 0 when measured to the lid's own flat direction is not available: here the angle of the vector hinge -> farthest lid vertex, from the front direction +z): 90 deg = standing, more = leaning back */
export function lidAngle(lidPos, hinge) {
  let best = -1, by = 0, bz = 0;
  for (let i = 0; i < lidPos.length / 3; i++) { const dy = lidPos[i * 3 + 1] - hinge.y, dz = lidPos[i * 3 + 2] - hinge.z, d = dy * dy + dz * dz; if (d > best) { best = d; by = dy; bz = dz; } }
  return Math.atan2(by, bz);
}
/** rim colour weight 0..1: 1 on the bowl's lip ring (near the rim height and near the outside), 0 elsewhere (a smooth falloff) */
export function rimWeight(y, radial, rimY, rMax, band = 0.05) {
  const dy = Math.abs(y - rimY) / band, dr = Math.max(0, (rMax * 0.8 - radial) / (rMax * 0.25));
  const w = Math.max(0, 1 - dy) * Math.max(0, 1 - dr);
  return w * w * (3 - 2 * w);
}
/** the colour multiplier of a vertex: white blended to the warm rose rim colour by the weight */
export function rimColour(w, rim = [0.76, 0.5, 0.54]) { return [1 + (rim[0] - 1) * w, 1 + (rim[1] - 1) * w, 1 + (rim[2] - 1) * w]; }
/** the scale that puts the bowl's width (x extent below the rim) at `width` */
export function widthScale(pos, rimY, width) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < pos.length / 3; i++) if (pos[i * 3 + 1] <= rimY) { lo = Math.min(lo, pos[i * 3]); hi = Math.max(hi, pos[i * 3]); }
  return width / (hi - lo);
}
/** the number of open boundary edges of a triangle list (edges used by exactly one triangle; positions welded by rounding) */
export function boundaryEdges(pos, idx) {
  const key = (i) => `${Math.round(pos[i * 3] * 5000)},${Math.round(pos[i * 3 + 1] * 5000)},${Math.round(pos[i * 3 + 2] * 5000)}`;
  const cnt = new Map();
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = key(idx[t + k]), b = key(idx[t + (k + 1) % 3]); if (a === b) continue; const e = a < b ? `${a}|${b}` : `${b}|${a}`; cnt.set(e, (cnt.get(e) ?? 0) + 1); }
  let n = 0; for (const c of cnt.values()) if (c === 1) n++;
  return n;
}
/** the number of edges whose two ends lie on different sides of the horizontal plane y = cut (welded by rounding): the length of the seam a cut there would leave */
export function crossingEdges(pos, idx, cut) {
  const key = (i) => `${Math.round(pos[i * 3] * 5000)},${Math.round(pos[i * 3 + 1] * 5000)},${Math.round(pos[i * 3 + 2] * 5000)}`;
  const seen = new Set(); let n = 0;
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) {
    const i = idx[t + k], j = idx[t + (k + 1) % 3]; const a = key(i), b = key(j); const e = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (seen.has(e)) continue; seen.add(e);
    if ((pos[i * 3 + 1] > cut) !== (pos[j * 3 + 1] > cut)) n++;
  }
  return n;
}
/** the cut height in [lo, hi] (steps samples) that leaves the shortest seam; ties go to the lower one */
export function bestCutY(pos, idx, lo, hi, steps = 40) {
  let best = lo, bn = Infinity;
  for (let s = 0; s <= steps; s++) { const y = lo + ((hi - lo) * s) / steps, n = crossingEdges(pos, idx, y); if (n < bn) { bn = n; best = y; } }
  return { y: best, seam: bn };
}
/** like classifyLid but by vertices: a triangle is lid when at least two of its three corners are above the cut */
export function classifyLidByVertices(pos, idx, cutY) {
  const out = new Uint8Array(idx.length / 3);
  for (let t = 0; t < out.length; t++) { let up = 0; for (let k = 0; k < 3; k++) if (pos[idx[t * 3 + k] * 3 + 1] > cutY) up++; out[t] = up >= 2 ? 1 : 0; }
  return out;
}
/** the triangles of an { pos, idx } part whose longest edge is longer than maxEdge or that are slivers (area / longest edge^2 below minShape): returns the kept index list */
export function dropSlivers(pos, idx, maxEdge, minShape = 0.06) {
  const out = [];
  for (let t = 0; t < idx.length; t += 3) {
    const p = [0, 1, 2].map((k) => [pos[idx[t + k] * 3], pos[idx[t + k] * 3 + 1], pos[idx[t + k] * 3 + 2]]);
    const e = [[1, 0], [2, 1], [0, 2]].map(([a, b]) => Math.hypot(p[a][0] - p[b][0], p[a][1] - p[b][1], p[a][2] - p[b][2]));
    const L = Math.max(...e);
    const u = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], v = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
    const area = 0.5 * Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
    if (L > maxEdge || area / (L * L) < minShape) continue;
    out.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  return out;
}
