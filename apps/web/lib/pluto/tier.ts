import { lightOf, type LightInputs } from '@/lib/perf/lightMode';
import { capsFor, type QualityTier } from '@/lib/perf/qualityTier';

/**
 * Pluto's use of the SHARED quality tier (lib/perf/qualityTier.ts): which tier to start in and the Pluto knobs per tier (snowflakes, pines, ground grid).
 *   ?tier=high|mid|low forces it; light mode (data saver, slow net, <= 2 GB, <= 3 cores) is 'low'; a small device (<= 4 cores / <= 4 GB) is 'mid'; the rest 'high'. Pure (inputs injected, tested).
 */
export type PlutoTierSettings = { maxDpr: number; flakes: number; pines: number; /** floating friend / oshi books drawn at most */ books: number; /** snow mounds and lamp posts scattered over the sphere */ mounds: number; lamps: number; /** ground grid cell size in world units (bigger = fewer triangles) */ groundStep: number };
const KNOBS: Record<QualityTier, Omit<PlutoTierSettings, 'maxDpr'>> = { high: { flakes: 900, pines: 90, books: 14, mounds: 55, lamps: 36, groundStep: 3 }, mid: { flakes: 600, pines: 70, books: 10, mounds: 40, lamps: 28, groundStep: 3.6 }, low: { flakes: 300, pines: 40, books: 6, mounds: 24, lamps: 14, groundStep: 4.4 } };
export const plutoSettings = (t: QualityTier): PlutoTierSettings => ({ maxDpr: capsFor(t).dpr, ...KNOBS[t] });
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
export function plutoTier(): QualityTier {
  if (typeof window === 'undefined') return 'high';
  if (cached) return cached;
  const n = navigator as NavLike;
  return (cached = tierOf({ search: window.location.search, saveData: n.connection?.saveData, effectiveType: n.connection?.effectiveType, deviceMemory: n.deviceMemory, cores: n.hardwareConcurrency, dpr: window.devicePixelRatio }));
}
export const plutoTierSettings = (): PlutoTierSettings => plutoSettings(plutoTier());
