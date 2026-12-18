'use client';

import { useEffect, useRef, useState } from 'react';
import { FRAME_CSS, FRAME_GEO, WingedFrame, frameBox } from '@/components/frame';
import { friendFrameWork } from '@/lib/meadow/cutinWork';
import { useFrameShape } from '@/lib/frame/shape';
import type { MeadowView } from '../MeadowCanvas';

/**
 * The idle winged wooden frames (client 2026-12-18): every free friend near the camera always has its work in a small winged round frame flying just behind
 * its head (the head covers part of it), wings fluttering, a gentle bob. A pool of at most 24 DOM frames moved by transform each animation frame from MeadowView.frames() (friends too
 * far, too small, or off screen are not drawn). Tapping a frame = tapping its friend ('meadow:frameTap'). While a friend's big card is open
 * ('meadow:cardopen' / 'meadow:cardclose') its small frame is away, and comes back with a little pop. Use <MeadowFrames view={ref} /> in any scene that has a MeadowView.
 */
const D0 = 40;
const MAX = 24;
const BOX = frameBox(D0);

export function MeadowFrames({ view, hidden = false }: { view: React.MutableRefObject<MeadowView | null>; hidden?: boolean }) {
  const shape = useFrameShape();
  const [ids, setIds] = useState<{ id: number; who: number; d: number }[]>([]);
  const els = useRef(new Map<number, HTMLDivElement>());
  const away = useRef(new Set<number>());
  const downOn = useRef<number | null>(null);
  const shown = useRef(new Set<number>());
  const hid = useRef(hidden);
  hid.current = hidden;

  useEffect(() => {
    const open = (e: Event) => { const id = (e as CustomEvent<{ id: number }>).detail?.id; if (id != null) away.current.add(id); };
    const close = (e: Event) => { const id = (e as CustomEvent<{ id: number }>).detail?.id; if (id != null) away.current.delete(id); };
    window.addEventListener('meadow:cardopen', open);
    window.addEventListener('meadow:cardclose', close);
    let raf = 0;
    let key = '';
    const tick = () => {
      raf = requestAnimationFrame(tick);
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
        el.style.transform = `translate(${f.x - BOX.w * k0 / 2}px, ${f.y - FRAME_GEO.ring.cy * f.d}px) scale(${k0})`;
        // the friend's head hides part of the frame (a feathered disc cut out of it, in the frame's own unscaled coordinates)
        const lx = (f.hx - f.x) / k0 + BOX.w / 2, ly = (f.hy - f.y) / k0 + FRAME_GEO.ring.cy * D0, lr = f.hr / k0;
        const m = `radial-gradient(circle at ${lx.toFixed(1)}px ${ly.toFixed(1)}px, transparent ${(lr - 0.5).toFixed(1)}px, #000 ${(lr + 1.2).toFixed(1)}px)`;
        if (el.dataset.m !== m) {
          el.dataset.m = m;
          el.style.webkitMaskImage = m;
          el.style.maskImage = m;
        }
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
            <WingedFrame d={D0} src={w.src} small shape={shape} theme="jupiter" speed={0.62 + (1 - Math.min(1, d / 44)) * 0.9 + (i % 5) * 0.04} delay={(i % 7) * 0.13} />
          </div>
        );
      })}
    </div>
  );
}
