/**
 * Uranus's ショー (client 2026-12-07): two ways to meet everyone's goods in the pastel candy world, built only from what each
 * member already has (their Uranus figure — them with balloons —, their member colour, their goods: the picture on its
 * mock-up, a resident's own cut-out goods, a cast member's voice saying it) and shared art (the fashion runway with its big
 * screen, the gacha corner, the capsule machine and its knob — public/planets/uranus-show). The capsules are drawn in code.
 * Goods are shown as their DIGEST: the item turning, its title and maker (its price when it has one); a tap / 〔みる〕
 * opens it over the whole screen in its maker's shop.
 *
 *  - ランウェイ (watch): a glamorous evening fashion show. Each maker's figure walks the catwalk towards you on the beat,
 *    stops at the front and poses — camera flashes burst, the crowd cheers — while the big screen behind switches from the
 *    live close-up to their goods, turning, with its title; the cut-in names it. Then they step off and the next one comes
 *    out. Hands-free; ← → skip; a tap opens the goods.
 *  - ガチャ (play): a big capsule machine. Turn its knob (drag round it, hold it, or the arrow keys): it clicks round
 *    against its ratchet, and after a full turn a capsule drops out, bounces and rolls to you. Tap it (or wait) and it
 *    pops open: someone's goods and their figure. 〔みる〕 opens it, 〔もう1回〕 turns again. No one comes twice until everyone
 *    has come once; the opened capsules line up on a little shelf (a collection, not a score).
 *
 * Everything here is pure (tested in uranusShow.test.ts); the screen is components/player/UranusShow.tsx.
 */
import type { HomeWork } from '@obolo/shared';
import type { HomePerson } from '@/lib/planetTemplate/people';

/**
 * client 2026-12-08: Uranus is the one planet you go round on foot — its 動かして遊ぶ is 風船さんぽ ('walk', the walk:
 * lib/player/uranusWalk.ts), and the gacha moved into the shops (opened there with `start="gacha"`, not in the picker).
 */
export type UranusShowMode = 'runway' | 'walk' | 'gacha';

/** the picker's two: 見て楽しむ first */
export const URANUS_SHOW_MODES: readonly { id: UranusShowMode; label: string; sub: string; blurb: string }[] = [
  { id: 'runway', label: 'ランウェイ', sub: '見て楽しむ', blurb: 'みんながランウェイを歩いてポーズ。うしろの大きな画面に、その人のグッズが映る' },
  { id: 'walk', label: '風船さんぽ', sub: '動かして遊ぶ', blurb: '風船を持って、ファッション通りをおさんぽ。ブースに近づくと、だれかのグッズが動き出す' },
];
/** every mode's name (the gacha too, opened from a shop) */
export const URANUS_MODE_LABEL: Record<UranusShowMode, string> = { runway: 'ランウェイ', walk: '風船さんぽ', gacha: 'ガチャ' };

/** what the home's objects ask for (the seat: watch, the balloons: play), or a mode by name → the mode */
export const uranusStartMode = (start: 'watch' | 'play' | UranusShowMode): UranusShowMode => (start === 'watch' ? 'runway' : start === 'play' ? 'walk' : start);

export const URANUS_SHOW_DIR = '/planets/uranus-show';
const P = (n: string) => `${URANUS_SHOW_DIR}/${n}.webp`;
export const URANUS_SHOW_PIC = {
  runway: P('runway'),
  runwayWide: P('runway-wide'),
  room: P('room'),
  roomWide: P('room-wide'),
  machine: P('machine'),
  knob: P('knob'),
  cardRunway: P('card-runway'),
  cardGacha: P('card-gacha'),
  /** 風船さんぽ's card (its pictures are public/planets/uranus-walk) */
  cardWalk: '/planets/uranus-walk/card-walk.webp',
  /** the warm sparkle at a camera flash / a capsule popping (shared with Pluto's shooting stars) */
  star: '/planets/pluto-show/star.webp',
} as const;

/** a box in a picture: left, top, width, height as fractions of the picture's width / height */
export type FracBox = readonly [number, number, number, number];

/**
 * where the pictures' key-coloured parts are (measured on export: scripts/show-modes/uranus-show-export.py writes
 * uranus-show/boxes.json) and where the catwalk runs (set by eye on the painted runways) — the fallbacks until it is read
 */
export interface RunwayBox {
  /** the big screen's display (the magenta square) */
  screen: FracBox;
  /** where a model steps out (the entrance, x / y of their feet) and where they stop at the front */
  from: readonly [number, number];
  to: readonly [number, number];
  /** a model's height there, as a share of the picture's height */
  farH: number;
  nearH: number;
  /** the picture's width / height */
  aspect: number;
}
export interface UranusBoxes {
  runway: RunwayBox;
  runwayWide: RunwayBox;
  /** the machine: the knob's socket (the magenta circle), the capsule exit (the green opening), its shape */
  machine: { knob: FracBox; exit: FracBox; aspect: number };
}
export const URANUS_BOXES: UranusBoxes = {
  runway: { screen: [0.3148, 0.1497, 0.3681, 0.1986], from: [0.5, 0.525], to: [0.5, 0.95], farH: 0.085, nearH: 0.36, aspect: 0.5625 },
  runwayWide: { screen: [0.4023, 0.0625, 0.1966, 0.2836], from: [0.5, 0.6], to: [0.5, 0.985], farH: 0.12, nearH: 0.5, aspect: 1.7778 },
  machine: { knob: [0.3756, 0.5848, 0.2487, 0.1301], exit: [0.3575, 0.7579, 0.285, 0.114], aspect: 0.5178 },
};

/** a goods in the show */
export interface ShowGoods {
  person: HomePerson;
  work: HomeWork;
}

/** each person's goods (newest first, up to `per` each), interleaved person by person in the home's order, at most `max` */
export function showGoods(people: readonly HomePerson[], per = 1, max = 14): ShowGoods[] {
  const lists: ShowGoods[][] = [];
  const seen = new Set<string>();
  for (const p of people) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    const ws = p.works.slice(0, per);
    if (ws.length) lists.push(ws.map((work) => ({ person: p, work })));
  }
  const out: ShowGoods[] = [];
  for (let r = 0; r < per; r++) for (const l of lists) if (l[r] && out.length < max) out.push(l[r]);
  return out;
}

/** the next / previous index (wraps) */
export const stepOf = (i: number, d: number, n: number) => (n <= 0 ? 0 : (((i + d) % n) + n) % n);

/** a stable 0..1 from an integer */
export function hash01(i: number): number {
  let x = (i | 0) ^ 0x2545f491;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const easeOut = (p: number) => 1 - Math.pow(1 - clamp(p, 0, 1), 3);
const easeInOut = (p: number) => {
  const x = clamp(p, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

/**
 * A picture laid like CSS object-fit: cover — its drawn size and where its top-left is — with `ax`, `ay` the share of the
 * overflow kept on the left / top (0.5: centred). A picture point (fx, fy) is then at (x + fx × w, y + fy × h).
 */
export function coverMap(W: number, H: number, aspect: number, ax = 0.5, ay = 0.5): { w: number; h: number; x: number; y: number } {
  const k = Math.max(W / aspect, H);
  const h = k;
  const w = k * aspect;
  return { w, h, x: (W - w) * ax, y: (H - h) * ay };
}

/**
 * where the runway picture is kept when it is cut: upright the screen near the top must stay in view (an iPad cuts the
 * top and bottom); sideways centred, but a phone on its side (short) keeps the top so the screen is not under the bar
 */
export const runwayAnchorY = (W: number, H: number) => (W > H * 1.05 ? (H < 520 ? 0.08 : 0.5) : 0.3);

// ── ランウェイ ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * a model's turn (seconds): they walk out from the entrance to the front (`walk`), pose there while their goods is on the
 * big screen (`pose`, a little longer for a cast member who says its name), and step off to the side (`leave`); the next
 * one steps out `overlap` before the last has gone. `cut`: the cut-in's time before it slides away. `flash`: when the
 * flashes burst (after they stop).
 */
export const RUNWAY = { walk: 4.6, pose: 6.4, leave: 1.3, overlap: 0.55, cut: 2.8, flash: 0.15 } as const;

export type RunwayPhase = 'walk' | 'pose' | 'leave';

/** the phase a model is in `t` seconds into their turn; 'done' after they have gone */
export function runwayPhaseAt(t: number, pose: number = RUNWAY.pose): { phase: RunwayPhase | 'done'; p: number } {
  const seq: [RunwayPhase, number][] = [
    ['walk', RUNWAY.walk],
    ['pose', pose],
    ['leave', RUNWAY.leave],
  ];
  let at = Math.max(0, t);
  for (const [ph, d] of seq) {
    if (at < d) return { phase: ph, p: at / d };
    at -= d;
  }
  return { phase: 'done', p: 1 };
}

/** the whole turn until the next one steps out */
export const runwayTurn = (pose: number = RUNWAY.pose) => RUNWAY.walk + pose + RUNWAY.leave - RUNWAY.overlap;

/**
 * Walking towards you in perspective: `u` 0 (at the entrance) … 1 (at the front) of the walk's distance. The model's
 * height and feet follow the depth (1/z), so they speed up on the screen as they come near, as a real catwalk looks.
 * Returns the feet's screen point and the height, from the entrance / front points and heights on the screen.
 */
export function walkAt(u: number, from: readonly [number, number], to: readonly [number, number], farH: number, nearH: number): { x: number; y: number; h: number } {
  const r = farH / Math.max(1e-6, nearH);
  // depth from far (1/r) to near (1): even steps in depth
  const zF = 1 / r;
  const z = zF + (1 - zF) * clamp(u, 0, 1);
  const k = 1 / z; // r … 1
  const q = (k - r) / Math.max(1e-6, 1 - r); // 0 … 1 on the screen
  return { x: from[0] + (to[0] - from[0]) * q, y: from[1] + (to[1] - from[1]) * q, h: farH + (nearH - farH) * q };
}

/**
 * the step on the beat: `beat` the beat's phase (whole beats since the downbeat). One step per beat: the body rises
 * between footfalls (0 on the beat, 1 mid-step) and sways side to side every two beats
 */
export function stepBob(beat: number): { lift: number; sway: number } {
  const f = beat - Math.floor(beat);
  return { lift: Math.sin(f * Math.PI), sway: Math.sin(beat * Math.PI) };
}

/**
 * A model's place over the turn: `u` along the catwalk, `side` −1 … 1 how far they have stepped off sideways (leaving),
 * `spin` 0 … 1 their turn on the spot while posing (once round, mirrored half way), `hop` 0 … 1 the little jump into the
 * pose, `fade` how visible they are.
 */
export function modelPose(phase: RunwayPhase | 'done', p: number, poseLen: number, leaveSide: 1 | -1): { u: number; side: number; spin: number; hop: number; fade: number; walking: boolean } {
  if (phase === 'walk') return { u: p, side: 0, spin: 0, hop: 0, fade: clamp(p * 6, 0, 1), walking: true };
  if (phase === 'pose') {
    const t = p * poseLen;
    // a hop into the pose, then a twirl a little later, then still
    const hop = t < 0.45 ? Math.sin((t / 0.45) * Math.PI) : 0;
    const spin = t > 1.6 && t < 2.5 ? easeInOut((t - 1.6) / 0.9) : t >= 2.5 ? 1 : 0;
    return { u: 1, side: 0, spin, hop, fade: 1, walking: false };
  }
  if (phase === 'leave') return { u: 1, side: leaveSide * easeOut(p) * 1.15, spin: 1, hop: 0, fade: 1 - clamp((p - 0.55) / 0.45, 0, 1), walking: true };
  return { u: 1, side: leaveSide * 1.2, spin: 1, hop: 0, fade: 0, walking: false };
}

/** the twirl seen from the front: the picture's width squeezes through 0 and comes back mirrored half way round */
export const spinScaleX = (spin: number) => Math.cos(spin * Math.PI * 2);

/** how long a model poses: a cast member's voice saying its name keeps them a moment longer */
export const poseStay = (voiced: boolean) => (voiced ? RUNWAY.pose + 0.8 : RUNWAY.pose);

/**
 * the camera flashes at the pose: a burst of `n` flashes from the audience in the first moments, then a few now and then;
 * returns the flashes that fire between t0 and t1 (seconds into the pose) as [x 0..1 across, y 0..1 down the seats]
 */
export function flashesIn(t0: number, t1: number, seed: number): [number, number][] {
  const out: [number, number][] = [];
  const times: number[] = [];
  for (let i = 0; i < 14; i++) times.push(RUNWAY.flash + hash01(seed * 31 + i) * 0.9);
  for (let i = 0; i < 6; i++) times.push(1.4 + i * 0.75 + hash01(seed * 17 + i) * 0.5);
  times.forEach((t, i) => {
    if (t >= t0 && t < t1) {
      const left = hash01(seed * 7 + i * 3) < 0.5;
      out.push([left ? 0.03 + hash01(seed + i * 5) * 0.3 : 0.67 + hash01(seed + i * 5) * 0.3, 0.45 + hash01(seed * 3 + i * 11) * 0.5]);
    }
  });
  return out;
}

// ── ガチャ ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The knob: it turns one way only (a ratchet), clicks at each of its `detents`, and a full turn (`drop` radians since the
 * last capsule) lets a capsule fall. It has weight: a flick keeps it going and it slows by `friction`; held, it is driven
 * at `hold` rad/s; slow, it settles into the nearest detent. The last eighth of a turn is stiffer (`stiff`), so the drop
 * comes with a satisfying give.
 */
export const KNOB = { detents: 8, drop: Math.PI * 2, friction: 3.2, hold: 5.2, max: 12, settle: 9, stiff: 0.55 } as const;

export interface Knob {
  /** its angle (radians, only grows) */
  a: number;
  /** its speed (rad/s, never below 0) */
  w: number;
  /** the angle at the last capsule */
  base: number;
}

export const newKnob = (): Knob => ({ a: 0, w: 0, base: 0 });

/**
 * A step of the knob. `drive`: null (let go), a speed it is held at (rad/s, hold / keys), or `{ to }` an angle the finger
 * has dragged it to (only forwards counts). Returns the new knob, how many detent clicks it passed, and whether a full turn
 * since the last capsule was just reached (`dropped`: then the turn counts from there).
 */
export function stepKnob(k: Knob, drive: null | number | { to: number }, dt: number): { knob: Knob; clicks: number; dropped: boolean } {
  const det = (Math.PI * 2) / KNOB.detents;
  let { a, w } = k;
  const into = (a - k.base) / KNOB.drop; // 0 … 1 through this turn
  const stiff = into > 1 - 1 / KNOB.detents ? KNOB.stiff : 1;
  if (drive && typeof drive === 'object') {
    const d = Math.max(0, drive.to - a) * stiff;
    const nw = dt > 0 ? d / dt : 0;
    w = clamp(w + (nw - w) * Math.min(1, dt * 18), 0, KNOB.max);
    a += Math.min(d, KNOB.max * dt);
  } else if (typeof drive === 'number') {
    w += (drive * stiff - w) * Math.min(1, dt * 6);
    a += Math.max(0, w) * dt;
  } else {
    w *= Math.exp(-KNOB.friction * dt);
    if (w < 1.1) {
      // slow: it settles forwards into the next detent (a ratchet never goes back), never past it
      const next = Math.ceil((a - 1e-6) / det) * det;
      const gap = next - a;
      w = Math.max(w, Math.min(KNOB.settle * gap, 2.5));
      a = Math.min(next, a + w * dt);
      if (next - a < 0.004) {
        a = next;
        w = 0;
      }
    } else a += w * dt;
  }
  w = clamp(w, 0, KNOB.max);
  const clicks = Math.max(0, Math.floor(a / det + 1e-6) - Math.floor(k.a / det + 1e-6));
  const dropped = a - k.base >= KNOB.drop - 1e-6;
  return { knob: { a, w, base: dropped ? k.base + KNOB.drop : k.base }, clicks, dropped };
}

/**
 * The finger dragging round the knob: the angle it has swept clockwise between two points (as seen around the knob's
 * centre), the wrap at ±π handled; counter-clockwise gives a negative number (the ratchet ignores it).
 */
export function sweep(cx: number, cy: number, x0: number, y0: number, x1: number, y1: number): number {
  const a0 = Math.atan2(y0 - cy, x0 - cx);
  const a1 = Math.atan2(y1 - cy, x1 - cx);
  let d = a1 - a0;
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  // too close to the middle: the angle jumps about — ignore
  if (Math.hypot(x1 - cx, y1 - cy) < 6) return 0;
  return d;
}

/** the order capsules come in: everyone once in a shuffled order, then shuffled again (never the same one twice in a row) */
export function deckOrder(n: number, round: number, last: number | null = null): number[] {
  const out = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(hash01(round * 977 + i * 13 + 7) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  if (n > 1 && last !== null && out[0] === last) [out[0], out[1]] = [out[1], out[0]];
  return out;
}

/** the capsule: where it is on the screen (px), its height above where it rolls, its speeds, its turn */
export interface Capsule {
  x: number;
  /** how high above the floor (px, ≥ 0) */
  y: number;
  vx: number;
  vy: number;
  /** its roll (radians) */
  rot: number;
  /** 0 … 1 how far it has come forwards from the machine's foot to the front */
  fwd: number;
  bounces: number;
  /** resting (it has stopped rolling) */
  still: boolean;
}

export const CAPSULE = { g: 2600, bounce: 0.42, roll: 2.2, fwd: 0.85 } as const;

/** a capsule just out of the exit: dropping with a little push to one side */
export const dropCapsule = (x: number, h: number, side: number): Capsule => ({ x, y: h, vx: side * 90, vy: -120, rot: 0, fwd: 0, bounces: 0, still: false });

/**
 * A step of the capsule: it falls, bounces lower each time, rolls towards `toX` (the middle in front) and comes forwards;
 * `r` its radius (its roll follows how far it moved). Still once it has stopped bouncing and rolling.
 */
export function stepCapsule(c: Capsule, dt: number, toX: number, r: number): { cap: Capsule; bounced: number } {
  if (c.still) return { cap: c, bounced: 0 };
  let { x, y, vx, vy, rot, fwd, bounces } = c;
  vy -= CAPSULE.g * dt;
  y += vy * dt;
  let bounced = 0;
  if (y <= 0) {
    y = 0;
    if (Math.abs(vy) > 160) {
      bounced = Math.min(1, Math.abs(vy) / 1400);
      vy = -vy * CAPSULE.bounce;
      bounces++;
    } else vy = 0;
  }
  // rolling towards the middle, slowing
  vx += (toX - x) * 3.2 * dt;
  vx *= Math.exp(-CAPSULE.roll * dt);
  x += vx * dt;
  rot += (vx * dt) / Math.max(1, r);
  fwd = Math.min(1, fwd + CAPSULE.fwd * dt * (1 - fwd * 0.6));
  const still = y === 0 && vy === 0 && Math.abs(vx) < 6 && Math.abs(toX - x) < 6 && fwd > 0.97;
  return { cap: { x, y, vx, vy, rot, fwd: still ? 1 : fwd, bounces, still }, bounced };
}

/** a capsule's two colours from its maker's colour: the coloured bottom and a pale top of the same hue */
export function capsuleColours(hex: string): { bottom: string; top: string; band: string } {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0xff9ad5;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const mix = (t: number) => `rgb(${Math.round(r + (255 - r) * t)},${Math.round(g + (255 - g) * t)},${Math.round(b + (255 - b) * t)})`;
  return { bottom: `rgb(${r},${g},${b})`, top: mix(0.78), band: mix(0.45) };
}

/** the machine on the screen: upright in the lower middle, sideways a little left of the middle (the card on the right) */
export function machineLayout(W: number, H: number, aspect: number): { w: number; h: number; x: number; y: number; wide: boolean } {
  const wide = W > H * 1.1;
  const h = wide ? Math.min(H * 0.8, (W * 0.42) / aspect) : Math.min(H * 0.6, (W * 0.8) / aspect);
  const w = h * aspect;
  const cx = wide ? W * 0.34 : W * 0.5;
  const bottom = wide ? H * 0.94 : H * 0.8;
  return { w, h, x: cx - w / 2, y: bottom - h, wide };
}
