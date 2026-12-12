import { describe, expect, it } from 'vitest';
import { AC_GRADES, AC_GRADE_STRENGTH, gradeFilter, mirrorAngle, rimOffset, soften } from './grade';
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
  it('client 2026-12-12: the grade is light — Saturn only a touch, the others about half', () => {
    expect(AC_GRADE_STRENGTH.saturn).toBeLessThan(0.3);
    // (Mercury's values are the crisp look itself, applied whole — below)
    for (const [p, k] of Object.entries(AC_GRADE_STRENGTH)) if (p !== 'saturn' && p !== 'mercury') expect(k).toBeLessThanOrEqual(0.6);
    const g = AC_GRADES.saturn;
    expect(g.tintK).toBeLessThan(0.08);
    expect(Math.abs(1 - g.sat)).toBeLessThan(0.05);
    const full = soften(g, 1);
    expect(full.tintK).toBe(g.tintK);
  });
  it('client 2026-12-12: no whitish rim or glow around the Saturn kororins; Mercury crisp and vivid — no haze, no veil, no rim', () => {
    const sat = gradeFilter(AC_GRADES.saturn, 0);
    expect(sat).not.toMatch(/drop-shadow/);
    const mer = AC_GRADES.mercury;
    expect(gradeFilter(mer, 2)).not.toMatch(/drop-shadow/);
    expect(mer.sat).toBeGreaterThan(1);
    expect(mer.con).toBeGreaterThanOrEqual(1);
    expect(mer.tintK).toBe(0);
    expect(mer.hazeK).toEqual([0, 0, 0]);
    // the others keep their light rim
    expect(gradeFilter(AC_GRADES.jupiter, 0)).toMatch(/drop-shadow/);
  });
});
