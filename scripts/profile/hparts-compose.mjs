// E1 human parts compositor (node twin of what the web worker would do). Pure layers over the fixed 1024x1536 base, OKLab recolour = the animals' code (recolour-core.mjs).
//   import { makeComposer } from './hparts-compose.mjs';  const C = await makeComposer(dir);  const png = await C.compose(spec);
// spec = { skin: 0..11, hair: {id, c: 0..13}|null, beard: {id, c: 0..13|'same'}|null, cover: {id, c: 0..11|'robe'}|null, ears: 'deer', robe: 'sakura'|..., marks?: not in E1 }
// z-order (bottom to top): base(skin, blush, robe, boot) < beard < hair < cover < ears < glasses.  A cover (hijab / turban) hides the hair sprite.
import { readFileSync } from 'node:fs';
import { sharp, W, H } from './hparts-lib.mjs';
import { recolourPixels, regionStats, hexToOklch, rgbToOklab } from './recolour-core.mjs';
import { makeSkinMapper, makeRelMapper, mouthOf, SK_TUNE } from './hparts-skin.mjs';
const J = (p) => JSON.parse(readFileSync(p, 'utf8'));
export const SKIN = [[0.93,0.035,65],[0.89,0.045,62],[0.85,0.055,60],[0.80,0.065,58],[0.74,0.075,57],[0.68,0.08,55],[0.62,0.08,52],[0.55,0.075,50],[0.48,0.07,48],[0.42,0.06,46],[0.38,0.05,44],[0.33,0.04,42]].map(([L, C, h]) => ({ L, C, h }));
export const HAIR = ['#1d1a19', '#3a2a21', '#5a3d2b', '#7b4b2f', '#a8452a', '#c46a35', '#d6b56f', '#eadfb0', '#9a9a9a', '#f1f1ee', '#e87fb0', '#3fb5a6', '#4a77d8', '#8a5ad6'].map(hexToOklch);
export const CLOTH = ['#f2efe6', '#bdb8ae', '#7d7870', '#3b3a3f', '#1f2a44', '#3d6e9e', '#2f7a63', '#6b8f4e', '#b7452e', '#c9822f', '#7a3f6e', '#d98aa3'].map(hexToOklch);
export const ROBES = ['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri'];
export const EARS = ['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'];

export { mouthOf };
export async function makeComposer(dir = 'design/concepts/moon/human-parts', root = '.') {
  const pal = J(`${root}/apps/web/lib/profile/palettes.json`).colours, rs = J(`${root}/apps/web/lib/profile/regionStats.json`);
  const raw = async (f) => { const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { rgba: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), w: info.width, h: info.height }; };
  const base = await raw(`${dir}/base.webp`);
  const lab = await (async () => { const { data } = await sharp(`${dir}/base.region.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const o = new Uint8Array(W * H); for (let i = 0; i < o.length; i++) o[i] = Math.round(data[i * 3] / 16); return o; })();
  const baseStats = regionStats(base.rgba, W, H, lab);
  const skinMap = makeSkinMapper(base.rgba, lab, W, H), shadeMap = makeRelMapper(base.rgba, lab, 12);
  const robeLab = new Uint8Array(lab.length); for (let i = 0; i < lab.length; i++) robeLab[i] = lab[i] === 1 || lab[i] === 3 ? lab[i] : lab[i] === 11 ? 11 : 0;
  const glasses = { ...J(`${dir}/glasses.meta.json`), file: `${dir}/glasses.webp` };
  const catalog = J(`${dir}/catalog.json`);
  const earMeta = J(`${dir}/ears/ears.meta.json`);
  const cache = new Map(); const memo = async (k, f) => { if (!cache.has(k)) cache.set(k, await f()); return cache.get(k); };
  const png = (rgba, w, h) => sharp(Buffer.from(rgba.buffer, rgba.byteOffset, rgba.length), { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();

  const baseLayer = (skin, robe, opts = {}) => memo(`b:${skin}:${robe}:${opts.tune ? JSON.stringify(opts.tune) : ''}`, async () => {
    const t = []; const s = SKIN[skin], r = pal[robe].tints;
    t[1] = r.robe; t[3] = r.boot; t[11] = r.trim;
    const out = recolourPixels(base.rgba, W, H, robeLab, baseStats, t);
    shadeMap.apply(out, r.robe);
    skinMap.apply(out, s, mouthOf(s), opts.tune);
    return png(out, W, H);
  });
  // parts were cut from model renders: leftover skin-coloured / grey slivers (much brighter than the part's own colour) between strands are removed (alpha 0) so the recoloured skin shows through
  const despeckle = (im) => {
    const { rgba, w, h } = im, Ls = []; for (let p = 0; p < w * h; p += 7) if (rgba[p * 4 + 3] > 200) Ls.push(rgbToOklab(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2])[0]);
    Ls.sort((a, b) => a - b); const med = Ls[Ls.length >> 1]; let n = 0;
    for (let p = 0; p < w * h; p++) { if (rgba[p * 4 + 3] === 0) continue; const [L, a, b] = rgbToOklab(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]); const C = Math.hypot(a, b), hh = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360; if (L > med + 0.2 && L > 0.7 && (C < 0.03 || (hh > 25 && hh < 95))) { rgba[p * 4 + 3] = 0; n++; } }
    return n;
  };
  const spriteLayer = (file, offset, tint, key) => memo(key, async () => {
    const im0 = await raw(file); despeckle(im0); const im = bleed(im0, 235); const n = im.w * im.h; const l = new Uint8Array(n); for (let i = 0; i < n; i++) if (im.rgba[i * 4 + 3] > 8) l[i] = 10;
    const st = regionStats(im.rgba, im.w, im.h, l); const stats = []; stats[10] = st[10]; const tints = []; tints[10] = tint;
    return { input: await png(recolourPixels(im.rgba, im.w, im.h, l, stats, tints), im.w, im.h), left: offset[0], top: offset[1] };
  });
  // ---- ears (round 2): anchored parts.  Each part keeps the animal's own tilt; its root goes to the same normalised spot of the human head as on the animal head,
  // measured against the silhouette of base head + hair / cover, so the ear grows out of the hair / scarf instead of floating over it.
  const EAR_SCALE = 1.0, HEAD_C = [511, 366], HEAD_R = [202, 201];
  const earParts = (animal, colour) => memo(`ep:${animal}:${colour}`, async () => {
    const out = [];
    for (const pt of earMeta[animal].parts) {
      const im = await raw(`${dir}/ears/${pt.file}.webp`);
      const { data, info } = await sharp(`${dir}/ears/${pt.file}.lab.png`).raw().toBuffer({ resolveWithObject: true }); const l = new Uint8Array(im.w * im.h); for (let i = 0; i < l.length; i++) l[i] = data[i * info.channels] === 4 ? 4 : 0;
      const e = rs[animal].regions.ear; const stats = []; stats[4] = { L: e.L, C: e.C, h: e.h }; const tints = []; tints[4] = pal[colour].tints.ear;
      const sc = (earMeta[animal].scale ?? EAR_SCALE);
      const rc = recolourPixels(im.rgba, im.w, im.h, l, stats, tints);
      const bl = bleed({ rgba: rc, w: im.w, h: im.h });
      const w2 = Math.round(im.w * sc), h2 = Math.round(im.h * sc);
      out.push({ ...pt, input: await sharp(await png(bl.rgba, im.w, im.h)).resize(w2, h2, { kernel: 'lanczos3' }).png().toBuffer(), root: [pt.rootPx[0] * sc, pt.rootPx[1] * sc] });
    }
    return out;
  });
  const gearMask = (entry) => memo(`gm:${entry.id}`, async () => { const p = catalog.parts[entry.id]; const im = await raw(`${dir}/parts/${entry.id}.webp`); const m = new Uint8Array(W * H); for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) if (im.rgba[(y * im.w + x) * 4 + 3] > 128) { const X = x + p.offset[0], Y = y + p.offset[1]; if (X >= 0 && Y >= 0 && X < W && Y < H) m[Y * W + X] = 1; } return m; });
  const headMask = memo('hm', async () => { const m = new Uint8Array(W * H); for (let y = 0; y < 590; y++) for (let x = 0; x < W; x++) if (base.rgba[(y * W + x) * 4 + 3] > 128 && ((x - 511) / 215) ** 2 + ((y - 366) / 215) ** 2 < 1) m[y * W + x] = 1; return m; });
  async function earPlacement(spec, parts) {
    const hm = await headMask; const gm = spec.cover ? await gearMask(spec.cover) : spec.hair ? await gearMask(spec.hair) : null;
    const gm2 = spec.cover && spec.hair && false ? null : gm;
    const opaque = (x, y) => { const X = Math.round(x), Y = Math.round(y); if (X < 0 || Y < 0 || X >= W || Y >= H) return false; const p = Y * W + X; return hm[p] === 1 || (gm2 && gm2[p] === 1); };
    const res = [];
    for (const pt of parts) {
      const dx = pt.uv[0] * HEAD_R[0], dy = pt.uv[1] * HEAD_R[1], rn = Math.hypot(pt.uv[0], pt.uv[1]), len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
      const De = len / rn; let Ds = De; for (let r = De * 1.9; r > 20; r -= 1) if (opaque(HEAD_C[0] + ux * r, HEAD_C[1] + uy * r)) { Ds = r; break; }
      const q = Ds / De; const sink = (pt.adj?.[2] ?? 0) * (1 + 2 * Math.max(0, q - 1)); const tx = HEAD_C[0] + dx * q - ux * sink, ty = HEAD_C[1] + dy * q - uy * sink;
      const ax = (pt.adj?.[0] ?? 0) * (pt.side === 'L' ? -1 : 1), ay = pt.adj?.[1] ?? 0;
      res.push({ ...pt, left: Math.round(tx - pt.root[0] + ax), top: Math.round(ty - pt.root[1] + ay), q });
    }
    return res;
  }
  // premultiplied-alpha hygiene: colour of every partly transparent sprite pixel is taken from the nearest (almost) opaque pixel, so no base-skin / background tint survives in the fringe
  const bleed = (im, thr = 250) => {
    const { rgba, w, h } = im, n = w * h, q = new Int32Array(n); let qh = 0, qt = 0; const seen = new Uint8Array(n);
    for (let p = 0; p < n; p++) if (rgba[p * 4 + 3] >= thr) { seen[p] = 1; q[qt++] = p; }
    while (qh < qt) { const p = q[qh++], x = p % w, y = (p / w) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const r = yy * w + xx; if (seen[r]) continue; seen[r] = 1; rgba[r * 4] = rgba[p * 4]; rgba[r * 4 + 1] = rgba[p * 4 + 1]; rgba[r * 4 + 2] = rgba[p * 4 + 2]; q[qt++] = r; } }
    return im;
  };
  const flat = (file, offset, key) => memo(key, async () => { const im = bleed(await raw(file)); return { input: await png(im.rgba, im.w, im.h), left: offset[0], top: offset[1] }; });
  return {
    catalog,
    /** QA hook: the placed ear parts of a spec ({mode, left, top, w, h, alpha}) and the head / hair / cover silhouette mask */
    async earDebug(spec) {
      const parts = await earPlacement(spec, await earParts(spec.ears, spec.robe)); const out = [];
      for (const e of parts) { const { data, info } = await sharp(e.input).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); const a = new Uint8Array(info.width * info.height); for (let i = 0; i < a.length; i++) a[i] = data[i * 4 + 3]; out.push({ mode: e.mode, side: e.side, left: e.left, top: e.top, w: info.width, h: info.height, alpha: a }); }
      const hm = await headMask; const gm = spec.cover ? await gearMask(spec.cover) : spec.hair ? await gearMask(spec.hair) : null; const sil = new Uint8Array(W * H); for (let i = 0; i < sil.length; i++) sil[i] = hm[i] || (gm && gm[i]) ? 1 : 0;
      return { parts: out, sil };
    },
    async compose(spec, opts = {}) {
      const base0 = await baseLayer(spec.skin, spec.robe, opts);
      const ears = spec.ears ? await earPlacement(spec, await earParts(spec.ears, spec.robe)) : [];
      const earL = (mode) => ears.filter((e) => e.mode === mode).map((e) => ({ input: e.input, left: e.left, top: e.top }));
      const layers = [...earL('behind'), { input: base0, left: 0, top: 0 }, ...earL('mid')];
      const hairTint = (c) => HAIR[c];
      const add = async (slot, entry, tintOf) => { if (!entry) return; const p = catalog.parts[entry.id]; const tint = tintOf(entry.c); layers.push(await spriteLayer(`${dir}/parts/${entry.id}.webp`, p.offset, tint, `s:${entry.id}:${JSON.stringify(tint)}`)); };
      if (opts.only !== 'base') {
        if (spec.beard) await add('beard', spec.beard, (c) => (c === 'same' ? hairTint(spec.hair?.c ?? 2) : hairTint(c)));
        if (!spec.cover) await add('hair', spec.hair, hairTint);
        if (spec.cover) await add('cover', spec.cover, (c) => (c === 'robe' ? pal[spec.robe].tints.robe : CLOTH[c]));
        layers.push(...earL('front'));
      }
      if (!opts.noGlasses) layers.push(await flat(glasses.file, glasses.offset, 'glasses'));
      const bg = opts.bg ?? { r: 253, g: 252, b: 246, alpha: 1 };
      let img = sharp({ create: { width: W, height: H, channels: 4, background: bg } }).composite(layers);
      if (opts.width) img = sharp(await img.png().toBuffer()).resize(opts.width);
      return opts.raw ? img.raw().toBuffer() : img.png().toBuffer();
    },
  };
}
