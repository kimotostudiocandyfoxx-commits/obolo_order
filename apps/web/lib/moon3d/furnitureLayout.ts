import { ROT_STEPS, SPOTS } from './itemPlacement';
import { FURNITURE, furnitureOfPlanet, spotOf, type FurnitureDef, type FurnitureTheme } from './furniture';

/**
 * The member's FURNITURE LAYOUT: the decoration placement and the furniture are ONE system (owner 2026-12-29). What the member can do with a piece, exactly like a decoration:
 *   rotate it in steps of 45 degrees (the same 8 steps as itemPlacement.ts ROT_STEPS), persisted;
 *   swap its design for another design linked to the SAME planet (same function: it still opens the picker and launches to that planet).
 * The rule: a piece is linked to one planet and can only stand on THAT planet's spot (Mercury's only on the Mercury spot ...). `canPlace` answers it for any (piece, spot) pair; the UI never offers
 * another spot and says "ここは ちがう ほしの ばしょ" if one is tried. Default pieces cannot be moved in v1 (only turned and swapped). Pure + a tiny key-value store (tested).
 */
export type FurnEntry = { /** index into the piece's `variants` */ variant: number; /** turns of 45 degrees, 0..7 (added to the spot's yaw) */ rot: number };
export type FurnLayout = { v: 1; items: Record<string, FurnEntry> };
export const defaultLayout = (): FurnLayout => ({ v: 1, items: Object.fromEntries(FURNITURE.map((f) => [f.planet, { variant: 0, rot: 0 }])) });

export const entryOf = (l: FurnLayout, f: FurnitureDef): FurnEntry => l.items[f.planet] ?? { variant: 0, rot: 0 };
export const themeOf = (l: FurnLayout, f: FurnitureDef): FurnitureTheme => f.variants[Math.min(f.variants.length - 1, Math.max(0, entryOf(l, f).variant))] ?? f.theme;
/** the yaw of a piece (radians about +y): the spot's own facing plus the member's turns */
export const yawOf = (l: FurnLayout, f: FurnitureDef): number => spotOf(f).yaw + (entryOf(l, f).rot * 2 * Math.PI) / ROT_STEPS;

export type PlaceCheck = { ok: true } | { ok: false; reason: 'no-spot' | 'no-piece' | 'wrong-planet' };
/** can a piece linked to `planet` stand on `spotId`? Only on its own planet's spot */
export function canPlace(planet: string, spotId: string): PlaceCheck {
  if (!SPOTS.some((s) => s.id === spotId)) return { ok: false, reason: 'no-spot' };
  const f = furnitureOfPlanet(planet);
  if (!f) return { ok: false, reason: 'no-piece' };
  return f.spot === spotId ? { ok: true } : { ok: false, reason: 'wrong-planet' };
}
const mod = (n: number) => ((Math.round(n) % ROT_STEPS) + ROT_STEPS) % ROT_STEPS;
const put = (l: FurnLayout, f: FurnitureDef, e: FurnEntry): FurnLayout => ({ ...l, items: { ...l.items, [f.planet]: e } });
/** turn a piece by `steps` x 45 degrees (+1 = clockwise seen from above, -1 = back) */
export function rotate(l: FurnLayout, planet: string, steps = 1): FurnLayout {
  const f = furnitureOfPlanet(planet);
  if (!f) return l;
  const e = entryOf(l, f);
  return put(l, f, { ...e, rot: mod(e.rot + steps) });
}
export const setRot = (l: FurnLayout, planet: string, rot: number): FurnLayout => { const f = furnitureOfPlanet(planet); return f ? put(l, f, { ...entryOf(l, f), rot: mod(rot) }) : l; };
/** swap a piece's design for another of the same planet; a design that does not exist for that planet is refused (the layout is returned unchanged) */
export function swapVariant(l: FurnLayout, planet: string, variant: number): FurnLayout {
  const f = furnitureOfPlanet(planet);
  if (!f || !Number.isInteger(variant) || variant < 0 || variant >= f.variants.length) return l;
  return put(l, f, { ...entryOf(l, f), variant });
}
/** move a piece to another spot: ONLY its own planet's spot is accepted (returns the check; the layout never changes: v1 pieces stay on their spots) */
export const tryMove = (l: FurnLayout, planet: string, spotId: string): { layout: FurnLayout; check: PlaceCheck } => ({ layout: l, check: canPlace(planet, spotId) });

/** a stored layout -> a valid one (unknown planets dropped, bad numbers fixed); anything unreadable = the default */
export function parseLayout(raw: unknown): FurnLayout {
  const out = defaultLayout();
  const items = (raw as { items?: Record<string, { variant?: unknown; rot?: unknown }> } | null)?.items;
  if (!items || typeof items !== 'object') return out;
  for (const f of FURNITURE) {
    const e = items[f.planet];
    if (!e) continue;
    const v = Number(e.variant), r = Number(e.rot);
    out.items[f.planet] = { variant: Number.isInteger(v) && v >= 0 && v < f.variants.length ? v : 0, rot: Number.isFinite(r) ? mod(r) : 0 };
  }
  return out;
}
export type KV = { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void };
export const LAYOUT_KEY = 'moon3d.furn.layout.v1';
export function loadLayout(kv: KV | null, key = LAYOUT_KEY): FurnLayout {
  try { const s = kv?.getItem(key); return s ? parseLayout(JSON.parse(s)) : defaultLayout(); } catch { return defaultLayout(); }
}
/** fired on `window` after every save: the planet scenes of the same page (a client-side navigation keeps the module state) redraw their furniture at once; other tabs get the browser's `storage` event */
export const FURN_LAYOUT_EVENT = 'furnLayoutChanged';
export function saveLayout(kv: KV | null, l: FurnLayout, key = LAYOUT_KEY): void {
  try { kv?.setItem(key, JSON.stringify(l)); } catch { /* private mode: the layout lives for the page */ }
  try { if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(FURN_LAYOUT_EVENT)); } catch { /* no window */ }
}
export const browserKv = (): KV | null => { try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; } };
