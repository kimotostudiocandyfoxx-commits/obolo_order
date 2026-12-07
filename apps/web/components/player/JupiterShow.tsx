'use client';

import type { HomeWork } from '@obolo/shared';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { SfxVolumeButton } from '@/components/player/controls/SfxVolumeButton';
import { audioCtx, masterBus, unlockAudio } from '@/lib/onboarding/audio';
import { synthBeat } from '@/lib/player/cypher/beats';
import { loopOf, downbeatOf } from '@/lib/player/cypher/modes';
import { buzz } from '@/lib/player/haptics';
import { galleryPic } from '@/lib/player/galleryPlace';
import {
  approach,
  barSeconds,
  beatSeconds,
  catchRadius,
  netOffset,
  caught,
  flyerAt,
  flyerGone,
  JUPITER_BEATS,
  pickWave,
  reach,
  revealSeconds,
  rng,
  SHOW_MODES,
  showBudget,
  wave,
  waveAt,
  waveSeconds,
  type Flyer,
  type JupiterBeat,
  type ShowModeId,
} from '@/lib/player/jupiter/show';
import { TiltSteer, screenAngleNow } from '@/lib/player/tilt';
import { holdMusic, playSample } from '@/lib/planetTemplate/sfx';
import { artTitleOf } from '@/lib/planetTemplate/jupiter';
import { lookOfMe } from '@/lib/planetTemplate/people';
import { getApi } from '@/lib/api';
import { ownBack } from '@/lib/talk/ownBack';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import { blitH, blitV, drawFlyer, framedThumb, glowSprite, hStrip, makerSprite, mk, planeSprite, vStrip, wideTrunk, wingSprite, type FlyerSprite, type PlaneSprite } from './jupiterDraw';
import { loadDecoded } from './RaceView';
import { star } from './raceDraw';
import { AnimeCutIn, useStageScale } from './stage';

/**
 * Jupiter ショータイム (client 2026-12-07: 「木星の世界観にあった木製プロペラ機…自由に飛ぶ。蝶が飛んでいて虫取り網で
 * キャッチしたらアートが表示される」; modes A and B from the concept sheet). Pick a way to fly and a beat, then:
 *  - A 「そらをとぶ」: a side view, the forest scrolls by in layers; the plane flies freely (drag, ← ↑ → ↓, or tilt).
 *  - B 「大樹をのぼる」: the camera climbs the giant trunk; the plane moves across (and a little up and down).
 * Butterflies come in small waves, each carrying a framed artwork; touch one with the net and its artwork bursts out in a
 * gold frame with the maker's anime cut-in (their close-up, name, the title popping in on the beat). The next wave comes
 * on the bar line after the reveal ends; missed ones come back later. A round = every artwork seen once. No scores or
 * combos (「情報が多すぎるとコロリンを楽しめない」): the works come first.
 * Drawing: one canvas, pre-rendered strips and sprites (lib: jupiterDraw), the race's iPad lessons (decoded pictures
 * only, no ctx.filter / shadowBlur, a ~2.4 MP budget, one rAF loop, React only when something changes).
 */

export interface ShowArt {
  /** the maker */
  id: string;
  name: string;
  /** the maker's close-up for the cut-in (their chibi; else their figure / face) */
  face: string | null;
  /** the maker's own Jupiter butterfly figure (null: the generic butterfly) */
  figure?: string | null;
  work: HomeWork;
}

const ASSET = '/planets/jupiter/show';
const PIC = {
  far: `${ASSET}/a-far.webp`,
  mid: `${ASSET}/a-mid.webp`,
  front: `${ASSET}/a-front.webp`,
  trunk: `${ASSET}/b-trunk.webp`,
  side: `${ASSET}/plane-side.webp`,
  rear: `${ASSET}/plane-rear.webp`,
  frame: `${ASSET}/frame.webp`,
  bfly: [`${ASSET}/bfly-pink.webp`, `${ASSET}/bfly-sky.webp`, `${ASSET}/bfly-gold.webp`],
};
const GLOW = ['rgba(255,170,210,.55)', 'rgba(150,225,255,.55)', 'rgba(255,220,120,.6)'];
/** at most this many artworks in one round */
const MAX_ARTS = 12;
/** forest scroll speed (css px / s at the front layer, A) / climb speed (css px / s at the trunk, B) */
const SPEED_A = 150;
const SPEED_B = 120;

type Phase = 'pick' | 'load' | 'play' | 'end';

/** the local preview only: ?showN=2 makes a short round (to see the end); never in production */
const previewCount = () => {
  if (process.env.NODE_ENV === 'production' || typeof window === 'undefined') return null;
  const n = Number(new URLSearchParams(window.location.search).get('showN'));
  return n > 0 ? n : null;
};
const isDeviceOrientation = () => typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
const hoverMouse = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** the beat on the shared audio clock: the intro once, then its loop, into the app's master limiter */
class ShowBeat {
  private src: AudioBufferSourceNode | null = null;
  private out: GainNode | null = null;
  buf: AudioBuffer | null = null;
  /** audio time of bar 0 (the first bar after the intro) */
  t0 = 0;
  constructor(private beat: JupiterBeat) {}
  async prepare(): Promise<boolean> {
    const c = audioCtx();
    if (!c) return false;
    const b = this.beat.mode.beat;
    if (b.src) {
      try {
        const r = await fetch(b.src);
        if (r.ok) this.buf = await c.decodeAudioData(await r.arrayBuffer());
      } catch {
        // the placeholder below
      }
    }
    if (!this.buf) {
      const [l, r] = synthBeat(this.beat.mode, c.sampleRate);
      const buf = c.createBuffer(2, l.length, c.sampleRate);
      buf.copyToChannel(new Float32Array(l), 0);
      buf.copyToChannel(new Float32Array(r), 1);
      this.buf = buf;
    }
    return true;
  }
  start(): number {
    const c = unlockAudio();
    if (!c || !this.buf) return 0;
    this.stop();
    const b = this.beat.mode.beat;
    const out = c.createGain();
    out.gain.value = Math.pow(10, b.gainDb / 20) * 0.8;
    out.connect(masterBus(c));
    const s = c.createBufferSource();
    s.buffer = this.buf;
    const lp = loopOf(b);
    s.loop = true;
    s.loopStart = lp.from;
    s.loopEnd = Math.min(lp.to, this.buf.duration);
    s.connect(out);
    const at = c.currentTime + 0.12;
    s.start(at);
    this.src = s;
    this.out = out;
    this.t0 = at + downbeatOf(b);
    return this.t0;
  }
  fade(sec = 0.6) {
    const c = audioCtx();
    if (!c || !this.out) return;
    this.out.gain.setTargetAtTime(0, c.currentTime, sec / 3);
  }
  stop() {
    try {
      this.src?.stop();
    } catch {
      /* already stopped */
    }
    this.src?.disconnect();
    this.out?.disconnect();
    this.src = null;
    this.out = null;
  }
}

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

export function JupiterShow({ arts: allArts, pilot: pilotIn, back: backIn, onClose }: { arts: ShowArt[]; /** your chibi (A: seen from the side) */ pilot: string | null; /** your back view (B: seen from behind) */ back: string | null; onClose: () => void }) {
  const arts = useMemo(() => allArts.filter((a) => galleryPic('jupiter', a.work)).slice(0, previewCount() ?? MAX_ARTS), [allArts]);
  const [phase, setPhase] = useState<Phase>('pick');
  const [mode, setMode] = useState<ShowModeId>('sky');
  const [beatId, setBeatId] = useState<JupiterBeat['id']>('sunny');
  const beat = JUPITER_BEATS.find((b) => b.id === beatId) ?? JUPITER_BEATS[0];
  const [mounted, setMounted] = useState(false);
  const [seen, setSeen] = useState<number[]>([]);
  const [reveal, setReveal] = useState<{ art: number; out: boolean; k: number } | null>(null);
  const [tilt, setTilt] = useState(false);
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
  const wordsRef = useRef<HTMLDivElement | null>(null);
  const size = useRef({ W: 390, H: 844 });
  const input = useRef({ drag: null as null | { x: number; y: number; px: number; py: number }, keys: { l: false, r: false, u: false, d: false }, tiltX: 0, tiltY: 0 });

  useEffect(() => {
    setMounted(true);
    document.body.dataset.raceCover = '1';
    const release = holdMusic(0);
    return () => {
      delete document.body.dataset.raceCover;
      release();
      beatRef.current?.stop();
    };
  }, []);

  // ── pictures (decoded before they are drawn) ─────────────────────────────────────────────────────────────────────
  const pics = useRef<{ far?: HTMLImageElement | null; mid?: HTMLImageElement | null; front?: HTMLImageElement | null; trunk?: HTMLImageElement | null; side?: HTMLImageElement | null; rear?: HTMLImageElement | null; bfly: (HTMLImageElement | null)[]; pilot?: HTMLImageElement | null; back?: HTMLImageElement | null; arts: Map<number, HTMLImageElement | null>; figs: Map<number, HTMLImageElement | null> }>({ bfly: [], arts: new Map(), figs: new Map() });
  const loadAll = async () => {
    const p = pics.current;
    const want: Promise<unknown>[] = [];
    const set = <K extends 'far' | 'mid' | 'front' | 'trunk' | 'side' | 'rear' | 'pilot' | 'back'>(k: K, src: string | null) => {
      if (!src || p[k] !== undefined) return;
      want.push(loadDecoded(src).then((i) => (p[k] = i)));
    };
    set('far', PIC.far);
    if (mode === 'sky') {
      set('mid', PIC.mid);
      set('front', PIC.front);
      set('side', PIC.side);
      set('pilot', pilot);
    } else {
      set('trunk', PIC.trunk);
      set('rear', PIC.rear);
      set('back', back ?? pilot);
    }
    if (!p.bfly.length) want.push(Promise.all(PIC.bfly.map((s) => loadDecoded(s))).then((l) => (p.bfly = l)));
    // the first few artworks (and their makers' butterfly figures) now; the rest while flying
    const fig = (a: ShowArt, i: number) => (a.figure && !p.figs.has(i) ? loadDecoded(a.figure).then((img) => p.figs.set(i, img)) : null);
    arts.slice(0, 4).forEach((a, i) => {
      if (!p.arts.has(i)) want.push(loadDecoded(galleryPic('jupiter', a.work)!).then((img) => p.arts.set(i, img)));
      const f = fig(a, i);
      if (f) want.push(f);
    });
    await Promise.all(want);
    arts.forEach((a, i) => {
      if (!p.arts.has(i)) void loadDecoded(galleryPic('jupiter', a.work)!).then((img) => p.arts.set(i, img));
      void fig(a, i);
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
    reveal: null as null | { art: number; start: number; end: number; out: boolean },
    endAt: 0,
    px: 0.32,
    py: 0.5,
    vx: 0,
    vy: 0,
    scroll: 0,
    sparks: [] as Spark[],
    seed: 1,
    rnd: rng(1),
    done: false,
  });

  const start = async () => {
    unlockAudio();
    playSample('tap', 0.6);
    setPhase('load');
    const b = new ShowBeat(beat);
    beatRef.current = b;
    const [ok] = await Promise.all([b.prepare(), loadAll()]);
    if (beatRef.current !== b) return;
    if (!ok || !arts.length) return onClose();
    const g = game.current;
    const r = reach(mode);
    g.seed = (Date.now() & 0xffff) | 1;
    g.rnd = rng(g.seed);
    g.left = arts.map((_, i) => i);
    g.offered = new Map();
    g.flyers = [];
    g.reveal = null;
    g.done = false;
    g.endAt = 0;
    g.px = mode === 'sky' ? 0.3 : 0.5;
    g.py = mode === 'sky' ? 0.5 : r.y1 - 0.08;
    g.vx = g.px;
    g.vy = g.py;
    g.t0 = b.start();
    g.clock = audioCtx()?.currentTime ?? 0;
    g.nextWave = g.t0;
    setSeen([]);
    setReveal(null);
    setPhase('play');
    playSample('riser', 0.55);
    buzz('tap');
    setTimeout(() => setHint(false), 4200);
  };

  const leave = () => {
    beatRef.current?.fade(0.3);
    setTimeout(() => {
      beatRef.current?.stop();
      onClose();
    }, 220);
  };
  const again = () => {
    beatRef.current?.stop();
    setPhase('pick');
  };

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
    const r = reach(mode);
    const g = game.current;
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
    let trunk: HTMLCanvasElement | null = null;
    let plane: PlaneSprite | null = null;
    let planeW = 0;
    const wings: HTMLCanvasElement[] = [];
    const glows: HTMLCanvasElement[] = [];
    const flyerSprites = new Map<number, FlyerSprite>();
    let flyerPx = 0;
    const build = () => {
      const r = cv.getBoundingClientRect();
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      size.current = { W, H };
      dpr = showBudget(W, H, window.devicePixelRatio || 1);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      const DW = cv.width;
      const DH = cv.height;
      const wide = W > H;
      if (mode === 'sky') {
        far = p.far ? hStrip(p.far, DH) : null;
        mid = p.mid ? hStrip(p.mid, Math.round(DH * (wide ? 0.62 : 0.5))) : null;
        front = p.front ? hStrip(p.front, Math.round(DH * (wide ? 0.42 : 0.34))) : null;
        planeW = Math.round(Math.min(DW * (wide ? 0.3 : 0.64), DH * (wide ? 0.38 : 0.4)));
        plane = p.side ? planeSprite(p.side, p.pilot ?? null, 'side', planeW) : null;
      } else {
        far = p.far ? hStrip(p.far, DH) : null;
        const tw = Math.round(Math.min(DW, DH * 0.62));
        trunk = p.trunk ? wideTrunk(vStrip(p.trunk, tw), DW) : null;
        planeW = Math.round(Math.min(DW * (wide ? 0.32 : 0.68), DH * (wide ? 0.36 : 0.38)));
        plane = p.rear ? planeSprite(p.rear, p.back ?? null, 'rear', planeW) : null;
      }
      flyerPx = Math.round(Math.min(DW, DH) * (wide ? 0.22 : 0.31));
      wings.length = 0;
      glows.length = 0;
      p.bfly.forEach((b, i) => {
        wings.push(b ? wingSprite(b, flyerPx) : mk(1, 1));
        glows.push(glowSprite(GLOW[i], Math.round(flyerPx * 1.6)));
      });
      flyerSprites.clear();
    };
    build();
    const ro = new ResizeObserver(() => build());
    ro.observe(cv);

    const spriteOf = (f: Flyer): FlyerSprite => {
      let s = flyerSprites.get(f.art);
      const fig = p.figs.get(f.art);
      if (!s || (!s.art && p.arts.get(f.art)) || (!s.maker && fig)) {
        const a = p.arts.get(f.art);
        // the maker themselves when their Jupiter figure is there; else the plain butterfly
        s = fig
          ? { wings: makerSprite(fig, Math.round(flyerPx * 1.2)), maker: true, art: a ? framedThumb(a, Math.round(flyerPx * 0.78)) : null }
          : { wings: wings[f.colour] ?? wings[0] ?? mk(1, 1), art: a ? framedThumb(a, Math.round(flyerPx * 0.8)) : null };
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

    let last = performance.now();
    let raf = 0;
    const bar = barSeconds(beat.mode.beat);
    const bt = beatSeconds(beat.mode.beat);
    const life = waveSeconds(beat.mode);
    const revealLen = revealSeconds(beat.mode);
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const g = game.current;
      // the clock: smooth between the audio clock's coarse ticks, gently pulled back to it (no snapping)
      const ac = audioCtx()?.currentTime ?? g.clock + dt;
      g.clock += dt;
      const err = ac - g.clock;
      if (Math.abs(err) > 0.08) g.clock = ac;
      else g.clock += err * 0.12;
      const t = g.clock;
      const r = reach(mode);
      const DW = cv.width;
      const DH = cv.height;

      // the plane: drag target, keys, tilt — eased (critically damped)
      const inp = input.current;
      const kx = (inp.keys.r ? 1 : 0) - (inp.keys.l ? 1 : 0) + inp.tiltX;
      const ky = (inp.keys.d ? 1 : 0) - (inp.keys.u ? 1 : 0) - inp.tiltY;
      if (!inp.drag) {
        g.vx = Math.max(r.x0, Math.min(r.x1, (g.vx || g.px) + kx * dt * 0.75));
        g.vy = Math.max(r.y0, Math.min(r.y1, (g.vy || g.py) + ky * dt * 0.75));
      }
      g.px = approach(g.px, g.vx || g.px, dt, 0.11);
      g.py = approach(g.py, g.vy || g.py, dt, 0.11);
      const climbing = phase === 'play' || g.done;
      g.scroll += (mode === 'sky' ? SPEED_A : SPEED_B) * dpr * dt * (climbing ? 1 : 0.3);

      // ── the waves ──
      if (phase === 'play' && !g.done) {
        if (!g.reveal && !g.flyers.length && t >= g.nextWave - 1.5 * bt) {
          const pick = pickWave(g.left, g.offered, g.rnd);
          if (!pick.length) {
            g.done = true;
            g.endAt = t + (mode === 'tree' ? 2.4 : 1.2);
          } else {
            g.flyers = wave(pick, mode, g.nextWave - 1.5 * bt, g.rnd);
            g.life = life;
            pick.forEach((a) => g.offered.set(a, (g.offered.get(a) ?? 0) + 1));
          }
        }
        // catch
        const no = netOffset(mode, W > H);
        const netX = (g.px + no.dx) * W;
        const netY = (g.py + no.dy) * H;
        const cr = catchRadius(W, H);
        if (!g.reveal) {
          for (const f of g.flyers) {
            if (f.done) continue;
            const pos = flyerAt(f, t, mode, bt, g.life);
            if (pos.alpha < 0.6) continue;
            if (caught(netX, netY, pos.x * W, pos.y * H, cr)) {
              f.done = true;
              g.reveal = { art: f.art, start: t, end: t + revealLen, out: false };
              g.left = g.left.filter((a) => a !== f.art);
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
        if (!g.reveal && g.flyers.length === 0 && g.nextWave < t) g.nextWave = waveAt(t, g.t0, beat.mode);
        // the reveal's words pop in on the beat; it slides out at its end
        if (g.reveal) {
          const said = Math.max(0, Math.min(1, (t - g.reveal.start) / (revealLen * 0.55)));
          wordsRef.current?.style.setProperty('--said', said.toFixed(3));
          if (t >= g.reveal.end - 0.36 && !g.reveal.out) {
            g.reveal.out = true;
            setReveal((v) => (v ? { ...v, out: true } : v));
          }
          if (t >= g.reveal.end) {
            const ended = g.reveal.end;
            g.reveal = null;
            setReveal(null);
            g.nextWave = waveAt(ended, g.t0, beat.mode);
          }
        }
      }
      if (g.done && phase === 'play' && t >= g.endAt) {
        beatRef.current?.fade(1.2);
        playSample('fanfare', 0.7);
        setPhase('end');
      }

      // ── draw ──
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (mode === 'sky') {
        if (far) blitH(ctx, far, g.scroll * 0.12, 0, DW);
        else {
          ctx.fillStyle = '#f6dfb0';
          ctx.fillRect(0, 0, DW, DH);
        }
        if (mid) blitH(ctx, mid, g.scroll * 0.45, DH - mid.height + Math.round(DH * 0.02), DW);
      } else {
        // B: the sky behind the trunk (still), the trunk climbing; at the end the canopy opens to the sky
        if (far) blitH(ctx, far, 0, 0, DW);
        else {
          ctx.fillStyle = '#e9d39c';
          ctx.fillRect(0, 0, DW, DH);
        }
        const open = g.done ? Math.min(1, Math.max(0, 1 - (g.endAt - t) / 2.2)) : 0;
        if (trunk) {
          ctx.globalAlpha = 1 - open * 0.85;
          // the trunk scene is as wide as the screen (wideTrunk: mirrored outward + a leafy haze), so no hard edges
          const tx = Math.round((DW - trunk.width) / 2);
          blitV(ctx, trunk, tx, g.scroll, DH);
          ctx.globalAlpha = 1;
        }
      }

      // butterflies (with a soft glow under each so they read against busy leaves)
      for (const f of g.flyers) {
        const pos = flyerAt(f, t, mode, bt, g.life);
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

      // the plane (a gentle bob on the beat; a lean into its motion)
      if (plane) {
        const bob = reduced ? 0 : Math.sin(((t - g.t0) / bt) * Math.PI * 2) * planeW * 0.012;
        const lean = Math.max(-0.18, Math.min(0.18, (g.vy - g.py) * 2.4 * (mode === 'sky' ? 1 : 0) + (mode === 'tree' ? (g.vx - g.px) * 1.6 : 0)));
        const x = g.px * DW;
        const y = g.py * DH + bob;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(lean);
        ctx.drawImage(plane.canvas, -plane.canvas.width / 2, -planeW / 2 - plane.top);
        ctx.restore();
        // the net: a hoop on a pole reaching ahead (A: to the right; B: up)
        const no = netOffset(mode, DW > DH);
        const nx = (g.px + no.dx) * DW;
        const ny = (g.py + no.dy) * DH + bob;
        const hr = Math.min(DW, DH) * (DW > DH ? 0.04 : 0.05);
        ctx.strokeStyle = '#8a5a2b';
        ctx.lineWidth = Math.max(2, hr * 0.18);
        ctx.beginPath();
        ctx.moveTo(x + (mode === 'sky' ? planeW * 0.05 : 0), y - planeW * 0.12);
        ctx.lineTo(nx, ny + (mode === 'sky' ? hr * 0.5 : hr));
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,.95)';
        ctx.lineWidth = Math.max(1.5, hr * 0.14);
        ctx.beginPath();
        ctx.ellipse(nx, ny, hr, hr * 0.8, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.22)';
        ctx.fill();
      }

      // A: the foreground leaves over everything, fastest
      if (mode === 'sky' && front) blitH(ctx, front, g.scroll * 1.1, DH - front.height, DW);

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
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, mode, beatId]);

  if (!mounted) return null;
  const ov = Math.min(1.6, stageK);
  const col = beat.colour;
  const rv = reveal ? arts[reveal.art] : null;
  const rvPic = rv ? galleryPic('jupiter', rv.work) : null;
  return createPortal(
    <div className="fixed inset-0 z-[1002] overflow-hidden bg-[#1c1408] text-white select-none" style={{ fontFamily: MAGIC_ROUND, touchAction: 'none' }} data-testid="jupiter-show" data-phase={phase} data-mode={mode}>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />

      {/* top bar */}
      <div className="absolute left-0 right-0 flex items-center justify-between px-3" style={{ top: 'calc(env(safe-area-inset-top) + 10px)', zIndex: 5 }}>
        <button type="button" onClick={leave} aria-label="もどる" className="min-h-[44px] min-w-[44px] rounded-full border border-white/20 bg-black/45 px-4 text-sm font-bold" data-testid="show-back">
          ←
        </button>
        <div className="min-w-0 truncate whitespace-nowrap rounded-full border px-3 py-1 text-xs font-bold tracking-widest" style={{ borderColor: tint(col, 0.7), background: 'rgba(40,24,6,.55)', fontFamily: MAGIC_SERIF }}>
          <span className="hidden sm:inline">SHOWTIME ・ </span>
          {SHOW_MODES.find((m) => m.id === mode)?.label}
        </div>
        <div className="flex items-center gap-2">
          {phase === 'play' && (
            <div className="min-w-[44px] rounded-full bg-black/40 px-3 py-1 text-center text-xs font-bold" data-testid="show-count">
              {seen.length}/{arts.length}
            </div>
          )}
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

      {/* the reveal: the artwork bursts out in a gold frame with light rays, the maker's cut-in under it */}
      {rv && rvPic && (
        <div key={reveal!.k} className={`${reveal!.out ? 'jsReveal jsOut' : 'jsReveal'}${wide ? ' jsWide' : ''}`} style={{ zIndex: 4 }} data-testid="show-reveal">
          <div className="jsRays" style={{ ['--c' as string]: col } as CSSProperties} aria-hidden />
          <div className="jsFrame">
            <img className="jsArt" src={rvPic} alt={artTitleOf(rv.work)} draggable={false} />
            <img className="jsGold" src={PIC.frame} alt="" draggable={false} onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />
          </div>
          <AnimeCutIn
            out={reveal!.out}
            name={rv.name}
            face={rv.face}
            colour={col}
            words={artTitleOf(rv.work)}
            wordsKey={`${reveal!.k}`}
            wordsRef={wordsRef}
            zoom={ov}
            testId="show-cutin"
            style={wide ? { top: 'auto', bottom: 'calc(env(safe-area-inset-bottom) + 8vh)', left: 0, right: '46vw', zIndex: 5 } : { top: 'auto', bottom: 'calc(env(safe-area-inset-bottom) + 4vh)', left: 0, zIndex: 5 }}
          />
        </div>
      )}

      {phase === 'pick' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 overflow-y-auto px-5 py-16 text-center" style={{ zIndex: 6, background: 'radial-gradient(circle at 50% 30%, #3a2a10 0%, #140c03 75%)' }} data-testid="show-pick">
          <div style={{ zoom: ov }} className="flex w-full max-w-[520px] flex-col items-center gap-4">
            <div className="text-[clamp(24px,6.4vw,42px)] font-black tracking-[0.16em]" style={{ fontFamily: MAGIC_SERIF, color: col }}>
              ショータイム
            </div>
            <div className="text-sm text-white/80">アートを運ぶ蝶を、虫取り網でつかまえよう</div>
            <div className="grid w-full grid-cols-2 gap-2" role="radiogroup" aria-label="あそびかた">
              {SHOW_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={mode === m.id}
                  onClick={() => setMode(m.id)}
                  className="min-h-[96px] rounded-2xl border p-3 text-left"
                  style={{ borderColor: mode === m.id ? col : 'rgba(255,255,255,.18)', background: mode === m.id ? tint(col, 0.22) : 'rgba(255,255,255,.05)' }}
                  data-testid={`show-mode-${m.id}`}
                >
                  <div className="text-base font-black" style={{ color: mode === m.id ? col : '#fff' }}>
                    {m.label}
                  </div>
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
            {!arts.length && <div className="text-xs text-white/60">まだアートがないみたい</div>}
            {isDeviceOrientation() && !hoverMouse() && (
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
              {mode === 'tree' ? 'てっぺんに着いた！' : 'ぜんぶ見たよ！'}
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
      <style>{SHOW_CSS}</style>
    </div>,
    document.body,
  );
}

const SHOW_CSS = `
body[data-race-cover] > *:not([data-testid=race]):not([data-testid=jupiter-show]){visibility:hidden!important}
.jsReveal{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;background:radial-gradient(circle at 50% 42%,rgba(255,220,140,.28) 0%,rgba(20,10,0,.62) 70%);animation:jsFade .25s ease-out both}
.jsReveal.jsOut{animation:jsAway .36s ease-in both}
@keyframes jsFade{from{opacity:0}to{opacity:1}}
@keyframes jsAway{to{opacity:0}}
.jsRays{position:absolute;left:50%;top:42%;width:170vmax;height:170vmax;margin:-85vmax 0 0 -85vmax;border-radius:50%;
 background:repeating-conic-gradient(from 0deg,rgba(255,236,170,.34) 0deg 6deg,rgba(255,236,170,0) 6deg 18deg);
 -webkit-mask:radial-gradient(circle,#000 0%,#000 18%,transparent 60%);mask:radial-gradient(circle,#000 0%,#000 18%,transparent 60%);
 animation:jsSpin 14s linear infinite}
@keyframes jsSpin{to{transform:rotate(360deg)}}
.jsFrame{position:relative;width:min(74vw,52vh,520px);aspect-ratio:1;margin-top:-14vh;animation:jsBurst .5s cubic-bezier(.2,1.4,.35,1) both}
@keyframes jsBurst{0%{transform:scale(.2) rotate(-8deg);opacity:0}60%{opacity:1}100%{transform:none;opacity:1}}
.jsArt{position:absolute;left:18%;top:18%;width:65%;height:60%;object-fit:contain;background:#20140a;border-radius:4px}
.jsGold{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
/* sideways: the frame on the right, the cut-in band on the left */
.jsWide{justify-content:flex-end}
.jsWide .jsFrame{width:min(72vh,42vw,600px);margin:0 6vw 0 0}
.jsWide .jsRays{left:72%}
@media (prefers-reduced-motion: reduce){.jsRays{animation:none}.jsFrame{animation:jsFade .2s both}}
`;
