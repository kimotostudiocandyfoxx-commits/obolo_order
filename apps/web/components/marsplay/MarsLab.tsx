'use client';
// /lab/mars (QA): My Mars on the FAKE feed. ?animal=dog&color=sakura&look=normal ?manual=1 (window.__mars.step) ?stage=0..8 ?start=ride|watch|door ?calm=1 ?norider=1 ?tier=low|mid|high ?own=N (my films) ?inside=my|oshi-anime.. ?empty=1 ?plaza=<user id> (visit) ?cam=up,back,aimY,aimZ,fov ?k= (curve)
import { useMemo, useRef, type MutableRefObject } from 'react';
import { PROFILE_ANIMAL_IDS, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';
import { isLookId, type LookId } from '@/lib/profile/looksOverlay';
import { usePlazaPlanet } from '@/lib/planet/plaza/hooks';
import { fakeSource } from '@/lib/marsplay/fakeFeed';
import { MarsPlaza } from './MarsPlaza';

type Anchor = MutableRefObject<(() => { x: number; y: number; h: number } | null) | null>;
export default function MarsLab({ followers }: { followers?: (anchor: Anchor) => React.ReactNode }) {
  usePlazaPlanet('mars');
  const q = useMemo(() => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), []); const source = useMemo(() => fakeSource({ now: Date.now(), empty: q.get('empty') === '1', past: q.get('own') === null ? undefined : Number(q.get('own')) }), [q]); const anchor: Anchor = useRef(null);
  const animal = (PROFILE_ANIMAL_IDS as readonly string[]).includes(q.get('animal') ?? '') ? (q.get('animal') as ProfileAnimalId) : 'dog'; const colour: MemberColorId = isMemberColorId(q.get('color')) ? (q.get('color') as MemberColorId) : 'sakura'; const look = (isLookId(q.get('look')) ? q.get('look') : 'normal') as LookId;
  const s = q.get('start'), at = q.get('inside');
  return <MarsPlaza source={source} avatar={{ animal, colour, look }} manual={q.get('manual') === '1'} stage={q.get('stage') === null ? 8 : Number(q.get('stage'))} start={s === 'watch' || s === 'door' ? s : 'ride'} inside={at === '1' ? 'my' : at} calm={q.get('calm') === '1'} noRider={q.get('norider') === '1'} anchorRef={anchor}>{followers?.(anchor)}</MarsPlaza>;
}
