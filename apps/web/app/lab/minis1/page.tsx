'use client';

/**
 * client 2026-12-14 — round 1 (kept for comparison; round 2 is /lab/minis). The planet minis on the painted rig (lib/rig/mini.ts): each planet's mini body painted once, the
 * member's colour, ears, sunglasses and a small copy of their caricature face laid on in code (no cost per member).
 *   /lab/minis?p=jupiter|mars|saturn   the planet (default jupiter)
 *   ?n=3|10|30                         3: the three synthetic members big; 10 / 30: a home-scale crowd (fps in window.__minis)
 *   tap a mini: it reacts; a second tap on the same one (or ?open=1) wipes into its 4.3-head figure
 */
import { useEffect, useRef, useState } from 'react';
import { BrushSweep } from '@/components/brush';
import { RigRenderer, type Figure } from '@/lib/rig/gl';
import { EAR_KINDS, MiniRenderer, type EarKind, type EarSet, type Member, type Mini, type MiniDef, type MiniFace } from '@/lib/rig/mini';
import type { RigDef } from '@/lib/rig/rig';

declare global {
  interface Window {
    __minis?: { fps: number; ms: number; draws: number; n: number; ready: boolean };
    __minisTap?: (i: number) => void;
  }
}

const PLANETS = [
  ['jupiter', '木星・蝶'],
  ['mars', '火星・ムーフォー'],
  ['saturn', '土星・コロリン'],
] as const;
type Planet = (typeof PLANETS)[number][0];

/** the three synthetic people of the likeness lab (② caricature faces), each with their own colour / ears / extras */
const PEOPLE: { id: string; colour: [number, number, number]; ears: EarKind; acc: 'none' | 'sun'; glasses?: boolean }[] = [
  { id: 'p1', colour: [178, 38, 44], ears: 'fox', acc: 'none' },
  { id: 'p2', colour: [32, 138, 150], ears: 'cat', acc: 'sun' },
  { id: 'p8', colour: [222, 168, 46], ears: 'hamster', acc: 'none', glasses: true },
];
const CROWD_COLOURS: [number, number, number][] = [
  [178, 38, 44], [32, 138, 150], [222, 168, 46], [92, 64, 168], [40, 120, 70], [230, 120, 150], [40, 60, 120], [235, 235, 228], [30, 28, 34], [210, 96, 40],
];

const BG: Record<Planet, string> = {
  jupiter: 'linear-gradient(#2f5a3a 0%, #6f9a55 55%, #c9c07a 100%)',
  mars: 'linear-gradient(#1b1030 0%, #5a2342 55%, #c0563a 100%)',
  saturn: 'linear-gradient(#141a3a 0%, #3b3a78 55%, #b98a5a 100%)',
};
const FACE_PART = { x: 444, y: 86 };

export default function Page() {
  const [q, setQ] = useState<URLSearchParams | null>(null);
  useEffect(() => setQ(new URLSearchParams(window.location.search)), []);
  return q ? <Lab q={q} /> : <main style={{ position: 'fixed', inset: 0, background: '#1a1530' }} />;
}

async function faceOf(id: string, glasses = false): Promise<MiniFace | null> {
  const j = await fetch(`/rig/member-a/faces/${id}-s2.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const f = j?.front;
  if (!f) return null;
  const src = `/rig/member-a/faces/${id}-s2-front.webp`;
  const img = await fetch(src).then((r) => r.blob()).then((b) => createImageBitmap(b));
  const out: MiniFace = {
    src,
    w: img.width,
    h: img.height,
    eyes: [
      [f.eyes[0][0] - FACE_PART.x, f.eyes[0][1] - FACE_PART.y],
      [f.eyes[1][0] - FACE_PART.x, f.eyes[1][1] - FACE_PART.y],
    ],
    eyeW: f.eyeW,
    skin: f.skin,
    glasses,
  };
  img.close();
  return out;
}

function Lab({ q }: { q: URLSearchParams }) {
  const planet = (PLANETS.find(([p]) => p === q.get('p'))?.[0] ?? 'jupiter') as Planet;
  const n = Math.max(1, Math.min(40, Number(q.get('n')) || 3));
  const ref = useRef<HTMLCanvasElement>(null);
  const minis = useRef<(Mini & { def: string })[]>([]);
  const clock = useRef(0);
  const [stats, setStats] = useState('');
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const [sweep, setSweep] = useState(0);
  const pending = useRef<number | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let r: MiniRenderer;
    try {
      r = new MiniRenderer(canvas);
    } catch (e) {
      setErr(String(e));
      return;
    }
    let raf = 0;
    let dead = false;
    (async () => {
      try {
        await r.prepare();
        const base = `/rig/minis/${planet}`;
        const def: MiniDef = await fetch(`${base}/rig.json`).then((x) => x.json());
        await r.addDef(def, base);
        const earBase = '/rig/minis/ears';
        r.setEarBase(earBase);
        const ears: Record<EarKind, EarSet> = await fetch(`${earBase}/ears.json`).then((x) => x.json());
        for (const k of EAR_KINDS) if (ears[k]) await r.addEars(k, ears[k], earBase);
        const faces = await Promise.all(PEOPLE.map((p) => faceOf(p.id, p.glasses)));
        for (const f of faces) if (f) await r.texture(f.src);
        const members: Member[] = [];
        for (let i = 0; i < Math.max(n, 3); i++) {
          const p = PEOPLE[i % 3];
          members.push({
            id: `${p.id}-${i}`,
            colour: i < 3 ? p.colour : CROWD_COLOURS[i % CROWD_COLOURS.length],
            ears: i < 3 ? p.ears : EAR_KINDS[i % EAR_KINDS.length],
            acc: i < 3 ? p.acc : i % 4 === 1 ? 'sun' : 'none',
            face: faces[i % 3],
          });
        }
        const lay = () => {
          const w = canvas.clientWidth;
          const h = canvas.clientHeight;
          const list: (Mini & { def: string })[] = [];
          if (n <= 3) {
            for (let i = 0; i < 3; i++) list.push({ def: def.id, member: members[i], x: ((i + 0.5) / 3) * w, y: h * 0.62, height: Math.min(w / (def.kind === 'mufo' ? 3.9 : def.kind === 'butterfly' ? 3 : 2.6), h * 0.34) * (def.kind === 'kororin' ? 0.78 : 1), seed: i * 5 + 1 });
          } else {
            // a home-scale crowd: scattered over the lower two thirds, farther = smaller
            let s = 7;
            const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
            for (let i = 0; i < n; i++) {
              const depth = rnd();
              const y = h * (0.42 + 0.5 * depth);
              list.push({ def: def.id, member: members[i], x: w * (0.06 + 0.88 * rnd()), y, height: (def.kind === 'kororin' ? 46 : def.kind === 'mufo' ? 50 : 64) * (0.7 + 0.6 * depth) * (w > 600 ? 1.5 : 1), seed: i * 3 + 1, flip: rnd() < 0.5 });
            }
          }
          minis.current = list;
        };
        lay();
        window.addEventListener('resize', lay);
        if (dead) return;
        const t0 = performance.now();
        window.__minisTap = (i: number) => tapMini(i);
        const loop = () => {
          clock.current = (performance.now() - t0) / 1000;
          r.draw(minis.current, clock.current);
          window.__minis = { ...r.stats, n: minis.current.length, ready: true };
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
        if (q.get('open') === '1') setTimeout(() => tapMini(0, true), 600);
      } catch (e) {
        setErr(String(e));
      }
    })();
    const iv = setInterval(() => setStats(`${r.stats.fps.toFixed(0)} fps · ${r.stats.ms.toFixed(1)} ms · ${r.stats.draws} draws`), 500);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      clearInterval(iv);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planet, n]);

  // a tap reacts; a second tap on the same mini (within 2 s) wipes into its 4.3-head figure
  const last = useRef<{ i: number; t: number } | null>(null);
  const tapMini = (i: number, force = false) => {
    const m = minis.current[i];
    if (!m) return;
    const t = clock.current;
    m.tapAt = t;
    if (force || (last.current?.i === i && t - last.current.t < 2)) {
      pending.current = i % 3;
      setTimeout(() => setSweep((x) => x + 1), 350);
      last.current = null;
    } else last.current = { i, t };
  };
  const onTap = (e: React.PointerEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    let best = -1;
    let bd = 1e9;
    minis.current.forEach((m, i) => {
      const d = Math.hypot(m.x - x, m.y - m.height * 0.5 - y);
      if (d < m.height * 0.7 && d < bd) (bd = d), (best = i);
    });
    if (best >= 0) tapMini(best);
  };

  return (
    <main style={{ position: 'fixed', inset: 0, background: BG[planet], color: '#f3ead8', fontFamily: 'serif', overflow: 'hidden', touchAction: 'manipulation' }}>
      <canvas ref={ref} onPointerDown={onTap} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
      <nav style={{ position: 'absolute', top: 8, left: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {PLANETS.map(([p, label]) => (
          <a key={p} href={`?p=${p}&n=${n}`} style={btn(p === planet)}>
            {label}
          </a>
        ))}
        {[3, 10, 30].map((k) => (
          <a key={k} href={`?p=${planet}&n=${k}`} style={btn(k === n)}>
            {k}
          </a>
        ))}
      </nav>
      {err && <p style={{ position: 'absolute', top: 48, left: 8, color: '#f99' }}>{err}</p>}
      <p style={{ position: 'absolute', bottom: 8, right: 10, margin: 0, fontSize: 11, opacity: 0.65 }} data-stats={stats}>
        {stats} · タップで反応、もう一度タップで大きい姿へ
      </p>
      {open !== null && <Figure43 person={open} onClose={() => setOpen(null)} />}
      <BrushSweep
        run={sweep}
        planet={planet}
        ms={1100}
        onCovered={() => {
          if (pending.current !== null) setOpen(pending.current);
          pending.current = null;
        }}
      />
    </main>
  );
}

/** the member's 4.3-head figure (the likeness lab's choice: ② face, head ×1.25, ears) on its own canvas */
function Figure43({ person, onClose }: { person: number; onClose: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const p = PEOPLE[person];
  // the 4.3 figure has fox / cat / rabbit / bear ears so far (hamster comes with the production body)
  const ears = p.ears === 'hamster' ? 'rabbit' : p.ears;
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let raf = 0;
    let dead = false;
    (async () => {
      const base = '/rig/member-a';
      const d: RigDef = await fetch(`${base}/rig.json`).then((x) => x.json());
      const add = await fetch(`${base}/ears/${ears}.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      for (const [vid, a] of Object.entries((add ?? {}) as Record<string, { bones: RigDef['views'][string]['bones']; parts: RigDef['views'][string]['parts'] }>)) {
        const v = d.views[vid];
        if (v) d.views[vid] = { ...v, bones: [...v.bones, ...a.bones], parts: [...v.parts, ...a.parts] };
      }
      const front = { front: d.views.front };
      const r = new RigRenderer(canvas, { ...d, views: front }, base);
      const at = await fetch(`${base}/faces/${p.id}-s2.json`).then((x) => (x.ok ? x.json() : undefined)).catch(() => undefined);
      await r.load([{ view: 'front', part: 'face', src: `${base}/faces/${p.id}-s2-front.webp` }], at);
      if (dead) return;
      const t0 = performance.now();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const loop = () => {
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
        if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
        const t = (performance.now() - t0) / 1000;
        const fig: Figure = { view: 'front', clip: t < 2.6 ? 'wave' : 'idle', x: w / 2, y: h * 0.9, height: Math.min(h * 0.72, w * 1.3), seed: 2, head: 1.25 };
        r.render([fig], t, dpr);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    })();
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
    };
  }, [person, ears, p.id]);
  return (
    <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'radial-gradient(120% 80% at 50% 25%, #3b3566 0%, #1d1838 65%, #120f24 100%)' }}>
      <canvas ref={ref} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
      <p style={{ position: 'absolute', bottom: 14, width: '100%', textAlign: 'center', margin: 0, fontSize: 13, opacity: 0.75 }}>タップでもどる</p>
    </div>
  );
}

const btn = (on: boolean): React.CSSProperties => ({
  padding: '6px 10px',
  borderRadius: 4,
  border: '1px solid rgba(243,234,216,0.4)',
  background: on ? 'rgba(122,31,34,0.85)' : 'rgba(20,16,36,0.55)',
  color: '#f3ead8',
  fontSize: 12,
  textDecoration: 'none',
});
