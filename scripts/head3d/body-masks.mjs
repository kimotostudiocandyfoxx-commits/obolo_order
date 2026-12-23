// Robe masks for the figure body's texture atlas (HEAD3D-3B.md §6). The 2D recolour (apps/web/lib/memberColor/robeMasks.ts = rv.py) finds coat / trim / gem / tassels by colour
// rules on the PICTURE; here the same rules (same thresholds, in OKLab) run on the body's texture atlas, with the picture-position terms replaced by the mesh: every texel knows its
// 3D position (the triangles are rasterised into the atlas), so the gem is the blue component at the clasp height, the tassels the blue ones below it, and skin (hands, neck stump)
// is excluded by geometry. Also repaints the texture's smudges on the sleeves.
//   node scripts/head3d/body-masks.mjs body-fig.glb out-prefix        -> <prefix>.mask.png (R coat, G trim, B gem, A tassels+cords), <prefix>.clean.webp, <prefix>.debug.png
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const req = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/x.js`);
const { NodeIO } = req('@gltf-transform/core'); const { ALL_EXTENSIONS } = req('@gltf-transform/extensions'); const sharp = req('sharp');
const [glb, pre] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(glb);
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const P = prim.getAttribute('POSITION'), UV = prim.getAttribute('TEXCOORD_0'), IDX = prim.getIndices();
const tex = prim.getMaterial().getBaseColorTexture();
const { data: px0, info } = await sharp(Buffer.from(tex.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height, N = W * H;
// ---- 3D position per texel
const X = new Float32Array(N).fill(NaN), Y = new Float32Array(N).fill(NaN), Z = new Float32Array(N).fill(NaN), cov = new Uint8Array(N);
const n = P.getCount(), p3 = new Float32Array(n * 3), uv = new Float32Array(n * 2), v = [0, 0, 0];
for (let i = 0; i < n; i++) { P.getElement(i, v); p3.set(v, i * 3); UV.getElement(i, v); uv[i * 2] = v[0] * W; uv[i * 2 + 1] = v[1] * H; }
for (let f = 0; f < IDX.getCount(); f += 3) {
  const a = IDX.getScalar(f), b = IDX.getScalar(f + 1), c = IDX.getScalar(f + 2);
  const ax = uv[a * 2], ay = uv[a * 2 + 1], bx = uv[b * 2], by = uv[b * 2 + 1], cx = uv[c * 2], cy = uv[c * 2 + 1];
  const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(den) < 1e-9) continue;
  for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= Math.min(H - 1, Math.ceil(Math.max(ay, by, cy))); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx))); x++) {
    const l1 = ((by - cy) * (x + 0.5 - cx) + (cx - bx) * (y + 0.5 - cy)) / den, l2 = ((cy - ay) * (x + 0.5 - cx) + (ax - cx) * (y + 0.5 - cy)) / den, l3 = 1 - l1 - l2;
    if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) continue;
    const o = y * W + x; cov[o] = 1;
    X[o] = l1 * p3[a * 3] + l2 * p3[b * 3] + l3 * p3[c * 3]; Y[o] = l1 * p3[a * 3 + 1] + l2 * p3[b * 3 + 1] + l3 * p3[c * 3 + 1]; Z[o] = l1 * p3[a * 3 + 2] + l2 * p3[b * 3 + 2] + l3 * p3[c * 3 + 2];
  }
}
// ---- colour in OKLab
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ss = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const angDist = (h, c) => Math.abs((((h - c + 180) % 360) + 360) % 360 - 180);
const LIN = new Float64Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
const L = new Float32Array(N), C = new Float32Array(N), Hh = new Float32Array(N);
const lab = (px) => { for (let i = 0; i < N; i++) { const R = LIN[px[i * 4]], G = LIN[px[i * 4 + 1]], B = LIN[px[i * 4 + 2]]; const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B); const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, b = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s; L[i] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s; C[i] = Math.hypot(a, b); Hh[i] = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360; } };
// geometry regions (figure units): skin = hands (outside the torso, below the cuffs) and the neck stump; sleeve = the sleeves; hood = the hood's inside
const handGeo = (o) => !Number.isNaN(Y[o]) && Math.abs(X[o]) > 0.115 && Y[o] > 0.2 && Y[o] < 0.262; // the fists (strong coat red above 0.232 is the robe's flank, see skinGeo); a lower flank panel of the robe is above / beside this box
const handIsland = { };
const redCoat = (o) => C[o] > 0.12 && angDist(Hh[o], 29) < 8 && L[o] < 0.55 && L[o] > 0.3; // strong coat red is never skin, whatever the geometry says (sleeve undersides, collar)
const skinGeo = (o) => !Number.isNaN(Y[o]) && ((handGeo(o) && !(L[o] > 0.66 && C[o] < 0.13) && !(Y[o] > 0.232 && redCoat(o))) || (Y[o] > 0.452 && Math.abs(X[o]) < 0.035 && !redCoat(o)));
const sleeveGeo = (o) => !Number.isNaN(Y[o]) && Math.abs(X[o]) > 0.1 && Y[o] > 0.285 && Y[o] < 0.45;
const hemGeo = (o) => !Number.isNaN(Y[o]) && Y[o] > 0.125 && Y[o] < 0.2 && Math.abs(X[o]) > 0.05; // the robe hem (peach smudges sit in its corners)
const px = Buffer.from(px0);
lab(px);
// ---- 0. repaint the smudges: orange-brown patches on the sleeves (hue > 38, not the coat's 30) -> the coat's own colour
let fixed = 0;
{
  const bad = new Uint8Array(N);
  for (let o = 0; o < N; o++) if (cov[o] && (sleeveGeo(o) || hemGeo(o)) && Hh[o] > 33 && Hh[o] < 75 && C[o] > 0.035 && L[o] > 0.3 && (L[o] < 0.72 || C[o] > 0.075)) bad[o] = 1;
  // grow by 2 px, then fill from the nearest clean red neighbour (iterated dilation)
  for (let o = 0; o < N; o++) if (cov[o] && !Number.isNaN(Y[o]) && Y[o] > 0.085 && Y[o] < 0.2 && Math.abs(X[o]) > 0.03 && Hh[o] < 40 && L[o] > 0.62 && C[o] > 0.1) bad[o] = 1; // peach-salmon blotches in the hem corners (lighter than the coat, redder than the cream trim)
  const grow = (m, r) => { const o2 = new Uint8Array(m); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[y * W + x]) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < H && xx >= 0 && xx < W) o2[yy * W + xx] = 1; } return o2; };
  const g = grow(bad, 4); const todo = new Uint8Array(g);
  for (let it = 0; it < 40; it++) { let left = 0; const snap = Buffer.from(px); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = y * W + x; if (!todo[o]) continue; let r = 0, gg = 0, b = 0, k = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const q = yy * W + xx; if (todo[q] || !cov[q]) continue; r += snap[q * 4]; gg += snap[q * 4 + 1]; b += snap[q * 4 + 2]; k++; } if (k) { px[o * 4] = r / k; px[o * 4 + 1] = gg / k; px[o * 4 + 2] = b / k; todo[o] = 0; fixed++; } else left++; } if (!left) break; }
}
// ---- 0b. the hands: Tripo's texture carries brown glyph-like smudges; the hands keep their own skin colour but lose the blotches (heavy blur of the skin pixels mixed in, shading kept at 30 %)
{ const hand = new Uint8Array(N); for (let o = 0; o < N; o++) hand[o] = cov[o] && handGeo(o) && L[o] < 0.66 && L[o] > 0.2 && C[o] > 0.045 && C[o] < 0.25 && angDist(Hh[o], 45) < 30 ? 1 : 0;
  // the glyph-like blotches are redder and stronger than the skin (C > 0.13 or hue < 36): they take the hand's own clean skin colour
  const blot = new Uint8Array(N), acc = [[0, 0, 0, 0], [0, 0, 0, 0]];
  for (let o = 0; o < N; o++) if (hand[o]) { if (C[o] > 0.13 || Hh[o] < 36) blot[o] = 1; else { const a = acc[X[o] > 0 ? 1 : 0]; a[0] += px[o * 4]; a[1] += px[o * 4 + 1]; a[2] += px[o * 4 + 2]; a[3]++; } }
  const tgt = acc.map((a) => (a[3] > 50 ? [a[0] / a[3], a[1] / a[3], a[2] / a[3]] : null));
  const hr = 7, snap = Buffer.from(px); if (process.env.DBGC) console.error("hand texels", hand.reduce((a, b) => a + b, 0));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = y * W + x; if (!hand[o]) continue; let r = 0, g2 = 0, b = 0, k = 0; for (let dy = -hr; dy <= hr; dy++) for (let dx = -hr; dx <= hr; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const q = yy * W + xx; if (!hand[q]) continue; r += snap[q * 4]; g2 += snap[q * 4 + 1]; b += snap[q * 4 + 2]; k++; } if (blot[o] && tgt[X[o] > 0 ? 1 : 0]) { const t = tgt[X[o] > 0 ? 1 : 0]; px[o * 4] = 0.2 * snap[o * 4] + 0.8 * t[0]; px[o * 4 + 1] = 0.2 * snap[o * 4 + 1] + 0.8 * t[1]; px[o * 4 + 2] = 0.2 * snap[o * 4 + 2] + 0.8 * t[2]; } else if (k) { px[o * 4] = 0.3 * snap[o * 4] + 0.7 * (r / k); px[o * 4 + 1] = 0.3 * snap[o * 4 + 1] + 0.7 * (g2 / k); px[o * 4 + 2] = 0.3 * snap[o * 4 + 2] + 0.7 * (b / k); } } }
lab(px);
if (process.env.DBGC) { await sharp(px, { raw: { width: W, height: H, channels: 4 } }).png().toFile('/tmp/claude-0/b2/tex-after.png'); await sharp(px0, { raw: { width: W, height: H, channels: 4 } }).png().toFile('/tmp/claude-0/b2/tex-before.png'); }
// ---- 1. the masks (rv.py rules)
const box = (m, r) => { const out = new Float32Array(N), k = 2 * r + 1; const tmp = new Float32Array(N); for (let y = 0; y < H; y++) { let s = 0; for (let x = -r; x <= r; x++) s += m[y * W + Math.min(W - 1, Math.max(0, x))]; for (let x = 0; x < W; x++) { tmp[y * W + x] = s / k; s += m[y * W + Math.min(W - 1, x + r + 1)] - m[y * W + Math.max(0, x - r)]; } } for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y <= r; y++) s += tmp[Math.min(H - 1, Math.max(0, y)) * W + x]; for (let y = 0; y < H; y++) { out[y * W + x] = s / k; s += tmp[Math.min(H - 1, y + r + 1) * W + x] - tmp[Math.max(0, y - r) * W + x]; } } return out; };
const label = (mask) => { const seen = new Uint8Array(N), comps = []; for (let s = 0; s < N; s++) { if (!mask[s] || seen[s]) continue; const pts = [], st = [s]; seen[s] = 1; while (st.length) { const p = st.pop(); pts.push(p); const y = (p / W) | 0, x = p - y * W; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dy && !dx) continue; const yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || yy >= H || xx >= W) continue; const q = yy * W + xx; if (mask[q] && !seen[q]) { seen[q] = 1; st.push(q); } } } comps.push(pts); } return comps; };
const SC = Math.sqrt((W * H) / (512 * 768)); // the 2D recipes' pixel distances are for a 512 x 768 picture
const al = new Float32Array(N); for (let o = 0; o < N; o++) al[o] = cov[o] && !skinGeo(o) && (Y[o] > 0.125 || (Y[o] > 0.085 && Math.abs(X[o]) > 0.03 && (L[o] > 0.55 || (C[o] > 0.09 && angDist(Hh[o], 30) < 25)))) ? 1 : 0; // boots and trousers stay as they are (the robe hem is above 0.125)
const red0 = new Float32Array(N), strict = new Uint8Array(N);
for (let o = 0; o < N; o++) { red0[o] = (1 - ss(16, 30, angDist(Hh[o], 30))) * ss(0.06, 0.09, C[o]) * al[o]; strict[o] = red0[o] > 0.5 && C[o] > 0.105 && L[o] < 0.6 ? 1 : 0; }
const bm = new Float32Array(N); for (const c of label(strict)) if (c.length > 60 * SC * SC) for (const p of c) bm[p] = 1; // small atlas islands (cuffs, hem) have small red components too: 60 px, not the picture's 400
const r13 = Math.round(13 * SC), r18 = Math.round(18 * SC), r45 = Math.round(45 * SC), r11 = Math.round(11 * SC), r8 = Math.round(8 * SC), r4 = Math.round(4 * SC);
const b13 = box(bm, r13), b18 = box(bm, r18), b45 = box(bm, r45);
const red = new Float32Array(N), wide = new Float32Array(N), cream = new Float32Array(N);
for (let o = 0; o < N; o++) { red[o] = red0[o] * (b13[o] > 0.004 ? 1 : 0); wide[o] = b18[o] > 0.004 ? 1 : 0; // the atlas' cream is more peach than the 2D picture's (C 0.06-0.12, hue 20-60 at L > 0.72): the chroma / hue window is wider, the lightness rule is the same
  cream[o] = ss(0.58, 0.68, L[o]) * ss(0.015, 0.03, C[o]) * (1 - ss(0.13, 0.16, C[o])) * (1 - ss(28, 48, angDist(Hh[o], 42))) * wide[o] * al[o]; }
const nearred = box(red, r11); for (let o = 0; o < N; o++) cream[o] *= ss(0.03, 0.1, nearred[o]);
const zone = box(cream, r8); for (let o = 0; o < N; o++) zone[o] = ss(0.05, 0.1, zone[o]);
const trim = new Float32Array(N), coat = new Float32Array(N);
for (let o = 0; o < N; o++) { trim[o] = Math.max(Math.max(cream[o], red[o]) * zone[o], cream[o]); coat[o] = red[o] * (1 - zone[o]); }
// residual dark-red specks (hem corners, the hood's inner shadow, cuffs) that the strict red rule missed: reddish, not trim, inside / next to the coat -> coat (stage 3B round 3)
{ const dense = box(Float32Array.from(coat, (c, i) => Math.max(c, trim[i])), r8);
  for (let o = 0; o < N; o++) if (al[o] && !(trim[o] > 0.1) && coat[o] < 0.9 && dense[o] > 0.35 && angDist(Hh[o], 28) < 32 && C[o] > 0.04 && L[o] < 0.62 && !(Math.abs(X[o]) < 0.05 && Y[o] < 0.3)) coat[o] = Math.max(coat[o], ss(0.04, 0.07, C[o])); }
// the hem band is trim all round: light / salmon texels in the lowest robe band that no rule caught (peach and salmon patches in the hem corners) join the trim
for (let o = 0; o < N; o++) if (al[o] && Z[o] > 0 && Y[o] > 0.085 && Y[o] < 0.2 && Math.abs(X[o]) > 0.05 && L[o] > 0.45 && !(red0[o] > 0.5 && L[o] < 0.55) && trim[o] < 0.5 && C[o] > 0.03) { trim[o] = 1; coat[o] = 0; }
// holes: single specks (a few texels) that no rule caught inside coat or trim take the mask of their surroundings (stage 3B round 4: red dots in the white robe)
{ const rr = Math.max(2, Math.round(3 * SC)), cb = box(coat, rr), tb2 = box(trim, rr);
  for (let o = 0; o < N; o++) { if (!al[o] || coat[o] + trim[o] > 0.5) continue; if (Math.abs(X[o]) < 0.05 && Y[o] < 0.3) continue; if (Z[o] < 0 && false) continue; const m = cb[o] + tb2[o]; if (m > 0.8) { if (cb[o] >= tb2[o]) coat[o] = 1; else trim[o] = 1; } } }
// colour-range fallback (bake-off B): any reddish texel outside skin (hands, neck) and the trousers that no mask rule claimed is coat: halos, specks and dark red edges follow the robe colour
for (let o = 0; o < N; o++) { if (!cov[o] || skinGeo(o) || Number.isNaN(Y[o])) continue; if (Math.abs(X[o]) < 0.038 && Y[o] < 0.3) continue; const red = (1 - ss(10, 22, angDist(Hh[o], 29))) * ss(0.05, 0.085, C[o]) * (L[o] < 0.8 ? 1 : 0); if (red > coat[o]) coat[o] = red * (1 - Math.min(1, trim[o])); }
// blue: gem (the component at the clasp height) and tassels (the others), by 3D height
const blue = new Uint8Array(N), blueloose = new Float32Array(N);
for (let o = 0; o < N; o++) { const db = angDist(Hh[o], 258); // the atlas' navy is duller than the 2D picture's blue (chroma 0.03-0.06 at L 0.3-0.4): the chroma gate is lower, the hue window the same family
  blue[o] = (1 - ss(30, 48, db)) * ss(0.012, 0.022, C[o]) * (L[o] < 0.62 ? 1 : 0) * ((b13[o] > 0.004 || (Y[o] > 0.372 && Math.abs(X[o]) < 0.04)) ? 1 : 0) * al[o] > 0.5 ? 1 : 0; blueloose[o] = (1 - ss(38, 55, db)) * ss(0.02, 0.04, C[o]) * (L[o] < 0.68 ? 1 : 0) * al[o]; }
if (process.env.DBGC) { let a=0,b=0,c2=0; for (let o=0;o<N;o++) if (Y[o]>0.372&&Y[o]<0.43&&Math.abs(X[o])<0.03&&Z[o]>0.05) { a++; if (angDist(Hh[o],258)<30&&C[o]>0.04) b++; if (blue[o]) c2++; } console.error("gem region texels",a,"bluish",b,"blue",c2, "b13"); let q=0; for (let o=0;o<N;o++) if (Y[o]>0.372&&Y[o]<0.43&&Math.abs(X[o])<0.03&&Z[o]>0.05&&angDist(Hh[o],258)<30&&C[o]>0.04&&q++<6) console.error("tx", L[o].toFixed(2), C[o].toFixed(3), b13[o].toFixed(4), al[o], (1 - ss(30, 48, angDist(Hh[o], 258))) * ss(0.012, 0.022, C[o])); }
const gem = new Float32Array(N), tas = new Float32Array(N), cord = new Float32Array(N);
// the gem and the tassels can touch in the atlas (gold cords): split the blue texels by height first (the clasp is above 0.372 on the figure body)
const blueG = Uint8Array.from(blue, (b, o) => (b && Y[o] > 0.372 ? 1 : 0)), blueT = Uint8Array.from(blue, (b, o) => (b && !(Y[o] > 0.372) ? 1 : 0));
const comps = [...label(blueG), ...label(blueT)].filter((c) => c.length > (Number(process.env.MINBLUE) || 12) * SC * SC);
const gm = new Float32Array(N), tm = new Float32Array(N), hulls = [];
for (const c of comps) { const my = c.reduce((s, p) => s + Y[p], 0) / c.length, mz = c.reduce((s, p) => s + Z[p], 0) / c.length; if (mz < 0) continue; // the front only
  if (process.env.DBGC) console.error("blue comp", c.length, "y", my.toFixed(3), "z", mz.toFixed(3), "x", (c.reduce((s, p) => s + X[p], 0) / c.length).toFixed(3));
  const isGem = my > 0.372; for (const p of c) (isGem ? gm : tm)[p] = 1;
  // the hull in 3D (the dull / highlighted texels of the same gem or tassel are missed by the colour rule): every covered texel inside the component's 3D box (+ 0.004) belongs to it
  const mn3 = [1e9, 1e9, 1e9], mx3 = [-1e9, -1e9, -1e9]; for (const p of c) { const q = [X[p], Y[p], Z[p]]; for (let k = 0; k < 3; k++) { mn3[k] = Math.min(mn3[k], q[k]); mx3[k] = Math.max(mx3[k], q[k]); } }
  hulls.push({ isGem, mn3, mx3 }); }
for (let o = 0; o < N; o++) { if (!al[o]) continue; for (const h of hulls) { const m = 0.004; if (X[o] >= h.mn3[0] - m && X[o] <= h.mx3[0] + m && Y[o] >= h.mn3[1] - m && Y[o] <= h.mx3[1] + m && Z[o] >= h.mn3[2] - m && Z[o] <= h.mx3[2] + m) { const redish = angDist(Hh[o], 30) < 40 && C[o] > 0.06 && L[o] > 0.4; if (!redish) (h.isGem ? gm : tm)[o] = 1; } } }
// close the dark shadows inside a tassel: texels inside the tassel's blurred shape that are not coat-red or cream trim belong to it (stage 3B round 3: a navy core was left on the +x tassel)
{ const t8 = box(tm, r18); for (let o = 0; o < N; o++) if (al[o] && Z[o] > 0.05 && Math.abs(X[o]) < 0.07 && Y[o] > 0.25 && Y[o] < 0.372 && t8[o] > 0.04 && red0[o] < 0.3 && angDist(Hh[o], 258) < 90 && C[o] > 0.006 && L[o] < 0.6) tm[o] = 1; }
const gb = box(gm, r4), tb = box(tm, r4);
for (let o = 0; o < N; o++) { gem[o] = Math.max(gm[o], (gb[o] > 0.02 ? 1 : 0) * blueloose[o]) * al[o]; tas[o] = clamp01(Math.max(tm[o], (tb[o] > 0.02 ? 1 : 0) * blueloose[o]) * al[o] * (1 - gem[o])); }
// cords: pale, low-chroma texels next to the tassels / gem (the golden cords)
const near = box(Float32Array.from(tas, (t, i) => Math.max(t, gem[i])), Math.round(7 * SC));
for (let o = 0; o < N; o++) { const pale = ss(0.5, 0.65, L[o]) * (1 - ss(0.05, 0.075, C[o])); cord[o] = ss(0.04, 0.12, near[o]) * pale * al[o] * (1 - Math.max(gem[o], tas[o])) * (1 - red[o]) * (Z[o] > 0 ? 1 : 0); trim[o] *= 1 - cord[o]; }
const out = Buffer.alloc(N * 4), dbg = Buffer.alloc(N * 4), pad = new Uint8Array(N);
for (let o = 0; o < N; o++) {
  // the atlas' dark lining of the robe opening is duller than the picture's ink (chroma 0.03+, not 0.045+); the trousers seen through the opening (|x| < 0.045, y < 0.3) are excluded by geometry
  const trousers = Math.abs(X[o]) < 0.045 && Y[o] < 0.3 ? 1 : 0;
  const ink = ss(0.52, 0.4, L[o]) * ss(0.028, 0.045, C[o]) * (1 - ss(25, 55, angDist(Hh[o], 32))) * (b45[o] > 0.002 ? 1 : 0) * al[o] * (1 - trousers) * (1 - Math.max(gem[o], tas[o]));
  let c = clamp01(Math.max(coat[o], ink * (1 - zone[o]))); const t = clamp01(Math.max(trim[o], ink * zone[o]));
  out[o * 4] = Math.round(c * 255); out[o * 4 + 1] = Math.round(t * 255); out[o * 4 + 2] = Math.round(gem[o] * 255); out[o * 4 + 3] = Math.round(Math.max(tas[o], cord[o]) * 255);
  dbg[o * 4] = Math.round(255 * clamp01(t + c * 0)); dbg[o * 4 + 1] = Math.round(255 * c); dbg[o * 4 + 2] = Math.round(255 * clamp01(gem[o] + tas[o] + cord[o])); dbg[o * 4 + 3] = 255;
}
// gutters: the masks (and the colours) are padded into the texels no triangle covers, so a bilinear read at an island border never mixes in an empty mask texel
for (let it = 0; it < 8; it++) { const snap = Buffer.from(out), done = new Uint8Array(N); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = y * W + x; if (cov[o]) continue; let r = 0, g = 0, b = 0, a = 0, k = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const q = yy * W + xx; if (!cov[q] && !pad[q]) continue; r += snap[q * 4]; g += snap[q * 4 + 1]; b += snap[q * 4 + 2]; a += snap[q * 4 + 3]; k++; } if (k) { out[o * 4] = r / k; out[o * 4 + 1] = g / k; out[o * 4 + 2] = b / k; out[o * 4 + 3] = a / k; done[o] = 1; } } for (let o = 0; o < N; o++) if (done[o]) pad[o] = 1; }
{ const prot = Buffer.alloc(N); for (let o = 0; o < N; o++) prot[o] = cov[o] && skinGeo(o) ? 255 : 0; await sharp(prot, { raw: { width: W, height: H, channels: 1 } }).png().toFile(`${pre}.protect.png`); } // skin (hands, neck stump): never recoloured, by the bake
await sharp(out, { raw: { width: W, height: H, channels: 4 } }).png().toFile(`${pre}.mask.png`);
await sharp(dbg, { raw: { width: W, height: H, channels: 4 } }).resize(512, 512).png().toFile(`${pre}.debug.png`);
await sharp(px, { raw: { width: W, height: H, channels: 4 } }).removeAlpha().webp({ quality: 88 }).toFile(`${pre}.clean.webp`);
if (process.env.WRITE_GLB) { tex.setImage(await sharp(px, { raw: { width: W, height: H, channels: 4 } }).removeAlpha().webp({ quality: 88 }).toBuffer()).setMimeType('image/webp'); writeFileSync(process.env.WRITE_GLB, Buffer.from(await io.writeBinary(doc))); }
console.log(JSON.stringify({ W, H, repainted: fixed, coverage: cov.reduce((a, b) => a + b, 0) }));
