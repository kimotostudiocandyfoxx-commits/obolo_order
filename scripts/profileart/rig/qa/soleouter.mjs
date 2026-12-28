// proves the sole step only touched the feet:  node qa/soleouter.mjs <animals> <portBefore> <portAfter>   -> rows (fraction of the 390x844 frame, full-figure camera) where pixels differ by > 8 / 255; must start below the ankle
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core'); const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [animals, pb, pa] = process.argv.slice(2); const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const open = async (port) => { const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage(); await p.goto(`http://localhost:${port}/page.html?dsf=1`); await p.waitForFunction(() => window.__w?.ready); return p; };
const [P0, P1] = [await open(pb), await open(pa)];
for (const a of animals.split(',')) { let top = 1e9, bot = -1, cnt = 0; for (const [view, colour, look] of [['front', 'fuji', 'soft'], ['side', 'sakura', null], ['back', 'ruri', 'bold'], ['q34', 'wakaba', 'normal']]) {
  const shot = async (p) => { await p.evaluate(([a, c, l]) => window.__w.load(a, c, l), [a, colour, look]); await p.evaluate((v) => { window.__w.cam(v, { y: 0.45, dist: 3.6 }); window.__w.draw(); }, view); return sharp(await p.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true }); };
  const [o, n] = [await shot(P0), await shot(P1)]; const w = o.info.width; for (let i = 0; i < o.data.length; i += 3) { const d = Math.max(Math.abs(o.data[i] - n.data[i]), Math.abs(o.data[i + 1] - n.data[i + 1]), Math.abs(o.data[i + 2] - n.data[i + 2])); if (d > 8) { const y = Math.floor(i / 3 / w); top = Math.min(top, y); bot = Math.max(bot, y); cnt++; } } }
  console.log(a.padEnd(8), 'differing px', cnt, 'rows', top, '-', bot, '(of 844)'); }
await b.close();
