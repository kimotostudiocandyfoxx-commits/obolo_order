'use client';

import { phraseBreaks } from '@/lib/story/phrases';
import { InkLine } from '../InkGlyphs';
import { InkButton } from '@/components/brushui';
import { OpenerKeep } from '../OpenerKeep';
import type { GameView, HomeWork, WorkTags } from '@obolo/shared';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { GameFull } from '@/components/atelier/GamePlay';
import { Place } from '@/components/player/Place';
import { Theater, type WarpFrom } from '@/components/player/Theater';
import { MarsShow } from '@/components/player/MarsShow';
import { VenusShow } from '@/components/player/VenusShow';
import { NeptuneShow } from '@/components/player/NeptuneShow';
import { PlutoShow } from '@/components/player/PlutoShow';
import { UranusShow } from '@/components/player/UranusShow';
import { TheaterRoom } from '@/components/player/TheaterRoom';
import { CoverCard } from '@/components/player/NeptuneArcade';
import { coverOf, coverTemplate } from '@/lib/player/neptuneArcade';
import { lightPicture } from '@/lib/player/ship';
import { CONTROL_KEYFRAMES } from '@/components/player/controls';
import { GestureHint, useGestures } from '@/components/player/useGestures';
import { GlowPill, PillGlyph, type PillIcon } from '@/components/player/controls/GlowPill';
import { isRoomTypePlanet, marsColourHex } from '@obolo/shared';
import { MARS_PLAYED_EVENT, marsColourOfWork, marsRiderPicture, memberColourOfWork, reportMarsPlayed } from '@/lib/player/marsRoom';
import { MISAKO_WORK_ID } from '@/lib/player/theater';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { isPlacePlanet, PLACES } from '@/lib/player/places';
import { castOfWork } from '@/lib/planetTemplate/castWorks';
import { templateConfig } from '@/lib/planetTemplate/config';
import {
  bookOpening,
  caseFace,
  FIVE,
  fiveTitleOf,
  fiveTitleStyle,
  goodsKindOfWork,
  isAudioUrl,
  OPEN_MS,
  RADIO_VOICE_MS,
  SHELF_ASPECT,
  titleFit,
  waveBars,
  WHO_CORNER,
  WHO_NAME,
  type FiveKind,
  type FivePlanet,
} from '@/lib/planetTemplate/five';
import { letterKind } from '@/lib/planetTemplate/mercury';
import { CastViewer } from '../cast/CastViewer';
import { useTitleFont } from '../mercury/SongStage';
import type { TemplateHooks } from '../PlanetTemplateHome';
import type { ProfileMiddleSlot } from '../Profile';
import type { OpenWork, WorkOpener } from '../WorkView';
import f from './Five.module.css';
import { GoodsMock } from './GoodsMock';
import { PooledMedia } from '@/components/player/PooledMedia';

/** after two frames (so a transition runs from where it was placed) */
function useNextFrame() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setOn(true)));
    return () => cancelAnimationFrame(id);
  }, []);
  return on;
}

/** the title under the work, in the work's own font (05 共通), letter by letter; no label, no by (M-R310) */
/** the title's letters in phrases (lib/story/phrases): each group is kept on one line */
function titlePhrases(title: string): { at: number; chars: string[] }[] {
  const chars = [...title];
  const breaks = phraseBreaks(title);
  const out: { at: number; chars: string[] }[] = [];
  let cur: string[] = [];
  let at = 0;
  chars.forEach((ch, i) => {
    cur.push(ch);
    if (breaks.has(i) || i === chars.length - 1) {
      out.push({ at, chars: cur });
      at = i + 1;
      cur = [];
    }
  });
  return out;
}

export function FiveTitle({ kind, title, tags, className = '' }: { kind: FiveKind; title: string; tags?: WorkTags | null; className?: string }) {
  const st = fiveTitleStyle(kind, title, tags);
  useTitleFont(st.family, title);
  // a long title wraps to two lines, and shrinks when two are not enough (never off the screen); the book's own page title is the page's
  const [w, setW] = useState(390);
  useEffect(() => {
    const fit = () => setW(window.innerWidth || 390);
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  if (!title) return null;
  const fit = className ? { lines: 1 as const, size: null } : titleFit(title, w);
  return (
    <div
      className={`${f.ttl} ${f[`m_${st.motion}`] ?? ''} ${fit.lines === 2 ? f.two : ''} ${className}`}
      style={{ fontFamily: `'${st.font}', var(--font-sans)`, ...(fit.size ? { fontSize: fit.size } : {}) }}
      data-testid="five-title"
      data-lines={fit.lines}
    >
      {/* stage 1 (2026-12-14, C3/red flag 4: 「KIMORINの / 、発明…」): the letters grouped by phrase (BudouX) — a line breaks only
          between phrases, so a comma never starts a line and a word is never split */}
      {titlePhrases(title).map((ph) => (
        <i key={ph.at} style={{ display: 'inline-block', whiteSpace: 'nowrap', fontStyle: 'normal' }}>
          {ph.chars.map((ch, k) => {
            const i = ph.at + k;
            return (
              <span key={i} className={f[letterKind(ch)]} style={{ animationDelay: `${(0.25 + i * 0.05).toFixed(2)}s` }}>
                {ch === ' ' ? ' ' : ch}
              </span>
            );
          })}
        </i>
      ))}
    </div>
  );
}

const picOf = (w: HomeWork) => w.thumbUrl || null;

/**
 * 05 how a work opens, per planet (the prototype's viewer): Mars an MV on a square screen with its sound, the title under
 * it; Venus the show's thumbnail (not a spinning record), ON AIR and a wave, the show in its maker's voice; Uranus the art
 * printed on a tote bag; Pluto an open book (the picture on the left page, the title and how it begins on the right);
 * Neptune the game's case and a blinking PRESS START (pressed on the home or a shelf: the game itself, in its sandbox).
 * `playing`: in ▶ (Mars: once to the end, then `onDone`); elsewhere an MV loops until it is closed.
 */
export function FiveViewer({
  planet,
  work,
  playing = false,
  closing = false,
  onDone,
  onStart,
  onFinish,
  top,
  quiet = false,
}: {
  planet: FivePlanet;
  work: HomeWork;
  playing?: boolean;
  closing?: boolean;
  onDone?: () => void;
  /** Neptune: PRESS START (none: it only blinks) */
  onStart?: () => void;
  /** the cast's picture book has closed and flown away (handoff 08 §3): the work closes */
  onFinish?: () => void;
  /** where it opens instead of the planet's own place (the sky: lower, under the maker's name, 07 §3) */
  top?: number;
  /** client 2026-12-04: shown, not started (Venus's show waits for its radio station) */
  quiet?: boolean;
}) {
  const def = FIVE[planet];
  const on = useNextFrame();
  const title = fiveTitleOf(work);
  const pic = picOf(work);
  const done = useRef(onDone);
  done.current = onDone;
  // Venus: the show starts a moment after the viewer (in its maker's voice)
  const [voice, setVoice] = useState(false);
  useEffect(() => {
    if (def.kind !== 'radio' || !work.url || quiet) return;
    const id = setTimeout(() => setVoice(true), RADIO_VOICE_MS);
    return () => clearTimeout(id);
  }, [def.kind, work.url, quiet]);
  const style = { top: `${(top ?? def.top) * 100}%`, ['--glow' as string]: def.glow } as CSSProperties;
  const cls = `${f.vw} ${f[def.kind]} ${on && !closing ? f.on : ''}`;
  // the cast's own works (handoff 08 §3 / §6): the film under the song, the goods' picture, the picture book, the tap game
  const cast = castOfWork(work)?.cast;
  // quiet (client 2026-12-04): a cast member's book / game is only shown on the home — it is read / played in their place
  if (cast && planet !== 'venus' && !quiet)
    return <CastViewer planet={planet} cast={cast} className={`${f.vw} ${on && !closing ? f.on : ''}`} screenClass={f.scr} style={style} playing={playing} onDone={() => done.current?.()} onFinish={onFinish} title={<FiveTitle kind={def.kind} title={title} tags={work.tags} />} />;
  if (def.kind === 'mv') {
    const audio = isAudioUrl(work.url);
    return (
      <div className={cls} style={style} data-testid="five-viewer" data-kind="mv">
        <div className={f.scr} data-testid="mv-screen">
          {audio || !work.url ? <i style={{ backgroundImage: pic ? `url(${pic})` : undefined }} /> : <video src={work.url} poster={pic ?? undefined} autoPlay playsInline loop={!playing} onEnded={() => done.current?.()} onError={() => done.current?.()} />}
        </div>
        {audio && work.url && <PooledMedia kind="audio" src={work.url} autoPlay loop={!playing} onEnded={() => done.current?.()} onError={() => done.current?.()} />}
        <FiveTitle kind="mv" title={title} tags={work.tags} />
      </div>
    );
  }
  if (def.kind === 'radio')
    return (
      <div className={cls} style={style} data-testid="five-viewer" data-kind="radio">
        <div className={f.thumb} style={{ backgroundImage: pic ? `url(${pic})` : undefined }} data-testid="radio-thumb" />
        <span className={f.air}>放送中</span>
        <div className={f.wave} aria-hidden>
          {waveBars().map((b, i) => (
            <b key={i} style={{ height: b.h, animationDelay: `${b.delay}s` }} />
          ))}
        </div>
        <FiveTitle kind="radio" title={title} tags={work.tags} />
        {voice && work.url && <PooledMedia kind="audio" src={work.url} autoPlay />}
      </div>
    );
  if (def.kind === 'goods')
    return (
      <div className={cls} style={style} data-testid="five-viewer" data-kind="goods">
        {/* story 2026-11-25: the art on its own kind (トート, Tシャツ, ステッカー, アクスタ, マグカップ, 缶バッジ), drawn in code */}
        <div className={f.goods} data-testid="tote">
          <GoodsMock kind={goodsKindOfWork(work)} art={pic} width={240} sway />
        </div>
        <FiveTitle kind="goods" title={title} tags={work.tags} />
      </div>
    );
  if (def.kind === 'book') {
    const lines = bookOpening(work.text);
    return (
      <div className={cls} style={style} data-testid="five-viewer" data-kind="book">
        <div className={f.book} data-testid="open-book">
          <div className={`${f.pg} ${f.l} ${pic ? '' : f.plain}`} style={{ backgroundImage: pic ? `url(${pic})` : undefined }}>
            {!pic && <span>{title}</span>}
          </div>
          <div className={`${f.pg} ${f.r}`}>
            <FiveTitle kind="book" title={title} tags={work.tags} className={f.h4} />
            {lines.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </div>
      </div>
    );
  }
  const face = caseFace(work.id, title);
  return (
    <div className={cls} style={style} data-testid="five-viewer" data-kind="game">
      <div className={f.case} data-testid="game-case">
        <i style={pic ? { backgroundImage: `url(${pic})` } : { backgroundImage: `radial-gradient(circle at 30% 25%, ${face.a}, ${face.b} 70%)` }}>{!pic && <em>{face.glyph}</em>}</i>
        <b>ゲーム</b>
      </div>
      <FiveTitle kind="game" title={title} tags={work.tags} />
      {/* stage 2 (client 2026-12-14, 海王星): no blinking English — a brush 〔あそぶ〕 where it starts here */}
      {onStart ? (
        <InkButton
          variant="primary"
          size="md"
          className={f.start}
          onClick={(e) => {
            e.stopPropagation();
            onStart();
          }}
          data-testid="press-start"
        >
          あそぶ
        </InkButton>
      ) : null /* the pop-up's own 〔ゲームセンターへ行く〕 says it; a second line under the title only crowded small phones */}
    </div>
  );
}

/** what the five's hooks need from the page: a flown game to play (GET /moon/games/:id; the sample: a demo game) */
export interface FiveDeps {
  game?: (w: HomeWork) => Promise<GameView | null>;
}

/** Neptune: PRESS START → the game full screen in its sandbox (a friend's never reports itself broken) */
function useGame(planet: FivePlanet, deps: FiveDeps, w: HomeWork) {
  const [game, setGame] = useState<GameView | null>(null);
  const start = planet === 'neptune' && deps.game ? () => void deps.game!(w).then((g) => g && setGame(g)) : undefined;
  // the game is portalled over everything; its taps must not close the work under it (React bubbles through portals)
  const full = game ? (
    <div onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
      <GameFull game={game} own={w.rel === 'own'} onClose={() => setGame(null)} />
    </div>
  ) : null;
  return { start, full, open: !!game };
}

/** a tap closes only after a moment (popG5's 300 ms), then the viewer goes and the figure flies back to your place */
function useClose(onClosed: () => void, after: number) {
  const [t0] = useState(() => performance.now());
  const [closing, setClosing] = useState(false);
  const closed = useRef(onClosed);
  closed.current = onClosed;
  const close = () => {
    if (closing || performance.now() - t0 < OPEN_MS.closeAfter) return;
    setClosing(true);
    setTimeout(() => closed.current(), after);
  };
  return { closing, close };
}

/**
 * client 2026-12-06: the pop-up's buttons belong to the work — centred under it (title included) on a standing phone,
 * beside it and vertically centred on one on its side; never over the picture, never past the screen's edge. Measured from
 * the viewer itself (every planet's and every cast member's viewer has its own size).
 */
function useActsPlace(box: RefObject<HTMLDivElement | null>, on: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ x: number; y: number; side: 'under' | 'beside'; tight?: boolean } | null>(null);
  const fullH = useRef(0);
  useEffect(() => {
    if (!on) return;
    const measure = () => {
      const b = box.current;
      const a = ref.current;
      const vw = b?.querySelector<HTMLElement>('[data-testid="five-viewer"]');
      if (!b || !a || !vw) return;
      const B = b.getBoundingClientRect();
      const r = vw.getBoundingClientRect();
      const W = B.width;
      const H = B.height;
      const aw = a.offsetWidth;
      const ah = a.offsetHeight;
      const side: 'under' | 'beside' = W > H && H < 600 ? 'beside' : 'under';
      const edge = 12;
      // stage 1 (2026-12-14, red flag 5: on an iPhone SE 〔ラジオ局へ行く〕 sat on the title's second line): a column that does
      // not fit under the viewer lays its quiet buttons side by side (one row less). Decided on the column's full height
      // (kept from when it stood in one column), so the choice never flips back and forth
      if (a.dataset.tight !== '1') fullH.current = ah;
      const tight = side === 'under' && r.bottom - B.top + 20 + fullH.current > H - 16;
      const next =
        side === 'under'
          ? { side, tight, x: Math.min(Math.max(r.left - B.left + r.width / 2, aw / 2 + edge), W - aw / 2 - edge), y: Math.min(r.bottom - B.top + 20, H - ah - 16) }
          : { side, x: Math.min(r.right - B.left + 32, W - aw - edge), y: Math.min(Math.max(r.top - B.top + r.height / 2, ah / 2 + edge), H - ah / 2 - edge) };
      setPlace((p) => (p && p.side === next.side && !!p.tight === !!(next as { tight?: boolean }).tight && Math.abs(p.x - next.x) < 1 && Math.abs(p.y - next.y) < 1 ? p : next));
    };
    measure();
    // the viewer bounces in (0.45 s) and its picture / title font may load late: measure again as it settles
    const ids = [120, 480, 900, 1600].map((t) => setTimeout(measure, t));
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro && box.current) {
      ro.observe(box.current);
      const vw = box.current.querySelector('[data-testid="five-viewer"]');
      if (vw) ro.observe(vw);
    }
    window.addEventListener('resize', measure);
    return () => {
      ids.forEach(clearTimeout);
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [box, on]);
  const style: CSSProperties | undefined = place
    ? place.side === 'under'
      ? { left: place.x, top: place.y, transform: 'translateX(-50%)', ...(place.tight ? { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', width: 'min(92vw, 360px)', rowGap: 6, columnGap: 8 } : {}) }
      : { left: place.x, top: place.y, transform: 'translateY(-50%)' }
    : undefined;
  return { ref, style, side: place?.side ?? 'under', ready: !!place, tight: !!place?.tight };
}

const at = (p: { x: number; y: number }) => `translate3d(${p.x * 100}cqw, ${p.y * 100}cqh, 0)`;
/**
 * client 2026-12-06: the corner figure and its name stay on screen on a short (sideways) screen — the figure no lower than
 * 72px from the bottom, its name under it no lower than 30px from the bottom (upright: as before, 92% / 95.5%)
 */
const CORNER_AT = `translate3d(${WHO_CORNER.x * 100}cqw, min(${WHO_CORNER.y * 100}cqh, calc(100cqh - 72px)), 0)`;
const NAME_TOP = `min(${WHO_NAME.y * 100}%, calc(100% - 30px))`;

/** popG5: the figure tapped goes to the bottom left with its name; the viewer opens; a tap closes and it flies home */
function HomeOpen({ planet, o, deps }: { planet: FivePlanet; o: OpenWork; deps: FiveDeps }) {
  const place = templateConfig(planet).place;
  const c = useClose(o.close, OPEN_MS.viewerOut + OPEN_MS.toPlace);
  const moved = useNextFrame();
  const [named, setNamed] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setNamed(true), OPEN_MS.name);
    return () => clearTimeout(id);
  }, []);
  const g = useGame(planet, deps, o.work);
  // client 2026-12-06 (Mars on GPT): the figure is their rider (never the old painted Mars figure); whoever was watched flies
  // away when it closes and the next flies in (the story's MISAKO⭐︎ stays for the story)
  const mars = planet === 'mars';
  const figure = mars ? marsRiderPicture(o.person.id, o.work) : o.figure;
  useEffect(() => {
    if (!mars || o.work.id === MISAKO_WORK_ID) return;
    const id = o.person.id;
    return () => reportMarsPlayed([id]);
  }, [mars, o.person.id, o.work.id]);
  // client 2026-12-04 (Mars): under the work, 〔シアターで観る〕〔とじる〕; the theater (a warp, then the maker's theater)
  const theaterOk = planet === 'mars';
  const [theater, setTheater] = useState(false);
  // client 2026-12-06: where the rider is on the page as 〔シアターで観る〕 is tapped (the warp dives into its disc there)
  const [warpFrom, setWarpFrom] = useState<WarpFrom | null>(null);
  const goTheater = () => {
    const r = openRef.current?.querySelector('[data-testid="front-figure"]')?.getBoundingClientRect();
    setWarpFrom(r && r.width > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null);
    setTheater(true);
  };
  // client 2026-12-04: Venus / Neptune / Pluto the same way — the work shown (not started), 〔<place>へ行く〕〔とじる〕
  const spot = isPlacePlanet(planet) ? planet : null;
  const [visit, setVisit] = useState(false);
  // client 2026-12-06 (step 3): the place's warp dives in from where the figure is as 〔〇〇へ行く〕 is tapped
  const goPlace = () => {
    const r = openRef.current?.querySelector('[data-testid="front-figure"]')?.getBoundingClientRect();
    setWarpFrom(r && r.width > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null);
    setVisit(true);
  };
  const acts = (theaterOk || !!spot) && !c.closing && !theater && !visit;
  // client 2026-12-06: the main button glows in their rider's colour on Mars, the place's light elsewhere
  // client 2026-12-06: Venus / Neptune / Pluto the same — the maker's member colour (the place's own light only when unknown)
  const member = memberColourOfWork(o.work);
  const actsColour = mars ? marsColourHex(marsColourOfWork(o.person.id, o.work)) : member ? marsColourHex(member) : spot ? PLACES[spot].glow : FIVE[planet].glow;
  const openRef = useRef<HTMLDivElement>(null);
  const actsPlace = useActsPlace(openRef, acts);
  // the shared gestures: a tap outside or a swipe down closes, a double tap cheers (off while their place or a game is open
  // over it — those are portals, and their touches bubble here through React)
  const gest = useGestures({ onTap: c.close, onClose: c.close, onCheer: () => undefined }, { off: theater || visit || g.open || c.closing });
  const toProfile = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    o.openProfile(o.person.id);
  };
  const from = o.from ? `translate3d(${o.from.x}px, ${o.from.y}px, 0) scale(${o.from.size})` : `${CORNER_AT} scale(${WHO_CORNER.size})`;
  const pos = c.closing ? `${at(place)} scale(0.25)` : moved ? `${CORNER_AT} scale(${WHO_CORNER.size})` : from;
  return (
    <div ref={openRef} className={`${f.open} touch-manipulation`} {...gest.bind} data-testid="work-view" data-planet={planet} data-closing={c.closing ? '1' : '0'}>
      {/* the work as before; gone while the theater plays (its sound is the theater's then) */}
      {!theater && !visit && <FiveViewer planet={planet} work={o.work} closing={c.closing} onStart={spot ? undefined : g.start} onFinish={c.close} quiet={!!spot} />}
      {acts && (
        <div
          ref={actsPlace.ref}
          className={f.theaterActs}
          style={actsPlace.style}
          data-side={actsPlace.side}
          data-tight={actsPlace.tight ? '1' : undefined}
          data-ready={actsPlace.ready ? '1' : '0'}
          data-testid="theater-acts"
        >
          <style>{CONTROL_KEYFRAMES}</style>
          <GlowPill
            label={spot ? PLACES[spot].go : 'シアターで観る'}
            color={actsColour}
            icon={<PillGlyph kind={spot ? (PLACES[spot].kind as PillIcon) : 'theater'} />}
            onPress={() => (spot ? goPlace() : goTheater())}
            testId={spot ? 'place-go' : 'theater-go'}
          />
          <OpenerKeep />
          <GlowPill label="とじる" color={actsColour} ghost onPress={c.close} testId="theater-close" />
        </div>
      )}
      {/* M-R412: that person's own theater — the work tapped, then their other films */}
      {theater && <Theater work={o.work} maker={o.person.name} personId={o.person.id} mine={o.person.rel === 'own'} rider={figure} more={o.person.works} pool={o.people ?? []} from={warpFrom} onBack={o.close} />}
      {/* client 2026-12-04: that person's own radio station / game center / library */}
      {visit && spot && <Place planet={spot} work={o.work} maker={o.person.name} figure={o.figure} more={o.person.works} game={deps.game} accent={actsColour} from={warpFrom} onBack={o.close} />}
      {figure && !theater && !visit && (
        <div className={`${f.fly} ${c.closing ? f.gone : ''}`} style={{ transform: pos }} role="button" aria-label={`${o.person.name}のプロフィール`} onClick={toProfile} data-testid="front-figure">
          <img src={figure} alt="" draggable={false} />
        </div>
      )}
      {named && !c.closing && (
        <button type="button" className={f.who} style={{ left: `${WHO_NAME.x * 100}%`, top: NAME_TOP, ['--who' as string]: actsColour }} onClick={toProfile} data-testid="five-who">
          {o.person.name}
        </button>
      )}
      {g.full}
      {gest.hearts}
      {!c.closing && !theater && !visit && <GestureHint id="work-card" text="下にスワイプで閉じる・ダブルタップで応援" top="calc(env(safe-area-inset-top) + 10px)" />}
    </div>
  );
}

/** playG5: in ▶ the visitor is the play view's own; the viewer opens over the view (Mars: until its MV has played) */
function PlayOpen({ planet, o }: { planet: FivePlanet; o: OpenWork }) {
  return (
    <div className={`${f.open} ${f.inPlay}`} data-testid="work-view" data-planet={planet}>
      <FiveViewer planet={planet} work={o.work} playing onDone={o.onDone} />
    </div>
  );
}

/** a work on the shelf tapped: the same viewer over the profile; a tap closes it */
function ProfileOpen({ planet, o, deps }: { planet: FivePlanet; o: OpenWork; deps: FiveDeps }) {
  const c = useClose(o.close, OPEN_MS.viewerOut);
  const g = useGame(planet, deps, o.work);
  const gest = useGestures({ onTap: c.close, onClose: c.close, onCheer: () => undefined }, { off: g.open || c.closing });
  return (
    <div className={`${f.open} ${f.clear} touch-manipulation`} {...gest.bind} data-testid="work-view" data-planet={planet}>
      <FiveViewer planet={planet} work={o.work} closing={c.closing} onStart={g.start} onFinish={c.close} />
      {g.full}
      {gest.hearts}
    </div>
  );
}

export function fiveOpener(planet: FivePlanet, deps: FiveDeps = {}): WorkOpener {
  const Opener: WorkOpener = (o) => {
    if (o.where === 'play') return <PlayOpen key={o.work.id} planet={planet} o={o} />;
    if (o.where === 'profile') return <ProfileOpen key={o.work.id} planet={planet} o={o} deps={deps} />;
    return <HomeOpen key={o.work.id} planet={planet} o={o} deps={deps} />;
  };
  return Opener;
}

/** what each planet's shelf is called (for the screen reader) and says when it is empty */
const SHELF: Record<FiveKind, { label: string; none: string }> = {
  mv: { label: 'MV', none: 'まだ、ここにはMVがないよ' },
  radio: { label: '番組', none: 'まだ、ここには番組がないよ' },
  goods: { label: 'グッズ', none: 'まだ、ここにはグッズがないよ' },
  book: { label: '本', none: 'まだ、ここには本がないよ' },
  game: { label: 'ゲーム', none: 'まだ、ここにはゲームがないよ' },
};

/**
 * 05 the profile's middle (the prototype's pgal per kind): Mars the MVs' thumbnails, Venus the shows' thumbnails, Uranus
 * the goods on shelves (each a small tote), Pluto a bookshelf (the covers as spines and faces), Neptune the cases on
 * shelves. Two columns, scrolling down; a tap opens the work the planet's way.
 */
export function fiveShelf(planet: FivePlanet): ProfileMiddleSlot {
  const kind = FIVE[planet].kind;
  const Shelf: ProfileMiddleSlot = ({ person, open, current }) =>
    person.works.length ? (
      <div className={`${f.gal} ${f[`g_${kind}`]}`} data-testid="five-shelf" data-kind={kind}>
        {person.works.map((w) => {
          const pic = picOf(w);
          const title = fiveTitleOf(w);
          const card = kind === 'game' && coverOf(w).kind === 'card';
          const face = kind === 'game' && !pic && !card ? caseFace(w.id, title) : null;
          return (
            <button
              key={w.id}
              type="button"
              className={`${f.fr} ${current === w.id ? f.cur : ''}`}
              style={{ aspectRatio: String(SHELF_ASPECT[kind]), backgroundImage: kind === 'goods' || card ? undefined : pic ? `url(${pic})` : face ? `radial-gradient(circle at 30% 25%, ${face.a}, ${face.b} 70%)` : undefined }}
              onClick={() => open(w)}
              aria-label={title || SHELF[kind].label}
            >
              {kind === 'goods' && <GoodsMock kind={goodsKindOfWork(w)} art={pic} width={118} />}
              {kind === 'book' && !pic && <em>{title}</em>}
              {/* audit H3: a game with no cover (or only its maker's chibi) is the arcade's drawn card, never one kana */}
              {kind === 'game' && coverOf(w).kind === 'card' && <CoverCard id={w.id} title={title} template={coverTemplate(w)} figure={(coverOf(w) as { figure: string | null }).figure} size={120} glow={(() => { const c = memberColourOfWork(w); return c ? marsColourHex(c) : '#7fe3ff'; })()} />}
            </button>
          );
        })}
      </div>
    ) : person.mine && isRoomTypePlanet(planet) ? (
      // stage 2 polish (client 2026-12-14): your own empty room already says 「ここにあなたの〇〇が飾られるよ」 in its frame —
      // one message, not two
      null
    ) : (
      <div className={f.none}>
        <InkLine>{SHELF[kind].none}</InkLine>
      </div>
    );
  return Shelf;
}

/** the five's hooks for the common template (handoff 05): their opener and the profile's shelf; the rest is the template's */
export function fiveHooks(planet: FivePlanet, deps: FiveDeps = {}): TemplateHooks {
  const base: TemplateHooks = { opener: fiveOpener(planet, deps), profileMiddle: fiveShelf(planet) };
  // client 2026-12-06: Venus / Neptune / Pluto, like Mars — each name glows in its maker's member colour
  if (isPlacePlanet(planet))
    return {
      ...base,
      // client 2026-12-07 (金星のショー): ダイヤルを回す / 雲のサーフィン, from 〔ショー〕 on the home and in マイラジオ局
      ...(planet === 'venus' ? { show: ({ people, own, onOpenPerson, onClose, auto }: Parameters<NonNullable<TemplateHooks['show']>>[0]) => <VenusShow people={people} own={own} onOpenPerson={onOpenPerson} onClose={onClose} auto={auto} /> } : {}),
      // client 2026-12-07 (海王星のショー): 深海の水族館 / 潜水艦ダイブ, from 〔ショー〕 on the home and in マイゲームセンター
      ...(planet === 'neptune' ? { show: ({ people, own, onOpenPerson, onClose, auto }: Parameters<NonNullable<TemplateHooks['show']>>[0]) => <NeptuneShow people={people} own={own} onOpenPerson={onOpenPerson} onClose={onClose} auto={auto} /> } : {}),
      // client 2026-12-07 (冥王星のショー): 本の流れ星 / 雪原のそり, from 〔ショー〕 on the home and in マイ図書館
      ...(planet === 'pluto' ? { show: ({ people, own, onOpenPerson, onClose, auto }: Parameters<NonNullable<TemplateHooks['show']>>[0]) => <PlutoShow people={people} own={own} onOpenPerson={onOpenPerson} onClose={onClose} auto={auto} /> } : {}),
      // client 2026-12-07 (天王星のショー): ランウェイ / ガチャ, from 〔ショー〕 on the home and in マイショップ
      ...(planet === 'uranus' ? { show: ({ people, own, onOpenPerson, onClose, auto }: Parameters<NonNullable<TemplateHooks['show']>>[0]) => <UranusShow people={people} own={own} onOpenPerson={onOpenPerson} onClose={onClose} start={auto} /> } : {}),
      nameColour: (p) => {
        const c = memberColourOfWork(p.works[0] ?? null);
        return c ? marsColourHex(c) : null;
      },
    };
  if (planet !== 'mars') return base;
  return {
    ...base,
    // client 2026-12-05 (Mars phase 2): a person's page on Mars is their theater room (= Mercury's island)
    profileRoom: ({ person, people, onPick, onBack, heart, openShow }) => (
      <TheaterRoom
        key={person.id}
        personId={person.id}
        name={person.name}
        mine={!!person.mine}
        works={person.works}
        rider={marsRiderPicture(person.id, person.works[0] ?? null)}
        colour={marsColourOfWork(person.id, person.works[0] ?? null)}
        pool={people}
        onBack={onBack}
        strip={{ people: people.map((p) => ({ ...p, figure: marsRiderPicture(p.id, p.works[0] ?? null) })), onPick }}
        heart={heart}
        onShow={openShow}
      />
    ),
    // client 2026-12-07 (火星のショー): UFOチェイス / 空のドライブインシアター, from 〔ショー〕 by マイシアター and in your theater
    show: ({ people, own, onOpenPerson, onClose, auto }) => <MarsShow people={people} own={own} onOpenPerson={onOpenPerson} onClose={onClose} auto={auto} />,
    personFigure: marsRider,
    nameColour: (p) => marsColourHex(marsColourOfWork(p.id, p.works[0] ?? null)),
    useLeavers: useMarsLeave,
  };
}

/**
 * client 2026-12-06 (火星を GPT で): a person on the Mars home is their rider — them standing on a thin disc glowing in
 * their colour (painted on GPT), else the empty glowing disc of their colour; the residents', KIMORIN⭐︎'s, MIKIE⭐︎'s,
 * MISAKO⭐︎'s painted once. It hovers (the motion: lib/planetTemplate/marsSky.ts, 2:3, MARS_RIDER_PX); a soft light of
 * their colour glows under the disc.
 */
export function marsRider(p: HomePerson, _i?: number, far?: boolean): ReactNode {
  const w = p.works[0] ?? null;
  const src = lightPicture(marsRiderPicture(p.id, w), far);
  const hex = marsColourHex(marsColourOfWork(p.id, w));
  return (
    <div className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2" style={{ width: '115%', aspectRatio: '2 / 3' }} data-testid="home-rider">
      {/* stage 2 polish (client 2026-12-14, 足もとの光る輪 → インクのにじみの影): a pool of night ink under the disc with a little of
          their colour in its rim, and a plain dark shadow — no coloured light added round the painted disc */}
      <i className="absolute inset-x-[14%] bottom-[2%] block h-[8%] rounded-[50%]" style={{ background: `radial-gradient(closest-side, rgba(10,4,14,.55) 0%, rgba(10,4,14,.32) 60%, ${hex}2a 82%, transparent 100%)` }} />
      <img src={src} alt="" className="relative block h-full w-full object-contain" draggable={false} style={{ filter: 'drop-shadow(0 4px 6px rgba(8,3,15,.45))' }} />
    </div>
  );
}

/** client 2026-12-05 (火星のホーム): whoever was watched (the pop-up, the theater) flies away; the next fly in (layout rotate) */
function useMarsLeave(leave: (ids: string[]) => void) {
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  useEffect(() => {
    const on = (e: Event) => {
      const ids = (e as CustomEvent<string[]>).detail;
      if (ids?.length) setTimeout(() => leaveRef.current(ids), 120);
    };
    window.addEventListener(MARS_PLAYED_EVENT, on);
    return () => window.removeEventListener(MARS_PLAYED_EVENT, on);
  }, []);
}
