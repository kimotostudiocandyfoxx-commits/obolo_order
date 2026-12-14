import { describe, expect, it } from 'vitest';
import { CONTROL_INK, fmtTime, inkOn, paintOf, seekAt, tint } from './index';

describe('player controls (client 2026-12-05)', () => {
  it('times in m:ss, unknown as -:--', () => {
    expect(fmtTime(0)).toBe('0:00');
    expect(fmtTime(75.9)).toBe('1:15');
    expect(fmtTime(null)).toBe('-:--');
    expect(fmtTime(Number.NaN)).toBe('-:--');
  });
  it('a pointer on the bar lands on its share of the song, clamped', () => {
    expect(seekAt(150, 100, 200, 60)).toBe(15);
    expect(seekAt(50, 100, 200, 60)).toBe(0);
    expect(seekAt(400, 100, 200, 60)).toBe(60);
    expect(seekAt(150, 100, 0, 60)).toBe(0);
  });
  it('a colour with alpha (a bad colour falls back to moonlight blue)', () => {
    expect(tint('#ff8000', 0.5)).toBe('rgba(255,128,0,0.5)');
    expect(tint('nope', 0.3)).toBe('rgba(190,215,255,0.3)');
  });
  it('stage 3: the ink controls paint in the song colour, deepening a too-light one, and write night or white on it', () => {
    expect(paintOf('#e0485f')).toBe('#e0485f');
    expect(paintOf('#ffffff')).not.toBe('#ffffff');
    expect(inkOn('#fff3c4')).toBe(CONTROL_INK);
    expect(inkOn('#2a1c44')).toBe('#fbf7ee');
    expect(paintOf('nope')).toMatch(/^#[0-9a-f]{6}$/i);
  });
});
