'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { playSe } from '@/lib/brushui/sound';
import { onPurchase } from '@/lib/work/sale';
import { createPlazaCard, type PlazaCard } from './card';
import { keepRuleOf } from './keepRule';
import { keepInPouch, pouchCount } from './pouch';
import type { WorkReader } from './rules';

/**
 * the card of a work met outside (rules: ./card.ts) with its clock. The scene calls `open(work)` when the rider has reached the thing and `leave()` when it rides away.
 * Keeping goes to the pouch by itself; `onKeep` is for the planet's own feed (source.keep) and for taking the thing out of the sky.
 */
export function usePlazaCard<W>(o: { planet: string; read: WorkReader<W>; onKeep?: (w: W) => void }): PlazaCard<W> & { pouch: number } {
  const ref = useRef(o); ref.current = o; const [pouch, setPouch] = useState(0);
  useEffect(() => setPouch(pouchCount()), []);
  const card = useMemo(() => createPlazaCard<W>({
    read: (w) => ref.current.read(w), rule: keepRuleOf(typeof window === 'undefined' ? '' : window.location.search), calm: typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    onKeep: (w) => { setPouch(keepInPouch(ref.current.read(w).id)); ref.current.onKeep?.(w); }, onBuy: (w) => { const r = ref.current.read(w); void onPurchase({ id: r.id, price: r.price }); },
    cue: (c) => playSe(({ open: 'appear', keep: 'confirm', away: 'swipe', buy: 'reward' } as const)[c]),
  }), [o.planet]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { let t = performance.now(); const id = window.setInterval(() => { const n = performance.now(); card.step(Math.min(400, n - t)); t = n; }, 80); return () => window.clearInterval(id); }, [card]);
  useSyncExternalStore(card.subscribe, card.version, () => 0);
  return useMemo(() => ({ ...card, pouch }), [card, pouch]);
}
