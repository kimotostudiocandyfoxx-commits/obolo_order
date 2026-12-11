import { describe, expect, it } from 'vitest';
// M-R366: the light day 3 makes its kororin at the water bowl (no atelier step): the long day of before keeps it
import { DAY3_BEFORE as DAY3 } from '../../lib/onboarding/day3';
import { DAY4 } from '../../lib/onboarding/day4';
import { DAY7 } from '../../lib/onboarding/day7';
import type { Step } from '../../lib/onboarding/script';
import { cues, withWords } from './story';

const atelier = (steps: Step[]) => steps.filter((s): s is Extract<Step, { t: 'atelier' }> => s.t === 'atelier');

describe('atelier story lines', () => {
  it('day 3: {bati} reacts, the kororin sings the words', () => {
    const c = cues(atelier(DAY3)[0].lines);
    expect(c.react?.[0].text).toBe('じゃあ、コロリンにするね！');
    expect(withWords(c.sing![0].text, 'たこ焼き')).toBe('♪たこ焼き♪');
  });
  it('day 4 (M-R401): asks, casts, fails — the first art flies by itself (no 「しまったよ」 at its saving)', () => {
    const c = cues(atelier(DAY4)[0].lines);
    // story a1c383a6 (M-R442 / M-R454): 〈{name}〉〈{food}〉 first, the pose question, the 錬成陣
    expect(c.open?.[0].text).toBe('どんな感じにしたい？　持ってる感じ？　食べてる感じ？　それとも、調理してる感じ？');
    expect(c.spell?.[0].text).toBe('〈{name}〉〈{food}〉〈……〉〈……〉——ここに、かたちを。');
    expect(c.saved).toBeUndefined();
    expect(c.fail?.[0].text).toBe('錬成陣、ちょっと焦げちゃった……。もう1回やる？');
  });
  it('day 7 (M-R497 / M-R498): the four-button radio — the spell, no remake, the fail', () => {
    const step = atelier(DAY7)[0];
    expect(step.radio4).toBe(true);
    const c = cues(step.lines);
    expect(c.spell?.[0].text).toBe('〈スペル〉——ここに、こえを。');
    expect(c.again).toBeUndefined(); // M-R498: no 〔作り直す〕 on the first trip
    expect(c.fail?.[0].text).toBe('電波が、ちょっと乱れちゃった……。もう1回やる？');
    expect(DAY7.some((s) => s.t === 'say' && s.text.includes('水星で作った曲を、紹介して、流そう！'))).toBe(true);
  });
});
