'use client';

import { useEffect, useRef } from 'react';

/**
 * INPUT PARITY (owner 2026-12-19): the gesture-first UI also works with a mouse / trackpad, a keyboard and a TV remote / gamepad (which sends arrow keys + Enter).
 * The mapping (documented in design/spec/screens.md):
 *   drag / swipe (touch or mouse)  = the pointer events the components already use (a mouse drag IS a swipe)
 *   Arrow keys (and WASD where you steer)  = swipe left / right / up / down, or steer the hero
 *   Enter / Space                  = tap (open, keep, confirm)
 *   Escape / Backspace             = back / close / dismiss
 *   wheel / two-finger scroll      = vertical (and shift / horizontal) swipes, rate-limited
 *   Tab / [ ]                      = next / previous target (the focus ring)
 *   hover                          = a cosmetic affordance only (nothing depends on it)
 * Components pass a `KeyHandlers` object to `useKeyNav`; a handler that is not given means the key is left alone.
 */
export type Dir = 'left' | 'right' | 'up' | 'down';
export type KeyHandlers = Partial<{
  onDir: (d: Dir, e: KeyboardEvent | WheelEvent) => void;
  onEnter: (e: KeyboardEvent) => void;
  onEsc: (e: KeyboardEvent) => void;
  onNext: (e: KeyboardEvent) => void; // Tab
  onPrev: (e: KeyboardEvent) => void; // Shift+Tab
  /** vertical wheel / scroll: dir 'up' | 'down' ('left' | 'right' for horizontal) */
  onWheel: (d: Dir, e: WheelEvent) => void;
}>;

/** key -> direction (arrows only; WASD is for steering, see useKeySteer) */
export const dirOfKey = (key: string): Dir | null => (key === 'ArrowLeft' ? 'left' : key === 'ArrowRight' ? 'right' : key === 'ArrowUp' ? 'up' : key === 'ArrowDown' ? 'down' : null);
export const isEnterKey = (key: string) => key === 'Enter' || key === ' ' || key === 'Spacebar';
export const isEscKey = (key: string) => key === 'Escape' || key === 'Backspace' || key === 'GoBack' || key === 'BrowserBack';
/** wheel delta -> direction (the dominant axis; shift turns a vertical wheel into a horizontal one) */
export function dirOfWheel(dx: number, dy: number, shift = false): Dir | null {
  const x = shift && !dx ? dy : dx, y = shift ? 0 : dy;
  if (Math.abs(x) > Math.abs(y)) return Math.abs(x) < 4 ? null : x > 0 ? 'right' : 'left';
  return Math.abs(y) < 4 ? null : y > 0 ? 'down' : 'up';
}
const typing = (t: EventTarget | null) => { const el = t as HTMLElement | null; return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable); };

/** window-level keyboard + wheel navigation for a scene or a card while `enabled` */
export function useKeyNav(h: KeyHandlers, enabled = true) {
  const ref = useRef(h);
  ref.current = h;
  useEffect(() => {
    if (!enabled) return;
    let lastWheel = 0;
    const kd = (e: KeyboardEvent) => {
      if (typing(e.target) || e.altKey || e.ctrlKey || e.metaKey) return;
      const c = ref.current;
      const d = dirOfKey(e.key);
      if (d && c.onDir) return (e.preventDefault(), c.onDir(d, e));
      if (isEnterKey(e.key) && c.onEnter) return (e.preventDefault(), c.onEnter(e));
      if (isEscKey(e.key) && c.onEsc) return (e.preventDefault(), c.onEsc(e));
      if (e.key === 'Tab' && (e.shiftKey ? c.onPrev : c.onNext)) return (e.preventDefault(), (e.shiftKey ? c.onPrev : c.onNext)!(e));
      if (e.key === ']' && c.onNext) return c.onNext(e);
      if (e.key === '[' && c.onPrev) return c.onPrev(e);
    };
    const wh = (e: WheelEvent) => {
      const c = ref.current;
      const fn = c.onWheel ?? c.onDir;
      if (!fn) return;
      const d = dirOfWheel(e.deltaX, e.deltaY, e.shiftKey);
      const now = performance.now();
      if (!d || now - lastWheel < 380) return;
      lastWheel = now;
      e.preventDefault();
      fn(d, e);
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('wheel', wh, { passive: false });
    return () => { window.removeEventListener('keydown', kd); window.removeEventListener('wheel', wh); };
  }, [enabled]);
}

/** keyboard steering for the flying scenes (meadow, sky, island): arrows / WASD hold the same input a finger hold gives (hold + the screen direction) */
export type SteerInput = { hold: boolean; dx: number; dz: number; amt: number };
export function useKeySteer(inp: React.MutableRefObject<SteerInput>, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const down = new Set<string>();
    const apply = () => {
      const dx = (down.has('r') ? 1 : 0) - (down.has('l') ? 1 : 0), dz = (down.has('d') ? 1 : 0) - (down.has('u') ? 1 : 0);
      if (!dx && !dz) { if (kb) (inp.current.hold = false), (kb = false); return; }
      const l = Math.hypot(dx, dz);
      kb = true;
      inp.current.hold = true;
      inp.current.dx = dx / l;
      inp.current.dz = dz / l;
      inp.current.amt = 1;
    };
    let kb = false;
    const map = (k: string) => ({ ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowUp: 'u', w: 'u', W: 'u', ArrowDown: 'd', s: 'd', S: 'd' } as Record<string, string>)[k];
    const kd = (e: KeyboardEvent) => { const m = map(e.key); if (!m || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return; if (document.querySelector('[data-testid=meadow-tapcard], [data-testid=sky-card]')) return; /* a card is open: it has the arrows */ e.preventDefault(); down.add(m); apply(); };
    const ku = (e: KeyboardEvent) => { const m = map(e.key); if (!m) return; down.delete(m); apply(); };
    const blur = () => { down.clear(); apply(); };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur); };
  }, [enabled, inp]);
}
