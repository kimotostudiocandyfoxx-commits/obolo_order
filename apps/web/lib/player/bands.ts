/**
 * M-R409 (client 2026-12-04, the story session's decisions_round20.md): a work (song, MV, drama, anime) plays as
 * 「正方形＋帯」 — its picture stays square and is never cropped; a phone held upright gets a band above and below the
 * square, held sideways a band left and right. The square is the same either way; only where the bands sit changes.
 * Band A (top / left): the title and who made it. Band B (bottom / right): the lyrics (never over the picture) and the
 * Obolo mark. With the bands off (〔絵だけ〕) the square is as big as the screen allows, nothing beside it.
 */
export type PlayerOrient = 'portrait' | 'landscape';
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface BandLayout {
  orient: PlayerOrient;
  square: Rect;
  /** title and maker (top / left); null when the bands are off */
  a: Rect | null;
  /** lyrics and the Obolo mark (bottom / right); null when the bands are off */
  b: Rect | null;
}

/** the thinnest a band may be (px) for its words to fit: on a nearly square screen the square gives way to it */
export const MIN_BAND = 64;

/** where the square and the two bands go on a `w`×`h` screen */
export function bandLayout(w: number, h: number, bands = true, minBand = MIN_BAND): BandLayout {
  const W = Math.max(0, w);
  const H = Math.max(0, h);
  const orient: PlayerOrient = H >= W ? 'portrait' : 'landscape';
  const short = Math.min(W, H);
  const long = Math.max(W, H);
  const size = Math.max(0, Math.floor(bands ? Math.min(short, long - 2 * minBand) : short));
  const band = (long - size) / 2;
  if (orient === 'portrait') {
    const square = { x: (W - size) / 2, y: band, w: size, h: size };
    return bands ? { orient, square, a: { x: 0, y: 0, w: W, h: band }, b: { x: 0, y: band + size, w: W, h: H - band - size } } : { orient, square, a: null, b: null };
  }
  const square = { x: band, y: (H - size) / 2, w: size, h: size };
  return bands ? { orient, square, a: { x: 0, y: 0, w: band, h: H }, b: { x: band + size, y: 0, w: W - band - size, h: H } } : { orient, square, a: null, b: null };
}

export interface LyricLine {
  /** the second it starts on (none: the words have no timing) */
  t?: number;
  text: string;
}

/** the line being sung at `sec` (timed words; -1 before the first), or null for words with no timing */
export function lyricAt(lines: readonly LyricLine[], sec: number): number | null {
  if (!lines.length || lines.some((l) => typeof l.t !== 'number')) return null;
  let k = -1;
  for (let i = 0; i < lines.length; i++) if ((lines[i].t as number) <= sec) k = i;
  return k;
}

/**
 * the lines a band shows: timed — the line being sung and the next (`count` in all); untimed — a few at a time, moving
 * on with the time so the words go by as the song plays (`seconds`: how long the work is, when known)
 */
export function lyricWindow(lines: readonly LyricLine[], sec: number, count = 2, seconds?: number | null): { lines: string[]; current: number } {
  if (!lines.length) return { lines: [], current: -1 };
  const at = lyricAt(lines, sec);
  if (at !== null) {
    const from = Math.max(0, at);
    return { lines: lines.slice(from, from + count).map((l) => l.text), current: at < 0 ? -1 : 0 };
  }
  const pages = Math.ceil(lines.length / count);
  const per = seconds && seconds > 0 ? seconds / pages : 6;
  const p = Math.min(pages - 1, Math.max(0, Math.floor(sec / per)));
  return { lines: lines.slice(p * count, p * count + count).map((l) => l.text), current: -1 };
}

/** words with no timing, one line each (empty lines dropped) */
export const untimedLyrics = (text: string | null | undefined): LyricLine[] =>
  (text ?? '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((text) => ({ text }));
