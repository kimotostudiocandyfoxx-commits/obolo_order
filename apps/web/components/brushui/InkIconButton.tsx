'use client';

import { forwardRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { haptic } from '@/lib/brushui/haptics';
import { playSe, type BrushSe } from '@/lib/brushui/sound';
import { pick } from '@/lib/brushui/sprites';
import { useUiTokens } from './BrushUi';
import { InkSprite } from './InkStroke';

/**
 * A round icon button on an ink blot (client 2026-12-14): the many little buttons of the homes (keyboard, Bati, sound,
 * close) were plain glass circles and some had no name. Here the name is required (`label`: read aloud and shown to a
 * long press), the blot is the planet's night ink, the hit area at least 44 px (×--bu), and it sinks at once.
 */
export interface InkIconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> {
  label: string;
  children: ReactNode;
  /** drawn size of the blot (phone px; ×--bu) */
  size?: number;
  tone?: 'ink' | 'light';
  sound?: BrushSe | null;
}

export const InkIconButton = forwardRef<HTMLButtonElement, InkIconButtonProps>(function InkIconButton({ label, children, size = 44, tone = 'ink', sound = 'tap', className, style, onClick, ...rest }, ref) {
  const t = useUiTokens();
  const [down, setDown] = useState(false);
  const blot = pick('bloom', label);
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      data-down={down ? '1' : undefined}
      className={`bu-press ${className ?? ''}`}
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: `max(44px, calc(${size}px * var(--bu, 1)))`,
        height: `max(44px, calc(${size}px * var(--bu, 1)))`,
        border: 0,
        padding: 0,
        background: 'transparent',
        color: tone === 'light' ? t.textOnLight : t.text,
        cursor: 'pointer',
        ...style,
      }}
      onPointerDown={() => setDown(true)}
      onPointerUp={() => setDown(false)}
      onPointerLeave={() => setDown(false)}
      onPointerCancel={() => setDown(false)}
      onClick={(e) => {
        if (sound) playSe(sound);
        haptic('tap');
        onClick?.(e);
      }}
    >
      <span aria-hidden style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%) rotate(-8deg)', width: '118%', pointerEvents: 'none' }}>
        <InkSprite sprite={blot} w={0} colour={tone === 'light' ? t.light : t.inkLift} opacity={tone === 'light' ? 1 : 0.92} style={{ width: '100%', height: 'auto', aspectRatio: '1.25 / 1' }} />
      </span>
      <span style={{ position: 'relative', display: 'inline-flex', width: '52%', height: '52%', alignItems: 'center', justifyContent: 'center' }}>{children}</span>
    </button>
  );
});
