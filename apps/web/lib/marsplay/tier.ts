import { capsFor, type QualityTier } from '@/lib/perf/qualityTier';
import { tierOf } from '@/lib/pluto/tier';

/** the Mars knobs on the SHARED quality tier (the start rule is the one Pluto uses: ?tier=, light mode, small device) */
export type MarsTierSettings = { maxDpr: number; groundStep: number; trees: number; cards: number; petals: number; films: number; bulbs: number };
const KNOBS: Record<QualityTier, Omit<MarsTierSettings, 'maxDpr'>> = { high: { groundStep: 2.6, trees: 14, cards: 90, petals: 130, films: 14, bulbs: 110 }, mid: { groundStep: 3.4, trees: 10, cards: 64, petals: 80, films: 10, bulbs: 80 }, low: { groundStep: 4.2, trees: 7, cards: 44, petals: 36, films: 6, bulbs: 50 } };
export const marsSettings = (t: QualityTier): MarsTierSettings => ({ maxDpr: capsFor(t).dpr, ...KNOBS[t] });
type NavLike = Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };
export function marsTier(): QualityTier { if (typeof window === 'undefined') return 'high'; const n = navigator as NavLike; return tierOf({ search: window.location.search, saveData: n.connection?.saveData, effectiveType: n.connection?.effectiveType, deviceMemory: n.deviceMemory, cores: n.hardwareConcurrency, dpr: window.devicePixelRatio }); }
