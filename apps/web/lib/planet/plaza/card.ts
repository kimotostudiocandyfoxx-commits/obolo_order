import { isForSale } from '@/lib/work/sale';
import type { WorkReader } from './rules';
import { AUTO_KEEP_CALM_MS, AUTO_KEEP_MS, KEEP_FLY_MS, MINI_LINGER_MS, SALE_CARD_MS, TAP_CARD_MS, type KeepRule } from './keepRule';

/**
 * THE CARD of a work met outside: what tap, swipe, waiting and riding away do. The rules of Jupiter's tap card (components/meadow/cutin/MeadowTapCard.tsx) without its look; pure, the scene feeds the time.
 *   open      the same work again = tap; another card that was waiting is kept first
 *   tap       keep at once (a for-sale work: the first tap unwraps it = buys it, the next keeps it); no undo
 *   swipe     thrown away, never kept
 *   nothing   kept after 3 s; for sale: closes after 5 s, not kept (lab rule 'tap': closes after 6 s, not kept)
 *   leave     the rider is gone: kept (for sale or lab rule 'tap': closes)
 *   hold      'finger': it is on the card, the time stands still. 'sound': the voice or sample plays; the 3 s start when it ends. 'content': a game, film or book was started from the card; closing it keeps the work
 */
export type CardPhase = 'open' | 'keep' | 'away';
export type Card<W> = { key: number; work: W; id: string; phase: CardPhase; /** for sale and not unwrapped yet */ wrapped: boolean; /** the way it was swiped (px) */ to: { x: number; y: number } | null };
export type Maker<W> = { key: number; work: W; /** its card has gone; it fades out */ fading: boolean };
export type PlazaCard<W> = {
  card(): Card<W> | null;
  /** the maker of the last card: stays 2.2 s longer than the card */
  maker(): Maker<W> | null;
  open(w: W): void; tap(): void; swipe(dx: number, dy: number): void; leave(): void;
  hold(why: 'finger' | 'sound' | 'content', on: boolean): void;
  step(ms: number): void;
  /** close everything without keeping (the plaza changes) */
  reset(): void;
  subscribe(f: () => void): () => void; version(): number;
};
export function createPlazaCard<W>(o: { read: WorkReader<W>; rule: KeepRule; calm?: boolean; onKeep: (w: W) => void; onBuy?: (w: W) => void; /** small sounds */ cue?: (c: 'open' | 'keep' | 'away' | 'buy') => void }): PlazaCard<W> {
  let c: Card<W> | null = null, m: Maker<W> | null = null, left = 0, linger = 0, key = 0, v = 0; const held = new Set<string>(), subs = new Set<() => void>();
  const bump = () => { v++; subs.forEach((f) => f()); };
  const wait = (wrapped: boolean) => (wrapped ? SALE_CARD_MS : o.rule === 'tap' ? TAP_CARD_MS : o.calm ? AUTO_KEEP_CALM_MS : AUTO_KEEP_MS);
  const close = () => { c = null; held.clear(); linger = MINI_LINGER_MS; };
  const keep = () => { if (!c || c.phase !== 'open') return; o.onKeep(c.work); o.cue?.('keep'); c = { ...c, phase: 'keep' }; left = KEEP_FLY_MS; held.clear(); };
  const tap = () => { if (!c || c.phase !== 'open') return; if (c.wrapped) { o.onBuy?.(c.work); o.cue?.('buy'); c = { ...c, wrapped: false }; left = wait(false); } else keep(); bump(); };
  return {
    card: () => c, maker: () => m,
    open(w) {
      const r = o.read(w); if (c && c.id === r.id && c.phase === 'open') return tap(); // the same thing again = a tap on its card
      if (c?.phase === 'open' && o.rule === 'auto' && !c.wrapped) o.onKeep(c.work);
      held.clear(); c = { key: ++key, work: w, id: r.id, phase: 'open', wrapped: isForSale(r.price), to: null }; m = { key, work: w, fading: false }; left = wait(c.wrapped); o.cue?.('open'); bump();
    },
    tap,
    swipe(dx, dy) { if (!c || c.phase !== 'open') return; o.cue?.('away'); c = { ...c, phase: 'away', to: { x: dx, y: dy } }; left = 420; held.clear(); bump(); },
    leave() { if (!c || c.phase !== 'open') return; if (o.rule === 'auto' && !c.wrapped) keep(); else close(); bump(); },
    hold(why, on) {
      if (on) { if (c?.phase === 'open') held.add(why); return; }
      if (!held.delete(why) || c?.phase !== 'open') return; if (why === 'sound') left = wait(c.wrapped); else if (why === 'content' && o.rule === 'auto' && !c.wrapped) { keep(); bump(); }
    },
    step(ms) {
      if (c) { if (c.phase === 'open' && held.size) return; left -= ms; if (left > 0) return; if (c.phase === 'open' && o.rule === 'auto' && !c.wrapped) keep(); else close(); bump(); return; }
      if (m) { linger -= ms; if (linger <= 0 && !m.fading) { m = { ...m, fading: true }; bump(); } if (linger <= -400) { m = null; bump(); } }
    },
    reset() { c = null; m = null; held.clear(); bump(); },
    subscribe: (f) => { subs.add(f); return () => void subs.delete(f); }, version: () => v,
  };
}
