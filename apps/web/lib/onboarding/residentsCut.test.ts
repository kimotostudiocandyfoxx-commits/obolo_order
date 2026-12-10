import { describe, expect, it } from 'vitest';
import { STORIES } from './stories';

/** client 2026-12-03: Jupiter like Saturn (six taps → ▶ starts the showtime); no resident talk on arrival or on taps (days 4–10) */
describe('days 4–10: straight to the home, no resident talk (client 2026-12-03)', () => {
  it('Jupiter: six taps, then only ▶ — the showtime — then the sky', () => {
    const st = STORIES[4].steps;
    const homes = st.filter((s) => s.t === 'homestage' && s.planet === 'jupiter').map((s) => (s.t === 'homestage' ? `${s.stage}${s.pops ?? ''}` : ''));
    expect(homes).toEqual(['oshi', 'pop6', 'play6', 'pinch', 'land']);
  });
  const RESIDENTS = ['大根カイザー', 'フリージー', 'ヒポキン', 'ボスG', 'ハットG', 'ロングG', 'クロコパトラ', 'オニモンク', 'MONBAN', '？？？'];
  // story plan WP3 (M-R431 / M-R435): Mars and Venus have their residents' few lines back (welcome, the seat, the ride);
  // M-R460: days 8–10 are the fast-forward (MONBAN on the wall is not a resident's talk on a planet)
  for (const day of [4, 5]) {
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
