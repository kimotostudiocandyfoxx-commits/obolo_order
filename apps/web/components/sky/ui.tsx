'use client';

import { useEffect, useRef } from 'react';

/** the sky exploration's UI kit: the meadow's parchment tokens (cream paper, umber ink, no glow, no emoji) and the hold-to-move touch */
export const INK = '#6b4a2e';
export const PAPER = '#fff6de';
export const PAPER2 = '#f2e2b8';
export const ACCENT = '#f4a98a';
export const FONT = '"M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", system-ui, sans-serif';
export const round: React.CSSProperties = { background: PAPER, borderRadius: 999, border: `2px solid ${INK}22`, boxShadow: '0 2px 0 #d9c49a', display: 'grid', placeItems: 'center', padding: 0, color: INK };
export const token: React.CSSProperties = { background: PAPER, color: INK, border: `2px solid ${INK}33`, borderRadius: 999, boxShadow: '0 2px 0 #d9c49a', fontWeight: 700, fontSize: 13, padding: '6px 12px', lineHeight: 1, fontFamily: FONT };
export const sheet: React.CSSProperties = { background: PAPER, color: INK, borderRadius: 22, border: `2px solid ${INK}33`, boxShadow: '0 4px 0 #d9c49a', fontFamily: FONT };
export const stop = (e: React.PointerEvent) => e.stopPropagation();
/** pointer capture, quietly (synthetic pointers have none) */
export function capture(e: React.PointerEvent) {
  try {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  } catch {
    /* no active pointer */
  }
}
export const TOP = 'max(12px, env(safe-area-inset-top))';
export const BOTTOM = 'max(14px, env(safe-area-inset-bottom))';

/** simple brush-weight line icons (umber) */
export function Icon({ k, size = 24 }: { k: 'home' | 'map' | 'sky' | 'pouch' | 'down'; size?: number }) {
  const p = { fill: 'none', stroke: INK, strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      {k === 'pouch' && (<><path {...p} d="M7 9c-2 2-3 5-2 8 1 2 3 3 7 3s6-1 7-3c1-3 0-6-2-8z" fill="#f6c9d6" /><path {...p} d="M8 9h8M9 9l-1-3h8l-1 3" /></>)}
      {k === 'home' && (<><path {...p} d="M4 11l8-6 8 6" /><path {...p} d="M6 10v9h12v-9" fill="#f2e2b8" /><path {...p} d="M10 19v-5h4v5" /></>)}
      {k === 'map' && (<><path {...p} d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2z" fill="#cfe8b0" /><path {...p} d="M9 4v14M15 6v14" /></>)}
      {k === 'sky' && (<><path {...p} d="M5 16c-2 0-3-1.5-3-3s1.4-3 3-3c.4-2.5 2.5-4 5-4 2.2 0 4 1.3 4.7 3.2C15.2 9 15.6 9 16 9c2.5 0 4 1.8 4 3.6S18.6 16 16.5 16z" fill="#e6e4f6" /><path {...p} d="M12 21v-6m-2.5 2.5L12 15l2.5 2.5" /></>)}
      {k === 'down' && (<><path {...p} d="M12 4v11m-4-4l4 4 4-4" /><path {...p} d="M5 20h14" /></>)}
    </svg>
  );
}

/** the sky compass (north up: the camera never turns, so it is fixed and matches the map) */
export function Compass({ size = 52 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 52 52" aria-label="方角">
      <circle cx="26" cy="26" r="24" fill={PAPER} stroke={`${INK}55`} strokeWidth="2" />
      <circle cx="26" cy="26" r="18" fill="none" stroke={`${INK}22`} strokeWidth="1.5" strokeDasharray="2 3" />
      <path d="M26 6l4.5 20h-9z" fill="#e8705a" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M26 46l4.5-20h-9z" fill={PAPER2} stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M8 26l18-3.5v7zM44 26l-18-3.5v7z" fill="#e9dcc0" stroke={`${INK}99`} strokeWidth="1" strokeLinejoin="round" />
      <text x="26" y="16.5" textAnchor="middle" fontSize="8" fontWeight="800" fill="#fff" fontFamily={FONT}>北</text>
    </svg>
  );
}

export type Steer = { hold: boolean; dx: number; dz: number; amt: number };
/**
 * the meadow's touch rule, shared: hold = move toward the finger (screen direction = world direction, the camera never turns; the
 * strength grows with the distance from the figure), a short tap = pick. Returns pointer handlers for the full-screen layer.
 */
export function useHoldSteer(inp: React.MutableRefObject<Steer>, anchor: () => { x: number; y: number }, onTap: (x: number, y: number) => void, reach = 110) {
  const down = useRef<{ x: number; y: number; t: number; id: number } | null>(null);
  const cb = useRef({ anchor, onTap });
  cb.current = { anchor, onTap };
  const steer = (x: number, y: number) => {
    const a = cb.current.anchor();
    const dx = x - a.x, dy = y - a.y, l = Math.hypot(dx, dy);
    if (l < 14) return void (inp.current = { hold: true, dx: 0, dz: 0, amt: 0 });
    inp.current = { hold: true, dx: dx / l, dz: dy / l, amt: Math.min(1, l / reach) };
  };
  useEffect(() => {
    const id = window.setInterval(() => {
      const d = down.current;
      if (d && performance.now() - d.t > 140 && !inp.current.hold) steer(d.x, d.y);
    }, 60);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return {
    onPointerDown(e: React.PointerEvent) {
      down.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
      capture(e);
    },
    onPointerMove(e: React.PointerEvent) {
      const d = down.current;
      if (!d || d.id !== e.pointerId) return;
      if (performance.now() - d.t > 140 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) steer(e.clientX, e.clientY);
    },
    onPointerUp(e: React.PointerEvent) {
      const d = down.current;
      down.current = null;
      inp.current = { hold: false, dx: 0, dz: 0, amt: 0 };
      if (d && performance.now() - d.t < 260 && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 12) cb.current.onTap(e.clientX, e.clientY);
    },
    onPointerCancel() {
      down.current = null;
      inp.current = { hold: false, dx: 0, dz: 0, amt: 0 };
    },
  };
}
