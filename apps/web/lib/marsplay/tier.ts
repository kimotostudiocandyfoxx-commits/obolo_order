import { capsFor, type QualityTier } from '@/lib/perf/qualityTier';
import { tierOf } from '@/lib/pluto/tier';

/** the Mars knobs on the SHARED quality tier (the start rule is the one Pluto uses: ?tier=, light mode, small device) */
export type MarsKnobs = { dpr: number; scatter: number; petals: number; films: number };
const KNOBS: Record<QualityTier, Omit<MarsKnobs, 'dpr'>> = { high: { scatter: 420, petals: 110, films: 15 }, mid: { scatter: 340, petals: 70, films: 10 }, low: { scatter: 190, petals: 30, films: 5 } };
export const marsKnobs = (t: QualityTier): MarsKnobs => ({ dpr: capsFor(t).dpr, ...KNOBS[t] });
type NavLike = Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };
export function marsTier(): QualityTier { if (typeof window === 'undefined') return 'high'; const n = navigator as NavLike; return tierOf({ search: window.location.search, saveData: n.connection?.saveData, effectiveType: n.connection?.effectiveType, deviceMemory: n.deviceMemory, cores: n.hardwareConcurrency, dpr: window.devicePixelRatio }); }
