'use client';

import { useEffect } from 'react';
import { PlazaShow, useShow } from '@/components/planet/plaza/PlazaShow';
import type { Show, ShowPool } from '@/lib/planet/plaza/show';
import type { RadioOrb } from '@/lib/venus/types';
import { readOrb } from './VenusPlay';
import { Cookie, FONT, INK, LINE } from './ui';

/** a programme's taste in Showtime (s) */
const TASTE_S = 15;
/** Showtime on Venus: the visitor lies on the rug or in a donut and looks into the painted sky; the coming programmes bob there as cookies (drawn by the scene), the one that plays comes down to the middle and turns. Rules and touches are the shared ones: tap = keep and next, swipe aside = next, swipe down = stand up */
export function VenusShow({ pool, bind, onKeep, onMaker, onOut }: { pool: ShowPool<RadioOrb>; bind: (s: Show<RadioOrb>) => void; onKeep: (o: RadioOrb) => void; onMaker?: (o: RadioOrb) => void; onOut: () => void }) {
  const s = useShow<RadioOrb>({ works: pool, read: readOrb, onKeep, lengthOf: (o) => Math.min(TASTE_S, o.durationSec) * 1000 }); bind(s);
  useEffect(() => { const t = window.setTimeout(() => s.seated(), 250); return () => window.clearTimeout(t); }, [s]);
  const phase = s.state().phase; useEffect(() => { if (phase === 'exiting') onOut(); }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  return <PlazaShow show={s} onMaker={onMaker} paper="#fffaf2" ink={INK} edge={LINE}>{(o) => (
    <div key={o.workId} data-vn-come style={{ textAlign: 'center', color: INK, fontFamily: FONT, animation: 'vn-come .9s cubic-bezier(.2,.9,.3,1) both' }}>
      <style>{'@keyframes vn-come{from{transform:translateY(-190px) scale(.28);opacity:.5}to{transform:none;opacity:1}}@media (prefers-reduced-motion: reduce){[data-vn-come]{animation:none!important}}'}</style>
      <Cookie genre={o.genre} size={196} spin />
      <div style={{ display: 'table', margin: '14px auto 0', maxWidth: 260, padding: '8px 20px', borderRadius: 999, background: 'rgba(255,250,242,0.9)', border: `2px solid ${LINE}` }}><div style={{ fontSize: 17, fontWeight: 800 }}>{o.title}</div><div style={{ fontSize: 12, opacity: 0.8 }}>{o.author.displayName}</div></div>
    </div>
  )}</PlazaShow>;
}
