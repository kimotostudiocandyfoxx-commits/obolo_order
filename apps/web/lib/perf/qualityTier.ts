import { lightOf, type LightInputs } from './lightMode';

/**
 * ONE quality tier for every 3D scene (Venus first; Saturn and the meadow read it later instead of their own dpr / count guesses).
 *   ?tier=high|mid|low forces it; light mode (lib/perf/lightMode.ts: data saver, slow net, <= 2 GB, <= 3 cores, slow frame probe) is 'low';
 *   a small / low-density screen with few cores is 'mid'; everything else 'high'.
 * `TIER_SETTINGS[tier]` are the knobs a scene may turn: the pixel ratio cap, how many floating orbs / crowd figures are drawn, the ground grid step.
 * Pure (inputs injected, tested); `qualityTier()` reads the live browser once.
 */
export type QualityTier = 'high' | 'mid' | 'low';
export type TierSettings = { maxDpr: number; orbs: number; crowd: number; /** ground grid cell size in world units (bigger = fewer triangles) */ groundStep: number };
export const TIER_SETTINGS: Record<QualityTier, TierSettings> = {
  high: { maxDpr: 2, orbs: 9, crowd: 12, groundStep: 2 },
  mid: { maxDpr: 1.5, orbs: 7, crowd: 8, groundStep: 2.5 },
  low: { maxDpr: 1, orbs: 5, crowd: 4, groundStep: 3.2 },
};
export type TierInputs = LightInputs & { dpr?: number };
export function tierOf(i: TierInputs): QualityTier {
  const q = new URLSearchParams(i.search ?? '').get('tier');
  if (q === 'high' || q === 'mid' || q === 'low') return q;
  if (lightOf(i)) return 'low';
  if ((i.cores != null && i.cores > 0 && i.cores <= 4) || (i.deviceMemory != null && i.deviceMemory > 0 && i.deviceMemory <= 4)) return 'mid';
  return 'high';
}
type NavLike = Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };
let cached: QualityTier | null = null;
export function qualityTier(): QualityTier {
  if (typeof window === 'undefined') return 'high';
  if (cached) return cached;
  const n = navigator as NavLike;
  return (cached = tierOf({ search: window.location.search, saveData: n.connection?.saveData, effectiveType: n.connection?.effectiveType, deviceMemory: n.deviceMemory, cores: n.hardwareConcurrency, dpr: window.devicePixelRatio }));
}
export const tierSettings = (): TierSettings => TIER_SETTINGS[qualityTier()];
/** test hook */
export const resetQualityTier = () => void (cached = null);
