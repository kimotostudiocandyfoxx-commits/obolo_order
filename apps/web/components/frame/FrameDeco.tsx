'use client';

import { useEffect, useRef } from 'react';

/**
 * Craft for the BIG winged frame (tap card, Showtime card; owner 12/19: "it looks cheap when large"). No glow, no bloom, flat paint only.
 *   ?cardfx=old|a|b|c|new   old = nothing added   a = refined gilt: a brown ink outline round the ring, a thin ink line and a light / shade bevel band on the
 *                           inner rims, a few faint grain arcs   b = a + a shodo-style brush ring behind the frame (dry-brush strokes, pre-painted once into a 2D canvas)
 *                           c = b + a warm paper disc inside the brush ring    new (default) = the recommended one (see CARDFX_DEFAULT)
 */
export type CardFx = 'old' | 'a' | 'b' | 'c';
export const CARDFX_DEFAULT: CardFx = 'b';
export const cardFxOf = (): CardFx => {
  if (typeof window === 'undefined') return CARDFX_DEFAULT;
  const v = new URLSearchParams(window.location.search).get('cardfx');
  return v === 'old' || v === 'a' || v === 'b' || v === 'c' ? v : CARDFX_DEFAULT;
};
const INK = '#5b3a22';
/** where each theme's ring ART sits in its square (centre + outer radius, fractions of d; measured from the webp alpha): the outline and the brush ring follow it */
export const ARTBOX: Record<string, { cx: number; cy: number; r: number }> = { jupiter: { cx: 0.527, cy: 0.502, r: 0.46 }, mercury: { cx: 0.5, cy: 0.5, r: 0.495 } };
export const artBoxOf = (id: string) => ARTBOX[id] ?? { cx: 0.5, cy: 0.5, r: 0.5 };

/** the bevel overlay, painted over the ring art: `hole` = the picture hole's radius, `outer` = the ring's outer radius (both px) */
export function FrameBevel({ d, hole, outer, art }: { d: number; hole: number; outer: number; art: { cx: number; cy: number; r: number } }) {
  const c = d / 2, s = d * 0.011;
  const mid = (hole + outer) / 2;
  return (
    <svg width={d} height={d} viewBox={`0 0 ${d} ${d}`} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} aria-hidden>
      <defs>
        <linearGradient id="fb-hi" x1="0.15" y1="0.1" x2="0.85" y2="0.9">
          <stop offset="0" stopColor="#fff6d8" stopOpacity="0.9" />
          <stop offset="0.5" stopColor="#fff6d8" stopOpacity="0" />
          <stop offset="0.5" stopColor="#5a3418" stopOpacity="0" />
          <stop offset="1" stopColor="#5a3418" stopOpacity="0.5" />
        </linearGradient>
      </defs>
      {/* the outer ink outline (one consistent brown line) */}
      <circle cx={art.cx * d} cy={art.cy * d} r={art.r * d - s * 0.4} fill="none" stroke={INK} strokeWidth={s * 1.4} opacity="0.9" />
      {/* faint wood grain arcs between the rims */}
      {[0.28, 0.5, 0.72].map((k, i) => (
        <path key={i} d={`M ${c + Math.cos(2.4 + i) * (hole + (outer - hole) * k)} ${c + Math.sin(2.4 + i) * (hole + (outer - hole) * k)} A ${hole + (outer - hole) * k} ${hole + (outer - hole) * k} 0 0 1 ${c + Math.cos(3.7 + i) * (hole + (outer - hole) * k)} ${c + Math.sin(3.7 + i) * (hole + (outer - hole) * k)}`} fill="none" stroke="#6e4620" strokeWidth={s * 0.7} strokeLinecap="round" opacity="0.2" />
      ))}
      {/* the inner rims: a light / shade bevel band, then a thin ink line at the hole edge, and a second thin line a little out */}
      <circle cx={c} cy={c} r={hole + (mid - hole) * 0.55} fill="none" stroke="url(#fb-hi)" strokeWidth={s * 2.4} />
      <circle cx={c} cy={c} r={hole + (mid - hole) * 1.15} fill="none" stroke={INK} strokeWidth={s * 0.6} opacity="0.35" />
      <circle cx={c} cy={c} r={hole + s * 0.3} fill="none" stroke={INK} strokeWidth={s * 0.9} opacity="0.85" />
    </svg>
  );
}

/** a shodo-style ink ring: flat tapered brush strokes with dry-brush streaks (bristle gaps), a few flicked dabs; painted ONCE into a 2D canvas (no per-frame cost) */
export function BrushRing({ r, paper = false }: { r: number; paper?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const S = Math.ceil(r * 2.5);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = cv.height = Math.ceil(S * dpr);
    const g = cv.getContext('2d')!;
    g.scale(dpr, dpr);
    g.translate(S / 2, S / 2);
    let sd = 7;
    const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    if (paper) {
      // a warm paper disc with a torn, slightly uneven edge and a soft fibre grain (flat colours)
      g.beginPath();
      for (let i = 0; i <= 120; i++) { const a = (i / 120) * Math.PI * 2, rr = r * (1.08 + Math.sin(a * 5 + 1) * 0.012 + (rnd() - 0.5) * 0.012); i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      g.closePath();
      g.fillStyle = '#f6ead0';
      g.fill();
      g.globalAlpha = 0.18;
      g.strokeStyle = '#b8935a';
      g.lineWidth = 0.7;
      for (let i = 0; i < 160; i++) { const a = rnd() * 6.28, rr = r * (0.3 + rnd() * 0.8), x = Math.cos(a) * rr, y = Math.sin(a) * rr, l = 4 + rnd() * 9, t = rnd() * 6.28; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(t) * l, y + Math.sin(t) * l); g.stroke(); }
      g.globalAlpha = 1;
    }
    // the ring: ~3 long strokes round the circle, each tapering, painted as many thin bristle lines with random gaps (dry brush)
    const R = r * 1.14, strokes = [[-2.6, 0.35], [0.45, 2.55], [2.7, 5.5]];
    for (const [a0, a1] of strokes) {
      const w = r * (0.085 + rnd() * 0.02), n = 15;
      for (let b = 0; b < n; b++) {
        const off = (b / (n - 1) - 0.5) * w;
        g.strokeStyle = b % 5 === 0 ? 'rgba(122,78,42,.8)' : 'rgba(80,50,30,.88)';
        g.lineWidth = w / n * 1.5;
        g.lineCap = 'round';
        const steps = 36;
        let pen = false;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps, a = a0 + (a1 - a0) * t, taper = Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.04)) ** 0.5;
          const gap = rnd() < 0.06 + t * 0.22 + (Math.abs(b - n / 2) / n) * 0.1; // the brush runs dry toward the end of the stroke, and on the outer bristles
          const rr = R + off * taper, x = Math.cos(a) * rr, y = Math.sin(a) * rr;
          if (gap) { pen = false; continue; }
          if (!pen) { g.beginPath(); g.moveTo(x, y); pen = true; } else { g.lineTo(x, y); g.stroke(); g.beginPath(); g.moveTo(x, y); }
        }
      }
    }
    // a few flicked dabs outside the ring
    g.fillStyle = 'rgba(80,50,30,.8)';
    for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, rr = R + r * (0.1 + rnd() * 0.12); g.beginPath(); g.ellipse(Math.cos(a) * rr, Math.sin(a) * rr, 1.5 + rnd() * 2.6, 1 + rnd() * 1.6, a, 0, 6.28); g.fill(); }
  }, [r, S, paper]);
  return <canvas ref={ref} width={S} height={S} style={{ position: 'absolute', left: '50%', top: '50%', width: S, height: S, transform: 'translate(-50%,-50%)', pointerEvents: 'none' }} data-testid="frame-brushring" />;
}

/**
 * The big frame's wings, redrawn (R132 follow-up; owner: layered feathers in 2-3 rows with a brown ink outline and flat shading, smaller and more elegant, no glow).
 * Pure SVG, drawn once per wing (no per-frame cost beyond the CSS flap). ?wing=old|a|b: a = three rows (coverts / secondaries / primaries), soft rounded feathers;
 * b = three rows, slimmer pointed feathers with a faint theme-tinted tip. `old` = the painted art wing of the theme.
 */
export type WingStyle = 'old' | 'a' | 'b';
export const WING_DEFAULT: WingStyle = 'b';
export const wingStyleOf = (): WingStyle => {
  if (typeof window === 'undefined') return WING_DEFAULT;
  const v = new URLSearchParams(window.location.search).get('wing');
  return v === 'old' || v === 'a' || v === 'b' ? v : WING_DEFAULT;
};
const WING_INK = '#8a6a4a';
export function LayeredWing({ variant, tint, edge, left, style }: { variant: 'a' | 'b'; tint: [string, string]; edge: string; left: boolean; style: React.CSSProperties }) {
  const R = [98, 66] as const;
  const slim = variant === 'b';
  // one feather rooted at R, rotated `rot` degrees (0 = straight up), length `len`, half-width `wd`; flat shading = a darker half along one side, a quill line
  const feather = (rot: number, len: number, wd: number, base: string, shade: string, tip?: string, key?: string) => {
    const [x, y] = R, w = slim ? wd * 0.78 : wd, pt = slim ? 0.04 : 0.2; // pointed vs rounded tip
    const d = `M${x} ${y}C${x - w * 1.1} ${y - len * 0.2} ${x - w * 1.2} ${y - len * (0.8 - pt)} ${x - w * 0.2} ${y - len}C${x + w * 0.9} ${y - len * (0.97 - pt * 0.4)} ${x + w * 0.9} ${y - len * 0.3} ${x} ${y}Z`;
    const half = `M${x} ${y}C${x + w * 0.9} ${y - len * 0.3} ${x + w * 0.9} ${y - len * (0.97 - pt * 0.4)} ${x - w * 0.2} ${y - len}C${x - w * 0.1} ${y - len * 0.6} ${x} ${y - len * 0.3} ${x} ${y}Z`;
    return (
      <g key={key} transform={`rotate(${rot} ${x} ${y})`}>
        <path d={d} fill={base} />
        <path d={half} fill={shade} />
        {tip && <path d={`M${x - w * 1.0} ${y - len * 0.8}C${x - w * 1.1} ${y - len * 0.9} ${x - w * 0.5} ${y - len * 1.0} ${x - w * 0.2} ${y - len}C${x + w * 0.6} ${y - len * 0.98} ${x + w * 0.9} ${y - len * 0.9} ${x + w * 0.8} ${y - len * 0.8}Q${x} ${y - len * 0.86} ${x - w * 1.0} ${y - len * 0.8}Z`} fill={tip} opacity=".7" />}
        <path d={d} fill="none" stroke={WING_INK} strokeWidth="1.15" strokeLinejoin="round" />
        <path d={`M${x} ${y - 3}Q${x - w * 0.3} ${y - len * 0.5} ${x - w * 0.15} ${y - len * 0.86}`} fill="none" stroke={WING_INK} strokeWidth=".9" strokeLinecap="round" opacity=".45" />
      </g>
    );
  };
  const rows: { rots: number[]; len: number; wd: number; base: string; shade: string; tip?: string }[] = [
    // back row: the long primaries
    { rots: slim ? [-84, -66, -48, -30, -12] : [-82, -62, -42, -22, -4], len: slim ? 96 : 90, wd: slim ? 17 : 21, base: '#fbf7f0', shade: '#e2d7cc', tip: slim ? tint[0] : undefined },
    // middle row: the secondaries
    { rots: slim ? [-82, -62, -42, -22] : [-80, -58, -36, -14], len: slim ? 68 : 64, wd: slim ? 16 : 19, base: '#fffdf8', shade: '#e9dfd5' },
    // front row: the short coverts (rounded)
    { rots: slim ? [-76, -52, -28, -6] : [-74, -50, -26, -4], len: slim ? 40 : 38, wd: slim ? 13 : 16, base: '#ffffff', shade: '#efe6dd' },
  ];
  return (
    <svg viewBox="0 0 100 100" style={style} aria-hidden>
      <g transform={left ? undefined : 'translate(100 0) scale(-1 1)'}>
        {rows.map((r, i) => <g key={i}>{r.rots.map((rot, k) => feather(rot, r.len, r.wd, r.base, r.shade, r.tip, `${i}${k}`))}</g>)}
        <circle cx={R[0]} cy={R[1]} r="2.6" fill={edge} opacity=".25" />
      </g>
    </svg>
  );
}
