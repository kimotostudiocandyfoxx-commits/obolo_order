#!/usr/bin/env node
/**
 * The per-chapter screenshot run (client 2026-12-11; shared/chapters.ts): plays a chapter's review starts
 * (/kakunin-5798f28713/play…) in a headless browser with a fake mic and speech recogniser, taps through, and saves a
 * picture every few seconds — for the chapters' 3-pass checks.
 *
 *   node apps/web/scripts/chapter-shots.mjs --chapter 3 [--base http://localhost:3000] [--out shots] [--size 390x844]
 *                                           [--shots 40] [--every 4000]
 *
 * Needs the web dev server running (it plays in demo mode: nothing touches an account). The chapter's starts come
 * from the review page's links (data-testid chapter-N), so the table stays the only list.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const chapter = Number(arg('chapter', '1'));
const base = arg('base', 'http://localhost:3000');
const out = arg('out', `chapter-shots/ch${String(chapter).padStart(2, '0')}`);
const [w, h] = arg('size', '390x844').split('x').map(Number);
const shots = Number(arg('shots', '40'));
const every = Number(arg('every', '4000'));

/** a mic that hums and a recogniser that hears one line (so voice steps go on) */
const fakes = () => {
  const make = () => {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    g.gain.value = 0.2;
    const dst = ctx.createMediaStreamDestination();
    osc.connect(g);
    g.connect(dst);
    osc.start();
    return dst.stream;
  };
  const gum = async () => make();
  if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = gum;
  else Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: gum } });
  class FakeRec {
    constructor() {
      this.continuous = true;
      this.interimResults = true;
      this.lang = 'ja-JP';
    }
    start() {
      setTimeout(() => this.onstart && this.onstart(), 50);
      this._t = setTimeout(() => {
        const alt = { transcript: 'はい、月にワープ', confidence: 0.9 };
        const res = [alt];
        res.isFinal = true;
        res.item = () => alt;
        const results = [res];
        results.item = () => res;
        this.onresult && this.onresult({ resultIndex: 0, results });
        setTimeout(() => this.onend && this.onend(), 300);
      }, 900);
    }
    stop() {
      clearTimeout(this._t);
      setTimeout(() => this.onend && this.onend(), 30);
    }
    abort() {
      this.stop();
    }
    addEventListener(n, f) {
      this['on' + n] = f;
    }
    removeEventListener() {}
  }
  window.webkitSpeechRecognition = FakeRec;
  window.SpeechRecognition = FakeRec;
};

/**
 * The homes, shows and rides wait for real taps (a resident, a ship, the cloud button, the sky's おまかせ): tap the first
 * visible one of these (a different one each time), so a chapter plays on past 「タップしてみよう」.
 */
const PLAY = ['sky-jump-random', 'sky-jump-land', 'sky-jump-button', 'pop-chibi', 'home-ship', 'home-butterfly', 'home-pop', 'home-resident', 'home-rider', 'island-ship', 'front-butterfly', 'play-dancer', 'show-next', 'tap-game'];
async function playTap(page, i) {
  for (const id of PLAY) {
    const els = page.locator(`[data-testid=${id}]:visible`);
    const n = await els.count().catch(() => 0);
    if (!n) continue;
    await els.nth(i % n).click({ timeout: 1500, force: true }).catch(() => {});
    return true;
  }
  return false;
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, permissions: ['microphone'] });
await ctx.addInitScript(fakes);
const page = await ctx.newPage();
await page.goto(`${base}/kakunin-5798f28713`, { timeout: 240000 });
const starts = await page.$$eval(`[data-testid=chapter-${chapter}] a`, (as) => as.map((a) => ({ href: a.getAttribute('href'), label: a.textContent?.trim() })));
if (!starts.length) {
  console.error(`chapter ${chapter}: no starts on the review page (not built yet?)`);
  process.exit(1);
}
mkdirSync(out, { recursive: true });
let k = 0;
for (const [si, s] of starts.entries()) {
  await page.goto(base + s.href, { timeout: 240000 });
  for (let i = 0; i < shots; i++) {
    const consent = page.getByText('同意してはじめる');
    if (await consent.count()) await consent.first().click().catch(() => {});
    await page.waitForTimeout(every / 2);
    const name = `${String(si + 1).padStart(2, '0')}-${String(i + 1).padStart(3, '0')}`;
    await page.screenshot({ path: join(out, `${name}.png`) });
    // what the screen says (the scene id corner, the line, the buttons): for checking the script without opening every picture
    const said = await page.evaluate(() => (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 300)).catch(() => '');
    appendFileSync(join(out, 'lines.txt'), `${name}\t${page.url().replace(base, '')}\t${said}\n`);
    k++;
    // go on: a big next / choice button when there is one, else a tap in the lower middle (the line box)
    const next = page.locator('button:visible', { hasText: /つぎへ|次へ|はじめる|OK|いく|行く|乗る|送る|使う|へ$|入る|なる|ここから/ }).first();
    if (await next.count()) await next.click({ timeout: 1500 }).catch(() => {});
    else if (!(await playTap(page, i))) await page.mouse.click(w / 2, h * 0.82);
    await page.waitForTimeout(every / 2);
  }
  console.log(`chapter ${chapter} start ${si + 1}: ${s.label}`);
}
await browser.close();
console.log(`${k} pictures in ${out}`);
