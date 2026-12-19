'use client';

import { BluenaMark } from '@/components/bluena/BluenaMark';
import { useMemo, useState, type ReactNode } from 'react';
import { brushStroke } from '@/lib/meadow/brushPath';

/** the room's small UI kit: parchment chips, brush-ink plates and line icons (umber, no emoji; the meadow HUD's look) */
export const INK = '#6b4a2e';
export const PAPER = '#fff6de';
export const FONT = "'Zen Maru Gothic','M PLUS Rounded 1c','Hiragino Maru Gothic ProN',system-ui,sans-serif";

export function Stroke({ seed, w, h, x = 0, y = 0, fill, opacity = 1, bristles = 7, tip = 0.08, wobble = 0.08 }: { seed: number; w: number; h: number; x?: number; y?: number; fill: string; opacity?: number; bristles?: number; tip?: number; wobble?: number }) {
  const s = useMemo(() => brushStroke(seed, w, h, { bristles, tip, wobble }), [seed, w, h, bristles, tip, wobble]);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: 'absolute', left: x, top: y, overflow: 'visible' }} aria-hidden>
      <g fill={fill} opacity={opacity}>
        <path d={s.body} />
        {s.bristles.map((d, i) => <path key={i} d={d} />)}
      </g>
    </svg>
  );
}

export type GlyphK = 'pouch' | 'door' | 'pin' | 'moon' | 'left' | 'right' | 'edit' | 'up' | 'down' | 'newest' | 'check' | 'undo' | 'circle' | 'square' | 'plus';
export function Glyph({ k, size = 20 }: { k: GlyphK; size?: number }) {
  const p = { fill: 'none', stroke: INK, strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  // Bluena: the painted cloud-cradle orb (components/bluena/BluenaMark.tsx)
  if (k === 'pouch') return <BluenaMark size={size * 1.55} />;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden style={{ flex: 'none' }}>
      {k === 'door' && (<><path {...p} d="M6 21V11a6 6 0 0 1 12 0v10z" fill="#e2a66a" /><path {...p} d="M4 21h16" /><circle cx="15" cy="15" r="1.2" fill={INK} /></>)}
      {k === 'pin' && (<><path {...p} d="M9 4h6l-1 5 3 3H7l3-3z" fill="#f59bb4" /><path {...p} d="M12 12v8" /></>)}
      {k === 'moon' && <path {...p} d="M15 4a8 8 0 1 0 5 12A7 7 0 0 1 15 4z" fill="#f4e3a6" />}
      {k === 'left' && <path {...p} d="M14 6l-6 6 6 6" />}
      {k === 'right' && <path {...p} d="M10 6l6 6-6 6" />}
      {k === 'up' && <path {...p} d="M6 14l6-6 6 6" />}
      {k === 'down' && <path {...p} d="M6 10l6 6 6-6" />}
      {k === 'edit' && (<><path {...p} d="M5 19l1-4 9-9 3 3-9 9z" fill="#f2d37a" /><path {...p} d="M13 8l3 3" /></>)}
      {k === 'newest' && (<><path {...p} d="M12 4l2.2 4.6 5 .7-3.6 3.5.9 5L12 15.4 7.5 17.8l.9-5L4.8 9.3l5-.7z" fill="#f2d37a" /></>)}
      {k === 'check' && <path {...p} d="M5 12l4 4 10-10" />}
      {k === 'undo' && (<><path {...p} d="M8 8H14a5 5 0 0 1 0 10H9" /><path {...p} d="M11 5L8 8l3 3" /></>)}
      {k === 'circle' && <circle {...p} cx="12" cy="12" r="7.5" fill="#f6dca6" />}
      {k === 'square' && <rect {...p} x="4.5" y="4.5" width="15" height="15" rx="3" fill="#f6dca6" />}
      {k === 'plus' && <path {...p} d="M12 6v12M6 12h12" />}
    </svg>
  );
}

/** a parchment chip (the meadow token look) */
export function BrushChip({ children, onClick, testid, active = false, disabled = false, big = false }: { children: ReactNode; onClick: () => void; testid?: string; active?: boolean; disabled?: boolean; big?: boolean }) {
  return (
    <button
      data-testid={testid}
      disabled={disabled}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => (e.stopPropagation(), onClick())}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 6, background: active ? '#f7d9a6' : PAPER, color: INK, border: `2px solid ${active ? '#d9a94b' : `${INK}33`}`, borderRadius: 999,
        boxShadow: '0 2px 0 #d9c49a', font: `800 ${big ? 15 : 13}px ${FONT}`, padding: big ? '10px 16px' : '8px 12px', lineHeight: 1, opacity: disabled ? 0.45 : 1, whiteSpace: 'nowrap', minHeight: 44,
      }}
    >
      {children}
    </button>
  );
}

/**
 * The round / square setting as a quiet corner control (audit: a long-press on the room opened it by accident): a small icon showing the
 * current shape in the bottom-left corner; tap = the two shapes slide out; tap one = set (two deliberate taps, icons only).
 */
export function ShapeCorner({ shape, onPick, bottom, k = 1, testid = 'shape-corner' }: { shape: 'round' | 'square'; onPick: (s: 'round' | 'square') => void; bottom: string; k?: number; testid?: string }) {
  const [open, setOpen] = useState(false);
  const stop = (e: React.PointerEvent) => e.stopPropagation();
  return (
    <div onPointerDown={stop} style={{ position: 'absolute', left: 10, bottom, display: 'flex', alignItems: 'center', gap: 8, transform: `scale(${k})`, transformOrigin: '0 100%' }} data-testid={testid}>
      <button aria-label="かたち" onClick={() => setOpen((v) => !v)} style={{ width: 44, height: 44, borderRadius: 99, background: `${PAPER}cc`, border: `1.5px solid ${INK}33`, display: 'grid', placeItems: 'center', padding: 0, opacity: open ? 1 : 0.7 }} data-testid={`${testid}-toggle`}>
        <Glyph k={shape === 'round' ? 'circle' : 'square'} size={18} />
      </button>
      {open &&
        (['round', 'square'] as const).map((s) => (
          <button key={s} aria-label={s === 'round' ? 'まる' : 'しかく'} onClick={() => (onPick(s), setOpen(false))} data-testid={`shape-${s}`} style={{ width: 42, height: 42, borderRadius: 99, background: shape === s ? '#f7d9a6' : PAPER, border: `2px solid ${shape === s ? '#d9a94b' : `${INK}22`}`, display: 'grid', placeItems: 'center', padding: 0, boxShadow: '0 2px 0 #d9c49a' }}>
            <Glyph k={s === 'round' ? 'circle' : 'square'} size={22} />
          </button>
        ))}
    </div>
  );
}
/** HUD scale for big screens (iPad): 1 on phones, up to 1.5 */
export const hudScale = () => (typeof window === 'undefined' ? 1 : Math.max(1, Math.min(1.5, Math.min(window.innerWidth, window.innerHeight) / 430)));
