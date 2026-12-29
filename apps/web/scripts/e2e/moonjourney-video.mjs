// Fixed-step recordings of the MOON -> PLANET rocket journey (design/spec/moon-core/MOON-ARRIVAL.md section 10). Manual time: window.__moonManual / __meadowManual, world.step(dt) = one frame of exactly dt seconds.
//   E2E_BASE=http://localhost:3927 PW_CHROMIUM=/opt/google/chrome/chrome node scripts/e2e/moonjourney-video.mjs <moon|jupiter|jdepart> <w> <h> <dsf> <fps> <out.mp4> [query]
// moon:    the Moon plaza, a tap on the rocket, the hero walks round to the back door and boards, the destination card (Jupiter / Earth), 「のる」, the flight and the brush cover (?arrive=0: stays on the Moon).
// jupiter: the Jupiter meadow landing: the rocket comes down in front of My Tree, the door, the animal walks out, the rocket sinks into the ground with the brush strokes.
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
const [PART, W, H, DSF, FPS, OUT, QUERY] = [process.argv[2], Number(process.argv[3] ?? 390), Number(process.argv[4] ?? 844), Number(process.argv[5] ?? 3), Number(process.argv[6] ?? 12), process.argv[7], process.argv[8]];
const BASE = process.env.E2E_BASE ?? 'http://localhost:3927';
const enc = (file) => { const p = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '30', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] }); return { write: (b) => new Promise((r) => p.stdin.write(b, r)), end: () => new Promise((r) => { p.on('close', r); p.stdin.end(); }) }; };
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM ?? '/opt/google/chrome/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, hasTouch: true, isMobile: true, locale: 'ja-JP' });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGEERR', e.message.slice(0, 200)));
await page.addInitScript(() => { window.__moonManual = true; window.__meadowManual = true; });
const dt = 1 / FPS, video = enc(OUT); let n = 0;
const frame = async () => { await video.write(await page.screenshot({ type: 'jpeg', quality: 74 })); n++; };
if (PART === 'moon') {
  await page.goto(`${BASE}/lab/moon3d?arrive=0${QUERY ? '&' + QUERY : ''}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__moon3d?.world?.rocket, null, { timeout: 300000 }); await page.waitForTimeout(3500);
  const st = () => page.evaluate(() => window.__moon3d.world.rocket.stage());
  const step = (d) => page.evaluate((x) => window.__moon3d.world.step(x), d);
  for (let i = 0; i < FPS; i++) { await step(dt); await frame(); } // 1 s of the plaza
  await page.evaluate(() => window.__moon3d.world.rocket.tap());
  let s = '';
  for (let i = 0; i < FPS * 40 && !(await page.$('[data-planet-go]')); i++) { await step(dt); await frame(); s = await st(); if (i % FPS === 0) console.log((i / FPS) + 's', s); }
  console.log('card up at', n / FPS, 's stage', s);
  for (let i = 0; i < FPS * 2; i++) { await step(dt * 0.1); await frame(); } // the card is held for 2 s of the film (the world is nearly still)
  await page.click('[data-planet-go]'); await page.waitForTimeout(300);
  for (let i = 0; i < FPS * 30; i++) { await step(dt); await frame(); s = await st(); if (i % FPS === 0) console.log('flight', (i / FPS) + 's', s); if (s.startsWith('launch:dark') || s.startsWith('launch:away')) { for (let k = 0; k < FPS / 2; k++) { await step(dt); await frame(); } break; } }
} else if (PART === 'jdepart') {
  // Jupiter: the sky planet token -> the card (Moon / Earth) -> 「のる」 -> the rocket appears from the floor with big strokes -> the animal boards -> launch (the hand-over is not taken in the film: window.__meadowNoNav)
  await page.goto(`${BASE}/lab/planet/jupiter?${QUERY ?? 'animal=dog&colour=sakura'}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__meadow?.ready, null, { timeout: 300000 }); await page.waitForTimeout(2500);
  await page.evaluate(() => { window.__meadowNoNav = true; });
  const step = (d) => page.evaluate((x) => window.__meadow.step(x), d);
  for (let i = 0; i < FPS * 2; i++) { await step(dt); await frame(); }
  await page.click('[data-sky-planet-token]'); await page.waitForSelector('[data-planet-go]'); await page.waitForTimeout(300);
  for (let i = 0; i < FPS * 2; i++) { await step(dt * 0.1); await frame(); } // the card is held for 2 s
  await page.click('[data-planet-go]'); await page.waitForTimeout(300);
  for (let i = 0; i < FPS * 40; i++) { await step(dt); await frame(); const d = await page.evaluate(() => window.__meadow.departure()); if (i % FPS === 0) console.log((i / FPS) + 's', d?.phase, d?.stage); if (d && d.phase !== 'appear' && d.phase !== 'board' && d.stage && (d.stage.startsWith('launch:dark') || d.stage.startsWith('launch:away'))) { for (let k = 0; k < FPS / 2; k++) { await step(dt); await frame(); } break; } if (d?.phase === 'back') break; }
} else {
  await page.goto(`${BASE}/lab/planet/jupiter?rocketarrive=1&${QUERY ?? 'animal=dog&colour=sakura'}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__meadow?.ready, null, { timeout: 300000 }); await page.waitForTimeout(2500);
  let gone = -1;
  for (let i = 0; i < FPS * 40; i++) {
    await page.evaluate((x) => window.__meadow.step(x), dt); await frame();
    const l = await page.evaluate(() => window.__meadow.landing());
    if (i % FPS === 0) console.log((i / FPS) + 's', l?.phase, l?.vanish?.toFixed?.(2), l?.rocketVisible);
    if (l && !l.rocketVisible && l.vanish > 0 && gone < 0) gone = i;
    if (gone >= 0 && i - gone > FPS * 1.5) break;
  }
}
await video.end(); await b.close(); console.log('frames', n, (n / FPS).toFixed(1) + 's');
