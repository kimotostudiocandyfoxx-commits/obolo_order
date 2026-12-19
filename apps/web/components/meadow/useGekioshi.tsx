'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { MeadowState } from '@/lib/meadow/world';
import type { MeadowView } from './MeadowCanvas';
import { currentPlanet } from '@/lib/planet/current';
import { gekiConfigOf, gekiFlag } from '@/lib/gekioshi/config';
import { createGekiMachine, type GekiPhase } from '@/lib/gekioshi/machine';
import { loadInbox, recordCollect, resolveWork, runRecords, sortable, toShowItem } from '@/lib/gekioshi/inbox';
import type { GekiRuntime } from '@/lib/gekioshi/runtime';
import { playPop, playStrain, playTired, playTransform } from '@/lib/gekioshi/sound';
import { friendNameOf, friendPriceOf, workNo, workSrcOf, workTitleOf } from '@/lib/meadow/cutinWork';
import { dropKept, syncKept } from '@/lib/sky/kept';
import { onPurchase } from '@/lib/work/sale';
import type { SortingSpec } from '@/components/showtime/Showtime';
import { BluenaMark } from '@/components/bluena/BluenaMark';
import { setHandle } from '@/lib/debugHandle';

/**
 * 激推しモード wiring for the plaza lab (design/spec/gekioshi.md): the machine + runtime for the canvas, the press-on-the-hero input (long press / key G),
 * the collect record (Bluena inbox, run id, viaGekioshi), the sorting spec for Showtime, and the DOM overlay (strain ring, count chip, edge streaks).
 * Default OFF: with no `?gekioshi=1` (or on a planet without the block, or in someone else's plaza) it returns an inert object and renders nothing.
 */
const INK = '#6b4a2e';
const PAPER = '#fff6de';
const RAINBOW = ['#ff9fb8', '#ffc58f', '#ffe48a', '#a8e6b0', '#9edcff', '#c3b0ff'];

export type GekiApi = {
  on: boolean;
  runtime: GekiRuntime | null;
  /** a run is going (transformed / ending): taps, doors and the sofa are off */
  active: () => boolean;
  /** a finger went down at (x, y): true when it is a press on the hero (the strain starts; the hero must not walk toward the finger) */
  pressDown: (x: number, y: number) => boolean;
  /** the finger travelled / lifted / was cancelled */
  pressEnd: () => void;
  sorting: SortingSpec | undefined;
  /** Showtime stood up (or sorting is over) */
  sortingOver: () => void;
  overlay: React.ReactNode;
};
const OFF: GekiApi = { on: false, runtime: null, active: () => false, pressDown: () => false, pressEnd: () => undefined, sorting: undefined, sortingOver: () => undefined, overlay: null };

export function useGekioshi(o: { enabled: boolean; st: MeadowState; view: React.MutableRefObject<MeadowView | null>; busy: boolean; sit: (v: boolean) => void; clearSeat: () => void; uiK: number }): GekiApi {
  const { st, view, busy } = o;
  const search = typeof window === 'undefined' ? '' : window.location.search;
  const on = o.enabled && gekiFlag(search) && !!currentPlanet().gekioshi;
  const stRef = useRef(st);
  stRef.current = st;
  const [phase, setPhase] = useState<GekiPhase>('idle');
  const [sortRun, setSortRun] = useState<string | null>(null);
  const runtime = useMemo<GekiRuntime | null>(() => {
    if (!on) return null;
    const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const cfg = gekiConfigOf(currentPlanet().gekioshi?.look, window.location.search);
    const machine = createGekiMachine(cfg, {
      reduced,
      onPhase: (next, prev) => {
        setPhase(next);
        if (next === 'transformed') playTransform();
        if (next === 'ending' && prev === 'transformed') playTired();
      },
    });
    return {
      machine, cfg, reduced,
      onCollect: (f, step, count) => {
        const runId = machine.state.runId, now = Date.now();
        const fr = stRef.current.friends.find((x) => x.id === f.id);
        const n = workNo(f.id, f.who), price = friendPriceOf(f.id, f.who), workId = `${currentPlanet().id}-f${f.id}-${runId}`;
        recordCollect({ workId, runId, friendId: f.id, who: f.who, authorName: friendNameOf(f.who), title: workTitleOf(n), image: workSrcOf(n), price, collectedAt: now + (fr ? 0 : 0) });
        // a for-sale work is never taken into Bluena by the mode: it waits as `pending` for the sorting step
        if (!(price != null && price > 0)) syncKept('geki', [workId]);
        playPop(step);
      },
    };
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  const m = runtime?.machine ?? null;

  // the run is over (time / works): the Bluena sofa, unconditionally, with exactly this run's works to sort
  useEffect(() => {
    if (!m || phase !== 'sorting') return;
    const runId = m.state.runId;
    if (!sortable(loadInbox(), runId).length) return void m.sortingDone();
    setSortRun(runId);
    o.clearSeat();
    o.sit(true);
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const sorting = useMemo<SortingSpec | undefined>(() => {
    if (!sortRun) return undefined;
    const items = sortable(loadInbox(), sortRun).map(toShowItem);
    const drop = (id: string) => {
      const r = resolveWork(sortRun, id, 'drop');
      if (r?.status === 'dropped') dropKept('geki', id);
    };
    return {
      items,
      onKeep: (it) => void resolveWork(sortRun, it.id, 'keep'),
      onDrop: (it) => drop(it.id),
      onBuy: async (it) => {
        // explicit action only (the card's chip); the mock purchase hook resolves true
        if (await onPurchase({ id: it.id, price: it.price })) {
          const r = resolveWork(sortRun, it.id, 'buy');
          if (r?.status === 'bought') syncKept('geki', [it.id]);
        }
      },
    };
  }, [sortRun]);

  // ---- input: a press on the hero
  const press = useRef(false);
  const api = useMemo<Pick<GekiApi, 'pressDown' | 'pressEnd'>>(() => ({
    pressDown: (x, y) => {
      if (!m || press.current || m.state.phase !== 'idle') return false;
      const h = view.current?.obstacles().hero;
      if (!h) return false;
      const pad = 10;
      // the hero's box (the lab's obstacle rect is generous: use its inner ~70 %)
      const cx = h.x + h.w / 2, cy = h.y + h.h / 2, hw = (h.w * 0.7) / 2 + pad, hh = (h.h * 0.8) / 2 + pad;
      if (Math.abs(x - cx) > hw || Math.abs(y - cy) > hh) return false;
      if (!m.press()) return false;
      press.current = true;
      return true;
    },
    pressEnd: () => { if (press.current) (press.current = false), m?.release(); },
  }), [m, view]);
  // keyboard parity: hold G for the whole hold time (a key repeat is ignored)
  useEffect(() => {
    if (!m || busy) return;
    const dn = (e: KeyboardEvent) => { if ((e.key === 'g' || e.key === 'G') && !e.repeat && !e.metaKey && !e.ctrlKey && !(e.target as HTMLElement | null)?.closest?.('input,textarea') && m.state.phase === 'idle' && m.press()) press.current = true; };
    const up = (e: KeyboardEvent) => { if ((e.key === 'g' || e.key === 'G') && press.current) (press.current = false), m.release(); };
    window.addEventListener('keydown', dn);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', dn); window.removeEventListener('keyup', up); };
  }, [m, busy]);
  // the strain's soft sound while the hold builds (one wobble per ~0.45 s)
  useEffect(() => {
    if (!m) return;
    const id = window.setInterval(() => { if (m.state.phase === 'bracing') playStrain(m.holdProgress()); }, 450);
    return () => window.clearInterval(id);
  }, [m]);
  // debug handle (?debug=1): window.__geki for the lab checks
  useEffect(() => (m ? setHandle('__geki', { machine: m, cfg: runtime!.cfg, inbox: loadInbox, runRecords }) : undefined), [m]); // eslint-disable-line react-hooks/exhaustive-deps
  // leaving the plaza (inside / seated for another reason) ends a run where it is
  useEffect(() => () => m?.abort(), [m]);

  const out = useMemo<GekiApi>(() => (!runtime || !m ? OFF : {
    on: true, runtime, active: () => m.active(), ...api, sorting,
    sortingOver: () => { m.sortingDone(); setSortRun(null); },
    overlay: null,
  }), [runtime, m, api, sorting]);
  return runtime && m ? { ...out, overlay: <GekiHud runtime={runtime} view={view} uiK={o.uiK} phase={phase} /> } : OFF;
}

/** the painted overlay: the strain ring on the hero, the count chip beside the Bluena pouch (number only, its rim = the time left), slow edge streaks */
function GekiHud({ runtime, view, uiK, phase }: { runtime: GekiRuntime; view: React.MutableRefObject<MeadowView | null>; uiK: number; phase: GekiPhase }) {
  const { machine: m, cfg, reduced } = runtime;
  const ring = useRef<HTMLDivElement>(null);
  const arc = useRef<SVGCircleElement>(null);
  const chip = useRef<HTMLDivElement>(null);
  const num = useRef<HTMLSpanElement>(null);
  const lastN = useRef(-1);
  useEffect(() => {
    let raf = 0;
    const R = 38, C = 2 * Math.PI * R;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const s = m.state;
      const hp = m.holdProgress();
      const r = ring.current;
      if (r) {
        const showRing = s.pressing && s.held > cfg.strainMs / 1000 * 0.6 && s.phase !== 'transformed';
        r.style.opacity = showRing ? '1' : '0';
        if (showRing) {
          // right above the hero's head (the lab's hero rect: its top edge is the head's top)
          const h = view.current?.obstacles().hero;
          if (h) r.style.transform = `translate(${h.x + h.w / 2 - R - 6}px, ${h.y + h.h * 0.06 - R * 2 - 6}px) scale(${0.9 + 0.1 * Math.min(1, hp * 3)})`;
          arc.current?.setAttribute('stroke-dasharray', `${C * hp} ${C}`);
        }
      }
      const c = chip.current;
      if (c) {
        const on = s.phase === 'transformed' || s.phase === 'ending';
        c.style.opacity = on ? '1' : '0';
        c.style.transform = on ? 'scale(1)' : 'scale(0.6)';
        const left = Math.max(0, 1 - s.elapsed / cfg.maxSec);
        c.style.background = `conic-gradient(#f4a98a ${left * 360}deg, #f1e3c3 0)`;
        if (num.current && s.count !== lastN.current) {
          lastN.current = s.count;
          num.current.textContent = String(s.count);
          if (!reduced) (num.current.parentElement as HTMLElement).animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 180, easing: 'ease-out' });
        }
      }
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [m, cfg, view, uiK, reduced]);
  const streaks = phase === 'transformed' || phase === 'ending';
  const sz = Math.max(56, 44 * uiK) * 0.9;
  return (
    <div aria-hidden data-testid="geki-hud" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 4 }}>
      <style>{'@keyframes gk-drift{from{transform:translateY(-6%)}to{transform:translateY(6%)}}@media (prefers-reduced-motion: reduce){[data-gk-streak]{animation:none!important}}'}</style>
      {/* the strain ring: fills while the press is held on the hero */}
      <div ref={ring} data-testid="geki-ring" style={{ position: 'absolute', left: 0, top: 0, width: 88, height: 88, opacity: 0, transition: 'opacity .15s', willChange: 'transform' }}>
        <svg width="88" height="88" viewBox="0 0 88 88">
          <circle cx="44" cy="44" r="38" fill="#fff6dedd" stroke="#f1e3c3" strokeWidth="9" />
          <circle ref={arc} cx="44" cy="44" r="38" fill="none" stroke="#f4a98a" strokeWidth="9" strokeLinecap="round" strokeDasharray="0 400" transform="rotate(-90 44 44)" />
          <path d="M30 50c4-14 10-14 14-3 4-11 10-11 14 3-6 6-22 6-28 0z" fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        </svg>
      </div>
      {/* the count: icon + number only, right of the Bluena pouch; the rim is the time left (a painted ring, no text) */}
      <div ref={chip} data-testid="geki-chip" style={{ position: 'absolute', left: `calc(12px + ${Math.max(56, 44 * uiK)}px + 10px)`, top: 'max(12px, env(safe-area-inset-top))', height: sz, minWidth: sz * 1.5, padding: 5, borderRadius: 99, opacity: 0, transition: 'opacity .25s, transform .25s', background: '#f1e3c3', boxShadow: '0 2px 0 #d9c49a' }}>
        <div style={{ height: '100%', borderRadius: 99, background: PAPER, display: 'flex', alignItems: 'center', gap: 6, padding: '0 12px 0 8px', color: INK, font: `900 ${Math.round(20 * uiK)}px system-ui` }}>
          <BluenaMark size={sz * 0.55} />
          <span ref={num}>0</span>
        </div>
      </div>
      {/* edge streaks: slow, flat rainbow brush strokes down both sides (no flashing; still with reduced motion) */}
      {streaks && [0, 1].map((side) => (
        <svg key={side} data-gk-streak style={{ position: 'absolute', top: '-8%', height: '116%', width: 34, [side ? 'right' : 'left']: 0, opacity: 0.6, animation: reduced ? undefined : `gk-drift ${3.6 + side}s ease-in-out ${side ? 'alternate' : 'alternate-reverse'} infinite` }} viewBox="0 0 34 400" preserveAspectRatio="none">
          {RAINBOW.map((c, i) => <path key={c} d={`M${side ? 32 - i * 4.6 : 2 + i * 4.6} 0 C${side ? 18 : 16} 100 ${side ? 30 : 4} 200 ${side ? 22 : 12} 400`} stroke={c} strokeWidth="4.4" fill="none" strokeLinecap="round" />)}
        </svg>
      ))}
    </div>
  );
}
