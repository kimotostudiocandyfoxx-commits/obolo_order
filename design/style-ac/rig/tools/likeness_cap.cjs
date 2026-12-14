// usage: node cap.cjs shots|video <outdir> <json list of {name, q}>
const { chromium } = require('playwright');
const [mode, out, listJson] = process.argv.slice(2);
const list = JSON.parse(listJson);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const it of list) {
    const ctx = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: Number(process.env.DSF||1), ...(mode === 'video' ? { recordVideo: { dir: out + '/raw', size: { width: 360, height: 640 } } } : {}) });
    const p = await ctx.newPage();
    await p.goto(`http://localhost:3961/lab/rig?${it.q}`, { waitUntil: 'load', timeout: 180000 });
    await p.waitForFunction(() => window.__rig && window.__rig.ready, null, { timeout: 120000 });
    await p.addStyleTag({ content: 'button, p { display:none !important }' });
    if (mode === 'shots') {
      await p.waitForTimeout(1500);
      // between blinks: t chosen so eyes are open
      await p.screenshot({ path: `${out}/${it.name}.png` });
    } else {
      const seq = [['idle', 1600], ['talk', 1700], ['tilt', 2000], ['wave', 2200]];
      for (const [c, ms] of seq) { await p.evaluate((c) => window.__rigCmd({ clip: c }), c); await p.waitForTimeout(ms); }
      const v = p.video();
      await ctx.close();
      require('fs').renameSync(await v.path(), `${out}/${it.name}.webm`);
      continue;
    }
    await ctx.close();
  }
  await b.close();
})();
