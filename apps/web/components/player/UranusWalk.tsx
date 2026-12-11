'use client';

import { storyPlay } from '@/lib/onboarding/storyPlay';
import { scaled } from '@/lib/player/spriteCache';
import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { getApi } from '@/lib/api';
import { audioCtx, masterBus } from '@/lib/onboarding/audio';
import { buzz } from '@/lib/player/haptics';
import { useShowBati } from '@/lib/bati/showBati';
import { TiltSteer, screenAngleNow } from '@/lib/player/tilt';
import { isHandoff } from '@/lib/player/skyJump';
import type { ShowGoods } from '@/lib/player/uranusShow';
import {
  GUST,
  WALK,
  atBooth,
  balloonColours,
  boothAhead,
  boothLean,
  boothPull,
  boothsIn,
  cardGone,
  dragSteer,
  gustGap,
  gustLift,
  newWalker,
  passersIn,
  propsIn,
  stepBalloons,
  stepGait,
  stepWalker,
  tieBalloon,
  walkBob,
  walkProject,
  type Balloon,
  type Booth,
  type Walker,
} from '@/lib/player/uranusWalk';
import { playSample } from '@/lib/planetTemplate/sfx';
import { isSilhouette, ownBack } from '@/lib/talk/ownBack';
import { MAGIC_SERIF, tint } from './controls';
import { FitText } from './controls/FitText';
import { GalleryItem } from './GalleryPlace';
import { loadDecoded } from './RaceView';
import { AnimeCutIn } from './stage';
import { LoadProgress } from './stage/LoadProgress';
import { CHEER, INK, URANUS, burst, calmMotion, crowd, drawBits, fxK, glowSprite, isFine, noiseHit, pixelBudget, shimmer, shrink, tone, useViewport, type Bit, type Digest, type GoodsVoice, type ShowBeat } from './UranusShow';

/**
 * 天王星の「風船さんぽ」 (client 2026-12-08, 「天王星は唯一走ったり歩いたりする感じの場所にしたいから乗り物はいらない。代わりに
 * 風船みたいなのを置いといて、それを押すと風船を持って歩いたりする」) — Uranus's 動かして遊ぶ, the one you do on foot.
 *
 * You (your own back view) walk down the pastel fashion street with a bunch of balloons. Hold anywhere to walk — hold on
 * and you jog —, let go to stop; the finger's side (or ← →, or a tilt) steers. Little display booths stand along both
 * kerbs, each showing someone's goods with its maker beside it. Walk up to one on its side of the street and it wakes: the
 * goods turn on a card, the maker waves, the cut-in names it; 〔みる〕 opens it over the whole screen, back from it you walk
 * on. Someone new ties a balloon of their colour to your bunch. Now and then a gust lifts you off your feet.
 *
 * Drawing: one canvas (the painted street prescaled once, the floor's seams, the lamps, candy trees and booths far to
 * near, you and your balloons, confetti); the card and the cut-in are DOM. One rAF loop, no per-frame React, pictures
 * decoded first, no ctx.filter, a pixel budget that drops when frames run slow. Sounds: the borrowed beats; the footsteps,
 * the gust, the landing, the balloon squeak and the shimmer made in code; Kenney's pop; the crowd's cheer (Pixabay) when
 * you have met everyone.
 */

export const WALK_DIR = '/planets/uranus-walk';
const P = (n: string) => `${WALK_DIR}/${n}.webp`;
export const WALK_PIC = {
  street: P('street'),
  streetWide: P('street-wide'),
  boothA: P('booth-a'),
  boothB: P('booth-b'),
  lamp: P('lamp'),
  tree: P('tree'),
  card: P('card-walk'),
  /** pastel passers-by (client 2026-12-08: the street felt empty) — shared, no cast */
  walkers: [P('walker-a'), P('walker-b'), P('walker-c'), P('walker-d')],
} as const;

/** a box in a picture: left, top, width, height as fractions of its width / height */
type FracBox = readonly [number, number, number, number];
interface WalkBoxes {
  /** the booths' display windows (their magenta, made see-through) and their shapes */
  boothA: { win: FracBox; aspect: number };
  boothB: { win: FracBox; aspect: number };
  /** where the painted street's vanishing point is (share of the picture's height) */
  street: { hz: number; aspect: number };
  streetWide: { hz: number; aspect: number };
}
const WALK_BOXES: WalkBoxes = {
  boothA: { win: [0.2292, 0.4216, 0.5416, 0.3384], aspect: 0.6696 },
  boothB: { win: [0.2326, 0.4259, 0.5401, 0.3287], aspect: 0.6784 },
  street: { hz: 0.56, aspect: 0.5625 },
  streetWide: { hz: 0.6, aspect: 1.7778 },
};
let boxesP: Promise<WalkBoxes> | null = null;
function loadBoxes(): Promise<WalkBoxes> {
  boxesP ??= fetch(`${WALK_DIR}/boxes.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then((j: Partial<WalkBoxes> | null) => ({ ...WALK_BOXES, ...(j ?? {}) }))
    .catch(() => WALK_BOXES);
  return boxesP;
}

/** the local preview only (no one signed in): a cast back stands in so the walker can be seen — never in production */
const PREVIEW_BACK = process.env.NODE_ENV !== 'production' ? '/onboarding/mikie-back.webp' : null;

/** your own back view (never anyone else's), asked of /me; none: null */
async function myBack(): Promise<string | null> {
  try {
    const me = await Promise.race([getApi().me(), new Promise<null>((r) => setTimeout(() => r(null), 2500))]);
    return ownBack(me) ?? PREVIEW_BACK;
  } catch {
    return PREVIEW_BACK;
  }
}

/** a picture trimmed to what is drawn in it (alpha), at most `max` px tall — the walker is sized by their own body */
function trimmed(img: HTMLImageElement | null, max: number, dark: boolean): HTMLCanvasElement | null {
  if (!img || !img.naturalWidth) return null;
  const k0 = Math.min(1, 160 / Math.max(img.naturalWidth, img.naturalHeight));
  const sw = Math.max(1, Math.round(img.naturalWidth * k0));
  const shh = Math.max(1, Math.round(img.naturalHeight * k0));
  let l = 0;
  let t = 0;
  let r = img.naturalWidth;
  let b = img.naturalHeight;
  try {
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = shh;
    const x = c.getContext('2d', { willReadFrequently: true })!;
    x.drawImage(img, 0, 0, sw, shh);
    const d = x.getImageData(0, 0, sw, shh).data;
    let L = sw;
    let R = -1;
    let T = shh;
    let B = -1;
    for (let y = 0; y < shh; y++)
      for (let xx = 0; xx < sw; xx++)
        if (d[(y * sw + xx) * 4 + 3] > 60) {
          if (xx < L) L = xx;
          if (xx > R) R = xx;
          if (y < T) T = y;
          if (y > B) B = y;
        }
    if (R >= 0) {
      l = L / k0;
      r = (R + 1) / k0;
      t = T / k0;
      b = (B + 1) / k0;
    }
  } catch {
    /* a picture from elsewhere without CORS: drawn whole */
  }
  const k = Math.min(1, max / Math.max(1, b - t));
  const o = document.createElement('canvas');
  o.width = Math.max(1, Math.round((r - l) * k));
  o.height = Math.max(1, Math.round((b - t) * k));
  const ox = o.getContext('2d')!;
  ox.drawImage(img, l, t, r - l, b - t, 0, 0, o.width, o.height);
  if (dark) {
    // your look as a figure seen from behind: a soft lavender silhouette
    ox.globalCompositeOperation = 'source-atop';
    const g = ox.createLinearGradient(0, 0, 0, o.height);
    g.addColorStop(0, '#6a4a8e');
    g.addColorStop(1, '#3a2456');
    ox.fillStyle = g;
    ox.fillRect(0, 0, o.width, o.height);
  }
  return o;
}

/** a booth with its goods in the window (drawn once): the window's soft pastel light, the goods, the glass's shine, the booth over it */
/**
 * client 2026-12-11: the maker no longer stands beside the booth (two things side by side — which one do I walk up to?).
 * Their face sits in the booth's own heart sign on top: one booth, one target.
 */
export const HEART_FACE = { x: 0.5, y: 0.095, r: 0.1 } as const;
function boothWithMaker(booth: HTMLCanvasElement | null, fig: HTMLImageElement | null): HTMLCanvasElement | null {
  if (!booth || !fig || !fig.naturalWidth) return booth;
  const W = booth.width;
  const H = booth.height;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  x.drawImage(booth, 0, 0);
  const cx = HEART_FACE.x * W;
  const cy = HEART_FACE.y * H;
  const r = HEART_FACE.r * W;
  const nw = fig.naturalWidth;
  const nh = fig.naturalHeight;
  const side = Math.min(nw, nh) * 0.62;
  x.save();
  x.beginPath();
  x.arc(cx, cy, r, 0, Math.PI * 2);
  x.clip();
  x.fillStyle = '#fff4fb';
  x.fillRect(cx - r, cy - r, r * 2, r * 2);
  x.drawImage(fig, (nw - side) / 2, nh * 0.02, side, side, cx - r, cy - r, r * 2, r * 2);
  x.restore();
  x.lineWidth = Math.max(2, r * 0.14);
  x.strokeStyle = '#f3c76a';
  x.beginPath();
  x.arc(cx, cy, r, 0, Math.PI * 2);
  x.stroke();
  x.lineWidth = Math.max(1, r * 0.05);
  x.strokeStyle = 'rgba(255,255,255,.85)';
  x.beginPath();
  x.arc(cx, cy, r * 0.88, Math.PI * 1.1, Math.PI * 1.6);
  x.stroke();
  return c;
}

function boothSprite(booth: HTMLImageElement | null, win: FracBox, goods: HTMLImageElement | null, colour: string, H = 380): HTMLCanvasElement | null {
  if (!booth) return null;
  const W = Math.round((H * booth.naturalWidth) / booth.naturalHeight);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  const wl = win[0] * W;
  const wt = win[1] * H;
  const ww = win[2] * W;
  const wh = win[3] * H;
  const g = x.createRadialGradient(wl + ww / 2, wt + wh * 0.45, 0, wl + ww / 2, wt + wh * 0.45, Math.max(ww, wh) * 0.75);
  g.addColorStop(0, '#fffaf6');
  g.addColorStop(0.6, tint(colour, 0.32));
  g.addColorStop(1, tint(colour, 0.55));
  x.fillStyle = g;
  x.fillRect(wl - 2, wt - 2, ww + 4, wh + 4);
  if (goods && goods.naturalWidth) {
    const k = Math.min((ww * 0.84) / goods.naturalWidth, (wh * 0.84) / goods.naturalHeight);
    const gw = goods.naturalWidth * k;
    const gh = goods.naturalHeight * k;
    x.drawImage(goods, wl + (ww - gw) / 2, wt + (wh - gh) / 2, gw, gh);
  }
  const sh = x.createLinearGradient(wl, wt, wl + ww, wt + wh);
  sh.addColorStop(0, 'rgba(255,255,255,.45)');
  sh.addColorStop(0.35, 'rgba(255,255,255,0)');
  x.fillStyle = sh;
  x.fillRect(wl, wt, ww, wh);
  x.drawImage(booth, 0, 0, W, H);
  return c;
}

/** the two pastel balloons you start with besides your own (client 2026-12-08: start with 3) */
const START_BALLOONS = ['#ffa6d6', '#9fe8d8', '#c7b4ff'];

/** a balloon's shape, by its colour (the same colour always the same shape): round, a heart or a star, as at home */
function balloonShape(colour: string): 'round' | 'heart' | 'star' {
  let h = 0;
  for (const ch of colour) h = (h * 31 + ch.charCodeAt(0)) | 0;
  const k = Math.abs(h) % 5;
  return k === 3 ? 'heart' : k === 4 ? 'star' : 'round';
}

/**
 * a balloon drawn once in a colour, 64 × 84 px, its knot at the bottom middle — in the home's look (client 2026-12-08:
 * the walk's balloons should match the home's bunch): glossy pastel foil, see-through at the middle with a bright rim,
 * a pearly highlight; some are hearts or stars
 */
function balloonSprite(colour: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 84;
  const x = c.getContext('2d')!;
  const col = balloonColours(colour);
  const shape = balloonShape(colour);
  const path = () => {
    x.beginPath();
    if (shape === 'heart') {
      x.moveTo(32, 64);
      x.bezierCurveTo(6, 46, 2, 24, 14, 14);
      x.bezierCurveTo(23, 7, 31, 12, 32, 21);
      x.bezierCurveTo(33, 12, 41, 7, 50, 14);
      x.bezierCurveTo(62, 24, 58, 46, 32, 64);
    } else if (shape === 'star') {
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 ? 14 : 30;
        const px = 32 + Math.cos(a) * r;
        const py = 36 + Math.sin(a) * r;
        if (i) x.lineTo(px, py);
        else x.moveTo(px, py);
      }
      x.closePath();
    } else x.ellipse(32, 34, 28, 33, 0, 0, Math.PI * 2);
  };
  // the body: foil, a little see-through in the middle
  const g = x.createRadialGradient(24, 24, 2, 32, 36, 36);
  g.addColorStop(0, col.light);
  g.addColorStop(0.5, col.body);
  g.addColorStop(1, col.dark);
  x.fillStyle = g;
  if (shape === 'star') {
    x.lineJoin = 'round';
    x.lineWidth = 9;
    x.strokeStyle = g;
    path();
    x.stroke();
  }
  path();
  x.fill();
  // a pearly sheen across it (pink → sky), lighter in the middle
  x.save();
  path();
  x.clip();
  const sh = x.createLinearGradient(8, 10, 56, 62);
  sh.addColorStop(0, 'rgba(255,214,240,.35)');
  sh.addColorStop(0.5, 'rgba(255,255,255,.08)');
  sh.addColorStop(1, 'rgba(170,230,255,.35)');
  x.fillStyle = sh;
  x.fillRect(0, 0, 64, 84);
  x.restore();
  // a bright rim
  x.strokeStyle = 'rgba(255,255,255,.55)';
  x.lineWidth = 1.6;
  path();
  x.stroke();
  // the highlight
  x.fillStyle = 'rgba(255,255,255,.88)';
  x.beginPath();
  x.ellipse(shape === 'heart' ? 18 : 21, shape === 'heart' ? 22 : 20, 6, 9, -0.5, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = 'rgba(255,255,255,.6)';
  x.beginPath();
  x.arc(shape === 'heart' ? 24 : 27, shape === 'heart' ? 32 : 31, 2.2, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = col.dark;
  x.beginPath();
  x.moveTo(32, 66);
  x.lineTo(27, 74);
  x.lineTo(37, 74);
  x.closePath();
  x.fill();
  return c;
}

// ── sounds made in code ──────────────────────────────────────────────────────────────────────────────────────────────

/** a soft footfall on the tiles (lighter and quicker jogging) */
function footstep(jog: boolean) {
  const c = audioCtx();
  const k = fxK();
  if (!c || k <= 0) return;
  try {
    const t = c.currentTime;
    noiseHit(c, t, jog ? 0.025 : 0.04, 'lowpass', jog ? 1100 : 760, (jog ? 0.09 : 0.12) * k);
    tone(c, t, jog ? 190 : 150, 90, 0.07, 0.045 * k);
  } catch {
    /* no sound */
  }
}

/** the gust: a swelling rush of air, rising then falling */
function whoosh() {
  const c = audioCtx();
  const k = fxK();
  if (!c || k <= 0) return;
  try {
    const t = c.currentTime;
    const dur = GUST.len;
    const n = Math.round(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource();
    s.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.9;
    f.frequency.setValueAtTime(380, t);
    f.frequency.exponentialRampToValueAtTime(1500, t + dur * 0.4);
    f.frequency.exponentialRampToValueAtTime(520, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16 * k, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(masterBus(c));
    s.start(t);
    s.stop(t + dur + 0.05);
    s.onended = () => {
      s.disconnect();
      f.disconnect();
      g.disconnect();
    };
  } catch {
    /* no sound */
  }
}

/** landing again: a springy ポヨン */
function landing() {
  const c = audioCtx();
  const k = fxK();
  if (!c || k <= 0) return;
  try {
    const t = c.currentTime;
    tone(c, t, 260, 560, 0.12, 0.09 * k, 'triangle');
    tone(c, t + 0.1, 560, 300, 0.2, 0.07 * k, 'triangle');
    noiseHit(c, t, 0.03, 'lowpass', 700, 0.08 * k);
  } catch {
    /* no sound */
  }
}

/** a balloon tied on: a little rubbery squeak rising */
function squeak() {
  const c = audioCtx();
  const k = fxK();
  if (!c || k <= 0) return;
  try {
    const t = c.currentTime;
    tone(c, t, 820, 1500, 0.14, 0.06 * k, 'sine');
    tone(c, t + 0.05, 1240, 1900, 0.1, 0.03 * k, 'triangle');
  } catch {
    /* no sound */
  }
}

const isDeviceOrientation = () => typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
export const canTilt = () => isDeviceOrientation() && !isFine();
/** a phone on its side (short and wide): no room for the cut-in — the card says it */
const shortNow = () => typeof window !== 'undefined' && window.innerWidth > window.innerHeight * 1.1 && window.innerHeight < 560;

const WALK_CSS = `
@keyframes uwCard { from { opacity: 0; transform: translateY(14px) scale(.96) } to { opacity: 1; transform: none } }
@keyframes uwHint { 0%,100% { opacity: .65 } 50% { opacity: 1 } }
@keyframes uwRing { 0% { transform: translate(-50%,-50%) scale(.6); opacity: .9 } 100% { transform: translate(-50%,-50%) scale(1.6); opacity: 0 } }
@keyframes uwPeek { 0% { opacity: 0; transform: translateY(20%) rotate(-8deg) } 100% { opacity: 1; transform: none } }
@keyframes uwWave { 0%,100% { transform: rotate(-6deg) } 50% { transform: rotate(6deg) } }
@keyframes uwRibbon { 0% { opacity: 0; transform: translateX(-50%) scale(.6) } 15% { opacity: 1; transform: translateX(-50%) scale(1.08) } 25% { transform: translateX(-50%) scale(1) } 85% { opacity: 1 } 100% { opacity: 0; transform: translateX(-50%) scale(1) } }
@media (prefers-reduced-motion: reduce) { [style*="uwWave"],[style*="uwRing"] { animation: none !important } }
`;

type WalkArt = {
  street: HTMLImageElement | null;
  streetWide: HTMLImageElement | null;
  booths: (HTMLCanvasElement | null)[];
  lamp: HTMLCanvasElement | null;
  tree: HTMLCanvasElement | null;
  me: HTMLCanvasElement | null;
  balloons: Map<string, HTMLCanvasElement>;
  glow: HTMLCanvasElement | null;
  star: HTMLCanvasElement | null;
  /** the passers-by (loaded after the first frame; none until then) */
  walkers: HTMLCanvasElement[];
};

export function UranusWalk({
  goods,
  digests,
  voice,
  beat,
  gen,
  paused,
  ov,
  tilt,
  ownColour,
  ownFigure,
  onOpen,
  carry,
}: {
  goods: ShowGoods[];
  digests: Digest[];
  voice: GoodsVoice;
  beat: ShowBeat;
  gen: number;
  paused: boolean;
  ov: number;
  tilt: boolean;
  ownColour: string;
  /** your Uranus figure, if you have no back view yet */
  ownFigure: string | null;
  onOpen: (g: ShowGoods) => void;
  /** kept across a sky jump (client 2026-12-08): who you have met, and their balloons */
  carry?: { current: Record<string, unknown> };
}) {
  const n = goods.length;
  const vp = useViewport();
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [ready, setReady] = useState(false);
  const [walked, setWalked] = useState(false);
  const [hint, setHint] = useState(true);
  const [card, setCard] = useState<{ k: number; i: number; side: -1 | 1; out: boolean } | null>(null);
  const [cut, setCut] = useState<{ k: number; i: number; out: boolean } | null>(null);
  const [met, setMet] = useState(0);
  const [all, setAll] = useState<number | null>(null);
  const wordsRef = useRef<HTMLDivElement | null>(null);
  const boxes = useRef<WalkBoxes>(WALK_BOXES);
  const art = useRef<WalkArt>({ street: null, streetWide: null, booths: [], lamp: null, tree: null, me: null, balloons: new Map(), glow: null, star: null, walkers: [] });
  const input = useRef({ down: null as null | { id: number; x: number; at: number }, keys: { up: false, l: false, r: false, upAt: 0 }, tilt: 0 });
  const st = useRef({
    w: newWalker() as Walker,
    gait: 0,
    hold: false,
    /** woken at a booth while held: you stand still until you let go and press again */
    stopped: false,
    visit: null as null | { booth: Booth; at: number },
    /** when the woken booth's card comes in (after the cut-in has named it), and whether it has */
    cardAt: 0,
    cardShown: true,
    camX: 0,
    lastBooth: -1,
    metIds: [] as string[],
    bunch: [] as Balloon[],
    walkT: 0,
    gustK: 0,
    gustAt: -1e9,
    landed: true,
    cutAt: 0,
    cutOut: false,
    bits: [] as Bit[],
    sky: [] as { x: number; y: number; v: number; r: number; c: string; ph: number }[],
    ducked: null as boolean | null,
    walkedOnce: false,
  });
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    void beat.start();
    return () => {
      // a sky jump's landing hands the walk over to its next mount: the beat plays on (client 2026-12-08)
      if (carry && isHandoff(carry.current)) return;
      beat.to(0, 0.3);
      setTimeout(() => beat.stop(), 700);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat]);

  // the pictures, decoded before the first frame; the booths (each with its goods) and you drawn once
  useEffect(() => {
    let live = true;
    void (async () => {
      const [bx, street, streetWide, boothA, boothB, lamp, tree, star, back, ...rest] = await Promise.all([
        loadBoxes(),
        loadDecoded(WALK_PIC.street),
        loadDecoded(WALK_PIC.streetWide),
        loadDecoded(WALK_PIC.boothA),
        loadDecoded(WALK_PIC.boothB),
        loadDecoded(WALK_PIC.lamp),
        loadDecoded(WALK_PIC.tree),
        loadDecoded('/planets/pluto-show/star.webp'),
        myBack().then(async (b) => ({ b, img: b ? await loadDecoded(b) : null })),
        ownFigure ? loadDecoded(ownFigure) : Promise.resolve(null),
        ...digests.map((d) => (d.pic ? loadDecoded(d.pic) : Promise.resolve(null))),
        ...digests.map((d) => (d.figure ? loadDecoded(d.figure) : Promise.resolve(null))),
      ]);
      if (!live) return;
      const fig = rest[0] as HTMLImageElement | null;
      const pics = rest.slice(1, 1 + digests.length) as (HTMLImageElement | null)[];
      const figs = rest.slice(1 + digests.length) as (HTMLImageElement | null)[];
      boxes.current = bx;
      const A = art.current;
      A.street = street;
      A.streetWide = streetWide;
      A.booths = digests.map((d, i) => boothWithMaker(i % 2 ? boothSprite(boothB, bx.boothB.win, pics[i] ?? null, d.colour) : boothSprite(boothA, bx.boothA.win, pics[i] ?? null, d.colour), figs[i] ?? null));
      A.lamp = shrink(lamp, 420);
      A.tree = shrink(tree, 300);
      A.me = back.img ? trimmed(back.img, 560, isSilhouette(back.b)) : trimmed(fig, 560, false);
      A.glow = glowSprite('#fff3fb');
      A.star = shrink(star, 128);
      // after a sky jump: the people already met keep their balloons in your bunch
      const kept = (carry?.current.met as { id: string; colour: string }[] | undefined) ?? [];
      for (const c of [ownColour, ...digests.map((d) => d.colour), ...kept.map((k) => k.colour)]) if (!A.balloons.has(c)) A.balloons.set(c, balloonSprite(c));
      // your own balloon to start with, and two pastel ones (client 2026-12-08: one balloon alone looked lonely)
      const extra = kept.length ? [] : START_BALLOONS.filter((c) => c.toLowerCase() !== ownColour.toLowerCase()).slice(0, 2);
      for (const c of extra) if (!A.balloons.has(c)) A.balloons.set(c, balloonSprite(c));
      const start = [ownColour, ...extra, ...kept.map((k) => k.colour)];
      st.current.bunch = start.map((c, i) => tieBalloon(c, i, start.length, 100));
      st.current.metIds = kept.map((k) => k.id);
      if (kept.length) setMet(kept.length);
      setReady(true);
      // the passers-by come in a moment later (not needed for the first frame)
      void Promise.all(WALK_PIC.walkers.map((u) => loadDecoded(u))).then((ws) => {
        if (live) A.walkers = ws.filter((w): w is HTMLImageElement => !!w).map((w) => shrink(w, 300)).filter((c): c is HTMLCanvasElement => !!c);
      });
    })();
    return () => {
      live = false;
    };
  }, [digests, ownColour, ownFigure]);

  // tilt: the shared gravity steering, roll only
  useEffect(() => {
    if (!tilt) return;
    const roll = new TiltSteer();
    const on = (e: DeviceOrientationEvent) => {
      input.current.tilt = roll.feed(performance.now() / 1000, e.beta, e.gamma, screenAngleNow());
    };
    window.addEventListener('deviceorientation', on);
    return () => {
      window.removeEventListener('deviceorientation', on);
      input.current.tilt = 0;
    };
  }, [tilt]);

  /** the card goes (you walked on, or 〔あるきつづける〕) */
  const leaveBooth = useCallback(() => {
    const s = st.current;
    s.visit = null;
    s.stopped = false;
    voice.hush();
    setCard((c) => (c ? { ...c, out: true } : c));
    setCut((c) => (c ? { ...c, out: true } : c));
    setTimeout(() => setCard((c) => (c && c.out ? null : c)), 380);
  }, [voice]);

  // back from the goods: you are still at the booth; the card stays until you walk on
  useEffect(() => {
    if (gen > 0) st.current.stopped = false;
  }, [gen]);

  // keys: ↑ (W, space) walk — held on, jog —, ← → steer, Enter opens the goods at the booth
  useEffect(() => {
    const k = input.current.keys;
    const set = (e: KeyboardEvent, v: boolean) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === ' ') {
        if (v && !k.up) k.upAt = performance.now() / 1000;
        k.up = v;
        if (!v) st.current.stopped = false;
      } else if (e.key === 'ArrowLeft' || e.key === 'a') k.l = v;
      else if (e.key === 'ArrowRight' || e.key === 'd') k.r = v;
      else if (e.key === 'Enter' && v) {
        const vis = st.current.visit;
        if (vis && !pausedRef.current) onOpen(goods[vis.booth.goods]);
      } else return;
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
  }, [goods, onOpen]);

  // client 2026-12-08: Bati — the goods at the booth you are at can be opened from him too (the show's group)
  useShowBati({
    group: 'uranus-show',
    planet: 'uranus',
    mode: 'walk',
    label: '風船さんぽ',
    kind: 'play',
    get now() {
      const vis = st.current.visit;
      const g = vis ? goods[vis.booth.goods] : null;
      return g ? { title: (g.work.title || '').split('\n')[0], maker: g.person.name, makerId: g.person.id } : null;
    },
    open: () => {
      const vis = st.current.visit;
      if (vis) onOpen(goods[vis.booth.goods]);
    },
    batiLift: 140,
  });

  // the frame loop
  useEffect(() => {
    if (!ready) return;
    const cv = canvas.current;
    const ctx = cv?.getContext('2d', { alpha: false });
    if (!cv || !ctx) return;
    let raf = 0;
    let last = performance.now();
    const t0 = last;
    const pb = pixelBudget(2.0e6, 'uranus-walk');
    const A = art.current;
    const s = st.current;
    const pre = { bg: null as HTMLCanvasElement | null, bgW: 0, bgH: 0, hz: 0.47, hzPic: 0.47 };
    const view = { W: 390, H: 844, dpr: 1 };
    let frames = 0;
    function prescale(W: number, H: number, dpr: number) {
      const wide = W > H * 1.05;
      const img = wide ? (A.streetWide ?? A.street) : (A.street ?? A.streetWide);
      const hzPic = (img === A.streetWide ? boxes.current.streetWide.hz : boxes.current.street.hz) || 0.47;
      // the screen's horizon: the middle upright (room for you below), a little lower sideways (the shops' fronts in view)
      const hz = wide ? 0.52 : 0.5;
      pre.hz = hz;
      if (!img) return;
      // big enough to cover the screen with its vanishing point on our horizon (and a little extra to slide sideways)
      const k = Math.max((W * 1.08) / img.naturalWidth, (H * hz) / (hzPic * img.naturalHeight), (H * (1 - hz)) / ((1 - hzPic) * img.naturalHeight));
      const sw = img.naturalWidth * k;
      const sh = img.naturalHeight * k;
      const o = document.createElement('canvas');
      o.width = Math.round(sw * dpr);
      o.height = Math.round(sh * dpr);
      o.getContext('2d', { alpha: false })!.drawImage(img, 0, 0, o.width, o.height);
      Object.assign(pre, { bg: o, bgW: sw, bgH: sh, hzPic });
    }
    const fit = () => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const dpr = pb.dpr(W, H);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      Object.assign(view, { W, H, dpr });
      prescale(W, H, dpr);
    };
    fit();
    window.addEventListener('resize', fit);

    const frame = (nowMs: number) => {
      raf = requestAnimationFrame(frame);
      if (pausedRef.current) {
        last = nowMs;
        return;
      }
      const dt = Math.min(0.05, (nowMs - last) / 1000);
      last = nowMs;
      frames++;
      if (!document.hidden && pb.tick(nowMs)) fit();
      const now = nowMs / 1000;
      const t = (nowMs - t0) / 1000;
      const { W, H, dpr } = view;
      const hz = pre.hz;
      const inp = input.current;

      // input: held (finger or ↑) walks; held on long, jogs; let go, stops. Woken at a booth while held: stand still
      const fingerHeld = !!inp.down;
      const held = fingerHeld || inp.keys.up;
      const since = fingerHeld ? now - inp.down!.at : inp.keys.up ? now - inp.keys.upAt : 0;
      // still holding on at a booth after its card has been up a moment: you clearly want to walk on — you do
      if (s.stopped && held && s.cardShown && now - s.cardAt > 2.2) s.stopped = false;
      const go = held && !s.stopped;
      const jog = go && since > WALK.jogAfter;
      let steer = 0;
      if (inp.down) steer = dragSteer(inp.down.x, W);
      else if (inp.keys.l || inp.keys.r) steer = (inp.keys.r ? 1 : 0) - (inp.keys.l ? 1 : 0);
      else steer = inp.tilt;
      const prev = s.w;
      let w = stepWalker(prev, go, jog, steer, dt);
      const ahead = n ? boothAhead(w.z, n) : null;
      w = { ...w, x: Math.max(-1, Math.min(1, w.x + boothPull(w, ahead, dt, steer))) };
      s.w = w;
      if (go && !s.walkedOnce) {
        s.walkedOnce = true;
        setWalked(true);
      }

      // a booth wakes as you come up to it on its side; it sleeps again once you have walked on past it
      if (ahead && ahead.n !== s.lastBooth && atBooth(w, ahead)) {
        s.lastBooth = ahead.n;
        const i = ahead.goods;
        const g = goods[i];
        const d = digests[i];
        s.visit = { booth: ahead, at: now };
        if (held) s.stopped = true;
        shimmer(false);
        buzz('cheer');
        voice.say(d?.nameVoice ?? null);
        storyPlay('pick'); // first visit (Uranus): the story counts the booths met on the walk (nobody listens outside it)
        // the cut-in names it first (the booth lights up, its maker waves), then its card comes in
        s.cardAt = now + (shortNow() ? 0.25 : 2.2);
        s.cardShown = false;
        if (!shortNow()) setCut({ k: now, i, out: false });
        setHint(false);
        s.cutAt = now;
        s.cutOut = false;
        // confetti from the booth
        const p = walkProject(ahead.x, 1.2, Math.max(0.6, ahead.z - (w.z - WALK.camBack)), w.x * 0.55, W, H, hz);
        if (p) burst(s.bits, p.sx, p.sy, 36, 420, 10, Math.min(1.3, p.s / 160));
        // someone new: a balloon of their colour tied to your bunch
        if (g && !s.metIds.includes(g.person.id)) {
          s.metIds.push(g.person.id);
          const nb = s.bunch.length + 1;
          s.bunch.push(tieBalloon(d?.colour ?? URANUS, nb - 1, nb, 100));
          if (carry) carry.current.met = [...((carry.current.met as { id: string; colour: string }[] | undefined) ?? []), { id: g.person.id, colour: d?.colour ?? URANUS }];
          setTimeout(() => {
            playSample('pop', 0.55);
            squeak();
          }, 420);
          setMet(s.metIds.length);
          const people = new Set(goods.map((x) => x.person.id)).size;
          if (s.metIds.length >= people) {
            setTimeout(() => {
              crowd(CHEER, 0.32);
              burst(s.bits, W / 2, H * 0.3, 70, 640, 22, 1.2);
              setAll(now);
            }, 900);
          }
        }
      }
      if (s.visit && !s.cardShown && now >= s.cardAt) {
        s.cardShown = true;
        setCard({ k: s.visit.at, i: s.visit.booth.goods, side: s.visit.booth.side, out: false });
      }
      if (s.visit && cardGone(w, s.visit.booth)) leaveBooth();
      // the cut-in's words pop in letter by letter, then it slides away
      if (wordsRef.current && s.cutAt > 0) {
        const q = (Math.round(Math.min(1, Math.max(0, (now - s.cutAt) / 1.6)) * 40) / 40).toString();
        if (wordsRef.current.dataset.said !== q) {
          wordsRef.current.dataset.said = q;
          wordsRef.current.style.setProperty('--said', q);
        }
      }
      if (s.visit && !s.cutOut && now - s.cutAt > 2.6) {
        s.cutOut = true;
        setCut((c) => (c ? { ...c, out: true } : c));
      }

      // the feet, in step with the beat
      const bps = (beat.beat?.bpm || 120) / 60;
      const before = s.gait;
      s.gait = stepGait(s.gait, w.v, bps, beat.beatsAt(now), dt);
      const lift = gustLift(now - s.gustAt);
      if (Math.floor(s.gait) > Math.floor(before) && w.v > 0.3 && lift < 0.05) footstep(w.v > WALK.walk * 1.3);
      // the gusts: now and then while you walk (not while a booth is awake), lifting you off your feet for a moment
      if (w.v > 0.3) s.walkT += dt;
      if (!s.visit && s.walkT >= gustGap(s.gustK) && now - s.gustAt > GUST.len + 1) {
        s.gustK++;
        s.walkT = 0;
        s.gustAt = now;
        s.landed = false;
        whoosh();
        buzz('tap');
        for (let j = 0; j < 14; j++) s.bits.push({ x: Math.random() * W, y: H * (0.3 + Math.random() * 0.5), vx: 380 + Math.random() * 260, vy: -40 - Math.random() * 60, r: 3 + Math.random() * 3, rot: Math.random() * 6, vr: 6, life: 0, max: 1.6, c: ['#ff9ad5', '#9be7ff', '#fff3a8', '#c9b6ff'][j % 4], kind: 0 });
      }
      if (!s.landed && now - s.gustAt > GUST.len) {
        s.landed = true;
        landing();
        buzz('land');
      }

      // the beat dips under a resident's voice
      const duck = voice.sounding;
      if (duck !== s.ducked) {
        s.ducked = duck;
        beat.to(duck ? 0.3 : 1, duck ? 0.12 : 0.5);
      }

      // ── drawing ──
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      // the camera follows you across, and leans towards a booth that is awake so it and its maker are in view
      const camWant = s.visit ? w.x * 0.25 + s.visit.booth.x * 0.42 : w.x * 0.55;
      s.camX += (camWant - s.camX) * (1 - Math.exp(-2.6 * dt));
      const camX = s.camX;
      const camZ = w.z - WALK.camBack;
      const horizon = H * hz;
      // the street: its vanishing point on our horizon, sliding a little against your steps across
      if (pre.bg) {
        const bxp = Math.round(((W - pre.bgW) / 2 - camX * W * 0.035) * dpr) / dpr;
        const byp = Math.round((horizon - pre.hzPic * pre.bgH) * dpr) / dpr;
        ctx.drawImage(pre.bg, bxp, byp, pre.bgW, pre.bgH);
      } else {
        ctx.fillStyle = '#e9c9ee';
        ctx.fillRect(0, 0, W, H);
      }
      // balloons drifting up in the far sky (someone let one go)
      if (frames % 90 === 1 && s.sky.length < 6) s.sky.push({ x: W * (0.1 + Math.random() * 0.8), y: horizon * (0.85 + Math.random() * 0.15), v: 12 + Math.random() * 14, r: 5 + Math.random() * 5, c: ['#ff9ad5', '#9be7ff', '#fff3a8', '#c9b6ff', '#a8ffd8'][Math.floor(Math.random() * 5)], ph: Math.random() * 6 });
      for (const b of s.sky) {
        b.y -= b.v * dt;
        const spr = A.balloons.get(b.c) ?? (A.balloons.set(b.c, balloonSprite(b.c)), A.balloons.get(b.c)!);
        ctx.globalAlpha = Math.min(1, b.y / (horizon * 0.3)) * 0.85;
        ctx.drawImage(spr, b.x + Math.sin(t + b.ph) * 6 - b.r, b.y - b.r * 1.3, b.r * 2, b.r * 2.6);
      }
      s.sky = s.sky.filter((b) => b.y > -20);
      ctx.globalAlpha = 1;
      // the tiles' seams rushing towards you as you walk (the painted street stays; these say you are moving)
      {
        const g = 1.4;
        ctx.strokeStyle = 'rgba(255,255,255,1)';
        for (let i = Math.floor(camZ / g) + 1; i * g < camZ + 22; i++) {
          const dz = i * g - camZ;
          if (dz < 0.4) continue;
          const a = walkProject(-1.55, 0, dz, camX, W, H, hz);
          const b = walkProject(1.55, 0, dz, camX, W, H, hz);
          if (!a || !b) continue;
          ctx.globalAlpha = 0.16 * Math.min(1, (22 - dz) / 8) * Math.min(1, dz / 1.2);
          ctx.lineWidth = Math.max(0.6, a.s * 0.012);
          ctx.beginPath();
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(b.sx, b.sy);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }

      // what stands along the street, far to near
      type Item = { dz: number; draw: () => void };
      const items: Item[] = [];
      const z0 = camZ + 0.35;
      const z1 = camZ + WALK.far;
      const fadeOf = (dz: number) => Math.min(1, Math.max(0, (WALK.far - dz) / 8));
      for (const pr of propsIn(z0, z1)) {
        const img = pr.pic === 0 ? A.lamp : A.tree;
        if (!img) continue;
        const dz = pr.z - camZ;
        items.push({
          dz,
          draw: () => {
            const p = walkProject(pr.x, 0, dz, camX, W, H, hz);
            if (!p) return;
            const h = pr.size * p.s;
            const wd = h * (img.width / img.height);
            if (h < 3 || p.sx + wd / 2 < 0 || p.sx - wd / 2 > W) return;
            ctx.globalAlpha = fadeOf(dz) * Math.min(1, (dz - 0.35) / 1.2);
            if (pr.pic === 0 && A.glow) {
              // the heart lamp's warm light
              ctx.globalCompositeOperation = 'lighter';
              ctx.globalAlpha *= 0.35 + 0.08 * Math.sin(t * 2 + pr.z);
              ctx.drawImage(A.glow, p.sx - h * 0.35, p.sy - h * 1.15, h * 0.7, h * 0.5);
              ctx.globalCompositeOperation = 'source-over';
              ctx.globalAlpha = fadeOf(dz) * Math.min(1, (dz - 0.35) / 1.2);
            }
            ctx.drawImage(scaled(img, wd * dpr, h * dpr)!, p.sx - wd / 2, p.sy - h * 0.97, wd, h);
          },
        });
      }
      // the passers-by strolling on both pavements (mirrored to face the way they walk; a little step bob)
      if (A.walkers.length) {
        for (const w of passersIn(z0, z1, t, A.walkers.length)) {
          const img = A.walkers[w.pic];
          if (!img) continue;
          const dz = w.z - camZ;
          items.push({
            dz,
            draw: () => {
              const p = walkProject(w.x, 0, dz, camX, W, H, hz);
              if (!p) return;
              const h = w.size * p.s;
              const wd = h * (img.width / img.height);
              if (h < 4 || p.sx + wd / 2 < 0 || p.sx - wd / 2 > W) return;
              const bob = calmMotion() ? 0 : Math.abs(Math.sin(t * 5.2 + w.ph)) * h * 0.025;
              ctx.globalAlpha = fadeOf(dz) * Math.min(1, (dz - 0.35) / 1.2) * 0.95;
              // facing: the pictures walk left or right; towards the middle of the street reads as coming / going
              const flip = (w.x > 0 ? 1 : -1) * w.dir < 0;
              ctx.save();
              ctx.translate(p.sx, p.sy - bob);
              if (flip) ctx.scale(-1, 1);
              ctx.drawImage(scaled(img, wd * dpr, h * dpr)!, -wd / 2, -h * 0.98, wd, h);
              ctx.restore();
            },
          });
        }
      }
      for (const b of n ? boothsIn(z0, z1, n) : []) {
        const spr = A.booths[b.goods];
        const dz = b.z - camZ;
        const awake = s.visit?.booth.n === b.n;
        items.push({
          dz,
          draw: () => {
            const p = walkProject(b.x, 0, dz, camX, W, H, hz);
            if (!p || !spr) return;
            const fade = fadeOf(dz) * Math.min(1, (dz - 0.35) / 1.0);
            // far booths bigger than true (a cheat) so the next one reads from afar and the street never looks empty
            // (client 2026-12-08: the booths were far and tiny)
            const h = 2.35 * p.s * (1 + 0.9 * Math.min(1, Math.max(0, (dz - 3) / 14)));
            const wd = h * (spr.width / spr.height);
            if (p.sx + wd * 1.5 < 0 || p.sx - wd * 1.5 > W) return;
            if (A.glow) {
              ctx.globalCompositeOperation = 'lighter';
              ctx.globalAlpha = fade * (awake ? 0.75 + 0.2 * Math.sin(t * 6) : 0.32);
              ctx.drawImage(A.glow, p.sx - wd * 1.1, p.sy - h * 1.05, wd * 2.2, h * 1.25);
              ctx.globalCompositeOperation = 'source-over';
            }
            ctx.globalAlpha = fade;
            ctx.drawImage(scaled(spr, wd * dpr, h * dpr)!, p.sx - wd / 2, p.sy - h, wd, h);
          },
        });
      }
      items.sort((p, q) => q.dz - p.dz);
      for (const it of items) it.draw();
      ctx.globalAlpha = 1;

      // the next booth, when you are not on its side: a soft glow and an arrow at that edge
      if (n && !s.visit && ahead) {
        const lean = boothLean(w, ahead);
        const dz = ahead.z - w.z;
        if (lean !== 0 && dz < 14 && A.glow) {
          const a = Math.min(1, (14 - dz) / 6) * Math.min(1, Math.abs(lean) * 1.4);
          const right = lean > 0;
          const y = H * 0.6;
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = Math.max(0, Math.min(0.8, a)) * (0.7 + 0.3 * Math.sin(t * 4));
          ctx.drawImage(A.glow, (right ? W : 0) - 80, y - 80, 160, 160);
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = Math.max(0, Math.min(0.95, a));
          ctx.fillStyle = '#fff';
          ctx.strokeStyle = '#7a3a8e';
          ctx.lineWidth = 3;
          const ax = right ? W - 14 : 14;
          const d = right ? 1 : -1;
          ctx.beginPath();
          ctx.moveTo(ax, y);
          ctx.lineTo(ax - d * 16, y - 13);
          ctx.lineTo(ax - d * 16, y + 13);
          ctx.closePath();
          ctx.stroke();
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      // you: your back, low in the middle, stepping in time; your balloons above your hand
      {
        const p = walkProject(w.x, 0, WALK.camBack, camX, W, H, hz)!;
        const me = A.me;
        const h = Math.min(H * 0.3, W * 0.5);
        const wd = me ? h * (me.width / me.height) : h * 0.5;
        const feetY = Math.min(H - 10, p.sy);
        const bob = walkBob(s.gait, w.v);
        const up = lift * GUST.height * p.s;
        const y = feetY - bob.lift * h * 0.022 - up;
        const lean = w.h * 0.35 + bob.sway * 0.028;
        // the shadow stays on the ground (smaller as you float)
        ctx.globalAlpha = 0.32 * (1 - lift * 0.6);
        ctx.fillStyle = 'rgba(90,30,110,1)';
        ctx.beginPath();
        ctx.ellipse(p.sx, feetY, wd * 0.42 * (1 - lift * 0.35), h * 0.035, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        // the hand that holds the strings (your right side, about hip height)
        const handX = p.sx + Math.cos(lean) * wd * 0.34;
        const handY = y - h * 0.46;
        // the balloons: the wind against your turn and your speed, a gust's push upward and sideways
        const len = h * 0.78;
        const wind = -Math.sin(w.h) * w.v * 40 - (w.x - prev.x) / Math.max(dt, 1e-3) * 30 + lift * 90 * Math.sin(t * 3);
        // the bunch lives in units of a 100-long string (the same sway on any screen), drawn at this screen's length
        s.bunch = stepBalloons(s.bunch, 100, (wind * 100) / len, dt);
        const br = h * 0.15;
        // strings first, then you, then the balloons over your head
        ctx.strokeStyle = 'rgba(110,60,140,.75)';
        ctx.lineWidth = Math.max(1.2, h * 0.006);
        for (const b of s.bunch) {
          const bx = handX + (b.x * len) / 100;
          const by = handY + (b.y * len) / 100;
          ctx.beginPath();
          ctx.moveTo(handX, handY);
          ctx.quadraticCurveTo(handX + ((b.x * len) / 100) * 0.3 + Math.sin(t * 2 + b.x) * 4, handY + ((b.y * len) / 100) * 0.6, bx, by + br * 0.9);
          ctx.stroke();
        }
        if (me) {
          ctx.save();
          ctx.translate(p.sx, y);
          ctx.rotate(lean);
          ctx.scale(1 + bob.squash * 0.015, 1 - bob.squash * 0.025);
          ctx.drawImage(scaled(me, wd * dpr, h * dpr)!, -wd / 2, -h, wd, h);
          ctx.restore();
        }
        for (const b of s.bunch) {
          const spr = A.balloons.get(b.colour) ?? (A.balloons.set(b.colour, balloonSprite(b.colour)), A.balloons.get(b.colour)!);
          const pop = b.age < 0.35 ? 0.4 + (b.age / 0.35) * 0.75 : b.age < 0.5 ? 1.15 - ((b.age - 0.35) / 0.15) * 0.15 : 1;
          const bw = br * 2 * pop;
          const bh = br * 2.62 * pop;
          const bx = handX + (b.x * len) / 100;
          const by = handY + (b.y * len) / 100;
          ctx.save();
          ctx.translate(bx, by + br * 0.9);
          ctx.rotate(Math.atan2(b.x, -b.y) * 0.6);
          ctx.drawImage(scaled(spr, bw * dpr, bh * dpr)!, -bw / 2, -bh, bw, bh);
          ctx.restore();
        }
      }
      drawBits(ctx, s.bits, dt, A.star, A.glow);
      if (frames % 10 === 0) cv.dataset.me = `${w.x.toFixed(2)},${w.z.toFixed(1)},${w.v.toFixed(2)}`;
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
      pb.dispose();
    };
  }, [ready, n, goods, digests, voice, beat, leaveBooth]);

  const onDown = (e: RPointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    input.current.down = { id: e.pointerId, x: e.clientX, at: performance.now() / 1000 };
  };
  const onMove = (e: RPointerEvent) => {
    const d = input.current.down;
    if (d && d.id === e.pointerId) d.x = e.clientX;
  };
  const onUp = (e: RPointerEvent) => {
    const d = input.current.down;
    if (!d || d.id !== e.pointerId) return;
    input.current.down = null;
    st.current.stopped = false;
  };

  const wide = vp.w > vp.h * 1.1;
  const short = wide && vp.h < 560;
  const g = card ? goods[card.i] : null;
  const d = card ? digests[card.i] : null;
  const goodsBox = wide ? (short ? Math.min(vp.h * 0.34, 140) : Math.min(vp.w * 0.18, vp.h * 0.3, 220)) : Math.min(vp.w * 0.3, 132);
  // the card: upright a compact row at the top (the booth, its maker and you stay in view below it); sideways on the side
  // away from the booth
  const cardStyle = wide
    ? { top: '50%', transform: 'translateY(-50%)', ...(card?.side === 1 ? { left: 'calc(env(safe-area-inset-left) + 14px)' } : { right: 'calc(env(safe-area-inset-right) + 14px)' }), width: `min(${short ? 44 : 34}vw, 400px)` }
    : { left: '50%', top: 'calc(env(safe-area-inset-top) + 62px)', transform: 'translateX(-50%)', width: 'min(94vw, 440px)', zoom: Math.min(1.4, ov) };
  const cg = cut ? goods[cut.i] : null;
  const cd = cut ? digests[cut.i] : null;
  return (
    <div className="absolute inset-0" data-testid="show-walk" data-goods={n} data-met={met}>
      <style>{WALK_CSS}</style>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" style={{ touchAction: 'none' }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} data-testid="walk-canvas" />
      {!ready && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3" style={{ zIndex: 3, background: '#3a1f52' }} data-testid="show-load">
          <div className="h-14 w-14 animate-spin rounded-full border-4" style={{ borderColor: tint(URANUS, 0.25), borderTopColor: URANUS }} />
          <div className="text-sm text-white/90">さんぽの準備中…</div>
          <LoadProgress colour={URANUS} />
        </div>
      )}
      {/* the first moments: where to press, and what to do */}
      {ready && hint && (
        <>
          {!walked && (
            <div className="pointer-events-none absolute" style={{ left: '50%', top: '56%', zIndex: 4 }} aria-hidden>
              <span className="absolute left-0 top-0 block rounded-full border-4" style={{ width: 96, height: 96, borderColor: '#c04fa8', boxShadow: '0 0 0 3px rgba(255,255,255,.85), 0 0 18px rgba(192,79,168,.6)', transform: 'translate(-50%,-50%)', animation: 'uwRing 1.6s ease-out infinite' }} />
              <span className="absolute left-0 top-0 block rounded-full" style={{ width: 22, height: 22, background: '#c04fa8', boxShadow: '0 0 0 4px rgba(255,255,255,.9)', transform: 'translate(-50%,-50%)', animation: 'uwHint 1.6s ease-in-out infinite' }} />
            </div>
          )}
          <div className="pointer-events-none absolute left-0 right-0 px-4 text-center" style={{ top: 'calc(env(safe-area-inset-top) + 66px)', zIndex: 4, zoom: ov }}>
            <span className="inline-block rounded-full bg-[rgba(60,20,80,.62)] px-4 py-1.5 text-[clamp(12px,3.4vw,16px)] font-bold" style={{ animation: 'uwHint 2.2s ease-in-out infinite', border: `1px solid ${tint(URANUS, 0.7)}` }} data-testid="walk-hint">
              {!walked
                ? isFine()
                  ? '↑ をおしているあいだ歩くよ（長くおすと走る）'
                  : 'おしているあいだ歩くよ（長くおすと走る）'
                : isFine()
                  ? '← → でまがる。光るブースのそばへ行こう'
                  : '指の方へまがるよ。光るブースのそばへ行こう'}
            </span>
          </div>
        </>
      )}
      {/* you are a focus too: the cut-in keeps off you (it goes above you, at the top) */}
      <span aria-hidden className="pointer-events-none absolute bottom-0 left-[28%] right-[28%] block" style={{ top: wide ? '45%' : '58%' }} data-cut-focus="" />
      {/* a booth awake: its goods turning, its maker peeking, 〔みる〕 〔あるきつづける〕 */}
      {card && g && d && (
        <div key={`card-${card.k}`} className="absolute rounded-3xl p-3" style={{ ...cardStyle, zIndex: 5, background: 'rgba(48,20,70,.8)', border: `1.5px solid ${tint(d.colour, 0.85)}`, boxShadow: `0 0 28px ${tint(d.colour, 0.45)}`, opacity: card.out ? 0 : 1, pointerEvents: card.out ? 'none' : undefined, transition: 'opacity .35s', backdropFilter: 'blur(6px)' }} data-cut-focus="" data-testid="walk-card">
          <div className={`flex ${wide ? 'flex-col items-center text-center' : 'flex-row items-center text-left'} gap-3`} style={{ animation: 'uwCard .4s ease-out both' }}>
            <div className="relative shrink-0" style={{ width: goodsBox, height: goodsBox }}>
              <span className="absolute inset-0 block rounded-full" style={{ background: 'radial-gradient(circle, rgba(255,255,255,.95), rgba(255,236,250,.7) 55%, rgba(255,236,250,0) 72%)' }} />
              <span className="absolute inset-[6%] block" data-testid="walk-goods">
                <GalleryItem planet="uranus" work={g.work} w={goodsBox * 0.88} h={goodsBox * 0.88} turning />
              </span>
              {d.figure && <img src={d.figure} alt="" className="pointer-events-none absolute object-contain" style={{ height: goodsBox * 0.58, right: wide ? -goodsBox * 0.22 : -goodsBox * 0.06, bottom: -goodsBox * 0.04, transformOrigin: '50% 100%', animation: 'uwPeek .5s .15s cubic-bezier(.2,.9,.3,1.2) both, uwWave .7s .7s ease-in-out 3' }} draggable={false} />}
            </div>
            <div className={`flex min-w-0 flex-1 flex-col gap-1.5 ${wide ? 'w-full items-center' : 'items-start'}`}>
              <div className="max-w-full truncate rounded-full px-3 py-0.5 text-[12px] font-black tracking-widest" style={{ background: tint(d.colour, 0.3), color: '#fff' }}>
                {g.person.name} のブース
              </div>
              <div className="w-full" style={{ fontFamily: MAGIC_SERIF }}>
                {wide ? (
                  <FitText text={d.title} max={19} min={12} className="block text-center font-black" testId="walk-title" />
                ) : (
                  <div className="line-clamp-2 text-[16px] font-black leading-snug" style={{ wordBreak: 'keep-all', overflowWrap: 'anywhere' }} data-testid="walk-title">
                    {d.title}
                  </div>
                )}
                {d.price && <div className="text-[12px] font-black text-amber-200">{d.price}</div>}
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => onOpen(g)} className="min-h-[46px] rounded-full px-5 text-[15px] font-black" style={{ background: d.colour, color: INK, boxShadow: `0 0 18px ${tint(d.colour, 0.6)}` }} data-testid="walk-open">
                  みる
                </button>
                <button type="button" onClick={leaveBooth} className="min-h-[46px] rounded-full border border-white/45 bg-white/10 px-3.5 text-[13px] font-black" data-testid="walk-on">
                  あるきつづける
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* the cut-in names it (not on a phone on its side: no room — the card says it) */}
      {cut && cg && cd && !short && (
        <AnimeCutIn
          key={`cut-${cut.k}`}
          out={cut.out}
          name={cg.person.name}
          face={cd.figure}
          colour={cd.colour}
          words={`「${cd.title}」`}
          wordsKey={String(cut.k)}
          wordsRef={wordsRef}
          zoom={Math.min(ov, Math.max(0.6, vp.h / 700))}
          style={{ top: 'calc(env(safe-area-inset-top) + 60px)', left: 0, zIndex: 6 }}
          testId="walk-cut"
        />
      )}
      {/* everyone met: a ribbon for a moment (your bunch says the rest) */}
      {all !== null && (
        <div key={`all-${all}`} className="pointer-events-none absolute left-1/2 rounded-full px-5 py-1.5 text-[15px] font-black" style={{ top: 'calc(env(safe-area-inset-top) + 64px)', zIndex: 7, background: 'linear-gradient(90deg,#ffd6f2,#fff3a8,#c9f2ff)', color: INK, animation: 'uwRibbon 3.2s ease-out both', zoom: Math.min(1.3, ov) }} data-testid="walk-all">
          みんなに会えた！
        </div>
      )}
      {ready && !n && <div className="absolute inset-0 flex items-center justify-center text-sm text-white/85">まだグッズがないみたい</div>}
    </div>
  );
}
