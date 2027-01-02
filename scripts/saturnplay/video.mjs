// QA video: manual time -> one picture per frame -> ffmpeg.   node video.mjs <w> <h> <dsf> <fps> <out.mp4> '<url>' '<script json>'
//   script items: {sim:s} (advance s seconds, one picture per 1/fps), {call:'run',args:[]}, {click:'run'} (data-testid), {tapAt:[x,y,z]} (a tap on a world point), {sim:s,x:2} (x = shown at 2x), {until:{js:'expr',max:30}}, {tapCard:true}, {swipeCard:true}, {until:{key:'phase',eq:'ended',max:30}} (advance until the state matches, pictures all the way), {label:'..'}
//   the lock: every 12 frames the heavy lock is released and taken again (short holds for the other lanes).
import { createRequire } from 'node:module'; import { mkdirSync, rmSync } from 'node:fs'; import { spawn, execFileSync } from 'node:child_process';
const require = createRequire('/opt/node-tools/'); const { chromium } = require('playwright-core');
const [w, h, dsf, fps, out, url, script] = process.argv.slice(2); const dir = out.replace(/\.[a-z0-9]+$/, '') + '-frames'; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
let cur = '__saturn'; let holder = null; // the lock is an fd held by ONE process that execs sleep: killing that pid releases it (a `flock cmd` wrapper would leave its child holding the lock)
const NOLOCK = process.env.NOLOCK === '1'; /* the caller already holds the heavy lock */ const lock = () => NOLOCK ? Promise.resolve() : new Promise((res) => { holder = spawn('bash', ['-c', 'exec 9>/tmp/claude-0/heavy.lock; flock -w 3000 9 && echo got && exec sleep 100000'], { stdio: ['ignore', 'pipe', 'ignore'] }); holder.stdout.once('data', () => res()); });
const unlock = () => { if (holder) { holder.kill('SIGKILL'); holder = null; } };
process.on('exit', () => holder && holder.kill('SIGKILL')); process.on('uncaughtException', (e) => { console.log('CRASH', e.message.slice(0, 200)); holder && holder.kill('SIGKILL'); process.exit(1); });
await lock();
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dsf, hasTouch: true, isMobile: true });
const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('PAGEERROR ' + e.message.slice(0, 300)));
const inside = url.includes('inside=1'); if (inside) cur = '__saturnIn'; await page.goto(url); await page.waitForFunction((c) => window[c], cur, { timeout: 120000 }); if (!inside) await page.waitForFunction(() => window.__saturn.state().riderReady, null, { timeout: 180000 }).catch(() => console.log('rider timeout')); await page.waitForTimeout(2500); if (!inside) { await page.evaluate(() => window.__saturn.step(0.3)); await page.waitForTimeout(1500); } /* the painted cards and models have arrived */
let n = 0; const dt = 1 / +fps; const st = () => page.evaluate((c) => window[c].state(), cur); /* cur = which scene's clock drives the frames: __saturn (outdoors) or __saturnIn (the house interior) */
const frame = async (x = 1) => { if (cur === '__saturn' && await page.evaluate(() => !!window.__saturnRoom)) { cur = '__saturnRoom'; await page.waitForFunction(() => window.__saturnRoom.state().ready); await page.waitForTimeout(600); } else if (cur === '__saturnRoom' && !(await page.evaluate(() => !!window.__saturnRoom))) cur = '__saturn'; /* a painted room opened / closed: its own clock drives the frames */ await page.evaluate(([c, d]) => window[c].step(d, 60), [cur, dt * x]); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); /* the page has painted */ await page.screenshot({ path: `${dir}/f${String(n++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 86 }); if (n % 24 === 0) { unlock(); await lock(); } };
for (const s of JSON.parse(script)) {
  if (s.api) { cur = s.api; await page.waitForFunction((c) => window[c]?.state().ready !== false && window[c], cur, { timeout: 60000 }); if (cur === '__saturnIn') await page.waitForFunction(() => window.__saturnIn.state().ready, null, { timeout: 60000 }); }
  if (s.tapOrb !== undefined) await page.evaluate((i) => window.__saturnIn.tap(i), s.tapOrb);
  if (s.drag) { const k = Math.round(s.drag.sec * +fps), x = +w / 2, y0 = s.drag.y0 ?? +h * 0.72; await page.mouse.move(x, y0); await page.mouse.down(); for (let i = 1; i <= k; i++) { await page.mouse.move(x, y0 + (s.drag.dy * i) / k); await frame(); } await page.mouse.up(); }
  if (s.label) console.log('label', s.label, 'frame', n, JSON.stringify(await st()).slice(0, 200));
  if (s.sim) for (let i = 0; i < Math.round(s.sim * +fps); i++) await frame(s.x);
  if (s.call) await page.evaluate(([n, c, a]) => window[n][c](...(a ?? [])), [cur, s.call, s.args]);
  if (s.click) await page.getByTestId(s.click).click();
  if (s.tapAt) { const q = await page.evaluate(([x, y, z]) => { const c = window.__saturnCamera; const m = (e, v) => [0, 1, 2, 3].map((i) => e[i] * v[0] + e[i + 4] * v[1] + e[i + 8] * v[2] + e[i + 12] * v[3]); const q = m(c.projectionMatrix.elements, m(c.matrixWorldInverse.elements, [x, y, z, 1])); return [(q[0] / q[3] / 2 + 0.5) * innerWidth, (0.5 - q[1] / q[3] / 2) * innerHeight]; }, s.tapAt); console.log('tapAt', q.map(Math.round)); await page.mouse.click(q[0], q[1]); } /* a finger on a world point */
  if (s.tap) await page.mouse.click(s.tap[0], s.tap[1]);
  if (s.roomTap !== undefined) await page.getByTestId(`room-sleeve-${s.roomTap}`).click({ force: true }); if (s.roomBack) await page.evaluate(() => window.__saturnRoom.putBack());
  if (s.tapCard) await page.getByTestId('voice-card').click();
  if (s.swipeCard) { const b = await page.getByTestId('voice-card').boundingBox(); await page.mouse.move(b.x + 40, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + 300, b.y + b.height / 2, { steps: 4 }); await page.mouse.up(); }
  if (s.airJump) { const t0 = n; let tried = false; while (n - t0 < Math.round(s.airJump.max * +fps)) { const v = await st(); if (v.phase !== 'closed' && v.pickedAir) break; if (v.air && !tried) { await page.evaluate((l) => window.__saturn.setLaneTo(l), v.air.lane); if (v.air.d < 3.2 && v.air.d > 1.4) { await page.mouse.move(100, 560); await page.mouse.down(); await page.mouse.move(100, 330, { steps: 3 }); await page.mouse.up(); tried = true; } } if (!v.air) tried = false; await frame(); } }
  if (s.until) { const t0 = n; while (n - t0 < Math.round(s.until.max * +fps)) { const v = s.until.js ? null : (await st())[s.until.key]; if (s.until.js ? await page.evaluate(s.until.js) : s.until.eq !== undefined ? v === s.until.eq : v !== s.until.ne) break; await frame(s.x); } }
}
await frame(); unlock(); await browser.close();
process.on('exit', unlock);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', `${dir}/f%05d.jpg`, '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', out]); console.log('wrote', out, n, 'frames');
