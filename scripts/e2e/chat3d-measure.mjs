// Offline measurements of the chat-3D spike (CHAT-3D.md). Software GL (swiftshader): frame times are NOT real-device numbers, draw calls / counts / cache rates / memory estimates are.
//   node scripts/e2e/chat3d-measure.mjs <outdir> [base url, default http://localhost:8961] [viewports "390x844x3,360x780x3,430x932x3,820x1180x2"] [scenarios "list,room,close"]
// Serves nothing itself: the harness dir (esbuild bundle of components/chat3d/Chat3dLab.tsx as lab.html + symlinks animal3d / human3d / chat3d) is served by `python3 -m http.server`.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const [out, base = 'http://localhost:8961', vps = '390x844x3,360x780x3,430x932x3,820x1180x2', scs = 'list,room,close'] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--enable-precise-memory-info', '--autoplay-policy=no-user-gesture-required'] });
const results = [];
for (const vp of vps.split(',')) {
  const [w, h, dsf] = vp.split('x').map(Number);
  for (const sc of scs.split(',')) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, isMobile: w < 600, hasTouch: w < 600 }); const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 200))); page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 200)); });
    const tag = `${w}x${h}-${sc}`; const t0 = Date.now();
    await page.goto(`${base}/lab.html?scenario=${sc}&persist=1`); await page.waitForFunction(() => window.__chat3d?.ready, null, { timeout: 180000 });
    const r = { viewport: vp, scenario: sc, wallToReadyMs: Date.now() - t0 };
    if (sc === 'list') {
      r.cold = await page.evaluate(() => window.__chat3d.metrics()); await page.screenshot({ path: `${out}/${tag}-cold.png` });
      r.remountMemMs = await page.evaluate(() => window.__chat3d.remount()); r.afterMem = await page.evaluate(() => window.__chat3d.metrics().cache);
      await sleep(600); await page.evaluate(() => window.__chat3d.dropMem()); r.remountDiskMs = await page.evaluate(() => window.__chat3d.remount()); r.afterDisk = await page.evaluate(() => window.__chat3d.metrics().cache);
      r.coldStats = await page.evaluate(() => window.__chat3d.coldStats()); await page.screenshot({ path: `${out}/${tag}-warm.png` });
      // a 2D baseline in the same page: drawImage of 20 cached bitmaps = the steady-state cost of a message list (same as <img> in the 2D chat)
      r.drawBaselineMs = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 120; const g = c.getContext('2d'); const bm = await createImageBitmap(document.querySelector('canvas')); const t = performance.now(); for (let k = 0; k < 200; k++) for (let i = 0; i < 20; i++) g.drawImage(bm, 0, 0, 120, 120); return (performance.now() - t) / 200; });
    } else if (sc === 'room') {
      await sleep(1500); await page.evaluate(() => window.__chat3d.resetFrames()); await sleep(6000);
      r.steady = await page.evaluate(() => window.__chat3d.metrics()); await page.screenshot({ path: `${out}/${tag}.png` });
      const ok = await page.evaluate(() => window.__chat3d.lose(400)); await sleep(1800); r.contextLoss = { supported: ok, after: await page.evaluate(() => window.__chat3d.metrics().ctx) };
      await page.evaluate(() => window.__chat3d.resetFrames()); await sleep(2000); r.afterRestore = await page.evaluate(() => window.__chat3d.metrics().frame); await page.screenshot({ path: `${out}/${tag}-after-restore.png` });
    } else {
      await sleep(1200); await page.evaluate(() => window.__chat3d.resetFrames()); await sleep(2500); r.idle = await page.evaluate(() => window.__chat3d.metrics()); await page.screenshot({ path: `${out}/${tag}.png` });
    }
    r.heapEnd = await page.evaluate(() => window.__chat3d.metrics().heapMB); results.push(r); console.log(JSON.stringify(r).slice(0, 600)); await ctx.close();
  }
}
fs.writeFileSync(`${out}/results.json`, JSON.stringify(results, null, 1)); await browser.close();
