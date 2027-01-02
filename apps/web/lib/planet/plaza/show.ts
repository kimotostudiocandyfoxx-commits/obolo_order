import { createShowQueue, type SeenMap, type ShowQueue } from '@/lib/showtime/queue';
import { INITIAL, showStep, ticking, type HoldReason, type ShowState } from '@/lib/showtime/machine';
import type { ShowItem, ShowPools } from '@/lib/showtime/types';
import { isForSale } from '@/lib/work/sale';
import { isFresh, type WorkReader } from './rules';

/**
 * SHOWTIME on every planet: sit by MY place (friends' and 推し's fresh works, mixed) or on a 推しの〜's own seat (only its fresh works), and they play one after another without end. The order, the mixing and the phases are Jupiter's (lib/showtime/queue.ts, machine.ts); how it LOOKS
 * is the planet's (a needle on the record, lying on the donut, a big screen). Pure; the scene feeds the time.
 *   tap = keep and go on (a for-sale work: the first tap unwraps it) · swipe aside or up = the next, not kept · swipe down = stand up. Nothing is kept by itself here.
 */
export type ShowPool<W> = { friends?: readonly W[]; oshi?: readonly W[] };
export const SHOW_MS = 9000;
export type Show<W> = {
  state(): ShowState; now(): W | null; /** this work is for sale and still wrapped */ wrapped(): boolean; empty(): boolean; /** 0..1 of the current work's time */ progress(): number;
  /** the scene has sat down */ seated(): void;
  tap(): void; skip(): void; back(): void; pause(on: boolean, why?: HoldReason): void; stand(): void; /** the scene has stood up */ stood(): void;
  step(ms: number): void; subscribe(f: () => void): () => void; version(): number;
};
export function createShow<W>(o: { works: ShowPool<W>; read: WorkReader<W>; me?: string; now?: () => number; /** how long one work stays (ms): the voice's or film's own length; default 9 s */ lengthOf?: (w: W) => number; seen?: () => SeenMap; onPlay?: (w: W) => void; onKeep: (w: W) => void; onBuy?: (w: W) => void; rand?: () => number }): Show<W> {
  const clock = o.now ?? Date.now, by = new Map<string, W>(), seen: SeenMap = { ...(o.seen?.() ?? {}) }; const item = (w: W, source: ShowItem['source']): ShowItem => { const r = o.read(w); by.set(r.id, w); return { id: r.id, authorId: r.authorId, authorName: r.authorName, title: r.title, image: r.cover, createdAt: r.postedAt, kind: 'art', source, price: r.price ?? null }; };
  const pools: ShowPools = { dachi: (o.works.friends ?? []).map((w) => item(w, 'dachi')), oshi: [], oshiTree: (o.works.oshi ?? []).map((w) => item(w, 'oshiTree')) };
  const q: ShowQueue = createShowQueue(pools, { now: clock, selfId: o.me ?? 'me', seen: () => seen, rand: o.rand, bumpers: false });
  let s: ShowState = showStep(INITIAL, { type: 'START' }), left = 0, len = 1, v = 0; const kept = new Set<string>(), open = new Set<string>(), subs = new Set<() => void>(); const bump = () => { v++; subs.forEach((f) => f()); };
  const now = (): W | null => { const e = q.current(); return e?.kind === 'item' ? by.get(e.item.id) ?? null : null; }, wrapped = () => { const w = now(); if (!w) return false; const r = o.read(w); return isForSale(r.price) && !open.has(r.id); };
  const start = () => { const w = now(); if (!w) return; const id = o.read(w).id; seen[id] = clock(); len = Math.max(1500, o.lengthOf?.(w) ?? SHOW_MS); left = len; o.onPlay?.(w); };
  const live = () => s.phase === 'playing' || s.phase === 'paused'; const go = (d: 1 | -1) => { if (!live()) return; if (d > 0) q.next(); else q.prev(); start(); bump(); }; const ev = (e: Parameters<typeof showStep>[1]) => { const n = showStep(s, e); if (n !== s) { s = n; bump(); } };
  return {
    state: () => s, now, wrapped, empty: () => q.size() === 0, progress: () => 1 - Math.max(0, left) / len, seated() { ev({ type: 'ENTERED' }); start(); },
    tap() { const w = now(); if (!w || !live()) return; const id = o.read(w).id; if (wrapped()) { open.add(id); o.onBuy?.(w); left = len; bump(); return; } if (!kept.has(id)) { kept.add(id); o.onKeep(w); } go(1); },
    skip: () => go(1), back: () => go(-1), pause: (on, why = 'user') => ev({ type: on ? 'PAUSE' : 'RESUME', reason: why }), stand: () => ev({ type: 'EXIT' }), stood: () => ev({ type: 'EXITED' }),
    step(ms) { if (!ticking(s) || !now()) return; left -= ms; if (left <= 0) go(1); }, subscribe: (f) => { subs.add(f); return () => void subs.delete(f); }, version: () => v,
  };
}
/** may one sit here? no = show the calm line 「いま ねむっているみたい」 and stay standing, as on Jupiter's seats */
export const canSit = <W>(works: ShowPool<W>, read: WorkReader<W>, now: number, me = 'me'): boolean => [...(works.friends ?? []), ...(works.oshi ?? [])].some((w) => { const r = read(w); return r.authorId !== me && isFresh(r.postedAt, now); });
