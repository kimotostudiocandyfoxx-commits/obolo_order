const { chromium } = require('playwright');
const S = '/tmp/claude-0/-home-user-obolo-order/794a7819-a302-59ed-8e14-86bdf35a73e4/scratchpad/motion/';
const BASE = 'http://localhost:3814';
(async () => {
  const b = await chromium.launch();
  // set up the demo once (the same way as shot.js), keep its storage
  const ctx0 = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx0.addInitScript(() => { try { localStorage.setItem('obolo.homeObjects.intro.v1', '1'); } catch {} });
  const p0 = await ctx0.newPage();
  await p0.goto(BASE + '/lab/chat-unified?script=camera&ac=sample', { waitUntil: 'domcontentloaded', timeout: 240000 });
  await p0.waitForSelector('a[href*="group="]', { timeout: 240000 }).catch(() => null);
  await p0.evaluate(() => {
    const raw = localStorage.getItem('obolo.demo.v2'); if (!raw) return;
    const walk = (o) => { if (o && typeof o === 'object') for (const k of Object.keys(o)) { if (k === 'journeyDay' && typeof o[k] === 'number') o[k] = Math.max(o[k], 12); else walk(o[k]); } };
    const j = JSON.parse(raw); walk(j); localStorage.setItem('obolo.demo.v2', JSON.stringify(j));
  });
  await p0.goto(BASE + '/moon?ac=sample', { waitUntil: 'domcontentloaded', timeout: 240000 });
  const gate = p0.getByText('同意してはじめる'); await gate.waitFor({ timeout: 30000 }).catch(() => null); if (await gate.count()) await gate.first().click();
  await p0.waitForTimeout(1500);
  const state = await ctx0.storageState();
  // warm the pages (compile)
  for (const n of ['uranus', 'pluto']) { await p0.goto(BASE + '/' + n, { waitUntil: 'domcontentloaded', timeout: 240000 }); await p0.waitForTimeout(6000); }
  await ctx0.close();
  for (const n of ['uranus', 'pluto'])
    for (const [mode, q] of [['hybrid', ''], ['layer', '?acloop=off']]) {
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, storageState: state, recordVideo: { dir: S + 'rec/', size: { width: 390, height: 844 } } });
      const p = await ctx.newPage();
      await p.goto(BASE + '/' + n + q, { waitUntil: 'domcontentloaded', timeout: 240000 });
      await p.waitForTimeout(14000);
      const loop = await p.locator('[data-testid="ac-stage-loop"]').count();
      const hero = await p.locator('[data-testid="ac-stage-hero"]').count();
      const playing = await p.evaluate(() => { const v = document.querySelector('[data-testid="ac-stage-loop"]'); return v ? !v.paused : null; });
      console.log(n, mode, 'loop', loop, 'hero', hero, 'playing', playing);
      const v = p.video(); await ctx.close(); const path = await v.path();
      require('fs').renameSync(path, S + `rec/${n}-${mode}.webm`);
    }
  await b.close();
})();
