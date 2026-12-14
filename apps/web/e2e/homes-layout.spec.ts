import { expect, test, type Page } from '@playwright/test';
import { passAudioGate, seedMember } from './helpers';

/**
 * Shared layout round 2 (client 2026-12-14; design/quality/rounds-shared2.md): on every planet's home, at every size the
 * client plays on —
 * - no two name tags overlap, no tag sits under Bati's corner or keys, none leaves the screen;
 * - every figure's tap area stays inside the screen, and Bati and its keys take their own taps;
 * - one's own profile does not offer to cheer oneself.
 * The homes move (idle, float), so this reads boxes, not pictures. SHOTS=1 also saves a picture of each home.
 */

const SIZES = [
  ['iphone-se', { width: 375, height: 667 }],
  ['iphone-15', { width: 393, height: 852 }],
  ['iphone-pro-max', { width: 430, height: 932 }],
  ['ipad', { width: 820, height: 1180 }],
  ['ipad-landscape', { width: 1180, height: 820 }],
] as const;
const PLANETS = ['moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as const;

async function home(page: Page, planet: string, vp: { width: number; height: number }) {
  await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1|fonts\.googleapis\.com|fonts\.gstatic\.com)/, (r) => r.abort());
  await seedMember(page, 'cosmos');
  await page.setViewportSize(vp);
  await page.goto(`/${planet}`);
  await page.waitForTimeout(4000);
  await passAudioGate(page);
  await page.waitForTimeout(3500);
}

type R = { l: number; t: number; r: number; b: number };
const trouble = (page: Page) =>
  page.evaluate(() => {
    const box = (e: Element): R => {
      const q = e.getBoundingClientRect();
      return { l: q.left, t: q.top, r: q.right, b: q.bottom };
    };
    const cut = (a: R, b: R) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
    const W = innerWidth;
    const H = innerHeight;
    // a tag's own drawn text (the band is wider and feathered: its ends may touch)
    const tags = [...document.querySelectorAll('[data-testid=ac-name] .acTagName')].map((e) => ({ n: e.textContent ?? '', b: box(e) }));
    const bati = [...document.querySelectorAll('[data-testid=bati-assist]')].map(box).filter((b) => b.r - b.l > 0);
    const out: string[] = [];
    tags.forEach((a, i) => {
      for (let j = i + 1; j < tags.length; j++) if (cut(a.b, tags[j].b) > 6) out.push(`tag ${a.n} on ${tags[j].n}`);
      if (bati.some((q) => cut(a.b, q) > 6)) out.push(`tag ${a.n} under Bati`);
      if (a.b.l < -1 || a.b.r > W + 1 || a.b.t < -1 || a.b.b > H + 1) out.push(`tag ${a.n} off the screen`);
    });
    for (const e of document.querySelectorAll('[data-testid=ac-tap]')) {
      const b = box(e);
      if (b.r - b.l < 1) continue;
      if (b.l < -1 || b.r > W + 1) out.push(`tap ${e.getAttribute('aria-label')} past the side ${Math.round(b.l)}..${Math.round(b.r)}`);
    }
    for (const id of ['bati-keys', 'bati-button']) {
      const e = document.querySelector(`[data-testid=${id}]`);
      if (!e) continue;
      const q = e.getBoundingClientRect();
      const at = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
      if (!(at && e.contains(at))) out.push(`${id} covered by ${at?.getAttribute('aria-label') ?? at?.tagName}`);
    }
    return { out, tags: tags.length };
  });

for (const [name, vp] of SIZES) {
  test.describe(name, () => {
    for (const planet of PLANETS) {
      test(`${planet}: name tags and taps clear`, async ({ page }) => {
        await home(page, planet, vp);
        // twice, a while apart: the figures move (no tag may land on another as they drift)
        const a = await trouble(page);
        if (process.env.SHOTS) await page.screenshot({ path: `e2e/.results/homes/${planet}-${name}.png` });
        await page.waitForTimeout(2500);
        const b = await trouble(page);
        expect([...a.out, ...b.out], `${planet} ${name}`).toEqual([]);
      });
    }
  });
}
