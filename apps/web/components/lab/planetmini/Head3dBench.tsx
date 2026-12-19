'use client';

/**
 * Real-device check of the 3D head tiers (design/spec/user-head-pipeline.md §12, fix (d); owner instructions in
 * user-head-pipeline-owner-ja.md §10). Runs the lab planet-mini scene (the shared robe body + one e2e head + the planet's
 * Bati form) through fixed cases, 8 s each, and measures on THIS device: frames per second (median), slow frames (p95 ms),
 * how long the head took to appear after it was asked for (fetch + parse + first frame), and the JS memory when the browser
 * tells it. One 3D canvas at a time (R-PERF-02). Nothing is sent anywhere: the owner copies the result text.
 */
import { useEffect, useRef, useState } from 'react';
import { createPlanetMini, registerMembers, type Api, type MemberDef, type Planet } from './scene';

type Case = { label: string; member: string; planet: Planet };
const CASES: Case[] = [
  { label: 'M jupiter', member: 'e05-m', planet: 'jupiter' },
  { label: 'R jupiter', member: 'e05', planet: 'jupiter' },
  { label: 'R mercury', member: 'e09', planet: 'mercury' },
  { label: 'R hijab jupiter', member: 'e04', planet: 'jupiter' },
  { label: 'S jupiter', member: 'e05-s', planet: 'jupiter' },
  { label: 'R switch x5', member: 'switch', planet: 'jupiter' },
];
const SECONDS = 8;
type Row = { label: string; fps: number; p95: number; loadMs: number; tris: number; draws: number; memMB: number | null };

export function Head3dBench() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [state, setState] = useState<'ready' | 'running' | 'done'>('ready');
  const [now, setNow] = useState('');
  const api = useRef<Api | null>(null);

  useEffect(() => () => api.current?.dispose(), []);

  const run = async () => {
    if (!ref.current || state === 'running') return;
    setState('running');
    setRows([]);
    const j = (await (await fetch('/lab/planet-mini/heads/e2e/members.json')).json()) as { members: MemberDef[]; meta: Parameters<typeof registerMembers>[1] };
    registerMembers(j.members, j.meta);
    const a = createPlanetMini(ref.current, { member: 'none', planet: 'jupiter', clip: 'planet', view: 'q3', speed: 1, ink: true });
    api.current = a;
    await a.ready;
    const out: Row[] = [];
    for (const c of CASES) {
      setNow(c.label);
      const t0 = performance.now();
      if (c.member === 'switch') {
        // R of 5 different people, one after another (the sofa's next author / a visit): the worst case of loading
        for (const m of ['e01', 'e02', 'e03', 'e08', 'e11']) await a.set({ member: m, planet: c.planet });
      } else await a.set({ member: c.member, planet: c.planet });
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      const loadMs = performance.now() - t0;
      const gaps: number[] = [];
      let last = performance.now();
      const end = last + SECONDS * 1000;
      await new Promise<void>((done) => {
        const f = (t: number) => {
          gaps.push(t - last);
          last = t;
          if (t < end) requestAnimationFrame(f);
          else done();
        };
        requestAnimationFrame(f);
      });
      gaps.sort((x, y) => x - y);
      const med = gaps[Math.floor(gaps.length / 2)] || 16.7;
      const inf = a.info();
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      out.push({ label: c.label, fps: Math.round(1000 / med), p95: Math.round(gaps[Math.floor(gaps.length * 0.95)] ?? 0), loadMs: Math.round(loadMs), tris: Number(inf.tris), draws: Number(inf.calls), memMB: mem ? Math.round(mem.usedJSHeapSize / 1e6) : null });
      setRows([...out]);
    }
    setNow('');
    setState('done');
  };

  const device = typeof navigator === 'undefined' ? '' : `${navigator.userAgent} · dpr ${window.devicePixelRatio} · ${innerWidth}x${innerHeight} · deviceMemory ${(navigator as unknown as { deviceMemory?: number }).deviceMemory ?? '?'}`;
  const text = [`head3d-bench ${new Date().toISOString().slice(0, 16)}`, device, ...rows.map((r) => `${r.label}: ${r.fps} fps, slow ${r.p95} ms, load ${r.loadMs} ms, ${Math.round(r.tris / 1000)}k tris, ${r.draws} draws${r.memMB !== null ? `, ${r.memMB} MB` : ''}`)].join('\n');

  return (
    <div style={{ minHeight: '100dvh', background: '#efe8d8', color: '#3a2a20', fontFamily: 'sans-serif', padding: 12, boxSizing: 'border-box' }}>
      <canvas ref={ref} style={{ width: '100%', height: '52dvh', display: 'block', borderRadius: 12, background: '#dfe8ef' }} />
      <div style={{ display: 'flex', gap: 8, margin: '10px 0', alignItems: 'center' }}>
        <button onClick={run} disabled={state === 'running'} style={{ fontSize: 18, padding: '10px 18px', borderRadius: 24, border: 'none', background: '#c0533a', color: '#fff8ee' }}>
          {state === 'running' ? `${now}…` : state === 'done' ? 'もう一度' : 'スタート'}
        </button>
        {state === 'done' && (
          <button onClick={() => void navigator.clipboard?.writeText(text)} style={{ fontSize: 16, padding: '10px 16px', borderRadius: 24, border: '1px solid #c0533a', background: 'transparent', color: '#c0533a' }}>
            結果をコピー
          </button>
        )}
      </div>
      <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, lineHeight: 1.5, margin: 0 }}>{text}</pre>
    </div>
  );
}
