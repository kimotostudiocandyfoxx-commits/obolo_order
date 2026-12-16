/**
 * Client 2026-12-16 (コロリンの動きをスライムのように): the slime of lib/kororin/slime.ts on the homes' own figure
 * boxes. One shared requestAnimationFrame for every kororin on the screen (no per-figure timers), each frame one CSS
 * transform per kororin (the compositor moves the picture: no repaint, no canvas). The transform carries the slime's
 * whole-body motion — the squat, the hop and its height, the stretch in the air, the squash and its wobbles on landing,
 * the lean that grows with height (a skew), the roll and the little sideways drift — with the volume kept (the width
 * answers the height). Paused while the page is hidden; nothing at all under reduced motion.
 */
import { useEffect, useRef, type RefObject } from 'react';
import { makeSlime, poke as pokeSlime, stepSlime, widthFor, type Slime, type SlimePose } from './slime';

/** the CSS transform of a slime pose on its box (origin: the box's bottom centre) */
export function slimeTransform(p: SlimePose): string {
  const sy = 1 + p.s;
  const sx = widthFor(sy);
  // CSS: y down, rotate clockwise — the slime's y is up and its roll counter-clockwise
  return `translate(${(p.x * 100).toFixed(2)}%,${(-p.y * 100).toFixed(2)}%) rotate(${(-p.r).toFixed(4)}rad) skewX(${(-Math.atan(p.l)).toFixed(4)}rad) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
}

type Entry = { el: HTMLElement; k: Slime };
const live = new Set<Entry>();
let raf = 0;
let last = 0;

function frame(now: number) {
  raf = 0;
  if (typeof document !== 'undefined' && document.hidden) return;
  const dt = last ? Math.min(0.05, Math.max(0, (now - last) / 1000)) : 1 / 60;
  last = now;
  for (const e of live) {
    stepSlime(e.k, dt);
    e.el.style.transform = slimeTransform(e.k);
  }
  if (live.size) raf = requestAnimationFrame(frame);
}

function wake() {
  if (!raf && live.size && !(typeof document !== 'undefined' && document.hidden)) {
    last = 0;
    raf = requestAnimationFrame(frame);
  }
}

let listening = false;
function listen() {
  if (listening || typeof document === 'undefined') return;
  listening = true;
  document.addEventListener('visibilitychange', wake);
}

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export interface SlimeHandle {
  /** a tap on it: a bouncy poke (`ux` −1 left … 1 right, `uy` 0 feet … 1 top) */
  poke: (ux?: number, uy?: number) => void;
}

/** the slime on an element (its transform is taken over); returns the handle and the detach */
export function attachSlime(el: HTMLElement, seed: number): SlimeHandle & { detach: () => void } {
  const e: Entry = { el, k: makeSlime(seed) };
  el.style.transformOrigin = '50% 100%';
  el.style.willChange = 'transform';
  live.add(e);
  listen();
  wake();
  return {
    poke: (ux = 0, uy = 0.6) => {
      pokeSlime(e.k, ux, uy);
      wake();
    },
    detach: () => {
      live.delete(e);
      el.style.transform = '';
      el.style.willChange = '';
    },
  };
}

/** how many slimes are moving now (tests and the lab) */
export const slimeCount = () => live.size;

/** React: the slime on `ref` while `on` (and the viewer allows motion); the handle pokes it */
export function useSlimeDom(ref: RefObject<HTMLElement | null>, seed: number, on: boolean): RefObject<SlimeHandle | null> {
  const handle = useRef<SlimeHandle | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!on || !el || reduced()) return;
    const h = attachSlime(el, seed);
    handle.current = h;
    return () => {
      h.detach();
      handle.current = null;
    };
  }, [ref, seed, on]);
  return handle;
}
