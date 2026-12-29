// one browser, many pages (the lab sets window.__done when its models are loaded): node shots.mjs <w> <h> <dsf> <waitMs> url1 out1 [url2 out2 ...]   (.jpg = jpeg q88)
import { createRequire } from 'node:module';
const require = createRequire('/opt/node-tools/'); const { chromium } = require('playwright-core');
const [w, h, dsf, wait, ...rest] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dsf, hasTouch: true });
for (let i = 0; i < rest.length; i += 2) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR ' + e.message.slice(0, 300))); page.on('console', (m) => { if (m.type() === 'error') console.log('ERR ' + m.text().slice(0, 200)); });
  await page.goto(rest[i]); await page.waitForFunction(() => window.__done, null, { timeout: 90000 }).catch(() => console.log('timeout ' + rest[i])); await page.waitForTimeout(+wait);
  console.log(rest[i + 1], JSON.stringify(await page.evaluate(() => window.__done)));
  await page.screenshot({ path: rest[i + 1], ...(rest[i + 1].endsWith('.jpg') ? { type: 'jpeg', quality: 88 } : {}) }); await page.close();
}
await browser.close();
