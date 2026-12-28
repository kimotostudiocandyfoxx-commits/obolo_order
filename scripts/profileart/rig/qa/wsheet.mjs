// weight sheet: node qa/wsheet.mjs <skinned-dir> <animals> <out.jpg> [yaws]   (serves nothing: needs a server on RIG_PORT whose roots include the wview harness and the skinned dir at /skin)
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core'); const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [animals, out, yawArg = '0,90,180'] = process.argv.slice(2); const yaws = yawArg.split(',').map(Number);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`http://localhost:${process.env.RIG_PORT ?? 8942}/page.html?base=/skin`); await p.waitForFunction(() => window.__v?.ready); const tiles = [];
for (const a of animals.split(',')) { await p.evaluate((a) => window.__v.load(a), a); for (const y of yaws) { await p.evaluate(([y, Y, D]) => window.__v.show(y, { y: Y, dist: D }), [y, +(process.env.Y ?? 0.5), +(process.env.DIST ?? 3.1)]); tiles.push(await sharp(await p.screenshot()).resize(390, 844).png().toBuffer()); } }
await sharp({ create: { width: 390 * yaws.length, height: 844 * Math.ceil(tiles.length / yaws.length), channels: 3, background: '#fff' } }).composite(tiles.map((t, i) => ({ input: t, left: (i % yaws.length) * 390, top: Math.floor(i / yaws.length) * 844 }))).jpeg({ quality: 85 }).toFile(out); await b.close();
