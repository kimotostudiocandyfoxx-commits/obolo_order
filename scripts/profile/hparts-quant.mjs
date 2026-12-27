// E1 recolour readability numbers: omega mouth vs skin, lens vs skin and head outline vs skin on all 12 tones; hair vs skin on the forehead; gamut check.  node scripts/profile/hparts-quant.mjs <dir> [root]
import { makeComposer, SKIN, HAIR } from './hparts-compose.mjs';
import { sharp, W } from './hparts-lib.mjs';
const [dir, root = '.'] = process.argv.slice(2);
const C = await makeComposer(dir, root);
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const Y = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const cr = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const rows = [];
for (let s = 0; s < 12; s++) {
  const buf = await C.compose({ skin: s, hair: null, beard: null, cover: null, ears: 'dog', robe: 'mint' }, { raw: true });
  const px = (x, y) => { const i = (y * W + x) * 4; return Y(buf[i], buf[i + 1], buf[i + 2]); };
  // skin = forehead patch, mouth = darkest/lightest-contrast pixel of the omega rect, lens = centre of left lens, outline = the head contour pixel row at y=380 left edge
  let skin = 0, n = 0; for (let y = 250; y < 280; y++) for (let x = 470; x < 550; x++) { skin += px(x, y); n++; } skin /= n;
  let m = skin, mc = 0; for (let y = 450; y < 488; y++) for (let x = 474; x < 552; x++) { const v = px(x, y), c = cr(v, skin); if (c > mc) { mc = c; m = v; } }
  const lens = px(420, 397);
  let oc = 0; for (let x = 300; x < 330; x++) { const c = cr(px(x, 400), skin); if (c > oc) oc = c; }
  rows.push({ skin: s, L: SKIN[s].L, mouth: +mc.toFixed(2), lens: +cr(lens, skin).toFixed(2), outline: +oc.toFixed(2) });
}
console.table(rows);
// hair vs skin contrast on 14 hair colours x lightest/darkest skin: forehead hairline area is hair on skin; report min contrast ratio of hair mean vs skin mean
const hs = [];
for (const skin of [0, 11]) for (let c = 0; c < 14; c++) {
  const buf = await C.compose({ skin, hair: { id: 'hair-curls', c }, beard: null, cover: null, ears: 'cat', robe: 'sky' }, { raw: true });
  let hy = 0, hn = 0; for (let y = 60; y < 120; y++) for (let x = 450; x < 580; x++) { const i = (y * W + x) * 4; hy += Y(buf[i], buf[i + 1], buf[i + 2]); hn++; } hy /= hn;
  let sy = 0, sn = 0; for (let y = 250; y < 280; y++) for (let x = 470; x < 550; x++) { const i = (y * W + x) * 4; sy += Y(buf[i], buf[i + 1], buf[i + 2]); sn++; } sy /= sn;
  hs.push({ skin, hair: c, contrast: +cr(hy, sy).toFixed(2) });
}
console.log('hair/skin contrast min', Math.min(...hs.map((h) => h.contrast)), JSON.stringify(hs.filter((h) => h.contrast < 1.3)));
