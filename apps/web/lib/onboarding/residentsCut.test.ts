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
  // M-R428 / M-R429 / M-R431 / M-R437 (story a1c383a6): Jupiter's and Mercury's residents speak again (their names, the
  // guide through the play); only the taps of a work stay wordless
  for (const day of [6, 7, 8, 9, 10]) {
    it(`day ${day}: no resident speaks on the planet`, () => {
      // (MISAKO⭐︎'s 「あら、もう観たの。」 before her reveal is the climax, not a resident's talk — M-R407, was MIKIE's)
      const said = STORIES[day].steps.filter((s) => s.t === 'say' && RESIDENTS.includes(s.who) && s.voice !== 'MISAKO⭐︎').map((s) => (s.t === 'say' ? `${s.who}「${s.text}」` : ''));
      expect(said).toEqual([]);
    });
  }
  it('Mars keeps its climax: the MV, MISAKO⭐︎ (M-R407), KIMORIN⭐︎', () => {
    const st = STORIES[6].steps;
    expect(st.some((s) => s.t === 'song' && s.id === 'misako')).toBe(true);
    expect(st.some((s) => s.t === 'say' && s.who === 'MISAKO⭐︎' && s.text === 'KIMORIN⭐︎。ほら、売れそうになった。')).toBe(true);
    expect(st.some((s) => s.t === 'set' && s.key === 'f_d07_kimorin_star')).toBe(true);
    expect(st.some((s) => s.t === 'say' && s.text.startsWith('次は、あんたの番よ'))).toBe(true);
  });
});
