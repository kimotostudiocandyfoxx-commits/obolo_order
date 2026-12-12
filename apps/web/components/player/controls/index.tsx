'use client';

/**
 * Client 2026-12-05: the player's buttons, time and progress bar in the app's night-sea magic — glassy circles with a
 * soft inner glow and a thin luminous rim in the song's light colour, a ripple of starlight on a press, ⏯ morphing
 * smoothly and breathing while it plays; a slim glowing track whose playhead is a small orb with a halo (drag to seek);
 * tabular numerals. Shared by the Mercury player and mini-bar (and meant for the theater, the places and the island).
 */

import { useRef, useState, type CSSProperties, type ReactNode } from 'react';

/** the fonts the app already loads (app/layout.tsx): Shippori Mincho for the magic words, the rounded face for the rest */
/**
 * client 2026-12-12 (見て楽しむ・旅して楽しむ・上空 at production level): the shows, rides and the sky share the chat's
 * AC type system (components/talk/RuneText.tsx) — titles / names in Shippori Mincho B1, labels and buttons in
 * Zen Maru Gothic; the old faces stay as fallbacks
 */
export const MAGIC_SERIF = "'Shippori Mincho B1', 'Shippori Mincho', 'Hiragino Mincho ProN', 'Yu Mincho', 'Noto Serif JP', serif";
export const MAGIC_ROUND = "'Zen Maru Gothic', 'M PLUS Rounded 1c', 'Hiragino Maru Gothic ProN', 'Hiragino Sans', sans-serif";

export const CONTROL_KEYFRAMES = `
@keyframes ctlBreath{0%,100%{box-shadow:0 0 14px var(--glow-a),inset 0 0 12px var(--glow-b)}50%{box-shadow:0 0 26px var(--glow-a),inset 0 0 18px var(--glow-b)}}
@keyframes ctlRipple{from{transform:scale(.4);opacity:.85}to{transform:scale(1.9);opacity:0}}
@keyframes ctlSpark{0%{transform:translate(0,0) scale(1);opacity:1}100%{transform:translate(var(--dx),var(--dy)) scale(.2);opacity:0}}
@keyframes ctlShimmer{0%{transform:translateX(-120%)}100%{transform:translateX(220%)}}
@keyframes ctlOrb{0%,100%{box-shadow:0 0 8px 2px var(--glow-a),0 0 18px 6px var(--glow-c)}50%{box-shadow:0 0 12px 3px var(--glow-a),0 0 26px 9px var(--glow-c)}}
`;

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

type Burst = { id: number; x: number; y: number };

/**
 * a glassy round button: translucent, an inner glow and a thin luminous rim in `color`, a ripple and a few sparks of
 * starlight from the point pressed; `breathing` makes its glow rise and fall (⏯ while a song plays)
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
  const [bursts, setBursts] = useState<Burst[]>([]);
  const n = useRef(0);
  const vars = {
    '--glow-a': tint(color, primary ? 0.55 : 0.35),
    '--glow-b': tint(color, primary ? 0.45 : 0.28),
  } as CSSProperties;
  const st: CSSProperties = {
    ...vars,
    width: Math.max(44, size),
    height: Math.max(44, size),
    color: '#fbfdff',
    background: primary
      ? `radial-gradient(circle at 35% 28%, rgba(255,255,255,.42), ${tint(color, 0.32)} 45%, rgba(10,18,44,.55) 100%)`
      : `radial-gradient(circle at 35% 28%, rgba(255,255,255,.22), ${tint(color, 0.14)} 50%, rgba(8,14,36,.45) 100%)`,
    border: `1px solid ${tint(color, primary ? 0.85 : 0.6)}`,
    boxShadow: `0 0 ${primary ? 18 : 10}px ${tint(color, primary ? 0.5 : 0.3)}, inset 0 0 ${primary ? 14 : 10}px ${tint(color, 0.35)}, inset 0 1px 1px rgba(255,255,255,.5)`,
    WebkitBackdropFilter: 'blur(6px)',
    backdropFilter: 'blur(6px)',
    animation: breathing ? 'ctlBreath 2.6s ease-in-out infinite' : undefined,
    filter: `drop-shadow(0 0 6px ${tint(color, 0.35)})`,
  };
  return (
    <button
      type="button"
      aria-label={label}
      className="relative flex shrink-0 items-center justify-center rounded-full transition-transform duration-150 active:scale-90"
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
      <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
        {bursts.map((b) => (
          <span key={b.id}>
            <span
              className="absolute rounded-full"
              style={{ left: b.x - size / 2, top: b.y - size / 2, width: size, height: size, background: `radial-gradient(circle, ${tint(color, 0.55)}, transparent 65%)`, animation: 'ctlRipple .6s ease-out forwards' }}
            />
          </span>
        ))}
      </span>
      {bursts.map((b) =>
        [0, 1, 2, 3, 4].map((k) => {
          const a = (k / 5) * Math.PI * 2 + b.id;
          return (
            <span
              key={`${b.id}-${k}`}
              className="pointer-events-none absolute h-1 w-1 rounded-full bg-white"
              style={{ left: b.x, top: b.y, boxShadow: `0 0 6px ${color}`, ['--dx' as string]: `${Math.cos(a) * size * 0.55}px`, ['--dy' as string]: `${Math.sin(a) * size * 0.55}px`, animation: 'ctlSpark .6s ease-out forwards' } as CSSProperties}
            />
          );
        }),
      )}
      <span className="relative" style={{ filter: `drop-shadow(0 0 4px ${tint(color, 0.9)})` }}>
        {children}
      </span>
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
 * the progress bar: a slim track, the played part a gradient from the song's colour to moonlight white with a soft
 * shimmer passing along it, the playhead a small glowing orb; drag or tap to seek (no seek when `onSeek` is not given)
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
  const at = (x: number) => {
    const r = bar.current?.getBoundingClientRect();
    return r ? seekAt(x, r.left, r.width, d) : 0;
  };
  return (
    <div
      ref={bar}
      className="relative h-6 w-full cursor-pointer"
      style={{ touchAction: 'none', ['--glow-a' as string]: tint(color, 0.95), ['--glow-c' as string]: tint(color, 0.35) } as CSSProperties}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (!onSeek || !d) return;
        e.currentTarget.setPointerCapture(e.pointerId);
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
    >
      <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full" style={{ background: 'rgba(255,255,255,.16)', boxShadow: 'inset 0 0 2px rgba(0,0,0,.5)' }} />
      <div
        className="absolute left-0 top-1/2 h-[3px] -translate-y-1/2 overflow-hidden rounded-full"
        style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${tint(color, 0.95)}, #f4f8ff)`, boxShadow: `0 0 8px ${tint(color, 0.8)}`, transition: drag == null ? 'width .25s linear' : undefined }}
      >
        {playing && <div className="absolute inset-y-0 w-1/3" style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.85), transparent)', animation: 'ctlShimmer 2.4s ease-in-out infinite' }} />}
      </div>
      <div
        className="absolute top-1/2 rounded-full bg-white"
        style={{
          left: `${pct}%`,
          width: drag != null ? 14 : 10,
          height: drag != null ? 14 : 10,
          transform: 'translate(-50%,-50%)',
          boxShadow: `0 0 8px 2px ${tint(color, 0.95)}, 0 0 18px 6px ${tint(color, 0.35)}`,
          animation: playing && drag == null ? 'ctlOrb 2.2s ease-in-out infinite' : undefined,
          transition: drag == null ? 'left .25s linear, width .15s, height .15s' : 'width .15s, height .15s',
        }}
      />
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
      <TimeLabels sec={scrub ?? sec} duration={duration} className="-mt-1" />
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
    <div className={`flex items-center justify-center ${compact ? 'gap-2' : 'gap-7'}`}>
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
