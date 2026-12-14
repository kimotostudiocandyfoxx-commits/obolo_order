'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AcHomeScene, type AcMember } from '@/components/acHome/AcHomeScene';
import { SAMPLE_AC_PEOPLE, sampleFigure } from '@/lib/acHome/personas';
import { AC_STAGES } from '@/lib/acHome/stages';
import { isWide } from '@/lib/acHome/layout';
import type { U3Layout } from './scene';
import { World2 } from './World2';

/**
 * /lab/uranus3d (client 2026-12-14, 天王星の背景を3Dにしてみる): the Uranus home with its painting rebuilt as a painted 3D
 * scene (components/lab/uranus3d/scene.ts) under the home's own members, minis and name tags (AcHomeScene, unchanged; its
 * painting and 2D clouds are left out here). ?v=2d shows the home as it is now (the toggle at the bottom switches);
 * ?still=1 stops the world's own motion (only the camera drifts); ?cam=0 stops the camera; ?model=0 keeps the big balloon
 * flat; ?people=0 hides the members; ?manual=1 draws exact frames for a recorder (window.__u3d.draw(t)).
 */
const BASE = '/lab/uranus3d';
/** the overscan of the 3D window (scene.ts restWindow); the members over it get the same zoom */
const OVER = 1.07;
const COLOURS = ['#7fb8ff', '#ff7ab6', '#7ff3d1', '#ffcf6b', '#b48cff', '#ff8a5c', '#9ef07a', '#f4f1ff'];

export function Uranus3dLab() {
  const [q] = useState(() => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams()));
  // v2 (all 3D + restrained camera + tap to dolly in) is the default; ?v=3d is the first try (layers + one balloon), ?v=2d the home as it is
  const [v, setV] = useState<'3d2' | '3d' | '2d'>(q.get('v') === '2d' ? '2d' : q.get('v') === '3d' ? '3d' : '3d2');
  const people = q.get('people') !== '0';
  const stage = AC_STAGES.uranus!;
  // the members over the 3D: the home's own scene with the painting and its 2D motion left out (the name keeps the
  // planet's palette: AcHomeScene reads the planet from the picture's file name)
  const over = useMemo(() => ({ ...stage, src: `${BASE}/blank/uranus.webp`, flow: undefined, bits: undefined, living: undefined }), [stage]);
  const members: AcMember[] = SAMPLE_AC_PEOPLE.map((s, i) => ({ id: s.id, name: s.name, persona: null, figure: sampleFigure(s.id, 'uranus'), dot: COLOURS[i % COLOURS.length] }));
  if (v === '3d2')
    return (
      <main className="relative h-svh overflow-hidden bg-[#140f22]" data-testid="u3d-lab" data-view={v}>
        <World2 q={q} />
        <button type="button" onClick={() => setV('2d')} className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full px-4 py-2 text-[13px]" style={{ background: 'rgba(30,20,40,.62)', color: '#fff4e2', fontFamily: 'var(--font-brush, serif)' }} data-testid="u3d-toggle">
          ぜんぶ3D（いまの2Dに切りかえ）
        </button>
      </main>
    );
  return (
    <main className="relative h-svh overflow-hidden bg-[#140f22]" data-testid="u3d-lab" data-view={v}>
      {v === '3d' ? <World q={q} /> : null}
      <div className="absolute inset-0" style={v === '3d' ? { zIndex: 1, transform: `scale(${OVER})` } : undefined}>
        {v === '3d' ? (
          <>
            <style>{`[data-testid=u3d-over] [data-testid=ac-sky-clouds]{display:none}`}</style>
            {people && <AcHomeScene stage={over} members={members} onOpen={() => {}} testId="u3d-over" />}
          </>
        ) : (
          <AcHomeScene stage={stage} members={people ? members : []} onOpen={() => {}} testId="u3d-2d" />
        )}
      </div>
      <button
        type="button"
        onClick={() => setV((x) => (x === '2d' ? '3d2' : '2d'))}
        className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full px-4 py-2 text-[13px]"
        style={{ background: 'rgba(30,20,40,.62)', color: '#fff4e2', fontFamily: 'var(--font-brush, serif)' }}
        data-testid="u3d-toggle"
      >
        {v === '3d' ? '3D（いまの2Dに切りかえ）' : 'いまの2D（ぜんぶ3Dに切りかえ）'}
      </button>
    </main>
  );
}

function World({ q }: { q: URLSearchParams }) {
  const host = useRef<HTMLDivElement>(null);
  const [info, setInfo] = useState('');
  const [fps, setFps] = useState(0);
  useEffect(() => {
    let stop = false;
    let raf = 0;
    let dispose = () => {};
    const el = host.current;
    if (!el) return;
    (async () => {
      const THREE = await import('three');
      const { buildScene } = await import('./scene');
      const lay = (await (await fetch(`${BASE}/layout.json`)).json()) as U3Layout;
      if (stop) return;
      const canvas = document.createElement('canvas');
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
      el.appendChild(canvas);
      const stage = (await import('@/lib/acHome/stages')).AC_STAGES.uranus!;
      const W0 = el.clientWidth;
      const H0 = el.clientHeight;
      const focus = (isWide(W0, H0) ? stage.focusWide : stage.focus) as [number, number];
      const sc = await buildScene(THREE, canvas, BASE, lay, focus, { model: q.get('model') !== '0', still: q.get('still') === '1', over: OVER });
      dispose = sc.dispose;
      sc.resize(W0, H0);
      const ro = new ResizeObserver(() => sc.resize(el.clientWidth, el.clientHeight));
      ro.observe(el);
      const camOn = q.get('cam') !== '0';
      // the camera: a slow breath around rest (two unrelated slow periods, so it never visibly loops) plus a little of the
      // finger / the phone's tilt, eased
      const user = { x: 0, y: 0, tx: 0, ty: 0 };
      const onMove = (e: PointerEvent) => {
        if (e.buttons === 0 && e.pointerType !== 'mouse') return;
        user.tx = ((e.clientX / window.innerWidth) - 0.5) * 0.05;
        user.ty = -((e.clientY / window.innerHeight) - 0.5) * 0.03;
      };
      const onTilt = (e: DeviceOrientationEvent) => {
        if (e.gamma == null || e.beta == null) return;
        user.tx = Math.max(-1, Math.min(1, e.gamma / 25)) * 0.03;
        user.ty = Math.max(-1, Math.min(1, (e.beta - 45) / 25)) * -0.02;
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('deviceorientation', onTilt);
      const camAt = (t: number): [number, number] => {
        if (!camOn) return [0, 0];
        user.x += (user.tx - user.x) * 0.04;
        user.y += (user.ty - user.y) * 0.04;
        return [0.03 * Math.sin(t * 0.13) + 0.01 * Math.sin(t * 0.29 + 1.3) + user.x, 0.012 * Math.sin(t * 0.17 + 0.7) + 0.005 * Math.sin(t * 0.37) + user.y];
      };
      setInfo(sc.info());
      const t0 = performance.now();
      let last = t0;
      let frames = 0;
      let acc = 0;
      const tick = () => {
        if (stop) return;
        const now = performance.now();
        frames++;
        acc += now - last;
        last = now;
        if (acc > 1000) {
          setFps(Math.round((frames * 1000) / acc));
          frames = 0;
          acc = 0;
        }
        const t = (now - t0) / 1000;
        sc.draw(t, camAt(t));
        raf = requestAnimationFrame(tick);
      };
      (window as unknown as { __u3d?: object }).__u3d = { ready: true, draw: (t: number) => sc.draw(t, camAt(t)) };
      if (q.get('manual') !== '1') raf = requestAnimationFrame(tick);
      else sc.draw(0, [0, 0]);
      const prev = dispose;
      dispose = () => {
        prev();
        ro.disconnect();
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('deviceorientation', onTilt);
      };
    })().catch((e) => setInfo(`error: ${String(e)}`));
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      dispose();
      el.innerHTML = '';
    };
  }, [q]);
  return (
    <div ref={host} className="absolute inset-0">
      {/* the canvas's grain (screen space on purpose: the paper, not the world) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          zIndex: 1,
          opacity: 0.16,
          mixBlendMode: 'multiply',
          backgroundImage:
            'url("data:image/svg+xml;utf8,<svg xmlns=%27http://www.w3.org/2000/svg%27 width=%27160%27 height=%27160%27><filter id=%27n%27><feTurbulence type=%27fractalNoise%27 baseFrequency=%270.9%27 numOctaves=%272%27/><feColorMatrix values=%270 0 0 0 0.55 0 0 0 0 0.5 0 0 0 0 0.45 0 0 0 0.9 0%27/></filter><rect width=%27160%27 height=%27160%27 filter=%27url(%23n)%27/></svg>")',
        }}
      />
      <div data-testid="u3d-info" className="pointer-events-none absolute left-2 top-14 font-mono text-[10px] text-white/70" style={{ zIndex: 2 }}>
        {info} · {fps} fps
      </div>
    </div>
  );
}
