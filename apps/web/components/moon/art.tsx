'use client';

import type { CSSProperties } from 'react';
import { pickChibi2d, type Chibi2dPick } from '@/lib/user/chibi2d';
import { chibiRecordOf } from '@/lib/moon/moonMock';

export const INK = '#6b4a2e';
export const CREAM = '#fff6de';
export const FONT = "'Kaisei Decol', 'M PLUS Rounded 1c', system-ui, sans-serif";

/** a friend's picture: the per-user 2D chibi (thumb) where the file exists, else the 3D head's front frame (the `cards` strip), else a plain block */
export function Figure({ userId, h, style }: { userId: string; h: number; style?: CSSProperties }) {
  const pick: Chibi2dPick = pickChibi2d(chibiRecordOf(userId), h, { force: true });
  if (pick.kind === 'chibi2d') {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={pick.url} alt="" draggable={false} loading="lazy" style={{ height: h, width: (h * pick.w) / pick.h, display: 'block', pointerEvents: 'none', ...style }} />;
  }
  if (pick.kind === 'cards') {
    // the 3D head's front frame is a bust: drawn smaller, standing on the same spot
    const bh = h * 0.5;
    const s = bh / pick.frame.h;
    return <div style={{ height: bh, width: pick.frame.w * s, marginTop: h - bh, backgroundImage: `url(${pick.url})`, backgroundSize: `${pick.sheet.w * s}px ${pick.sheet.h * s}px`, backgroundPosition: '0 0', pointerEvents: 'none', ...style }} />;
  }
  return <div style={{ height: h, width: h * 0.66, borderRadius: 12, background: '#6b4a2e22', ...style }} />;
}

/** a round head crop for lists and group clusters */
export function Avatar({ userId, size, style }: { userId: string; size: number; style?: CSSProperties }) {
  const pick = pickChibi2d(chibiRecordOf(userId), size * 2.2, { force: true });
  let bg: CSSProperties = {};
  if (pick.kind === 'chibi2d') {
    const w = size * 1.7;
    bg = { backgroundImage: `url(${pick.url})`, backgroundSize: `${w}px auto`, backgroundPosition: '50% 2%' };
  } else if (pick.kind === 'cards') {
    const s = (size * 1.25) / pick.frame.h;
    bg = { backgroundImage: `url(${pick.url})`, backgroundSize: `${pick.sheet.w * s}px ${pick.sheet.h * s}px`, backgroundPosition: `${-(pick.frame.w * s - size) / 2}px ${-(pick.frame.h * s - size) / 2}px` };
  }
  return <div style={{ width: size, height: size, borderRadius: '50%', background: '#f3e4c2', backgroundRepeat: 'no-repeat', border: `2px solid ${CREAM}`, boxSizing: 'border-box', flex: 'none', ...bg, ...style }} />;
}

/** unread: a small flat speech bubble with the count (no glow, no emoji) */
export function UnreadBadge({ n, size = 26, style }: { n: number; size?: number; style?: CSSProperties }) {
  if (n <= 0) return null;
  const t = n > 99 ? '99+' : String(n);
  const w = size * (t.length > 2 ? 1.5 : t.length > 1 ? 1.25 : 1);
  return (
    <svg data-unread={n} width={w} height={size * 1.2} viewBox={`0 0 ${w} ${size * 1.2}`} style={{ display: 'block', pointerEvents: 'none', ...style }}>
      <path d={`M${size * 0.3} ${size} L${size * 0.18} ${size * 1.2} L${size * 0.55} ${size} Z`} fill="#e8573d" />
      <rect x="0" y="0" width={w} height={size} rx={size * 0.5} fill="#e8573d" />
      <text x={w / 2} y={size * 0.7} textAnchor="middle" fontSize={size * 0.58} fontWeight={800} fill="#fff" fontFamily={FONT}>{t}</text>
    </svg>
  );
}

/** tiny flat white brush-dab sparkles (four-point dabs, no blur) */
export function Dabs({ w = 60, h = 60, n = 5, seed = 1, style }: { w?: number; h?: number; n?: number; seed?: number; style?: CSSProperties }) {
  const pts = Array.from({ length: n }, (_, i) => {
    const r = (k: number) => { const x = Math.sin(seed * 97 + i * 31 + k * 7) * 10000; return x - Math.floor(x); };
    return { x: 4 + r(1) * (w - 8), y: 4 + r(2) * (h - 8), s: 2.2 + r(3) * 3.2 };
  });
  return (
    <svg width={w} height={h} style={{ position: 'absolute', pointerEvents: 'none', ...style }}>
      {pts.map((p, i) => <path key={i} d={`M${p.x} ${p.y - p.s} L${p.x + p.s * 0.35} ${p.y - p.s * 0.35} L${p.x + p.s} ${p.y} L${p.x + p.s * 0.35} ${p.y + p.s * 0.35} L${p.x} ${p.y + p.s} L${p.x - p.s * 0.35} ${p.y + p.s * 0.35} L${p.x - p.s} ${p.y} L${p.x - p.s * 0.35} ${p.y - p.s * 0.35} Z`} fill="#fff" />)}
    </svg>
  );
}

export type MarkKind = 'heart' | 'sweat' | 'lines' | 'anger' | 'sparkle';
/** a flat manga mark by the head (same marks as chatFx's gag marks: sweat, anger, shock lines, heart) */
export function Mark({ kind, size = 44, style }: { kind: MarkKind; size?: number; style?: CSSProperties }) {
  const c = { position: 'absolute' as const, pointerEvents: 'none' as const, ...style };
  if (kind === 'sparkle') return <Dabs w={size * 1.6} h={size * 1.4} n={6} seed={3} style={c} />;
  return (
    <svg data-mark={kind} width={size} height={size} viewBox="0 0 40 40" style={c}>
      {kind === 'heart' && <path d="M20 34 C6 24 5 13 12 10 C16 8.5 19 11 20 14 C21 11 24 8.5 28 10 C35 13 34 24 20 34 Z" fill="#ef6f86" />}
      {kind === 'sweat' && <path d="M20 5 C26 15 30 20 30 25 A10 10 0 0 1 10 25 C10 20 14 15 20 5 Z" fill="#7cc4ee" />}
      {kind === 'lines' && <g stroke={INK} strokeWidth="3" strokeLinecap="round"><path d="M8 30 L14 22" /><path d="M20 34 L20 24" /><path d="M32 30 L26 22" /></g>}
      {kind === 'anger' && <g stroke="#e8573d" strokeWidth="4" strokeLinecap="round"><path d="M10 14 C16 14 16 8 16 8" /><path d="M30 14 C24 14 24 8 24 8" /><path d="M10 26 C16 26 16 32 16 32" /><path d="M30 26 C24 26 24 32 24 32" /></g>}
    </svg>
  );
}
