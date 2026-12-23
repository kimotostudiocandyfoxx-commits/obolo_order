import { describe, expect, it } from 'vitest';
import { POLL, pollDelayMs, sendKeyOf } from './poll';

describe('pollDelayMs', () => {
  it('is quick while the chat is active, slows when nothing happens, and is slow when hidden', () => {
    expect(pollDelayMs({ idleTicks: 0, failures: 0, hidden: false })).toBe(POLL.baseMs);
    expect(pollDelayMs({ idleTicks: POLL.slowAfter, failures: 0, hidden: false })).toBe(POLL.slowMs);
    expect(pollDelayMs({ idleTicks: POLL.idleAfter, failures: 0, hidden: false })).toBe(POLL.idleMs);
    expect(pollDelayMs({ idleTicks: 0, failures: 0, hidden: true })).toBe(POLL.hiddenMs);
  });
  it('backs off on errors: 2 s, 4 s, 8 s ... capped at 30 s, whatever else is going on', () => {
    const d = (n: number) => pollDelayMs({ idleTicks: 0, failures: n, hidden: false });
    expect([d(1), d(2), d(3), d(4), d(5), d(6), d(40)]).toEqual([2000, 4000, 8000, 16000, 30000, 30000, 30000]);
    expect(pollDelayMs({ idleTicks: 99, failures: 1, hidden: true })).toBe(2000);
  });
});

describe('sendKeyOf', () => {
  it('is stable for one line (a retry sends the same key) and different for another line', () => {
    expect(sendKeyOf('1766500000000.me')).toBe(sendKeyOf('1766500000000.me'));
    expect(sendKeyOf('1766500000000.me')).not.toBe(sendKeyOf('1766500000001.me'));
  });
  it('obeys the core rule: 8-64 characters of letters, digits and _ . : -', () => {
    for (const k of ['a', '1766500000000.me', 'x'.repeat(200), 'ひらがな key!', '']) {
      const key = sendKeyOf(k);
      expect(key).toMatch(/^[A-Za-z0-9_.:-]{8,64}$/);
    }
  });
});
