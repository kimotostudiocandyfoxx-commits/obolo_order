import type { HomePlanet } from '@obolo/shared';
import { saturnHomeBox } from './saturn';
import SETS from '../../public/planets/home-set/sets.json';

/**
 * Client 2026-12-08 (ホームの設計 — 「ホーム自体を変えた方がいいと判断した場所はホームも変えて良い。いいものができる、狙ったもの
 * ができるまで作り直してよい。」): a planet home repainted as a stage set — the seat (front left), the vehicle (back left)
 * and your own place (back right) painted INTO the picture, in its light and perspective, the residents' middle left open.
 * One picture upright (9:16) and one wide (16:9).
 *
 * The background shown is the same painting with the three taken out (the "clean plate", scripts/home-set/export.py);
 * each of the three is its own cut-out of the painting, put back exactly where it was painted — so it looks painted in,
 * yet it can breathe, be pressed, and the vehicle can leave (the ground it stood on is there behind it).
 *
 * public/planets/home-set/sets.json: per planet, per layout ('p' upright, 'w' wide): the picture's aspect and each thing's
 * box on the picture (fractions [l, t, r, b]).
 */
export type SetLayout = 'p' | 'w';
export type SetKind = 'seat' | 'ride' | 'mine';
type Frac = readonly [l: number, t: number, r: number, b: number];
interface SetArt {
  aw: number;
  ah: number;
  obj: Record<SetKind, Frac>;
  /** drawn a little smaller than painted where the residents need the room (the seat about its bottom-left corner, the far
   * two about their feet — the clean plate has the ground under them, so it still stands on its spot) */
  sc?: Partial<Record<SetKind, number>>;
}
const ALL = SETS as unknown as Partial<Record<HomePlanet, Partial<Record<SetLayout, SetArt>>>>;

/** which picture a W×H screen shows (null: this planet keeps its old home picture) */
export function setLayout(planet: HomePlanet, W: number, H: number): SetLayout | null {
  const own = ALL[planet];
  if (!own) return null;
  const want: SetLayout = W > H ? 'w' : 'p';
  return own[want] ? want : null;
}
export const hasSet = (planet: HomePlanet, W: number, H: number) => setLayout(planet, W, H) !== null;

const dir = '/planets/home-set';
/** the clean plate (the home without the three) */
export const setBackground = (planet: HomePlanet, lay: SetLayout) => `${dir}/${planet}-${lay}.webp`;
/** one of the three, cut out of the painting */
export const setObjectArt = (planet: HomePlanet, lay: SetLayout, kind: SetKind) => `${dir}/${planet}-${lay}-${kind}.webp`;

/**
 * the picture's box on a W×H screen (px): it covers the screen, centred (the template's .stage) — Saturn upright keeps
 * its own box (the record a little bigger on a tall phone, saturn.ts homeZoom), which its kororins' floor is measured on
 */
export function setStageBox(planet: HomePlanet, lay: SetLayout, W: number, H: number): { w: number; h: number; x0: number; y0: number } {
  const a = ALL[planet]![lay]!;
  if (planet === 'saturn' && lay === 'p') return saturnHomeBox(W, H);
  const k = Math.max(W / a.aw, H / a.ah);
  const w = a.aw * k;
  const h = a.ah * k;
  return { w, h, x0: (W - w) / 2, y0: (H - h) / 2 };
}

/** one thing's box on the screen (px) */
export function setObjectBox(planet: HomePlanet, lay: SetLayout, kind: SetKind, W: number, H: number) {
  const art = ALL[planet]![lay]!;
  const [fl, ft, fr, fb] = art.obj[kind];
  const sc = art.sc?.[kind] ?? 1;
  const b = setStageBox(planet, lay, W, H);
  const w0 = (fr - fl) * b.w * sc;
  const h0 = (fb - ft) * b.h * sc;
  const bt = b.y0 + fb * b.h;
  const l = kind === 'seat' ? b.x0 + fl * b.w : b.x0 + ((fl + fr) / 2) * b.w - w0 / 2;
  const r = l + w0;
  const t = bt - h0;
  return { l, r, t, b: bt, w: r - l, h: bt - t, cx: (l + r) / 2, feet: bt };
}
