import { smoothPath, tagOutline } from '@/lib/bluena/shelfStyle';

/**
 * The hand-drawn frame of a small message plate (owner 12/21): the same recipe as the Bluena label tags (lib/bluena/shelfStyle.ts tagOutline + smoothPath):
 * a rounded rectangle whose edge wobbles a little, drawn as one brush stroke with a tiny gap where it starts / ends, plus a thin second dry-brush pass.
 * Pure and seeded (the same seed + size = the same frame), cached by size + seed. The wobble stays within `amp` px of the box (inside the text padding).
 */
export type BrushFrame = { fill: string; line: { d: string; width: number; dash: string }; dry: { d: string; width: number; dash: string; opacity: number }; amp: number };
const cache = new Map<string, BrushFrame>();
export function brushFrame(seed: number, w: number, h: number, o: { r?: number; amp?: number } = {}): BrushFrame {
  const W = Math.max(8, Math.round(w)), H = Math.max(8, Math.round(h));
  const r = o.r ?? Math.min(24, H / 2), amp = o.amp ?? 1.5;
  const key = `${seed}|${W}|${H}|${r}|${amp}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const d = smoothPath(tagOutline(seed, W, H, r, amp, 7));
  const d2 = smoothPath(tagOutline((seed ^ 0x5bd1e995) >>> 0, W, H, r, amp * 1.4, 9));
  const per = 2 * (W + H);
  const f: BrushFrame = {
    fill: d,
    line: { d, width: 3.2, dash: `${(per * 0.955).toFixed(0)} ${(per * 0.025).toFixed(0)} ${(per * 0.02).toFixed(0)} 999` },
    dry: { d: d2, width: 1.5, opacity: 0.55, dash: `${(per * 0.55).toFixed(0)} ${(per * 0.03).toFixed(0)} ${(per * 0.3).toFixed(0)} ${(per * 0.04).toFixed(0)}` },
    amp,
  };
  if (cache.size > 400) cache.clear();
  cache.set(key, f);
  return f;
}
export const brushCacheSize = () => cache.size;
