'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { blobPath, cloudPath, fitBlob, HUG_P, tailGeometry, tailPathTo, textMaxHeight, textMaxWidth } from '@/lib/moonchat/bubble';

/**
 * ONE big soft hand-painted speech bubble (owner 12/21), shared by the Bati chat and the friend chat. Flat fill, cream edge, a faint dry-brush inner line, no glow.
 * `tip` = where the tail points, as a function returning CLIENT coordinates (the speaker's mouth / head) or null for no tail; it is read after every layout
 * and when the bubble or `watch` element resizes, so the tail follows the figure. The tail is drawn in the same SVG, behind the content; a figure
 * drawn above the bubble (higher z-index) hides the tail's end, so it seems to come out of the mouth.
 */
const CREAM = '#fff6de';
export function BigBubble({ kind = 'blob', fill, seed = 3, tip, watch, style, innerStyle, hug, children, edge = 4, onOverflow }: { /** hug + maxH: called (every 150 ms while true) when the text is taller than the bubble can hold: the owner shrinks the font so nothing is ever clipped */ onOverflow?: () => void; kind?: 'blob' | 'cloud'; fill: string; seed?: number; tip?: () => { x: number; y: number } | null; /** extra element whose size/position changes move the tip */ watch?: () => Element | null; style?: CSSProperties; /** the content box (e.g. flex: 1 to fill a tall bubble) */ innerStyle?: CSSProperties; /** size the bubble FROM its text (measured): clear padding all round, wraps at maxW */ hug?: { /** superellipse exponent of the blob (default HUG_P): a higher one has squarer corners, so more of the bubble is usable text room */ p?: number; pad: number; maxW: number; /** taller text scrolls (newest line kept in view) */ maxH?: number; minW?: number; minH?: number }; children?: ReactNode; edge?: number }) {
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
  // hug: the text block is measured, the bubble made big enough for it (corners and wobble included)
  const probe = useRef<HTMLDivElement>(null);
  const [tb, setTb] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    if (!hug) return;
    const el = probe.current;
    if (!el) return;
    const upd = () => { const w = el.offsetWidth, h = el.offsetHeight; setTb((o) => (o.w === w && o.h === h ? o : { w, h })); };
    upd();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    return () => ro.disconnect();
  }, [!!hug]);
  useLayoutEffect(() => { const el = probe.current; if (hug?.maxH && el) el.scrollTop = el.scrollHeight; }, [tb.h, hug?.maxH]);
  const ovRef = useRef(onOverflow); ovRef.current = onOverflow;
  useEffect(() => {
    if (!hug?.maxH || !onOverflow) return;
    const id = window.setInterval(() => { const el = probe.current; if (el && el.scrollHeight > el.clientHeight + 1) ovRef.current?.(); }, 150);
    return () => clearInterval(id);
  }, [!!hug?.maxH, !!onOverflow]);
  const hugSize = hug && tb.w ? fitBlob(tb.w, tb.h, { pad: hug.pad, p: hug.p ?? HUG_P, minW: hug.minW, minH: hug.minH }) : null;
  const { w, h } = box;
  const bumps = Math.max(9, Math.round((w + h) / 42));
  const d = w && h ? (kind === 'cloud' ? cloudPath(w, h, { bumps, pad: 18 }) : blobPath(w, h, { seed, pad: 4, p: hug ? (hug.p ?? HUG_P) : undefined })) : '';
  const d2 = w && h ? (kind === 'cloud' ? cloudPath(w, h, { bumps, pad: 28 }) : blobPath(w, h, { seed: seed + 5, pad: 13, rough: 0.05, p: hug ? (hug.p ?? HUG_P) : undefined })) : '';
  // a tip inside the bubble (the speaker stands over it) needs no tail
  const inside = !!t && t.x > 0 && t.x < w && t.y > 0 && t.y < h;
  const tg = w && h && t && !inside ? tailGeometry(w, h, t) : null;
  return (
    <div ref={ref} data-bigbubble={kind} data-tail={tg ? tg.side : 'none'} style={{ position: 'relative', ...(hug ? { display: 'flex', alignItems: 'center', justifyContent: 'center', width: hugSize?.w, height: hugSize?.h, visibility: hugSize ? 'visible' : 'hidden' } : null), ...style }}>
      <svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', overflow: 'visible' }} aria-hidden>
        {tg && t && <path data-tail-path d={tailPathTo(tg.from, t, tg.base)} fill={fill} stroke={CREAM} strokeWidth={edge} strokeLinejoin="round" />}
        <path d={d} fill={fill} stroke={CREAM} strokeWidth={edge} strokeLinejoin="round" />
        {/* the tail's fill again over the seam, so the bubble's edge does not cut across its foot */}
        {tg && t && <path d={tailPathTo({ x: tg.from.x + (tg.side === 'left' ? 3 : tg.side === 'right' ? -3 : 0), y: tg.from.y + (tg.side === 'top' ? 3 : tg.side === 'bottom' ? -3 : 0) }, t, tg.base - edge * 1.6)} fill={fill} />}
        <path d={d2} fill="none" stroke={CREAM} strokeOpacity=".22" strokeWidth="2" strokeDasharray="46 12 9 20" strokeLinecap="round" />
      </svg>
      {hug ? <div ref={probe} data-hug-text style={{ position: 'relative', width: 'max-content', maxWidth: textMaxWidth(hug.maxW, { pad: hug.pad, p: hug.p ?? HUG_P }), ...(hug.maxH ? { maxHeight: textMaxHeight(hug.maxH, { pad: hug.pad, p: hug.p ?? HUG_P }), overflowY: 'auto' as const, scrollbarWidth: 'none' as const } : null), ...innerStyle }}>{children}</div> : <div style={{ position: 'relative', ...innerStyle }}>{children}</div>}
    </div>
  );
}
