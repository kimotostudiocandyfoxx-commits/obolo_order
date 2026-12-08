'use client';

import type { CSSProperties } from 'react';
import type { HomePlanet, ShowMood, TimeOfDay } from '@obolo/shared';

/**
 * Client 2026-12-08 (バティに「夜にして」「アゲて」): the look over a show — the time of day and the mood — as light
 * layers above the show's own picture (no canvas filter, nothing redrawn): a soft-light wash for the colour, a few
 * twinkles (night: stars / Neptune's glowing plankton; up: rising sparkles). The nights are magical, never scary (the
 * client's rule): blue and lit, not dark. Painted day/night pictures come in step 4; this is the stand-in and the hook.
 */

type Wash = { bg: string; blend: CSSProperties['mixBlendMode']; alpha: number };

const TIME_WASH: Record<TimeOfDay, Wash> = {
  morning: { bg: 'linear-gradient(180deg, rgba(255,206,160,.9), rgba(255,236,214,.5) 55%, rgba(255,250,240,.2))', blend: 'soft-light', alpha: 0.55 },
  day: { bg: 'linear-gradient(180deg, rgba(255,255,236,.9), rgba(255,255,255,.4))', blend: 'soft-light', alpha: 0.5 },
  evening: { bg: 'linear-gradient(180deg, rgba(255,110,80,.95), rgba(255,170,90,.7) 50%, rgba(150,70,160,.6))', blend: 'soft-light', alpha: 0.85 },
  night: { bg: 'linear-gradient(180deg, rgba(70,90,200,.95), rgba(90,70,190,.8) 60%, rgba(60,80,170,.8))', blend: 'multiply', alpha: 0.58 },
};

/** a planet whose night is its own (Neptune: teal and glowing, not black) */
const NIGHT_OF: Partial<Record<HomePlanet, Wash>> = {
  neptune: { bg: 'linear-gradient(180deg, rgba(90,190,230,.95), rgba(60,150,210,.85))', blend: 'multiply', alpha: 0.46 },
  pluto: { bg: 'linear-gradient(180deg, rgba(110,120,220,.95), rgba(120,100,210,.85))', blend: 'multiply', alpha: 0.4 },
};

const MOOD_WASH: Record<ShowMood, Wash> = {
  up: { bg: 'radial-gradient(ellipse at 50% 60%, rgba(255,120,190,.9), rgba(255,190,90,.6) 60%, rgba(255,90,160,.5))', blend: 'soft-light', alpha: 0.62 },
  chill: { bg: 'linear-gradient(180deg, rgba(110,150,255,.9), rgba(120,200,230,.7))', blend: 'soft-light', alpha: 0.5 },
};

export const LOOK_KEYFRAMES = `
@keyframes showLookRise { from { transform: translateY(0) } to { transform: translateY(-50%) } }
@keyframes showLookTwinkle { 0%,100% { opacity: .55 } 50% { opacity: 1 } }
@media (prefers-reduced-motion: reduce) { [data-look-anim] { animation: none !important } }
`;

const dots = (c: string, n: number, seed: number) =>
  Array.from({ length: n }, (_, i) => {
    const x = (Math.sin(i * 12.9898 + seed) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233 + seed * 3) * 12543.123) % 1;
    const r = 1 + ((i * 7) % 3);
    return `radial-gradient(${r}px ${r}px at ${(Math.abs(x) * 100).toFixed(1)}% ${(Math.abs(y) * 100).toFixed(1)}%, ${c}, transparent)`;
  }).join(',');

/**
 * step 4 (時間帯): a show keeps its planet's own best time (SHOW_TIME) — only nudged toward the real band, a quarter of the
 * wash, when nobody asked Bati for a time
 */
const SHOW_TIME: Record<HomePlanet, TimeOfDay> = {
  saturn: 'day', jupiter: 'day', mercury: 'night', mars: 'night', venus: 'evening', neptune: 'day', pluto: 'night', uranus: 'day',
} as Record<HomePlanet, TimeOfDay>;
export const NUDGE = 0.28;

export function ShowLookLayer({ planet, mood, time, nudge = null }: { planet: HomePlanet; mood: ShowMood | null; time: TimeOfDay | null; nudge?: TimeOfDay | null }) {
  const soft = !time && nudge && nudge !== SHOW_TIME[planet] ? nudge : null;
  if (!mood && !time && !soft) return null;
  const tb = time ?? soft;
  const tw0 = tb ? (tb === 'night' ? (NIGHT_OF[planet] ?? TIME_WASH.night) : TIME_WASH[tb]) : null;
  const tw = tw0 && soft ? { ...tw0, alpha: tw0.alpha * NUDGE } : tw0;
  const mw = mood ? MOOD_WASH[mood] : null;
  const night = time === 'night';
  const starC = planet === 'neptune' ? 'rgba(140,255,240,.95)' : 'rgba(255,255,255,.95)';
  // each layer is its own fixed element right in the page (a blend only reaches the show beneath from the top level)
  const fix = (z: number): CSSProperties => ({ position: 'fixed', inset: 0, zIndex: z, pointerEvents: 'none' });
  // data-show-over: kept visible where a show hides the rest of the page (body[data-race-cover])
  return (
    <>
      <style>{LOOK_KEYFRAMES}</style>
      {tw && <div aria-hidden data-show-over="" data-testid="show-look-time" data-time={tb ?? ''} data-nudge={soft ? '1' : undefined} style={{ ...fix(1003), background: tw.bg, mixBlendMode: tw.blend, opacity: tw.alpha, transition: 'opacity .8s' }} />}
      {mw && <div aria-hidden data-show-over="" data-testid="show-look-mood" data-mood={mood ?? ''} style={{ ...fix(1003), background: mw.bg, mixBlendMode: mw.blend, opacity: mw.alpha, transition: 'opacity .8s' }} />}
      {mood === 'chill' && <div aria-hidden data-show-over="" style={{ ...fix(1003), background: 'radial-gradient(ellipse at 50% 50%, transparent 55%, rgba(10,20,50,.28) 100%)' }} />}
      {night && <div aria-hidden data-show-over="" data-look-anim style={{ ...fix(1003), bottom: '45%', backgroundImage: dots(starC, 26, 3), animation: 'showLookTwinkle 3.2s ease-in-out infinite' }} />}
      {mood === 'up' && (
        <div aria-hidden data-show-over="" style={{ ...fix(1003), overflow: 'hidden' }}>
          <div data-look-anim style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '200%', backgroundImage: dots('rgba(255,236,150,.95)', 22, 9) + ',' + dots('rgba(255,150,210,.9)', 18, 17), backgroundSize: '100% 50%', animation: 'showLookRise 9s linear infinite' }} />
        </div>
      )}
    </>
  );
}
