// foot-slide metric measured on the real skinned bones (FK) in the harness:  node qa/slide.mjs <animals|all> <speeds> [omega=0]
//   a foot is "planted" when its ankle is within 0.8 mm (model units) of the ground; slide = ground-frame speed of a planted ankle (model heights / s, and px/s at the iPhone 390x844 front camera = 700 px per height, and at the temple camera = 79 px per height)
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const [animalsArg = 'all', speedsArg = '0.5,1,1.7,2.6', omegaArg = '0'] = process.argv.slice(2); const A = animalsArg === 'all' ? ['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'] : animalsArg.split(',');
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); await page.goto(`http://localhost:${process.env.RIG_PORT ?? 8943}/page.html`); await page.waitForFunction(() => window.__w?.ready);
const rows = [];
for (const a of A) for (const s of speedsArg.split(',').map(Number)) {
  await page.evaluate((a) => window.__w.load(a, 'fuji'), a); await page.evaluate(([s, o]) => window.__w.drive(null, s, o), [s, +omegaArg]); await page.evaluate(() => window.__w.step(1 / 60, 120));
  const r = await page.evaluate(() => { const dt = 1 / 60; const prev = {}; const slides = []; let contact = 0, frames = 0; let maxReach = 0; for (let i = 0; i < 240; i++) { window.__w.step(dt, 1); const f = window.__w.feet(); frames++; for (const n of ['footL', 'footR']) { const p = [f[n][0], f[n][1], f[n][2] + f.worldZ]; const planted = f[n][1] < 0.075 + 0.0008; if (planted && prev[n]) { slides.push(Math.hypot(p[0] - prev[n][0], p[2] - prev[n][2]) / dt); } if (planted) contact++; prev[n] = planted ? p : null; } } slides.sort((x, y) => x - y); return { n: slides.length, max: slides[slides.length - 1] ?? 0, p95: slides[Math.floor(slides.length * 0.95)] ?? 0, mean: slides.reduce((x, y) => x + y, 0) / (slides.length || 1), contactFrac: contact / (2 * frames) }; });
  rows.push({ a, v: s, ...r }); console.log(a.padEnd(8), 'v', String(s).padEnd(4), 'contact', r.contactFrac.toFixed(2), 'slide mean', (r.mean * 700).toFixed(1), 'p95', (r.p95 * 700).toFixed(1), 'max', (r.max * 700).toFixed(1), 'px/s @iPhone front | temple max', (r.max * 79).toFixed(2)); }
await browser.close();
