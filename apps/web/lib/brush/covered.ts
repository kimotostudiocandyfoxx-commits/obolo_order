/**
 * Client 2026-12-14 (水星が重い — 人をタップ・ショーで 3 コマ): a home keeps painting under a full-screen screen (a member's
 * player, a show) that hides it completely. Every moving layer of a home asks this before it draws: is something opaque,
 * after it in the page, covering (nearly) the whole screen at its centre and upper third? Looked up at most twice a second
 * for the whole page (one answer shared by every layer), so asking every frame costs nothing.
 */
let at = -1e9;
let last = false;
let anchorOf: Element | null = null;

function opaqueOver(anchor: Element, e: Element, area: number) {
  if (e === anchor || e.contains(anchor) || anchor.contains(e)) return false;
  if (!(anchor.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING)) return false;
  const r = e.getBoundingClientRect();
  if (r.width * r.height < area * 0.85) return false;
  const st = getComputedStyle(e);
  if (Number(st.opacity) < 0.95 || st.visibility === 'hidden') return false;
  if (e instanceof HTMLImageElement || e instanceof HTMLVideoElement || e instanceof HTMLCanvasElement) return true;
  const m = st.backgroundColor.match(/rgba?\(([^)]+)\)/);
  const alpha = m ? Number(m[1].split(/[\s,/]+/).filter(Boolean)[3] ?? '1') : 0;
  return alpha >= 0.85 || (st.backgroundImage !== 'none' && !st.backgroundImage.includes('gradient'));
}

/** the answer right now (no cache) */
export function coveredNow(anchor: Element): boolean {
  if (typeof document === 'undefined' || !anchor.isConnected) return false;
  const W = window.innerWidth;
  const H = window.innerHeight;
  const area = W * H;
  const hit = (x: number, y: number) => document.elementsFromPoint(x, y).some((e) => opaqueOver(anchor, e, area));
  return hit(W / 2, H * 0.5) && hit(W / 2, H * 0.3);
}

/** the shared, cached answer (anchor: any element of the home's layers) */
export function screenCovered(anchor: Element | null | undefined): boolean {
  if (!anchor || typeof performance === 'undefined') return false;
  const now = performance.now();
  if (now - at > 500 || (anchorOf && !anchorOf.isConnected)) {
    at = now;
    anchorOf = anchor;
    last = coveredNow(anchor);
  }
  return last;
}
