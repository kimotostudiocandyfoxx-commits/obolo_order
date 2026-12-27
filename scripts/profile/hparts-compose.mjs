// E1 human parts compositor (node twin of what the web worker would do). Pure layers over the fixed 1024x1536 base, OKLab recolour = the animals' code (recolour-core.mjs).
//   import { makeComposer } from './hparts-compose.mjs';  const C = await makeComposer(dir);  const png = await C.compose(spec);
// spec = { skin: 0..11, hair: {id, c: 0..13}|null, beard: {id, c: 0..13|'same'}|null, cover: {id, c: 0..11|'robe'}|null, ears: 'deer', robe: 'sakura'|..., marks?: not in E1 }
// z-order (bottom to top): base(skin, blush, robe, boot) < beard < hair < cover < ears < glasses.  A cover (hijab / turban) hides the hair sprite.
import { readFileSync, existsSync } from 'node:fs';
import { sharp, W, H } from './hparts-lib.mjs';
import { recolourPixels, regionStats, hexToOklch, rgbToOklab, oklabToRgb, gamutAB } from './recolour-core.mjs';
import { makeSkinMapper, makeRelMapper, mouthOf, SK_TUNE } from './hparts-skin.mjs';
import { loadLooks, applyHumanLook, SOFT_TUNE } from './hparts-looks.mjs';
const J = (p) => JSON.parse(readFileSync(p, 'utf8'));
export const SKIN = [[0.93,0.035,65],[0.89,0.045,62],[0.85,0.055,60],[0.80,0.065,58],[0.74,0.075,57],[0.68,0.08,55],[0.62,0.08,52],[0.55,0.075,50],[0.48,0.07,48],[0.42,0.06,46],[0.38,0.05,44],[0.33,0.04,42]].map(([L, C, h]) => ({ L, C, h }));
export const HAIR = ['#1d1a19', '#3a2a21', '#5a3d2b', '#7b4b2f', '#a8452a', '#c46a35', '#d6b56f', '#eadfb0', '#9a9a9a', '#f1f1ee', '#e87fb0', '#3fb5a6', '#4a77d8', '#8a5ad6'].map(hexToOklch);
export const CLOTH = ['#f2efe6', '#bdb8ae', '#7d7870', '#3b3a3f', '#1f2a44', '#3d6e9e', '#2f7a63', '#6b8f4e', '#b7452e', '#c9822f', '#7a3f6e', '#d98aa3'].map(hexToOklch);
export const ROBES = ['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri'];
export const EARS = ['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'];

export { mouthOf };
export async function makeComposer(dir = 'design/concepts/moon/human-parts', root = '.', o = {}) {
  const pal = J(`${root}/apps/web/lib/profile/palettes.json`).colours, rs = J(`${root}/apps/web/lib/profile/regionStats.json`);
  const raw = async (f) => { const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { rgba: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), w: info.width, h: info.height }; };
  const base = await raw(`${dir}/base.webp`);
  const lab = await (async () => { const { data } = await sharp(`${dir}/base.region.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const o = new Uint8Array(W * H); for (let i = 0; i < o.length; i++) o[i] = Math.round(data[i * 3] / 16); return o; })();
  const baseStats = regionStats(base.rgba, W, H, lab);
  const skinMap = makeSkinMapper(base.rgba, lab, W, H), shadeMap = makeRelMapper(base.rgba, lab, 12);
  const robeLab = new Uint8Array(lab.length); for (let i = 0; i < lab.length; i++) robeLab[i] = lab[i] === 1 || lab[i] === 3 ? lab[i] : lab[i] === 11 ? 11 : 0;
  const glasses = { ...J(`${dir}/glasses.meta.json`), file: `${dir}/glasses.webp` };
  const catalog = J(`${dir}/catalog.json`);
  const earsDir = o.earsDir ?? (existsSync(`${dir}/ears`) ? `${dir}/ears` : `${dir}/../ears`);   // a puffy bake (human-parts/puffy) shares the ears of its parent
  const earMeta = J(`${earsDir}/ears.meta.json`);
  // round 4: per-contour ear tables ('puffy' = round; 'puffy-wide' / 'puffy-slim' override it when present, else the shared 'puffy' table is used)
  const earFitAll = (() => { try { return J(`${earsDir}/ear-fit.json`); } catch { return {}; } })(); let earFit = o.noFit ? {} : earFitAll[!catalog.head ? 'normal' : (earFitAll[`puffy-${catalog.contour}`] ? `puffy-${catalog.contour}` : 'puffy')] ?? {};   // o.noFit: comparison sheets (puffy head without the ear table)
  const HEADC = catalog.head?.c ?? [511, 366], HEADR = catalog.head?.r ?? [202, 201];   // head ellipse (puffy bake: measured on the warped base)
  const cache = new Map(); const memo = async (k, f) => { if (!cache.has(k)) cache.set(k, await f()); return cache.get(k); };
  const png = (rgba, w, h) => sharp(Buffer.from(rgba.buffer, rgba.byteOffset, rgba.length), { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();

  let looksP = null; const looksOf = () => (looksP ??= loadLooks(root, dir));
  // look (round 3): spec.look = soft | normal | bold (absent = the round-2 face), spec.cheek = 'auto' (default: fixed natural pink on light tones -> skin-derived rose on mid / dark) | 'pink' | 'rose'
  const baseLayer = (skin, robe, opts = {}, look = null, hairC = null, cheek = 'auto', marks = []) => memo(`b:${skin}:${robe}:${opts.tune ? JSON.stringify(opts.tune) : ''}:${look}:${look === 'bold' ? hairC : ''}:${cheek}:${marks.map((m) => m.id + (m.s ?? 1)).join(',')}`, async () => {
    const t = []; const s = SKIN[skin], r = pal[robe].tints;
    t[1] = r.robe; t[3] = r.boot; t[11] = r.trim;
    const out = recolourPixels(base.rgba, W, H, robeLab, baseStats, t);
    shadeMap.apply(out, r.robe);
    const tune = { ...SK_TUNE, ...(opts.tune ?? {}), ...(look === 'soft' ? SOFT_TUNE : look ? { blushK: 0 } : {}) };
    skinMap.apply(out, s, mouthOf(s), tune);
    for (const m of marks) await applyMark(out, s, m);
    if (look) applyHumanLook(out, lab, W, H, await looksOf(), look, s, r, hairC == null ? null : HAIR[hairC], { cheek });
    return png(out, W, H);
  });
  // skin marks (P1): procedural alpha sprites (catalog slot 'mark'); tinted from the pixel's own skin colour in OKLab, drawn on skin / blush pixels only (labels 9, 7) so lenses, mouth ink and the robe never change
  const applyMark = async (out, skin, m) => {
    const e = catalog.parts[m.id]; if (!e) throw new Error(`unknown mark ${m.id}`); const im = await memo(`mk:${m.id}`, () => raw(`${dir}/parts/${e.file}`)); const t = e.tint, k = (m.s ?? 1) * e.k;
    for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) {
      const a = im.rgba[(y * im.w + x) * 4 + 3] / 255 * k; if (a < 0.01) continue; const X = x + e.offset[0], Y = y + e.offset[1]; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const p = Y * W + X; if (lab[p] !== 9 && lab[p] !== 7) continue;
      const o = rgbToOklab(out[p * 4], out[p * 4 + 1], out[p * 4 + 2]); const C = Math.hypot(o[1], o[2]), h = ((Math.atan2(o[2], o[1]) * 180) / Math.PI + 360) % 360;
      let L2, C2, h2 = h; if (e.kind === 'lighten') { L2 = o[0] + (Math.max(o[0], t.toL) - o[0]) * t.k; C2 = C * t.C; } else { L2 = o[0] * t.L; C2 = C * (t.C ?? 1) + (t.addC ?? 0); h2 = h + (t.dh ?? 0); }
      L2 = o[0] + (L2 - o[0]) * Math.min(1, a); C2 = C + (C2 - C) * Math.min(1, a); h2 = h + (h2 - h) * Math.min(1, a);
      const ab = gamutAB(Math.min(1, Math.max(0, L2)), C2, h2), rgb = oklabToRgb(Math.min(1, Math.max(0, L2)), ab[0], ab[1]); out[p * 4] = rgb[0]; out[p * 4 + 1] = rgb[1]; out[p * 4 + 2] = rgb[2];
    }
  };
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
  const EAR_SCALE = 1.0, HEAD_C = HEADC, HEAD_R = HEADR, C0 = [511, 366], R0 = [202, 201];
  // ear fit table (round 3): ears/ear-fit.json -> {normal|puffy: {animal: {situation|'*': {all|L|R|<k>: {rot, scale, dx, dy, sink}}}}}; rot = degrees, positive = tilts OUTWARDS (mirrored for the left ear), scale about the root,
  // dx outwards px, dy down px, sink = px further into the head along the root ray.  Merge order: '*' then situation, each 'all' then side then part index.
  const strip = (id) => id.replace(/^(hair|cover)-/, '');
  const hidesHair = (c) => !!c && catalog.parts[c.id]?.hidesHair !== false;   // P1: skullcap / headband keep the hair visible (catalog hidesHair:false)
  const situationOf = (spec) => (spec.cover && hidesHair(spec.cover) ? strip(spec.cover.id) : spec.hair ? strip(spec.hair.id) : spec.cover ? strip(spec.cover.id) : 'bald');
  const fitOf = (animal, sit, pt) => { const t = earFit[animal] ?? {}; const o = { rot: 0, scale: 1, dx: 0, dy: 0, sink: 0 }; for (const k of ['*', sit]) for (const kk of ['all', pt.side, `k${pt.k}`]) { const f = t[k]?.[kk]; if (f) for (const [n, v] of Object.entries(f)) o[n] = n === 'scale' ? o[n] * v : n === 'trim' || n === 'trimRamp' || n === 'mode' ? v : (o[n] ?? 0) + v; } return o; };
  const earParts = (animal, colour, sit = 'bald') => memo(`ep:${animal}:${colour}:${sit}:${catalog.head ? 'p' : 'n'}`, async () => {
    const out = [];
    for (const pt of earMeta[animal].parts) {
      const im = await raw(`${earsDir}/${pt.file}.webp`);
      const { data, info } = await sharp(`${earsDir}/${pt.file}.lab.png`).raw().toBuffer({ resolveWithObject: true }); const l = new Uint8Array(im.w * im.h); for (let i = 0; i < l.length; i++) l[i] = data[i * info.channels] === 4 ? 4 : 0;
      const e = rs[animal].regions.ear; const stats = []; stats[4] = { L: e.L, C: e.C, h: e.h }; const tints = []; tints[4] = pal[colour].tints.ear;
      const f = fitOf(animal, sit, pt), sc = (earMeta[animal].scale ?? EAR_SCALE) * (catalog.earScale ?? 1) * f.scale,   // catalog.earScale (round 4, mochi bake): the bigger head carries bigger ears
      rot = f.rot * (pt.side === 'L' ? -1 : 1);
      const rc = recolourPixels(im.rgba, im.w, im.h, l, stats, tints);
      const bl = bleed({ rgba: rc, w: im.w, h: im.h });
      // stub trim (round 3): the cut-outs carry a faded stub (leftover of the cut box) at the bottom edge; the last `trim` px are faded out (ramp `trimRamp`) so nothing dangles beside the hair / scarf
      if (f.trim) { const ramp = f.trimRamp ?? 12, y1 = im.h - f.trim;
        for (let y = Math.max(0, y1 - ramp); y < im.h; y++) { const k = y >= y1 ? 0 : (y1 - y) / ramp; for (let x = 0; x < im.w; x++) bl.rgba[(y * im.w + x) * 4 + 3] = Math.round(bl.rgba[(y * im.w + x) * 4 + 3] * k); } }
      const w2 = Math.round(im.w * sc), h2 = Math.round(im.h * sc); let sp = sharp(await png(bl.rgba, im.w, im.h));
      if (sc !== 1) sp = sharp(await sp.resize(w2, h2, { kernel: 'lanczos3' }).png().toBuffer());
      let root = [pt.rootPx[0] * sc, pt.rootPx[1] * sc], buf;
      if (rot) { const th = (rot * Math.PI) / 180, c = Math.cos(th), sn = Math.sin(th); buf = await sp.rotate(rot, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer(); const m = await sharp(buf).metadata(); const vx = root[0] - w2 / 2, vy = root[1] - h2 / 2; root = [m.width / 2 + vx * c - vy * sn, m.height / 2 + vx * sn + vy * c]; } else buf = await sp.png().toBuffer();
      out.push({ ...pt, mode: f.mode ?? pt.mode, input: buf, root, fit: f });   // round 4: the fit table may move a part to another z layer (mode: behind | mid | front), e.g. sheep flaps hang IN FRONT of the wider mochi head
    }
    return out;
  });
  const gearMask = (entry) => memo(`gm:${entry.id}`, async () => { const p = catalog.parts[entry.id]; const im = await raw(`${dir}/parts/${entry.id}.webp`); const m = new Uint8Array(W * H); for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) if (im.rgba[(y * im.w + x) * 4 + 3] > 128) { const X = x + p.offset[0], Y = y + p.offset[1]; if (X >= 0 && Y >= 0 && X < W && Y < H) m[Y * W + X] = 1; } return m; });
  const gearMasks = async (spec) => { const l = []; if (spec.hair && !(spec.cover && hidesHair(spec.cover))) l.push(await gearMask(spec.hair)); if (spec.cover) l.push(await gearMask(spec.cover)); if (!l.length) return null; if (l.length === 1) return l[0]; const m = new Uint8Array(W * H); for (let i = 0; i < m.length; i++) m[i] = l[0][i] | l[1][i]; return m; };
  const headMask = memo('hm', async () => { const m = new Uint8Array(W * H), k = 215 / 202, yMax = HEAD_C[1] + 224; for (let y = 0; y < yMax; y++) for (let x = 0; x < W; x++) if (base.rgba[(y * W + x) * 4 + 3] > 128 && ((x - HEAD_C[0]) / (HEAD_R[0] * k)) ** 2 + ((y - HEAD_C[1]) / (HEAD_R[1] * k)) ** 2 < 1) m[y * W + x] = 1; return m; });
  async function earPlacement(spec, parts) {
    const hm = await headMask; const gm2 = await gearMasks(spec);
    const opaque = (x, y) => { const X = Math.round(x), Y = Math.round(y); if (X < 0 || Y < 0 || X >= W || Y >= H) return false; const p = Y * W + X; return hm[p] === 1 || (gm2 && gm2[p] === 1); };
    const res = [];
    for (const pt of parts) {
      // target = the animal's own canvas position of the root (uv are relative to the nominal ellipse C0/R0), pushed outwards by q = (silhouette with hair / cover) / (bald head silhouette) along the ray
      const dx = pt.uv[0] * R0[0], dy = pt.uv[1] * R0[1], rn = Math.hypot(pt.uv[0], pt.uv[1]), len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
      const De = len / rn, hit = (f, r0) => { for (let r = r0; r > 20; r -= 1) if (f(C0[0] + ux * r, C0[1] + uy * r)) return r; return null; };
      const Db = hit((x, y) => hm[Math.round(y) * W + Math.round(x)] === 1, De * 1.9) ?? De, Ds = hit(opaque, De * 1.9) ?? Db;
      const q = Math.max(Ds / Db, 0.9); const sink = ((pt.adj?.[2] ?? 0) + pt.fit.sink) * (1 + 2 * Math.max(0, q - 1)); const tx = C0[0] + dx * q - ux * sink, ty = C0[1] + dy * q - uy * sink;
      const sg = pt.side === 'L' ? -1 : 1, ax = ((pt.adj?.[0] ?? 0) + pt.fit.dx) * sg, ay = (pt.adj?.[1] ?? 0) + pt.fit.dy;
      res.push({ ...pt, left: Math.round(tx - pt.root[0] + ax), top: Math.round(ty - pt.root[1] + ay), q, tx, ty });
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
    /** ear fit tooling: swap the fit table (and drop cached ear parts) */
    setEarFit(t) { earFit = t; for (const k of [...cache.keys()]) if (k.startsWith('ep:')) cache.delete(k); },
    getEarFit: () => earFit,
    /** QA hook: the placed ear parts of a spec ({mode, left, top, w, h, alpha}) and the head / hair / cover silhouette mask */
    /** ear fit search hook: root targets (before the table's dx / dy) of every ear part of a spec */
    async earTargets(spec) { return (await earPlacement(spec, await earParts(spec.ears, spec.robe, situationOf(spec)))).map((e) => ({ k: e.k, side: e.side, mode: e.mode, file: e.file, tx: e.tx, ty: e.ty, rootPx: e.rootPx, size: e.size, axis: e.axis, fit: e.fit })); },
    async earDebug(spec) {
      const parts = await earPlacement(spec, await earParts(spec.ears, spec.robe, situationOf(spec))); const out = [];
      for (const e of parts) { const { data, info } = await sharp(e.input).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); const a = new Uint8Array(info.width * info.height); for (let i = 0; i < a.length; i++) a[i] = data[i * 4 + 3]; out.push({ mode: e.mode, side: e.side, left: e.left, top: e.top, w: info.width, h: info.height, alpha: a }); }
      const hm = await headMask; const gm = await gearMasks(spec); const sil = new Uint8Array(W * H); for (let i = 0; i < sil.length; i++) sil[i] = hm[i] || (gm && gm[i]) ? 1 : 0;
      return { parts: out, sil };
    },
    async compose(spec, opts = {}) {
      const base0 = await baseLayer(spec.skin, spec.robe, opts, spec.look ?? null, spec.hair?.c ?? null, spec.cheek ?? 'auto', spec.marks ?? []);
      const ears = spec.ears ? await earPlacement(spec, await earParts(spec.ears, spec.robe, situationOf(spec))) : [];
      const earL = (mode) => ears.filter((e) => e.mode === mode).map((e) => ({ input: e.input, left: e.left, top: e.top }));
      const layers = [...earL('behind'), { input: base0, left: 0, top: 0 }, ...earL('mid')];
      const hairTint = (c) => HAIR[c];
      const add = async (slot, entry, tintOf) => { if (!entry) return; const p = catalog.parts[entry.id]; const tint = tintOf(entry.c); layers.push(await spriteLayer(`${dir}/parts/${entry.id}.webp`, p.offset, tint, `s:${entry.id}:${JSON.stringify(tint)}`)); };
      if (opts.only !== 'base') {
        if (spec.beard) await add('beard', spec.beard, (c) => (c === 'same' ? hairTint(spec.hair?.c ?? 2) : hairTint(c)));
        if (!spec.cover || !hidesHair(spec.cover)) await add('hair', spec.hair, hairTint);
        if (spec.cover) await add('cover', spec.cover, (c) => (c === 'robe' ? pal[spec.robe].tints.robe : CLOTH[c]));
        layers.push(...earL('front'));
      }
      if (!opts.noGlasses) { const gp = spec.glasses && catalog.glasses?.patterns?.[spec.glasses];   // round 4: glasses pattern A..E (mochi bake): own sprite + offset, same base
        if (gp) layers.push(await flat(`${dir}/${gp.file}`, J(`${dir}/${gp.meta}`).offset, `glasses:${spec.glasses}`)); else layers.push(await flat(glasses.file, glasses.offset, 'glasses')); }
      const bg = opts.bg ?? { r: 253, g: 252, b: 246, alpha: 1 };
      let img = sharp({ create: { width: W, height: H, channels: 4, background: bg } }).composite(layers);
      if (opts.width) img = sharp(await img.png().toBuffer()).resize(opts.width);
      return opts.raw ? img.raw().toBuffer() : img.png().toBuffer();
    },
  };
}

/** round 3: one composer per contour.  spec.contour = 'round' | 'wide' | 'slim' (baked puffy warps, human-parts/puffy*, same layers / catalog slots) ; absent = the unwarped head.  Lazy: a contour's layers are loaded on first use. */
export async function makeHumanComposer(dir = 'design/concepts/moon/human-parts', root = '.') {
  const cat = J(`${dir}/catalog.json`).contours, set = new Map(); const get = async (id) => { const k = id && cat.ids[id] ? id : null; if (!set.has(k)) set.set(k, await makeComposer(k ? `${dir}/${cat.ids[k].dir}` : dir, root)); return set.get(k); };
  return { contours: Object.keys(cat.ids), compose: async (spec, o) => (await get(spec.contour)).compose(spec, o), earDebug: async (spec) => (await get(spec.contour)).earDebug(spec) };
}
