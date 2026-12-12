import { describe, expect, it } from 'vitest';
import { AC_GRADES, gradeFilter, mirrorAngle, rimOffset } from './grade';
import { AC_STAGES } from './stages';

describe('the stage light on the figures (client 2026-12-12)', () => {
  it('every live stage has its own grade', () => {
    for (const [place, st] of Object.entries(AC_STAGES)) expect(st?.grade, place).toBe(AC_GRADES[place as keyof typeof AC_GRADES]);
    expect(AC_STAGES.moon?.aura).toBeTruthy();
    expect(AC_STAGES.saturn?.aura).toBeUndefined();
  });
  it('the rim sits on the side the light comes from, and stays there when the figure is drawn mirrored', () => {
    const [x, y] = rimOffset(135, 2);
    expect(x).toBeLessThan(0);
    expect(y).toBeLessThan(0);
    expect(rimOffset(180, 2)).toEqual([0, -2]);
    const [mx] = rimOffset(135, 2, true);
    expect(mx).toBeGreaterThan(0);
    expect(mirrorAngle(135, true)).toBe(225);
    expect(mirrorAngle(180, true)).toBe(180);
  });
  it('the far rows are dimmer', () => {
    const b = (s: string) => Number(/brightness\(([\d.]+)\)/.exec(s)![1]);
    expect(b(gradeFilter(AC_GRADES.saturn, 2))).toBeLessThan(b(gradeFilter(AC_GRADES.saturn, 0)));
  });
});
