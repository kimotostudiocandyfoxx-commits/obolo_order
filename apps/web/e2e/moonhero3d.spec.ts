import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * The Moon plaza hero = the unified 3D ANIMAL (design/spec/moon-core/CONSISTENCY-PLAN.md §9, Moon hero lane): `loadAvatarModel(animal, { style })` driven by the rig (idle / walk / run / turn) from the plaza's ground speed;
 * friends that are animals are live (nearest few) or billboards; legacy avatars keep the kit body; a failed load falls back to the kit body. World in MANUAL time (window.__moonManual, world.step(dt)).
 *   E2E_BASE=http://localhost:3917 PW_CHROMIUM=/opt/google/chrome/chrome pnpm exec playwright test e2e/moonhero3d.spec.ts --workers=1
 * MH_PATH: the page ('/lab/moon3d' default; the esbuild harness scripts/e2e/moon-hero3d-serve.mjs serves the same world at '/', MH_PATH=/ ).
 */
const PATH = process.env.MH_PATH ?? '/lab/moon3d';
const OUT = process.env.MH_OUT ?? 'e2e/.results/moonhero3d'; mkdirSync(OUT, { recursive: true });
const exe = process.env.PW_CHROMIUM;
test.use({ launchOptions: { ...(exe ? { executablePath: exe } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] } });
test.describe.configure({ mode: 'serial' });
test.setTimeout(300_000);
const BUDGET = { draws: 45, tris: 80_000 };

type HeroInfo = { shown: boolean; kind: string; wanted: boolean; clip: string; v: number; omega: number; speed: number; figH: number; tris: number; emote: boolean; draws: number; feet: { stance: boolean[] } | null };
type World = { step: (dt: number) => void; heroInfo: () => HeroInfo; animalCrowd: () => { live: number; sprites: number; loaded: number; tris: number } | null; stats: () => { draws: number; tris: number }; emote: (n?: string) => boolean; debugShowAll: (v: boolean) => void; friendsInfo: () => { k: number }[]; heroAnchor: () => { x: number; y: number; vis: boolean } | null };
const W = <T,>(page: Page, f: string) => page.evaluate((src) => new Function('w', `return ${src}`)((window as unknown as { __moon3d: { world: World } }).__moon3d.world), f) as Promise<T>;
const step = (page: Page, n: number, dt = 1 / 24) => page.evaluate(([k, d]) => { for (let i = 0; i < k; i++) (window as unknown as { __moon3d: { world: World } }).__moon3d.world.step(d); }, [n, dt]);

async function open(page: Page, q: string, o: { waitHero?: boolean } = {}) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|GL Driver|script tag while rendering|Loading chunk/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.addInitScript(() => { (window as unknown as { __moonManual: boolean }).__moonManual = true; try { localStorage.setItem('moon3d.browseHint1', '1'); } catch { /* storage */ } });
  await page.goto(`${PATH}?hint=0&rocket=0&${q}`, { timeout: 240_000 });
  await page.waitForFunction(() => !!(window as unknown as { __moon3d?: { world?: unknown } }).__moon3d?.world, null, { timeout: 240_000 });
  if (o.waitHero !== false) await page.waitForFunction(() => { const i = (window as unknown as { __moon3d: { world: World } }).__moon3d.world.heroInfo(); return i.tris > 0 || i.kind !== 'animal'; }, null, { timeout: 120_000 });
  await page.waitForTimeout(1500);
  return errors;
}

test('iPhone 390x844: the hero is the animal; idle -> walk -> run, the legs follow the ground, a wave, within budget', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP' });
  const page = await ctx.newPage();
  const errors = await open(page, 'animal=wolf&colour=mint&look=soft&robe=ombre');
  await step(page, 24);
  let h = await W<HeroInfo>(page, 'w.heroInfo()');
  expect(h.kind).toBe('animal'); expect(h.shown).toBe(true); expect(h.clip).toBe('idle'); expect(h.tris).toBeGreaterThan(5000); expect(h.draws).toBe(1);
  // walk (ArrowLeft: open ground): the clip is walk and the rig's speed (figure heights / s) x the drawn height = the ground speed
  await page.keyboard.down('ArrowLeft'); await step(page, 36);
  h = await W<HeroInfo>(page, 'w.heroInfo()');
  expect(h.clip).toBe('walk'); expect(Math.abs(h.v * h.figH - h.speed) / h.speed).toBeLessThan(0.02);
  const walkSpeed = h.speed;
  await page.keyboard.up('ArrowLeft'); await step(page, 24);
  expect((await W<HeroInfo>(page, 'w.heroInfo()')).clip).toBe('idle'); // it stops walking when it stops
  await page.keyboard.down('Shift'); await page.keyboard.down('ArrowRight'); await step(page, 60);
  h = await W<HeroInfo>(page, 'w.heroInfo()');
  expect(h.clip).toBe('run'); expect(h.speed).toBeGreaterThan(walkSpeed * 1.3); expect(Math.abs(h.v * h.figH - h.speed) / h.speed).toBeLessThan(0.02);
  await page.keyboard.up('ArrowRight'); await page.keyboard.up('Shift'); await step(page, 36);
  // emote: the rig's sleeve-safe wave, once at a time
  expect(await W<boolean>(page, 'w.emote("wave")')).toBe(true); expect(await W<boolean>(page, 'w.emote("wave")')).toBe(false);
  await step(page, 6); expect((await W<HeroInfo>(page, 'w.heroInfo()')).emote).toBe(true);
  await step(page, 48); expect((await W<HeroInfo>(page, 'w.heroInfo()')).emote).toBe(false);
  // the label anchor (rig head bone) is on screen above the figure
  const a = await W<{ x: number; y: number; vis: boolean } | null>(page, 'w.heroAnchor()'); expect(a?.vis).toBe(true);
  const s = await W<{ draws: number; tris: number }>(page, 'w.stats()'); expect(s.draws).toBeLessThanOrEqual(BUDGET.draws); expect(s.tris).toBeLessThanOrEqual(BUDGET.tris);
  await page.screenshot({ path: `${OUT}/p390-hero.png` });
  expect(errors).toEqual([]);
  await ctx.close();
});

test('?hero=moonBody keeps the kit stand-in body (legacy avatars), and an unknown animal falls back to it', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP' });
  const page = await ctx.newPage();
  await open(page, 'hero=moonBody&animal=dog', { waitHero: false }); await step(page, 24);
  expect((await W<HeroInfo>(page, 'w.heroInfo()')).kind).toBe('moonBody');
  await ctx.close();
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP' });
  const page2 = await ctx2.newPage();
  await open(page2, 'animal=dragon', { waitHero: false }); await page2.waitForTimeout(6000); await step(page2, 24);
  const h = await W<HeroInfo>(page2, 'w.heroInfo()'); expect(h.kind).toBe('moonBody'); expect(h.shown).toBe(true); // the plaza is never left without a hero
  await ctx2.close();
});

test('graceful fallback: the animal\'s model fails to load -> the kit stand-in body is the hero', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP' });
  const page = await ctx.newPage();
  // the model is public/animal3d/ or, for the animals already rebuilt, public/animal3d-next/ (lib/avatar/load.ts nextBase): a failed load of either must give the stand-in
  await page.route(/\/animal3d(-next)?\/rabbit\.glb/, (r) => r.abort());
  await open(page, 'animal=rabbit&colour=sky', { waitHero: false });
  await page.waitForFunction(() => (window as unknown as { __moon3d: { world: World } }).__moon3d.world.heroInfo().kind === 'moonBody', null, { timeout: 60_000 });
  await step(page, 48);
  const h = await W<HeroInfo>(page, 'w.heroInfo()'); expect(h.kind).toBe('moonBody'); expect(h.shown).toBe(true);
  await ctx.close();
});

test('friends crowd: animals (every kind, colours / looks / robes) = the nearest 2 live, the rest billboards, inside the budget', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP' });
  const page = await ctx.newPage();
  const errors = await open(page, 'animal=cat&colour=sky&animals=1&friends=8');
  await W(page, 'w.debugShowAll(true)');
  let c = { live: 0, sprites: 0, loaded: 0, tris: 0 };
  let risen = 0;
  for (let i = 0; i < 40; i++) { await step(page, 12); await page.waitForTimeout(1500); c = (await W<typeof c | null>(page, 'w.animalCrowd()')) ?? c; risen = (await W<{ k: number }[]>(page, 'w.friendsInfo()')).filter((f) => f.k > 0.9).length; if (risen >= 4 && c.live + c.sprites >= risen) break; }
  expect(risen).toBeGreaterThanOrEqual(4); // (the harness spawns 8; the lab's mock ring a few)
  expect(c.live).toBeLessThanOrEqual(2); expect(c.live + c.sprites).toBe(risen);
  const s = await W<{ draws: number; tris: number }>(page, 'w.stats()');
  expect(s.draws).toBeLessThanOrEqual(BUDGET.draws); expect(s.tris).toBeLessThanOrEqual(BUDGET.tris);
  console.log('crowd', JSON.stringify({ ...c, ...s }));
  await page.screenshot({ path: `${OUT}/p390-crowd.png` });
  expect(errors).toEqual([]);
  await ctx.close();
});
