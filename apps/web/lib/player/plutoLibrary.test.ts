import { describe, expect, it } from 'vitest';
import { coverOfBook, libraryLayout, pageBox, readingSize, spreadOfPage, spreadsOf, tapZoneOf, turn } from './plutoLibrary';

// the step-1 phone shapes (upright; each also turned)
const SHAPES: [number, number][] = [
  [375, 667],
  [393, 852],
  [430, 932],
  [360, 800],
  [412, 915],
  [360, 640],
  [673, 841],
  [820, 1180],
  [1024, 1366],
];

describe('client 2026-12-06 (Pluto as good as Mars): the library on every phone shape', () => {
  for (const [a, b] of SHAPES)
    for (const [w, h] of [
      [a, b],
      [b, a],
    ] as const)
      it(`${w}×${h}: the lectern on screen, under the top bar, clear of the shelf and the panel`, () => {
        const row = 124;
        const L = libraryLayout(w, h, row);
        const s = L.stand;
        expect(s.x).toBeGreaterThanOrEqual(0);
        expect(s.x + s.w).toBeLessThanOrEqual(w);
        expect(s.y).toBeGreaterThanOrEqual(54);
        expect(s.y + s.h).toBeLessThanOrEqual(h);
        expect(s.w).toBeGreaterThanOrEqual(120);
        if (L.orient === 'portrait') {
          // the panel under the lectern, the shelf under the panel
          expect(L.panel.y).toBeGreaterThan(s.y + s.h);
          expect(L.panel.y + 108).toBeLessThanOrEqual(h - row + 4);
        } else {
          // the panel beside the lectern
          expect(L.panel.x).toBeGreaterThan(s.x + s.w);
          expect(L.panel.x + L.panel.w).toBeLessThanOrEqual(w);
        }
      });
});

describe('the panel room grows with the letters on a large screen', () => {
  it('foldable inner screen (673×841, letters ×1.2): the panel never runs into the shelf', () => {
    const L = libraryLayout(673, 841, 124, 1.2);
    expect(L.panel.y + 112 * 1.2).toBeLessThanOrEqual(841 - 124 + 4);
  });
  it('upright the open book is a book page (about 3:2), not a strip down a tall phone', () => {
    const b = pageBox(393, 852);
    expect(b.w).toBe(369);
    expect(b.h).toBeLessThan(852 - 32);
    expect(b.h / b.w).toBeCloseTo(1.5, 1);
    expect(pageBox(375, 500).h).toBe(500 - 32);
  });
});

describe('the pages as spreads on a turned phone (M4)', () => {
  const pic = (t: string) => ({ pic: `/p/${t}.webp`, text: t });
  const words = (t: string) => ({ pic: null, text: t });

  it('a picture book: each page its own spread — picture left, words right', () => {
    const s = spreadsOf([pic('a'), pic('b'), pic('c')]);
    expect(s).toHaveLength(3);
    expect(s[1]).toEqual({ left: { kind: 'pic', src: '/p/b.webp', page: 1 }, right: { kind: 'text', page: 1 }, pages: [1] });
  });

  it('words only: two pages to a spread, the last one alone', () => {
    const s = spreadsOf([words('1'), words('2'), words('3')]);
    expect(s.map((x) => x.pages)).toEqual([[0, 1], [2]]);
    expect(s[1]!.right).toEqual({ kind: 'blank' });
  });

  it("a member's book: the first page with its picture alone, then the words two by two", () => {
    expect(spreadsOf([pic('a'), words('2'), words('3'), words('4')]).map((x) => x.pages)).toEqual([[0], [1, 2], [3]]);
  });

  it('turning the phone keeps the place: the spread is found from the page', () => {
    const s = spreadsOf([words('1'), words('2'), words('3'), words('4')]);
    expect(spreadOfPage(s, 3)).toBe(1);
    expect(spreadOfPage(s, 0)).toBe(0);
  });

  it('turning: a page upright, a spread sideways; null past the last (the end card) and before the first', () => {
    const pages = [words('1'), words('2'), words('3')];
    expect(turn(3, null, 0, 1)).toBe(1);
    expect(turn(3, null, 2, 1)).toBeNull();
    expect(turn(3, null, 0, -1)).toBeNull();
    const s = spreadsOf(pages);
    expect(turn(3, s, 0, 1)).toBe(2);
    expect(turn(3, s, 1, 1)).toBe(2);
    expect(turn(3, s, 2, 1)).toBeNull();
    expect(turn(3, s, 2, -1)).toBe(0);
  });
});

describe('the reading view', () => {
  it('letters a size bigger on a turned phone and on a large screen (never smaller than chosen)', () => {
    expect(readingSize(15, false, 1)).toBe(15);
    expect(readingSize(15, true, 1)).toBeGreaterThan(15);
    expect(readingSize(15, false, 1.5)).toBeGreaterThan(readingSize(15, false, 1));
    expect(readingSize(15, false, 3)).toBe(Math.round(15 * 1.4));
    // audit 3: a computer's big spread (900 px tall) gets bigger letters; a phone's short side changes nothing
    expect(readingSize(15, true, 1, 900)).toBeGreaterThan(readingSize(15, true, 1));
    expect(readingSize(15, false, 1, 390)).toBe(15);
    expect(readingSize(15, false, 1, 4000)).toBe(Math.round(15 * 1.9));
  });

  it("the lectern's cover: the first picture, else the work's own", () => {
    expect(coverOfBook([{ pic: null }, { pic: '/b.webp' }], '/t.webp')).toBe('/b.webp');
    expect(coverOfBook([{ pic: null }], '/t.webp')).toBe('/t.webp');
    expect(coverOfBook([{ pic: null }], null)).toBeNull();
  });
});

describe('turning pages on a touch screen (client 2026-12-08, iPad)', () => {
  it('a tap on the left / right edge turns, the middle shows the controls', () => {
    expect(tapZoneOf(0.05)).toBe('prev');
    expect(tapZoneOf(0.29)).toBe('prev');
    expect(tapZoneOf(0.5)).toBe('controls');
    expect(tapZoneOf(0.71)).toBe('next');
    expect(tapZoneOf(0.98)).toBe('next');
    expect(tapZoneOf(Number.NaN)).toBe('controls');
  });
  it('a six-page book turns from 1 to 6 one page at a time, then ends', () => {
    let p = 0;
    const seen = [p];
    for (;;) {
      const n = turn(6, null, p, 1);
      if (n === null) break;
      p = n;
      seen.push(p);
    }
    expect(seen).toEqual([0, 1, 2, 3, 4, 5]);
    expect(turn(6, null, 0, -1)).toBeNull();
  });
});
