import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * The Moon ARRIVAL (/lab/moonarrive, design/spec/moon-core/MOON-ARRIVAL.md): the rocket from the Earth Temple lands on the Moon plaza's pad, the back door opens, the animal walks out, the door closes, the
 * plaza's controls come. The world is put in MANUAL time (window.__moonManual before load; world.step(dt) = one frame of exactly dt), so the timings are the designed ones whatever the software-GL speed.
 *   E2E_BASE=http://localhost:3917 PW_CHROMIUM=/opt/google/chrome/chrome pnpm exec playwright test e2e/moonarrive.spec.ts --workers=1
 * iPhone portrait 390x844 first, then 360 / 430 / iPad 820. Draw / triangle counts are device-independent; frame rates are NOT.
 */
const OUT = process.env.MA_OUT ?? 'e2e/.results/moonarrive';
const PATH = process.env.MA_PATH ?? '/lab/moonarrive'; // the harness (scripts/e2e/moon-hero3d-serve.mjs) serves the same world at '/'
mkdirSync(OUT, { recursive: true });
const exe = process.env.PW_CHROMIUM;
test.use({ launchOptions: { ...(exe ? { executablePath: exe } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] } });
test.describe.configure({ mode: 'serial' });
test.setTimeout(300_000);

const BUDGET = { draws: 45, tris: 80_000 }; // owner 2026-12-28: <= 45 draws, <= 80k triangles everywhere (measured peak 24 / 39k, the animal included)
type World = { step: (dt: number) => void; arrival: () => { on: boolean; play: { phase: string; t: number } | null; fig: { shown: boolean; clip: string; x: number; z: number; y: number; scale: number; draws: number } | null; ok: boolean }; stats: () => { draws: number; tris: number }; rocket: { door: { openness: () => number }; at: () => { x: number; z: number; yaw: number }; busy: () => boolean }; state: () => { player: { x: number; z: number } } };
const W = (page: Page, f: string) => page.evaluate((src) => new Function('w', `return ${src}`)((window as unknown as { __moon3d: { world: World } }).__moon3d.world), f);
const step = (page: Page, n: number, dt = 1 / 24) => page.evaluate(([k, d]) => { for (let i = 0; i < k; i++) (window as unknown as { __moon3d: { world: World } }).__moon3d.world.step(d); }, [n, dt]);

async function open(page: Page, q: string, path = PATH) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|GL Driver|script tag while rendering|Loading chunk/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.addInitScript(() => { (window as unknown as { __moonManual: boolean }).__moonManual = true; });
  await page.goto(`${path}?${q}`, { timeout: 240_000 });
  await page.waitForFunction(() => { const w = (window as unknown as { __moon3d?: { world?: { rocket: unknown } } }).__moon3d?.world; return !!w?.rocket; }, null, { timeout: 240_000 });
  await page.waitForTimeout(3500); // the page's own veil fades by itself
  return errors;
}

/** steps until the machine reports `phase` (or it is gone: 'null'); returns the sim time */
async function until(page: Page, phase: string, limit = 30, dt = 1 / 24) {
  let t = 0;
  while (t < limit) {
    const a = await W(page, 'w.arrival()') as ReturnType<World['arrival']>;
    const ph = a.play?.phase ?? 'null';
    if (ph === phase) return t;
    await step(page, 1, dt); t += dt;
  }
  throw new Error('never reached ' + phase);
}

test('iPhone 390x844: the whole arrival, in order, within budget, then the controls work', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP' });
  const page = await ctx.newPage();
  const errors = await open(page, 'animal=wolf&colour=mint&look=soft');
  await step(page, 2); // the first frames of the descent hide the plaza hero (it stands behind the page's veil until then)
  const a0 = await W(page, 'w.arrival()') as ReturnType<World['arrival']>;
  expect(a0.on).toBe(true); expect(a0.ok).toBe(true); // ok = the hero is the unified animal
  expect(a0.play?.phase).toBe('descend');
  expect(a0.fig?.shown).toBe(false); // the animal is not drawn while the rocket is still in the sky
  expect(await W(page, 'w.rocket.busy()')).toBe(true); // the plaza's controls are locked
  const peak = { draws: 0, tris: 0 };
  const sample = async () => { const s = await W(page, 'w.stats()') as { draws: number; tris: number }; peak.draws = Math.max(peak.draws, s.draws); peak.tris = Math.max(peak.tris, s.tris); };
  // the descent: the rocket comes down, the door is shut and the animal is hidden until the door starts to open
  // the descent is 5.2 designed seconds, played 1.25x faster (lib/moon3d/rocketSpeed.ts, owner 2026-12-29) = 4.16 s: stop just before the door starts (4.0 s = 5.0 / 1.25, as it was 5.0 s of 5.2 before)
  for (let i = 0; i < 24 * 4; i++) { await step(page, 1); if (i % 12 === 0) await sample(); }
  expect((await W(page, 'w.arrival()') as ReturnType<World['arrival']>).fig?.shown).toBe(false);
  expect(await W(page, 'w.rocket.door.openness()')).toBeLessThan(0.01);
  await until(page, 'out');
  // out: the door opens before the animal leaves the hull, the animal walks (a walk clip), the door shuts behind it
  let maxOpen = 0, walked = false, shownAtOut = false;
  for (let i = 0; i < 24 * 12; i++) {
    await step(page, 1);
    const a = await W(page, 'w.arrival()') as ReturnType<World['arrival']>;
    if (a.play?.phase === 'out') { shownAtOut ||= !!a.fig?.shown; maxOpen = Math.max(maxOpen, await W(page, 'w.rocket.door.openness()') as number); if (a.fig?.clip === 'walk') walked = true; }
    if (i % 8 === 0) await sample();
    if (!a.play || a.play.phase === 'give') break;
  }
  expect(shownAtOut).toBe(true); expect(maxOpen).toBeGreaterThan(0.95); expect(walked).toBe(true);
  await until(page, 'null');
  expect(await W(page, 'w.rocket.door.openness()')).toBeLessThan(0.02);
  expect(await W(page, 'w.rocket.busy()')).toBe(false);
  // the hand-off: NO swap (Moon hero lane, 2026-12-29): the animal that walked out of the door IS the controlled hero and still stands there, drawn by the same unified loader
  const ho = (await W(page, 'w.arrival()') as ReturnType<World['arrival']>).fig as unknown as { shown: boolean; kind: string; tris: number } | null;
  expect(ho?.shown).toBe(true); expect(ho?.kind).toBe('animal'); expect(ho?.tris).toBeGreaterThan(5000);
  expect(peak.draws).toBeLessThanOrEqual(BUDGET.draws); expect(peak.tris).toBeLessThanOrEqual(BUDGET.tris);
  // the controls: a drag moves the hero
  const p0 = await W(page, 'w.state().player') as { x: number; z: number };
  await page.mouse.move(250, 600); await page.mouse.down(); await page.mouse.move(330, 560, { steps: 4 });
  await step(page, 24);
  await page.mouse.up();
  const p1 = await W(page, 'w.state().player') as { x: number; z: number };
  expect(Math.hypot(p1.x - p0.x, p1.z - p0.z)).toBeGreaterThan(0.5);
  await page.screenshot({ path: `${OUT}/p390-handoff.png` });
  console.log('peak', JSON.stringify(peak));
  expect(errors).toEqual([]);
  await ctx.close();
});

test('reduced motion: no descent, the door and the walk are the same', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP', reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = await open(page, 'animal=cat&colour=sky');
  const seen: string[] = [];
  for (let i = 0; i < 24 * 20; i++) {
    await step(page, 1); const a = await W(page, 'w.arrival()') as ReturnType<World['arrival']>; const ph = a.play?.phase ?? 'null';
    if (seen[seen.length - 1] !== ph) seen.push(ph);
    if (ph === 'null') break;
  }
  expect(seen).toEqual(['out', 'give', 'null']);
  expect(errors).toEqual([]);
  await ctx.close();
});

test('the Earth Temple hand-off flag starts it on the real plaza (no animal without a core profile: the hero walks out)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP' });
  const page = await ctx.newPage();
  await page.addInitScript(() => { sessionStorage.setItem('moon.arrival', JSON.stringify({ from: 'earth', at: Date.now() })); });
  const errors = await open(page, '', '/lab/moon3d');
  const a = await W(page, 'w.arrival()') as ReturnType<World['arrival']>;
  expect(a.on).toBe(true); expect(a.ok).toBe(false);
  await until(page, 'null', 40);
  expect(await page.evaluate(() => sessionStorage.getItem('moon.arrival'))).toBeNull(); // read once
  expect(errors).toEqual([]);
  await ctx.close();
});

test('without the flag or ?arrival=1 the plaza opens as always', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP' });
  const page = await ctx.newPage();
  await open(page, '', '/lab/moon3d');
  const a = await W(page, 'w.arrival()') as ReturnType<World['arrival']>;
  expect(a.on).toBe(false); expect(a.play).toBeNull();
  expect(await W(page, 'w.rocket.busy()')).toBe(false);
  await ctx.close();
});

for (const [name, w, h] of [['360x780', 360, 780], ['430x932', 430, 932], ['ipad820x1180', 820, 1180]] as const) {
  test(`${name}: the arrival runs and the door view shows the animal`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP' });
    const page = await ctx.newPage();
    const errors = await open(page, 'animal=rabbit&colour=sakura');
    await until(page, 'out');
    await step(page, 24 * 1.3);
    const a = await W(page, 'w.arrival()') as ReturnType<World['arrival']>;
    expect(a.fig?.shown).toBe(true);
    await page.screenshot({ path: `${OUT}/${name}-door.png` });
    await until(page, 'null', 30);
    expect(errors).toEqual([]);
    await ctx.close();
  });
}
