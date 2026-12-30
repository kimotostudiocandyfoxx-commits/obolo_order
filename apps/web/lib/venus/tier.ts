import { lightOf, type LightInputs } from '@/lib/perf/lightMode';
import { capsFor, type QualityTier } from '@/lib/perf/qualityTier';

/**
 * Venus's use of the SHARED quality tier (lib/perf/qualityTier.ts: the type, the pixel-ratio caps): which tier to start in, and the Venus knobs per tier (orbs, crowd, ground grid).
 *   ?tier=high|mid|low forces it; light mode (data saver, slow net, <= 2 GB, <= 3 cores, slow frame probe) is 'low'; a small device (<= 4 cores / <= 4 GB) is 'mid'; the rest 'high'.
 * Pure (inputs injected, tested); `venusTier()` reads the live browser once.
 */
export type VenusTierSettings = { maxDpr: number; orbs: number; crowd: number; /** ground grid cell size in world units (bigger = fewer triangles) */ groundStep: number };
const KNOBS: Record<QualityTier, Omit<VenusTierSettings, 'maxDpr'>> = { high: { orbs: 9, crowd: 12, groundStep: 2 }, mid: { orbs: 7, crowd: 8, groundStep: 2.5 }, low: { orbs: 5, crowd: 4, groundStep: 3.2 } };
export const venusSettings = (t: QualityTier): VenusTierSettings => ({ maxDpr: capsFor(t).dpr, ...KNOBS[t] });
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
export function venusTier(): QualityTier {
  if (typeof window === 'undefined') return 'high';
  if (cached) return cached;
  const n = navigator as NavLike;
  return (cached = tierOf({ search: window.location.search, saveData: n.connection?.saveData, effectiveType: n.connection?.effectiveType, deviceMemory: n.deviceMemory, cores: n.hardwareConcurrency, dpr: window.devicePixelRatio }));
}
export const venusTierSettings = (): VenusTierSettings => venusSettings(venusTier());
