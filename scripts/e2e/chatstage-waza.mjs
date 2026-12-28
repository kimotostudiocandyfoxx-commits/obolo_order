// /lab/chatstage three sticker kinds + styles + わざ + singing with stickers: evidence + checks.
//   node scripts/e2e/chatstage-waza.mjs <outDir> <baseUrl> [viewports=390x844x3,360x780x3,430x932x3,820x1180x2] [what=shot,video,sheet]
// Per viewport (iPhone portrait 390x844 @3x FIRST): the two rows (product: ふつう only; ?styles=test: the six test styles), the sticker row with わざ marks, picking style x わざ (front-view camera turn),
// sending it, the receiver's view (the partner's わざ with a style), singing with a chosen dance / わざ intro + finish + a style, and the partner singing back. Layout checks -> waza-results.json.
// 'sheet' = contact sheets of every わざ and style on the cat and the human (lab /lab/chatstage/waza); 'video' = flow video at the first viewport + a dogeza video (animal, human).
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))('@playwright/test');
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const [out = '/tmp/chatstage-waza-out', base = 'http://localhost:3991', vps = '390x844x3,360x780x3,430x932x3,820x1180x2', what = 'shot,video,sheet'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = {};
const url = (q) => `${base}/lab/chatstage?${new URLSearchParams({ bar: '0', styles: 'test', ...q })}`;
const IDS = ['jump-dogeza', 'spin-pose', 'zukkoke', 'doya', 'hirahira', 'bikkuri', 'guts', 'nemunemu', 'jitabata', 'ojigi'];

async function checks(page, tag, vw, vh) {
  const r = await page.evaluate(({ vw, vh }) => {
    const small = []; const outside = [];
    for (const el of document.querySelectorAll('button, [role=button], textarea, input:not([type=file]):not([hidden])')) {
      const b = el.getBoundingClientRect(); if (b.width === 0 || b.height === 0) continue;
      if (el.closest('[data-car-it]')) continue; if (el.closest('[data-style-row]')) { const row = el.closest('[data-style-row]').getBoundingClientRect(); if (b.right > row.right || b.left < row.left) continue; } // scrolled-out chips of the style row are clipped by the row, not by the screen
      // the sticker row: chips are swiped / tapped as one strip, each 44 px tall
      if (b.width < 44 - 0.5 || b.height < 44 - 0.5) small.push({ t: (el.getAttribute('aria-label') || el.textContent || el.tagName).slice(0, 12), w: Math.round(b.width), h: Math.round(b.height) });
      if (b.left < -0.5 || b.right > vw + 0.5 || b.bottom > vh + 0.5) outside.push({ t: (el.getAttribute('aria-label') || el.textContent || '').slice(0, 12), l: Math.round(b.left), r: Math.round(b.right), b: Math.round(b.bottom) });
    }
    const chips = [...document.querySelectorAll('[data-car-it]')].filter((el) => { const b = el.getBoundingClientRect(); return b.left > 0 && b.right < vw; }).map((el) => Math.round(el.getBoundingClientRect().height));
    const rect = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), l: Math.round(b.left), r: Math.round(b.right) }; };
    const hit = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); const t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!t && (t === e || e.contains(t)); };
    const chip = document.querySelector('[data-style-row] [data-style] > span')?.getBoundingClientRect();
    return { small, outside, overflowX: document.documentElement.scrollWidth > vw + 1, styleRow: rect('[data-style-row]'), styleChipH: chip ? Math.round(chip.height) : null, carousel: rect('[data-carousel]'), mic: rect('[data-mic]'), chipsH: [...new Set(chips)], micFree: hit('[data-mic]'), carouselFree: hit('[data-carousel]'), styleRowFree: hit('[data-style-row] [data-style][data-chosen="1"]'), convBottom: rect('[data-timeline-wrap]')?.bottom ?? null };
  }, { vw, vh });
  (results[tag.split('/')[0]] ??= {})[tag] = r; return r;
}
const st = (page) => page.evaluate(() => window.__stage.state());
const waitReact = (page, kind, age, timeout = 9000) => page.waitForFunction(([k, a]) => { const s = window.__stage.state(); const i = s.reactKinds.findIndex((x) => x.includes(k)); return i >= 0 && s.reactAge[i] >= a; }, [kind, age], { timeout }).catch(() => null);
const waitSong = (page, age, timeout = 30000) => page.waitForFunction((a) => { const s = window.__stage.state(); return s.songAge !== null && s.songAge >= a; }, age, { timeout }).catch(() => null);
const freezeAt = async (page, age) => { await page.evaluate((a) => window.__stageApi.freeze(a), age); await sleep(900); };
const turnTime = (page, to, timeout = 6000) => page.evaluate(({ to, timeout }) => new Promise((res) => { const t0 = performance.now(); const tick = () => { const k = window.__stage.state().turn; if (Math.abs(k - to) < 0.01) return res(Math.round(performance.now() - t0)); if (performance.now() - t0 > timeout) return res(-1); requestAnimationFrame(tick); }; tick(); }), { to, timeout });

async function flow(browser, vw, vh, dsf, dir, record) {
  const nm = path.basename(dir); results[nm] ??= {}; const R = results[nm]; fs.mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dsf, hasTouch: true, isMobile: vw < 700, ...(record ? { recordVideo: { dir: record, size: { width: vw, height: vh } } } : {}) });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 300))); page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  const shot = async (n) => { await page.screenshot({ path: path.join(dir, `${n}.jpg`), type: 'jpeg', quality: 84 }); await checks(page, `${nm}/${n}`, vw, vh); };
  const tap = async (sel) => { await page.locator(sel).first().tap(); };
  const api = (fn, ...a) => page.evaluate(([fn, a]) => window.__stageApi[fn](...a), [fn, a]);
  // (w0) the PRODUCT: only ふつう in the style row (no ?styles=test)
  await page.goto(url({ styles: 'none' }), { waitUntil: 'load' }); await page.waitForFunction(() => window.__stage && window.__stageApi, null, { timeout: 180000 }); await sleep(3500);
  await shot('w0-product-style-row'); R.productStyles = await page.evaluate(() => [...document.querySelectorAll('[data-style-row] [data-style]')].map((e) => e.getAttribute('data-style')));
  // (w1) the lab flag: the six test styles; the sticker row with the three kinds
  await page.goto(url({}), { waitUntil: 'load' }); await page.waitForFunction(() => window.__stage && window.__stageApi, null, { timeout: 180000 }); await sleep(3200);
  await shot('w1-rows-test-styles'); R.testStyles = await page.evaluate(() => [...document.querySelectorAll('[data-style-row] [data-style]')].map((e) => e.getAttribute('data-style')));
  // a real swipe on the sticker row (the old carousel gesture), then the わざ chips with their gold frame and star
  const cb = await page.locator('[data-carousel]').boundingBox(); for (let k = 0; k < 3; k++) { await page.mouse.move(cb.x + cb.width / 2 + 120, cb.y + cb.height / 2); await page.mouse.down(); await page.mouse.move(cb.x + cb.width / 2 + 20, cb.y + cb.height / 2, { steps: 5 }); await page.mouse.move(cb.x + cb.width / 2 - 140, cb.y + cb.height / 2, { steps: 5 }); await page.mouse.up(); await sleep(450); }
  R.pickedBySwipe = await page.evaluate(() => document.querySelector('[data-car-it][data-chosen="1"]')?.getAttribute('data-slot')); await sleep(2500); await shot('w2-row-swiped');
  await api('pick', 'zukkoke'); await sleep(2800); await api('pick', 'jump-dogeza'); await sleep(700); await shot('w3-waza-row-marks'); R.wazaMarks = await page.evaluate(() => document.querySelectorAll('[data-waza-mark]').length); await sleep(3500);
  // (w4) style x わざ: the style chip picked, then ジャンプどげざ: the camera turns to your front and you play it
  await api('pickStyle', 'chibi'); await sleep(2800); await api('pick', 'jump-dogeza'); await freezeAt(page, 0.55); await shot('w4a-pick-chibi-jump-dogeza-crouch'); R.pickState = await st(page);
  await freezeAt(page, 1.3); await shot('w4b-apex'); await freezeAt(page, 2.9); await shot('w4c-dogeza'); await api('freeze', null); await sleep(2600);
  await api('pickStyle', 'muki'); await sleep(2600); await api('pick', 'spin-pose'); await freezeAt(page, 1.95); await shot('w4d-muki-spin-pose'); await api('freeze', null); await sleep(2500);
  // (w5) send with the keyboard: your line shows the style and the わざ in the turned camera, the partner answers
  await api('pickStyle', 'deka'); await sleep(2400); await api('pick', 'doya'); await sleep(2800);
  await tap('[data-kb]'); await sleep(500); await page.locator('[data-input]').fill('ドヤ！ ただいま'); await shot('w5a-keyboard-rows'); await tap('[data-send]'); await waitReact(page, 'waza:doya', 0.1); await freezeAt(page, 1.5); await shot('w5b-sent-deka-doya'); R.sentState = await st(page); await api('freeze', null); await turnTime(page, 0, 12000); await sleep(1500);
  // (w6) the RECEIVER's view: the partner (a cat) answers with a わざ and a style (the style plays only with the flag)
  await api('say', 'mio', 'ごめん！ ほんとうに ごめんね！', 'jump-dogeza', false, 'chibi'); await waitReact(page, 'waza:jump-dogeza', 0.1); await freezeAt(page, 1.3); await shot('w6a-partner-jump'); R.partnerState = await st(page); await freezeAt(page, 2.9); await shot('w6b-partner-dogeza'); await api('freeze', null); await sleep(3800);
  // (w7) singing: lyrics -> preview ready: the two rows over the panel (おまかせ first, the dances, the emotions, the わざ), pick a dance + a style, play it
  await tap('[data-sing-btn]'); await sleep(300); await page.locator('[data-lyrics]').fill('つきの ひかりが ゆれている\nみんなで うたおう ラララ\nあしたも いっしょに わらおうね'); await tap('[data-preview]'); await page.waitForSelector('[data-job=ready]', { timeout: 9000 }); await sleep(500);
  await shot('w7a-sing-rows-ready'); R.singRow = await page.evaluate(() => [...document.querySelectorAll('[data-perf-rows] [data-car-it]')].map((e) => e.getAttribute('data-slot')).slice(0, 6));
  await api('pickSong', 'dance-spin'); await api('pickSongStyle', 'muki'); await sleep(2600); await tap('[data-play]'); await waitSong(page, 0.5); await freezeAt(page, 5.2); await shot('w7b-sing-preview-dance-spin-muki'); R.songPerf1 = await st(page); await api('freeze', null); await tap('[data-play]'); await sleep(500);
  // a わざ as the intro AND the finish, with a style
  await api('pickSong', 'spin-pose'); await api('pickSongStyle', 'deka'); await sleep(900); await tap('[data-play]'); await waitSong(page, 0.3); await freezeAt(page, 1.6); await shot('w7c-intro-spin-pose'); R.songPerf2 = await st(page); await freezeAt(page, 6.0); await shot('w7d-dance-between'); const fin = R.songPerf2.perf?.segs?.find((x) => x.what === 'waza-finish'); if (fin) { await freezeAt(page, fin.t0 + 1.4); await shot('w7d2-finish'); } await api('freeze', null); await tap('[data-play]'); await sleep(400);
  // send it: the song plays with the camera turned; the intro / the finish
  await tap('[data-send-song]'); await turnTime(page, 2); await waitSong(page, 0.3); await freezeAt(page, 1.6); await shot('w7e-sent-song-intro'); R.songSent = await st(page); await api('freeze', null);
  await page.waitForFunction(() => !window.__stage.dance(), null, { timeout: 40000 }).catch(() => null); await turnTime(page, 0, 9000);
  // (w8) the partner answers by singing with a わざ + a style of their own (the receiver's view of 'singing with stickers')
  await page.waitForFunction(() => { const s = window.__stage.state(); return s.song && s.perf && s.songAge >= 0.3; }, null, { timeout: 40000 }).catch(() => null); await freezeAt(page, 1.7); await shot('w8a-partner-sings-intro'); R.partnerSong = await st(page); await freezeAt(page, 5.0); await shot('w8b-partner-sings-dance'); await api('freeze', null);
  await page.waitForFunction(() => !window.__stage.dance(), null, { timeout: 40000 }).catch(() => null); await sleep(1500);
  R.errors = errs;
  await ctx.close();
}

async function sheets(browser) {
  // contact sheets from the lab page: every わざ on the cat and the human, and the styles
  const list = IDS; const dur = { 'jump-dogeza': 3.9, 'spin-pose': 2.8, zukkoke: 2.8, doya: 3.2, hirahira: 3.8, bikkuri: 2.0, guts: 2.4, nemunemu: 3.8, jitabata: 2.4, ojigi: 2.6 };
  for (const kind of ['cat', 'human']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true }); const page = await ctx.newPage();
    await page.goto(`${base}/lab/chatstage/waza?bar=0&kind=${kind}&styles=test`, { waitUntil: 'load' }); await page.waitForFunction(() => window.__waza, null, { timeout: 180000 });
    const tmp = path.join(out, `.sheet-${kind}`); fs.mkdirSync(tmp, { recursive: true }); const files = [];
    for (const id of list) for (const f of [0.12, 0.3, 0.5, 0.68, 0.88]) { await page.evaluate(([id, t]) => window.__waza.seek(id, t, 'futsuu'), [id, +(dur[id] * f).toFixed(2)]); await sleep(500); const fn = path.join(tmp, `${id}-${f}.jpg`); await page.screenshot({ path: fn, type: 'jpeg', quality: 80, clip: { x: 0, y: 120, width: 390, height: 600 } }); files.push(fn); }
    const sty = []; for (const s of ['futsuu', 'nanatou', 'chibi', 'deka', 'chitchai', 'futoi', 'muki']) { await page.evaluate(([s]) => window.__waza.seek('ojigi', 0, s), [s]); await sleep(1100); const fn = path.join(tmp, `style-${s}.jpg`); await page.screenshot({ path: fn, type: 'jpeg', quality: 80, clip: { x: 0, y: 120, width: 390, height: 600 } }); sty.push(fn); }
    fs.writeFileSync(path.join(tmp, 'files.json'), JSON.stringify({ files, sty })); await ctx.close();
  }
}
async function dogezaVideo(browser, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, recordVideo: { dir, size: { width: 390, height: 844 } } }); const page = await ctx.newPage();
  for (const kind of ['cat', 'human']) { await page.goto(`${base}/lab/chatstage/waza?bar=0&kind=${kind}&id=jump-dogeza&styles=test`, { waitUntil: 'load' }); await page.waitForFunction(() => window.__waza, null, { timeout: 180000 }); await sleep(5600); }
  await page.goto(`${base}/lab/chatstage/waza?bar=0&kind=human&id=jump-dogeza&style=chibi&styles=test`, { waitUntil: 'load' }); await page.waitForFunction(() => window.__waza, null, { timeout: 180000 }); await sleep(5600);
  await ctx.close();
}

const browser = await chromium.launch({ args: ARGS });
const vp = vps.split(',').map((v) => v.split('x').map(Number));
try {
  if (what.includes('shot')) for (const [i, [vw, vh, dsf]] of vp.entries()) { const dir = path.join(out, `${vw}x${vh}`); const rec = i === 0 && what.includes('video') ? path.join(out, '.vid') : undefined; await flow(browser, vw, vh, dsf, dir, rec); fs.writeFileSync(path.join(out, 'waza-results.json'), JSON.stringify(results, null, 1)); }
  if (what.includes('sheet')) await sheets(browser);
  if (what.includes('video')) await dogezaVideo(browser, path.join(out, '.vid2'));
} finally { await browser.close(); fs.writeFileSync(path.join(out, 'waza-results.json'), JSON.stringify(results, null, 1)); }
for (const d of ['.vid', '.vid2']) { const dir = path.join(out, d); if (!fs.existsSync(dir)) continue; for (const f of fs.readdirSync(dir)) if (f.endsWith('.webm')) { const mp4 = path.join(out, d === '.vid' ? 'waza-flow-390x844.mp4' : 'waza-dogeza-cat-human-390x844.mp4'); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(dir, f), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '28', '-an', mp4]); } fs.rmSync(dir, { recursive: true, force: true }); }
