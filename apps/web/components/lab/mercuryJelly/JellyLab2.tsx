'use client';

/**
 * Lab (2026-12-16, v2): Mercury jelly with the member's own GENERATED painted mini on top. The jelly is one painted,
 * jelly-only picture (public/lab/mercury-jelly2, cut by scripts/jelly/build2.py: bell + tentacle atlas) moved in code
 * (lib/jelly: bell pulse, push, verlet tentacles). The mini is a vehicle-free seated sprite, measured when it loads
 * (size, hip seat), and moves as ONE whole picture with a little lag: a spring follows the seat point on the bell, with
 * a sway and a squash when the bell closes. No glow; normal blending only.
 *   ?n=1..8   how many jellies (default 5)   ?still=1   reduced motion
 */
import { useEffect, useRef, useState } from 'react';
import { hitBell, makeJelly, step, type JellyDef, type JellyState } from '@/lib/jelly/jelly';
import { drawJelly, loadImage } from '@/lib/jelly/render';

const BASE = '/lab/mercury-jelly2';
interface RiderDef { id: string; src: string; w: number; h: number; seatY: number; seatX: number; bodyW: number }
interface Defs { jelly: JellyDef & { seat: { x: number; y: number } }; riders: RiderDef[] }

interface Actor {
  st: JellyState;
  r: number;
  // the rider's follow spring (CSS px) and sway
  rx: number; ry: number; rvx: number; rvy: number; ra: number; rva: number;
  lastK: number;
}

export default function JellyLab2() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const n = Math.max(1, Math.min(8, Number(q.get('n') ?? 5)));
    const still = q.get('still') === '1' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canvas = ref.current!;
    const g = canvas.getContext('2d')!;
    let alive = true;
    let hidden = document.hidden;
    let raf = 0;
    let defs: Defs;
    let art: { def: JellyDef; img: HTMLImageElement; lit: HTMLImageElement; tat: HTMLImageElement };
    let riders: HTMLImageElement[] = [];
    let actors: Actor[] = [];
    let W = 0, H = 0, dpr = 1;
    const t0 = performance.now();
    let last = t0;
    const onVis = () => { hidden = document.hidden; if (!hidden && alive) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    document.addEventListener('visibilitychange', onVis);

    /** the seat point on the bell in CSS px (follows squeeze, tilt and turn) */
    const seatOf = (st: JellyState) => {
      const d = defs.jelly;
      const [bx, by, bw, bh] = d.bell;
      const lx = (d.seat.x - (bx + bw / 2)) * st.s * st.turn;
      const ly = (d.seat.y - (by + bh / 2)) * st.s * st.sy;
      const ca = Math.cos(st.angle), sa = Math.sin(st.angle);
      return { x: st.x + lx * ca - ly * sa, y: st.y + lx * sa + ly * ca };
    };
    const layout = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      actors = [];
      const d = defs.jelly;
      for (let i = 0; i < n; i++) {
        // the first is big and centred; the rest sit round it, smaller and further up
        const big = i === 0;
        const bellPx = big ? Math.min(W * 0.62, H * 0.3) : Math.min(W, H) * 0.26;
        const hx = big ? W / 2 : W * (0.2 + ((i - 1) % 2) * 0.6);
        const hy = big ? H * 0.36 : H * (0.62 + Math.floor((i - 1) / 2) * 0.17);
        const st = makeJelly(d, 0, 31 + i * 17, hx, hy, bellPx / d.bell[2]);
        const s = seatOf(st);
        actors.push({ st, r: i % defs.riders.length, rx: s.x, ry: s.y, rvx: 0, rvy: 0, ra: 0, rva: 0, lastK: 0 });
      }
      actors.sort((a, b) => a.st.hy - b.st.hy);
    };
    const drawRider = (a: Actor, t: number) => {
      const rd = defs.riders[a.r];
      const im = riders[a.r];
      const st = a.st;
      // size: the sitter's body is about 36 % of the bell's width (measured from the picture's alpha box)
      const k = (defs.jelly.bell[2] * st.s * 0.36) / rd.bodyW;
      const sq = 1 + (-st.k) * 0.03; // a tiny squash as the bell closes
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.translate(a.rx, a.ry);
      g.rotate(a.ra);
      g.scale(k * (2 - sq), k * sq);
      g.drawImage(im, -rd.seatX, -rd.seatY);
      g.setTransform(1, 0, 0, 1, 0, 0);
      void t;
    };
    const frame = () => {
      if (!alive || hidden) return;
      const now = performance.now();
      const t = (now - t0) / 1000;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      g.setTransform(1, 0, 0, 1, 0, 0);
      const gr = g.createLinearGradient(0, 0, 0, canvas.height);
      gr.addColorStop(0, '#0d1433'); gr.addColorStop(0.6, '#1b2556'); gr.addColorStop(1, '#2a2a5e');
      g.fillStyle = gr; g.fillRect(0, 0, canvas.width, canvas.height);
      for (const a of actors) {
        step(art.def, a.st, t, dt, { still, roam: Math.min(W, H) * 0.03, tentPhase: 0.45, tentWave: 0.4 });
        const tgt = seatOf(a.st);
        if (still) { a.rx = tgt.x; a.ry = tgt.y; a.ra = 0; }
        else {
          // the sprite follows the seat on a soft spring: it lags the bell, rocks when the bell jerks, never snaps
          const U = defs.jelly.bell[2] * a.st.s;
          const kx = 90, c = 11;
          a.rvx += ((tgt.x - a.rx) * kx - a.rvx * c) * dt;
          a.rvy += ((tgt.y - a.ry) * kx * 1.3 - a.rvy * c * 1.1) * dt;
          a.rx += a.rvx * dt; a.ry += a.rvy * dt;
          const lagX = (a.rx - tgt.x) / U;
          const want = a.st.angle * 0.6 - lagX * 1.4 + Math.sin(t * 1.1 + a.st.w1) * 0.025;
          a.rva += ((want - a.ra) * 60 - a.rva * 7) * dt;
          a.ra += a.rva * dt;
        }
        drawJelly(g, art, a.st, { dpr, t, slices: 10, motes: false });
        drawRider(a, t);
      }
      raf = requestAnimationFrame(frame);
    };
    const onDown = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const t = (performance.now() - t0) / 1000;
      for (let i = actors.length - 1; i >= 0; i--) {
        if (hitBell(art.def, actors[i].st, x, y - actors[i].st.s * 40)) { actors[i].st.tapAt = t; return; }
      }
    };
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('resize', layout);
    (async () => {
      defs = await fetch(`${BASE}/defs.json`).then((r) => r.json());
      const [img, lit, tat] = await Promise.all([loadImage(`${BASE}/${defs.jelly.src}`), loadImage(`${BASE}/${defs.jelly.lit}`), loadImage(`${BASE}/${defs.jelly.tat}`)]);
      art = { def: defs.jelly, img, lit, tat };
      riders = await Promise.all(defs.riders.map((r) => loadImage(`${BASE}/${r.src}`)));
      layout();
      (window as unknown as { __jelly2?: unknown }).__jelly2 = { ready: true };
      raf = requestAnimationFrame(frame);
    })().catch((e) => setErr(String(e)));
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('resize', layout);
      canvas.removeEventListener('pointerdown', onDown);
    };
  }, []);
  return (
    <main style={{ position: 'fixed', inset: 0, background: '#0d1433', overflow: 'hidden', touchAction: 'manipulation' }}>
      <canvas ref={ref} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} data-testid="jelly2-canvas" />
      {err && <p style={{ position: 'absolute', top: 8, left: 8, color: '#fbb' }}>{err}</p>}
    </main>
  );
}
