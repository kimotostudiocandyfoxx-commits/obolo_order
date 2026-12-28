// /lab/chatstage evidence + checks.  node scripts/e2e/chatstage.mjs <outDir> <baseUrl> [viewports=390x844x3,360x780x3,430x932x3,820x1180x2] [only=shot,video]
// Per viewport: screenshots of every scene (iPhone portrait 390x844 @3x FIRST), layout checks (tap size >= 44, no overflow, keyboard does not move the canvas), camera-turn timing and framing, history scroll
// (40 lines, no yank while scrolled back, the "new" marker), results.json. A video of the full flow at the first viewport (video flag).
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))('@playwright/test');
import fs from 'node:fs'; import path from 'node:path';
const [out = '/tmp/chatstage-out', base = 'http://localhost:3977', vps = '390x844x3,360x780x3,430x932x3,820x1180x2', what = 'shot,video'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = {};
const url = (q) => `${base}/lab/chatstage?${new URLSearchParams({ bar: '0', ...q })}`;

async function checks(page, tag, vw, vh) {
  const r = await page.evaluate(({ vw, vh }) => {
    const small = []; const outside = [];
    for (const el of document.querySelectorAll('button, [role=button], textarea, input:not([type=file]):not([hidden])')) {
      const b = el.getBoundingClientRect(); if (b.width === 0 || b.height === 0) continue;
      if (el.closest('[data-car-it]')) continue; // the sticker row: its items are swiped / tapped as one 44 px+ strip (row height >= 60)
      if (b.width < 44 - 0.5 || b.height < 44 - 0.5) small.push({ t: (el.getAttribute('aria-label') || el.textContent || el.tagName).slice(0, 12), w: Math.round(b.width), h: Math.round(b.height) });
      if (b.left < -0.5 || b.right > vw + 0.5 || b.bottom > vh + 0.5) outside.push({ t: (el.getAttribute('aria-label') || el.textContent || '').slice(0, 12), l: Math.round(b.left), r: Math.round(b.right), b: Math.round(b.bottom) });
    }
    const itemsSmall = [...document.querySelectorAll('[data-car-it]')].filter((el) => { const b = el.getBoundingClientRect(); return b.left > 0 && b.right < vw && (b.width < 44 - 0.5 || b.height < 44 - 0.5); }).map((el) => el.getAttribute('aria-label'));
    const car = document.querySelector('[data-carousel]')?.getBoundingClientRect();
    const hit = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); const t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!t && (t === e || e.contains(t)); };
    const tw = document.querySelector('[data-timeline-wrap]')?.getBoundingClientRect(); const mic = document.querySelector('[data-mic]')?.getBoundingClientRect();
    return { small, outside, overflowX: document.documentElement.scrollWidth > vw + 1 || document.body.scrollWidth > vw + 1, carousel: car ? { h: Math.round(car.height), w: Math.round(car.width), top: Math.round(car.top) } : null, itemsSmall, micFree: hit('[data-mic]'), carouselFree: hit('[data-carousel]'), convBottom: tw ? Math.round(tw.bottom) : null, micTop: mic ? Math.round(mic.top) : null };
  }, { vw, vh });
  (results[tag.split('/')[0]] ??= {})[tag] = r; return r;
}
const info = (page) => page.evaluate(() => { const s = window.__stage; return s ? { info: s.info(), state: s.state(), rect: s.canvasRect() } : null; });
const st = (page) => page.evaluate(() => window.__stage.state());
/** waits until the camera turn reaches `to` (0 / 1) and returns how long it took in the page (ms) */
const turnTime = (page, to, timeout = 6000) => page.evaluate(({ to, timeout }) => new Promise((res) => { const t0 = performance.now(); const tick = () => { const k = window.__stage.state().turn; if (Math.abs(k - to) < 0.01) return res(Math.round(performance.now() - t0)); if (performance.now() - t0 > timeout) return res(-1); requestAnimationFrame(tick); }; tick(); }), { to, timeout });
const mouseHold = async (page, sel, ms) => { const b = await page.locator(sel).boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await sleep(ms); };

async function flowShots(browser, vw, vh, dsf, dir, record) {
  const nm = path.basename(dir); results[nm] ??= {}; const R = results[nm];
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dsf, hasTouch: true, isMobile: vw < 700, ...(record ? { recordVideo: { dir: record, size: { width: vw, height: vh } } } : {}) });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  const shot = async (n) => { await page.screenshot({ path: path.join(dir, `${n}.png`) }); await checks(page, `${nm}/${n}`, vw, vh); };
  const tap = async (sel) => { await page.locator(sel).first().tap(); };
  fs.mkdirSync(dir, { recursive: true });
  // (a) 1:1 stage: the partner on the left, you from behind on the right; the conversation above the heads
  await page.goto(url({}), { waitUntil: 'load' }); await page.waitForFunction(() => window.__stage, null, { timeout: 120000 }); await sleep(1500);
  await shot('a1-greeting-typing'); await sleep(2600); await shot('a2-voice');
  R.stage = await info(page); R.heads = await page.evaluate(() => window.__stage.headRects());
  // (b) the mic: hold -> the camera turns to the partner's side (your avatar from the front, listening), release -> sent -> the camera returns
  const t0 = Date.now(); await mouseHold(page, '[data-mic]', 500); R.turnInMs = await turnTime(page, 1); await sleep(900); await shot('b1-mic-hold-front'); R.headsTurned = await page.evaluate(() => window.__stage.headRects());
  await page.waitForFunction(() => document.querySelector('[data-draft="1"]')?.textContent?.includes('まるいね'), null, { timeout: 8000 }); await shot('b1b-mic-words'); await page.mouse.up(); await page.waitForFunction(() => document.querySelector('[data-timeline]')?.textContent?.includes('まるいね'), null, { timeout: 5000 }); R.micSendToShowMs = Date.now() - t0; await sleep(500); await shot('b2-mic-sent'); R.turnOutMs = await turnTime(page, 0, 9000); await shot('b3-returned'); await sleep(2800); await shot('b4-partner-reply');
  // (c) stickers: swipe the row (the old chat's picker) to bang-zai, then send by keyboard: your avatar plays its 3D look (hop, marks) in the turned camera
  const cb = await page.locator('[data-carousel]').boundingBox(); await page.mouse.move(cb.x + cb.width / 2 + 90, cb.y + cb.height / 2); await page.mouse.down(); await page.mouse.move(cb.x + cb.width / 2 - 60, cb.y + cb.height / 2, { steps: 6 }); await page.mouse.move(cb.x + cb.width / 2 - 130, cb.y + cb.height / 2, { steps: 6 }); await page.mouse.up(); await sleep(500);
  R.pickedSticker = await page.evaluate(() => document.querySelector('[data-car-it][data-chosen="1"]')?.getAttribute('data-slot')); await shot('c1-sticker-swiped');
  await tap('[data-kb]'); await sleep(400); await page.locator('[data-input]').fill('やったー！ ありがとう'); await shot('c2-keyboard'); await tap('[data-send]'); await sleep(700); await shot('c3-sticker-3d-front'); R.react = await st(page); await sleep(1300); await shot('c4-sticker-3d-front-2'); await turnTime(page, 0, 9000); await sleep(1800); await shot('c5-partner-replies');
  // (d) items: the Bluena button, then a picture from the phone button
  await tap('[data-bluena-btn]'); await sleep(300); await shot('d1-bluena'); await tap('[data-work=w1]'); await sleep(600); await shot('d2-bluena-sent');
  const png = path.join(dir, '..', 'sample.png'); if (!fs.existsSync(png)) fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAKAAAABkCAIAAACO1KzYAAACyUlEQVR42u3cr1IcQRDH8fCrVTwEBoOKRfMmsVF5lphgeZKgsVExmBhE0OiIM1Sx2ds/3TPdPd+2VG337ud+M3N3dVz8+Pn3E1W3xCMAmAKYApgCmAKYApgCGGAKYApgqn9NPALD+vr58X9/uv9112WkC75s8EONgA1wU9r2zAB3oG3JDHA32jbMnKL767peGeD+Bq7XBziErl8XgKPoOvUCOJCuR0eAY+ma9wU4nK5td4CLF8AR42s4A8AkmPhmngRgEkx8M88DMAmmAKYAZgPuMxXAJJgCmAKYApgCmBoC+M/vZ+TKAp90Ma4J/N7Vw7jXbwD9plJSXaoa8Kwu5EWAFyAxTg98ltDWONo2fHAeZdclx4mBN7EZGscJ8fFJVEOXSga8T7dYiE1mULHskvvowMeFrIz7htiqu4rp1jA27Kt6utmNbTuqpG7AJ/7l+2WX15MK68Y5VJ90zxp7rBaqnd0Ixu9dF4yd9gIV1o1g/FF01thvp+/5rwxb7rtXN9eGV1v5U4OFvD58e2tziJtG0D21MzQ+qSwwrzlStTmfawRdv9P1LNIa3ZWH6pRLdEdd24V6duneJHd7d1stwX2z6919ay6fHp9KAUdYmf1m2KflbayhdP0mOeLkaqzRdD3mOS7kZ6wBdeNkt4GxhtU1GcxWxcN4Gjm7Rz79aHAAjp7gFCvzviH9dM2vrJF1943qnV3b62tw3a0Dt1mZDbsI3Zj7rlUvobty8vanKpOOQnfN/L3OzMf7Ct2zd9H3HdHB7kJ3+V4ivN89MsOE7uwdXd1cZ/kowzfBVc/M0XR3zyN0P9bLy2uZ15zQTaG721joZtHdZyx0E+nuMBa6uXS3GgvddLqbjIVuRt31xtPIunlpjfdgdPOGWOjWNha6tY2Fbm1joVvbWOjWNha6tY2Fbm3jqbbuaLRLezC6JUMsdGsbC93axv8AX/4QmBRA+/EAAAAASUVORK5CYII=', 'base64'));
  await page.locator('[data-phone-input]').setInputFiles(png); await sleep(400); await shot('d3-image-draft'); await tap('[data-send-attach]'); await sleep(800); await shot('d4-image-sent'); await sleep(2200);
  // (e) sing: the sing button between the mic and the keyboard -> lyrics -> preview (camera turns, you dance in front) -> send -> the camera returns -> the partner answers with a song
  await tap('[data-sing-btn]'); await sleep(300); await page.locator('[data-lyrics]').fill('つきの ひかりが ゆれている\nみんなで うたおう ラララ'); await shot('e1-sing-lyrics');
  await tap('[data-preview]'); await sleep(500); await shot('e2-generating'); await page.waitForSelector('[data-job=ready]', { timeout: 6000 }); await sleep(200); await shot('e3-preview-ready');
  await tap('[data-play]'); R.previewTurnInMs = await turnTime(page, 2); await sleep(1500); await shot('e4-preview-front-dance'); await tap('[data-play]'); R.previewTurnOutMs = await turnTime(page, 0); await sleep(200);
  await tap('[data-send-song]'); R.songTurnInMs = await turnTime(page, 2); await sleep(1200); await shot('e5-song-front-1'); await sleep(900); await shot('e6-song-front-2'); R.dance = await page.evaluate(() => window.__stage.dance());
  await page.waitForFunction(() => !window.__stage.dance(), null, { timeout: 40000 }); R.songTurnOutMs = await turnTime(page, 0, 9000); await sleep(3400); await shot('e7-partner-answers'); await page.waitForFunction(() => window.__stage.dance(), null, { timeout: 8000 }).catch(() => {}); await sleep(2200); await shot('e8-partner-sings');
  await page.waitForFunction(() => !window.__stage.dance(), null, { timeout: 40000 }).catch(() => {});
  R.errors = errs; await ctx.close();
}

async function other(browser, vw, vh, dsf, dir) {
  fs.mkdirSync(dir, { recursive: true }); const nm = path.basename(dir); results[nm] ??= {};
  const mk = async (q, wait = 3600) => { const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dsf, hasTouch: true, isMobile: vw < 700 }); const page = await ctx.newPage(); await page.goto(url(q), { waitUntil: 'load' }); await page.waitForFunction(() => window.__stage, null, { timeout: 120000 }); await sleep(wait); return { ctx, page }; };
  const shot = async (page, n) => { await page.screenshot({ path: path.join(dir, `${n}.png`) }); await checks(page, `${nm}/${n}`, vw, vh); };
  // revision 3: the three compositions (listening / speaking / singing) with the head positions, and the sticker-name variants
  for (const [c, nm2] of [[0, 'k1-listening'], [1, 'k2-speaking'], [2, 'k3-singing']]) { const { ctx, page } = await mk({ cam: String(c), hist: '12' }, 2600); await shot(page, nm2); const hr = await page.evaluate(() => window.__stage.headRects()); const chk = results[nm]?.[`${nm}/${nm2}`]; (results[nm].comp ??= {})[nm2] = { heads: hr, convBottom: chk?.convBottom, micTop: chk?.micTop, carouselTop: chk?.carousel?.top, micFree: chk?.micFree, carouselFree: chk?.carouselFree }; await ctx.close(); }
  for (const v of ['v1', 'v2', 'v3']) { const { ctx, page } = await mk({ stickerlabel: v }, 2600); const cb = await page.locator('[data-carousel]').boundingBox(); for (let i = 0; i < 2; i++) { await page.mouse.move(cb.x + cb.width / 2 + 70, cb.y + cb.height / 2); await page.mouse.down(); await page.mouse.move(cb.x + cb.width / 2 + 10, cb.y + cb.height / 2, { steps: 5 }); await page.mouse.move(cb.x + cb.width / 2 - 45, cb.y + cb.height / 2, { steps: 5 }); await page.mouse.up(); await sleep(450); } await shot(page, `s-label-${v}`); await ctx.close(); }
  // group stage: 3 partners on the left, you on the right
  { const { ctx, page } = await mk({ scene: 'group', hist: '2' }, 1700); await shot(page, 'f1-group-1'); await sleep(2900); await shot(page, 'f2-group-2'); await sleep(2900); await shot(page, 'f3-group-3');
    const b = await page.locator('[data-mic]').boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await sleep(900); await shot(page, 'f4-group-mic-front'); await page.mouse.up(); await sleep(300); await ctx.close(); }
  // history: 40 lines, scroll back, a partner line arrives while scrolled back (no yank + the "new" marker), tap the marker
  { const { ctx, page } = await mk({ hist: '40' }, 4200); await shot(page, 'g1-history-bottom');
    const sc = () => page.evaluate(() => { const e = document.querySelector('[data-timeline]'); return { top: Math.round(e.scrollTop), max: e.scrollHeight - e.clientHeight, h: e.scrollHeight, rows: document.querySelectorAll('[data-row]').length }; });
    const a = await sc(); await page.evaluate(() => { const e = document.querySelector('[data-timeline]'); e.scrollTop = 200; }); await sleep(300); const b = await sc(); await shot(page, 'g2-scrolled-back');
    await page.evaluate(() => window.__stageApi.say('mio', 'ねえ、きこえてる？ あたらしい はなしだよ', 'surprised-talk', false)); await sleep(3200); const c = await sc(); const hasNew = await page.locator('[data-new]').count(); const unseen = await page.locator('[data-unseen]').getAttribute('data-unseen').catch(() => null); await shot(page, 'g3-new-marker');
    await page.locator('[data-new]').first().tap(); await sleep(900); const d = await sc(); await shot(page, 'g4-back-at-newest');
    results[nm].history = { start: a, scrolledTo: b, afterNewLine: c, noYank: Math.abs(c.top - b.top) <= 2, newMarker: hasNew > 0, unseen, afterTap: d, atNewest: d.max - d.top <= 4 }; await ctx.close(); }
  // song states: failed / no mana / flagged
  for (const o of ['fail', 'short', 'flagged']) { const { ctx, page } = await mk({ outcome: o }, 2500); await page.locator('[data-sing-btn]').tap(); await sleep(250); await page.locator('[data-lyrics]').fill('ららら つきの うた'); await page.locator('[data-preview]').tap(); await page.waitForSelector(`[data-job=${o === 'fail' || o === 'flagged' ? 'failed' : 'short'}]`, { timeout: 8000 }); await sleep(200); await shot(page, `h-${o}`); await ctx.close(); }
  // keyboard: the canvas must not move or resize when the keyboard opens (simulated inset); the conversation shrinks to what is left above the field
  { const { ctx, page } = await mk({}, 2500); const a = await info(page); await ctx.close();
    const k = Math.round(vh * (vw >= 700 ? 0.3 : 0.345)); const c2 = await mk({ kb: String(k) }, 2500); await c2.page.locator('[data-kb]').tap(); await sleep(400); await c2.page.locator('[data-input]').fill('キーボードを ひらいても だいじょうぶ'); await shot(c2.page, 'i1-keyboard-talk'); const b1 = await info(c2.page);
    const tl = await c2.page.evaluate(() => { const t = document.querySelector('[data-timeline-wrap]').getBoundingClientRect(); const d = document.querySelector('[data-dockwrap]').getBoundingClientRect(); return { timelineBottom: Math.round(t.bottom), dockTop: Math.round(d.top), dockBottom: Math.round(d.bottom) }; });
    await c2.page.locator('[data-back]').tap(); await sleep(300); await c2.page.locator('[data-sing-btn]').tap(); await sleep(300); await c2.page.locator('[data-lyrics]').fill('ららら'); await shot(c2.page, 'i2-keyboard-sing');
    results[nm].keyboard = { kb: k, rectBefore: a.rect, rectKeyboard: b1.rect, moved: ['x', 'y', 'width', 'height'].some((p) => Math.abs(a.rect[p] - b1.rect[p]) > 0.5), ...tl, dockAboveKeyboard: tl.dockBottom <= vh - k + 1, timelineAboveDock: tl.timelineBottom <= tl.dockTop + 1 }; await c2.ctx.close(); }
  // reduced motion: the camera cuts (no swing) with a quick fade
  { const { ctx, page } = await mk({ reduced: '1' }, 3000); await shot(page, 'j1-reduced'); await mouseHold(page, '[data-mic]', 500); const t = Date.now(); results[nm].reducedTurnMs = await turnTime(page, 1, 3000); await sleep(500); await shot(page, 'j2-reduced-turned'); await page.mouse.up(); await sleep(300); await ctx.close(); }
}

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ARGS, headless: true });
for (const v of vps.split(',')) {
  const [vw, vh, dsf] = v.split('x').map(Number); const dir = path.join(out, `${vw}x${vh}`);
  if (what.includes('shot')) { await flowShots(browser, vw, vh, dsf, dir, null); await other(browser, vw, vh, dsf, dir); }
  console.log('done', v);
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 1));
}
if (what.includes('video')) { const [vw, vh] = vps.split(',')[0].split('x').map(Number); const rd = path.join(out, 'video-raw'); await flowShots(browser, vw, vh, 1, path.join(out, 'video-shots'), rd); }
await browser.close();
fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 1));
