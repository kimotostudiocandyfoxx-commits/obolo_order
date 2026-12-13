'use client';

import { nextTrio, TRIP_KEEP_GOAL, TRIP_LANE_LABEL, TRIP_LANES, laneStep, type HomeWork, type PlanetTripView, type TripLane, type TripTrio } from '@obolo/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { getApi } from '@/lib/api';
import { batiVoiceUrl } from '@/lib/atelier/batiSpeak';
import { buzz } from '@/lib/player/haptics';
import { isFilmWork, type ShowFilm } from '@/lib/player/marsShow';
import { chapterOf, isStoredWork, laneX, noteLane, trioAt, TRIP_T, TRIP_T_LESS, tripFallbackIcon, tripSpoken, type TripPlanet } from '@/lib/player/trip';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { playSample } from '@/lib/planetTemplate/sfx';
import { playClip, type Clip } from '@/lib/voice/webVoice';
import { MAGIC_SERIF } from '../controls';
import { filmCue, lessMotion } from '../MarsFilm';

/**
 * 旅 (client 2026-12-13) — the trip every planet shares (lib/player/trip.ts; design/style-ac/trip/notes.md). You go
 * forward into the picture; three of the planet's icons (Mars: ムーフォー) fly in at once, one per lane — left いま流行り,
 * centre あなたにおすすめ, right まだ知らない人 — and the one in your lane is yours when they arrive (centre at the start;
 * swipe, ← →, a tap on a side or on an icon moves you). Taken, it opens big: picture, title, maker, a moving preview, the
 * title read aloud; 〔あとで見る〕 (also after a few seconds by itself: kept in Bluena), 〔いらない〕 (hidden for you), 〔今見る〕.
 * Every TRIP_CHAPTER_PICKS picks the place changes (the climb, or a brush wipe); after TRIP_KEEP_GOAL kept,
 * 「今日の収穫」. One background loop per chapter for all three lanes: a lane change is camera work only (the wide loop
 * pans, you bank, the near motes rush, the far stays) — no per-lane video, nothing to wait for.
 */

type Phase = 'load' | 'fly' | 'take' | 'open' | 'move' | 'harvest' | 'empty';

const EMPTY: Pick<PlanetTripView, TripLane> = { trend: [], recommended: [], fresh: [] };

/** the show's own people when the server has no strangers for you (this browser's demo, a new planet): spread over the lanes */
function fromPeople(people: readonly HomePerson[]): Pick<PlanetTripView, TripLane> {
  const all: HomeWork[] = [];
  for (const p of people) for (const w of p.works.slice(0, 3)) if (w.url && isFilmWork(w)) all.push(w);
  const out: Pick<PlanetTripView, TripLane> = { trend: [], recommended: [], fresh: [] };
  all.forEach((w, i) => out[TRIP_LANES[i % 3]].push(w));
  return out;
}

const personOf = (w: HomeWork): HomePerson => ({ id: w.author.id, name: w.author.name, rel: w.rel, figure: w.author.figure ?? null, sprite: '', face: w.author.pic ?? null, chibi: w.author.chibi ?? null, works: [w] });

/** a rough brush edge (an SVG filter: the frame's line wobbles like a painted stroke) — defined once per trip */
function BrushDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden>
      <defs>
        <filter id="trip-brush" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="7" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
  );
}

/** a painted frame: two wobbly strokes (a deep one under, the light one over) around its children */
function BrushFrame({ ink, deep, children, className, style, testId }: { ink: string; deep: string; children: React.ReactNode; className?: string; style?: CSSProperties; testId?: string }) {
  return (
    <div className={`relative ${className ?? ''}`} style={style} data-testid={testId}>
      <svg className="pointer-events-none absolute inset-[-6px] h-[calc(100%+12px)] w-[calc(100%+12px)]" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden style={{ filter: 'url(#trip-brush)' }}>
        <rect x="3" y="3" width="94" height="94" rx="5" fill="none" stroke={deep} strokeWidth="3.2" vectorEffect="non-scaling-stroke" opacity="0.85" />
        <rect x="2.5" y="2" width="95" height="95.5" rx="5" fill="none" stroke={ink} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      </svg>
      {children}
    </div>
  );
}

export function PlanetTrip({
  cfg,
  people,
  ownIcon,
  ownColour,
  paused,
  onTheater,
}: {
  cfg: TripPlanet;
  /** the show's people: the fallback when the server has no strangers for you */
  people: readonly HomePerson[];
  /** your own vehicle (Mars: your rider on your disc, seen from behind) */
  ownIcon: string;
  ownColour: string;
  /** the theater is open over it, or Bati is talking: everything holds */
  paused: boolean;
  onTheater: (f: ShowFilm) => void;
}) {
  const less = useMemo(() => lessMotion(), []);
  const T = less ? TRIP_T_LESS : TRIP_T;
  const [phase, setPhase] = useState<Phase>('load');
  const [lane, setLane] = useState<TripLane>('recommended');
  const [bank, setBank] = useState(0);
  const [trio, setTrio] = useState<TripTrio>({ trend: null, recommended: null, fresh: null });
  const [taken, setTaken] = useState<{ w: HomeWork; lane: TripLane } | null>(null);
  const [picks, setPicks] = useState(0);
  const [kept, setKept] = useState<HomeWork[]>([]);
  const keptN = useRef(0);
  keptN.current = kept.length;
  const [chapter, setChapter] = useState(0);
  const [moveSrc, setMoveSrc] = useState<string | null>(null);
  const [wipe, setWipe] = useState<number | null>(null);
  const [keepLeft, setKeepLeft] = useState(1);
  const lists = useRef<Pick<PlanetTripView, TripLane>>(EMPTY);
  const seen = useRef(new Set<string>());
  const refetched = useRef(false);
  const laneRef = useRef(lane);
  laneRef.current = lane;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const icons = useRef<Record<TripLane, HTMLDivElement | null>>({ trend: null, recommended: null, fresh: null });
  const voice = useRef<Clip | null>(null);

  // ═══ the lists ═══
  const load = useCallback(async () => {
    let v: Pick<PlanetTripView, TripLane> = EMPTY;
    try {
      v = await getApi().planetTrip(cfg.planet);
    } catch {
      /* offline / old server: the show's own people */
    }
    const none = !v.trend.length && !v.recommended.length && !v.fresh.length;
    lists.current = none ? fromPeople(people) : v;
  }, [cfg.planet, people]);

  const dealTrio = useCallback(async () => {
    let t = nextTrio(lists.current, seen.current);
    if (!t.trend && !t.recommended && !t.fresh && !refetched.current) {
      refetched.current = true;
      await load();
      t = nextTrio(lists.current, seen.current);
    }
    if (!t.trend && !t.recommended && !t.fresh) {
      setPhase(keptN.current ? 'harvest' : 'empty');
      return;
    }
    for (const l of TRIP_LANES) if (t[l]) seen.current.add(t[l]!.id);
    setTrio(t);
    setPhase('fly');
  }, [load]);

  useEffect(() => {
    let live = true;
    void load().then(() => live && setTimeout(() => live && void dealTrio(), T.firstDelay));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ═══ the trio flying in: positions on the icons' own styles each frame (no React per frame) ═══
  const flyT = useRef(0);
  useEffect(() => {
    if (phase !== 'fly') return;
    flyT.current = 0;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      if (!pausedRef.current) flyT.current += dt;
      const p = flyT.current / T.approach;
      for (const l of TRIP_LANES) {
        const el = icons.current[l];
        if (!el) continue;
        const a = trioAt(l, p, now / 380 + TRIP_LANES.indexOf(l) * 2);
        el.style.transform = `translate(-50%, -50%) translate(${a.x * 100}vw, ${a.y * 100}vh) scale(${a.s})`;
        el.style.opacity = String(a.o);
        el.dataset.near = l === laneRef.current ? '1' : '0';
      }
      if (p >= 1) {
        setPhase('take');
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [phase, T.approach]);

  // ═══ arrived: yours is the one in your lane (a lane with none: the nearest one there is) ═══
  useEffect(() => {
    if (phase !== 'take') return;
    const order: TripLane[] = [lane, ...TRIP_LANES.filter((l) => l !== lane).sort((a, b) => Math.abs(laneX(a) - laneX(lane)) - Math.abs(laneX(b) - laneX(lane)))];
    const at = order.find((l) => trio[l]) ?? null;
    if (!at) return void dealTrio();
    const w = trio[at]!;
    noteLane(at);
    playSample('pickup');
    buzz('land');
    setTaken({ w, lane: at });
    const t = setTimeout(() => setPhase('open'), less ? 120 : 620);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // ═══ open: the title read aloud; kept by itself after a few seconds ═══
  useEffect(() => {
    if (phase !== 'open' || !taken) return;
    let live = true;
    void batiVoiceUrl(tripSpoken(taken.w)).then(async (u) => {
      if (!live || !u) return;
      voice.current = await playClip(u, { volume: 0.9 });
      if (!live) voice.current?.stop();
    });
    return () => {
      live = false;
      voice.current?.stop(120);
      voice.current = null;
    };
  }, [phase, taken]);

  const close = useCallback(
    (how: 'keep' | 'drop' | 'watch') => {
      if (!taken) return;
      const w = taken.w;
      const stored = isStoredWork(w.id);
      if (how === 'drop') {
        playSample('tap');
        if (stored) void getApi().hidePlanetWork(w.kind, w.id, true).catch(() => undefined);
      } else {
        playSample('confirm');
        if (stored) void getApi().savePlanetWork(w.kind, w.id, true).catch(() => undefined);
      }
      const nowKept = how === 'drop' ? kept : [...kept, w];
      if (how !== 'drop') setKept(nowKept);
      if (how === 'watch') onTheater({ person: personOf(w), work: w });
      setTaken(null);
      const n = picks + 1;
      setPicks(n);
      if (nowKept.length >= TRIP_KEEP_GOAL) {
        filmCue('climax');
        return setPhase('harvest');
      }
      const next = chapterOf(n, cfg.chapters.length);
      if (next !== chapter) {
        // a new place: the climb (the reward) when the planet has one between these two, else a brush wipe
        filmCue('climax');
        const src = less ? null : (cfg.move?.(chapter, next) ?? null);
        setPhase('move');
        if (src) setMoveSrc(src);
        else {
          setWipe(next);
          setTimeout(() => {
            setChapter(next);
            setWipe(null);
            void dealTrio();
          }, T.wipe);
        }
        return;
      }
      void dealTrio();
    },
    [taken, kept, picks, chapter, cfg, less, onTheater, dealTrio, T.wipe],
  );

  // the keep countdown (held while paused)
  useEffect(() => {
    if (phase !== 'open') return;
    setKeepLeft(1);
    let left = T.keepMs;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      if (!pausedRef.current) left -= now - last;
      last = now;
      setKeepLeft(Math.max(0, left / T.keepMs));
      if (left <= 0) {
        clearInterval(id);
        close('keep');
      }
    }, 100);
    return () => clearInterval(id);
  }, [phase, close, T.keepMs]);

  // ═══ steering: swipe, ← →, a tap on a side or on an icon ═══
  const go = useCallback((to: TripLane) => {
    if (to === laneRef.current) return;
    const d = Math.sign(laneX(to) - laneX(laneRef.current));
    setBank(d * 11);
    setLane(to);
    playSample('tap', 0.6);
    buzz('tap');
    setTimeout(() => setBank(0), 520);
  }, []);
  const steerable = phase === 'fly' || phase === 'load';
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (phase === 'open') {
        if (e.key === 'Enter') close('keep');
        if (e.key === 'Backspace' || e.key === 'Delete') close('drop');
        return;
      }
      if (!steerable) return;
      if (e.key === 'ArrowLeft') go(laneStep(laneRef.current, -1));
      if (e.key === 'ArrowRight') go(laneStep(laneRef.current, 1));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [phase, steerable, go, close]);
  const down = useRef<{ x: number; y: number } | null>(null);
  const onDown = (e: RPointerEvent) => (down.current = { x: e.clientX, y: e.clientY });
  const onUp = (e: RPointerEvent) => {
    const d = down.current;
    down.current = null;
    if (!d || !steerable) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(e.clientY - d.y)) return go(laneStep(laneRef.current, dx < 0 ? 1 : -1));
    if (Math.abs(dx) < 10) {
      const w = window.innerWidth;
      if (e.clientX < w * 0.3) go(laneStep(laneRef.current, -1));
      else if (e.clientX > w * 0.7) go(laneStep(laneRef.current, 1));
    }
  };

  // the detail's swipe-away (いらない)
  const [drag, setDrag] = useState(0);
  const dragFrom = useRef<number | null>(null);

  const ch = cfg.chapters[chapter];
  const pan = -laneX(lane) * 22; // % of the wide loop
  const shownPanel = phase === 'open' && taken;
  const { ink } = cfg;

  return (
    <div className="absolute inset-0 overflow-hidden" style={{ overflow: 'clip' }} onPointerDown={onDown} onPointerUp={onUp} data-testid="planet-trip" data-phase={phase} data-lane={lane} data-chapter={ch.id}>
      <BrushDefs />
      {/* ═══ the place: one loop per chapter, wider than the screen, panned for a lane change ═══ */}
      <div className="absolute inset-y-0 left-[-14%] w-[128%] transition-transform ease-[cubic-bezier(.3,.7,.2,1)]" style={{ transform: `translateX(${pan * 0.5}%) rotate(${bank * -0.12}deg) scale(1.04)`, transitionDuration: less ? '200ms' : '900ms' }}>
        {cfg.chapters.map((c, i) => (
          <ChapterLoop key={c.id} src={c.loop} poster={c.poster} on={i === chapter || i === wipe} top={i === wipe} rate={cfg.rate} paused={paused} wipeMs={T.wipe} />
        ))}
        {moveSrc && (
          <video
            key={moveSrc}
            className="absolute inset-0 h-full w-full object-cover"
            src={moveSrc}
            muted
            playsInline
            autoPlay
            ref={(v) => {
              if (v) v.playbackRate = 1.6;
            }}
            onEnded={() => {
              const next = chapterOf(picks, cfg.chapters.length);
              setChapter(next);
              setMoveSrc(null);
              void dealTrio();
            }}
            onError={() => {
              setChapter(chapterOf(picks, cfg.chapters.length));
              setMoveSrc(null);
              void dealTrio();
            }}
            data-testid="trip-move"
          />
        )}
      </div>
      {/* the grade: the planet's sunset, a vignette, the light of the chapter */}
      <div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(ellipse at 50% 38%, transparent 40%, ${ink.paper}cc 100%), linear-gradient(180deg, ${ch.glow}22, transparent 40%, ${ink.deep}55)`, mixBlendMode: 'multiply' }} />
      {/* near paint motes rush past, shifted more than the far (parallax on a lane change) */}
      {!less && <Motes colour={ch.rim} trail={ink.trail} shift={-laneX(lane) * 60} />}

      {/* ═══ the trio ═══ */}
      {(phase === 'fly' || phase === 'take') &&
        TRIP_LANES.map((l) => {
          const w = trio[l];
          if (!w) return null;
          const mine = phase === 'take' && taken?.lane === l;
          const passing = phase === 'take' && !mine;
          return (
            <div
              key={`${w.id}-${l}`}
              ref={(el) => {
                icons.current[l] = el;
              }}
              className="absolute left-1/2 top-0 cursor-pointer"
              style={{
                width: 'min(30vw, 190px)',
                transition: mine || passing ? `transform ${less ? 120 : 600}ms cubic-bezier(.5,0,.6,1), opacity ${less ? 120 : 600}ms` : undefined,
                ...(mine ? { transform: `translate(-50%, -50%) translate(${laneX(lane) * 100}vw, 82vh) scale(0.5)`, opacity: 0 } : {}),
                ...(passing ? { transform: `translate(-50%, -50%) translate(${laneX(l) * 230}vw, 70vh) scale(1.5)`, opacity: 0, filter: 'blur(3px)' } : {}),
                zIndex: 3,
              }}
              onPointerUp={(e) => {
                if (phase !== 'fly') return;
                e.stopPropagation();
                go(l);
              }}
              data-testid={`trip-icon-${l}`}
              data-work={w.id}
            >
              <TripIcon w={w} lane={l} cfg={cfg} rim={ch.rim} glow={ch.glow} near={l === lane} />
            </div>
          );
        })}

      {/* ═══ you, banking into your lane ═══ */}
      <div className="pointer-events-none absolute bottom-[calc(env(safe-area-inset-bottom)+8vh)] left-1/2 transition-transform ease-[cubic-bezier(.3,.7,.2,1)]" style={{ width: 'min(34vw, 210px)', transform: `translateX(-50%) translateX(${laneX(lane) * 100}vw) rotate(${bank}deg)`, transitionDuration: less ? '200ms' : '700ms', zIndex: 4 }} data-testid="trip-me">
        <div className="absolute inset-x-[12%] bottom-[-6%] h-[22%] rounded-[50%]" style={{ background: `radial-gradient(ellipse, ${ownColour}88, transparent 70%)`, filter: 'blur(6px)' }} />
        <img src={ownIcon} alt="" className="relative w-full" draggable={false} style={{ filter: `drop-shadow(0 0 10px ${ch.glow}aa) drop-shadow(0 6px 10px rgba(0,0,0,.45))` }} />
      </div>

      {/* the lanes, painted at the foot */}
      <div className="pointer-events-none absolute inset-x-0 flex justify-center gap-[3vw]" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 2vh)', zIndex: 5 }}>
        {TRIP_LANES.map((l) => (
          <span key={l} className="rounded-full px-2.5 py-0.5 text-[11px] tracking-[0.14em] transition-all duration-500" style={{ fontFamily: MAGIC_SERIF, color: l === lane ? '#fff7e8' : 'rgba(255,240,220,.5)', background: l === lane ? `linear-gradient(90deg, transparent, ${ink.deep}cc 18%, ${ink.deep}cc 82%, transparent)` : 'transparent', textShadow: l === lane ? `0 0 8px ${ch.glow}` : '0 1px 2px rgba(0,0,0,.6)' }} data-testid={`trip-lane-${l}`} data-on={l === lane ? '1' : '0'}>
            {TRIP_LANE_LABEL[l]}
          </span>
        ))}
      </div>

      {/* counter: kept of the goal */}
      <div className="pointer-events-none absolute right-3 text-[11px] tracking-[0.2em] text-white/80" style={{ top: 'calc(env(safe-area-inset-top) + min(3.2vh, 26px) + 60px)', fontFamily: MAGIC_SERIF, textShadow: '0 1px 3px rgba(0,0,0,.7)', zIndex: 6 }} data-testid="trip-count">
        {kept.length} / {TRIP_KEEP_GOAL}
      </div>

      {/* the brush wipe into a new chapter */}
      {wipe !== null && <div className="pointer-events-none absolute inset-0" style={{ zIndex: 7, background: `linear-gradient(100deg, transparent 0%, ${ink.trail}55 46%, ${ink.frame}aa 50%, ${ink.trail}55 54%, transparent 100%)`, backgroundSize: '300% 100%', animation: `trip-sweep ${T.wipe}ms ease-in-out forwards`, mixBlendMode: 'screen' }} />}

      {/* ═══ the one you took, open ═══ */}
      {shownPanel && taken && (
        <div className="absolute inset-0 flex items-end justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+5vh)] sm:items-center sm:pb-0" style={{ zIndex: 9, background: 'linear-gradient(180deg, transparent 0%, rgba(10,4,2,.55) 55%)' }} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          <div
            className="w-full max-w-[420px]"
            style={{ transform: `translateX(${drag}px) rotate(${drag / 40}deg)`, opacity: 1 - Math.min(0.8, Math.abs(drag) / 300), transition: dragFrom.current === null ? 'transform 300ms, opacity 300ms' : undefined, animation: less ? undefined : 'trip-open 520ms cubic-bezier(.2,.9,.3,1.15)' }}
            onPointerDown={(e) => {
              dragFrom.current = e.clientX;
              (e.target as Element).setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={(e) => dragFrom.current !== null && setDrag(e.clientX - dragFrom.current)}
            onPointerUp={() => {
              const d = drag;
              dragFrom.current = null;
              setDrag(0);
              if (Math.abs(d) > 110) close('drop');
            }}
            data-testid="trip-detail"
            data-work={taken.w.id}
          >
            <BrushFrame ink={ink.frame} deep={ink.deep} className="overflow-visible rounded-[14px] p-2.5" style={{ background: `linear-gradient(170deg, ${ink.paper}f2, #120604f2)` }}>
              <Preview w={taken.w} />
              <div className="mt-2.5 flex items-center gap-2.5 px-1">
                <img src={cfg.icon(taken.w)} onError={(e) => ((e.target as HTMLImageElement).src = tripFallbackIcon(cfg.colour(taken.w)))} alt="" className="h-11 w-11 shrink-0 object-contain" draggable={false} />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] tracking-[0.22em]" style={{ color: ink.frame, fontFamily: MAGIC_SERIF }}>
                    {TRIP_LANE_LABEL[taken.lane]}
                  </div>
                  <div className="truncate text-[17px] font-bold leading-tight text-[#fff6e6]" style={{ fontFamily: MAGIC_SERIF }} data-testid="trip-title">
                    {taken.w.title || taken.w.text || '（タイトルなし）'}
                  </div>
                  <div className="truncate text-[12px] text-white/70">{taken.w.author.name}</div>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2 px-1 pb-1">
                <button type="button" onClick={() => close('drop')} className="min-h-[46px] flex-1 rounded-full text-[14px] text-white/80" style={{ border: '1px solid rgba(255,240,220,.28)' }} data-testid="trip-drop">
                  いらない
                </button>
                <button type="button" onClick={() => close('keep')} className="relative min-h-[46px] flex-[1.4] overflow-hidden rounded-full text-[15px] font-bold" style={{ background: `linear-gradient(180deg, ${ink.frame}, ${ink.trail})`, color: ink.deep }} data-testid="trip-keep">
                  <span className="absolute inset-y-0 left-0 bg-white/30" style={{ width: `${(1 - keepLeft) * 100}%` }} aria-hidden />
                  <span className="relative">あとで見る</span>
                </button>
                <button type="button" onClick={() => close('watch')} className="min-h-[46px] rounded-full px-3 text-[12px] text-white/85" style={{ border: `1px solid ${ink.frame}66` }} data-testid="trip-watch">
                  今見る
                </button>
              </div>
            </BrushFrame>
          </div>
        </div>
      )}

      {/* ═══ 今日の収穫 ═══ */}
      {(phase === 'harvest' || phase === 'empty') && (
        <Harvest
          kept={kept}
          ink={ink}
          glow={ch.glow}
          onDrop={(w) => {
            setKept((k) => k.filter((x) => x.id !== w.id));
            if (isStoredWork(w.id)) void getApi().savePlanetWork(w.kind, w.id, false).catch(() => undefined);
          }}
          onWatch={(w) => onTheater({ person: personOf(w), work: w })}
          onMore={() => {
            setKept([]);
            keptN.current = 0;
            refetched.current = false;
            void load().then(dealTrio);
          }}
          empty={phase === 'empty'}
        />
      )}

      <style>{`
        @keyframes trip-open { from { transform: translateY(40px) scale(.86); opacity: 0 } to { transform: none; opacity: 1 } }
        @keyframes trip-sweep { from { background-position: 100% 0; opacity: 0 } 30% { opacity: 1 } to { background-position: 0% 0; opacity: 0 } }
        @keyframes trip-mote { from { transform: translate(0,0) scale(.3); opacity: 0 } 15% { opacity: .9 } to { transform: translate(var(--dx), var(--dy)) scale(1.6); opacity: 0 } }
        @keyframes trip-mask { from { -webkit-mask-size: 8% 8%; mask-size: 8% 8% } to { -webkit-mask-size: 520% 520%; mask-size: 520% 520% } }
        @keyframes trip-bob { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-4%) } }
        [data-near="1"] .trip-mark { opacity: 1; transform: translateX(-50%) scale(1.06) }
      `}</style>
    </div>
  );
}

/** one chapter's loop: playing while shown; a chapter coming in over the old one is revealed by a brush mask */
function ChapterLoop({ src, poster, on, top, rate, paused, wipeMs }: { src: string; poster: string; on: boolean; top: boolean; rate: number; paused: boolean; wipeMs: number }) {
  const v = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    el.playbackRate = rate;
    if (on && !paused) void el.play().catch(() => undefined);
    else el.pause();
  }, [on, paused, rate]);
  const mask = top ? `url("data:image/svg+xml,${encodeURIComponent(BRUSH_MASK)}")` : undefined;
  return (
    <video
      ref={v}
      className="absolute inset-0 h-full w-full object-cover"
      src={src}
      poster={poster}
      muted
      loop
      playsInline
      preload="auto"
      style={{
        opacity: on ? 1 : 0,
        zIndex: top ? 2 : 1,
        transition: top ? undefined : 'opacity 400ms',
        ...(mask ? { WebkitMaskImage: mask, maskImage: mask, WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat', WebkitMaskPosition: 'center', maskPosition: 'center', animation: `trip-mask ${wipeMs}ms ease-in forwards` } : {}),
      }}
      data-testid="trip-loop"
    />
  );
}
/** a fat painted stroke (the wipe grows it until it covers the screen) */
const BRUSH_MASK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><filter id="r"><feTurbulence type="fractalNoise" baseFrequency=".06" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="14"/></filter><path filter="url(#r)" d="M8 58 C40 30, 80 70, 110 44 S170 30, 192 52 L188 70 C150 82, 120 60, 90 78 S30 86, 10 74 Z" fill="#fff"/></svg>`;

/** one of the trio: the maker's planet icon, its paint trail, its lane mark */
function TripIcon({ w, lane, cfg, rim, glow, near }: { w: HomeWork; lane: TripLane; cfg: TripPlanet; rim: string; glow: string; near: boolean }) {
  const colour = cfg.colour(w);
  const tilt = laneX(lane) * 40;
  return (
    <div className="relative" style={{ animation: 'trip-bob 2.4s ease-in-out infinite' }}>
      {/* the paint trail back to where it came from */}
      <div className="pointer-events-none absolute left-1/2 top-[30%] h-[22%] w-[110%] origin-left rounded-full" style={{ transform: `rotate(${180 + 24 - tilt}deg)`, background: `linear-gradient(90deg, ${cfg.ink.trail}cc, ${colour}55 40%, transparent)`, filter: 'blur(5px)', opacity: 0.85 }} />
      <div className="pointer-events-none absolute inset-[6%] rounded-full" style={{ background: `radial-gradient(circle, ${glow}66, transparent 65%)`, filter: 'blur(8px)' }} />
      <img src={cfg.icon(w)} onError={(e) => ((e.target as HTMLImageElement).src = tripFallbackIcon(colour))} alt={`${w.author.name}の${cfg.iconName}`} className="relative w-full" draggable={false} style={{ filter: `drop-shadow(0 -2px 0 ${rim}99) drop-shadow(0 0 ${near ? 14 : 6}px ${near ? rim : glow}aa)` }} />
      <span className="trip-mark absolute left-1/2 top-full mt-1 whitespace-nowrap rounded-full px-2 py-px text-[10px] tracking-[0.16em] opacity-70 transition-all duration-300" style={{ transform: 'translateX(-50%)', fontFamily: MAGIC_SERIF, color: '#fff6e6', background: `${cfg.ink.deep}bb`, boxShadow: near ? `0 0 10px ${rim}88` : undefined }}>
        {TRIP_LANE_LABEL[lane]}
      </span>
    </div>
  );
}

/** the moving preview: a film's first two seconds, silent, round and round; else its picture */
function Preview({ w }: { w: HomeWork }) {
  const film = !!w.url && isFilmWork(w);
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-[10px] bg-black" data-testid="trip-preview">
      {w.thumbUrl && <img src={w.thumbUrl} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />}
      {film && (
        <video
          className="absolute inset-0 h-full w-full object-cover"
          src={w.url!}
          muted
          playsInline
          autoPlay
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (v.currentTime > 2.2) v.currentTime = 0.05;
          }}
        />
      )}
      <div className="pointer-events-none absolute inset-0" style={{ boxShadow: 'inset 0 0 30px rgba(0,0,0,.55)' }} />
    </div>
  );
}

/** near paint motes rushing out of the vanishing point (a few CSS spans: no canvas) */
function Motes({ colour, trail, shift }: { colour: string; trail: string; shift: number }) {
  const motes = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2 + (i % 3) * 0.4;
        return { dx: Math.cos(a) * 70, dy: Math.sin(a) * 60 + 25, d: 1.6 + (i % 5) * 0.35, delay: (i * 0.23) % 2.2, s: 4 + (i % 4) * 3, c: i % 3 ? colour : trail };
      }),
    [colour, trail],
  );
  return (
    <div className="pointer-events-none absolute left-1/2 top-[38%] transition-transform duration-700" style={{ transform: `translateX(${shift}px)`, zIndex: 2 }} aria-hidden>
      {motes.map((m, i) => (
        <span key={i} className="absolute block rounded-full" style={{ width: m.s, height: m.s * 0.6, background: m.c, filter: 'blur(1px)', ['--dx' as string]: `${m.dx}vw`, ['--dy' as string]: `${m.dy}vh`, animation: `trip-mote ${m.d}s linear ${m.delay}s infinite` } as CSSProperties} />
      ))}
    </div>
  );
}

/** 今日の収穫: what you kept, a tap to let one go, the theater, another trip */
function Harvest({ kept, ink, glow, onDrop, onWatch, onMore, empty }: { kept: HomeWork[]; ink: TripPlanet['ink']; glow: string; onDrop: (w: HomeWork) => void; onWatch: (w: HomeWork) => void; onMore: () => void; empty: boolean }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center overflow-y-auto px-4 pb-8 pt-[calc(env(safe-area-inset-top)+80px)]" style={{ zIndex: 10, background: `radial-gradient(ellipse at 50% 20%, ${glow}33, ${ink.paper}f0 60%)` }} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} data-testid="trip-harvest">
      <div className="text-[clamp(22px,6vw,34px)] tracking-[0.24em]" style={{ fontFamily: MAGIC_SERIF, color: ink.frame, textShadow: `0 0 18px ${glow}` }}>
        {empty && !kept.length ? '今日はここまで' : '今日の収穫'}
      </div>
      <div className="mt-1 text-[12px] text-white/70">{empty && !kept.length ? 'また新しい作品が届いたら、旅に出よう' : 'タップで「いらない」にできるよ'}</div>
      <div className="mt-5 grid w-full max-w-[520px] grid-cols-2 gap-3 sm:grid-cols-3">
        {kept.map((w) => (
          <BrushFrame key={w.id} ink={ink.frame} deep={ink.deep} className="rounded-[10px]" testId="trip-harvest-item">
            <button type="button" onClick={() => onDrop(w)} className="block w-full text-left" aria-label={`${w.title || w.author.name}をいらないにする`}>
              <div className="aspect-video w-full overflow-hidden rounded-t-[10px] bg-black">{w.thumbUrl ? <img src={w.thumbUrl} alt="" className="h-full w-full object-cover" draggable={false} /> : null}</div>
              <div className="truncate px-2 py-1.5 text-[12px] text-[#fff6e6]">{w.title || w.text || w.author.name}</div>
            </button>
          </BrushFrame>
        ))}
      </div>
      <div className="mt-6 flex w-full max-w-[360px] flex-col gap-2.5">
        {kept.length > 0 && (
          <button type="button" onClick={() => onWatch(kept[0])} className="min-h-[50px] rounded-full text-[16px] font-bold" style={{ background: `linear-gradient(180deg, ${ink.frame}, ${ink.trail})`, color: ink.deep }} data-testid="trip-theater">
            シアターで観る
          </button>
        )}
        <button type="button" onClick={onMore} className="min-h-[46px] rounded-full text-[14px] text-white/85" style={{ border: `1px solid ${ink.frame}66` }} data-testid="trip-more">
          もっと旅する
        </button>
      </div>
    </div>
  );
}

