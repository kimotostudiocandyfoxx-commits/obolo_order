'use client';

import { useEffect, useRef, useState } from 'react';
import { INK } from '@/components/moon/art';

/**
 * First-person controls (TEMPLE-START.md "controls"): iPhone portrait first.
 *   touch:   the LEFT half is a floating thumb stick (the ring appears where the thumb lands), the RIGHT half turns the view with a drag (limits are the rig's); a short tap anywhere on the right half = tap to walk / talk / open
 *   mouse:   drag = look, click = tap, WASD / arrows = move
 * The component only writes the shared `inp` object (stick, accumulated look deltas, taps); the scene reads it every frame. No glow, no emoji, 44 px+ targets for the buttons around it.
 */
export type FpInp = { moveX: number; moveY: number; lookYaw: number; lookPitch: number; /** a tap this frame (client px) or null */ tap: { x: number; y: number } | null; /** the last input was a touch / a pointer / a key (for the hint text) */ used: boolean };
export const newInp = (): FpInp => ({ moveX: 0, moveY: 0, lookYaw: 0, lookPitch: 0, tap: null, used: false });
const STICK_R = 54, LOOK_K = 0.0046, LOOK_KY = 0.0036, TAP_PX = 10, TAP_MS = 280;

export function FpControls({ inp, disabled, reduced }: { inp: FpInp; disabled: boolean; reduced?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [ring, setRing] = useState<{ x: number; y: number; kx: number; ky: number } | null>(null);
  useEffect(() => {
    const el = root.current; if (!el) return;
    type P = { id: number; kind: 'stick' | 'look'; x0: number; y0: number; x: number; y: number; t0: number; moved: boolean };
    const ptrs = new Map<number, P>();
    const keys = new Set<string>();
    const recompute = () => {
      let mx = 0, my = 0;
      for (const p of ptrs.values()) if (p.kind === 'stick') { const dx = p.x - p.x0, dy = p.y - p.y0, l = Math.hypot(dx, dy); const k = l > 0 ? Math.min(1, l / STICK_R) / l : 0; const dz = l < 6 ? 0 : 1; mx = dx * k * dz; my = -dy * k * dz; }
      if (keys.size) { const kx = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0), ky = (keys.has('arrowup') || keys.has('w') ? 1 : 0) - (keys.has('arrowdown') || keys.has('s') ? 1 : 0); if (kx || ky) { mx = kx; my = ky; } }
      inp.moveX = mx; inp.moveY = my;
    };
    const down = (e: PointerEvent) => {
      if (disabled) return;
      const r = el.getBoundingClientRect();
      const kind: P['kind'] = e.pointerType !== 'mouse' && e.clientX - r.left < r.width * 0.5 ? 'stick' : 'look';
      ptrs.set(e.pointerId, { id: e.pointerId, kind, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), moved: false });
      el.setPointerCapture?.(e.pointerId);
      inp.used = true;
      if (kind === 'stick') setRing({ x: e.clientX - r.left, y: e.clientY - r.top, kx: 0, ky: 0 });
    };
    const move = (e: PointerEvent) => {
      const p = ptrs.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (Math.hypot(p.x - p.x0, p.y - p.y0) > TAP_PX) p.moved = true;
      if (p.kind === 'look') { inp.lookYaw += dx * LOOK_K; inp.lookPitch += dy * LOOK_KY; }
      else { recompute(); const l = Math.hypot(p.x - p.x0, p.y - p.y0), k = l > STICK_R ? STICK_R / l : 1; const r = el.getBoundingClientRect(); setRing({ x: p.x0 - r.left, y: p.y0 - r.top, kx: (p.x - p.x0) * k, ky: (p.y - p.y0) * k }); }
    };
    const up = (e: PointerEvent) => {
      const p = ptrs.get(e.pointerId); if (!p) return;
      ptrs.delete(e.pointerId);
      if (p.kind === 'look' && !p.moved && e.type === 'pointerup' && performance.now() - p.t0 < TAP_MS) inp.tap = { x: e.clientX, y: e.clientY };
      if (p.kind === 'stick') { setRing(null); recompute(); if (!p.moved && performance.now() - p.t0 < TAP_MS && e.type === 'pointerup') inp.tap = { x: e.clientX, y: e.clientY }; }
    };
    const kd = (e: KeyboardEvent) => { if (disabled || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return; const k = e.key.toLowerCase(); if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) { keys.add(k); inp.used = true; recompute(); e.preventDefault(); } };
    const ku = (e: KeyboardEvent) => { keys.delete(e.key.toLowerCase()); recompute(); };
    const reset = () => { ptrs.clear(); keys.clear(); setRing(null); inp.moveX = inp.moveY = 0; };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', reset); document.addEventListener('visibilitychange', reset);
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', reset); document.removeEventListener('visibilitychange', reset); reset(); };
  }, [inp, disabled]);
  return (
    <div ref={root} data-fp-controls style={{ position: 'absolute', inset: 0, zIndex: 10, touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', pointerEvents: disabled ? 'none' : 'auto' }}>
      {ring && !disabled && (
        <div aria-hidden data-fp-stick style={{ position: 'absolute', left: ring.x - STICK_R, top: ring.y - STICK_R, width: STICK_R * 2, height: STICK_R * 2, borderRadius: '50%', border: `3px solid ${INK}66`, background: '#ffffff22', pointerEvents: 'none', transition: reduced ? 'none' : 'opacity .15s' }}>
          <div style={{ position: 'absolute', left: STICK_R - 22 + ring.kx, top: STICK_R - 22 + ring.ky, width: 44, height: 44, borderRadius: '50%', background: '#fff6dcdd', border: `3px solid ${INK}88` }} />
        </div>
      )}
    </div>
  );
}
