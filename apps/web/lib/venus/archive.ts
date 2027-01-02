import { ARCHIVE } from './config';

/**
 * The ARCHIVE inside the house mushroom (owner 2026-12-30: past works seen inside, like Saturn's house and the other planets' rooms): the member's own past programmes sit on a spiral SHELF round the central stem under the cap,
 * newest at the bottom by the door, ARCHIVE.perTurn per turn, rising ARCHIVE.rise per turn. Pure layout (tested); the scene draws only a window of the items.
 */
export type ArchiveSlot = { i: number; angle: number; x: number; y: number; z: number };
export const slotOfIndex = (i: number): ArchiveSlot => { const a = (i / ARCHIVE.perTurn) * Math.PI * 2; return { i, angle: a, x: Math.sin(a) * ARCHIVE.radius, y: (i / ARCHIVE.perTurn) * ARCHIVE.rise, z: -Math.cos(a) * ARCHIVE.radius }; };
export const clampFocus = (f: number, n: number): number => Math.max(0, Math.min(Math.max(0, n - 1), f));
/** the visible window of item indexes round the focus: below / above (ARCHIVE.window) */
export function windowOf(focus: number, n: number): { from: number; to: number } { return { from: Math.max(0, Math.floor(focus) - ARCHIVE.window[0]), to: Math.min(n - 1, Math.ceil(focus) + ARCHIVE.window[1]) }; }
/** the camera: on the inside of the spiral, near the stem, looking outward at the focused item (a gentle, level, first-person view) */
export function cameraFor(focus: number): { pos: { x: number; y: number; z: number }; look: { x: number; y: number; z: number } } {
  const s = slotOfIndex(focus); const r = 0.3; /* from near the middle of the room: the shelf is about 4 away, so a disc is a small round object, not a wall */
  return { pos: { x: Math.sin(s.angle) * r, y: s.y + 1.7, z: -Math.cos(s.angle) * r }, look: { x: s.x, y: s.y + 1.15, z: s.z } };
}
/** dragging: `dy` px up moves the focus to OLDER items (finger up = up the spiral), momentum decays; clamped at both ends, no bounce */
export type Scroller = { focus: number; v: number };
export const createScroller = (): Scroller => ({ focus: 0, v: 0 });
export function dragScroll(s: Scroller, dyPx: number, n: number, pxPerItem = 70): void { s.focus = clampFocus(s.focus - dyPx / pxPerItem, n); s.v = -dyPx / pxPerItem * 6; }
export function stepScroll(s: Scroller, dt: number, n: number, reduced = false): void { if (reduced) { s.v = 0; return; } s.focus = clampFocus(s.focus + s.v * dt, n); s.v *= Math.exp(-dt * 4.5); if (Math.abs(s.v) < 0.02) s.v = 0; if (s.focus <= 0 || s.focus >= n - 1) s.v = 0; }
/** the item whose slot is nearest the focus (the one in front of the camera) */
export const frontIndex = (focus: number, n: number): number => Math.max(0, Math.min(n - 1, Math.round(focus)));
/** a date label for a past work: month / day, Japan time, no year */
export function dateLabel(ms: number): string { const d = new Date(ms + 9 * 3600_000); return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日`; }
