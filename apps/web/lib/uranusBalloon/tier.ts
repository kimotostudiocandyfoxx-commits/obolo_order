import { capsFor, type QualityTier } from '@/lib/perf/qualityTier';
import { plutoTier } from '@/lib/pluto/tier';

/** My Uranus knobs per SHARED quality tier (lib/perf/qualityTier.ts; the same start rule and ?tier= as Pluto) */
export type UranusKnobs = { dpr: number; bushes: number; clouds: number; sky: number; around: number; /** full-detail 推しのバルーン at most (the nearest) */ near: number };
const K: Record<QualityTier, Omit<UranusKnobs, 'dpr'>> = { high: { bushes: 270, clouds: 46, sky: 26, around: 5, near: 1 }, mid: { bushes: 215, clouds: 36, sky: 20, around: 4, near: 1 }, low: { bushes: 115, clouds: 24, sky: 14, around: 3, near: 1 } };
export const uranusKnobs = (t: QualityTier): UranusKnobs => ({ dpr: capsFor(t).dpr, ...K[t] });
export const uranusTier = (): QualityTier => plutoTier();
