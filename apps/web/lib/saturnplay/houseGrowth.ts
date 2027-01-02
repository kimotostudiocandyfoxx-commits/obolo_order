// My Record's GARDEN grows with the works behind it (owner 2026-12-19 growth rule, 2027-01-02): stage 0 = the bare house, then one more garden piece (lantern post + bunting + flower pots, the house-kit GLB) per stage up to 8. Pure: which ring slots are filled at a stage. The count itself is never shown, only the garden's size tells.
import { HALL_THRESHOLDS } from '@/lib/saturnplay/explore/hall';
/** the stage (0..8) of a house that holds `works` works: same thresholds as the genre halls (1-3-6-11-20-33-55-88) */
export function houseStage(works: number): number { const n = Number.isFinite(works) ? Math.max(0, Math.floor(works)) : 0; let s = 0; for (const t of HALL_THRESHOLDS) if (n >= t) s++; return s; }
/** the ring: 8 slots round the plinth, filled in this order (alternating sides, never in front of the bridge); angle in radians from +z (the bridge) */
export const GARDEN_SLOTS = [2.2, -2.2, 1.4, -1.4, 2.9, -2.9, 0.8, -0.8].map((a) => a + 0) as readonly number[];
export const GARDEN_R = 5.7;
/** the slot angles that are filled at `stage` */
export const gardenAt = (stage: number): number[] => GARDEN_SLOTS.slice(0, Math.max(0, Math.min(8, Math.floor(stage))));
