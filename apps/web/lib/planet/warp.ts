import { PLANETS, isPlanetId, type PlanetId } from './planets';

/**
 * Moving between planets (owner 2026-12-19; design/spec/planet-warp.md). Pure logic, tested in warp.test.ts; the UI is
 * components/planet/warp (PlanetWarp host, PlanetCarousel).
 *
 *   tap the planet in the plaza's sky -> the carousel of planet icons opens (centred on the planet you are on) -> slide to a planet
 *   -> confirm (tap the centred icon, or flick it up) -> warp: the Van Gogh wipe in the destination's colours covers the screen, the old
 *   plaza is disposed, the new planet's plaza is built and starts at its own start spot (your マイ＜惑星名＞), the wipe peels off.
 *
 * The Moon sits at one end as a special silver item (no hub yet: a calm note). Planets that are not open (`available` false in
 * lib/planet/planets.ts) are shown dimmed and cannot be chosen; whether / when they open is the owner's game design, not decided here.
 */
export type WarpDest = PlanetId | 'moon';
/** the carousel order: the Moon at the start, then the planets from the Sun outward (as in the sky above) */
export const WARP_ORDER: readonly WarpDest[] = ['moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];

/** what a destination is from where the user stands */
export type DestKind = 'here' | 'open' | 'locked' | 'moon';
export function destKind(id: WarpDest, here: PlanetId): DestKind {
  if (id === 'moon') return 'moon';
  if (id === here) return 'here';
  return PLANETS[id].available ? 'open' : 'locked';
}
export const openPlanets = (): PlanetId[] => WARP_ORDER.filter((d): d is PlanetId => d !== 'moon' && PLANETS[d].available);

/** ---- the carousel ---- */
export type Carousel = { index: number };
export const carouselAt = (here: PlanetId): Carousel => ({ index: Math.max(0, WARP_ORDER.indexOf(here)) });
export const clampIndex = (i: number): number => Math.max(0, Math.min(WARP_ORDER.length - 1, Math.round(i)));
/** arrows / wheel: one step, stopping at the ends (no wrap: the Moon is an end) */
export const stepCarousel = (c: Carousel, dir: number): Carousel => ({ index: clampIndex(c.index + Math.sign(dir)) });
/**
 * where a slide ends: the finger moved `dx` px (right = positive = toward the start of the list), the item pitch is `pitch` px and the
 * release velocity `vx` px/ms; a quick flick carries one or two items further. Snaps to a whole index.
 */
export function snapAfterDrag(start: number, dx: number, pitch: number, vx: number): number {
  const fling = Math.abs(vx) > 0.35 ? Math.sign(vx) * Math.min(2, Math.abs(vx) * 2.2) : 0;
  return clampIndex(start - (dx / Math.max(1, pitch)) - fling);
}
/** the live (fractional) index while dragging, with a soft rubber band past the ends */
export function dragIndex(start: number, dx: number, pitch: number): number {
  const raw = start - dx / Math.max(1, pitch), max = WARP_ORDER.length - 1;
  if (raw < 0) return raw * 0.3;
  if (raw > max) return max + (raw - max) * 0.3;
  return raw;
}
/** the planet worth preloading while it sits in the centre (an open planet that is not here), else null */
export function preloadFor(c: Carousel, here: PlanetId): PlanetId | null {
  const id = WARP_ORDER[clampIndex(c.index)];
  return id !== 'moon' && destKind(id, here) === 'open' ? id : null;
}
/** confirming the centred item (tap on it, flick up, Enter) */
export type Confirm = { kind: 'warp'; to: PlanetId } | { kind: 'moon' } | { kind: 'close' } | { kind: 'none' };
export function confirmCentre(c: Carousel, here: PlanetId): Confirm {
  const id = WARP_ORDER[clampIndex(c.index)];
  const k = destKind(id, here);
  if (k === 'open') return { kind: 'warp', to: id as PlanetId };
  if (k === 'moon') return { kind: 'moon' };
  if (k === 'here') return { kind: 'close' };
  return { kind: 'none' };
}
/** a tap on a side item: it slides to the centre (it is not chosen yet) */
export const tapItem = (c: Carousel, i: number): Carousel => ({ index: clampIndex(i) });

/** ---- the warp ---- */
export type WarpState =
  | { s: 'idle' }
  | { s: 'picking' }
  | { s: 'cover'; to: PlanetId; t0: number }
  | { s: 'swap'; to: PlanetId; t0: number; tSwap: number }
  | { s: 'reveal'; to: PlanetId; t0: number; tSwap: number; tReady: number };
export type WarpEvent =
  | { e: 'open' }
  | { e: 'close' }
  | { e: 'go'; to: PlanetId; here: PlanetId; t: number }
  | { e: 'covered'; t: number }
  | { e: 'ready'; t: number }
  | { e: 'done'; t: number };
/** one step of the warp; anything out of order is ignored (a double tap never warps twice, the sky cannot reopen the carousel mid-warp) */
export function warpNext(w: WarpState, ev: WarpEvent): WarpState {
  switch (ev.e) {
    case 'open':
      return w.s === 'idle' ? { s: 'picking' } : w;
    case 'close':
      return w.s === 'picking' ? { s: 'idle' } : w;
    case 'go':
      return w.s === 'picking' && ev.to !== ev.here && isPlanetId(ev.to) && PLANETS[ev.to].available ? { s: 'cover', to: ev.to, t0: ev.t } : w;
    case 'covered':
      return w.s === 'cover' ? { s: 'swap', to: w.to, t0: w.t0, tSwap: ev.t } : w;
    case 'ready':
      return w.s === 'swap' ? { s: 'reveal', to: w.to, t0: w.t0, tSwap: w.tSwap, tReady: ev.t } : w;
    case 'done':
      return w.s === 'reveal' || w.s === 'swap' ? { s: 'idle' } : w;
  }
}
export const warping = (w: WarpState): boolean => w.s === 'cover' || w.s === 'swap' || w.s === 'reveal';
/** the carousel is open or a warp runs: the plaza underneath holds still (no lift-off into the sky, no gate) */
let busy = false;
export const warpBusy = (): boolean => busy;
export const setWarpBusy = (v: boolean): void => void (busy = v);

/** the URL of a planet's plaza after a warp: /lab/planet/<id>, keeping the lab flags but never a start spot or a visit (?visit / ?plaza: you arrive home) */
export function warpUrl(to: PlanetId, search: string): string {
  const q = new URLSearchParams(search);
  for (const k of ['start', 'visit', 'plaza', 'tree', 'world']) q.delete(k);
  const s = q.toString();
  return `/lab/planet/${to}${s ? `?${s}` : ''}`;
}
