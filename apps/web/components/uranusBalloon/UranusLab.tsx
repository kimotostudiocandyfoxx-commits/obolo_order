'use client';
// /lab/uranus-balloon (QA): My Uranus on the FAKE feed. ?bati=top|saucer ?animal=dog&color=sakura&look=normal ?manual=1 (window.__uranus.step) ?stage=0..8 ?start=ride|nook|door ?calm=1 ?norider=1 ?tier=low|mid|high ?own=N (past works) ?inside=my | oshi-food ... (1 = my) ?empty=1 ?cam=up,back,aimY,aimZ,fov
import { useMemo, useRef, useState, type MutableRefObject } from 'react';
import { PROFILE_ANIMAL_IDS, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';
import { isLookId, type LookId } from '@/lib/profile/looksOverlay';
import { fakeSource } from '@/lib/uranusBalloon/works';
import { usePlazaPlanet } from '@/lib/planet/plaza/hooks';
import { UranusPlay } from './UranusPlay';
import { UranusInterior } from './UranusInterior';

type Anchor = MutableRefObject<(() => { x: number; y: number; h: number } | null) | null>;
export default function UranusLab({ followers }: { followers?: (anchor: Anchor) => React.ReactNode }) {
  usePlazaPlanet('uranus');
  const q = useMemo(() => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), []); const source = useMemo(() => fakeSource({ empty: q.get('empty') === '1', past: q.get('own') === null ? undefined : Number(q.get('own')) }), [q]); const anchor: Anchor = useRef(null);
  const animal = (PROFILE_ANIMAL_IDS as readonly string[]).includes(q.get('animal') ?? '') ? (q.get('animal') as ProfileAnimalId) : 'dog'; const colour: MemberColorId = isMemberColorId(q.get('color')) ? (q.get('color') as MemberColorId) : 'sakura'; const look = (isLookId(q.get('look')) ? q.get('look') : 'normal') as LookId;
  const [inside, setInside] = useState<string | null>(() => { const v = q.get('inside'); return v === '1' ? 'my' : v; }); const [round, setRound] = useState(0), [from, setFrom] = useState<string | undefined>(q.get('at') ?? undefined); const s = q.get('start'); const start = round > 0 ? (from === 'my' ? 'door' : 'nook') : s === 'nook' || s === 'door' ? s : 'ride'; const calm = q.get('calm') === '1', manual = q.get('manual') === '1';
  if (inside) return <UranusInterior site={inside} source={source} manual={manual} reducedMotion={calm} onExit={() => { setFrom(inside); setInside(null); setRound((r) => r + 1); }} />;
  return <div style={{ position: 'fixed', inset: 0 }}><UranusPlay key={round} source={source} avatar={{ animal, colour, look }} manual={manual} stage={q.get('stage') === null ? 8 : Number(q.get('stage'))} start={start} reducedMotion={calm} noRider={q.get('norider') === '1'} at={from} onEnter={setInside} anchorRef={anchor} />{followers?.(anchor)}</div>;
}
