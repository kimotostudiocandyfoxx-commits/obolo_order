// The overhead follow camera and the fitting-room booth (owner 2026-12-29: the camera passed through the dome). Puts the hero at a row of positions near the booth with the follow camera settled, logs the camera
// position, whether the booth is drawn (setCamInside hides it while the camera is inside its footprint) and takes a screenshot of each. Run: flock /tmp/claude-0/heavy.lock node scripts/e2e/walk-booth.mjs
// Env: WEB (http://localhost:3925)  OUT  BOOTH_FIX (0: the old behaviour, the booth is never hidden)  ANIMAL (dog)
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const WEB = process.env.WEB ?? 'http://localhost:3925', OUT = process.env.OUT ?? '/tmp/claude-0/walk-out/booth', FIX = process.env.BOOTH_FIX !== '0', ANIMAL = process.env.ANIMAL ?? 'dog';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP' });
const page = await ctx.newPage();
await page.goto(`${WEB}/lab/templestart?${FIX ? '' : 'boothfix=0&'}fresh=1&persist=0&dpr=1&step=rocket&animal=${ANIMAL}&colour=sky&look=normal&reduced=1`, { timeout: 300000 });
await page.waitForFunction(() => document.querySelector('[data-templestart]')?.getAttribute('data-ready') === '1' && window.__tstart?.world()?.walkInfo().clip !== 'none', null, { timeout: 300000 });
await new Promise((r) => setTimeout(r, 2500));
await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
await page.evaluate(() => { const w = window.__tstart.world(); w.skipIntro(); w.setManual(true); });
const rows = [];
for (const [x, z] of [[0, 5.2], [0, 3.6], [0, 2.4], [0, 0.8], [0, -0.8], [0, -2.5], [-1.5, 2.4], [1.5, 0.8], [0, -5]]) {
  await page.evaluate(([x, z]) => window.__tstart.world().teleport(x, z, Math.PI), [x, z]);
  for (let i = 0; i < 40; i++) await page.evaluate(() => window.__tstart.world().step(1 / 30));
  const r = await page.evaluate(() => { const w = window.__tstart.world(); let b = null; w.scene.traverse((o) => { if (o.name === 'fitting-booth') b = o; }); const c = w.cam.position; return { cam: [+c.x.toFixed(2), +c.y.toFixed(2), +c.z.toFixed(2)], boothVisible: b ? b.visible : null }; });
  rows.push({ hero: [x, z], ...r });
  await page.screenshot({ path: `${OUT}/booth-${FIX ? 'fix' : 'old'}-x${x}_z${z}.jpg`, type: 'jpeg', quality: 60 });
  console.log(JSON.stringify(rows[rows.length - 1]));
}
writeFileSync(`${OUT}/booth-${FIX ? 'fix' : 'old'}.json`, JSON.stringify(rows, null, 1));
await browser.close();
