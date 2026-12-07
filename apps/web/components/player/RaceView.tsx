'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { SfxVolumeButton } from '@/components/player/controls/SfxVolumeButton';
import { createPortal } from 'react-dom';
import { CypherEngine } from '@/lib/player/cypher/engine';
import type { CypherMode } from '@/lib/player/cypher/modes';
import { barSeconds } from '@/lib/player/cypher/modes';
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
import { drawCodeKart, drawRecordRoad, measureBack, RaceCache, star, tintedKart, visibleRuns, type BackShape } from './raceDraw';
import { playRaceSfx, startEngineHum, type EngineHum } from '@/lib/player/race/sfx';
import { holdMusic } from '@/lib/planetTemplate/sfx';
import { buzz } from '@/lib/player/haptics';
import { getApi } from '@/lib/api';
import { backFilter, ownBack } from '@/lib/talk/ownBack';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import { captionFor, LyricBurst } from './LyricBurst';
import { useStageScale } from './stage';
import type { CypherPerson } from './CypherView';

/**
 * Saturn レコードレース (client 2026-12-07: 「レコードのレースコースを走っていく…コロリンに当たったらコロリンが
 * 流れる」; round 2: 「横に3つぐらい並んでて…どのコロリンを鳴らすか選ぶ」). The member rides a kart (their own back
 * view on it) down a course whose surface is a record — fine grooves, a glossy vinyl sheen, label-coloured rims — under
 * Saturn's sky, over gentle hills. The kororins come in ROWS of three across the lanes, each row arriving on a bar
 * line: steer into the one you want to hear and it takes the mic on the next bar (the cypher engine in manual mode,
 * the same rap voices); the other two come back in later rows. Right on a kororin's line = 「ジャスト」, a small boost;
 * a ring gate passed on the beat flashes. A lap ends when everyone was heard, with the order you picked them.
 * Steering: drag left-right, ← →, or tilt (asked once); a gentle assist only settles you on a lane when you let go.
 * An original look (a record course, Saturn-ring gates, a tonearm kart) — not any existing kart game.
 */

/** the night sky for rap / hip-hop / emo, the pastel dusk for アゲアゲ / チル */
const skyOf = (m: CypherMode) => (m.id === 'ageage' || m.id === 'chill' ? '/planets/saturn/race/sky-a.webp' : '/planets/saturn/race/sky-b.webp');
const KART = '/planets/saturn/race/kart.webp';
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
  return new Promise((done) => {
    const i = new Image();
    i.onload = () => {
      const dec = typeof i.decode === 'function' ? i.decode() : Promise.resolve();
      dec.then(() => done(i.naturalWidth ? i : null), () => done(i.naturalWidth ? i : null));
    };
    i.onerror = () => done(null);
    i.src = src.replace(/#.*$/, '');
  });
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

export function RaceView({ people, mode, onClose }: { people: CypherPerson[]; mode: CypherMode; onClose: () => void }) {
  const singers = useMemo(() => people.filter((p) => voiceOf(p)).slice(0, 12), [people]);
  const [phase, setPhase] = useState<Phase>('load');
  const [onMic, setOnMic] = useState(-1);
  const [heard, setHeard] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [back, setBack] = useState<string | null>(null);
  const [seed, setSeed] = useState(() => (Date.now() & 0xffff) | 1);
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
  const sky = useImage(skyOf(mode));
  const kart = useImage(KART);
  const rider = useImage(back);
  const figures = useRef(new Map<number, HTMLImageElement>());
  const input = useRef({ drag: null as null | { x0: number; v0: number }, value: 0, keys: { l: false, r: false }, tilt: 0, idle: 0 });
  const kartC = useMemo(() => (typeof document === 'undefined' ? null : tintedKart(kart, mode.colour)), [kart, mode.colour]);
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
  useEffect(
    () => () => {
      engine.current?.stop();
      hum.current?.stop();
    },
    [],
  );

  // load the beat (the tap that opened the race already unlocked the sound)
  useEffect(() => {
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
    return () => e.stop();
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
    let z = 0;
    let x = 0;
    let inpS = 0;
    let camS = 0;
    let camV = 0;
    let shake = 0;
    let boost = 0;
    let rows: Row[] = [];
    // the next row's arrival (beat time, as state().t): one row at a time, arriving when the last voice ends
    let nextAt: number | null = null;
    let waitFor: { who: number; at: number } | null = null;
    let cursor = 0;
    const heardSet = new Set<number>();
    const picked: number[] = [];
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
    let dprMax = raceBudget(size.current.W || window.innerWidth, size.current.H || window.innerHeight);
    let dpr = Math.floor(dprMax * 4) / 4;
    let slow = 0;
    let fast = 0;
    let settled = 0;
    let frames = 0;
    let lastChange = 0;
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
      const T: [string, number][] | null = dbg.includes('time') ? [['start', performance.now()]] : null;
      if (last < 0) last = now;
      // a frame's time can come in a hair before the loop started: never step backwards; a long stall moves at most 50 ms
      const rawDt = Math.max(0, (now - last) / 1000);
      const dt = Math.min(0.05, rawDt);
      last = now;
      const { W, H } = size.current;
      if (W < 2 || H < 2) return;
      // the resolution: measured over the first second, then set ONCE (each change redraws the sky at the new size —
      // stepping up and down caused hitches of their own); a phone still slow after that steps down once more
      if (settled < 1.2) {
        settled += rawDt;
        if (settled > 0.25 && rawDt < 0.25) {
          slow += rawDt;
          frames++;
        }
        if (settled >= 1.2 && frames > 0) {
          const avg = slow / frames;
          if (avg > 0.019) dpr = Math.max(1, Math.round(dpr * Math.sqrt(0.0167 / avg) * 4) / 4);
          slow = 0;
          frames = 0;
          lastChange = now;
        }
      } else if (rawDt < 0.25) {
        dprMax = raceBudget(W, H);
        if (rawDt > 0.0205) slow += rawDt;
        else slow = Math.max(0, slow - rawDt * 0.3);
        if (rawDt < 0.0145) fast += rawDt;
        else fast = 0;
        const since = now - lastChange;
        if (dpr > 1 && slow > 1 && since > 3000) {
          dpr = Math.max(1, dpr - 0.25);
          slow = 0;
          fast = 0;
          lastChange = now;
        } else if (dpr < Math.floor(dprMax * 4) / 4 && fast > 4 && since > 3000) {
          dpr = Math.min(Math.floor(dprMax * 4) / 4, dpr + 0.25);
          fast = 0;
          lastChange = now;
        }
      }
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
          playRaceSfx('gate');
          setCallout({ text: 'おしい！', k: now });
          continue;
        }
        row.picked = lane;
        e.enqueue(who);
        waitFor = { who, at: st.t };
        picked.push(who);
        if (!heardSet.has(who)) {
          heardSet.add(who);
          setHeard(heardSet.size);
        }
        const just = isJust(off);
        shake = just ? 0.32 : 0.22;
        if (just) boost = Math.max(boost, 0.28);
        playRaceSfx(just ? 'just' : 'pickup');
        buzz(just ? 'cheer' : 'tap');
        lastPick = now;
        setCallout({ text: just ? 'ジャスト！' : singers[who]?.name ?? '', k: now });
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
      // the sky: one seamless panorama (the picture and its mirror side by side), blitted at whole device pixels
      if (sky && !dbg.includes('nosky')) {
        const pano = cache.sky(sky, W, H, horizonBase, dpr);
        const per = pano.width / dpr;
        const off = ((((z / SEG_LEN) * curve * -0.6 + camS * -60) % per) + per) % per;
        g.setTransform(1, 0, 0, 1, 0, 0);
        const y0 = Math.round(boost * H * 0.035 * dpr * 0.5);
        for (let sx = -off; sx < W; sx += per) g.drawImage(pano, Math.round(sx * dpr), y0);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      g.fillStyle = cache.ground(g, horizonBase, H);
      g.fillRect(0, horizon, W, H - horizon);

      const segs = project(course, z, camS, W, H, horizon);
      const { runs, hidden } = visibleRuns(segs, H);
      if (!dbg.includes('noroad')) drawRecordRoad(g, runs, z, now, pulse, mode.colour, gateFlash);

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
          const px = Math.max(size * 0.6 + 4, Math.min(W - size * 0.6 - 4, s.x + s.w * row.xs[li]));
          const py = s.y - size - bob;
          const chosen = near && li === myLane;
          g.globalCompositeOperation = 'lighter';
          g.fillStyle = chosen ? cache.tint(mode.colour, 0.55) : cache.tint(mode.colour, 0.28);
          g.beginPath();
          g.ellipse(px, s.y, size * 0.55, size * 0.13, 0, 0, Math.PI * 2);
          g.fill();
          g.globalCompositeOperation = 'source-over';
          if (size < 60) {
            // far away: a light beam and a diamond marker so the row is seen early
            g.fillStyle = cache.tint(mode.colour, 0.16);
            g.fillRect(px - size * 0.11, py - size * 2.2, size * 0.22, size * 3.2);
            g.fillStyle = cache.tint(mode.colour, 0.3);
            g.fillRect(px - size * 0.04, py - size * 1.6, size * 0.08, size * 2.6);
            const d = Math.max(5, size * 0.18) * (1 + pulse * 0.25);
            g.fillStyle = cache.tint(mode.colour, 0.45);
            g.beginPath();
            g.arc(px, py - size * 0.55 - d, d * 1.7, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = '#fff';
            g.beginPath();
            g.moveTo(px, py - size * 0.55 - d * 2);
            g.lineTo(px + d, py - size * 0.55 - d);
            g.lineTo(px, py - size * 0.55);
            g.lineTo(px - d, py - size * 0.55 - d);
            g.closePath();
            g.fill();
          }
          if (chosen) {
            g.strokeStyle = cache.tint(mode.colour, 0.45);
            g.lineWidth = Math.max(5, size * 0.14);
            g.beginPath();
            g.arc(px, py + size / 2, size * 0.62, 0, Math.PI * 2);
            g.stroke();
            g.strokeStyle = '#fff';
            g.lineWidth = Math.max(2, size * 0.05);
            g.beginPath();
            g.arc(px, py + size / 2, size * 0.6, 0, Math.PI * 2);
            g.stroke();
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
      // sparkles: spinning 4-point stars, additive
      if (sparks.length) {
        g.globalCompositeOperation = 'lighter';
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
    return () => cancelAnimationFrame(raf);
  }, [phase, course, singers, sky, kartC, riderC, mode, seed]);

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

  // the callout ("ジャスト！" / the name) fades by itself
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
    const e = new CypherEngine(mode, singers.map((p) => ({ id: p.id, name: p.name, url: voiceOf(p)?.url ?? null })), { manual: true, speed: raceSpeed(mode) });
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

  if (!mounted) return null;
  const mic = onMic >= 0 ? singers[onMic] : null;
  const ov = Math.min(1.6, stageK);
  return createPortal(
    <div className="fixed inset-0 z-[1002] overflow-hidden bg-[#0b0612] text-white select-none" style={{ fontFamily: MAGIC_ROUND, touchAction: 'none' }} data-testid="race" data-phase={phase}>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
      {/* top bar */}
      <div className="absolute left-0 right-0 flex items-center justify-between px-3" style={{ top: 'calc(env(safe-area-inset-top) + 10px)', zIndex: 5 }}>
        <button type="button" onClick={leave} aria-label="もどる" className="min-h-[44px] min-w-[44px] rounded-full border border-white/20 bg-black/55 px-4 text-sm font-bold" data-testid="race-back">
          ←
        </button>
        <div className="min-w-0 truncate whitespace-nowrap rounded-full border px-3 py-1 text-xs font-bold tracking-widest" style={{ borderColor: tint(mode.colour, 0.7), background: tint(mode.colour, 0.2), fontFamily: MAGIC_SERIF }}>
          RECORD RACE ・ {mode.label}
        </div>
        <div className="flex items-center gap-2">
          <div className="min-w-[44px] rounded-full bg-black/40 px-3 py-1 text-center text-xs font-bold" data-testid="race-count">
            {heard}/{singers.length}
          </div>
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
              <div className="inline-block rounded-2xl bg-black/60 px-4 py-1.5">
                <div className={`text-[clamp(13px,3.6vw,19px)] font-black tracking-wider ${side ? 'max-w-[36vw] truncate whitespace-nowrap' : ''}`} style={{ color: mode.colour, textShadow: `0 0 12px ${tint(mode.colour, 0.8)}` }}>
                  ON MIC ・ {mic.name}
                  {engine.current && <span className="ml-2 rounded-full border px-2 py-0.5 text-[0.65em]" style={{ borderColor: tint(mode.colour, 0.7) }}>{PRESET_LABEL[engine.current.voices[onMic]]}</span>}
                </div>
              </div>
            ) : mic ? null : (
              <div className="inline-block rounded-full bg-black/35 px-3 py-1 text-[clamp(12px,3.2vw,15px)] text-white/85">聴きたいコロリンのレーンに入ろう</div>
            )}
          </div>
          {preview && (
            <div className={`flex gap-1.5 rounded-2xl bg-black/60 p-1.5 ${side ? 'flex-col' : 'items-stretch'}`} data-testid="race-preview">
              {preview.who.map((who, li) => {
                const p = who == null ? null : singers[who];
                const px = preview.xs[li] ?? 0;
                const lane = px < -0.5 ? 'ひだり' : px < -0.18 ? 'ひだり寄り' : px <= 0.18 ? 'まんなか' : px <= 0.5 ? 'みぎ寄り' : 'みぎ';
                const on = li === preview.lane;
                return (
                  <div key={li} className={side ? "flex w-[124px] flex-row items-center gap-1.5 rounded-xl px-1.5 py-1 text-left" : "flex w-[clamp(74px,22vw,110px)] flex-col items-center rounded-xl px-1 py-1"} style={{ background: on ? tint(mode.colour, 0.35) : 'rgba(255,255,255,.06)', boxShadow: on ? `0 0 0 2px ${mode.colour}` : undefined }}>
                    {p && (p.figure ?? p.chibi) ? <img src={(p.figure ?? p.chibi)!} alt="" className="h-9 w-9 object-contain" /> : <div className="h-9 w-9 rounded-full bg-pink-200/60" />}
                    <div className={side ? 'min-w-0 flex-1' : 'w-full'}>
                      <div className="w-full truncate text-[11px] font-bold leading-tight">{p?.name ?? ''}</div>
                      <div className="text-[10px] text-white/60">{lane}</div>
                    </div>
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
          <button type="button" onClick={() => tiltRef.current.recalibrate()} className="flex min-h-[44px] items-center gap-2 rounded-full bg-black/55 px-3 text-xs font-bold text-white/90" data-testid="race-tilt-center">
            <div ref={indicatorRef} className="relative h-2 w-20 rounded-full bg-white/20" style={{ ['--tilt' as string]: 0 } as React.CSSProperties}>
              <div className="absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full" style={{ left: 'calc(50% + var(--tilt) * 40px - 7px)', background: mode.colour, boxShadow: `0 0 8px ${mode.colour}` }} />
              <div className="absolute left-1/2 top-[-3px] h-[14px] w-px bg-white/50" />
            </div>
            まっすぐにする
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
            className="min-h-[44px] rounded-full bg-black/55 px-3 text-xs font-bold text-white/80"
            data-testid="race-tilt-flip"
          >
            左右反対{tiltFlip ? '：オン' : ''}
          </button>
        </div>
      )}
      {tiltNote && (
        <div className="absolute left-1/2 -translate-x-1/2 rounded-2xl bg-black/70 px-4 py-2 text-center text-sm text-white" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 64px)', zIndex: 7, maxWidth: '86vw' }} onClick={() => setTiltNote('')} data-testid="race-tilt-note">
          {tiltNote}
        </div>
      )}
      {cut && phase === 'play' && (() => {
        const p = singers[cut.who];
        if (!p) return null;
        const face = p.chibi ?? p.figure ?? null;
        const col = mode.colour;
        return (
          <div key={cut.k} className={cut.out ? 'rcCut rcOut' : 'rcCut'} style={{ top: side ? 'calc(env(safe-area-inset-top) + 58px)' : 'calc(env(safe-area-inset-top) + 184px)', left: side ? 'min(30%, 300px)' : 0, height: side ? 'max(104px, 25vh)' : undefined, zIndex: 3, ['--c' as string]: col } as React.CSSProperties} data-testid="race-cutin" aria-live="polite">
            <div className="rcFlash" aria-hidden />
            <div className="rcBand" aria-hidden />
            <div className="rcBody" style={{ zoom: ov }}>
              <div className="rcFace">
                {face ? <img src={face} alt="" draggable={false} /> : <div className="rcNoFace" />}
              </div>
              <div className="rcText">
                <div className="rcName" style={{ fontFamily: MAGIC_SERIF }}>{p.name}</div>
                <div ref={lyricRef} className="rcWords" style={{ ['--said' as string]: '0' } as React.CSSProperties}>
                  <LyricBurst key={cap.key} text={cap.text} colour={col} accent="#ffffff" />
                </div>
              </div>
            </div>
          </div>
        );
      })()}
      {callout && (
        <div key={callout.k} className="pointer-events-none absolute left-0 right-0 text-center font-black" style={{ top: '58%', zIndex: 4, fontSize: 'clamp(22px,7vw,44px)', color: '#fff', textShadow: `0 0 18px ${mode.colour}, 0 2px 0 rgba(0,0,0,.5)`, animation: 'raceCallout .9s ease-out forwards' }} data-testid="race-callout">
          {callout.text}
        </div>
      )}
      <style>{RACE_CUT_CSS}</style>
      <style>{`body[data-race-cover] > *:not([data-testid=race]){visibility:hidden!important}@keyframes raceCallout{0%{opacity:0;transform:scale(.6)}18%{opacity:1;transform:scale(1.08)}70%{opacity:1;transform:scale(1)}100%{opacity:0;transform:translateY(-18px) scale(1)}}`}</style>

      {phase === 'load' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3" data-testid="race-load">
          <div className="h-14 w-14 animate-spin rounded-full border-4" style={{ borderColor: tint(mode.colour, 0.25), borderTopColor: mode.colour }} />
          <div className="text-sm text-white/80">コースを準備中…</div>
        </div>
      )}
      {phase === 'ready' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/45 px-6 text-center" style={{ zIndex: 6, zoom: ov }}>
          <div className="text-[clamp(22px,6vw,40px)] font-black tracking-[0.18em]" style={{ fontFamily: MAGIC_SERIF, color: mode.colour }}>
            RECORD RACE
          </div>
          <div className="text-sm text-white/85">
            コロリンが3人ずつ、すきまをあけて並んでやってくるよ
            <br />
            聴きたいコロリンにぶつかると、ビートにのって歌うよ（すきまに入るとおしい！）
          </div>
          <div className="text-xs text-white/60">左右にスワイプ（パソコンは ← →）でハンドル・ど真ん中で取ると「ジャスト」</div>
          <button type="button" onClick={go} className="min-h-[52px] w-full max-w-[300px] rounded-full text-lg font-black" style={{ background: mode.colour, color: '#1a0c24' }} data-testid="race-go">
            スタート
          </button>
          {isDeviceOrientation() && !hoverMouse() && (
            <button type="button" onClick={() => void askTilt()} className="min-h-[44px] rounded-full border border-white/25 px-4 text-sm font-bold text-white/85" data-testid="race-tilt">
              {tilt ? 'かたむけ操作：オン' : 'スマホをかたむけて操作する'}
            </button>
          )}
        </div>
      )}
      {phase === 'end' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/55 px-6" style={{ zIndex: 6, zoom: ov }} data-testid="race-end">
          <div className="text-[clamp(20px,5.6vw,34px)] font-black tracking-[0.18em]" style={{ fontFamily: MAGIC_SERIF, color: mode.colour }}>
            LAP CLEAR
          </div>
          <div className="text-sm text-white/80">マイクを渡した順番</div>
          <div className="flex max-w-[560px] flex-wrap justify-center gap-2" data-testid="race-recap">
            {order.map((who, i) => {
              const p = singers[who];
              return (
                <div key={i} className="flex w-[64px] flex-col items-center gap-0.5 rounded-xl bg-white/8 p-1">
                  <div className="text-[10px] font-bold" style={{ color: mode.colour }}>
                    {i + 1}
                  </div>
                  {p && (p.figure ?? p.chibi) ? <img src={(p.figure ?? p.chibi)!} alt="" className="h-9 w-9 object-contain" /> : <div className="h-9 w-9 rounded-full bg-pink-200/60" />}
                  <div className="w-full truncate text-center text-[10px] font-bold">{p?.name}</div>
                </div>
              );
            })}
          </div>
          <button type="button" onClick={again} className="mt-1 min-h-[48px] w-full max-w-[320px] rounded-full font-bold" style={{ background: mode.colour, color: '#1a0c24' }} data-testid="race-again">
            もう1周（ちがうコース）
          </button>
          <button type="button" onClick={leave} className="min-h-[44px] w-full max-w-[320px] rounded-full font-bold text-white/75">
            もどる
          </button>
        </div>
      )}
    </div>,
    document.body,
  );
}

/** the cut-in's look (pre-made CSS: the band and its focus lines are one static background; only transforms move) */
const RACE_CUT_CSS = `
.rcCut{position:absolute;right:0;height:clamp(150px,30vh,300px);pointer-events:none;animation:rcIn .32s cubic-bezier(.2,1.25,.35,1) both}
.rcCut.rcOut{animation:rcAway .36s cubic-bezier(.6,0,.8,.4) both}
@keyframes rcIn{from{transform:translateX(-112%)}to{transform:none}}
@keyframes rcAway{from{transform:none;opacity:1}to{transform:translateX(112%);opacity:.6}}
.rcBand{position:absolute;inset:0 -6%;transform:skewY(-6deg);transform-origin:50% 0;border-top:3px solid #fff;border-bottom:3px solid #fff;
 background:repeating-conic-gradient(from 0deg at 24% 50%,rgba(255,255,255,.2) 0deg 1.2deg,rgba(255,255,255,0) 1.2deg 6.5deg),
 linear-gradient(100deg,#07030d 0%,color-mix(in srgb,var(--c) 78%,#000) 42%,#140820 100%);
 box-shadow:0 0 0 6px color-mix(in srgb,var(--c) 55%,transparent),0 14px 40px rgba(0,0,0,.55);
 animation:rcShake .3s steps(6) both,rcStrip .42s .8s cubic-bezier(.4,0,.2,1) forwards}
@keyframes rcStrip{to{transform:skewY(-6deg) scaleY(.62)}}
@keyframes rcShake{0%{translate:0 0}25%{translate:-6px 3px}50%{translate:5px -3px}75%{translate:-3px 2px}100%{translate:0 0}}
.rcFlash{position:fixed;inset:0;background:#fff;opacity:0;animation:rcFlashA .28s ease-out both}
@keyframes rcFlashA{0%{opacity:.55}100%{opacity:0}}
.rcBody{position:absolute;inset:0;display:flex;align-items:center;gap:3%;padding:0 4%;transform-origin:0 0;animation:rcBodyStrip .42s .8s cubic-bezier(.4,0,.2,1) forwards}
@keyframes rcBodyStrip{to{transform:scale(.62)}}
.rcFace{position:relative;flex:0 0 auto;align-self:stretch;margin:-4% 0;width:min(40%,30vh);overflow:hidden;clip-path:polygon(8% 0,100% 0,92% 100%,0 100%);
 background:radial-gradient(closest-side,color-mix(in srgb,var(--c) 70%,#fff) 0%,color-mix(in srgb,var(--c) 40%,#000) 70%,#07030d 100%)}
.rcFace img{width:100%;height:100%;object-fit:cover;object-position:50% 0%;transform:scale(1.22);transform-origin:50% 0%;animation:rcZoom 3.2s ease-out both}
@keyframes rcZoom{from{transform:scale(1.12)}to{transform:scale(1.3)}}
.rcNoFace{width:100%;height:100%;border-radius:50%;background:#ffd7ef}
.rcText{min-width:0;flex:1 1 auto;display:flex;flex-direction:column;align-items:flex-start;gap:.2em}
.rcName{font-weight:900;color:#fff;font-size:clamp(24px,7vw,52px);line-height:1.05;letter-spacing:.04em;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis;
 -webkit-text-stroke:.08em color-mix(in srgb,var(--c) 85%,#000);paint-order:stroke fill;text-shadow:0 4px 0 rgba(0,0,0,.45)}
.rcWords{width:100%}
.rcWords .cyLyric{justify-content:flex-start;max-width:100%;font-size:calc(clamp(20px,5.4vw,40px) * var(--fit,1))}
@media (prefers-reduced-motion: reduce){.rcFlash{display:none}.rcBand{animation:rcStrip .01s .8s forwards}.rcFace img{animation:none}}
`;
