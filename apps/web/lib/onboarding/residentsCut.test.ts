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
  for (const day of [4, 5, 6, 7, 8, 9, 10]) {
    it(`day ${day}: no resident speaks on the planet`, () => {
      // (MIKIE's 「あら、もう出たの。」 before her reveal is the climax, not a resident's talk)
      const said = STORIES[day].steps.filter((s) => s.t === 'say' && RESIDENTS.includes(s.who) && s.voice !== 'MIKIE⭐︎DRILL').map((s) => (s.t === 'say' ? `${s.who}「${s.text}」` : ''));
      expect(said).toEqual([]);
    });
  }
  it('Mars keeps its climax: the MV, MIKIE, KIMORIN⭐︎', () => {
    const st = STORIES[6].steps;
    expect(st.some((s) => s.t === 'song' && s.id === 'mikie-drill')).toBe(true);
    expect(st.some((s) => s.t === 'set' && s.key === 'f_d07_kimorin_star')).toBe(true);
    expect(st.some((s) => s.t === 'say' && s.text.startsWith('次は、あんたの番よ'))).toBe(true);
  });
});
