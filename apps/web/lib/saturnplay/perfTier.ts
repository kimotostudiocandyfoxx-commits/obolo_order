// The Saturn FPS probe + quality tier switch (visual plan 0g, quick win 13): the real phone is unknown, so the scene watches its own frame times and steps DOWN a tier when it is slow (never up on its own: no flip-flopping).
// Pure (no three.js): push frame times, get a verdict. The caller lowers the texture tier and the pixel ratio, remembers the choice and tells the app (a DOM event; the GL failure contract has no tier event of its own).
export type Tier = 'low' | 'mid' | 'high';
export const TIERS: Tier[] = ['low', 'mid', 'high'];
export const lowerTier = (t: Tier): Tier | null => (t === 'high' ? 'mid' : t === 'mid' ? 'low' : null);
export const PERF = { warmFrames: 90, windowFrames: 120, slowMs: 27, cooldownFrames: 240 } as const;
export type Probe = { n: number; buf: number[]; cool: number };
export const createProbe = (): Probe => ({ n: 0, buf: [], cool: 0 });
/** the median of the last window; 'down' when it is slower than ~37 fps. Frames over 250 ms (a tab switch, a GC) are ignored. After a verdict the probe waits a cooldown (the new tier needs to settle). */
export function pushFrame(p: Probe, dtSec: number): 'down' | null {
  p.n++; if (p.n <= PERF.warmFrames) return null; if (p.cool > 0) { p.cool--; return null; } if (dtSec > 0.25 || dtSec <= 0) return null;
  p.buf.push(dtSec * 1000); if (p.buf.length < PERF.windowFrames) return null;
  const s = [...p.buf].sort((a, b) => a - b), med = s[s.length >> 1]; p.buf = [];
  if (med > PERF.slowMs) { p.cool = PERF.cooldownFrames; return 'down'; } return null;
}
/** the pixel ratio cap per tier (the renderer's setPixelRatio) */
export const DPR_CAP: Record<Tier, number> = { high: 2, mid: 1.75, low: 1.25 };
