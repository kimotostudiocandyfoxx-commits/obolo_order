'use client';
// The whole of My Mars: the scene (MarsPlay), the insides (MarsInterior), the theatre's curtain between them, and the SHARED pieces every planet has (lib/planet/plaza, components/planet/plaza): the card of a floating film with the automatic keep, the pouch, map and home, visiting, Showtime on the cushions, the rocket, the focus ring.
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { avatarSpecOf } from '@/lib/avatar/spec';
import { MeadowFocus } from '@/components/meadow/cutin/MeadowFocus';
import { PlazaCard } from '@/components/planet/plaza/PlazaCard';
import { PlazaHud, PlazaVisitLayer } from '@/components/planet/plaza/PlazaHud';
import { PlazaShow, useSeats, useShow } from '@/components/planet/plaza/PlazaShow';
import { PlanetJump } from '@/components/moon3d/PlanetJump';
import type { ShowPool } from '@/lib/planet/plaza/show';
import { usePlazaCard } from '@/lib/planet/plaza/usePlazaCard';
import { usePlazaVisit } from '@/lib/planet/plaza/usePlazaVisit';
import type { PlazaCard as CardCtl } from '@/lib/planet/plaza/card';
import { getPlazaProvider } from '@/lib/planet/plazas';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { TASTE_SEC, genreOf, siteById } from '@/lib/marsplay/config';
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
const WORDS = { oshi: 'のシアター' } as const;
/** SHOWTIME, Mars's way: one sits on the striped cushion, the lights go down, the theatre's curtain opens and the fresh films run one after another on a big gold screen over the scene, each for its own length */
function Showing({ pool, curtain, calm, ink, onMaker, onUp, onKept }: { pool: ShowPool<MarsFilm>; curtain: string; calm?: boolean; ink: string; onMaker: (f: MarsFilm) => boolean; /** stand up */ onUp: () => void; onKept: (f: MarsFilm) => void }) {
  const show = useShow<MarsFilm>({ works: pool, read: readFilm, lengthOf: (f) => f.seconds * 1000, onKeep: onKept }), box = useRef<HTMLDivElement>(null), out = useRef(false);
  useEffect(() => { const t = window.setTimeout(() => show.seated(), 350); return () => window.clearTimeout(t); }, [show]); const phase = show.state().phase; useEffect(() => { if (phase === 'exiting' && !out.current) { out.current = true; onUp(); } }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  const half = (left: boolean): React.CSSProperties => ({ position: 'absolute', top: 0, bottom: 0, width: '51%', [left ? 'left' : 'right']: 0, background: `url(${curtain}) 0 0 / 100% 100%`, transformOrigin: left ? '0 0' : '100% 0', animation: 'mars-open 1.5s ease both' });
  return <><style>{'@keyframes mars-dim{from{opacity:0}to{opacity:1}}@keyframes mars-open{0%,25%{transform:none}100%{transform:scaleX(.09)}}'}</style>
    <div aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 8, background: 'rgba(74,40,72,0.42)', animation: 'mars-dim .5s ease both' }} />
    <PlazaShow show={show} paper={PAPER} ink={ink} edge={EDGE} onMaker={(f) => { if (onMaker(f)) show.pause(true); }} hit={(x, y) => { const b = box.current?.getBoundingClientRect(); return !!b && x > b.left && x < b.right && y > b.top && y < b.bottom; }}>
      {(f) => <div ref={box} data-testid="mars-show" data-film={f.id} style={{ boxSizing: 'border-box', position: 'relative', width: 'min(94vw, 96vh, 760px)', aspectRatio: '1.6', border: '11px solid #d9a860', borderImage: 'url(/mars/frame.webp) 30 / 1 / 0 stretch', top: '-15vh', opacity: 0.999 /* a layer of its own: see Film.tsx */ }}>
        <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}><Film key={f.id} film={f} playing={phase === 'playing'} muted={false} style={{ position: 'absolute', inset: 0 }} />{!calm && <><div style={half(true)} /><div style={half(false)} /></>}</div></div>}
    </PlazaShow></>;
}
/** the maker's avatar (the member's own animal comes with the real feed) */
const face = (f: MarsFilm) => { const u = getPlazaProvider().get(f.author.userId, 'mars'); return avatarSpecOf({ animal: PROFILE_ANIMAL_IDS[(u?.who ?? 0) % PROFILE_ANIMAL_IDS.length], colour: u?.memberColor ?? 'sakura' }); };
const PAPER = '#fffaf6', EDGE = '#f3c6cf';

export type MarsPlazaProps = Pick<MarsPlayProps, 'avatar' | 'manual' | 'noRider' | 'stayOut'> & { source: MarsSource; /** my own growth stage */ stage: number; calm?: boolean; start?: 'ride' | 'watch' | 'door'; inside?: string | null; /** Bati and Bluena who follow: beside the figure outside, low in a room */ followers?: (f: { room: boolean; hidden: boolean; anchor: Anchor }) => React.ReactNode };
type Anchor = MutableRefObject<(() => { x: number; y: number; h: number } | null) | null>;
export function MarsPlaza({ source, stage, calm, start: first = 'ride', inside: at = null, followers, ...play }: MarsPlazaProps) {
  const visit = usePlazaVisit('mars'), view = useRef<MarsView | null>(null) as MutableRefObject<MarsView | null>; const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const card = usePlazaCard<MarsFilm>({ planet: 'mars', read: readFilm, onKeep: (f) => { void source.keep(f.id); setGone((g) => new Set(g).add(f.id)); } });
  const [scene, setScene] = useState<{ inside: string | null; last: string | null; n: number }>({ inside: at, last: null, n: 0 }); const next = useRef(scene); const [wipe, setWipe] = useState(0);
  const go = (to: string | null) => { if (next.current !== scene) return; if (to) card.leave(); next.current = { inside: to, last: to ? null : scene.inside, n: scene.n + 1 }; setWipe((k) => k + 1); };
  useEffect(() => { card.reset(); const home = { inside: visit.at ? null : at && scene.n === 0 ? at : null, last: null, n: scene.n + 1 }; if (visit.at || scene.n > 0) { next.current = home; setScene(home); } }, [visit.at]); // eslint-disable-line react-hooks/exhaustive-deps
  // Showtime: a tap on a cushion asks for the fresh films first; nothing fresh = the calm line, nobody sits down
  const anchor: Anchor = useRef(null), seats = useSeats<MarsFilm>(readFilm), pool = useRef<ShowPool<MarsFilm> | null>(null), [sat, setSat] = useState<{ pool: ShowPool<MarsFilm>; site: string } | null>(null), [jump, setJump] = useState(false), [note, setNote] = useState<string | null>(null);
  const seat = async (site: string) => { const g = siteById(site)?.genre ?? null; const f = (await (g ? source.flying(g, 88) : source.around(88, visit.at ?? undefined)).catch(() => [])).filter((x) => !gone.has(x.id)); const ok = seats.sit(g ? { oshi: f } : { friends: f }, g ? `${genreOf(g)!.word}${WORDS.oshi}` : undefined); if (!ok) return; card.leave(); pool.current = ok; view.current?.sit(site); };
  useEffect(() => { setSat(null); setJump(false); }, [visit.at, scene.n]); useEffect(() => { if (!note) return; const t = window.setTimeout(() => setNote(null), 2600); return () => window.clearTimeout(t); }, [note]);
  const open = card.card()?.phase === 'open'; useEffect(() => { window.dispatchEvent(new Event(open ? 'meadow:cardopen' : 'meadow:cardclose')); }, [open]);
  const inside = scene.inside, genre = siteById(next.current.inside ?? scene.inside ?? scene.last)?.genre ?? null, start = scene.last === 'my' ? 'door' : scene.last ? 'watch' : scene.n ? 'ride' : first; const curtain = useMemo(() => (genre ? oshiRoom(genre) : MY_ROOM).curtain, [genre]);
  return <div style={{ position: 'fixed', inset: 0, overflow: 'hidden', fontFamily: FONT }}>
    {inside ? <MarsInterior key={inside} site={inside} guest={visit.at} source={source} reducedMotion={calm} onExit={() => go(null)} />
      : <><MarsPlay key={`${visit.at ?? 'me'}-${scene.n}`} {...play} source={source} host={visit.at ?? undefined} stage={visit.stage ?? stage} start={start} startSite={scene.last ?? undefined} reducedMotion={calm} gone={gone} viewRef={view} onReach={card.open} onAway={card.leave} onHouse={go} anchorRef={anchor} onSeat={(s) => void seat(s)} onSeated={(s) => { if (pool.current) setSat({ pool: pool.current, site: s }); }} />
        <PlazaHud hidden={!!sat} onRocket={() => setJump(true)} pouch={card.pouch} map={() => view.current?.map() ?? null} onHome={() => (visit.at ? visit.home() : view.current?.home())} paper={PAPER} ink={INK} shade={EDGE} ground="#fbdde6" outside="#f3c3d3" />
        {!sat && !jump && <MeadowFocus view={view} />}{seats.note}
        {sat && <Showing key={sat.site} pool={sat.pool} curtain={(siteById(sat.site)?.genre ? oshiRoom(siteById(sat.site)!.genre!) : MY_ROOM).curtain} calm={calm} ink={INK} onKept={(f) => { void source.keep(f.id); setGone((g) => new Set(g).add(f.id)); }} onUp={() => { setSat(null); view.current?.stand(); }} onMaker={(f) => { const fx = visit.tapMaker(f.author.userId, 'gone'); if (fx.note) setNote(fx.note); return !!fx.wipe; }} />}
        {note && <div role="status" style={{ position: 'absolute', zIndex: 10, left: '50%', top: '62%', transform: 'translate(-50%,-50%)', borderRadius: 20, padding: '10px 16px', background: PAPER, color: INK, fontWeight: 800, pointerEvents: 'none' }}>{note}</div>}
        {jump && <PlanetJump id="moon" mode="trial" compact rocket={{ here: 'mars', onGo: (d) => { setJump(false); card.leave(); view.current?.depart(d); } }} onClose={() => setJump(false)} />}</>}
    {followers?.({ room: !!inside, hidden: !!sat, anchor })}
    {!inside && !sat && <PlazaCard planet="mars" card={card} read={readFilm} face={face} visit={visit} paper={PAPER} ink={INK} edge={EDGE} font={FONT}>{(f) => <Taste key={f.id} film={f} card={card} />}</PlazaCard>}
    <CurtainWipe run={wipe} calm={calm} curtain={curtain} ready={() => !!next.current.inside || !!view.current?.ready()} onCovered={() => setScene(next.current)} />
    <PlazaVisitLayer planet="mars" v={visit} ready={() => !!view.current?.ready()} paper={PAPER} ink={INK} font={FONT} />
  </div>;
}
