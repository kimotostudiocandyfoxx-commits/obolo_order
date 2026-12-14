import { expect, test, type Page } from '@playwright/test';

/**
 * The story played through on the real screens (design/spec/README.md §7): each day of the review player
 * (/kakunin-5798f28713/play, demo mode: no account, no AI) tapped from its first line to its 「おわり」 like a visitor —
 * lines, the first choice, a typed name, the mic (a fake one that hears a line). A day fails when it stops moving
 * (the same screen for 40 taps), when it throws an error, or when it does not end within its tap budget.
 * The real waits between days are the server's (apps/api/scripts/e2e/playthrough.mjs checks them); here the review
 * player starts each day by itself.
 */

const DAYS = ['1', '2', '3', '4', '5', '6', '7', '8', '11', ...Array.from({ length: 10 }, (_, k) => `half-S${String(k + 1).padStart(3, '0')}`)];

/** a mic that hums and a speech recogniser that hears one line, so the voice steps go on (as apps/web/scripts/chapter-shots.mjs) */
function fakes() {
  const make = () => {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const dst = ctx.createMediaStreamDestination();
    osc.connect(dst);
    osc.start();
    return dst.stream;
  };
  const gum = async () => make();
  if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = gum;
  else Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: gum } });
  class FakeRec {
    continuous = true;
    interimResults = true;
    lang = 'ja-JP';
    _t: ReturnType<typeof setTimeout> | undefined;
    [k: string]: unknown;
    start() {
      setTimeout(() => (this.onstart as (() => void) | undefined)?.(), 50);
      this._t = setTimeout(() => {
        const alt = { transcript: 'はい、月にワープ', confidence: 0.9 };
        const res = Object.assign([alt], { isFinal: true, item: () => alt });
        const results = Object.assign([res], { item: () => res });
        (this.onresult as ((e: unknown) => void) | undefined)?.({ resultIndex: 0, results });
        setTimeout(() => (this.onend as (() => void) | undefined)?.(), 300);
      }, 900);
    }
    stop() {
      clearTimeout(this._t);
      setTimeout(() => (this.onend as (() => void) | undefined)?.(), 30);
    }
    abort() {
      this.stop();
    }
    addEventListener(n: string, f: unknown) {
      this['on' + n] = f;
    }
    removeEventListener() {}
  }
  (window as unknown as Record<string, unknown>).webkitSpeechRecognition = FakeRec;
  (window as unknown as Record<string, unknown>).SpeechRecognition = FakeRec;
}

async function tapOn(page: Page): Promise<string> {
  const field = page.locator('input:visible, textarea:visible').first();
  if ((await field.count()) && !(await field.inputValue().catch(() => 'x'))) {
    await field.fill('テスト').catch(() => undefined);
    await page.keyboard.press('Enter').catch(() => undefined);
    return 'typed';
  }
  const buttons = page.locator('button[data-reply]:visible, main button:visible, form button:visible, div.flex-col > button:visible');
  const n = await buttons.count();
  if (n > 0 && n < 6) {
    await buttons
      .first()
      .click({ timeout: 1500 })
      .catch(() => undefined);
    return 'button';
  }
  await page.mouse.click(195, 420);
  return 'tap';
}

for (const day of DAYS)
  test(`playthrough day ${day}`, async ({ page }) => {
    test.setTimeout(8 * 60_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    await page.addInitScript(fakes);
    await page.goto(`/kakunin-5798f28713/play?day=${day}&look=1`, { waitUntil: 'load' });
    await page.waitForTimeout(1200);
    await page.mouse.click(195, 420); // the start tap (sound on)
    let last = '';
    let still = 0;
    let ended = false;
    const seen = new Set<string>();
    for (let k = 0; k < 900; k++) {
      await page.waitForTimeout(700);
      const t = (await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
      // the review player's end screen (app/kakunin-5798f28713/play: 「N日目 おわり」 / 「HALF-S00N おわり」)
      if (/\d+日目 おわり|HALF-S\d+ おわり/.test(t)) {
        ended = true;
        break;
      }
      const scene = /[A-Z]{1,4}\d{0,2}V?-S\d{3}\w*/.exec(t)?.[0];
      if (scene) seen.add(scene);
      if (t === last) still++;
      else {
        still = 0;
        last = t;
      }
      if (still >= 40) break;
      await tapOn(page);
    }
    test.info().annotations.push({ type: 'scenes', description: [...seen].join(' ') });
    expect(errors, `page errors on day ${day}`).toEqual([]);
    expect(ended, `day ${day} did not reach its end (stuck on: ${last.slice(0, 160)})`).toBe(true);
  });
