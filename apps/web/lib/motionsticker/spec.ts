/**
 * Motion sticker: delivery contract + hard limits (design/spec/moon-core/MOTION-STICKERS.md).
 * A motion sticker is a WebP SPRITE SHEET (cols x rows grid of equal cells, alpha) played on a canvas / CSS steps.
 * Pure helpers only (no DOM): the chat and the creation pipeline share these numbers.
 */
export interface MotionStickerSlot {
  kind: 'motion';
  /** the sprite-sheet picture (webp with alpha) */
  url: string;
  /** the static first frame, shown first, when effects are reduced, and while loading */
  still: string;
  frames: number;
  cols: number;
  cellW: number;
  cellH: number;
  durationMs: number;
  loop: boolean;
  /** which frame is the poster (shown when idle / reduced effects / loading); default 0. `still` is that frame as a picture */
  poster?: number;
}
export interface StillStickerSlot {
  kind: 'still';
  url: string;
  w: number;
  h: number;
}
export type StickerSlotAny = MotionStickerSlot | StillStickerSlot;

export const MOTION_LIMITS = {
  maxDurationMs: 2000,
  minDurationMs: 400,
  maxFrames: 24,
  maxFps: 12,
  maxCellW: 256,
  maxCellH: 384,
  maxBytes: 400 * 1024,
  /** decoded RGBA bytes of the whole sheet (cols*rows*cell*4) must stay under this (about 9.4 MB for 6x4 of 256x384) */
  maxDecodedBytes: 10 * 1024 * 1024,
  /** at most this many motion stickers animate at once in a chat view; the rest show the still */
  maxPlayingAtOnce: 6,
} as const;

export type MotionProblem =
  | 'duration' | 'frames' | 'fps' | 'cell-size' | 'bytes' | 'decoded-size' | 'grid' | 'no-still' | 'url';

export interface MotionSheetInfo {
  slot: MotionStickerSlot;
  bytes: number;
  sheetW: number;
  sheetH: number;
}

/** Checks a finished sheet against the hard limits; [] means it is accepted. */
export function checkMotionSheet(i: MotionSheetInfo): MotionProblem[] {
  const L = MOTION_LIMITS;
  const s = i.slot;
  const bad: MotionProblem[] = [];
  if (!s.url || !/^https?:\/\/|^\//.test(s.url)) bad.push('url');
  if (!s.still) bad.push('no-still');
  if (!(s.durationMs >= L.minDurationMs && s.durationMs <= L.maxDurationMs)) bad.push('duration');
  if (!(Number.isInteger(s.frames) && s.frames >= 2 && s.frames <= L.maxFrames)) bad.push('frames');
  if (s.durationMs > 0 && (s.frames * 1000) / s.durationMs > L.maxFps + 1e-9) bad.push('fps');
  if (!(s.cellW > 0 && s.cellH > 0 && s.cellW <= L.maxCellW && s.cellH <= L.maxCellH)) bad.push('cell-size');
  const rows = Math.ceil(s.frames / Math.max(1, s.cols));
  if (i.sheetW !== s.cols * s.cellW || i.sheetH !== rows * s.cellH) bad.push('grid');
  if (!(i.bytes > 0 && i.bytes <= L.maxBytes)) bad.push('bytes');
  if (i.sheetW * i.sheetH * 4 > L.maxDecodedBytes) bad.push('decoded-size');
  return bad;
}

/** the poster's frame index: clamped into the clip; 0 when absent or invalid */
export function posterFrame(slot: Pick<MotionStickerSlot, 'frames' | 'poster'>): number {
  const p = slot.poster;
  return typeof p === 'number' && Number.isInteger(p) && p >= 0 && p < slot.frames ? p : 0;
}

/** Frame index at time t (ms since start); loops or clamps on the last frame. */
export function frameAt(slot: Pick<MotionStickerSlot, 'frames' | 'durationMs' | 'loop'>, tMs: number): number {
  if (slot.frames <= 1 || slot.durationMs <= 0) return 0;
  const t = tMs < 0 ? 0 : tMs;
  const k = Math.floor((t / slot.durationMs) * slot.frames);
  return slot.loop ? k % slot.frames : Math.min(k, slot.frames - 1);
}

/** Source rectangle of a frame inside the sheet. */
export function frameRect(slot: Pick<MotionStickerSlot, 'cols' | 'cellW' | 'cellH'>, frame: number) {
  return { sx: (frame % slot.cols) * slot.cellW, sy: Math.floor(frame / slot.cols) * slot.cellH, sw: slot.cellW, sh: slot.cellH };
}

/** Decoded memory of one sheet in bytes (RGBA). */
export function decodedBytes(slot: Pick<MotionStickerSlot, 'frames' | 'cols' | 'cellW' | 'cellH'>): number {
  return slot.cols * Math.ceil(slot.frames / slot.cols) * slot.cellW * slot.cellH * 4;
}

/** Which of the stickers on screen may animate: the newest `max` visible ones; reduced effects = none. */
export function pickPlaying(visibleNewestFirst: string[], max: number = MOTION_LIMITS.maxPlayingAtOnce, reduced = false): Set<string> {
  return new Set(reduced ? [] : visibleNewestFirst.slice(0, Math.max(0, max)));
}
