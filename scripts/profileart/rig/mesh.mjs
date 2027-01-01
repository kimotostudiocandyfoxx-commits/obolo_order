// mesh helpers for the rig scripts: weld duplicated (UV-seam) vertices by position, adjacency, components, mask region labels
import { createRequire } from 'node:module';
import { readGlb } from './glb.mjs';
const TOOLS = process.env.M3D_TOOLS || process.env.RIG_SHARP || '/tmp/claude-0/m3d-tools';
export const sharp = () => createRequire(`${TOOLS}/`)('sharp');
export const ANIMALS = ['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'];
/** story characters (not selectable in the profile): rigged with the same skeleton once their model exists */
export const STORY = ['fox'];
export const DATA = new URL('../../../apps/web/public/animal3d', import.meta.url).pathname;

/** welded vertex id per vertex (same quantised position -> same id) */
export function weld(position, q = 1e-5) {
  const n = position.length / 3; const map = new Map(); const wid = new Int32Array(n); let nw = 0; const wpos = [];
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(position[i * 3] / q)},${Math.round(position[i * 3 + 1] / q)},${Math.round(position[i * 3 + 2] / q)}`;
    let w = map.get(k); if (w === undefined) { w = nw++; map.set(k, w); wpos.push(position[i * 3], position[i * 3 + 1], position[i * 3 + 2]); } wid[i] = w;
  }
  return { wid, count: nw, pos: Float32Array.from(wpos) };
}
/** welded edge list with lengths: adjacency[w] = [[v, len], ...] */
export function adjacency(wid, wcount, wpos, index) {
  const adj = Array.from({ length: wcount }, () => new Map());
  for (let t = 0; t < index.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = wid[index[t + e]], b = wid[index[t + (e + 1) % 3]]; if (a === b) continue;
    const l = Math.hypot(wpos[a * 3] - wpos[b * 3], wpos[a * 3 + 1] - wpos[b * 3 + 1], wpos[a * 3 + 2] - wpos[b * 3 + 2]); adj[a].set(b, l); adj[b].set(a, l);
  }
  return adj.map((m) => [...m.entries()]);
}
export function components(adj) {
  const comp = new Int32Array(adj.length).fill(-1); let nc = 0; const sizes = [];
  for (let s = 0; s < adj.length; s++) if (comp[s] < 0) { let c = 0; const st = [s]; comp[s] = nc; while (st.length) { const v = st.pop(); c++; for (const [u] of adj[v]) if (comp[u] < 0) { comp[u] = nc; st.push(u); } } sizes.push(c); nc++; }
  return { comp, sizes };
}
/** region id (REGION_NAMES order: 0 fixed,1 robe,2 trim,3 boot,4 ear,5 forehead,6 cheek,7 blush,8 tail) per vertex from the three mask atlases (argmax of the soft weights, 0 when all < 0.5) */
export async function regionLabels(animal, uv) {
  const S = sharp(); const rd = async (f) => { const { data, info } = await S(`${process.env.RIG_MASKS ?? DATA}/${animal}.${f}.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height }; };
  const [A, B, C] = await Promise.all([rd('maskA'), rd('maskB'), rd('maskC')]); const n = uv.length / 2; const lab = new Uint8Array(n);
  const px = (M, u, v, c) => { const x = Math.min(M.w - 1, Math.max(0, Math.floor(u * M.w))), y = Math.min(M.h - 1, Math.max(0, Math.floor(v * M.h))); return M.data[(y * M.w + x) * 3 + c] / 255; };
  for (let i = 0; i < n; i++) { const u = uv[i * 2], v = uv[i * 2 + 1]; const w = [0, px(A, u, v, 0), px(A, u, v, 1), px(A, u, v, 2), px(B, u, v, 0), px(B, u, v, 1), px(B, u, v, 2), px(C, u, v, 0), px(C, u, v, 1)]; let best = 0, bw = 0.5; for (let k = 1; k < 9; k++) if (w[k] > bw) { bw = w[k]; best = k; } lab[i] = best; }
  lab.maskA = (uv) => [px(A, uv[0], uv[1], 0), px(A, uv[0], uv[1], 1), px(A, uv[0], uv[1], 2)]; // robe, trim, boot weights at a uv (round 6: tube / wall texels must be recolourable)
  return lab;
}
export const loadAnimal = (a) => readGlb(`${DATA}/${a}.glb`);

/** decoded albedo of a glb mesh (m.image = png / jpg bytes) attached as m.alb = { data (rgb), w, h }; survives {...m} spreads */
export async function attachAlbedo(m) { if (m.alb) return m; const S = sharp(); const { data, info } = await S(m.image).removeAlpha().raw().toBuffer({ resolveWithObject: true }); m.alb = { data, w: info.width, h: info.height }; return m; }
export const colAt = (alb, uv) => { const x = Math.min(alb.w - 1, Math.max(0, Math.floor((uv[0] - Math.floor(uv[0])) * alb.w))), y = Math.min(alb.h - 1, Math.max(0, Math.floor((uv[1] - Math.floor(uv[1])) * alb.h))); const i = (y * alb.w + x) * 3; return [alb.data[i], alb.data[i + 1], alb.data[i + 2]]; };
/** the uv (of a list) whose colour is closest to the channel-wise median colour: a clean "typical" texel instead of a random speck */
export function medianUv(alb, uvs) { if (!uvs.length) return null; const cs = uvs.map((u) => colAt(alb, u)); const med = [0, 1, 2].map((c) => { const a = cs.map((q) => q[c]).sort((x, y) => x - y); return a[a.length >> 1]; }); let b = 0, bd = 1e9; cs.forEach((q, i) => { const d = (q[0] - med[0]) ** 2 + (q[1] - med[1]) ** 2 + (q[2] - med[2]) ** 2; if (d < bd) { bd = d; b = i; } }); return uvs[b]; }
