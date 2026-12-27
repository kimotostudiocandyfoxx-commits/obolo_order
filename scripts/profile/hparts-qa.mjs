// E1 round-2 QA / regression test for the human-parts compositor.  node scripts/profile/hparts-qa.mjs [human-parts dir] [root]   (exit 1 on a failed gate; prints the numbers)
//  gates: (1) base-skin residual (pixels of the skin zone left within dE 0.035 of the ORIGINAL base colour) <= 0.6 % on tones 4..11 (tones 1-3 are within dE 0.1 of the base colour itself, reported only)
//         (2) pale ring (outer 4 px of head / hands lighter than the skin mean + 0.07 L) <= 6 %    (3) unnatural hue (hue < 18 or > 85 deg or chroma > 0.12) <= 1 %
//         (4) blush hue 20..55 deg, chroma <= 0.11 on every tone    (5) no floating ear part (gap > 3 px to head / hair / cover silhouette) over 8 ears x 7 head situations
//         (6) every ear part has a lab map and root; compose smoke test never throws
import { readFileSync } from 'node:fs';
import { makeComposer, SKIN, EARS } from './hparts-compose.mjs';
import { sharp, W, H } from './hparts-lib.mjs';
import { rgbToOklab } from './recolour-core.mjs';
const [dir = 'design/concepts/moon/human-parts', root = '.'] = process.argv.slice(2);
const C = await makeComposer(dir, root);
const fails = []; const gate = (ok, msg) => { if (!ok) fails.push(msg); };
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
  gate(r["residual%"] <= 0.6 || s < 4, `skin ${s}: residual ${r['residual%']} %`); gate(r['ringPale%'] <= 6, `skin ${s}: pale ring ${r['ringPale%']} %`); gate(r['unnatural%'] <= 1, `skin ${s}: unnatural ${r['unnatural%']} %`); gate(bH >= 20 && bH <= 55 && bC <= 0.11, `skin ${s}: blush C ${bC.toFixed(3)} h ${bH.toFixed(0)}`);
}
console.table(rows);
// floating ears
const V = { bald: {}, short: { hair: { id: 'hair-short', c: 1 } }, long: { hair: { id: 'hair-long', c: 3 } }, curls: { hair: { id: 'hair-curls', c: 0 } }, braids: { hair: { id: 'hair-braids', c: 5 } }, hijab: { cover: { id: 'hijab', c: 2 } }, turban: { cover: { id: 'turban', c: 4 } } };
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
if (fails.length) { console.error('QA FAILED:\n' + fails.join('\n')); process.exit(1); } console.log('QA OK');
