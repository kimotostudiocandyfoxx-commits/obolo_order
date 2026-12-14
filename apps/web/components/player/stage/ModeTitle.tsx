'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { KIT_CSS, ScaledStroke, playSe, useUiTokens } from '@/components/brushui';
import { pick } from '@/lib/brushui/sprites';
import { BRUSH_FACE, PLAIN_FACE, uiVars } from '@/lib/brushui/tokens';
import { uiScale } from '@/lib/planetTemplate/viewport';
import { MODE_TITLE_MS, modeTitleOf, type ModeKind } from '@/lib/player/modeTitles';

/**
 * Client 2026-12-08 (クオリティの提案6): the mode's title, big for ~2 s as a show or a ride starts in one of its modes.
 * Stage 1 of the polish (client 2026-12-14, C5: every planet opened its shows its own way — Mars a glowing neon magic
 * circle, Venus a plate, Jupiter bare letters): one brush title for every planet — a wide slash of the planet's night ink
 * painted in from the left, the title in the brush face on it, the small line over it, a light stroke under it, then it
 * lifts off to the right. Ink only (no glow, no ring). Above the show (in the fullscreen element when one is up, else the
 * page), never catching a tap. Reduced motion: it shows and hides.
 */
export function ModeTitle({ planet, mode, onDone }: { planet: string; mode: ModeKind; onDone?: () => void }) {
  const t = modeTitleOf(planet, mode);
  const tk = useUiTokens();
  const [gone, setGone] = useState(false);
  const [out, setOut] = useState(false);
  useEffect(() => {
    if (t) playSe('transition');
    const o = setTimeout(() => setOut(true), MODE_TITLE_MS - 320);
    const k = setTimeout(() => (setGone(true), onDone?.()), MODE_TITLE_MS);
    return () => (clearTimeout(o), clearTimeout(k));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // the show may go fullscreen a moment after it opens: follow it into its fullscreen element (else it would be hidden)
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const at = () => setHost((document.fullscreenElement as HTMLElement | null) ?? document.body);
    at();
    document.addEventListener('fullscreenchange', at);
    document.addEventListener('webkitfullscreenchange', at);
    return () => {
      document.removeEventListener('fullscreenchange', at);
      document.removeEventListener('webkitfullscreenchange', at);
    };
  }, []);
  if (!t || gone || !host) return null;
  const band = 132;
  // the title on one line in the band (a long one shrinks): ~0.62 of the band's width at most
  const fs = `min(calc(34px * var(--bu, 1)), calc(70vw / ${Math.max(4, t.title.length)}))`;
  return createPortal(
    <div data-testid="mode-title" data-mode={t.id} aria-live="polite" style={{ position: 'fixed', inset: 0, zIndex: 1020, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', ...(uiVars(tk, scaleNow()) as CSSProperties) }}>
      <style href="brushui-kit" precedence="default">
        {KIT_CSS}
      </style>
      <div className={out ? 'bu-ink-out' : 'bu-ink-in'} style={{ position: 'relative', width: 'min(116vw, 980px)', transform: 'rotate(-4deg)', animationDuration: out ? '300ms' : '460ms' }}>
        <div style={{ position: 'relative', height: `calc(${band}px * var(--bu, 1))` }}>
          <ScaledStroke sprite={pick('slab', t.id)} colour={tk.ink} h={band} opacity={0.95} />
        </div>
        <div style={{ position: 'absolute', left: '16%', right: '10%', bottom: `calc(-10px * var(--bu, 1))`, height: `calc(24px * var(--bu, 1))` }}>
          <ScaledStroke sprite={pick('band', `${t.id}-under`)} colour={tk.light} h={24} opacity={0.92} />
        </div>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: `calc(2px * var(--bu, 1))`, transform: 'rotate(4deg)' }}>
          <span style={{ fontFamily: PLAIN_FACE, fontWeight: 700, fontSize: 'calc(12px * var(--bu, 1))', letterSpacing: '0.3em', paddingLeft: '0.3em', color: tk.textDim }}>{t.sub}</span>
          <span style={{ fontFamily: BRUSH_FACE, fontSize: fs, lineHeight: 1.15, letterSpacing: '0.08em', color: tk.text, WebkitTextStroke: `0.04em ${tk.text}`, whiteSpace: 'nowrap' }}>{t.title}</span>
        </div>
      </div>
    </div>,
    host,
  );
}

/** the kit's size scale at this moment (the title is a portal: it may sit outside the BrushUi root's box) */
function scaleNow(): number {
  return typeof window === 'undefined' ? 1 : uiScale(window.innerWidth, window.innerHeight);
}
