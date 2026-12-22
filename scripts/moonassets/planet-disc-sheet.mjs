// verification sheet: each RGBA picture composited on dark navy, white and lilac, with a label.  node planet-disc-sheet.mjs <out.png> <cell px> label=path label=path ...
import { createRequire } from 'node:module';
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const [OUT, CELL, ...items] = process.argv.slice(2), C = Number(CELL), LAB = 22;
const BG = [['#16213e', '#e8ecf8'], ['#ffffff', '#333333'], ['#cdb8ea', '#222222']];
const comps = [];
for (const [bi, [bg, fg]] of BG.entries()) for (const [i, it] of items.entries()) {
  const [label, path] = [it.slice(0, it.indexOf('=')), it.slice(it.indexOf('=') + 1)];
  const x = i * C, y = bi * (C + LAB);
  comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${C}" height="${C + LAB}"><rect width="${C}" height="${C + LAB}" fill="${bg}"/><text x="6" y="16" font-family="DejaVu Sans,sans-serif" font-size="13" fill="${fg}">${label}</text></svg>`), left: x, top: y });
  comps.push({ input: await sharp(path).resize(C, C, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer(), left: x, top: y + LAB });
}
await sharp({ create: { width: C * items.length, height: (C + LAB) * 3, channels: 4, background: '#fff' } }).composite(comps).png().toFile(OUT);
