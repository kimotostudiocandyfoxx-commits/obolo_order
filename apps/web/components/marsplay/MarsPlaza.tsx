'use client';
// The whole of My Mars: the scene (MarsPlay), the insides (MarsInterior), the theatre's curtain between them, and the SHARED pieces every planet has (lib/planet/plaza, components/planet/plaza): the card of a floating film with the automatic keep, the pouch, map and home, visiting, the focus ring.
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { avatarSpecOf } from '@/lib/avatar/spec';
import { MeadowFocus } from '@/components/meadow/cutin/MeadowFocus';
import { PlazaCard } from '@/components/planet/plaza/PlazaCard';
import { PlazaHud, PlazaVisitLayer } from '@/components/planet/plaza/PlazaHud';
import { usePlazaCard } from '@/lib/planet/plaza/usePlazaCard';
import { usePlazaVisit } from '@/lib/planet/plaza/usePlazaVisit';
import type { PlazaCard as CardCtl } from '@/lib/planet/plaza/card';
import { getPlazaProvider } from '@/lib/planet/plazas';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { TASTE_SEC, siteById } from '@/lib/marsplay/config';
import { MY_ROOM, oshiRoom } from '@/lib/marsplay/rooms';
import { readFilm, type MarsFilm, type MarsSource } from '@/lib/marsplay/types';
import { CurtainWipe } from './CurtainWipe';
import { Film } from './Film';
import { MarsInterior } from './MarsInterior';
import { FONT, INK, MarsPlay, type MarsPlayProps, type MarsView } from './MarsPlay';

/** a film's taste on the card, in the same gold frame as in the air: about 3 s play, and the shared card counts its 3 s from the end of them */
function Taste({ film, card }: { film: MarsFilm; card: CardCtl<MarsFilm> }) {
  const over = useRef(false), done = () => { if (!over.current) { over.current = true; card.hold('sound', false); } };
  useEffect(() => { card.hold('sound', true); const t = window.setTimeout(done, TASTE_SEC * 1000 + 1200); return () => window.clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div style={{ boxSizing: 'border-box', width: '100%', aspectRatio: '1.6', border: '9px solid #d9a860', borderImage: 'url(/mars/frame.webp) 30 / 1 / 0 stretch' }}><Film film={film} playing muted loopSec={TASTE_SEC} onTime={(t) => { if (t >= TASTE_SEC - 0.15) done(); }} onFail={done} style={{ width: '100%', height: '100%' }} /></div>;
}
/** the maker's avatar (the member's own animal comes with the real feed) */
const face = (f: MarsFilm) => { const u = getPlazaProvider().get(f.author.userId, 'mars'); return avatarSpecOf({ animal: PROFILE_ANIMAL_IDS[(u?.who ?? 0) % PROFILE_ANIMAL_IDS.length], colour: u?.memberColor ?? 'sakura' }); };
const PAPER = '#fffaf6', EDGE = '#f3c6cf';

export type MarsPlazaProps = Pick<MarsPlayProps, 'avatar' | 'manual' | 'noRider' | 'anchorRef'> & { source: MarsSource; /** my own growth stage */ stage: number; calm?: boolean; start?: 'ride' | 'watch' | 'door'; inside?: string | null; children?: React.ReactNode };
export function MarsPlaza({ source, stage, calm, start: first = 'ride', inside: at = null, children, ...play }: MarsPlazaProps) {
  const visit = usePlazaVisit('mars'), view = useRef<MarsView | null>(null) as MutableRefObject<MarsView | null>; const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const card = usePlazaCard<MarsFilm>({ planet: 'mars', read: readFilm, onKeep: (f) => { void source.keep(f.id); setGone((g) => new Set(g).add(f.id)); } });
  const [scene, setScene] = useState<{ inside: string | null; last: string | null; n: number }>({ inside: at, last: null, n: 0 }); const next = useRef(scene); const [wipe, setWipe] = useState(0);
  const go = (to: string | null) => { if (next.current !== scene) return; if (to) card.leave(); next.current = { inside: to, last: to ? null : scene.inside, n: scene.n + 1 }; setWipe((k) => k + 1); };
  useEffect(() => { card.reset(); const home = { inside: visit.at ? null : at && scene.n === 0 ? at : null, last: null, n: scene.n + 1 }; if (visit.at || scene.n > 0) { next.current = home; setScene(home); } }, [visit.at]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = card.card()?.phase === 'open'; useEffect(() => { window.dispatchEvent(new Event(open ? 'meadow:cardopen' : 'meadow:cardclose')); }, [open]);
  const inside = scene.inside, genre = siteById(next.current.inside ?? scene.inside ?? scene.last)?.genre ?? null, start = scene.last === 'my' ? 'door' : scene.last ? 'watch' : scene.n ? 'ride' : first; const curtain = useMemo(() => (genre ? oshiRoom(genre) : MY_ROOM).curtain, [genre]);
  return <div style={{ position: 'fixed', inset: 0, overflow: 'hidden', fontFamily: FONT }}>
    {inside ? <MarsInterior key={inside} site={inside} guest={visit.at} source={source} reducedMotion={calm} onExit={() => go(null)} />
      : <><MarsPlay key={`${visit.at ?? 'me'}-${scene.n}`} {...play} source={source} host={visit.at ?? undefined} stage={visit.stage ?? stage} start={start} startSite={scene.last ?? undefined} reducedMotion={calm} gone={gone} viewRef={view} onReach={card.open} onAway={card.leave} onHouse={go} />{children}
        <PlazaHud pouch={card.pouch} map={() => view.current?.map() ?? null} onHome={() => (visit.at ? visit.home() : view.current?.home())} paper={PAPER} ink={INK} shade={EDGE} ground="#fbdde6" outside="#f3c3d3" />
        <MeadowFocus view={view} /></>}
    {!inside && <PlazaCard planet="mars" card={card} read={readFilm} face={face} visit={visit} paper={PAPER} ink={INK} edge={EDGE} font={FONT}>{(f) => <Taste key={f.id} film={f} card={card} />}</PlazaCard>}
    <CurtainWipe run={wipe} calm={calm} curtain={curtain} ready={() => !!next.current.inside || !!view.current?.ready()} onCovered={() => setScene(next.current)} />
    <PlazaVisitLayer planet="mars" v={visit} ready={() => !!view.current?.ready()} paper={PAPER} ink={INK} font={FONT} />
  </div>;
}
