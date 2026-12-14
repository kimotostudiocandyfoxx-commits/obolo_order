'use client';

import { pick } from '@/lib/brushui/sprites';
import { PLAIN_FACE } from '@/lib/brushui/tokens';
import { useUiTokens } from './BrushUi';
import { ScaledStroke } from './InkButton';
import { InkSprite } from './InkStroke';

/**
 * Waiting, painted (client 2026-12-14): a bar is a dry scrape of night ink that the planet's light paints across as the
 * value grows (the paint's leading edge stays ragged — never a straight bar end); a spinner is a brush-drawn circle of
 * runes turning slowly. Both say what is happening in words when given (`label`), for the eye and the screen reader.
 */
export function InkProgress({ value, label, h = 22 }: { value: number; label?: string; h?: number }) {
  const t = useUiTokens();
  const v = Math.max(0, Math.min(1, value));
  const key = label ?? 'progress';
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-label={label} style={{ width: '100%' }}>
      <div style={{ position: 'relative', height: `calc(${h}px * var(--bu, 1))` }}>
        <ScaledStroke sprite={pick('dry', key)} colour={t.inkLift} h={h} opacity={0.9} />
        {/* the fill: the same width, uncovered from the left; its end is the stroke's own ragged cap */}
        <div style={{ position: 'absolute', inset: 0, clipPath: `inset(-30% ${(1 - v) * 100}% -30% 0)`, transition: 'clip-path 320ms cubic-bezier(.2,.8,.2,1)' }}>
          <ScaledStroke sprite={pick('slab', key)} colour={t.light} h={h} opacity={1} />
        </div>
      </div>
      {label && <div style={{ marginTop: 'calc(6px * var(--bu, 1))', textAlign: 'center', color: t.text, fontFamily: PLAIN_FACE, fontWeight: 700, fontSize: 'calc(13px * var(--bu, 1))', letterSpacing: '0.05em', textShadow: '0 1px 6px rgba(0,0,0,.5)' }}>{label}</div>}
    </div>
  );
}

export function InkSpinner({ size = 56, label }: { size?: number; label?: string }) {
  const t = useUiTokens();
  return (
    <div role="status" aria-label={label ?? '読みこみ中'} style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 'calc(8px * var(--bu, 1))' }}>
      <span className="bu-anim" style={{ display: 'block', width: `calc(${size}px * var(--bu, 1))`, animation: 'bu-spin 3.2s linear infinite' }}>
        <InkSprite sprite={pick('glyph', label ?? 'spin')} w={size} colour={t.light} opacity={0.92} style={{ width: '100%', height: 'auto', aspectRatio: '1 / 1' }} />
      </span>
      {label && <span style={{ color: t.text, fontFamily: PLAIN_FACE, fontWeight: 700, fontSize: 'calc(13px * var(--bu, 1))', letterSpacing: '0.05em', textShadow: '0 1px 6px rgba(0,0,0,.5)' }}>{label}</span>}
    </div>
  );
}
