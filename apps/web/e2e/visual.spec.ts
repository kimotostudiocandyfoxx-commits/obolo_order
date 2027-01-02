import { expect, test, type Page } from '@playwright/test';
import { freeze, open, passAudioGate, seedMember, settle, type Seed } from './helpers';

/**
 * The approved look of every screen (design/spec/README.md). Each test opens one screen in the fixed world
 * (helpers.ts), lets it run 4–6 seconds of frozen time and compares it with e2e/__screenshots__/<name>.png.
 * A different picture fails the run: either a mistake (fix it) or a wanted change (show the client the
 * before/after page, then update the pictures). Add a screen here when one is added to the app.
 */

const PLAY = '/kakunin-5798f28713/play';

/** the story: each day from its start and from the first step of each main kind (?at=<kind>: stable when lines are added) */
const STORY: Record<string, string[]> = {
  '1': ['', 'invitation', 'name', 'choice'],
  '2': ['', 'ticket', 'letter', 'gacha', 'face', 'egg', 'hatch', 'batiname', 'baticard', 'batitalk', 'dachivoice'],
  '3': ['', 'homestage', 'chatroom', 'warp', 'spellbook', 'bowl', 'cutin', 'countdown'],
  '4': ['', 'arrive', 'homestage', 'atelier', 'obolocard', 'countdown'],
  '5': ['', 'arrive', 'homestage', 'atelier', 'countdown'],
  '6': ['', 'homestage', 'atelier', 'golden', 'countdown'],
  '7': ['', 'arrive', 'homestage', 'atelier', 'countdown'],
  '8': ['', 'fast', 'cast'],
  '11': ['', 'manatable', 'order'],
  'fv-pluto': [''],
  'fv-neptune': [''],
  'fv-uranus': [''],
  ...Object.fromEntries(Array.from({ length: 10 }, (_, k) => [`half-S${String(k + 1).padStart(3, '0')}`, ['']])),
};

/**
 * The chat screens: where a long line breaks changes from run to run (design/spec/README.md, bug list: the line is laid
 * out before its font is there). Until that is fixed they are compared with a looser allowance (4 % of the pixels) —
 * a moved button, a new picture or a missing part is still far more than that.
 */
const LOOSE = /atelier|planet-moon/;
/**
 * The living screens: the planets' homes (the brush engine's ink dabs), the homes in the story (the minis' idle motion)
 * and {bati} bobbing, the chat room's kororin (its idle mouth: 2.3 % in run 49221295358) — these land a little differently each run (1–3 % of the pixels), so they get 3.5 %.
 */
const INKY = /^planet-(?!earth)|homestage|spellbook|chatroom/;

/**
 * The planets' name tags (AcNameTag) follow their figure's motion, which runs on the real clock: where they sit in the
 * picture changes from run to run, so they are hidden in the picture (the figures and the home are compared).
 */
const HIDE = '[data-testid="ac-name"]{visibility:hidden !important}';

async function shot(page: Page, name: string, ms = 4000, after = 1000) {
  await settle(page, ms, after);
  await page.addStyleTag({ content: HIDE });
  await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: false, ...(LOOSE.test(name) ? { maxDiffPixelRatio: 0.04 } : INKY.test(name) ? { maxDiffPixelRatio: 0.035 } : {}) });
}

test.describe('story', () => {
  for (const [day, ats] of Object.entries(STORY))
    for (const at of ats) {
      const name = `story-${day}${at ? `-${at}` : ''}`;
      test(name, async ({ page }) => {
        await freeze(page);
        await open(page, `${PLAY}?day=${day}${at ? `&at=${at}` : ''}&look=1`);
        // the frozen clock moves only here. The hatch's four forms burst one by one, each step's timer set by the render of the one before: in ONE 1500 ms jump those timers are only set
        // after the jump has ended, so how many had burst depended on the runner's speed (story-2-hatch showed 3 creatures, then 2 on CI). In slices, with a real pause, each render finishes first.
        // (Only this story: cutting every story into slices moved others, e.g. story-1, story-11.)
        if (at === 'hatch') for (let t = 0; t < 1500; t += 100) { await page.clock.runFor(100); await page.waitForTimeout(25); }
        else await page.clock.runFor(1500);
        await passAudioGate(page);
        await shot(page, name);
      });
    }
  test('story-1-gate', async ({ page }) => {
    await freeze(page);
    await open(page, `${PLAY}?day=1&gate=1`);
    await shot(page, 'story-1-gate', 2500);
  });
});

/** the app outside the story, for a signed-in member (seed) or a visitor (null) */
/**
 * ms: how long the screen runs on the frozen clock before the picture. The planets' homes draw a lot each frame (the
 * brush engine, the flow), and every frozen millisecond is drawn on the test machine's slow software GPU — they get less.
 */
const SCREENS: { name: string; path: string; seed: Seed | null; ms?: number }[] = [
  { name: 'entry', path: '/', seed: null },
  { name: 'invite-demo', path: '/invite/demo', seed: null },
  { name: 'terms', path: '/terms', seed: null },
  { name: 'privacy', path: '/privacy', seed: null },
  { name: 'tokushoho', path: '/tokushoho', seed: null },
  { name: 'home-member', path: '/', seed: 'member' },
  { name: 'home-resident', path: '/', seed: 'resident' },
  { name: 'home-cosmos', path: '/', seed: 'cosmos' },
  ...(['moon', 'saturn', 'jupiter', 'mercury', 'mars', 'venus', 'uranus', 'neptune', 'pluto', 'earth'] as const).map((p) => ({ name: `planet-${p}`, path: `/${p}`, seed: 'cosmos' as Seed, ms: 1200 })),
  { name: 'atelier', path: '/moon/atelier', seed: 'cosmos' },
  { name: 'atelier-bati', path: '/moon/atelier?thread=bati', seed: 'cosmos' },
  { name: 'bluena', path: '/bluena', seed: 'cosmos' },
  { name: 'eclipse-resident', path: '/eclipse', seed: 'resident' },
  { name: 'half', path: '/half', seed: 'member' },
  { name: 'pouch-sales', path: '/pouch/sales', seed: 'cosmos' },
  { name: 'settings', path: '/settings', seed: 'cosmos' },
  { name: 'review-index', path: '/kakunin-5798f28713', seed: null },
];

test.describe('screens', () => {
  for (const s of SCREENS)
    test(s.name, async ({ page }) => {
      await freeze(page);
      if (s.seed) await seedMember(page, s.seed);
      const heavy = (s.ms ?? 4000) < 2000;
      await open(page, s.path, heavy ? 800 : 3000);
      await page.clock.runFor(heavy ? 300 : 1500);
      await passAudioGate(page);
      await shot(page, s.name, s.ms, heavy ? 300 : 1000);
    });
});
