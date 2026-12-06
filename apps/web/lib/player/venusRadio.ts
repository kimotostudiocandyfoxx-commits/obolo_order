/**
 * Client 2026-12-06 (step 3: Venus as good as Mars): the numbers of Venus's radio station on the shared stage — the
 * station (a monitor with the show in front, never plain), then the show "ON AIR" over the whole screen: its picture big,
 * its words as subtitles, a waveform in the member colour. Upright the picture sits over the words; sideways the picture
 * on the left and a panel (ON AIR, the title, the maker, the waveform, the words) beside it (audit M5).
 */

/** the station shows the show in front for this long before it goes ON AIR by itself (the first one only) */
export const ONAIR_LEAD_MS = 1600;

/** a show's words, line by line: its text (split at line ends and 。！？), else its title */
export function radioWords(text: string | null | undefined, title: string): string[] {
  const lines = (text ?? '')
    .split(/\n+|(?<=[。！？!?])/)
    .map((s) => s.trim())
    .filter(Boolean);
  return lines.length ? lines : title ? [title] : [];
}

/** which line is being said at `sec` (the lines spread evenly over the show) */
export function wordAt(lines: readonly string[], sec: number, duration: number | null | undefined): number {
  if (lines.length <= 1 || !duration || duration <= 0) return 0;
  const i = Math.floor((Math.max(0, sec) / duration) * lines.length);
  return Math.min(lines.length - 1, Math.max(0, i));
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface OnAirLayout {
  orient: 'portrait' | 'landscape';
  /** the show's picture (square) */
  art: Box;
  /** the words / waveform: under the picture upright, beside it sideways */
  panel: Box;
}

/**
 * Where the picture and the panel go on a w×h screen (safe areas: `top` / `bottom` kept clear for the bars and the home
 * indicator). Sideways when the screen is wider than tall by 10%.
 */
export function onAirLayout(w: number, h: number, top = 56, bottom = 28): OnAirLayout {
  const side = 16;
  if (w > h * 1.1) {
    const usableH = h - top - bottom;
    const size = Math.max(120, Math.min(usableH, w * 0.46));
    const artX = Math.max(side, (w * 0.5 - size) / 2 + side / 2);
    const art = { x: artX, y: top + (usableH - size) / 2, w: size, h: size };
    const px = art.x + size + Math.max(20, w * 0.03);
    return { orient: 'landscape', art, panel: { x: px, y: top, w: Math.max(120, w - px - side), h: usableH } };
  }
  // audit M2: upright the picture is as big as the screen allows (edge to edge on a phone), set a little high, and the
  // waveform and the words take all the room under it — no big empty dark band
  const panelMin = Math.max(150, Math.min(220, h * 0.24));
  const usableH = h - top - bottom - panelMin;
  const size = Math.max(140, Math.min(w, usableH - 12, 720));
  const art = { x: (w - size) / 2, y: top + Math.max(0, (usableH - size) * 0.3), w: size, h: size };
  const py = art.y + size + 16;
  return { orient: 'portrait', art, panel: { x: side, y: py, w: w - side * 2, h: Math.max(panelMin, h - bottom - py) } };
}

/** the waveform's bars: fixed heights and speeds (the same every render), lively in the middle */
export const WAVE_BARS = Array.from({ length: 32 }, (_, i) => {
  const mid = 1 - Math.abs(i - 15.5) / 16;
  return { base: 0.25 + 0.55 * mid * (0.6 + 0.4 * (((i * 37) % 10) / 10)), ms: 380 + ((i * 53) % 7) * 70, delay: -((i * 29) % 9) * 60 };
});
