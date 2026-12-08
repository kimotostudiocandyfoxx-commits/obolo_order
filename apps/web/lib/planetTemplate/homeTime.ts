import type { HomePlanet, TimeOfDay } from '@obolo/shared';
import { useEffect, useState, type CSSProperties } from 'react';
import { realTimeOfDay } from '@/lib/bati/showBati';
import type { SetLayout } from './homeSet';
import TOD from '../../public/planets/home-set/tod.json';

/**
 * Client 2026-12-08, step 4 (時間帯): the homes follow the real time — 「現実世界が昼だったらどの惑星も全部昼…夜になったらど
 * この惑星も全部夜」 — in four bands (朝 5–10 · 昼 10–16 · 夕 16–19 · 夜 19–5, realTimeOfDay), every planet in the same band.
 * Each stage-set home (homeSet.ts) is painted in one band already (NATIVE); the other three are the same plate relit in
 * place (scripts/home-set/mk-tod-queue.py → public/planets/home-set/tod/<planet>-<p|w>-<band>.webp, listed in tod.json).
 * The seat, the vehicle and your place keep their painted cut-outs, relit on the page by a wash clipped to their own shape
 * (objectLight). Bati's 「夜にして」 sets the band for the visit (showBati setShowTime) — the homes follow it too.
 * Nights are never scary (the client's rule): the painted nights are lit and glowing.
 */
export const HOME_NATIVE: Record<HomePlanet, TimeOfDay> = {
  saturn: 'day',
  jupiter: 'day',
  mercury: 'night',
  mars: 'night',
  venus: 'evening',
  neptune: 'day',
  pluto: 'night',
  uranus: 'day',
} as Record<HomePlanet, TimeOfDay>;

export const BANDS: readonly TimeOfDay[] = ['morning', 'day', 'evening', 'night'];

type Painted = Partial<Record<HomePlanet, Partial<Record<SetLayout, TimeOfDay[]>>>>;
const PAINTED = TOD as unknown as Painted;

/** the band a home shows: Bati's choice for the visit, else the real time */
export const homeBand = (real: TimeOfDay, override: TimeOfDay | null): TimeOfDay => override ?? real;

/** whether this home has a picture in this band (its own band, or a relit one) */
export const hasBand = (planet: HomePlanet, lay: SetLayout, band: TimeOfDay) =>
  band === HOME_NATIVE[planet] || !!PAINTED[planet]?.[lay]?.includes(band);

/** the plate for the band (the native plate when that band is not painted) */
export function setBackgroundAt(planet: HomePlanet, lay: SetLayout, band: TimeOfDay): string {
  if (band !== HOME_NATIVE[planet] && PAINTED[planet]?.[lay]?.includes(band)) return `/planets/home-set/tod/${planet}-${lay}-${band}.webp`;
  return `/planets/home-set/${planet}-${lay}.webp`;
}

/**
 * the light on the three cut-outs in a band they were not painted in: a wash clipped to the thing's own shape (an overlay
 * masked by the same picture — no canvas filter) plus a small brightness change. null: as painted.
 */
export interface ObjectLight {
  wash: string;
  blend: CSSProperties['mixBlendMode'];
  alpha: number;
  filter?: string;
}
export function objectLight(planet: HomePlanet, band: TimeOfDay): ObjectLight | null {
  const from = HOME_NATIVE[planet];
  if (band === from) return null;
  if (band === 'night') {
    // moonlit and blue, never black (their own lamps and the glow behind them stay warm)
    return { wash: planet === 'neptune' ? 'rgb(70,170,200)' : 'rgb(96,104,200)', blend: 'multiply', alpha: 0.42, filter: 'saturate(.92)' };
  }
  if (band === 'evening') return { wash: 'rgb(255,128,92)', blend: 'soft-light', alpha: 0.55, filter: from === 'night' ? 'brightness(1.08)' : undefined };
  if (band === 'morning') return { wash: 'rgb(255,196,170)', blend: 'soft-light', alpha: 0.42, filter: from === 'night' ? 'brightness(1.14) saturate(1.04)' : undefined };
  // day: painted at night or at sunset → lifted into daylight
  return { wash: 'rgb(255,250,236)', blend: 'soft-light', alpha: 0.4, filter: from === 'night' ? 'brightness(1.18) saturate(1.06)' : 'brightness(1.06)' };
}

/**
 * the real band, kept fresh while the app is open (a check each minute) — the home crossfades when it turns.
 * `now` lets a test (or ?tod=night) pin it.
 */
export function useRealBand(pin?: TimeOfDay | null): TimeOfDay {
  const [band, setBand] = useState<TimeOfDay>(() => pin ?? realTimeOfDay());
  useEffect(() => {
    if (pin) {
      setBand(pin);
      return;
    }
    setBand(realTimeOfDay());
    const id = setInterval(() => setBand(realTimeOfDay()), 60_000);
    return () => clearInterval(id);
  }, [pin]);
  return band;
}

/** a band pinned by the address (?tod=morning|day|evening|night) — for checking each band on a device */
export function pinnedBand(search: string | null | undefined): TimeOfDay | null {
  const m = /[?&]tod=(morning|day|evening|night)\b/.exec(search ?? '');
  return (m?.[1] as TimeOfDay | undefined) ?? null;
}
