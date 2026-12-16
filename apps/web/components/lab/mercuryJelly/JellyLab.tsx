'use client';

/**
 * Lab (2026-12-16): Mercury on light-jellyfish. A few shared painted jellyfish (public/lab/mercury-jelly, cut by
 * scripts/jelly/build.py) moved in code (lib/jelly): the bell pulses and pushes, tentacles trail as verlet chains, the
 * painted inner light breathes, a tap squeezes it and turns it round. Per member at ¥0: the design recoloured to their
 * colour and their Mercury mini (minis2 painted body + code chibi face + ears) riding in the bowl.
 *   ?view=home|player|icon   which screen (default home)
 *   ?n=6..30                 home crowd size (default 14)
 *   ?still=1                 reduced motion
 *   ?d=moon|star|aurora|lotus|crown  player / icon: force one design
 * Stats in window.__jelly (fps, ms a frame).
 */
import { useEffect, useRef, useState } from 'react';
import { EAR_KINDS, type ChibiSpec, type FaceState, type Member2 } from '@/lib/rig/minis2';
import { designFor, hitBell, makeJelly, step, type JellyDef, type JellyState } from '@/lib/jelly/jelly';
import { drawJelly, loadImage, loadRiderKit, riderCanvas, tinted, type JellyArt, type RiderKit } from '@/lib/jelly/render';

const BASE = '/lab/mercury-jelly';
const PEOPLE: { face: string; colour: [number, number, number]; ears: Member2['ears']; acc: Member2['acc'] }[] = [
  { face: 'p1', colour: [178, 38, 44], ears: 'fox', acc: 'none' },
  { face: 's03', colour: [32, 138, 150], ears: 'bear', acc: 'none' },
  { face: 'p8', colour: [222, 168, 46], ears: 'hamster', acc: 'none' },
  { face: 's05', colour: [92, 64, 168], ears: 'cat', acc: 'none' },
  { face: 's11', colour: [40, 120, 70], ears: 'rabbit', acc: 'sun' },
  { face: 'p3', colour: [230, 120, 150], ears: 'fox', acc: 'mask' },
  { face: 's06', colour: [40, 60, 120], ears: 'cat', acc: 'none' },
  { face: 'p5', colour: [235, 235, 228], ears: 'rabbit', acc: 'none' },
  { face: 's13', colour: [30, 28, 34], ears: 'bear', acc: 'none' },
  { face: 'p2', colour: [210, 96, 40], ears: 'hamster', acc: 'sun' },
  { face: 's16', colour: [120, 40, 90], ears: 'fox', acc: 'none' },
  { face: 'p7', colour: [70, 150, 200], ears: 'cat', acc: 'none' },
];

declare global {
  interface Window {
    __jelly?: { ready: boolean; fps: number; ms: number; n: number; view: string };
    __jellyTap?: (i: number) => void;
  }
}

interface World {
  defs: JellyDef[];
  base: { img: HTMLImageElement; lit: HTMLImageElement; tat: HTMLImageElement }[];
  kit: RiderKit;
  members: Member2[];
  bg: HTMLImageElement;
}

async function loadWorld(): Promise<World> {
  const [defs, specs, kit, bg] = await Promise.all([
    fetch(`${BASE}/defs.json`).then((r) => r.json() as Promise<JellyDef[]>),
    fetch('/rig/minis2/members.json').then((r) => r.json() as Promise<Record<string, ChibiSpec>>),
    loadRiderKit(),
    loadImage('/ac/stage/mercury.webp'),
  ]);
  const base = await Promise.all(defs.map(async (d) => ({ img: await loadImage(`${BASE}/${d.src}`), lit: await loadImage(`${BASE}/${d.lit}`), tat: await loadImage(`${BASE}/${d.tat}`) })));
  const members: Member2[] = PEOPLE.map((p, i) => ({ id: `m${i}`, colour: p.colour, ears: p.ears ?? EAR_KINDS[i % 5], acc: p.acc, spec: specs[p.face] }));
  return { defs, base, kit, members, bg };
}

/** per (design, member): the recoloured art and the rider's face states — made once */
class Cache {
  private art = new Map<string, JellyArt>();
  private riders = new Map<string, HTMLCanvasElement>();
  constructor(private w: World) {}
  artFor(d: number, m: Member2): JellyArt {
    const key = `${d}:${m.id}`;
    let a = this.art.get(key);
    if (!a) {
      const b = this.w.base[d];
      a = { def: this.w.defs[d], img: tinted(b.img, m.colour), lit: tinted(b.lit, m.colour), tat: tinted(b.tat, m.colour) };
      this.art.set(key, a);
    }
    return a;
  }
  rider(m: Member2, st: FaceState): HTMLCanvasElement {
    const key = `${m.id}:${st}`;
    let r = this.riders.get(key);
    if (!r) {
      r = riderCanvas(this.w.kit, m, st);
      this.riders.set(key, r);
    }
    return r;
  }
}

interface Actor {
  st: JellyState;
  d: number;
  m: Member2;
}

function blinking(t: number, seed: number) {
  const p = 3.2 + (seed % 7) * 0.3;
  const u = (t + (seed % 13) * 0.37) % p;
  return u < 0.12 || (seed % 3 === 0 && u > 0.22 && u < 0.32);
}

export default function JellyLab() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState('home');
  const [err, setErr] = useState('');
  const [title, setTitle] = useState('');
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const v = q.get('view') ?? 'home';
    setView(v);
    const n = Math.max(1, Math.min(40, Number(q.get("n") ?? 12)));
    const still = q.get('still') === '1' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const force = q.get('d');
    const canvas = ref.current!;
    const g = canvas.getContext('2d')!;
    let raf = 0;
    let alive = true;
    let hidden = document.hidden;
    const onVis = () => {
      hidden = document.hidden;
      if (!hidden && alive) raf = requestAnimationFrame(frame);
    };
    document.addEventListener('visibilitychange', onVis);
    let W = 0;
    let H = 0;
    let dpr = 1;
    let actors: Actor[] = [];
    let world: World | null = null;
    let cache: Cache | null = null;
    const t0 = performance.now();
    let last = t0;
    let fpsAcc = 0;
    let fpsN = 0;
    let msAcc = 0;
    const layout = () => {
      if (!world) return;
      // a crowd draws at 1.5× at most (the painting under it is a CSS background, drawn once by the browser)
      dpr = Math.min(v === 'home' ? 1.5 : 2, window.devicePixelRatio || 1);
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      const defs = world.defs;
      const pick = (id: string) => (force ? Math.max(0, defs.findIndex((d) => d.id === force)) : designFor(id, defs.length));
      actors = [];
      if (v === 'home') {
        // the sea and the sky over it: further away = higher and smaller
        for (let i = 0; i < n; i++) {
          const m = world.members[i % world.members.length];
          const d = designFor(`${m.id}-${i}`, defs.length);
          // a low-discrepancy scatter (R2): x and depth independent, no lines or clumps
          const depth = (0.5 + i * 0.569840291) % 1;
          const y = H * (0.44 + depth * 0.4);
          const x = W * (0.1 + ((0.5 + i * 0.7548776662) % 1) * 0.8);
          const bellPx = Math.min(W, H) * (0.12 + depth * 0.12);
          const s = bellPx / defs[d].bell[2];
          actors.push({ st: makeJelly(defs[d], d, 1000 + i * 77, x, y, s), d, m });
        }
        actors.sort((a, b) => a.st.hy - b.st.hy);
      } else if (v === 'player') {
        const m = world.members[0];
        const d = pick(m.id);
        const bellPx = Math.min(W * 0.56, H * 0.27);
        actors.push({ st: makeJelly(defs[d], d, 7, W / 2, H * 0.42, bellPx / defs[d].bell[2]), d, m });
      } else {
        // icons: 8 members in a grid of circles (row 1 moving, row 2 still)
        const cols = 4;
        const cell = Math.min(W / cols, 120);
        for (let i = 0; i < 8; i++) {
          const m = world.members[i];
          const d = pick(m.id);
          const cx = (W - cell * cols) / 2 + cell * ((i % cols) + 0.5);
          const cy = H * 0.22 + Math.floor(i / cols) * cell * 1.35;
          // framed on the rider's head and the bowl: the bell's top half in the circle
          const s = (cell * 0.84) / defs[d].bell[2];
          actors.push({ st: makeJelly(defs[d], d, 50 + i, cx, cy + defs[d].bell[3] * s * 0.32, s), d, m });
        }
      }
      // made once, before the first frame: each member's recoloured design and rider faces (no hitch later)
      if (cache) for (const x of actors) {
        cache.artFor(x.d, x.m);
        for (const st of ['open', 'blink', 'happy'] as FaceState[]) cache.rider(x.m, st);
      }
      window.__jelly = { ready: true, fps: 0, ms: 0, n: actors.length, view: v };
    };
    const frame = () => {
      if (!alive || hidden || !world || !cache) return;
      const now = performance.now();
      const t = (now - t0) / 1000;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const a0 = performance.now();
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (v === 'home') {
        g.clearRect(0, 0, canvas.width, canvas.height);
      } else {
        const gr = g.createLinearGradient(0, 0, 0, canvas.height);
        gr.addColorStop(0, '#0d1433');
        gr.addColorStop(0.6, '#1b2556');
        gr.addColorStop(1, '#2a2a5e');
        g.fillStyle = gr;
        g.fillRect(0, 0, canvas.width, canvas.height);
      }
      const many = actors.length > 18;
      actors.forEach((a, i) => {
        const def = world!.defs[a.d];
        const isIcon = v === 'icon';
        const frozen = isIcon && i >= 4;
        step(def, a.st, frozen ? 0 : t, frozen ? 0 : dt, { still: still || isIcon, roam: v === 'home' ? Math.min(W, H) * 0.05 : isIcon ? 0 : 10 });
        const tapped = a.st.tapAt >= 0 && t - a.st.tapAt < 1.6;
        const fs: FaceState = tapped ? 'happy' : blinking(t, a.st.seed) ? 'blink' : 'open';
        const art = cache!.artFor(a.d, a.m);
        if (isIcon) {
          // the icon: a circle cropped round the bell and the rider's head
          const cell = Math.min(W / 4, 120);
          const r = cell * 0.44;
          g.save();
          g.setTransform(dpr, 0, 0, dpr, 0, 0);
          g.beginPath();
          g.arc(a.st.hx, a.st.hy - def.bell[3] * a.st.s * 0.32, r, 0, Math.PI * 2);
          g.fillStyle = '#1a2148';
          g.fill();
          g.clip();
          g.setTransform(1, 0, 0, 1, 0, 0);
          drawJelly(g, art, a.st, { dpr, rider: cache!.rider(a.m, fs), t, slices: 8, motes: false });
          g.restore();
          g.setTransform(dpr, 0, 0, dpr, 0, 0);
          g.beginPath();
          g.arc(a.st.hx, a.st.hy - def.bell[3] * a.st.s * 0.32, r, 0, Math.PI * 2);
          g.strokeStyle = 'rgba(240,226,190,0.75)';
          g.lineWidth = 2;
          g.stroke();
          g.setTransform(1, 0, 0, 1, 0, 0);
        } else {
          // level of detail by on-screen size: small far jellies get fewer slices and coarser tentacles
          const small = def.bell[2] * a.st.s < 72;
          drawJelly(g, art, a.st, { dpr, rider: cache!.rider(a.m, fs), t, slices: small || many ? 6 : 10, tstep: small || many ? 2 : 1, motes: !many || i % 2 === 0 });
        }
      });
      const ms = performance.now() - a0;
      fpsAcc += dt;
      fpsN++;
      msAcc += ms;
      if (fpsAcc > 1) {
        window.__jelly = { ready: true, fps: Math.round(fpsN / fpsAcc), ms: Math.round((msAcc / fpsN) * 10) / 10, n: actors.length, view: v };
        fpsAcc = 0;
        fpsN = 0;
        msAcc = 0;
      }
      raf = requestAnimationFrame(frame);
    };
    const tapAt = (x: number, y: number) => {
      if (!world) return;
      const t = (performance.now() - t0) / 1000;
      for (let i = actors.length - 1; i >= 0; i--) {
        const a = actors[i];
        if (hitBell(world.defs[a.d], a.st, x, y)) {
          a.st.tapAt = t;
          return;
        }
      }
    };
    const onDown = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      tapAt(e.clientX - r.left, e.clientY - r.top);
    };
    window.__jellyTap = (i: number) => {
      const a = actors[i];
      if (a) a.st.tapAt = (performance.now() - t0) / 1000;
    };
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('resize', layout);
    loadWorld()
      .then((w) => {
        world = w;
        cache = new Cache(w);
        if (v === 'player') {
          const d = force ? Math.max(0, w.defs.findIndex((x) => x.id === force)) : designFor(w.members[0].id, w.defs.length);
          setTitle(w.defs[d].ja);
        }
        layout();
        raf = requestAnimationFrame(frame);
      })
      .catch((e) => setErr(String(e)));
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('resize', layout);
      canvas.removeEventListener('pointerdown', onDown);
    };
  }, []);
  return (
    <main
      style={{
        position: 'fixed',
        inset: 0,
        background: view === 'home' ? '#0d1433 url(/ac/stage/mercury.webp) center / cover no-repeat' : '#0d1433',
        overflow: 'hidden',
        touchAction: 'manipulation',
      }}
    >
      <canvas ref={ref} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} data-testid="jelly-canvas" />
      {view === 'player' && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'calc(env(safe-area-inset-bottom) + 28px)', padding: '0 24px', color: '#f3ead2', fontFamily: '"Yuji Syuku", serif' }}>
          <div style={{ fontSize: 13, opacity: 0.8 }}>水星のクラゲで聴く{title ? `（${title}）` : ''}</div>
          <div style={{ fontSize: 22, margin: '4px 0 12px' }}>月の海をただようメロディ</div>
          <div style={{ height: 4, borderRadius: 2, background: 'rgba(243,234,210,0.25)' }}>
            <div style={{ width: '38%', height: '100%', borderRadius: 2, background: '#e9d6a0' }} />
          </div>
        </div>
      )}
      {view === 'icon' && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 'calc(env(safe-area-inset-top) + 16px)', textAlign: 'center', color: '#f3ead2', fontFamily: '"Yuji Syuku", serif', fontSize: 15 }}>
          プロフィールのアイコン（上：ゆっくり動く／下：止まった版）
        </div>
      )}
      {err && <p style={{ position: 'absolute', top: 8, left: 8, color: '#fbb' }}>{err}</p>}
    </main>
  );
}
