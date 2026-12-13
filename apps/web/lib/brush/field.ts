/**
 * The brush particles (client 2026-12-13): white painted sprites, tinted per planet, scattered by code.
 * Pure state and maths (no DOM) so it is tested on its own; components/brush/BrushLayer.tsx draws it on one canvas.
 *
 * Emitters and bursts:
 *  - trail(x, y)            a moving thing leaves painted strokes and flecks behind it (call it every frame with its position)
 *  - streaks / motes        continuous: painted speed strokes rushing out from a vanishing point; motes drifting one way
 *  - glitter(x, y)          a burst of painted glints and stars (the pouch, a purchase)
 *  - bloom(x, y)            an ink bloom spreading at a point (a pick, a lane change)
 *  - stroke(x1, y1, x2, y2) one long painted stroke laid from A to B, drawn on from its tip like a dragged brush
 * client 2026-12-13 (2): nothing long or big appears all at once. A long stroke is drawn on from one end (reveal), a ring
 * is drawn round its centre (arc), and a big effect's parts start one after another (delay): rays fan one by one, the
 * glyph circle is traced round, bursts radiate outward over time. Small motes and glitter still pop as before.
 * client 2026-12-13 (4): nothing big is one sprite scaled up. A sprite is only ever scaled uniformly (and the layer caps it at
 * MAX_SPRITE_SCALE so it stays crisp); a long stroke, a ray, a halo, a glyph ring or a bloom is a CHAIN or CLUSTER of small
 * strokes and dabs laid along its shape one after another (Van Gogh-like), so appearing and leaving stay rich.
 * A density cap keeps the canvas cheap; reduced motion turns every continuous emitter off and makes bursts a still fade.
 */
import type { BrushKind } from './atlas';
import { MOOD_INKS, type BrushPalette } from './palette';

export type BrushComp = 'source-over' | 'lighter';

export interface BrushParticle {
  frame: string;
  colour: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** how much of the speed is kept each second (1: no drag) */
  keep: number;
  rot: number;
  vr: number;
  /** the sprite's drawn width in CSS px at birth, and how much it grows per second (x times) */
  size: number;
  grow: number;
  alpha: number;
  /** seconds to fade in and out, inside life */
  fadeIn: number;
  fadeOut: number;
  life: number;
  age: number;
  comp: BrushComp;
  /** 0: centred; 1: drawn from its right end (a trail's head sits on the mover) */
  anchor: number;
  /** a twinkle: alpha flickers this many times a second */
  twinkle: number;
  /** client 2026-12-13 (2): drawn on along its long axis over this many seconds, like a dragged brush (0: all at once) */
  reveal: number;
  /** which end the brush starts at: 0 = the sprite's left end (or its bottom, for an upright sprite), 1 = the other end */
  revealFrom: number;
  /** drawn round its centre over this many seconds — a glyph circle traced, a halo swept (0: all at once) */
  arc: number;
  /** where the arc starts, in the sprite's own turn (radians; 0 = to the right, -π/2 = the top) */
  arcStart: number;
  /** seconds before it starts at all (a big effect's parts unfold one after another) */
  delay: number;
  /** client 2026-12-13 (3): this part's own bristle pattern (0 → 1) — the ragged head of a drawn-on stroke differs per stroke */
  seed?: number;
}

export interface MotesOpts {
  /** drift direction in radians (0 = to the right, -π/2 = up) */
  dir: number;
  /** motes per second */
  rate: number;
  /** px per second */
  speed?: number;
}

export interface StreaksOpts {
  /** where the strokes come from (CSS px) — the point the travel heads towards */
  vanish: { x: number; y: number };
  /** strokes per second */
  rate: number;
}

/** client 2026-12-13 (4): big effects are built from many small strokes now, so the cap is higher (each is a plain drawImage) */
export const BRUSH_MAX = 420;

/** ease out (cubic): quick at first, settling — how a dragged brush slows at the end of a stroke */
export const easeOut = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);

/** the mood presets (client 2026-12-13), named so any screen can ask for one: field.preset('magic.cast', x, y) */
export const BRUSH_PRESETS = [
  'mystic.aura',
  'mystic.veil',
  'magic.cast',
  'magic.trail',
  'divine.descend',
  'divine.halo',
  // the world's moving elements in the brush touch (client 2026-12-13): each call is one beat — a scene repeats it
  'water.fall',
  'water.ripple',
  'fire.flame',
  'ember.rise',
  'sky.cloud',
  'star.sparkle',
  'light.ray',
  'light.arc',
  'mist.veil',
  'weather.rain',
  'weather.snow',
  'aurora.ribbon',
  // client 2026-12-13 (月：キラキラ): bright glints drifting down from above, twinkling as they fall
  'glitter.fall',
  // client 2026-12-13 (ホームの魔法は光ではなく墨と筆で): ink magic for the homes — in the member's or planet's colour
  // (preset's 5th argument): a brush-painted circle under a member, ink plumes rising like an aura, strokes dancing round
  // a figure, a splat where a kororin lands, an arc trailing a jump, a dab off a wingtip, a wake behind a glider, a small
  // ink swirl, dry-brush flecks drifting down
  'ink.circle',
  'ink.aura',
  'ink.dance',
  'ink.splat',
  'ink.arc',
  'ink.dab',
  'ink.wake',
  'ink.swirl',
  'ink.fleck',
  // client 2026-12-13 (ホーム第3弾：細かいキラキラの筆の点を重ねて): marks built of many tiny dabs, in a SET of colours (the
  // planet's, a little of the member's): an arc or ring of dabs (orbits, circles, ripples — `opts` gives the arc), a few
  // tiny twinkling dabs, a small cloud puff, dabs flung out from a point (a wing's flap), a thick round pastel dot
  'ink.dabs',
  'ink.glint',
  'ink.puff',
  'ink.burst',
  'ink.dot',
] as const;
/** an ink mark's colour: one colour, or a set to pick from dab by dab */
export type InkColour = string | readonly string[];

/** the shape of the dab marks (ink.dabs / ink.burst …), all optional */
export interface InkOpts {
  /** ink.dabs: where the arc starts (radians; 0 = right, π/2 = the near side, below the centre) and how far it runs */
  a0?: number;
  sweep?: number;
  /** the ellipse's height radius in px (default size × 0.3) */
  ry?: number;
  /** seconds over which the dabs appear one after another (default 0.6) */
  dur?: number;
  /** seconds before the first dab */
  delay?: number;
  /** one dab's size in px */
  dab?: number;
  /** how many dabs */
  n?: number;
  /** px/s each dab moves outward from the centre (a ring opening) */
  spread?: number;
  /** px/s every dab drifts (rising: negative) */
  vy?: number;
  vx?: number;
  /** seconds a dab stays before it fades */
  hold?: number;
  /** ink.burst: the direction (radians) and the cone's width */
  dir?: number;
  cone?: number;
  /** the dabs glow (added light — on dark water or night), not paint */
  glow?: boolean;
}
export type BrushPreset = (typeof BRUSH_PRESETS)[number];

/** a small seeded random (mulberry32): the same seed gives the same scatter */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class BrushField {
  particles: BrushParticle[] = [];
  w = 390;
  h = 844;
  reduced = false;
  palette: BrushPalette;
  max: number;
  private frames: Partial<Record<BrushKind, string[]>> = {};
  private rnd: () => number;
  private motesOpts: MotesOpts | null = null;
  private streaksOpts: StreaksOpts | null = null;
  private moteDebt = 0;
  private streakDebt = 0;
  private lastTrail: { x: number; y: number } | null = null;

  constructor(palette: BrushPalette, opts: { seed?: number; max?: number } = {}) {
    this.palette = palette;
    this.rnd = seeded(opts.seed ?? 8);
    this.max = opts.max ?? BRUSH_MAX;
  }

  setFrames(byKind: Partial<Record<BrushKind, string[]>>) {
    this.frames = byKind;
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
  }

  /** anything to draw or about to be (the canvas's loop sleeps otherwise) */
  get busy() {
    return this.particles.length > 0 || (!this.reduced && (!!this.motesOpts || !!this.streaksOpts));
  }

  private r(a: number, b: number) {
    return a + (b - a) * this.rnd();
  }

  private pick(...kinds: BrushKind[]) {
    const names = kinds.flatMap((k) => this.frames[k] ?? []);
    return names.length ? names[Math.floor(this.rnd() * names.length)] : null;
  }

  private add(p: Omit<BrushParticle, 'age'>, priority = false) {
    if (this.particles.length >= this.max) {
      if (!priority) return false;
      // a burst the member caused wins over the oldest ambient mote or streak
      const i = this.particles.findIndex((q) => q.fadeOut >= 0.4);
      this.particles.splice(i < 0 ? 0 : i, 1);
    }
    // prefers-reduced-motion: no draw-on, no tracing, no unfolding — the part simply fades in and out
    this.particles.push(this.reduced ? { ...p, reveal: 0, arc: 0, delay: 0, age: 0 } : { ...p, age: 0 });
    return true;
  }

  private base(frame: string, colour: string): Omit<BrushParticle, 'age'> {
    return { frame, colour, x: 0, y: 0, vx: 0, vy: 0, keep: 1, rot: 0, vr: 0, size: 40, grow: 0, alpha: 1, fadeIn: 0.1, fadeOut: 0.3, life: 1, comp: 'source-over', anchor: 0, twinkle: 0, reveal: 0, revealFrom: 0, arc: 0, arcStart: -Math.PI / 2, delay: 0, seed: this.rnd() };
  }

  /** continuous painted speed strokes from a vanishing point (null: off) */
  streaks(o: StreaksOpts | null) {
    this.streaksOpts = o;
  }

  /** continuous drifting paint motes (null: off) */
  motes(o: MotesOpts | null) {
    this.motesOpts = o;
  }

  /** a moving thing at (x, y): painted strokes and flecks left behind it, spaced by distance travelled */
  trail(x: number, y: number, colour = this.palette.light) {
    if (this.reduced) return;
    const last = this.lastTrail;
    this.lastTrail = { x, y };
    if (!last) return;
    const dx = x - last.x;
    const dy = y - last.y;
    const d = Math.hypot(dx, dy);
    if (d < 14) {
      this.lastTrail = last;
      return;
    }
    const ang = Math.atan2(dy, dx);
    const f = this.pick('trail', 'thin', 'dry');
    if (f)
      this.add({
        ...this.base(f, colour),
        x,
        y,
        vx: -dx * 0.6,
        vy: -dy * 0.6,
        keep: 0.2,
        rot: ang,
        size: Math.min(260, 90 + d * 3),
        alpha: 0.85,
        fadeIn: 0.04,
        fadeOut: 0.45,
        life: 0.55,
        anchor: 1,
        reveal: 0.12,
      });
    if (this.rnd() < 0.5) {
      const m = this.pick('mote', 'glitter');
      if (m) this.add({ ...this.base(m, this.palette.glow), x: x + this.r(-8, 8), y: y + this.r(-8, 8), vx: -dx * this.r(0.5, 1.4), vy: -dy * this.r(0.5, 1.4) + this.r(-20, 20), keep: 0.35, size: this.r(6, 14), alpha: 0.9, fadeIn: 0.05, fadeOut: 0.5, life: this.r(0.6, 1), comp: 'lighter' });
    }
  }

  /** forget the last trail point (the mover jumped) */
  trailBreak() {
    this.lastTrail = null;
  }

  /** one long painted stroke laid from (x1, y1) to (x2, y2), drawn on from its tip like a dragged brush, with a few glints
   *  following the brush's head; it fades from the tail after (a stroke across a title, under a word, over a button) */
  stroke(x1: number, y1: number, x2: number, y2: number, o: { colour?: string; seconds?: number; kind?: BrushKind; glints?: boolean } = {}) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 4) return;
    const dur = o.seconds ?? Math.min(0.9, 0.25 + len / 900);
    const ang = Math.atan2(y2 - y1, x2 - x1);
    // client 2026-12-13 (4): a long stroke is a chain of overlapping shorter strokes laid one after another along the line
    // (each drawn on from its own ragged tip), never one sprite stretched to the whole length
    const seg = Math.max(70, Math.min(170, len / 2.2));
    const n = Math.max(1, Math.ceil(len / (seg * 0.72)));
    const colour = o.colour ?? this.palette.light;
    this.chain((u) => ({ x: x1 + (x2 - x1) * u, y: y1 + (y2 - y1) * u, a: ang }), n, { kinds: [o.kind ?? 'bold', 'mid'], colour: () => colour, size: [seg * 0.95, seg * 1.15], dur, hold: 0.45, fadeOut: 0.55, alpha: 0.95, jitter: seg * 0.06, turn: 0.07 });
    if (o.glints === false) return;
    // glints riding the brush's head: each appears where the head is at that moment
    for (const k of [0.2, 0.45, 0.7, 0.92]) {
      const g = this.pick('glitter', 'star');
      if (!g) break;
      this.add({ ...this.base(g, this.palette.glow), x: x1 + (x2 - x1) * k + this.r(-6, 6), y: y1 + (y2 - y1) * k + this.r(-6, 6), vy: this.r(-24, -8), size: this.r(8, 16), alpha: 1, fadeIn: 0.03, fadeOut: 0.45, life: this.r(0.6, 0.9), comp: 'lighter', twinkle: this.r(4, 7), delay: dur * k }, true);
    }
  }

  /**
   * client 2026-12-13 (4): a shape painted as a chain of small strokes laid one after another along it. at(u) gives the
   * place and direction at u (0 → 1 along the shape); n strokes, the first starting now and the last starting at `dur`
   * (plus `delay`); each is drawn on from its own tip in the shape's direction, held, then fades — in the same order, so
   * the shape also leaves from where it began. Every stroke is the sprite at its own size (no stretching).
   */
  chain(
    at: (u: number) => { x: number; y: number; a: number },
    n: number,
    o: { kinds: BrushKind[]; colour: (i: number) => string; size: [number, number]; dur: number; delay?: number; hold?: number; fadeOut?: number; alpha?: number; comp?: BrushComp; jitter?: number; turn?: number; reveal?: number; twinkle?: number; vx?: number; vy?: number },
  ) {
    for (let i = 0; i < n; i++) {
      const u = n === 1 ? 0.5 : i / (n - 1);
      const f = this.pick(...o.kinds);
      if (!f) return;
      const p = at(u);
      const j = o.jitter ?? 0;
      const reveal = o.reveal ?? Math.max(0.08, Math.min(0.3, (o.dur / Math.max(1, n)) * 2.4));
      const hold = o.hold ?? 0.5;
      const fadeOut = o.fadeOut ?? 0.5;
      this.add(
        {
          ...this.base(f, o.colour(i)),
          x: p.x + this.r(-j, j),
          y: p.y + this.r(-j, j),
          vx: this.reduced ? 0 : (o.vx ?? 0),
          vy: this.reduced ? 0 : (o.vy ?? 0),
          rot: p.a + this.r(-(o.turn ?? 0.1), o.turn ?? 0.1),
          size: this.r(o.size[0], o.size[1]),
          alpha: o.alpha ?? 0.9,
          fadeIn: 0.03,
          fadeOut,
          life: reveal + hold + fadeOut,
          comp: o.comp ?? 'source-over',
          twinkle: this.reduced ? 0 : (o.twinkle ?? 0),
          reveal,
          delay: (o.delay ?? 0) + o.dur * easeOut(u) * 0.999,
        },
        true,
      );
    }
  }

  /** a chain round an ellipse arc (centre, radii, from angle a0 through `sweep` radians), each stroke tangent to it */
  private arcChain(x: number, y: number, rx: number, ry: number, a0: number, sweep: number, n: number, o: Parameters<BrushField['chain']>[2]) {
    this.chain(
      (u) => {
        const a = a0 + sweep * u;
        // the tangent of the ellipse at a, in the direction of travel
        const tx = -Math.sin(a) * rx * Math.sign(sweep || 1);
        const ty = Math.cos(a) * ry * Math.sign(sweep || 1);
        return { x: x + Math.cos(a) * rx, y: y + Math.sin(a) * ry, a: Math.atan2(ty, tx) };
      },
      n,
      o,
    );
  }

  /**
   * client 2026-12-13 (5): a spiral painted from its OUTER tip curling inward — a chain of small strokes along the curve,
   * each tangent to it and drawn on from its own ragged, rounded head, so the swirl grows along its path (never one sprite
   * popping in). It leaves in the same order: the outer tip lifts first, the curl last. turns: how many times it winds;
   * dir: 1 clockwise, -1 counter-clockwise (screen space).
   */
  spiralChain(cx: number, cy: number, rOut: number, rIn: number, a0: number, turns: number, dir: 1 | -1, n: number, o: Parameters<BrushField['chain']>[2]) {
    const sweep = dir * turns * Math.PI * 2;
    this.chain(
      (u) => {
        const a = a0 + sweep * u;
        const rr = rOut + (rIn - rOut) * u;
        // the tangent of r(a) = rOut + (rIn - rOut) * (a - a0) / sweep, in the direction of travel
        const dr = (rIn - rOut) / (sweep || 1);
        const tx = (dr * Math.cos(a) - rr * Math.sin(a)) * Math.sign(sweep || 1);
        const ty = (dr * Math.sin(a) + rr * Math.cos(a)) * Math.sign(sweep || 1);
        return { x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr, a: Math.atan2(ty, tx) };
      },
      n,
      o,
    );
  }

  /** a burst of painted glints and four-point stars */
  glitter(x: number, y: number, n = 14) {
    const still = this.reduced;
    for (let i = 0; i < n; i++) {
      const star = i % 4 === 0;
      const f = star ? this.pick('star', 'glitter') : this.pick('glitter', 'mote');
      if (!f) return;
      const a = this.r(0, Math.PI * 2);
      const v = still ? 0 : this.r(40, 160);
      this.add(
        {
          ...this.base(f, this.palette.glow),
          x: x + (still ? this.r(-30, 30) : 0),
          y: y + (still ? this.r(-30, 30) : 0),
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - (still ? 0 : 30),
          keep: 0.15,
          rot: this.r(-0.4, 0.4),
          vr: still ? 0 : this.r(-1.5, 1.5),
          size: star ? this.r(22, 40) : this.r(10, 20),
          alpha: 1,
          fadeIn: 0.05,
          fadeOut: 0.5,
          life: still ? 0.9 : this.r(0.7, 1.2),
          comp: 'lighter',
          twinkle: star && !still ? this.r(5, 9) : 0,
        },
        true,
      );
    }
  }

  /** an ink bloom spreading at a point: client 2026-12-13 (4) — a cluster of small knife and dry dabs laid outward from the
   *  centre one after another (the nearest first), turned round the point like petals, never one sprite scaled up */
  bloom(x: number, y: number, size = 180, colour = this.palette.light) {
    const n = Math.round(Math.max(6, Math.min(16, size / 14)));
    const a0 = this.r(0, Math.PI * 2);
    for (let i = 0; i < n; i++) {
      const f = this.pick('knife', 'dry', 'mid');
      if (!f) break;
      const k = i / n;
      const a = a0 + i * 2.39996;
      const d = size * 0.5 * Math.sqrt(k + 0.04);
      const vo = this.reduced ? 0 : 26 + 40 * k;
      this.add(
        {
          ...this.base(f, i % 3 === 2 ? this.palette.shade : colour),
          x: x + Math.cos(a) * d,
          y: y + Math.sin(a) * d,
          vx: Math.cos(a) * vo,
          vy: Math.sin(a) * vo,
          keep: 0.2,
          // each dab lies across the radius, like ink pushed outward
          rot: a + Math.PI / 2 + this.r(-0.3, 0.3),
          size: size * this.r(0.32, 0.46) * (1 - k * 0.35),
          alpha: 0.78,
          fadeIn: 0.04,
          fadeOut: 0.5,
          life: 0.9 - k * 0.2,
          reveal: 0.16,
          delay: k * 0.22,
        },
        true,
      );
    }
    if (this.reduced) return;
    for (let i = 0; i < 6; i++) {
      const m = this.pick('mote');
      if (!m) break;
      const a = this.r(0, Math.PI * 2);
      const v = this.r(60, 180);
      this.add({ ...this.base(m, this.palette.accent), x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, keep: 0.1, size: this.r(5, 12), alpha: 0.9, fadeIn: 0.03, fadeOut: 0.4, life: this.r(0.5, 0.9), delay: 0.1 }, true);
    }
  }

  /** a mood preset at (x, y); size is the effect's rough radius in CSS px */
  preset(name: BrushPreset, x: number, y: number, size = 120, colour?: InkColour, opts?: InkOpts) {
    if (name.startsWith('ink.')) return this.ink(name, x, y, size, colour, opts);
    if (name === 'mystic.aura') return this.mysticAura(x, y, size);
    if (name === 'mystic.veil') return this.mysticVeil();
    if (name === 'magic.cast') return this.magicCast(x, y, size);
    if (name === 'magic.trail') return this.magicTrail(x, y, size);
    if (name === 'divine.descend') return this.divineDescend(x, y, size);
    if (name === 'divine.halo') return this.divineHalo(x, y, size);
    return this.element(name, x, y, size);
  }

  /**
   * client 2026-12-13 (ホームの動く部分も筆のエフェクトで): the world's moving elements drawn in the brush touch, one beat per
   * call (a scene repeats them on its own rhythm). `size` is the element's rough length in CSS px. A kind whose sprites
   * are not packed yet borrows the nearest existing stroke (water → thin, flame → feather…), so a screen never goes blank.
   */
  element(name: BrushPreset, x: number, y: number, size = 120) {
    const P = this.palette;
    const still = this.reduced;
    const add = (kinds: BrushKind[], o: Partial<Omit<BrushParticle, 'age' | 'frame'>> & { colour: string }) => {
      const f = this.pick(...kinds);
      if (!f) return;
      this.add({ ...this.base(f, o.colour), ...o, vx: still ? 0 : (o.vx ?? 0), vy: still ? 0 : (o.vy ?? 0), vr: still ? 0 : (o.vr ?? 0), twinkle: still ? 0 : (o.twinkle ?? 0) });
    };
    if (name === 'water.fall') {
      // a few falling streaks down the fall, quicker at the foot, and a puff of spray where it lands
      for (let i = 0; i < 3; i++)
        add(['water', 'thin', 'trail'], { colour: i % 2 ? P.light : P.glow, x: x + this.r(-0.06, 0.06) * size, y: y + this.r(0, 0.5) * size, vy: size * this.r(0.55, 0.85), keep: 1.15, rot: Math.PI / 2 + this.r(-0.05, 0.05), size: size * this.r(0.18, 0.3), alpha: this.r(0.35, 0.6), fadeIn: 0.15, fadeOut: 0.35, life: this.r(0.8, 1.2), comp: 'lighter', delay: this.r(0, 0.4) });
      add(['spray', 'mote', 'glitter'], { colour: P.glow, x: x + this.r(-0.08, 0.08) * size, y: y + size * this.r(0.92, 1), vy: -size * 0.08, vx: this.r(-0.1, 0.1) * size, size: size * this.r(0.12, 0.2), grow: 0.5, alpha: 0.35, fadeIn: 0.2, fadeOut: 0.6, life: 1.1, comp: 'lighter' });
      return;
    }
    if (name === 'water.ripple')
      return add(['ripple', 'halo'], { colour: P.light, x, y, size: size * 0.35, grow: 1.1, alpha: 0.35, fadeIn: 0.25, fadeOut: 1.2, life: 2.2, comp: 'lighter' });
    if (name === 'fire.flame') {
      // two licks rising off the wick and flickering, an ember now and then
      for (let i = 0; i < 2; i++)
        add(['flame', 'feather', 'smoke'], { colour: i ? '#ffd27a' : '#ff9a3c', x: x + this.r(-0.15, 0.15) * size, y, vy: -size * this.r(0.5, 0.8), rot: -Math.PI / 2 + this.r(-0.2, 0.2), vr: this.r(-0.6, 0.6), size: size * this.r(0.45, 0.7), grow: -0.3, alpha: this.r(0.55, 0.8), fadeIn: 0.08, fadeOut: 0.3, life: this.r(0.45, 0.7), comp: 'lighter', twinkle: 6, delay: i * 0.12 });
      if (this.rnd() < 0.35) this.element('ember.rise', x, y, size);
      return;
    }
    if (name === 'ember.rise')
      return add(['ember', 'glitter', 'mote'], { colour: '#ffb45a', x: x + this.r(-0.2, 0.2) * size, y, vx: this.r(-0.3, 0.3) * size, vy: -size * this.r(1.2, 2), size: this.r(4, 8), alpha: 0.9, fadeIn: 0.1, fadeOut: 0.6, life: this.r(1, 1.8), comp: 'lighter', twinkle: 4 });
    if (name === 'sky.cloud')
      return add(['cloud', 'smoke', 'dry'], { colour: P.light, x, y, vx: size * this.r(0.04, 0.08), rot: this.r(-0.08, 0.08), size: size * this.r(0.8, 1.3), alpha: this.r(0.12, 0.22), fadeIn: 3, fadeOut: 4, life: this.r(12, 18), keep: 1 });
    if (name === 'star.sparkle')
      return add(['sparkle', 'star', 'glitter'], { colour: this.rnd() < 0.3 ? P.accent : P.glow, x, y, size: this.r(0.08, 0.16) * size, alpha: 0.9, fadeIn: 0.4, fadeOut: 0.8, life: this.r(1.6, 2.6), comp: 'lighter', twinkle: this.r(1.2, 2.4), vr: 0.2 });
    if (name === 'light.ray') {
      for (let i = 0; i < 3; i++)
        add(['ray', 'thin'], { colour: P.glow, x, y, rot: Math.PI / 2 + (i - 1) * 0.18 + this.r(-0.05, 0.05), size: size * this.r(0.8, 1.1), alpha: this.r(0.1, 0.18), fadeIn: 2, fadeOut: 2.5, life: this.r(6, 8), comp: 'lighter', anchor: 1, delay: i * 0.6 });
      return;
    }
    if (name === 'light.arc') {
      // a slow, faint light stroke bowed across the sky from (x, y), `size` px wide — thin strokes laid along a gentle arc
      const bow = size * 0.14;
      const n = Math.max(6, Math.round(size / 45));
      this.chain(
        (u) => ({ x: x + size * u, y: y - Math.sin(u * Math.PI) * bow, a: Math.atan2(-Math.cos(u * Math.PI) * bow * Math.PI, size) }),
        n,
        { kinds: ['thin', 'trail', 'mid'], colour: (i) => (i % 3 ? P.glow : P.light), size: [size / n * 1.5, size / n * 1.9], dur: 2.2, hold: 0.8, fadeOut: 1.4, alpha: 0.38, comp: 'lighter', jitter: 2, turn: 0.04 },
      );
      for (const k of [0.25, 0.55, 0.85]) add(['sparkle', 'star', 'glitter'], { colour: P.glow, x: x + size * k, y: y - Math.sin(k * Math.PI) * bow, size: this.r(8, 14), alpha: 0.9, fadeIn: 0.2, fadeOut: 0.7, life: 1.4, comp: 'lighter', twinkle: 3, delay: 2.2 * k });
      return;
    }
    if (name === 'mist.veil')
      return add(['veil', 'smoke', 'dry'], { colour: P.light, x, y, vx: size * this.r(-0.05, 0.05), size: size * this.r(1, 1.4), alpha: this.r(0.1, 0.18), fadeIn: 3, fadeOut: 3.5, life: this.r(10, 14) });
    if (name === 'weather.rain') {
      for (let i = 0; i < 6; i++)
        add(['rain', 'thin'], { colour: P.light, x: x + this.r(-1, 1) * size, y: y + this.r(-0.3, 0.3) * size, vx: -size * 0.25, vy: size * 2.2, rot: Math.PI / 2 + 0.25, size: this.r(18, 34), alpha: 0.35, fadeIn: 0.05, fadeOut: 0.2, life: 0.7, delay: this.r(0, 0.5) });
      return;
    }
    if (name === 'weather.snow') {
      for (let i = 0; i < 4; i++)
        add(['snow', 'mote', 'glitter'], { colour: P.glow, x: x + this.r(-1, 1) * size, y: y + this.r(-0.3, 0.3) * size, vx: this.r(-0.08, 0.08) * size, vy: size * this.r(0.15, 0.3), vr: this.r(-0.6, 0.6), size: this.r(5, 11), alpha: 0.8, fadeIn: 0.4, fadeOut: 0.8, life: this.r(4, 6), twinkle: 0.5, delay: this.r(0, 0.8) });
      return;
    }
    if (name === 'glitter.fall') {
      for (let i = 0; i < 3; i++)
        add(['sparkle', 'glitter', 'star'], { colour: this.rnd() < 0.25 ? P.accent : P.glow, x: x + this.r(-1, 1) * size, y: y + this.r(-0.2, 0.2) * size, vx: this.r(-0.06, 0.06) * size, vy: size * this.r(0.35, 0.6), vr: this.r(-0.8, 0.8), size: this.r(7, 15), alpha: 1, fadeIn: 0.3, fadeOut: 1, life: this.r(4.5, 6.5), comp: 'lighter', twinkle: this.r(2, 3.5), delay: this.r(0, 0.6) });
      return;
    }
    if (name === 'aurora.ribbon')
      return add(['aurora', 'veil', 'smoke'], { colour: this.rnd() < 0.5 ? P.accent : '#7ff3d1', x, y, vx: size * this.r(-0.02, 0.02), size: size * this.r(0.9, 1.3), alpha: this.r(0.14, 0.24), fadeIn: 4, fadeOut: 5, life: this.r(14, 20), comp: 'lighter' });
  }

  /** 神秘的: violet ink smoke rising round a point — each plume a column of small smoke strokes laid upward one after another
   *  — then faint runes lighting up one by one round a ring, a teal glimmer gathering */
  mysticAura(x: number, y: number, r = 120) {
    const ink = MOOD_INKS.mystic;
    const still = this.reduced;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + this.r(-0.3, 0.3);
      const bx = x + Math.cos(a) * r * 0.55;
      const by = y + Math.sin(a) * r * 0.32 + r * 0.25;
      const tall = r * this.r(1.1, 1.5);
      const lean = this.r(-0.25, 0.25);
      // a plume: small smoke strokes stacked from its foot upward, a beat apart, curling a little as they rise
      this.chain((u) => ({ x: bx + Math.sin(u * 3 + i) * r * 0.08 + lean * tall * u, y: by - tall * u, a: -Math.PI / 2 + lean + Math.sin(u * 4 + i) * 0.25 }), 4, {
        kinds: ['smoke'],
        colour: (k) => ((i + k) % 2 ? ink.main : ink.glint),
        size: [r * 0.34, r * 0.46],
        dur: 0.55,
        delay: i * 0.12,
        hold: still ? 0.6 : 1.2,
        fadeOut: 0.9,
        alpha: 0.5,
        jitter: r * 0.04,
        turn: 0.15,
        vy: -16,
      });
    }
    // the runes light up in order round the ring
    const a0 = this.r(0, Math.PI * 2);
    for (let i = 0; i < 7; i++) {
      const f = this.pick('rune');
      if (!f) break;
      const a = a0 + (i / 7) * Math.PI * 2;
      this.add({ ...this.base(f, ink.glint), x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.6, vy: still ? 0 : -10, size: this.r(14, 24), alpha: 0.85, fadeIn: 0.25, fadeOut: 0.6, life: this.r(1.4, 2.2), comp: 'lighter', twinkle: still ? 0 : 1.2, delay: 0.35 + i * 0.13 }, true);
    }
    for (let i = 0; i < 10; i++) {
      const f = this.pick('glitter', 'star');
      if (!f) break;
      const a = this.r(0, Math.PI * 2);
      this.add({ ...this.base(f, i % 2 ? ink.second : ink.glint), x: x + Math.cos(a) * r * this.r(0.2, 1.1), y: y + Math.sin(a) * r * this.r(0.2, 0.8), vy: still ? 0 : -12, size: this.r(6, 14), alpha: 0.9, fadeIn: 0.2, fadeOut: 0.5, life: this.r(1, 2), comp: 'lighter', twinkle: still ? 0 : this.r(2, 4), delay: this.r(0.5, 1.4) }, true);
    }
  }

  /** 神秘的: smoke wisps unrolling across the screen one after another — each a chain of small smoke strokes along a slow
   *  wave (a calm backdrop) */
  mysticVeil() {
    const ink = MOOD_INKS.mystic;
    for (let i = 0; i < 5; i++) {
      const y0 = this.r(0.25, 0.95) * this.h;
      const rise = this.r(0.06, 0.16) * this.h;
      const ph = this.r(0, 6.283);
      const n = Math.max(6, Math.round(this.w / 52));
      this.chain(
        (u) => {
          const x = (-0.05 + 1.1 * u) * this.w;
          const y = y0 - rise * u + Math.sin(u * 5 + ph) * this.h * 0.025;
          const dy = -rise + Math.cos(u * 5 + ph) * this.h * 0.025 * 5;
          return { x, y, a: Math.atan2(dy, this.w * 1.1) };
        },
        n,
        { kinds: ['smoke', 'dry'], colour: (k) => (k % 3 ? ink.main : ink.second), size: [70, 96], dur: 1.1, delay: i * 0.35, hold: 2.2, fadeOut: 1.4, alpha: 0.3, jitter: 6, turn: 0.2, reveal: 0.35, vy: -6 },
      );
    }
  }

  /**
   * 魔法的: the glyph circle — client 2026-12-13 (4): built in order, never a sprite clipped by a straight edge.
   *  1. the rim: two rings painted round as chains of small brush strokes following the arc (each with its own ragged head),
   *     the outer one first, from the top, clockwise;
   *  2. the inner runes stroke in round the ring while the inner rim closes;
   *  3. the tall diamond / star accents pop in LAST, one by one round the ring, after it has closed;
   *  4. spirals painted from their outer tips curling inward (chains), the burst drawn outward from the centre, glints.
   */
  magicCast(x: number, y: number, r = 120) {
    const ink = MOOD_INKS.magic;
    const still = this.reduced;
    const ring = r * 0.92;
    const inner = r * 0.66;
    const ry = 0.92;
    const trace = 0.85;
    const top = -Math.PI / 2;
    // 1. the rims, painted round (small strokes along the arc)
    // dense and overlapping, so the rim reads as one painted ring with brush texture, not a dotted line
    const nOut = Math.max(22, Math.round((ring * 2 * Math.PI) / 17));
    this.arcChain(x, y, ring, ring * ry, top, Math.PI * 2, nOut, { kinds: ['trail', 'mid', 'thin'], colour: (i) => (i % 3 ? ink.second : ink.glint), size: [46, 62], dur: trace, hold: 1.1, fadeOut: 0.6, alpha: 0.95, comp: 'lighter', jitter: 1.5, turn: 0.06 });
    const nIn = Math.max(16, Math.round((inner * 2 * Math.PI) / 18));
    this.arcChain(x, y, inner, inner * ry, top + 0.4, -Math.PI * 2, nIn, { kinds: ['thin', 'dry', 'trail'], colour: (i) => (i % 2 ? ink.main : ink.second), size: [36, 48], dur: trace * 0.9, delay: 0.18, hold: 1, fadeOut: 0.6, alpha: 0.85, comp: 'lighter', jitter: 1.5, turn: 0.08 });
    // 2. the runes between the rims, stroking in round the ring while it closes
    const nRune = 10;
    for (let i = 0; i < nRune; i++) {
      const f = this.pick('rune');
      if (!f) break;
      const a = top + (i / nRune) * Math.PI * 2;
      const rr = (ring + inner) / 2;
      this.add({ ...this.base(f, ink.glint), x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr * ry, rot: a + Math.PI / 2, size: this.r(12, 17), alpha: 0.9, fadeIn: 0.05, fadeOut: 0.55, life: 0.22 + 1.2, comp: 'lighter', reveal: 0.22, revealFrom: 1, delay: 0.3 + trace * 0.7 * (i / nRune) }, true);
    }
    // 3. the diamond / star accents LAST, popping in one by one round the ring after it has closed
    const nStar = 6;
    for (let i = 0; i < nStar; i++) {
      const s = this.pick('star');
      if (!s) break;
      const a = top + (i / nStar) * Math.PI * 2;
      this.add({ ...this.base(s, ink.glint), x: x + Math.cos(a) * ring, y: y + Math.sin(a) * ring * ry, size: this.r(18, 26), grow: still ? 0 : 0.15, alpha: 1, fadeIn: 0.08, fadeOut: 0.5, life: 1.1, comp: 'lighter', twinkle: still ? 0 : 3, delay: trace + 0.12 + i * 0.08 }, true);
    }
    // 4. spirals, the burst at the centre, glints radiating
    const after = trace + 0.12 + nStar * 0.08;
    // client 2026-12-13 (5): each spiral is painted from its outer tip curling inward (a chain of small strokes along the
    // curve), drifting a little outward; the four start one after another and lift off tip-first in the same order
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + this.r(-0.3, 0.3);
      const cx = x + Math.cos(a) * r * 0.42;
      const cy = y + Math.sin(a) * r * 0.42 * ry;
      const rOut = r * this.r(0.2, 0.26);
      const drift = still ? 0 : this.r(16, 28);
      const k = Math.max(14, Math.round(rOut / 2.3));
      this.spiralChain(cx, cy, rOut, rOut * 0.14, a + Math.PI, 1.35, i % 2 ? 1 : -1, k, {
        kinds: ['thin', 'dry'],
        colour: (j) => (j % 3 === 2 ? ink.glint : i % 2 ? ink.main : ink.second),
        size: [rOut * 0.42, rOut * 0.54],
        dur: 0.55,
        delay: after + i * 0.1,
        hold: 0.5,
        fadeOut: 0.55,
        alpha: 0.95,
        comp: 'lighter',
        jitter: 0.6,
        turn: 0.05,
        vx: Math.cos(a) * drift,
        vy: Math.sin(a) * drift,
      });
    }
    // the burst at the centre: short light strokes drawn outward from the middle one after another (no big sprite popping)
    const nb = 8;
    const b0 = this.r(0, Math.PI * 2);
    for (let i = 0; i < nb; i++) {
      const a = b0 + (i / nb) * Math.PI * 2;
      const len = r * this.r(0.22, 0.32);
      this.chain((u) => ({ x: x + Math.cos(a) * len * (0.25 + 0.75 * u), y: y + Math.sin(a) * len * (0.25 + 0.75 * u), a }), 2, {
        kinds: ['thin', 'trail'],
        colour: (j) => (j ? ink.second : ink.glint),
        size: [len * 0.5, len * 0.62],
        dur: 0.14,
        delay: after + 0.06 + (i % 2) * 0.05,
        hold: 0.22,
        fadeOut: 0.4,
        alpha: 0.95,
        comp: 'lighter',
        turn: 0.03,
      });
    }
    this.glitterIn(x, y, 10, ink.glint, r, after);
  }

  /** 魔法的: a spiralling trail at a moving point (call it every frame, like trail) */
  magicTrail(x: number, y: number, size = 60) {
    if (this.reduced) return;
    const ink = MOOD_INKS.magic;
    const last = this.lastTrail;
    this.lastTrail = { x, y };
    if (last && Math.hypot(x - last.x, y - last.y) < 22) {
      this.lastTrail = last;
      return;
    }
    // client 2026-12-13 (5): a small curl painted from its outer tip inward (a short chain), never one spiral sprite popping in
    const rOut = size * this.r(0.28, 0.38);
    const c = this.rnd() < 0.5 ? ink.main : ink.second;
    this.spiralChain(x, y, rOut, rOut * 0.2, this.r(0, Math.PI * 2), 0.9, this.rnd() < 0.5 ? 1 : -1, 5, { kinds: ['thin', 'trail'], colour: () => c, size: [rOut * 0.6, rOut * 0.75], dur: 0.22, hold: 0.18, fadeOut: 0.4, alpha: 0.8, comp: 'lighter', turn: 0.05 });
    const g = this.pick('glitter');
    if (g) this.add({ ...this.base(g, ink.glint), x: x + this.r(-10, 10), y: y + this.r(-10, 10), vy: this.r(10, 40), size: this.r(5, 10), alpha: 1, fadeOut: 0.4, life: 0.7, comp: 'lighter', twinkle: 6 });
  }

  /** 神々しい: gold rays fanning down onto the point one by one — client 2026-12-13 (4): each ray a chain of short light
   *  strokes laid from its far, upper end down to the point — then the halo painted round, then feathers drifting down */
  divineDescend(x: number, y: number, r = 120) {
    const ink = MOOD_INKS.divine;
    const still = this.reduced;
    const n = 7;
    const reach = Math.max(this.h * 0.55, r * 3);
    for (let i = 0; i < n; i++) {
      // each ray comes down at the point from above, a little fanned; the centre ones first, then outward
      const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.13 + this.r(-0.03, 0.03);
      const order = Math.abs(i - (n - 1) / 2);
      const x0 = x + Math.cos(a) * reach;
      const y0 = y - r * 0.2 + Math.sin(a) * reach;
      const x1 = x + Math.cos(a) * r * 0.35;
      const y1 = y - r * 0.2 + Math.sin(a) * r * 0.35;
      const len = Math.hypot(x1 - x0, y1 - y0);
      const k = Math.max(5, Math.round(len / 46));
      this.chain((u) => ({ x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u, a: Math.atan2(y1 - y0, x1 - x0) }), k, {
        kinds: ['trail', 'thin', 'mid'],
        colour: (j) => (j % 3 === 2 ? ink.main : j % 2 ? ink.second : ink.glint),
        size: [64, 84],
        dur: 0.5,
        delay: order * 0.1,
        hold: 0.9,
        fadeOut: 0.8,
        alpha: 0.95 - order * 0.06,
        comp: 'lighter',
        jitter: 2,
        turn: 0.03,
      });
    }
    this.divineHalo(x, y, r, 0.5);
    for (let i = 0; i < 8; i++) {
      const f = this.pick('feather');
      if (!f) break;
      this.add({ ...this.base(f, ink.glint), x: x + this.r(-1.4, 1.4) * r, y: y - this.r(0.6, 1.8) * r, vx: still ? 0 : this.r(-12, 12), vy: still ? 0 : this.r(20, 45), rot: this.r(-0.8, 0.8), vr: still ? 0 : this.r(-0.8, 0.8), size: this.r(18, 30), alpha: 0.9, fadeIn: 0.3, fadeOut: 0.8, life: this.r(1.8, 2.6), comp: 'lighter', delay: this.r(0.9, 1.6) }, true);
    }
    this.glitterIn(x, y, 12, ink.glint, r, 0.9);
  }

  /** 神々しい: a glowing halo painted round a point from the left, over the top and round — client 2026-12-13 (4): a chain of
   *  small light strokes along the ellipse (never a sprite clipped), with glints riding its head */
  divineHalo(x: number, y: number, r = 120, delay = 0) {
    const ink = MOOD_INKS.divine;
    const sweep = 0.75;
    const rx = r * 0.85;
    const ry = r * 0.5;
    const n = Math.max(20, Math.round((Math.PI * (rx + ry)) / 15));
    this.arcChain(x, y - r * 0.15, rx, ry, Math.PI, Math.PI * 2, n, { kinds: ['trail', 'mid', 'thin'], colour: (i) => (i % 3 ? ink.second : ink.glint), size: [40, 54], dur: sweep, delay, hold: 0.8, fadeOut: 0.6, alpha: 0.9, comp: 'lighter', jitter: 1.2, turn: 0.05, twinkle: 0 });
    for (let k = 1; k <= 6; k++) {
      const s = this.pick('star', 'glitter');
      if (!s) break;
      const th = k / 6;
      const a = Math.PI + th * Math.PI * 2;
      this.add({ ...this.base(s, ink.glint), x: x + Math.cos(a) * rx, y: y - r * 0.15 + Math.sin(a) * ry, size: this.r(10, 16), alpha: 1, fadeIn: 0.02, fadeOut: 0.35, life: 0.45, comp: 'lighter', delay: delay + sweep * easeOut(th) }, true);
    }
  }

  /**
   * client 2026-12-13 (ホームの魔法を墨と筆で統一): the homes' ink magic. Painted over (not added light): each mark is a
   * chain of small strokes drawn on from its own ragged head, in `colour` (a member's own colour, or the planet's).
   * `size` is the mark's rough radius (or length) in CSS px.
   */
  private ink(name: BrushPreset, x: number, y: number, size: number, colours: InkColour = this.palette.light, o: InkOpts = {}) {
    const P = this.palette;
    const still = this.reduced;
    const mv = (v: number) => (still ? 0 : v);
    // a set of colours: each dab picks its own (the marks of before take the set's first as their one colour)
    const set = typeof colours === 'string' ? [colours] : colours.length ? colours : [P.light];
    const pc = () => set[Math.floor(this.rnd() * set.length)]!;
    if (name === 'ink.dabs') {
      // an arc (or a whole ring) of small dabs round an ellipse, laid one after another like a brush tapping round it;
      // `spread` opens the ring outward as it fades (a ripple), `vy` lets it rise
      const rx = size;
      const ry = o.ry ?? size * 0.3;
      const a0 = o.a0 ?? 0;
      const sweep = o.sweep ?? Math.PI * 2;
      const dab = o.dab ?? Math.max(3, Math.min(9, size * 0.08));
      const len = Math.abs(sweep) * (rx + ry) * 0.5;
      const n = o.n ?? Math.max(4, Math.min(42, Math.round(len / (dab * 0.85))));
      const dur = o.dur ?? 0.6;
      const hold = o.hold ?? 0.5;
      for (let i = 0; i < n; i++) {
        const u = n === 1 ? 0.5 : i / (n - 1);
        const a = a0 + sweep * u + this.r(-0.03, 0.03);
        const f = this.pick('mote', 'glitter', 'dry');
        if (!f) break;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const sp = o.spread ?? 0;
        const glint = this.rnd() < 0.16;
        this.add(
          {
            ...this.base(f, glint ? P.glow : pc()),
            x: x + ca * rx + this.r(-1.2, 1.2),
            y: y + sa * ry + this.r(-1.2, 1.2),
            vx: mv(ca * sp + (o.vx ?? 0) + this.r(-3, 3)),
            vy: mv(sa * sp * (ry / Math.max(1, rx)) + (o.vy ?? 0) + this.r(-3, 3)),
            keep: 0.6,
            rot: this.r(0, Math.PI * 2),
            vr: mv(this.r(-1, 1)),
            size: dab * this.r(0.65, 1.35) * (glint ? 0.8 : 1),
            alpha: glint ? 1 : this.r(0.7, 0.95),
            fadeIn: 0.06,
            fadeOut: 0.55,
            life: 0.06 + hold + 0.55,
            twinkle: still ? 0 : glint ? this.r(3, 6) : 0,
            // the glints sparkle (added light); the dabs are paint
            comp: glint || o.glow ? 'lighter' : 'source-over',
            delay: (o.delay ?? 0) + dur * u,
          },
          true,
        );
      }
      return;
    }
    if (name === 'ink.glint') {
      // a few tiny dabs scattered round a point, twinkling and drifting a little, turning
      const n = o.n ?? 4;
      for (let i = 0; i < n; i++) {
        const f = this.pick('glitter', 'mote', 'sparkle');
        if (!f) break;
        const a = this.r(0, Math.PI * 2);
        const d = size * Math.sqrt(this.rnd());
        const dab = o.dab ?? 5;
        this.add(
          {
            ...this.base(f, pc()),
            x: x + Math.cos(a) * d,
            y: y + Math.sin(a) * d * 0.8,
            vx: mv((o.vx ?? 0) + this.r(-8, 8)),
            vy: mv((o.vy ?? -10) + this.r(-6, 6)),
            keep: 0.8,
            rot: this.r(0, Math.PI * 2),
            vr: mv(this.r(-1.6, 1.6)),
            size: dab * this.r(0.55, 1.4),
            alpha: this.r(0.75, 1),
            fadeIn: 0.25,
            fadeOut: 0.7,
            life: this.r(1.2, 2.2),
            twinkle: still ? 0 : this.r(1.5, 4.5),
            comp: this.rnd() < 0.35 ? 'lighter' : 'source-over',
            delay: (o.delay ?? 0) + this.r(0, 0.3),
          },
          true,
        );
      }
      return;
    }
    if (name === 'ink.puff') {
      // a small cloud brushed in a few soft dabs (the painting's clouds carrying on), drifting slowly and fading, a rim of
      // tiny dabs on its lit side
      const n = 3 + Math.floor(this.rnd() * 2);
      for (let i = 0; i < n; i++) {
        const f = this.pick('cloud', 'smoke', 'mote');
        if (!f) break;
        const a = this.r(0, Math.PI * 2);
        const d = size * 0.45 * Math.sqrt(this.rnd());
        this.add(
          {
            ...this.base(f, pc()),
            x: x + Math.cos(a) * d,
            y: y + Math.sin(a) * d * 0.45,
            vx: mv(o.vx ?? size * 0.06),
            vy: mv(o.vy ?? -size * 0.02),
            rot: this.r(-0.25, 0.25),
            size: size * this.r(0.45, 0.75),
            grow: mv(0.06),
            alpha: this.r(0.3, 0.5),
            fadeIn: 0.9,
            fadeOut: 1.4,
            life: this.r(3.4, 4.8),
            delay: (o.delay ?? 0) + i * 0.12,
          },
          true,
        );
      }
      this.ink('ink.dabs', x, y - size * 0.12, size * 0.55, set, { a0: Math.PI * 1.05, sweep: Math.PI * 0.9, ry: size * 0.3, dab: o.dab ?? 4, n: 7, dur: 0.8, hold: 1.4, vx: o.vx ?? size * 0.06, delay: (o.delay ?? 0) + 0.3 });
      return;
    }
    if (name === 'ink.burst') {
      // dabs flung out from a point in a cone (a wing's flap), slowing as they go, and a short curl of dabs like a breath of wind
      const n = o.n ?? 7;
      const dir = o.dir ?? -Math.PI / 2;
      const cone = o.cone ?? 1.1;
      for (let i = 0; i < n; i++) {
        const f = this.pick('mote', 'glitter', 'dry');
        if (!f) break;
        const a = dir + this.r(-cone / 2, cone / 2);
        const v = size * this.r(1.1, 2.2);
        const glint = this.rnd() < 0.2;
        this.add(
          {
            ...this.base(f, glint ? P.glow : pc()),
            x: x + this.r(-2, 2),
            y: y + this.r(-2, 2),
            vx: mv(Math.cos(a) * v),
            vy: mv(Math.sin(a) * v + 6),
            keep: 0.12,
            rot: this.r(0, Math.PI * 2),
            vr: mv(this.r(-2, 2)),
            size: (o.dab ?? 5) * this.r(0.6, 1.4),
            alpha: glint ? 1 : this.r(0.7, 0.95),
            fadeIn: 0.04,
            fadeOut: 0.55,
            life: this.r(0.75, 1.15),
            twinkle: still || !glint ? 0 : 5,
            delay: (o.delay ?? 0) + this.r(0, 0.08),
          },
          true,
        );
      }
      // the wind: an arc of dabs leaving the wing along the flap's direction, curling
      const side = Math.cos(dir) >= 0 ? 1 : -1;
      this.ink('ink.dabs', x + Math.cos(dir) * size * 0.9, y + Math.sin(dir) * size * 0.4, size * 0.8, set, { a0: side > 0 ? Math.PI * 0.95 : Math.PI * 0.05, sweep: side * -Math.PI * 0.75, ry: size * 0.45, dab: (o.dab ?? 5) * 0.75, n: 5, dur: 0.35, hold: 0.25, vx: side * size * 0.4, delay: (o.delay ?? 0) + 0.05 });
      return;
    }
    if (name === 'ink.dot') {
      // a thick round pastel dot laid down and swelling a little as it floats up, two tiny dots beside it
      const f = this.pick('mote', 'bloom');
      if (!f) return;
      const c = pc();
      this.add({ ...this.base(f, c), x, y, vx: mv(o.vx ?? this.r(-4, 4)), vy: mv(o.vy ?? -size * 0.25), keep: 0.9, rot: this.r(0, Math.PI * 2), size: size * this.r(0.85, 1.15), grow: mv(0.12), alpha: 0.9, fadeIn: 0.3, fadeOut: 0.9, life: this.r(2.2, 3), delay: o.delay ?? 0 }, true);
      for (let i = 0; i < 2; i++) {
        const g = this.pick('mote', 'glitter');
        if (!g) break;
        const a = this.r(0, Math.PI * 2);
        this.add({ ...this.base(g, i ? P.glow : pc()), x: x + Math.cos(a) * size * 0.9, y: y + Math.sin(a) * size * 0.9, vx: mv(this.r(-5, 5)), vy: mv(o.vy ?? -size * 0.25), size: size * this.r(0.22, 0.35), alpha: 0.9, fadeIn: 0.3, fadeOut: 0.8, life: this.r(1.6, 2.4), twinkle: still ? 0 : 2, delay: (o.delay ?? 0) + 0.15 + i * 0.2 }, true);
      }
      return;
    }
    if (name === 'ink.circle') {
      // a circle painted on the floor round the feet (seen at a slant), its rim brushed round in the colour, a thinner
      // inner ring the other way, rune strokes between — held a while, then lifting in the order it was drawn
      const rx = size;
      const ry = size * 0.3;
      const nOut = Math.max(12, Math.min(26, Math.round((Math.PI * (rx + ry)) / 20)));
      this.arcChain(x, y, rx, ry, Math.PI * 0.5, Math.PI * 2, nOut, { kinds: ['bold', 'mid', 'dry'], colour: (i) => (i % 4 === 3 ? P.glow : pc()), size: [size * 0.42, size * 0.56], dur: 0.9, hold: 3.2, fadeOut: 0.9, alpha: 0.95, jitter: 1.2, turn: 0.06 });
      const nIn = Math.max(8, Math.round(nOut * 0.6));
      this.arcChain(x, y, rx * 0.68, ry * 0.68, -Math.PI * 0.5, -Math.PI * 2, nIn, { kinds: ['thin', 'dry', 'trail'], colour: () => P.light, size: [size * 0.24, size * 0.32], dur: 0.8, delay: 0.25, hold: 3, fadeOut: 0.9, alpha: 0.75, jitter: 1, turn: 0.08 });
      for (let i = 0; i < 6; i++) {
        const f = this.pick('rune', 'glyph', 'thin');
        if (!f) break;
        const a = Math.PI * 0.5 + (i / 6) * Math.PI * 2;
        this.add({ ...this.base(f, pc()), x: x + Math.cos(a) * rx * 0.84, y: y + Math.sin(a) * ry * 0.84, rot: a + Math.PI / 2, size: Math.max(8, size * 0.16), alpha: 0.75, fadeIn: 0.05, fadeOut: 0.8, life: 0.2 + 3.2, reveal: 0.2, revealFrom: 1, delay: 0.45 + i * 0.1 }, true);
      }
      return;
    }
    if (name === 'ink.aura') {
      // two or three ink plumes drawn upward from the feet, leaning and curling a little, drifting up as they fade
      const n = 2 + (this.rnd() < 0.5 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const bx = x + this.r(-0.35, 0.35) * size;
        const tall = size * this.r(0.9, 1.5);
        const lean = this.r(-0.25, 0.25);
        this.chain((u) => ({ x: bx + Math.sin(u * 3.2 + i) * size * 0.08 + lean * tall * u, y: y - tall * u, a: -Math.PI / 2 + lean + Math.sin(u * 4 + i) * 0.3 }), 4, {
          kinds: ['smoke', 'mid', 'dry'],
          colour: (k) => (k === 3 ? P.glow : pc()),
          size: [size * 0.45, size * 0.62],
          dur: 0.55,
          delay: i * 0.18,
          hold: 0.35,
          fadeOut: 0.9,
          alpha: 0.72,
          vy: -size * 0.25,
          jitter: 2,
          turn: 0.12,
        });
      }
      return;
    }
    if (name === 'ink.dance') {
      // one stroke swept round the figure (part of an ellipse, either way round), a fleck riding its head
      const dir = this.rnd() < 0.5 ? 1 : -1;
      const a0 = this.r(0, Math.PI * 2);
      const sweep = dir * this.r(1.1, 1.8) * Math.PI;
      const n = Math.max(5, Math.round(Math.abs(sweep) * 2.2));
      this.arcChain(x, y, size, size * 0.42, a0, sweep, n, { kinds: ['mid', 'trail', 'dry'], colour: (i) => (i === n - 1 ? P.glow : pc()), size: [size * 0.5, size * 0.66], dur: 0.7, hold: 0.35, fadeOut: 0.6, alpha: 0.9, jitter: 1, turn: 0.06, vy: -size * 0.05 });
      return;
    }
    if (name === 'ink.splat') {
      // a kororin lands: short strokes flung out flat along the floor, a few drops thrown up and falling back
      const n = 7;
      for (let i = 0; i < n; i++) {
        const f = this.pick('knife', 'mid', 'dry');
        if (!f) break;
        const a = (i / n) * Math.PI * 2 + this.r(-0.2, 0.2);
        const d = size * this.r(0.35, 0.7);
        this.add({ ...this.base(f, i % 3 ? pc() : P.light), x: x + Math.cos(a) * d * 0.5, y: y + Math.sin(a) * d * 0.16, vx: mv(Math.cos(a) * size * 0.6), vy: mv(Math.sin(a) * size * 0.15), keep: 0.15, rot: Math.atan2(Math.sin(a) * 0.3, Math.cos(a)), size: size * this.r(0.35, 0.55), alpha: 0.75, fadeIn: 0.03, fadeOut: 0.6, life: 0.9, reveal: 0.1 }, true);
      }
      for (let i = 0; i < 5; i++) {
        const f = this.pick('spray', 'mote', 'dry');
        if (!f) break;
        this.add({ ...this.base(f, pc()), x: x + this.r(-0.4, 0.4) * size, y, vx: mv(this.r(-0.6, 0.6) * size), vy: mv(-size * this.r(0.8, 1.4)), keep: 0.25, size: this.r(4, 9), alpha: 0.85, fadeIn: 0.03, fadeOut: 0.4, life: this.r(0.5, 0.8) }, true);
      }
      return;
    }
    if (name === 'ink.arc') {
      // the trail of a jump: strokes bowed up over the figure from one side of `size` to the other
      const n = 7;
      const dir = this.rnd() < 0.5 ? 1 : -1;
      this.chain((u) => ({ x: x + dir * size * (u - 0.5), y: y - Math.sin(u * Math.PI) * size * 0.55, a: Math.atan2(-Math.cos(u * Math.PI) * size * 0.55 * Math.PI, dir * size) }), n, { kinds: ['trail', 'thin', 'mid'], colour: () => pc(), size: [size * 0.36, size * 0.46], dur: 0.35, hold: 0.2, fadeOut: 0.5, alpha: 0.8, jitter: 1, turn: 0.05 });
      return;
    }
    if (name === 'ink.dab') {
      const f = this.pick('mote', 'dry', 'mid');
      if (!f) return;
      this.add({ ...this.base(f, pc()), x, y, vx: mv(this.r(-12, 12)), vy: mv(this.r(4, 16)), rot: this.r(0, Math.PI * 2), size: size * this.r(1, 1.5), alpha: this.r(0.65, 0.9), fadeIn: 0.03, fadeOut: 0.6, life: this.r(0.7, 1.1) }, true);
      return;
    }
    if (name === 'ink.wake') {
      // two thin strokes opening in a V behind a glider on water, a ring spreading
      for (const s of [-1, 1])
        this.chain((u) => ({ x: x + s * size * u, y: y + size * 0.18 * u, a: Math.atan2(size * 0.18, s * size) }), 3, { kinds: ['thin', 'trail'], colour: () => pc(), size: [size * 0.5, size * 0.62], dur: 0.4, hold: 0.3, fadeOut: 0.7, alpha: 0.75, jitter: 1, turn: 0.05 });
      const r = this.pick('ripple', 'halo', 'thin');
      if (r) this.add({ ...this.base(r, P.light), x, y: y + size * 0.05, size: size * 0.5, grow: mv(0.9), alpha: 0.35, fadeIn: 0.1, fadeOut: 1, life: 1.6 }, true);
      return;
    }
    if (name === 'ink.swirl') {
      this.spiralChain(x, y, size, size * 0.2, this.r(0, Math.PI * 2), 0.85, this.rnd() < 0.5 ? 1 : -1, 6, { kinds: ['mid', 'trail', 'dry'], colour: (i) => (i === 5 ? P.glow : pc()), size: [size * 0.7, size * 0.9], dur: 0.5, hold: 0.35, fadeOut: 0.6, alpha: 0.8, turn: 0.05, vy: -size * 0.1 });
      return;
    }
    if (name === 'ink.fleck') {
      // dry-brush flecks drifting down (the brush's answer to glitter), turning as they fall
      for (let i = 0; i < 3; i++) {
        const f = this.pick('dry', 'mote', 'knife');
        if (!f) break;
        this.add({ ...this.base(f, i ? pc() : P.glow), x: x + this.r(-0.5, 0.5) * size, y: y + this.r(-0.3, 0.3) * size, vx: mv(this.r(-8, 8)), vy: mv(this.r(14, 30)), rot: this.r(0, Math.PI * 2), vr: mv(this.r(-0.8, 0.8)), size: this.r(8, 16), alpha: this.r(0.6, 0.9), fadeIn: 0.4, fadeOut: 0.9, life: this.r(2.2, 3.4) }, true);
      }
    }
  }

  /** glints scattered in a ring round a point, in one colour — radiating: the near ones first, the far ones later */
  private glitterIn(x: number, y: number, n: number, colour: string, r: number, delay = 0) {
    for (let i = 0; i < n; i++) {
      const f = this.pick('glitter', 'star');
      if (!f) break;
      const a = this.r(0, Math.PI * 2);
      const k = this.r(0.3, 1.2);
      const d = k * r;
      this.add({ ...this.base(f, colour), x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: this.reduced ? 0 : Math.cos(a) * 30, vy: this.reduced ? 0 : Math.sin(a) * 30 - 15, size: this.r(6, 16), alpha: 1, fadeIn: 0.05, fadeOut: 0.5, life: this.r(0.8, 1.6), comp: 'lighter', twinkle: this.reduced ? 0 : this.r(3, 7), delay: delay + k * 0.3 }, true);
    }
  }

  /** advance dt seconds: age, move, fade, and the continuous emitters */
  step(dt: number) {
    const t = Math.min(0.1, Math.max(0, dt));
    if (!this.reduced && this.motesOpts) {
      const o = this.motesOpts;
      this.moteDebt += o.rate * t;
      while (this.moteDebt >= 1) {
        this.moteDebt -= 1;
        const f = this.pick('mote', 'glitter');
        if (!f) break;
        const sp = (o.speed ?? 40) * this.r(0.6, 1.4);
        this.add({
          ...this.base(f, this.rnd() < 0.3 ? this.palette.glow : this.palette.accent),
          x: this.r(0, this.w),
          y: this.r(0, this.h),
          vx: Math.cos(o.dir) * sp + this.r(-6, 6),
          vy: Math.sin(o.dir) * sp + this.r(-6, 6),
          size: this.r(10, 24),
          alpha: this.r(0.6, 1),
          fadeIn: 0.8,
          fadeOut: 1,
          life: this.r(2.2, 4),
          comp: 'lighter',
        });
      }
    }
    if (!this.reduced && this.streaksOpts) {
      const o = this.streaksOpts;
      this.streakDebt += o.rate * t;
      while (this.streakDebt >= 1) {
        this.streakDebt -= 1;
        const f = this.pick('thin', 'mid', 'dry');
        if (!f) break;
        // out from the vanishing point, starting a little away from it, faster and longer the further out
        const a = this.r(0, Math.PI * 2);
        const r0 = this.r(0.06, 0.22) * Math.max(this.w, this.h);
        const sp = this.r(260, 520);
        // two kinds, like the MISAKO stills: warm light strokes (added light) and cool shade strokes (painted over)
        const dark = this.rnd() < 0.35;
        this.add({
          ...this.base(f, dark ? this.palette.shade : this.rnd() < 0.4 ? this.palette.glow : this.palette.light),
          x: o.vanish.x + Math.cos(a) * r0,
          y: o.vanish.y + Math.sin(a) * r0,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          keep: 1.6,
          rot: a,
          size: this.r(60, 120),
          alpha: dark ? this.r(0.35, 0.6) : this.r(0.6, 0.95),
          comp: dark ? 'source-over' : 'lighter',
          fadeIn: 0.05,
          fadeOut: 0.35,
          life: this.r(0.55, 0.9),
          // drawn on outward from its inner end, like a stroke flicked away from the vanishing point
          reveal: 0.16,
        });
      }
    }
    const out: BrushParticle[] = [];
    for (const p of this.particles) {
      // a part of a big effect waiting for its turn: it neither ages nor moves yet
      if (p.delay > 0) {
        p.delay -= t;
        out.push(p);
        continue;
      }
      p.age += t;
      if (p.age >= p.life) continue;
      const k = Math.pow(p.keep, t);
      p.vx *= k;
      p.vy *= k;
      p.x += p.vx * t;
      p.y += p.vy * t;
      p.rot += p.vr * t;
      p.size *= 1 + p.grow * t;
      // off screen by a margin: gone
      if (p.x < -300 || p.y < -300 || p.x > this.w + 300 || p.y > this.h + 300) continue;
      out.push(p);
    }
    this.particles = out;
  }
}

/** how visible a particle is now: its fade in and out, and its twinkle */
export function particleAlpha(p: BrushParticle): number {
  if (p.delay > 0) return 0;
  const fin = p.fadeIn > 0 ? Math.min(1, p.age / p.fadeIn) : 1;
  const left = p.life - p.age;
  const fout = p.fadeOut > 0 ? Math.min(1, left / p.fadeOut) : 1;
  const tw = p.twinkle ? 0.65 + 0.35 * Math.sin(p.age * p.twinkle * Math.PI * 2) : 1;
  return Math.max(0, Math.min(1, p.alpha * fin * fout * tw));
}

/** how much of a drawn-on stroke shows now, along its length from the end the brush started at (0 → 1): the head runs
 *  out from 0 to b (eased, like a brush slowing at the end of the stroke), and in its fade-out the tail lifts off from 0
 *  to a. null: not a drawn-on stroke (draw it whole). edge: the head is still moving (draw its soft, shimmering edge). */
export function revealWindow(p: BrushParticle): { a: number; b: number; edge: boolean } | null {
  if (!p.reveal) return null;
  const b = easeOut(p.age / p.reveal);
  const tail = p.life - p.fadeOut;
  const a = p.fadeOut > 0 && p.age > tail ? 0.7 * easeOut((p.age - tail) / p.fadeOut) : 0;
  return { a: Math.min(a, b), b, edge: b < 0.999 };
}

/** how far round a traced ring is drawn now (radians, 0 → 2π); null: not traced (draw it whole) */
export function arcAngle(p: BrushParticle): number | null {
  if (!p.arc) return null;
  return Math.PI * 2 * easeOut(p.age / p.arc);
}

/** the sweep wipe's stroke drawn on along its length: its head runs out over the first half (covering the screen) and its
 *  tail lifts off over the second half (uncovering) */
export function sweepReveal(t: number) {
  const c = Math.max(0, Math.min(1, t));
  return { a: c > 0.5 ? easeOut((c - 0.5) * 2) : 0, b: easeOut(c * 2) };
}

/** the sweep wipe at progress t (0 → 1): where the big stroke's centre is and how much it covers (0 → 1 → 0) */
export function sweepAt(t: number, w: number, h: number) {
  const c = Math.max(0, Math.min(1, t));
  // eased: quick in, a held cover in the middle, out
  const e = c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
  const diag = Math.hypot(w, h);
  return {
    x: -diag * 0.6 + e * (w + diag * 1.2),
    y: h + diag * 0.3 - e * (h + diag * 0.6),
    cover: Math.sin(Math.PI * c),
    /** the moment the screen is fully covered (swap what is under it here) */
    covered: c >= 0.5,
  };
}

/**
 * client 2026-12-13 (3): the head of a drawn-on stroke is not a straight cut. The stroke is split across its width into
 * lanes (bristles); each lane's head sits a little behind or ahead of the others — a rounded (elliptical) front, the middle
 * bristles leading, plus ragged fingers that differ per stroke (seed) and shiver a little over time (t). Some bristles run
 * ahead of the line. As the stroke completes (b → 1) the lag melts away, so a finished stroke is whole. The tail lifts off
 * the same way: its edges first, a rounded, ragged end left behind.
 * a, b: the stroke's window along its length (0 → 1). head: how far back the outermost bristles sit (share of the length);
 * ragged: how much each bristle wanders. Returns one window per lane, top lane first.
 */
export function bristleLanes(seed: number, n: number, a: number, b: number, t: number, head: number, ragged: number): { a: number; b: number }[] {
  const out: { a: number; b: number }[] = [];
  const melt = 1 - Math.pow(Math.max(0, Math.min(1, b)), 8);
  const lift = Math.min(1, a * 10);
  for (let i = 0; i < n; i++) {
    const x = -1 + (2 * i + 1) / n;
    const ell = 1 - Math.sqrt(Math.max(0, 1 - x * x));
    const h1 = hash01(seed, i);
    const h2 = hash01(seed + 0.37, i);
    const h3 = hash01(seed + 0.71, i);
    // a bristle running ahead (negative lag) or trailing, and its shiver
    const lead = (h1 - 0.42) * 2 * ragged;
    const shiver = Math.sin(t * (6 + h2 * 5) + h2 * 6.283) * ragged * 0.3;
    const bi = clamp01(b - (head * ell + lead + shiver) * melt);
    const tailLag = (h3 - 0.5) * 2 * ragged;
    const ai = a > 0 ? Math.min(bi, clamp01(a + (head * 0.8 * ell + tailLag) * lift)) : 0;
    out.push({ a: ai, b: bi });
  }
  return out;
}

/** the same for a traced ring: rings of the disc (inner → outer) each traced round to a slightly different angle — a rounded,
 *  ragged brush head going round instead of a straight radial cut. arc: radians drawn so far (0 → 2π). */
export function ringLanes(seed: number, n: number, arc: number, t: number, head = 0.42, ragged = 0.14): number[] {
  const full = Math.PI * 2;
  const melt = 1 - Math.pow(Math.min(1, arc / full), 8);
  const out: number[] = [];
  for (let j = 0; j < n; j++) {
    const x = -1 + (2 * j + 1) / n;
    const ell = 1 - Math.sqrt(Math.max(0, 1 - x * x));
    const h1 = hash01(seed, j + 11);
    const h2 = hash01(seed + 0.53, j + 11);
    const lead = (h1 - 0.42) * 2 * ragged;
    const shiver = Math.sin(t * (5 + h2 * 4) + h2 * 6.283) * ragged * 0.3;
    out.push(Math.max(0, Math.min(full, arc - (head * ell + lead + shiver) * melt)));
  }
  return out;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** a steady pseudo-random 0 → 1 for (seed, index) */
export function hash01(seed: number, i: number) {
  const s = Math.sin(seed * 12.9898 + i * 78.233 + 0.5) * 43758.5453;
  return s - Math.floor(s);
}
