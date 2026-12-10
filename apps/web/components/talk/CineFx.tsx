'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { nextCineTier, type CineTier, type Grade } from '@/lib/talk/cine';

/** a pinned film tier for review captures (`?cinetier=0..3`; headless browsers measure too slow to judge the full look) */
let pinned: number | null | undefined;
export function cinePin(): number | null {
  if (typeof location === 'undefined') return null;
  if (pinned != null) return pinned; // kept once seen: the moon screen tidies its query away
  const v = new URLSearchParams(location.search).get('cinetier');
  pinned = v != null && /^[0-3]$/.test(v) ? Number(v) : null;
  return pinned;
}

/** the stage's film tier, measured live (module-wide: every talk shares what the phone showed it can do) */
let cineState: { fxTier: number; ups: number; floor: number } | null = null;
export function useCineFxTier(active: boolean): number {
  const [t, setT] = useState(() => cineState?.fxTier ?? 0);
  useEffect(() => {
    if (!cineState) {
      const cores = navigator.hardwareConcurrency || 8;
      const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 8;
      const floor = cores <= 4 || mem <= 3 ? 1 : 0;
      cineState = { fxTier: floor, ups: 0, floor };
    }
    setT(cineState.fxTier);
    if (!active) return;
    let raf = 0;
    let t0 = 0;
    let n = 0;
    const tick = (now: number) => {
      if (!t0) t0 = now;
      n++;
      if (now - t0 >= 2000) {
        if (!document.hidden && cineState) {
          cineState = nextCineTier(cineState, (n * 1000) / (now - t0));
          setT(cineState.fxTier);
        }
        t0 = now;
        n = 0;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);
  return t;
}

/** how strong the mood colour is in the sky behind the people (round 2: a hint, never a filter over the picture) */
export const SKY_TINT_MAX = 0.32;
/** the lens' vignette (round 2: minimal, and steady — the same for every mood, so nothing darkens when someone speaks) */
export const VIGNETTE = 0.16;

/**
 * client 2026-12-09 — 映像の質をもう一段上げる: the film layer of the talk's stage, in two parts.
 * Round 2 (client 2026-12-10: 「喋り出すと画面全体が色のぼやがかかったりする」): the mood grade used to lie over the whole
 * stage — a soft-light gradient, a colour wash, an overlay crush and a screen lift right at the speaker's head — and
 * crossfade in each time someone started speaking, so the faces and the picture went hazy. Now:
 *  - `back` (under the people): the mood as a faint tint of the sky only, and the god rays — it can never touch a face
 *    or the words (both are drawn above it)
 *  - `front` (over the people, under the words): the lens glint on a punch, a minimal vignette and grain
 * Gradients, transforms and opacity only; nothing catches the finger.
 */
export function CineFx({ part, grade, tier, rays, flare, x, headY, k, reduced }: { part: 'back' | 'front'; grade: Grade; tier: CineTier; rays: boolean; flare: boolean; x: number; headY: number; k: string; reduced?: boolean }) {
  const s = grade.strength;
  const fade = tier.gradeMotion ? 'opacity 1.6s ease, background 1.6s ease' : undefined;
  const px = `${Math.round(Math.min(0.85, Math.max(0.15, x)) * 100)}%`;
  if (part === 'back')
    return (
      <div aria-hidden className="pointer-events-none absolute inset-0 z-[6] overflow-hidden" data-testid="cine-sky" data-grade={grade.id}>
        <style href="cine-fx" precedence="default">
          {CINE_CSS}
        </style>
        {/* the mood: a faint tint of the sky, fading out well above the heads */}
        <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, ${grade.top} 0%, transparent 42%)`, mixBlendMode: 'soft-light', opacity: Math.min(SKY_TINT_MAX, s * 0.4), transition: fade }} />
        {rays && tier.rays && (
          <div key={`rays-${k}`} className={`cineRays ${reduced ? '' : 'cineRaysMove'}`} style={{ left: px, ['--ray' as string]: grade.lift, opacity: 0.35 + 0.2 * s } as CSSProperties} />
        )}
      </div>
    );
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-[6] overflow-hidden" data-testid="cine-fx" data-grade={grade.id} data-tier={tier.level}>
      <style href="cine-fx" precedence="default">
        {CINE_CSS}
      </style>
      {flare && tier.flare && !reduced && (
        // (round 2: the glint flashes high in the sky, well above the heads — it used to cross the speaker's face)
        <div key={`flare-${k}`} className="cineFlare" style={{ left: px, top: `${Math.round(Math.min(0.12, headY * 0.4) * 100)}%`, opacity: 0.75, ['--fl' as string]: grade.lift } as CSSProperties}>
          <span className="cineStreak" />
          <span className="cineCore" />
          <span className="cineGhost" style={{ ['--gx' as string]: '-120%', ['--gs' as string]: '.6' } as CSSProperties} />
          <span className="cineGhost" style={{ ['--gx' as string]: '-210%', ['--gs' as string]: '.35' } as CSSProperties} />
          <span className="cineGhost cineRing" style={{ ['--gx' as string]: '150%', ['--gs' as string]: '1' } as CSSProperties} />
        </div>
      )}
      {/* the lens: a light vignette at the corners (steady: it does not deepen when someone speaks), and a whisper of grain */}
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 90% 80% at 50% 46%, transparent 62%, rgba(2,3,16,.85) 100%)', opacity: VIGNETTE }} />
      {tier.grain && <div className={`cineGrain ${reduced ? '' : 'cineGrainMove'}`} />}
    </div>
  );
}

// a tiny tile of film grain (SVG turbulence), tiled and nudged a few times a second
const GRAIN = `url("data:image/svg+xml;utf8,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='140' height='140'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 .9 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>").replace(/%2523/g, '%23')}")`;

const CINE_CSS = `
.cineRays { position: absolute; top: -12%; width: min(130%, 820px); height: 92%; transform: translateX(-50%); mix-blend-mode: screen; pointer-events: none;
  background: repeating-conic-gradient(from 166deg at 50% 0%, transparent 0deg 4deg, color-mix(in srgb, var(--ray) 75%, transparent) 5deg 6.5deg, transparent 8deg 13deg),
    repeating-conic-gradient(from 171deg at 46% 0%, transparent 0deg 7deg, color-mix(in srgb, var(--ray) 55%, transparent) 8.5deg 11deg, transparent 13deg 19deg);
  -webkit-mask-image: radial-gradient(ellipse 48% 100% at 50% 0%, #000 0%, rgba(0,0,0,.55) 45%, transparent 82%); mask-image: radial-gradient(ellipse 48% 100% at 50% 0%, #000 0%, rgba(0,0,0,.55) 45%, transparent 82%);
  filter: blur(5px); animation: cineRaysIn 1.1s ease-out both; }
.cineRaysMove { animation: cineRaysIn 1.1s ease-out both, cineRaysSway 7s 1.1s ease-in-out infinite alternate; }
@keyframes cineRaysIn { from { opacity: 0; } }
@keyframes cineRaysSway { from { transform: translateX(-50%) rotate(-2.5deg); } to { transform: translateX(-50%) rotate(2.5deg); } }
.cineFlare { position: absolute; width: 0; height: 0; mix-blend-mode: screen; pointer-events: none; animation: cineFlare 1.15s .12s ease-out both; }
.cineStreak { position: absolute; left: -46vw; top: -2px; width: 92vw; height: 4px; border-radius: 4px; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--fl) 100%, #fff) 40%, #fff 50%, color-mix(in srgb, var(--fl) 100%, #fff) 60%, transparent); filter: blur(1.5px); }
.cineCore { position: absolute; left: -26px; top: -26px; width: 52px; height: 52px; border-radius: 50%; background: radial-gradient(circle, #fff 0 12%, color-mix(in srgb, var(--fl) 100%, #fff) 30%, transparent 70%); }
.cineGhost { position: absolute; left: -14px; top: -14px; width: 28px; height: 28px; border-radius: 50%; transform: translateX(var(--gx)) scale(var(--gs)); background: radial-gradient(circle, color-mix(in srgb, var(--fl) 60%, transparent), transparent 70%); }
.cineRing { background: none; border: 1.5px solid color-mix(in srgb, var(--fl) 70%, transparent); width: 46px; height: 46px; left: -23px; top: -23px; }
@keyframes cineFlare { 0% { opacity: 0; transform: scaleX(.3); } 22% { opacity: 1; transform: none; } 100% { opacity: 0; transform: scaleX(1.25); } }
.cineGrain { position: absolute; inset: -20%; background-image: ${GRAIN}; opacity: .035; mix-blend-mode: overlay; pointer-events: none; }
.cineGrainMove { animation: cineGrain .9s steps(5) infinite; }
@keyframes cineGrain { 0% { transform: translate(0,0); } 20% { transform: translate(-3%,2%); } 40% { transform: translate(2%,-3%); } 60% { transform: translate(-1%,3%); } 80% { transform: translate(3%,1%); } 100% { transform: translate(0,0); } }
@media (prefers-reduced-motion: reduce) { .cineRaysMove, .cineGrainMove, .cineFlare { animation: none !important; } .cineFlare { display: none; } }
`;
