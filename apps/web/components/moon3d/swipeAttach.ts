import { initialSwipe, progress, rubberOf, stepSwipe, type SwipeDir, type SwipeState } from '@/lib/moon3d/swipeLeave';

/**
 * The DOM side of "swipe vertically beyond the edge to go back" (lib/moon3d/swipeLeave.ts holds the rules). Listens on `el` (a press that starts inside it, unless `exempt`), keeps the pure state
 * machine, shows the rubber band on `shift` (default el; none under reduced effects) and a small hand-painted hint at the edge the finger is pulling toward ("はなすと もどる", hidden under
 * reduced effects), and calls `onLeave` once. It never captures the pointer and never stops an event: the chat, the dome browser and the steering keep working as before.
 * Starting on an input / button / the history (anything `exempt`) never starts it: the history text scrolls, the mic button keeps its hold.
 */
export const DEFAULT_EXEMPT = 'input,textarea,select,button,a,[data-no-swipe],[data-timeline],[data-inside],[data-history],[data-thread-rail],[contenteditable="true"]';
export type SwipeAttach = {
  enabled: () => boolean;
  /** which way the finger may pull, decided at the press (the dome: only past an edge) */
  allow?: () => { up: boolean; down: boolean };
  exempt?: (target: EventTarget | null) => boolean;
  onLeave: () => void;
  reduced?: () => boolean;
  shift?: HTMLElement | null;
  /** the host for the hint (default el) */
  hintHost?: HTMLElement | null;
};

export function attachSwipeLeave(el: HTMLElement, o: SwipeAttach): () => void {
  let s: SwipeState = initialSwipe();
  const shiftEl = () => o.shift ?? el;
  let hint: HTMLDivElement | null = null;
  const ensureHint = () => {
    if (hint) return hint;
    hint = el.ownerDocument.createElement('div');
    hint.dataset.swipeHint = '1';
    hint.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);z-index:55;pointer-events:none;padding:6px 14px;border-radius:999px;background:#fff6de;color:#1d1633;border:3px solid #1d1633;font:700 14px/1.2 system-ui,sans-serif;opacity:0;transition:opacity 120ms;white-space:nowrap;display:flex;gap:6px;align-items:center';
    hint.innerHTML = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M9 15 V4 M4 8.5 L9 3.5 L14 8.5" fill="none" stroke="#1d1633" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg><span></span>';
    (o.hintHost ?? el).appendChild(hint);
    return hint;
  };
  const paint = () => {
    const calm = !!o.reduced?.();
    const sh = shiftEl();
    const off = calm ? 0 : rubberOf(s);
    sh.style.transition = s.phase === 'pulling' ? 'none' : 'transform 220ms cubic-bezier(.2,.9,.25,1)';
    sh.style.transform = off ? `translate3d(0,${off.toFixed(1)}px,0)` : '';
    const pr = progress(s);
    if (calm || s.phase !== 'pulling' || pr < 0.25) { if (hint) hint.style.opacity = '0'; return; }
    const h = ensureHint(), dir: SwipeDir | null = s.dir;
    h.style.opacity = String(Math.min(1, 0.4 + pr * 0.6));
    h.style.top = dir === 'down' ? '14px' : 'auto';
    h.style.bottom = dir === 'up' ? '90px' : 'auto';
    const svg = h.querySelector('svg') as SVGElement | null; if (svg) svg.style.transform = dir === 'down' ? 'rotate(180deg)' : '';
    (h.querySelector('span') as HTMLElement).textContent = pr >= 1 ? 'はなすと もどる' : 'もうすこし';
  };
  const viewW = () => el.ownerDocument.defaultView?.innerWidth ?? 390;
  const feed = (e: Parameters<typeof stepSwipe>[1]) => {
    const r = stepSwipe(s, e);
    s = r.s;
    paint();
    if (r.leave) { s = initialSwipe(); paint(); o.onLeave(); }
  };
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const ex = o.exempt ? o.exempt(e.target) : e.target instanceof Element && !!e.target.closest(DEFAULT_EXEMPT);
    const a = o.allow ? o.allow() : { up: true, down: true };
    feed({ t: 'down', id: e.pointerId, x: e.clientX, y: e.clientY, now: e.timeStamp, enabled: !ex && o.enabled(), allowUp: a.up, allowDown: a.down, viewW: viewW() });
    if (s.phase !== 'idle' && s.phase !== 'rejected') { const w = el.ownerDocument.defaultView; w?.addEventListener('pointermove', onMove); w?.addEventListener('pointerup', onUp); w?.addEventListener('pointercancel', onCancel); }
  };
  const detachWin = () => { const w = el.ownerDocument.defaultView; w?.removeEventListener('pointermove', onMove); w?.removeEventListener('pointerup', onUp); w?.removeEventListener('pointercancel', onCancel); };
  const onMove = (e: PointerEvent) => feed({ t: 'move', id: e.pointerId, x: e.clientX, y: e.clientY, now: e.timeStamp, enabled: o.enabled() });
  const onUp = (e: PointerEvent) => { feed({ t: 'up', id: e.pointerId, now: e.timeStamp }); detachWin(); };
  const onCancel = (e: PointerEvent) => { feed({ t: 'cancel', id: e.pointerId }); detachWin(); };
  el.addEventListener('pointerdown', onDown, { capture: true, passive: true });
  return () => { el.removeEventListener('pointerdown', onDown, { capture: true } as EventListenerOptions); detachWin(); s = initialSwipe(); paint(); hint?.remove(); hint = null; };
}
