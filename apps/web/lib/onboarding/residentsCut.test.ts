import { describe, expect, it } from 'vitest';
import { STORIES } from './stories';

/** client 2026-12-03: Jupiter like Saturn (six taps → ▶ starts the showtime); no resident talk on arrival or on taps (days 4–10) */
describe('days 4–10: straight to the home, no resident talk (client 2026-12-03)', () => {
  it('Jupiter (M-R429): four taps → the seat\'s party → the flight (three) → the cloud button → a continent (three)', () => {
    const st = STORIES[4].steps;
    const homes = st.filter((s) => s.t === 'homestage' && s.planet === 'jupiter').map((s) => (s.t === 'homestage' ? `${s.stage}${s.pops ?? ''}` : ''));
    expect(homes).toEqual(['oshi', 'pop4', 'seat4', 'race3', 'skybtn', 'raceland3']);
  });
  const RESIDENTS = ['大根カイザー', 'フリージー', 'ヒポキン', 'ボスG', 'ハットG', 'ロングG', 'クロコパトラ', 'オニモンク', 'MONBAN', '？？？'];
  // story a1c383a6: every planet's resident has a few lines again — Jupiter / Mercury (M-R428 / M-R429 / M-R431 / M-R437,
  // WP2), Mars / Venus (M-R431 / M-R435, WP3); days 8–10 are the fast-forward (M-R460)
  for (const day of [] as number[]) {
    it(`day ${day}: no resident speaks on the planet`, () => {
      // (MISAKO⭐︎'s 「あら、もう観たの。」 before her reveal is the climax, not a resident's talk — M-R407, was MIKIE's)
      const said = STORIES[day].steps.filter((s) => s.t === 'say' && RESIDENTS.includes(s.who) && s.voice !== 'MISAKO⭐︎').map((s) => (s.t === 'say' ? `${s.who}「${s.text}」` : ''));
      expect(said).toEqual([]);
    });
  }
  it('Mars and Venus (M-R435 / M-R458): ヒポキン, the gorillas dubbed by KIMORIN; no MISAKO⭐︎, no star', () => {
    const mars = STORIES[6].steps;
    expect(mars.some((s) => s.t === 'say' && s.who === 'ヒポキン' && s.text === '次は、お前が撮る番だ。')).toBe(true);
    expect(mars.some((s) => s.t === 'say' && s.who === 'MISAKO⭐︎')).toBe(false);
    expect(mars.some((s) => s.t === 'song' || (s.t === 'set' && s.key === 'f_d07_kimorin_star'))).toBe(false);
    const venus = STORIES[7].steps;
    expect(venus.some((s) => s.t === 'say' && s.who === 'ボスG・KIMORIN' && s.text === '俺の名前は、ボスG。')).toBe(true);
    expect(venus.some((s) => s.t === 'say' && s.who === 'ボスG・ハットG・ロングG')).toBe(true);
    expect(venus.some((s) => s.t === 'say' && s.who === 'MIKIE⭐︎DRILL')).toBe(false);
  });
});
