/**
 * The keyboard-mode text field grows with its text (owner 12/21): 1 line = FIELD_MIN tall, each wrapped line adds one line height, up to FIELD_MAX_LINES lines, then it scrolls inside.
 * Pure numbers: `scrollH` is the textarea's scrollHeight measured with height:auto (content + vertical padding).
 */
export const FIELD_LINE = 22;
export const FIELD_PAD_V = 13;
export const FIELD_MIN = FIELD_LINE + FIELD_PAD_V * 2; // 48: one line, the same as the round buttons
export const FIELD_MAX_LINES = 4;
export const FIELD_MAX = FIELD_LINE * FIELD_MAX_LINES + FIELD_PAD_V * 2;

/** on a short visible screen (an open keyboard on a small phone) the field stops growing at this many lines, so the bubble and the faces keep their room */
export const FIELD_MAX_LINES_SHORT = 3;
export const maxLinesFor = (visibleH: number): number => (visibleH < 460 ? FIELD_MAX_LINES_SHORT : FIELD_MAX_LINES);
export function fieldLines(scrollH: number, maxLines = FIELD_MAX_LINES): number {
  return Math.max(1, Math.min(maxLines, Math.round((scrollH - FIELD_PAD_V * 2) / FIELD_LINE)));
}
/** the field's height for a measured scrollHeight */
export function fieldHeight(scrollH: number, maxLines = FIELD_MAX_LINES): number {
  return fieldLines(scrollH, maxLines) * FIELD_LINE + FIELD_PAD_V * 2;
}
/** how much taller than one line the field is: the composer (and the stage) make this much room */
export function fieldExtra(height: number): number {
  return Math.max(0, Math.round(height - FIELD_MIN));
}
/** the carousel's width scale so that the tools (phone, Bluena, mic) on the left and the 5-sticker window fit one row of width w */
export function carWidthScale(w: number, carW: number, toolsW: number, side = 14, gap = 8): number {
  return Math.max(0.7, Math.min(1, (w - side * 2 - toolsW - gap) / carW));
}
