'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * The sky's scene wipe (descent onto an island / home): broad dry-brush strokes in cream and soft gold sweep across, cover, and sweep
 * on out (the meadow's parchment palette instead of the trip's dark ink). Same API as InkWipe: `run` is a counter, `onCovered` fires
 * when the screen is covered. Strokes are painted once on canvases.
 */
const COLS = ['#fff6de', '#f2dca4', '#fbefd0', '#e8c77e', '#fff2d2', '#f0d390', '#fdf3dc'];
function stroke(w: number, h: number, col: string, seed: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  let s = seed;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  g.fillStyle = col;
  // the body with a rounded, ragged head and a dry tail
  g.beginPath();
  g.moveTo(h * 0.5, h * 0.12);
  for (let x = h * 0.5; x <= w - h * 0.4; x += 18) g.lineTo(x, h * (0.06 + r() * 0.08));
  g.quadraticCurveTo(w, h * 0.5, w - h * 0.4, h * (0.9 + r() * 0.06));
  for (let x = w - h * 0.4; x >= h * 0.5; x -= 18) g.lineTo(x, h * (0.88 + r() * 0.08));
  g.quadraticCurveTo(0, h * 0.5, h * 0.5, h * 0.12);
  g.fill();
  // bristle streaks along the stroke (darker and lighter)
  for (let i = 0; i < 12; i++) {
    const y = h * (0.12 + r() * 0.76), x0 = r() * w * 0.3, x1 = w * (0.6 + r() * 0.4);
    g.strokeStyle = r() < 0.5 ? 'rgba(160,120,60,0.12)' : 'rgba(255,255,255,0.35)';
    g.lineWidth = 1 + r() * 3;
    g.beginPath();
    g.moveTo(x0, y);
    g.lineTo(x1, y + (r() - 0.5) * 6);
    g.stroke();
  }
  return c.toDataURL('image/webp', 0.85);
}

export function BrushWipe({ run, onCovered }: { run: number; onCovered: () => void }) {
  const [phase, setPhase] = useState<'idle' | 'in' | 'out'>('idle');
  const [imgs, setImgs] = useState<string[]>([]);
  const first = useRef(true);
  const cb = useRef(onCovered);
  cb.current = onCovered;
  // painted in idle time (or at the latest when the wipe starts), not at mount (audit 2026-12-18)
  const make = useRef(() => undefined as void);
  make.current = () => setImgs((p) => (p.length ? p : COLS.map((c, i) => stroke(Math.round(window.innerWidth * 1.5), Math.round(window.innerHeight / 6), c, 17 + i * 31))));
  useEffect(() => {
    const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const id = ric ? ric(() => make.current(), { timeout: 6000 }) : window.setTimeout(() => make.current(), 3000);
    return () => (ric ? (window as unknown as { cancelIdleCallback: (i: number) => void }).cancelIdleCallback(id) : window.clearTimeout(id));
  }, []);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    make.current();
    setPhase('in');
    const t1 = window.setTimeout(() => (cb.current(), setPhase('out')), 620);
    const t2 = window.setTimeout(() => setPhase('idle'), 1300);
    return () => (window.clearTimeout(t1), window.clearTimeout(t2));
  }, [run]);
  if (phase === 'idle' || !imgs.length) return null;
  const N = imgs.length;
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 50, overflow: 'hidden', pointerEvents: 'auto' }} aria-hidden data-brush-wipe={phase}>
      <div style={{ position: 'absolute', inset: 0, background: '#fbefd0', animation: phase === 'in' ? 'bw-fadein .25s ease-out .38s both' : 'bw-fade .45s ease-in forwards' }} />
      {imgs.map((src, i) => {
        const dir = i % 2 ? 1 : -1;
        const tIn = `${i * 45}ms`;
        return (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={i}
            src={src}
            alt=""
            style={{
              position: 'absolute', left: '-25%', width: '150%', top: `${(i / N) * 100 - 3}%`, height: `${100 / N + 9}%`,
              transform: phase === 'in' ? 'translateX(0)' : `translateX(${dir * 110}%)`,
              animation: phase === 'in' ? `${dir > 0 ? 'bw-inL' : 'bw-inR'} .48s cubic-bezier(.3,.7,.3,1) ${tIn} both` : `${dir > 0 ? 'bw-outR' : 'bw-outL'} .55s cubic-bezier(.6,0,.8,.4) ${i * 35}ms both`,
            }}
          />
        );
      })}
      <style>{'@keyframes bw-inL{from{transform:translateX(-110%)}to{transform:translateX(0)}}@keyframes bw-inR{from{transform:translateX(110%)}to{transform:translateX(0)}}@keyframes bw-outR{from{transform:translateX(0)}to{transform:translateX(110%)}}@keyframes bw-outL{from{transform:translateX(0)}to{transform:translateX(-110%)}}@keyframes bw-fade{from{opacity:1}to{opacity:0}}@keyframes bw-fadein{from{opacity:0}to{opacity:1}}'}</style>
    </div>
  );
}
