import { describe, expect, it } from 'vitest';
import { STILL_AMBIENT } from '@/lib/story/ambient';
import { STORIES } from './stories';

/**
 * Client 2026-12-03 (「背景が昔の惑星だったり昔の月の背景が使われていることが多い……最新の背景になっているか、ちゃんと
 * ふさわしい背景かのチェックを入れといてほしい」): every still of days 3–11 is a place that day goes to — the Moon (the
 * great hall, {bati}'s chat), the rocket in space, or that day's planet (day 11: the Earth and the Sun) — and none of
 * the retired backgrounds comes back. A new still needs its place in lib/story/ambient.ts STILL_AMBIENT.
 */
const PLANET_OF_DAY: Record<number, string[]> = {
  3: ['saturn'],
  4: ['jupiter'],
  5: ['mercury'],
  6: ['mars'],
  7: ['venus'],
  // M-R460: days 8–10 are the fast-forward now (lib/onboarding/fast.test.ts checks its pictures)
  11: ['earth', 'sun'],
};
/** backgrounds no longer used (an old Moon, pictures that did not fit their scene) */
const RETIRED = new Set([
  's/moon-surface',
  's/moon-temple',
  // client 2026-12-11: the old white-interior Moon temple anywhere — the new temple (blue starry floor) only
  's/d2-moon-in',
  's/moon-altar',
  's/moon-night',
  's/moon-wall-light-2',
  's/moon-monban-screen-1',
  // still painted in the old white room and no longer played by any step (the bed stills nowing / sleep / awake2 were
  // repainted in the new temple, client 2026-12-11); kept out so none comes back
  's/d2-moon-kimorin',
  's/d2-moon-kimorin-squint',
  's/d2-moon-kimorin-half',
  's/d2-moon-kimorin-v1',
  's/d2-moon-bed',
  's/d2-moon-bed-awake',
  // the arrivals of before that did not fit (Venus a Saturn-like record, Neptune a floating island…): s/arr-* now
  's/venus-stage',
  's/pluto-plain',
  's/neptune-town',
  's/uranus-field',
]);

const stillsOf = (day: number) => {
  const out: { image: string; scene: string }[] = [];
  let scene = '';
  for (const s of STORIES[day].steps) {
    if (s.t === 'scene') scene = s.id;
    if ((s.t === 'still' || s.t === 'arrive') && s.image) out.push({ image: s.image, scene });
  }
  return out;
};

describe('the backgrounds of days 3–11 fit their day (client 2026-12-03)', () => {
  for (const day of Object.keys(PLANET_OF_DAY).map(Number)) {
    it(`day ${day}: the Moon, the rocket in space, or ${PLANET_OF_DAY[day].join(' / ')}; nothing retired`, () => {
      const allowed = new Set(['moon', 'space', ...PLANET_OF_DAY[day]]);
      for (const { image, scene } of stillsOf(day)) {
        expect(RETIRED.has(image), `${scene}: ${image} is retired`).toBe(false);
        const place = STILL_AMBIENT[image.replace(/^s\//, '')]?.planet;
        expect(place, `${scene}: ${image} has no place in STILL_AMBIENT`).toBeTruthy();
        expect(allowed.has(place!), `${scene}: ${image} is on ${place}, not a place of day ${day}`).toBe(true);
      }
    });
  }
});
