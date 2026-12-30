/**
 * THE SHARED QUALITY TIER (design/spec/moon-core/PERF-LOD-POLICY.md): one pure state machine + one caps table, so every scene (meadow, Saturn, interior, explore) reads the same
 * 'high | mid | low' and nothing decides its own numbers. No DOM, no three.js: the scene feeds it the frame times and applies what it returns.
 *  - startTier(probeMs): the first guess from a short frame-time probe at start (median frame ms of the first ~60 frames).
 *  - createTierController(): auto downgrade after ~2 s under 45 fps, upgrade after ~6 s over 57 fps, one step at a time, then a hold (hysteresis: a downgrade is never undone for 6 s).
 *  - capsFor(tier): the count caps (live friends, baked cards, simultaneous voices / effects) and the pixel-ratio cap per tier.
 * The meadow's own inline watcher (components/meadow/MeadowCanvas.tsx, tier 0 | 1 | 2 = high | mid | low) uses these same thresholds; `tierIndex` / `tierOfIndex` convert.
 */
export type QualityTier = 'high' | 'mid' | 'low';
export const TIERS: readonly QualityTier[] = ['high', 'mid', 'low'];
export const tierIndex = (t: QualityTier): 0 | 1 | 2 => (t === 'high' ? 0 : t === 'mid' ? 1 : 2);
export const tierOfIndex = (i: number): QualityTier => TIERS[Math.max(0, Math.min(2, Math.round(i)))];
export const TIER_RULES = { downFps: 45, downAfterS: 2, upFps: 57, upAfterS: 6, probeHighMs: 19, probeMidMs: 28 } as const;

/** the first tier from the median frame time (ms) of the opening frames: <= 19 ms (53+ fps) high, <= 28 ms (36+ fps) mid, else low; NaN / no data = mid (the safe middle) */
export function startTier(medianMs: number): QualityTier {
  if (!Number.isFinite(medianMs) || medianMs <= 0) return 'mid';
  return medianMs <= TIER_RULES.probeHighMs ? 'high' : medianMs <= TIER_RULES.probeMidMs ? 'mid' : 'low';
}

export type Caps = {
  /** live (full 3D) friends at most; the hero is always live and never counted */
  live: number;
  /** baked cards drawn at most (one instanced draw, so this is mostly fill rate / overdraw, not draws) */
  cards: number;
  /** simultaneous voices / sound-ball players and brush effects at most */
  effects: number;
  /** the pixel-ratio ceiling for the scene */
  dpr: number;
};
const CAPS: Record<QualityTier, Caps> = {
  /* high = 2 live, not 3: measured 3 live animal riders = 48 draws / 87k tris, over the plaza limit (45 / 80k); 3 needs a cheaper friend animal (LOD), then raise this to 3 */ high: { live: 2, cards: 24, effects: 4, dpr: 2 },
  mid: { live: 1, cards: 16, effects: 3, dpr: 1.5 },
  low: { live: 0, cards: 10, effects: 1, dpr: 1 },
};
export const capsFor = (t: QualityTier): Caps => CAPS[t];

export type TierController = { tier: () => QualityTier; push: (dtS: number) => QualityTier | null; force: (t: QualityTier) => void };
/** feed every frame's dt (s); returns the NEW tier when it changed, else null. Windows are measured over ~0.5 s samples (the same cadence as the meadow's watcher). */
export function createTierController(start: QualityTier = 'mid', rules = TIER_RULES): TierController {
  let tier = start, acc = 0, n = 0, slowS = 0, fastS = 0;
  return {
    tier: () => tier,
    force: (t) => { tier = t; slowS = fastS = acc = n = 0; },
    push(dt) {
      acc += dt; n++;
      if (acc < 0.5) return null;
      const fps = n / acc; acc = 0; n = 0;
      slowS = fps < rules.downFps ? slowS + 0.5 : 0;
      fastS = fps > rules.upFps ? fastS + 0.5 : 0;
      if (slowS >= rules.downAfterS && tier !== 'low') { tier = tier === 'high' ? 'mid' : 'low'; slowS = fastS = 0; return tier; }
      if (fastS >= rules.upAfterS && tier !== 'high') { tier = tier === 'low' ? 'mid' : 'high'; slowS = fastS = 0; return tier; }
      return null;
    },
  };
}
