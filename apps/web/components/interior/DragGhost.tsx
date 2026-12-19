'use client';

import { useEffect, useRef, useState } from 'react';
import { FRAME_GEO, WingedContainer, frameBox } from '@/components/frame';
import type { FrameShape } from '@/lib/frame/shape';
import { planetTheme } from '@/lib/planet/current';

/**
 * The lifted work in My Tree's edit mode (client R123: "it shrinks too much and barely follows"). It stays LARGE (0.88 of its frame on the
 * ring), rides on the finger 1:1 with a slight lag (critically damped, ~60 ms), tilts with the drag speed, casts a soft shadow, and on drop
 * glides into its place (`snap`: centre + ring size) before the room takes over. Positions are written straight to the DOM each frame
 * (no React render per move). Reduced motion: no lag, no tilt, no glide.
 */
export function DragGhost({ to, d, img, shape, locked, snap, onSnapped }: {
  /** the finger (updated by the caller without re-rendering: read every frame) */
  to: React.MutableRefObject<{ x: number; y: number }>;
  d: number;
  img: string;
  shape: FrameShape;
  locked: boolean;
  snap: { x: number; y: number; d: number } | null;
  onSnapped: () => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const st = useRef({ x: to.current.x, y: to.current.y - d * 0.22, vx: 0, tilt: 0, s: 1, t0: 0 });
  // the first frame's place (fixed: later renders must not touch the transform the loop writes)
  const [initTf] = useState(() => `translate(${st.current.x - frameBox(d).w / 2}px, ${st.current.y - d * FRAME_GEO.ring.cy}px)`);
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const cb = useRef(onSnapped);
  cb.current = onSnapped;
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, last = performance.now(), done = false;
    const box = frameBox(d);
    const step = () => {
      raf = requestAnimationFrame(step);
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const g = st.current;
      const sn = snapRef.current;
      // the target: the finger (the frame rides a little above it, so the thumb never hides the picture), or the drop place
      const tx = sn ? sn.x : to.current.x;
      const ty = sn ? sn.y : to.current.y - d * 0.22;
      const ts = sn ? sn.d / d : 1;
      const k = reduce ? 1 : 1 - Math.exp(-dt * (sn ? 16 : 26));
      const px = g.x;
      g.x += (tx - g.x) * k;
      g.y += (ty - g.y) * k;
      g.s += (ts - g.s) * k;
      g.vx = g.vx * 0.8 + ((g.x - px) / Math.max(dt, 1e-3)) * 0.2;
      g.tilt = reduce || sn ? g.tilt * 0.8 : Math.max(-12, Math.min(12, g.vx * 0.012));
      const e = el.current;
      if (e) e.style.transform = `translate(${g.x - box.w / 2}px, ${g.y - d * FRAME_GEO.ring.cy}px) rotate(${g.tilt}deg) scale(${g.s})`;
      if (sn && !done && (reduce || (Math.hypot(tx - g.x, ty - g.y) < 1.5 && Math.abs(ts - g.s) < 0.02))) {
        done = true;
        cb.current();
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [d, to]);
  return (
    <div ref={el} style={{ position: 'absolute', left: 0, top: 0, transform: initTf, transformOrigin: `${frameBox(d).w / 2}px ${d * FRAME_GEO.ring.cy}px`, filter: 'drop-shadow(0 14px 12px rgba(50,28,10,.38))', pointerEvents: 'none', willChange: 'transform', zIndex: 6 }} data-testid="interior-drag">
      <WingedContainer d={d} src={img} theme={planetTheme()} shape={shape} locked={locked} speed={0.32} bob={false} />
    </div>
  );
}
