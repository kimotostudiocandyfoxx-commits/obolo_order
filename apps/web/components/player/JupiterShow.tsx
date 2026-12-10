'use client';

import { storyPlay } from '@/lib/onboarding/storyPlay';
import { adaptiveQuality } from '@/lib/player/adaptiveQuality';
import type { ShowAuto } from '@/lib/player/showStart';
import type { HomeWork } from '@obolo/shared';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { useShowBati } from '@/lib/bati/showBati';
import { SfxVolumeButton } from '@/components/player/controls/SfxVolumeButton';
import { audioCtx, unlockAudio } from '@/lib/onboarding/audio';
import { buzz } from '@/lib/player/haptics';
import { galleryPic } from '@/lib/player/galleryPlace';
import {
  approach,
  beatSeconds,
  catchRadius,
  depthTarget,
  DIVE_S,
  JOURNEY,
  flightOf,
  netOffset,
  caught,
  flyerAt,
  flyerGone,
  JUPITER_BEATS,
  rotateJupiterBeat,
  nextSection,
  PER_SECTION,
  pickWave,
  reach,
  revealLength,
  rng,
  SECTION_LABEL,
  SHOW_MODES,
  TRANS_S,
  wave,
  waveAt,
  waveSeconds,
  type Flyer,
  type JourneySec,
  type JupiterBeat,
  type ShowPlay,
} from '@/lib/player/jupiter/show';
import { ShowVoices, showVoiceOf } from '@/lib/player/jupiter/voice';
import { TiltSteer, screenAngleNow } from '@/lib/player/tilt';
import { holdMusic, playSample } from '@/lib/planetTemplate/sfx';
import { artTitleOf } from '@/lib/planetTemplate/jupiter';
import { lookOfMe, type HomePerson } from '@/lib/planetTemplate/people';
import { showArtsOf } from '@/lib/player/jupiter/showArts';
import { useSkyJump } from './stage/SkyJump';
import { barShift } from '@/lib/player/skyJump';
import { getApi } from '@/lib/api';
import { ownBack } from '@/lib/talk/ownBack';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import { blitH, blitV, drawFlyer, framedThumb, glowSprite, hStrip, makerSprite, mk, planeSprite, vStrip, wideTrunk, wingSprite, type FlyerSprite, type PlaneSprite, type WingSplit } from './jupiterDraw';
import { loadDecoded } from './RaceView';
import { star } from './raceDraw';
import { useStageScale } from './stage';
import { ArtReveal, SHOW_ASSET as ASSET, SHOW_CSS, ShowBeat, type ShowArt } from './jupiterShared';
import { JupiterParty } from './JupiterParty';
import { EmptyState } from './stage/EmptyState';

export type { ShowArt } from './jupiterShared';

/**
 * Jupiter ショータイム (client 2026-12-07: 「木星の世界観にあった木製プロペラ機…自由に飛ぶ。蝶が飛んでいて虫取り網で
 * キャッチしたらアートが表示される」). Pick 「森の旅」 or 「パーティー」 (JupiterParty) and a beat. 森の旅 (client 2026-12-07
 * after R55: A and B felt alike as two modes → one journey) flies through stretches, PER_SECTION artworks each:
 *  - そらをとぶ: a side view, the forest scrolls by in layers; the plane flies freely (drag, ← ↑ → ↓, or tilt);
 *  - 森へダイブ: the camera sinks diagonally down through the forest toward the floor;
 *  - 森の地面: low along the forest floor, still flying freely;
 *  - 大樹をのぼる: the camera climbs the giant trunk, the plane moves across (and a little up and down);
 *  - then out of the canopy into the sky again, and round.
 * Butterflies come in small waves, each carrying a framed artwork; touch one with the net and its artwork bursts out in a
 * gold frame with the maker's anime cut-in (their close-up, name, the title popping in on the beat). The next wave comes
 * on the bar line after the reveal ends; missed ones come back later. A round = every artwork seen once. No scores or
 * combos (「情報が多すぎるとコロリンを楽しめない」): the works come first.
 * Drawing: one canvas, pre-rendered strips and sprites (lib: jupiterDraw), the race's iPad lessons (decoded pictures
 * only, no ctx.filter / shadowBlur, a ~2.4 MP budget, one rAF loop, React only when something changes).
 */

const PIC = {
  far: `${ASSET}/a-far.webp`,
  mid: `${ASSET}/a-mid.webp`,
  front: `${ASSET}/a-front.webp`,
  trunk: `${ASSET}/b-trunk.webp`,
  side: `${ASSET}/plane-side.webp`,
  rear: `${ASSET}/plane-rear.webp`,
  floorBack: `${ASSET}/floor-back.webp`,
  floorFront: `${ASSET}/floor-front.webp`,
  bfly: [`${ASSET}/bfly-pink.webp`, `${ASSET}/bfly-sky.webp`, `${ASSET}/bfly-gold.webp`],
};
const GLOW = ['rgba(255,170,210,.55)', 'rgba(150,225,255,.55)', 'rgba(255,220,120,.6)'];
/** at most this many artworks in one round */
const MAX_ARTS = 12;
/** forest scroll speed (css px / s at the front layer, A) / climb speed (css px / s at the trunk, B) */
const SPEED_A = 150;
const SPEED_B = 120;
/** butterflies' size (of the screen's short side): client 2026-12-07 after R55 「でかすぎる」 → ¾ of before on phones */
const FLYER_K = { phone: 0.235, wide: 0.19 };

type Phase = 'pick' | 'load' | 'play' | 'end' | 'party';

/** the local preview only: ?showN=2 makes a short round (to see the end); never in production */
const previewCount = () => {
  if (process.env.NODE_ENV === 'production' || typeof window === 'undefined') return null;
  const n = Number(new URLSearchParams(window.location.search).get('showN'));
  return n > 0 ? n : null;
};
/** the local preview only: ?showSec=floor starts the journey at a stretch; ?showAuto=1 steers the net to a butterfly */
const previewFlag = (k: string) => {
  if (process.env.NODE_ENV === 'production' || typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get(k);
};
const isDeviceOrientation = () => typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
const hoverMouse = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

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

export function JupiterShow({ arts: allArts, pilot: pilotIn, back: backIn, onClose, auto }: { arts: ShowArt[]; /** your chibi (seen from the side; on the throne) */ pilot: string | null; /** your back view (climbing: seen from behind) */ back: string | null; onClose: () => void; /** client 2026-12-08: from the party throne (watch) or the propeller plane (play: 森の旅) — no picker */ auto?: ShowAuto }) {
  const [phase, setPhase] = useState<Phase>('pick');
  const [play, setPlay] = useState<ShowPlay>(auto === 'play' ? 'journey' : 'party');
  const [beatId, setBeatId] = useState<JupiterBeat['id']>('sunny');
  const baseBeat = JUPITER_BEATS.find((b) => b.id === beatId) ?? JUPITER_BEATS[0];
  // client 2026-12-07: each run takes one track of the beat's pool (picked in start(), kept for the whole run)
  const picked = useRef<JupiterBeat | null>(null);
  const beat = picked.current?.id === beatId ? picked.current : baseBeat;
  const [mounted, setMounted] = useState(false);
  // client 2026-12-08 (上空ジャンプ): the plane climbs steeply through the clouds; landed on a forest, the journey starts
  // again there with its people's arts first
  const basePeople = useMemo(() => peopleOfArts(allArts), [allArts]);
  const [tilt, setTilt] = useState(false);
  // client 2026-12-08 (着地したら旅の続き): the journey carries on after landing — the beat plays on, the plane stays in
  // its stretch, only the butterflies change to the new forest's makers
  const jump = useSkyJump({ planet: 'jupiter', active: mounted && phase === 'play' && play === 'journey', people: basePeople, continues: true, tilt });
  const jumpBusy = useRef(false);
  jumpBusy.current = jump.busy;
  const arts = useMemo(() => (jump.rideKey ? showArtsOf(jump.people) : allArts).filter((a) => galleryPic('jupiter', a.work)).slice(0, previewCount() ?? MAX_ARTS), [allArts, jump.rideKey, jump.people]);
  const artsRef = useRef(arts);
  artsRef.current = arts;
  /** bumped on every landing: the frame loop forgets its butterfly sprites (they are kept by place in the list) */
  const landRef = useRef(0);
  const [seen, setSeen] = useState<number[]>([]);
  const [reveal, setReveal] = useState<{ art: number; out: boolean; k: number } | null>(null);
  const [secChip, setSecChip] = useState<{ sec: JourneySec; k: number } | null>(null);
  const [hint, setHint] = useState(true);
  // sideways / a computer: the artwork stands on the right, the maker's cut-in on the left (they never overlap)
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const f = () => setWide(window.innerWidth > window.innerHeight * 1.15);
    f();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  const stageK = useStageScale();
  // your own chibi and back (never someone else's): what the home passed, else asked of /me (マイアトリエ passes none)
  const [pilot, setPilot] = useState<string | null>(pilotIn);
  const [back, setBack] = useState<string | null>(backIn);
  useEffect(() => {
    if (pilotIn && backIn) return;
    let alive = true;
    getApi()
      .me()
      .then((me) => {
        if (!alive) return;
        if (!pilotIn) setPilot(lookOfMe(me as Parameters<typeof lookOfMe>[0], 'jupiter').chibi);
        if (!backIn) setBack(ownBack(me));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [pilotIn, backIn]);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const beatRef = useRef<ShowBeat | null>(null);
  const voices = useRef(new ShowVoices());
  const wordsRef = useRef<HTMLDivElement | null>(null);
  const size = useRef({ W: 390, H: 844 });
  const input = useRef({ drag: null as null | { x: number; y: number; px: number; py: number }, keys: { l: false, r: false, u: false, d: false }, tiltX: 0, tiltY: 0 });

  useEffect(() => {
    setMounted(true);
    document.body.dataset.raceCover = '1';
    const release = holdMusic(0);
    const v = voices.current;
    return () => {
      delete document.body.dataset.raceCover;
      release();
      beatRef.current?.stop();
      v.stop();
    };
  }, []);

  // ── pictures (decoded before they are drawn) and the makers' voices (decoded into the audio context) ─────────────
  const pics = useRef<{ far?: HTMLImageElement | null; mid?: HTMLImageElement | null; front?: HTMLImageElement | null; trunk?: HTMLImageElement | null; side?: HTMLImageElement | null; rear?: HTMLImageElement | null; floorBack?: HTMLImageElement | null; floorFront?: HTMLImageElement | null; bfly: (HTMLImageElement | null)[]; pilot?: HTMLImageElement | null; back?: HTMLImageElement | null; arts: Map<number, HTMLImageElement | null>; figs: Map<number, HTMLImageElement | null> }>({ bfly: [], arts: new Map(), figs: new Map() });
  const loadAll = async () => {
    const p = pics.current;
    const want: Promise<unknown>[] = [];
    const set = <K extends 'far' | 'mid' | 'front' | 'trunk' | 'side' | 'rear' | 'floorBack' | 'floorFront' | 'pilot' | 'back'>(k: K, src: string | null) => {
      if (!src || p[k] !== undefined) return;
      want.push(loadDecoded(src).then((i) => (p[k] = i)));
    };
    // the journey passes every stretch, so all its layers (the climb and the floor a little later are fine)
    for (const k of ['far', 'mid', 'front', 'side'] as const) set(k, PIC[k]);
    set('pilot', pilot);
    if (!p.bfly.length) want.push(Promise.all(PIC.bfly.map((s) => loadDecoded(s))).then((l) => (p.bfly = l)));
    const fig = (a: ShowArt, i: number) => (a.figure && !p.figs.has(i) ? loadDecoded(a.figure).then((img) => p.figs.set(i, img)) : null);
    arts.slice(0, 4).forEach((a, i) => {
      if (!p.arts.has(i)) want.push(loadDecoded(galleryPic('jupiter', a.work)!).then((img) => p.arts.set(i, img)));
      const f = fig(a, i);
      if (f) want.push(f);
    });
    // the first stretch's voices before the start, the rest while flying
    arts.slice(0, 3).forEach((a) => want.push(voices.current.load(showVoiceOf(a.work))));
    await Promise.all(want);
    for (const k of ['trunk', 'rear', 'floorBack', 'floorFront'] as const) {
      if (p[k] === undefined) void loadDecoded(PIC[k]).then((i) => (p[k] = i));
    }
    if (p.back === undefined) void (back ?? pilot ? loadDecoded((back ?? pilot)!).then((i) => (p.back = i)) : null);
    arts.forEach((a, i) => {
      if (!p.arts.has(i)) void loadDecoded(galleryPic('jupiter', a.work)!).then((img) => p.arts.set(i, img));
      void fig(a, i);
      void voices.current.load(showVoiceOf(a.work));
    });
  };

  // ── the round's state (refs: the frame loop owns it) ─────────────────────────────────────────────────────────────
  const game = useRef({
    t0: 0,
    clock: 0,
    left: [] as number[],
    offered: new Map<number, number>(),
    flyers: [] as Flyer[],
    life: 0,
    nextWave: 0,
    reveal: null as null | { art: number; start: number; end: number; out: boolean; voice: { start: number; seconds: number } | null },
    endAt: 0,
    px: 0.32,
    py: 0.5,
    vx: 0,
    vy: 0,
    scroll: 0,
    climb: 0,
    sparks: [] as Spark[],
    seed: 1,
    rnd: rng(1),
    done: false,
    // the journey
    sec: 'sky' as JourneySec,
    secStart: 0,
    secSeen: 0,
    depth: 0,
    trans: null as null | { from: JourneySec; to: JourneySec; start: number },
    /** just landed from a sky jump: the next wave is set a moment after the loop resumes */
    landed: false,
  });

  const start = async () => {
    unlockAudio();
    playSample('tap', 0.6);
    const chosen = rotateJupiterBeat(baseBeat);
    picked.current = chosen;
    if (play === 'party') {
      setPhase('party');
      return;
    }
    setPhase('load');
    const b = new ShowBeat(chosen);
    beatRef.current = b;
    const [ok] = await Promise.all([b.prepare(), loadAll()]);
    if (beatRef.current !== b) return;
    if (!ok || !arts.length) return onClose();
    const g = game.current;
    g.seed = (Date.now() & 0xffff) | 1;
    g.rnd = rng(g.seed);
    g.left = arts.map((_, i) => i);
    g.offered = new Map();
    g.flyers = [];
    g.reveal = null;
    g.done = false;
    g.endAt = 0;
    const from = previewFlag('showSec') as JourneySec | null;
    g.sec = from && JOURNEY.includes(from) ? from : 'sky';
    g.secSeen = 0;
    g.depth = 0;
    g.trans = null;
    g.px = 0.3;
    g.py = 0.5;
    g.vx = g.px;
    g.vy = g.py;
    g.t0 = b.start();
    g.secStart = g.t0 - (g.sec === 'floor' ? DIVE_S : 0);
    g.depth = depthTarget(g.sec, 99);
    if (g.sec === 'climb') {
      g.vx = 0.5;
      g.vy = reach('tree').y1 - 0.08;
    }
    g.clock = audioCtx()?.currentTime ?? 0;
    g.nextWave = g.t0;
    setSeen([]);
    setReveal(null);
    setSecChip({ sec: g.sec, k: Date.now() });
    setPhase('play');
    playSample('riser', 0.55);
    buzz('tap');
    setTimeout(() => setHint(false), 4200);
  };
  // landed somewhere new (上空ジャンプ): the journey carries on (client 2026-12-08) — the beat plays on and the plane
  // stays in its stretch; only the butterflies are the new forest's makers now (the pictures were kept by place in the
  // list: forgotten, and loaded for the new list). The next wave comes a moment after the landing (the frame loop).
  useEffect(() => {
    if (!jump.rideKey) return;
    const p = pics.current;
    p.arts.clear();
    p.figs.clear();
    landRef.current += 1;
    const g = game.current;
    if (!beatRef.current || !arts.length) {
      // nothing to carry on (the journey had not started, or nothing here): start afresh
      beatRef.current?.stop();
      beatRef.current = null;
      void start();
      return;
    }
    g.left = arts.map((_, i) => i);
    g.offered = new Map();
    g.flyers = [];
    g.reveal = null;
    g.done = false;
    g.landed = true;
    setReveal(null);
    setSeen([]);
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump.rideKey]);

  const leave = () => {
    beatRef.current?.fade(0.3);
    voices.current.stop();
    setTimeout(() => {
      beatRef.current?.stop();
      onClose();
    }, 220);
  };
  const again = () => {
    beatRef.current?.stop();
    voices.current.stop();
    setPhase('pick');
  };

  // the stretch's name pops up for a moment when the journey moves on
  useEffect(() => {
    if (!secChip) return;
    const id = setTimeout(() => setSecChip(null), 2200);
    return () => clearTimeout(id);
  }, [secChip]);

  // ── tilt (asked once; the race's rule: the side of the screen that goes down is where you go) ───────────────────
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
  useEffect(() => {
    if (!tilt || phase !== 'play') return;
    // the shared gravity-based steering (the race's), one per axis: the hold at the start is the neutral
    const roll = new TiltSteer();
    const pitch = new TiltSteer('pitch');
    const on = (e: DeviceOrientationEvent) => {
      const t = performance.now() / 1000;
      const a = screenAngleNow();
      input.current.tiltX = roll.feed(t, e.beta, e.gamma, a);
      input.current.tiltY = pitch.feed(t, e.beta, e.gamma, a);
    };
    window.addEventListener('deviceorientation', on);
    return () => {
      window.removeEventListener('deviceorientation', on);
      input.current.tiltX = 0;
      input.current.tiltY = 0;
    };
  }, [tilt, phase]);

  // ── keys ─────────────────────────────────────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    const k = input.current.keys;
    const set = (e: KeyboardEvent, v: boolean) => {
      if (e.key === 'ArrowLeft') k.l = v;
      else if (e.key === 'ArrowRight') k.r = v;
      else if (e.key === 'ArrowUp') k.u = v;
      else if (e.key === 'ArrowDown') k.d = v;
      else if (e.key === 'Escape' && v) leave();
      else return;
      e.preventDefault();
    };
    const dn = (e: KeyboardEvent) => set(e, true);
    const up = (e: KeyboardEvent) => set(e, false);
    window.addEventListener('keydown', dn);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', dn);
      window.removeEventListener('keyup', up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── drag: the plane follows the finger (relative, so the finger never hides it) ─────────────────────────────────
  const onDown = (e: RPointerEvent<HTMLCanvasElement>) => {
    const g = game.current;
    input.current.drag = { x: e.clientX, y: e.clientY, px: g.px, py: g.py };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: RPointerEvent<HTMLCanvasElement>) => {
    const d = input.current.drag;
    if (!d) return;
    const { W, H } = size.current;
    const g = game.current;
    const r = reach(flightOf(g.sec));
    g.vx = Math.max(r.x0, Math.min(r.x1, d.px + ((e.clientX - d.x) / W) * 1.15));
    g.vy = Math.max(r.y0, Math.min(r.y1, d.py + ((e.clientY - d.y) / H) * 1.15));
  };
  const onUp = () => {
    input.current.drag = null;
  };

  // ── the frame loop ───────────────────────────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (phase !== 'play' && phase !== 'end') return;
    const cv = canvas.current;
    if (!cv) return;
    const ctx = cv.getContext('2d', { alpha: false });
    if (!ctx) return;
    const p = pics.current;
    const reduced = reducedMotion();
    let dpr = 1;
    let W = 0;
    let H = 0;
    let far: HTMLCanvasElement | null = null;
    let mid: HTMLCanvasElement | null = null;
    let front: HTMLCanvasElement | null = null;
    let floorBack: HTMLCanvasElement | null = null;
    let floorFront: HTMLCanvasElement | null = null;
    let trunk: HTMLCanvasElement | null = null;
    let planeSide: PlaneSprite | null = null;
    let planeRear: PlaneSprite | null = null;
    let planeW = 0;
    let built = { trunk: false, rear: false, floorBack: false, floorFront: false };
    const wings: { full: HTMLCanvasElement; parts: WingSplit }[] = [];
    const blankWings = () => {
      const c = mk(1, 1);
      return { full: c, parts: { left: c, right: c, body: c, hl: 0, hr: 0, hy: 0, fold: 1 } };
    };
    const glows: HTMLCanvasElement[] = [];
    const flyerSprites = new Map<number, FlyerSprite>();
    let flyerPx = 0;
    // the shared adaptive quality (client 2026-12-08: 「旅の重くてカタカタする部分」): canvas resolution tiers stepped by
    // measured frame time, with hysteresis
    const q = adaptiveQuality('jupiter-forest', { maxPx: 2.4e6, maxDpr: Math.min(window.innerWidth, window.innerHeight) > 700 ? 1.5 : 2 });
    const build = () => {
      const r = cv.getBoundingClientRect();
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      size.current = { W, H };
      dpr = q.dpr(W, H);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      const DW = cv.width;
      const DH = cv.height;
      const wide = W > H;
      far = p.far ? hStrip(p.far, DH) : null;
      mid = p.mid ? hStrip(p.mid, Math.round(DH * (wide ? 0.62 : 0.5))) : null;
      front = p.front ? hStrip(p.front, Math.round(DH * (wide ? 0.42 : 0.34))) : null;
      // the home's biplane fills its square more than the old plane did: a touch smaller, so the butterflies have room
      planeW = Math.round(Math.min(DW * (wide ? 0.27 : 0.56), DH * (wide ? 0.34 : 0.35)));
      planeSide = p.side ? planeSprite(p.side, p.pilot ?? null, 'side', planeW) : null;
      built = { trunk: false, rear: false, floorBack: false, floorFront: false };
      buildLate();
      flyerPx = Math.round(Math.min(DW, DH) * (wide ? FLYER_K.wide : FLYER_K.phone));
      wings.length = 0;
      glows.length = 0;
      p.bfly.forEach((b, i) => {
        wings.push(b ? wingSprite(b, flyerPx) : blankWings());
        glows.push(glowSprite(GLOW[i], Math.round(flyerPx * 1.6)));
      });
      flyerSprites.clear();
    };
    // the layers that load a little later (the floor, the trunk, the plane seen from behind): built once they are in
    const buildLate = () => {
      const DW = cv.width;
      const DH = cv.height;
      const wide = W > H;
      if (!built.floorBack && p.floorBack) {
        floorBack = hStrip(p.floorBack, DH);
        // a soft top edge, so the floor rising under the sky layers during the dive has no hard line
        const fc = floorBack.getContext('2d');
        if (fc) {
          const gr = fc.createLinearGradient(0, 0, 0, floorBack.height * 0.22);
          gr.addColorStop(0, 'rgba(0,0,0,0)');
          gr.addColorStop(1, 'rgba(0,0,0,1)');
          fc.globalCompositeOperation = 'destination-in';
          fc.fillStyle = gr;
          fc.fillRect(0, 0, floorBack.width, floorBack.height);
          fc.globalCompositeOperation = 'source-over';
        }
        built.floorBack = true;
      }
      if (!built.floorFront && p.floorFront) {
        floorFront = hStrip(p.floorFront, Math.round(DH * (wide ? 0.44 : 0.36)));
        built.floorFront = true;
      }
      if (!built.trunk && p.trunk) {
        const tw = Math.round(Math.min(DW, DH * 0.62));
        trunk = wideTrunk(vStrip(p.trunk, tw), DW);
        built.trunk = true;
      }
      if (!built.rear && p.rear && p.back !== undefined) {
        const rw = Math.round(Math.min(DW * (wide ? 0.32 : 0.68), DH * (wide ? 0.36 : 0.38)));
        planeRear = planeSprite(p.rear, p.back ?? null, 'rear', rw);
        built.rear = true;
      }
    };
    build();
    const ro = new ResizeObserver(() => build());
    ro.observe(cv);

    const spriteOf = (f: Flyer): FlyerSprite => {
      let s = flyerSprites.get(f.art);
      const fig = p.figs.get(f.art);
      if (!s || (!s.art && p.arts.get(f.art)) || (!s.maker && fig)) {
        const a = p.arts.get(f.art);
        // the maker themselves when their Jupiter figure is there; else the plain butterfly. The artwork keeps its
        // size while the butterfly got smaller (「でかすぎる」), so it stays readable.
        // Only the wings fold (like the home), cut where the figure's wings meet its body.
        const it = artsRef.current[f.art];
        const m = fig ? makerSprite(fig, Math.round(flyerPx * 1.2), it?.figure ?? null, it?.wings ?? null) : null;
        const plain = wings[f.colour] ?? wings[0] ?? blankWings();
        s = m
          ? { wings: m.full, parts: m.parts, maker: true, art: a ? framedThumb(a, Math.round(flyerPx * 0.98)) : null }
          : { wings: plain.full, parts: plain.parts, art: a ? framedThumb(a, Math.round(flyerPx * 1.0)) : null };
        flyerSprites.set(f.art, s);
      }
      return s;
    };
    const burst = (x: number, y: number, n: number, hue: string) => {
      const g = game.current;
      if (reduced) n = Math.round(n / 3);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + g.rnd();
        const v = 60 + g.rnd() * 160;
        g.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.5 + g.rnd() * 0.4, size: 4 + g.rnd() * 6, rot: g.rnd() * 6, hue });
      }
      if (g.sparks.length > 80) g.sparks.splice(0, g.sparks.length - 80);
    };

    /** the ground stretches (sky, dive, floor): the sky layers rise away as the camera sinks to the floor (d 0 → 1) */
    const drawGround = (d: number, alpha: number) => {
      const g = game.current;
      const DW = cv.width;
      const DH = cv.height;
      const up = -d * DH * 0.95;
      ctx.globalAlpha = alpha;
      if (far && d < 0.999) blitH(ctx, far, g.scroll * 0.12, up, DW);
      else if (!far && d < 0.999) {
        ctx.fillStyle = '#f6dfb0';
        ctx.fillRect(0, 0, DW, DH);
      }
      if (mid && d < 0.999) blitH(ctx, mid, g.scroll * 0.45, DH - mid.height + Math.round(DH * 0.02) + up, DW);
      if (d > 0.001) {
        const fy = Math.round((1 - d) * DH * 0.95);
        if (floorBack) blitH(ctx, floorBack, g.scroll * 0.5, fy, DW);
        else {
          ctx.fillStyle = '#3d5a2c';
          ctx.fillRect(0, fy, DW, DH - fy);
        }
      }
      ctx.globalAlpha = alpha;
      return (fg: boolean) => {
        // the foreground over the plane and butterflies: the sky's leaves give way to the floor's roots as it sinks
        if (!fg) return;
        if (front && d < 0.999) {
          ctx.globalAlpha = alpha * (1 - d);
          blitH(ctx, front, g.scroll * 1.1, DH - front.height, DW);
        }
        if (floorFront && d > 0.001) {
          ctx.globalAlpha = alpha * d;
          blitH(ctx, floorFront, g.scroll * 1.1, DH - floorFront.height, DW);
        }
        ctx.globalAlpha = 1;
      };
    };
    /** the climb: the sky behind the trunk (still), the trunk scrolling down as the camera rises */
    const drawTree = (alpha: number, open: number) => {
      const g = game.current;
      const DW = cv.width;
      const DH = cv.height;
      ctx.globalAlpha = alpha;
      if (far) blitH(ctx, far, 0, 0, DW);
      else {
        ctx.fillStyle = '#e9d39c';
        ctx.fillRect(0, 0, DW, DH);
      }
      if (trunk) {
        ctx.globalAlpha = alpha * (1 - open * 0.85);
        const tx = Math.round((DW - trunk.width) / 2);
        blitV(ctx, trunk, tx, g.climb, DH);
      }
      ctx.globalAlpha = 1;
    };

    let last = performance.now();
    let raf = 0;
    const bt = beatSeconds(beat.mode.beat);
    const life = waveSeconds(beat.mode);
    const auto = previewFlag('showAuto') === '1';
    let busyAt: number | null = null;
    let seenLand = landRef.current;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      // the sky jump covers the forest: nothing is drawn under it; the music plays on, so when it is back (landed, or
      // 〔もどる〕) every time anchor moves on by the wait in whole bars — it picks up where it was, still on the beat
      // (client 2026-12-08: no jump ahead)
      if (jumpBusy.current) {
        if (busyAt === null) busyAt = audioCtx()?.currentTime ?? now / 1000;
        last = now;
        return;
      }
      const g = game.current;
      if (busyAt !== null) {
        const ac0 = audioCtx()?.currentTime ?? now / 1000;
        const sh = barShift(ac0 - busyAt, bt * 4);
        busyAt = null;
        g.t0 += sh;
        g.secStart += sh;
        g.nextWave += sh;
        if (g.endAt) g.endAt += sh;
        if (g.trans) g.trans.start += sh;
        if (g.reveal) {
          g.reveal.start += sh;
          g.reveal.end += sh;
        }
        for (const f of g.flyers) f.t0 += sh;
        g.clock = ac0;
        if (g.landed) {
          g.landed = false;
          g.nextWave = waveAt(ac0 + 1.4, g.t0, beat.mode);
        }
      }
      if (seenLand !== landRef.current) {
        seenLand = landRef.current;
        flyerSprites.clear();
      }
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      if (!document.hidden && q.tick(now)) build();
      buildLate();
      // the clock: smooth between the audio clock's coarse ticks, gently pulled back to it (no snapping)
      const ac = audioCtx()?.currentTime ?? g.clock + dt;
      g.clock += dt;
      const err = ac - g.clock;
      if (Math.abs(err) > 0.08) g.clock = ac;
      else g.clock += err * 0.12;
      const t = g.clock;
      const tr = g.trans;
      const k = tr ? Math.min(1, (t - tr.start) / TRANS_S) : 1;
      if (tr && k >= 1) g.trans = null;
      const flight = flightOf(g.sec);
      const r = reach(flight);
      const DW = cv.width;
      const DH = cv.height;

      // the plane: drag target, keys, tilt — eased (critically damped), kept inside this stretch's reach
      const inp = input.current;
      const kx = (inp.keys.r ? 1 : 0) - (inp.keys.l ? 1 : 0) + inp.tiltX;
      const ky = (inp.keys.d ? 1 : 0) - (inp.keys.u ? 1 : 0) - inp.tiltY;
      if (auto && !g.reveal) {
        const f = g.flyers.find((o) => !o.done && flyerAt(o, t, flight, bt, g.life).alpha > 0.6);
        if (f) {
          const pos = flyerAt(f, t, flight, bt, g.life);
          const no = netOffset(flight, W > H);
          g.vx = pos.x - no.dx;
          g.vy = pos.y - no.dy;
        }
      } else if (!inp.drag) {
        g.vx = (g.vx || g.px) + kx * dt * 0.75;
        g.vy = (g.vy || g.py) + ky * dt * 0.75;
      }
      g.vx = Math.max(r.x0, Math.min(r.x1, g.vx || g.px));
      g.vy = Math.max(r.y0, Math.min(r.y1, g.vy || g.py));
      g.px = approach(g.px, g.vx, dt, 0.11);
      g.py = approach(g.py, g.vy, dt, 0.11);
      const moving = phase === 'play' || g.done;
      g.scroll += SPEED_A * dpr * dt * (moving ? 1 : 0.3);
      // climbing — and faster out of the canopy into the sky
      const outOfTree = tr && tr.from === 'climb';
      g.climb += SPEED_B * dpr * dt * (moving ? 1 : 0.3) * (outOfTree ? 3.2 : 1);
      g.depth = approach(g.depth, g.sec === 'climb' ? g.depth : depthTarget(g.sec, t - g.secStart), dt, 0.9);
      if (tr && tr.to === 'sky') g.depth = 0;

      // ── the waves ──
      if (phase === 'play' && !g.done) {
        if (!g.reveal && !g.trans && !g.flyers.length && t >= g.nextWave - 1.5 * bt) {
          const pick = pickWave(g.left, g.offered, g.rnd);
          if (!pick.length) {
            g.done = true;
            g.endAt = t + 1.2;
          } else {
            g.flyers = wave(pick, flight, g.nextWave - 1.5 * bt, g.rnd);
            g.life = life;
            pick.forEach((a) => g.offered.set(a, (g.offered.get(a) ?? 0) + 1));
          }
        }
        // catch
        const no = netOffset(flight, W > H);
        const netX = (g.px + no.dx) * W;
        const netY = (g.py + no.dy) * H;
        const cr = catchRadius(W, H);
        if (!g.reveal) {
          for (const f of g.flyers) {
            if (f.done) continue;
            const pos = flyerAt(f, t, flight, bt, g.life);
            if (pos.alpha < 0.6) continue;
            if (caught(netX, netY, pos.x * W, pos.y * H, cr)) {
              f.done = true;
              storyPlay('pick'); // M-R429: the first Jupiter's story counts the catches (nobody listens outside it)
              // the maker's voice (their title in their own voice), the beat dipping under it; the reveal lasts at
              // least as long as the voice, in whole bars
              const url = showVoiceOf(artsRef.current[f.art].work);
              const v = voices.current.play(url, t + 0.12, 1);
              const len = revealLength(beat.mode, v?.seconds ?? null);
              if (v) beatRef.current?.duck(v.start, v.start + v.seconds, -5);
              g.reveal = { art: f.art, start: t, end: t + len, out: false, voice: v };
              g.left = g.left.filter((a) => a !== f.art);
              g.secSeen += 1;
              burst(pos.x * DW, pos.y * DH, 22, GLOW[f.colour]);
              // the others fly off now and come back in a later wave
              for (const o of g.flyers) if (!o.done) o.t0 = t - g.life;
              playSample('pickup', 0.8);
              buzz('cheer');
              setReveal({ art: f.art, out: false, k: Math.round(t * 1000) });
              setSeen((s) => [...s, f.art]);
              break;
            }
          }
        }
        g.flyers = g.flyers.filter((f) => !f.done && !flyerGone(f, t, bt, g.life));
        if (!g.reveal && g.flyers.length === 0 && g.nextWave < t && !g.trans) g.nextWave = waveAt(t, g.t0, beat.mode);
        // the reveal's words pop in as the voice says them (else on the beat); it slides out at its end
        if (g.reveal) {
          const v = g.reveal.voice;
          const said = v ? (t - v.start) / Math.max(0.3, v.seconds * 0.9) : (t - g.reveal.start) / ((g.reveal.end - g.reveal.start) * 0.55);
          wordsRef.current?.style.setProperty('--said', Math.max(0, Math.min(1, said)).toFixed(3));
          if (t >= g.reveal.end - 0.36 && !g.reveal.out) {
            g.reveal.out = true;
            setReveal((x) => (x ? { ...x, out: true } : x));
          }
          if (t >= g.reveal.end) {
            const ended = g.reveal.end;
            g.reveal = null;
            setReveal(null);
            // enough seen in this stretch: the journey moves on (a cross-fade; the next wave after it)
            if (g.secSeen >= PER_SECTION && g.left.length) {
              const to = nextSection(g.sec);
              g.trans = { from: g.sec, to, start: t };
              g.sec = to;
              g.secStart = t;
              g.secSeen = 0;
              g.flyers = [];
              g.nextWave = waveAt(t + TRANS_S, g.t0, beat.mode);
              setSecChip({ sec: to, k: Math.round(t * 1000) });
              playSample('riser', 0.4);
              if (to === 'climb') {
                g.vx = 0.5;
                g.vy = reach('tree').y1 - 0.08;
              }
            } else g.nextWave = waveAt(ended, g.t0, beat.mode);
          }
        }
      }
      if (g.done && phase === 'play' && t >= g.endAt) {
        beatRef.current?.fade(1.2);
        playSample('fanfare', 0.7);
        setPhase('end');
      }

      // ── draw ── (a stretch change cross-fades the two scenes)
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const isTree = (s: JourneySec) => s === 'climb';
      let fg: ((on: boolean) => void) | null = null;
      if (tr && isTree(tr.from) !== isTree(g.sec)) {
        const ease = k * k * (3 - 2 * k);
        if (isTree(tr.from)) {
          drawTree(1, ease);
          fg = drawGround(g.depth, ease);
        } else {
          fg = drawGround(g.depth, 1);
          drawTree(ease, 0);
          fg = null;
        }
      } else if (isTree(g.sec)) drawTree(1, 0);
      else fg = drawGround(g.depth, 1);
      ctx.globalAlpha = 1;

      // butterflies (with a soft glow under each so they read against busy leaves)
      for (const f of g.flyers) {
        const pos = flyerAt(f, t, flight, bt, g.life);
        if (pos.alpha <= 0) continue;
        const s = spriteOf(f);
        const x = pos.x * DW;
        const y = pos.y * DH;
        const gl = glows[f.colour];
        if (gl) {
          ctx.globalAlpha = pos.alpha * 0.8;
          ctx.drawImage(gl, x - gl.width / 2, y - gl.height / 2);
          ctx.globalAlpha = 1;
        }
        drawFlyer(ctx, s, x, y, reduced ? 0.8 : pos.flap, pos.alpha, t * 2 + f.phase);
      }

      // the plane (a gentle bob on the beat; a lean into its motion): seen from the side, or from behind up the trunk
      const plane = flight === 'tree' ? planeRear ?? planeSide : planeSide;
      if (plane) {
        const pw = plane.canvas.width;
        const bob = reduced ? 0 : Math.sin(((t - g.t0) / bt) * Math.PI * 2) * planeW * 0.012;
        const lean = Math.max(-0.18, Math.min(0.18, flight === 'sky' ? (g.vy - g.py) * 2.4 : (g.vx - g.px) * 1.6));
        const x = g.px * DW;
        const y = g.py * DH + bob;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(lean);
        ctx.drawImage(plane.canvas, -pw / 2, -planeW / 2 - plane.top);
        ctx.restore();
        // the net: a hoop on a pole reaching ahead (sideways: to the right; climbing: up)
        const no = netOffset(flight, DW > DH);
        const nx = (g.px + no.dx) * DW;
        const ny = (g.py + no.dy) * DH + bob;
        const hr = Math.min(DW, DH) * (DW > DH ? 0.04 : 0.05);
        ctx.strokeStyle = '#8a5a2b';
        ctx.lineWidth = Math.max(2, hr * 0.18);
        ctx.beginPath();
        ctx.moveTo(x + (flight === 'sky' ? planeW * 0.05 : 0), y - planeW * 0.12);
        ctx.lineTo(nx, ny + (flight === 'sky' ? hr * 0.5 : hr));
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,.95)';
        ctx.lineWidth = Math.max(1.5, hr * 0.14);
        ctx.beginPath();
        ctx.ellipse(nx, ny, hr, hr * 0.8, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.22)';
        ctx.fill();
      }

      // the foreground leaves / roots over everything, fastest
      fg?.(true);

      // sparkles (additive)
      if (g.sparks.length) {
        ctx.globalCompositeOperation = 'lighter';
        for (const s of g.sparks) {
          s.life += dt;
          s.x += s.vx * dt * dpr;
          s.y += s.vy * dt * dpr;
          s.vy += 120 * dt;
          const a = 1 - s.life / s.max;
          if (a <= 0) continue;
          ctx.globalAlpha = a;
          star(ctx, s.x, s.y, s.size * dpr * (0.5 + a * 0.5), s.rot + s.life * 6, s.hue);
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        g.sparks = g.sparks.filter((s) => s.life < s.max);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      q.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, beatId]);

  // client 2026-12-08: Bati over the show (the look, the sound; this show keeps its own beat)
  useShowBati(
    mounted
      ? {
          group: 'jupiter-show',
          planet: 'jupiter',
          mode: phase === 'party' ? 'party' : phase === 'pick' ? 'pick' : 'journey',
          label: phase === 'party' ? 'パーティー' : phase === 'pick' ? 'ショー' : '森の旅',
          kind: phase === 'party' || phase === 'pick' ? 'watch' : 'play',
          close: leave,
          batiLift: 120,
        }
      : null,
  );
  // client 2026-12-08 (ホームの設計): from the throne / the plane the chosen one starts at once, before the first paint
  const autoRan = useRef(false);
  useLayoutEffect(() => {
    if (!auto || !mounted || autoRan.current) return;
    autoRan.current = true;
    void start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, mounted]);

  if (!mounted) return null;
  const ov = Math.min(1.6, stageK);
  const col = beat.colour;
  const rv = reveal ? arts[reveal.art] : null;
  if (phase === 'party')
    return createPortal(
      <div data-testid="jupiter-show" data-phase="party" data-mode="party">
        <JupiterParty arts={arts} pilot={pilot} beat={beat} onAgain={again} onLeave={onClose} />
        <style>{SHOW_CSS}</style>
      </div>,
      document.body,
    );
  return createPortal(
    <div className="fixed inset-0 z-[1002] overflow-hidden bg-[#1c1408] text-white select-none" style={{ fontFamily: MAGIC_ROUND, touchAction: 'none' }} data-testid="jupiter-show" data-phase={phase} data-mode={play} data-sec={secChip?.sec}>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />

      {/* top bar */}
      <div className="absolute left-0 right-0 flex items-center justify-between px-3" style={{ top: 'calc(env(safe-area-inset-top) + 10px)', zIndex: 5 }}>
        <button type="button" onClick={leave} aria-label="もどる" className="min-h-[44px] min-w-[44px] rounded-full border border-white/20 bg-black/45 px-4 text-sm font-bold" data-testid="show-back">
          ←
        </button>
        <div className="min-w-0 truncate whitespace-nowrap rounded-full border px-3 py-1 text-xs font-bold tracking-widest" style={{ borderColor: tint(col, 0.7), background: 'rgba(40,24,6,.55)', fontFamily: MAGIC_SERIF }}>
          <span className="hidden sm:inline">SHOWTIME ・ </span>
          {SHOW_MODES.find((m) => m.id === play)?.label}
        </div>
        <div className="flex items-center gap-2">
          {/* client 2026-12-08: no 0/12 counter on the journey (no scores — the butterflies are the thing) */}
          <SfxVolumeButton />
        </div>
      </div>

      {phase === 'play' && hint && !reveal && (
        <div className="pointer-events-none absolute left-0 right-0 text-center" style={{ top: 'calc(env(safe-area-inset-top) + 64px)', zIndex: 4, zoom: ov }}>
          <span className="inline-block rounded-full bg-black/55 px-4 py-1.5 text-[clamp(12px,3.4vw,16px)]">
            {hoverMouse() ? '← ↑ → ↓ で飛んで、網で蝶をつかまえよう' : 'ドラッグで飛んで、網で蝶をつかまえよう'}
          </span>
        </div>
      )}

      {/* the stretch's name, for a moment when the journey moves on */}
      {phase === 'play' && secChip && !reveal && (
        <div key={secChip.k} className="jsSec pointer-events-none absolute left-0 right-0 text-center" style={{ top: '34%', zIndex: 4, zoom: ov }} data-testid="show-sec">
          <span className="inline-block rounded-full px-6 py-2 text-[clamp(20px,6vw,34px)] font-black tracking-[0.14em]" style={{ fontFamily: MAGIC_SERIF, color: col, background: 'rgba(30,18,4,.55)', textShadow: '0 2px 10px rgba(0,0,0,.6)' }}>
            {SECTION_LABEL[secChip.sec]}
          </span>
        </div>
      )}

      {/* the reveal: the artwork bursts out in a gold frame with light rays, the maker's cut-in under it */}
      {rv && <ArtReveal art={rv} k={reveal!.k} out={reveal!.out} wide={wide} colour={col} zoom={ov} wordsRef={wordsRef} />}

      {phase === 'pick' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 overflow-y-auto px-5 py-16 text-center" style={{ zIndex: 6, background: 'radial-gradient(circle at 50% 30%, #3a2a10 0%, #140c03 75%)' }} data-testid="show-pick">
          <div style={{ zoom: ov }} className="flex w-full max-w-[520px] flex-col items-center gap-4">
            <div className="text-[clamp(24px,6.4vw,42px)] font-black tracking-[0.16em]" style={{ fontFamily: MAGIC_SERIF, color: col }}>
              ショータイム
            </div>
            <div className="text-sm text-white/80">森のみんなのアートを楽しもう</div>
            <div className="grid w-full grid-cols-2 gap-2" role="radiogroup" aria-label="あそびかた">
              {SHOW_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={play === m.id}
                  onClick={() => setPlay(m.id)}
                  className="min-h-[104px] rounded-2xl border p-3 text-left"
                  style={{ borderColor: play === m.id ? col : 'rgba(255,255,255,.18)', background: play === m.id ? tint(col, 0.22) : 'rgba(255,255,255,.05)' }}
                  data-testid={`show-mode-${m.id}`}
                >
                  <div className="text-base font-black" style={{ color: play === m.id ? col : '#fff' }}>
                    {m.label}
                  </div>
                  <div className="text-[11px] font-bold text-white/60">{m.sub}</div>
                  <div className="mt-1 text-[12px] leading-snug text-white/75">{m.blurb}</div>
                </button>
              ))}
            </div>
            <div className="text-xs font-bold tracking-widest text-white/60">ビート</div>
            <div className="grid w-full grid-cols-3 gap-2" role="radiogroup" aria-label="ビート">
              {JUPITER_BEATS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  role="radio"
                  aria-checked={beatId === b.id}
                  onClick={() => setBeatId(b.id)}
                  className="min-h-[72px] rounded-2xl border p-2 text-left"
                  style={{ borderColor: beatId === b.id ? b.colour : 'rgba(255,255,255,.18)', background: beatId === b.id ? tint(b.colour, 0.22) : 'rgba(255,255,255,.05)' }}
                  data-testid={`show-beat-${b.id}`}
                >
                  <div className="text-sm font-black" style={{ color: beatId === b.id ? b.colour : '#fff' }}>
                    {b.label}
                  </div>
                  <div className="mt-0.5 text-[11px] leading-snug text-white/70">{b.blurb}</div>
                  <div className="mt-0.5 text-[10px] text-white/45">{b.mode.beat.bpm} BPM</div>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => void start()} disabled={!arts.length} className="mt-2 min-h-[52px] w-full max-w-[320px] rounded-full text-lg font-black disabled:opacity-40" style={{ background: col, color: '#2a1a04' }} data-testid="show-go">
              スタート
            </button>
            {!arts.length && <EmptyState planet="jupiter" compact />}
            {play === 'journey' && isDeviceOrientation() && !hoverMouse() && (
              <button type="button" onClick={() => void askTilt()} className="min-h-[44px] rounded-full border border-white/25 px-4 text-sm font-bold text-white/85" data-testid="show-tilt">
                {tilt ? 'かたむけ操作：オン' : 'スマホをかたむけて操作する'}
              </button>
            )}
          </div>
        </div>
      )}
      {phase === 'load' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3" style={{ zIndex: 6 }} data-testid="show-load">
          <div className="h-14 w-14 animate-spin rounded-full border-4" style={{ borderColor: tint(col, 0.25), borderTopColor: col }} />
          <div className="text-sm text-white/80">森へ飛びたつ準備中…</div>
        </div>
      )}
      {phase === 'end' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/50 px-6 text-center" style={{ zIndex: 6 }} data-testid="show-end">
          <div style={{ zoom: ov }} className="flex w-full max-w-[560px] flex-col items-center gap-3">
            <div className="text-[clamp(20px,5.6vw,34px)] font-black tracking-[0.18em]" style={{ fontFamily: MAGIC_SERIF, color: col }}>
              ぜんぶ見たよ！
            </div>
            <div className="flex flex-wrap justify-center gap-2" data-testid="show-recap">
              {seen.map((a, i) => {
                const it = arts[a];
                const src = it ? galleryPic('jupiter', it.work) : null;
                return src ? <img key={i} src={src} alt={it ? artTitleOf(it.work) : ''} className="h-14 w-14 rounded-lg border-2 object-cover" style={{ borderColor: '#d9a43a' }} /> : null;
              })}
            </div>
            <button type="button" onClick={again} className="mt-1 min-h-[48px] w-full max-w-[320px] rounded-full font-bold" style={{ background: col, color: '#2a1a04' }} data-testid="show-again">
              もう一回
            </button>
            <button type="button" onClick={leave} className="min-h-[44px] w-full max-w-[320px] rounded-full font-bold text-white/75">
              もどる
            </button>
          </div>
        </div>
      )}
      <style>{SHOW_CSS + SEC_CSS}</style>
      {jump.node}
    </div>,
    document.body,
  );
}

/** the people behind the arts (the sky jump keeps them, landed people first) */
function peopleOfArts(arts: readonly ShowArt[]): HomePerson[] {
  const by = new Map<string, HomePerson>();
  for (const a of arts) {
    let p = by.get(a.id);
    if (!p) {
      p = { id: a.id, name: a.name, rel: a.work.rel, figure: a.figure ?? null, wings: a.wings ?? null, sprite: '', face: a.face, chibi: a.face, works: [] };
      by.set(a.id, p);
    }
    p.works.push(a.work);
  }
  return [...by.values()];
}

const SEC_CSS = `
.jsSec{animation:jsSecIn 2.2s ease-out both}
@keyframes jsSecIn{0%{opacity:0;transform:translateY(12px) scale(.9)}12%{opacity:1;transform:none}80%{opacity:1}100%{opacity:0;transform:translateY(-8px)}}
@media (prefers-reduced-motion: reduce){.jsSec{animation:jsFade .2s both}}
`;
