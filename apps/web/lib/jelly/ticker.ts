/**
 * One animation loop for every jelly on a page (so N jellies cost one requestAnimationFrame), paused while the tab is
 * hidden, with a small quality governor: if frames run long on a weak phone the bands get coarser, then the canvases
 * render at a lower pixel ratio. No timers left behind: the loop stops when the last jelly leaves.
 */
export type Tick = (t: number, dt: number, quality: number) => void;

const subs = new Set<Tick>();
let raf = 0;
let last = 0;
let t0 = 0;
let slow = 0;
/** 0 best .. 2 lightest */
let quality = 0;
let bound = false;

/** test hook: `window.__jellyManual = true` freezes the loop; `window.__jellyStep(dt)` then advances every jelly by dt s (a fixed clock, for recording frames on a slow machine) */
let manualT = 0;
if (typeof window !== 'undefined') {
  (window as unknown as { __jellyStep: (dt: number) => void }).__jellyStep = (dt: number) => {
    manualT += dt;
    for (const f of [...subs]) f(manualT, dt, 0);
  };
}
function frame(now: number) {
  raf = 0;
  if ((window as unknown as { __jellyManual?: boolean }).__jellyManual) { raf = requestAnimationFrame(frame); return; }
  if (!subs.size || document.hidden) return;
  const dt = Math.min(0.05, (now - last) / 1000);
  const ms = now - last;
  last = now;
  // governor: three seconds of long frames lowers quality one step; a long run of short ones raises it back
  if (ms > 24) slow = Math.min(180, slow + 1);
  else if (ms < 18) slow = Math.max(-600, slow - 1);
  if (slow >= 90 && quality < 2) { quality++; slow = 0; }
  else if (slow <= -600 && quality > 0) { quality--; slow = 0; }
  const t = (now - t0) / 1000;
  const c0 = performance.now();
  for (const f of [...subs]) f(t, dt, quality);
  // a rolling average of the time the jellies take per frame (ms), readable in the console / by the tests
  const w = window as unknown as { __jellyStat?: { ms: number; n: number; q: number } };
  const st = (w.__jellyStat ??= { ms: 0, n: 0, q: 0 });
  st.ms += (performance.now() - c0 - st.ms) * 0.05;
  st.n = subs.size;
  st.q = quality;
  raf = requestAnimationFrame(frame);
}
function kick() {
  if (!raf && subs.size && !document.hidden) {
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
}
export function subscribe(f: Tick): () => void {
  if (!bound) {
    bound = true;
    t0 = performance.now();
    document.addEventListener('visibilitychange', kick);
  }
  subs.add(f);
  kick();
  return () => {
    subs.delete(f);
    if (!subs.size && raf) { cancelAnimationFrame(raf); raf = 0; }
  };
}
export const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
