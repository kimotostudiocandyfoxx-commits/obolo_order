// compose OLD (top) / NEW (bottom) real-stage shots:  node qa/stagecmp-sheet.mjs <out.jpg> <oldDir> <newDir> <prefix> <n> [cols=n] [tileW=390]
import { createRequire } from 'node:module'; const sharp = createRequire('/tmp/claude-0/m3d-tools/')('sharp');
const [out, od, nd, pre, n, cols = n, tw = '390'] = process.argv.slice(2); const N = +n, C = +cols, T = +tw; const files = (d) => Array.from({ length: N }, (_, i) => `${d}/${pre}-${String(i).padStart(2, '0')}.png`);
const th = Math.round((T * 1110) / 800); const tile = async (f) => sharp(f).extract({ left: 0, top: 760, width: 800, height: 1110 }).resize(T, th).toBuffer(); const rows = Math.ceil(N / C); const comp = [];
for (const [k, d] of [['old', od], ['new', nd]]) { const fs = files(d); for (let i = 0; i < N; i++) comp.push({ input: await tile(fs[i]), left: (i % C) * T, top: ((k === 'new' ? rows : 0) + Math.floor(i / C)) * th }); }
await sharp({ create: { width: T * C, height: th * rows * 2, channels: 3, background: '#2b2142' } }).composite(comp).jpeg({ quality: 86 }).toFile(out);
