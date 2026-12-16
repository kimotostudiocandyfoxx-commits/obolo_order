import { describe, expect, it } from 'vitest';
import { recolour } from './hoodBall';
import { HOOD_EARS, HOOD_PALETTE, hashOf, hoodMemberOf, parseColour } from './hoodMember';
import { slimeTransform } from './slimeDom';
import { STILL } from './slime';

const sky = () => new Uint8ClampedArray([40, 70, 170, 255, 20, 40, 110, 255, 90, 120, 210, 255]);
const lum = (d: Uint8ClampedArray, i: number) => (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;

describe('the hooded kororin for every member (route a)', () => {
  it('gives the same member the same kororin, and different members different ones', () => {
    expect(hoodMemberOf('ミキエ')).toEqual(hoodMemberOf('ミキエ'));
    const many = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map((k) => JSON.stringify(hoodMemberOf(k).colour) + hoodMemberOf(k).ears));
    expect(many.size).toBeGreaterThan(5);
    expect(HOOD_EARS).toContain(hoodMemberOf('x').ears);
    expect(HOOD_PALETTE).toContainEqual(hoodMemberOf('x').colour);
    expect(hashOf('a')).not.toBe(hashOf('b'));
  });

  it("takes the member's own colour when the home has it", () => {
    expect(hoodMemberOf('a', '#ff8800').colour).toEqual([255, 136, 0]);
    expect(parseColour('#abc')).toEqual([170, 187, 204]);
    expect(parseColour('rgb(1, 2, 3)')).toEqual([1, 2, 3]);
    expect(parseColour('gold')).toBeNull();
  });

  it('keeps a white member pale and clean, and a black member a deep night (not muddy)', () => {
    const w = sky();
    recolour(w, [240, 240, 240]);
    const b = sky();
    recolour(b, [30, 30, 36]);
    for (const i of [0, 4, 8]) {
      expect(lum(w, i)).toBeGreaterThan(0.6);
      expect(lum(b, i)).toBeGreaterThan(0.07);
      expect(lum(b, i)).toBeLessThan(0.45);
      // no colour cast beyond a whisper of blue
      expect(Math.abs(w[i] - w[i + 2])).toBeLessThan(40);
    }
    // the light pixel stays lighter than the dark one (the painting's shading is kept)
    expect(lum(w, 8)).toBeGreaterThan(lum(w, 4));
    expect(lum(b, 8)).toBeGreaterThan(lum(b, 4));
  });

  it('leaves the gold as painted', () => {
    const g = new Uint8ClampedArray([210, 170, 60, 255]);
    recolour(g, [120, 70, 190]);
    expect(Array.from(g)).toEqual([210, 170, 60, 255]);
  });
});

describe('the slime on a home figure (one CSS transform)', () => {
  it('is the identity at rest and keeps the volume when squashed', () => {
    expect(slimeTransform(STILL)).toBe('translate(0.00%,0.00%) rotate(0.0000rad) skewX(0.0000rad) scale(1.0000,1.0000)');
    const squash = slimeTransform({ ...STILL, s: -0.2 });
    const [sx, sy] = /scale\(([\d.]+),([\d.]+)\)/.exec(squash)!.slice(1).map(Number);
    expect(sy).toBeCloseTo(0.8, 3);
    expect(sx).toBeGreaterThan(1.1);
  });
  it('lifts the figure up (CSS y is down) and leans it the way the slime leans', () => {
    expect(slimeTransform({ ...STILL, y: 0.3 })).toContain('translate(0.00%,-30.00%)');
    expect(slimeTransform({ ...STILL, l: 0.2 })).toContain('skewX(-0.1974rad)');
  });
});
