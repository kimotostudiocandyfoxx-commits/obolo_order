'use client';

import { demoGame, spellFrom, type GameView, type HomeWork } from '@obolo/shared';
import { MAGIC_SERIF, tint as glowTint } from './controls';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { getApi } from '@/lib/api';
import { markTripSeen, placeList, placeName, PLACES, tripMs, type PlacePlanet } from '@/lib/player/places';
import { signalTheater } from '@/lib/player/theater';
import { holdMusic } from '@/lib/planetTemplate/sfx';
import { STAGE, WARP_AGAIN_MS, WARP_FIRST_MS, WARP_LEAVE_MS } from '@/lib/player/stage';
import { SCREEN_KEYFRAMES, Warp, type WarpFrom } from './stage';
import { VenusRadio } from './VenusRadio';
import { NeptuneArcade } from './NeptuneArcade';
import { PlutoLibrary } from './PlutoLibrary';
import { GalleryPlace } from './GalleryPlace';
import { personRoom } from '@/lib/player/planetRooms';
import { useWideStage } from './stage/wide';

/** how long 「〇〇のラジオ局」 stays when the place opens */
const SIGN_MS = 2200;

/** a game to play (the home's own loader, else GET /moon/games/:id, else the Moon's demo game made from its title) */
export async function placeGame(w: HomeWork): Promise<GameView> {
  try {
    const g = await getApi().game(w.id);
    if (g) return g;
  } catch {
    // a sample or a cast member's work: no game behind it — the demo game from its title
  }
  const tags = spellFrom('game', w.title ?? '');
  const g = demoGame(tags);
  const at = new Date().toISOString();
  return { id: w.id, title: w.title || g.title, howTo: g.howTo, tags, version: 0, code: g.code, home: 'neptune', createdAt: at, updatedAt: at };
}

/**
 * Client 2026-12-04: Venus's radio station, Neptune's game center, Pluto's library — like the Mars theater. A short trip
 * in the planet's own way (~1 s the first time, ~0.4 s after, a tap skips it), then that maker's own place full screen
 * with 「〇〇の…」, the work tapped first and their other works after it; 〔もどる〕 goes back. Drawn over the whole page
 * (a portal). While it is open the story's home waits (the theater's signal) and the music steps aside (silent under a
 * show or a game, lowered in the library).
 */
export function Place({
  planet,
  work,
  maker,
  more = [],
  figure,
  trip = true,
  game,
  accent = null,
  from = null,
  background = null,
  onAirNow = false,
  playNow = false,
  readNow = false,
  viewNow = false,
  onShow,
  onBack,
}: {
  planet: PlacePlanet;
  /** the work tapped (null: from a profile — the first of `more`) */
  work: HomeWork | null;
  maker: string;
  /** the maker's other works on this planet */
  more?: readonly HomeWork[];
  /** the figure that sets off on the trip */
  figure?: string | null;
  /** the trip in (from a profile: none) */
  trip?: boolean;
  game?: (w: HomeWork) => Promise<GameView | null>;
  /** client 2026-12-06: the maker's member colour (the buttons, the bar, the glow); none: the place's own light */
  accent?: string | null;
  /** client 2026-12-06 (step 3): where the figure was on the page when tapped (Venus's warp dives in from there) */
  from?: WarpFrom | null;
  /** client 2026-12-06: the place's picture (the maker's own room art once painted; none: the place's own) — the library so far */
  background?: string | null;
  /** client 2026-12-07 (金星のショー): a digest tapped — the radio's show goes ON AIR at once */
  onAirNow?: boolean;
  /** client 2026-12-07 (海王星のショー): a cabinet tapped / docked — the game starts at once over the whole screen */
  playNow?: boolean;
  /** client 2026-12-07 (冥王星のショー): a book tapped / read from the show — it opens at once over the whole screen, and closing it goes back to the show */
  readNow?: boolean;
  /** client 2026-12-07 (天王星のショー): a goods tapped / opened from the show — it opens at once over the whole screen, and closing it goes back to the show */
  viewNow?: boolean;
  /** client 2026-12-07: マイラジオ局's 〔ショー〕 (the planet's show); none: no pill */
  onShow?: () => void;
  onBack: () => void;
}) {
  const def = PLACES[planet];
  const glow = accent || def.glow;
  const list = useMemo(() => placeList(work, more), [work, more]);
  // client 2026-12-06 (step 3): Venus (into its cloud dome), Neptune (into its bubble), Pluto (through the tower's door),
  // Jupiter (into the great tree) and Uranus (through the shop's door) come in through the shared warp and go back out of it
  const warp = true;
  const [ms] = useState(() => (warp ? (tripMs(planet) > 400 ? WARP_FIRST_MS : WARP_AGAIN_MS) : tripMs(planet)));
  const [phase, setPhase] = useState<'trip' | 'in' | 'leave'>(trip ? 'trip' : 'in');
  useEffect(() => {
    if (phase !== 'leave') return;
    const t = setTimeout(onBack, WARP_LEAVE_MS);
    return () => clearTimeout(t);
  }, [phase, onBack]);
  const back = () => (warp && trip ? setPhase('leave') : onBack());
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const land = useRef(() => setPhase('in'));
  useEffect(() => {
    if (phase !== 'trip') return;
    const t = setTimeout(() => land.current(), ms);
    return () => clearTimeout(t);
  }, [phase, ms]);
  useEffect(() => {
    if (phase === 'in') markTripSeen(planet);
  }, [phase, planet]);
  // the story's home waits while the place is open; the music steps aside
  useEffect(() => {
    signalTheater(true);
    const release = holdMusic(def.music);
    return () => {
      release();
      signalTheater(false);
    };
  }, [def.music]);
  const [sign, setSign] = useState(true);
  useEffect(() => {
    if (phase !== 'in') return;
    const t = setTimeout(() => setSign(false), SIGN_MS);
    return () => clearTimeout(t);
  }, [phase]);
  const name = placeName(maker, planet);
  // client 2026-12-06: the maker's own room (one of the planet's room types in their member colour) behind their place
  const room = list[0]?.author?.id ? personRoom(planet, list[0].author.id, list[0]) : null;
  const roomBg = room?.src;
  // client 2026-12-06 (パソコンの横長も): an ultrawide screen keeps the place a centred 16:9 stage
  const wide = useWideStage(background ?? roomBg ?? null);
  if (!mounted || !list.length) return null;
  return createPortal(
    <>
    {wide.back}
    <div className="fixed inset-0 z-[1000] overflow-hidden bg-black" style={wide.style} data-testid="place" data-planet={planet} data-phase={phase} onClick={(e) => e.stopPropagation()}>
      <style>{PLACE_CSS + SCREEN_KEYFRAMES}</style>
      {phase === 'trip' && warp ? (
        <Warp dir="in" ms={ms} from={from} picture={figure ?? null} glow={glow} shape={STAGE[planet].shape} anchor={0.6} phase="trip" onSkip={() => land.current()} testId={planet} />
      ) : phase === 'trip' ? (
        <Trip planet={planet} ms={ms} figure={figure ?? null} glow={glow} onSkip={() => land.current()} />
      ) : (
        <>
          {phase === 'leave' && <Warp dir="out" ms={WARP_LEAVE_MS} from={from} picture={figure ?? null} glow={glow} shape={STAGE[planet].shape} anchor={0.6} phase="leave" testId={planet} />}
          {def.kind === 'radio' && <VenusRadio list={list} maker={maker} name={name} glow={glow} figure={figure ?? null} onBack={back} bg={roomBg} area={room?.area ?? null} onAirNow={onAirNow} onShow={onShow} autoStart={!onShow} />}
          {def.kind === 'game' && <NeptuneArcade list={list} maker={maker} name={name} game={game ?? placeGame} glow={glow} figure={figure ?? null} onBack={back} bg={roomBg} area={room?.area ?? null} playNow={playNow} onShow={onShow} />}
          {(def.kind === 'art' || def.kind === 'goods') && (
            <GalleryPlace planet={def.kind === 'art' ? 'jupiter' : 'uranus'} list={list} maker={maker} name={name} glow={glow} figure={figure ?? null} background={background ?? roomBg ?? null} area={background ? null : (room?.area ?? null)} viewNow={viewNow} onShow={def.kind === 'goods' ? onShow : undefined} onBack={back} />
          )}
          {def.kind === 'book' && <PlutoLibrary list={list} maker={maker} name={name} glow={glow} figure={figure ?? null} background={background ?? roomBg ?? null} area={background ? null : (room?.area ?? null)} readNow={readNow} onShow={onShow} onBack={back} />}
          {/* client 2026-12-06 (H9): the place's name as a marquee at the top (as Mars's NOW SHOWING) — never a band over the content; it fades by itself */}
          {sign && !warp && (
            <div className="pointer-events-none absolute inset-x-0 z-[20] flex justify-center" style={{ top: 'calc(env(safe-area-inset-top, 0px) + 58px)' }} data-testid="place-sign">
              <div
                className="max-w-[86vw] truncate rounded-full px-5 py-1.5 text-center text-[15px] text-white"
                style={{
                  fontFamily: MAGIC_SERIF,
                  fontWeight: 800,
                  letterSpacing: '0.18em',
                  background: 'linear-gradient(180deg, rgba(255,255,255,.14), rgba(255,255,255,.03)), rgba(8,8,22,.55)',
                  border: `1px solid ${glowTint(glow, 0.6)}`,
                  boxShadow: `0 0 18px ${glowTint(glow, 0.35)}, inset 0 0 10px rgba(255,255,255,.08)`,
                  backdropFilter: 'blur(8px)',
                  textShadow: `0 0 12px ${glow}, 0 1px 4px #000`,
                  animation: `placeMarquee ${SIGN_MS}ms ease both`,
                }}
              >
                {name}
              </div>
            </div>
          )}
        </>
      )}
    </div>
    </>,
    document.body,
  );
}

const PLACE_CSS = `
@keyframes placeSign{from{opacity:0;letter-spacing:.6em}to{opacity:1;letter-spacing:.2em}}
@keyframes placeMarquee{0%{opacity:0;transform:translateY(-8px)}14%{opacity:1;transform:none}80%{opacity:1}100%{opacity:0}}
@keyframes tripRise{from{transform:translateY(-40%)}to{transform:translateY(40%)}}
@keyframes tripUp{0%{transform:translate(-50%,-50%) scale(1);opacity:1}100%{transform:translate(-50%,-320%) scale(.25);opacity:0}}
@keyframes tripDown{0%{transform:translate(-50%,-50%) scale(1);opacity:1}100%{transform:translate(-50%,260%) scale(.35);opacity:0}}
@keyframes tripFlash{0%,72%{opacity:0}86%{opacity:.9}100%{opacity:0}}
@keyframes tripDark{from{opacity:0}to{opacity:.85}}
@keyframes bubble{from{transform:translateY(0) scale(.6);opacity:0}15%{opacity:.9}to{transform:translateY(-120vh) scale(1.2);opacity:0}}
@keyframes snow{from{transform:translate(0,-10vh) rotate(0)}to{transform:translate(-30px,110vh) rotate(240deg)}}
@keyframes doorZoom{0%{transform:scale(1)}100%{transform:scale(3.2)}}
@keyframes doorGlow{0%,40%{opacity:0}100%{opacity:1}}
`;

/** a few fixed positions so nothing jumps between renders */
const dots = (n: number, seed: number) => Array.from({ length: n }, (_, i) => ({ x: (i * 37 + seed * 13) % 100, d: ((i * 53 + seed) % 60) / 100, s: 6 + ((i * 29) % 18) }));

function Trip({ planet, ms, figure, onSkip, glow }: { planet: PlacePlanet; ms: number; figure: string | null; onSkip: () => void; glow?: string }) {
  // client 2026-12-07 (idea 1): the maker's member colour from the first frame
  const def = { ...PLACES[planet], glow: glow || PLACES[planet].glow };
  const t = `${ms}ms`;
  let scene: ReactNode;
  if (def.trip === 'tower')
    // Venus: up the glowing tower — warm light streaks rushing down past you, the figure rising, a golden flash
    scene = (
      <>
        <div aria-hidden className="absolute inset-0" style={{ background: 'linear-gradient(180deg,#2a0f2e 0%,#a2402a 45%,#ffb35c 80%,#fff0c8 100%)' }} />
        <div
          aria-hidden
          className="absolute inset-x-0 -inset-y-full"
          style={{ background: 'repeating-linear-gradient(90deg, transparent 0 9%, rgba(255,214,140,.0) 9%, rgba(255,214,140,.75) 9.4%, transparent 10% 19%), repeating-linear-gradient(180deg, transparent 0 6%, rgba(255,240,200,.35) 6% 6.6%, transparent 7% 14%)', animation: `tripRise ${t} linear both` }}
        />
        {figure && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={figure} alt="" draggable={false} className="absolute left-1/2 top-1/2 w-36" style={{ animation: `tripUp ${t} cubic-bezier(.5,0,.9,.5) both`, filter: `drop-shadow(0 0 18px ${def.glow})` }} />
        )}
        <div aria-hidden className="absolute inset-0" style={{ background: '#fff4d6', animation: `tripFlash ${t} linear both` }} />
      </>
    );
  else if (def.trip === 'dive')
    // Neptune: down through the sea — bubbles rising past you, the water darkening, a cyan flash at the shell's door
    scene = (
      <>
        <div aria-hidden className="absolute inset-0" style={{ background: 'linear-gradient(180deg,#3fb6e8 0%,#1b4f9a 45%,#141a52 100%)' }} />
        {dots(26, 3).map((b, i) => (
          <span key={i} aria-hidden className="absolute bottom-[-30px] rounded-full border border-white/70 bg-white/20" style={{ left: `${b.x}%`, width: b.s, height: b.s, animation: `bubble ${ms * 0.9}ms ${b.d * ms * 0.4}ms ease-in both` }} />
        ))}
        {figure && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={figure} alt="" draggable={false} className="absolute left-1/2 top-1/2 w-36" style={{ animation: `tripDown ${t} cubic-bezier(.5,0,.9,.5) both`, filter: `drop-shadow(0 0 16px ${def.glow})` }} />
        )}
        <div aria-hidden className="absolute inset-0 bg-[#05061e]" style={{ animation: `tripDark ${t} ease-in both` }} />
        <div aria-hidden className="absolute inset-0" style={{ background: def.glow, animation: `tripFlash ${t} linear both` }} />
      </>
    );
  else
    // Pluto: the snow, the crystal door swinging open into warm light
    scene = (
      <>
        <div aria-hidden className="absolute inset-0 bg-[#0a1430]" />
        {def.tripPic && <div aria-hidden className="absolute inset-0" style={{ backgroundImage: `url(${def.tripPic})`, backgroundSize: 'cover', backgroundPosition: 'center', animation: `doorZoom ${t} cubic-bezier(.6,0,.9,.6) both` }} />}
        {dots(30, 7).map((b, i) => (
          <span key={i} aria-hidden className="absolute top-0 rounded-full bg-white/80" style={{ left: `${b.x}%`, width: b.s * 0.45, height: b.s * 0.45, boxShadow: '0 0 6px rgba(255,255,255,.8)', animation: `snow ${ms * 1.2}ms ${b.d * ms * 0.3}ms linear both` }} />
        ))}
        <div aria-hidden className="absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 50%, #ffe9b8 0%, rgba(255,233,184,.6) 30%, transparent 70%)', animation: `doorGlow ${t} ease-in both` }} />
      </>
    );
  return (
    <div className="absolute inset-0 overflow-hidden" onClick={onSkip} data-testid="place-trip" data-trip={def.trip} data-ms={ms}>
      {scene}
    </div>
  );
}
