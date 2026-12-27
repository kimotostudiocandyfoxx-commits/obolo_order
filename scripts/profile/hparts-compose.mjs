// E1 human parts compositor (node twin of what the web worker would do). Pure layers over the fixed 1024x1536 base, OKLab recolour = the animals' code (recolour-core.mjs).
//   import { makeComposer } from './hparts-compose.mjs';  const C = await makeComposer(dir);  const png = await C.compose(spec);
// spec = { skin: 0..11, hair: {id, c: 0..13}|null, beard: {id, c: 0..13|'same'}|null, cover: {id, c: 0..11|'robe'}|null, ears: 'deer', robe: 'sakura'|..., marks?: not in E1 }
// z-order (bottom to top): base(skin, blush, robe, boot) < beard < hair < cover < ears < glasses.  A cover (hijab / turban) hides the hair sprite.
import { readFileSync } from 'node:fs';
import { sharp, W, H } from './hparts-lib.mjs';
import { recolourPixels, regionStats, hexToOklch } from './recolour-core.mjs';
const J = (p) => JSON.parse(readFileSync(p, 'utf8'));
export const SKIN = [[0.93,0.035,65],[0.89,0.045,62],[0.85,0.055,60],[0.80,0.065,58],[0.74,0.075,57],[0.68,0.08,55],[0.62,0.08,52],[0.55,0.075,50],[0.48,0.07,48],[0.42,0.06,46],[0.38,0.05,44],[0.33,0.04,42]].map(([L, C, h]) => ({ L, C, h }));
export const HAIR = ['#1d1a19', '#3a2a21', '#5a3d2b', '#7b4b2f', '#a8452a', '#c46a35', '#d6b56f', '#eadfb0', '#9a9a9a', '#f1f1ee', '#e87fb0', '#3fb5a6', '#4a77d8', '#8a5ad6'].map(hexToOklch);
export const CLOTH = ['#f2efe6', '#bdb8ae', '#7d7870', '#3b3a3f', '#1f2a44', '#3d6e9e', '#2f7a63', '#6b8f4e', '#b7452e', '#c9822f', '#7a3f6e', '#d98aa3'].map(hexToOklch);
export const ROBES = ['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri'];
export const EARS = ['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'];
const blushOf = (s) => ({ L: Math.max(0.3, s.L - 0.035), C: Math.min(0.07, 0.03 + s.C * 0.5), h: 28 + (s.h - 60) * 0.5 });

// omega-mouth ink: dark brown on light skin, a light warm brown on dark skin (a per-tone line colour so it stays readable)
export const mouthOf = (s) => ({ L: s.L > 0.62 ? 0.30 : Math.min(0.92, s.L + 0.38), C: 0.05, h: 50 });
export async function makeComposer(dir = 'design/concepts/moon/human-parts', root = '.') {
  const pal = J(`${root}/apps/web/lib/profile/palettes.json`).colours, rs = J(`${root}/apps/web/lib/profile/regionStats.json`);
  const raw = async (f) => { const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { rgba: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), w: info.width, h: info.height }; };
  const base = await raw(`${dir}/base.webp`);
  const lab = await (async () => { const { data } = await sharp(`${dir}/base.region.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const o = new Uint8Array(W * H); for (let i = 0; i < o.length; i++) o[i] = Math.max(0, Math.round((data[i * 3] - 20) / 26)); return o; })();
  const baseStats = regionStats(base.rgba, W, H, lab);
  const glasses = { ...J(`${dir}/glasses.meta.json`), file: `${dir}/glasses.webp` };
  const catalog = J(`${dir}/catalog.json`);
  const earMeta = J(`${dir}/ears/ears.meta.json`);
  const cache = new Map(); const memo = async (k, f) => { if (!cache.has(k)) cache.set(k, await f()); return cache.get(k); };
  const png = (rgba, w, h) => sharp(Buffer.from(rgba.buffer, rgba.byteOffset, rgba.length), { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();

  const baseLayer = (skin, robe) => memo(`b:${skin}:${robe}`, async () => {
    const t = []; const s = SKIN[skin], r = pal[robe].tints;
    t[9] = s; t[7] = blushOf(s); t[8] = mouthOf(s); t[1] = r.robe; t[3] = r.boot;
    const out = recolourPixels(base.rgba, W, H, lab, baseStats, t);
    return png(out, W, H);
  });
  const spriteLayer = (file, offset, tint, key) => memo(key, async () => {
    const im = await raw(file); const n = im.w * im.h; const l = new Uint8Array(n); for (let i = 0; i < n; i++) if (im.rgba[i * 4 + 3] > 8) l[i] = 10;
    const st = regionStats(im.rgba, im.w, im.h, l); const stats = []; stats[10] = st[10]; const tints = []; tints[10] = tint;
    return { input: await png(recolourPixels(im.rgba, im.w, im.h, l, stats, tints), im.w, im.h), left: offset[0], top: offset[1] };
  });
  const earLayer = (animal, colour) => memo(`e:${animal}:${colour}`, async () => {
    const im = await raw(`${dir}/ears/${animal}.webp`);
    const { data, info } = await sharp(`${dir}/ears/${animal}.lab.png`).raw().toBuffer({ resolveWithObject: true }); const l = new Uint8Array(im.w * im.h); for (let i = 0; i < l.length; i++) l[i] = data[i * info.channels] === 4 ? 4 : 0;
    const e = rs[animal].regions.ear; const stats = []; stats[4] = { L: e.L, C: e.C, h: e.h }; const tints = []; tints[4] = pal[colour].tints.ear;
    const meta = earMeta[animal];
    return { input: await png(recolourPixels(im.rgba, im.w, im.h, l, stats, tints), im.w, im.h), left: meta.offset[0], top: meta.offset[1] };
  });
  const flat = (file, offset, key) => memo(key, async () => ({ input: await sharp(file).png().toBuffer(), left: offset[0], top: offset[1] }));
  return {
    catalog,
    async compose(spec, opts = {}) {
      const layers = [await baseLayer(spec.skin, spec.robe)].map((b) => ({ input: b, left: 0, top: 0 }));
      const hairTint = (c) => HAIR[c];
      const add = async (slot, entry, tintOf) => { if (!entry) return; const p = catalog.parts[entry.id]; const tint = tintOf(entry.c); layers.push(await spriteLayer(`${dir}/parts/${entry.id}.webp`, p.offset, tint, `s:${entry.id}:${JSON.stringify(tint)}`)); };
      if (spec.beard) await add('beard', spec.beard, (c) => (c === 'same' ? hairTint(spec.hair?.c ?? 2) : hairTint(c)));
      if (!spec.cover) await add('hair', spec.hair, hairTint);
      if (spec.cover) await add('cover', spec.cover, (c) => (c === 'robe' ? pal[spec.robe].tints.robe : CLOTH[c]));
      layers.push(await earLayer(spec.ears, spec.robe));
      layers.push(await flat(glasses.file, glasses.offset, 'glasses'));
      const bg = opts.bg ?? { r: 253, g: 252, b: 246, alpha: 1 };
      let img = sharp({ create: { width: W, height: H, channels: 4, background: bg } }).composite(layers);
      if (opts.width) img = sharp(await img.png().toBuffer()).resize(opts.width);
      return opts.raw ? img.raw().toBuffer() : img.png().toBuffer();
    },
  };
}
