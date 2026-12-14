'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { haptic } from '@/lib/brushui/haptics';
import { playSe } from '@/lib/brushui/sound';
import { family, pick } from '@/lib/brushui/sprites';
import { BRUSH_FACE, PLAIN_FACE } from '@/lib/brushui/tokens';
import { useUiTokens } from './BrushUi';
import { ScaledStroke } from './InkButton';
import { InkSprite } from './InkStroke';

/**
 * The ink cut-in (client 2026-12-14: UFO をタップしたらカットインが入り内容を説明する — and every planet's big moments):
 * one wide brush slash across the screen at a slant, painted from left to right with a palette knife riding its leading
 * edge and a few ink stars thrown off, the title in the brush face, a line under it, a picture on the side if given.
 * It holds (`ms`), then lifts off to the right; a tap anywhere skips it. Ink only — no glow, no flash.
 *   <InkCutIn run={n} title="ミナト★の新作" sub="火星のシアターで上映中" image="/…/bust.webp" onDone={…} />
 * Each new `run` plays it once. prefers-reduced-motion: it simply shows and hides.
 */
export function InkCutIn({ run, title, sub, image, ms = 2200, tone = 'ink', onDone, children }: { run: number; title: ReactNode; sub?: ReactNode; image?: string; ms?: number; tone?: 'ink' | 'light'; onDone?: () => void; children?: ReactNode }) {
  const t = useUiTokens();
  const [phase, setPhase] = useState<'off' | 'in' | 'out'>('off');
  const done = useRef(onDone);
  done.current = onDone;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    if (!run) return;
    playSe('cutin');
    haptic('confirm');
    setPhase('in');
    const clear = () => timers.current.forEach(clearTimeout);
    clear();
    timers.current = [setTimeout(() => setPhase('out'), ms), setTimeout(() => (setPhase('off'), done.current?.()), ms + 320)];
    return clear;
  }, [run, ms]);
  if (phase === 'off') return null;
  const skip = () => {
    if (phase !== 'in') return;
    timers.current.forEach(clearTimeout);
    setPhase('out');
    timers.current = [setTimeout(() => (setPhase('off'), done.current?.()), 300)];
  };
  const paint = tone === 'light' ? t.light : t.ink;
  const words = tone === 'light' ? t.textOnLight : t.text;
  const key = typeof title === 'string' ? title : 'cutin';
  const band = 150;
  const stars = family('star');
  return (
    <div role="dialog" aria-label={typeof title === 'string' ? title : undefined} onPointerDown={skip} style={{ position: 'fixed', inset: 0, zIndex: 70, display: 'flex', alignItems: 'center', justifyContent: 'center', touchAction: 'manipulation', background: phase === 'in' ? 'rgba(6, 4, 14, 0.28)' : 'transparent', transition: 'background 240ms' }}>
      <div className={phase === 'in' ? 'bu-ink-in' : 'bu-ink-out'} style={{ position: 'relative', width: '118%', marginLeft: '-9%', transform: 'rotate(-7deg)', animationDuration: phase === 'in' ? '420ms' : '300ms' }}>
        <div style={{ position: 'relative', height: `calc(${band}px * var(--bu, 1))` }}>
          <ScaledStroke sprite={pick('slab', key)} colour={paint} h={band} opacity={0.96} />
        </div>
        {/* a thin light stroke over the band's top edge: the slash's highlight */}
        <div style={{ position: 'absolute', left: '14%', right: '6%', top: `calc(-6px * var(--bu, 1))`, height: `calc(26px * var(--bu, 1))` }}>
          <ScaledStroke sprite={pick('band', `${key}hi`)} colour={tone === 'light' ? t.inkLift : t.light} h={26} opacity={0.9} />
        </div>
        {/* a thin second stroke under the band: the slash's dry tail */}
        <div style={{ position: 'absolute', left: '8%', right: '18%', bottom: `calc(-14px * var(--bu, 1))`, height: `calc(22px * var(--bu, 1))`, opacity: 0.75 }}>
          <ScaledStroke sprite={pick('dry', key)} colour={t.accent} h={22} opacity={1} />
        </div>
        {/* the palette knife at the leading edge (rides in with the reveal) */}
        {phase === 'in' && (
          <span aria-hidden className="bu-anim" style={{ position: 'absolute', top: '50%', left: 0, width: `calc(90px * var(--bu, 1))`, transform: 'translate(-50%, -50%)', animation: 'bu-knife 420ms cubic-bezier(.2,.8,.2,1) both' } as CSSProperties}>
            <InkSprite sprite={pick('knife', key)} w={90} colour={t.glint} opacity={0.85} style={{ width: '100%', height: 'auto', aspectRatio: '2.4 / 1' }} />
          </span>
        )}
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', gap: 'calc(14px * var(--bu, 1))', padding: '0 calc(9% + 8px)', transform: 'rotate(7deg)' }}>
          {image && (
            <img src={image} alt="" style={{ height: `calc(${band * 1.25}px * var(--bu, 1))`, width: 'auto', objectFit: 'contain', flex: 'none', marginTop: `calc(-${band * 0.25}px * var(--bu, 1))`, filter: 'drop-shadow(0 6px 10px rgba(0,0,0,.35))' }} />
          )}
          <div style={{ minWidth: 0, color: words, transform: 'rotate(-7deg)' }}>
            <div style={{ fontFamily: BRUSH_FACE, fontSize: `calc(min(30px, 7.4vw) * var(--bu, 1))`, letterSpacing: '0.04em', lineHeight: 1.15, WebkitTextStroke: `0.04em ${words}`, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{title}</div>
            {sub && <div style={{ marginTop: 'calc(4px * var(--bu, 1))', fontFamily: PLAIN_FACE, fontWeight: 700, fontSize: `calc(13px * var(--bu, 1))`, letterSpacing: '0.05em', opacity: 0.85 }}>{sub}</div>}
            {children}
          </div>
        </div>
        {phase === 'in' &&
          [0.22, 0.5, 0.78].map((x, i) => (
            <span key={i} aria-hidden className="bu-anim" style={{ position: 'absolute', left: `${x * 100}%`, top: i % 2 ? '-6%' : '96%', width: `calc(${14 + i * 4}px * var(--bu, 1))`, animation: `bu-rise 380ms ${120 + i * 70}ms both` }}>
              <InkSprite sprite={stars[i % stars.length]} w={14} colour={t.glint} style={{ width: '100%', height: 'auto', aspectRatio: '1 / 1' }} />
            </span>
          ))}
      </div>
      <style href="brushui-cutin" precedence="default">{`@keyframes bu-knife { from { left: 0%; opacity: 1; } 85% { opacity: 1; } to { left: 100%; opacity: 0; } }`}</style>
    </div>
  );
}
