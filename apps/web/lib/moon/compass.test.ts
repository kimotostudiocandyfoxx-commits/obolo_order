import { describe, expect, it } from 'vitest';
import { angleOf, COMPASS, ENTER_AT, vectorToward, walkTarget } from './compass';

describe('compass', () => {
  it('Jupiter is lower-left and Mercury is left', () => {
    expect(COMPASS.jupiter).toBe(135);
    expect(COMPASS.mercury).toBe(180);
    expect(angleOf(-1, 0)).toBe(180);
    expect(angleOf(0, 1)).toBe(90);
  });
  it('nothing rises for a short walk', () => {
    expect(walkTarget(-0.1, 0).planet).toBeNull();
  });
  it('walking left raises Mercury, lower-left raises Jupiter, one at a time', () => {
    const l = vectorToward('mercury', 0.5);
    expect(walkTarget(l.dx, l.dy).planet).toBe('mercury');
    const j = vectorToward('jupiter', 0.5);
    expect(walkTarget(j.dx, j.dy).planet).toBe('jupiter');
  });
  it('progress grows with the walk and entering needs the full walk', () => {
    const a = walkTarget(...(Object.values(vectorToward('jupiter', 0.3)) as [number, number]));
    const b = walkTarget(...(Object.values(vectorToward('jupiter', 0.6)) as [number, number]));
    const c = walkTarget(...(Object.values(vectorToward('jupiter', ENTER_AT)) as [number, number]));
    expect(a.progress).toBeLessThan(b.progress);
    expect(a.entered).toBe(false);
    expect(c.entered).toBe(true);
    expect(c.progress).toBe(1);
  });
  it('other directions show nothing (their planets are not decided / not released)', () => {
    for (const [dx, dy] of [[1, 0], [0, 1], [0, -1], [1, -1], [-1, -1]]) expect(walkTarget(dx * 0.7, dy * 0.7).planet).toBeNull();
  });
  it('an unreleased planet never appears even in its direction', () => {
    expect(walkTarget(-0.7, 0, ['jupiter']).planet).toBeNull();
    expect(walkTarget(-0.7, 0, []).planet).toBeNull();
  });
});
