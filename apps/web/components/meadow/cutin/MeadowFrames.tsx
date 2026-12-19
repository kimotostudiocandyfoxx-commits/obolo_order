'use client';

import { useEffect, useRef, useState } from 'react';
import { FRAME_CSS, FRAME_GEO, WingedFrame, frameBox } from '@/components/frame';
import { friendFrameWork } from '@/lib/meadow/cutinWork';
import { useFrameShape } from '@/lib/frame/shape';
import type { MeadowView } from '../MeadowCanvas';
import { planetTheme } from '@/lib/planet/current';

/**
 * The idle winged wooden frames (client 2026-12-18): every free friend near the camera always has its work in a small winged round frame flying just behind
 * its head (the head covers part of it), wings fluttering, a gentle bob. A pool of at most 24 DOM frames moved by transform each animation frame from MeadowView.frames() (friends too
 * far, too small, or off screen are not drawn). Tapping a frame = tapping its friend ('meadow:frameTap'). While a friend's big card is open
 * ('meadow:cardopen' / 'meadow:cardclose') its small frame is away, and comes back with a little pop. Use <MeadowFrames view={ref} /> in any scene that has a MeadowView.
 */
/** ?frameoff=ground | mid | gap | trail | high — where the idle frame floats (default mid: hovering just above the ground under the friend, who sits above it; gap / trail / high = the earlier tries) */
export type FrameOff = 'ground' | 'mid' | 'gap' | 'trail' | 'high';
export const frameOffOf = (search: string): FrameOff => {
  const v = new URLSearchParams(search).get('frameoff');
  return v === 'gap' || v === 'high' || v === 'trail' || v === 'mid' ? v : 'mid';
};
const D0 = 40;
const MAX = 24;
const BOX = frameBox(D0);

export function MeadowFrames({ view, hidden = false }: { view: React.MutableRefObject<MeadowView | null>; hidden?: boolean }) {
  const shape = useFrameShape();
  const [ids, setIds] = useState<{ id: number; who: number; d: number }[]>([]);
  const els = useRef(new Map<number, HTMLDivElement>());
  const away = useRef(new Set<number>());
  const downOn = useRef<number | null>(null);
  const spring = useRef(new Map<number, { x: number; y: number; vx: number; vy: number; tx: number; ty: number; rate: number; an?: Animation[] }>());
  const shown = useRef(new Set<number>());
  const hid = useRef(hidden);
  hid.current = hidden;

  useEffect(() => {
    const open = (e: Event) => { const id = (e as CustomEvent<{ id: number }>).detail?.id; if (id != null) away.current.add(id); };
    const close = (e: Event) => { const id = (e as CustomEvent<{ id: number }>).detail?.id; if (id != null) away.current.delete(id); };
    window.addEventListener('meadow:cardopen', open);
    window.addEventListener('meadow:cardclose', close);
    const mode = frameOffOf(window.location.search);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let key = '';
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const v = view.current;
      const list = v && !hid.current ? v.frames() : [];
      const k = list.map((f) => f.id).join(',');
      if (k !== key) {
        key = k;
        setIds(list.map((f) => ({ id: f.id, who: f.who, d: f.d })));
      }
      const seen = new Set<number>();
      for (const f of list) {
        seen.add(f.id);
        const el = els.current.get(f.id);
        if (!el) continue;
        const gone = away.current.has(f.id);
        const k0 = f.d / D0;
        // target: 'gap' / 'trail' = behind-and-above the head with the head touching the ring's lower edge; 'high' = the old high spot
        const tx = f.x;
        // ground: the frame floats under the friend like a winged plate: a clear gap (about 0.2 of its size) below the friend's body, near the ground under it
        const ty = mode === 'high' ? f.cy - f.h * 0.55 - f.d * 0.78 : mode === 'mid' ? f.hy - f.hr - 0.35 * f.d - 0.5 * f.d : mode === 'ground' ? Math.max(f.gy - 0.1 * f.d, f.cy + f.h * 0.34 + 0.7 * f.d) : f.y;
        let sp = spring.current.get(f.id);
        if (!sp || Math.hypot(sp.x - tx, sp.y - ty) > 220) {
          sp = { x: tx, y: ty, vx: 0, vy: 0, tx, ty, rate: 1 };
          spring.current.set(f.id, sp);
        }
        // the friend's own speed (px/s), from how its target moved
        const fv = Math.hypot(tx - sp.tx, ty - sp.ty) / dt;
        sp.tx = tx;
        sp.ty = ty;
        if (mode === 'trail' && !reduced) {
          // a soft spring (a small companion lagging behind its friend): stiffness 70, damping 11, a little slack when the friend is still
          const ax = (tx - sp.x) * 70 - sp.vx * 11, ay = (ty - sp.y) * 70 - sp.vy * 11;
          sp.vx += ax * dt;
          sp.vy += ay * dt;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          // wings beat faster for a moment while the friend moves
          const want = 1 + Math.min(1.6, fv / 90);
          sp.rate += (want - sp.rate) * Math.min(1, dt * 6);
          if (!sp.an) sp.an = el.getAnimations({ subtree: true });
          if (Math.abs(sp.rate - 1) > 0.02 || sp.an.some((a) => a.playbackRate !== 1)) for (const a of sp.an) a.playbackRate = a.effect && ((a as CSSAnimation).animationName ?? '').startsWith('wf-flap') ? sp.rate : 1;
        } else {
          sp.x = tx;
          sp.y = ty;
        }
        el.style.transform = `translate(${sp.x - BOX.w * k0 / 2}px, ${sp.y - FRAME_GEO.ring.cy * f.d}px) scale(${k0})`;
        el.style.opacity = gone ? '0' : '1';
        el.style.pointerEvents = gone ? 'none' : 'auto';
        if (!gone && !shown.current.has(f.id)) {
          shown.current.add(f.id);
          el.animate([{ scale: '0.4', opacity: 0 }, { scale: '1.12', opacity: 1, offset: 0.6 }, { scale: '1', opacity: 1 }], { duration: 420, easing: 'ease-out' });
        }
        if (gone) shown.current.delete(f.id);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('meadow:cardopen', open);
      window.removeEventListener('meadow:cardclose', close);
    };
  }, [view]);

  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }} data-testid="meadow-frames">
      <style>{FRAME_CSS}</style>
      {ids.slice(0, MAX).map(({ id, who, d }, i) => {
        const w = friendFrameWork(id, who);
        return (
          <div
            key={id}
            ref={(el) => { if (el) els.current.set(id, el); else els.current.delete(id); }}
            style={{ position: 'absolute', left: 0, top: 0, width: BOX.w, height: BOX.h, transformOrigin: '0 0', willChange: 'transform', touchAction: 'none' }}
            onPointerDown={(e) => { e.stopPropagation(); downOn.current = id; }}
            onPointerUp={(e) => { e.stopPropagation(); if (downOn.current === id) window.dispatchEvent(new CustomEvent('meadow:frameTap', { detail: { id } })); downOn.current = null; }}
            data-fid={id}
          >
            {/* wings flap slower the smaller (further) the frame is */}
            <WingedFrame d={D0} src={w.src} small shape={shape} theme={planetTheme()} speed={0.62 + (1 - Math.min(1, d / 44)) * 0.9 + (i % 5) * 0.04} delay={(i % 7) * 0.13} />
          </div>
        );
      })}
    </div>
  );
}
