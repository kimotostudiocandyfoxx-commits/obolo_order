// Split a turnaround sheet (3 views in a row, white background) into side + back pictures at the SAME figure height as the front, on a 1024x1536 white canvas: scripts/profileart/a3d-refs/views/<animal>-{side,back}.jpg
//   node scripts/profileart/a3d-split.mjs <animal> <sheet.webp> [sideIndex=1 backIndex=2] [--front] [--flip-back] [--self --cw=1536]    env: M3D_TOOLS (sharp)
//   T / A pose sheets (wolfT, wolfA): node scripts/profileart/a3d-split.mjs wolfT design/concepts/moon/profile-art/a3d-wolfTsheet.webp --self --cw=1536  (the three views share one 1536x1536 canvas)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const FLIP = process.argv.includes('--flip-back'); // mirror the back view (a sheet whose back-view tail sits on the wrong side)
const [a, sheet, si = 1, bi = 2] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
const bbox = async (buf, T = 236) => { const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true }); let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) { const i = (y * info.width + x) * 3; if (Math.min(data[i], data[i + 1], data[i + 2]) < T) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } } return { x0, y0, x1, y1, w: info.width, h: info.height }; };
const A0 = a.replace(/\d+$/, ''); // 'sheep2' = a second sheet of 'sheep'
const WITHFRONT = process.argv.includes('--front'); // also write views/<a>-front.jpg = the sheet's own front view (when the painted front shows a tail the back view does not)
const SELF = process.argv.includes('--self'); // T / A pose sheets: there is no painted standing front to size against, the sheet's OWN front view sets the figure height / top line (implies --front)
const CW = +((process.argv.find((x) => x.startsWith('--cw=')) ?? '--cw=1024').slice(5)); // canvas width (T-pose views are wider than 1024 px at full height: use --cw=1536)
let fb = SELF ? null : await bbox(`scripts/profileart/a3d-refs/${A0}-front.jpg`), FH = SELF ? 0 : fb.y1 - fb.y0 + 1; if (fb) console.log('front bbox', fb);
const meta = await sharp(sheet).metadata();
// cut columns: the emptiest column run (all-white) nearest to 1/3 and 2/3 of the width
const flat = await sharp(sheet).flatten({ background: '#fff' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const colInk = new Uint8Array(meta.width); for (let y = 0; y < meta.height; y++) for (let x = 0; x < meta.width; x++) { const i = (y * meta.width + x) * 3; if (Math.min(flat.data[i], flat.data[i + 1], flat.data[i + 2]) < 236) colInk[x] = 1; }
const cutNear = (c) => { let best = c, bd = 1e9; for (let x = 1; x < meta.width - 1; x++) { if (colInk[x]) continue; let a = x; while (a > 0 && !colInk[a - 1]) a--; let b = x; while (b < meta.width - 1 && !colInk[b + 1]) b++; const mid = (a + b) / 2, w = b - a; if (w < 6) continue; const d = Math.abs(mid - c) - w * 0.5; if (d < bd) { bd = d; best = Math.round(mid); } } return best; };
const CUTS = (process.argv.find((x) => x.startsWith('--cuts=')) ?? '').slice(7).split(',').filter(Boolean).map(Number); // --cuts=573,986: explicit column cuts (a sheet whose side-view tail touches the back view has no empty column)
const cuts = CUTS.length === 2 ? [0, ...CUTS, meta.width] : [0, cutNear(meta.width / 3), cutNear((2 * meta.width) / 3), meta.width]; console.log('cuts', cuts);
mkdirSync('scripts/profileart/a3d-refs/views', { recursive: true });
if (SELF) { const p0 = await sharp(sheet).extract({ left: cuts[0], top: 0, width: cuts[1] - cuts[0], height: meta.height }).flatten({ background: '#fff' }).toBuffer(); fb = await bbox(p0); console.log('own front bbox', fb); FH = 1280; fb = { ...fb, y0: 128 }; /* the figure is scaled to 1280 px tall, top line at 128, on the 1536 canvas (all three views) */ }
for (const [name, idx] of [['side', +si], ['back', +bi], ...(WITHFRONT || SELF ? [['front', 0]] : [])]) {
  const part = await sharp(sheet).extract({ left: cuts[idx], top: 0, width: cuts[idx + 1] - cuts[idx], height: meta.height }).flatten({ background: '#fff' }).toBuffer();
  const b = await bbox(part); const bh = b.y1 - b.y0 + 1, bw = b.x1 - b.x0 + 1, k = FH / bh;
  let cr = sharp(part).extract({ left: b.x0, top: b.y0, width: bw, height: bh }).resize(Math.round(bw * k), FH); if (FLIP && name === 'back') cr = cr.flop(); const crop = await cr.toBuffer();
  const left = Math.round(CW / 2 - (bw * k) / 2), top = fb.y0;
  await sharp({ create: { width: CW, height: 1536, channels: 3, background: '#ffffff' } }).composite([{ input: crop, left: Math.max(0, left), top }]).jpeg({ quality: 93 }).toFile(`scripts/profileart/a3d-refs/views/${a}-${name}.jpg`);
  console.log(name, 'bbox', b, 'scale', k.toFixed(3));
}
