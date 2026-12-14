'use client';

/**
 * Client 2026-12-06: the work pop-up's buttons in the same night-sea magic as GlowButton — the main one (〔シアターで観る〕
 * 〔〇〇へ行く〕) a glass pill glowing in a colour, with a soft inner glow, a thin luminous rim, a slow sweep of light and a
 * breathing glow, a ripple of starlight on a press, and a small drawn icon; `ghost` the quiet one under it (〔とじる〕).
 * 44px and up to tap. Needs CONTROL_KEYFRAMES on the page.
 */

import type { ReactNode } from 'react';
import { InkButton } from '@/components/brushui';

export type PillIcon = 'theater' | 'radio' | 'game' | 'book' | 'island' | 'art' | 'goods' | 'record';

/** the small drawn icons (no emoji): a clapperboard, a radio, a game pad, an open book, an island with a palm (水星) */
export function PillGlyph({ kind, size = 20 }: { kind: PillIcon; size?: number }) {
  const p = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  if (kind === 'theater')
    return (
      <svg {...p} data-icon="theater">
        <path d="M3.5 10h17v9a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19z" />
        <path d="M3.2 9.6 2.6 6.8a1 1 0 0 1 .8-1.2l14.7-2.9a1 1 0 0 1 1.2.8l.5 2.6z" />
        <path d="m7.4 4.8 2 3.6M12.3 3.9l2 3.6" />
        <path d="M10.5 13v5l4-2.5z" fill="currentColor" stroke="none" />
      </svg>
    );
  if (kind === 'radio')
    return (
      <svg {...p} data-icon="radio">
        <rect x="3" y="8.5" width="18" height="12" rx="2.5" />
        <path d="m7 8.5 9-5" />
        <circle cx="15.5" cy="14.5" r="3" />
        <path d="M6.5 12.5h4M6.5 15.5h4M6.5 18h2.5" />
      </svg>
    );
  if (kind === 'island')
    return (
      <svg {...p} data-icon="island">
        <path d="M4 17.5c2.6-2.4 5.4-3.5 8-3.5s5.4 1.1 8 3.5" />
        <path d="M2.5 20.5c1.2-.8 2.3-.8 3.5 0s2.3.8 3.5 0 2.3-.8 3.5 0 2.3.8 3.5 0 2.3-.8 3.5 0" />
        <path d="M12.5 14.2c-.2-3.4.4-6.1 1.8-8.2" />
        <path d="M14.3 6c-1.6-1.5-3.8-1.7-5.6-.6 1.9.1 3.6.6 5.6.6zM14.3 6c1.2-1.7 3.4-2.3 5.4-1.4-1.9.4-3.6.8-5.4 1.4zM14.3 6c-.6 2-2.3 3.3-4.3 3.6 1.2-1.4 2.6-2.6 4.3-3.6zM14.3 6c1.9.5 3.1 2.2 3.2 4.2-1.1-1.5-2-2.9-3.2-4.2z" />
      </svg>
    );
  if (kind === 'art')
    // 木星のアトリエ: a picture on an easel
    return (
      <svg {...p} data-icon="art">
        <rect x="4.5" y="3.5" width="15" height="11" rx="1.2" />
        <path d="m7 12 3.2-3.6 2.4 2.4 1.6-1.6 2.8 2.8" />
        <circle cx="15.3" cy="6.9" r="1.1" fill="currentColor" stroke="none" />
        <path d="M9 14.5 7 20.5M15 14.5l2 6M12 14.5v4" />
      </svg>
    );
  if (kind === 'record')
    // 土星のマイレコード: a record with a small kororin hopping on it
    return (
      <svg {...p} data-icon="record">
        <ellipse cx="12" cy="16" rx="9.5" ry="4.5" />
        <ellipse cx="12" cy="16" rx="5.5" ry="2.4" opacity=".55" />
        <ellipse cx="12" cy="16" rx="1.4" ry=".7" fill="currentColor" stroke="none" />
        <circle cx="12" cy="7" r="3.2" />
        <path d="M10.8 6.6h.01M13.2 6.6h.01" strokeWidth="2.2" />
      </svg>
    );
  if (kind === 'goods')
    // 天王星のショップ: a shopping bag with a star
    return (
      <svg {...p} data-icon="goods">
        <path d="M5 8h14l-1 12.2a1.5 1.5 0 0 1-1.5 1.3h-9A1.5 1.5 0 0 1 6 20.2z" />
        <path d="M9 10V6.5a3 3 0 0 1 6 0V10" />
        <path d="m12 12.6.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2-1.45-1.4 2-.3z" fill="currentColor" stroke="none" />
      </svg>
    );
  if (kind === 'game')
    return (
      <svg {...p} data-icon="game">
        <path d="M7 7.5h10a4.5 4.5 0 0 1 4.4 5.4l-.9 4.4a2.3 2.3 0 0 1-3.9 1.1L14.5 16h-5l-2.1 2.4a2.3 2.3 0 0 1-3.9-1.1l-.9-4.4A4.5 4.5 0 0 1 7 7.5z" />
        <path d="M8 10.5v3.5M6.25 12.25h3.5" />
        <circle cx="15.5" cy="11.2" r=".9" fill="currentColor" stroke="none" />
        <circle cx="17.6" cy="13.3" r=".9" fill="currentColor" stroke="none" />
      </svg>
    );
  return (
    <svg {...p} data-icon="book">
      <path d="M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z" />
      <path d="M12 6.5V20" />
    </svg>
  );
}

/**
 * Stage 1 of the polish (client 2026-12-14: 全惑星のUIを筆のタッチで): the glass pill is now the brush kit's InkButton —
 * a stroke of paint behind the words in the planet's colours (the nearest BrushUi), sinking the instant the finger lands,
 * with the kit's sounds. The API is kept so every caller changed at once: the main one (〔シアターで観る〕〔〇〇へ行く〕) is
 * the primary stroke, `ghost` (〔とじる〕〔もう一度〕) a night-ink stroke that stays readable on a bright painting. `color`
 * (a member's colour) no longer tints the button: the planet's palette does (one look per planet, never neon).
 */
export function GlowPill({
  label,
  color: _color,
  icon,
  ghost = false,
  compact = false,
  onPress,
  testId,
}: {
  label: string;
  color: string;
  icon?: ReactNode;
  ghost?: boolean;
  /** the main pill a size smaller, for a place with little room (水星の船のプレイヤー's 〔〇〇の島へ行く〕) */
  compact?: boolean;
  onPress: () => void;
  testId?: string;
}) {
  const close = ghost && /とじる|もどる|あとで/.test(label);
  return (
    <InkButton
      variant={ghost ? 'secondary' : 'primary'}
      size={ghost || compact ? 'sm' : 'md'}
      sound={close ? 'cancel' : undefined}
      strokeKey={label}
      icon={icon}
      aria-label={label}
      data-testid={testId}
      style={{ flexShrink: 0, maxWidth: '100%' }}
      onClick={(e) => {
        e.stopPropagation();
        onPress();
      }}
    >
      {label}
    </InkButton>
  );
}
