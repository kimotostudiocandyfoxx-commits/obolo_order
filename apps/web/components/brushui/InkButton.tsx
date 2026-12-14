'use client';

import { forwardRef, useCallback, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode, type PointerEvent as RPointerEvent } from 'react';
import { haptic, type Haptic } from '@/lib/brushui/haptics';
import { playSe, type BrushSe } from '@/lib/brushui/sound';
import { family, hash01, pick } from '@/lib/brushui/sprites';
import { BRUSH_FACE, PLAIN_FACE } from '@/lib/brushui/tokens';
import { useUiTokens } from './BrushUi';
import { InkSprite, InkStroke } from './InkStroke';

/**
 * The kit's button (client 2026-12-14: 全惑星のUIを筆のタッチで、操作感を本番レベルに): a block of paint behind the words
 * instead of a rounded pill. It sinks the instant the finger lands (before it lifts), lets a few ink stars fly from where
 * it was pressed, plays its sound (confirm / tap / cancel) and buzzes where the phone can.
 *  - primary: the planet's light stroke, words in night ink, the brush face — the one thing to do on a screen
 *  - secondary: night ink over the painting, light words
 *  - quiet: a dry scrape under the words (とじる, あとで)
 * The hit area is never under 44 px (×--bu on bigger screens), whatever the drawn stroke's size.
 */
export type InkButtonVariant = 'primary' | 'secondary' | 'quiet';
type Size = 'sm' | 'md' | 'lg';

const H: Record<Size, number> = { sm: 40, md: 50, lg: 60 };
const FONT: Record<Size, number> = { sm: 14, md: 17, lg: 21 };
const SOUND: Record<InkButtonVariant, BrushSe> = { primary: 'confirm', secondary: 'tap', quiet: 'tap' };
const BUZZ: Record<InkButtonVariant, Haptic> = { primary: 'confirm', secondary: 'tap', quiet: 'tap' };

export interface InkButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  children: ReactNode;
  variant?: InkButtonVariant;
  size?: Size;
  /** the sound on press (default by variant; `cancel` for a back / close; null for none) */
  sound?: BrushSe | null;
  /** a stroke chosen by this key instead of the label (the same button keeps the same stroke) */
  strokeKey?: string;
  /** an icon before the words */
  icon?: ReactNode;
  /** a slow breath to draw the eye (the one call to action of a screen; off with reduced motion) */
  breathe?: boolean;
  /** full width of its row */
  block?: boolean;
}

export const InkButton = forwardRef<HTMLButtonElement, InkButtonProps>(function InkButton(
  { children, variant = 'primary', size = 'md', sound, strokeKey, icon, breathe, block, className, style, onClick, onPointerDown, disabled, ...rest },
  ref,
) {
  const t = useUiTokens();
  const [down, setDown] = useState(false);
  const [splash, setSplash] = useState<{ id: number; x: number; y: number }[]>([]);
  const seq = useRef(0);
  const key = strokeKey ?? (typeof children === 'string' ? children : variant);
  const h = H[size];
  const sprite = variant === 'quiet' ? pick('dry', key) : pick('slab', key);
  const paint = variant === 'primary' ? t.light : variant === 'secondary' ? t.inkLift : t.light;
  const words = variant === 'primary' ? t.textOnLight : t.text;
  const press = useCallback(
    (e: RPointerEvent<HTMLButtonElement>) => {
      onPointerDown?.(e);
      if (disabled) return;
      setDown(true);
      const r = e.currentTarget.getBoundingClientRect();
      const id = ++seq.current;
      setSplash((s) => [...s.slice(-2), { id, x: e.clientX - r.left, y: e.clientY - r.top }]);
      setTimeout(() => setSplash((s) => s.filter((x) => x.id !== id)), 700);
    },
    [disabled, onPointerDown],
  );
  const lift = useCallback(() => setDown(false), []);
  const scale = `var(--bu, 1)`;
  const s: CSSProperties = {
    position: 'relative',
    display: block ? 'flex' : 'inline-flex',
    width: block ? '100%' : undefined,
    alignItems: 'center',
    justifyContent: 'center',
    gap: `calc(8px * ${scale})`,
    minHeight: `max(44px, calc(${h}px * ${scale}))`,
    minWidth: `max(44px, calc(${h * 1.6}px * ${scale}))`,
    padding: `0 calc(${Math.round(h * 0.8)}px * ${scale})`,
    border: 0,
    background: 'transparent',
    color: words,
    fontFamily: variant === 'primary' ? BRUSH_FACE : PLAIN_FACE,
    fontWeight: variant === 'primary' ? 400 : 700,
    fontSize: `calc(${FONT[size]}px * ${scale})`,
    letterSpacing: variant === 'primary' ? '0.08em' : '0.04em',
    lineHeight: 1.1,
    cursor: disabled ? 'default' : 'pointer',
    // the brush face is thin: a stroke of its own colour thickens it a touch (the 筆 chat's per-kind widths)
    WebkitTextStroke: variant === 'primary' ? `0.035em ${words}` : undefined,
    animation: breathe && !down ? 'bu-breathe 2.8s ease-in-out infinite' : undefined,
    ...style,
  };
  return (
    <button
      ref={ref}
      type="button"
      {...rest}
      disabled={disabled}
      aria-disabled={disabled || undefined}
      data-down={down ? '1' : undefined}
      className={`bu-press bu-anim ${className ?? ''}`}
      style={s}
      onPointerDown={press}
      onPointerUp={lift}
      onPointerLeave={lift}
      onPointerCancel={lift}
      onClick={(e) => {
        if (disabled) return;
        const snd = sound === undefined ? SOUND[variant] : sound;
        if (snd) playSe(snd);
        haptic(snd === 'cancel' ? 'tap' : BUZZ[variant]);
        onClick?.(e);
      }}
    >
      <StrokeFill sprite={sprite} colour={paint} variant={variant} h={h} />
      {icon && <span style={{ position: 'relative', display: 'inline-flex' }}>{icon}</span>}
      <span style={{ position: 'relative', whiteSpace: 'nowrap' }}>{children}</span>
      {splash.map((p) => (
        <Splash key={p.id} x={p.x} y={p.y} colour={variant === 'primary' ? t.textOnLight : t.glint} seed={p.id + hash01(key)} />
      ))}
    </button>
  );
});

/** the stroke behind the words, at the button's drawn height (×--bu): measured by CSS, so the shape is never squashed */
function StrokeFill({ sprite, colour, variant, h }: { sprite: Parameters<typeof InkStroke>[0]['sprite']; colour: string; variant: InkButtonVariant; h: number }) {
  // the stroke is drawn a little taller than the box (paint spills past the edge) and at a slight tilt
  const tilt = variant === 'quiet' ? -1.2 : -0.8;
  return (
    <span aria-hidden style={{ position: 'absolute', left: '-6%', right: '-6%', top: '50%', height: `calc(${Math.round(h * 1.18)}px * var(--bu, 1))`, transform: `translateY(-50%) rotate(${tilt}deg)`, pointerEvents: 'none' }}>
      <ScaledStroke sprite={sprite} colour={colour} h={Math.round(h * 1.18)} opacity={variant === 'secondary' ? 0.95 : variant === 'quiet' ? 0.32 : 1} />
    </span>
  );
}

/** InkStroke at h × --bu: the caps' sizes are px, so the stroke is drawn at the phone height and scaled as a whole */
export function ScaledStroke({ sprite, colour, h, opacity }: { sprite: Parameters<typeof InkStroke>[0]['sprite']; colour: string; h: number; opacity: number }) {
  return (
    <span style={{ position: 'absolute', left: 0, top: 0, height: h, width: `calc(100% / var(--bu, 1))`, transform: 'scale(var(--bu, 1))', transformOrigin: '0 0' }}>
      <InkStroke sprite={sprite} h={h} colour={colour} opacity={opacity} />
    </span>
  );
}

/** a few ink stars fly from where the finger landed (the press splash) */
export function Splash({ x, y, colour, seed }: { x: number; y: number; colour: string; seed: number }) {
  const stars = family('star');
  return (
    <span aria-hidden className="bu-anim" style={{ position: 'absolute', left: x, top: y, width: 0, height: 0, pointerEvents: 'none' }}>
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 + seed * 3;
        const d = 18 + ((seed * 97 + i * 13) % 14);
        const w = 7 + ((i * 5 + Math.floor(seed * 10)) % 6);
        return (
          <span
            key={i}
            className="bu-anim"
            style={
              {
                position: 'absolute',
                left: 0,
                top: 0,
                '--dx': `${Math.cos(a) * d}px`,
                '--dy': `${Math.sin(a) * d}px`,
                '--r': `${(i * 47) % 90}deg`,
                animation: `bu-splash ${420 + i * 30}ms cubic-bezier(.2,.7,.3,1) both`,
              } as CSSProperties
            }
          >
            <InkSprite sprite={stars[i % stars.length]} w={w} colour={colour} />
          </span>
        );
      })}
    </span>
  );
}
