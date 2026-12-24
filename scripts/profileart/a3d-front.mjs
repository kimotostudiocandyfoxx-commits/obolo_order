// Cut each animal's base art (design/concepts/animal-robe/...) from its paper background onto plain white: scripts/profileart/a3d-refs/<animal>-front.jpg (the Tripo front view + the sheet reference).
//   node scripts/profileart/a3d-front.mjs [animal...]      env: M3D_TOOLS (sharp)
// Background = the connected region of "paper" pixels (close to the corner colour) reachable from the image border; the figure's thin brown outline closes it. A 2 px feather is composited on white.
import { sharp, ROOT, SOURCES, ANIMALS } from '../profile/io.mjs';
import { mkdirSync } from 'node:fs';
const out = `${ROOT}/scripts/profileart/a3d-refs`; mkdirSync(out, { recursive: true });
for (const a of (process.argv.length > 2 ? process.argv.slice(2) : ANIMALS)) {
  const { data, info } = await sharp(`${ROOT}/${SOURCES[a]}`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const px = (i) => [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
  let m = [0, 0, 0]; for (const i of [0, w - 1, w * (h - 1), w * h - 1]) { const p = px(i); m = m.map((v, k) => v + p[k] / 4); }
  const T = 26; // distance to the paper colour
  const isBg = (i) => { const p = px(i); return Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2]) < T; };
  const bg = new Uint8Array(w * h), st = [];
  for (let x = 0; x < w; x++) { st.push(x, w * (h - 1) + x); } for (let y = 0; y < h; y++) { st.push(y * w, y * w + w - 1); }
  while (st.length) { const i = st.pop(); if (bg[i] || !isBg(i)) continue; bg[i] = 1; const x = i % w; if (x > 0) st.push(i - 1); if (x < w - 1) st.push(i + 1); if (i >= w) st.push(i - w); if (i < w * (h - 1)) st.push(i + w); }
  // alpha = 1 - background, feathered; holes (enclosed paper, e.g. between tail and body) stay as figure colour only if not reachable: they are reachable only if open, so they are bg already when open
  const al = Buffer.alloc(w * h); for (let i = 0; i < w * h; i++) al[i] = bg[i] ? 0 : 255;
  const bl = await sharp(al, { raw: { width: w, height: h, channels: 1 } }).blur(1.2).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true }); const alpha = bl.data; if (bl.info.channels !== 1) throw new Error('alpha channels ' + bl.info.channels);
  const rgba = Buffer.alloc(w * h * 4); for (let i = 0; i < w * h; i++) { rgba[i * 4] = data[i * 3]; rgba[i * 4 + 1] = data[i * 3 + 1]; rgba[i * 4 + 2] = data[i * 3 + 2]; rgba[i * 4 + 3] = alpha[i]; }
  await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).flatten({ background: '#ffffff' }).jpeg({ quality: 93 }).toFile(`${out}/${a}-front.jpg`);
  console.log(a, w, h, 'paper', m.map(Math.round).join(','), 'bg%', Math.round(100 * bg.reduce((s, v) => s + v, 0) / (w * h)));
}
