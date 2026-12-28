// skeleton overlay on the unskinned mesh:  node qa/overlay.mjs <animals> <out.jpg> [yaws=0,90]   (needs serve.mjs on A3D_RIG_PORT 8941 with the view0 harness)
import { createRequire } from 'node:module'; import { readFileSync } from 'node:fs';
import { bonesOf } from '../skeleton.mjs';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core'); const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [animals, out, yawArg = '0,90'] = process.argv.slice(2); const yaws = yawArg.split(',').map(Number); const FITS = JSON.parse(readFileSync(new URL('../fits.json', import.meta.url)));
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`http://localhost:${process.env.RIG_PORT ?? 8941}/page.html?base=/animal3d`); await p.waitForFunction(() => window.__v?.ready);
const tiles = [];
for (const a of animals.split(',')) { await p.evaluate((a) => window.__v.load(a), a); const bones = bonesOf(FITS[a]); const lines = [], pts = [];
  for (const bn of bones) { const pw = bn.parent >= 0 ? bones[bn.parent].world : bn.world; lines.push([...pw, ...bn.world]); pts.push(bn.world); if (bn.tip) lines.push([...bn.world, ...bn.tip]); }
  await p.evaluate(([l, q]) => window.__v.debug(l, q), [lines, pts]);
  for (const y of yaws) { await p.evaluate((y) => window.__v.show(y, { y: 0.5, dist: 3.1, fov: 22 }), y); tiles.push(await sharp(await p.screenshot()).resize(390, 844).png().toBuffer()); } }
await sharp({ create: { width: 390 * yaws.length, height: 844 * Math.ceil(tiles.length / yaws.length), channels: 3, background: '#fff' } }).composite(tiles.map((t, i) => ({ input: t, left: (i % yaws.length) * 390, top: Math.floor(i / yaws.length) * 844 }))).jpeg({ quality: 85 }).toFile(out);
await b.close();
