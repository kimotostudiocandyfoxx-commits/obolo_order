// /lab/chatstage evidence + checks.  node scripts/e2e/chatstage.mjs <outDir> <baseUrl> [viewports=390x844x3,360x780x3,430x932x3,820x1180x2] [only=shot,video] 
// Per viewport: screenshots of every scene, layout checks (tap size >= 44, no overflow, keyboard does not move the canvas), results.json. A video of the full flow at the first viewport (video flag).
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
    for (const el of document.querySelectorAll('button, [role=button], textarea, input:not([type=file]), [role=menuitem]')) {
      const b = el.getBoundingClientRect(); if (b.width === 0 || b.height === 0) continue;
      if (b.width < 44 - 0.5 || b.height < 44 - 0.5) small.push({ t: (el.getAttribute('aria-label') || el.textContent || el.tagName).slice(0, 12), w: Math.round(b.width), h: Math.round(b.height) });
      if (b.left < -0.5 || b.right > vw + 0.5 || b.bottom > vh + 0.5) outside.push({ t: (el.getAttribute('aria-label') || el.textContent || '').slice(0, 12), l: Math.round(b.left), r: Math.round(b.right), b: Math.round(b.bottom) });
    }
    return { small, outside, overflowX: document.documentElement.scrollWidth > vw + 1 || document.body.scrollWidth > vw + 1 };
  }, { vw, vh });
  (results[tag.split('/')[0]] ??= {})[tag] = r; return r;
}
const info = (page) => page.evaluate(() => { const s = window.__stage; return s ? { info: s.info(), state: s.state(), rect: s.canvasRect() } : null; });

async function flowShots(browser, vw, vh, dsf, dir, record) {
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dsf, hasTouch: true, isMobile: vw < 700, ...(record ? { recordVideo: { dir: record, size: { width: vw, height: vh } } } : {}) });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  const shot = async (n) => { await page.screenshot({ path: path.join(dir, `${n}.png`) }); await checks(page, `${path.basename(dir)}/${n}`, vw, vh); };
  const tap = async (sel) => { await page.locator(sel).first().tap(); };
  fs.mkdirSync(dir, { recursive: true });
  // (a) 1:1 stage, partner talking
  await page.goto(url({}), { waitUntil: 'load' }); await page.waitForFunction(() => window.__stage, null, { timeout: 120000 }); await sleep(1500);
  await shot('a1-greeting-typing'); await sleep(2600); await shot('a2-menu');
  const rect0 = await info(page); results[path.basename(dir)] ??= {}; results[path.basename(dir)].stage = rect0;
  // (b) talk
  await tap('[data-cmd-btn=talk]'); await sleep(350); await page.locator('[data-input]').fill('こんばんは、きょうの 月は まるいね'); await shot('b1-composer');
  const t0 = Date.now(); await tap('[data-send]'); await page.waitForFunction(() => document.querySelector('[data-msg]')?.textContent?.includes('まるいね'), null, { timeout: 4000 }); results[path.basename(dir)].sendToShowMs = Date.now() - t0; results[path.basename(dir)].sendToDomMs = await page.evaluate(() => window.__stage.state().sendMs); await shot('b2-sent'); await sleep(2800); await shot('b3-reply');
  await tap('[data-close]'); await sleep(300);
  // (c) item
  await tap('[data-cmd-btn=item]'); await sleep(300); await shot('c1-items'); await tap('[data-item-btn=bluena]'); await sleep(300); await shot('c2-bluena'); await tap('[data-work=w1]'); await sleep(600); await shot('c3-bluena-sent');
  await tap('[data-cmd-btn=item]'); await sleep(250);
  const png = path.join(dir, '..', 'sample.png'); if (!fs.existsSync(png)) fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAEklEQVR4nGP4z8DwHwyBNBgAAEBtB/vJd1wmAAAAAElFTkSuQmCC', 'base64'));
  await page.locator('[data-file=image]').setInputFiles(png); await sleep(400); await shot('c4-image-draft'); await tap('[data-send-attach]'); await sleep(800); await shot('c5-image-sent');
  // (d) sing
  await tap('[data-cmd-btn=sing]'); await sleep(300); await page.locator('[data-lyrics]').fill('つきの ひかりが ゆれている\nみんなで うたおう ラララ'); await shot('d1-sing-input');
  await tap('[data-preview]'); await sleep(500); await shot('d2-generating'); await page.waitForSelector('[data-job=ready]', { timeout: 6000 }); await sleep(200); await shot('d3-preview-ready');
  await tap('[data-play]'); await sleep(2200); await shot('d4-preview-playing'); await tap('[data-play]'); await sleep(200);
  await tap('[data-send-song]'); await sleep(2600); await shot('d5-dance-1'); await sleep(900); await shot('d6-dance-2');
  const dance = await page.evaluate(() => window.__stage.dance()); results[path.basename(dir)].dance = dance;
  await page.waitForFunction(() => !window.__stage.dance(), null, { timeout: 40000 }); await sleep(3400); await shot('d7-partner-answers'); await page.waitForFunction(() => window.__stage.dance(), null, { timeout: 8000 }).catch(() => {}); await sleep(2200); await shot('d8-partner-sings');
  await tap('[data-cmd-btn=close], [aria-label=もどる]').catch(() => {});
  // (e) log
  await page.evaluate(() => window.__stageApi.closeLog?.()); await page.waitForFunction(() => !window.__stage.dance(), null, { timeout: 40000 }).catch(() => {}); await tap('[data-log-btn]'); await sleep(400); await shot('e1-log'); await tap('[data-log-close]');
  results[path.basename(dir)].errors = errs; await ctx.close();
}

async function other(browser, vw, vh, dsf, dir) {
  fs.mkdirSync(dir, { recursive: true }); const nm = path.basename(dir);
  const mk = async (q, wait = 3600) => { const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dsf, hasTouch: true, isMobile: vw < 700 }); const page = await ctx.newPage(); await page.goto(url(q), { waitUntil: 'load' }); await page.waitForFunction(() => window.__stage, null, { timeout: 120000 }); await sleep(wait); return { ctx, page }; };
  const shot = async (page, n) => { await page.screenshot({ path: path.join(dir, `${n}.png`) }); await checks(page, `${nm}/${n}`, vw, vh); };
  // group stage: 3 partners, the speaker highlighted
  { const { ctx, page } = await mk({ scene: 'group' }, 1700); await shot(page, 'f1-group-1'); await sleep(2900); await shot(page, 'f2-group-2'); await sleep(2900); await shot(page, 'f3-group-3'); await ctx.close(); }
  // side-by-side variant
  { const { ctx, page } = await mk({ variant: 'side' }); await shot(page, 'g1-side'); await ctx.close(); }
  // song states: failed / no mana / flagged
  for (const o of ['fail', 'short', 'flagged']) { const { ctx, page } = await mk({ outcome: o }, 2500); await page.locator('[data-cmd-btn=sing]').tap(); await sleep(250); await page.locator('[data-lyrics]').fill('ららら つきの うた'); await page.locator('[data-preview]').tap(); await page.waitForSelector(`[data-job=${o === 'fail' || o === 'flagged' ? 'failed' : 'short'}]`, { timeout: 8000 }); await sleep(200); await shot(page, `h-${o}`); await ctx.close(); }
  // keyboard: the canvas must not move or resize when the keyboard opens (simulated inset)
  { const { ctx, page } = await mk({}, 2500); const a = await info(page); await page.locator('[data-cmd-btn=talk]').tap(); await sleep(300); const b0 = await info(page); await ctx.close();
    const k = Math.round(vh * (vw >= 700 ? 0.3 : 0.345)); const c2 = await mk({ kb: String(k) }, 2500); await c2.page.locator('[data-cmd-btn=talk]').tap(); await sleep(400); await c2.page.locator('[data-input]').fill('キーボードを ひらいても だいじょうぶ'); await shot(c2.page, 'i1-keyboard-talk'); const b1 = await info(c2.page);
    await c2.page.locator('[data-close]').tap(); await sleep(300); await c2.page.locator('[data-cmd-btn=sing]').tap(); await sleep(300); await c2.page.locator('[data-lyrics]').fill('ららら'); await shot(c2.page, 'i2-keyboard-sing');
    const panel = await c2.page.evaluate(() => { const b = document.querySelector('[data-panel]').getBoundingClientRect(); return { top: b.top, bottom: b.bottom }; });
    results[nm].keyboard = { kb: k, rectBefore: a.rect, rectTalk: b0.rect, rectKeyboard: b1.rect, moved: ['x', 'y', 'width', 'height'].some((p) => Math.abs(a.rect[p] - b1.rect[p]) > 0.5), panel, panelBottomGap: vh - panel.bottom }; await c2.ctx.close(); }
  // reduced motion
  { const { ctx, page } = await mk({ reduced: '1' }, 3000); await shot(page, 'j1-reduced'); await ctx.close(); }
}

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ARGS, headless: true });
for (const v of vps.split(',')) {
  const [vw, vh, dsf] = v.split('x').map(Number); const dir = path.join(out, `${vw}x${vh}`);
  if (what.includes('shot')) { await flowShots(browser, vw, vh, dsf, dir, null); await other(browser, vw, vh, dsf, dir); }
  console.log('done', v);
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 1));
}
if (what.includes('video')) { const [vw, vh, dsf] = vps.split(',')[0].split('x').map(Number); const rd = path.join(out, 'video-raw'); await flowShots(browser, vw, vh, 1, path.join(out, 'video-shots'), rd); }
await browser.close();
fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 1));
