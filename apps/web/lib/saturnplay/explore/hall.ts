// The GENRE HALL (owner 2026-12-30): at the middle of every course's infield plaza stands one small building where that course's works accumulate (like Jupiter's tree / Mercury's centre piece): the genre hall of a genre course, the friend's own hall of a host course.
// It grows in 8 stages by the number of works (thresholds 1-3-6-11-20-33-55-88), additive pieces only (the My Saturn house idea); an empty or sleeping course = just the foundation plate (stage 0). The count itself is never shown to anybody: only the building's size tells.
// Pure data (no three.js): `hallStage` and the list of pieces per stage; `components/saturn/hallWorld.ts` draws them.
export const HALL_THRESHOLDS = [1, 3, 6, 11, 20, 33, 55, 88] as const;
export type HallStage = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
/** the stage of a hall that holds `works` works (0 = the foundation plate only) */
export function hallStage(works: number): HallStage { const n = Number.isFinite(works) ? Math.max(0, Math.floor(works)) : 0; let s = 0; for (const t of HALL_THRESHOLDS) if (n >= t) s++; return s as HallStage; }
export const clampStage = (s: unknown): HallStage => { const n = typeof s === 'number' && Number.isFinite(s) ? Math.max(0, Math.min(8, Math.floor(s))) : 0; return n as HallStage; };
/** the additive pieces, in the order they appear: stage k has the first k entries plus the foundation */
export const HALL_PIECES = ['cottage', 'door', 'balcony-horn', 'annex-left', 'annex-right', 'turntable-roof', 'lamp-posts', 'spire'] as const;
export type HallPiece = (typeof HALL_PIECES)[number];
export const piecesOf = (stage: HallStage): HallPiece[] => HALL_PIECES.slice(0, stage) as HallPiece[];
/** the plaza layout (course units): the hall's footprint, where the trike stops (the ring), where the genre name plate is inlaid (between the hall and the ring) */
export const HALL = { footprint: 3.6, parkR: 6.6, plateR: 4.9, plateSize: 2.1 } as const;
/** the plaza must hold the hall and the parking ring with room to turn: radius >= parkR + 1.4 */
export const PLAZA_MIN_R = 8;
