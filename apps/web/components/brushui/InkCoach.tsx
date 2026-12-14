'use client';

import type { CSSProperties } from 'react';
import { pick } from '@/lib/brushui/sprites';
import { BRUSH_FACE, PLAIN_FACE } from '@/lib/brushui/tokens';
import { useUiTokens } from './BrushUi';
import { ScaledStroke } from './InkButton';
import { InkSprite } from './InkStroke';

/**
 * A first-visit hint (client 2026-12-14: the homes' white rounded tutorial bubble read as a stock app). The words are
 * written in the brush face on a stroke of night ink, a brush trail points at what to touch (and nudges towards it),
 * the step (1 / 3) is a row of small ink dots. The screen is NOT darkened: the painting stays alive behind the hint.
 * `at`: where the hint stands (px in its positioned parent); `point`: the angle the trail points (deg, 90 = down).
 */
export function InkCoach({ text, step, total, at, point = 90, onNext, style }: { text: string; step?: number; total?: number; at: { x: number; y: number }; point?: number; onNext?: () => void; style?: CSSProperties }) {
  const t = useUiTokens();
  const h = 64;
  return (
    <div style={{ position: 'absolute', left: at.x, top: at.y, transform: 'translate(-50%, -100%)', zIndex: 30, ...style }}>
    <button
      type="button"
      className="bu-press"
      onClick={onNext}
      aria-label={total ? `${text}（${step ?? 1} / ${total}・タップでつぎへ）` : text}
      style={{ position: 'relative', display: 'block', border: 0, background: 'transparent', padding: 0, cursor: 'pointer' }}
    >
      <span className="bu-rise" style={{ position: 'relative', display: 'block', padding: 'calc(14px * var(--bu, 1)) calc(30px * var(--bu, 1)) calc(12px * var(--bu, 1))', color: t.text, textAlign: 'center' }}>
        <span aria-hidden style={{ position: 'absolute', left: '-4%', right: '-4%', top: '50%', height: `calc(${h}px * var(--bu, 1))`, transform: 'translateY(-50%) rotate(-1.2deg)' }}>
          <ScaledStroke sprite={pick('band', text)} colour={t.ink} h={h} opacity={0.92} />
        </span>
        <span style={{ position: 'relative', display: 'block', fontFamily: BRUSH_FACE, fontSize: 'calc(19px * var(--bu, 1))', letterSpacing: '0.07em', lineHeight: 1.35, whiteSpace: 'nowrap', WebkitTextStroke: `0.03em ${t.text}` }}>{text}</span>
        {total ? (
          <span style={{ position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 'calc(5px * var(--bu, 1))', marginTop: 'calc(4px * var(--bu, 1))', fontFamily: PLAIN_FACE, fontSize: 'calc(11px * var(--bu, 1))', fontWeight: 700, color: t.textDim, letterSpacing: '0.06em' }}>
            {Array.from({ length: total }, (_, i) => (
              <span key={i} aria-hidden style={{ width: 'calc(6px * var(--bu, 1))', height: 'calc(6px * var(--bu, 1))', borderRadius: 9, background: i + 1 === step ? t.light : 'rgba(255,248,234,.35)' }} />
            ))}
            <span style={{ marginLeft: 'calc(4px * var(--bu, 1))' }}>タップでつぎへ</span>
          </span>
        ) : null}
      </span>
      {/* the brush trail pointing at what to touch, nudging towards it */}
      <span aria-hidden className="bu-anim" style={{ position: 'absolute', left: '50%', top: '100%', width: 'calc(54px * var(--bu, 1))', transformOrigin: '0 50%', transform: `rotate(${point}deg)`, ['--nx' as string]: '0px' }}>
        <span className="bu-anim" style={{ display: 'block', animation: 'bu-nudge 1.4s ease-in-out infinite', ['--nx' as string]: '6px', ['--ny' as string]: '0px' } as CSSProperties}>
          <InkSprite sprite={pick('trail', text)} w={54} colour={t.light} opacity={0.95} style={{ width: '100%', height: 'auto', aspectRatio: '5 / 1' }} />
        </span>
      </span>
    </button>
    </div>
  );
}
