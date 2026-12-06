'use client';

/**
 * Client 2026-12-06: the work pop-up's buttons in the same night-sea magic as GlowButton — the main one (〔シアターで観る〕
 * 〔〇〇へ行く〕) a glass pill glowing in a colour, with a soft inner glow, a thin luminous rim, a slow sweep of light and a
 * breathing glow, a ripple of starlight on a press, and a small drawn icon; `ghost` the quiet one under it (〔とじる〕).
 * 44px and up to tap. Needs CONTROL_KEYFRAMES on the page.
 */

import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { MAGIC_ROUND, tint } from './index';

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

type Burst = { id: number; x: number; y: number };

export function GlowPill({
  label,
  color,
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
  /** the main pill a size smaller (44 px), for a place with little room (水星の船のプレイヤー's 〔〇〇の島へ行く〕) */
  compact?: boolean;
  onPress: () => void;
  testId?: string;
}) {
  const [bursts, setBursts] = useState<Burst[]>([]);
  const n = useRef(0);
  const h = ghost || compact ? 44 : 56;
  const st: CSSProperties = ghost
    ? {
        height: h,
        minWidth: 116,
        padding: '0 24px',
        color: 'rgba(255,255,255,.92)',
        font: `700 14px/1 ${MAGIC_ROUND}`,
        letterSpacing: '.14em',
        background: 'linear-gradient(180deg, rgba(255,255,255,.16), rgba(255,255,255,.05)), rgba(12,10,28,.42)',
        border: '1px solid rgba(255,255,255,.34)',
        boxShadow: 'inset 0 1px 1px rgba(255,255,255,.35), 0 4px 14px rgba(0,0,0,.35)',
        textShadow: '0 1px 2px rgba(0,0,0,.6)',
        WebkitBackdropFilter: 'blur(10px)',
        backdropFilter: 'blur(10px)',
      }
    : ({
        '--glow-a': tint(color, 0.55),
        '--glow-b': tint(color, 0.45),
        height: h,
        minWidth: compact ? 0 : 224,
        maxWidth: '100%',
        padding: compact ? '0 22px 0 16px' : '0 30px 0 24px',
        color: '#fff',
        font: `800 ${compact ? 15 : 17}px/1 ${MAGIC_ROUND}`,
        letterSpacing: '.08em',
        background: `linear-gradient(180deg, rgba(255,255,255,.3) 0%, ${tint(color, 0.58)} 50%, ${tint(color, 0.36)} 100%), rgba(14,10,32,.5)`,
        border: `1px solid ${tint(color, 0.95)}`,
        boxShadow: `0 0 20px ${tint(color, 0.55)}, inset 0 0 16px ${tint(color, 0.45)}, inset 0 1px 1px rgba(255,255,255,.65)`,
        textShadow: `0 0 10px ${tint(color, 0.95)}, 0 1px 2px rgba(0,0,0,.55)`,
        WebkitBackdropFilter: 'blur(10px)',
        backdropFilter: 'blur(10px)',
        animation: 'ctlBreath 2.6s ease-in-out infinite',
      } as CSSProperties);
  return (
    <button
      type="button"
      aria-label={label}
      className="relative inline-flex shrink-0 items-center justify-center gap-2.5 overflow-hidden whitespace-nowrap rounded-full transition-transform duration-150 active:scale-95"
      style={st}
      onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const id = ++n.current;
        setBursts((b) => [...b.slice(-2), { id, x: e.clientX - r.left, y: e.clientY - r.top }]);
        setTimeout(() => setBursts((b) => b.filter((x) => x.id !== id)), 700);
      }}
      onClick={(e) => {
        e.stopPropagation();
        onPress();
      }}
      data-testid={testId}
    >
      {!ghost && (
        <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
          <span className="absolute inset-y-0 left-0 w-1/3" style={{ background: 'linear-gradient(100deg, rgba(255,255,255,0) 10%, rgba(255,255,255,.28) 50%, rgba(255,255,255,0) 90%)', animation: 'ctlShimmer 3.8s ease-in-out 1s infinite' }} />
        </span>
      )}
      {bursts.map((b) => (
        <span
          key={b.id}
          className="pointer-events-none absolute rounded-full"
          style={{ left: b.x - h, top: b.y - h, width: h * 2, height: h * 2, background: `radial-gradient(circle, ${ghost ? 'rgba(255,255,255,.4)' : tint(color, 0.6)}, transparent 65%)`, animation: 'ctlRipple .6s ease-out forwards' }}
        />
      ))}
      {icon && (
        <span className="relative flex" style={{ filter: ghost ? undefined : `drop-shadow(0 0 4px ${tint(color, 0.95)})` }}>
          {icon}
        </span>
      )}
      <span className="relative">{label}</span>
    </button>
  );
}
