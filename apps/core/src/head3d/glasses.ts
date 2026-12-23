/**
 * FINDING THE BAKED SUNGLASSES in the head mesh (stage 3B round 4, clean-glasses trial). Tripo bakes the painted glasses into the head (a thin shell + dark lens texels), sometimes
 * distorted (octagon lenses, crooked rim). The two dark lens blobs are found in the MESH itself (dark texels on the front shell, round, mirrored, level), so the position needs no picture
 * mapping and is exact for long hair too. The web then draws a clean round rim + lens just in front of them (friendKits.addCleanGlasses). Pure arrays in / numbers out: tested without gltf-transform.
 * Coordinates are the head's unit frame (unit height, neck at y 0, front +z, x to the head's left as the web sees it).
 */
export interface GlassesMesh {
  /** unit-frame positions (xs: sideways, ys: up, zs: front), uv per vertex, triangle indices, the base colour texture as straight RGBA */
  xs: Float32Array; ys: Float32Array; zs: Float32Array; uv: Float32Array; index: ArrayLike<number>;
  tex: { data: Uint8Array | Uint8ClampedArray; width: number; height: number };
}
export interface CleanGlasses {
  /** lens centres in the unit frame, the front depth (the lens surface), the lens radius, the tilt of the lens line (radians, + = counter-clockwise from the front) */
  l: [number, number]; r: [number, number]; z: number; rad: number; roll: number;
  /** a texel of the head texture that is the lens' dark and one that is the rim's gold (uv): the clean glasses are painted with these two, so they match the head's own lighting and tone */
  uvDark: [number, number]; uvGold: [number, number];
}

/** where the head-only front PICTURE has the lenses, mapped into the unit frame (the picture's box = the unit box): a hint that the mesh then refines (the dark lens texels are glossy and patchy, hair is dark too: the mesh alone is not reliable) */
export interface GlassesHint { l: [number, number]; r: [number, number]; rad: number }
export function findGlasses(m: GlassesMesh, hint?: GlassesHint | null): CleanGlasses | null {
  if (hint) return findWithHint(m, hint);
  return findBlobs(m, null);
}
/** the dark-blob search; `region` (centre + radius in the unit frame) limits it to where the picture says the lenses are */
function findBlobs(m: GlassesMesh, region: { c: [number, number]; r: number } | null): CleanGlasses | null {
  const n = m.xs.length;
  if (n < 50) return null;
  const texel = (i: number): [number, number, number] => {
    const x = Math.min(m.tex.width - 1, Math.max(0, Math.floor(m.uv[i * 2] * m.tex.width))), y = Math.min(m.tex.height - 1, Math.max(0, Math.floor(m.uv[i * 2 + 1] * m.tex.height)));
    const o = (y * m.tex.width + x) * 4;
    return [m.tex.data[o], m.tex.data[o + 1], m.tex.data[o + 2]];
  };
  let zMax = -1e9; for (let i = 0; i < n; i++) zMax = Math.max(zMax, m.zs[i]);
  const dark = new Uint8Array(n);
  for (let i = 0; i < n; i++) { if (m.zs[i] < zMax - 0.22) continue; const t = texel(i); if (Math.max(t[0], t[1], t[2]) < 64) dark[i] = 1; }
  // dark vertices joined by an edge = one blob
  const parent = new Int32Array(n).map((_, i) => i);
  const find = (a: number): number => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  for (let f = 0; f + 2 < m.index.length; f += 3) {
    const a = m.index[f], b = m.index[f + 1], c = m.index[f + 2];
    if (dark[a] && dark[b]) parent[find(a)] = find(b);
    if (dark[b] && dark[c]) parent[find(b)] = find(c);
    if (dark[a] && dark[c]) parent[find(a)] = find(c);
  }
  const comps = new Map<number, number[]>();
  for (let i = 0; i < n; i++) if (dark[i]) { const r = find(i); const l = comps.get(r); if (l) l.push(i); else comps.set(r, [i]); }
  type Blob = { x: number; y: number; z: number; rx: number; ry: number; rad: number; ids: number[] };
  const blobs: Blob[] = [];
  for (const ids of comps.values()) {
    if (ids.length < 6) continue;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, zm = -1e9, sx = 0, sy = 0;
    for (const i of ids) { x0 = Math.min(x0, m.xs[i]); x1 = Math.max(x1, m.xs[i]); y0 = Math.min(y0, m.ys[i]); y1 = Math.max(y1, m.ys[i]); zm = Math.max(zm, m.zs[i]); sx += m.xs[i]; sy += m.ys[i]; }
    const rx = (x1 - x0) / 2, ry = (y1 - y0) / 2, rad = (rx + ry) / 2;
    if (rad < 0.025 || rad > 0.16 || Math.abs(rx - ry) / Math.max(rx, ry) > 0.45) continue; // a lens is round and head-sized, not a hair lock
    if (region && Math.hypot((x0 + x1) / 2 - region.c[0], (y0 + y1) / 2 - region.c[1]) > region.r) continue;
    blobs.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: zm, rx, ry, rad, ids });
  }
  let best: { a: Blob; b: Blob; score: number } | null = null;
  for (let i = 0; i < blobs.length; i++) for (let j = i + 1; j < blobs.length; j++) {
    const a = blobs[i].x < blobs[j].x ? blobs[i] : blobs[j], b = a === blobs[i] ? blobs[j] : blobs[i];
    const dy = Math.abs(a.y - b.y), sz = Math.abs(a.rad - b.rad) / Math.max(a.rad, b.rad), mid = Math.abs(a.x + b.x) / 2, gap = b.x - a.x;
    if (dy > 0.045 || sz > 0.35 || mid > 0.06 || gap < 0.1 || gap > 0.5 || (a.y + b.y) / 2 < 0.2) continue;
    const score = dy * 3 + sz * 0.3 + mid * 2 - (a.rad + b.rad) * 0.5;
    if (!best || score < best.score) best = { a, b, score };
  }
  if (!best) return null;
  const { a, b } = best;
  const rad = ((a.rad + b.rad) / 2) * 1.18; // vertices on the lens edge are not dark: the blob is a little smaller than the lens
  const z = Math.max(a.z, b.z);
  // the dark texel: the darkest vertex of the lenses; the gold texel: the most golden vertex in a ring around either lens
  let dv = a.ids[0], dm = 1e9;
  for (const i of [...a.ids, ...b.ids]) { const t = texel(i), v = t[0] + t[1] + t[2]; if (v < dm) { dm = v; dv = i; } }
  let gv = -1, gs = 0;
  for (let i = 0; i < n; i++) {
    if (m.zs[i] < z - 0.07) continue;
    const da = Math.hypot(m.xs[i] - a.x, m.ys[i] - a.y), db = Math.hypot(m.xs[i] - b.x, m.ys[i] - b.y), d = Math.min(da, db);
    if (d < rad * 0.9 || d > rad * 1.7) continue;
    const t = texel(i);
    if (!(t[0] > 140 && t[1] > t[0] * 0.62 && t[2] < t[0] * 0.5 && t[0] > t[1] + 6)) continue;
    const s = t[0] + t[1] - t[2];
    if (s > gs) { gs = s; gv = i; }
  }
  if (gv < 0) return null; // no gold rim found: the baked glasses stay as they are
  return { l: [a.x, a.y], r: [b.x, b.y], z, rad, roll: Math.atan2(b.y - a.y, b.x - a.x), uvDark: [m.uv[dv * 2], m.uv[dv * 2 + 1]], uvGold: [m.uv[gv * 2], m.uv[gv * 2 + 1]] };
}

function findWithHint(m: GlassesMesh, hint0: GlassesHint): CleanGlasses | null {
  let hint = hint0;
  const n = m.xs.length, W = m.tex.width, H = m.tex.height;
  const texel = (i: number): [number, number, number] => { const x = Math.min(W - 1, Math.max(0, Math.floor(m.uv[i * 2] * W))), y = Math.min(H - 1, Math.max(0, Math.floor(m.uv[i * 2 + 1] * H))), o = (y * W + x) * 4; return [m.tex.data[o], m.tex.data[o + 1], m.tex.data[o + 2]]; };
  let zMax = -1e9; for (let i = 0; i < n; i++) zMax = Math.max(zMax, m.zs[i]);
  // the picture's box is not the mesh's box (ears, hair, the neck cut): the hint is in the picture's units; k maps it to the unit frame, found by where the dark lens texels are
  const darkAt = (cx: number, cy: number, r: number) => { let k = 0; for (let i = 0; i < n; i++) { if (m.zs[i] < zMax - 0.25 || Math.hypot(m.xs[i] - cx, m.ys[i] - cy) > r) continue; const t = texel(i); if (Math.max(t[0], t[1], t[2]) < 70) k++; } return k; };
  let kBest = 1, kScore = -1;
  for (let k = 0.5; k <= 1.101; k += 0.05) {
    const r = hint.rad * k;
    let sc = 0; for (const c of [hint.l, hint.r]) for (const sgn of [-1, 1]) sc = Math.max(sc, 0) + darkAt(sgn * c[0] * k, c[1] * k, r) / (r * r);
    // both lenses, the better x sign: take the sum for the sign that wins
    const a = darkAt(-hint.l[0] * k, hint.l[1] * k, r) + darkAt(-hint.r[0] * k, hint.r[1] * k, r), b = darkAt(hint.l[0] * k, hint.l[1] * k, r) + darkAt(hint.r[0] * k, hint.r[1] * k, r);
    sc = Math.max(a, b) / (r * r);
    if (sc > kScore) { kScore = sc; kBest = k; }
  }
  hint = { l: [hint.l[0] * kBest, hint.l[1] * kBest], r: [hint.r[0] * kBest, hint.r[1] * kBest], rad: hint.rad * kBest };
  // the picture is mirrored or not relative to the unit frame's x: try both, keep the one whose dark texels sit under the hint
  const score = (sx: number) => { let k = 0; for (const c of [hint.l, hint.r]) for (let i = 0; i < n; i++) { if (m.zs[i] < zMax - 0.25 || Math.hypot(m.xs[i] - sx * c[0], m.ys[i] - c[1]) > hint.rad * 1.2) continue; const t = texel(i); if (Math.max(t[0], t[1], t[2]) < 70) k++; } return k; };
  const mid = [(hint.l[0] + hint.r[0]) / 2, (hint.l[1] + hint.r[1]) / 2] as [number, number];
  const viaBlobs = findBlobs(m, { c: [0, mid[1]], r: hint.rad * 2.2 + Math.abs(hint.r[0] - hint.l[0]) / 2 });
  if (viaBlobs && Math.abs((viaBlobs.l[1] + viaBlobs.r[1]) / 2 - mid[1]) < hint.rad * 1.6 && Math.abs(viaBlobs.rad / (hint.rad * 0.88 / 0.88) - 1) < 0.65) return viaBlobs; // the mesh's own lens blobs, found where the picture says the lenses are
  const sx = score(-1) > score(1) ? -1 : 1;
  const cs = [hint.l, hint.r].map((c) => [sx * c[0], c[1]] as [number, number]).sort((p, q) => p[0] - q[0]);
  const refined = cs.map((c) => {
    let sxm = 0, sym = 0, k = 0;
    for (let i = 0; i < n; i++) { if (m.zs[i] < zMax - 0.25 || Math.hypot(m.xs[i] - c[0], m.ys[i] - c[1]) > hint.rad * 1.35) continue; const t = texel(i); if (Math.max(t[0], t[1], t[2]) < 70) { sxm += m.xs[i]; sym += m.ys[i]; k++; } }
    return k >= 5 ? ([sxm / k, sym / k] as [number, number]) : c; // a lens with too few dark texels keeps the picture's position
  });
  // the refinement may move a lens by a few hundredths only (the picture is right to that): clamp
  const L = refined.map((r, k) => { const dx = r[0] - cs[k][0], dy = r[1] - cs[k][1], d = Math.hypot(dx, dy), lim = hint.rad * 0.6; return d > lim ? ([cs[k][0] + (dx * lim) / d, cs[k][1] + (dy * lim) / d] as [number, number]) : r; });
  // a head is symmetric and its front view level: one centre line, one height (the lenses' mean), a tilt of at most 3 degrees; the half gap is the mean of the picture's and the mesh's
  { const gapH = (L[1][0] - L[0][0]) / 2, gapP = (cs[1][0] - cs[0][0]) / 2, half = (gapH + gapP) / 2, mid = Math.max(-0.02, Math.min(0.02, (L[0][0] + L[1][0]) / 2)), ym = (L[0][1] + L[1][1]) / 2, tilt = Math.max(-0.05, Math.min(0.05, Math.atan2(L[1][1] - L[0][1], L[1][0] - L[0][0])));
    L[0] = [mid - half, ym - Math.sin(tilt) * half]; L[1] = [mid + half, ym + Math.sin(tilt) * half]; }
  let z = -1e9;
  for (let i = 0; i < n; i++) for (const c of L) if (Math.hypot(m.xs[i] - c[0], m.ys[i] - c[1]) < hint.rad * 1.15) z = Math.max(z, m.zs[i]);
  if (z < -1e8 || z < zMax - 0.3) return null;
  const rad = hint.rad * 0.88; // the picture's lens width includes the frame: the clean lens (plus its rim) then covers the baked lens without being bigger than it
  let dv = -1, dm = 1e9;
  for (let i = 0; i < n; i++) { if (m.zs[i] < z - 0.08) continue; const d = Math.min(Math.hypot(m.xs[i] - L[0][0], m.ys[i] - L[0][1]), Math.hypot(m.xs[i] - L[1][0], m.ys[i] - L[1][1])); if (d > hint.rad * 0.8) continue; const t = texel(i), v = t[0] + t[1] + t[2]; if (v < dm) { dm = v; dv = i; } }
  let gv = -1, gs = 0;
  for (let i = 0; i < n; i++) {
    if (m.zs[i] < z - 0.09) continue;
    const d = Math.min(Math.hypot(m.xs[i] - L[0][0], m.ys[i] - L[0][1]), Math.hypot(m.xs[i] - L[1][0], m.ys[i] - L[1][1]));
    if (d < hint.rad * 0.85 || d > hint.rad * 1.8) continue;
    const t = texel(i);
    if (!(t[0] > 140 && t[1] > t[0] * 0.62 && t[2] < t[0] * 0.5 && t[0] > t[1] + 6)) continue; // gold: bright, yellow-brown (skin is pinker: its blue is more than half its red)
    const q = t[0] + t[1] - t[2]; if (q > gs) { gs = q; gv = i; }
  }
  if (dv < 0 || gv < 0) return null; // no lens texel or no gold rim texel: the baked glasses stay
  return { l: L[0], r: L[1], z, rad, roll: Math.atan2(L[1][1] - L[0][1], L[1][0] - L[0][0]), uvDark: [m.uv[dv * 2], m.uv[dv * 2 + 1]], uvGold: [m.uv[gv * 2], m.uv[gv * 2 + 1]] };
}
