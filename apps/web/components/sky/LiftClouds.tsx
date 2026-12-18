'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * The lift-off cutscene's painted clouds (sky exploration phase 1, ~2 s, skippable): you rise, so brush-painted clouds rush DOWN the
 * screen in three layers (parallax), cover it for a moment (the scene below is swapped there: `onCovered`) and part below while the sky
 * scene's own camera keeps rising. Plain DOM + canvases painted once; no glow. `run` is a counter: each change plays it once.
 */
/** prefers-reduced-motion: a short, gentle version */
const CALM = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const TOTAL = CALM ? 900 : 2000;
const COVER_AT = 0.36;
const OUT_FROM = 0.44;

function paintLayer(w: number, h: number, seed: number, solid: boolean) {
  const c = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  let s = seed;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const lump = (x: number, y: number, rad: number, shade: string, lit: string) => {
    g.fillStyle = shade;
    g.beginPath();
    g.arc(x, y + rad * 0.12, rad, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = lit;
    g.beginPath();
    g.arc(x - rad * 0.08, y - rad * 0.1, rad * 0.86, 0, Math.PI * 2);
    g.fill();
  };
  // a solid core (the cover), its two edges broken into round puffs
  const core0 = h * 0.3, core1 = h * 0.7;
  if (solid) {
    g.fillStyle = '#f6f2f8';
    g.fillRect(0, core0, w, core1 - core0);
  }
  for (const edge of [core0, core1]) {
    const dir = edge === core0 ? -1 : 1;
    for (let x = -30; x < w + 30; x += 34 + r() * 30) {
      const rad = 36 + r() * 46;
      lump(x, edge + dir * (r() * rad * 0.7), rad, '#d8d3ef', '#fbf8f4');
    }
  }
  // loose puffs above and below
  for (let i = 0; i < 22; i++) {
    const y = r() < 0.5 ? r() * core0 * 0.9 : core1 + r() * (h - core1) * 0.9;
    lump(r() * w, y, 18 + r() * 40, solid ? '#dcd7f0' : 'rgba(216,211,239,0.8)', solid ? '#fdfbf7' : 'rgba(253,251,247,0.85)');
  }
  // dry-brush streaks (the painted feel): thin pale strokes along the travel, a few lavender shadows
  for (let i = 0; i < 26; i++) {
    const x = r() * w, y = core0 - 60 + r() * (core1 - core0 + 120), len = 14 + r() * 40;
    g.strokeStyle = r() < 0.6 ? 'rgba(255,255,255,0.4)' : 'rgba(196,189,236,0.28)';
    g.lineWidth = 3 + r() * 6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + (r() - 0.5) * 12, y + len * 0.5, x + (r() - 0.5) * 8, y + len);
    g.stroke();
  }
  return c.toDataURL('image/webp', 0.9);
}

export function LiftClouds({ run, onCovered, onDone, label = 'そらへ' }: { run: number; onCovered: () => void; onDone: () => void; label?: string }) {
  const [t, setT] = useState(-1);
  const [imgs, setImgs] = useState<string[] | null>(null);
  const cb = useRef({ onCovered, onDone });
  cb.current = { onCovered, onDone };
  const state = useRef({ covered: false, done: false, t0: 0, skip: false });
  useEffect(() => {
    const w = window.innerWidth, h = window.innerHeight;
    setImgs([paintLayer(w, h * 1.5, 11, true), paintLayer(w, h * 1.3, 37, false), paintLayer(w, h * 1.2, 71, false)]);
  }, []);
  useEffect(() => {
    if (run <= 0) return;
    state.current = { covered: false, done: false, t0: performance.now(), skip: false };
    let raf = 0;
    const tick = () => {
      const s = state.current;
      let k = Math.min(1, (performance.now() - s.t0) / TOTAL);
      if (s.skip) k = 1;
      if (k >= COVER_AT && !s.covered) (s.covered = true), cb.current.onCovered();
      setT(k);
      if (k >= 1) {
        if (!s.done) (s.done = true), cb.current.onDone();
        setT(-1);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run]);
  if (t < 0 || !imgs) return null;
  const H = typeof window !== 'undefined' ? window.innerHeight : 844;
  // layer centre y over time: in from above (ease out) to cover, hold, then out below (ease in)
  const yOf = (speed: number, lh: number) => {
    // nearer layers (speed 1) travel further and faster than the far ones (parallax); all are gone by the end
    const inK = Math.min(1, t / COVER_AT), outK = Math.min(1, (Math.max(0, (t - OUT_FROM) / (1 - OUT_FROM))) * (0.85 + 0.35 * speed));
    const ein = 1 - Math.pow(1 - inK, 3), eout = outK * outK;
    const start = -lh - (1 - speed) * H * 0.4, cover = (H - lh) / 2, end = H + 20;
    return t < OUT_FROM ? start + (cover - start) * ein : cover + (end - cover) * eout;
  };
  const layers = [
    { img: imgs[2], lh: H * 1.2, speed: 0.75, op: 0.75, z: 1 },
    { img: imgs[1], lh: H * 1.3, speed: 0.9, op: 0.85, z: 2 },
    { img: imgs[0], lh: H * 1.5, speed: 1.0, op: 1, z: 3 },
  ];
  const skip = () => {
    state.current.skip = true;
  };
  return (
    <div onPointerDown={(e) => (e.stopPropagation(), skip())} style={{ position: 'absolute', inset: 0, zIndex: 40, overflow: 'hidden', touchAction: 'none' }} aria-label="スキップ" data-lift={t.toFixed(2)}>
      {layers.map((l, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={i} src={l.img} alt="" style={{ position: 'absolute', left: 0, width: '100%', height: l.lh, top: 0, transform: `translateY(${yOf(l.speed, l.lh)}px)`, opacity: l.op, zIndex: l.z, pointerEvents: 'none' }} />
      ))}
      <div style={{ position: 'absolute', top: 'max(14px, env(safe-area-inset-top))', right: 14, zIndex: 5, background: '#fff6de', color: '#6b4a2e', border: '2px solid #6b4a2e33', borderRadius: 999, padding: '6px 12px', fontSize: 12, fontWeight: 700 }}>タップでスキップ</div>
      {t > 0.2 && t < 0.6 && <div style={{ position: 'absolute', left: 0, right: 0, top: '46%', textAlign: 'center', zIndex: 6, color: '#6b4a2e', fontWeight: 800, fontSize: 20, letterSpacing: 4, opacity: Math.min(1, (0.6 - t) * 6, (t - 0.2) * 6) }}>{label}</div>}
    </div>
  );
}
