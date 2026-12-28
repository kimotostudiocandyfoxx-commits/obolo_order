import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * The DEFAULT profile flow (Phase D, design/spec/moon-core/PROFILE-FLOW.md): name > birth > animal (8) > colour (8) > look (3) > confirm > done, on the lab page with the mock adapter.
 * Needs a running web app (E2E_BASE=http://localhost:3873 pnpm exec playwright test e2e/profile-default.spec.ts). iPhone portrait 390x844 (dsf 3 for the review stills).
 *   SHOTS=/dir   also writes a still of every step;   PW_VIDEO=1   records a video;   VP_W / VP_H: 360x780, 430x932, 820x1180 for the extra checks
 */
const VP = { width: Number(process.env.VP_W) || 390, height: Number(process.env.VP_H) || 844 };
test.use({ viewport: VP, deviceScaleFactor: Number(process.env.DSF) || 1, ...(process.env.PW_VIDEO ? { video: { mode: 'on' as const, size: VP } } : {}) });
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const tag = `${VP.width}x${VP.height}`;
const shot = async (page: Page, name: string) => { if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/${tag}-${name}.png` }); } };
const ready = async (page: Page) => { await page.waitForSelector('[data-dp-preview][data-ready="1"]', { timeout: 60_000 }); await page.waitForTimeout(150); };
const open = async (page: Page, qs = '') => {
  await page.goto(`/lab/profile?now=2026-12-22&chrome=0&notes=0${qs}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.reload({ waitUntil: 'networkidle' });
};
const toAnimal = async (page: Page, birth = ['1995', '5']) => {
  await page.fill('[data-name]', 'ももこ'); await page.click('[data-cta=next]');
  await page.selectOption('select[data-birth=とし]', birth[0]); await page.selectOption('select[data-birth=つき]', birth[1]); await page.click('[data-cta=next]');
  await page.waitForSelector('[data-animals]');
};
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('obolo.profile.mock.v4') || 'null'));

test('the whole flow: animal, colour, look, save; the three values are stored', async ({ page }) => {
  await open(page);
  await shot(page, '1-name');
  await page.fill('[data-name]', 'ももこ'); await page.click('[data-cta=next]');
  await page.selectOption('select[data-birth=とし]', '1995'); await page.selectOption('select[data-birth=つき]', '5');
  await shot(page, '2-birth'); await page.click('[data-cta=next]');
  // step 1: 8 animals, nothing chosen yet shows the first; the next button is on
  await expect(page.locator('[data-animals] [data-animal]')).toHaveCount(8);
  await expect(page.locator('[data-animals] [data-animal="fox"]')).toHaveCount(0); // the fox is the story's character, not selectable
  await ready(page); await shot(page, '3-animal-dog');
  await page.click('[data-animal=cat]'); await expect(page.locator('[data-animal=cat]')).toHaveAttribute('aria-checked', 'true'); await ready(page); await shot(page, '3b-animal-cat');
  // the paid photo profile is a separate, clearly marked option
  await expect(page.locator('[data-cta=photo-path]')).toHaveText('しゃしんで つくる (有料)');
  await page.click('[data-cta=next]');
  // step 2: 8 colours; the animal's own colour (cat = fuji) is on; any colour for any animal
  await expect(page.locator('[data-colours] [data-colour]')).toHaveCount(8);
  await expect(page.locator('[data-colour=fuji]')).toHaveAttribute('aria-checked', 'true');
  await ready(page); await shot(page, '4-colour-own');
  await page.click('[data-colour=ruri]'); await expect(page.locator('[data-dp-preview]')).toHaveAttribute('data-dp-preview', 'cat-ruri-normal'); await ready(page); await shot(page, '4b-colour-ruri');
  await page.click('[data-colour=sakura]'); await ready(page); await shot(page, '4c-colour-sakura');
  await page.click('[data-colour=ruri]'); await ready(page);
  await page.click('[data-cta=next]');
  // step 3: 3 looks
  await expect(page.locator('[data-looks] [data-look]')).toHaveCount(3);
  await expect(page.locator('[data-look=normal]')).toHaveAttribute('aria-checked', 'true');
  await ready(page); await shot(page, '5-look-normal');
  await page.click('[data-look=soft]'); await ready(page); await shot(page, '5b-look-soft');
  await page.click('[data-look=bold]'); await expect(page.locator('[data-dp-preview]')).toHaveAttribute('data-dp-preview', 'cat-ruri-bold'); await ready(page); await shot(page, '5c-look-bold');
  await page.click('[data-cta=next]');
  await expect(page.locator('[data-summary-name]')).toHaveText('ももこ'); await expect(page.locator('[data-summary-detail]')).toContainText('ねこ');
  await ready(page); await shot(page, '6-confirm');
  await page.click('[data-cta=create]');
  await page.waitForSelector('[data-done]', { timeout: 20_000 }); await ready(page); await shot(page, '7-done');
  const s = await saved(page);
  expect(s).toMatchObject({ avatar: { kind: 'animal', id: 'cat' }, memberColor: 'ruri', avatarLook: 'bold', robeStyle: 'full' });
});

test('back keeps the choices; the colour the member chose survives a different animal', async ({ page }) => {
  await open(page); await toAnimal(page);
  await page.click('[data-animal=dog]'); await page.click('[data-cta=next]');
  await page.click('[data-colour=sakura]'); await page.click('[data-cta=next]');
  await page.click('[data-look=soft]');
  await page.click('[data-back]'); await page.click('[data-back]'); // look > colour > animal
  await page.waitForSelector('[data-animals]'); await page.click('[data-animal=wolf]');
  await page.click('[data-cta=next]');
  await expect(page.locator('[data-colour=sakura]')).toHaveAttribute('aria-checked', 'true'); // not reset to the wolf's own colour
  await page.click('[data-cta=next]'); await expect(page.locator('[data-look=soft]')).toHaveAttribute('aria-checked', 'true');
});

test('the paid photo option: adults see it and it opens the older photo steps (consent first); back returns to the animals; under 18 does not see it', async ({ page }) => {
  await open(page); await toAnimal(page);
  await page.click('[data-cta=photo-path]');
  await expect(page.locator('[data-profile-flow]')).toHaveAttribute('data-mode', 'photo');
  await expect(page.locator('[data-profile-flow]')).toHaveAttribute('data-step', 'face');
  await page.click('[data-back]');
  await expect(page.locator('[data-profile-flow]')).toHaveAttribute('data-step', 'dpAnimal'); await expect(page.locator('[data-animals]')).toBeVisible();
  await open(page); await toAnimal(page, ['2010', '6']); // high school: free profile only
  await expect(page.locator('[data-cta=photo-path]')).toHaveCount(0);
});

// owner 2026-12-28: everyone is an animal with free customisation; the age tier never changes the profile creation screens.
// One identical flow for an elementary-age, a junior-high, a high-school and an adult birth date: same steps in the same order, the same 8 animals, 3 looks, no mask / face / type step.
for (const [tier, birth] of [['elementary', ['2016', '6']], ['junior-high', ['2013', '6']], ['high-school', ['2010', '6']], ['adult', ['1995', '5']]] as const) {
  test(`same flow for ${tier} (${birth.join('/')}): name > birth > animal > colour > look > confirm`, async ({ page }) => {
    await open(page);
    await page.fill('[data-name]', 'ももこ'); await shot(page, `tier-${tier}-1-name`); await page.click('[data-cta=next]');
    await page.selectOption('select[data-birth=とし]', birth[0]); await page.selectOption('select[data-birth=つき]', birth[1]); await shot(page, `tier-${tier}-2-birth`); await page.click('[data-cta=next]');
    await expect(page.locator('[data-profile-flow]')).toHaveAttribute('data-mode', 'default');
    await expect(page.locator('[data-profile-flow]')).toHaveAttribute('data-step', 'dpAnimal');
    await expect(page.locator('[data-animals] [data-animal]')).toHaveCount(8);
    await expect(page.locator('[data-type]')).toHaveCount(0);
    await ready(page); await shot(page, `tier-${tier}-3-animal`);
    await page.click('[data-animal=cat]'); await page.click('[data-cta=next]');
    await expect(page.locator('[data-profile-flow]')).toHaveAttribute('data-step', 'dpColour'); await ready(page); await shot(page, `tier-${tier}-4-colour`);
    await page.click('[data-cta=next]');
    await expect(page.locator('[data-profile-flow]')).toHaveAttribute('data-step', 'dpLook'); await expect(page.locator('[data-looks] [data-look]')).toHaveCount(3); await shot(page, `tier-${tier}-5-look`);
    await page.click('[data-cta=next]');
    await expect(page.locator('[data-profile-flow]')).toHaveAttribute('data-step', 'confirm'); await shot(page, `tier-${tier}-6-confirm`);
  });
}

test('no text overflow or clipped buttons on this viewport (every control is on screen and at least 44 px)', async ({ page }) => {
  await open(page); await toAnimal(page); await ready(page);
  for (const sel of ['[data-animals] [data-animal]', '[data-cta=next]']) {
    for (const b of await page.locator(sel).all()) { const r = (await b.boundingBox())!; expect(r.width).toBeGreaterThanOrEqual(44); expect(r.height).toBeGreaterThanOrEqual(44); expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.width).toBeLessThanOrEqual(VP.width + 0.5); expect(r.y + r.height).toBeLessThanOrEqual(VP.height + 0.5); }
  }
  await page.click('[data-cta=next]'); await page.click('[data-cta=next]');
  for (const b of await page.locator('[data-looks] [data-look]').all()) { const r = (await b.boundingBox())!; expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.width).toBeLessThanOrEqual(VP.width + 0.5); }
});
