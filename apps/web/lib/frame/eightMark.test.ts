import { describe, expect, it } from 'vitest';
import { inkCentreOffset, originForInkCentre } from './eightMark';

describe('the 8 is centred by its ink box', () => {
  it('puts the ink box centre on the target, whatever the face metrics', () => {
    // an 8 whose ink hangs 2 left of the origin, reaches 30 right, 41 above the baseline and 1 below it
    const o = originForInkCentre({ left: 2, right: 30, ascent: 41, descent: 1 }, 100, 50);
    expect(o.x).toBeCloseTo(100 - 14, 5);
    // ink spans [y - ascent, y + descent]: its centre is y - (ascent - descent) / 2
    expect(o.y - (41 - 1) / 2).toBeCloseTo(50, 5);
  });
  it('measures the ink centre of an image', () => {
    const w = 10, h = 10, d = new Uint8ClampedArray(w * h * 4);
    for (const [x, y] of [[2, 3], [5, 6]]) d.set([0, 0, 0, 255], (y * w + x) * 4);
    const r = inkCentreOffset(d, w, h, (_r, _g, _b, a) => a > 128)!;
    expect(r.dx).toBeCloseTo((2 + 6) / 2 / 10 - 0.5, 5); // x 2..5 -> centre 4 -> -0.1
    expect(r.dy).toBeCloseTo(((3 + 7) / 2 - 5) / 10, 5);
  });
});
