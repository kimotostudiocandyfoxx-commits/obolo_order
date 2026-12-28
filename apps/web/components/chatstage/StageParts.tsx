'use client';
import type { CSSProperties } from 'react';
import { C, FONT } from './MoonWindow';

export const hdrBtn: CSSProperties = { pointerEvents: 'auto', width: 44, height: 44, border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', borderRadius: 22, WebkitTapHighlightColor: 'transparent', touchAction: 'manipulation' };
export const field: CSSProperties = { boxSizing: 'border-box', border: `2px solid ${C.lav}`, borderRadius: 12, background: C.cream, color: C.night, fontFamily: FONT, fontSize: 16, lineHeight: 1.5, padding: '9px 12px', outline: 'none', userSelect: 'text', WebkitUserSelect: 'text' };
export const roundBtn: CSSProperties = { flex: 'none', width: 48, height: 48, borderRadius: 24, border: 'none', background: C.cream, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent' };


/** the moon: flat night sky, a few star dots, a far moon disc, a flat grey-lilac ground with craters. No gradients that glow, no blur. */
export function Backdrop({ w, h, horizon }: { w: number; h: number; horizon: number }) {
  const stars = Array.from({ length: 26 }, (_, i) => ({ x: ((i * 97 + 31) % 100) / 100 * w, y: ((i * 53 + 17) % 100) / 100 * horizon * 0.8, r: 0.8 + ((i * 7) % 3) * 0.5 }));
  const cr = [[0.18, 0.1, 54, 12], [0.7, 0.2, 80, 16], [0.42, 0.34, 40, 9], [0.88, 0.52, 60, 12], [0.1, 0.62, 90, 18], [0.55, 0.78, 110, 20]];
  return (
    <svg aria-hidden width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }}>
      <rect width={w} height={h} fill={C.sky} />
      {stars.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={C.cream} opacity={0.55} />)}
      <circle cx={w * 0.8} cy={horizon * 0.34} r={Math.min(w, 420) * 0.09} fill="#f4ecd2" />
      <circle cx={w * 0.8 - Math.min(w, 420) * 0.025} cy={horizon * 0.34 - 4} r={Math.min(w, 420) * 0.085} fill={C.sky} opacity={0.0} />
      <path d={`M0 ${horizon} Q ${w * 0.5} ${horizon - 26} ${w} ${horizon} L ${w} ${h} L 0 ${h} Z`} fill={C.ground} />
      {cr.map(([x, y, rw, rh], i) => <ellipse key={i} cx={x * w} cy={horizon + 14 + y * (h - horizon)} rx={rw as number} ry={rh as number} fill={C.groundDark} />)}
    </svg>
  );
}


export const StageStyles = () => <style>{'.cs-spin{display:inline-block;animation:cs-rot 1.2s linear infinite}@keyframes cs-rot{to{transform:rotate(360deg)}}@keyframes cs-cut{from{opacity:.7}to{opacity:0}}@keyframes cs-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){.cs-spin{animation:none}[data-cs-anim]{animation:none!important}[data-cut-fade]{animation-duration:.2s!important}}'}</style>;

