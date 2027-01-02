'use client';
// /lab/saturn (QA): My Saturn on the FAKE feed (no core, no audio files). ?animal=dog&color=sakura&look=normal  ?manual=1 (window.__saturn.step drives time)  ?mood=evening  ?calm=1  ?oshi=food,game  ?pages=5  ?norider=1  ?bag=full  ?dpr=2
import { useMemo } from 'react';
import { PROFILE_ANIMAL_IDS, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';
import { isLookId, type LookId } from '@/lib/profile/looksOverlay';
import { FAKE_FRIEND, fakeSource } from '@/lib/saturnplay/fakeFeed';
import { SATURN_GENRES_LOCAL, type GenreId } from '@/lib/saturnplay/config';
import { SaturnPlay } from './SaturnPlay';
import { HouseInterior } from './HouseInterior';
import { HousePainted } from './HousePainted';
import ExploreLab from './ExploreLab';
import ExploreHost from './ExploreHost';
import { SaturnSky } from './SaturnSky';

export default function SaturnLab() {
  const q = useMemo(() => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), []);
  const animal = (PROFILE_ANIMAL_IDS as readonly string[]).includes(q.get('animal') ?? '') ? (q.get('animal') as ProfileAnimalId) : 'dog';
  const colour: MemberColorId = isMemberColorId(q.get('color')) ? (q.get('color') as MemberColorId) : 'sakura';
  const look: LookId = isLookId(q.get('look')) ? (q.get('look') as LookId) : ('normal' as LookId);
  const ids = SATURN_GENRES_LOCAL.map((g) => g.id) as string[]; const oshi = (q.get('oshi') ?? '').split(',').filter((x) => ids.includes(x)) as GenreId[];
  const source = useMemo(() => fakeSource({ pages: Number(q.get('pages') ?? 5), oshi, bagFull: q.get('bag') === 'full', own: q.get('own') === null ? 24 : Number(q.get('own')) }), []); // eslint-disable-line react-hooks/exhaustive-deps
  if (q.get('explore') === '1' && (q.get('flow') === '1' || q.get('sky') === '1')) { const mine = { animal, colour, look }; return q.get('sky') === '1' && q.get('flow') !== '1' ? <div style={{ position: 'fixed', inset: 0 }}><SaturnSky source={source} avatar={mine} manual={q.get('manual') === '1'} reducedMotion={q.get('calm') === '1'} noRider={q.get('norider') === '1'} maxDpr={q.get('dpr') ? Number(q.get('dpr')) : undefined} startAt={q.get('at') ? { x: Number(q.get('at')!.split(',')[0]), z: Number(q.get('at')!.split(',')[1]) } : null} /></div> : <ExploreHost source={source} avatar={mine} manual={q.get('manual') === '1'} reducedMotion={q.get('calm') === '1'} noRider={q.get('norider') === '1'} maxDpr={q.get('dpr') ? Number(q.get('dpr')) : undefined} startMode={q.get('start') === 'sky' ? 'SKY' : 'HOME'} visit={q.get('visit') === '1' ? FAKE_FRIEND : q.get('visit')} savePlace={q.get('place') === '1'} />; } // SATURN EXPLORE (lab): the sky alone, or the whole flow
  if (q.get('explore') === '1' && (q.get('course') || q.get('seed') || q.get('host'))) return <ExploreLab />; // SATURN EXPLORE (lab only): the course race on the fake feed
  if (q.get('inside') === 'room') return (<div style={{ position: 'fixed', inset: 0 }}><HousePainted source={source} manual={q.get('manual') === '1'} onExit={() => undefined} /></div>);
  if (q.get('inside') === '1') return (<div style={{ position: 'fixed', inset: 0 }}><HouseInterior source={source} avatar={{ animal, colour, look }} manual={q.get('manual') === '1'} noRider={q.get('norider') === '1'} reducedMotion={q.get('calm') === '1'} onExit={() => { window.location.search = ''; }} maxDpr={Number(q.get('dpr') ?? 2)} /></div>);
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <SaturnPlay source={source} avatar={{ animal, colour, look }} manual={q.get('manual') === '1'} mood={q.get('mood') === 'evening' ? 'evening' : 'day'} reducedMotion={q.get('calm') === '1'} noRider={q.get('norider') === '1'} followers={q.get('followers') === '1'} explore={q.get('explore') === '1'} maxDpr={q.get('dpr') ? Number(q.get('dpr')) : undefined} />
    </div>
  );
}
