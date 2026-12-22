// Labelled contact sheets for the furniture concepts (no API call). Labels sit in a band under the picture so they never cover an item.
//   M3D_TOOLS=<dir with sharp> node scripts/moonassets/furniture-contact.mjs design/concepts/moon/furniture
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
const OUT = process.argv[2];
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const NAMES = { sheetA: ['1 cloud-cushion', '2 plush-star', '3 round-table', '4 crescent-bookshelf', '5 crescent-swing'], sheetB: ['6 moon-lamp', '7 telescope', '8 moon-flower-pot', '9 mailbox', '10 mini-planet'] };
for (const id of Object.keys(NAMES)) {
  if (!existsSync(`${OUT}/${id}.png`)) continue;
  const W = 1536, H = 1024, B = 96;
  const XS = [1 / 6, 1 / 2, 5 / 6, 1 / 3, 2 / 3];
  const cells = NAMES[id].map((n, i) => { const x = Math.round(W * XS[i]); const y = i < 3 ? 34 : 78; return `<text x="${x}" y="${y}" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="700" fill="#33295a" text-anchor="middle">${n}</text>`; }).join('') + `<text x="14" y="34" font-family="DejaVu Sans, Arial, sans-serif" font-size="14" fill="#8a7daf">top row</text><text x="14" y="78" font-family="DejaVu Sans, Arial, sans-serif" font-size="14" fill="#8a7daf">bottom row</text>`;
  const band = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${B}"><rect width="${W}" height="${B}" fill="#f4efe6"/>${cells}</svg>`);
  const pic = await sharp(`${OUT}/${id}.png`).png().toBuffer();
  await sharp({ create: { width: W, height: H + B, channels: 3, background: '#f4efe6' } }).composite([{ input: pic, top: 0, left: 0 }, { input: band, top: H, left: 0 }]).png().toFile(`${OUT}/contact-${id}.png`);
  console.log('wrote', `${OUT}/contact-${id}.png`);
}
