'use client';
// /lab/mars (QA): My Mars on the FAKE feed. ?animal=dog&color=sakura&look=normal ?manual=1 (window.__mars.step) ?stage=0..8 ?start=ride|watch|door ?theme=tent ?calm=1 ?norider=1 ?tier=low|mid|high ?own=N (past films) ?inside=1 ?empty=1 ?cam=up,back,aimY,aimZ,fov ?k= (curve)
import { useMemo, useRef, useState, type MutableRefObject } from 'react';
import { PROFILE_ANIMAL_IDS, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';
import { isLookId, type LookId } from '@/lib/profile/looksOverlay';
import { fakeSource } from '@/lib/marsplay/fakeFeed';
import { MarsPlay } from './MarsPlay';
import { MarsInterior } from './MarsInterior';

type Anchor = MutableRefObject<(() => { x: number; y: number; h: number } | null) | null>;
export default function MarsLab({ followers }: { followers?: (anchor: Anchor) => React.ReactNode }) {
  const q = useMemo(() => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), []); const source = useMemo(() => fakeSource({ empty: q.get('empty') === '1', past: q.get('own') === null ? undefined : Number(q.get('own')) }), [q]); const anchor: Anchor = useRef(null);
  const animal = (PROFILE_ANIMAL_IDS as readonly string[]).includes(q.get('animal') ?? '') ? (q.get('animal') as ProfileAnimalId) : 'dog'; const colour: MemberColorId = isMemberColorId(q.get('color')) ? (q.get('color') as MemberColorId) : 'sakura'; const look = (isLookId(q.get('look')) ? q.get('look') : 'normal') as LookId;
  const [inside, setInside] = useState(q.get('inside') === '1'); const [round, setRound] = useState(0); const s = q.get('start'); const start = round > 0 ? 'door' : s === 'watch' || s === 'door' ? s : 'ride';
  if (inside) return <MarsInterior source={source} onExit={() => { setInside(false); setRound((r) => r + 1); }} />;
  return <div style={{ position: 'fixed', inset: 0 }}><MarsPlay key={round} source={source} avatar={{ animal, colour, look }} manual={q.get('manual') === '1'} stage={q.get('stage') === null ? 8 : Number(q.get('stage'))} start={start} theme={q.get('theme') ?? undefined} reducedMotion={q.get('calm') === '1'} noRider={q.get('norider') === '1'} onHouse={() => setInside(true)} anchorRef={anchor} />{followers?.(anchor)}</div>;
}
