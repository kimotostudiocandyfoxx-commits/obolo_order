import { HUG_P, fitBlob, textMaxHeight, textMaxWidth } from './bubble';

/**
 * PAGES in the fixed duo bubble (owner): the bubble stays WIDE and the text stays readable (about 20 px, never under 17 px); a long line is shown as pages of
 * at most `rows` lines instead of one tall column of small text. The friend's lines already come one by one at the voice's pace (and are read aloud line by line),
 * so the page simply follows them: when the next line would not fit, the bubble turns to a fresh page starting with it. After the reveal a tap turns the pages.
 * Pure logic, no DOM.
 */
export type PagePlan = { k: number; pad: number; lh: number; rows: number; cpl: number };
export const PAGE_MIN_ROWS = 4;
const STEPS: { k: number; pad: number | null; lh: number }[] = [
  { k: 1, pad: null, lh: 1.35 }, // the normal look
  { k: 0.92, pad: 16, lh: 1.3 },
  { k: 0.85, pad: 12, lh: 1.25 }, // the smallest phone: 17 px of 20
];
/** how many lines of the base font fit the bubble (geometry only, text independent) and how many characters go on one line */
export function pagePlan(g: { bubbleMaxW: number; bubbleMaxH: number }, base: number, pad: number): PagePlan {
  let last: PagePlan | null = null;
  for (const s of STEPS) {
    const pd = s.pad ?? pad;
    const tw = textMaxWidth(g.bubbleMaxW, { pad: pd, p: HUG_P }), th = textMaxHeight(g.bubbleMaxH, { pad: pd, p: HUG_P });
    const rows = Math.floor(th / (base * s.k * s.lh));
    const cpl = Math.max(6, Math.floor(tw / (base * s.k * 1.04)));
    last = { k: s.k, pad: pd, lh: s.lh, rows, cpl };
    if (rows >= PAGE_MIN_ROWS) return last;
  }
  return last!;
}
/**
 * Which lines are on the page. `total` = ALL the lines of the message (known before the reveal), `arrived` = how many have appeared so far, `sel` = a page the reader
 * turned to (null = follow the newest line). The page's LINE SET (start..end) depends only on `total` and the page number, never on `arrived`: the bubble is sized from it
 * once, before the reveal, and does not change while the lines appear.
 */
export function pageWindow(total: number, rows: number, sel: number | null, arrived: number = total): { start: number; end: number; page: number; pages: number } {
  const r = Math.max(1, rows);
  const pages = Math.max(1, Math.ceil(total / r));
  const auto = Math.min(pages - 1, Math.floor((Math.max(1, arrived) - 1) / r));
  const page = sel == null ? auto : Math.min(pages - 1, Math.max(0, sel));
  return { start: page * r, end: Math.min(total, page * r + r), page, pages };
}
/** a long message is shown as SEPARATE bubbles of at most `rows` lines each, one after another (one bubble = one page) */
export function splitBubbles(total: number, rows: number): { start: number; end: number }[] {
  const r = Math.max(1, rows), out: { start: number; end: number }[] = [];
  for (let i = 0; i < Math.max(1, total); i += r) out.push({ start: i, end: Math.min(total, i + r) });
  return out;
}
/**
 * The history plates (oldest first) that sit above the newest bubble. `counts[i]` = the number of lines of message i, `lastIx` = the message whose bubble is on screen,
 * `lastPage` = that message's bubble now showing. Every earlier message gives one plate per bubble it was shown as; the newest message gives its earlier bubbles.
 * A bubble that leaves the screen becomes the plate with the SAME key (`${message}#${page}`): the view morphs one into the other.
 */
export function plateSlices(counts: number[], lastIx: number, rows: number, lastPage: number): { ix: number; page: number; start: number; end: number; key: string }[] {
  const out: { ix: number; page: number; start: number; end: number; key: string }[] = [];
  counts.forEach((n, ix) => {
    const bs = splitBubbles(n, rows);
    const upto = ix === lastIx ? lastPage : ix > lastIx && lastIx >= 0 ? 0 : bs.length;
    for (let pg = 0; pg < Math.min(upto, bs.length); pg++) out.push({ ix, page: pg, ...bs[pg], key: `${ix}#${pg}` });
  });
  return out;
}
/**
 * Your live words while you speak: the bubble has a fixed comfortable size (rows x cpl characters per page) and the words FILL it; when a page is full the next
 * page starts empty (earlier characters never move inside a page). Returns the page's text and its number.
 */
export function livePage(text: string, plan: PagePlan): { text: string; page: number } {
  const cs = [...text];
  const per = plan.rows * plan.cpl;
  const page = cs.length === 0 ? 0 : Math.floor((cs.length - 1) / per);
  return { text: cs.slice(page * per, page * per + per).join(''), page };
}

/** the draft above the stickers: the words that fit `rows` lines of `cpl` characters; a longer text shows its newest end with a leading mark */
export function draftTail(text: string, cpl: number, rows: number): string {
  const cs = [...text], max = Math.max(1, cpl * rows);
  return cs.length <= max ? text : '…' + cs.slice(cs.length - (max - 1)).join('');
}
