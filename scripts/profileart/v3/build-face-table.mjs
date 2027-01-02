// builds apps/web/lib/animal3d/v3/faceTable.json from measured/<a>.json (+ art bbox) : no copied numbers, every animal from its own original. node build-face-table.mjs
import fs from 'node:fs'; import { createRequire } from 'node:module';
const sharp = createRequire(process.env.SHARP_FROM ?? '/tmp/claude-0/m3d-tools/')('sharp'); const here = new URL('.', import.meta.url).pathname; const web = new URL('../../../apps/web/', import.meta.url).pathname;
const A = ['wolf', 'dog', 'cat', 'rabbit', 'hamster', 'koala', 'deer', 'sheep', 'fox']; const out = {};
for (const a of A) { const M = JSON.parse(fs.readFileSync(`${here}measured/${a}.json`)); const src = a === 'fox' ? new URL('../a3d-refs/fox-front.jpg', import.meta.url).pathname : `${web}public/profile-default/${a}.webp`;
  const { data, info } = await sharp(src).flatten({ background: '#fff' }).removeAlpha().raw().toBuffer({ resolveWithObject: true }); let t = 1e9, b = -1; for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) { const i = (y * info.width + x) * 3; if (data[i] + data[i + 1] + data[i + 2] < 690) { t = Math.min(t, y); b = Math.max(b, y); } }
  const p = M.px, h = M.hw; out[a] = { source: src.replace(/^.*\/(apps|scripts)\//, '$1/'), art: { feetY: b, pxPerUnit: b - t, eyeY: p.eyeY, hw: p.HW, cx: p.cx, headCx: p.headCx }, lens: { du: h.lensDu, dy: h.lensDy, r: h.lensR } }; }
fs.writeFileSync(`${web}lib/animal3d/v3/faceTable.json`, JSON.stringify(out, null, 1)); console.log(Object.keys(out).join(' '));
