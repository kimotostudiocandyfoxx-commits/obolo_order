// QA film of Pluto (iPhone portrait 390x844): start, a floating book tapped and kept, ride to an oshi library, in, pull a book, turn a page, leave.  node film.mjs <outdir> <url-base>
// Outside the time is the lab's manual clock (1/15 s a frame), inside the animations run on the wall clock, so every frame carries its own duration; ffmpeg turns that into a constant 15 fps mp4.
import { createRequire } from 'node:module'; import { mkdirSync, writeFileSync } from 'node:fs'; import { execSync } from 'node:child_process';
const require = createRequire('/opt/node-tools/'); const { chromium } = require('playwright-core');
const [out, base] = process.argv.slice(2); mkdirSync(out + '/frames', { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true });
const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('PAGEERROR ' + e.message.slice(0, 300)));
await page.goto(base + '/lab.html?manual=1&animal=fox&stage=8'); await page.waitForFunction(() => window.__pluto, null, { timeout: 90000 });
await page.waitForFunction(() => window.__pluto.state().riderReady, null, { timeout: 120000 }).catch(() => undefined); await page.waitForTimeout(4000);
const frames = []; let n = 0; const snap = async (dur) => { const f = `frames/f${String(n++).padStart(5, '0')}.jpg`; await page.screenshot({ path: `${out}/${f}`, type: 'jpeg', quality: 72 }); frames.push([f, dur]); };
const outside = async (sec, each) => { for (let i = 0; i < Math.round(sec * 15); i++) { await page.evaluate(() => window.__pluto.step(1 / 15, 60)); if (each) await each(i); await snap(1 / 15); } };
const wall = async (ms, every = 120) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const t = Date.now(); await snap(0); frames[frames.length - 1][1] = (Date.now() - t) / 1000; await page.waitForTimeout(every); frames[frames.length - 1][1] += every / 1000; } };
await outside(2.2);                                                   // the start view, the library, the books floating round it
await page.evaluate(() => window.__pluto.tapBook(0)); await outside(1.6); await page.evaluate(() => window.__pluto.tapBook(0)); await outside(1.4); // a floating book tapped: its taste card, tapped again: kept
await page.evaluate(() => window.__pluto.go(48.5, -19.9));                                              // the full, uncut ride to the romance library (about 50 units)
for (let i = 0; i < 40; i++) { await outside(0.5); if (await page.evaluate(() => window.__pluto.state().mode === 'nook')) break; }
await outside(1.0); await page.touchscreen.tap(170, 450); await page.waitForFunction(() => window.__plutoIn, null, { timeout: 20000 }).catch(() => undefined); await wall(1500); // tap the building: inside
await page.evaluate(() => window.__plutoIn.scrollTo(1)); await wall(800);
await page.evaluate(() => window.__plutoIn.cover(4)); await wall(2000, 60);                                        // the book slides out, shows its cover, opens
await page.evaluate(() => window.__plutoIn.turn(1)); await wall(900); await page.evaluate(() => window.__plutoIn.turn(1)); await wall(900);
await page.evaluate(() => window.__plutoIn.close()); await wall(700); await page.mouse.click(45, 30); await wall(1200);  // close, でる: back outside
writeFileSync(out + '/list.txt', frames.map(([f, d]) => `file '${f}'\nduration ${Math.max(0.02, d).toFixed(3)}`).join('\n') + `\nfile '${frames[frames.length - 1][0]}'\n`);
execSync(`ffmpeg -y -loglevel error -f concat -safe 0 -i ${out}/list.txt -vf "fps=15,scale=390:-2,format=yuv420p" -c:v libx264 -crf 24 -movflags +faststart ${out}/pluto-film.mp4`);
console.log('frames', frames.length, 'seconds', frames.reduce((a, b) => a + b[1], 0).toFixed(1)); await browser.close();
