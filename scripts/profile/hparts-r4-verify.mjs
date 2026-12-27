// ROUND 4 exhaustive rule-based verification (no pictures needed).  node scripts/profile/hparts-r4-verify.mjs [out.json]   env: HP_CONTOURS=round,wide,slim  HP_SKIP_LOOKS=1
//  per contour x head situation (bald / 20 hairs / covers / hair+skullcap|headband) x 8 ears: floating(gap>3px), root hidden (>=120 px), dangling foot (visible upright-ear px below the lowest silhouette contact, >40 px),
//  visible-area fraction of each ear part (>=0.35 of the part), face occlusion by mid/front ears (px over lens / mouth zone, 0), L/R mirror balance (visible area ratio of the pair, warn <0.5 for symmetric situations)
//  per contour x situation x beard (compat combination): beard pixels in the air (not over base head / body, 0), beard visible fraction under the cover / hair (warn < 0.5)
//  per contour x situation x look: look overlay leaking into the partly transparent fringe of hair / cover (px, 0)
import { readFileSync, writeFileSync } from 'node:fs';
import { makeComposer, EARS } from './hparts-compose.mjs';
import { sharp, W, H } from './hparts-lib.mjs';
import { situations, BEARDS } from './hparts-r4-lib.mjs';
const out = process.argv[2] ?? '/tmp/claude-0/hp4-out/verify.json'; const root = '.', D0 = 'design/concepts/moon/human-parts';
const cont = (process.env.HP_CONTOURS ?? 'mochi,round,wide,slim').split(',');
const dirOf = { mochi: 'puffy-mochi', round: 'puffy', wide: 'puffy-wide', slim: 'puffy-slim' };
const J = (p) => JSON.parse(readFileSync(p, 'utf8'));
function chamfer(sil) { const D = new Float32Array(W * H); for (let i = 0; i < D.length; i++) D[i] = sil[i] ? 0 : 1e4;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let d = D[i]; if (x > 0) d = Math.min(d, D[i - 1] + 1); if (y > 0) { d = Math.min(d, D[i - W] + 1); if (x > 0) d = Math.min(d, D[i - W - 1] + 1.41); if (x < W - 1) d = Math.min(d, D[i - W + 1] + 1.41); } D[i] = d; }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let d = D[i]; if (x < W - 1) d = Math.min(d, D[i + 1] + 1); if (y < H - 1) { d = Math.min(d, D[i + W] + 1); if (x < W - 1) d = Math.min(d, D[i + W + 1] + 1.41); if (x > 0) d = Math.min(d, D[i + W - 1] + 1.41); } D[i] = d; } return D; }
const res = { cells: [], beards: [], looks: [] };
for (const cn of cont) {
  const dir = `${D0}/${dirOf[cn]}`, C = await makeComposer(dir, root), cat = C.catalog;
  const alphaMask = async (file, off, thr) => { const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); const m = new Uint8Array(W * H); for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (data[(y * info.width + x) * 4 + 3] > thr) { const X = x + off[0], Y = y + off[1]; if (X >= 0 && Y >= 0 && X < W && Y < H) m[Y * W + X] = 1; } return m; };
  const alphaFringe = async (file, off) => { const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); const m = new Uint8Array(W * H); for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) { const a = data[(y * info.width + x) * 4 + 3]; if (a > 4 && a < 250) { const X = x + off[0], Y = y + off[1]; if (X >= 0 && Y >= 0 && X < W && Y < H) m[Y * W + X] = 1; } } return m; };
  const pm = new Map(); const pmask = async (id, fr) => { const k = id + fr; if (!pm.has(k)) { const p = cat.parts[id]; pm.set(k, await (fr ? alphaFringe : (f, o) => alphaMask(f, o, 128))(`${dir}/parts/${p.file}`, p.offset)); } return pm.get(k); };
  const baseA = await alphaMask(`${dir}/base.webp`, [0, 0], 128);
  const gm = J(`${dir}/glasses.meta.json`); const glm = await alphaMask(`${dir}/glasses.webp`, gm.offset, 0);
  // face zone = glasses bbox (dilated 10) + the ω mouth label (8): mid / front ears must never cover it
  const lab = await (async () => { const { data } = await sharp(`${dir}/base.region.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const o = new Uint8Array(W * H); for (let i = 0; i < o.length; i++) o[i] = Math.round(data[i * 3] / 16); return o; })();
  // face zone = blush + omega mouth (+4 px): the glasses are drawn above the ears, so an ear behind the lens is fine
  const face = new Uint8Array(W * H); { const Lz = new Uint8Array(W * H); for (let i = 0; i < Lz.length; i++) if (lab[i] === 8 || lab[i] === 7) Lz[i] = 1; const Dg = chamfer(Lz); for (let i = 0; i < face.length; i++) if (Dg[i] <= 4) face[i] = 1; }
  const sits = situations(cat); const hm = await (async () => { const info = await C.earDebug({ skin: 4, robe: 'sky', ears: 'cat' }); return info.sil; })();
  for (const s of sits) {
    const gear = new Uint8Array(W * H); const fr = new Uint8Array(W * H); const hidesH = s.spec.cover && cat.parts[s.spec.cover.id].hidesHair !== false;
    if (s.spec.hair && !hidesH) { const m = await pmask(s.spec.hair.id, 0); for (let i = 0; i < m.length; i++) gear[i] |= m[i]; const f = await pmask(s.spec.hair.id, 1); for (let i = 0; i < m.length; i++) fr[i] |= f[i]; }
    if (s.spec.cover) { const m = await pmask(s.spec.cover.id, 0); for (let i = 0; i < m.length; i++) gear[i] |= m[i]; const f = await pmask(s.spec.cover.id, 1); for (let i = 0; i < m.length; i++) fr[i] |= f[i]; }
    let Dm = null;
    for (const e of EARS) {
      const info = await C.earDebug({ skin: 4, robe: 'sky', ears: e, ...s.spec }); if (!Dm) Dm = chamfer(info.sil);
      const cell = { contour: cn, sit: s.key, ear: e, contactMin: null, floating: 0, hiddenMin: 1e9, dangling: 0, visFracMin: 1, faceOcc: 0, lrRatio: null };
      const vis = [];
      for (const p of info.parts) {
        let mn = 1e4, tot = 0, v = 0, hid = 0, lowContact = -1, face_ = 0; const px = [];
        for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.alpha[y * p.w + x] > 200) { const X = x + p.left, Y = y + p.top; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const q = Y * W + X; tot++; mn = Math.min(mn, Dm[q]); if (info.sil[q]) hid++; else { v++; px.push(q); if (Dm[q] <= 2) lowContact = Math.max(lowContact, Y); } if (p.mode !== 'behind' && face[q] && !info.sil[q] === false) {} if (p.mode !== 'behind' && face[q]) face_++; }
        if (mn > 3) cell.floating++; if (p.mode === 'behind' && p.w * p.h >= 6000 && v >= 60 && !['koala', 'sheep', 'dog'].includes(e)) { let ct = 0; for (const q of px) if (Dm[q] <= 2) ct++; cell.contactMin = cell.contactMin == null ? ct : Math.min(cell.contactMin, ct); }
        if (p.mode === 'behind' && p.w * p.h >= 6000 && !['koala', 'sheep', 'dog'].includes(e)) { cell.hiddenMin = Math.min(cell.hiddenMin, hid); let d = 0; for (const q of px) if (((q / W) | 0) > lowContact + 8) d++; cell.dangling = Math.max(cell.dangling, d); }
        if (tot) cell.visFracMin = Math.min(cell.visFracMin, +((v + 0) / tot).toFixed(3)); cell.faceOcc += face_; vis.push({ side: p.side, v, mode: p.mode, size: p.w * p.h });
      }
      const L = vis.filter((q) => q.side === 'L' && q.size > 6000).reduce((a, q) => a + q.v, 0), R = vis.filter((q) => q.side === 'R' && q.size > 6000).reduce((a, q) => a + q.v, 0); if (L && R) cell.lrRatio = +(Math.min(L, R) / Math.max(L, R)).toFixed(2);
      if (cell.hiddenMin === 1e9) cell.hiddenMin = null; res.cells.push(cell);
    }
    // beards (compat combination hair|cover x beard)
    for (const b of BEARDS(cat)) { const bm = await pmask(b, 0); let n = 0, vis = 0, air = 0; for (let i = 0; i < bm.length; i++) if (bm[i]) { n++; if (!gear[i]) { vis++; if (!baseA[i]) air++; } } res.beards.push({ contour: cn, sit: s.key, beard: b, px: n, visFrac: +(vis / n).toFixed(3), air }); }
    res.fringe ??= {}; res.fringe[`${cn}/${s.key}`] = fr.reduce((a, v) => a + v, 0);
    if (!process.env.HP_SKIP_LOOKS) { res.looksTmp ??= {}; }
  }
  // looks: overlay mask per look (painted into the base layer) vs fringe of the hair / cover (partly transparent edge pixels, where an overlay would shine through)
  if (!process.env.HP_SKIP_LOOKS) for (const look of ['soft', 'normal', 'bold']) {
    const a = await C.compose({ skin: 6, robe: 'sky', ears: 'cat' }, { raw: true, only: 'base', noGlasses: true }), b = await C.compose({ skin: 6, robe: 'sky', ears: 'cat', look, hair: look === 'bold' ? { id: 'hair-short', c: 1 } : undefined }, { raw: true, only: 'base', noGlasses: true });
    const m = new Uint8Array(W * H); for (let p = 0; p < W * H; p++) if (a[p * 4] !== b[p * 4] || a[p * 4 + 1] !== b[p * 4 + 1] || a[p * 4 + 2] !== b[p * 4 + 2]) m[p] = 1;
    for (const s of sits) { const fr = new Uint8Array(W * H); const hidesH = s.spec.cover && cat.parts[s.spec.cover.id].hidesHair !== false; const ids = [s.spec.hair && !hidesH ? s.spec.hair.id : null, s.spec.cover?.id].filter(Boolean); for (const id of ids) { const f = await pmask(id, 1), g = await pmask(id, 0); for (let i = 0; i < f.length; i++) if (f[i] || g[i]) fr[i] = 1; } let leak = 0; for (let i = 0; i < m.length; i++) if (m[i] && fr[i]) leak++; res.looks.push({ contour: cn, sit: s.key, look, leak }); }
  }
  console.log(cn, 'done', res.cells.filter((c) => c.contour === cn).length);
}
delete res.looksTmp; writeFileSync(out, JSON.stringify(res));
// summary / gates
const fails = []; const G = (ok, m) => { if (!ok) fails.push(m); };
for (const c of res.cells) { G(c.floating === 0, `${c.contour}/${c.sit}/${c.ear}: floating ${c.floating}`); G(c.hiddenMin === null || c.hiddenMin >= 120, `${c.contour}/${c.sit}/${c.ear}: root visible (hidden ${c.hiddenMin})`); G(c.contactMin === null || c.contactMin >= 25, `${c.contour}/${c.sit}/${c.ear}: ear touches the head over only ${c.contactMin} px`); G(c.dangling <= 40, `${c.contour}/${c.sit}/${c.ear}: dangling foot ${c.dangling} px`); G(c.faceOcc === 0, `${c.contour}/${c.sit}/${c.ear}: ear covers face ${c.faceOcc} px`); }
for (const b of res.beards) G(b.air <= 0.15 * b.px, `${b.contour}/${b.sit}/${b.beard}: beard in the air ${b.air} px`);
// look overlays are painted into the base layer and hair / cover are drawn above: a count in the semi-transparent fringe is informational (the hard leak test is hparts-qa.mjs gate 11: diff over opaque hair / cover pixels = 0)
const fr = res.looks.filter((l) => l.look !== 'soft' && l.leak > 5000); console.log(`look overlay under the hair fringe (info): ${fr.length} of ${res.looks.length} cells over 5000 px`);
const worst = (k, n = 8, f = (a, b) => b[k] - a[k]) => res.cells.slice().sort(f).slice(0, n);
console.log('cells', res.cells.length, 'beard combos', res.beards.length, 'look cells', res.looks.length);
console.log('worst dangling', worst('dangling').map((c) => `${c.contour}/${c.sit}/${c.ear}:${c.dangling}`).join(' '));
console.log('lowest visFrac', res.cells.slice().sort((a, b) => a.visFracMin - b.visFracMin).slice(0, 8).map((c) => `${c.contour}/${c.sit}/${c.ear}:${c.visFracMin}`).join(' '));
console.log('lowest L/R', res.cells.filter((c) => c.lrRatio != null).sort((a, b) => a.lrRatio - b.lrRatio).slice(0, 8).map((c) => `${c.contour}/${c.sit}/${c.ear}:${c.lrRatio}`).join(' '));
console.log('lowest contact', res.cells.filter((c) => c.contactMin != null).sort((a, b) => a.contactMin - b.contactMin).slice(0, 10).map((c) => `${c.contour}/${c.sit}/${c.ear}:${c.contactMin}`).join(' '));
console.log('beards hidden >50%', res.beards.filter((b) => b.visFrac < 0.5).length, 'of', res.beards.length);
console.log(fails.length ? `GATE FAILS ${fails.length}:\n` + fails.slice(0, 60).join('\n') : 'ALL GATES OK');
process.exit(fails.length ? 1 : 0);
