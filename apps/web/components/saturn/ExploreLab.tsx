'use client';
// /lab/saturn?explore=1 (QA): the Saturn explore scenes on the FAKE feed. ?course=<genre> (food pet retire fan game murmur voiceplay) &shape=<0..2>  |  ?seed=<n>[&arch=<0..5>]  |  ?host=<userId> (a friend's course)
// &manual=1 (window.__saturn.step drives time) &calm=1 &animal= &color= &look= &dpr= &norider=1 &pages=
import { useMemo } from 'react';
import { PROFILE_ANIMAL_IDS, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';
import { isLookId, type LookId } from '@/lib/profile/looksOverlay';
import { FAKE_FRIEND, FAKE_HOST_STAGE, FAKE_STAGE, fakeSource } from '@/lib/saturnplay/fakeFeed';
import { SATURN_GENRES_LOCAL, type GenreId } from '@/lib/saturnplay/config';
import { CourseScene } from './CourseScene';

export default function ExploreLab() {
  const q = useMemo(() => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), []);
  const animal = (PROFILE_ANIMAL_IDS as readonly string[]).includes(q.get('animal') ?? '') ? (q.get('animal') as ProfileAnimalId) : 'dog';
  const colour: MemberColorId = isMemberColorId(q.get('color')) ? (q.get('color') as MemberColorId) : 'sakura';
  const look: LookId = isLookId(q.get('look')) ? (q.get('look') as LookId) : ('normal' as LookId);
  const ids = SATURN_GENRES_LOCAL.map((g) => g.id) as string[]; const genreQ = q.get('course') ?? 'food'; const genre = (ids.includes(genreQ) && genreQ !== 'vent' ? genreQ : 'food') as GenreId;
  const source = useMemo(() => fakeSource({ pages: Number(q.get('pages') ?? 6), bagFull: q.get('bag') === 'full' }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const seed = q.get('seed') !== null ? Number(q.get('seed')) : undefined; const host = q.get('host') ? (q.get('host') === '1' ? FAKE_FRIEND : (q.get('host') as string)) : undefined;
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <CourseScene source={source} avatar={{ animal, colour, look }} genre={host || seed !== undefined ? undefined : genre} variant={q.get('arch') !== null && seed !== undefined ? Number(q.get('arch')) : Number(q.get('shape') ?? 0)} host={host} seed={seed} hallStage={q.get('stage') !== null ? Number(q.get('stage')) : host ? FAKE_HOST_STAGE : FAKE_STAGE[genre]} manual={q.get('manual') === '1'} reducedMotion={q.get('calm') === '1'} noRider={q.get('norider') === '1'} maxDpr={q.get('dpr') ? Number(q.get('dpr')) : undefined} />
    </div>
  );
}
