import { describe, expect, it } from 'vitest';
import { FRAME_SHAPE_KEY, frameShapeOf } from './shape';

describe('frame shape setting', () => {
  it('round is the default; only "square" gives square', () => {
    expect(frameShapeOf(null)).toBe('round');
    expect(frameShapeOf(undefined)).toBe('round');
    expect(frameShapeOf('round')).toBe('round');
    expect(frameShapeOf('triangle')).toBe('round');
    expect(frameShapeOf('square')).toBe('square');
  });
  it('one shared key', () => expect(FRAME_SHAPE_KEY).toBe('obolo.frameShape'));
});
