// Screenshots of /lab/model3d scenes at the phone size 390x780 (and an fps/draw-call reading from the HUD).
//   node scripts/model3d/scene-shot.mjs out.png BASE "scene=jupiter&var=C&t=4" "scene=jupiter&var=B&t=4" ...   (tiled left to right)
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
const ROOT = resolve(new URL('../..', import.meta.url).pathname);
const req = createRequire(join(ROOT, 'apps/web/package.json'));
const { chromium } = req('@playwright/test');
const sharp = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'))('sharp');
const [out, base, ...qs] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const shots = [];
for (const q of qs) {
  const page = await browser.newPage({ viewport: { width: 390, height: 780 } });
  page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 200)));
  await page.goto(`${base}/lab/model3d?${q}`, { waitUntil: 'load', timeout: 240000 });
  await page.waitForTimeout(Number(process.env.WAIT || 9000));
  const hud = await page.evaluate(() => document.body.innerText.split('\n').filter((l) => /fps/.test(l)).join(' | '));
  console.log(q, '->', hud);
  shots.push(await page.screenshot({ type: 'png' }));
  await page.close();
}
await browser.close();
await sharp({ create: { width: 390 * shots.length, height: 780, channels: 3, background: '#fff' } }).composite(shots.map((b, i) => ({ input: b, left: i * 390, top: 0 }))).jpeg({ quality: 85 }).toFile(out);
