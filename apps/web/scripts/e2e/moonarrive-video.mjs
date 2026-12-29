// Fixed-step video of the Moon ARRIVAL (lib/moon3d/arrival.ts) from /lab/moonarrive: the world is in manual time (window.__moonManual; world.step(dt) = one frame of exactly dt), every frame is a screenshot piped into
// ffmpeg (VP9), so the video plays at the DESIGNED speed whatever the software-GL speed. Usage (a dev server on E2E_BASE):
//   E2E_BASE=http://localhost:3917 PW_CHROMIUM=/opt/google/chrome/chrome node scripts/e2e/moonarrive-video.mjs <width> <height> <dsf> <fps> <outPrefix> [query]
// writes <outPrefix>-arrival.webm (the whole arrival: sky, descent, touchdown, door, walk-out, door shut, hand-off, controls) and <outPrefix>-walkout.webm (door open -> hand-off -> camera back).
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
const [W, H, DSF, FPS, PREFIX, QUERY = 'animal=dog&colour=sakura'] = [Number(process.argv[2] ?? 390), Number(process.argv[3] ?? 844), Number(process.argv[4] ?? 3), Number(process.argv[5] ?? 20), process.argv[6] ?? 'arrival', process.argv[7]];
const BASE = process.env.E2E_BASE ?? 'http://localhost:3917';
const enc = (file) => {
  const p = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '40', '-row-mt', '1', '-deadline', 'realtime', '-cpu-used', '8', '-pix_fmt', 'yuv420p', file], { stdio: ['pipe', 'inherit', 'inherit'] });
  return { write: (b) => new Promise((r) => p.stdin.write(b, r)), end: () => new Promise((r) => { p.on('close', r); p.stdin.end(); }) };
};
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM ?? '/opt/google/chrome/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, hasTouch: true, isMobile: true, locale: 'ja-JP' });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGEERR', e.message));
await page.addInitScript(() => { window.__moonManual = true; });
await page.goto(`${BASE}/lab/moonarrive?${QUERY}`, { timeout: 300000 });
await page.waitForFunction(() => window.__moon3d?.world?.rocket, null, { timeout: 300000 });
await page.waitForTimeout(3500);
const all = enc(`${PREFIX}-arrival.webm`), out = enc(`${PREFIX}-walkout.webm`);
const dt = 1 / FPS; let outStart = null, doneAt = null, n = 0;
for (let i = 0; i < FPS * 40; i++) {
  await page.evaluate((d) => window.__moon3d.world.step(d), dt);
  const a = await page.evaluate(() => window.__moon3d.world.arrival());
  const ph = a.play?.phase ?? 'null';
  const buf = await page.screenshot({ type: 'jpeg', quality: 72 });
  await all.write(buf); n++;
  if (ph === 'out' && outStart === null) outStart = i;
  if (outStart !== null) await out.write(buf);
  if (ph === 'null' && doneAt === null) doneAt = i;
  if (doneAt !== null && i - doneAt > FPS * 2.2) break; // the camera is back on the plaza
  if (i % FPS === 0) console.log((i / FPS).toFixed(0) + 's', ph);
}
await all.end(); await out.end(); await b.close();
console.log('frames', n, 'out from', outStart, 'done at', doneAt);
