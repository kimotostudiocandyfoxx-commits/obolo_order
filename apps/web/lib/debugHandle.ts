/**
 * Debug handles on `window` (window.__meadow, __sky, __showStage, ...) used to pin the whole last scene after unmount (heap audit 2026-12-18). Now:
 * the full handle exists only in dev or with ?debug=1, a production page gets only the tiny `lite` one (what the scene wipe needs), and the cleanup removes it.
 */
export const debugOn = (): boolean => typeof window !== 'undefined' && (process.env.NODE_ENV !== 'production' || /[?&]debug=1/.test(window.location.search));

/** sets window[key] to `full` (debug) or `lite`; returns the cleanup that removes it again (only if it is still ours) */
export function setHandle(key: string, full: object, lite?: object): () => void {
  const w = window as unknown as Record<string, unknown>;
  const h = debugOn() ? full : lite;
  if (!h) return () => undefined;
  w[key] = h;
  return () => {
    if (w[key] === h) delete w[key];
  };
}
