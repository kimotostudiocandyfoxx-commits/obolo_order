// Look overlays (ふんわり soft / ふつう normal / きりっと bold) for a 3D animal, baked into the UV atlas (PROFILE-3D.md section 5).
//   node scripts/profileart/a3d-looks.mjs <animal> <model.glb> <outdir>      env: M3D_TOOLS     (needs <outdir>/<animal>.stats.json from a3d-masks.mjs)
// The 2D look pipeline (scripts/profile/looks-core.mjs, the owner-approved result) is run in IMAGE space on the base art, then pulled into the model's UV atlas through an
// orthographic FRONT projection that is calibrated on the two sunglasses lenses (local similarity, so decals sit on the painted face of the 3D model):
//   <animal>.look-<look>.A.png : RGBA fixed-colour layer = the look's "fixes" patch (cheek clean-up fur fill, painted lashes erased, cat stripe fill) + fixed-colour sprites (lashes, brow, pink swirl, soft blush)
//   <animal>.look-<look>.B.png : R = grey shading, A = alpha of the member-tinted sprite layer (bold swirl 'swirl', the cat's soft blush 'blush'); the shader colours it with the palette tint (tintColour)
//   <animal>.looks.json        : per look { tint: name | null, tintOpacityFromSprite, blushOff tints are computed at runtime by lookTints() }
import { writeFileSync } from 'node:fs';
import { ROOT, SOURCES, loadAnimal, readJson, sharp, statsArray, tintsFor } from '../profile/io.mjs';
import { recolourPixels, rgbToOklab } from '../profile/recolour-core.mjs';
import { LOOK_IDS, compositePlacements, placementsFor, fixesOf, lookTints, eraseLashes, cleanCheeks } from '../profile/looks-core.mjs';
import { buildAtlas } from './a3d-atlas.mjs';
const [animal, glbPath, outDir] = process.argv.slice(2);
const A = await buildAtlas(glbPath); const { W, H, cover, POS, NRM, TD } = A;
const S = JSON.parse((await import('node:fs')).readFileSync(`${outDir}/${animal}.stats.json`, 'utf8'));
const data = readJson('apps/web/lib/profile/looks.json'); const an = structuredClone(data.anchors[animal]);
const base = await loadAnimal(animal); const AW = base.w, AH = base.h;
const sprites = {}; for (const name of Object.keys(data.sprites)) { const { data: d, info } = await sharp(`${ROOT}/design/spec/moon-core/profile-default/looks/${name}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); sprites[name] = { w: info.width, h: info.height, data: new Uint8ClampedArray(d.buffer, d.byteOffset, d.length) }; }
// ---- 1. find the two lens centres on the model (near-black glass texels facing the front), map them onto the art's lens anchors
const findLenses = (thr) => {
  const dark = []; for (let o = 0; o < W * H; o++) if (cover[o] && NRM[o * 3 + 2] > 0.4 && TD[o * 3] + TD[o * 3 + 1] + TD[o * 3 + 2] < thr && POS[o * 3 + 1] > 0.55) dark.push(o);
  const cell = 0.006, grid = new Map(); for (const o of dark) { const k = `${Math.round(POS[o * 3] / cell)},${Math.round(POS[o * 3 + 1] / cell)}`; (grid.get(k) ?? grid.set(k, []).get(k)).push(o); }
  const seen = new Set(), comps = []; for (const k of grid.keys()) { if (seen.has(k)) continue; const st = [k], mem = []; seen.add(k); while (st.length) { const c = st.pop(); mem.push(...grid.get(c)); const [cx, cy] = c.split(',').map(Number); for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const n = `${cx + dx},${cy + dy}`; if (grid.has(n) && !seen.has(n)) { seen.add(n); st.push(n); } } } comps.push(mem); }
  comps.sort((a, b) => b.length - a.length); return comps;
};
const cen = (m) => { let x = 0, y = 0; for (const o of m) { x += POS[o * 3]; y += POS[o * 3 + 1]; } return [x / m.length, y / m.length]; };
let comps = [], lenses = [];
for (const thr of [105, 150, 200]) { comps = findLenses(thr); lenses = comps.slice(0, 2).map(cen).sort((a, b) => a[0] - b[0]); if (comps.length >= 2 && comps[1].length >= 40 && Math.abs(lenses[1][0] - lenses[0][0]) > 0.06 && Math.abs(lenses[1][1] - lenses[0][1]) < 0.05 && comps[0].length / comps[1].length < 2.5) break; comps = comps.length ? comps : []; }
// lens discs (3D): radius = 96th percentile of the glass component's distance from its centre. The fur-fill patch (lash / cheek clean-up) must never touch the glass: its lighter glint texels pass the
// brightness test below and showed as a pale smudge on one lens (owner feedback, PROFILE-3D.md section 7d).
const lensDisc = lenses.length === 2 ? lenses.map((c0) => { // ellipse from the 2 / 98 percentile extents of the glass-dark front texels around the rough centre (the darkest component alone is biased by the glint)
  const xs = [], ys = []; for (let o = 0; o < W * H; o++) { if (!cover[o] || NRM[o * 3 + 2] < 0.4) continue; const x = POS[o * 3], y = POS[o * 3 + 1]; if (Math.hypot(x - c0[0], y - c0[1]) > 0.075 || TD[o * 3] + TD[o * 3 + 1] + TD[o * 3 + 2] >= 260) continue; xs.push(x); ys.push(y); }
  xs.sort((a, b) => a - b); ys.sort((a, b) => a - b); const q = (a, p) => a[Math.floor(a.length * p)]; const x0 = q(xs, 0.02), x1 = q(xs, 0.98), y0 = q(ys, 0.02), y1 = q(ys, 0.98);
  return { c: [(x0 + x1) / 2, (y0 + y1) / 2], rx: ((x1 - x0) / 2) * 1.12, ry: ((y1 - y0) / 2) * 1.12 }; }) : [];
console.log('lens discs', lensDisc.map((l) => `${l.c.map((v) => v.toFixed(3))} r ${l.rx.toFixed(3)} x ${l.ry.toFixed(3)}`).join(' | '));
// A3D_SYM=1 (PROFILE-3D.md section 7e): the glass centroid / extents are biased by the lens glint (mostly the left lens) and by dark fur, so the two lens centres were off by different amounts (up to 0.02 units = 30 px of the 2D art):
// the left brow sat towards the nose, the right one outwards, swirls / lashes the same. The lens centres are therefore MEASURED ON THE RENDER (a3d-lenses.mjs -> a3d-lenses.json, screen units at z = 0, scaled by the lens depth here),
// and the SPRITE layers (brows, lashes, swirls, blush) are placed through a pure similarity from mirror-symmetric (level) anchors, so a left / right pair is an exact mirror image about the face midline of the model;
// the fur patch (art content: painted lashes / blush erased) keeps the per-lens residual map, now registered on the true lens centres.
const SYM = process.env.A3D_SYM === '1' && lenses.length === 2;
if (SYM) { const LJ = JSON.parse((await import('node:fs')).readFileSync(new URL('./a3d-lenses.json', import.meta.url), 'utf8'))[animal];
  if (!LJ) throw new Error(`a3d-lenses.json has no ${animal}: run scripts/profileart/a3d-lenses.mjs`);
  const DIST = 4.6, CYC = 0.78; const zs = []; for (let o = 0; o < W * H; o++) { if (!cover[o] || NRM[o * 3 + 2] < 0.4 || TD[o * 3] + TD[o * 3 + 1] + TD[o * 3 + 2] >= 150) continue; if (Math.hypot(POS[o * 3] - (LJ.L[0] + LJ.R[0]) / 2, POS[o * 3 + 1] - LJ.L[1]) < 0.09) zs.push(POS[o * 3 + 2]); }
  zs.sort((a, b) => a - b); const z = zs.length ? zs[zs.length >> 1] : 0.12, k = (DIST - z) / DIST;
  lenses = [LJ.L, LJ.R].map((c) => [c[0] * k, CYC + (c[1] - CYC) * k]); console.log('lens centres (render, z', z.toFixed(3) + ')', lenses.map((l) => l.map((v) => +v.toFixed(4)))); }
const inLens = (o) => NRM[o * 3 + 2] > 0.15 && POS[o * 3 + 2] > 0.05 && lensDisc.some((l) => Math.hypot((POS[o * 3] - l.c[0]) / l.rx, (POS[o * 3 + 1] - l.c[1]) / l.ry) < 1);
const aL = an.lensL, aR = an.lensR;
let proj, projXY = null, mode = 'lenses';
const cal = S.calibration; let mx0 = 1e9, mx1 = -1e9; for (let o = 0; o < W * H; o++) if (cover[o]) { mx0 = Math.min(mx0, POS[o * 3]); mx1 = Math.max(mx1, POS[o * 3]); }
const globalProj = (o) => [cal.cx + (POS[o * 3] - (mx0 + mx1) / 2) * cal.sx, cal.by - POS[o * 3 + 1] * cal.sy];
let sc = 0; if (lenses.length === 2 && comps[1].length >= 40) { const dxm = lenses[1][0] - lenses[0][0], dxa = aR.cx - aL.cx; sc = dxa / dxm; }
if (sc && Math.abs(sc / cal.sx - 1) < 0.2) {
  const ctrM = [(lenses[0][0] + lenses[1][0]) / 2, (lenses[0][1] + lenses[1][1]) / 2], ctrA = [(aL.cx + aR.cx) / 2, (aL.cy + aR.cy) / 2];
  const proj0 = (o) => [ctrA[0] + (POS[o * 3] - ctrM[0]) * sc, ctrA[1] - (POS[o * 3 + 1] - ctrM[1]) * sc];
  // per-lens residual: the 3D head is not the painting (the lenses differ a little in size / height), so the similarity is corrected by the offset that puts EACH lens centre exactly on its anchor,
  // blended by the texel's x between the two lenses (outside them the nearer lens's offset): brow accents and lashes then sit on their lens on both sides.
  const p0L = [ctrA[0] + (lenses[0][0] - ctrM[0]) * sc, ctrA[1] - (lenses[0][1] - ctrM[1]) * sc], p0R = [ctrA[0] + (lenses[1][0] - ctrM[0]) * sc, ctrA[1] - (lenses[1][1] - ctrM[1]) * sc];
  const rL = [aL.cx - p0L[0], aL.cy - p0L[1]], rR = [aR.cx - p0R[0], aR.cy - p0R[1]]; console.log('lens residual px', rL.map((v) => +v.toFixed(1)), rR.map((v) => +v.toFixed(1)));
  const ON = process.env.A3D_LENSRES !== '0';
  projXY = (mx, my) => { const p = [ctrA[0] + (mx - ctrM[0]) * sc, ctrA[1] - (my - ctrM[1]) * sc]; if (!ON) return p; const t = Math.min(1, Math.max(0, (mx - lenses[0][0]) / (lenses[1][0] - lenses[0][0]))); return [p[0] + rL[0] + (rR[0] - rL[0]) * t, p[1] + rL[1] + (rR[1] - rL[1]) * t]; };
  proj = (o) => projXY(POS[o * 3], POS[o * 3 + 1]);
} else { mode = 'global'; proj = globalProj; }
console.log('projection', mode, 'lenses', lenses.map((l) => l.map((v) => +v.toFixed(3))), 'sizes', comps.slice(0, 3).map((c) => c.length), 'scale px/unit', sc.toFixed(1), 'global', cal.sx.toFixed(1));
// A3D_SYM: grazing / seam texels count too (the hamster's left brow lost a wedge where the shading normal at a UV seam is < 0.3); the z-buffer still rejects hidden texels
const NZ = +(process.env.A3D_NZ ?? (process.env.A3D_SYM === '1' ? 0.05 : 0.3));
// ---- 2. visibility (z-buffer in image space) for front-facing texels of the head band
const ZB = new Float32Array(AW * AH).fill(-1e9); const px = new Int32Array(W * H).fill(-1);
for (let o = 0; o < W * H; o++) { if (!cover[o] || NRM[o * 3 + 2] < Math.min(0.2, NZ)) continue; const [x, y] = proj(o); const xi = Math.round(x), yi = Math.round(y); if (xi < 0 || yi < 0 || xi >= AW || yi >= AH) continue; px[o] = yi * AW + xi; if (POS[o * 3 + 2] > ZB[px[o]]) ZB[px[o]] = POS[o * 3 + 2]; }
const headMin = (lenses.length === 2 ? Math.min(lenses[0][1], lenses[1][1]) : 0.8) - 0.2;
const eligible = (o) => px[o] >= 0 && NRM[o * 3 + 2] > NZ && POS[o * 3 + 1] > headMin && POS[o * 3 + 2] >= ZB[px[o]] - 0.03;
// ---- 2c. cheek fit (env A3D_CHEEKFIT=1; cat): the 2D cheek anchors (art frame) land beside the 3D blush when the model's face is not the painting's (the cat's right swirl sat 0.03 units too far out,
// the left 0.02 too high, i.e. the two swirls were not mirror images). The blush region of the 3D mask (maskC R > 0.5, front-facing) gives where the cheeks really are; the two centroids are mirrored about
// the face midline (mean x) at their mean height, so the swirls / blush sprites / cheek clean-up are symmetric and on the blush, and are projected with the same lens-calibrated map.
let fitM = null;
if ((process.env.A3D_CHEEKFIT === '1' || SYM) && projXY && an.blush) {
  const mc = await sharp(`${outDir}/${animal}.maskC.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const MS = mc.info.width, FS = W / MS;
  const wbl = (o) => mc.data[((((o / W) | 0) / FS | 0) * MS + (((o % W) / FS) | 0)) * 3] / 255; const mid = (lenses[0][0] + lenses[1][0]) / 2; const acc = [[0, 0, 0], [0, 0, 0]];
  for (let o = 0; o < W * H; o++) { if (!eligible(o) || wbl(o) < 0.5) continue; const a = acc[POS[o * 3] < mid ? 0 : 1]; a[0] += POS[o * 3]; a[1] += POS[o * 3 + 1]; a[2]++; }
  if (acc[0][2] > 100 && acc[1][2] > 100) { const xl = acc[0][0] / acc[0][2], xr = acc[1][0] / acc[1][2], ym = (acc[0][1] / acc[0][2] + acc[1][1] / acc[1][2]) / 2, xm = (xl + xr) / 2, d = (xr - xl) / 2;
    fitM = { xm, d, ym, xl, xr, yl: acc[0][1] / acc[0][2], yr: acc[1][1] / acc[1][2] }; const was = an.blush.map((b) => [b.cx, b.cy]); if (process.env.A3D_CHEEKFIT === '1') for (const [i, sgn] of [[0, -1], [1, 1]]) { const [x, y] = projXY(xm + sgn * d, ym); an.blush[i] = { ...an.blush[i], cx: +x.toFixed(1), cy: +y.toFixed(1) }; }
    console.log('cheek fit: anchors', JSON.stringify(was), '->', JSON.stringify(an.blush.map((b) => [b.cx, b.cy])), 'model mirror x', xm.toFixed(3), 'half-gap', d.toFixed(3), 'y', ym.toFixed(3)); } }
// ---- 2d. mirror-symmetric sprite frame (A3D_SYM=1): lens centres / spacing from the 3D model, level (no tilt), blush anchors from the cheek fit (model space) or the mean of the art's two cheeks
let projS = proj, anS = an;
if (SYM && projXY) {
  // lens line: the measured render centres (a3d-lenses.json), mapped by the pure similarity; the model's own head tilt (the rabbit's is 2 deg) is kept as a rigid rotation of the whole pair, the painting's tilt / per-lens residual is not
  const ctrM = [(lenses[0][0] + lenses[1][0]) / 2, (lenses[0][1] + lenses[1][1]) / 2], aC = [(aL.cx + aR.cx) / 2, (aL.cy + aR.cy) / 2], dA = (aR.cx - aL.cx) / 2;
  const mapS = (mx, my) => [aC[0] + (mx - ctrM[0]) * sc, aC[1] - (my - ctrM[1]) * sc]; projS = (o) => mapS(POS[o * 3], POS[o * 3 + 1]);
  const pL = mapS(lenses[0][0], lenses[0][1]), pR = mapS(lenses[1][0], lenses[1][1]), th = Math.atan2(pR[1] - pL[1], pR[0] - pL[0]), co = Math.cos(th), si = Math.sin(th); void dA;
  anS = { ...an, lensL: { cx: pL[0], cy: pL[1] }, lensR: { cx: pR[0], cy: pR[1] } };
  // blush pair: the two cheek centres in the lens-aligned frame (x along the lens line, y down the face), mirrored: outward distance = mean, height = mean
  const toF = (p) => { const dx = p[0] - aC[0], dy = p[1] - aC[1]; return [dx * co + dy * si, -dx * si + dy * co]; }, fromF = (u, v) => [aC[0] + u * co - v * si, aC[1] + u * si + v * co];
  if (an.blush) { const r = (an.blush[0].r + an.blush[1].r) / 2; let qL, qR;
    if (fitM) { qL = toF(mapS(fitM.xl, fitM.yl)); qR = toF(mapS(fitM.xr, fitM.yr)); } else { qL = toF([an.blush[0].cx, an.blush[0].cy]); qR = toF([an.blush[1].cx, an.blush[1].cy]); }
    const u = (-qL[0] + qR[0]) / 2, v = (qL[1] + qR[1]) / 2; anS.blush = [-1, 1].map((sg) => { const [x, y] = fromF(sg * u, v); return { ...an.blush[0], cx: +x.toFixed(1), cy: +y.toFixed(1), r }; }); }
  console.log('sym frame: lens', JSON.stringify([anS.lensL, anS.lensR].map((l) => [+l.cx.toFixed(1), +l.cy.toFixed(1)])), 'tilt deg', +(th * 180 / Math.PI).toFixed(2), 'blush', JSON.stringify(anS.blush?.map((b) => [b.cx, b.cy, b.r])), fitM ? 'cheek fit' : 'art cheeks mirrored');
}
// ---- 2b. colour match: the 3D albedo is not the art (Tripo re-bakes the painting), so a fur fill taken from the art would show as a lighter / darker disc.
// F = the visible 3D texels splatted into the art frame (nearest, head band only); offset = smooth (F - art) measured away from the patch, added to the patch colours.
const F = new Float32Array(AW * AH * 3), FV = new Float32Array(AW * AH);
for (let o = 0; o < W * H; o++) { if (!eligible(o)) continue; const i = px[o]; F[i * 3] = TD[o * 3]; F[i * 3 + 1] = TD[o * 3 + 1]; F[i * 3 + 2] = TD[o * 3 + 2]; FV[i] = 1; }
const boxBlur = (src, ch, r, passes = 3) => { let a = src; for (let ps = 0; ps < passes; ps++) { const t = new Float32Array(a.length), o2 = new Float32Array(a.length); for (let y = 0; y < AH; y++) { const row = y * AW; for (let c = 0; c < ch; c++) { let acc = 0; for (let x = -r; x <= r; x++) acc += a[(row + Math.min(AW - 1, Math.max(0, x))) * ch + c]; for (let x = 0; x < AW; x++) { t[(row + x) * ch + c] = acc / (2 * r + 1); acc += a[(row + Math.min(AW - 1, x + r + 1)) * ch + c] - a[(row + Math.max(0, x - r)) * ch + c]; } } } for (let x = 0; x < AW; x++) for (let c = 0; c < ch; c++) { let acc = 0; for (let y = -r; y <= r; y++) acc += t[(Math.min(AH - 1, Math.max(0, y)) * AW + x) * ch + c]; for (let y = 0; y < AH; y++) { o2[(y * AW + x) * ch + c] = acc / (2 * r + 1); acc += t[(Math.min(AH - 1, y + r + 1) * AW + x) * ch + c] - t[(Math.max(0, y - r) * AW + x) * ch + c]; } } a = o2; } return a; };
// ---- 3. per look: image-space layers, then sampled into the atlas
const namesById = ['fixed', 'robe', 'trim', 'boot', 'ear', 'forehead', 'cheek', 'blush', 'tail'];
const sample = (img, ch, x, y) => { const x0 = Math.floor(x - 0.5), y0 = Math.floor(y - 0.5), fx = x - 0.5 - x0, fy = y - 0.5 - y0; const out = new Float64Array(ch); for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const xx = Math.min(AW - 1, Math.max(0, x0 + i)), yy = Math.min(AH - 1, Math.max(0, y0 + j)), w = (i ? fx : 1 - fx) * (j ? fy : 1 - fy); for (let c = 0; c < ch; c++) out[c] += w * img[(yy * AW + xx) * ch + c]; } return out; };
// sprite layers (thin brows / lashes) are sampled with a 5-tap alpha-weighted footprint (+-SSR art px): where the model's UV density is low (stretched islands, e.g. the hamster's left brow) a one-texel-wide line fell between texel centres and showed as a gap
const SSR = +(process.env.A3D_SSR ?? 0);
const sampleSS = (img, x, y) => { if (!SSR) return sample(img, 4, x, y); const o = new Float64Array(4); let aw = 0; for (const [dx, dy] of [[0, 0], [SSR, 0], [-SSR, 0], [0, SSR], [0, -SSR]]) { const t = sample(img, 4, x + dx, y + dy); o[3] += t[3]; aw += t[3]; for (let c = 0; c < 3; c++) o[c] += t[c] * t[3]; } if (aw > 1e-6) for (let c = 0; c < 3; c++) o[c] /= aw; o[3] /= 5; return o; };
const meta = {}; const ref = 'sakura'; // the patch colours are fur fills (member-colour independent); any colour does
for (const look of LOOK_IDS) {
  const fix = fixesOf(data, look); const tints = tintsFor(animal, ref);
  const rec00 = recolourPixels(base.rgba, AW, AH, base.labels, statsArray(animal), lookTints(an, fix, tints));
  const rec0 = cleanCheeks(rec00, AW, AH, base.labels, an, fix); const rec = fix.lashOff ? eraseLashes(rec0, AW, AH, an) : rec0;
  // patch: pixels the clean-up changed (vs plain recolour with the same tints), soft edge
  const pa = new Float32Array(AW * AH); for (let i = 0; i < AW * AH; i++) { const d = Math.abs(rec[i * 4] - rec00[i * 4]) + Math.abs(rec[i * 4 + 1] - rec00[i * 4 + 1]) + Math.abs(rec[i * 4 + 2] - rec00[i * 4 + 2]); pa[i] = d > 8 ? 1 : 0; }
  const pab = await sharp(Buffer.from(pa.map((v) => v * 255)), { raw: { width: AW, height: AH, channels: 1 } }).blur(1.6).toColourspace('b-w').raw().toBuffer();
  // offset field: (F - art) over valid pixels outside the patch, blurred and normalised
  const Dn = new Float32Array(AW * AH * 3), Dv = new Float32Array(AW * AH); for (let i = 0; i < AW * AH; i++) { if (!FV[i] || pab[i] > 12) continue; const dk = base.rgba[i * 4] + base.rgba[i * 4 + 1] + base.rgba[i * 4 + 2]; if (dk < 200) continue; Dn[i * 3] = F[i * 3] - rec00[i * 4]; Dn[i * 3 + 1] = F[i * 3 + 1] - rec00[i * 4 + 1]; Dn[i * 3 + 2] = F[i * 3 + 2] - rec00[i * 4 + 2]; Dv[i] = 1; }
  const Db = boxBlur(Dn, 3, 14), Dvb = boxBlur(Dv, 1, 14);
  for (let i = 0; i < AW * AH; i++) if (pab[i] > 2 && Dvb[i] > 0.02) { for (let c = 0; c < 3; c++) rec[i * 4 + c] = Math.min(255, Math.max(0, rec[i * 4 + c] + Db[i * 3 + c] / Dvb[i])); }
  const pl = placementsFor(anS, data.looks[look]); const isTinted = (p) => p.tint && !['pink'].includes(p.tint);
  const fixedPl = pl.filter((p) => !isTinted(p)), tintPl = pl.filter(isTinted);
  const tintNames = [...new Set(tintPl.map((p) => p.tint))]; if (tintNames.length > 1) throw new Error(`${animal} ${look}: more than one tinted layer ${tintNames}`);
  const solve = (placements, tintsObj) => { const mk = (v) => { const c = new Uint8ClampedArray(AW * AH * 4); for (let i = 0; i < AW * AH; i++) { c[i * 4] = c[i * 4 + 1] = c[i * 4 + 2] = v; c[i * 4 + 3] = 255; } return c; };
    const k = compositePlacements(mk(0), AW, AH, placements, sprites, data.ppu, tintsObj), w = compositePlacements(mk(255), AW, AH, placements, sprites, data.ppu, tintsObj);
    const out = new Float32Array(AW * AH * 4); for (let i = 0; i < AW * AH; i++) { const al = 1 - (w[i * 4] - k[i * 4] + w[i * 4 + 1] - k[i * 4 + 1] + w[i * 4 + 2] - k[i * 4 + 2]) / (3 * 255); const a = Math.min(1, Math.max(0, al)); out[i * 4 + 3] = a; if (a > 0.003) { out[i * 4] = Math.min(255, k[i * 4] / a); out[i * 4 + 1] = Math.min(255, k[i * 4 + 1] / a); out[i * 4 + 2] = Math.min(255, k[i * 4 + 2] / a); } } return out; };
  const fx = solve(fixedPl, {});
  const tx = tintPl.length ? solve(tintPl, {}) : null; // grey sprite colour, alpha
  const A_ = Buffer.alloc(W * H * 4), B_ = Buffer.alloc(W * H * 4); let nA = 0, nB = 0;
  for (let o = 0; o < W * H; o++) {
    if (!eligible(o)) continue; const [x, y] = proj(o);
    const [xs, ys] = projS(o); const p = sample(rec, 4, x, y), pm = sample(pab, 1, x, y)[0] / 255, f = sampleSS(fx, xs, ys);
    // layer A = the patch (rec, alpha pm) under the fixed sprites (f, alpha fa): source-over, straight alpha out
    const glass = TD[o * 3] + TD[o * 3 + 1] + TD[o * 3 + 2] < 210 || inLens(o); // never paint a fur fill over the sunglasses (a few px of registration error between the 2D art and the model)
    const fa = f[3] > 0.003 ? f[3] : 0, pmv = pm > 0.02 && !glass ? pm : 0; const a = fa + pmv * (1 - fa);
    if (a > 0.003) { const k = 1 / a; A_[o * 4] = Math.round(Math.min(255, (f[0] * fa + p[0] * pmv * (1 - fa)) * k)); A_[o * 4 + 1] = Math.round(Math.min(255, (f[1] * fa + p[1] * pmv * (1 - fa)) * k)); A_[o * 4 + 2] = Math.round(Math.min(255, (f[2] * fa + p[2] * pmv * (1 - fa)) * k)); A_[o * 4 + 3] = Math.round(a * 255); nA++; }
    if (tx) { const t = sampleSS(tx, xs, ys); if (t[3] > 0.003) { B_[o * 4] = Math.round(t[0]); B_[o * 4 + 1] = Math.round(t[0]); B_[o * 4 + 2] = Math.round(t[0]); B_[o * 4 + 3] = Math.round(t[3] * 255); nB++; } }
  }
  // dilate 2 px so bilinear filtering / mips do not pull transparent black in at the edges
  const dil = (buf) => { const out = Buffer.from(buf); for (let it = 0; it < 2; it++) { const src = Buffer.from(out); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = y * W + x; if (src[o * 4 + 3]) continue; for (const q of [o - 1, o + 1, o - W, o + W]) if (src[q * 4 + 3]) { out[o * 4] = src[q * 4]; out[o * 4 + 1] = src[q * 4 + 1]; out[o * 4 + 2] = src[q * 4 + 2]; break; } } } return out; };
  // opaque RGB PNGs (no alpha channel: iOS Safari premultiplies alpha PNGs on decode and loses the colour under low / zero alpha): A = colour (top) over alpha as grey (bottom), 1024 x 2048; B = R shading, G alpha, B 0
  const dA = dil(A_), stack = Buffer.alloc(W * H * 2 * 3); for (let o = 0; o < W * H; o++) { stack[o * 3] = dA[o * 4]; stack[o * 3 + 1] = dA[o * 4 + 1]; stack[o * 3 + 2] = dA[o * 4 + 2]; const q = (W * H + o) * 3; stack[q] = stack[q + 1] = stack[q + 2] = dA[o * 4 + 3]; }
  await sharp(stack, { raw: { width: W, height: H * 2, channels: 3 } }).png({ compressionLevel: 9 }).toFile(`${outDir}/${animal}.look-${look}.A.png`);
  if (tx) { const dB = dil(B_), rg = Buffer.alloc(W * H * 3); for (let o = 0; o < W * H; o++) { rg[o * 3] = dB[o * 4]; rg[o * 3 + 1] = dB[o * 4 + 3]; } await sharp(rg, { raw: { width: W, height: H, channels: 3 } }).png({ compressionLevel: 9 }).toFile(`${outDir}/${animal}.look-${look}.B.png`); }
  meta[look] = { projection: mode, tint: tintNames[0] ?? null, texelsA: nA, texelsB: nB, fixes: fix };
  console.log(look, 'A', nA, 'B', nB, 'tint', tintNames[0] ?? '-');
}
// blush-off looks: the colour of the fur AROUND the blush / cheek region, measured on the 3D albedo (the 2D constant is the painting's fur; Tripo's re-bake differs). Ring = 3..12 texels outside the blush
// weight, not cheek, front-facing, light (no outline / whisker / glass): mean in OKLab -> { L, C, h } (null without a blush region).
let blushFur = null;
{ const mc = await sharp(`${outDir}/${animal}.maskC.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true }), mb = await sharp(`${outDir}/${animal}.maskB.png`).removeAlpha().raw().toBuffer(); const MS = mc.info.width, F = W / MS;
  const wb = (o) => mc.data[((((o / W) | 0) / F | 0) * MS + (((o % W) / F) | 0)) * 3] / 255, wc = (o) => mb[((((o / W) | 0) / F | 0) * MS + (((o % W) / F) | 0)) * 3 + 2] / 255;
  const bl = new Uint8Array(W * H); let nb = 0; for (let o = 0; o < W * H; o++) if (cover[o] && wb(o) > 0.5) { bl[o] = 1; nb++; }
  if (nb > 150) { const near = (r) => { let cur = bl.slice(); for (let it = 0; it < r; it++) { const nx = cur.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = y * W + x; if (!cur[o] && (cur[o - 1] || cur[o + 1] || cur[o - W] || cur[o + W])) nx[o] = 1; } cur = nx; } return cur; }; const n3 = near(3), n12 = near(12);
    let sl = 0, sa = 0, sb = 0, n = 0; for (let o = 0; o < W * H; o++) { if (!cover[o] || !n12[o] || n3[o] || NRM[o * 3 + 2] < 0.3 || wc(o) > 0.2 || wb(o) > 0.05) continue; if (TD[o * 3] + TD[o * 3 + 1] + TD[o * 3 + 2] < 330) continue; const q = rgbToOklab(TD[o * 3], TD[o * 3 + 1], TD[o * 3 + 2]); sl += q[0]; sa += q[1]; sb += q[2]; n++; }
    if (n > 60) blushFur = { L: +(sl / n).toFixed(4), C: +(Math.hypot(sa, sb) / n).toFixed(4), h: +((((Math.atan2(sb, sa) * 180) / Math.PI) + 360) % 360).toFixed(2) }; console.log('blush fur (3D ring)', JSON.stringify(blushFur), 'from', n, 'texels'); } }
writeFileSync(`${outDir}/${animal}.looks.json`, JSON.stringify({ animal, projection: mode, lensesModel: lenses, scale: sc, blushFur, looks: meta }, null, 1));
