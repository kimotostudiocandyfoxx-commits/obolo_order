/**
 * Looking back through the talk in the duo chat (pure logic, no DOM). The history is the list of small brush plates above the figures; it is CLOSED while you read the live
 * bubble (a short strip at the top) and OPENS over the scene when you drag down / wheel up / scroll it back; it closes again when you reach the newest line. While it is open a new line
 * never moves the scroll position (a small marker counts what is new). A vertical drag that starts in the history area, or while it is open, scrolls it and never leaves the chat;
 * leaving by vertical swipe works from the figures / scene as before.
 */
export const HIST = { openPx: 24, awayPx: 80, closePx: 40, dragSlop: 8, friction: 0.0028, minV: 0.03, maxV: 4 } as const;
/** `away`: the view has been scrolled back at least openPx since it opened (more than awayPx back; only then may getting within closePx of the newest line close it: opening by a drag starts AT the newest line, and the scroll to the bottom that comes with it must not close it again) */
export type HistState = { open: boolean; unseen: number; away: boolean };
export const closedHist = (): HistState => ({ open: false, unseen: 0, away: false });
export type ScrollMetrics = { scrollTop: number; scrollHeight: number; clientHeight: number };
/** how far the view is from the newest line (the bottom of the list), px */
export const distFromNewest = (m: ScrollMetrics): number => Math.max(0, m.scrollHeight - m.clientHeight - m.scrollTop);
/** a scroll event: scrolled back past openPx opens the history; back at the newest line closes it (and clears the marker) */
export function onHistScroll(s: HistState, m: ScrollMetrics): HistState {
  const d = distFromNewest(m);
  if (!s.open) return d > HIST.openPx ? { ...s, open: true, away: d > HIST.awayPx } : s;
  if (d > HIST.awayPx) return s.away ? s : { ...s, away: true };
  return d <= HIST.closePx && s.away ? closedHist() : s;
}
/** a drag in the history zone: the finger moving DOWN (dy > 0) goes back in time and opens it; moving up with it closed does nothing */
export const onHistDrag = (s: HistState, dy: number): HistState => (!s.open && dy > HIST.dragSlop ? { ...s, open: true } : s);
/** a wheel event: deltaY < 0 (up) goes back in time */
export const onHistWheel = (s: HistState, deltaY: number): HistState => (!s.open && deltaY < -2 ? { ...s, open: true } : s);
/** a new line arrived: when the history is open the marker counts it (the scroll position is not touched); closed = nothing to mark */
export const onHistNewLine = (s: HistState, n = 1): HistState => (s.open ? { ...s, unseen: s.unseen + n } : s);
/** the back-to-latest action */
export const backToLatest = (): HistState => closedHist();
/** may the live view yank the scroll position to the newest line? only while the history is closed */
export const mayFollowNewest = (s: HistState): boolean => !s.open;
export type Zone = 'history' | 'scene';
/** a vertical drag that starts in `zone` while the history is `open`: who gets it */
export const arbitrate = (zone: Zone, open: boolean): 'scroll' | 'leave' => (zone === 'history' || open ? 'scroll' : 'leave');
/** scroll position after a drag of `dy` (finger moving down = positive = back in time = a smaller scrollTop), clamped to the list */
export function dragScrollTop(m: ScrollMetrics, dy: number): number {
  const max = Math.max(0, m.scrollHeight - m.clientHeight);
  return Math.min(max, Math.max(0, m.scrollTop - dy));
}
/** momentum after the finger lifts: v in px/ms (finger direction); returns the distance to move this step and the slowed speed (0 when done) */
export function inertiaStep(v: number, dtMs: number): { dy: number; v: number } {
  const sign = Math.sign(v), a = Math.abs(Math.min(HIST.maxV, Math.abs(v)));
  const a2 = Math.max(0, a - HIST.friction * dtMs);
  return { dy: sign * ((a + a2) / 2) * dtMs, v: a2 < HIST.minV ? 0 : sign * a2 };
}
