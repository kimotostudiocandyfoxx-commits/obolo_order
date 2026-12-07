/**
 * audit 2 (a show opened on a slow network sat on a spinner for many seconds with no sign of moving): how many pictures
 * the shows asked for (loadDecoded) and how many are in — read by the shows' loading screens for a progress bar.
 */
const n = { asked: 0, done: 0 };

export function countAsked(): void {
  n.asked++;
}
export function countDone(): void {
  n.done++;
}
/** the totals so far (a loading screen keeps the ones at its start and shows the share since then) */
export function loadCount(): { asked: number; done: number } {
  return { asked: n.asked, done: n.done };
}
