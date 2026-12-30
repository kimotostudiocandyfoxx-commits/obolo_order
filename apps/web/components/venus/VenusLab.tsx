'use client';
// /lab/venus (QA): My Hall of Venus on the FAKE radio feed. ?animal=dog&color=sakura&look=normal  ?manual=1 (window.__venus.step drives time)  ?stage=0..8 (My Hall growth)  ?start=ride|bowl|lie  ?calm=1  ?norider=1  ?tier=low|mid|high  ?followers=1  ?player=1 (the radio player, fake clock: window.__radio)
import { useMemo, useRef, type MutableRefObject } from 'react';
import { PROFILE_ANIMAL_IDS, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';
import { isLookId, type LookId } from '@/lib/profile/looksOverlay';
import { fakeSource } from '@/lib/venus/fakeFeed';
import { VenusPlay } from './VenusPlay';
import { RadioPlayer } from './RadioPlayer';
import { createFakeEngine, type KV } from '@/lib/venus/radioResume';

export default function VenusLab({ followers }: { followers?: (anchor: MutableRefObject<(() => { x: number; y: number; h: number } | null) | null>) => React.ReactNode }) {
  const q = useMemo(() => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), []);
  const animal = (PROFILE_ANIMAL_IDS as readonly string[]).includes(q.get('animal') ?? '') ? (q.get('animal') as ProfileAnimalId) : 'dog';
  const colour: MemberColorId = isMemberColorId(q.get('color')) ? (q.get('color') as MemberColorId) : 'sakura';
  const look: LookId = isLookId(q.get('look')) ? (q.get('look') as LookId) : ('normal' as LookId);
  const source = useMemo(() => fakeSource({ empty: q.get('empty') === '1' }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const anchor = useRef<(() => { x: number; y: number; h: number } | null) | null>(null);
  const start = q.get('start') === 'bowl' || q.get('start') === 'lie' ? (q.get('start') as 'bowl' | 'lie') : 'ride';
  const engine = useMemo(() => createFakeEngine(Number(q.get('dur') ?? 1800)), []); // eslint-disable-line react-hooks/exhaustive-deps
  const kv = useMemo((): KV => { try { return window.localStorage; } catch { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; } }, []);
  if (q.get('player') === '1') return <div style={{ position: 'fixed', inset: 0 }}><RadioPlayer workId={q.get('work') ?? 'lab-radio-1'} title="ねむれない夜に" genreWord="深夜ラジオ" engine={engine} kv={kv} /></div>;
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <VenusPlay source={source} avatar={{ animal, colour, look }} manual={q.get('manual') === '1'} stage={q.get('stage') === null ? 8 : Number(q.get('stage'))} start={start} reducedMotion={q.get('calm') === '1'} noRider={q.get('norider') === '1'} anchorRef={anchor} />
      {followers?.(anchor)}
    </div>
  );
}
