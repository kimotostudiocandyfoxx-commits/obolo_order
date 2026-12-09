import { describe, expect, it } from 'vitest';
import { typingBack } from './typingBack';

describe('typingBack (the big mic comes back after typing)', () => {
  it('keyboard closed with an empty field → back to the mic', () => {
    const f = typingBack();
    expect(f({ listening: false, keyboard: true })).toBe(false);
    expect(f({ listening: false, keyboard: false })).toBe(true);
  });
  it('words still in the field → stays typing', () => {
    const f = typingBack();
    f({ listening: true, keyboard: true });
    expect(f({ listening: true, keyboard: false })).toBe(false);
  });
  it('never opened (the field not focused yet) → stays', () => {
    const f = typingBack();
    expect(f({ listening: false, keyboard: false })).toBe(false);
  });
  it('sent with the keyboard open → stays typing', () => {
    const f = typingBack();
    f({ listening: true, keyboard: true });
    expect(f({ listening: false, keyboard: true })).toBe(false);
  });
});
