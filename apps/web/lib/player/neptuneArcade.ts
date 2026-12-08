import type { HomeWork } from '@obolo/shared';

/**
 * Client 2026-12-06 (step 3: Neptune as good as Mars): the maker's game center — its numbers, kept here so they are
 * tested. The cabinet's size and place on any phone shape, upright and sideways; a game's cover (its own picture, or a
 * card drawn in code until one is painted); the words over the end card.
 */

/** the cabinet's screen is 3:4; with its marquee and control deck the whole cabinet is this many times its width tall */
export const CABINET_TALL = 1.62;
/** the top bar (← もどる and the name) and its gap */
const BAR = 64;

export type Rect = { x: number; y: number; w: number; h: number };
export type ArcadeLayout = { orient: 'portrait' | 'landscape'; cabinet: Rect; panel: Rect };

/**
 * The cabinet as big as the screen allows, never under the top bar or the games row: upright it is centred with the
 * title, 〔あそぶ〕 and the games row under it; sideways it stands on the left and the panel (title, how to play,
 * 〔あそぶ〕, the games) beside it. `row` is the height the games row needs (0 when the maker has one game).
 */
export function arcadeLayout(w: number, h: number, row: number): ArcadeLayout {
  const portrait = w <= h * 1.1;
  if (portrait) {
    const pill = 70; // the title and 〔あそぶ〕 under the cabinet
    const room = h - BAR - pill - row - 20;
    const cw = Math.max(150, Math.min(w - 40, room / CABINET_TALL, 540));
    const ch = cw * CABINET_TALL;
    const y = BAR + Math.max(4, (room - ch) / 2);
    return { orient: 'portrait', cabinet: { x: (w - cw) / 2, y, w: cw, h: ch }, panel: { x: 16, y: y + ch + 10, w: w - 32, h: Math.max(pill, h - (y + ch + 10) - row) } };
  }
  const room = h - BAR + 30; // sideways the bar is short: the cabinet may start beside it
  const cw = Math.max(120, Math.min((room - 16) / CABINET_TALL, w * 0.42, 540));
  const ch = cw * CABINET_TALL;
  const x = Math.max(20, w * 0.06);
  const y = Math.max(12, (h - ch) / 2 + 10);
  const px = x + cw + Math.max(20, w * 0.04);
  return { orient: 'landscape', cabinet: { x, y, w: cw, h: ch }, panel: { x: px, y: BAR - 10, w: Math.max(160, w - px - 24), h: h - BAR - 6 } };
}

/** a game's cover: its own picture, or a card drawn in code (with the maker's figure when there is one) */
export type Cover = { kind: 'art'; src: string } | { kind: 'card'; figure: string | null };

/**
 * The cover of a game. A cast member without a painted game picture has only their chibi as the work's picture
 * (castGamePicture's fallback): that is not a cover, so it goes on the drawn card instead.
 */
export function coverOf(w: Pick<HomeWork, 'thumbUrl'>): Cover {
  const t = w.thumbUrl ?? null;
  if (!t) return { kind: 'card', figure: null };
  if (/\/planets\/sample\/chibi-[^/]+\.webp$/.test(t)) return { kind: 'card', figure: t };
  return { kind: 'art', src: t };
}

/**
 * Client 2026-12-08 (クオリティの提案4): a game with no painted cover is laid on a painted cover template of its genre (its
 * hidden tag — gameTags in shared planetWorks), the title over it in code. No genre known: one picked from its id.
 */
export const GAME_COVER_GENRES: Record<string, string> = { アクション: 'action', パズル: 'puzzle', レース: 'race', リズム: 'rhythm', シューティング: 'shooting', クイズ: 'quiz' };
const COVER_IDS = Object.values(GAME_COVER_GENRES);
export function coverTemplate(w: { id: string; tags?: { main?: string | null } | null }): string {
  const g = w.tags?.main ? GAME_COVER_GENRES[w.tags.main] : undefined;
  let id = g;
  if (!id) {
    let h = 0;
    for (const ch of w.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    id = COVER_IDS[h % COVER_IDS.length];
  }
  return `/planets/game-covers/cover-${id}.webp`;
}

/** the drawn card's two colours, from the game's id (the same game always the same card) */
export function cardColours(id: string): { a: string; b: string } {
  let h = 0;
  for (const ch of id) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  // the sea's own range: teal → blue → violet
  const hue = 170 + (h % 110);
  return { a: `hsl(${hue} 85% 58%)`, b: `hsl(${(hue + 40) % 360} 70% 22%)` };
}

/** the word over the end card when a run ends */
export const overWord = (won: boolean) => (won ? 'CLEAR!' : 'GAME OVER');
/** how long the game's own result shows before the end card comes (the harness waits 0.6 s before a tap restarts) */
export const OVER_CARD_MS = 1400;

/** client 2026-12-07 (idea 2): attract mode — after this long with no touch, the cabinet goes to the next game every ATTRACT_EVERY_MS */
export const ATTRACT_IDLE_MS = 9000;
export const ATTRACT_EVERY_MS = 4200;
