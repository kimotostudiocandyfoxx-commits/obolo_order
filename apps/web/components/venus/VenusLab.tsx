'use client';
// /lab/venus (QA): My Hall of Venus on the FAKE radio feed. ?animal=dog&color=sakura&look=normal  ?manual=1 (window.__venus.step drives time)  ?stage=0..8 (My Hall growth)  ?start=ride|bowl|lie  ?calm=1  ?norider=1  ?tier=low|mid|high  ?followers=1  ?inside=1 (the house inside, ?own=N past works)  ?player=1 (the radio player, fake clock: window.__radio)
import { useMemo, useRef, useState, type MutableRefObject } from 'react';
import { PROFILE_ANIMAL_IDS, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';
import { isLookId, type LookId } from '@/lib/profile/looksOverlay';
import { fakeSource } from '@/lib/venus/fakeFeed';
import { VenusPlay } from './VenusPlay';
import { VenusInterior } from './VenusInterior';
import { VenusOshiRoom } from './VenusOshiRoom';
import { usePlazaPlanet } from '@/lib/planet/plaza/hooks';
import { BrushArrival } from '@/components/moon3d/BrushArrival';
import { usePlazaVisit } from '@/lib/planet/plaza/usePlazaVisit';
import { PlazaVisitLayer } from '@/components/planet/plaza/PlazaHud';
import { VENUS_GENRES, type VenusGenreId } from '@/lib/venus/config';
import { RadioPlayer } from './RadioPlayer';
import { createFakeEngine, type KV } from '@/lib/venus/radioResume';

export default function VenusLab({ followers }: { followers?: (anchor: MutableRefObject<(() => { x: number; y: number; h: number } | null) | null>) => React.ReactNode }) {
  usePlazaPlanet('venus'); const visit = usePlazaVisit('venus');
  const q = useMemo(() => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), []);
  const animal = (PROFILE_ANIMAL_IDS as readonly string[]).includes(q.get('animal') ?? '') ? (q.get('animal') as ProfileAnimalId) : 'dog';
  const colour: MemberColorId = isMemberColorId(q.get('color')) ? (q.get('color') as MemberColorId) : 'sakura';
  const look: LookId = isLookId(q.get('look')) ? (q.get('look') as LookId) : ('normal' as LookId);
  const source = useMemo(() => fakeSource({ empty: q.get('empty') === '1', past: q.get('own') === null ? 24 : Number(q.get('own')) }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [inside, setInside] = useState(q.get('inside') === '1'); const [round, setRound] = useState(0);
  const oq = VENUS_GENRES.find((g) => g.id === q.get('oshiroom'))?.id ?? null; const [oshi, setOshi] = useState<VenusGenreId | null>(oq); /* ?oshiroom=fan opens a favourite's painted room directly */
  const anchor = useRef<(() => { x: number; y: number; h: number } | null) | null>(null);
  const startQ = q.get('start') === 'bowl' || q.get('start') === 'lie' || q.get('start') === 'door' ? (q.get('start') as 'bowl' | 'lie' | 'door') : 'ride'; const start = round > 0 ? 'door' : startQ;
  const engine = useMemo(() => createFakeEngine(Number(q.get('dur') ?? 1800)), []); // eslint-disable-line react-hooks/exhaustive-deps
  const kv = useMemo((): KV => { try { return window.localStorage; } catch { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; } }, []);
  if (q.get('player') === '1') return <div style={{ position: 'fixed', inset: 0 }}><RadioPlayer workId={q.get('work') ?? 'lab-radio-1'} title="ねむれない夜に" genreWord="深夜ラジオ" engine={engine} kv={kv} /></div>;
  if (oshi) return <div style={{ position: 'fixed', inset: 0 }}><VenusOshiRoom source={source} genre={oshi} manual={q.get('manual') === '1'} onExit={() => { setOshi(null); setRound((r) => r + 1); }} /></div>;
  if (inside) return <div style={{ position: 'fixed', inset: 0 }}><VenusInterior source={source} manual={q.get('manual') === '1'} reducedMotion={q.get('calm') === '1'} onExit={() => { setInside(false); setRound((r) => r + 1); }} /></div>;
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <VenusPlay key={`${round}-${visit.at ?? 'me'}`} visit={visit} onHouse={() => setInside(true)} onOshiHouse={(g) => setOshi(g)} source={source} avatar={{ animal, colour, look }} manual={q.get('manual') === '1'} stage={visit.stage ?? (q.get('stage') === null ? 8 : Number(q.get('stage')))} start={start} reducedMotion={q.get('calm') === '1'} noRider={q.get('norider') === '1'} anchorRef={anchor} />
      {followers?.(anchor)}
      <BrushArrival planet="venus" />
      <PlazaVisitLayer planet="venus" v={visit} />
    </div>
  );
}
