// Chat 3D spike (CHAT-3D.md): find the baked ω mouth of a profile model in UV space and build the affine frame between the face surface and the albedo atlas.
// Offline use (scripts/chat3d/calibrate.mjs through the harness) writes public/chat3d/mouth.json; nothing here runs in production.
// Method: ray-cast a grid of rays along -z onto the face (x, y grid), read the albedo texel at every hit's UV, keep the ink texels (dark thin line: lum < thr, or the model's own mouth mask plane),
// group them into 8-connected components on the grid, take the lowest component near x = 0 (the ω; the nose of dog sits above it, lenses are far larger and higher), and measure its extent in model units.
// UV frame: the UV change for a 0.01 model-unit step in x / in y at the mouth centre gives the 2x2 Jacobian (UV per model unit), which is inverted for the shader (uv delta -> mouth units).
import * as THREE from 'three';

export type MouthCalib = {
  /** centre of the ω on the face, model units (feet y = 0, height 1, facing +z) */
  centre: [number, number, number];
  /** half width / half height of the ω, model units (the glyph atlas is painted in units of hw) */
  hw: number; hh: number;
  /** angle (rad) of the ω's long axis in the x-y plane (a tilted head / tilted painting) */
  rot: number;
  /** uv step that moves 3 half-heights DOWN the face: the shader samples the clean muzzle there to erase the baked ink. null = no usable chart (erase falls back to the flat fill colour) */
  fillUv: [number, number] | null;
  /** how many ink texels moved by fillUv land on a clearly lighter texel (0..1); < 0.8 = the chart is cut next to the mouth, the flat fill colour is used */
  fillOk: number;
  /** median colour of the ink texels (sRGB bytes) and of the texels around them (flat fill) */
  ink: [number, number, number]; fill: [number, number, number];
  cells: number; step: number; fitResidual: number;
};

export type InkTest = (r: number, g: number, b: number, u: number, v: number) => boolean;

export function calibrateMouth(mesh: THREE.Mesh, albedo: ImageData, ink: InkTest, opts: { noLens?: boolean; debug?: boolean; xr?: number; yLo?: number; yHi?: number; step?: number; maxX?: number } = {}): MouthCalib | null {
  const { xr = 0.2, yLo = 0.55, yHi = 0.9, step = 0.0015, maxX = 0.04 } = opts; const nb = Math.max(1, Math.round(0.004 / step));
  mesh.updateMatrixWorld(true);
  const rc = new THREE.Raycaster(); const dir = new THREE.Vector3(0, 0, -1);
  const hit = (x: number, y: number) => { rc.set(new THREE.Vector3(x, y, 3), dir); const h = rc.intersectObject(mesh, false); return h.length && h[0].uv ? h[0] : null; };
  const W = albedo.width, H = albedo.height;
  const texel = (u: number, v: number): [number, number, number] => { const x = Math.min(W - 1, Math.max(0, Math.floor(u * W))), y = Math.min(H - 1, Math.max(0, Math.floor(v * H))); const i = (y * W + x) * 4; return [albedo.data[i], albedo.data[i + 1], albedo.data[i + 2]]; };
  const nx = Math.round((2 * xr) / step) + 1, ny = Math.round((yHi - yLo) / step) + 1;
  const cell = new Int32Array(nx * ny).fill(-1); const col: [number, number, number][] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = -xr + i * step, y = yLo + j * step; const h = hit(x, y); if (!h) continue;
    const [r, g, b] = texel(h.uv!.x, h.uv!.y);
    if (ink(r, g, b, h.uv!.x, h.uv!.y)) { cell[j * nx + i] = 0; col.push([r, g, b]); }
  }
  // 8-connected components
  const comp = new Int32Array(nx * ny).fill(-1); const comps: { cells: number[] }[] = [];
  for (let s = 0; s < nx * ny; s++) {
    if (cell[s] < 0 || comp[s] >= 0) continue; const id = comps.length; const st = [s]; comp[s] = id; const list: number[] = [];
    while (st.length) { const c = st.pop()!; list.push(c); const ci = c % nx, cj = (c / nx) | 0; for (let dj = -nb; dj <= nb; dj++) for (let di = -nb; di <= nb; di++) { const a = ci + di, b = cj + dj; if (a < 0 || b < 0 || a >= nx || b >= ny) continue; const k = b * nx + a; if (cell[k] >= 0 && comp[k] < 0) { comp[k] = id; st.push(k); } } }
    comps.push({ cells: list });
  }
  type C = { n: number; cx: number; cy: number; x0: number; x1: number; y0: number; y1: number };
  const stats: C[] = comps.map((c) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, sx = 0, sy = 0; for (const k of c.cells) { const x = -xr + (k % nx) * step, y = yLo + ((k / nx) | 0) * step; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); sx += x; sy += y; } return { n: c.cells.length, cx: sx / c.cells.length, cy: sy / c.cells.length, x0, x1, y0, y1 }; });
  if ((opts as { debug?: boolean }).debug) (globalThis as unknown as { __dbg?: unknown }).__dbg = stats.filter((c) => c.n >= 4).map((c) => ({ n: c.n, cx: +c.cx.toFixed(3), cy: +c.cy.toFixed(3), w: +(c.x1 - c.x0).toFixed(3), h: +(c.y1 - c.y0).toFixed(3) }));
  // the face line: the two biggest ink blobs are the lenses (sunglasses on every avatar): xc = their middle, the ω is the lowest blob below them within maxX of xc
  const big = opts.noLens ? [] : [...stats].sort((a, b) => b.n - a.n).slice(0, 2); const xc = big.length === 2 ? (big[0].cx + big[1].cx) / 2 : 0; const lensBottom = big.length ? Math.min(...big.map((c) => c.y0)) : 9;
  const cand = stats.filter((c) => c.n >= 6 && !big.includes(c) && Math.abs(c.cx - xc) < maxX && c.x1 - c.x0 > (opts.noLens ? 0.01 : 0.02) && c.cy < lensBottom - 0.006).sort((a, b) => b.cy - a.cy);
  if (!cand.length) return null;
  const c = cand[0]; const cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2, hw = (c.x1 - c.x0) / 2 + step / 2, hh = (c.y1 - c.y0) / 2 + step / 2;
  // rotation of the ink blob (principal axis of its cells)
  let mxx = 0, myy = 0, mxy = 0; for (const k of comps[stats.indexOf(c)].cells) { const x = -xr + (k % nx) * step - c.cx, y = yLo + ((k / nx) | 0) * step - c.cy; mxx += x * x; myy += y * y; mxy += x * y; }
  const rot = 0.5 * Math.atan2(2 * mxy, mxx - myy);
  const z0 = hit(cx, cy)?.point.z ?? hit(c.cx, c.cy)?.point.z ?? 0;
  // chart frame for the fill shift: least-squares plane fit uv = uv0 + J (x, y) over hits in a box that reaches mostly BELOW the ω (the clean muzzle), only hits on the mouth's own chart
  const pts: { x: number; y: number; u: number; v: number }[] = [];
  for (let j = 0; j <= 8; j++) for (let i = -4; i <= 4; i++) { const x = (i / 4) * hw, y = hh * 0.3 - (j / 8) * 3.3 * hh; const h = hit(cx + x, cy + y); if (h) pts.push({ x, y, u: h.uv!.x, v: h.uv!.y }); }
  const medOf = (f: (p: (typeof pts)[0]) => number) => pts.map(f).sort((a, b) => a - b)[pts.length >> 1]; { const mu0 = medOf((p) => p.u), mv0 = medOf((p) => p.v); for (let i = pts.length - 1; i >= 0; i--) if (Math.hypot(pts[i].u - mu0, pts[i].v - mv0) > 0.05) pts.splice(i, 1); }
  let fillUv: [number, number] | null = null, fitResidual = 1, fillOk = 0;
  if (pts.length >= 25) {
    const mean = (f: (p: (typeof pts)[0]) => number) => pts.reduce((a, p) => a + f(p), 0) / pts.length; const mu = mean((p) => p.u), mv = mean((p) => p.v), mx = mean((p) => p.x), my = mean((p) => p.y);
    const sxx = mean((p) => (p.x - mx) ** 2), syy = mean((p) => (p.y - my) ** 2), sxy = mean((p) => (p.x - mx) * (p.y - my)), sux = mean((p) => (p.u - mu) * (p.x - mx)), suy = mean((p) => (p.u - mu) * (p.y - my)), svx = mean((p) => (p.v - mv) * (p.x - mx)), svy = mean((p) => (p.v - mv) * (p.y - my));
    const dd = sxx * syy - sxy * sxy;
    if (Math.abs(dd) > 1e-18) {
      const ay = [(suy * sxx - sux * sxy) / dd, (svy * sxx - svx * sxy) / dd];
      fitResidual = Math.sqrt(mean((p) => { const ax0 = (sux * syy - suy * sxy) / dd, ax1 = (svx * syy - svy * sxy) / dd; return (p.u - mu - ax0 * (p.x - mx) - ay[0] * (p.y - my)) ** 2 + (p.v - mv - ax1 * (p.x - mx) - ay[1] * (p.y - my)) ** 2; }));
      fillUv = [-ay[0] * 3 * hh, -ay[1] * 3 * hh];
      // check: every ink hit moved by fillUv should land on a clearly lighter texel
      let ok = 0, n = 0;
      for (const k of comps[stats.indexOf(c)].cells) { const x = -xr + (k % nx) * step, y = yLo + ((k / nx) | 0) * step; const h = hit(x, y); if (!h) continue; const [r0, g0, b0] = texel(h.uv!.x, h.uv!.y), [r1, g1, b1] = texel(h.uv!.x + fillUv[0], h.uv!.y + fillUv[1]); n++; if (r1 + g1 + b1 > r0 + g0 + b0 + 150) ok++; }
      fillOk = n ? ok / n : 0;
    }
  }
  const med = (k: number) => col.map((p) => p[k]).sort((a, b) => a - b)[col.length >> 1];
  // flat fill: median colour of the hits in a ring just outside the ink blob (rows below it)
  const ring: [number, number, number][] = []; for (let j = 1; j <= 6; j++) for (let i = -6; i <= 6; i++) { const h = hit(cx + (i / 6) * hw, cy - hh - (j / 6) * 2 * hh); if (h) ring.push(texel(h.uv!.x, h.uv!.y)); }
  const mf = (k: number) => ring.map((p) => p[k]).sort((a, b) => a - b)[ring.length >> 1] ?? 255;
  return { centre: [cx, cy, z0], hw, hh, rot, fillUv, fillOk, ink: [med(0), med(1), med(2)], fill: [mf(0), mf(1), mf(2)], cells: c.n, step, fitResidual };
}
