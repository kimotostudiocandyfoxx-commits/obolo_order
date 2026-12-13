'use client';

import { nextTrio, TRIP_LANE_LABEL, TRIP_LANES, TRIP_SLOTS, laneStep, type HomeWork, type PlanetTripView, type TripLane, type TripTrio } from '@obolo/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { getApi } from '@/lib/api';
import { batiVoiceUrl } from '@/lib/atelier/batiSpeak';
import { buzz } from '@/lib/player/haptics';
import { isFilmWork, type ShowFilm } from '@/lib/player/marsShow';
import { chapterOf, easeSpeed, farRate, isStoredWork, laneX, likeWork, readTripSpeed, slotMarks, trioAt, TRIP_BANK_MAX, TRIP_SPEED_EVENT, TRIP_T, TRIP_T_LESS, tripFallbackIcon, tripSpeedTarget, tripSpoken, type TripPlanet } from '@/lib/player/trip';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { playSample } from '@/lib/planetTemplate/sfx';
import { playClip, type Clip } from '@/lib/voice/webVoice';
import { MAGIC_SERIF } from '../controls';
import { BuyButton, Mark8, PouchSheet, usePouch } from '../../pouch/Pouch';
import { filmCue, lessMotion } from '../MarsFilm';

/**
 * 旅 (client 2026-12-13) — the trip every planet shares (lib/player/trip.ts; design/style-ac/trip/notes.md). You go
 * forward into the picture; three of the planet's icons (Mars: ムーフォー) fly in at once, one per lane — left いま流行り,
 * centre あなたにおすすめ, right まだ知らない人 — and the one in your lane is yours when they arrive (centre at the start;
 * swipe, ← →, a tap on a side or on an icon moves you). Taken, it opens big: picture, title, maker, a moving preview, the
 * title read aloud; 〔あとで見る〕 (also after a few seconds by itself: kept in Bluena), 〔いらない〕 (hidden for you), 〔今見る〕.
 * Every TRIP_CHAPTER_PICKS picks the place changes (the climb, or a brush wipe). A 'harvest' planet keeps into
 * TRIP_SLOTS slots (watched or let go frees one; all full: 「格納庫がいっぱい」, 「今日の収穫」, 〔まとめて観る〕); an
 * 'instant' planet opens what you took full size at once (♡, 〔お気に入り〕, the maker's page) and goes on.
 * Speed (client 2026-12-13): a steady medium; the near motes and speed lines carry the rhythm — lean in as a trio comes,
 * slow while one is open, a boost on a new chapter, all eased; the bank at most TRIP_BANK_MAX, the horizon level. One background loop per chapter for all three lanes: a lane change is camera work only (the wide loop
 * pans, you bank, the near motes rush, the far stays) — no per-lane video, nothing to wait for.
 */

type Phase = 'load' | 'fly' | 'take' | 'open' | 'move' | 'full' | 'harvest' | 'empty';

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
  watched,
  onLeave,
  onOpenPerson,
}: {
  cfg: TripPlanet;
  /** the show's people: the fallback when the server has no strangers for you */
  people: readonly HomePerson[];
  /** your own vehicle (Mars: your rider on your disc, seen from behind) */
  ownIcon: string;
  ownColour: string;
  /** the theater is open over it, or Bati is talking: everything holds */
  paused: boolean;
  /** one film, or (〔まとめて観る〕) the kept ones back to back */
  onTheater: (f: ShowFilm, queue?: HomeWork[]) => void;
  /** works watched this visit (their slots are free again) */
  watched?: ReadonlySet<string>;
  /** 〔あとで〕 on a full hangar: out of the trip */
  onLeave?: () => void;
  /** instant: the maker's page */
  onOpenPerson?: (id: string) => void;
}) {
  const less = useMemo(() => lessMotion(), []);
  const harvest = cfg.mode === 'harvest';
  // the tester's speed (ゆったり / ふつう / はやい): the trio comes sooner or later, the near layer runs faster or slower
  const [userSpd, setUserSpd] = useState(1);
  useEffect(() => {
    setUserSpd(readTripSpeed());
    const f = (e: Event) => setUserSpd((e as CustomEvent<number>).detail ?? readTripSpeed());
    window.addEventListener(TRIP_SPEED_EVENT, f);
    return () => window.removeEventListener(TRIP_SPEED_EVENT, f);
  }, []);
  const T0 = less ? TRIP_T_LESS : TRIP_T;
  const T = useMemo(() => ({ ...T0, approach: Math.round(T0.approach / (less ? 1 : userSpd)) }), [T0, userSpd, less]);
  const [phase, setPhase] = useState<Phase>('load');
  const [lane, setLane] = useState<TripLane>('recommended');
  const [bank, setBank] = useState(0);
  const [trio, setTrio] = useState<TripTrio>({ trend: null, recommended: null, fresh: null });
  const [taken, setTaken] = useState<{ w: HomeWork; lane: TripLane } | null>(null);
  const [picks, setPicks] = useState(0);
  const [kept, setKeptRaw] = useState<HomeWork[]>([]);
  // what was watched in the theater leaves its slot
  const setKept = setKeptRaw;
  useEffect(() => {
    if (!watched?.size) return;
    setKeptRaw((k) => (k.some((w) => watched.has(w.id)) ? k.filter((w) => !watched.has(w.id)) : k));
  }, [watched]);
  const keptN = useRef(0);
  keptN.current = kept.length;
  const [chapter, setChapter] = useState(0);
  const [moveSrc, setMoveSrc] = useState<string | null>(null);
  const [wipe, setWipe] = useState<number | null>(null);
  const [keepLeft, setKeepLeft] = useState(1);
  // client 2026-12-13 (ポーチ, behind its switch): the bag in the corner, and works for sale bought here
  const pouch = usePouch();
  const [pouchOpen, setPouchOpen] = useState(false);
  const [ownedNow, setOwnedNow] = useState<ReadonlySet<string>>(new Set());
  const forSale = (w: HomeWork) => !!pouch.view?.on && (w.price ?? 0) > 0 && !w.owned && !ownedNow.has(w.id);
  // client 2026-12-13: under 13 no market — such a work never shows a buy button (the server keeps them off their trips)
  const canBuy = (w: HomeWork) => forSale(w) && !w.noBuy && pouch.view?.market !== 'none';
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
    let v: Pick<PlanetTripView, TripLane> & Partial<PlanetTripView> = EMPTY;
    try {
      v = await getApi().planetTrip(cfg.planet);
    } catch {
      /* offline / old server: the show's own people */
    }
    const none = !v.trend.length && !v.recommended.length && !v.fresh.length;
    lists.current = none ? fromPeople(people) : v;
    return v as Partial<PlanetTripView>;
  }, [cfg.planet, people]);

  const dealTrio = useCallback(async () => {
    let t = nextTrio(lists.current, seen.current);
    if (!t.trend && !t.recommended && !t.fresh && !refetched.current) {
      refetched.current = true;
      await load();
      t = nextTrio(lists.current, seen.current);
    }
    if (!t.trend && !t.recommended && !t.fresh) {
      setPhase(harvest && keptN.current ? 'harvest' : 'empty');
      return;
    }
    for (const l of TRIP_LANES) if (t[l]) seen.current.add(t[l]!.id);
    setTrio(t);
    setPhase('fly');
  }, [load, harvest]);

  useEffect(() => {
    let live = true;
    void load().then((v) => {
      if (!live) return;
      // client 2026-12-13: the lane you keep from most is where you start; a full hangar shows itself, no trip
      if (v.lean) setLane(v.lean);
      if (harvest && v.slots?.length) {
        setKept(v.slots);
        if (v.slots.length >= TRIP_SLOTS) return setPhase('harvest');
      }
      setTimeout(() => live && void dealTrio(), T.firstDelay);
    });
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
    (how: 'keep' | 'drop' | 'watch' | 'next') => {
      if (!taken) return;
      const w = taken.w;
      const stored = isStoredWork(w.id);
      if (how === 'drop') {
        playSample('tap');
        if (stored) void getApi().hidePlanetWork(w.kind, w.id, true).catch(() => undefined);
      } else if (harvest) {
        playSample('confirm');
        if (stored)
          void getApi()
            .savePlanetWork(w.kind, w.id, true, { planet: cfg.planet, lane: taken.lane })
            .catch((e: { code?: string }) => {
              // the server says the hangar is full (kept on another device): show it full
              if (e?.code === 'TRIP_SLOTS_FULL') setPhase('harvest');
            });
      }
      const nowKept = how === 'drop' || !harvest ? kept : [...kept, w];
      if (nowKept !== kept) setKept(nowKept);
      if (how === 'watch') onTheater({ person: personOf(w), work: w });
      setTaken(null);
      const n = picks + 1;
      setPicks(n);
      if (harvest && nowKept.length >= TRIP_SLOTS) {
        // 「格納庫がいっぱい」 a moment, then the harvest
        filmCue('climax');
        setPhase('full');
        setTimeout(() => setPhase((p) => (p === 'full' ? 'harvest' : p)), less ? 400 : 1800);
        return;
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
    [taken, kept, picks, chapter, cfg, less, onTheater, dealTrio, T.wipe, harvest, setKept],
  );

  // the keep countdown (held while paused)
  useEffect(() => {
    if (phase !== 'open') return;
    setKeepLeft(1);
    const total = harvest ? T.keepMs : T.keepMs * 1.6;
    let left = total;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      if (!pausedRef.current) left -= now - last;
      last = now;
      setKeepLeft(Math.max(0, left / total));
      if (left <= 0) {
        clearInterval(id);
        close(harvest ? 'keep' : 'next');
      }
    }, 100);
    return () => clearInterval(id);
  }, [phase, close, T.keepMs, harvest]);

  // ═══ steering: swipe, ← →, a tap on a side or on an icon ═══
  const go = useCallback((to: TripLane) => {
    if (to === laneRef.current) return;
    const d = Math.sign(laneX(to) - laneX(laneRef.current));
    setBank(d * TRIP_BANK_MAX);
    setLane(to);
    playSample('tap', 0.6);
    buzz('tap');
    setTimeout(() => setBank(0), 520);
  }, []);
  const steerable = phase === 'fly' || phase === 'load';
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (phase === 'open') {
        if (e.key === 'Enter') close(harvest ? 'keep' : 'next');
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

  // ═══ speed (client 2026-12-13): eased toward the phase's target; the far loop takes a little, the near motes all ═══
  const spdRef = useRef(1);
  const farRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let applied = 0;
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const flyP = flyT.current / Math.max(1, T.approach);
      const target = less ? 0.8 : tripSpeedTarget(phaseRef.current, flyP, false) * userSpd;
      spdRef.current = less ? 0.8 : easeSpeed(spdRef.current, target, dt);
      const rate = farRate(cfg.rate, spdRef.current);
      if (Math.abs(rate - applied) > 0.03 && farRef.current) {
        applied = rate;
        farRef.current.querySelectorAll<HTMLVideoElement>('video[data-testid="trip-loop"]').forEach((v) => {
          try {
            v.playbackRate = rate;
          } catch {
            /* a browser without playbackRate: the loop's own rate */
          }
        });
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [T.approach, less, userSpd, cfg.rate]);

  // instant: ♡ and 〔お気に入り〕 on the one open (a fresh state for each)
  const [liked, setLiked] = useState(false);
  const [faved, setFaved] = useState(false);
  useEffect(() => {
    setLiked(false);
    setFaved(false);
  }, [taken]);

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
      <div className="absolute inset-y-0 left-[-14%] w-[128%] transition-transform ease-[cubic-bezier(.3,.7,.2,1)]" style={{ transform: `translateX(${pan * 0.5}%) scale(1.04)`, transitionDuration: less ? '200ms' : '900ms' }} ref={farRef}>
        {cfg.chapters.map((c, i) => (
          <ChapterLoop key={c.id} src={c.loop} poster={c.poster} on={i === chapter || i === wipe} top={i === wipe} rate={cfg.rate * (less ? 0.8 : userSpd)} paused={paused} wipeMs={T.wipe} />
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
      {!less && <Motes colour={ch.rim} trail={ink.trail} shift={-laneX(lane) * 60} speed={spdRef} />}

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
              <TripIcon w={w} lane={l} cfg={cfg} rim={ch.rim} glow={ch.glow} near={l === lane} paid={forSale(w)} />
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

      {/* ポーチ (behind its switch): the glowing bag, top left under the lanes — tap to open */}
      {/* client 2026-12-13: the pouch lives in Bati's corner (bottom right); here it opens only when the money is short */}
      {pouchOpen && pouch.view && <PouchSheet view={pouch.view} onClose={() => setPouchOpen(false)} onChange={pouch.setView} tester />}

      {/* the slots (harvest): TRIP_SLOTS small ムーフォー, filled as you keep */}
      {harvest && (
        <div className="pointer-events-none absolute right-3 flex gap-[3px]" style={{ top: 'calc(env(safe-area-inset-top) + min(3.2vh, 26px) + 62px)', zIndex: 6 }} aria-label={`${cfg.slotName ?? 'スロット'} ${kept.length} / ${TRIP_SLOTS}`} data-testid="trip-slots" data-filled={kept.length}>
          {slotMarks(kept.length, TRIP_SLOTS).map((on, i) => (
            <span key={i} className="block h-[14px] w-[14px] overflow-hidden rounded-full transition-all duration-500" style={{ border: `1px solid ${on ? ink.frame : 'rgba(255,240,220,.35)'}`, background: on ? `${ink.deep}cc` : 'rgba(0,0,0,.25)', boxShadow: on ? `0 0 6px ${ch.glow}` : undefined }}>
              {on && kept[i] ? <img src={cfg.icon(kept[i])} onError={(e) => ((e.target as HTMLImageElement).src = tripFallbackIcon(cfg.colour(kept[i])))} alt="" className="h-full w-full object-contain" draggable={false} /> : null}
            </span>
          ))}
        </div>
      )}
      {phase === 'full' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center" style={{ zIndex: 9 }} data-testid="trip-full">
          <div className="px-6 py-3 text-[clamp(20px,5.6vw,30px)] tracking-[0.24em]" style={{ fontFamily: MAGIC_SERIF, color: ink.frame, background: `linear-gradient(90deg, transparent, ${ink.deep}dd 15%, ${ink.deep}dd 85%, transparent)`, textShadow: `0 0 18px ${ch.glow}`, animation: less ? undefined : 'trip-open 520ms cubic-bezier(.2,.9,.3,1.15)' }}>
            {cfg.slotName ?? 'スロット'}がいっぱい
          </div>
        </div>
      )}

      {/* the brush wipe into a new chapter */}
      {wipe !== null && <div className="pointer-events-none absolute inset-0" style={{ zIndex: 7, background: `linear-gradient(100deg, transparent 0%, ${ink.trail}55 46%, ${ink.frame}aa 50%, ${ink.trail}55 54%, transparent 100%)`, backgroundSize: '300% 100%', animation: `trip-sweep ${T.wipe}ms ease-in-out forwards`, mixBlendMode: 'screen' }} />}

      {/* ═══ the one you took, open ═══ */}
      {shownPanel && taken && (
        <div className="absolute inset-0 flex items-end justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+5vh)] sm:items-center sm:pb-0" style={{ zIndex: 9, background: 'linear-gradient(180deg, transparent 0%, rgba(10,4,2,.55) 55%)' }} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          <div
            className={`w-full ${harvest ? 'max-w-[420px]' : 'max-w-[560px]'}`}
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
              <div className="relative">
                <Preview w={taken.w} full={!harvest && !forSale(taken.w)} />
                {forSale(taken.w) && (
                  <span className="absolute left-2 top-2 rounded-full px-2.5 py-0.5 text-[11px] tracking-[0.3em]" style={{ fontFamily: MAGIC_SERIF, color: '#fff4dc', background: 'rgba(13,20,48,.82)', boxShadow: '0 0 0 1px #f2c66d99' }} data-testid="trip-trailer">
                    予告
                  </span>
                )}
              </div>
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
              {canBuy(taken.w) && (
                <div className="mt-3 px-1">
                  <BuyButton
                    kind={taken.w.kind}
                    workId={taken.w.id}
                    price={taken.w.price}
                    className="w-full"
                    onOwned={() => {
                      setOwnedNow((o) => new Set([...o, taken.w.id]));
                      close('watch');
                    }}
                    onShort={() => setPouchOpen(true)}
                  />
                </div>
              )}
              {harvest ? (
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
              ) : (
                <div className="mt-3 flex items-center gap-2 px-1 pb-1" data-testid="trip-instant">
                  <button
                    type="button"
                    aria-pressed={liked}
                    aria-label="いいね"
                    onClick={() => {
                      const on = !liked;
                      setLiked(on);
                      playSample(on ? 'confirm' : 'tap', 0.7);
                      void likeWork(taken.w, cfg.planet, on).then(setLiked, () => setLiked(!on));
                    }}
                    className="flex min-h-[46px] min-w-[46px] items-center justify-center rounded-full"
                    style={{ border: `1px solid ${ink.frame}66`, color: liked ? ink.trail : 'rgba(255,240,220,.85)', background: liked ? `${ink.deep}cc` : undefined }}
                    data-testid="trip-like"
                  >
                    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
                      <path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.4 4.5 6.9 4.5c2 0 3.6 1.1 4.6 2.7 1-1.6 2.6-2.7 4.6-2.7 3.5 0 5.5 3.5 4.2 6.8-1.8 4.6-9.3 9.2-9.3 9.2z" fill={liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    aria-pressed={faved}
                    onClick={() => {
                      const on = !faved;
                      setFaved(on);
                      playSample(on ? 'confirm' : 'tap', 0.7);
                      // a light keep: in Bluena, no trip slot
                      if (isStoredWork(taken.w.id)) void getApi().savePlanetWork(taken.w.kind, taken.w.id, on).catch(() => setFaved(!on));
                    }}
                    className="min-h-[46px] flex-1 rounded-full text-[13px]"
                    style={{ border: `1px solid ${ink.frame}66`, color: faved ? ink.deep : 'rgba(255,240,220,.9)', background: faved ? `linear-gradient(180deg, ${ink.frame}, ${ink.trail})` : undefined }}
                    data-testid="trip-fav"
                  >
                    お気に入り
                  </button>
                  {onOpenPerson && (
                    <button type="button" onClick={() => onOpenPerson(taken.w.author.id)} className="min-h-[46px] rounded-full px-3 text-[12px] text-white/85" style={{ border: '1px solid rgba(255,240,220,.28)' }} data-testid="trip-maker">
                      この人のページ
                    </button>
                  )}
                  <button type="button" onClick={() => close('next')} className="relative min-h-[46px] overflow-hidden rounded-full px-4 text-[14px] font-bold" style={{ background: `linear-gradient(180deg, ${ink.frame}, ${ink.trail})`, color: ink.deep }} data-testid="trip-next">
                    <span className="absolute inset-y-0 left-0 bg-white/30" style={{ width: `${(1 - keepLeft) * 100}%` }} aria-hidden />
                    <span className="relative">つぎへ</span>
                  </button>
                </div>
              )}
            </BrushFrame>
          </div>
        </div>
      )}

      {/* ═══ 今日の収穫 ═══ */}
      {(phase === 'harvest' || phase === 'empty') && (
        <Harvest
          kept={harvest ? kept : []}
          full={harvest && kept.length >= TRIP_SLOTS}
          slotName={cfg.slotName ?? 'スロット'}
          onLater={onLeave}
          ink={ink}
          glow={ch.glow}
          onDrop={(w) => {
            setKept((k) => k.filter((x) => x.id !== w.id));
            if (isStoredWork(w.id)) void getApi().savePlanetWork(w.kind, w.id, false).catch(() => undefined);
          }}
          onPlayAll={(ws) => onTheater({ person: personOf(ws[0]), work: ws[0] }, ws)}
          onMore={() => {
            // the slots stay (they are yours until watched or let go): only a fresh set of lists
            refetched.current = false;
            void load().then(() => dealTrio());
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
function TripIcon({ w, lane, cfg, rim, glow, near, paid = false }: { w: HomeWork; lane: TripLane; cfg: TripPlanet; rim: string; glow: string; near: boolean; /** ポーチ: for sale (the gold 8, from the start) */ paid?: boolean }) {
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
      {paid && <Mark8 size={24} className="absolute right-[6%] top-[4%]" style={{ filter: `drop-shadow(0 0 6px ${glow})` }} />}
    </div>
  );
}

/** the moving preview: a film's first two seconds, silent, round and round; else its picture */
function Preview({ w, full = false }: { w: HomeWork; full?: boolean }) {
  const film = !!w.url && isFilmWork(w);
  // instant (client 2026-12-13): the work itself, full size — a picture whole (contain), a film playing on
  const pic = full && !film ? (w.url || w.thumbUrl) : w.thumbUrl;
  return (
    <div className={`relative w-full overflow-hidden rounded-[10px] bg-black ${full ? 'h-[min(58vh,560px)]' : 'aspect-video'}`} data-testid="trip-preview" data-full={full ? '1' : '0'}>
      {pic && <img src={pic} alt="" className={`absolute inset-0 h-full w-full ${full ? 'object-contain' : 'object-cover'}`} draggable={false} />}
      {film && (
        <video
          className="absolute inset-0 h-full w-full object-cover"
          src={w.url!}
          muted
          playsInline
          autoPlay
          loop={full}
          onTimeUpdate={(e) => {
            if (full) return;
            const v = e.currentTarget;
            if (v.currentTime > 2.2) v.currentTime = 0.05;
          }}
        />
      )}
      <div className="pointer-events-none absolute inset-0" style={{ boxShadow: 'inset 0 0 30px rgba(0,0,0,.55)' }} />
    </div>
  );
}

/**
 * near paint motes and speed lines rushing out of the vanishing point — moved each frame by the trip's speed (the feel of
 * speed lives here, not in the far loop); a few spans, no canvas, no React per frame
 */
function Motes({ colour, trail, shift, speed }: { colour: string; trail: string; shift: number; speed: { current: number } }) {
  const motes = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => {
        const a = (i / 22) * Math.PI * 2 + (i % 3) * 0.4;
        const line = i % 4 === 0; // every fourth a speed line
        return { dx: Math.cos(a) * 70, dy: Math.sin(a) * 60 + 25, a, life: 1.6 + (i % 5) * 0.35, t: (i * 0.23) % 1, s: line ? 2 : 4 + (i % 4) * 3, line, c: i % 3 ? colour : trail };
      }),
    [colour, trail],
  );
  const els = useRef<(HTMLSpanElement | null)[]>([]);
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const t = motes.map((m) => m.t);
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const v = speed.current;
      motes.forEach((m, i) => {
        t[i] = (t[i] + (dt * v) / m.life) % 1;
        const el = els.current[i];
        if (!el) return;
        const p = t[i];
        const e = p * p; // slow at the far point, fast near
        const sc = 0.3 + 1.3 * e;
        const len = m.line ? 1 + 14 * e * Math.max(0, v - 0.6) : 1;
        el.style.transform = `translate(${m.dx * e}vw, ${m.dy * e}vh) rotate(${m.a}rad) scale(${sc * len}, ${sc})`;
        el.style.opacity = String(p < 0.12 ? p / 0.12 : (1 - p) * (m.line ? 0.7 : 0.95));
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [motes, speed]);
  return (
    <div className="pointer-events-none absolute left-1/2 top-[38%] transition-transform duration-700" style={{ transform: `translateX(${shift}px)`, zIndex: 2 }} aria-hidden data-testid="trip-motes">
      {motes.map((m, i) => (
        <span
          key={i}
          ref={(el) => {
            els.current[i] = el;
          }}
          className="absolute block rounded-full"
          style={{ width: m.line ? 14 : m.s, height: m.line ? 1.5 : m.s * 0.6, background: m.c, filter: m.line ? undefined : 'blur(1px)', opacity: 0, transformOrigin: 'left center' }}
        />
      ))}
    </div>
  );
}

/**
 * 今日の収穫 (client 2026-12-13): what fills your slots, a tap to let one go (its slot frees), 〔まとめて観る〕 (all of them
 * back to back); a full hangar: 〔あとで〕 (out of the trip), else 〔もっと旅する〕
 */
function Harvest({ kept, full, slotName, ink, glow, onDrop, onPlayAll, onMore, onLater, empty }: { kept: HomeWork[]; full: boolean; slotName: string; ink: TripPlanet['ink']; glow: string; onDrop: (w: HomeWork) => void; onPlayAll: (ws: HomeWork[]) => void; onMore: () => void; onLater?: () => void; empty: boolean }) {
  const title = full ? `${slotName}がいっぱい` : empty && !kept.length ? '今日はここまで' : '今日の収穫';
  const sub = full ? 'まとめて観ると、また旅に出られるよ' : empty && !kept.length ? 'また新しい作品が届いたら、旅に出よう' : 'タップで「いらない」にできるよ';
  return (
    <div className="absolute inset-0 flex flex-col items-center overflow-y-auto px-4 pb-8 pt-[calc(env(safe-area-inset-top)+80px)]" style={{ zIndex: 10, background: `radial-gradient(ellipse at 50% 20%, ${glow}33, ${ink.paper}f0 60%)` }} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} data-testid="trip-harvest" data-full={full ? '1' : '0'}>
      <div className="text-[clamp(22px,6vw,34px)] tracking-[0.24em]" style={{ fontFamily: MAGIC_SERIF, color: ink.frame, textShadow: `0 0 18px ${glow}` }} data-testid="trip-harvest-title">
        {title}
      </div>
      <div className="mt-1 text-[12px] text-white/70">{sub}</div>
      <div className="mt-5 grid w-full max-w-[520px] grid-cols-2 gap-3 sm:grid-cols-4">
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
          <button type="button" onClick={() => onPlayAll(kept)} className="min-h-[50px] rounded-full text-[16px] font-bold" style={{ background: `linear-gradient(180deg, ${ink.frame}, ${ink.trail})`, color: ink.deep }} data-testid="trip-play-all">
            まとめて観る
          </button>
        )}
        {full ? (
          onLater && (
            <button type="button" onClick={onLater} className="min-h-[46px] rounded-full text-[14px] text-white/85" style={{ border: `1px solid ${ink.frame}66` }} data-testid="trip-later">
              あとで
            </button>
          )
        ) : (
          <button type="button" onClick={onMore} className="min-h-[46px] rounded-full text-[14px] text-white/85" style={{ border: `1px solid ${ink.frame}66` }} data-testid="trip-more">
            もっと旅する
          </button>
        )}
      </div>
    </div>
  );
}
