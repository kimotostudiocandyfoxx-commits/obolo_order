import { SHELF } from './config';

/** the inside shelf wall: past games are numbered 0 (newest, at the door) .. 87; column = n % 8, row = floor(n / 8): a row is one week-ish of the newest, rows climb upward (same rule as Pluto's library) */
export type Slot = { col: number; row: number };
export const slotOf = (n: number): Slot => ({ col: n % SHELF.cols, row: Math.floor(n / SHELF.cols) });
export const indexOf = (s: Slot): number => s.row * SHELF.cols + s.col;
/** the shelf wall is a cylinder: a column is an angle, so the room can turn all the way round */
export const colAngle = (col: number): number => (col / SHELF.cols) * Math.PI * 2;
export const clampRow = (row: number, total: number): number => Math.max(0, Math.min(Math.max(0, Math.ceil(Math.min(total, SHELF.cap) / SHELF.cols) - SHELF.view.rows), row));
