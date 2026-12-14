'use client';

import { nextTrio, TRIP_LANE_LABEL, TRIP_LANES, TRIP_SLOTS, laneStep, type HomeWork, type PlanetTripView, type TripLane, type TripTrio } from '@obolo/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { getApi } from '@/lib/api';
import { batiVoiceUrl } from '@/lib/atelier/batiSpeak';
import { buzz } from '@/lib/player/haptics';
import { isFilmWork, type ShowFilm } from '@/lib/player/marsShow';
import { chapterOf, courseSegAt, courseSegFrac, courseStart, isStoredWork, TRIP_FIRST_AFTER_MOVING_MS, laneX, likeWork, slotMarks, trioAt, TRIP_BANK_MAX, TRIP_T, TRIP_T_LESS, tripFallbackIcon, tripRate, tripSpoken, TRIP_VANISH_Y, type TripPlanet, type TripCourse, type TripCourseSeg } from '@/lib/player/trip';
import { BrushLayer, useBrush } from '../../brush';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { playSample } from '@/lib/planetTemplate/sfx';
import { playClip, type Clip } from '@/lib/voice/webVoice';
import { MAGIC_SERIF } from '../controls';
import { BuyButton, Mark8, PouchSheet, usePouch } from '../../pouch/Pouch';
import { filmCue, lessMotion } from '../MarsFilm';
import { loadMufoDome, MUFO_DOME_H, MUFO_DOME_W, type MufoDome } from '../mufoDome';
import type { LoopGrade } from '@/lib/player/marsFilm';

/**
 * 旅 (client 2026-12-13) — the trip every planet shares (lib/player/trip.ts; design/style-ac/trip/notes.md). You go
 * forward into the picture; three of the planet's icons (Mars: ムーフォー) fly in at once, one per lane — left いま流行り,
 * centre あなたにおすすめ, right まだ知らない人 — and the one in your lane is yours when they arrive (centre at the start;
 * swipe, ← →, a tap on a side or on an icon moves you). Taken, it opens big: picture, title, maker, a moving preview, the
 * title read aloud; 〔あとで見る〕 (also after a few seconds by itself: kept in Bluena), 〔いらない〕 (hidden for you), 〔今見る〕.
 * Every TRIP_CHAPTER_PICKS picks the place changes (the climb, or a brush wipe). A 'harvest' planet keeps into
 * TRIP_SLOTS slots (watched or let go frees one; all full: 「格納庫がいっぱい」, 「今日の収穫」, 〔まとめて観る〕); an
 * 'instant' planet opens what you took full size at once (♡, 〔お気に入り〕, the maker's page) and goes on.
 * Speed (client 2026-12-13, round 2): ONE constant speed, always — no boost, no slowing, no speed choice; the bank at most
 * TRIP_BANK_MAX, the horizon level. One background loop per chapter for all three lanes: a lane change is camera work only (the wide loop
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
        <filter id="trip-ink" x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="3" seed="4" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="9" xChannelSelector="R" yChannelSelector="G" />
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
  duck,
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
  /** the planet's music under Bati reading a title (true: down, false: back) */
  duck?: (on: boolean) => void;
}) {
  const less = useMemo(() => lessMotion(), []);
  const harvest = cfg.mode === 'harvest';
  const T = less ? TRIP_T_LESS : TRIP_T;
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
  // the neon course (client 2026-12-13): where on the long flight we are, and the paint-over back to the start
  const course = cfg.course ?? null;
  const [seg, setSeg] = useState(0);
  const [courseOn, setCourseOn] = useState(false);
  // where the film starts (a hangar holding some starts part-way along)
  const [courseFrom, setCourseFrom] = useState(0);
  const brush = useBrush();
  const box = useRef<HTMLDivElement | null>(null);
  const courseSeg: TripCourseSeg | null = course ? course.segs[seg] : null;
  const segRef = useRef(seg);
  segRef.current = seg;
  // ムーフォー (d): one shared 3D renderer for the trio (a WebGL failure or less motion: the flat icons stay)
  const [dome, setDome] = useState<MufoDome | null>(null);
  const domeSrc = cfg.dome?.glb ?? null;
  useEffect(() => {
    if (!domeSrc || less) return;
    let live = true;
    let d: MufoDome | null = null;
    void loadMufoDome(domeSrc)
      .then((x) => {
        d = x;
        if (live) setDome(x);
        else x.dispose();
      })
      .catch(() => undefined);
    return () => {
      live = false;
      d?.dispose();
      setDome(null);
    };
  }, [domeSrc, less]);
  const domeGrade = useMemo<LoopGrade>(
    () => (courseSeg?.night ? { shade: '#2a2a5a', shadeK: 0.26, rim: courseSeg.rim, glow: courseSeg.glow, streak: '190,230,255' } : { shade: '#8c6a58', shadeK: 0.18, rim: courseSeg?.rim ?? '#fff0d6', glow: courseSeg?.glow ?? '#ffc98e', streak: '255,234,204' }),
    [courseSeg?.night, courseSeg?.rim, courseSeg?.glow],
  );
  const size = () => {
    const r = box.current?.getBoundingClientRect();
    return { w: r?.width ?? 390, h: r?.height ?? 844 };
  };
  // the arrival (the 8th pick, or the plaza reached): light descends on the plaza, rays fan, gold glitter
  const finale = useCallback(() => {
    if (!course || less) return;
    const { w, h } = size();
    brush.preset('divine.descend', w / 2, h * 0.34, Math.min(w, 560) * 0.85);
    setTimeout(() => brush.preset('light.ray', w / 2, h * 0.3, Math.min(w, 560) * 0.7), 380);
    setTimeout(() => brush.glitter(w / 2, h * 0.42, 40), 700);
    setTimeout(() => brush.preset('aurora.ribbon', w / 2, h * 0.18, Math.min(w, 560) * 0.9), 900);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course, less]);
  // polish round 2: the film is one seamless loop — the plaza reached is only a moment on its timeline (the light comes down)
  // how far the wide course may slide for a lane (60 % of the room on each side)
  const [coursePan, setCoursePan] = useState(0);
  useEffect(() => {
    if (!course) return;
    const fit = () => {
      const { w, h } = size();
      setCoursePan(Math.max(0, (h * (course.aspect ?? 0.75) - w) / 2) * 0.6);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course]);
  // speed strokes rushing from the vanishing point, neon passing at the sides, stars after dark (all steady, one speed)
  const flying = courseOn && !paused && (phase === 'fly' || phase === 'take' || phase === 'open' || phase === 'load');
  useEffect(() => {
    if (!course || less || !flying) {
      brush.streaks(null);
      return;
    }
    const { w, h } = size();
    brush.streaks({ vanish: { x: w / 2, y: h * segVanish(courseSeg) }, rate: courseSeg?.night ? 7 : 5 });
    return () => brush.streaks(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course, less, flying, seg]);
  useEffect(() => {
    if (!course || less || !flying || !courseSeg) return;
    let k = 0;
    const tick = () => {
      const { w, h } = size();
      const cx = w / 2;
      const cy = h * segVanish(courseSeg);
      // round 1: a floating stroke in the sky read as a smudge — the light now shoots out ALONG the floor's neon rails
      // (vanishing point → the bottom corners), a short thin dash that rushes toward you like the rail light passing
      const side = k % 2 ? 1 : -1;
      const a = 0.12 + ((k * 0.37) % 1) * 0.3;
      const b = a + 0.32;
      const ex = cx + side * w * 0.62;
      const ey = h * 0.86;
      const c = courseSeg.neon[k % courseSeg.neon.length];
      brush.stroke(cx + (ex - cx) * a, cy + (ey - cy) * a, cx + (ex - cx) * b, cy + (ey - cy) * b, { colour: c, width: courseSeg.night ? 6 : 5, seconds: 0.4, glints: true });
      if (courseSeg.night && k % 3 === 0) brush.preset('star.sparkle', w * (0.15 + ((k * 0.61) % 0.7)), h * (0.06 + ((k * 0.29) % 0.16)), 60);
      k++;
    };
    const id = setInterval(tick, courseSeg.night ? 900 : 1300);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course, less, flying, seg]);
  const [moveSrc, setMoveSrc] = useState<string | null>(null);
  const [wipe, setWipe] = useState<number | null>(null);
  const [keepLeft, setKeepLeft] = useState(1);
  // the hologram dissolving (0 → 1) once nothing was chosen; a touch on it holds it
  const [fade, setFade] = useState(0);
  const holdOn = useRef<() => void>(() => undefined);
  // Bati reading the title: playing / none (no voice came) / blocked (the phone's sound is not open) — for checks
  const [voiceState, setVoiceState] = useState<'wait' | 'playing' | 'none' | 'blocked'>('wait');
  const voiceBusy = useRef(false);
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
  const trioRef = useRef<TripTrio>({ trend: null, recommended: null, fresh: null });
  laneRef.current = lane;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const icons = useRef<Record<TripLane, HTMLDivElement | null>>({ trend: null, recommended: null, fresh: null });
  // ink blooms (client 2026-12-13, round 2): a painted splash where something happens — a lane change at you, a pick at it
  const [blooms, setBlooms] = useState<{ id: number; x: number; y: number; c: string; big?: boolean }[]>([]);
  const bloomId = useRef(0);
  const bloom = useCallback(
    (x: number, y: number, c: string, big = false) => {
      if (less) return;
      const id = ++bloomId.current;
      setBlooms((b) => [...b.slice(-4), { id, x, y, c, big }]);
      setTimeout(() => setBlooms((b) => b.filter((z) => z.id !== id)), 900);
    },
    [less],
  );
  // the first trip on this device: how to choose a lane, until you do it once
  const [hint, setHint] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem('obolo.trip.hinted') !== '1') setHint(true);
    } catch {
      /* blocked storage: no hint */
    }
  }, []);
  const hinted = useCallback(() => {
    setHint(false);
    try {
      localStorage.setItem('obolo.trip.hinted', '1');
    } catch {
      /* this visit only */
    }
  }, []);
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
    trioRef.current = t;
    // the title of the one in your lane, asked for now (Bati's voice is ready when it is taken)
    const mine = t[laneRef.current];
    if (mine) void batiVoiceUrl(tripSpoken(mine));
    setPhase('fly');
    setCourseOn(true);
  }, [load, harvest]);
  // client 2026-12-13 (polish round 2): the course starts first; the first trio comes only once the flight is visibly
  // under way (TRIP_FIRST_AFTER_MOVING_MS of steady motion; a film that never plays: a little later all the same)
  const firstDealt = useRef(false);
  const firstDeal = useRef<() => void>(() => undefined);
  const onMoving = useCallback(() => {
    if (firstDealt.current) return;
    firstDealt.current = true;
    setTimeout(() => firstDeal.current(), less ? 400 : TRIP_FIRST_AFTER_MOVING_MS);
  }, [less]);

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
      if (!course) return void setTimeout(() => live && void dealTrio(), T.firstDelay);
      firstDeal.current = () => live && void dealTrio();
      setCourseFrom(course.segs[courseStart(keptN.current, course.segs.length)].at);
      setCourseOn(true);
      // no motion within a few seconds (a blocked autoplay, a slow line): the trip goes on anyway
      setTimeout(() => {
        if (!firstDealt.current) {
          firstDealt.current = true;
          firstDeal.current();
        }
      }, 6000);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ═══ the trio flying in: positions on the icons' own styles each frame (no React per frame) ═══
  const flyT = useRef(0);
  // where the course's vanishing point is across the screen now (the window slides a little for a lane), a width fraction
  const vxRef = useRef(0);
  vxRef.current = course ? ((-laneX(lane) / 0.3) * coursePan) / Math.max(1, typeof window === 'undefined' ? 390 : window.innerWidth) : 0;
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
      // the road's end where the film has it now (each clip's own vanishing height, eased along the clip)
      let vy = COURSE_VANISH;
      const film = course ? box.current?.querySelector<HTMLVideoElement>('video[data-testid="trip-course-film"]') : null;
      if (course && film) {
        const t = film.currentTime;
        const sg = course.segs[courseSegAt(course, t)];
        if (sg.vy) vy = sg.vy[0] + (sg.vy[1] - sg.vy[0]) * courseSegFrac(course, t);
      }
      for (const l of TRIP_LANES) {
        const el = icons.current[l];
        if (!el) continue;
        // round 2 of the polish: from the far end of the road along its perspective (the vanishing point where the panned
        // course has it); transform and opacity only — no per-frame filter (a blur a frame was what made it judder)
        const a = trioAt(l, p, now / 380 + TRIP_LANES.indexOf(l) * 2, course ? vy : undefined, course ? vxRef.current : 0);
        el.style.transform = `translate3d(-50%, -50%, 0) translate3d(${(a.x * 100).toFixed(3)}vw, ${(a.y * 100).toFixed(3)}vh, 0) scale(${a.s.toFixed(4)})`;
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
  }, [phase, T.approach, course, less]);

  // ═══ arrived: yours is the one in your lane (a lane with none: the nearest one there is) ═══
  useEffect(() => {
    if (phase !== 'take') return;
    const order: TripLane[] = [lane, ...TRIP_LANES.filter((l) => l !== lane).sort((a, b) => Math.abs(laneX(a) - laneX(lane)) - Math.abs(laneX(b) - laneX(lane)))];
    const at = order.find((l) => trio[l]) ?? null;
    if (!at) return void dealTrio();
    const w = trio[at]!;
    playSample('pickup');
    buzz('land');
    bloom(50 + laneX(at) * 100, 62, cfg.ink.trail, true);
    if (course && !less && box.current) {
      const r = box.current.getBoundingClientRect();
      const x = r.width * (0.5 + laneX(at));
      brush.bloom(x, r.height * 0.62, Math.min(r.width, 520) * 0.5, courseSeg?.glow);
      brush.glitter(x, r.height * 0.6, 18);
    }
    setTaken({ w, lane: at });
    const t = setTimeout(() => setPhase('open'), less ? 120 : 620);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // ═══ open: the title read aloud (Bati) — polish round 2: the voice is asked for while the trio is still coming (the
  // one in your lane), so it starts as the card opens; the card waits for it (up to a few seconds) before it may fade ═══
  useEffect(() => {
    if (phase !== 'open' || !taken) return;
    let live = true;
    setVoiceState('wait');
    voiceBusy.current = true;
    const giveUp = setTimeout(() => (voiceBusy.current = false), 3500);
    void batiVoiceUrl(tripSpoken(taken.w)).then(async (u) => {
      if (!live) return;
      if (!u) {
        voiceBusy.current = false;
        return setVoiceState('none');
      }
      duck?.(true);
      const c = await playClip(u, { volume: 0.95 });
      if (!live) return void c?.stop();
      if (!c) {
        // the sound is not open (no tap yet, or the phone's sound off): the words alone
        voiceBusy.current = false;
        duck?.(false);
        return setVoiceState('blocked');
      }
      voice.current = c;
      clearTimeout(giveUp);
      voiceBusy.current = true;
      setVoiceState('playing');
      void c.done.then(() => {
        if (!live) return;
        voiceBusy.current = false;
        duck?.(false);
      });
    });
    return () => {
      live = false;
      clearTimeout(giveUp);
      voiceBusy.current = false;
      duck?.(false);
      voice.current?.stop(120);
      voice.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, taken]);

  const close = useCallback(
    (how: 'keep' | 'pass' | 'watch' | 'next') => {
      if (!taken) return;
      const w = taken.w;
      const stored = isStoredWork(w.id);
      if (how === 'pass') {
        // polish round 2: nothing chosen (or flicked away) — not kept; a mild no on the server (not offered for a while)
        if (stored) void getApi().passTripWork(w.kind, w.id, { planet: cfg.planet, lane: taken.lane }).catch(() => undefined);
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
      const nowKept = how === 'pass' || how === 'next' || !harvest ? kept : [...kept, w];
      if (nowKept !== kept) setKept(nowKept);
      if (how === 'watch') onTheater({ person: personOf(w), work: w });
      setTaken(null);
      const n = picks + 1;
      setPicks(n);
      if (harvest && nowKept.length >= TRIP_SLOTS) {
        // 「格納庫がいっぱい」 a moment, then the harvest
        filmCue('climax');
        setPhase('full');
        finale();
        setTimeout(() => setPhase((p) => (p === 'full' ? 'harvest' : p)), less ? 400 : 1800);
        return;
      }
      const next = chapterOf(n, cfg.chapters.length);
      if (!course && next !== chapter) {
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
    [taken, kept, picks, chapter, cfg, less, onTheater, dealTrio, T.wipe, harvest, setKept, course, finale],
  );

  // the card's time: it stays while Bati reads and a few seconds more (held while paused or touched), then — nothing
  // chosen — the hologram dissolves over T.fadeMs and the work is passed (instant mode: the trip goes on)
  useEffect(() => {
    if (phase !== 'open') return;
    setKeepLeft(1);
    setFade(0);
    const hold = harvest ? T.keepMs : T.keepMs * 1.6;
    let held = 0;
    let faded = 0;
    let last = performance.now();
    holdOn.current = () => {
      held = Math.min(held, hold * 0.5);
      faded = 0;
      setFade(0);
    };
    const id = setInterval(() => {
      const now = performance.now();
      const dt = now - last;
      last = now;
      if (pausedRef.current || dragFrom.current !== null) return;
      if (held < hold) {
        if (!voiceBusy.current) held += dt;
        setKeepLeft(Math.max(0, 1 - held / hold));
        return;
      }
      faded += dt;
      setFade(Math.min(1, faded / T.fadeMs));
      if (faded >= T.fadeMs) {
        clearInterval(id);
        close(harvest ? 'pass' : 'next');
      }
    }, 80);
    return () => {
      clearInterval(id);
      holdOn.current = () => undefined;
    };
  }, [phase, close, T.keepMs, T.fadeMs, harvest]);

  // ═══ steering: swipe, ← →, a tap on a side or on an icon ═══
  const go = useCallback((to: TripLane) => {
    if (to === laneRef.current) return;
    const d = Math.sign(laneX(to) - laneX(laneRef.current));
    setBank(d * TRIP_BANK_MAX);
    setLane(to);
    const w = trioRef.current[to];
    if (w) void batiVoiceUrl(tripSpoken(w));
    playSample('tap', 0.6);
    buzz('tap');
    hinted();
    bloom(50 + laneX(to) * 100, 84, ownColour);
    setTimeout(() => setBank(0), 520);
  }, [hinted, bloom, ownColour]);
  const steerable = phase === 'fly' || phase === 'load';
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (phase === 'open') {
        if (e.key === 'Enter') close(harvest ? 'keep' : 'next');
        if (e.key === 'Backspace' || e.key === 'Delete') close('pass');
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

  // one constant speed (client 2026-12-13, round 2): the near motes run at it too
  const spdRef = useRef(1);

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

  const chapterLight = cfg.chapters[chapter];
  const ch = courseSeg ? { ...chapterLight, rim: courseSeg.rim, glow: courseSeg.glow } : chapterLight;
  const pan = -laneX(lane) * 22; // % of the wide loop
  const shownPanel = phase === 'open' && taken;
  const { ink } = cfg;

  return (
    <div ref={box} className="absolute inset-0 overflow-hidden" style={{ overflow: 'clip' }} onPointerDown={onDown} onPointerUp={onUp} data-testid="planet-trip" data-phase={phase} data-lane={lane} data-chapter={ch.id} data-seg={course ? seg : undefined}>
      <BrushDefs />
      {/* ═══ the place: one loop per chapter, wider than the screen, panned for a lane change ═══ */}
      {course && (
        // the course is wider than the phone (3:4): a lane change slides the window over it, eased, the flight unchanged
        <div
          className="absolute inset-y-0 left-1/2 h-full transition-transform ease-[cubic-bezier(.3,.7,.2,1)]"
          style={{ aspectRatio: `${course.aspect ?? 0.75}`, minWidth: '100%', transform: `translateX(calc(-50% + ${(-laneX(lane) / 0.3) * coursePan}px))`, transitionDuration: less ? '200ms' : '1100ms' }}
          data-testid="trip-course-window"
        >
          <CourseFilm course={course} from={courseFrom} started={courseOn} paused={paused} rate={tripRate(cfg.rate, less)} onSeg={setSeg} onArrive={finale} onMoving={onMoving} />
        </div>
      )}
      <div className="absolute inset-y-0 left-[-14%] w-[128%] transition-transform ease-[cubic-bezier(.3,.7,.2,1)]" style={{ transform: `translateX(${pan * 0.5}%) scale(1.04)`, transitionDuration: less ? '200ms' : '900ms' }}>
        {course ? null : cfg.chapters.map((c, i) => (
          <ChapterLoop key={c.id} src={c.loop} poster={c.poster} on={i === chapter || i === wipe} top={i === wipe} rate={tripRate(cfg.rate, less)} paused={paused} wipeMs={T.wipe} />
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
      {/* the grade (round 2): a painted vignette in the planet's deep ink, the chapter's light leaking in from the sun ahead, and
          a canvas grain over everything — the video and what flies over it in one painting */}
      {/* round 2 of the polish: one plain layer (no blend modes over the playing film: each forced the whole screen to be
          re-blended every frame) — the deep-ink vignette and the light ahead in a single gradient, no grain over the film */}
      <div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(ellipse 60% 26% at 50% ${segVanish(courseSeg) * 100}%, ${ch.glow}26, transparent 70%), radial-gradient(ellipse 90% 75% at 50% 42%, transparent 55%, ${ink.paper}8c 100%), linear-gradient(180deg, transparent 62%, ${ink.deep}55)`, zIndex: 1 }} />
      {course && (
        <>
          <BrushLayer ref={brush.ref} planet="mars" zIndex={3} dprCap={1.5} />
        </>
      )}
      {/* near paint motes rush past, shifted more than the far (parallax on a lane change) */}
      {!less && <Motes colour={ch.rim} trail={ink.trail} shift={-laneX(lane) * 60} speed={spdRef} />}
      {blooms.map((b) => (
        <InkBloom key={b.id} x={b.x} y={b.y} colour={b.c} light={ch.rim} big={b.big} />
      ))}
      {hint && (phase === 'fly' || phase === 'load') && <LaneHint ink={ink} glow={ch.glow} onDone={hinted} />}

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
                // the 3D dome ones draw a wider canvas (the saucer plus the air around it): a little bigger to match
                width: dome && cfg.dome?.chibi(w) ? 'min(34vw, 220px)' : 'min(30vw, 190px)',
                transition: mine || passing ? `transform ${less ? 120 : 600}ms cubic-bezier(.5,0,.6,1), opacity ${less ? 120 : 600}ms` : undefined,
                ...(mine ? { transform: `translate(-50%, -50%) translate(${laneX(lane) * 100}vw, 82vh) scale(0.5)`, opacity: 0 } : {}),
                ...(passing ? { transform: `translate(-50%, -50%) translate(${laneX(l) * 230}vw, 70vh) scale(1.5)`, opacity: 0 } : {}),
                zIndex: 3,
                willChange: 'transform, opacity',
              }}
              onPointerUp={(e) => {
                if (phase !== 'fly') return;
                e.stopPropagation();
                go(l);
              }}
              data-testid={`trip-icon-${l}`}
              data-work={w.id}
            >
              <TripIcon w={w} lane={l} cfg={cfg} rim={ch.rim} glow={ch.glow} near={l === lane} paid={forSale(w)} less={less} dome={dome} grade={domeGrade} />
            </div>
          );
        })}

      {/* ═══ you, banking into your lane ═══ */}
      <div className="pointer-events-none absolute bottom-[calc(env(safe-area-inset-bottom)+8vh)] left-1/2 transition-transform ease-[cubic-bezier(.3,.7,.2,1)]" style={{ width: 'min(34vw, 210px)', transform: `translateX(-50%) translateX(${laneX(lane) * 100}vw) rotate(${bank}deg)`, transitionDuration: less ? '200ms' : '700ms', zIndex: 4 }} data-testid="trip-me">
        <div className="absolute inset-x-[12%] bottom-[-6%] h-[22%] rounded-[50%]" style={{ background: `radial-gradient(ellipse, ${ownColour}88, transparent 70%)`, filter: 'blur(6px)' }} />
        <img src={ownIcon} alt="" className="relative w-full" draggable={false} style={{ filter: `drop-shadow(0 0 10px ${ch.glow}aa) drop-shadow(0 6px 10px rgba(0,0,0,.45))` }} />
      </div>

      {/* the lanes, painted at the foot (round 2): one brush band, the three names on it, yours lit and underlined in gold */}
      <div className="pointer-events-none absolute inset-x-0 flex justify-center" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 1.6vh)', zIndex: 5 }}>
        <div className="relative flex items-stretch px-3 py-1" style={{ background: `linear-gradient(90deg, transparent, ${ink.paper}cc 12%, ${ink.paper}cc 88%, transparent)` }}>
          {TRIP_LANES.map((l) => (
            <span key={l} className="relative px-[3.2vw] py-1 text-center text-[12.5px] tracking-[0.12em] transition-all duration-500 sm:px-5" style={{ fontFamily: MAGIC_SERIF, color: l === lane ? '#fff7e8' : 'rgba(255,240,220,.62)', textShadow: l === lane ? `0 0 10px ${ch.glow}, 0 1px 2px rgba(0,0,0,.8)` : '0 1px 2px rgba(0,0,0,.85)', fontWeight: l === lane ? 700 : 400 }} data-testid={`trip-lane-${l}`} data-on={l === lane ? '1' : '0'}>
              {TRIP_LANE_LABEL[l]}
              <svg className="absolute inset-x-[10%] -bottom-[2px] h-[6px] w-[80%] transition-opacity duration-500" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden style={{ opacity: l === lane ? 1 : 0, filter: 'url(#trip-brush)' }}>
                <path d="M2 4 C30 1.5, 70 1.5, 98 3.6" stroke={ink.frame} strokeWidth="2.4" fill="none" strokeLinecap="round" />
              </svg>
            </span>
          ))}
        </div>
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
        // client 2026-12-13 (polish round 2): the one you took is a HOLOGRAM at the top — see-through (the course shows behind
        // it), a thin luminous frame and scanlines, compact; the road, the trio's lanes and you stay in view below. Nothing
        // chosen: it dissolves over a few seconds and is passed (a touch on it holds it).
        <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center px-3 pt-[calc(env(safe-area-inset-top)+10px)]" style={{ zIndex: 9 }} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          <div
            className={`pointer-events-auto w-full ${harvest ? 'max-w-[380px]' : 'max-w-[520px]'}`}
            style={{ transform: `translateX(${drag}px) rotate(${drag / 40}deg) translateY(${-fade * 14}px) scaleY(${1 - fade * 0.12})`, transformOrigin: '50% 0', opacity: (1 - Math.min(0.8, Math.abs(drag) / 300)) * (1 - fade), transition: dragFrom.current === null ? 'transform 300ms, opacity 300ms' : undefined, animation: less ? undefined : 'trip-holo-in 460ms cubic-bezier(.2,.9,.3,1.1)' }}
            onPointerDown={(e) => {
              holdOn.current();
              dragFrom.current = e.clientX;
              (e.target as Element).setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={(e) => dragFrom.current !== null && setDrag(e.clientX - dragFrom.current)}
            onPointerUp={() => {
              const d = drag;
              dragFrom.current = null;
              setDrag(0);
              if (Math.abs(d) > 110) close('pass');
            }}
            data-testid="trip-detail"
            data-work={taken.w.id}
            data-voice={voiceState}
            data-fade={fade > 0 ? '1' : '0'}
          >
            <Holo glow={ch.glow} fade={fade}>
              <div className={harvest ? 'flex items-center gap-2.5' : 'relative'}>
              <div className={`relative ${harvest ? 'w-[42%] shrink-0' : ''}`}>
                <Preview w={taken.w} full={!harvest && !forSale(taken.w)} holo />
                {forSale(taken.w) && (
                  <span className="absolute left-2 top-2 rounded-full px-2.5 py-0.5 text-[11px] tracking-[0.3em]" style={{ fontFamily: MAGIC_SERIF, color: '#fff4dc', background: 'rgba(13,20,48,.82)', boxShadow: '0 0 0 1px #f2c66d99' }} data-testid="trip-trailer">
                    予告
                  </span>
                )}
              </div>
              <div className={`flex min-w-0 flex-1 items-center gap-2 ${harvest ? '' : 'mt-2.5 px-1'}`}>
                {!harvest && (
                  <div className="relative h-12 w-12 shrink-0">
                    <img src={cfg.icon(taken.w)} onError={(e) => ((e.target as HTMLImageElement).src = tripFallbackIcon(cfg.colour(taken.w)))} alt="" className="h-full w-full object-contain" draggable={false} />
                    {cfg.iconRider?.(taken.w) && <img src={cfg.iconRider(taken.w)!} alt="" className="absolute left-1/2 top-[2%] w-[46%] -translate-x-1/2 object-contain" draggable={false} />}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] tracking-[0.22em]" style={{ color: '#bff4ff', fontFamily: MAGIC_SERIF, textShadow: `0 0 6px ${ch.glow}` }}>
                    {TRIP_LANE_LABEL[taken.lane]}
                  </div>
                  <div className="line-clamp-2 text-[15px] font-bold leading-snug text-[#f4fdff]" style={{ fontFamily: MAGIC_SERIF, textShadow: '0 0 8px rgba(120,220,255,.55), 0 1px 2px rgba(0,0,0,.8)' }} data-testid="trip-title">
                    {taken.w.title || taken.w.text || '（タイトルなし）'}
                  </div>
                  <div className="truncate text-[11.5px] text-[#d8f6ff]/80" style={{ textShadow: '0 1px 2px rgba(0,0,0,.8)' }}>{taken.w.author.name}</div>
                </div>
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
                <div className="mt-2.5 flex items-center gap-2">
                  <button type="button" onClick={() => close('keep')} className="min-h-[44px] flex-[1.3] rounded-full text-[14.5px] font-bold" style={{ background: 'linear-gradient(180deg, rgba(190,245,255,.92), rgba(120,200,255,.85))', color: '#10203a', boxShadow: `0 0 12px ${ch.glow}88` }} data-testid="trip-keep">
                    あとで見る
                  </button>
                  <button type="button" onClick={() => close('watch')} className="min-h-[44px] flex-1 rounded-full text-[13.5px] text-[#eafcff]" style={{ border: '1px solid rgba(160,240,255,.75)', background: 'rgba(40,90,140,.28)', boxShadow: 'inset 0 0 8px rgba(120,220,255,.3)' }} data-testid="trip-watch">
                    今すぐ見る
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
            </Holo>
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
          iconOf={(w) => cfg.icon(w)}
          poster={ch.poster}
          onMore={() => {
            // the slots stay (they are yours until watched or let go): only a fresh set of lists
            refetched.current = false;
            void load().then(() => dealTrio());
          }}
          empty={phase === 'empty'}
        />
      )}

      <style>{`
        @keyframes trip-holo-in { 0% { transform: translateY(-10px) scaleY(.2); opacity: 0 } 60% { transform: scaleY(1.04); opacity: .9 } 100% { transform: none; opacity: 1 } }
        @keyframes trip-holo-scan { from { transform: translateY(-100%) } to { transform: translateY(260%) } }
        @keyframes trip-open { from { transform: translateY(-28px) scale(.9); opacity: 0 } to { transform: none; opacity: 1 } }
        @keyframes trip-sweep { from { background-position: 100% 0; opacity: 0 } 30% { opacity: 1 } to { background-position: 0% 0; opacity: 0 } }
        @keyframes trip-mote { from { transform: translate(0,0) scale(.3); opacity: 0 } 15% { opacity: .9 } to { transform: translate(var(--dx), var(--dy)) scale(1.6); opacity: 0 } }
        @keyframes trip-mask { from { -webkit-mask-size: 8% 8%; mask-size: 8% 8% } to { -webkit-mask-size: 520% 520%; mask-size: 520% 520% } }
        @keyframes trip-sway { 0%,100% { transform: rotate(-2.2deg) translateY(0) } 50% { transform: rotate(2.2deg) translateY(-2.5%) } }
        @keyframes trip-bob { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-4%) } }
        [data-near="1"] .trip-mark { opacity: 1; transform: translateX(-50%) scale(1.06) }
        @keyframes trip-bloom { 0% { transform: translate(-50%,-50%) scale(.15) rotate(0deg); opacity: 0 } 18% { opacity: .95 } 100% { transform: translate(-50%,-50%) scale(1) rotate(24deg); opacity: 0 } }
        @keyframes trip-hint { 0%,100% { transform: translateX(0); opacity: .55 } 50% { transform: translateX(var(--hx)); opacity: 1 } }
        @keyframes trip-rise { from { transform: translateY(18px); opacity: 0 } to { transform: none; opacity: 1 } }
      `}</style>
    </div>
  );
}

/**
 * the neon course, polish round 2 (client 2026-12-13: 「一本のシームレスなコースに」): ONE film, built offline (joined
 * frame-exactly, one constant speed, its end flowing into its start) and simply looped — faststart MP4, its first frame
 * as the poster, no swaps and no speed tricks here. Its stretches are marks on the timeline (the light, the road's end),
 * reported as the film passes them; the plaza mark brings the arrival's light.
 */
function CourseFilm({ course, from, started, paused, rate, onSeg, onArrive, onMoving }: { course: TripCourse; from: number; started: boolean; paused: boolean; rate: number; onSeg: (i: number) => void; onArrive: () => void; onMoving: () => void }) {
  const v = useRef<HTMLVideoElement>(null);
  const cb = useRef({ onSeg, onArrive, onMoving });
  cb.current = { onSeg, onArrive, onMoving };
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    el.playbackRate = rate;
    if (!started || paused) return void el.pause();
    void el.play().catch(() => undefined);
  }, [started, paused, rate]);
  // a start part-way along (once the film knows its length)
  useEffect(() => {
    const el = v.current;
    if (!el || from <= 0) return;
    const seek = () => {
      if (el.currentTime < 0.2) el.currentTime = from;
    };
    if (el.readyState >= 1) seek();
    else el.addEventListener('loadedmetadata', seek, { once: true });
  }, [from]);
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    let seg = -1;
    let last = el.currentTime;
    let moving = 0;
    const tick = () => {
      const t = el.currentTime;
      const i = courseSegAt(course, t);
      if (i !== seg) {
        seg = i;
        cb.current.onSeg(i);
      }
      if (last < course.arrive && t >= course.arrive && t - last < 2) cb.current.onArrive();
      // under way: the picture has really been moving for a moment
      if (t > last && !el.paused) {
        if (++moving === 3) cb.current.onMoving();
      }
      last = t;
    };
    el.addEventListener('timeupdate', tick);
    return () => el.removeEventListener('timeupdate', tick);
  }, [course]);
  return (
    <video
      ref={v}
      className="absolute inset-0 h-full w-full object-cover"
      poster={course.poster}
      muted
      loop
      playsInline
      preload="auto"
      data-testid="trip-course-film"
    >
      {/* plan A (client 2026-12-13: production sharpness): HLS 1080p/720p where the browser plays it itself (Safari,
          Chrome), else the faststart MP4 */}
      {course.hls && <source src={course.hls} type="application/vnd.apple.mpegurl" />}
      <source src={course.film} type="video/mp4" />
    </video>
  );
}

/**
 * one chapter's loop: playing while shown; a chapter coming in over the old one is revealed by a brush mask. Poster first
 * (round 2): the painted still is always under it, and the video shows only once it really plays — never a black frame.
 */
function ChapterLoop({ src, poster, on, top, rate, paused, wipeMs }: { src: string; poster: string; on: boolean; top: boolean; rate: number; paused: boolean; wipeMs: number }) {
  const v = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    el.playbackRate = rate;
    if (on && !paused) void el.play().catch(() => undefined);
    else el.pause();
  }, [on, paused, rate]);
  const mask = top ? `url("data:image/svg+xml,${encodeURIComponent(BRUSH_MASK)}")` : undefined;
  const masked = mask ? { WebkitMaskImage: mask, maskImage: mask, WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat', WebkitMaskPosition: 'center', maskPosition: 'center', animation: `trip-mask ${wipeMs}ms ease-in forwards` } : {};
  return (
    <div className="absolute inset-0" style={{ opacity: on ? 1 : 0, zIndex: top ? 2 : 1, transition: top ? undefined : 'opacity 400ms', ...masked }}>
      <img src={poster} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
      <video
        ref={v}
        className="absolute inset-0 h-full w-full object-cover"
        src={src}
        muted
        loop
        playsInline
        preload={on ? 'auto' : 'metadata'}
        onPlaying={() => setPlaying(true)}
        style={{ opacity: playing ? 1 : 0, transition: 'opacity 300ms' }}
        data-testid="trip-loop"
      />
    </div>
  );
}
/** a fat painted stroke (the wipe grows it until it covers the screen) */
const BRUSH_MASK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><filter id="r"><feTurbulence type="fractalNoise" baseFrequency=".06" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="14"/></filter><path filter="url(#r)" d="M8 58 C40 30, 80 70, 110 44 S170 30, 192 52 L188 70 C150 82, 120 60, 90 78 S30 86, 10 74 Z" fill="#fff"/></svg>`;


/** a painted splash of light (a lane change at you, a pick at it): a rough ink blot blooming open and fading */
function InkBloom({ x, y, colour, light, big = false }: { x: number; y: number; colour: string; light: string; big?: boolean }) {
  const size = big ? 'min(78vw, 520px)' : 'min(46vw, 300px)';
  return (
    <div className="pointer-events-none absolute" style={{ left: `${x}%`, top: `${y}%`, width: size, height: size, zIndex: 4, mixBlendMode: 'screen', animation: `trip-bloom ${big ? 900 : 700}ms cubic-bezier(.2,.7,.3,1) forwards` }} aria-hidden data-testid="trip-bloom">
      <svg viewBox="0 0 100 100" className="h-full w-full" style={{ filter: 'url(#trip-ink)' }}>
        <defs>
          <radialGradient id={`tb-${colour.replace('#', '')}`}>
            <stop offset="0" stopColor={light} stopOpacity=".95" />
            <stop offset=".45" stopColor={colour} stopOpacity=".6" />
            <stop offset="1" stopColor={colour} stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="44" fill={`url(#tb-${colour.replace('#', '')})`} />
        {[0, 1, 2, 3, 4, 5, 6].map((i) => {
          const a = (i / 7) * Math.PI * 2 + 0.4;
          return <ellipse key={i} cx={50 + Math.cos(a) * 30} cy={50 + Math.sin(a) * 30} rx="9" ry="3.2" transform={`rotate(${(a * 180) / Math.PI} ${50 + Math.cos(a) * 30} ${50 + Math.sin(a) * 30})`} fill={light} opacity=".55" />;
        })}
      </svg>
    </div>
  );
}

/** the first trip on this device: how to choose — two painted chevrons swaying out, the words under; gone after a lane change */
function LaneHint({ ink, glow, onDone }: { ink: TripPlanet['ink']; glow: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 9000);
    return () => clearTimeout(t);
  }, [onDone]);
  const chev = (dir: 1 | -1) => (
    <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden style={{ ['--hx' as string]: `${dir * 10}px`, animation: 'trip-hint 1.4s ease-in-out infinite', filter: `drop-shadow(0 0 6px ${glow})` }}>
      <path d={dir < 0 ? 'M15 4 L7 12 L15 20' : 'M9 4 L17 12 L9 20'} stroke={ink.frame} strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
  return (
    <div className="pointer-events-none absolute inset-x-0 flex flex-col items-center" style={{ top: '64%', zIndex: 8 }} data-testid="trip-hint">
      <div className="flex w-[78%] max-w-[420px] items-center justify-between">
        {chev(-1)}
        {chev(1)}
      </div>
      <div className="mt-1 rounded-full px-4 py-1.5 text-center text-[13px] leading-snug tracking-[0.06em]" style={{ fontFamily: MAGIC_SERIF, color: '#fff7e8', background: `linear-gradient(90deg, transparent, ${ink.paper}e6 14%, ${ink.paper}e6 86%, transparent)`, textShadow: `0 0 8px ${glow}` }}>
        左右にスワイプか、画面の左右をタップで
        <br />
        ほしい列にうつれるよ
      </div>
    </div>
  );
}

/**
 * one of the trio: the maker's planet icon (Mars: their ムーフォー; an empty one of their colour carries their chibi on the
 * seat), a painted light trail streaming back to where it came from, its lane mark
 */
function TripIcon({ w, lane, cfg, rim, glow, near, paid = false, less = false, dome = null, grade }: { w: HomeWork; lane: TripLane; cfg: TripPlanet; rim: string; glow: string; near: boolean; /** ポーチ: for sale (the gold 8, from the start) */ paid?: boolean; less?: boolean; dome?: MufoDome | null; grade?: LoopGrade }) {
  const colour = cfg.colour(w);
  const rider = cfg.iconRider?.(w) ?? null;
  const chibi = dome && grade && cfg.dome ? cfg.dome.chibi(w) : null;
  // the trail points back up toward the vanishing point: straight up for the centre lane, leaning in for the sides
  const tilt = -laneX(lane) * 70;
  return (
    <div className="relative" style={{ animation: less ? undefined : 'trip-bob 2.4s ease-in-out infinite' }}>
      {!less && (
        <img src={trailPic(rim, cfg.ink.trail)} alt="" aria-hidden draggable={false} className="pointer-events-none absolute left-1/2 top-[40%] h-[120%] w-[46%]" style={{ transform: `translate(-50%, -100%) rotate(${tilt}deg)`, transformOrigin: '50% 100%', opacity: near ? 0.95 : 0.7 }} />
      )}
      <div className="pointer-events-none absolute inset-[4%] rounded-full" style={{ background: `radial-gradient(circle, ${glow}44, ${glow}18 40%, transparent 66%)` }} />
      {chibi && dome && grade ? (
        <DomeMufo dome={dome} chibi={chibi} tint={cfg.dome!.tint(w)} grade={grade} lane={lane} near={near} alt={`${w.author.name}の${cfg.iconName}`} />
      ) : (
      <div className="relative">
        <img src={cfg.icon(w)} onError={(e) => ((e.target as HTMLImageElement).src = tripFallbackIcon(colour))} alt={`${w.author.name}の${cfg.iconName}`} className="relative w-full" draggable={false} style={{ filter: `drop-shadow(0 -1px 0 ${rim}aa) drop-shadow(0 0 ${near ? 16 : 7}px ${near ? rim : glow}99)` }} />
        {rider && (
          <img src={rider} alt="" className="absolute left-1/2 top-[2%] w-[46%] -translate-x-1/2 rounded-[40%] object-contain" draggable={false} style={{ filter: `drop-shadow(0 0 4px ${rim}aa)` }} />
        )}
      </div>
      )}
      <span className="trip-mark absolute left-1/2 top-full mt-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] tracking-[0.14em] opacity-80 transition-all duration-300" style={{ transform: 'translateX(-50%)', fontFamily: MAGIC_SERIF, color: '#fff6e6', background: `${cfg.ink.deep}d9`, boxShadow: near ? `0 0 0 1px ${cfg.ink.frame}aa, 0 0 12px ${rim}88` : `0 0 0 1px ${cfg.ink.frame}44`, textShadow: '0 1px 2px rgba(0,0,0,.7)' }}>
        {TRIP_LANE_LABEL[lane]}
      </span>
      {paid && <Mark8 size={24} className="absolute right-[6%] top-[4%]" style={{ filter: `drop-shadow(0 0 6px ${glow})` }} />}
    </div>
  );
}

/** where the course's road meets the sky (fraction of the height: the clip fills the height, its frames painted so) */
const COURSE_VANISH = TRIP_VANISH_Y;
/** a clip's road end, on the average (the speed strokes and the light ahead start there) */
const segVanish = (sg: TripCourseSeg | null | undefined) => (sg?.vy ? (sg.vy[0] + sg.vy[1]) / 2 : COURSE_VANISH);

let grainPic: HTMLImageElement | null = null;
const domeBaked = new Map<string, string>();
/**
 * ムーフォー (d), round 2 of the polish (client 2026-12-13: 「カタカタして重い」「筆のタッチで芸術的に」「ガラスから飛び出る」):
 * the 3D UFO is drawn ONCE per member and lane (no 3D draw or GPU read-back per frame) and baked into a still painting —
 *  - an open cockpit: no glass, the chibi sits up out of the seat (nothing pokes through a dome);
 *  - painted over: short oil-paint daubs in the picture's own colours along one stroke direction, the canvas grain, and
 *    the scene's gold rim laid on as two tapered brush strokes, its glow baked behind (no CSS filters on a moving thing);
 * then it only moves by CSS transform (the sway is a keyframe on the compositor).
 */
function DomeMufo({ dome, chibi, tint, grade, lane, near, alt }: { dome: MufoDome; chibi: string; tint: string | null; grade: LoopGrade; lane: TripLane; near: boolean; alt: string }) {
  const key = `${chibi}|${tint}|${lane}|${grade.rim}|${grade.glow}`;
  const [pic, setPic] = useState<string | null>(() => domeBaked.get(key) ?? null);
  useEffect(() => {
    const had = domeBaked.get(key);
    if (had) return void setPic(had);
    if (!grainPic && typeof Image !== 'undefined') {
      grainPic = new Image();
      grainPic.src = '/brush/canvas.webp';
    }
    let live = true;
    let tries = 0;
    const bake = () => {
      if (!live) return;
      // wait (a little) for the chibi's picture, so the seat is never baked empty
      if (!dome.ready(chibi) && tries++ < 40) return void setTimeout(bake, 75);
      // the craft alone (painted over), then the same pose with the chibi — the chibi's own pixels are laid back on
      // untouched, so its face stays clean
      const pose = { yaw: -laneX(lane) * 1.6, pitch: 0.3, bank: laneX(lane) * 0.5, grade, tint, far: 0, t: 1.2, glass: false };
      const body = copyOf(dome.draw({ ...pose, chibi: null }));
      const whole = copyOf(dome.draw({ ...pose, chibi }));
      // encoded off the main thread (toBlob), so a new trio never stalls a frame
      paintMufo(body, whole, grade).toBlob(
        (b) => {
          if (!b) return;
          const url = URL.createObjectURL(b);
          domeBaked.set(key, url);
          if (live) setPic(url);
        },
        'image/webp',
        0.92,
      );
    };
    bake();
    return () => {
      live = false;
    };
  }, [dome, chibi, tint, grade, lane, key]);
  const k = TRIP_LANES.indexOf(lane);
  return (
    <div className="relative" style={{ aspectRatio: `${MUFO_DOME_W} / ${MUFO_DOME_H}`, animation: `trip-sway ${3.1 + k * 0.4}s ease-in-out ${-k * 0.7}s infinite` }}>
      {pic && <img src={pic} alt={alt} role="img" className="block w-full" draggable={false} style={{ opacity: near ? 1 : 0.94 }} data-testid="trip-dome" />}
    </div>
  );
}

const copyOf = (c: HTMLCanvasElement) => {
  const o = document.createElement('canvas');
  o.width = c.width;
  o.height = c.height;
  o.getContext('2d')!.drawImage(c, 0, 0);
  return o;
};
/** the 3D picture → a still painting (see DomeMufo): glow behind, oil daubs, grain, gold rim strokes; the chibi kept clean */
function paintMufo(src: HTMLCanvasElement, whole: HTMLCanvasElement, grade: LoopGrade): HTMLCanvasElement {
  const W = MUFO_DOME_W;
  const H = MUFO_DOME_H;
  const base = document.createElement('canvas');
  base.width = W;
  base.height = H;
  const b = base.getContext('2d', { willReadFrequently: true })!;
  b.drawImage(src, 0, 0);
  const px = b.getImageData(0, 0, W, H).data;
  // the daubs: short strokes in the picture's own colour, all leaning one way (a painter's hand), on the solid parts only
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  b.save();
  b.globalCompositeOperation = 'source-atop';
  b.lineCap = 'round';
  for (let i = 0; i < 1600; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const o = (((y | 0) * W + (x | 0)) << 2);
    if (px[o + 3] < 200) continue;
    const len = 3 + rnd() * 7;
    const a = -0.55 + (rnd() - 0.5) * 0.5;
    const lift = rnd() < 0.5 ? 26 : -20; // lighter and darker strokes, like a loaded brush
    const c = (v: number) => Math.max(0, Math.min(255, v + lift));
    b.strokeStyle = `rgba(${c(px[o])},${c(px[o + 1])},${c(px[o + 2])},0.62)`;
    b.lineWidth = 1.8 + rnd() * 2.6;
    b.beginPath();
    b.moveTo(x - Math.cos(a) * len, y - Math.sin(a) * len);
    b.quadraticCurveTo(x, y + (rnd() - 0.5) * 2, x + Math.cos(a) * len, y + Math.sin(a) * len);
    b.stroke();
  }
  // the world's palette laid over it in one wash: gold light from above, blue-violet in the shade below (masked to the craft)
  const wash = document.createElement('canvas');
  wash.width = W;
  wash.height = H;
  const w = wash.getContext('2d')!;
  const gr = w.createLinearGradient(0, H * 0.2, 0, H * 0.85);
  gr.addColorStop(0, grade.rim);
  gr.addColorStop(0.5, '#c58a5a');
  gr.addColorStop(1, '#3b2f9a');
  w.fillStyle = gr;
  w.fillRect(0, 0, W, H);
  w.globalCompositeOperation = 'destination-in';
  w.drawImage(base, 0, 0);
  b.globalCompositeOperation = 'overlay';
  b.globalAlpha = 0.55;
  b.drawImage(wash, 0, 0);
  b.globalAlpha = 1;
  if (grainPic?.complete && grainPic.naturalWidth) {
    b.globalCompositeOperation = 'source-atop';
    b.globalAlpha = 0.3;
    b.drawImage(grainPic, 0, 0, W, H);
    b.globalAlpha = 1;
  }
  b.restore();
  // the chibi: where the picture with it differs from the craft alone
  const wd = whole.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, W, H);
  const painted = b.getImageData(0, 0, W, H);
  for (let o = 0; o < wd.data.length; o += 4) {
    const d = Math.abs(wd.data[o] - px[o]) + Math.abs(wd.data[o + 1] - px[o + 1]) + Math.abs(wd.data[o + 2] - px[o + 2]) + Math.abs(wd.data[o + 3] - px[o + 3]);
    if (d > 24) {
      painted.data[o] = wd.data[o];
      painted.data[o + 1] = wd.data[o + 1];
      painted.data[o + 2] = wd.data[o + 2];
      painted.data[o + 3] = wd.data[o + 3];
    }
  }
  b.putImageData(painted, 0, 0);
  // the rim: where the solid ends at the top-left of each column (the light side), two tapered gold strokes along it
  const edge: [number, number][] = [];
  for (let x = 8; x < W - 8; x += 6) {
    for (let y = 0; y < H; y++) {
      if (px[((y * W + x) << 2) + 3] > 160) {
        edge.push([x, y]);
        break;
      }
    }
  }
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const g = out.getContext('2d')!;
  // the glow, baked: the picture's shadow in the scene's light
  g.shadowColor = grade.glow;
  g.shadowBlur = 16;
  g.drawImage(base, 0, 0);
  g.shadowColor = 'rgba(8,4,24,.6)';
  g.shadowBlur = 6;
  g.shadowOffsetY = 4;
  g.drawImage(base, 0, 0);
  g.shadowColor = 'transparent';
  g.shadowBlur = 0;
  g.shadowOffsetY = 0;
  g.lineCap = 'round';
  for (const [pass, alpha, wide] of [
    [0, 0.85, 2.6],
    [1, 0.5, 1.2],
  ] as const) {
    g.strokeStyle = grade.rim;
    g.globalAlpha = alpha;
    for (let i = 1; i < edge.length; i++) {
      const [x0, y0] = edge[i - 1];
      const [x1, y1] = edge[i];
      if (Math.abs(y1 - y0) > 14) continue;
      const f = Math.sin((i / edge.length) * Math.PI); // tapered: thin at both ends
      g.lineWidth = wide * f + 0.3;
      g.beginPath();
      g.moveTo(x0, y0 + 1.5 + pass * 3);
      g.lineTo(x1, y1 + 1.5 + pass * 3);
      g.stroke();
    }
  }
  g.globalAlpha = 1;
  return out;
}

/** the ink trail behind one of the trio: a bristle stroke drawn once per colour (an image, no SVG filter or blend per frame) */
const trailBaked = new Map<string, string>();
function trailPic(rim: string, ink: string): string {
  const key = `${rim}|${ink}`;
  const had = trailBaked.get(key);
  if (had) return had;
  const W = 80;
  const H = 220;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.lineCap = 'round';
  // many thin bristles from the craft's base up to a point, each its own wobble and fade (a dry brush flicked upward)
  for (let i = 0; i < 46; i++) {
    const off = (rnd() - 0.5) * 30;
    const grad = g.createLinearGradient(0, H, 0, 0);
    grad.addColorStop(0, i % 3 ? rim : ink);
    grad.addColorStop(0.45, `${ink}88`);
    grad.addColorStop(1, `${ink}00`);
    g.strokeStyle = grad;
    g.globalAlpha = 0.28 + rnd() * 0.4;
    g.lineWidth = 0.8 + rnd() * 2.4;
    g.beginPath();
    g.moveTo(W / 2 + off, H - 4 - rnd() * 10);
    g.bezierCurveTo(W / 2 + off * 0.9 + (rnd() - 0.5) * 8, H * 0.6, W / 2 + off * 0.35 + (rnd() - 0.5) * 6, H * 0.3, W / 2 + off * 0.08, H * (0.02 + rnd() * 0.25));
    g.stroke();
  }
  // a few paint drops flung off the stroke
  for (let i = 0; i < 9; i++) {
    g.globalAlpha = 0.35 + rnd() * 0.4;
    g.fillStyle = i % 2 ? rim : ink;
    g.beginPath();
    g.ellipse(W / 2 + (rnd() - 0.5) * 44, H * (0.25 + rnd() * 0.6), 0.8 + rnd() * 1.8, 1.2 + rnd() * 2.6, rnd() * 3, 0, Math.PI * 2);
    g.fill();
  }
  // a data URL for the first paint (small: 80×220), then the same picture as a blob for the rest
  const url = c.toDataURL('image/png');
  trailBaked.set(key, url);
  return url;
}

/**
 * the hologram (polish round 2): a see-through card — the course stays visible through it (about 60 % cover), a thin
 * luminous frame, scanlines and a slow light passing down it; as it dissolves the lines part and it thins out
 */
function Holo({ glow, fade, children }: { glow: string; fade: number; children: React.ReactNode }) {
  return (
    <div
      className="relative overflow-hidden rounded-[12px] p-2"
      style={{
        background: 'linear-gradient(170deg, rgba(24,52,92,.5), rgba(34,16,70,.44))',
        border: '1px solid rgba(160,240,255,.78)',
        boxShadow: `0 0 14px ${glow}66, 0 0 2px rgba(190,250,255,.9), inset 0 0 22px rgba(120,220,255,.2)`,
      }}
      data-testid="trip-holo"
    >
      <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: `repeating-linear-gradient(0deg, rgba(170,240,255,${(0.1 + fade * 0.25).toFixed(3)}) 0 1px, transparent 1px ${3 + fade * 4}px)` }} aria-hidden />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[40%]" style={{ background: 'linear-gradient(180deg, transparent, rgba(190,250,255,.12), transparent)', animation: 'trip-holo-scan 2.8s linear infinite' }} aria-hidden />
      <span className="pointer-events-none absolute left-2 top-1.5 h-2.5 w-2.5 border-l border-t" style={{ borderColor: 'rgba(200,250,255,.9)' }} aria-hidden />
      <span className="pointer-events-none absolute right-2 bottom-1.5 h-2.5 w-2.5 border-b border-r" style={{ borderColor: 'rgba(200,250,255,.9)' }} aria-hidden />
      <div className="relative">{children}</div>
      {fade > 0 && <div className="pointer-events-none absolute inset-x-3 bottom-1 h-[2px] rounded-full" style={{ background: 'rgba(190,250,255,.8)', transform: `scaleX(${1 - fade})`, transformOrigin: 'left' }} data-testid="trip-fading" aria-hidden />}
    </div>
  );
}

/** the moving preview: a film's first two seconds, silent, round and round; else its picture */
function Preview({ w, full = false, holo = false }: { w: HomeWork; full?: boolean; holo?: boolean }) {
  const film = !!w.url && isFilmWork(w);
  // instant (client 2026-12-13): the work itself, full size — a picture whole (contain), a film playing on
  const pic = full && !film ? (w.url || w.thumbUrl) : w.thumbUrl;
  return (
    <div className={`relative w-full overflow-hidden rounded-[8px] ${holo ? 'bg-black/30' : 'bg-black'} ${full ? 'h-[min(34vh,340px)]' : 'aspect-video'}`} style={holo ? { opacity: 0.88, boxShadow: '0 0 0 1px rgba(160,240,255,.45)' } : undefined} data-testid="trip-preview" data-full={full ? '1' : '0'}>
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
          style={{ width: m.line ? 14 : m.s, height: m.line ? 1.5 : m.s * 0.6, background: m.line ? m.c : `radial-gradient(circle, ${m.c}, ${m.c}00 72%)`, opacity: 0, willChange: 'transform, opacity', transformOrigin: 'left center' }}
        />
      ))}
    </div>
  );
}

/**
 * 今日の収穫 (client 2026-12-13): what fills your slots, a tap to let one go (its slot frees), 〔まとめて観る〕 (all of them
 * back to back); a full hangar: 〔あとで〕 (out of the trip), else 〔もっと旅する〕
 */
function Harvest({ kept, full, slotName, ink, glow, onDrop, onPlayAll, onMore, onLater, empty, iconOf, poster }: { kept: HomeWork[]; full: boolean; slotName: string; ink: TripPlanet['ink']; glow: string; onDrop: (w: HomeWork) => void; onPlayAll: (ws: HomeWork[]) => void; onMore: () => void; onLater?: () => void; empty: boolean; iconOf?: (w: HomeWork) => string; poster?: string }) {
  const title = full ? `${slotName}がいっぱい` : empty && !kept.length ? '今日はここまで' : '今日の収穫';
  const sub = full ? 'まとめて観ると、また旅に出られるよ' : empty && !kept.length ? 'また新しい作品が届いたら、旅に出よう' : 'タップで「いらない」にできるよ';
  return (
    <div className="absolute inset-0 flex flex-col items-center overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+32px)] pt-[calc(env(safe-area-inset-top)+80px)]" style={{ zIndex: 10, background: `radial-gradient(ellipse at 50% 18%, ${glow}40, ${ink.paper}e6 58%), ${poster ? `url(${poster}) center/cover` : ink.paper}` }} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} data-testid="trip-harvest" data-full={full ? '1' : '0'}>
      <div className="text-[clamp(22px,6vw,34px)] tracking-[0.24em]" style={{ fontFamily: MAGIC_SERIF, color: ink.frame, textShadow: `0 0 18px ${glow}` }} data-testid="trip-harvest-title">
        {title}
      </div>
      <div className="mt-1 text-[12px] text-white/70">{sub}</div>
      <div className="mt-5 grid w-full max-w-[520px] grid-cols-2 gap-3 sm:grid-cols-4">
        {kept.map((w, i) => (
          <BrushFrame key={w.id} ink={ink.frame} deep={ink.deep} className="rounded-[10px]" style={{ background: `${ink.paper}cc`, animation: `trip-rise 520ms ${i * 70}ms cubic-bezier(.2,.9,.3,1.1) both` }} testId="trip-harvest-item">
            <button type="button" onClick={() => onDrop(w)} className="block w-full text-left" aria-label={`${w.title || w.author.name}をいらないにする`}>
              <div className="relative aspect-video w-full overflow-hidden rounded-t-[10px] bg-black">
                {w.thumbUrl ? <img src={w.thumbUrl} alt="" className="h-full w-full object-cover" draggable={false} /> : null}
                {iconOf && <img src={iconOf(w)} alt="" className="absolute -bottom-1 right-0.5 h-[46%] w-auto object-contain" draggable={false} style={{ filter: `drop-shadow(0 0 6px ${glow})` }} />}
              </div>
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
