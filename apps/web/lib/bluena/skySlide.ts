/**
 * The seated space's sky planet slide (prototype, `?sky=1`): pure state for the horizontal swipe in the sky area.
 * `pos` is the continuous planet index on screen (1 = one full screen width of slide). The state never knows about three.js or the DOM.
 * Locked planets (released = false) can be dragged toward (a rubber band) but never chosen: the state settles back and reports `locked`.
 */
export type SkyState = { index: number; target: number; pos: number; vel: number; drag: { startPos: number; x0: number; samples: { x: number; t: number }[] } | null };
export const SKY = {
  /** the BOTTOM part of the screen (fraction of the height) where a horizontal swipe changes the planet (the planet sits there; the thumbnail rows are above) */
  zone: 0.30,
  /** a press this close to a side edge (fraction of the width, at least 44 px) with no movement is a tap on the neighbour peeking in there */
  edgeTap: 0.14,
  /** a drag beyond this fraction of the screen width commits to the neighbour */
  commit: 0.2,
  /** a flick faster than this (screens / s) commits even when short */
  flick: 0.55,
  /** how much of a drag shows past the first / last selectable planet or toward a locked one */
  rubber: 0.28,
  /** spring (1 / s): critically damped, about 0.5 s to settle */
  stiff: 11,
  /** the layers' slide against the planet: stars slower, ground fixed */
  parallax: { stars: 0.22, nebula: 0.1, planet: 1, ground: 0 },
} as const;

export const skyInit = (index: number): SkyState => ({ index, target: index, pos: index, vel: 0, drag: null });
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** the nearest selectable index in a direction from `i` (the neighbour a swipe wants), or -1 */
export const neighbour = (i: number, dir: 1 | -1, n: number): number => { const j = i + dir; return j >= 0 && j < n ? j : -1; };

export function skyDown(s: SkyState, x: number, t: number): SkyState {
  return { ...s, vel: 0, drag: { startPos: s.pos, x0: x, samples: [{ x, t }] } };
}

/** where the pos is for a finger at x (px); `lo` / `hi` = the first / last selectable index; beyond them (and toward locked slots) only a rubber band shows */
export function skyDragPos(startPos: number, x0: number, x: number, w: number, lo: number, hi: number): number {
  const raw = startPos - (x - x0) / Math.max(1, w);
  if (raw < lo) return lo - (lo - raw) * SKY.rubber;
  if (raw > hi) return hi + (raw - hi) * SKY.rubber;
  return raw;
}

export function skyMove(s: SkyState, x: number, t: number, w: number, lo: number, hi: number): SkyState {
  if (!s.drag) return s;
  const samples = [...s.drag.samples, { x, t }].filter((p) => t - p.t <= 120);
  return { ...s, pos: skyDragPos(s.drag.startPos, s.drag.x0, x, w, lo, hi), drag: { ...s.drag, samples } };
}

/** the release: which planet to settle on. `released[i]` says which slots can be chosen; `locked` = the swipe wanted a locked slot (settle back, say 'まだ いけないよ') */
export function skyUp(s: SkyState, w: number, released: readonly boolean[]): { state: SkyState; picked: number | null; locked: boolean } {
  if (!s.drag) return { state: s, picked: null, locked: false };
  const sm = s.drag.samples, a = sm[0], b = sm[sm.length - 1];
  const v = sm.length > 1 && b.t > a.t ? -(((b.x - a.x) / Math.max(1, w)) / ((b.t - a.t) / 1000)) : 0; // screens / s toward the NEXT planet
  const d = s.drag.startPos - (b.x - s.drag.x0) / Math.max(1, w) - s.index; // how far the finger has pulled from the settled planet (in screens, before any rubber band)
  let dir: 0 | 1 | -1 = 0;
  if (d > SKY.commit || (v > SKY.flick && d > 0.02)) dir = 1; else if (d < -SKY.commit || (v < -SKY.flick && d < -0.02)) dir = -1;
  let target = s.index, locked = false;
  if (dir) {
    const j = neighbour(s.index, dir, released.length);
    if (j >= 0 && released[j]) target = j; else if (j >= 0) locked = true;
  }
  return { state: { ...s, target, index: target, drag: null, vel: 0 }, picked: target !== s.index ? target : null, locked };
}

/** a tap on the planet strip: the index to go to (null when locked / unchanged) */
export function skyGo(s: SkyState, i: number, released: readonly boolean[]): SkyState {
  if (i < 0 || i >= released.length || !released[i]) return s;
  return { ...s, target: i, index: i, drag: null };
}

/** one animation step: a critically damped spring to `target`; reduced motion jumps. When settled `index` = target */
export function skyStep(s: SkyState, dt: number, reduced: boolean): SkyState {
  if (s.drag) return s;
  if (reduced) return s.pos === s.target && s.index === s.target ? s : { ...s, pos: s.target, index: s.target, vel: 0 };
  const w = SKY.stiff, x = s.pos - s.target, h = Math.min(0.05, Math.max(0, dt));
  // semi-implicit critically damped spring
  const a = -w * w * x - 2 * w * s.vel, vel = s.vel + a * h, pos = s.pos + vel * h;
  const done = Math.abs(pos - s.target) < 0.0015 && Math.abs(vel) < 0.01;
  return done ? { ...s, pos: s.target, vel: 0, index: s.target } : { ...s, pos, vel };
}

/** the planets to draw for a pos: every slot within 1.3 screens' worth of slide (the neighbours peek in at the edges; locked ones are drawn as dark silhouettes), each with its offset */
export function skyVisible(pos: number, n: number): { i: number; off: number }[] {
  const out: { i: number; off: number }[] = [];
  for (let i = Math.max(0, Math.floor(pos - 1.3)); i <= Math.min(n - 1, Math.ceil(pos + 1.3)); i++) if (Math.abs(i - pos) < 1.3) out.push({ i, off: i - pos });
  return out;
}

/** a still tap near a side edge of the sky area: -1 = the previous planet, 1 = the next one, 0 = elsewhere (tapping the planet itself does nothing) */
export const skyTapSide = (x: number, w: number): -1 | 0 | 1 => { const e = Math.max(44, w * SKY.edgeTap); return x < e ? -1 : x > w - e ? 1 : 0; };

/** is the press in the sky area (the bottom band: a swipe here changes the planet; the thumbnail rows own the rest) */
export const inSkyZone = (y: number, h: number): boolean => y >= h * (1 - SKY.zone) && y <= h;

/**
 * The seated sky is the DEFAULT seated look (owner 2026-12-21). `?sky=0` (or `?domeplanets=0`, handled by the page) brings the old planet strip view back; `?skypos=top` puts the planet at the top
 * instead of the bottom (kept for comparison); `?ground=1` adds the Moon ground at the bottom.
 */
export function skyFlags(search: string): { sky: boolean; ground: boolean; pos: 'top' | 'bottom' } {
  const p = new URLSearchParams(search);
  return { sky: p.get('sky') !== '0', ground: p.get('ground') === '1', pos: p.get('skypos') === 'top' ? 'top' : 'bottom' };
}
