import { describe, expect, it } from 'vitest';
import { duoLayout } from './duo';
import { splitDisplayLines } from './reveal';
import { livePage, nextPage, pageMinHeight, pagePlan, pageWindow, PAGE_MIN_ROWS } from './pages';

const SIZES = [[360, 640, 184, 52], [390, 844, 184, 52], [430, 932, 184, 52], [820, 1180, 130, 0], [1180, 820, 130, 0]] as const;
const LONG = 'やあ、きょうは とっても いい てんきだね。さっき つきの まほうで おはなが さいていたから、いっしょに みにいこうよ。おべんとうも もっていって、ひなたぼっこを しながら ゆっくり はなそうね。';

describe('bubble pages', () => {
  it('every screen gets at least 4 rows at a readable font (>= 17 px of 20, >= 19.5 on iPad of 23) and a bubble that stays wide', () => {
    for (const [w, h, b, o] of SIZES) {
      const g = duoLayout({ w, h, bottomUi: b, overlap: o });
      const phone = w < 760, base = phone ? 20 : 23, pad = phone ? 22 : 30;
      const p = pagePlan(g, base, pad);
      expect(p.rows).toBeGreaterThanOrEqual(PAGE_MIN_ROWS);
      expect(base * p.k).toBeGreaterThanOrEqual(phone ? 17 : 19.5);
      expect(p.cpl).toBeGreaterThanOrEqual(10);
      expect(g.bubbleMaxW).toBeGreaterThanOrEqual(phone ? w * 0.9 - 1 : 0);
    }
  });
  it('80 to 120 character lines: every page holds at most `rows` lines, every line appears on exactly one page, nothing is dropped', () => {
    for (const [w, h, b, o] of SIZES) {
      const g = duoLayout({ w, h, bottomUi: b, overlap: o });
      const phone = w < 760, base = phone ? 20 : 23;
      const p = pagePlan(g, base, phone ? 22 : 30);
      for (const n of [80, 100, 120]) {
        const text = LONG.repeat(2).slice(0, n);
        const lines = splitDisplayLines(text, p.cpl);
        expect(lines.join('').replace(/\s/g, '')).toBe(text.replace(/\s/g, ''));
        const seen: number[] = [];
        const { pages } = pageWindow(lines.length, p.rows, null);
        for (let pg = 0; pg < pages; pg++) {
          const win = pageWindow(lines.length, p.rows, pg);
          expect(win.end - win.start).toBeLessThanOrEqual(p.rows);
          for (let i = win.start; i < win.end; i++) seen.push(i);
        }
        expect(seen).toEqual(lines.map((_, i) => i));
      }
    }
  });
  it('while lines arrive the page follows the newest: a fresh page starts when the next line would not fit', () => {
    const rows = 4;
    expect(pageWindow(1, rows, null)).toMatchObject({ start: 0, end: 1, page: 0, pages: 1 });
    expect(pageWindow(4, rows, null)).toMatchObject({ start: 0, end: 4, page: 0, pages: 1 });
    expect(pageWindow(5, rows, null)).toMatchObject({ start: 4, end: 5, page: 1, pages: 2 });
    expect(pageWindow(9, rows, null)).toMatchObject({ start: 8, end: 9, page: 2, pages: 3 });
  });
  it('a reader-turned page is kept inside the range; taps cycle round to the first', () => {
    expect(pageWindow(9, 4, 0)).toMatchObject({ start: 0, end: 4, page: 0 });
    expect(pageWindow(9, 4, 7)).toMatchObject({ page: 2 });
    expect(pageWindow(9, 4, -3)).toMatchObject({ page: 0 });
    expect(nextPage(0, 3)).toBe(1); expect(nextPage(2, 3)).toBe(0); expect(nextPage(0, 1)).toBe(0);
  });
  it('the pages keep the bubble from collapsing, and fit the fixed box', () => {
    for (const [w, h, b, o] of SIZES) {
      const g = duoLayout({ w, h, bottomUi: b, overlap: o });
      const phone = w < 760, base = phone ? 20 : 23, p = pagePlan(g, base, phone ? 22 : 30);
      expect(pageMinHeight(p, base)).toBeLessThanOrEqual(g.bubbleMaxH + 2);
    }
  });
  it('the page line set never depends on how many lines have arrived (the bubble is sized once, before the reveal)', () => {
    for (const total of [1, 3, 4, 5, 9, 12]) for (const rows of [4, 5]) {
      const pages = pageWindow(total, rows, null).pages;
      for (let page = 0; page < pages; page++) {
        const ref = { ...pageWindow(total, rows, page), page };
        for (let arrived = page * rows + 1; arrived <= Math.min(total, page * rows + rows); arrived++) {
          const w = pageWindow(total, rows, null, arrived);
          expect(w).toEqual({ start: ref.start, end: ref.end, page, pages });
        }
      }
    }
  });
  it('the page turns exactly when the first line of the next page arrives', () => {
    expect(pageWindow(9, 4, null, 4).page).toBe(0);
    expect(pageWindow(9, 4, null, 5).page).toBe(1);
    expect(pageWindow(9, 4, null, 9).page).toBe(2);
  });
  it('live words: a page holds rows x cpl characters and fills from the start; characters already shown never move', () => {
    const g = duoLayout({ w: 360, h: 640, bottomUi: 184, overlap: 52 });
    const p = pagePlan(g, 20, 22), per = p.rows * p.cpl;
    expect(livePage('おべんとう', p)).toEqual({ text: 'おべんとう', page: 0 });
    let prev = '';
    for (let n = 1; n <= per; n++) { const t = livePage(LONG.slice(0, n), p); expect(t.page).toBe(0); expect(t.text.startsWith(prev)).toBe(true); prev = t.text; }
    const next = livePage(LONG.slice(0, per + 1), p);
    expect(next.page).toBe(1); expect(next.text).toBe([...LONG][per]);
  });
});
