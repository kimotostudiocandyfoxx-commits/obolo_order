'use client';

import { ShowBack, ShowTitle } from './stage/ShowBack';
import { ShowLoading } from './stage/ShowLoading';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SfxVolumeButton } from '@/components/player/controls/SfxVolumeButton';
import { createPortal } from 'react-dom';
import { useShowBati } from '@/lib/bati/showBati';
import { CypherEngine } from '@/lib/player/cypher/engine';
import type { CypherMode } from '@/lib/player/cypher/modes';
import { barSeconds, withBeat } from '@/lib/player/cypher/modes';
import { RACE_BEATS, RIDE_SATURN_BEATS } from '@/lib/player/beatPool';

/** client 2026-12-08: the race runs on the trial ride BGMs (fast four-on-the-floor); the old race pool if none yet */
const RACE_POOL = RIDE_SATURN_BEATS.length ? RIDE_SATURN_BEATS : RACE_BEATS;
import { PRESET_LABEL } from '@/lib/player/cypher/dsp';
import {
  buildCourse,
  camFollow,
  catchOf,
  chooseRow,
  curveAt,
  DRAW,
  isJust,
  makeRow,
  onBeat,
  project,
  rng,
  rowReached,
  SEG_LEN,
  slotXs,
  steer,
  type Row,
} from '@/lib/player/race/track';
import { TiltSteer, screenAngleNow } from '@/lib/player/tilt';
import { backKart, drawCodeKart, drawRecordRoad, drawRoadside, measureBack, RaceCache, shrinkTo, star, tintedKart, visibleRuns, type BackShape } from './raceDraw';
import { playRaceSfx, startEngineHum, type EngineHum } from '@/lib/player/race/sfx';
import { holdMusic } from '@/lib/planetTemplate/sfx';
import { buzz } from '@/lib/player/haptics';
import { getApi } from '@/lib/api';
import { backFilter, ownBack } from '@/lib/talk/ownBack';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import { AnimeCutIn } from './stage/AnimeCutIn';
import { SCENE_FADE_S, sceneIndex, scenesFor } from '@/lib/player/race/scenery';
import { captionFor } from './LyricBurst';
import { inkRing } from './raceDraw';
import { BrushUi, InkButton } from '@/components/brushui';
import { InkLine } from '@/components/planetTemplate/InkGlyphs';
import { BRUSH_FACE } from '@/lib/brushui/tokens';
import { spriteUrl, type SpriteName } from '@/lib/brushui/sprites';
import { useStageScale } from './stage';
import { countAsked, countDone } from '@/lib/player/loadCount';
import { carried, isHandoff, saveOnHandoff } from '@/lib/player/skyJump';
import { adaptiveQuality } from '@/lib/player/adaptiveQuality';
import { storyPlay } from '@/lib/onboarding/storyPlay';
import type { CypherPerson } from './CypherView';

/**
 * Saturn レコードレース (client 2026-12-07: 「レコードのレースコースを走っていく…コロリンに当たったらコロリンが
 * 流れる」; round 2: 「横に3つぐらい並んでて…どのコロリンを鳴らすか選ぶ」). The member rides a kart (their own back
 * view on it) down a course whose surface is a record — fine grooves, a glossy vinyl sheen, label-coloured rims — under
 * Saturn's sky, over gentle hills. The kororins come in ROWS of three across the lanes, each row arriving on a bar
 * line: steer into the one you want to hear and it takes the mic on the next bar (the cypher engine in manual mode,
 * the same rap voices); the other two come back in later rows. Right on a kororin's line = a small boost and a bigger burst (no judgement words since 2026-12-08);
 * a ring gate passed on the beat flashes. A lap ends when everyone was heard, with the order you picked them.
 * Steering: drag left-right, ← →, or tilt (asked once); a gentle assist only settles you on a lane when you let go.
 * An original look (a record course, Saturn-ring gates, a tonearm kart) — not any existing kart game.
 */

const KART = '/planets/saturn/race/kart.webp';
/** quality pass 2026-12-08: the home's own pastel record kart from behind (same design as the home's 左奥), the start gate and the roadside */
export const KART_BACK = '/planets/saturn/race/kart-back.webp';
export const RACE_GATE = '/planets/saturn/race/gate.webp';
/** where the gate picture's round display sits (centre x, centre y, width — fractions of the picture), measured on the painted gate */
const GATE_DISC = [0.5, 0.18, 0.18] as const;
export const RACE_SIDES = ['a', 'b', 'c', 'd'].map((k) => `/planets/saturn/race/side-${k}.webp`);
const FALLBACK_BACK = '/onboarding/mikie-back.webp';
/** cruising speed (world units / s) */
const SPEED = 5200;
/** a row comes into view this many seconds before it arrives */
const LEAD = 3.4;
/** a row reaches the kart this long before its beat line, so the pick lands in time to sing ON that beat */
const ARRIVE_EARLY = 0.3;
/** a row never arrives sooner than this from now (seen coming, never sprung on you) */
const MIN_AHEAD = 1.8;
/**
 * the voices' speed in the race (client 2026-12-07: 「レースでもコロリンの声を速く」, pitch kept): about the cypher's
 * rapper speed, per beat
 */
const RACE_SPEED: Record<CypherMode['id'], number> = { ageage: 1.15, hiphop: 1.15, emo: 1.1, chill: 1.08 };
const raceSpeed = (m: CypherMode) => Math.max(m.speed, RACE_SPEED[m.id] ?? 1.12);

/**
 * the canvas resolution a screen gets (client 2026-12-07, R54 on iPad: still stuttering): a budget of ~2.4 million canvas
 * pixels — an iPad at its full 2× drew 5.6 million a frame in Safari's 2D canvas — so a big screen starts lower (≤ 1.5)
 */
export const raceBudget = (W: number, H: number) =>
  Math.max(1, Math.min(typeof window === 'undefined' ? 2 : Math.min(2, window.devicePixelRatio || 1), Math.sqrt(2.4e6 / Math.max(1, W * H)), Math.min(W, H) > 700 ? 1.5 : 2));

type Phase = 'load' | 'ready' | 'play' | 'end';
/** what a race hands over to its next mount on a sky jump's landing (client 2026-12-08: 着地したら旅の続き) */
type RaceKept = { engine: CypherEngine; hum: EngineHum | null; singers: CypherPerson[]; mode: CypherMode; seed: number; z: number; x: number; heard: number[]; picked: number[] };

/**
 * the race's layout on a screen: the horizon, the kart's width (round 3: right in front of the camera, much bigger), the
 * hologram's height and bottom (in the sky over the road ahead, under the HUD)
 */
function layoutOf(W: number, H: number) {
  const wide = W > H;
  const horizonBase = H * (wide ? 0.42 : 0.4);
  const kw = wide ? Math.min(W * 0.34, H * 0.5) : Math.min(W * 0.72, H * 0.4);
  // (portrait: under the HUD's on-mic line and the coming row's faces, so the hologram is never behind them)
  const top = wide ? 54 : Math.max(180, H * 0.2);
  // the hologram stands clear of the road's far end (a hill's crest can rise above the horizon)
  // (sideways: well above the road's far end, where the gate rings stand)
  const holoBottom = horizonBase - Math.max(14, H * (wide ? 0.14 : 0.045));
  const holoH = Math.max(0, Math.min(holoBottom - top, H * 0.23, 280));
  return { wide, horizonBase, kw, holoH, holoBottom };
}

/** the local preview only: ?raceBack=… tries another back view on the kart (never in production) */
const previewBack = () => (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('raceBack') : null);

const previewFlag = (k: string) => (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get(k) : null);

const voiceOf = (p: CypherPerson) => p.works.find((w) => w.url && !w.url.startsWith('tts:')) ?? null;
const wordsOfRace = (w: { text?: string | null; title?: string | null } | null) => (w?.text || w?.title || '').trim();

/**
 * A picture, handed over only once it is DECODED (client 2026-12-07, R54 on iPad: Safari drew a picture that was loaded
 * but not yet decoded as nothing — and that empty drawing was cached, so the hologram showed only its rings).
 */
export function loadDecoded(src: string): Promise<HTMLImageElement | null> {
  countAsked();
  return new Promise<HTMLImageElement | null>((done) => {
    const i = new Image();
    i.onload = () => {
      const dec = typeof i.decode === 'function' ? i.decode() : Promise.resolve();
      dec.then(() => done(i.naturalWidth ? i : null), () => done(i.naturalWidth ? i : null));
    };
    i.onerror = () => done(null);
    i.src = src.replace(/#.*$/, '');
  }).finally(countDone);
}
function useImage(src: string | null): HTMLImageElement | null {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src) return;
    let alive = true;
    void loadDecoded(src).then((i) => alive && i && setImg(i));
    return () => {
      alive = false;
    };
  }, [src]);
  return img;
}

/** a sparkle: a 4-point star that spins, shrinks and fades (drawn additively) */
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  rot: number;
  hue: string;
}

/** what the HUD shows of the row coming up: who stands in each lane, and the lane the kart is in */
interface Preview {
  who: (number | null)[];
  /** where each stands across the road (road half-widths) */
  xs: number[];
  lane: number;
}

const isDeviceOrientation = () => typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
const hoverMouse = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

export function RaceView({ people, mode: picked, onClose, autoGo, frozen = false, carry }: { people: CypherPerson[]; mode: CypherMode; onClose: () => void; /** client 2026-12-08 (着地したら旅の続き): kept across a sky jump's landing — the race (its beat, singers, who was heard, where you were) carries on */ carry?: { current: Record<string, unknown> }; /** client 2026-12-08 (home polish): got into the record kart on the home — no start screen, a 3・2・1 and off */ autoGo?: boolean; /** client 2026-12-08 (上空ジャンプ): covered by the jump — the track is not drawn */ frozen?: boolean }) {
  const frozenRef = useRef(frozen);
  frozenRef.current = frozen;
  // client 2026-12-07: the race has its own driving beats (psytrance), a different one each run; the picked mode keeps
  // its voices and speed
  // landed from a sky jump: the race carries on (no new 3・2・1) — the same beat engine, singers and progress
  const [kept] = useState<RaceKept | null>(() => {
    const k = carry && isHandoff(carry.current) ? carried<RaceKept | null>(carry.current, 'saturnRace', null) : null;
    if (carry) delete carry.current.saturnRace;
    return k;
  });
  const [mode, setMode] = useState<CypherMode>(() => kept?.mode ?? withBeat(picked, 'race', RACE_POOL));
  const singersNew = useMemo(() => people.filter((p) => voiceOf(p)).slice(0, 12), [people]);
  const singers = kept ? kept.singers : singersNew;
  const [phase, setPhase] = useState<Phase>(kept ? 'play' : 'load');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  /** the race's live progress (written by the loop), saved for the next mount on a sky jump's hand-off */
  const progress = useRef<{ z: number; x: number; heard: number[]; picked: number[] }>({ z: kept?.z ?? 0, x: kept?.x ?? 0, heard: kept?.heard ?? [], picked: kept?.picked ?? [] });
  const [onMic, setOnMic] = useState(-1);
  const [, setHeard] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [back, setBack] = useState<string | null>(null);
  const [seed, setSeed] = useState(() => kept?.seed ?? (Date.now() & 0xffff) | 1);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [callout, setCallout] = useState<{ text: string; k: number } | null>(null);
  const [order, setOrder] = useState<number[]>([]);
  const [tilt, setTilt] = useState(false);
  const [tiltNote, setTiltNote] = useState('');
  const [tiltFlip, setTiltFlip] = useState(() => {
    try {
      return localStorage.getItem('obolo.tiltFlip') === '1';
    } catch {
      return false;
    }
  });
  const tiltRef = useRef(new TiltSteer());
  useEffect(() => {
    if (!tiltNote) return;
    const id = window.setTimeout(() => setTiltNote(''), 4500);
    return () => clearTimeout(id);
  }, [tiltNote]);
  const indicatorRef = useRef<HTMLDivElement | null>(null);
  tiltRef.current.invert = tiltFlip;
  // the cut-in (client 2026-12-07: the hologram was too faint → an anime-style cut-in): who is in it, sliding out or not,
  // and the phrase of theirs being rapped now
  const [cut, setCut] = useState<{ who: number; out: boolean; k: number } | null>(null);
  const [cap, setCap] = useState<{ key: string; text: string }>({ key: '', text: '' });
  const lyricRef = useRef<HTMLDivElement | null>(null);
  // audit (R54, desktop): the start screen and the overlays grow with a big screen
  const stageK = useStageScale();
  // a short sideways screen: the HUD goes to the left column so the far road (where rows appear) stays clear
  const [side, setSide] = useState(false);
  useEffect(() => {
    const f = () => setSide(window.innerWidth > window.innerHeight && window.innerHeight < 700);
    f();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const engine = useRef<CypherEngine | null>(null);
  const course = useMemo(() => buildCourse(seed), [seed]);
  // the scenery (client 2026-12-08: the sky changes every couple of picks): the mode's own sky first, then the others,
  // each decoded ahead (Safari draws an undecoded picture as nothing)
  const scenes = useMemo(() => scenesFor(mode.id), [mode.id]);
  const sky = useImage(scenes[0].src);
  const skyImgs = useRef(new Map<string, HTMLImageElement>());
  useEffect(() => {
    let alive = true;
    for (const sc of scenes) if (!skyImgs.current.has(sc.id)) void loadDecoded(sc.src).then((i) => alive && i && skyImgs.current.set(sc.id, i));
    return () => {
      alive = false;
    };
  }, [scenes]);
  const kart = useImage(KART);
  // the start gate and the roadside landmarks (quality pass 2026-12-08), drawn once at a modest size
  const gateImg = useImage(RACE_GATE);
  const side0 = useImage(RACE_SIDES[0]);
  const side1 = useImage(RACE_SIDES[1]);
  const side2 = useImage(RACE_SIDES[2]);
  const side3 = useImage(RACE_SIDES[3]);
  const roadArt = useRef<{ gate: HTMLCanvasElement | null; sides: (HTMLCanvasElement | null)[] }>({ gate: null, sides: [] });
  useEffect(() => {
    roadArt.current = { gate: shrinkTo(gateImg, 700), sides: [side0, side1, side2, side3].map((i) => shrinkTo(i, 520)).filter((c) => !!c) };
  }, [gateImg, side0, side1, side2, side3]);
  const rider = useImage(back);
  const figures = useRef(new Map<number, HTMLImageElement>());
  const input = useRef({ drag: null as null | { x0: number; v0: number }, value: 0, keys: { l: false, r: false }, tilt: 0, idle: 0 });
  // the home's own kart from behind (quality pass 2026-12-08); until it loads (or if it is missing), the old tinted kart
  const kartBack = useImage(KART_BACK);
  const kartC = useMemo(() => (typeof document === 'undefined' ? null : (backKart(kartBack) ?? tintedKart(kart, mode.colour))), [kart, kartBack, mode.colour]);
  const hum = useRef<EngineHum | null>(null);
  // the offscreen drawings (made ahead on the start screen, so the first frames of the race never hitch)
  const cacheRef = useRef<RaceCache | null>(null);
  if (!cacheRef.current && typeof document !== 'undefined') cacheRef.current = new RaceCache();
  // the hologram pictures of whoever is on the mic (their chibi; the kororin picture if they have none)
  const chibis = useRef(new Map<number, HTMLImageElement>());
  // the screen's size, from a ResizeObserver (reading clientWidth every frame forced a layout each frame)
  const size = useRef({ W: 0, H: 0 });
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const fit = () => {
      const r = cv.getBoundingClientRect();
      size.current = { W: r.width, H: r.height };
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(cv);
    return () => ro.disconnect();
  }, [mounted]);
  // the rider: their back view measured once (head, shoulders, waist), so it sits IN the kart's seat at any proportions
  const [riderC, setRiderC] = useState<{ img: HTMLImageElement; shape: BackShape; filter: string; key: string } | null>(null);
  useEffect(() => {
    if (!rider || !back) return;
    let alive = true;
    const filter = backFilter(back) || '';
    const done = (shape: BackShape) => alive && setRiderC({ img: rider, shape, filter, key: `${back}|${rider.naturalWidth}` });
    const shape = measureBack(rider);
    // the picture could not be read (another host without CORS): read it again with CORS, else typical proportions
    if (shape.shoulder === rider.naturalWidth * 0.5 && shape.head === rider.naturalHeight * 0.03) {
      const probe = new Image();
      probe.crossOrigin = 'anonymous';
      probe.onload = () => done(measureBack(probe));
      probe.onerror = () => done(shape);
      probe.src = rider.src;
    } else done(shape);
    return () => {
      alive = false;
    };
  }, [rider, back]);

  useEffect(() => setMounted(true), []);
  // the race covers the whole screen: everything under it (the home, マイレコード, the cypher's picker) is hidden while
  // it runs, so the browser stops painting and compositing their animations behind the race every frame
  useEffect(() => {
    document.body.dataset.raceCover = '1';
    return () => {
      delete document.body.dataset.raceCover;
    };
  }, []);
  // the member's own back view (never someone else's; a dark silhouette of their look until it is painted)
  useEffect(() => {
    let alive = true;
    getApi()
      .me()
      .then((me) => alive && setBack(previewBack() ?? ownBack(me) ?? FALLBACK_BACK))
      .catch(() => alive && setBack(previewBack() ?? FALLBACK_BACK));
    return () => {
      alive = false;
    };
  }, []);
  // the kororins' pictures (each kept only once decoded — see loadDecoded)
  const [picsReady, setPicsReady] = useState(0);
  useEffect(() => {
    let alive = true;
    const asked = new Set<string>();
    singers.forEach((p, i) => {
      const src = p.figure ?? p.chibi;
      if (src && !figures.current.has(i) && !asked.has(`f${i}`)) {
        asked.add(`f${i}`);
        void loadDecoded(src).then((im) => {
          if (!alive || !im) return;
          figures.current.set(i, im);
          setPicsReady((n) => n + 1);
        });
      }
      const hs = p.chibi ?? p.figure;
      if (hs && !chibis.current.has(i) && !asked.has(`c${i}`)) {
        asked.add(`c${i}`);
        void loadDecoded(hs).then((im) => {
          if (!alive || !im) return;
          chibis.current.set(i, im);
          setPicsReady((n) => n + 1);
        });
      }
    });
    return () => {
      alive = false;
    };
  }, [singers]);

  useEffect(() => (phase === 'play' || phase === 'ready' ? holdMusic(0) : undefined), [phase]);
  useEffect(() => {
    if (onMic >= 0) {
      setCut({ who: onMic, out: false, k: Date.now() });
      return;
    }
    setCut((c) => (c && !c.out ? { ...c, out: true } : c));
    const t = setTimeout(() => setCut((c) => (c?.out ? null : c)), 380);
    return () => clearTimeout(t);
  }, [onMic]);
  const singersRef = useRef(singers);
  singersRef.current = singers;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const seedRef = useRef(seed);
  seedRef.current = seed;
  // the landing reads the race back while the next mount renders (before this one's clean-up): saved by a saver
  useEffect(() => {
    saveOnHandoff(carry?.current, 'saturnRace', () => {
      if (!carry) return;
      if (phaseRef.current === 'play' && engine.current) {
        const kp: RaceKept = { engine: engine.current, hum: hum.current, singers: singersRef.current, mode: modeRef.current, seed: seedRef.current, ...progress.current };
        carry.current.saturnRace = kp;
      } else delete carry.current.saturnRace;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(
    () => () => {
      if (carry && isHandoff(carry.current) && phaseRef.current === 'play' && engine.current) {
        const kp: RaceKept = { engine: engine.current, hum: hum.current, singers: singersRef.current, mode: modeRef.current, seed: seedRef.current, ...progress.current };
        carry.current.saturnRace = kp;
        return;
      }
      engine.current?.stop();
      hum.current?.stop();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // load the beat (the tap that opened the race already unlocked the sound)
  useEffect(() => {
    if (kept) {
      // carried on from before the jump: the same engine keeps playing; the hum too
      engine.current = kept.engine;
      hum.current = kept.hum;
      return;
    }
    const e = new CypherEngine(
      mode,
      singers.map((p) => ({ id: p.id, name: p.name, url: voiceOf(p)?.url ?? null })),
      { manual: true, speed: raceSpeed(mode) },
    );
    engine.current = e;
    void e.prepare().then((ok) => {
      if (engine.current !== e) return;
      if (!ok) return onClose();
      setPhase('ready');
    });
    return () => {
      if (carry && isHandoff(carry.current) && phaseRef.current === 'play') return;
      e.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startHum = () => {
    hum.current?.stop();
    hum.current = startEngineHum();
    playRaceSfx('start');
  };
  const go = () => {
    CypherEngine.unlock();
    engine.current?.start([]);
    setOrder([]);
    setPhase('play');
    startHum();
    buzz('tap');
  };
  // from the kart on the home: count down on the ready screen's place, then go by itself
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!autoGo || phase !== 'ready') return;
    setCount(3);
    const t1 = setTimeout(() => setCount(2), 700);
    const t2 = setTimeout(() => setCount(1), 1400);
    const t3 = setTimeout(() => (setCount(0), go()), 2100);
    return () => (clearTimeout(t1), clearTimeout(t2), clearTimeout(t3));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoGo, phase]);

  // tilt steering (asked once; iOS needs the motion permission from a tap)
  const askTilt = async () => {
    if (tilt) return setTilt(false);
    const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
    try {
      if (DOE?.requestPermission && (await DOE.requestPermission()) !== 'granted') return;
      setTilt(true);
    } catch {
      /* refused: drag and keys still work */
    }
  };
  // make the drawings ahead, a little at a time while the browser is idle (the start screen): every kororin's sprite
  // and name plates, every singer's hologram, the kart with its rider, the sky — so nothing is built mid-race
  useEffect(() => {
    if (phase !== 'ready' && phase !== 'play') return;
    const cache = cacheRef.current;
    if (!cache) return;
    const dprMax = Math.min(2, window.devicePixelRatio || 1);
    const jobs: (() => void)[] = [];
    const { W, H } = size.current.W ? size.current : { W: window.innerWidth, H: window.innerHeight };
    const L = layoutOf(W, H);
    singers.forEach((p, i) => {
      jobs.push(() => void cache.figure(i, figures.current.get(i)));
      jobs.push(() => {
        for (let fs = 10; fs <= 15; fs++) {
          cache.tag(p.name, fs, '#fff', dprMax);
          cache.tag(p.name, fs, mode.colour, dprMax);
        }
        cache.tag(p.name, 13, '#c8fbff', dprMax);
      });
    });
    if (kartC) jobs.push(() => void cache.ride(kartC, riderC, L.kw, dprMax, mode.colour));
    if (sky) jobs.push(() => void cache.sky(sky, W, H, L.horizonBase, Math.floor(raceBudget(W, H) * 4) / 4));
    // the second section's sky too (the third is made when the first change happens)
    jobs.push(() => {
      const nx = skyImgs.current.get(scenes[1]?.id ?? '');
      if (nx) cache.sky(nx, W, H, L.horizonBase, Math.floor(raceBudget(W, H) * 4) / 4);
    });
    let k = 0;
    let id = 0;
    const idle = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const run = () => {
      const t0 = performance.now();
      while (k < jobs.length && performance.now() - t0 < 8) jobs[k++]();
      if (k < jobs.length) id = idle ? idle(run, { timeout: 300 }) : window.setTimeout(run, 30);
    };
    id = idle ? idle(run, { timeout: 300 }) : window.setTimeout(run, 30);
    return () => {
      const cancel = (window as unknown as { cancelIdleCallback?: (n: number) => void }).cancelIdleCallback;
      if (idle && cancel) cancel(id);
      else clearTimeout(id);
    };
  }, [phase, singers, kartC, riderC, sky, mode.colour, picsReady]);

  // tilt steering (client 2026-12-07: 「逆に曲がる」, then 「ずっと左に寄ってしまう」 on an iPad): the shared lib/player/tilt —
  // gravity-based (no lock-up near an upright hold), neutral from the first 0.4 s of real readings and again on a
  // rotation or 「まっすぐにする」, slowly re-centred so a constant offset never steers for ever; no readings within 1 s →
  // back to the finger, said once
  useEffect(() => {
    if (!tilt) {
      input.current.tilt = 0;
      return;
    }
    const st = tiltRef.current;
    st.recalibrate();
    let got = false;
    const on = (ev: DeviceOrientationEvent) => {
      if (ev.beta == null || ev.gamma == null) return;
      got = true;
      input.current.tilt = st.feed(performance.now() / 1000, ev.beta, ev.gamma, screenAngleNow());
      if (indicatorRef.current) indicatorRef.current.style.setProperty('--tilt', String(st.calibrated ? st.value : 0));
    };
    window.addEventListener('deviceorientation', on);
    const none = window.setTimeout(() => {
      if (got) return;
      setTilt(false);
      setTiltNote('この端末では かたむけ操作が使えないみたい。指でなぞって操作してね');
    }, 1000);
    return () => {
      window.removeEventListener('deviceorientation', on);
      clearTimeout(none);
      input.current.tilt = 0;
    };
  }, [tilt]);

  // the game loop (client 2026-12-07: 「カタカタ」 → measured and rebuilt for a steady 60 fps on mid phones:
  // the size comes from a ResizeObserver (no layout read per frame), the sky / sprites / name tags / the kart with its
  // rider are drawn once into offscreen canvases and only blitted, the road is a few long strips + stroked grooves
  // instead of thousands of tiny quads, React state changes only when what it shows changes, the steering and camera
  // ease, the beat pulse follows a smoothed clock, and the resolution steps down if a phone can't keep up)
  useEffect(() => {
    if (phase !== 'play') return;
    const cv = canvas.current;
    if (!cv) return;
    const g = cv.getContext('2d', { alpha: false, desynchronized: true })!;
    let raf = 0;
    let last = -1;
    let z = progress.current.z;
    let x = progress.current.x;
    let inpS = 0;
    let camS = x;
    let camV = 0;
    let shake = 0;
    let boost = 0;
    let rows: Row[] = [];
    // the next row's arrival (beat time, as state().t): one row at a time, arriving when the last voice ends
    let nextAt: number | null = null;
    let waitFor: { who: number; at: number } | null = null;
    const heardSet = new Set<number>(progress.current.heard);
    const picked: number[] = progress.current.picked.slice();
    progress.current.picked = picked;
    // after a landing, the landed place's makers come first: the first of them (in `people`, landed first) not yet heard
    let cursor = 0;
    if (kept) {
      const ids = new Map(singers.map((p, i) => [p.id, i] as const));
      for (const p of people) {
        const i = ids.get(p.id);
        if (i != null && !heardSet.has(i)) {
          cursor = i;
          break;
        }
      }
    }
    // the scenery section shown, the one it is fading from, and when the fade began (performance.now ms)
    let sceneAt = 0;
    let scenePrev = -1;
    let sceneT0 = 0;
    const sparks: Spark[] = [];
    const gateFlash = new Map<number, number>();
    let lastActive = -2;
    let lastPreview = '';
    const e = engine.current!;
    const barS = barSeconds(mode.beat);
    const beatS = barS / 4;
    const rand = rng(seed * 31 + 5);
    let kartX = size.current.W / 2;
    // a smoothed beat clock: the audio clock moves in steps on some phones; the pulse follows this instead
    let tS = -1;
    // the resolution (client 2026-12-07, R54 on iPad: still stuttering): a budget of ~2.4 million canvas pixels — an iPad
    // at its full 2× drew 5.6 million a frame in Safari's 2D canvas — so a big screen starts lower (≤ 1.5); then measured
    // both ways: a second of slow frames steps down, a few seconds of easy frames step back up (at most one change every 3 s)
    const spriteDpr = Math.min(2, window.devicePixelRatio || 1);
    // the shared adaptive quality (client 2026-12-08: 「旅の重くてカタカタする部分」): tiers of canvas resolution stepped by
    // measured frame time, with hysteresis; a fast device keeps the full picture, a slow one settles where it holds ~50 fps
    const q = adaptiveQuality('saturn-race', { maxPx: 2.4e6, maxDpr: Math.min(window.innerWidth, window.innerHeight) > 700 ? 1.5 : 2 });
    const dprOf = (W: number, H: number) => Math.max(0.5, Math.round(q.dpr(W, H) * 8) / 8);
    let dpr = dprOf(size.current.W || window.innerWidth, size.current.H || window.innerHeight);
    let lastPick = -1;
    const cache = cacheRef.current!;
    // the cut-in's words: which phrase is up (React only when it changes; how much is heard goes straight to a CSS var)
    let lastCap = '';
    const dbg = previewFlag('raceDbg') ?? '';

    const burst = (sx: number, sy: number, n: number, big: boolean) => {
      for (let s = 0; s < n; s++) {
        const a = Math.random() * Math.PI * 2;
        const v = (big ? 160 : 110) + Math.random() * (big ? 320 : 200);
        const life = 0.5 + Math.random() * 0.5;
        sparks.push({ x: sx, y: sy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 140, life, max: life, size: (big ? 7 : 5) + Math.random() * 6, rot: Math.random() * 3, hue: s % 3 === 0 ? '#ffffff' : s % 3 === 1 ? '#fff1b0' : mode.colour });
      }
      if (sparks.length > 60) sparks.splice(0, sparks.length - 60);
    };
    /** seconds from beat time `t` to the next bar line at or after time `at` */
    const barLineAfter = (st: { t: number; barPhase: number }, at: number) => {
      const nextLine = st.t + (1 - st.barPhase) * barS;
      return nextLine + Math.max(0, Math.ceil((at - nextLine) / barS - 1e-6)) * barS;
    };
    const beatLineAfter = (st: { t: number; beatPhase: number }, at: number) => {
      const nextLine = st.t + (1 - st.beatPhase) * beatS;
      return nextLine + Math.max(0, Math.ceil((at - nextLine) / beatS - 1e-6)) * beatS;
    };

    if (dbg.includes('time')) (window as unknown as { __slow?: unknown[] }).__slow = [];
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      // the sky jump covers the track: nothing is drawn under it
      if (frozenRef.current) {
        last = now;
        return;
      }
      const T: [string, number][] | null = dbg.includes('time') ? [['start', performance.now()]] : null;
      if (last < 0) last = now;
      // a frame's time can come in a hair before the loop started: never step backwards; a long stall moves at most 50 ms
      const rawDt = Math.max(0, (now - last) / 1000);
      const dt = Math.min(0.05, rawDt);
      last = now;
      const { W, H } = size.current;
      if (W < 2 || H < 2) return;
      // the resolution: the shared adaptive quality steps the canvas's tier by measured frame time
      if (q.tick(now) || cv.width === 0) dpr = dprOf(W, H);
      else if (Math.round(W * dpr) !== cv.width && Math.abs(cv.width - Math.round(W * dprOf(W, H))) > 2) dpr = dprOf(W, H);
      const cw = Math.round(W * dpr);
      const ch = Math.round(H * dpr);
      if (cv.width !== cw || cv.height !== ch) {
        cv.width = cw;
        cv.height = ch;
        cv.dataset.dpr = String(dpr);
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const st = e.state();
      // the smoothed beat clock: steps with the frame, eases toward the audio clock (a big gap snaps)
      if (st.t <= 0) tS = st.t;
      else if (tS < 0 || Math.abs(st.t - tS) > 0.12) tS = st.t;
      else tS += dt + (st.t - tS - dt) * Math.min(1, dt * 8);
      const phaseS = st.t > 0 ? (((st.beatPhase + (tS - st.t) / beatS) % 1) + 1) % 1 : 0;
      const pulse = st.t > 0 ? Math.pow(1 - phaseS, 3) : 0;
      const wide = W > H;

      if (T) T.push(['move', performance.now()]);
      // --- move (the input eases in and out, so a key or a drag never jerks the kart)
      const curve = curveAt(course, z);
      const k = input.current;
      const keyIn = (k.keys.r ? 1 : 0) - (k.keys.l ? 1 : 0);
      const inp = keyIn || k.value || k.tilt;
      inpS += (inp - inpS) * (1 - Math.exp(-dt / 0.07));
      k.idle = Math.abs(inp) > 0.15 || k.drag ? 0 : k.idle + dt;
      x = steer({ x, input: inpS, dt, speed: 1 + boost, curve, idle: k.idle });
      if (!k.drag && !keyIn) k.value *= Math.pow(0.02, dt);
      boost = Math.max(0, boost - dt * 0.9);
      const lastZ = z;
      // the course always runs at SPEED (rows are placed by time at this speed, so they reach the kart on their beat);
      // a boost is only seen and heard — the kart surges forward on screen, more speed lines — never a change of pace
      z += SPEED * dt;
      progress.current.z = z;
      progress.current.x = x;
      hum.current?.set(1 + boost);

      if (T) T.push(['rows', performance.now()]);
      // --- rows: one at a time. The first on a bar line after the lead; then each next row reaches the kart right when
      // the voice just picked ends (the beat after it), so a pick plays at once and nobody talks over anyone
      if (st.t > 0 && nextAt == null && !waitFor && !rows.some((r) => !r.done)) nextAt = barLineAfter(st, st.t + LEAD + 0.4) - ARRIVE_EARLY;
      if (waitFor) {
        const laid = e.lastLaid();
        if (laid && laid.who === waitFor.who && laid.start >= waitFor.at - 0.5) {
          // on the beat line the next voice will start on (the engine enters on the next beat at or after `next`)
          nextAt = beatLineAfter(st, Math.max(laid.next, st.t + MIN_AHEAD)) - ARRIVE_EARLY;
          waitFor = null;
        } else if (e.skipped(waitFor.who) || st.t - waitFor.at > 6) {
          nextAt = barLineAfter(st, st.t + MIN_AHEAD) - ARRIVE_EARLY;
          waitFor = null;
        }
      }
      if (nextAt != null && st.t > 0 && nextAt - st.t <= LEAD) {
        const ahead = Math.max(0.6, nextAt - st.t);
        const who = chooseRow(singers.length, heardSet, cursor, rand);
        cursor = (cursor + who.length) % Math.max(1, singers.length);
        rows.push(makeRow(z + SPEED * ahead, who, slotXs(who.length, rand)));
        nextAt = null;
      }
      for (const row of rows) {
        if (row.done) continue;
        if (row.z - z < SPEED * (LEAD + 0.6)) for (const w of row.lanes) if (w != null) e.warm(w);
        if (!rowReached(row, z)) continue;
        row.done = true;
        // round 3: caught only near a kororin — a sloppy steer between them misses (they come back in a later row)
        const { lane, off } = catchOf(row, x);
        const who = lane >= 0 ? row.lanes[lane] : null;
        if (who == null) {
          nextAt = barLineAfter(st, st.t + MIN_AHEAD) - ARRIVE_EARLY;
          // quality pass 2026-12-08 (no scores): a miss is only a soft sound — no 「おしい！」
          playRaceSfx('gate');
          continue;
        }
        row.picked = lane;
        e.enqueue(who);
        waitFor = { who, at: st.t };
        picked.push(who);
        storyPlay('pick'); // M-R421: the first Saturn's story counts the catches (nobody listens outside it)
        if (!heardSet.has(who)) {
          heardSet.add(who);
          progress.current.heard = [...heardSet];
          setHeard(heardSet.size);
        }
        const just = isJust(off);
        shake = just ? 0.32 : 0.22;
        if (just) boost = Math.max(boost, 0.28);
        playRaceSfx(just ? 'just' : 'pickup');
        buzz(just ? 'cheer' : 'tap');
        lastPick = now;
        // (no 「ジャスト！」 judgement words — the name, and a bigger burst on a dead-centre catch)
        setCallout({ text: singers[who]?.name ?? '', k: now });
        burst(kartX, H * (wide ? 0.66 : 0.72), just ? 22 : 14, just);
      }
      if (rows.length > 4) rows = rows.filter((r) => !r.done || r.z > z - SEG_LEN * 3);
      // the row coming up in the HUD (faces + names; which lane the kart is in) — React only when it changes
      let coming: Row | undefined;
      for (const r of rows) if (!r.done && r.z - z < SPEED * 2.8) { coming = r; break; }
      const comingLane = coming ? catchOf(coming, x).lane : -1;
      const pv = coming ? `${coming.z}|${comingLane}` : '';
      if (pv !== lastPreview) {
        lastPreview = pv;
        setPreview(coming ? { who: coming.lanes, xs: coming.xs, lane: comingLane } : null);
      }
      // ring gates: passed on the beat = a flash, a chime and a little push
      for (let gz = Math.ceil(lastZ / SEG_LEN); gz * SEG_LEN <= z; gz++) {
        const seg = course[gz % course.length];
        if (!seg.gate) continue;
        const hit = onBeat(phaseS);
        gateFlash.set(gz % course.length, hit ? 1 : 0.35);
        playRaceSfx(hit ? 'gateBeat' : 'gate');
        if (hit) {
          boost = Math.max(boost, 0.18);
          buzz('land');
        }
      }
      for (const [key, v] of gateFlash) {
        const nv = v - dt * 1.4;
        if (nv <= 0) gateFlash.delete(key);
        else gateFlash.set(key, nv);
      }
      if (heardSet.size >= singers.length && st.active < 0 && st.next < 0 && !waitFor) {
        hum.current?.stop();
        hum.current = null;
        setOrder(picked.slice());
        setPhase('end');
        cancelAnimationFrame(raf);
        return;
      }
      if (st.active !== lastActive) {
        lastActive = st.active;
        setOnMic(st.active);
      }

      if (st.active >= 0) {
        const key = `${st.active}|${st.phraseIdx}`;
        if (key !== lastCap) {
          lastCap = key;
          const who = singers[st.active];
          setCap({ key, text: captionFor(e, st, who ? wordsOfRace(voiceOf(who)) : '').text });
        }
        lyricRef.current?.style.setProperty('--said', Math.max(0, Math.min(1, st.said)).toFixed(3));
      }
      if (T) T.push(['cam', performance.now()]);
      // --- the camera: follows the kart sideways on a critically damped spring (no snapping)
      const follow = camFollow(W, H);
      const camT = x * follow;
      const om = 14;
      camV += (-om * om * (camS - camT) - 2 * om * camV) * dt;
      camS += camV * dt;

      if (T) T.push(['draw', performance.now()]);
      // --- draw
      const { horizonBase, kw } = layoutOf(W, H);
      const horizon = horizonBase + boost * H * 0.035;
      // (no full-screen clear: the sky covers down past the horizon, the ground the rest — one less screenful to paint)
      if (!sky) {
        g.fillStyle = '#1a0f33';
        g.fillRect(0, 0, W, H);
      }
      // the sky: one seamless panorama (the picture and its mirror side by side), blitted at whole device pixels;
      // client 2026-12-08: a new section of scenery every couple of picks, crossfading from the last one
      // (the local preview's ?raceDbg=scene2 starts two sections in, to look at them without driving a lap)
      const si = sceneIndex(picked.length + Number(/scene(\d)/.exec(dbg)?.[1] ?? 0) * 2, scenes.length);
      if (si !== sceneAt) {
        scenePrev = sceneAt;
        sceneAt = si;
        sceneT0 = now;
        // make the next section's sky now, while the browser is idle, so the next change never hitches
        const nx = skyImgs.current.get(scenes[(si + 1) % scenes.length].id);
        const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
        if (nx) (ric ?? ((f: () => void) => window.setTimeout(f, 200)))(() => cache.sky(nx, W, H, horizonBase, dpr), { timeout: 2000 });
      }
      const fade = scenePrev < 0 ? 1 : Math.min(1, (now - sceneT0) / 1000 / SCENE_FADE_S);
      if (fade >= 1) scenePrev = -1;
      const drawSky = (img: HTMLImageElement, alpha: number) => {
        const pano = cache.sky(img, W, H, horizonBase, dpr);
        const sd = Math.min(dpr, 1.25);
        const per = pano.width / sd;
        const off = ((((z / SEG_LEN) * curve * -0.6 + camS * -60) % per) + per) % per;
        g.setTransform(dpr / sd, 0, 0, dpr / sd, 0, 0);
        g.globalAlpha = alpha;
        const y0 = Math.round(boost * H * 0.035 * sd * 0.5);
        for (let sx = -off; sx < W; sx += per) g.drawImage(pano, Math.round(sx * sd), y0);
        g.globalAlpha = 1;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      if (sky && !dbg.includes('nosky')) {
        const cur = skyImgs.current.get(scenes[sceneAt].id) ?? sky;
        const prev = scenePrev >= 0 ? skyImgs.current.get(scenes[scenePrev].id) : null;
        if (prev && fade < 1) {
          drawSky(prev, 1);
          drawSky(cur, fade * fade * (3 - 2 * fade));
        } else drawSky(cur, 1);
      }
      const rim = scenes[fade < 0.5 && scenePrev >= 0 ? scenePrev : sceneAt].rim;
      g.fillStyle = cache.ground(g, horizonBase, H);
      g.fillRect(0, horizon, W, H - horizon);

      const segs = project(course, z, camS, W, H, horizon);
      const { runs, hidden } = visibleRuns(segs, H);
      if (!dbg.includes('noroad')) drawRecordRoad(g, runs, z, now, pulse, rim, gateFlash);
      if (!dbg.includes('noside')) drawRoadside(g, runs, hidden, roadArt.current.sides, roadArt.current.gate, W, H);

      if (T) T.push(['koro', performance.now()]);
      // kororins in their rows (far → near), with a glowing marker far away and their names early
      for (let ri = rows.length - 1; ri >= 0; ri--) {
        const row = rows[ri];
        if (row.done || row.z <= z - SEG_LEN || row.z - z >= DRAW * SEG_LEN) continue;
        const n = Math.floor((row.z - z) / SEG_LEN);
        const s = segs[Math.max(0, Math.min(segs.length - 1, n))];
        if (!s || hidden.has(s.n)) continue;
        const myLane = catchOf(row, x).lane;
        const near = row.z - z < SPEED * 1.6;
        // appear softly (a row that had to come in closer than the horizon fades in instead of popping)
        const fadeIn = Math.min(1, (DRAW - n) / 12);
        g.globalAlpha = fadeIn;
        for (let li = 0; li < row.lanes.length; li++) {
          const who = row.lanes[li];
          if (who == null) continue;
          // round 3: the road is half as wide again, so a kororin is a smaller share of it (gaps between them)
          const size = Math.max(22, Math.min(s.w * 0.27, layoutOf(W, H).kw * 0.6));
          const bob = Math.sin((now / 1000) * 6 + who) * size * 0.05 + (st.beat % 2 === li % 2 ? pulse * size * 0.12 : 0);
          // client 2026-12-08: a kororin stays in its lane all the way and passes by (an outer one leaves the screen at
          // the side) — the old clamp to the screen edge slid the other kororins in toward the kart just before a pick
          const px = s.x + s.w * row.xs[li];
          const py = s.y - size - bob;
          const chosen = near && li === myLane;
          // client 2026-12-14 (光る輪はやめて筆に): a painted shadow pool under each, the lane's colour only when chosen
          g.fillStyle = 'rgba(30,12,44,.42)';
          g.beginPath();
          g.ellipse(px, s.y, size * 0.5, size * 0.11, 0, 0, Math.PI * 2);
          g.fill();
          if (chosen) inkRing(g, px, s.y, size * 0.56, size * 0.14, cache.tint(mode.colour, 0.8), Math.max(2, size * 0.05), who);
          if (size < 60) {
            // far away: a light beam and a diamond marker so the row is seen early
            g.fillStyle = cache.tint(mode.colour, 0.16);
            g.fillRect(px - size * 0.11, py - size * 2.2, size * 0.22, size * 3.2);
            g.fillStyle = cache.tint(mode.colour, 0.3);
            g.fillRect(px - size * 0.04, py - size * 1.6, size * 0.08, size * 2.6);
            const d = Math.max(5, size * 0.18) * (1 + pulse * 0.25);
            g.fillStyle = '#fff8ee';
            g.beginPath();
            g.moveTo(px, py - size * 0.55 - d * 2);
            g.lineTo(px + d, py - size * 0.55 - d);
            g.lineTo(px, py - size * 0.55);
            g.lineTo(px - d, py - size * 0.55 - d);
            g.closePath();
            g.fill();
          }
          if (chosen) {
            // a brushed circle round the chosen one (three loose strokes, never a neon ring)
            inkRing(g, px, py + size / 2, size * 0.64, size * 0.64, 'rgba(30,12,44,.55)', Math.max(4, size * 0.11), who + 7);
            inkRing(g, px, py + size / 2, size * 0.62, size * 0.62, cache.tint(mode.colour, 0.95), Math.max(2.5, size * 0.06), who);
          }
          const sprite = cache.figure(who, figures.current.get(who));
          if (sprite) g.drawImage(sprite, px - size / 2, py, size, size);
          else {
            g.fillStyle = '#ffd7ef';
            g.beginPath();
            g.arc(px, py + size / 2, size / 2, 0, Math.PI * 2);
            g.fill();
          }
          if (size > 26) {
            const fs = Math.round(Math.max(10, Math.min(15, size * 0.2)));
            const tag = cache.tag(singers[who]?.name ?? '', fs, chosen ? mode.colour : '#fff', spriteDpr);
            g.drawImage(tag, px - tag.width / spriteDpr / 2, py - fs * 1.75, tag.width / spriteDpr, tag.height / spriteDpr);
          }
        }
        g.globalAlpha = 1;
      }
      // speed lines (more with a boost) — one path, one stroke
      g.strokeStyle = `rgba(255,255,255,${(0.18 + boost * 0.6).toFixed(3)})`;
      g.lineWidth = 2;
      g.beginPath();
      const lines = 6 + Math.round(boost * 14);
      for (let s = 0; s < lines; s++) {
        const side = s % 2 ? 1 : -1;
        const t = ((now / (380 - boost * 160) + s * 0.37) % 1) ** 2;
        const sx = W / 2 + side * (W * 0.12 + t * W * 0.5);
        const sy = horizon + t * (H - horizon);
        g.moveTo(sx, sy);
        g.lineTo(sx + side * t * 40, sy + t * 60);
      }
      g.stroke();
      if (T) T.push(['kart', performance.now()]);
      // the kart with its rider SITTING in it (one sprite: kart → rider → the cockpit's front over their hips), bobbing
      // on the beat and leaning with the steering together; sideways it moves on screen (the camera follows less)
      const shakeX = shake > 0 ? Math.sin(now / 18) * shake * 10 : 0;
      shake = Math.max(0, shake - dt);
      // the road's half-width where the kart's wheels touch it, so the kart sits on its lane at every screen shape
      const contact = H - Math.max(8, H * 0.02) - kw * 0.32;
      let roadW = W * 0.4;
      for (const sg of segs) if (sg.y <= contact) { roadW = sg.w; break; }
      const kx = W / 2 + shakeX + (x - camS) * roadW + inpS * 6;
      kartX = kx;
      const ky = H - kw * 0.9 - pulse * 4 - boost * kw * 0.3;
      const lean = -inpS * 0.08 - curve * 0.01;
      g.fillStyle = 'rgba(0,0,0,.45)';
      g.beginPath();
      g.ellipse(kx, ky + kw * 0.98, kw * 0.42, kw * 0.07, 0, 0, Math.PI * 2);
      g.fill();
      const ride = kartC ? cache.ride(kartC, riderC, kw, spriteDpr, mode.colour) : null;
      g.save();
      g.translate(kx, ky + kw);
      g.rotate(lean);
      if (ride) g.drawImage(ride.canvas, -kw / 2 - ride.pad, -kw - ride.top - ride.pad, kw + ride.pad * 2, kw + ride.top + ride.pad * 2);
      else {
        g.translate(0, -kw * 0.5);
        drawCodeKart(g, kw, mode.colour);
      }
      g.restore();
      if (T) T.push(['spark', performance.now()]);
      // sparkles: spinning 4-point ink stars (client 2026-12-14: painted, not added light)
      if (sparks.length) {
        for (let s = sparks.length - 1; s >= 0; s--) {
          const p = sparks[s];
          p.life -= dt;
          if (p.life <= 0) {
            sparks.splice(s, 1);
            continue;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 380 * dt;
          p.vx *= Math.pow(0.4, dt);
          p.rot += dt * 6;
          const f = p.life / p.max;
          g.globalAlpha = Math.min(1, f * 1.6);
          star(g, p.x, p.y, p.size * (0.4 + f * 0.6), p.rot, p.hue);
        }
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1;
      }
      void lastPick;
      if (T) {
        T.push(['end', performance.now()]);
        const tot = T[T.length - 1][1] - T[0][1];
        if (tot > 12) (window as unknown as { __slow?: unknown[] }).__slow?.push({ tot: +tot.toFixed(1), parts: T.slice(1).map((m, i) => `${T[i][0]}=${(m[1] - T[i][1]).toFixed(1)}`).join(' ') });
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      q.dispose();
    };
  }, [phase, course, singers, sky, kartC, riderC, mode, seed, scenes]);

  // keys: ← → steer, Esc leaves, Space / Enter starts
  useEffect(() => {
    const k = input.current.keys;
    const down = (ev: KeyboardEvent) => {
      if (ev.key === 'ArrowLeft') k.l = true;
      else if (ev.key === 'ArrowRight') k.r = true;
      else if (ev.key === 'Escape') leave();
      else if ((ev.key === ' ' || ev.key === 'Enter') && phase === 'ready') go();
      else return;
      ev.preventDefault();
    };
    const up = (ev: KeyboardEvent) => {
      if (ev.key === 'ArrowLeft') k.l = false;
      if (ev.key === 'ArrowRight') k.r = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  });

  // the callout (the name of whoever was picked) fades by itself
  useEffect(() => {
    if (!callout) return;
    const t = setTimeout(() => setCallout(null), 900);
    return () => clearTimeout(t);
  }, [callout]);

  const leave = () => {
    engine.current?.stop();
    engine.current = null;
    hum.current?.stop();
    hum.current = null;
    onClose();
  };
  const again = () => {
    engine.current?.stop();
    const nm = withBeat(picked, 'race', RACE_POOL);
    setMode(nm);
    const e = new CypherEngine(nm, singers.map((p) => ({ id: p.id, name: p.name, url: voiceOf(p)?.url ?? null })), { manual: true, speed: raceSpeed(mode) });
    engine.current = e;
    setHeard(0);
    setOnMic(-1);
    setPreview(null);
    setOrder([]);
    setSeed((s) => (s * 7 + 13) & 0xffff || 1);
    CypherEngine.unlock();
    setPhase('load');
    void e.prepare().then((ok) => {
      if (engine.current !== e || !ok) return;
      e.start([]);
      setPhase('play');
      startHum();
    });
  };

  // drag / swipe to steer (relative to where the finger went down)
  const onDown = (ev: React.PointerEvent) => {
    input.current.drag = { x0: ev.clientX, v0: input.current.value };
    (ev.target as Element).setPointerCapture?.(ev.pointerId);
  };
  const onMove = (ev: React.PointerEvent) => {
    const d = input.current.drag;
    if (!d) return;
    const w = Math.max(240, window.innerWidth * 0.35);
    input.current.value = Math.max(-1, Math.min(1, d.v0 + (ev.clientX - d.x0) / w));
  };
  const onUp = () => {
    input.current.drag = null;
  };

  // client 2026-12-08: Bati over the race (the look, the sound; the race keeps its own beat)
  useShowBati(mounted ? { group: 'saturn-race', planet: 'saturn', mode: 'race', label: 'レコードレース', kind: 'play', close: leave, batiLift: 150 } : null);

  if (!mounted) return null;
  const mic = onMic >= 0 ? singers[onMic] : null;
  const ov = Math.min(1.6, stageK);
  return createPortal(
    <div className="fixed inset-0 z-[1002] overflow-hidden bg-[#0b0612] text-white select-none" style={{ fontFamily: MAGIC_ROUND, touchAction: 'none' }} data-testid="race" data-phase={phase}>
      <BrushUi planet="saturn" className="absolute inset-0">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
      {/* top bar */}
      <div className="absolute left-0 right-0 flex items-center justify-between px-3" style={{ top: 'calc(env(safe-area-inset-top) + 10px)', zIndex: 5 }}>
        <ShowBack onClick={leave} testId="race-back" />
        <ShowTitle>
          レコードレース ・ {mode.label}
        </ShowTitle>
        <div className="flex items-center gap-2">
          <SfxVolumeButton />
        </div>
      </div>

      {/* who is on the mic, and the row coming up (who stands in which lane) */}
      {phase === 'play' && (
        <div
          className={`pointer-events-none absolute flex flex-col gap-2 px-3 ${side ? 'items-start text-left' : 'left-0 right-0 items-center text-center'}`}
          style={side ? { top: 'calc(env(safe-area-inset-top) + 62px)', left: 'calc(env(safe-area-inset-left) + 0px)', zIndex: 4, maxWidth: '38vw', zoom: ov } : { top: 'calc(env(safe-area-inset-top) + 62px)', zIndex: 4, zoom: ov }}
        >
          <div data-testid="race-mic">
            {mic && !cut ? (
              <InkLine style={{ whiteSpace: 'nowrap', maxWidth: side ? '36vw' : undefined, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                マイク ・ {mic.name}
                {engine.current && <span className="ml-2 opacity-80" style={{ fontSize: '0.85em' }}>〔{PRESET_LABEL[engine.current.voices[onMic]]}〕</span>}
              </InkLine>
            ) : mic ? null : (
              <InkLine style={{ fontSize: 'calc(13px * var(--bu, 1))', whiteSpace: 'nowrap' }}>聴きたいコロリンのレーンへ</InkLine>
            )}
          </div>
          {/* client 2026-12-08 (R59 on iPad): the row coming up — just each kororin's icon and name, no 「ひだり寄り」 words
              (the icons already stand where their lanes are), in a smaller panel */}
          {preview && (
            <div className={`relative flex gap-1 px-2 py-1.5 ${side ? 'flex-col' : 'items-stretch'}`} data-testid="race-preview">
              <i aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'rgba(28,12,40,.8)', ...blot('slab-5') }} />
              {preview.who.map((who, li) => {
                const p = who == null ? null : singers[who];
                const on = li === preview.lane;
                return (
                  <div key={li} className={side ? 'relative flex w-[104px] flex-row items-center gap-1 px-1 py-0.5 text-left' : 'relative flex w-[clamp(58px,15vw,84px)] flex-col items-center px-0.5 py-0.5'}>
                    {on && <i aria-hidden className="pointer-events-none absolute inset-[-6%]" style={{ background: mode.colour, opacity: 0.7, ...blot('bloom-1') }} />}
                    {p && (p.figure ?? p.chibi) ? <img src={(p.figure ?? p.chibi)!} alt="" className="relative h-7 w-7 object-contain" /> : <div className="relative h-7 w-7" style={{ background: '#ffd7ef', ...blot('bloom-0') }} />}
                    <div className={`relative leading-tight ${side ? 'min-w-0 flex-1' : 'w-full text-center'}`} style={{ fontSize: `min(calc(10px * var(--bu, 1)), calc(${side ? '76px' : 'clamp(58px,15vw,84px)'} * 1.7 / ${Math.max(5, Array.from(p?.name ?? '').length)}))`, color: on ? '#2a1430' : '#fff8ee', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p?.name ?? ''}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      {/* tilt mode (client 2026-12-07: 「ずっと左に寄る」): a small live indicator; tap 「まっすぐにする」 to set the hold as
          straight again, and 「左右反対」 if this device reads tilt the other way round (kept for next time) */}
      {tilt && phase === 'play' && (
        <div className="absolute left-1/2 flex -translate-x-1/2 items-center gap-2" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 10px)', zIndex: 5, zoom: ov }} data-testid="race-tilt-ui">
          <button type="button" onClick={() => tiltRef.current.recalibrate()} className="bu-press relative flex min-h-[44px] items-center gap-2 px-4 text-xs" style={{ fontFamily: BRUSH_FACE }} data-testid="race-tilt-center">
            <i aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'rgba(28,12,40,.82)', ...blot('slab-4') }} />
            <div ref={indicatorRef} className="relative h-2 w-20 rounded-full bg-white/20" style={{ ['--tilt' as string]: 0 } as React.CSSProperties}>
              <div className="absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2" style={{ left: 'calc(50% + var(--tilt) * 40px - 7px)', background: mode.colour, ...blot('bloom-2') }} />
              <div className="absolute left-1/2 top-[-3px] h-[14px] w-px bg-white/50" />
            </div>
            <span className="relative">まっすぐにする</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const v = !tiltFlip;
              setTiltFlip(v);
              try {
                localStorage.setItem('obolo.tiltFlip', v ? '1' : '0');
              } catch {
                /* private mode: this visit only */
              }
            }}
            className="bu-press relative min-h-[44px] px-4 text-xs"
            style={{ fontFamily: BRUSH_FACE }}
            data-testid="race-tilt-flip"
          >
            <i aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'rgba(28,12,40,.82)', ...blot('slab-2') }} />
            <span className="relative">左右反対{tiltFlip ? '：オン' : ''}</span>
          </button>
        </div>
      )}
      {tiltNote && (
        <div className="bu-ink-in absolute left-1/2 -translate-x-1/2 px-5 py-3 text-center text-sm text-white" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 64px)', zIndex: 7, maxWidth: '86vw' }} onClick={() => setTiltNote('')} data-testid="race-tilt-note">
          <i aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'rgba(28,12,40,.88)', ...blot('slab-3') }} />
          <span className="relative">{tiltNote}</span>
        </div>
      )}
      {cut && phase === 'play' && (() => {
        const p = singers[cut.who];
        if (!p) return null;
        const face = p.chibi ?? p.figure ?? null;
        const col = mode.colour;
        return (
          <AnimeCutIn
            key={cut.k}
            out={cut.out}
            name={p.name}
            face={face}
            colour={col}
            words={cap.text}
            wordsKey={cap.key}
            wordsRef={lyricRef}
            zoom={ov}
            testId="race-cutin"
            rap
            style={{ top: side ? 'calc(env(safe-area-inset-top) + 58px)' : 'calc(env(safe-area-inset-top) + 184px)', left: side ? 'min(30%, 300px)' : 0, height: side ? 'max(104px, 25vh)' : undefined, zIndex: 3 }}
          />
        );
      })()}
      {callout && (
        <div key={callout.k} className="pointer-events-none absolute left-0 right-0 text-center" style={{ top: '58%', zIndex: 4, fontFamily: BRUSH_FACE, fontSize: 'clamp(22px,7vw,40px)', color: '#fff8ee', WebkitTextStroke: '.12em rgba(30,12,44,.9)', paintOrder: 'stroke fill', textShadow: '0 3px 0 rgba(30,12,44,.6)', animation: 'raceCallout .9s ease-out forwards' }} data-testid="race-callout">
          {callout.text}
        </div>
      )}
      <style>{`body[data-race-cover] > *:not([data-testid=race]):not([data-show-over]){visibility:hidden!important}@keyframes raceCallout{0%{opacity:0;transform:scale(.6)}18%{opacity:1;transform:scale(1.08)}70%{opacity:1;transform:scale(1)}100%{opacity:0;transform:translateY(-18px) scale(1)}}`}</style>

      {phase === 'load' && (
        <ShowLoading text="コースを準備中…" testId="race-load" z={6} />
      )}
      {/* quality pass 2026-12-08: the start is a pastel start gate under Saturn's sky (it was a black screen) — the
          3・2・1 shows in the gate's round display; the gate itself is passed under on the road a moment later */}
      {(phase === 'load' || phase === 'ready') && (
        <div className="pointer-events-none absolute inset-0" style={{ zIndex: 1 }} data-testid="race-start-scene">
          <img src={scenes[0].src} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 h-[46%]" style={{ background: 'linear-gradient(180deg, rgba(230,195,240,0) 0%, rgba(214,174,236,.85) 35%, #8f6cc0 100%)' }} />
          <div className="absolute left-1/2 -translate-x-1/2" style={{ bottom: '13%', width: 'min(94vw, 78vh, 820px)' }}>
            <img src={RACE_GATE} alt="" className="block w-full" />
            {phase === 'ready' && autoGo && (
              <div className="absolute flex items-center justify-center" style={{ left: `${GATE_DISC[0] * 100}%`, top: `${GATE_DISC[1] * 100}%`, width: `${GATE_DISC[2] * 100}%`, aspectRatio: '1', transform: 'translate(-50%,-50%)' }} data-testid="race-count">
                {/* (the pop animation's own transform sits on this inner box — on the outer one it undid the centring) */}
                <div key={count} style={{ fontFamily: BRUSH_FACE, fontSize: 'min(13vw, 11vh, 96px)', lineHeight: 1, color: '#4a2a72', WebkitTextStroke: '.03em #4a2a72', textShadow: '0 2px 0 #fff8ee', animation: 'raceCallout .7s ease-out both' }}>
                  {count || ''}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {phase === 'ready' && autoGo && (
        <div className="pointer-events-none absolute inset-x-0 flex justify-center" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 16px)', zIndex: 6, zoom: ov }}>
          <InkLine>左右にスワイプでハンドル</InkLine>
        </div>
      )}
      {phase === 'ready' && !autoGo && (
        <div className="absolute inset-x-0 flex flex-col items-center gap-3 px-6 text-center" style={{ top: 'calc(env(safe-area-inset-top) + 70px)', zIndex: 6, zoom: ov }}>
          <InkLine big>レコードレース</InkLine>
          <InkLine style={{ fontSize: 'calc(13px * var(--bu, 1))' }}>
            聴きたいコロリンにぶつかると歌うよ
            <br />
            左右にスワイプでハンドル
          </InkLine>
        </div>
      )}
      {phase === 'ready' && !autoGo && (
        <div className="absolute inset-x-0 flex flex-col items-center gap-2 px-6" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 18px)', zIndex: 6, zoom: ov }}>
          <div className="w-full max-w-[300px]">
            <InkButton block size="lg" breathe onClick={go} data-testid="race-go">
              スタート
            </InkButton>
          </div>
          {isDeviceOrientation() && !hoverMouse() && (
            <InkButton variant="secondary" size="sm" onClick={() => void askTilt()} data-testid="race-tilt">
              {tilt ? 'かたむけ操作：オン' : 'かたむけて操作する'}
            </InkButton>
          )}
        </div>
      )}
      {phase === 'end' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6" style={{ zIndex: 6, zoom: ov, background: 'rgba(12,6,22,.55)' }} data-testid="race-end">
          <InkLine big>ゴール！</InkLine>
          <div style={{ fontSize: 'calc(13px * var(--bu, 1))', textShadow: '0 1px 3px rgba(10,4,20,.9)' }}>マイクを渡した順番</div>
          <div className="flex max-w-[560px] flex-wrap justify-center gap-2" data-testid="race-recap">
            {order.map((who, i) => {
              const p = singers[who];
              return (
                <div key={i} className="relative flex w-[64px] flex-col items-center gap-0.5 p-1">
                  <i aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'rgba(28,12,40,.8)', ...blot('slab-0-v') }} />
                  <div className="relative" style={{ fontFamily: BRUSH_FACE, fontSize: 'calc(13px * var(--bu, 1))', color: mode.colour }}>
                    {i + 1}
                  </div>
                  {p && (p.figure ?? p.chibi) ? <img src={(p.figure ?? p.chibi)!} alt="" className="relative h-9 w-9 object-contain" /> : <div className="relative h-9 w-9" style={{ background: '#ffd7ef', ...blot('bloom-0') }} />}
                  <div className="relative w-full text-center leading-tight" style={{ fontSize: 'calc(10px * var(--bu, 1))', overflowWrap: 'anywhere', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{p?.name}</div>
                </div>
              );
            })}
          </div>
          <div className="mt-1 flex w-full max-w-[320px] flex-col gap-2">
            <InkButton block breathe onClick={again} data-testid="race-again">
              ちがうコースでもう1周
            </InkButton>
            <InkButton block variant="quiet" sound="cancel" onClick={leave}>
              もどる
            </InkButton>
          </div>
        </div>
      )}
      </BrushUi>
    </div>,
    document.body,
  );
}



/** a brush shape of the kit (public/brushui) as a CSS mask, tinted by the element's own background */
function blot(name: SpriteName): React.CSSProperties {
  const u = `url(${spriteUrl(name)})`;
  return { WebkitMaskImage: u, maskImage: u, WebkitMaskSize: '100% 100%', maskSize: '100% 100%', WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat' };
}
