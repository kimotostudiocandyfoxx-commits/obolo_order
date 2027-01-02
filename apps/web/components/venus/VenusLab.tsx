'use client';
// /lab/venus (QA): My Hall of Venus on the FAKE radio feed. ?animal=dog&color=sakura&look=normal ?manual=1 (window.__venus.step drives time) ?stage=0..8 (My Hall growth) ?start=door|oshi-fan.. ?calm=1 ?norider=1 ?tier=low|mid|high ?followers=1 ?inside=1 (the tower's room, ?own=N past works)
// ?oshiroom=fan (a favourite's room) ?plaza=mio (someone's plaza) ?empty=1 ?player=1 (the radio player, fake clock: window.__radio)
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { PROFILE_ANIMAL_IDS, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';
import { isLookId, type LookId } from '@/lib/profile/looksOverlay';
import { avatarSpecOf, type AvatarSpec } from '@/lib/avatar/spec';
import { fakeSource } from '@/lib/venus/fakeFeed';
import { VENUS_GENRES, hallById } from '@/lib/venus/config';
import { createFakeEngine, type KV } from '@/lib/venus/radioResume';
import { usePlazaPlanet } from '@/lib/planet/plaza/hooks';
import { usePlazaVisit } from '@/lib/planet/plaza/usePlazaVisit';
import { PlazaVisitLayer } from '@/components/planet/plaza/PlazaHud';
import { BrushArrival } from '@/components/moon3d/BrushArrival';
import { VenusPlay } from './VenusPlay';
import { VenusInterior } from './VenusInterior';
import { VenusOshiRoom } from './VenusOshiRoom';
import { RadioPlayer } from './RadioPlayer';
import { INK } from './ui';

export type VenusAnchor = MutableRefObject<(() => { x: number; y: number; h: number } | null) | null>;
/** the demo people's animals (their real avatar comes with the feed) */
const ANIMAL: Record<string, string> = { mio: 'cat', sola: 'dog', haru: 'wolf', mina: 'rabbit', yuki: 'deer', riku: 'koala' }; const COLOUR: Record<string, string> = { mio: 'sakura', sola: 'sky', haru: 'fuji', mina: 'tamago', yuki: 'mint', riku: 'coral' };
const faces = new Map<string, AvatarSpec>(); const faceOf = (id: string) => { let f = faces.get(id); if (!f) faces.set(id, (f = avatarSpecOf({ animal: ANIMAL[id] ?? 'sheep', colour: COLOUR[id] ?? 'sakura' })!)); return f; };
export default function VenusLab({ followers }: { /** the follower pair: outside it trails the rider (`anchor`), in a room (`anchor` null) it rests; gone while the visitor lies in Showtime */ followers?: (anchor: VenusAnchor | null, hidden: boolean) => React.ReactNode }) {
  usePlazaPlanet('venus'); const v = usePlazaVisit('venus'), drawn = useRef(false), anchor: VenusAnchor = useRef(null);
  const q = useMemo(() => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), []);
  const animal = (PROFILE_ANIMAL_IDS as readonly string[]).includes(q.get('animal') ?? '') ? (q.get('animal') as ProfileAnimalId) : 'dog', colour: MemberColorId = isMemberColorId(q.get('color')) ? (q.get('color') as MemberColorId) : 'sakura', look = (isLookId(q.get('look')) ? q.get('look') : 'normal') as LookId, calm = q.get('calm') === '1', manual = q.get('manual') === '1';
  const source = useMemo(() => fakeSource({ empty: q.get('empty') === '1', past: v.guest ? v.guest.worksCount : q.get('own') === null ? 24 : Number(q.get('own')), host: v.guest ? { userId: v.guest.userId, displayName: v.guest.displayName } : undefined }), [v.at]); // eslint-disable-line react-hooks/exhaustive-deps
  /** null = outside, 'my' = the tower, a hall id = that favourite's room */
  const [inside, setInside] = useState<string | null>(() => (q.get('inside') === '1' ? 'my' : q.get('oshiroom') ? `oshi-${q.get('oshiroom')}` : null)), [from, setFrom] = useState<string | null>(q.get('start')), [round, setRound] = useState(0), [seated, setSeated] = useState(false);
  useEffect(() => { if (v.flight) { setInside(null); setFrom(null); } drawn.current = false; }, [v.at]); // eslint-disable-line react-hooks/exhaustive-deps
  const engine = useMemo(() => createFakeEngine(Number(q.get('dur') ?? 1800)), []); // eslint-disable-line react-hooks/exhaustive-deps
  const kv = useMemo((): KV => { try { return window.localStorage; } catch { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, x) => { m.set(k, x); } }; } }, []);
  if (q.get('player') === '1') return <div style={{ position: 'fixed', inset: 0 }}><RadioPlayer workId={q.get('work') ?? 'lab-radio-1'} title="ねむれない夜に" genreWord="深夜ラジオ" engine={engine} kv={kv} /></div>;
  const out = () => { setFrom(inside === 'my' ? 'door' : inside); setInside(null); setRound((r) => r + 1); }, genre = VENUS_GENRES.find((g) => g.id === hallById(inside)?.genre)?.id;
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      {inside ? <>{genre ? <VenusOshiRoom key={inside} source={source} genre={genre} manual={manual} onExit={out} /> : <VenusInterior key={v.at ?? 'me'} source={source} guest={!!v.guest} manual={manual} reducedMotion={calm} onExit={out} />}{followers?.(null, false)}</>
        : <><VenusPlay key={`${round}-${v.at ?? 'me'}`} visit={v} face={faceOf} onReady={() => { drawn.current = true; }} onSeated={setSeated} onHouse={() => setInside('my')} onOshiHouse={setInside} source={source} avatar={{ animal, colour, look }} manual={manual} stage={v.stage ?? (q.get('stage') === null ? 8 : Number(q.get('stage')))} start={from ?? undefined} reducedMotion={calm} noRider={q.get('norider') === '1'} anchorRef={anchor} />{followers?.(anchor, seated)}</>}
      <BrushArrival planet="venus" />
      <PlazaVisitLayer planet="venus" v={v} ready={() => drawn.current} paper="rgba(255,250,242,0.97)" ink={INK} />
    </div>
  );
}
