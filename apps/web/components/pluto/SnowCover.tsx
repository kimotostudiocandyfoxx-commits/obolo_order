'use client';
// The cover of Pluto while something is still loading: the planet's own evening (lilac to blush, the painted snowy trees at the lower edge) with snow falling. It goes away in a short fade as soon as the scene behind it is complete.
import { useEffect, useRef, useState } from 'react';

const TREES: [cell: number, left: number, w: number, bottom: number][] = [[6, -12, 46, -5], [1, 70, 48, -6], [4, 17, 34, -7], [0, 52, 32, -5], [5, 38, 26, -8], [3, -6, 34, -12], [2, 84, 30, -11]];
export function SnowCover({ on, testid = 'snow-cover', z = 20 }: { on: boolean; testid?: string; z?: number }) {
  const cv = useRef<HTMLCanvasElement>(null), [gone, setGone] = useState(!on);
  useEffect(() => { if (on) { setGone(false); return; } const t = window.setTimeout(() => setGone(true), 520); return () => window.clearTimeout(t); }, [on]);
  useEffect(() => {
    if (gone) return; const c = cv.current, g = c?.getContext('2d'); if (!c || !g) return; let raf = 0; const calm = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const rnd = (i: number, k: number) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
    const draw = (now: number) => {
      const w = c.clientWidth, h = c.clientHeight, d = Math.min(2, window.devicePixelRatio || 1); if (c.width !== Math.round(w * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); const t = calm ? 3 : now / 1000;
      for (let i = 0; i < 90; i++) { const s = 1.6 + rnd(i, 2) * 3.6, y = ((rnd(i, 1) * h + t * (26 + s * 13)) % (h + 20)) - 10, x = rnd(i, 0) * w + Math.sin(t * 0.7 + i) * 9; g.globalAlpha = 0.55 + rnd(i, 3) * 0.45; g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(x, y, s, s * 1.12, 0.3, 0, Math.PI * 2); g.fill(); }
      if (!calm) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw); return () => cancelAnimationFrame(raf);
  }, [gone]);
  if (gone) return null;
  return (
    <div data-testid={testid} aria-hidden style={{ position: 'absolute', inset: 0, zIndex: z, overflow: 'hidden', background: 'linear-gradient(#b9b0ea 0%, #d8c3ee 42%, #f5d9e6 74%, #fbf3f8 100%)', opacity: on ? 1 : 0, transition: 'opacity 450ms', pointerEvents: on ? 'auto' : 'none' }}>
      {TREES.map(([cell, left, w, bottom], i) => <div key={i} style={{ position: 'absolute', left: `${left}%`, bottom: `${bottom}%`, width: `${w}%`, aspectRatio: '0.75', background: 'url(/pluto/trees.webp) no-repeat', backgroundSize: '400% 200%', backgroundPosition: `${((cell % 4) / 3) * 100}% ${Math.floor(cell / 4) * 100}%` }} />)}
      <canvas ref={cv} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
    </div>
  );
}
