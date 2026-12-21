import { describe, expect, it } from 'vitest';
import { maxLinesFor, FIELD_LINE, FIELD_MAX, FIELD_MAX_LINES, FIELD_MIN, FIELD_PAD_V, carWidthScale, fieldExtra, fieldHeight, fieldLines } from './fieldGrow';

describe('keyboard text field growth', () => {
  it('one line is the button height (48); empty / tiny scrollHeight never goes below it', () => {
    expect(FIELD_MIN).toBe(48);
    expect(fieldHeight(0)).toBe(FIELD_MIN);
    expect(fieldHeight(FIELD_MIN)).toBe(FIELD_MIN);
  });
  it('each wrapped line adds one line height', () => {
    for (const n of [1, 2, 3, 4]) expect(fieldHeight(n * FIELD_LINE + FIELD_PAD_V * 2)).toBe(FIELD_MIN + (n - 1) * FIELD_LINE);
    expect(fieldLines(2 * FIELD_LINE + FIELD_PAD_V * 2)).toBe(2);
  });
  it('caps at 4 lines (then it scrolls inside)', () => {
    expect(fieldHeight(10 * FIELD_LINE + FIELD_PAD_V * 2)).toBe(FIELD_MAX);
    expect(FIELD_MAX_LINES).toBe(4);
  });
  it('a short visible screen stops at 3 lines, a normal one at 4', () => {
    expect(maxLinesFor(340)).toBe(3);
    expect(maxLinesFor(508)).toBe(4);
    expect(fieldHeight(10 * FIELD_LINE + FIELD_PAD_V * 2, 3)).toBe(FIELD_MIN + 2 * FIELD_LINE);
  });
  it('the extra room the stage has to give is 0 for one line and grows by a line height', () => {
    expect(fieldExtra(FIELD_MIN)).toBe(0);
    expect(fieldExtra(FIELD_MIN + 2 * FIELD_LINE)).toBe(2 * FIELD_LINE);
    expect(fieldExtra(10)).toBe(0);
  });
  it('the 5-sticker window fits beside the tools: full size on wide screens, scaled (never below 0.7) on narrow ones', () => {
    expect(carWidthScale(820, 232, 144)).toBe(1);
    expect(carWidthScale(430, 232, 144)).toBe(1);
    expect(carWidthScale(390, 232, 144)).toBeLessThan(1);
    expect(carWidthScale(390, 232, 144)).toBeGreaterThan(0.85);
    expect(carWidthScale(360, 232, 144)).toBeGreaterThanOrEqual(0.7);
    expect(carWidthScale(300, 232, 144)).toBe(0.7);
    // the scaled window never reaches the tools
    for (const w of [360, 390, 430]) expect(w - 28 - 232 * carWidthScale(w, 232, 144) - 144 - 8).toBeGreaterThanOrEqual(-0.01);
  });
});
