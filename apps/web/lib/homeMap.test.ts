import { HOME_MAP_ORDER, ORBIT_ORDER } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { planetLockOf } from '@/components/PlanetLock';
import en from '@/lib/i18n/en';
import ja from '@/lib/i18n/ja';
import { homeMapPlaces, MAP_EARTH, MAP_MIN_TAP_PX } from './homeMap';

// the stage's width on the two phones the client checks (components/SolarSystem.tsx: min(100vw − 24px, 100svh − 210px, 620px))
const PHONES = { '360×740': Math.min(360 - 24, 740 - 210, 620), '390×844': Math.min(390 - 24, 844 - 210, 620) };

type Box = { who: string; l: number; t: number; r: number; b: number };
const overlap = (a: Box, b: Box) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
const clamp = (lo: number, v: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** a generous width for a label: full-width characters 1em, the rest 0.62em */
const textW = (s: string, font: number) => [...s].reduce((w, c) => w + (/[　-鿿＀-￯]/.test(c) ? 1 : 0.62) * font, 0);

/** the boxes a place takes on screen (px): its tap area / sphere (+ Saturn's ring) and its label under it, as SolarSystem draws them */
function boxes(W: number, names: Record<string, { name: string }>, locked: (id: string) => string | null): Box[] {
  const cq = W / 100;
  const out: Box[] = [];
  const places = [{ id: 'earth' as const, x: 50, y: 50, sizePct: MAP_EARTH }, ...homeMapPlaces()];
  for (const p of places) {
    const d = (p.sizePct * W) / 100;
    const tap = Math.max(d, MAP_MIN_TAP_PX);
    const note = p.id === 'earth' ? null : locked(p.id);
    const font = note ? clamp(9, 2.6 * cq, 13) : clamp(10, (p.id === 'earth' ? 3.8 : 3.1) * cq, p.id === 'earth' ? 18 : 15);
    const labelH = note ? font * 1.25 * 2 + 0.6 * cq : font * 1.5 + 0.6 * cq;
    const labelW = Math.max(textW(names[p.id].name, font), note ? textW(note, font * 0.85) : 0) + 3.2 * cq + (note ? 0 : 0.8 * font);
    const h = tap + 1.2 * cq + labelH; // the whole place is centred on (x, y)
    const cx = (p.x * W) / 100;
    const top = (p.y * W) / 100 - h / 2;
    const ring = p.id === 'saturn' ? d * 1.75 : 0;
    out.push({ who: p.id, l: cx - Math.max(tap, ring) / 2, r: cx + Math.max(tap, ring) / 2, t: top, b: top + tap });
    // a locked label is nudged inward at the edges (translateX by (15 − x) × 2 % of its width)
    const nudge = note && p.x < 15 ? ((15 - p.x) * 2 * labelW) / 100 : note && p.x > 85 ? (-(p.x - 85) * 2 * labelW) / 100 : 0;
    out.push({ who: `${p.id} label`, l: cx - labelW / 2 + nudge, r: cx + labelW / 2 + nudge, t: top + tap + 1.2 * cq, b: top + h });
  }
  return out;
}

describe('the home map (client decision 2026-11-29: Pluto on the map)', () => {
  it('has nine places: the Moon at 12 o’clock, then clockwise Saturn … Neptune, Pluto — every 40°', () => {
    expect(HOME_MAP_ORDER).toEqual(['moon', 'saturn', 'jupiter', 'mercury', 'venus', 'mars', 'uranus', 'neptune', 'pluto']);
    expect(HOME_MAP_ORDER.slice(0, 8)).toEqual(ORBIT_ORDER);
    const places = homeMapPlaces();
    expect(places.map((p) => p.angle)).toEqual([0, 40, 80, 120, 160, 200, 240, 280, 320]);
    expect(places[0]).toMatchObject({ id: 'moon', x: 50, route: '/moon' });
    expect(places[0].y).toBeCloseTo(12);
    const pluto = places.find((p) => p.id === 'pluto')!;
    expect(pluto.route).toBe('/pluto');
    // between Neptune (left) and the Moon: the upper left
    expect(pluto.x).toBeLessThan(50);
    expect(pluto.y).toBeLessThan(50);
  });

  it('every place has its name on the map, in Japanese and English', () => {
    for (const id of HOME_MAP_ORDER) {
      expect(ja.planets[id].name).toBeTruthy();
      expect(en.planets[id].name).toBeTruthy();
    }
    expect(ja.planets.pluto.name).toBe('冥王星');
    expect(en.planets.pluto.name).toBe('Pluto');
  });

  for (const [phone, W] of Object.entries(PHONES)) {
    for (const [lang, names] of [['ja', ja.planets], ['en', en.planets]] as const) {
      for (const state of ['open', 'outer three locked'] as const) {
        it(`fits a ${phone} phone without overlap (${lang}, ${state})`, () => {
          const bs = boxes(W, names, (id) => (state === 'open' ? null : planetLockOf(id, 7).locked ? planetLockOf(id, 7).note : null));
          for (const b of bs) {
            // inside the stage (the page has 12px on each side more)
            expect(b.l, b.who).toBeGreaterThanOrEqual(-12);
            expect(b.r, b.who).toBeLessThanOrEqual(W + 12);
          }
          for (let i = 0; i < bs.length; i++)
            for (let j = i + 1; j < bs.length; j++) {
              const [a, b] = [bs[i], bs[j]];
              if (a.who.split(' ')[0] === b.who.split(' ')[0]) continue;
              expect(overlap(a, b), `${a.who} × ${b.who}`).toBe(false);
            }
        });
      }
    }
  }

  it('every place is at least 44px to tap and its name at least 10px (9px for a locked note line)', () => {
    for (const W of Object.values(PHONES)) {
      for (const p of homeMapPlaces()) expect(Math.max((p.sizePct * W) / 100, MAP_MIN_TAP_PX)).toBeGreaterThanOrEqual(44);
      expect(clamp(10, 3.1 * (W / 100), 15)).toBeGreaterThanOrEqual(10);
    }
  });

  it('Pluto keeps the lock of its page: shut before day 8 of the journey, open from it and after the journey — Ordered or not', () => {
    expect(planetLockOf('pluto', 7)).toEqual({ locked: true, note: '旅の8日目にひらく' });
    expect(planetLockOf('pluto', 8).locked).toBe(false);
    expect(planetLockOf('pluto', 12).locked).toBe(false); // the map shows from day 12 (HomeGate): the journey is done
    expect(planetLockOf('pluto', null).locked).toBe(false);
    // decision C (M-R460): Neptune and Uranus open with it, on day 8 (the fast-forward passes all three)
    expect(planetLockOf('neptune', 7)).toEqual({ locked: true, note: '旅の8日目にひらく' });
    expect(planetLockOf('uranus', 8).locked).toBe(false);
  });
});
