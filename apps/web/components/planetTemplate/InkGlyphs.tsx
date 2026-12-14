'use client';

import type { CSSProperties, ReactNode } from 'react';
import { ScaledStroke, useUiTokens } from '@/components/brushui';
import { pick } from '@/lib/brushui/sprites';
import { BRUSH_FACE } from '@/lib/brushui/tokens';

/**
 * Small drawn glyphs and an ink line for the shared planet screens (stage 1 of the polish, client 2026-12-14): a brush
 * back arrow (instead of the text 「←」 in a glass circle) and a line of words on a stroke of night ink (instead of thin
 * white text straight on a bright painting).
 */
export function BackGlyph({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M20 12.4c-4.6-.5-9.6-.3-14.6.2" />
      <path d="M10.6 6.2c-2 2.1-3.9 3.9-5.6 5.9 1.9 1.8 3.8 3.6 5.4 5.7" />
    </svg>
  );
}

/** words on a stroke of the planet's night ink (readable on any painting); `big` for an empty state's main line */
export function InkLine({ children, big = false, style, testId }: { children: ReactNode; big?: boolean; style?: CSSProperties; testId?: string }) {
  const t = useUiTokens();
  const h = big ? 58 : 46;
  const key = typeof children === 'string' ? children : 'ink-line';
  return (
    <span
      data-testid={testId}
      style={{
        position: 'relative',
        display: 'inline-block',
        padding: `calc(${big ? 12 : 9}px * var(--bu, 1)) calc(${big ? 30 : 24}px * var(--bu, 1))`,
        color: t.text,
        fontFamily: BRUSH_FACE,
        fontSize: `calc(${big ? 18 : 15}px * var(--bu, 1))`,
        letterSpacing: '0.06em',
        lineHeight: 1.4,
        WebkitTextStroke: `0.03em ${t.text}`,
        textAlign: 'center',
        ...style,
      }}
    >
      <span aria-hidden style={{ position: 'absolute', left: '-3%', right: '-3%', top: '50%', height: `calc(${h}px * var(--bu, 1))`, transform: 'translateY(-50%) rotate(-0.8deg)', pointerEvents: 'none' }}>
        <ScaledStroke sprite={pick('band', key)} colour={t.ink} h={h} opacity={0.88} />
      </span>
      <span style={{ position: 'relative' }}>{children}</span>
    </span>
  );
}
