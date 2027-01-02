'use client';
// /lab/mars (QA): My Mars on the FAKE feed. ?animal=dog&color=sakura&look=normal ?manual=1 (window.__mars.step) ?stage=0..8 ?start=ride|watch|door ?calm=1 ?norider=1 ?tier=low|mid|high ?own=N (past films) ?inside=my|oshi-anime.. ?empty=1 ?cam=up,back,aimY,aimZ,fov ?k= (curve)
import { useMemo, useRef, useState, type MutableRefObject } from 'react';
import { PROFILE_ANIMAL_IDS, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';
import { isLookId, type LookId } from '@/lib/profile/looksOverlay';
import { fakeSource } from '@/lib/marsplay/fakeFeed';
import { MarsPlay } from './MarsPlay';
import { siteById } from '@/lib/marsplay/config';
import { MY_ROOM, oshiRoom } from '@/lib/marsplay/rooms';
import { MarsInterior } from './MarsInterior';
import { CurtainWipe } from './CurtainWipe';

type Anchor = MutableRefObject<(() => { x: number; y: number; h: number } | null) | null>;
export default function MarsLab({ followers }: { followers?: (anchor: Anchor) => React.ReactNode }) {
  const q = useMemo(() => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), []); const source = useMemo(() => fakeSource({ empty: q.get('empty') === '1', past: q.get('own') === null ? undefined : Number(q.get('own')) }), [q]); const anchor: Anchor = useRef(null);
  const animal = (PROFILE_ANIMAL_IDS as readonly string[]).includes(q.get('animal') ?? '') ? (q.get('animal') as ProfileAnimalId) : 'dog'; const colour: MemberColorId = isMemberColorId(q.get('color')) ? (q.get('color') as MemberColorId) : 'sakura'; const look = (isLookId(q.get('look')) ? q.get('look') : 'normal') as LookId;
  const s = q.get('start'), at = q.get('inside'), calm = q.get('calm') === '1'; const [scene, setScene] = useState<{ inside: string | null; last: string | null; n: number }>({ inside: at === '1' ? 'my' : at, last: null, n: 0 }); const next = useRef(scene); const [wipe, setWipe] = useState(0); const [pushed, setPushed] = useState<readonly string[]>([]);
  const go = (to: string | null) => { if (next.current !== scene) return; next.current = { inside: to, last: to ? null : scene.inside, n: scene.n + 1 }; setWipe((k) => k + 1); };
  const inside = scene.inside, genre = siteById(next.current.inside ?? scene.inside ?? scene.last)?.genre ?? null, start = scene.last === 'my' ? 'door' : scene.last ? 'watch' : s === 'watch' || s === 'door' ? s : 'ride'; const W = typeof window === 'undefined' ? null : (window as unknown as { __mars?: { state(): { ready: boolean } } });
  return <div style={{ position: 'fixed', inset: 0 }}>
    {inside ? <MarsInterior key={inside} site={inside} source={source} reducedMotion={calm} pushed={pushed.includes(inside)} onPush={() => setPushed((p) => (p.includes(inside) ? p.filter((x) => x !== inside) : [...p, inside]))} onExit={() => go(null)} />
      : <><MarsPlay key={scene.n} source={source} avatar={{ animal, colour, look }} manual={q.get('manual') === '1'} stage={q.get('stage') === null ? 8 : Number(q.get('stage'))} start={start} startSite={scene.last ?? undefined} reducedMotion={calm} noRider={q.get('norider') === '1'} onHouse={go} anchorRef={anchor} />{followers?.(anchor)}</>}
    <CurtainWipe run={wipe} calm={calm} curtain={(genre ? oshiRoom(genre) : MY_ROOM).curtain} ready={() => !!next.current.inside || !!W?.__mars?.state().ready} onCovered={() => setScene(next.current)} />
  </div>;
}
