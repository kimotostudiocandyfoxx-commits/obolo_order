import { lightOf, type LightInputs } from '@/lib/perf/lightMode';
import { capsFor, type QualityTier } from '@/lib/perf/qualityTier';

/**
 * Neptune's use of the SHARED quality tier (lib/perf/qualityTier.ts): which tier to start in and the Neptune knobs per tier (bubbles, sea-snow, kelp, floating game capsules, ground grid).
 *   ?tier=high|mid|low forces it; light mode is 'low'; a small device (<= 4 cores / <= 4 GB) is 'mid'; the rest 'high'. Pure (inputs injected, tested).
 */
export type NeptuneTierSettings = { maxDpr: number; bubbles: number; snow: number; kelp: number; coral: number; /** painted dressing cards (one instanced draw) */ cards: number; /** floating friend / oshi game capsules drawn at most */ capsules: number; groundStep: number };
const KNOBS: Record<QualityTier, Omit<NeptuneTierSettings, 'maxDpr'>> = { high: { bubbles: 260, snow: 500, kelp: 110, coral: 70, cards: 620, capsules: 14, groundStep: 3.4 }, mid: { bubbles: 160, snow: 300, kelp: 70, coral: 44, cards: 400, capsules: 10, groundStep: 4.2 }, low: { bubbles: 80, snow: 140, kelp: 36, coral: 24, cards: 200, capsules: 6, groundStep: 5 } };
export const neptuneSettings = (t: QualityTier): NeptuneTierSettings => ({ maxDpr: capsFor(t).dpr, ...KNOBS[t] });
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
export function neptuneTier(): QualityTier {
  if (typeof window === 'undefined') return 'high';
  if (cached) return cached;
  const n = navigator as NavLike;
  return (cached = tierOf({ search: window.location.search, saveData: n.connection?.saveData, effectiveType: n.connection?.effectiveType, deviceMemory: n.deviceMemory, cores: n.hardwareConcurrency, dpr: window.devicePixelRatio }));
}
export const neptuneTierSettings = (): NeptuneTierSettings => neptuneSettings(neptuneTier());
