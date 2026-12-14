import type { Page } from '@playwright/test';
import { MEDIA_CONSENT_VERSION, chapterSeed } from '@obolo/shared';

/**
 * The visual tests' fixed world (design/spec/README.md §7): one moment in time, one random sequence, the in-browser
 * demo API (NEXT_PUBLIC_API_URL empty) — no server, no secrets, the same picture every run.
 */
export const FIXED_NOW = new Date('2026-12-01T10:00:00+09:00');

/** freeze the clock (Date, timers, requestAnimationFrame) and Math.random before the page's own code runs */
export async function freeze(page: Page) {
  // only this app and its web fonts: the production media server and other sites change by themselves (or are not
  // reachable), so the pictures from them are left out — the same screen every run, wherever it runs
  await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1|fonts\.googleapis\.com|fonts\.gstatic\.com)/, (r) => r.abort());
  await page.clock.install({ time: FIXED_NOW });
  // installed time still flows; paused, it moves only by runFor (the same frames every run)
  await page.clock.pauseAt(new Date(FIXED_NOW.getTime() + 1000));
  await page.addInitScript(() => {
    let s = 42;
    Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    // sound never plays (a voice's lip-sync and timing follow the audio clock, which the frozen clock does not hold)
    const AC = window.AudioContext;
    if (AC)
      window.AudioContext = class extends AC {
        constructor(o?: AudioContextOptions) {
          super(o);
          void super.suspend();
        }
        resume() {
          return Promise.resolve();
        }
      } as typeof AudioContext;
    // videos: never autoplay (the open Chromium has no H.264 anyway) — the poster or the first frame stays
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      void play;
      return Promise.resolve();
    };
  });
}

/** let the page's own timers and animations run this long on the frozen clock, then settle the network and fonts */
export async function settle(page: Page, ms = 4000, after = 1000) {
  await page.clock.runFor(ms);
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => undefined);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.clock.runFor(after);
}

/**
 * Open a page twice: the first visit fetches the web fonts and pictures into the browser's cache, the second is the one
 * compared — so the text is measured with its real font every run (not sometimes with the fallback while it loads).
 */
export async function open(page: Page, url: string, warm = 3000) {
  await page.goto(url);
  await page.clock.runFor(warm);
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => undefined);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  // what the first visit saved (the story's place, a guide seen …) goes; the seed (seedMember) is written again
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.goto(url);
}

export type Seed = 'member' | 'cosmos' | 'resident';

/**
 * A signed-in demo member (lib/api/demo.ts state 'obolo.demo.v2'):
 * member = the first journey done and Obolo Order (journeyDay 12, orderedAt); cosmos = the same + 〔コスモス後〕
 * (sys.cosmos: no story, the newest parts on); resident = done without the Eclipse.
 */
export async function seedMember(page: Page, kind: Seed = 'member') {
  const at = FIXED_NOW.toISOString();
  const id = 'e2e-user-0001';
  const story: Record<string, string> = {
    ...chapterSeed(kind === 'cosmos' ? 'cosmos' : 9).flags,
    'look.confirmed': '/talk/user/stand.webp',
    'eggs.day9': new Date(FIXED_NOW.getTime() + 24 * 3_600_000).toISOString(),
  };
  const user = {
    id,
    email: 'e2e@example.com',
    handle: 'order_e2e001',
    displayName: 'テスト',
    nameReading: 'てすと',
    bio: '',
    country: 'JP',
    locale: 'ja',
    subscriptionStatus: kind === 'resident' ? 'demo' : 'active',
    journeyDay: 12,
    journeyCompletedAt: at,
    neoForm: null,
    avatarUrl: '/talk/user/stand.webp',
    bati: { name: 'ぽん', food: 'ラーメン', imageUrl: '/talk/user/stand.webp' },
    orderedAt: kind === 'resident' ? null : at,
    voices: { self: false, bati: false },
    look: null,
    puniPic: null,
    butterfly: null,
    invitedByName: 'MIKIE⭐︎DRILL',
    invitedByMessage: null,
    birthYear: 2008,
    child: false,
    consent: { version: MEDIA_CONSENT_VERSION, at, guardian: false, media: true },
    mediaOk: true,
    createdAt: at,
    story,
  };
  const state = {
    users: { [id]: user },
    sessions: { 'e2e-token': id },
    wallets: { [id]: { mana: 888, lastActivity: at, entries: [] } },
    buddy: {},
    posts: [],
    quota: {},
    pendingCodes: {},
  };
  await page.addInitScript((s) => {
    try {
      if (!sessionStorage.getItem('e2e.seeded')) {
        localStorage.setItem('obolo.demo.v2', s);
        localStorage.setItem('obolo.token', 'e2e-token');
        // the first-visit tips of the planets' homes seen (they come on timers of their own; the home itself is compared)
        localStorage.setItem('obolo.homeObjects.intro.v1', '1');
        localStorage.setItem('obolo-planet-sky-hint', '1');
        sessionStorage.setItem('e2e.seeded', '1');
      }
    } catch {
      /* private */
    }
  }, JSON.stringify(state));
}

/** the audio unlock screen (「続きから / Sounds ON」) and other first taps: press it if it is there */
export async function passAudioGate(page: Page) {
  // the story's own start (〔信号を受信する〕/〔続きから〕, Sounds ON) — never a screen's own 〔はじめる〕 such as the DJ booth's
  // (story-7-atelier: clicking that one opened the console when the story gate was already gone, so the picture flipped)
  const gate = page
    .getByText(/続きから|はじめる|Sounds/)
    .and(page.locator(':not([data-testid="booth-start"])'))
    .first();
  if (await gate.isVisible().catch(() => false)) {
    await gate.click({ timeout: 2000 }).catch(() => undefined);
    await page.clock.runFor(2500);
  }
}
