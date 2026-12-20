import { describe, expect, it } from 'vitest';
import { CHIBI2D_ENABLED, labChibi2dRecord, pickChibi2d } from './chibi2d';

describe('chibi2d (material only, design/spec/chibi2d.md)', () => {
  it('is off in production', () => {
    expect(CHIBI2D_ENABLED).toBe(false);
  });

  it('falls back to the 3D render while off, unless forced (lab)', () => {
    const rec = labChibi2dRecord('e02', true);
    expect(pickChibi2d(rec, 120).kind).toBe('cards');
    expect(pickChibi2d(rec, 120, { force: true }).kind).toBe('chibi2d');
  });

  it('a small card loads the thumb, a big view the full picture', () => {
    const rec = labChibi2dRecord('e02', true);
    const small = pickChibi2d(rec, 120, { force: true });
    const big = pickChibi2d(rec, 384, { force: true });
    expect(small.kind === 'chibi2d' && small.url).toMatch(/-t\.webp$/);
    expect(big.kind === 'chibi2d' && big.url).toMatch(/e02\.webp$/);
  });

  it('no 2D chibi: the front frame of the 3D strip; nothing at all: none', () => {
    const p = pickChibi2d(labChibi2dRecord('e03', false), 180, { force: true });
    expect(p.kind).toBe('cards');
    if (p.kind === 'cards') expect(p.frame).toEqual({ x: 0, y: 0, w: 128, h: 160 });
    expect(pickChibi2d(null, 120).kind).toBe('none');
  });
});
