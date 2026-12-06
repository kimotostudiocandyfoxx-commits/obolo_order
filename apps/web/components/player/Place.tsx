'use client';

import { demoGame, spellFrom, type GameView, type HomeWork } from '@obolo/shared';
import { GlowButton, MAGIC_ROUND, MAGIC_SERIF, NextIcon, PlayPauseIcon, SeekBar, tint as glowTint } from './controls';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { GameFrame } from '@/components/atelier/GamePlay';
import { getApi } from '@/lib/api';
import { bookOf, markTripSeen, placeList, placeName, PLACES, radioOf, tripMs, type PlacePlanet } from '@/lib/player/places';
import { signalTheater } from '@/lib/player/theater';
import { caseFace } from '@/lib/planetTemplate/five';
import { holdMusic } from '@/lib/planetTemplate/sfx';
import { WorkPlayer, type PlayerControls } from './WorkPlayer';
import { GestureHint, useGestures } from './useGestures';
import { bookTextStep, BOOK_TEXT_SIZES } from '@/lib/player/gestures';
import { STAGE } from '@/lib/player/stage';
import { EndCard, Preload, SCREEN_KEYFRAMES, usePlaceAmbience } from './stage';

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
  onBack: () => void;
}) {
  const def = PLACES[planet];
  const glow = accent || def.glow;
  const list = useMemo(() => placeList(work, more), [work, more]);
  const [ms] = useState(() => tripMs(planet));
  const [phase, setPhase] = useState<'trip' | 'in'>(trip ? 'trip' : 'in');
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
  if (!mounted || !list.length) return null;
  return createPortal(
    <div className="fixed inset-0 z-[1000] bg-black" data-testid="place" data-planet={planet} data-phase={phase} onClick={(e) => e.stopPropagation()}>
      <style>{PLACE_CSS + SCREEN_KEYFRAMES}</style>
      {phase === 'trip' ? (
        <Trip planet={planet} ms={ms} figure={figure ?? null} onSkip={() => land.current()} />
      ) : (
        <>
          {def.kind === 'radio' && <RadioStation planet={planet} list={list} maker={maker} name={name} accent={glow} figure={figure ?? null} onBack={onBack} />}
          {def.kind === 'game' && <GameCenter planet={planet} list={list} name={name} game={game ?? placeGame} glow={glow} onBack={onBack} />}
          {def.kind === 'book' && <Library planet={planet} list={list} name={name} glow={glow} onBack={onBack} />}
          {/* client 2026-12-06 (H9): the place's name as a marquee at the top (as Mars's NOW SHOWING) — never a band over the content; it fades by itself */}
          {sign && (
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
    </div>,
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

function Trip({ planet, ms, figure, onSkip }: { planet: PlacePlanet; ms: number; figure: string | null; onSkip: () => void }) {
  const def = PLACES[planet];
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

/** the top bar every place has: 〔もどる〕 and the place's name */
function PlaceBar({ name, onBack, glow }: { name: string; onBack: () => void; glow: string }) {
  return (
    <div className="pt-safe absolute inset-x-0 top-0 z-[10] flex items-center gap-2 bg-gradient-to-b from-black/70 to-transparent px-3 pb-6 pt-3">
      <button
        type="button"
        className="rounded-full px-4 py-1.5 text-[13px] text-white"
        style={{ fontFamily: MAGIC_ROUND, fontWeight: 800, letterSpacing: '0.1em', background: 'rgba(255,255,255,.08)', border: `1px solid ${glowTint(glow, 0.55)}`, boxShadow: `0 0 12px ${glowTint(glow, 0.3)}, inset 0 0 8px rgba(255,255,255,.08)`, backdropFilter: 'blur(8px)' }}
        onClick={(e) => {
          e.stopPropagation();
          onBack();
        }}
        data-testid="place-back"
      >
        ← もどる
      </button>
      <div className="min-w-0 flex-1 truncate pr-14 text-center text-[15px] text-white" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, letterSpacing: '0.08em', textShadow: `0 0 12px ${glow}, 0 1px 4px #000` }}>
        {name}
      </div>
    </div>
  );
}

/**
 * Venus: the booth. The show plays by itself (no ▶ to press), its picture square in the middle, the booth behind it; a
 * tap brings pause / the next show. Client 2026-12-06 (step 2, the first planet on the shared stage): a show that ends
 * brings the shared end card (〔次の番組〕 by itself after 5 s, 〔もう一度〕, 〔もどる〕) with the station's air under it
 * (a light static), and the next show loads while this one plays.
 */
function RadioStation({ planet, list, maker, name, accent, figure, onBack }: { planet: PlacePlanet; list: HomeWork[]; maker: string; name: string; accent?: string; figure: string | null; onBack: () => void }) {
  const [at, setAt] = useState(0);
  const [take, setTake] = useState(0);
  const [end, setEnd] = useState(false);
  const now = list[Math.min(at, list.length - 1)];
  const src = radioOf(now);
  const go = (k: number) => {
    setEnd(false);
    setAt(k);
  };
  const next = at + 1 < list.length ? () => go(at + 1) : null;
  const prev = at > 0 ? () => go(at - 1) : null;
  const glow = accent ?? PLACES[planet].glow;
  const up = at + 1 < list.length ? radioOf(list[at + 1]) : null;
  usePlaceAmbience(STAGE.venus.ambience, end);
  return (
    <>
      <WorkPlayer
        key={`${now.id}-${take}`}
        audio={src.audio}
        pic={src.pic}
        title={src.title}
        maker={maker}
        seconds={src.audio ? null : 6}
        heading={name}
        ground={PLACES[planet].bg}
        tint="#2a1020"
        onBack={onBack}
        onEnded={() => setEnd(true)}
        onSwipe={list.length > 1 ? (d) => (d === 1 ? next?.() : prev?.()) : undefined}
        accent={glow}
        controls={(c) => radioControls(c, next)}
      />
      {end && (
        <div className="absolute inset-0 z-[30]" data-testid="radio-end-layer">
          <EndCard
            planet="venus"
            testId="radio-end"
            icon={figure}
            maker={maker}
            title={src.title}
            jacket={src.pic}
            glow={glow}
            onAgain={() => {
              setEnd(false);
              setTake((t) => t + 1);
            }}
            onNext={next}
            onVisit={null}
            onBack={onBack}
          />
        </div>
      )}
      <Preload src={up?.audio} kind="audio" testId="radio-preload" />
      <Preload src={up?.pic} kind="image" />
    </>
  );
}

/** Venus's controls on a tap: pause / go on in the middle, ⏭ the maker's next show — the shared glass controls (client 2026-12-05) */
function radioControls(c: PlayerControls, next: (() => void) | null): ReactNode {
  const color = c.accent ?? '#ffb3d9';
  return (
    <>
      <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-5" onClick={(e) => e.stopPropagation()}>
        <GlowButton label={c.ended ? 'もう一度' : c.playing ? '止める' : '続ける'} color={color} size={68} primary breathing={c.playing} onPress={() => (c.ended ? c.replay() : c.toggle())} testId="radio-toggle">
          {c.ended ? <span className="text-2xl">↻</span> : <PlayPauseIcon playing={c.playing} size={28} />}
        </GlowButton>
        {next && (
          <GlowButton label="次の番組" color={color} size={50} onPress={next} testId="radio-next">
            <NextIcon />
          </GlowButton>
        )}
      </div>
      {c.duration ? (
        <div className="pb-safe absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-5 pt-8 pb-4" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
          <SeekBar sec={c.sec} duration={c.duration} color={color} onSeek={c.seek} playing={c.playing} testId="radio-progress" />
        </div>
      ) : null}
    </>
  );
}

/** Neptune: the shell-house arcade. The game runs in a cabinet in the middle; the maker's other games below to switch */
function GameCenter({ planet, list, name, game, glow, onBack }: { planet: PlacePlanet; list: HomeWork[]; name: string; game: (w: HomeWork) => Promise<GameView | null>; glow: string; onBack: () => void }) {
  const def = PLACES[planet];
  const [at, setAt] = useState(0);
  const now = list[Math.min(at, list.length - 1)];
  const [g, setG] = useState<GameView | null | 'none'>(null);
  useEffect(() => {
    let live = true;
    setG(null);
    game(now)
      .then((x) => live && setG(x ?? 'none'))
      .catch(() => live && setG('none'));
    return () => {
      live = false;
    };
  }, [now, game]);
  return (
    <div className="absolute inset-0 overflow-hidden" data-testid="game-center">
      <div aria-hidden className="absolute inset-0" style={{ backgroundImage: `url(${def.bg})`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundColor: '#141a52' }} />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/60" />
      <PlaceBar name={name} onBack={onBack} glow={glow} />
      {/* the cabinet: a marquee with the game's name, the screen, a little control deck */}
      <div className="absolute left-1/2 top-[13%] w-[min(86vw,460px,46dvh)] -translate-x-1/2 rounded-[22px] p-3 pb-4" style={{ background: 'linear-gradient(180deg,#3a1f6e,#1d0f3f)', boxShadow: `0 0 0 3px #0c0624, 0 0 26px ${glow}, inset 0 0 18px rgba(0,0,0,.6)` }} data-testid="arcade-cabinet">
        <div className="mb-2 truncate rounded-lg px-3 py-1.5 text-center text-sm font-black text-white" style={{ background: 'linear-gradient(90deg,#ff5fd2,#5ff0ff)', textShadow: '0 1px 3px #000' }} data-testid="arcade-marquee">
          {now.title || 'GAME'}
        </div>
        <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-black ring-2 ring-black">
          {g && g !== 'none' ? (
            <GameFrame game={g} own={false} className="h-full w-full" />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-center text-sm font-bold text-white/80">{g === 'none' ? 'このゲームは、いまは遊べないみたい' : 'じゅんびちゅう…'}</div>
          )}
        </div>
        <div aria-hidden className="mt-3 flex items-center justify-center gap-6">
          <span className="h-6 w-6 rounded-full bg-[#2b2b3f] shadow-[inset_0_-3px_0_#000]" />
          <span className="h-5 w-5 rounded-full bg-[#ff5fd2] shadow-[0_0_8px_#ff5fd2]" />
          <span className="h-5 w-5 rounded-full bg-[#5ff0ff] shadow-[0_0_8px_#5ff0ff]" />
        </div>
      </div>
      {list.length > 1 && (
        <div className="pb-safe absolute inset-x-0 bottom-0 z-[5] flex gap-2 overflow-x-auto px-4 pb-4 pt-2" data-testid="arcade-games">
          {list.map((w, i) => {
            const face = caseFace(w.id, w.title ?? '');
            return (
              <button
                key={w.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setAt(i);
                }}
                className={`h-20 w-16 shrink-0 rounded-md bg-cover bg-center ring-2 ${i === at ? 'ring-cyan-300' : 'ring-white/30'}`}
                style={{ backgroundImage: w.thumbUrl ? `url(${w.thumbUrl})` : `radial-gradient(circle at 30% 25%, ${face.a}, ${face.b} 70%)` }}
                aria-label={w.title ?? 'ゲーム'}
              >
                {!w.thumbUrl && <em className="text-xl not-italic">{face.glyph}</em>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Pluto: the crystal library. The book opens in the middle, page by page (a swipe or the arrows); the maker's other books on a shelf below */
function Library({ planet, list, name, glow, onBack }: { planet: PlacePlanet; list: HomeWork[]; name: string; glow: string; onBack: () => void }) {
  const def = PLACES[planet];
  const [at, setAt] = useState(0);
  const now = list[Math.min(at, list.length - 1)];
  const book = useMemo(() => bookOf(now), [now]);
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [now]);
  const p = book.pages[Math.min(page, book.pages.length - 1)];
  const go = (d: 1 | -1) => setPage((x) => Math.max(0, Math.min(book.pages.length - 1, x + d)));
  // the shared gestures: sideways turns the page, down goes back, a double tap cheers, two fingers make the letters bigger / smaller
  const [textAt, setTextAt] = useState(1);
  const g = useGestures({ onNext: () => go(1), onPrev: () => go(-1), onClose: onBack, onCheer: () => undefined, onZoom: (z) => setTextAt((i) => bookTextStep(i, z)) });
  // the page arrows: a small round button in the book's gold (client 2026-12-05)
  const pageBtn = { color: '#3a2a14', background: 'radial-gradient(circle at 35% 30%, #fff8e6, #ead6a6)', border: '1px solid #c9a75a', boxShadow: '0 1px 3px rgba(0,0,0,.25), 0 0 8px rgba(201,167,90,.35)' };
  return (
    <div className="absolute inset-0 touch-manipulation overflow-hidden" data-testid="library" {...g.bind}>
      <div aria-hidden className="absolute inset-0" style={{ backgroundImage: `url(${def.bg})`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundColor: '#0a1430' }} />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/60" />
      <PlaceBar name={name} onBack={onBack} glow={glow} />
      <div
        className="absolute left-1/2 top-[12%] flex max-h-[82%] w-[min(86vw,460px,42dvh)] -translate-x-1/2 flex-col overflow-hidden rounded-[14px] text-[#3a2a14]"
        style={{ background: 'linear-gradient(180deg,#fbf3df,#f1e3c2)', boxShadow: '0 0 0 6px #1e2a5a, 0 0 0 8px #c9a75a, 0 18px 40px rgba(0,0,0,.6)' }}
        data-testid="book-reader"
        data-page={page + 1}
      >
        <div className="truncate border-b border-[#c9a75a]/60 px-4 py-2 text-center text-[16px]" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, letterSpacing: '0.06em' }}>{book.title}</div>
        {p.pic && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.pic} alt="" draggable={false} className="aspect-square w-full object-cover" />
        )}
        <div className="min-h-[5.5em] overflow-y-auto whitespace-pre-wrap px-5 py-3 leading-relaxed" style={{ fontFamily: MAGIC_SERIF, fontWeight: 600, fontSize: BOOK_TEXT_SIZES[textAt] }} data-testid="book-text" data-size={BOOK_TEXT_SIZES[textAt]} data-gesture-skip>
          {p.text}
        </div>
        <div className="flex items-center justify-between border-t border-[#c9a75a]/60 px-3 py-2 text-sm font-black">
          <button type="button" className="flex h-9 w-9 items-center justify-center rounded-full disabled:opacity-25" style={pageBtn} disabled={page === 0} onClick={() => go(-1)} aria-label="前のページ" data-testid="book-prev">
            <span className="block rotate-180"><NextIcon size={14} /></span>
          </button>
          <span className="text-xs tabular-nums" style={{ fontFamily: MAGIC_SERIF, fontWeight: 700 }}>
            {page + 1} / {book.pages.length}
          </span>
          <button type="button" className="flex h-9 w-9 items-center justify-center rounded-full disabled:opacity-25" style={pageBtn} disabled={page >= book.pages.length - 1} onClick={() => go(1)} aria-label="次のページ" data-testid="book-next">
            <NextIcon size={14} />
          </button>
        </div>
        {/* a cast member reads their own book aloud, page by page */}
        {p.voice && <audio key={`${now.id}-${page}`} src={p.voice} autoPlay />}
      </div>
      {g.hearts}
      <GestureHint id="library" text="左右でページをめくる・2本指で文字を大きく" />
      {list.length > 1 && (
        <div className="pb-safe absolute inset-x-0 bottom-0 z-[5] flex gap-2 overflow-x-auto px-4 pb-4 pt-2" data-testid="library-shelf">
          {list.map((w, i) => (
            <button
              key={w.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setAt(i);
              }}
              className={`flex h-20 w-14 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-[#1e2a5a] bg-cover bg-center px-1 text-[10px] font-black text-amber-100 ring-2 ${i === at ? 'ring-amber-300' : 'ring-white/25'}`}
              style={w.thumbUrl ? { backgroundImage: `url(${w.thumbUrl})` } : undefined}
              aria-label={w.title ?? '本'}
            >
              {!w.thumbUrl && (w.title ?? '本')}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
