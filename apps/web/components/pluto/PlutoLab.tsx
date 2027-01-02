'use client';
// /lab/pluto (QA): My Library of Pluto on the FAKE book feed. ?animal=dog&color=sakura&look=normal  ?manual=1 (window.__pluto.step drives time)  ?stage=0..8 (My Library growth)  ?at=my|oshi-romance (standing at that door)  ?rocketarrive=1  ?plaza=mio (visiting)  ?followers=1  ?calm=1  ?norider=1  ?tier=low|mid|high  ?own=N (past works)  ?inside=1|oshi-romance  ?empty=1
import { useEffect, useMemo, useRef, useState } from 'react';
import { PROFILE_ANIMAL_IDS, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';
import { isLookId, type LookId } from '@/lib/profile/looksOverlay';
import { avatarSpecOf } from '@/lib/avatar/spec';
import { fakeSource } from '@/lib/pluto/fakeFeed';
import type { PlutoBook } from '@/lib/pluto/types';
import { usePlazaPlanet } from '@/lib/planet/plaza/hooks';
import { usePlazaVisit } from '@/lib/planet/plaza/usePlazaVisit';
import { PlazaVisitLayer } from '@/components/planet/plaza/PlazaHud';
import { BrushArrival } from '@/components/moon3d/BrushArrival';
import { PlutoPlay, type Anchor } from './PlutoPlay';
import { PlutoInterior } from './PlutoInterior';
import { FONT, INK, PAPER } from './book';

/** the demo people's animals (their real avatar comes with the feed) */
const ANIMAL: Record<string, string> = { mio: 'cat', sola: 'dog', haru: 'wolf', mina: 'rabbit', yuki: 'deer', riku: 'koala' }, FACES = Object.fromEntries(Object.entries(ANIMAL).map(([id, animal]) => [id, avatarSpecOf({ animal, colour: 'sakura' })]));
const faceOf = (b: PlutoBook) => FACES[b.author.userId] ?? null;
export default function PlutoLab({ followers }: { followers?: (anchor: Anchor, hidden: boolean) => React.ReactNode }) {
  usePlazaPlanet('pluto'); const v = usePlazaVisit('pluto'), drawn = useRef(false), anchor: Anchor = useRef(null), [sit, setSit] = useState(false);
  const q = useMemo(() => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), []), calm = q.get('calm') === '1';
  const animal = (PROFILE_ANIMAL_IDS as readonly string[]).includes(q.get('animal') ?? '') ? (q.get('animal') as ProfileAnimalId) : 'dog', colour: MemberColorId = isMemberColorId(q.get('color')) ? (q.get('color') as MemberColorId) : 'sakura', look = (isLookId(q.get('look')) ? q.get('look') : 'normal') as LookId;
  const source = useMemo(() => fakeSource({ empty: q.get('empty') === '1', past: v.guest ? v.guest.worksCount : q.get('own') === null ? 24 : Number(q.get('own')), host: v.guest ? { userId: v.guest.userId, displayName: v.guest.displayName } : undefined }), [q, v.at]); // eslint-disable-line react-hooks/exhaustive-deps
  const first = q.get('inside') === '1' ? 'my' : q.get('inside'), [inside, setInside] = useState<string | null>(first), [out, setOut] = useState(!first), from = useRef(first ?? q.get('at'));
  useEffect(() => { drawn.current = false; if (v.flight) { setInside(null); setOut(true); from.current = null; } }, [v.at]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div style={{ position: 'fixed', inset: 0, overflow: 'hidden' }}>
      {out ? <PlutoPlay key={v.at ?? 'me'} visit={v} face={faceOf} onReady={() => { drawn.current = true; }} onEnter={setInside} onSit={setSit} paused={!!inside} source={source} avatar={{ animal, colour, look }} manual={q.get('manual') === '1'} stage={v.stage ?? (q.get('stage') === null ? 8 : Number(q.get('stage')))} at={from.current} reducedMotion={calm} noRider={q.get('norider') === '1'} anchorRef={anchor} /> : null}
      {inside ? <PlutoInterior key={inside} source={source} site={inside} guest={v.guest} onExit={() => { from.current ??= inside; setInside(null); setOut(true); }} /> : followers?.(anchor, sit)}
      <BrushArrival planet="pluto" />
      <PlazaVisitLayer planet="pluto" v={v} ready={() => drawn.current} paper={PAPER} ink={INK} font={FONT} />
    </div>
  );
}
