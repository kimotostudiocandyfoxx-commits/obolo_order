import { describe, expect, it } from 'vitest';
import { ENTRANCE, PL, entranceDelay, ROW_NAMES, TEXT_PAIRS, TYPES, contrast, rowName, typeFrom } from './planetariumTheme';

describe('planetarium tokens', () => {
  it('every text colour reads at >= 4.5:1 on the backdrops it sits on', () => { for (const [fg, bg] of TEXT_PAIRS) expect(contrast(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5); });
  it('contrast maths: black on white is 21, the same colour is 1', () => { expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 0); expect(contrast('#336699', '#336699')).toBe(1); });
  it('three typographic directions, default 1; each has a serif title, a body, a Japanese mincho and a font link', () => {
    expect([typeFrom('1'), typeFrom('2'), typeFrom('3'), typeFrom(null), typeFrom('x')]).toEqual([1, 2, 3, 1, 1]);
    for (const t of Object.values(TYPES)) { expect(t.href).toContain('fonts.googleapis.com'); expect(t.ja).toMatch(/Mincho|Serif/); expect(t.title).toMatch(/serif/); expect(t.tracking).toBeGreaterThan(0.25); }
    expect(TYPES[1].title).toContain('Cinzel'); expect(TYPES[2].body).toContain('Jost'); expect(TYPES[3].title).toContain('Playfair');
  });
  it('palette: near-black darks, ivory text, champagne hairlines; no pure white or bright blue', () => {
    expect(PL.ivory).not.toBe('#ffffff'); expect(PL.hair).toBe(1); expect(PL.ink0.length).toBe(7);
    for (const c of Object.values(PL)) if (typeof c === 'string' && c.startsWith('#')) { const n = parseInt(c.slice(1), 16), r = (n >> 16) & 255, b = n & 255; expect(!(b > 200 && r < 90)).toBe(true); }
  });
  it('row names: the two fixed rows have English tracked caps with the Japanese under; user rows only their own title', () => {
    expect(rowName('made', 'つくった もの')).toEqual({ en: 'MADE', ja: '作ったもの' }); expect(rowName('collected', 'x')).toEqual({ en: 'COLLECTED', ja: 'あつめたもの' });
    expect(rowName('u-fav', 'おきにいり')).toEqual({ en: '', ja: 'おきにいり' }); expect(Object.keys(ROW_NAMES)).toEqual(['made', 'collected']);
  });
  it('entrance: title, strip, rows 60 ms apart; reduced = instant', () => {
    expect((['title', 'strip', 'rows'] as const).map((p) => entranceDelay(p, false))).toEqual([500, 560, 620]); expect(entranceDelay('rows', true)).toBe(0); expect(ENTRANCE.scrimMs).toBe(800);
  });
});
