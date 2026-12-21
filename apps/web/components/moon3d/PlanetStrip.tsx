'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { PLANET_SLOTS, LOCKED_TOAST, settle, planetSlot } from '@/lib/bluena/planetView';
import { LETTER_FONT, TAG, smoothPath, tagOutline } from '@/lib/bluena/shelfStyle';

/**
 * The planet strip of the seated dome (owner 2026-12-21): eight painted planet discs at the bottom, swipeable with snap; the one in the centre (a gold-hairline selector ring) is the chosen view.
 * The Moon (first) is the 'all' view. A locked planet shows a small lock and '？', cannot be chosen (tap / swipe onto it: 'まだ いけないよ' and the strip settles back). The icons grow toward the centre.
 * Flat painted discs with bands (no dot sprites), consistent with each planet's own colour.
 */
const ITEM = 54, GAP = 10, STEP = ITEM + GAP;
export function PlanetDisc({ id, size, locked }: { id: string; size: number; locked?: boolean }) {
  const c = planetSlot(id)?.color ?? '#cfc8e6', ink = '#4a3a5c';
  const uid = useMemo(() => `pc${id}${Math.round(size)}`, [id, size]);
  return (
    <svg width={size} height={size} viewBox="-30 -30 60 60" aria-hidden style={{ display: 'block', filter: locked ? 'grayscale(0.75) brightness(0.62)' : undefined }}>
      <clipPath id={uid}><circle r="24" /></clipPath>
      <g clipPath={`url(#${uid})`}>
        <rect x="-30" y="-30" width="60" height="60" fill={c} />
        {id === 'moon' && <><circle cx="-9" cy="-8" r="6" fill="rgba(110,92,150,.28)" /><circle cx="9" cy="6" r="8.5" fill="rgba(110,92,150,.24)" /><circle cx="-5" cy="13" r="4" fill="rgba(110,92,150,.26)" /><circle cx="12" cy="-12" r="3.6" fill="rgba(110,92,150,.26)" /></>}
        {(id === 'jupiter' || id === 'saturn') && [-14, -3, 9, 18].map((y, i) => <rect key={y} x="-30" y={y} width="60" height={i % 2 ? 4 : 6} fill="rgba(176,112,72,.55)" transform="rotate(-6)" />)}
        {id === 'jupiter' && <ellipse cx="8" cy="5" rx="6" ry="3.6" fill="rgba(160,60,40,.6)" />}
        {id === 'mercury' && <><circle cx="-8" cy="-6" r="6" fill="rgba(90,104,150,.5)" /><circle cx="9" cy="6" r="8" fill="rgba(90,104,150,.45)" /><circle cx="-4" cy="14" r="4" fill="rgba(90,104,150,.5)" /></>}
        {!['moon', 'jupiter', 'mercury', 'saturn'].includes(id) && [-12, 2, 14].map((y) => <rect key={y} x="-30" y={y} width="60" height="5" fill="rgba(60,50,90,.28)" />)}
        <circle cx="10" cy="9" r="30" fill="rgba(10,6,40,.2)" /><circle r="24" fill="none" stroke="rgba(0,0,0,0)" />
      </g>
      <circle r="24" fill="none" stroke={ink} strokeWidth="2.4" />
      {locked && <g><rect x="-7" y="-2" width="14" height="11" rx="2.4" fill="#f3e6c6" stroke={ink} strokeWidth="1.8" /><path d="M-4 -2V-6a4 4 0 0 1 8 0V-2" fill="none" stroke={ink} strokeWidth="1.8" strokeLinecap="round" /></g>}
    </svg>
  );
}

export function PlanetStrip({ value, onChange, reduced = false }: { value: string; onChange: (id: string) => void; reduced?: boolean }) {
  const sc = useRef<HTMLDivElement>(null), tm = useRef<number | null>(null), progScroll = useRef(false);
  const [pos, setPos] = useState(() => Math.max(0, PLANET_SLOTS.findIndex((p) => p.id === value)));
  const [toast, setToast] = useState('');
  const valueRef = useRef(value); valueRef.current = value;
  const idxOf = (id: string) => Math.max(0, PLANET_SLOTS.findIndex((p) => p.id === id));
  const evaluate = () => {
    const e = sc.current; if (!e) return;
    const i = Math.max(0, Math.min(PLANET_SLOTS.length - 1, Math.round(e.scrollLeft / STEP))), s = settle(PLANET_SLOTS[i].id, valueRef.current);
    if (s.locked) { setToast(LOCKED_TOAST); goto(idxOf(valueRef.current)); } else if (s.id !== valueRef.current) onChange(s.id);
  };
  const goto = (i: number, smooth = true) => { const e = sc.current; if (!e) return; progScroll.current = true; e.scrollTo({ left: i * STEP, behavior: smooth && !reduced ? 'smooth' : 'auto' }); window.setTimeout(() => { progScroll.current = false; if (smooth) evaluate(); }, smooth && !reduced ? 480 : 50); };
  useEffect(() => { goto(idxOf(value), false); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(''), 1700); return () => window.clearTimeout(t); }, [toast]);
  const onScroll = () => {
    const e = sc.current; if (!e) return;
    setPos(e.scrollLeft / STEP);
    if (tm.current) window.clearTimeout(tm.current);
    tm.current = window.setTimeout(() => { if (!progScroll.current) evaluate(); }, 140);
  };
  const plate = useMemo(() => smoothPath(tagOutline(77, 330, 78, 39, 1.6, 12)), []);
  return (
    <div data-planet-strip style={{ position: 'absolute', left: '50%', bottom: 12, transform: 'translateX(-50%)', width: 'min(330px, calc(100% - 150px))', height: 78, zIndex: 19, fontFamily: LETTER_FONT }}>
      <svg aria-hidden viewBox="0 0 330 78" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none' }}>
        <path d={plate} transform="translate(2 3)" fill="rgba(4,4,22,.5)" /><path d={plate} fill="rgba(16,14,48,.86)" stroke="#c9a24a" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeOpacity=".9" />
      </svg>
      <div ref={sc} onScroll={onScroll} style={{ position: 'absolute', inset: 0, overflowX: 'auto', overflowY: 'hidden', display: 'flex', gap: GAP, alignItems: 'center', paddingInline: `calc(50% - ${ITEM / 2}px)`, scrollSnapType: 'x mandatory', scrollbarWidth: 'none', overscrollBehaviorX: 'contain', touchAction: 'pan-x', WebkitOverflowScrolling: 'touch' }}>
        {PLANET_SLOTS.map((p, i) => {
          const d = Math.abs(i - pos), sz = Math.round(ITEM * (0.72 + 0.28 * Math.max(0, 1 - d)));
          return (
            <button key={p.id} data-planet={p.id} data-locked={p.released ? 0 : 1} aria-label={p.released ? p.nameJa : 'まだ いけない'} onClick={() => { if (!p.released) { setToast(LOCKED_TOAST); return; } goto(i); }} style={{ flex: 'none', width: ITEM, height: ITEM, border: 'none', background: 'none', padding: 0, cursor: 'pointer', scrollSnapAlign: 'center', display: 'grid', placeItems: 'center', touchAction: 'pan-x', WebkitTapHighlightColor: 'transparent', opacity: p.released ? 1 : 0.8 }}>
              <PlanetDisc id={p.id} size={sz} locked={!p.released} />
            </button>
          );
        })}
      </div>
      <svg aria-hidden viewBox="-40 -40 80 80" style={{ position: 'absolute', left: '50%', top: '50%', width: ITEM + 18, height: ITEM + 18, transform: 'translate(-50%,-50%)', pointerEvents: 'none' }}>
        <circle r="35" fill="none" stroke="#c9a24a" strokeWidth="2.6" strokeDasharray="70 8 30 9 58 7" strokeLinecap="round" /><circle r="38" fill="none" stroke="#f6ecd2" strokeOpacity=".55" strokeWidth="1.2" />
      </svg>
      {toast && <div data-planet-toast style={{ position: 'absolute', left: '50%', bottom: 86, transform: 'translateX(-50%)', background: TAG.paper, color: TAG.outline, fontSize: 14, fontWeight: 700, padding: '8px 16px', borderRadius: 18, boxShadow: `0 3px 0 ${TAG.outline}33`, whiteSpace: 'nowrap' }}>{toast}</div>}
    </div>
  );
}
