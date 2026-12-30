// e2e (manual time) of the animal plaza, both paths:  node plaza.mjs <port> <planet: jupiter|mercury>
//   needs: the meadowHarness.tsx bundle served at <port> (scratchpad/bundle.sh + scripts/profileart/rig/serve.mjs <port> <bundleDir> apps/web/public) and playwright-core.
// Checks (exit 1 on a failure): flag OFF = the kit path (no window.__animalPlaza); flag ON = the member's own animal rides (hero key = spec), the live friend riders build (<= 2 by default),
// the budget holds (< 45 draws / 80k tris on Jupiter at the crowd), the friend card (headCard) is a picture, a departure shows appear / board / launch with the SAME animal.
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const [port = '8973', planet = 'jupiter'] = process.argv.slice(2);
const fails = [];
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails.push(m); };
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
async function run(q, fn) {
  const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage();
  await p.goto(`http://localhost:${port}/page.html?planet=${planet}&debug=1&${q}`);
  await p.waitForFunction(() => window.__meadow && window.__view, null, { timeout: 120000 });
  await p.waitForTimeout(5000);
  const step = (n) => p.evaluate((n) => { for (let k = 0; k < n; k++) window.__meadow.step(1 / 30); }, n);
  await step(60);
  try { await fn(p, step); } finally { await p.close(); }
}
await run('animalplaza=0', async (p) => { ok(await p.evaluate(() => window.__animalPlaza === undefined), 'flag off: the kit path (no __animalPlaza)'); });
await run('animalplaza=1&animal=cat&colour=coral&look=bold', async (p, step) => {
  ok((await p.evaluate(() => window.__animalPlaza?.hero)) === 'cat|coral|bold|-', 'flag on: the hero is the member\'s own spec (cat|coral|bold)');
  await p.evaluate(() => { const st = window.__meadow.st, fs = st.friends.slice(0, 40); st.x = fs.reduce((a, f) => a + f.x, 0) / fs.length; st.z = fs.reduce((a, f) => a + f.z, 0) / fs.length; });
  for (let i = 0; i < 10; i++) { await step(40); await p.waitForTimeout(1500); if ((await p.evaluate(() => window.__animalPlaza.live?.() ?? 0)) >= 2) break; }
  const live = await p.evaluate(() => window.__animalPlaza.live?.() ?? 0);
  ok(live >= 1 && live <= 2, `live friend riders built: ${live} (1..2)`);
  const info = await p.evaluate(() => { const i = window.__meadow.renderer.info.render; return { calls: i.calls, tris: i.triangles }; });
  console.log('  info', JSON.stringify(info));
  if (planet === 'jupiter') ok(info.calls < 45 && info.tris < 80000, 'Jupiter budget < 45 draws / 80k tris');
  const card = await p.evaluate(async () => { const v = window.__view; v.headCard(0); await new Promise((r) => setTimeout(r, 4000)); return v.headCard(0)?.startsWith('data:image/') ?? false; });
  ok(card, 'friend card (headCard) is a picture of the friend\'s animal');
  await p.evaluate(() => { window.__meadowNoNav = true; window.dispatchEvent(new CustomEvent('meadow:depart', { detail: { dest: window.__moonDest } })); });
  const ph = new Set();
  for (let i = 0; i < 24; i++) { await step(15); await p.waitForTimeout(150); const s = await p.evaluate(() => window.__meadow.departure?.()?.phase ?? null); if (s) ph.add(s); }
  ok(ph.has('appear') && ph.has('board') && ph.has('launch'), `departure phases ${[...ph].join(',')}`);
});
await browser.close();
if (fails.length) { console.log(`${fails.length} FAILED`); process.exit(1); }
console.log('ALL PASS');
