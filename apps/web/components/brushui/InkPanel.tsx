'use client';

import type { CSSProperties, ReactNode } from 'react';
import { pick, spriteUrl } from '@/lib/brushui/sprites';
import { BRUSH_FACE, PLAIN_FACE } from '@/lib/brushui/tokens';
import { useUiTokens } from './BrushUi';

/**
 * A panel / card painted on the screen (client 2026-12-14: 白い角丸の吹き出しやガラス板をやめて、筆のタッチに). Night ink
 * with a faint painted-canvas grain; its four edges are brush strokes (a block of paint along each side), so the panel
 * reads as a patch of paint laid over the painting — never a rectangle with a border. One CSS mask of five layers: no
 * canvas, no filter. The title is in the brush face.
 *   <InkPanel title="ミナト★のシアター">…</InkPanel>
 */
const EDGE = 14;

export function panelMask(key: string): CSSProperties {
  const h = spriteUrl(pick('slab', `${key}h`));
  const h2 = spriteUrl(pick('slab', `${key}h2`));
  const v = spriteUrl(`${pick('slab', `${key}v`)}-v` as Parameters<typeof spriteUrl>[0]);
  const v2 = spriteUrl(`${pick('slab', `${key}v2`)}-v` as Parameters<typeof spriteUrl>[0]);
  const e = `calc(${EDGE}px * var(--bu, 1))`;
  const image = ['linear-gradient(#000, #000)', `url(${h})`, `url(${h2})`, `url(${v})`, `url(${v2})`].join(', ');
  const size = [`calc(100% - ${e} * 1.6) calc(100% - ${e} * 1.6)`, `100% calc(${e} * 2.4)`, `100% calc(${e} * 2.4)`, `calc(${e} * 2.4) 100%`, `calc(${e} * 2.4) 100%`].join(', ');
  const pos = ['center', 'center top', 'center bottom', 'left center', 'right center'].join(', ');
  return {
    WebkitMaskImage: image,
    maskImage: image,
    WebkitMaskSize: size,
    maskSize: size,
    WebkitMaskPosition: pos,
    maskPosition: pos,
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
  };
}

export function InkPanel({
  title,
  children,
  tone = 'ink',
  appear = true,
  className,
  style,
  id,
}: {
  title?: ReactNode;
  children?: ReactNode;
  /** ink: night paint (the default, over a bright painting); light: the planet's light (a note, a reward) */
  tone?: 'ink' | 'light';
  /** ink in from the left when it mounts */
  appear?: boolean;
  className?: string;
  style?: CSSProperties;
  id?: string;
}) {
  const t = useUiTokens();
  const key = typeof title === 'string' ? title : (id ?? 'panel');
  const paint = tone === 'light' ? t.light : t.ink;
  const words = tone === 'light' ? t.textOnLight : t.text;
  return (
    <section id={id} className={`${appear ? 'bu-ink-in' : ''} ${className ?? ''}`} style={{ position: 'relative', padding: 'calc(22px * var(--bu, 1)) calc(24px * var(--bu, 1))', color: words, fontFamily: PLAIN_FACE, ...style }}>
      <span aria-hidden style={{ position: 'absolute', inset: 0, background: paint, opacity: tone === 'light' ? 0.97 : 0.9, pointerEvents: 'none', ...panelMask(key) }}>
        <span style={{ position: 'absolute', inset: 0, backgroundImage: 'url(/brush/canvas.webp)', backgroundSize: '256px', mixBlendMode: tone === 'light' ? 'multiply' : 'overlay', opacity: 0.35 }} />
      </span>
      {title && (
        <h2 style={{ position: 'relative', margin: '0 0 calc(10px * var(--bu, 1))', fontFamily: BRUSH_FACE, fontWeight: 400, fontSize: 'calc(20px * var(--bu, 1))', letterSpacing: '0.04em', lineHeight: 1.3, WebkitTextStroke: `0.03em ${words}` }}>{title}</h2>
      )}
      <div style={{ position: 'relative', fontSize: 'calc(14px * var(--bu, 1))', lineHeight: 1.7 }}>{children}</div>
    </section>
  );
}
