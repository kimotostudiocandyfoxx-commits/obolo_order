// /lab/chatstage with SKINNED avatars: evidence shots + a video + checks.  node scripts/e2e/chatstage-skin.mjs <outDir> <baseUrl> [viewport=390x844x3] [what=shot,video,perf]
// Shots (phone portrait first): idle, talking, emotes (happy hop = bounce clip, surprised, wave), waza jump-dogeza, 3 dances (arm swing / cheer / one-arm wave), group of 3 = koala / deer / sheep + you.
// perf = draws / tris / bone texture bytes / JS update cost of the 4-person stage and the 1:1 stage (software GL: counts only). Run it against the OLD bundle too (same args) for the before / after sheets.
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))('@playwright/test');
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const [out = '/tmp/chatstage-skin-out', base = 'http://localhost:3991', vp = '390x844x3', what = 'shot,video,perf'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [vw, vh, dsf] = vp.split('x').map(Number); const results = { errors: [] };
const url = (q) => `${base}/lab/chatstage?${new URLSearchParams({ bar: '0', sound: '0', mic: 'fake', ...q })}`;
const open = async (browser, q, record) => {
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dsf, hasTouch: true, isMobile: vw < 700, ...(record ? { recordVideo: { dir: record, size: { width: vw, height: vh } } } : {}) });
  const page = await ctx.newPage(); page.on('pageerror', (e) => results.errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) results.errors.push(m.text().slice(0, 200)); });
  await page.goto(url(q), { waitUntil: 'load' }); await page.waitForFunction(() => window.__stage && window.__stageApi, null, { timeout: 120000 }); await sleep(900); return { ctx, page };
};
const say = (page, who, text, slot) => page.evaluate(({ who, text, slot }) => window.__stageApi.say(who, text, slot, false), { who, text, slot });
const clip = { x: 0, y: Math.round(vh * 0.12), width: vw, height: Math.round(vh * 0.62) };
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ARGS });
if (what.includes('shot')) {
  // 1:1 (cat partner, koala you): idle, talking, emotes, waza, dances
  let { ctx, page } = await open(browser, { autoplay: '0' });
  const shot = async (n) => page.screenshot({ path: path.join(out, `${n}.png`), clip });
  await sleep(1200); await shot('s1-idle');
  await sleep(500); await shot('s1b-idle-later');
  await say(page, 'mio', 'おはよう！ きょうも いい天気だね', 'talk'); await sleep(700); await shot('s2-talking-a'); await sleep(260); await shot('s2-talking-b');
  await sleep(6000);
  await say(page, 'mio', 'やったー！', 'happy'); await sleep(420); await shot('s3-emote-happy-a'); await sleep(240); await shot('s3-emote-happy-b'); await sleep(2200);
  await say(page, 'mio', 'えっ！？', 'surprised'); await sleep(260); await shot('s4-emote-surprised'); await sleep(2400);
  await say(page, 'mio', 'こんにちは', 'wave'); await sleep(700); await shot('s5-emote-wave-a'); await sleep(500); await shot('s5-emote-wave-b'); await sleep(2200);
  await say(page, 'mio', 'ごめんなさい！', 'jump-dogeza'); for (const [i, ms] of [[0, 380], [1, 300], [2, 300], [3, 400]]) { await sleep(ms); await shot(`s6-waza-dogeza-${i}`); } await sleep(2500);
  for (const d of ['sway', 'pop', 'wave']) { await say(page, 'mio', 'ららら', `dance-${d}`); await sleep(1500); for (let i = 0; i < 4; i++) { await shot(`s7-dance-${d}-${i}`); await sleep(200); } await sleep(1800); }
  await ctx.close();
  // group: koala, deer, sheep partners (+ you: wolf)
  ({ ctx, page } = await open(browser, { scene: 'group', kinds: 'koala,deer,sheep,wolf', autoplay: '0' }));
  await sleep(1500); await shot('s8-group-idle'); await say(page, 'kai', 'みたみた！', 'happy'); await sleep(500); await shot('s8-group-happy'); await sleep(2500);
  await say(page, 'yura', 'ばんざい！', 'banzai'); await sleep(450); await shot('s8-group-banzai'); await sleep(2500);
  await say(page, 'mio', 'ららら', 'dance-pop'); await sleep(1600); await shot('s8-group-dance'); await ctx.close();
}
if (what.includes('video')) {
  const vdir = path.join(out, 'vid'); fs.mkdirSync(vdir, { recursive: true });
  const { ctx, page } = await open(browser, { autoplay: '0' }, vdir);
  await sleep(2500); await say(page, 'mio', 'おはよう！ きょうも いい天気だね', 'talk'); await sleep(5500); await say(page, 'mio', 'やったー！', 'happy'); await sleep(2600); await say(page, 'mio', 'こんにちは', 'wave'); await sleep(2800);
  await say(page, 'mio', 'ごめんなさい！', 'jump-dogeza'); await sleep(3500); for (const d of ['sway', 'pop', 'wave']) { await say(page, 'mio', 'ららら', `dance-${d}`); await sleep(3200); }
  await ctx.close(); const f = fs.readdirSync(vdir).find((x) => x.endsWith('.webm')); if (f) { try { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(vdir, f), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', path.join(out, `skin-flow-${vw}x${vh}.mp4`)]); fs.rmSync(vdir, { recursive: true }); } catch (e) { results.videoErr = String(e).slice(0, 200); } }
}
if (what.includes('perf')) {
  for (const [name, q] of [['one', { autoplay: '0' }], ['group', { scene: 'group', kinds: 'koala,deer,sheep,wolf', autoplay: '0' }]]) {
    const { ctx, page } = await open(browser, q); await sleep(1500);
    // sample the live loop: 3 s of frame intervals (software GL: only counts matter) + the stage info
    const r = await page.evaluate(() => new Promise((res) => { const iv = []; let last = performance.now(); const n0 = performance.now(); const tick = () => { const t = performance.now(); iv.push(t - last); last = t; if (t - n0 < 3000) requestAnimationFrame(tick); else res(iv); }; requestAnimationFrame(tick); }));
    r.shift(); const avg = r.reduce((a, b) => a + b, 0) / r.length; results[`perf-${name}`] = { info: await page.evaluate(() => window.__stage.info()), frames: r.length, avgMs: +avg.toFixed(1), p95Ms: +[...r].sort((a, b) => a - b)[Math.floor(r.length * 0.95)].toFixed(1), skin: await page.evaluate(() => window.__stage.skin?.() ?? null) }; await ctx.close();
  }
}
await browser.close(); fs.writeFileSync(path.join(out, 'skin-results.json'), JSON.stringify(results, null, 1)); console.log(JSON.stringify(results.errors.length ? results.errors.slice(0, 5) : 'no errors'), what);
