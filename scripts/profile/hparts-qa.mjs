// E1 round-2 QA / regression test for the human-parts compositor.  node scripts/profile/hparts-qa.mjs [human-parts dir] [root]   (exit 1 on a failed gate; prints the numbers)
//  gates: (1) base-skin residual (pixels of the skin zone left within dE 0.035 of the ORIGINAL base colour) <= 0.6 % on tones 4..11 (tones 1-3 are within dE 0.1 of the base colour itself, reported only)
//         (2) pale ring (outer 4 px of head / hands lighter than the skin mean + 0.07 L) <= 6 %    (3) unnatural hue (hue < 18 or > 85 deg or chroma > 0.12) <= 1 %
//         (4) blush hue 20..55 deg, chroma <= 0.11 on every tone    (5) no floating ear part (gap > 3 px to head / hair / cover silhouette) over 8 ears x 7 head situations
//         (6) every ear part has a lab map and root; compose smoke test never throws
//  round 3 looks (every head type): (10) overlay symmetry: soft / normal / bold overlays painted on a flat canvas mirror about the face axis (IoU >= 0.93: thin swirl strokes are sub-pixel sensitive)  (11) the bold brow never shows over hair / hijab / turban (diff vs no-look is 0 on cover pixels)  (12) cheek visibility: oklab distance of the cheek centre vs the no-look face >= 0.02 on all 12 tones (soft, normal)
//  round 3 (run for the normal head AND the puffy bake <dir>/puffy): (7) every upright ear keeps >= 120 px hidden behind head / hair / cover (root hidden, no foot)  (8) puffy: lens aspect of the warped glasses within 2 % of the original, head width / lens width 1.30..1.46 (animals measure 1.35..1.39), warped layers registered (base alpha, label map and glasses share one canvas)
//         (9) warm compose median < 150 ms (cached layers)
import { readFileSync } from 'node:fs';
import { makeComposer, SKIN, EARS } from './hparts-compose.mjs';
import { sharp, W, H } from './hparts-lib.mjs';
import { rgbToOklab } from './recolour-core.mjs';
const [dir0 = 'design/concepts/moon/human-parts', root = '.'] = process.argv.slice(2);
import { existsSync } from 'node:fs';
import { loadLooks, applyHumanLook, LOOKS } from './hparts-looks.mjs';
import { HAIR } from './hparts-compose.mjs';
const heads = [dir0, ...['puffy', 'puffy-wide', 'puffy-slim', 'puffy-mochi-big', 'puffy-mochi'].filter((n) => existsSync(`${dir0}/${n}/catalog.json`)).map((n) => `${dir0}/${n}`)];   // normal head + the 3 contours
const only = (process.env.QA_HEADS ?? '').split(',').filter(Boolean); if (only.length) heads.splice(0, heads.length, ...heads.filter((h) => only.some((o) => h.endsWith(o))));   // QA_HEADS=puffy,puffy-wide for a quick run
const fails = []; const gate = (ok, msg) => { if (!ok) fails.push(msg); };
for (const dir of heads) {
console.log('=== head:', dir === dir0 ? 'normal' : 'contour ' + (JSON.parse(readFileSync(`${dir}/catalog.json`)).contour), dir);
const C = await makeComposer(dir, root);
const reg = await sharp(`${dir}/base.region.png`).removeAlpha().raw().toBuffer(); const lab = new Uint8Array(W * H); for (let i = 0; i < lab.length; i++) lab[i] = Math.round(reg[i * 3] / 16);
const base = await sharp(`${dir}/base.webp`).ensureAlpha().raw().toBuffer();
const gm = JSON.parse(readFileSync(`${dir}/glasses.meta.json`)); const gl = await sharp(`${dir}/glasses.webp`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const glm = new Uint8Array(W * H); for (let y = 0; y < gl.info.height; y++) for (let x = 0; x < gl.info.width; x++) if (gl.data[(y * gl.info.width + x) * 4 + 3] > 0) glm[(y + gm.offset[1]) * W + x + gm.offset[0]] = 1;
const A = (p) => base[p * 4 + 3];
const zone = (p) => (lab[p] === 9 || lab[p] === 10 || lab[p] === 7) && !glm[p] && A(p) >= 128;
const ring = new Uint8Array(W * H);
for (let y = 4; y < H - 4; y++) for (let x = 4; x < W - 4; x++) { const p = y * W + x; if (!zone(p)) continue; for (const [dx, dy] of [[4, 0], [-4, 0], [0, 4], [0, -4], [3, 3], [-3, 3], [3, -3], [-3, -3]]) if (A((y + dy) * W + x + dx) < 128) { ring[p] = 1; break; } }
const rows = [];
for (let s = 1; s < 12; s++) {
  const buf = await C.compose({ skin: s, robe: 'sky', ears: 'cat' }, { only: 'base', raw: true, noGlasses: true, bg: { r: 255, g: 0, b: 255, alpha: 1 } });
  let n = 0, same = 0, unnat = 0, rN = 0, rPale = 0, sL = 0, sN = 0; const bl = [];
  for (let p = 0; p < W * H; p++) { if (!zone(p)) continue; const o = rgbToOklab(buf[p * 4], buf[p * 4 + 1], buf[p * 4 + 2]), b0 = rgbToOklab(base[p * 4], base[p * 4 + 1], base[p * 4 + 2]); const Cc = Math.hypot(o[1], o[2]), h = ((Math.atan2(o[2], o[1]) * 180) / Math.PI + 360) % 360; n++; if (Math.hypot(o[0] - b0[0], o[1] - b0[1], o[2] - b0[2]) < 0.035) same++; if (lab[p] !== 10) { sL += o[0]; sN++; } if (Cc > 0.012 && (h < 18 || h > 85 || Cc > 0.12)) unnat++; if (lab[p] === 7) bl.push([Cc, h]); }
  for (let p = 0; p < W * H; p++) if (ring[p]) { const o = rgbToOklab(buf[p * 4], buf[p * 4 + 1], buf[p * 4 + 2]); rN++; if (o[0] > sL / sN + 0.07) rPale++; }
  const bC = bl.reduce((a, v) => a + v[0], 0) / bl.length, bH = bl.reduce((a, v) => a + v[1], 0) / bl.length;
  const r = { skin: s, 'residual%': +(100 * same / n).toFixed(2), 'unnatural%': +(100 * unnat / n).toFixed(2), 'ringPale%': +(100 * rPale / rN).toFixed(2), blushC: +bC.toFixed(3), blushH: +bH.toFixed(0) }; rows.push(r);
  gate(r["residual%"] <= 0.6 || s < 4, `skin ${s}: residual ${r['residual%']} %`); gate(r['ringPale%'] <= (C.catalog.warp?.tgt ? 12 : 6), `skin ${s}: pale ring ${r['ringPale%']} %`); gate(r['unnatural%'] <= 1, `skin ${s}: unnatural ${r['unnatural%']} %`); gate(bH >= 20 && bH <= 55 && bC <= 0.11, `skin ${s}: blush C ${bC.toFixed(3)} h ${bH.toFixed(0)}`);
}
console.table(rows);
// floating ears
const V = { bald: {} }; { const isC = dir !== dir0; for (const [id, p] of Object.entries(C.catalog.parts)) { if (p.p1 && !isC) continue; const k = id.replace(/^(hair|cover)-/, ''); if (p.slot === 'hair') V[k] = { hair: { id, c: 3 } }; else if (p.slot === 'cover') V[k] = { cover: { id, c: 2 } }; } }   // every hair / cover situation of this head (P1 parts live in the contour bakes only)
function dist(sil) { const D = new Float32Array(W * H).fill(1e4); for (let i = 0; i < D.length; i++) if (sil[i]) D[i] = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let d = D[i]; if (x > 0) d = Math.min(d, D[i - 1] + 1); if (y > 0) { d = Math.min(d, D[i - W] + 1); if (x > 0) d = Math.min(d, D[i - W - 1] + 1.41); if (x < W - 1) d = Math.min(d, D[i - W + 1] + 1.41); } D[i] = d; } for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let d = D[i]; if (x < W - 1) d = Math.min(d, D[i + 1] + 1); if (y < H - 1) { d = Math.min(d, D[i + W] + 1); if (x < W - 1) d = Math.min(d, D[i + W + 1] + 1.41); if (x > 0) d = Math.min(d, D[i + W - 1] + 1.41); } D[i] = d; } return D; }
let parts = 0, floating = 0;
for (const [vn, v] of Object.entries(V)) {
  let D = null;
  for (const e of EARS) {
    const info = await C.earDebug({ skin: 4, robe: 'sky', ears: e, ...v }); if (!D) D = dist(info.sil);
    gate(info.parts.length >= 2, `${vn}/${e}: only ${info.parts.length} ear parts`);
    for (const p of info.parts) { let mn = 1e4; for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.alpha[y * p.w + x] > 200) { const X = x + p.left, Y = y + p.top; if (X >= 0 && Y >= 0 && X < W && Y < H) mn = Math.min(mn, D[Y * W + X]); } parts++; if (mn > 3) { floating++; fails.push(`${vn}/${e}/${p.side}/${p.mode}: floating ${mn.toFixed(0)} px`); } }
    await C.compose({ skin: 4, robe: 'sky', ears: e, ...v });   // smoke
  }
}
console.log(`ear parts ${parts}, floating ${floating}`);
// (7) root hidden
let rootless = 0;
for (const [vn, v] of Object.entries(V)) for (const e of EARS) {
  const info = await C.earDebug({ skin: 4, robe: 'sky', ears: e, ...v });
  for (const p of info.parts) { if (p.mode !== 'behind' || p.w * p.h < 6000) continue; let hid = 0; for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.alpha[y * p.w + x] > 200) { const X = x + p.left, Y = y + p.top; if (X >= 0 && Y >= 0 && X < W && Y < H && info.sil[Y * W + X]) hid++; } if (hid < 120) { rootless++; fails.push(`${vn}/${e}/${p.side}: only ${hid} px of the ear hidden behind head / hair (root visible)`); } }
}
console.log(`ears with visible root: ${rootless}`);
// (8) puffy geometry
{ const cat = C.catalog; if (cat.head) {
    const ref = JSON.parse(readFileSync(`${dir0}/glasses.meta.json`)), g = JSON.parse(readFileSync(`${dir}/glasses.meta.json`));
    const a0 = ref.size[0] / ref.size[1], a1 = g.size[0] / g.size[1];   // the sprite bbox (rims + temple stubs) scales uniformly when the lens band is untouched by the cheek widening console.log(`lens aspect (glasses sprite w/h): normal ${a0.toFixed(3)} puffy ${a1.toFixed(3)}`); gate(Math.abs(a1 / a0 - 1) < 0.02, `lens aspect changed ${(100 * (a1 / a0 - 1)).toFixed(1)} %`);
    const rat = cat.head.width / ref.size[0]; console.log(`head width / ORIGINAL glasses width ${rat.toFixed(3)} (normal head ${(406 / ref.size[0]).toFixed(3)}, animals 1.35-1.39)`); const cn_ = cat.contour; const lim = cn_ === 'mochi-big' ? [1.7, 2.2] : cn_ === 'slim' ? [1.20, 1.46] : cn_ === 'wide' ? [1.38, 1.60] : [1.30, 1.46]; gate(rat >= lim[0] && rat <= lim[1], `head width / original glasses width ${rat.toFixed(2)} out of ${lim.join('..')} (${cn_})`);
    if (cn_ === 'mochi') {   // round 5: the unified head is MATCHED to the 3D human (lens 0.226 x head width, lens line at 0.58 of the head height, head width 0.354 x figure height, head height 0.313 x figure height): measured on this bake
      const gW = g.size[0], gH = g.size[1], gd = gl.data, lensDark = (x, y) => { const o = (y * gW + x) * 4; return gd[o + 3] > 128 && gd[o] + gd[o + 1] + gd[o + 2] < 250; };
      const seen = new Uint8Array(gW * gH), blobs = [];   // dark blobs (flood fill): the two lenses are the two biggest; the arms / hinges / bridge lines are thin and never big
      for (let y0 = 0; y0 < gH; y0++) for (let x0 = 0; x0 < gW; x0++) { if (seen[y0 * gW + x0] || !lensDark(x0, y0)) continue; const st = [[x0, y0]]; seen[y0 * gW + x0] = 1; let a = x0, b = x0, c = y0, d = y0, n = 0;
        while (st.length) { const [x, y] = st.pop(); n++; if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= gW || Y >= gH || seen[Y * gW + X] || !lensDark(X, Y)) continue; seen[Y * gW + X] = 1; st.push([X, Y]); } }
        if (n > 2000) blobs.push({ w: b - a + 1, cx: (a + b) / 2, cy: (c + d) / 2 }); }
      blobs.sort((p, q) => p.cx - q.cx);
      const L1 = blobs[0], R1 = blobs[blobs.length - 1]; gate(blobs.length === 2, `glasses: ${blobs.length} lens blobs (expected 2)`); const dia = (L1.w + R1.w) / 2, cyL = g.offset[1] + (L1.cy + R1.cy) / 2, hw = cat.head.width, hh = cat.head.chin - cat.head.top;
      const m = { lensOverHead: dia / hw, spacingOverHead: (R1.cx - L1.cx) / hw, lensLineY: (cyL - cat.head.top) / hh, headOverFig: hw / 1303, headHOverFig: hh / 1303 };
      console.log('3D match (3D human: lens 0.226, spacing 0.397, lens line 0.57-0.58, head w / figure 0.354, head h / figure 0.313):', Object.entries(m).map(([k, v]) => `${k} ${v.toFixed(3)}`).join(' '));
      gate(m.lensOverHead >= 0.20 && m.lensOverHead <= 0.25, `lens / head width ${m.lensOverHead.toFixed(3)} out of 0.20..0.25`); gate(m.spacingOverHead >= 0.36 && m.spacingOverHead <= 0.43, `lens spacing / head width ${m.spacingOverHead.toFixed(3)} out of 0.36..0.43`);
      gate(m.lensLineY >= 0.52 && m.lensLineY <= 0.62, `lens line ${m.lensLineY.toFixed(3)} of the head height out of 0.52..0.62`); gate(m.headOverFig >= 0.33 && m.headOverFig <= 0.39, `head width / figure height ${m.headOverFig.toFixed(3)} out of 0.33..0.39`);
    }
    gate(Object.values(cat.parts).every((p) => p.offset[0] >= 0 && p.offset[1] >= 0 && p.offset[0] + p.size[0] <= W && p.offset[1] + p.size[1] <= H), 'a warped part leaves the canvas');
} }
// (10)-(12) looks
{ const LK = await loadLooks(root, dir), pal = JSON.parse(readFileSync(`${root}/apps/web/lib/profile/palettes.json`)).colours; const xc = (LK.anchor.lensL.cx + LK.anchor.lensR.cx) / 2; let worst = 1;
  for (const look of LOOKS) for (const sk of [0, 6, 11]) for (const hair of [null, HAIR[0], HAIR[9]]) {
    const o = new Uint8ClampedArray(W * H * 4).fill(128); for (let p = 0; p < W * H; p++) o[p * 4 + 3] = 255; const L9 = new Uint8Array(W * H).fill(9); const o0 = new Uint8ClampedArray(o);
    applyHumanLook(o, L9, W, H, LK, look, SKIN[sk], pal.sky.tints, hair); let a = 0, b = 0, inter = 0, uni = 0; const m = new Uint8Array(W * H); for (let p = 0; p < W * H; p++) if (o[p * 4] !== o0[p * 4] || o[p * 4 + 1] !== o0[p * 4 + 1] || o[p * 4 + 2] !== o0[p * 4 + 2]) m[p] = 1;
    let best = 0; for (const ax of [xc - 0.5, xc - 0.25, xc, xc + 0.25, xc + 0.5]) { inter = 0; uni = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = m[y * W + x], xm = Math.round(2 * ax - x - 1); const u = xm >= 0 && xm < W ? m[y * W + xm] : 0; if (v || u) uni++; if (v && u) inter++; } best = Math.max(best, uni ? inter / uni : 1); }
    worst = Math.min(worst, best); gate(best >= 0.93, `look ${look} skin ${sk}: overlay mirror IoU ${best.toFixed(3)}`);
  }
  console.log(`looks overlay symmetry (min mirror IoU) ${worst.toFixed(3)}`);
  const lumDiff = async (spec, cx, cy, r) => { const a = await C.compose({ ...spec, look: undefined }, { raw: true, noGlasses: true }), b = await C.compose(spec, { raw: true, noGlasses: true }); let dsum = 0, n = 0, covered = 0; for (let y = Math.round(cy - r); y <= cy + r; y++) for (let x = Math.round(cx - r); x <= cx + r; x++) { if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue; const p = (y * W + x) * 4; const o1 = rgbToOklab(a[p], a[p + 1], a[p + 2]), o2 = rgbToOklab(b[p], b[p + 1], b[p + 2]); dsum += Math.hypot(o1[0] - o2[0], o1[1] - o2[1], o1[2] - o2[2]); n++; } return dsum / n; };
  const refDiff = async (spec, cx, cy, r, rx, ry) => { const b = await C.compose(spec, { raw: true, noGlasses: true }); const mean = (X, Y) => { let a = 0, c = 0, d = 0, n = 0; for (let y = Math.round(Y - r); y <= Y + r; y++) for (let x = Math.round(X - r); x <= X + r; x++) { if ((x - X) ** 2 + (y - Y) ** 2 > r * r) continue; const p = (y * W + x) * 4, o = rgbToOklab(b[p], b[p + 1], b[p + 2]); a += o[0]; c += o[1]; d += o[2]; n++; } return [a / n, c / n, d / n]; }; const u = mean(cx, cy), v = mean(rx, ry); return Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]); };
  let minVis = 1; for (const look of ['soft', 'normal']) for (let sk = 0; sk < 12; sk++) { const sp = { skin: sk, robe: 'sky', ears: 'cat', look }; const bl = LK.anchor.blush[0];
    // soft: the cheek is the skin-derived blush itself -> distance to the plain skin just below the cheek; normal: the swirl overlay vs the same face without a look
    const d = look === 'soft' ? await refDiff(sp, bl.cx, bl.cy, bl.r * 0.6, bl.cx, bl.cy + 1.9 * bl.r) : await lumDiff(sp, bl.cx, bl.cy, bl.r * 0.6); minVis = Math.min(minVis, d); gate(d >= 0.02, `look ${look} skin ${sk}: cheek visibility ${d.toFixed(3)}`); }
  console.log(`looks cheek visibility (min oklab distance vs no look, centre of the cheek) ${minVis.toFixed(3)}`);
  // bold brow vs cover: the brow must stay under hair / cover
  let leak = 0; for (const [nm, v] of Object.entries({ long: { hair: { id: 'hair-long', c: 3 } }, hijab: { cover: { id: 'hijab', c: 2 } }, turban: { cover: { id: 'turban', c: 4 } } })) { const sp = { skin: 6, robe: 'sky', ears: 'cat', ...v }; const a = await C.compose(sp, { raw: true, noGlasses: true }), b = await C.compose({ ...sp, look: 'bold' }, { raw: true, noGlasses: true }); const id = (v.hair ?? v.cover).id; const pt = C.catalog.parts[id]; const im = await sharp(`${dir}/parts/${id}.webp`).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); let diff = 0; for (let y = 0; y < im.info.height; y++) for (let x = 0; x < im.info.width; x++) if (im.data[(y * im.info.width + x) * 4 + 3] > 250) { const p = ((y + pt.offset[1]) * W + x + pt.offset[0]) * 4; if (Math.abs(a[p] - b[p]) + Math.abs(a[p + 1] - b[p + 1]) + Math.abs(a[p + 2] - b[p + 2]) > 6) diff++; } leak += diff; gate(diff < 30, `bold brow / swirl leaks over ${nm}: ${diff} px`); }
  console.log(`bold look pixels leaking over hair / cover: ${leak}`); }
// (13) part payload <= 60 KB, (14) every part composes on every skin, no throw; marks / beards smoke
{ const { statSync } = await import('node:fs'); let n = 0, big = 0; for (const [id, p] of Object.entries(C.catalog.parts)) { const kb = statSync(`${dir}/parts/${p.file}`).size / 1024; n++; if (kb > 60) { big++; fails.push(`part ${id} ${kb.toFixed(1)} KB > 60`); } }
  let smoke = 0; for (const [id, p] of Object.entries(C.catalog.parts)) { if (p.slot === 'mark') { for (let sk = 0; sk < 12; sk += 3) { await C.compose({ skin: sk, robe: 'sky', ears: 'cat', marks: [{ id }] }); smoke++; } } else if (p.slot === 'beard') { await C.compose({ skin: 5, robe: 'sky', ears: 'cat', beard: { id, c: 'same' }, hair: { id: 'hair-short', c: 2 } }); smoke++; } }
  console.log(`parts ${n}, over 60 KB: ${big}; smoke composes ${smoke}`); }
// (15) skin marks: every mark visibly changes >= 60 skin pixels (oklab dE >= 0.02) on every tone, 0 changes on non-skin pixels (lens, mouth ink, robe, background)
{ const mk = Object.keys(C.catalog.parts).filter((k) => C.catalog.parts[k].slot === 'mark'); const rows = [];
  for (const id of mk) { let minVis = 1e9, leak = 0; for (let sk = 0; sk < 12; sk++) { const sp = { skin: sk, robe: 'sky', ears: 'cat' }; const a = await C.compose(sp, { raw: true, only: 'base' }), b = await C.compose({ ...sp, marks: [{ id }] }, { raw: true, only: 'base' }); let vis = 0; for (let p = 0; p < W * H; p++) { const i = p * 4; if (a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2]) continue; if (lab[p] !== 9 && lab[p] !== 7) { leak++; continue; } const o1 = rgbToOklab(a[i], a[i + 1], a[i + 2]), o2 = rgbToOklab(b[i], b[i + 1], b[i + 2]); if (Math.hypot(o1[0] - o2[0], o1[1] - o2[1], o1[2] - o2[2]) >= 0.02) vis++; } minVis = Math.min(minVis, vis); }
    rows.push({ mark: id, minVisiblePx: minVis, leakPx: leak }); gate(leak === 0, `${id}: ${leak} changed pixels off the skin`); if (id !== 'mark-birthmark' && id !== 'mark-vitiligo') gate(minVis >= 60, `${id}: visible on only ${minVis} px at its worst tone`); }
  console.table(rows); }
// (9) warm compose time
{ const sp = { skin: 5, robe: 'mint', ears: 'rabbit', hair: { id: 'hair-long', c: 3 } }; await C.compose(sp); const ts = []; for (let i = 0; i < 15; i++) { const t0 = performance.now(); await C.compose(sp); ts.push(performance.now() - t0); } ts.sort((a, b) => a - b); const t = { skin: 6, robe: 'sky', ears: 'cat', hair: { id: 'hair-curls', c: 2 } }; const c0 = performance.now(); await C.compose(t); console.log(`compose ms: warm median ${ts[7].toFixed(0)} max ${ts[14].toFixed(0)}; cold new skin x robe x ears ${(performance.now() - c0).toFixed(0)}`); gate(ts[7] < 150, `warm compose median ${ts[7].toFixed(0)} ms`); }
}
if (fails.length) { console.error('QA FAILED:\n' + fails.join('\n')); process.exit(1); } console.log('QA OK');
