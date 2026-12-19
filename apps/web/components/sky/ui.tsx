'use client';

import { BluenaMark } from '@/components/bluena/BluenaMark';
import { useKeySteer } from '@/lib/input/parity';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { tokensFor } from '@/lib/screen/screenClass';
// the plain parser and the Japanese model only (budoux's main entry touches `window` at import; lib/story/phrases.ts)
import { Parser } from 'budoux/module/parser.js';
import { model as jaModel } from 'budoux/module/data/models/ja.js';

const budoux = new Parser(jaModel);
/**
 * Japanese text that wraps only between phrases (文節, BudouX): 「行きたい島を / えらぼう」, never 「え / らぼう」. Every hint and
 * line of the sky / island HUD goes through this.
 */
export function Phrased({ text }: { text: string }) {
  const parts = useMemo(() => text.split('\n').map((l) => budoux.parse(l)), [text]);
  return (
    <span style={{ wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>
      {parts.map((ps, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {ps.map((p, j) => (
            <Fragment key={j}>
              {p}
              <wbr />
            </Fragment>
          ))}
        </Fragment>
      ))}
    </span>
  );
}

/**
 * The HUD scale (client: the buttons and chips looked tiny on iPad): 1 on a phone (390 x 844), growing with the screen up to 1.45.
 * Clusters scale with a transform from their corner, so their places stay put.
 */
export function hudScaleOf(w: number, h: number) {
  // a TV (seen from the sofa) takes the shared TV scale (lib/screen/screenClass tokensFor: tap targets >= 64 px, conformance matrix)
  const tk = tokensFor(w, h);
  if (tk.cls === 'tv') return tk.uiScale;
  return Math.max(1, Math.min(1.45, Math.min(w / 390, h / 844)));
}
export function useHudScale() {
  const [s, setS] = useState(() => (typeof window === 'undefined' ? 1 : hudScaleOf(window.innerWidth, window.innerHeight)));
  useEffect(() => {
    const on = () => setS(hudScaleOf(window.innerWidth, window.innerHeight));
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return s;
}

/** an empty state: one painted motif (a sleepy cloud puff, brush-weight) and one short line */
export function PaintedEmpty({ text, size = 64 }: { text: string; size?: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'center', padding: '4px 2px' }} data-empty>
      <svg width={size} height={size * 0.62} viewBox="0 0 100 62" aria-hidden>
        <path d="M18 50c-9 0-14-6-13-12 1-7 8-10 14-8 1-10 10-17 20-15 6-9 21-10 28 0 9-2 18 5 17 14 8 1 12 7 10 13-2 5-6 8-12 8z" fill="#eeeaf8" stroke="#8f86b8" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M14 50c10 3 52 4 74 0" fill="none" stroke="#c9c2e6" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
        <path d="M38 34q4 3 8 0M56 34q4 3 8 0" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
        <path d="M76 12h7l-7 7h7M86 4h5l-5 5h5" fill="none" stroke="#a99fcc" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <ellipse cx="34" cy="41" rx="4" ry="2" fill="#f6c9d6" opacity="0.8" />
        <ellipse cx="68" cy="41" rx="4" ry="2" fill="#f6c9d6" opacity="0.8" />
      </svg>
      <div style={{ fontSize: 13, fontWeight: 700, color: INK, opacity: 0.85 }}>
        <Phrased text={text} />
      </div>
    </div>
  );
}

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
  // Bluena (the kept works' count): the painted cloud-cradle orb, a little larger than the line icons (it fills its round token)
  if (k === 'pouch') return <BluenaMark size={size * 1.55} />;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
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
export function useHoldSteer(inp: React.MutableRefObject<Steer>, anchor: () => { x: number; y: number }, onTap: (x: number, y: number, press: { x: number; y: number; steered: boolean }) => void, reach = 110) {
  useKeySteer(inp, true); // arrows / WASD steer like a finger hold (input parity)
  const down = useRef<{ x: number; y: number; t: number; id: number; steered?: boolean } | null>(null);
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
      // one finger steers: a second finger while one is down is ignored
      if (down.current && down.current.id !== e.pointerId) return;
      down.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
      capture(e);
    },
    onPointerMove(e: React.PointerEvent) {
      const d = down.current;
      if (!d || d.id !== e.pointerId) return;
      // a finger that travelled is steering: its release is never a tap on a seat, even back where it began
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) d.steered = true;
      if (performance.now() - d.t > 140 || d.steered) steer(e.clientX, e.clientY);
    },
    onPointerUp(e: React.PointerEvent) {
      const d = down.current;
      if (d && d.id !== e.pointerId) return;
      down.current = null;
      inp.current = { hold: false, dx: 0, dz: 0, amt: 0 };
      if (d && performance.now() - d.t < 260 && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 12) cb.current.onTap(e.clientX, e.clientY, { x: d.x, y: d.y, steered: !!d.steered });
    },
    // a cancelled touch releases the hold, never a tap
    onPointerCancel(e: React.PointerEvent) {
      if (down.current && down.current.id !== e.pointerId) return;
      down.current = null;
      inp.current = { hold: false, dx: 0, dz: 0, amt: 0 };
    },
  };
}
