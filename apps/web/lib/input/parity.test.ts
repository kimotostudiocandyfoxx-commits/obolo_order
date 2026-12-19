import { describe, expect, it } from 'vitest';
import { dirOfKey, dirOfWheel, isEnterKey, isEscKey } from './parity';

describe('input parity mapping', () => {
  it('arrows are directions, Enter / Space tap, Esc / Backspace back', () => {
    expect(dirOfKey('ArrowLeft')).toBe('left');
    expect(dirOfKey('ArrowDown')).toBe('down');
    expect(dirOfKey('a')).toBeNull();
    expect(isEnterKey('Enter')).toBe(true);
    expect(isEnterKey(' ')).toBe(true);
    expect(isEscKey('Escape')).toBe(true);
    expect(isEscKey('Backspace')).toBe(true);
  });
  it('the wheel gives the dominant axis, shift makes it horizontal, tiny deltas are ignored', () => {
    expect(dirOfWheel(0, 80)).toBe('down');
    expect(dirOfWheel(0, -80)).toBe('up');
    expect(dirOfWheel(60, 10)).toBe('right');
    expect(dirOfWheel(0, 80, true)).toBe('right');
    expect(dirOfWheel(0, 2)).toBeNull();
  });
});
