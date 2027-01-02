// QA video of the whole Saturn explore flow in manual time: take-off -> sky flight -> descend -> course race -> lift-off -> sky -> ホーム -> landing.
//   node flow.mjs <w> <h> <dsf> <fps> <out.mp4> '<url>'        (the heavy lock is released / retaken every 24 frames, like video.mjs)
import { createRequire } from 'node:module'; import { mkdirSync, rmSync } from 'node:fs'; import { spawn, execFileSync } from 'node:child_process';
const require = createRequire('/opt/node-tools/'); const { chromium } = require('playwright-core');
const [w, h, dsf, fps, out, url] = process.argv.slice(2); const dir = out.replace(/\.[a-z0-9]+$/, '') + '-frames'; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
let holder = null; const lock = () => new Promise((res) => { holder = spawn('bash', ['-c', 'exec 9>/tmp/claude-0/heavy.lock; flock -w 3000 9 && echo got && exec sleep 100000'], { stdio: ['ignore', 'pipe', 'ignore'] }); holder.stdout.once('data', () => res()); }); const unlock = () => { if (holder) { holder.kill('SIGKILL'); holder = null; } };
process.on('exit', () => holder && holder.kill('SIGKILL')); process.on('uncaughtException', (e) => { console.log('CRASH', e.message.slice(0, 200)); holder && holder.kill('SIGKILL'); process.exit(1); });
await lock();
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dsf, hasTouch: true, isMobile: true }); const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('PAGEERROR ' + e.message.slice(0, 300)));
await page.goto(url); let n = 0; const dt = 1 / +fps; const T0 = Date.now();
const st = () => page.evaluate(() => (window.__saturn ? window.__saturn.state() : null)).catch(() => null);
const call = (c, a) => page.evaluate(([c, a]) => window.__saturn?.[c]?.(...(a ?? [])), [c, a]);
const frame = async (mult = 1) => { const ok = await page.evaluate((d) => { if (!window.__saturn) return false; window.__saturn.step(d, 60); return true; }, dt * mult).catch(() => false); if (!ok) { await page.waitForTimeout(150); return false; } await page.screenshot({ path: `${dir}/f${String(n++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 84 }); if (n % 24 === 0) { unlock(); await lock(); } return true; };
const untilKind = async (kind, max) => { const t0 = n; for (let guard = 0; guard < 400 && n - t0 < max * +fps; guard++) { const s = await st(); if (s && s.kind === kind && s.riderReady !== false) return true; await frame(); } return false; };
const sim = async (sec) => { for (let i = 0; i < Math.round(sec * +fps); i++) await frame(); };
const log = async (l) => console.log(l, 'frame', n, 's', Math.round((Date.now() - T0) / 1000), JSON.stringify(await st()).slice(0, 160));
await page.waitForFunction(() => window.__saturn, null, { timeout: 120000 }); await page.waitForFunction(() => window.__saturn.state().riderReady, null, { timeout: 180000 }).catch(() => console.log('rider timeout'));
await sim(1.2); await log('home'); await call('takeoff');
// the drive to the ramp + the take-off + the veil: until the sky opens
// the drive to the ramp is shown at 3x speed (the take-off itself at normal speed)
{ const t0 = n; while (n - t0 < 40 * +fps) { const e = await page.evaluate(() => (window.__saturn?.explore ? window.__saturn.explore().phase : null)).catch(() => null); if (e === 'takeoff') break; await frame(3); } }
await untilKind('sky', 40); await log('sky-open'); await untilKind('sky', 5); await sim(0.8);
await page.evaluate(() => window.__saturn.stick(0.3, -1)); await sim(2.5); await page.evaluate(() => window.__saturn.stick(0, 0));
await call('chip', ['fan']); { const t0 = n; while (n - t0 < 14 * +fps) { const s = await st(); if (s && s.arrived) break; await frame(); } } await sim(0.6); await log('near'); await call('descend'); await untilKind('course', 8); await log('course'); await untilKind('course', 3);
if (process.env.STOP === 'course') { await sim(3); await frame(); unlock(); await browser.close(); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', `${dir}/f%05d.jpg`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '26', out]); console.log('wrote', out, n, 'frames'); process.exit(0); }
await sim(3); await page.evaluate(() => window.__saturn.lane(-1)); await sim(1.5); await log('race');
// the plaza: the trike goes in at the access (the wait is shown at 3x), parks at the ring, the hall's voices come out as orbs, back to the race (reverse out, 2x)
await call('plaza'); { const t0 = n; while (n - t0 < 60 * +fps) { const s = await st(); if (s && s.plazaMode === 'parked') break; await frame(3); } } await sim(1.5); await log('parked'); await call('tapHall'); await sim(3); await call('race');
{ const t0 = n; while (n - t0 < 40 * +fps) { const s = await st(); if (s && s.plazaMode === 'race') break; await frame(2); } } await sim(2); await call('lift'); await untilKind('sky', 6); await log('sky-again'); await sim(2);
await call('home'); { const t0 = n; while (n - t0 < 30 * +fps) { const s = await st(); if (s && s.kind !== 'sky') break; await frame(); } } await log('landing'); await sim(4.5); await log('end');
await frame(); unlock(); await browser.close();
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', `${dir}/f%05d.jpg`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '26', out]); console.log('wrote', out, n, 'frames');
