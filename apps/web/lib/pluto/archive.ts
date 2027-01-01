import { SHELF } from './config';

/** the inside shelf wall: past works are numbered 0 (newest, at the door) .. 87; column = n % 8, row = floor(n / 8): a row is one week-ish of the newest, rows climb upward */
export type Slot = { col: number; row: number };
export const slotOf = (n: number): Slot => ({ col: n % SHELF.cols, row: Math.floor(n / SHELF.cols) });
export const indexOf = (s: Slot): number => s.row * SHELF.cols + s.col;
/** the shelf wall is a cylinder: a column is an angle, so the view can turn all the way round */
export const colAngle = (col: number): number => (col / SHELF.cols) * Math.PI * 2;
/** the view window for a scroll position: (col0, row0) are floats (drag sets them); returns the integer cells drawn (5 x 3 + one spare each side while moving) */
export function windowCells(col0: number, row0: number, total: number): { n: number; dc: number; dr: number }[] {
  const out: { n: number; dc: number; dr: number }[] = []; const c0 = Math.floor(col0), r0 = Math.max(0, Math.floor(row0));
  for (let dr = -1; dr <= SHELF.view.rows; dr++) for (let dc = -1; dc <= SHELF.view.cols; dc++) {
    const row = r0 + dr; if (row < 0 || row >= SHELF.rows) continue; const col = (((c0 + dc) % SHELF.cols) + SHELF.cols) % SHELF.cols; const n = row * SHELF.cols + col;
    if (n < Math.min(total, SHELF.cap)) out.push({ n, dc: c0 + dc - col0, dr: row - row0 });
  }
  return out;
}
export const clampRow = (row: number, total: number): number => Math.max(0, Math.min(Math.max(0, Math.ceil(Math.min(total, SHELF.cap) / SHELF.cols) - SHELF.view.rows), row));
