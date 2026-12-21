'use client';

import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { brushFrame } from '@/lib/moonchat/brushFrame';

/**
 * A flat painted plate with a hand-drawn brush outline (owner 12/21), sized from its content (measured; the path is cached by size + seed): for the small
 * message bubbles. Fill = a flat colour, the outline = one wobbly stroke with a tiny gap plus a thin dry-brush pass. No filters, no per-frame work.
 */
export function BrushPlate({ seed, fill, line = '#8a8fbd', r, style, children, as = 'div', onClick, dashed, ...rest }: { /** an uneven painted-dash pattern for the outline (a draft: not yet a bubble) */ dashed?: string; seed: number; fill: string; line?: string; r?: number; style?: CSSProperties; children?: ReactNode; as?: 'div' | 'button'; onClick?: () => void } & Record<string, unknown>) {
  const ref = useRef<HTMLElement | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const upd = () => setBox((o) => (o.w === el.offsetWidth && o.h === el.offsetHeight ? o : { w: el.offsetWidth, h: el.offsetHeight }));
    upd();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const f = useMemo(() => (box.w && box.h ? brushFrame(seed, box.w, box.h, { r }) : null), [seed, box.w, box.h, r]);
  const Tag = as as 'div';
  return (
    <Tag ref={ref as React.RefObject<HTMLDivElement>} onClick={onClick} {...(rest as object)} style={{ position: 'relative', ...style }}>
      {f && (
        <svg width={box.w} height={box.h} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }} aria-hidden data-brush>
          <path d={f.fill} fill={fill} />
          <path d={f.line.d} fill="none" stroke={line} strokeWidth={f.line.width} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dashed ?? f.line.dash} />
          <path d={f.dry.d} fill="none" stroke={line} strokeOpacity={f.dry.opacity} strokeWidth={f.dry.width} strokeLinecap="round" strokeDasharray={f.dry.dash} />
        </svg>
      )}
      <div style={{ position: 'relative', minWidth: 0 }}>{children}</div>
    </Tag>
  );
}
