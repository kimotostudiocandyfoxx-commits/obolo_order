'use client';
// /lab/uranus-balloon (QA): My Uranus on the FAKE feed. ?bati=top|saucer ?animal=dog&color=sakura&look=normal ?manual=1 (window.__uranus.step) ?stage=0..8 ?start=ride|nook|door ?calm=1 ?norider=1 ?tier=low|mid|high ?own=N (past works) ?inside=my | oshi-food ... (1 = my) ?empty=1 ?cam=up,back,aimY,aimZ,fov
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { PROFILE_ANIMAL_IDS, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';
import { isLookId, type LookId } from '@/lib/profile/looksOverlay';
import { fakeSource, type CraftWork } from '@/lib/uranusBalloon/works';
import { usePlazaPlanet } from '@/lib/planet/plaza/hooks';
import { usePlazaVisit } from '@/lib/planet/plaza/usePlazaVisit';
import { PlazaVisitLayer } from '@/components/planet/plaza/PlazaHud';
import { BrushArrival } from '@/components/moon3d/BrushArrival';
import { avatarSpecOf } from '@/lib/avatar/spec';
import { UranusPlay } from './UranusPlay';
import { UranusInterior } from './UranusInterior';

/** the demo people's animals (their real avatar comes with the feed) */
const ANIMAL: Record<string, string> = { mio: 'cat', sola: 'dog', haru: 'wolf', mina: 'rabbit', yuki: 'deer', riku: 'koala' }, FACES = Object.fromEntries(Object.entries(ANIMAL).map(([id, animal]) => [id, avatarSpecOf({ animal, colour: 'sakura' })]));
const faceOf = (w: CraftWork) => FACES[w.author.userId] ?? null;
type Anchor = MutableRefObject<(() => { x: number; y: number; h: number } | null) | null>;
export default function UranusLab({ followers }: { followers?: (anchor: Anchor) => React.ReactNode }) {
  usePlazaPlanet('uranus');
  const q = useMemo(() => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), []); const v = usePlazaVisit('uranus'), drawn = useRef(false); const source = useMemo(() => fakeSource({ empty: q.get('empty') === '1', past: v.guest ? v.guest.worksCount : q.get('own') === null ? undefined : Number(q.get('own')), host: v.guest ? { userId: v.guest.userId, displayName: v.guest.displayName } : undefined }), [q, v.at]); // eslint-disable-line react-hooks/exhaustive-deps
  const anchor: Anchor = useRef(null);
  const animal = (PROFILE_ANIMAL_IDS as readonly string[]).includes(q.get('animal') ?? '') ? (q.get('animal') as ProfileAnimalId) : 'dog'; const colour: MemberColorId = isMemberColorId(q.get('color')) ? (q.get('color') as MemberColorId) : 'sakura'; const look = (isLookId(q.get('look')) ? q.get('look') : 'normal') as LookId;
  const [inside, setInside] = useState<string | null>(() => { const v = q.get('inside'); return v === '1' ? 'my' : v; }); const [round, setRound] = useState(0), [from, setFrom] = useState<string | undefined>(q.get('at') ?? undefined); const s = q.get('start'); const start = round > 0 && from ? (from === 'my' ? 'door' : 'nook') : s === 'nook' || s === 'door' ? s : 'ride'; const calm = q.get('calm') === '1', manual = q.get('manual') === '1';
  useEffect(() => { setInside((i) => (v.flight ? null : i)); setFrom(undefined); drawn.current = false; }, [v.at]); // eslint-disable-line react-hooks/exhaustive-deps
  if (inside) return <UranusInterior site={inside} guest={v.guest} source={source} manual={manual} reducedMotion={calm} onExit={() => { setFrom(inside); setInside(null); setRound((r) => r + 1); }} />;
  return <div style={{ position: 'fixed', inset: 0 }}><UranusPlay key={`${v.at ?? 'me'}-${round}`} visit={v} face={faceOf} onReady={() => { drawn.current = true; }} source={source} avatar={{ animal, colour, look }} manual={manual} stage={v.stage ?? (q.get('stage') === null ? 8 : Number(q.get('stage')))} start={start} reducedMotion={calm} noRider={q.get('norider') === '1'} at={from} onEnter={setInside} anchorRef={anchor} />{followers?.(anchor)}<BrushArrival planet="uranus" /><PlazaVisitLayer planet="uranus" v={v} ready={() => drawn.current} paper="rgba(253,251,255,0.97)" ink="#67608f" /></div>;
}
