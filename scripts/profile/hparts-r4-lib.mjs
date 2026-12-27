// round 4 helpers: iPhone-portrait contact sheets (2 columns of 390 pt = 780 px) + head situations of the catalog.
import { sharp } from './hparts-lib.mjs';
export const T = 390, LH = 22;
export const HEAD = { left: 32, top: 0, width: 960, height: 840 };
export const tile = async (comp, spec, label, crop = HEAD, opts) => { const b = await comp.compose(spec, opts); const h = Math.round(T * crop.height / crop.width); return { img: await sharp(b).extract(crop).resize(T, h, { kernel: 'lanczos3' }).png().toBuffer(), label, h }; };
export const sheet = async (tiles, file, cols = 2) => {
  const th = Math.max(...tiles.map((t) => t.h)) + LH, rows = Math.ceil(tiles.length / cols), comps = [];
  tiles.forEach((t, i) => { const x = (i % cols) * T, y = Math.floor(i / cols) * th; comps.push({ input: t.img, left: x, top: y }); comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${T}" height="${LH}"><text x="6" y="16" font-family="DejaVu Sans, Arial, sans-serif" font-size="13" fill="#3b2f2a">${t.label.replace(/&/g, '&amp;')}</text></svg>`), left: x, top: y + t.h }); });
  await sharp({ create: { width: T * cols, height: th * rows, channels: 3, background: '#fdfcf6' } }).composite(comps).jpeg({ quality: 84 }).toFile(file); return file;
};
/** head situations of a catalog: bald, every hair, every cover (a hiding cover replaces the hair), hair + skullcap/headband.  [{key, spec parts}] */
export function situations(cat) {
  const P = cat.parts, hairs = Object.keys(P).filter((k) => P[k].slot === 'hair'), covers = Object.keys(P).filter((k) => P[k].slot === 'cover');
  const out = [{ key: 'bald', spec: {} }];
  for (const h of hairs) out.push({ key: h.replace('hair-', ''), spec: { hair: { id: h, c: 3 } } });
  for (const c of covers) { const hides = P[c].hidesHair !== false; out.push({ key: c.replace('cover-', ''), spec: { cover: { id: c, c: 2 } } }); if (!hides) for (const h of ['hair-short', 'hair-long', 'hair-curls', 'hair-undercut']) out.push({ key: `${c.replace('cover-', '')}+${h.replace('hair-', '')}`, spec: { hair: { id: h, c: 3 }, cover: { id: c, c: 2 } } }); }
  return out;
}
export const BEARDS = (cat) => Object.keys(cat.parts).filter((k) => cat.parts[k].slot === 'beard');
