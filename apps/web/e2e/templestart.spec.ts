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
    // owner 2026-12-28: the fitting booth is the first landmark after the doors, on the axis, in view from the first second (its arch and sign are inside the screen)
    for (const [x, y, z] of [[0, 2.4, 3.0], [0, 7.4, 3.0]] as const) { const p = await page.evaluate(([a, b, c]) => (window as unknown as { __tstart: { world: () => { screenOf: (x: number, y: number, z: number) => { x: number; y: number; z: number } } } }).__tstart.world().screenOf(a, b, c), [x, y, z]); expect(p.z, 'in front of the camera').toBeLessThan(1); expect(p.x).toBeGreaterThan(60); expect(p.x).toBeLessThan(330); expect(p.y).toBeGreaterThan(40); expect(p.y).toBeLessThan(760); }
    const hall = await stats(page); await shot(page, 'p390-08-hall-fp'); await layoutOk(page, 'hall fp');
    expect(hall.draws).toBeLessThanOrEqual(BUDGET.draws); expect(hall.tris).toBeLessThanOrEqual(BUDGET.tris);
    await tele(page, 0, 7.4, 0); await page.waitForTimeout(1200); await shot(page, 'p390-09-hall-booth');
    await tele(page, 0, 4.25, 0);
    await waitFor(page, "t.mode() === 'room'"); await page.waitForSelector('[data-fitting-ui]'); await page.waitForTimeout(2500);
    const room = await stats(page); await shot(page, 'p390-10-fitting-room'); await layoutOk(page, 'fitting room');
    expect(room.draws).toBeLessThanOrEqual(BUDGET.draws); expect(room.tris).toBeLessThanOrEqual(BUDGET.tris);
    await page.click('[data-chip="wolf"]'); await page.waitForTimeout(2000); await shot(page, 'p390-11-fitting-wolf');
    await page.click('[data-tab="colour"]'); await page.click('[data-chip="mint"]'); await page.waitForTimeout(1200); await shot(page, 'p390-12-fitting-colour');
    // first visit (owner 2026-12-28): どうぶつ / いろ / かお; the look is chosen here too, ふつう is preselected
    await expect(page.locator('[data-tab]')).toHaveCount(4); await expect(page.locator('[data-tab="look"]')).toBeEnabled(); await expect(page.locator('[data-tab="robe"]')).toBeEnabled(); await shot(page, 'p390-13-fitting-four-tabs');
    await page.click('[data-tab="look"]'); await expect(page.locator('[data-chip]')).toHaveCount(3);
    await expect(page.locator('[data-chip="normal"]')).toHaveAttribute('data-on', '1'); await page.waitForTimeout(800); await layoutOk(page, 'fitting look tab');
    await shot(page, 'p390-look-normal');
    await page.click('[data-chip="soft"]'); await page.waitForTimeout(1500); await shot(page, 'p390-look-soft');
    await page.click('[data-chip="bold"]'); await page.waitForTimeout(1500); await shot(page, 'p390-look-bold');
    expect(await ts(page, 'JSON.stringify(t.state().draft)')).toBe('{"animal":"wolf","colour":"mint","look":"bold"}');
    await page.click('[data-chip="soft"]'); await page.waitForTimeout(1200);
    expect(await ts(page, 'JSON.stringify(t.state().draft)')).toBe('{"animal":"wolf","colour":"mint","look":"soft"}');
    // robe pattern tab (owner 2026-12-29): ぜんぶ (classic) is preselected; しろ is picked and saved with the rest
    await page.click('[data-tab="robe"]'); await expect(page.locator('[data-chip]')).toHaveCount(5); await expect(page.locator('[data-chip="classic"]')).toHaveAttribute('data-on', '1'); await layoutOk(page, 'fitting robe tab');
    { const bs = await page.locator('[data-chip-row="robe"] [data-chip]').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right, r.top]; })); const vw = page.viewportSize()!.width; expect(bs.every(([l, r]) => l >= 0 && r <= vw), 'five robe chips in one row inside the screen').toBe(true); expect(new Set(bs.map((b) => Math.round(b[2]))).size).toBe(1); }
    await page.click('[data-chip="deep"]'); await page.waitForTimeout(1200); await shot(page, 'p390-robe-deep');
    await page.click('[data-chip="midnight"]'); await page.waitForTimeout(1200); await shot(page, 'p390-robe-midnight');
    await page.click('[data-chip="ombre"]'); await page.waitForTimeout(1200); await shot(page, 'p390-robe-ombre');
    await page.click('[data-chip="whitish"]'); await page.waitForTimeout(1200); await shot(page, 'p390-robe-whitish');
    expect(await ts(page, 'JSON.stringify(t.state().draft)')).toBe('{"animal":"wolf","colour":"mint","look":"soft","robe":"whitish"}');
    expect(await ts(page, 't.state().avatar')).toBeNull(); // nothing is saved before 「きる」
    await page.click('[data-fitting-save]');
    await waitFor(page, "t.mode() === 'blend'"); await page.waitForTimeout(600); await shot(page, 'p390-14-exit-blend-1'); await page.waitForTimeout(900); await shot(page, 'p390-15-exit-blend-2');
    await waitFor(page, "t.mode() === 'overhead' && t.state().step === 'rocket'", 60_000); await page.waitForTimeout(1500);
    const over = await stats(page); await shot(page, 'p390-16-overhead'); await layoutOk(page, 'overhead');
    expect(over.draws).toBeLessThanOrEqual(BUDGET.draws); expect(over.tris).toBeLessThanOrEqual(BUDGET.tris);
    expect(await ts(page, "JSON.stringify(t.state().avatar)")).toBe('{"animal":"wolf","colour":"mint","look":"soft","robe":"whitish"}');
    await page.click('[data-start-skip]'); await page.waitForSelector('[data-temple-launch]', { timeout: 30_000 }); await shot(page, 'p390-17-near-rocket'); await layoutOk(page, 'near rocket');
    await page.click('[data-temple-launch]'); await page.waitForTimeout(3500); await shot(page, 'p390-18-launch');
    await page.waitForSelector('[data-start-done]', { timeout: 120_000 }); await page.waitForTimeout(2500); await shot(page, 'p390-19-done');
    fs_write(OUT, 'p390-stats.json', { gate, hall, room, overhead: over });
    expect(errors.get(page)).toEqual([]);
    await ctx.close(); await page.video()?.saveAs(`${OUT}/p390-full-flow.webm`);
  });
});

test.describe('iPhone portrait 390x844 @3x: walking by taps only (video)', () => {
  test('tap MONBAN -> reception -> tap forward along the path -> hall -> tap the booth -> fitting room', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, locale: 'ja-JP', baseURL: process.env.E2E_BASE ?? 'http://localhost:3311', recordVideo: { dir: `${OUT}/video-tap`, size: { width: 390, height: 844 } } });
    const page = await ctx.newPage(); watch(page);
    const at = (x: number, y: number, z: number) => page.evaluate(([a, b, c]) => (window as unknown as { __tstart: { world: () => { screenOf: (x: number, y: number, z: number) => { x: number; y: number; z: number } } } }).__tstart.world().screenOf(a, b, c), [x, y, z]);
    await page.goto(URL); await ready(page, 'gate'); await page.waitForTimeout(2000); await shot(page, 'p390-tap-01-gate');
    await expect(page.locator('[data-fp-stick]')).toHaveCount(0);
    await page.touchscreen.tap(195, 560); await page.waitForTimeout(400); await shot(page, 'p390-tap-02-marker'); // the ground ahead: a destination marker
    await page.touchscreen.tap(195, 400); await page.waitForTimeout(2500); await shot(page, 'p390-tap-03-walking');
    // MONBAN: tap the figure (walks up and the reception opens by itself)
    await tele(page, 0, 4.6); const sp = await page.evaluate(() => { const w = (window as unknown as { __tstart: { world: () => { monban?: { group: { position: { x: number; z: number } } }; screenOf: (x: number, y: number, z: number) => { x: number; y: number } } } }).__tstart.world(); return w.screenOf(w.monban?.group.position.x ?? 0, 0.8, w.monban?.group.position.z ?? 0); });
    await page.touchscreen.tap(sp.x, sp.y); await page.waitForSelector('[data-monban-dialog]', { timeout: 60_000 }); await page.waitForTimeout(600); await shot(page, 'p390-tap-04-reception');
    await page.click('[data-monban-next]'); await page.fill('[data-monban-name]', 'ゆめ'); await page.click('[data-monban-next]'); await page.selectOption('[data-monban-year]', { index: 5 }); await page.selectOption('[data-monban-month]', '4'); await page.click('[data-monban-save]'); await page.waitForSelector('[data-monban-close]'); await page.click('[data-monban-close]'); await page.waitForTimeout(2200);
    // the path: tap the far part of the screen again and again (a few steps forward each time) until the door takes over
    for (let i = 0; i < 14 && (await ts<string>(page, 't.state().step')) === 'path'; i++) { await page.touchscreen.tap(195, 330); await page.waitForTimeout(3800); if (i === 1) await shot(page, 'p390-tap-05-path'); }
    await waitFor(page, "t.state().step === 'hall'", 60_000); await ready(page, 'hall'); await page.waitForTimeout(2200); await shot(page, 'p390-tap-06-hall');
    await page.touchscreen.tap(195, 330); await page.waitForTimeout(3000); await shot(page, 'p390-tap-07-hall-walking');
    const b = await at(0, 1.3, 3.8); await page.touchscreen.tap(b.x, b.y); await page.waitForTimeout(1500); await shot(page, 'p390-tap-08-to-booth');
    await waitFor(page, "t.mode() === 'room'", 90_000); await page.waitForSelector('[data-fitting-ui]'); await page.waitForTimeout(2500); await shot(page, 'p390-tap-09-fitting');
    expect(errors.get(page)).toEqual([]);
    await ctx.close(); await page.video()?.saveAs(`${OUT}/p390-tap-walk.webm`);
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
      await tele(page, 0, 7.4, 0); await page.waitForTimeout(800); await shot(page, `p${w}-3-hall-booth`); await layoutOk(page, `${w} hall`);
      await page.goto(`${URL}&step=fitting`); await ready(page, 'hall'); await page.waitForSelector('[data-fitting-ui]', { timeout: 120_000 }); await page.waitForTimeout(2500);
      await shot(page, `p${w}-4-fitting`); await layoutOk(page, `${w} fitting`);
      await page.click('[data-tab="look"]'); await page.waitForTimeout(500); await page.click('[data-chip="bold"]'); await page.waitForTimeout(1200); await shot(page, `p${w}-4b-fitting-look`); await layoutOk(page, `${w} fitting look`);
      await page.goto(`${URL}&step=rocket`); await ready(page, 'hall'); await page.waitForTimeout(3000); await shot(page, `p${w}-5-overhead`); await layoutOk(page, `${w} overhead`);
      expect(errors.get(page)).toEqual([]);
    });
  });
}

test.describe('controls, persistence, errors, fallback (390x844)', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP' });
  test('touch (owner 2026-12-28, like the overhead view): a TAP on the ground walks there with a destination marker, a tap on the far part / the sky walks forward, a drag turns within the limit; no stick and no walk / look buttons', async ({ page }) => {
    watch(page);
    await page.goto(`${URL}&step=hall`); await ready(page, 'hall'); await page.waitForTimeout(1500);
    await expect(page.locator('[data-fp-stick]')).toHaveCount(0); await expect(page.getByText('ひだり あるく')).toHaveCount(0); await expect(page.getByText('みぎ みる')).toHaveCount(0);
    const z0 = await ts<number>(page, 't.rig().z');
    await page.touchscreen.tap(195, 700); await page.waitForTimeout(250);
    await expect(page.locator('[data-fp-marker]')).toHaveCSS('opacity', '1');
    await page.waitForTimeout(1500);
    expect(await ts<number>(page, 't.rig().z')).toBeLessThan(z0 - 0.8); // walked toward the tapped ground point
    await tele(page, 0, 9, 0); await page.waitForTimeout(300);
    await page.touchscreen.tap(195, 120); await page.waitForTimeout(1800); // the sky / far part: forward
    expect(await ts<number>(page, 't.rig().z')).toBeLessThan(8.4);
    // a drag turns the view, limited to the hall's range
    const cdp = await page.context().newCDPSession(page);
    const y0 = await ts<number>(page, 't.rig().yawT');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 120, y: 400, id: 2 }] });
    for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 120 + i * 20, y: 400, id: 2 }] }); await page.waitForTimeout(40); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(400);
    const y1 = await ts<number>(page, 't.rig().yawT'); expect(y1).toBeGreaterThan(y0 + 0.3); expect(y1).toBeLessThanOrEqual(2.1 + 1e-6);
    // the tap on the curtain's tent walks up to it and opens the room
    await tele(page, 0, 7.4, 0); await page.waitForTimeout(500);
    const sp = await page.evaluate(() => (window as unknown as { __tstart: { world: () => { screenOf: (x: number, y: number, z: number) => { x: number; y: number } } } }).__tstart.world().screenOf(0, 1.3, 3.8));
    await page.touchscreen.tap(sp.x, sp.y); await waitFor(page, "t.mode() === 'room'", 60_000);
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
    // a revisit has the same three tabs and the greyed かざり / スタイル 「あとで」
    await expect(page.locator('[data-tab]')).toHaveCount(6); await expect(page.locator('[data-tab="kazari"]')).toBeDisabled(); await expect(page.locator('[data-tab="style"]')).toBeDisabled();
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
  test('no 2D way in: the 「2Dで すすむ」 button is gone from every first-person step', async ({ page }) => {
    watch(page);
    await page.goto(`${URL}&step=gate`); await ready(page, 'gate'); await page.waitForTimeout(1200);
    await expect(page.locator('[data-start-2d]')).toHaveCount(0); await expect(page.getByText('2Dで すすむ')).toHaveCount(0);
    expect(errors.get(page)).toEqual([]);
  });
});

test.describe('a device without WebGL (390x844 @3x): one kind notice, no 2D flow', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, locale: 'ja-JP' });
  test('getContext returns null: the notice shows (with the retry), the 2D flow does not; the failure is counted without personal data', async ({ page }) => {
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, id: string, ...a: unknown[]) { return /webgl/.test(id) ? null : (orig as (...x: unknown[]) => unknown).call(this, id, ...a); } as typeof orig;
      (window as unknown as { __gl: unknown[] }).__gl = []; window.addEventListener('obolo:gl', (e) => (window as unknown as { __gl: unknown[] }).__gl.push((e as CustomEvent).detail));
    });
    await page.goto(`${URL}&step=gate`);
    await expect(page.locator('[data-unsupported3d]')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('[data-unsupported3d]')).toContainText('この たんまつ では うごかないよ'); await expect(page.locator('[data-unsupported3d]')).toContainText('iOS 15');
    await expect(page.locator('[data-unsupported3d-retry]')).toBeVisible();
    await expect(page.locator('[data-start-fallback], [data-profile-flow], [data-start-2d]')).toHaveCount(0);
    await layoutOk(page, 'no webgl notice'); await shot(page, 'p390-notice-no-webgl');
    const ev = await page.evaluate(() => (window as unknown as { __gl: Record<string, string>[] }).__gl);
    expect(ev).toHaveLength(1); expect(Object.keys(ev[0]).sort()).toEqual(['event', 'reason', 'screen', 'ua']); expect(ev[0]).toMatchObject({ event: 'gl_unsupported', reason: 'no_webgl', screen: 'templestart' });
    await page.click('[data-unsupported3d-retry]'); await expect(page.locator('[data-unsupported3d]')).toBeVisible(); // still no WebGL: the notice again, no crash
  });
});

import { writeFileSync } from 'node:fs';
function fs_write(dir: string, name: string, v: unknown) { writeFileSync(`${dir}/${name}`, JSON.stringify(v, null, 1)); }
