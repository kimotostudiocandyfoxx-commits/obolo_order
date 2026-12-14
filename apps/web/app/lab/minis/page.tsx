'use client';

/**
 * client 2026-12-14 — planet minis, round 2 (lib/rig/minis2.ts): every planet's mini matched to the mini its home shows
 * today, a simple chibi face drawn in code from the member's ② face (¥0), the member's colour / ears / sunglasses or
 * mask, and the whole home drawn in ONE instanced call. Round 1 stays at /lab/minis1.
 *   /lab/minis?p=jupiter|mars|saturn|mercury|venus|uranus|neptune|pluto   the planet (default jupiter)
 *   ?n=3|10|30     3: three members big; 10 / 30: a home-scale crowd (fps in window.__minis2)
 *   ?all=1         every planet side by side, three members each (the review sheet)
 *   tap a mini: it reacts (a hop, a happy face)
 */
import { useEffect, useRef, useState } from 'react';
import { EAR_KINDS, MINI_PLANETS, MiniBatch, type ChibiSpec, type EarAtlas, type Member2, type Mini2, type MiniDef2, type MiniPlanet } from '@/lib/rig/minis2';

declare global {
  interface Window {
    __minis2?: { fps: number; ms: number; draws: number; quads: number; n: number; ready: boolean };
    __minis2Tap?: (i: number) => void;
  }
}

const NAMES: Record<MiniPlanet, string> = {
  jupiter: '木星・蝶',
  mars: '火星・ムーフォー',
  saturn: '土星・コロリン',
  mercury: '水星・くらげの舟',
  venus: '金星・DJ',
  uranus: '天王星・風船',
  neptune: '海王星・泡',
  pluto: '冥王星・本',
};
const BG: Record<MiniPlanet, string> = {
  jupiter: 'linear-gradient(#2f5a3a 0%, #6f9a55 55%, #c9c07a 100%)',
  mars: 'linear-gradient(#1b1030 0%, #5a2342 55%, #c0563a 100%)',
  saturn: 'linear-gradient(#141a3a 0%, #3b3a78 55%, #b98a5a 100%)',
  mercury: 'linear-gradient(#0e1838 0%, #234a72 55%, #5f8fa0 100%)',
  venus: 'linear-gradient(#3a1f3e 0%, #a8607a 55%, #f0c79a 100%)',
  uranus: 'linear-gradient(#24365c 0%, #6c8fb8 55%, #e8d49a 100%)',
  neptune: 'linear-gradient(#071a30 0%, #11506a 55%, #2f8a8a 100%)',
  pluto: 'linear-gradient(#1a1430 0%, #4a3a68 55%, #9a7a90 100%)',
};
/** the synthetic members (② faces of the member-look lab, synthetic people only) with their choices */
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

export default function Page() {
  const [q, setQ] = useState<URLSearchParams | null>(null);
  useEffect(() => setQ(new URLSearchParams(window.location.search)), []);
  if (!q) return <main style={{ position: 'fixed', inset: 0, background: '#1a1530' }} />;
  if (q.get('all') === '1') return <All />;
  return <Lab q={q} />;
}

async function load(planet: MiniPlanet) {
  const [def, ears, specs] = await Promise.all([
    fetch(`/rig/minis2/${planet}/def.json`).then((r) => r.json() as Promise<MiniDef2>),
    fetch('/rig/minis2/ears.json').then((r) => r.json() as Promise<EarAtlas>),
    fetch('/rig/minis2/members.json').then((r) => r.json() as Promise<Record<string, ChibiSpec>>),
  ]);
  const members: Member2[] = PEOPLE.map((p, i) => ({ id: `m${i}`, colour: p.colour, ears: p.ears ?? EAR_KINDS[i % 5], acc: p.acc, spec: specs[p.face] }));
  return { def, ears, members };
}

async function setup(canvas: HTMLCanvasElement, planet: MiniPlanet) {
  const { def, ears, members } = await load(planet);
  const batch = new MiniBatch(canvas);
  await batch.setPlanet(def, `/rig/minis2/${planet}`);
  await batch.setEars(ears, '/rig/minis2');
  batch.setMembers(members);
  return { batch, members, def };
}

function Lab({ q }: { q: URLSearchParams }) {
  const planet = (MINI_PLANETS.find((p) => p === q.get('p')) ?? 'jupiter') as MiniPlanet;
  const n = Math.max(1, Math.min(40, Number(q.get('n')) || 3));
  const ref = useRef<HTMLCanvasElement>(null);
  const minis = useRef<Mini2[]>([]);
  const [err, setErr] = useState('');
  const [stat, setStat] = useState('');

  useEffect(() => {
    const canvas = ref.current!;
    let raf = 0;
    let stop = false;
    setup(canvas, planet)
      .then(({ batch, members }) => {
        if (stop) return;
        const W = canvas.clientWidth;
        const H = canvas.clientHeight;
        const list: Mini2[] = [];
        if (n <= 3) {
          const h = Math.min(H * 0.34, (W / 3) * 1.05);
          for (let i = 0; i < n; i++) list.push({ member: members[i], x: (W * (i + 0.5)) / n, y: H * 0.62, height: h, seed: i * 7 + 3 });
        } else {
          // a home: depth rows, smaller further back, a little jitter (deterministic)
          let s = 9;
          const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
          for (let i = 0; i < n; i++) {
            const d = rnd();
            const y = H * (0.3 + 0.6 * d);
            list.push({ member: members[i % members.length], x: W * (0.08 + 0.84 * rnd()), y, height: 46 + 70 * d, seed: i * 13 + 1, flip: rnd() > 0.5 });
          }
        }
        minis.current = list;
        const t0 = performance.now();
        window.__minis2Tap = (i) => {
          const m = minis.current[i];
          if (m) m.tapAt = (performance.now() - t0) / 1000;
        };
        let last = 0;
        const loop = () => {
          if (stop) return;
          const t = (performance.now() - t0) / 1000;
          batch.draw(minis.current, t);
          const st = batch.stats;
          window.__minis2 = { fps: st.fps, ms: st.ms, draws: st.draws, quads: st.quads, n: minis.current.length, ready: true };
          if (t - last > 0.5) {
            last = t;
            setStat(`${st.fps.toFixed(0)} fps · ${st.ms.toFixed(1)} ms · ${st.draws} draw · ${st.quads} quads`);
          }
          raf = requestAnimationFrame(loop);
        };
        loop();
        canvas.onpointerdown = (e) => {
          const r = canvas.getBoundingClientRect();
          const i = batch.hit(minis.current, e.clientX - r.left, e.clientY - r.top);
          if (i >= 0) window.__minis2Tap?.(i);
        };
      })
      .catch((e) => setErr(String(e)));
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
    };
  }, [planet, n]);

  return (
    <main style={{ position: 'fixed', inset: 0, background: BG[planet], overflow: 'hidden', touchAction: 'none' }} data-testid="minis2">
      <canvas ref={ref} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
      <nav style={{ position: 'absolute', top: 8, left: 8, right: 8, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {MINI_PLANETS.map((p) => (
          <a key={p} href={`?p=${p}&n=${n}`} style={{ font: '600 11px sans-serif', color: '#fff', background: p === planet ? '#7a2f2f' : 'rgba(0,0,0,.35)', padding: '4px 7px', borderRadius: 4, textDecoration: 'none' }}>
            {NAMES[p]}
          </a>
        ))}
        {[3, 10, 30].map((k) => (
          <a key={k} href={`?p=${planet}&n=${k}`} style={{ font: '600 11px sans-serif', color: '#fff', background: k === n ? '#7a2f2f' : 'rgba(0,0,0,.35)', padding: '4px 7px', borderRadius: 4, textDecoration: 'none' }}>
            {k}
          </a>
        ))}
      </nav>
      <p style={{ position: 'absolute', bottom: 8, left: 0, right: 0, textAlign: 'center', font: '11px sans-serif', color: 'rgba(255,255,255,.7)' }}>{err || `${stat} · タップで反応`}</p>
    </main>
  );
}

/** every planet, three members each — the review sheet */
function All() {
  return (
    <main style={{ position: 'fixed', inset: 0, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gridTemplateRows: 'repeat(2, 1fr)', background: '#1a1530' }} data-testid="minis2-all">
      {MINI_PLANETS.map((p) => (
        <Cell key={p} planet={p} />
      ))}
    </main>
  );
}

function Cell({ planet }: { planet: MiniPlanet }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    let stop = false;
    let raf = 0;
    setup(canvas, planet).then(({ batch, members }) => {
      const W = canvas.clientWidth;
      const H = canvas.clientHeight;
      const list: Mini2[] = [0, 1, 2].map((i) => ({ member: members[i + (planet.length % 3) * 3], x: (W * (i + 0.5)) / 3, y: H * 0.86, height: Math.min(H * 0.7, W / 3.1), seed: i * 5 + 2 }));
      const t0 = performance.now();
      const loop = () => {
        if (stop) return;
        batch.draw(list, (performance.now() - t0) / 1000);
        raf = requestAnimationFrame(loop);
      };
      loop();
      (window as unknown as { __minis2All?: number }).__minis2All = ((window as unknown as { __minis2All?: number }).__minis2All ?? 0) + 1;
    });
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
    };
  }, [planet]);
  return (
    <div style={{ position: 'relative', background: BG[planet] }}>
      <canvas ref={ref} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
      <span style={{ position: 'absolute', top: 6, left: 8, font: '600 12px sans-serif', color: '#fff', textShadow: '0 1px 2px #000' }}>{NAMES[planet]}</span>
    </div>
  );
}
