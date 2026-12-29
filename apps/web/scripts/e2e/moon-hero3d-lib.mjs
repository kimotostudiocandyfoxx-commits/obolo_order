// shared helpers for the Moon hero lane recordings (harness page, manual time, fixed-step screenshots)
import { createRequire } from 'node:module'; import fs from 'node:fs';
const require = createRequire('/opt/node-tools/'); export const { chromium } = require('playwright-core');
export async function open({ size = '390x844', dsf = 1, q = 'animal=dog', port = 3932 } = {}) {
  const [w, h] = size.split('x').map(Number);
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const page = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, hasTouch: true, isMobile: true })).newPage();
  const logs = [];
  page.on('pageerror', (e) => { logs.push('PAGEERR ' + e.message); console.log('PAGEERR', e.message); }); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { logs.push(m.text().slice(0, 200)); console.log('CONSOLE', m.type(), m.text().slice(0, 200)); } });
  await page.addInitScript(() => { window.__moonManual = true; });
  await page.goto(`http://localhost:${port}/?${q}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => !!window.__moon3d?.world, null, { timeout: 120000 });
  const wantAnimal = !/hero=/.test(q);
  if (wantAnimal) await page.waitForFunction(() => { const i = window.__moon3d.world.heroInfo(); return i.tris > 0 || i.kind !== 'animal'; }, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const step = (n, dt = 1 / 24) => page.evaluate(([k, d]) => { for (let i = 0; i < k; i++) window.__moon3d.world.step(d); }, [n, dt]);
  const ev = (f) => page.evaluate(f);
  return { b, page, step, ev, logs, W: w, H: h };
}
export const shot = (page, out, name, png = false) => { fs.mkdirSync(out, { recursive: true }); return png ? page.screenshot({ path: `${out}/${name}.png` }) : page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 86 }); }; // jpeg frames: the disk is tight
