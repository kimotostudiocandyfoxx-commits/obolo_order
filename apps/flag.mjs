import { chromium } from '/tmp/claude-0/wt-cutin/apps/web/node_modules/@playwright/test/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const res = {};
for (const mode of ['gap', 'trail', 'high']) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 });
  p.on('pageerror', (e) => console.log('ERR', mode, e.message));
  await p.goto(`http://localhost:3417/lab/trip-jupiter?world=meadow&frameoff=${mode}`, { timeout: 120000 });
  await p.waitForTimeout(11000);
  await p.evaluate(() => { const m = window.__meadow; const f = m.st.friends[2]; m.st.x = f.x; m.st.z = f.z + 9; });
  await p.waitForTimeout(3000);
  res[mode] = await p.locator('[data-fid]').count();
  await p.screenshot({ path: `/tmp/claude-0/wt-cutin/flag-${mode}.png`, clip: { x: 0, y: 200, width: 390, height: 300 } });
  if (mode === 'trail') {
    // move the hero so the friends shift on screen: the frames should lag the friends
    const a = await p.evaluate(() => [...document.querySelectorAll('[data-fid]')].map((e) => e.style.transform).slice(0, 2));
    await p.evaluate(() => { const m = window.__meadow; m.st.x += 4; });
    await p.waitForTimeout(120);
    const b2 = await p.evaluate(() => [...document.querySelectorAll('[data-fid]')].map((e) => e.style.transform).slice(0, 2));
    res.trailMoves = { a, b2 };
    const rates = await p.evaluate(() => [...document.querySelectorAll('[data-fid]')].slice(0, 2).map((e) => e.getAnimations({ subtree: true }).map((x) => Math.round(x.playbackRate * 10) / 10)));
    res.rates = rates;
  }
  await p.close();
}
console.log(JSON.stringify(res).slice(0, 600));
await b.close();
