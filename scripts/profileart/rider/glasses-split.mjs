// Cut the Bati-glasses turnaround sheet (design/concepts/moon/profile-art/a3d-glassessheet.webp, 3 views in a row on white: front, side, back) into the 3 Tripo input pictures
//   scripts/profileart/a3d-refs/views/glasses-{front,side,back}.jpg  (1024 x 1024 white canvas, ONE common scale so the views keep their relative size, each centred on its bounding box)
//   node scripts/profileart/rider/glasses-split.mjs [sheet]      env: M3D_TOOLS (sharp)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const sheet = process.argv[2] ?? 'design/concepts/moon/profile-art/a3d-glassessheet.webp';
const meta = await sharp(sheet).metadata(); const flat = await sharp(sheet).flatten({ background: '#fff' }).removeAlpha().raw().toBuffer();
const ink = new Uint8Array(meta.width); for (let y = 0; y < meta.height; y++) for (let x = 0; x < meta.width; x++) { const i = (y * meta.width + x) * 3; if (Math.min(flat[i], flat[i + 1], flat[i + 2]) < 225) ink[x] = 1; }
// the emptiest white column run nearest to 1/3 and 2/3
const cutNear = (c) => { let best = c, bd = 1e9; for (let x = 1; x < meta.width - 1; x++) { if (ink[x]) continue; let a = x; while (a > 0 && !ink[a - 1]) a--; let b = x; while (b < meta.width - 1 && !ink[b + 1]) b++; const mid = (a + b) / 2, d = Math.abs(mid - c) - (b - a) * 0.5; if (d < bd) { bd = d; best = Math.round(mid); } x = b; } return best; };
const cuts = [0, cutNear(meta.width / 3), cutNear((2 * meta.width) / 3), meta.width]; console.log('cuts', cuts);
const bbox = async (buf) => { const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true }); let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) { const i = (y * info.width + x) * 3; if (Math.min(data[i], data[i + 1], data[i + 2]) < 225) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } } return { x0, y0, x1, y1 }; };
const parts = []; for (let k = 0; k < 3; k++) { const buf = await sharp(sheet).extract({ left: cuts[k], top: 0, width: cuts[k + 1] - cuts[k], height: meta.height }).flatten({ background: '#fff' }).toBuffer(); parts.push({ buf, b: await bbox(buf) }); }
const big = Math.max(...parts.map((p) => Math.max(p.b.x1 - p.b.x0 + 1, p.b.y1 - p.b.y0 + 1))); const k = 800 / big; mkdirSync('scripts/profileart/a3d-refs/views', { recursive: true });
['front', 'side', 'back'].forEach(async (name, i) => { const { buf, b } = parts[i]; const w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1; const crop = await sharp(buf).extract({ left: b.x0, top: b.y0, width: w, height: h }).resize(Math.round(w * k), Math.round(h * k)).toBuffer();
  await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#ffffff' } }).composite([{ input: crop, left: Math.round(512 - (w * k) / 2), top: Math.round(512 - (h * k) / 2) }]).jpeg({ quality: 93 }).toFile(`scripts/profileart/a3d-refs/views/glasses-${name}.jpg`); console.log(name, w, h, 'scale', k.toFixed(3)); });
