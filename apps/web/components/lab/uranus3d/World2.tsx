'use client';

import { useEffect, useRef, useState } from 'react';
import { AC_STAGES } from '@/lib/acHome/stages';
import { isWide } from '@/lib/acHome/layout';
import { TURN_S, type Figure } from '@/lib/rig/gl';
import type { RigDef } from '@/lib/rig/rig';
import type { Quality, U3Layout2 } from './scene2';

/**
 * /lab/uranus3d v2 (client 2026-12-14, "ぜんぶ3D＋カメラは控えめ"): the Uranus home as an all-3D painted scene
 * (scene2.ts) with the members standing in it (the 2D rig figures, lib/rig, painted into a small atlas each frame).
 * A tap on a member dollies the camera in toward them at a slight angle; they turn to the viewer (the rig's brush wipe);
 * a second tap or 〔もどる〕 returns. ?q=lo is the cheaper tier (lower resolution, lighter smear); ?post=0 no brush pass;
 * ?still=1 stops the world's motion; ?cam=0 stops the breath; ?manual=1 exposes window.__u3d2 for the recorder.
 */
const BASE = '/lab/uranus3d';
const RIG = '/rig/member-43';
const OVER = 1.07;
/** one member's slot in the rig atlas, CSS px (the figure is painted at the slot's bottom) */
const SLOT_W = 220;
const SLOT_H = 440;
/** the dolly's length, seconds */
const DOLLY_S = 1.5;

type MemberState = { view: string; from?: Figure['from']; clip: Figure['clip'] };

export function World2({ q }: { q: URLSearchParams }) {
  const host = useRef<HTMLDivElement>(null);
  const [info, setInfo] = useState('');
  const [fps, setFps] = useState(0);
  const [focusOn, setFocusOn] = useState<string | null>(null);
  const backRef = useRef<() => void>(() => {});
  useEffect(() => {
    let stop = false;
    let raf = 0;
    let dispose = () => {};
    const el = host.current;
    if (!el) return;
    (async () => {
      const THREE = await import('three');
      const { buildScene2 } = await import('./scene2');
      const { RigRenderer } = await import('@/lib/rig/gl');
      const lay = (await (await fetch(`${BASE}/layout2.json`)).json()) as U3Layout2;
      const def = (await (await fetch(`${RIG}/rig.json`)).json()) as RigDef;
      if (stop) return;
      // the rig atlas: one column per member, painted every frame
      const atlas = document.createElement('canvas');
      atlas.width = SLOT_W * lay.members.length;
      atlas.height = SLOT_H;
      const rig = new RigRenderer(atlas, def, RIG);
      await rig.load();
      const canvas = document.createElement('canvas');
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
      el.appendChild(canvas);
      const stage = AC_STAGES.uranus!;
      const W0 = el.clientWidth;
      const H0 = el.clientHeight;
      const focus = (isWide(W0, H0) ? stage.focusWide : stage.focus) as [number, number];
      const quality: Quality = q.get('q') === 'lo' ? 'lo' : 'hi';
      const sc = await buildScene2(THREE, canvas, BASE, lay, focus, atlas, { still: q.get('still') === '1', over: OVER, quality, post: q.get('post') !== '0', people: q.get('people') !== '0', adapt: q.get('manual') !== '1' && q.get('px') == null });
      dispose = sc.dispose;
      sc.resize(W0, H0);
      const ro = new ResizeObserver(() => sc.resize(el.clientWidth, el.clientHeight));
      ro.observe(el);
      const camOn = q.get('cam') !== '0';
      const user = { x: 0, y: 0, tx: 0, ty: 0 };
      const onMove = (e: PointerEvent) => {
        if (e.buttons === 0 && e.pointerType !== 'mouse') return;
        user.tx = (e.clientX / window.innerWidth - 0.5) * 0.04;
        user.ty = -(e.clientY / window.innerHeight - 0.5) * 0.025;
      };
      const onTilt = (e: DeviceOrientationEvent) => {
        if (e.gamma == null || e.beta == null) return;
        user.tx = Math.max(-1, Math.min(1, e.gamma / 25)) * 0.025;
        user.ty = Math.max(-1, Math.min(1, (e.beta - 45) / 25)) * -0.016;
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('deviceorientation', onTilt);
      // restrained sideways / up-down: a slow breath plus a little finger or tilt
      const driftAt = (t: number): [number, number] => {
        if (!camOn) return [0, 0];
        user.x += (user.tx - user.x) * 0.04;
        user.y += (user.ty - user.y) * 0.04;
        return [0.026 * Math.sin(t * 0.13) + 0.008 * Math.sin(t * 0.29 + 1.3) + user.x, 0.01 * Math.sin(t * 0.17 + 0.7) + 0.004 * Math.sin(t * 0.37) + user.y];
      };
      // the members' own state (view / turn / clip)
      const ms = new Map<string, MemberState>(lay.members.map((m) => [m.id, { view: 'q3', clip: 'idle' }]));
      let target: string | null = null;
      let dolly = 0;
      let dir = 0;
      let tNow = 0;
      const turn = (id: string, view: string) => {
        const s = ms.get(id)!;
        if (s.view === view) return;
        s.from = { view: s.view, t0: tNow, dir: view === 'front' ? 1 : -1 };
        s.view = view;
      };
      const goIn = (id: string) => {
        target = id;
        dir = 1;
        setFocusOn(id);
        // the turn to the viewer comes as the camera arrives
        window.setTimeout(() => {
          if (target === id && dir > 0) {
            turn(id, 'front');
            ms.get(id)!.clip = 'wave';
          }
        }, DOLLY_S * 550);
      };
      const goOut = () => {
        if (!target) return;
        const id = target;
        dir = -1;
        turn(id, 'q3');
        ms.get(id)!.clip = 'idle';
        setFocusOn(null);
      };
      backRef.current = goOut;
      const onDown = (e: PointerEvent) => {
        if ((e.target as HTMLElement)?.closest('button')) return;
        const r = el.getBoundingClientRect();
        const hit = sc.pick(e.clientX - r.left, e.clientY - r.top);
        if (target && dir > 0) goOut();
        else if (hit) goIn(hit);
      };
      el.addEventListener('pointerdown', onDown);
      setInfo(sc.info());
      const t0 = performance.now();
      let last = t0;
      let frames = 0;
      let acc = 0;
      const frame = (t: number, dt: number) => {
        tNow = t;
        if (dir) {
          dolly = Math.max(0, Math.min(1, dolly + (dir * dt) / DOLLY_S));
          if (dolly <= 0 && dir < 0) {
            dir = 0;
            target = null;
          }
        }
        // the members, painted into their slots
        const figs: Figure[] = sc.slots.map((id, i) => {
          const s = ms.get(id)!;
          if (s.from && t - s.from.t0 > TURN_S) s.from = undefined;
          const m = lay.members.find((x) => x.id === id)!;
          return { view: s.view, from: s.from, clip: s.clip, x: (i + 0.5) * SLOT_W, y: SLOT_H * 0.985, height: SLOT_H * 0.95, seed: m.seed, ink: false, robe: m.robe };
        });
        rig.render(figs, t, 1);
        sc.draw(t, driftAt(t), dolly, target);
      };
      const tick = () => {
        if (stop) return;
        const now = performance.now();
        frames++;
        const dt = Math.min(0.05, (now - last) / 1000);
        acc += now - last;
        last = now;
        if (acc > 1000) {
          setFps(Math.round((frames * 1000) / acc));
          frames = 0;
          acc = 0;
        }
        frame((now - t0) / 1000, dt);
        raf = requestAnimationFrame(tick);
      };
      // the recorder's hooks: exact frames (t, dt) and the dolly
      (window as unknown as { __u3d2?: object }).__u3d2 = {
        ready: true,
        frame: (t: number, dt = 1 / 30) => frame(t, dt),
        tap: (id: string) => goIn(id),
        back: () => goOut(),
        // the forward dolly test: straight in toward a painting point ('@x,y,z'), no member, no turn
        straight: (pt: string) => {
          target = pt;
          dir = 1;
        },
        out: () => {
          dir = -1;
        },
        ids: lay.members.map((m) => m.id),
        stats: () => sc.stats(),
        // a forward dolly test: the camera straight in toward a painting point (no member)
        info: () => sc.info(),
      };
      if (q.get('manual') !== '1') raf = requestAnimationFrame(tick);
      else frame(0, 0);
      const prev = dispose;
      dispose = () => {
        prev();
        ro.disconnect();
        el.removeEventListener('pointerdown', onDown);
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
    <>
      <div ref={host} className="absolute inset-0" data-testid="u3d2" data-focus={focusOn ?? ''} />
      <div data-testid="u3d-info" className="pointer-events-none absolute left-2 top-14 font-mono text-[10px] text-white/70" style={{ zIndex: 2, display: q.get('info') === '0' ? 'none' : undefined }}>
        {info} · {fps} fps
      </div>
      {focusOn ? (
        <button
          type="button"
          onClick={() => backRef.current()}
          className="absolute left-3 top-3 z-10 rounded-full px-4 py-2 text-[13px]"
          style={{ background: 'rgba(30,20,40,.62)', color: '#fff4e2', fontFamily: 'var(--font-brush, serif)' }}
          data-testid="u3d2-back"
        >
          もどる
        </button>
      ) : null}
    </>
  );
}
