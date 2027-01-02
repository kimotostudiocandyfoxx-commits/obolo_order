'use client';
// /lab/pluto (QA): My Library of Pluto on the FAKE book feed. ?animal=dog&color=sakura&look=normal  ?manual=1 (window.__pluto.step drives time)  ?stage=0..8 (My Library growth)  ?start=ride|nook|door  ?calm=1  ?norider=1  ?tier=low|mid|high  ?own=N (past works)  ?inside=1  ?empty=1
import { useMemo, useRef, useState, type MutableRefObject } from 'react';
import { PROFILE_ANIMAL_IDS, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';
import { isLookId, type LookId } from '@/lib/profile/looksOverlay';
import { fakeSource } from '@/lib/pluto/fakeFeed';
import { usePlazaPlanet } from '@/lib/planet/plaza/hooks';
import { PlutoPlay } from './PlutoPlay';
import { PlutoInterior } from './PlutoInterior';

export default function PlutoLab({ followers }: { followers?: (anchor: MutableRefObject<(() => { x: number; y: number; h: number } | null) | null>) => React.ReactNode }) {
  usePlazaPlanet('pluto');
  const q = useMemo(() => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), []);
  const animal = (PROFILE_ANIMAL_IDS as readonly string[]).includes(q.get('animal') ?? '') ? (q.get('animal') as ProfileAnimalId) : 'dog';
  const colour: MemberColorId = isMemberColorId(q.get('color')) ? (q.get('color') as MemberColorId) : 'sakura';
  const look: LookId = isLookId(q.get('look')) ? (q.get('look') as LookId) : ('normal' as LookId);
  const source = useMemo(() => fakeSource({ empty: q.get('empty') === '1', past: q.get('own') === null ? 24 : Number(q.get('own')) }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [inside, setInside] = useState<string | null>(q.get('inside') === '1' ? 'my' : q.get('inside')); const [round, setRound] = useState(0);
  const anchor = useRef<(() => { x: number; y: number; h: number } | null) | null>(null);
  const startQ = q.get('start') === 'nook' || q.get('start') === 'door' ? (q.get('start') as 'nook' | 'door') : 'ride'; const start = round > 0 ? 'door' : startQ;
  if (inside) return <PlutoInterior source={source} site={inside} onExit={() => { setInside(null); setRound((r) => r + 1); }} />;
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <PlutoPlay key={round} onHouse={() => setInside('my')} onEnter={(id) => setInside(id)} source={source} avatar={{ animal, colour, look }} manual={q.get('manual') === '1'} stage={q.get('stage') === null ? 8 : Number(q.get('stage'))} start={start} reducedMotion={q.get('calm') === '1'} noRider={q.get('norider') === '1'} anchorRef={anchor} />
      {followers?.(anchor)}
    </div>
  );
}
