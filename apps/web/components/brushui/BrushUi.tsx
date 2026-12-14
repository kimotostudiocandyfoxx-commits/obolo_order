'use client';

import { createContext, useContext, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { BRUSH_FONT_HREF } from '@/components/talk/BrushLyric';
import { preloadSe } from '@/lib/brushui/sound';
import { uiTokens, uiVars, type UiPlanet, type UiTokens } from '@/lib/brushui/tokens';
import { uiScale } from '@/lib/planetTemplate/viewport';

/**
 * The brush UI kit's root (client 2026-12-14: 全惑星を本番レベルに). Wrap a screen once:
 *   <BrushUi planet="mars">…<InkButton>中に入る</InkButton>…</BrushUi>
 * It sets the planet's ink colours (lib/brushui/tokens) and the size scale (--bu: 1 on a 390×844 phone, ≈1.45 on an iPad,
 * lib/planetTemplate/viewport uiScale — a big screen is not a tiny UI in the middle of a huge painting), loads the brush
 * font once and the kit's sounds ahead. Every part of the kit reads them from here (CSS var(--bu-…)).
 */
const Ctx = createContext<UiTokens>(uiTokens('moon'));
export const useUiTokens = () => useContext(Ctx);

export function useUiScale(): number {
  const [s, setS] = useState(1);
  useEffect(() => {
    const f = () => setS(uiScale(window.innerWidth, window.innerHeight));
    f();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return s;
}

export function BrushUi({ planet = 'moon', children, className, style }: { planet?: UiPlanet; children: ReactNode; className?: string; style?: CSSProperties }) {
  const t = useMemo(() => uiTokens(planet), [planet]);
  const scale = useUiScale();
  useEffect(() => preloadSe(), []);
  return (
    <Ctx.Provider value={t}>
      <link rel="stylesheet" href={BRUSH_FONT_HREF} precedence="default" />
      <style href="brushui-kit" precedence="default">
        {KIT_CSS}
      </style>
      <div className={className} style={{ ...(uiVars(t, scale) as CSSProperties), ...style }} data-brushui={planet}>
        {children}
      </div>
    </Ctx.Provider>
  );
}

/**
 * The kit's shared CSS: the press (an instant sink under the finger), the ink-in of anything that appears (a reveal from
 * the left with a soft bristle edge, never a plain fade or a pop), the press splash and the reduced-motion fallbacks.
 */
export const KIT_CSS = `
[data-brushui] { -webkit-tap-highlight-color: transparent; }
.bu-press { transition: transform 90ms cubic-bezier(.3,.7,.4,1), filter 90ms; will-change: transform; touch-action: manipulation; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.bu-press[data-down="1"] { transform: scale(.94); filter: brightness(1.12); transition-duration: 40ms; }
.bu-press:focus-visible { outline: 2px solid var(--bu-light); outline-offset: 3px; border-radius: 12px; }
.bu-press[aria-disabled="true"] { filter: grayscale(.6) brightness(.8); }
@keyframes bu-ink-in { from { clip-path: inset(-20% 100% -20% -6%); } to { clip-path: inset(-20% -6% -20% -6%); } }
@keyframes bu-ink-out { from { clip-path: inset(-20% -6% -20% -6%); opacity: 1; } to { clip-path: inset(-20% -6% -20% 100%); opacity: .4; } }
@keyframes bu-rise { from { transform: translateY(calc(10px * var(--bu, 1))); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes bu-splash { 0% { transform: translate(-50%, -50%) rotate(var(--r)) scale(.2); opacity: 1; } 70% { opacity: .9; } 100% { transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))) rotate(calc(var(--r) + 40deg)) scale(1); opacity: 0; } }
@keyframes bu-spin { to { transform: rotate(360deg); } }
@keyframes bu-breathe { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.035); } }
@keyframes bu-nudge { 0%, 100% { transform: translate(0, 0); } 50% { transform: translate(var(--nx, 0), var(--ny, 6px)); } }
.bu-ink-in { animation: bu-ink-in 360ms cubic-bezier(.2,.8,.2,1) both; }
.bu-ink-out { animation: bu-ink-out 260ms cubic-bezier(.5,0,.8,.4) both; }
.bu-rise { animation: bu-rise 320ms cubic-bezier(.2,.8,.2,1) both; }
@media (prefers-reduced-motion: reduce) {
  .bu-ink-in, .bu-rise { animation: none; }
  .bu-ink-out { animation: none; opacity: 0; }
  .bu-press, .bu-press[data-down="1"] { transition: none; transform: none; }
  .bu-anim { animation: none !important; }
}
`;
