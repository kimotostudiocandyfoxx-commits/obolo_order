import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * The temple start flow (/lab/templestart, design/spec/moon-core/TEMPLE-START.md): first person through the gate and the hall, MONBAN's reception, the fitting room, the exit into the overhead view, the rocket.
 * iPhone portrait (390x844, dsf 3) FIRST, then 360 / 430 / 820. Software GL (swiftshader) is slow: the frame rates here are NOT device numbers, only the draw / triangle counts are.
 *   E2E_BASE=http://localhost:3881 PW_CHROMIUM=/path/to/chrome pnpm exec playwright test e2e/templestart.spec.ts --workers=1
 * Pictures and the video go to e2e/.results/templestart/ (the files that are kept in the repo are copied from there by hand: design/concepts/earth-temple/hq/start-flow/).
 */
const OUT = process.env.TS_OUT ?? 'e2e/.results/templestart';
mkdirSync(OUT, { recursive: true });
const exe = process.env.PW_CHROMIUM;
test.use({ launchOptions: { ...(exe ? { executablePath: exe } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] } });
test.describe.configure({ mode: 'serial' });
test.setTimeout(360_000);

const URL = '/lab/templestart?fresh=1&persist=0';
const errors = new WeakMap<Page, string[]>();
const watch = (page: Page) => {
  const list: string[] = []; errors.set(page, list);
  page.on('pageerror', (e) => list.push(`pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) list.push(m.text().slice(0, 200)); });
};
const ready = (page: Page, area: 'gate' | 'hall') => page.waitForFunction((a) => document.querySelector('[data-templestart]')?.getAttribute('data-ready') === '1' && (window as unknown as { __tstart?: { world: () => { area: string } | null } }).__tstart?.world()?.area === a, area, { timeout: 150_000 });
const ts = <T,>(page: Page, f: string) => page.evaluate((src) => new Function('t', `return ${src}`)((window as unknown as { __tstart: unknown }).__tstart) as T, f);
const stats = (page: Page) => ts<{ draws: number; tris: number; textures: number }>(page, 't.stats()');
const shot = (page: Page, name: string) => page.screenshot({ path: `${OUT}/${name}.png` });
const tele = (page: Page, x: number, z: number, yaw = 0) => page.evaluate(([a, b, c]) => (window as unknown as { __tstart: { teleportRig: (x: number, z: number, y: number) => void } }).__tstart.teleportRig(a, b, c), [x, z, yaw]);
const waitFor = (page: Page, f: string, to = 120_000) => page.waitForFunction((src) => { const t = (window as unknown as { __tstart?: unknown }).__tstart; return !!t && !!new Function('t', `return ${src}`)(t); }, f, { timeout: to });
const BUDGET = { draws: 45, gateTris: 80_000, tris: 80_000 }; // owner 2026-12-28: <= 80k triangles everywhere, <= 45 draws

/** every visible button / select / input is at least 44 px in both directions, and nothing scrolls sideways */
async function layoutOk(page: Page, label: string) {
  const bad = await page.evaluate(() => {
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll('button, select, input'))) {
      const r = (el as HTMLElement).getBoundingClientRect(); const cs = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || cs.display === 'none') continue;
      if ((el as HTMLButtonElement).disabled && (el as HTMLElement).dataset.tab) continue; // the greyed 「あとで」 tabs are not actions
      if (Math.min(r.width, r.height) < 44 - 0.5) out.push(`${el.tagName} ${(el.textContent || '').slice(0, 8)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    if (document.documentElement.scrollWidth > window.innerWidth + 1) out.push(`overflow-x ${document.documentElement.scrollWidth}>${window.innerWidth}`);
    return out;
  });
  expect(bad, `tap sizes / overflow at ${label}`).toEqual([]);
}

test.describe('iPhone portrait 390x844 @3x: the whole flow, with the video', () => {
  test('gate -> reception -> hall -> fitting room -> overhead -> rocket -> launch', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, locale: 'ja-JP', baseURL: process.env.E2E_BASE ?? 'http://localhost:3311', recordVideo: { dir: `${OUT}/video`, size: { width: 390, height: 844 } } });
    const page = await ctx.newPage();
    watch(page);
    await page.goto(URL);
    await ready(page, 'gate'); await page.waitForTimeout(2000);
    const gate = await stats(page); await shot(page, 'p390-01-gate-fp'); await layoutOk(page, 'gate');
    expect(gate.draws).toBeLessThanOrEqual(BUDGET.draws); expect(gate.tris).toBeLessThanOrEqual(BUDGET.gateTris);
    await tele(page, 0, 5.2); await page.waitForTimeout(1200); await shot(page, 'p390-02-gate-near-monban');
    await tele(page, 0, 3.0);
    await page.waitForSelector('[data-monban-dialog]'); await page.waitForTimeout(600); await shot(page, 'p390-03-reception-greet'); await layoutOk(page, 'reception greet');
    await page.click('[data-monban-next]'); await page.fill('[data-monban-name]', 'ゆめ'); await shot(page, 'p390-04-reception-name'); await layoutOk(page, 'reception name');
    await page.click('[data-monban-next]'); await page.selectOption('[data-monban-year]', { index: 5 }); await page.selectOption('[data-monban-month]', '4'); await shot(page, 'p390-05-reception-birth'); await layoutOk(page, 'reception birth');
    await page.click('[data-monban-save]'); await page.waitForSelector('[data-monban-close]'); await shot(page, 'p390-06-reception-done');
    await page.click('[data-monban-close]'); await page.waitForTimeout(2500); await shot(page, 'p390-06b-path-monban-aside');
    expect(await ts(page, 't.state().step')).toBe('path'); expect(await ts(page, 't.state().name')).toBe('ゆめ');
    await tele(page, 0, -19); await page.waitForTimeout(1500); await shot(page, 'p390-07-path-to-door');
    await tele(page, 0, -24.6); await page.keyboard.down('w');
    await waitFor(page, "t.state().step === 'hall'"); await page.keyboard.up('w');
    await ready(page, 'hall'); await page.waitForTimeout(2000);
    const hall = await stats(page); await shot(page, 'p390-08-hall-fp'); await layoutOk(page, 'hall fp');
    expect(hall.draws).toBeLessThanOrEqual(BUDGET.draws); expect(hall.tris).toBeLessThanOrEqual(BUDGET.tris);
    await tele(page, 0.9, 3.4, -Math.PI / 2); await page.waitForTimeout(1200); await shot(page, 'p390-09-hall-booth');
    await tele(page, -3.3, 3.4, -Math.PI / 2);
    await waitFor(page, "t.mode() === 'room'"); await page.waitForSelector('[data-fitting-ui]'); await page.waitForTimeout(2500);
    const room = await stats(page); await shot(page, 'p390-10-fitting-room'); await layoutOk(page, 'fitting room');
    expect(room.draws).toBeLessThanOrEqual(BUDGET.draws); expect(room.tris).toBeLessThanOrEqual(BUDGET.tris);
    await page.click('[data-chip="wolf"]'); await page.waitForTimeout(2000); await shot(page, 'p390-11-fitting-wolf');
    await page.click('[data-tab="colour"]'); await page.click('[data-chip="mint"]'); await page.waitForTimeout(1200); await shot(page, 'p390-12-fitting-colour');
    // first visit: ONLY どうぶつ and いろ (the look is ふつう until the revisit)
    await expect(page.locator('[data-tab]')).toHaveCount(2); await expect(page.locator('[data-tab="look"]')).toHaveCount(0); await shot(page, 'p390-13-fitting-two-tabs');
    expect(await ts(page, 'JSON.stringify(t.state().draft)')).toBe('{"animal":"wolf","colour":"mint","look":"normal"}');
    expect(await ts(page, 't.state().avatar')).toBeNull(); // nothing is saved before 「きる」
    await page.click('[data-fitting-save]');
    await waitFor(page, "t.mode() === 'blend'"); await page.waitForTimeout(600); await shot(page, 'p390-14-exit-blend-1'); await page.waitForTimeout(900); await shot(page, 'p390-15-exit-blend-2');
    await waitFor(page, "t.mode() === 'overhead' && t.state().step === 'rocket'", 60_000); await page.waitForTimeout(1500);
    const over = await stats(page); await shot(page, 'p390-16-overhead'); await layoutOk(page, 'overhead');
    expect(over.draws).toBeLessThanOrEqual(BUDGET.draws); expect(over.tris).toBeLessThanOrEqual(BUDGET.tris);
    expect(await ts(page, "JSON.stringify(t.state().avatar)")).toBe('{"animal":"wolf","colour":"mint","look":"normal"}');
    await page.click('[data-start-skip]'); await page.waitForSelector('[data-temple-launch]', { timeout: 30_000 }); await shot(page, 'p390-17-near-rocket'); await layoutOk(page, 'near rocket');
    await page.click('[data-temple-launch]'); await page.waitForTimeout(3500); await shot(page, 'p390-18-launch');
    await page.waitForSelector('[data-start-done]', { timeout: 120_000 }); await page.waitForTimeout(2500); await shot(page, 'p390-19-done');
    fs_write(OUT, 'p390-stats.json', { gate, hall, room, overhead: over });
    expect(errors.get(page)).toEqual([]);
    await ctx.close(); await page.video()?.saveAs(`${OUT}/p390-full-flow.webm`);
  });
});

for (const [w, h, dsf] of [[360, 780, 2], [430, 932, 3], [820, 1180, 2]] as const) {
  test.describe(`${w}x${h}`, () => {
    test.use({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, hasTouch: true, isMobile: true, locale: 'ja-JP' });
    test(`each segment, no overflow, 44 px taps, no console errors`, async ({ page }) => {
      watch(page);
      await page.goto(`${URL}&step=gate`); await ready(page, 'gate'); await page.waitForTimeout(1500);
      await shot(page, `p${w}-1-gate`); await layoutOk(page, `${w} gate`);
      await tele(page, 0, 3.0); await page.waitForSelector('[data-monban-dialog]'); await page.waitForTimeout(500); await shot(page, `p${w}-2-reception`); await layoutOk(page, `${w} reception`);
      await page.goto(`${URL}&step=hall`); await ready(page, 'hall'); await page.waitForTimeout(1500);
      await tele(page, 0.9, 3.4, -Math.PI / 2); await page.waitForTimeout(800); await shot(page, `p${w}-3-hall-booth`); await layoutOk(page, `${w} hall`);
      await page.goto(`${URL}&step=fitting`); await ready(page, 'hall'); await page.waitForSelector('[data-fitting-ui]', { timeout: 120_000 }); await page.waitForTimeout(2500);
      await shot(page, `p${w}-4-fitting`); await layoutOk(page, `${w} fitting`);
      await page.goto(`${URL}&step=rocket`); await ready(page, 'hall'); await page.waitForTimeout(3000); await shot(page, `p${w}-5-overhead`); await layoutOk(page, `${w} overhead`);
      expect(errors.get(page)).toEqual([]);
    });
  });
}

test.describe('controls, persistence, errors, fallback (390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP' });
  test('touch: the left thumb stick walks, a right drag turns the view within its limit, a tap walks to the ground point', async ({ page }) => {
    watch(page);
    await page.goto(`${URL}&step=hall`); await ready(page, 'hall'); await page.waitForTimeout(1500);
    const cdp = await page.context().newCDPSession(page);
    const z0 = await ts<number>(page, 't.rig().z');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 80, y: 700, id: 1 }] });
    for (let i = 1; i <= 6; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 80, y: 700 - i * 9, id: 1 }] }); await page.waitForTimeout(100); }
    await page.waitForTimeout(1000);
    expect(await ts<number>(page, 't.rig().z')).toBeLessThan(z0 - 0.8);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const y0 = await ts<number>(page, 't.rig().yawT');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 300, y: 400, id: 2 }] });
    for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 300 + i * 30, y: 400, id: 2 }] }); await page.waitForTimeout(40); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(400);
    const y1 = await ts<number>(page, 't.rig().yawT'); expect(y1).toBeGreaterThan(y0 + 0.3); expect(y1).toBeLessThanOrEqual(2.1 + 1e-6); // the hall's view limit
    const before = await ts<{ x: number; z: number }>(page, '({ x: t.rig().x, z: t.rig().z })');
    await tele(page, before.x, before.z, 0); await page.waitForTimeout(300);
    await page.touchscreen.tap(195, 640); await page.waitForTimeout(1800);
    expect(await ts<number>(page, 't.rig().z')).toBeLessThan(before.z - 0.5); // walked toward the tapped ground point (ahead of it)
    expect(errors.get(page)).toEqual([]);
  });
  test('reduced motion: the transitions are cuts and the avatar still reaches the overhead view', async ({ page }) => {
    watch(page);
    await page.goto(`${URL}&step=fitting&reduced=1`); await ready(page, 'hall'); await page.waitForSelector('[data-fitting-ui]', { timeout: 120_000 });
    await page.click('[data-fitting-save]'); await waitFor(page, "t.mode() === 'overhead' && t.state().step === 'rocket'", 30_000);
    expect(errors.get(page)).toEqual([]);
  });
  test('the reception: a failed save shows one calm line, the retry works; the name and the birth month are saved there, the avatar at 「きる」, and a reload resumes', async ({ page }) => {
    watch(page);
    await page.goto(`/lab/templestart?fresh=1&step=gate&fail=reception`); await ready(page, 'gate');
    await tele(page, 0, 3.0); await page.waitForSelector('[data-monban-dialog]');
    await page.click('[data-monban-next]'); await page.fill('[data-monban-name]', 'そら'); await page.click('[data-monban-next]');
    await page.selectOption('[data-monban-year]', { index: 6 }); await page.selectOption('[data-monban-month]', '9');
    await page.click('[data-monban-save]'); await expect(page.locator('[data-monban-note]')).toContainText('もういちど', { timeout: 10_000 });
    expect(await ts(page, 't.state().received')).toBe(false);
    await page.click('[data-monban-save]'); await page.waitForSelector('[data-monban-close]', { timeout: 10_000 });
    expect(await ts(page, 't.state().received')).toBe(true);
    await page.goto('/lab/templestart'); await ready(page, 'gate'); // no ?fresh: the stored progress is used
    expect(await ts(page, 't.state().step')).toBe('path'); expect(await ts(page, 't.state().name')).toBe('そら');
    expect(await page.evaluate(() => localStorage.getItem('obolo.templestart.v1'))).not.toMatch(/birth|2016|2017/);
    await page.evaluate(() => localStorage.removeItem('obolo.templestart.v1'));
    expect(errors.get(page)).toEqual([]);
  });
  test('the fitting room save can fail once and be retried; leaving the room by revisit does not lose the saved avatar', async ({ page }) => {
    watch(page);
    await page.goto(`/lab/templestart?fresh=1&step=fitting&fail=avatar`); await ready(page, 'hall'); await page.waitForSelector('[data-fitting-ui]', { timeout: 120_000 });
    await page.click('[data-chip="rabbit"]'); await page.click('[data-fitting-save]');
    await expect(page.locator('[data-fitting-note]')).toContainText('もういちど', { timeout: 10_000 });
    expect(await ts(page, 't.state().dressed')).toBe(false);
    await page.click('[data-fitting-save]'); await waitFor(page, "t.state().dressed === true"); await waitFor(page, "t.mode() === 'overhead' && t.state().step === 'rocket'", 60_000);
    await page.goto('/lab/templestart'); await ready(page, 'hall'); await page.waitForTimeout(2500);
    expect(await ts(page, 't.state().step')).toBe('rocket'); expect(await ts(page, 't.state().avatar.animal')).toBe('rabbit');
    await page.click('[data-revisit]'); await waitFor(page, "t.mode() === 'room'"); await page.waitForSelector('[data-fitting-leave]');
    expect(await ts(page, 't.state().draft.animal')).toBe('rabbit');
    // a revisit shows かお and the greyed かざり / スタイル 「あとで」
    await expect(page.locator('[data-tab]')).toHaveCount(5); await expect(page.locator('[data-tab="kazari"]')).toBeDisabled(); await expect(page.locator('[data-tab="style"]')).toBeDisabled();
    await page.click('[data-chip="dog"]'); await page.click('[data-fitting-leave]'); await waitFor(page, "t.mode() === 'overhead' || t.mode() === 'blend'");
    expect(await ts(page, 't.state().avatar.animal')).toBe('rabbit');
    // the look is changed on a revisit and saved with 「きる」
    await waitFor(page, "t.mode() === 'overhead' && t.state().step === 'rocket'", 60_000);
    await page.click('[data-revisit]'); await waitFor(page, "t.mode() === 'room'"); await page.waitForSelector('[data-fitting-ui]');
    await page.click('[data-tab="look"]'); await page.click('[data-chip="bold"]'); await shot(page, 'p390-revisit-look-bold');
    await page.click('[data-fitting-save]'); await waitFor(page, "t.state().avatar.look === 'bold'", 30_000);
    await page.evaluate(() => localStorage.removeItem('obolo.templestart.v1'));
    expect(errors.get(page)).toEqual([]);
  });
  test('「2Dで すすむ」 is at the start corner (gate): it switches to the simple 2D flow, animal and colour only', async ({ page }) => {
    watch(page);
    await page.goto(`${URL}&step=gate`); await ready(page, 'gate'); await page.waitForTimeout(1200);
    await expect(page.locator('[data-start-2d]')).toBeVisible(); await expect(page.locator('[data-start-2d]')).toHaveText('2Dで すすむ');
    await page.click('[data-start-2d]');
    await expect(page.locator('[data-start-fallback] [data-profile-flow]')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('[data-looks]')).toHaveCount(0);
    expect(errors.get(page)).toEqual([]);
  });
  test('no WebGL / ?flow=2d: the existing simple 2D profile flow is used', async ({ page }) => {
    watch(page);
    await page.goto(`${URL}&flow=2d`);
    await expect(page.locator('[data-start-fallback]')).toBeVisible({ timeout: 30_000 });
    await shot(page, 'fallback-2d');
    expect(errors.get(page)).toEqual([]);
  });
});

import { writeFileSync } from 'node:fs';
function fs_write(dir: string, name: string, v: unknown) { writeFileSync(`${dir}/${name}`, JSON.stringify(v, null, 1)); }
