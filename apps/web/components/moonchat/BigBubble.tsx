'use client';

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { blobPath, cloudPath, tailGeometry, tailPathTo } from '@/lib/moonchat/bubble';

/**
 * ONE big soft hand-painted speech bubble (owner 12/21), shared by the Bati chat and the friend chat. Flat fill, cream edge, a faint dry-brush inner line, no glow.
 * `tip` = where the tail points, as a function returning CLIENT coordinates (the speaker's mouth / head) or null for no tail; it is read after every layout
 * and when the bubble or `watch` element resizes, so the tail follows the figure. The tail is drawn in the same SVG, behind the content; a figure
 * drawn above the bubble (higher z-index) hides the tail's end, so it seems to come out of the mouth.
 */
const CREAM = '#fff6de';
export function BigBubble({ kind = 'blob', fill, seed = 3, tip, watch, style, innerStyle, children, edge = 4 }: { kind?: 'blob' | 'cloud'; fill: string; seed?: number; tip?: () => { x: number; y: number } | null; /** extra element whose size/position changes move the tip */ watch?: () => Element | null; style?: CSSProperties; /** the content box (e.g. flex: 1 to fill a tall bubble) */ innerStyle?: CSSProperties; children?: ReactNode; edge?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [t, setT] = useState<{ x: number; y: number } | null>(null);
  const last = useRef<{ w: number; h: number; x: number; y: number; has: boolean }>({ w: -1, h: -1, x: 0, y: 0, has: false });
  const measure = () => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    const p = tip?.();
    const r = el.getBoundingClientRect();
    const x = p ? Math.round(p.x - r.left) : 0, y = p ? Math.round(p.y - r.top) : 0;
    const L = last.current;
    // set state only on a real change (no no-op updates: a layout effect that runs after every render must not feed itself)
    if (L.w !== w || L.h !== h) { L.w = w; L.h = h; setBox({ w, h }); }
    if (L.has !== !!p || (p && (L.x !== x || L.y !== y))) { L.has = !!p; L.x = x; L.y = y; setT(p ? { x, y } : null); }
  };
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const w = watch?.();
    if (w) ro.observe(w);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { w, h } = box;
  const bumps = Math.max(9, Math.round((w + h) / 42));
  const d = w && h ? (kind === 'cloud' ? cloudPath(w, h, { bumps, pad: 18 }) : blobPath(w, h, { seed, pad: 4 })) : '';
  const d2 = w && h ? (kind === 'cloud' ? cloudPath(w, h, { bumps, pad: 28 }) : blobPath(w, h, { seed: seed + 5, pad: 13, rough: 0.05 })) : '';
  const tg = w && h && t ? tailGeometry(w, h, t) : null;
  return (
    <div ref={ref} data-bigbubble={kind} data-tail={tg ? tg.side : 'none'} style={{ position: 'relative', ...style }}>
      <svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', overflow: 'visible' }} aria-hidden>
        {tg && t && <path data-tail-path d={tailPathTo(tg.from, t, tg.base)} fill={fill} stroke={CREAM} strokeWidth={edge} strokeLinejoin="round" />}
        <path d={d} fill={fill} stroke={CREAM} strokeWidth={edge} strokeLinejoin="round" />
        {/* the tail's fill again over the seam, so the bubble's edge does not cut across its foot */}
        {tg && t && <path d={tailPathTo({ x: tg.from.x + (tg.side === 'left' ? 3 : tg.side === 'right' ? -3 : 0), y: tg.from.y + (tg.side === 'top' ? 3 : tg.side === 'bottom' ? -3 : 0) }, t, tg.base - edge * 1.6)} fill={fill} />}
        <path d={d2} fill="none" stroke={CREAM} strokeOpacity=".22" strokeWidth="2" strokeDasharray="46 12 9 20" strokeLinecap="round" />
      </svg>
      <div style={{ position: 'relative', ...innerStyle }}>{children}</div>
    </div>
  );
}
