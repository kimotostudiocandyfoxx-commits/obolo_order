import { describe, expect, it } from 'vitest';
import { FULL_BOX, alignTransform, applyAlign, opaqueBoxOf } from './handover';

describe('opaque box', () => {
  it('finds the opaque rows and columns as fractions', () => {
    const w = 10, h = 10, d = new Uint8ClampedArray(w * h * 4);
    for (let y = 2; y < 8; y++) for (let x = 3; x < 9; x++) d[(y * w + x) * 4 + 3] = 255;
    expect(opaqueBoxOf(d, w, h)).toEqual({ top: 0.2, bottom: 0.8, left: 0.3, right: 0.9 });
  });
  it('an empty picture gives the full box', () => { expect(opaqueBoxOf(new Uint8ClampedArray(16 * 4), 4, 4)).toEqual(FULL_BOX); });
});
describe('alignTransform', () => {
  const img = { left: 100, top: 400, width: 300, height: 240 };
  const op = { top: 0.12, bottom: 0.93, left: 0.05, right: 0.97 };
  const target = { cx: 195, top: 300, bottom: 520 };
  const origin = { x: 250, y: 650 }; // the box's bottom centre (it sits a little below the picture's bottom)
  it('puts the opaque head top, boots and centre on the 3D Bati', () => {
    const t = alignTransform(target, origin, img, op);
    const top = applyAlign({ x: 0, y: img.top + img.height * op.top }, origin, t).y;
    const bot = applyAlign({ x: 0, y: img.top + img.height * op.bottom }, origin, t).y;
    const cx = applyAlign({ x: img.left + img.width * ((op.left + op.right) / 2), y: 0 }, origin, t).x;
    expect(top).toBeCloseTo(target.top, 5); expect(bot).toBeCloseTo(target.bottom, 5); expect(cx).toBeCloseTo(target.cx, 5);
  });
  it('differs from aligning the image box (the margins matter)', () => {
    expect(alignTransform(target, origin, img, op).k).not.toBeCloseTo(alignTransform(target, origin, img, FULL_BOX).k, 2);
  });
  it('no transform needed when already there', () => {
    const t = alignTransform({ cx: 250, top: 400, bottom: 640 }, { x: 250, y: 640 }, img, FULL_BOX);
    expect(t.k).toBeCloseTo(1, 5); expect(t.dx).toBeCloseTo(100 - 100 + 0, 5); expect(Math.abs(t.dy)).toBeLessThan(1e-6);
  });
});
