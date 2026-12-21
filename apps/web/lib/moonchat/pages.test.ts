import { describe, expect, it } from 'vitest';
import { duoLayout } from './duo';
import { fitBlob, textMaxWidth } from './bubble';
import { splitDisplayLines } from './reveal';
import { CHAR_EM, DUO_PAD, DUO_P, draftTail, livePage, pagePlan, pageWindow, plateSlices, splitBubbles, PAGE_MIN_ROWS } from './pages';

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
  it('a long line splits into separate bubbles of at most `rows` lines: no line lost, none twice', () => {
    for (const total of [1, 4, 5, 8, 9, 12]) for (const rows of [4, 5]) {
      const bs = splitBubbles(total, rows);
      expect(bs.length).toBe(Math.max(1, Math.ceil(total / rows)));
      expect(bs.flatMap((b) => Array.from({ length: b.end - b.start }, (_, i) => b.start + i))).toEqual(Array.from({ length: total }, (_, i) => i));
      for (const b of bs) expect(b.end - b.start).toBeLessThanOrEqual(rows);
    }
    expect(splitBubbles(16, 4).length).toBe(4); // a 100+ character line is about 4 bubbles
  });
  it('history plates: oldest first, earlier bubbles of the newest message last, the on-screen bubble is not a plate', () => {
    const pl = plateSlices([9, 2, 10], 2, 4, 1);
    expect(pl.map((x) => x.key)).toEqual(['0#0', '0#1', '0#2', '1#0', '2#0']);
    expect(pl.find((x) => x.key === '0#2')).toMatchObject({ start: 8, end: 9 });
    expect(plateSlices([9, 2, 10], 2, 4, 0).map((x) => x.key)).toEqual(['0#0', '0#1', '0#2', '1#0']);
    const before = plateSlices([9], 0, 4, 1).map((x) => x.key), after = plateSlices([9], 0, 4, 2).map((x) => x.key);
    expect(after).toEqual([...before, '0#1']); // a bubble leaving the screen becomes the plate with the same key (the morph target)
    expect(plateSlices([], -1, 4, 0)).toEqual([]);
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
  it('draft text: short words untouched, a long take shows its newest end inside rows x cpl characters', () => {
    expect(draftTail('おべんとう', 16, 2)).toBe('おべんとう');
    const t = draftTail(LONG, 16, 2);
    expect([...t].length).toBe(32); expect(t.startsWith('…')).toBe(true); expect(LONG.endsWith(t.slice(1))).toBe(true);
    expect(draftTail('', 16, 2)).toBe('');
  });
  it('wide text column: about 11-14 characters per line on a phone, and the bubble is close to the full width (95%) for a long line', () => {
    for (const [w, h, b, o] of SIZES.filter((x) => x[0] < 760)) {
      const g = duoLayout({ w, h, bottomUi: b, overlap: o });
      expect(g.bubbleMaxW).toBeGreaterThanOrEqual(Math.round(w * 0.95) - 1);
      const p = pagePlan(g, 20, DUO_PAD.phone);
      const tw = textMaxWidth(g.bubbleMaxW, { pad: p.pad, p: DUO_P });
      expect(tw / g.bubbleMaxW).toBeGreaterThanOrEqual(0.74); // was 0.67: less empty room left and right of the text
      if (w === 390) { expect(p.cpl).toBeGreaterThanOrEqual(11); expect(p.cpl).toBeLessThanOrEqual(15); }
      // a full line (cpl characters) makes a bubble of nearly the max width
      const full = fitBlob(p.cpl * 20 * p.k * CHAR_EM, 3 * 20 * p.k * 1.35, { pad: p.pad, p: DUO_P });
      expect(full.w).toBeGreaterThanOrEqual(g.bubbleMaxW * 0.93);
      expect(full.w).toBeLessThanOrEqual(g.bubbleMaxW + 1);
    }
  });
  it('a short line gets a small bubble that fits it (natural padding), decided from the text alone', () => {
    const g = duoLayout({ w: 390, h: 844, bottomUi: 184, overlap: 52 });
    const p = pagePlan(g, 20, DUO_PAD.phone);
    const short = fitBlob(4 * 20 * CHAR_EM, 1 * 20 * 1.35, { pad: p.pad, p: DUO_P, minW: 140, minH: 84 }); // 「そうね。」
    expect(short.w).toBeLessThan(g.bubbleMaxW * 0.5);
    const medium = fitBlob(9 * 20 * CHAR_EM, 2 * 20 * 1.35, { pad: p.pad, p: DUO_P, minW: 140, minH: 84 });
    expect(medium.w).toBeGreaterThan(short.w); expect(medium.w).toBeLessThan(g.bubbleMaxW);
  });
});

describe('line breaks with room to spare', () => {
  const T = 'おべんとうも もっていって、ひなたぼっこを しながら ゆっくり はなそうね。やあ、きょうは とっても いい てんきだね。いっしょに みにいこうよ。';
  it('with 2 characters of room no line is left with 1-2 characters, none starts with a mark, and no text is lost', () => {
    for (const cpl of [11, 12, 13]) {
      const ls = splitDisplayLines(T, cpl, 2);
      expect(ls.join('')).toBe(splitDisplayLines(T, cpl, 0).join(''));
      for (const l of ls) { expect([...l].length).toBeLessThanOrEqual(cpl + 2); expect(/^[。、！？]/.test(l)).toBe(false); }
      for (const l of ls.slice(0, -1)) expect([...l].length).toBeGreaterThan(2);
    }
  });
  it('without room (the older callers) the cut stays at cpl', () => {
    for (const l of splitDisplayLines(T, 12)) expect([...l].length).toBeLessThanOrEqual(12);
  });
});
