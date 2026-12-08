import type { BookPage } from './places';

/**
 * Client 2026-12-06 (step 3: Pluto as good as Mars): the maker's library — its numbers, kept here so they are tested.
 * The lectern's size and place on any phone shape, upright and sideways; the pages as a spread when the phone is turned
 * (M4: one narrow page with tiny type before); the letter sizes of the reading view.
 */

/** the top bar (← もどる and the name) and its gap */
const BAR = 64;

export type Rect = { x: number; y: number; w: number; h: number };
export type LibraryLayout = { orient: 'portrait' | 'landscape'; stand: Rect; panel: Rect };

/**
 * The lectern (the book glowing in its frame, square) as big as the screen allows, never under the top bar or the
 * shelf: upright it is centred with the title and 〔よむ〕 under it, the shelf at the bottom; sideways it stands on the
 * left and the panel (maker, title, 〔よむ〕, the shelf) beside it. `row` is the height the shelf needs (0: one book).
 */
export function libraryLayout(w: number, h: number, row: number, k = 1): LibraryLayout {
  const portrait = w <= h * 1.1;
  if (portrait) {
    const pill = Math.round(112 * k); // the maker, the title and 〔よむ〕 under the lectern (their letters grow with `k` on a large screen)
    const room = h - BAR - pill - row - 16;
    const d = Math.max(140, Math.min(w - 48, room, 520));
    const y = BAR + Math.max(6, (room - d) / 2);
    return { orient: 'portrait', stand: { x: (w - d) / 2, y, w: d, h: d }, panel: { x: 16, y: y + d + 12, w: w - 32, h: Math.max(pill, h - (y + d + 12) - row) } };
  }
  const d = Math.max(120, Math.min(h - BAR - 20, w * 0.44, 560));
  const x = Math.max(20, w * 0.06);
  const y = Math.max(BAR - 6, (h - d) / 2 + 12);
  const px = x + d + Math.max(20, w * 0.04);
  return { orient: 'landscape', stand: { x, y, w: d, h: d }, panel: { x: px, y: BAR - 10, w: Math.max(160, w - px - 24), h: h - BAR - 6 } };
}

/** one side of an open book: a page's picture, or a page's words */
export type Side = { kind: 'pic'; src: string; page: number } | { kind: 'text'; page: number } | { kind: 'blank' };
/** what the two pages of a spread show (sideways) */
export type Spread = { left: Side; right: Side; pages: number[] };

/**
 * The pages laid out as spreads for a turned phone. A page with a picture fills a spread by itself: its picture on the
 * left, its words on the right (a cast member's picture book). Pages of words only go two to a spread. The reader's
 * place is always a page number; the spread is found from it, so turning the phone never loses the place.
 */
export function spreadsOf(pages: readonly Pick<BookPage, 'pic' | 'text'>[]): Spread[] {
  const out: Spread[] = [];
  let i = 0;
  while (i < pages.length) {
    const p = pages[i]!;
    if (p.pic) {
      out.push({ left: { kind: 'pic', src: p.pic, page: i }, right: p.text ? { kind: 'text', page: i } : { kind: 'blank' }, pages: [i] });
      i += 1;
      continue;
    }
    const q = pages[i + 1];
    if (q && !q.pic) {
      out.push({ left: { kind: 'text', page: i }, right: { kind: 'text', page: i + 1 }, pages: [i, i + 1] });
      i += 2;
    } else {
      out.push({ left: { kind: 'text', page: i }, right: { kind: 'blank' }, pages: [i] });
      i += 1;
    }
  }
  return out;
}

/** the spread that holds a page */
export const spreadOfPage = (spreads: readonly Spread[], page: number) => Math.max(0, spreads.findIndex((s) => s.pages.includes(page)));

/**
 * The next / previous place in the book: a page upright, a spread sideways (its first page). `null` past the last
 * (the end card comes) or before the first.
 */
export function turn(pages: number, spreads: readonly Spread[] | null, page: number, d: 1 | -1): number | null {
  if (!spreads) {
    const n = page + d;
    return n < 0 || n >= pages ? null : n;
  }
  const s = spreadOfPage(spreads, page) + d;
  if (s < 0 || s >= spreads.length) return null;
  return spreads[s]!.pages[0]!;
}

/**
 * the reading view's letter size: the chosen step (pinch / Aａ), a size bigger on a turned phone and on a large screen.
 * `page` (audit 3): the screen's short side — a computer's two-page spread is big, so its letters grow with it (up to 1.9×)
 */
export function readingSize(base: number, landscape: boolean, k: number, page = 0): number {
  const grow = Math.max(Math.min(1.4, Math.max(1, k)), Math.min(1.9, page / 560));
  return Math.round(base * (landscape ? 1.15 : 1) * Math.max(1, grow));
}

/**
 * The open book's size upright: as wide as the phone allows (a page is never wider than 620), and only as tall as a book
 * page would be (about 3:2), centred — never a strip of paper stretched down the whole of a tall phone.
 */
export function pageBox(w: number, h: number): { w: number; h: number } {
  const pw = Math.min(w - 24, 620);
  return { w: pw, h: Math.min(h - 32, Math.round(pw * 1.5)) };
}

/** a book's cover in the lectern: its first picture, else the work's own picture */
export const coverOfBook = (pages: readonly Pick<BookPage, 'pic'>[], thumb: string | null | undefined) => pages.find((p) => p.pic)?.pic ?? thumb ?? null;

/** how long the library shows the first book before it opens by itself (only the book tapped on the home) */
export const OPEN_FIRST_MS = 1600;

/**
 * client 2026-12-08 (iPad: the page wouldn't turn): where a tap on the open book lands, as a fraction of the reader's
 * width — the left 30% turns back, the right 30% turns on, the middle shows the controls.
 */
export const TAP_TURN_EDGE = 0.3;
export function tapZoneOf(x: number): 'prev' | 'next' | 'controls' {
  if (!Number.isFinite(x)) return 'controls';
  if (x < TAP_TURN_EDGE) return 'prev';
  if (x > 1 - TAP_TURN_EDGE) return 'next';
  return 'controls';
}
