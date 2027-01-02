'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { playSe } from '@/lib/brushui/sound';
import { useKeyNav } from '@/lib/input/parity';
import { PaintedEmpty } from '@/components/sky/ui';
import { loadSeen, markSeen } from '@/lib/showtime/seen';
import { onPurchase } from '@/lib/work/sale';
import { keepInPouch } from '@/lib/planet/plaza/pouch';
import { canSit, createShow, type Show, type ShowPool } from '@/lib/planet/plaza/show';
import type { WorkReader } from '@/lib/planet/plaza/rules';

/** a sitting of Showtime with its clock; give `seated` when the planet's way of sitting down has finished, and leave when state().phase is 'exiting' */
export function useShow<W>(o: { works: ShowPool<W>; read: WorkReader<W>; now?: () => number; lengthOf?: (w: W) => number; onPlay?: (w: W) => void; onKeep?: (w: W) => void }): Show<W> {
  const ref = useRef(o); ref.current = o;
  const s = useMemo(() => createShow<W>({ works: o.works, read: o.read, now: o.now, lengthOf: o.lengthOf, seen: loadSeen, onPlay: (w) => { markSeen(loadSeen(), o.read(w).id); ref.current.onPlay?.(w); }, onKeep: (w) => { playSe('confirm'); keepInPouch(o.read(w).id); ref.current.onKeep?.(w); }, onBuy: (w) => { const r = o.read(w); playSe('reward'); void onPurchase({ id: r.id, price: r.price }); } }), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { let t = performance.now(); const id = window.setInterval(() => { const n = performance.now(); s.step(Math.min(1000, n - t)); t = n; }, 100), hid = () => s.pause(document.hidden, 'hidden'); document.addEventListener('visibilitychange', hid); return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', hid); }; }, [s]);
  useSyncExternalStore(s.subscribe, s.version, () => 0); return s;
}

/**
 * The touch layer of Showtime over the planet's own scene: tap = keep and next, swipe aside or up = next, swipe down = stand up; after a tap beside the work the icons show for 3 s (close, back / pause / next, the maker's home). No words.
 * The work itself is drawn by the planet: as `children` here, or in its 3D scene with `children` left out (then `hit` says whether a tap is on the work).
 */
export function PlazaShow<W>({ show, children, hit, onMaker, paper = '#fff8ec', ink = '#5a4668', edge = '#5a466822' }: { show: Show<W>; children?: (w: W, wrapped: boolean) => ReactNode; hit?: (x: number, y: number) => boolean; /** この人のところへ */ onMaker?: (w: W) => void; paper?: string; ink?: string; edge?: string }) {
  const w = show.now(), st = show.state(), box = useRef<HTMLDivElement>(null), d = useRef<{ id: number; x: number; y: number } | null>(null); const [ui, setUi] = useState(0), [on, setOn] = useState(false);
  useEffect(() => { if (!ui) return; setOn(true); const t = window.setTimeout(() => setOn(false), 3000); return () => window.clearTimeout(t); }, [ui]);
  const next = () => { playSe('swipe'); show.skip(); }; useKeyNav({ onEnter: () => show.tap(), onEsc: () => show.stand(), onDir: (k) => (k === 'down' ? show.stand() : k === 'left' ? show.back() : next()) });
  const up = (e: React.PointerEvent) => { const p = d.current; if (!p || p.id !== e.pointerId) return; d.current = null; const x = e.clientX - p.x, y = e.clientY - p.y; if (y > 70 && y > Math.abs(x) * 1.2) return show.stand(); if (Math.hypot(x, y) > 60) return next(); if (Math.hypot(x, y) > 12) return; const b = box.current?.getBoundingClientRect(); if (w && (hit ? hit(e.clientX, e.clientY) : !!b && e.clientX > b.left && e.clientX < b.right && e.clientY > b.top && e.clientY < b.bottom)) show.tap(); else setUi((n) => n + 1); };
  const b: CSSProperties = { width: 52, height: 52, borderRadius: 99, background: `${paper}ee`, border: `2px solid ${edge}`, display: 'grid', placeItems: 'center', padding: 0, pointerEvents: on ? 'auto' : 'none' }, line = { fill: 'none', stroke: ink, strokeWidth: 2.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }, stop = (e: React.PointerEvent) => e.stopPropagation();
  const icon = (label: string, path: string, act: () => void, extra?: CSSProperties) => <button key={label} data-ui aria-label={label} data-testid={`show-${label}`} onPointerDown={stop} onPointerUp={stop} onClick={() => { act(); setUi((n) => n + 1); }} style={{ ...b, ...extra }}><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden><path {...line} d={path} /></svg></button>;
  const paused = st.phase === 'paused';
  return (
    <div data-testid="plaza-show" data-phase={st.phase} onPointerDown={(e) => { if (!d.current) d.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; }} onPointerUp={up} onPointerCancel={() => { d.current = null; }} style={{ position: 'absolute', inset: 0, zIndex: 9, touchAction: 'none', userSelect: 'none' }}>
      {w && children && (st.phase === 'playing' || paused) ? <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none' }}><div ref={box}>{children(w, show.wrapped())}</div></div> : null}
      <div style={{ opacity: on ? 1 : 0, transition: 'opacity .3s', pointerEvents: 'none' }}>
        {icon('とじる', 'M7 7l10 10M17 7L7 17', () => show.stand(), { position: 'absolute', right: 14, top: 'max(14px, env(safe-area-inset-top))' })}
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(24px, env(safe-area-inset-bottom))', display: 'flex', justifyContent: 'center', gap: 12 }}>{icon('まえ', 'M15 5l-7 7 7 7', () => show.back())}{icon(paused ? 'つづける' : 'とめる', paused ? 'M8 5.5l11 6.5-11 6.5z' : 'M9 6v12M15 6v12', () => show.pause(!paused))}{icon('つぎ', 'M9 5l7 7-7 7', next)}{w && onMaker ? icon('この人のところへ', 'M4 12l8-6 8 6M6 11v8h12v-8M12 19v-4', () => onMaker(w)) : null}</div>
      </div>
    </div>
  );
}

/**
 * The seats of a planet: MY place's own (sofa, donut, record) and the one at each 推しの〜. `sit()` answers the works to play, or null when nothing there is fresh: then the calm line shows for a moment and nobody sits down, as on Jupiter. Put `note` over the scene.
 *   const seats = useSeats(read);   on a tap on a seat:  const pool = seats.sit({ oshi: worksOf(oshi) }, `${oshi.name}の木`);  if (pool) { sit the rider down; <PlazaShow> with useShow({ works: pool }) }
 */
export function useSeats<W>(read: WorkReader<W>): { sit(works: ShowPool<W>, /** 「〜は いま ねむっているみたい」 */ name?: string, now?: number): ShowPool<W> | null; note: ReactNode } {
  const [line, setLine] = useState<string | null>(null), t = useRef(0); useEffect(() => () => window.clearTimeout(t.current), []);
  return {
    sit(works, name, now = Date.now()) { if (canSit(works, read, now)) return works; setLine(name ? `${name}は いま ねむっているみたい` : 'いま ねむっているみたい'); window.clearTimeout(t.current); t.current = window.setTimeout(() => setLine(null), 2600); return null; },
    note: line ? <div data-testid="seat-note" role="status" onPointerDown={(e) => e.stopPropagation()} style={{ position: 'absolute', zIndex: 9, left: '50%', top: '38%', transform: 'translate(-50%,-50%)', borderRadius: 20, padding: '10px 16px', background: '#fffaf0', color: '#5a4668', fontWeight: 800, maxWidth: 'calc(100% - 48px)' }}><PaintedEmpty text={line} /></div> : null,
  };
}
