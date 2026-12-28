// Mouth evidence: (1) the 4 mouth states of dog / cat / human (head close-up and bust) as contact sheets, (2) a frame-stepped video of the test tone driving the mouth (the tone is muxed in), (3) the real WebAudio AnalyserNode path (state-change statistics).
//   node scripts/e2e/chat3d-mouth.mjs <outdir> [base url] [kind dog|cat|human] ; needs ffmpeg, sharp (M3D_TOOLS)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const [out, base = 'http://localhost:8961', kind = 'dog', sec = '6', fps = '15'] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage(); page.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 200)));
// (2) frame-stepped video
await page.goto(`${base}/lab.html?scenario=close&kind=${kind}&det=1&hud=1`); await page.waitForFunction(() => window.__chat3d?.ready, null, { timeout: 180000 });
const dir = fs.mkdtempSync('/tmp/chat3d-vid-'); const N = Math.round(+sec * +fps); const trace = [];
for (let i = 0; i < N; i++) { const t = i / +fps; const r = await page.evaluate((t) => window.__chat3d.step(t), t); trace.push([+t.toFixed(3), +(r.raw[0] ?? 0).toFixed(3), r.states[0]]); await page.screenshot({ path: `${dir}/f${String(i).padStart(4, '0')}.png` }); }
fs.writeFileSync(`${out}/mouth-trace-${kind}.json`, JSON.stringify(trace));
const wav = await page.evaluate((s) => window.__chat3d.wav(s), +sec); fs.writeFileSync(`${dir}/tone.wav`, Buffer.from(wav, 'base64'));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', fps, '-i', `${dir}/f%04d.png`, '-ss', '0.05', '-i', `${dir}/tone.wav`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '30', '-vf', 'scale=390:-2', '-c:a', 'aac', '-b:a', '64k', '-shortest', `${out}/mouth-sync-${kind}.mp4`]);
fs.rmSync(dir, { recursive: true }); console.log('video', `${out}/mouth-sync-${kind}.mp4`, 'frames', N);
// (3) real AnalyserNode path, realtime
await page.goto(`${base}/lab.html?scenario=close&kind=${kind}&audio=1&hud=1`); await page.waitForFunction(() => window.__chat3d?.ready, null, { timeout: 180000 });
await page.evaluate(() => window.__chat3d.tone(true)); const seen = new Set(); let changes = 0, prev = ''; const lv = [];
for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 100)); const hud = await page.evaluate(() => document.body.innerText.match(/: (closed|small|wide|smile) L([0-9.]+)/)); if (hud) { seen.add(hud[1]); lv.push(+hud[2]); if (hud[1] !== prev) { changes++; prev = hud[1]; } } }
console.log('analyser path: states seen', [...seen], 'changes in 4 s', changes, 'max level', Math.max(0, ...lv)); fs.writeFileSync(`${out}/analyser-path-${kind}.json`, JSON.stringify({ states: [...seen], changes, maxLevel: Math.max(0, ...lv) }));
await browser.close();
