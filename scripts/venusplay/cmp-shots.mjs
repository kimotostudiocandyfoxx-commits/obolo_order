// QA: old cloud Bati vs current board, same camera and rider.  node cmp-shots.mjs <baseUrl> <outDir> [animal]   (390x844 dsf 3 stills + a turntable mp4)
import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs'; import { execSync } from 'node:child_process';
const require = createRequire('/opt/node-tools/'); const { chromium } = require('playwright-core');
const [base, out, animal = 'dog'] = process.argv.slice(2); mkdirSync(out + '/frames', { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('PAGEERROR ' + e.message.slice(0, 300))); page.on('console', (m) => { if (m.type() === 'error') console.log('ERR ' + m.text().slice(0, 200)); });
await page.goto(`${base}/lab.html?animal=${animal}${process.env.EXTRA ?? ""}`); await page.waitForFunction(() => window.__cmp && window.__cmp.state().ready, null, { timeout: 120000 }); await page.waitForTimeout(1500);
console.log(JSON.stringify(await page.evaluate(() => window.__cmp.state())));
const views = { side: [Math.PI / 2, 0.08, 3.4], three: [0.7, 0.2, 3.4], front: [0, 0.1, 3.4], back: [Math.PI, 0.12, 3.4] };
let n = 0;
for (const c of ['old-cloud', 'old-bati', 'current']) {
  await page.evaluate((k) => window.__cmp.show(k), c);
  for (const [v, a] of Object.entries(views)) { await page.evaluate((x) => window.__cmp.cam(...x), a); await page.evaluate(() => window.__cmp.step(0.6)); await page.waitForTimeout(250); await page.screenshot({ path: `${out}/${c}-${v}.jpg`, type: 'jpeg', quality: 90 }); }
  for (let i = 0; i < 36; i++) { await page.evaluate((a) => window.__cmp.cam(a, 0.16, 3.4), i * (Math.PI * 2 / 36) + 0.4); await page.waitForTimeout(90); await page.screenshot({ path: `${out}/frames/f${String(n++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 70 }); }
}
await page.evaluate(() => { window.__cmp.show('concept'); window.__cmp.cam(0, 0, 4.2); }); await page.waitForTimeout(300); await page.screenshot({ path: `${out}/concept-x11.jpg`, type: 'jpeg', quality: 90 });
execSync(`ffmpeg -y -loglevel error -framerate 12 -i ${out}/frames/f%04d.jpg -c:v libx264 -pix_fmt yuv420p -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" ${out}/bati-turntable-old-cloud_old-bati_current.mp4`);
console.log('frames', n); await browser.close();
