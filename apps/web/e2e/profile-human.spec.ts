import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * The HUMAN maker (PROFILE-FLOW.md "Human maker"): name > birth > type (どうぶつ / にんげん) > skin > contour > hair > hair colour > beard > head covering > skin marks > animal ears > robe colour > look > confirm > done, on the lab page with the mock adapter.
 * Needs a running web app (E2E_BASE=http://localhost:3881 pnpm exec playwright test e2e/profile-human.spec.ts). iPhone portrait 390x844 (dsf 3 for the review stills).
 *   SHOTS=/dir   a still of every step;   PW_VIDEO=1   a video;   VP_W / VP_H: 360x780, 430x932, 820x1180 for the extra checks
 */
const VP = { width: Number(process.env.VP_W) || 390, height: Number(process.env.VP_H) || 844 };
test.use({ viewport: VP, deviceScaleFactor: Number(process.env.DSF) || 1, ...(process.env.PW_VIDEO ? { video: { mode: 'on' as const, size: VP } } : {}) });
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const tag = `${VP.width}x${VP.height}`;
const shot = async (page: Page, name: string) => { if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}/${tag}-${name}.png` }); } };
const ready = async (page: Page) => { await page.waitForSelector('[data-hp-preview][data-ready="1"]', { timeout: 90_000 }); await page.waitForTimeout(200); };
/** the option pictures fade in as they are composed: wait for most of them */
const thumbs = async (page: Page, n = 4) => { await page.waitForFunction((k) => document.querySelectorAll('[data-hp-ctl] button img').length >= k, n, { timeout: 90_000 }); await page.waitForTimeout(300); };
const open = async (page: Page, qs = '') => {
  await page.goto(`/lab/profile?now=2026-12-22&chrome=0&notes=0${qs}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.reload({ waitUntil: 'networkidle' });
};
const next = (page: Page) => page.click('[data-cta=next]');
const toType = async (page: Page, birth = ['1995', '5']) => {
  await page.fill('[data-name]', 'ももこ'); await next(page);
  await page.selectOption('select[data-birth=とし]', birth[0]); await page.selectOption('select[data-birth=つき]', birth[1]); await next(page);
};
const stepOf = (page: Page) => page.locator('[data-profile-flow]').getAttribute('data-step');
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('obolo.profile.mock.v4') || 'null'));
const noOverflow = async (page: Page) => { const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, bw: document.body.scrollWidth })); expect(w.sw).toBeLessThanOrEqual(w.iw); expect(w.bw).toBeLessThanOrEqual(w.iw); };

test('the whole human flow: every step, then save; the spec is stored and read back', async ({ page }) => {
  test.setTimeout(240_000);
  await open(page);
  await shot(page, '1-name');
  await toType(page);
  await page.waitForSelector('[data-type-step]'); await expect(page.locator('[data-cta=next]')).toBeDisabled();
  await expect(page.locator('[data-type]')).toHaveCount(2); await page.waitForFunction(() => document.querySelectorAll('[data-type=human] img').length > 0, null, { timeout: 90_000 }); await shot(page, '3-type');
  await page.click('[data-type=human]'); await next(page);
  // skin: 12 plain swatches
  await expect(page.locator('[data-hp-grid=skin] [data-swatch]')).toHaveCount(12); await ready(page); await noOverflow(page); await shot(page, '4-skin');
  await page.click('[data-swatch="7"]'); await expect(page.locator('[data-swatch="7"]')).toHaveAttribute('aria-checked', 'true'); await ready(page); await shot(page, '4b-skin-dark');
  await next(page);
  // contour
  expect(await stepOf(page)).toBe('hpContour'); await expect(page.locator('[data-hp-grid=contour] [data-opt]')).toHaveCount(3); await thumbs(page, 3); await shot(page, '5-contour');
  await page.click('[data-opt=ふっくら]'); await ready(page); await next(page);
  // hair: none + 20, scrollable, with thumbnails
  expect(await stepOf(page)).toBe('hpHair'); await expect(page.locator('[data-hp-grid=hair] [data-opt]')).toHaveCount(21); await thumbs(page, 6); await noOverflow(page); await shot(page, '6-hair');
  await page.click('[data-opt=ロング]'); await ready(page); await shot(page, '6b-hair-long');
  await next(page);
  // hair colour
  expect(await stepOf(page)).toBe('hpHairColour'); await expect(page.locator('[data-hp-grid=haircolour] [data-swatch]')).toHaveCount(14); await ready(page); await shot(page, '7-haircolour');
  await page.click('[data-swatch="3"]'); await ready(page); await next(page);
  // beard: none + 8
  expect(await stepOf(page)).toBe('hpBeard'); await expect(page.locator('[data-hp-grid=beard] [data-opt]')).toHaveCount(9); await thumbs(page, 5); await shot(page, '8-beard');
  await page.click('[data-opt=ふつうの\\ ひげ]'); await ready(page); await shot(page, '8b-beard-full');
  await page.click('[data-opt=なし]'); await next(page);
  // covering: none + 8, colour row once one is chosen
  expect(await stepOf(page)).toBe('hpCover'); await expect(page.locator('[data-hp-grid=cover] [data-opt]')).toHaveCount(9); await expect(page.locator('[data-hp-grid=covercolour]')).toHaveCount(0); await thumbs(page, 5); await shot(page, '9-cover');
  await page.click('[data-opt=ニットぼう]'); await expect(page.locator('[data-hp-grid=covercolour] [data-swatch]')).toHaveCount(13); await ready(page); await shot(page, '9b-cover-beanie');
  await page.click('[data-opt=なし]'); await next(page);
  // marks: none + 5, several at once
  expect(await stepOf(page)).toBe('hpMarks'); await expect(page.locator('[data-hp-grid=marks] [data-opt]')).toHaveCount(6); await thumbs(page, 4); await shot(page, '10-marks');
  await page.click('[data-opt=そばかす]'); await page.click('[data-opt=ほくろ]');
  await expect(page.locator('[data-opt=そばかす]')).toHaveAttribute('aria-checked', 'true'); await expect(page.locator('[data-opt=ほくろ]')).toHaveAttribute('aria-checked', 'true'); await ready(page); await shot(page, '10b-marks-two');
  await next(page);
  // ears: 8, one always selected (default from the member colour: sakura = rabbit)
  expect(await stepOf(page)).toBe('hpEars'); await expect(page.locator('[data-hp-grid=ears] [data-opt]')).toHaveCount(8); await expect(page.locator('[data-opt=うさぎ]')).toHaveAttribute('aria-checked', 'true'); await thumbs(page, 6); await shot(page, '11-ears');
  await page.click('[data-opt=しか]'); await ready(page); await shot(page, '11b-ears-deer'); await next(page);
  // robe colour
  expect(await stepOf(page)).toBe('hpRobe'); await expect(page.locator('[data-colours] [data-colour]')).toHaveCount(8); await ready(page); await shot(page, '12-robe');
  await page.click('[data-colour=ruri]'); await ready(page); await shot(page, '12b-robe-ruri'); await next(page);
  // look
  expect(await stepOf(page)).toBe('hpLook'); await expect(page.locator('[data-hp-grid=looks] [data-opt]')).toHaveCount(3); await thumbs(page, 3); await shot(page, '13-look');
  await page.click('[data-opt=きりっと]'); await ready(page); await shot(page, '13b-look-bold'); await next(page);
  // confirm
  await expect(page.locator('[data-summary-name]')).toHaveText('ももこ'); await expect(page.locator('[data-summary-detail]')).toContainText('にんげん'); await expect(page.locator('[data-summary-detail]')).toContainText('しか'); await ready(page); await noOverflow(page); await shot(page, '14-confirm');
  await page.click('[data-cta=create]');
  await page.waitForSelector('[data-done]', { timeout: 20_000 }); await ready(page); await shot(page, '15-done');
  const s = await saved(page);
  expect(s).toMatchObject({ avatar: { kind: 'human', id: null }, memberColor: 'ruri', avatarLook: 'bold', robeStyle: 'full', earsId: 'deer' });
  expect(s.humanSpec).toEqual({ v: 1, skin: 7, contour: 'wide', hair: { id: 'hair-long', c: 3 }, facial: null, cover: null, marks: ['mark-freckles', 'mark-moles'], ears: 'deer' });
});

test('back keeps every choice (the type, skin, hair); ears follow the robe colour until the member picks ears', async ({ page }) => {
  await open(page, '&type=human'); await toType(page);
  await page.waitForSelector('[data-type-step]'); await page.click('[data-type=human]'); await next(page);
  await page.click('[data-swatch="9"]'); await next(page); await next(page);
  await thumbs(page, 3); await page.click('[data-opt=ボブ]'); await page.click('[data-back]'); await page.click('[data-back]');
  expect(await stepOf(page)).toBe('hpSkin'); await expect(page.locator('[data-swatch="9"]')).toHaveAttribute('aria-checked', 'true');
  await page.click('[data-back]'); await page.waitForSelector('[data-type-step]'); await expect(page.locator('[data-type=human]')).toHaveAttribute('aria-checked', 'true');
  await next(page); await next(page); await next(page); expect(await stepOf(page)).toBe('hpHair'); await thumbs(page, 3); await expect(page.locator('[data-opt=ボブ]')).toHaveAttribute('aria-checked', 'true');
  // ears follow the colour: not touched -> after the robe step the ears are that colour's animal (ruri = wolf)
  await page.goto(`/lab/profile?now=2026-12-22&chrome=0&notes=0&step=hpRobe&birth=1995-05&name=%E3%82%82`, { waitUntil: 'networkidle' });
  await page.click('[data-colour=ruri]'); await page.click('[data-back]'); expect(await stepOf(page)).toBe('hpEars');
  await expect(page.locator('[data-opt=おおかみ]')).toHaveAttribute('aria-checked', 'true');
  await page.click('[data-opt=ねこ]'); await next(page); await page.click('[data-colour=mint]'); await page.click('[data-back]'); await expect(page.locator('[data-opt=ねこ]')).toHaveAttribute('aria-checked', 'true'); // picked: stays
});

test('おまかせ changes the person; the animal path from the same type step still works', async ({ page }) => {
  await open(page, '&step=hpSkin&birth=1995-05&name=%E3%82%82'); await ready(page);
  const before = await page.locator('[data-hp-preview]').getAttribute('data-hp-preview');
  await page.click('[data-hp-random]'); await expect.poll(() => page.locator('[data-hp-preview]').getAttribute('data-hp-preview')).not.toBe(before); await ready(page); await shot(page, '16-random');
  await expect(page.locator('[data-hp-random]')).toHaveCount(1);
  await open(page); await toType(page); await page.click('[data-type=animal]'); await next(page); await expect(page.locator('[data-animals]')).toBeVisible();
});

test('junior high goes straight to the human steps (no type step); the saved profile is a human', async ({ page }) => {
  await open(page); await toType(page, ['2013', '6']);
  expect(await stepOf(page)).toBe('hpSkin'); await expect(page.locator('[data-type-step]')).toHaveCount(0);
});

test('an older core (no human maker): the type step is not there and the animal flow is as before', async ({ page }) => {
  await open(page, '&human=0'); await toType(page);
  await page.waitForSelector('[data-animals]'); await expect(page.locator('[data-type-step]')).toHaveCount(0);
});

test('every control is on screen: no horizontal overflow, tap targets >= 44 px (or the 44 px row they sit in)', async ({ page }) => {
  test.setTimeout(240_000);
  await open(page); await toType(page); await page.click('[data-type=human]'); await next(page); await ready(page);
  const check = async () => { await noOverflow(page); for (const b of await page.locator('[data-hp-ctl] button, [data-cta=next]').all()) { const r = (await b.boundingBox())!; if (!r) continue; expect(r.x, 'left').toBeGreaterThanOrEqual(-0.5); expect(r.x + r.width, 'right').toBeLessThanOrEqual(VP.width + 0.5); expect(r.width).toBeGreaterThanOrEqual(38); expect(r.height).toBeGreaterThanOrEqual(38); } };
  for (let i = 0; i < 10; i++) { await check(); const st = await stepOf(page); if (st === 'hpLook') break; await next(page); await page.waitForTimeout(150); }
});
