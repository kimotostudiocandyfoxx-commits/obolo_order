// rest-pose parity: the skinned model at its bind pose vs the ORIGINAL unskinned model, same shader, same camera:  node qa/parity.mjs <animals|all> [out.json]
// needs the harness server with /orig (original glbs + assets) next to /animal3d (skinned).
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core'); const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const A = (process.argv[2] ?? 'all') === 'all' ? ['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'] : process.argv[2].split(',');
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const open = async (base) => { const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.goto(`http://localhost:${process.env.RIG_PORT ?? 8943}/page.html?base=${base}&dsf=2`); await p.waitForFunction(() => window.__w?.ready); return p; };
const pOld = await open('/orig'), pNew = await open('/animal3d'); const res = {};
for (const a of A) { let worst = { max: 0, frac: 0, mean: 0 };
  for (const [colour, view, look] of [['fuji', 'front', null], ['sakura', 'side', null], ['ruri', 'back', null], ['wakaba', 'q34', 'soft']]) {
    const shot = async (p) => { await p.evaluate(([a, c, l]) => window.__w.load(a, c, l), [a, colour, look]); await p.evaluate((v) => { window.__w.cam(v); window.__w.draw(); }, view); return sharp(await p.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true }); };
    const [o, n] = [await shot(pOld), await shot(pNew)]; let max = 0, sum = 0, bad = 0; const N = o.info.width * o.info.height;
    for (let i = 0; i < o.data.length; i += 3) { const d = Math.max(Math.abs(o.data[i] - n.data[i]), Math.abs(o.data[i + 1] - n.data[i + 1]), Math.abs(o.data[i + 2] - n.data[i + 2])); sum += d; if (d > max) max = d; if (d > 8) bad++; }
    const r = { max, mean: sum / N, frac: bad / N }; if (r.frac > worst.frac) worst = r; }
  res[a] = worst; console.log(a.padEnd(8), 'max', worst.max, 'mean', worst.mean.toFixed(4), 'px>8:', (worst.frac * 100).toFixed(4) + '%'); }
await browser.close(); if (process.argv[3]) (await import('node:fs')).writeFileSync(process.argv[3], JSON.stringify(res, null, 1));
