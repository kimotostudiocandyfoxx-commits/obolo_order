'use client';

/**
 * Client 2026-12-05, repainted 2026-12-14 (全惑星を本番レベルに — the shared player, stage 3): the player's buttons,
 * time and progress bar are painted ink, never glass or glow — each button an ink blot (the song's colour for ⏯, night
 * ink for ⏮ ⏭) that sinks the moment a finger lands, with the kit's tap sound and buzz; the track a brushed line whose
 * played part is the song's paint, the playhead a small blot (drag or tap anywhere on a 44 px band to seek). ⏯ still
 * morphs smoothly; while it plays it breathes by size only. Tabular numerals. Shared by every planet's player.
 */

import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { InkSprite } from '@/components/brushui/InkStroke';
import { playSe } from '@/lib/brushui/sound';
import { haptic } from '@/lib/brushui/haptics';
import { pick } from '@/lib/brushui/sprites';
import { luminance, mix } from '@/lib/brushui/tokens';

/** the fonts the app already loads (app/layout.tsx): Shippori Mincho for the magic words, the rounded face for the rest */
/**
 * client 2026-12-12 (見て楽しむ・旅して楽しむ・上空 at production level): the shows, rides and the sky share the chat's
 * AC type system (components/talk/RuneText.tsx) — titles / names in Shippori Mincho B1, labels and buttons in
 * Zen Maru Gothic; the old faces stay as fallbacks
 */
export const MAGIC_SERIF = "'Shippori Mincho B1', 'Shippori Mincho', 'Hiragino Mincho ProN', 'Yu Mincho', 'Noto Serif JP', serif";
export const MAGIC_ROUND = "'Zen Maru Gothic', 'M PLUS Rounded 1c', 'Hiragino Maru Gothic ProN', 'Hiragino Sans', sans-serif";

export const CONTROL_KEYFRAMES = `
@keyframes ctlBreath{0%,100%{transform:scale(1)}50%{transform:scale(1.045)}}
@keyframes ctlRipple{from{transform:scale(.4);opacity:.85}to{transform:scale(1.9);opacity:0}}
@keyframes ctlSpark{0%{transform:translate(0,0) scale(1);opacity:1}100%{transform:translate(var(--dx),var(--dy)) scale(.2);opacity:0}}
@keyframes ctlShimmer{0%{transform:translateX(-120%)}100%{transform:translateX(220%)}}
@keyframes ctlOrb{0%,100%{transform:translate(-50%,-50%) scale(1)}50%{transform:translate(-50%,-50%) scale(1.12)}}
`;

/** a painted dab's outline: round, a little uneven, like a loaded brush pressed once */
export const DAB = '49% 51% 47% 53% / 53% 46% 54% 47%';
/** night ink under the controls (readable on any picture) */
export const CONTROL_INK = '#140c22';
/** the song's colour as paint that white or night writing reads on: a very light colour is deepened a little */
export function paintOf(color: string): string {
  const c = /^#?[0-9a-f]{6}$/i.test(color.trim()) ? (color.startsWith('#') ? color : `#${color}`) : '#9db7ff';
  return luminance(c) > 0.72 ? mix(c, '#5b4a7a', 0.25) : c;
}
/** the writing on a paint: night on a light paint, white on a dark one */
export const inkOn = (paint: string) => (luminance(paint) > 0.42 ? CONTROL_INK : '#fbf7ee');

/** a hex colour with an alpha (0..1) */
export function tint(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return `rgba(190,215,255,${a})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** m:ss (−:−− when unknown) */
export const fmtTime = (s: number | null | undefined) =>
  s == null || !Number.isFinite(s) ? '-:--' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** the glyphs, drawn (no emoji or font characters) */
export function PrevIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect x="4" y="5" width="2.6" height="14" rx="1.3" fill="currentColor" />
      <path d="M19.5 5.6v12.8a1 1 0 0 1-1.55.83L9.2 13.03a1.25 1.25 0 0 1 0-2.06l8.75-6.2a1 1 0 0 1 1.55.83Z" fill="currentColor" />
    </svg>
  );
}
export function NextIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden style={{ transform: 'scaleX(-1)' }}>
      <rect x="4" y="5" width="2.6" height="14" rx="1.3" fill="currentColor" />
      <path d="M19.5 5.6v12.8a1 1 0 0 1-1.55.83L9.2 13.03a1.25 1.25 0 0 1 0-2.06l8.75-6.2a1 1 0 0 1 1.55.83Z" fill="currentColor" />
    </svg>
  );
}

/** ⏯ morphing: the two bars slide into the triangle's place (and back) */
export function PlayPauseIcon({ playing, size = 24 }: { playing: boolean; size?: number }) {
  const t = 'transform .32s cubic-bezier(.3,1.4,.5,1), opacity .22s ease';
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden style={{ overflow: 'visible' }}>
      <g style={{ transition: t, transformOrigin: '12px 12px', transform: playing ? 'scale(1) rotate(0deg)' : 'scale(.4) rotate(-90deg)', opacity: playing ? 1 : 0 }}>
        <rect x="6" y="4.5" width="4" height="15" rx="1.6" fill="currentColor" />
        <rect x="14" y="4.5" width="4" height="15" rx="1.6" fill="currentColor" />
      </g>
      <g style={{ transition: t, transformOrigin: '12px 12px', transform: playing ? 'scale(.4) rotate(90deg)' : 'scale(1) rotate(0deg)', opacity: playing ? 0 : 1 }}>
        <path d="M8 4.9v14.2a1.1 1.1 0 0 0 1.68.94l11.2-7.1a1.1 1.1 0 0 0 0-1.88L9.68 3.96A1.1 1.1 0 0 0 8 4.9Z" fill="currentColor" />
      </g>
    </svg>
  );
}

/**
 * a round ink button (the name kept: every planet's player uses it): an ink blot — the song's colour when `primary`
 * (⏯), night ink otherwise — that sinks at once under the finger, with the kit's tap sound and a buzz; `breathing`
 * makes it swell a little (⏯ while a song plays). Never a glow, a glass or a blur. 44 px and up to tap.
 */
export function GlowButton({
  label,
  color,
  size = 48,
  primary = false,
  breathing = false,
  onPress,
  children,
  testId,
}: {
  label: string;
  color: string;
  size?: number;
  primary?: boolean;
  breathing?: boolean;
  onPress: () => void;
  children: ReactNode;
  testId?: string;
}) {
  const [down, setDown] = useState(false);
  // ⏯ the song's paint; ⏮ ⏭ a night ink tinted by it, with a pale dry edge so it reads on a dark picture too
  const paint = primary ? paintOf(color) : mix(paintOf(color), CONTROL_INK, 0.72);
  const d = Math.max(44, size);
  // a tablet: the kit's scale (--bu, set by BrushUi; 1 on every phone and outside the kit) so ⏮⏯⏭ grow with the screen
  const st: CSSProperties = {
    width: `calc(${d}px * var(--bu, 1))`,
    height: `calc(${d}px * var(--bu, 1))`,
    color: primary ? inkOn(paint) : '#fbf7ee',
    background: 'transparent',
    border: 0,
    padding: 0,
    transform: down ? 'scale(.9)' : undefined,
    transition: down ? 'transform 40ms ease-out' : 'transform 140ms cubic-bezier(.3,1.5,.5,1)',
    touchAction: 'manipulation',
    WebkitTapHighlightColor: 'transparent',
  };
  return (
    <button
      type="button"
      aria-label={label}
      className="relative flex shrink-0 select-none items-center justify-center"
      style={st}
      data-down={down ? '1' : undefined}
      onPointerDown={() => setDown(true)}
      onPointerUp={() => setDown(false)}
      onPointerLeave={() => setDown(false)}
      onPointerCancel={() => setDown(false)}
      onClick={(e) => {
        e.stopPropagation();
        playSe('tap');
        haptic('tap');
        onPress();
      }}
      data-testid={testId}
      data-ink="1"
    >
      {/* the dab: a round, slightly uneven blot of paint (calm, not a splat), centred by its box — the breath animates an
          inner layer so it never undoes the centring; ⏮ ⏭ get a dry pale rim so they read on a dark picture */}
      <span aria-hidden className="pointer-events-none absolute" style={{ left: '50%', top: '50%', width: '92%', height: '92%', transform: `translate(-50%,-50%) rotate(${(label.length * 37) % 40 - 20}deg)` }}>
        <span className="block h-full w-full" style={{ animation: breathing ? 'ctlBreath 2.6s ease-in-out infinite' : undefined }}>
          <span className="absolute inset-0 block" style={{ background: paint, borderRadius: DAB, boxShadow: primary ? `inset -3px -4px 0 ${mix(paint, CONTROL_INK, 0.28)}` : `inset 0 0 0 1.5px rgba(251,247,238,.26)`, opacity: primary ? 1 : 0.94 }} />
          <InkSprite sprite={pick('halo', label)} w={0} colour={primary ? mix(paint, '#fff8ea', 0.45) : '#fbf7ee'} opacity={primary ? 0.35 : 0.16} style={{ position: 'absolute', left: '-10%', top: '-6%', width: '120%', height: 'auto', aspectRatio: '1.45 / 1' }} />
        </span>
      </span>
      <span className="relative" style={{ transform: 'scale(var(--bu, 1))' }}>{children}</span>
    </button>
  );
}

/** the time row: elapsed and length in tabular numerals */
export function TimeLabels({ sec, duration, className = '' }: { sec: number; duration: number | null | undefined; className?: string }) {
  return (
    <div
      className={`flex justify-between text-[11px] text-white/75 ${className}`}
      style={{ fontFamily: MAGIC_ROUND, fontWeight: 700, fontVariantNumeric: 'tabular-nums', letterSpacing: '0.08em', textShadow: '0 1px 4px rgba(0,0,0,.7)' }}
    >
      <span>{fmtTime(sec)}</span>
      <span>{fmtTime(duration)}</span>
    </div>
  );
}

/** where a pointer at `x` lands on a track of `left`…`left+width`, as seconds of `duration` */
export function seekAt(x: number, left: number, width: number, duration: number): number {
  if (!(width > 0) || !(duration > 0)) return 0;
  return Math.min(duration, Math.max(0, ((x - left) / width) * duration));
}

/**
 * the progress bar, in ink: a brushed line (night ink under a pale wash), the played part the song's paint, the playhead
 * a small blot of it with a night rim; a 44 px band to tap or drag anywhere (pointer capture, so a scrub never also
 * swipes the page); no seek when `onSeek` is not given
 */
export function GlowProgress({
  sec,
  duration,
  color,
  onSeek,
  playing = false,
  testId,
  onScrub,
}: {
  sec: number;
  duration: number | null | undefined;
  color: string;
  onSeek?: (sec: number) => void;
  playing?: boolean;
  testId?: string;
  /** while the playhead is dragged: where it is (seconds); null when let go — so the time row can follow the finger */
  onScrub?: (sec: number | null) => void;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const [drag, setDragState] = useState<number | null>(null);
  const setDrag = (v: number | null) => {
    setDragState(v);
    onScrub?.(v);
  };
  const d = duration && duration > 0 ? duration : 0;
  const shown = drag ?? sec;
  const pct = d ? Math.min(100, (shown / d) * 100) : 0;
  const paint = paintOf(color);
  const at = (x: number) => {
    const r = bar.current?.getBoundingClientRect();
    return r ? seekAt(x, r.left, r.width, d) : 0;
  };
  return (
    <div
      ref={bar}
      className="relative h-11 w-full cursor-pointer"
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (!onSeek || !d) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        haptic('tap');
        setDrag(at(e.clientX));
      }}
      onPointerMove={(e) => {
        if (drag == null) return;
        e.stopPropagation();
        setDrag(at(e.clientX));
      }}
      onPointerUp={(e) => {
        if (drag == null) return;
        e.stopPropagation();
        const t = at(e.clientX);
        setDrag(null);
        playSe('swipe');
        onSeek?.(t);
      }}
      onPointerCancel={() => setDrag(null)}
      onClick={(e) => e.stopPropagation()}
      role="slider"
      aria-label="再生の位置"
      aria-valuemin={0}
      aria-valuemax={Math.round(d)}
      aria-valuenow={Math.round(shown)}
      data-testid={testId}
      data-ink="1"
    >
      {/* the line: night ink with a pale wash over it, slightly uneven like a brushed stroke */}
      <div className="absolute inset-x-0 top-1/2 h-[6px] -translate-y-1/2" style={{ background: 'rgba(20,12,34,.62)', borderRadius: '3px 4px 3px 5px / 3px 2px 4px 3px' }} />
      <div className="absolute inset-x-[1px] top-1/2 h-[2px] -translate-y-1/2" style={{ background: 'rgba(251,247,238,.28)', borderRadius: 2 }} />
      <div
        className="absolute left-0 top-1/2 h-[6px] -translate-y-1/2"
        style={{ width: `${pct}%`, background: paint, borderRadius: '3px 2px 4px 3px / 2px 3px 3px 4px', boxShadow: `0 0 0 1px ${CONTROL_INK}`, transition: drag == null ? 'width .25s linear' : undefined }}
      />
      <div
        className="absolute top-1/2"
        style={{
          left: `${pct}%`,
          width: drag != null ? 22 : 16,
          transform: 'translate(-50%,-50%)',
          animation: playing && drag == null ? 'ctlOrb 2.2s ease-in-out infinite' : undefined,
          transition: drag == null ? 'left .25s linear, width .12s' : 'width .12s',
        }}
      >
        <span className="absolute block" style={{ inset: '-14%', background: CONTROL_INK, borderRadius: DAB }} />
        <span className="relative block" style={{ width: '100%', aspectRatio: '1 / 1', background: paint, borderRadius: DAB }} />
      </div>
    </div>
  );
}

/**
 * the bar and the time row together (client 2026-12-05): while the playhead is dragged, the elapsed time follows the
 * finger, not the song
 */
export function SeekBar({ sec, duration, color, onSeek, playing = false, testId, className = '' }: { sec: number; duration: number | null | undefined; color: string; onSeek?: (sec: number) => void; playing?: boolean; testId?: string; className?: string }) {
  const [scrub, setScrub] = useState<number | null>(null);
  return (
    <div className={className}>
      <GlowProgress sec={sec} duration={duration} color={color} onSeek={onSeek} playing={playing} testId={testId} onScrub={setScrub} />
      <TimeLabels sec={scrub ?? sec} duration={duration} className="-mt-2.5" />
    </div>
  );
}

/** ⏮ ⏯ ⏭ in a row (`compact`: the mini-bar's smaller set without ⏮) */
export function TransportButtons({
  playing,
  color,
  onPrev,
  onToggle,
  onNext,
  compact = false,
  testIds = {},
}: {
  playing: boolean;
  color: string;
  onPrev?: () => void;
  onToggle: () => void;
  onNext?: () => void;
  compact?: boolean;
  testIds?: { prev?: string; toggle?: string; next?: string };
}) {
  return (
    <div className="flex items-center justify-center" style={{ gap: `calc(${compact ? 8 : 28}px * var(--bu, 1))` }}>
      {onPrev && !compact && (
        <GlowButton label="前の曲" color={color} size={46} onPress={onPrev} testId={testIds.prev}>
          <PrevIcon size={18} />
        </GlowButton>
      )}
      <GlowButton label={playing ? '止める' : '流す'} color={color} size={compact ? 44 : 62} primary breathing={playing} onPress={onToggle} testId={testIds.toggle}>
        <PlayPauseIcon playing={playing} size={compact ? 18 : 26} />
      </GlowButton>
      {onNext && (
        <GlowButton label="次の曲" color={color} size={compact ? 44 : 46} onPress={onNext} testId={testIds.next}>
          <NextIcon size={compact ? 16 : 18} />
        </GlowButton>
      )}
    </div>
  );
}
