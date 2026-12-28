'use client';

import { useEffect, useRef } from 'react';

/**
 * First-person controls (TEMPLE-START.md "controls", owner 2026-12-28: the same as the overhead view, no on-screen walk / look buttons, no virtual stick):
 *   touch / mouse: a short TAP = tap to walk (to the ground point under the finger; the front / far part of the screen walks forward; MONBAN, the door and the curtain are walked up to and used), a DRAG turns the view (small, limited by the rig)
 *   keyboard (desktop): W A S D / arrows walk
 * The component only writes the shared `inp` object (key walking, accumulated look deltas, taps); the scene reads it every frame and draws the destination marker. No glow, no emoji.
 */
export type FpInp = { moveX: number; moveY: number; lookYaw: number; lookPitch: number; /** a tap this frame (client px) or null */ tap: { x: number; y: number } | null; /** the last input was a touch / a pointer / a key (for the hint text) */ used: boolean };
export const newInp = (): FpInp => ({ moveX: 0, moveY: 0, lookYaw: 0, lookPitch: 0, tap: null, used: false });
const LOOK_K = 0.0046, LOOK_KY = 0.0036, TAP_PX = 10, TAP_MS = 280;

export function FpControls({ inp, disabled, reduced }: { inp: FpInp; disabled: boolean; reduced?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current; if (!el) return;
    type P = { id: number; kind: 'look'; x0: number; y0: number; x: number; y: number; t0: number; moved: boolean };
    const ptrs = new Map<number, P>();
    const keys = new Set<string>();
    const recompute = () => {
      let mx = 0, my = 0;
      if (keys.size) { const kx = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0), ky = (keys.has('arrowup') || keys.has('w') ? 1 : 0) - (keys.has('arrowdown') || keys.has('s') ? 1 : 0); if (kx || ky) { const l = Math.hypot(kx, ky); mx = kx / l; my = ky / l; } }
      inp.moveX = mx; inp.moveY = my;
    };
    const down = (e: PointerEvent) => {
      if (disabled) return;
      ptrs.set(e.pointerId, { id: e.pointerId, kind: 'look', x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), moved: false });
      el.setPointerCapture?.(e.pointerId);
      inp.used = true;
    };
    const move = (e: PointerEvent) => {
      const p = ptrs.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (Math.hypot(p.x - p.x0, p.y - p.y0) > TAP_PX) p.moved = true;
      if (p.moved) { inp.lookYaw += dx * LOOK_K; inp.lookPitch += dy * LOOK_KY; }
    };
    const up = (e: PointerEvent) => {
      const p = ptrs.get(e.pointerId); if (!p) return;
      ptrs.delete(e.pointerId);
      if (!p.moved && e.type === 'pointerup' && performance.now() - p.t0 < TAP_MS) inp.tap = { x: e.clientX, y: e.clientY };
    };
    const kd = (e: KeyboardEvent) => { if (disabled || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return; const k = e.key.toLowerCase(); if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) { keys.add(k); inp.used = true; recompute(); e.preventDefault(); } };
    const ku = (e: KeyboardEvent) => { keys.delete(e.key.toLowerCase()); recompute(); };
    const reset = () => { ptrs.clear(); keys.clear(); inp.moveX = inp.moveY = 0; };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', reset); document.addEventListener('visibilitychange', reset);
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', reset); document.removeEventListener('visibilitychange', reset); reset(); };
  }, [inp, disabled]);
  return (
    <div ref={root} data-fp-controls style={{ position: 'absolute', inset: 0, zIndex: 10, touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', pointerEvents: disabled ? 'none' : 'auto' }}>
    </div>
  );
}
