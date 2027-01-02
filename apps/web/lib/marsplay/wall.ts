import { WALL } from './config';

/** the film wall inside: film n (0 = newest) sits in column pair floor(n / 8), rows first (two rows at eye level, then below, then above), right of the screen for even, left for odd columns. Angles in radians from the screen (0), positive = right */
export const SCREEN_HALF = 0.62, COL_STEP = 0.2;
const ROW_ORDER = [1, 2, 0, 3] as const;
export type Spot = { n: number; side: 1 | -1; col: number; row: number; angle: number };
export function spotOf(n: number): Spot { const row = ROW_ORDER[n % WALL.rows], k = Math.floor(n / WALL.rows), side: 1 | -1 = k % 2 ? -1 : 1, col = Math.floor(k / 2); return { n, side, col, row, angle: side * (SCREEN_HALF + 0.14 + col * COL_STEP) }; }
/** how far the view may turn to each side for `total` films (at least a glance) */
export const maxTurn = (total: number): number => Math.max(0.5, Math.ceil(Math.min(total, WALL.cap) / (WALL.rows * 2)) * COL_STEP + SCREEN_HALF - 0.1);
export const clampTurn = (a: number, total: number): number => Math.max(-maxTurn(total), Math.min(maxTurn(total), a));
