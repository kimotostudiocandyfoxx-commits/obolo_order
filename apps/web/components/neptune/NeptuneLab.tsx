'use client';
// /lab/neptune (QA): My Neptune on the FAKE game feed. ?animal=dog&color=sakura&look=normal  ?manual=1 (window.__neptune.step drives time)  ?stage=0..8 (My Bubble growth)  ?start=swim|dock|door  ?calm=1  ?norider=1  ?tier=low|mid|high  ?own=N  ?empty=1
import { useMemo, useRef, type MutableRefObject } from 'react';
import { PROFILE_ANIMAL_IDS, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';
import { isLookId, type LookId } from '@/lib/profile/looksOverlay';
import { fakeSource } from '@/lib/neptune/fakeFeed';
import { NeptunePlay } from './NeptunePlay';
import { BrushArrival } from '@/components/moon3d/BrushArrival';
import { usePlazaPlanet } from '@/lib/planet/plaza/hooks';
import { usePlazaVisit } from '@/lib/planet/plaza/usePlazaVisit';
import { PlazaVisitLayer } from '@/components/planet/plaza/PlazaHud';

export default function NeptuneLab({ followers }: { followers?: (anchor: MutableRefObject<(() => { x: number; y: number; h: number } | null) | null>) => React.ReactNode }) {
  usePlazaPlanet('neptune'); const visit = usePlazaVisit('neptune');
  const q = useMemo(() => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), []);
  const animal = (PROFILE_ANIMAL_IDS as readonly string[]).includes(q.get('animal') ?? '') ? (q.get('animal') as ProfileAnimalId) : 'dog';
  const colour: MemberColorId = isMemberColorId(q.get('color')) ? (q.get('color') as MemberColorId) : 'sakura';
  const look: LookId = isLookId(q.get('look')) ? (q.get('look') as LookId) : ('normal' as LookId);
  const source = useMemo(() => fakeSource({ empty: q.get('empty') === '1', past: q.get('own') === null ? 24 : Number(q.get('own')) }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const anchor = useRef<(() => { x: number; y: number; h: number } | null) | null>(null);
  const start = q.get('start') === 'dock' || q.get('start') === 'door' ? (q.get('start') as 'dock' | 'door') : 'swim';
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <NeptunePlay key={visit.at ?? 'me'} visit={visit} source={source} avatar={{ animal, colour, look }} manual={q.get('manual') === '1'} stage={visit.at ? visit.stage ?? 0 : q.get('stage') === null ? 8 : Number(q.get('stage'))} start={start} reducedMotion={q.get('calm') === '1'} noRider={q.get('norider') === '1'} anchorRef={anchor} />
      {followers?.(anchor)}
      <BrushArrival planet="neptune" />
      <PlazaVisitLayer planet="neptune" v={visit} />
    </div>
  );
}
