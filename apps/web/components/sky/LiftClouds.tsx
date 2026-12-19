'use client';

import { useEffect, useRef, useState } from 'react';
import { CLOUD_STYLE, paintLumps, type Lump } from './skyPaint';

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
/** the longest the cover waits for the next scene */
const HOLD_MAX = 6000;

function paintLayer(w: number, h: number, seed: number, solid: boolean) {
  const c = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  let s = seed;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  // the cover is painted in the sky's cloud style (components/sky/skyPaint): a soft solid core, its two edges broken into lumps, loose
  // puffs above and below; no streaks (they read as rain)
  const core0 = h * 0.3, core1 = h * 0.7;
  if (solid) {
    const gr = g.createLinearGradient(0, core0, 0, core1);
    gr.addColorStop(0, '#fbf8f6');
    gr.addColorStop(0.5, '#f4f0f9');
    gr.addColorStop(1, '#ebe6f6');
    g.fillStyle = gr;
    g.fillRect(0, core0, w, core1 - core0);
  }
  const L: Lump[] = [];
  for (const edge of [core0, core1]) {
    const dir = edge === core0 ? -1 : 1;
    for (let x = -30; x < w + 30; x += 30 + r() * 28) {
      const rad = 34 + r() * 44;
      L.push([x, edge + dir * (r() * rad * 0.6), rad]);
    }
  }
  for (let i = 0; i < 20; i++) L.push([r() * w, r() < 0.5 ? r() * core0 * 0.9 : core1 + r() * (h - core1) * 0.9, 18 + r() * 38]);
  if (!solid) g.globalAlpha = 0.85;
  paintLumps(g, L, CLOUD_STYLE, r);
  return c.toDataURL('image/webp', 0.9);
}

/**
 * `dir` 'down' (rising: the clouds pass down the screen) or 'up' (coming down: they pass up it); `ready` holds the cover until the next
 * scene has drawn (at most HOLD_MAX ms), so it never opens onto an empty frame.
 */
export function LiftClouds({ run, onCovered, onDone, label = 'そらへ', dir = 'down', ready }: { run: number; onCovered: () => void; onDone: () => void; label?: string; dir?: 'down' | 'up'; ready?: () => boolean }) {
  const [t, setT] = useState(-1);
  const [imgs, setImgs] = useState<string[] | null>(null);
  const cb = useRef({ onCovered, onDone, ready });
  cb.current = { onCovered, onDone, ready };
  const state = useRef({ covered: false, done: false, t0: 0, skip: false });
  // the three full-screen layers are painted and encoded off the first frames (idle time, or at the latest when the lift starts), not at mount (audit 2026-12-18)
  const make = useRef(() => undefined as void);
  make.current = () => setImgs((p) => p ?? [paintLayer(window.innerWidth, window.innerHeight * 1.5, 11, true), paintLayer(window.innerWidth, window.innerHeight * 1.3, 37, false), paintLayer(window.innerWidth, window.innerHeight * 1.2, 71, false)]);
  useEffect(() => {
    const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const id = ric ? ric(() => make.current(), { timeout: 6000 }) : window.setTimeout(() => make.current(), 3000);
    return () => (ric ? (window as unknown as { cancelIdleCallback: (i: number) => void }).cancelIdleCallback(id) : window.clearTimeout(id));
  }, []);
  useEffect(() => {
    if (run <= 0) return;
    make.current();
    state.current = { covered: false, done: false, t0: performance.now(), skip: false };
    let raf = 0, held = 0, last = performance.now();
    const tick = () => {
      const s = state.current;
      const now = performance.now();
      // hold at the cover until the next scene is ready (its time does not run while held)
      if (s.covered && !s.skip && (now - s.t0 - held) / TOTAL >= OUT_FROM && cb.current.ready && !cb.current.ready() && held < HOLD_MAX) held += now - last;
      last = now;
      let k = Math.min(1, (now - s.t0 - held) / TOTAL);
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
    const y = t < OUT_FROM ? start + (cover - start) * ein : cover + (end - cover) * eout;
    // coming down: the same pass mirrored (in from below, out above)
    return dir === 'up' ? H - lh - y : y;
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
      {label && t > 0.2 && t < 0.6 && <div style={{ position: 'absolute', left: 0, right: 0, top: '46%', textAlign: 'center', zIndex: 6, color: '#6b4a2e', fontWeight: 800, fontSize: 20, letterSpacing: 4, opacity: Math.min(1, (0.6 - t) * 6, (t - 0.2) * 6) }}>{label}</div>}
    </div>
  );
}
