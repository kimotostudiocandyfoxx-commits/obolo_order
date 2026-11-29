import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Step } from '@/lib/onboarding/script';
import { DAY1 } from '@/lib/onboarding/day1';
import { nameLineAfter, nameVoiceNow } from './nameVoiceNow';
import { voiceKey } from './voice';

describe('M-R350: the first {name} line after the name step is voiced at once', () => {
  it('finds it on day 1: 「{name}、、、か。」 right after the name, said only in its own voice', () => {
    const at = DAY1.findIndex((s) => s.t === 'name');
    const ahead = nameLineAfter(DAY1, at)!;
    expect(ahead).toMatchObject({ who: 'OBOLON', text: '{name}、、、か。', next: true, key: voiceKey('OBOLON', undefined, '{name}、、、か。') });
    expect(DAY1[ahead.index]).toMatchObject({ needsVoice: true });
    expect(DAY1[ahead.index + 1]).toMatchObject({ t: 'say', text: '、、、いい名前だ。' });
  });

  it('any {name} line (a test fixture); one further on is asked for without waiting', () => {
    const steps: Step[] = [
      { t: 'name', placeholder: '', submit: '' },
      { t: 'cam', move: 'in' },
      { t: 'say', who: 'OBOLON', text: '{name}、よく来たな。' },
    ];
    expect(nameLineAfter(steps, 0)).toMatchObject({ index: 2, next: true });
    const later: Step[] = [{ t: 'name', placeholder: '', submit: '' }, { t: 'say', who: 'OBOLON', text: 'そうか。' }, { t: 'say', who: 'MONBAN', text: '{name}だな。' }];
    expect(nameLineAfter(later, 0)).toMatchObject({ index: 2, who: 'MONBAN', next: false });
    expect(nameLineAfter([{ t: 'name', placeholder: '', submit: '' }], 0)).toBeNull();
  });
});

describe('the 5 s wait', () => {
  afterEach(() => vi.useRealTimers());
  const body = { names: { name: 'タロウ' }, key: 'abcd1234' };

  it('the voice in time: its file', async () => {
    expect(await nameVoiceNow(async () => ({ url: 'https://cdn/a.mp3', ms: 1800 }), body)).toBe('https://cdn/a.mp3');
  });

  it('not ready in 5 s: null (the story goes on), and the file that comes later is kept', async () => {
    vi.useFakeTimers();
    let answer!: (v: { url: string; ms: number }) => void;
    const late = vi.fn();
    const p = nameVoiceNow(() => new Promise((r) => (answer = r)), body, 5000, late);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await p).toBeNull();
    answer({ url: 'https://cdn/late.mp3', ms: 7000 });
    await vi.advanceTimersByTimeAsync(0);
    expect(late).toHaveBeenCalledWith('https://cdn/late.mp3');
  });

  it('a failed or empty answer: null at once', async () => {
    expect(await nameVoiceNow(async () => Promise.reject(new Error('offline')), body)).toBeNull();
    expect(await nameVoiceNow(async () => ({ url: null, ms: 10 }), body)).toBeNull();
  });
});
