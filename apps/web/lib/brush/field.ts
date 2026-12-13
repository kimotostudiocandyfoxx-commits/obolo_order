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
  /** stretch along the sprite's length (a streak lengthens as it rushes out) */
  stretch: number;
  vStretch: number;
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

export const BRUSH_MAX = 140;

/** ease out (cubic): quick at first, settling — how a dragged brush slows at the end of a stroke */
export const easeOut = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
/** the time fraction at which easeOut reaches y */
const easeOutInv = (y: number) => 1 - Math.cbrt(1 - Math.max(0, Math.min(1, y)));

/** the mood presets (client 2026-12-13), named so any screen can ask for one: field.preset('magic.cast', x, y) */
export const BRUSH_PRESETS = ['mystic.aura', 'mystic.veil', 'magic.cast', 'magic.trail', 'divine.descend', 'divine.halo'] as const;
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
    return { frame, colour, x: 0, y: 0, vx: 0, vy: 0, keep: 1, rot: 0, vr: 0, size: 40, grow: 0, stretch: 1, vStretch: 0, alpha: 1, fadeIn: 0.1, fadeOut: 0.3, life: 1, comp: 'source-over', anchor: 0, twinkle: 0, reveal: 0, revealFrom: 0, arc: 0, arcStart: -Math.PI / 2, delay: 0, seed: this.rnd() };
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
    const f = this.pick(o.kind ?? 'bold', 'mid');
    if (!f) return;
    const dur = o.seconds ?? Math.min(0.9, 0.25 + len / 900);
    const ang = Math.atan2(y2 - y1, x2 - x1);
    this.add(
      {
        ...this.base(f, o.colour ?? this.palette.light),
        x: (x1 + x2) / 2,
        y: (y1 + y2) / 2,
        rot: ang,
        size: len,
        alpha: 0.95,
        fadeIn: 0.02,
        fadeOut: 0.6,
        life: dur + 1,
        reveal: dur,
      },
      true,
    );
    if (o.glints === false) return;
    // glints riding the brush's head: each appears where the head is at that moment
    for (const k of [0.2, 0.45, 0.7, 0.92]) {
      const g = this.pick('glitter', 'star');
      if (!g) break;
      this.add({ ...this.base(g, this.palette.glow), x: x1 + (x2 - x1) * k + this.r(-6, 6), y: y1 + (y2 - y1) * k + this.r(-6, 6), vy: this.r(-24, -8), size: this.r(8, 16), alpha: 1, fadeIn: 0.03, fadeOut: 0.45, life: this.r(0.6, 0.9), comp: 'lighter', twinkle: this.r(4, 7), delay: dur * easeOutInv(k) }, true);
    }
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

  /** an ink bloom spreading at a point, with a few flecks thrown out */
  bloom(x: number, y: number, size = 180, colour = this.palette.light) {
    const f = this.pick('bloom', 'knife');
    if (f)
      this.add(
        {
          ...this.base(f, colour),
          x,
          y,
          rot: this.r(-0.5, 0.5),
          size: this.reduced ? size : size * 0.35,
          grow: this.reduced ? 0 : 2.2,
          alpha: 0.75,
          fadeIn: 0.08,
          fadeOut: 0.55,
          life: 0.95,
        },
        true,
      );
    if (this.reduced) return;
    for (let i = 0; i < 6; i++) {
      const m = this.pick('mote');
      if (!m) break;
      const a = this.r(0, Math.PI * 2);
      const v = this.r(60, 180);
      this.add({ ...this.base(m, this.palette.accent), x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, keep: 0.1, size: this.r(5, 12), alpha: 0.9, fadeIn: 0.03, fadeOut: 0.4, life: this.r(0.5, 0.9) }, true);
    }
  }

  /** a mood preset at (x, y); size is the effect's rough radius in CSS px */
  preset(name: BrushPreset, x: number, y: number, size = 120) {
    if (name === 'mystic.aura') return this.mysticAura(x, y, size);
    if (name === 'mystic.veil') return this.mysticVeil();
    if (name === 'magic.cast') return this.magicCast(x, y, size);
    if (name === 'magic.trail') return this.magicTrail(x, y, size);
    if (name === 'divine.descend') return this.divineDescend(x, y, size);
    if (name === 'divine.halo') return this.divineHalo(x, y, size);
  }

  /** 神秘的: violet ink smoke rising round a point one plume after another, faint runes lighting up one by one round a
   *  ring, a teal glimmer gathering */
  mysticAura(x: number, y: number, r = 120) {
    const ink = MOOD_INKS.mystic;
    const still = this.reduced;
    for (let i = 0; i < 5; i++) {
      const f = this.pick('smoke', 'bloom');
      if (!f) break;
      const a = this.r(0, Math.PI * 2);
      // each plume rises from its foot (drawn on upward), a beat after the one before
      this.add({ ...this.base(f, i % 2 ? ink.main : ink.glint), x: x + Math.cos(a) * r * 0.5, y: y + Math.sin(a) * r * 0.3, vy: still ? 0 : this.r(-34, -18), vx: still ? 0 : this.r(-8, 8), rot: this.r(-0.3, 0.3), size: r * this.r(0.8, 1.3), grow: still ? 0 : 0.25, alpha: 0.5, fadeIn: 0.3, fadeOut: 1, life: still ? 1.6 : this.r(2.2, 3), reveal: 0.7, delay: i * 0.16 }, true);
    }
    // the runes light up in order round the ring
    const a0 = this.r(0, Math.PI * 2);
    for (let i = 0; i < 7; i++) {
      const f = this.pick('rune');
      if (!f) break;
      const a = a0 + (i / 7) * Math.PI * 2;
      this.add({ ...this.base(f, ink.glint), x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.6, vy: still ? 0 : -10, size: this.r(14, 24), alpha: 0.85, fadeIn: 0.25, fadeOut: 0.6, life: this.r(1.4, 2.2), comp: 'lighter', twinkle: still ? 0 : 1.2, delay: 0.3 + i * 0.13 }, true);
    }
    for (let i = 0; i < 8; i++) {
      const f = this.pick('glitter', 'star');
      if (!f) break;
      const a = this.r(0, Math.PI * 2);
      this.add({ ...this.base(f, i % 2 ? ink.second : ink.glint), x: x + Math.cos(a) * r * this.r(0.2, 1.1), y: y + Math.sin(a) * r * this.r(0.2, 0.8), vy: still ? 0 : -12, size: this.r(6, 14), alpha: 0.9, fadeIn: 0.2, fadeOut: 0.5, life: this.r(1, 2), comp: 'lighter', twinkle: still ? 0 : this.r(2, 4), delay: this.r(0.4, 1.3) }, true);
    }
  }

  /** 神秘的: a few long smoke wisps unrolling across the whole screen one after another (a calm backdrop) */
  mysticVeil() {
    const ink = MOOD_INKS.mystic;
    for (let i = 0; i < 6; i++) {
      const f = this.pick('smoke');
      if (!f) break;
      this.add({ ...this.base(f, i % 3 ? ink.main : ink.second), x: this.r(-0.1, 1.1) * this.w, y: this.r(0.2, 1) * this.h, vx: this.reduced ? 0 : this.r(8, 22), vy: this.reduced ? 0 : this.r(-16, -6), rot: this.r(-0.4, 0.4), size: this.w * this.r(0.45, 0.8), grow: this.reduced ? 0 : 0.08, alpha: 0.32, fadeIn: 0.6, fadeOut: 1.6, life: this.r(4, 6), reveal: 1.4, delay: i * 0.4 });
    }
  }

  /** 魔法的: the glyph circle traced round by the brush (a glint riding its tip), then spiral trails thrown out one by one,
   *  then the burst at the centre and glints radiating outward */
  magicCast(x: number, y: number, r = 120) {
    const ink = MOOD_INKS.magic;
    const still = this.reduced;
    const trace = 0.75;
    const g = this.pick('glyph');
    const rot0 = this.r(0, Math.PI * 2);
    const vr = still ? 0 : 0.45;
    if (g) {
      this.add({ ...this.base(g, ink.second), x, y, rot: rot0, vr, size: r * (still ? 2 : 1.4), grow: still ? 0 : 0.35, alpha: 0.95, fadeIn: 0.05, fadeOut: 0.7, life: 1.9, comp: 'lighter', arc: trace, arcStart: -Math.PI / 2 }, true);
      // the glint at the brush's head as it goes round the ring
      const ring = r * 0.62;
      for (let k = 1; k <= 8; k++) {
        const s = this.pick('star', 'glitter');
        if (!s) break;
        const th = k / 8;
        const t = trace * easeOutInv(th);
        const a = rot0 + vr * t - Math.PI / 2 + th * Math.PI * 2;
        this.add({ ...this.base(s, ink.glint), x: x + Math.cos(a) * ring, y: y + Math.sin(a) * ring, size: this.r(12, 20), alpha: 1, fadeIn: 0.02, fadeOut: 0.35, life: 0.45, comp: 'lighter', delay: t }, true);
      }
    }
    for (let i = 0; i < 4; i++) {
      const f = this.pick('spiral');
      if (!f) break;
      const a = (i / 4) * Math.PI * 2 + this.r(-0.3, 0.3);
      const v = still ? 0 : this.r(70, 130);
      this.add({ ...this.base(f, i % 2 ? ink.main : ink.glint), x: x + Math.cos(a) * r * 0.3, y: y + Math.sin(a) * r * 0.3, vx: Math.cos(a) * v, vy: Math.sin(a) * v, keep: 0.3, rot: a, vr: still ? 0 : 2.2, size: r * this.r(0.5, 0.8), alpha: 0.85, fadeIn: 0.05, fadeOut: 0.6, life: 1.1, comp: 'lighter', reveal: 0.3, delay: 0.35 + i * 0.1 }, true);
    }
    const b = this.pick('burst', 'star');
    if (b) this.add({ ...this.base(b, ink.glint), x, y, size: r * 0.5, grow: still ? 0 : 1.4, alpha: 1, fadeIn: 0.04, fadeOut: 0.45, life: 0.6, comp: 'lighter', delay: trace * 0.85 }, true);
    this.glitterIn(x, y, 10, ink.glint, r, trace * 0.85);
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
    const f = this.pick('spiral', 'trail');
    if (f) this.add({ ...this.base(f, this.rnd() < 0.5 ? ink.main : ink.second), x, y, rot: this.r(0, Math.PI * 2), vr: this.r(-2, 2), size: size * this.r(0.7, 1.1), alpha: 0.8, fadeIn: 0.05, fadeOut: 0.5, life: 0.7, comp: 'lighter', reveal: 0.2 });
    const g = this.pick('glitter');
    if (g) this.add({ ...this.base(g, ink.glint), x: x + this.r(-10, 10), y: y + this.r(-10, 10), vy: this.r(10, 40), size: this.r(5, 10), alpha: 1, fadeOut: 0.4, life: 0.7, comp: 'lighter', twinkle: 6 });
  }

  /** 神々しい: gold rays fanning down onto the point one by one (each drawn on from its far, upper end), then the halo
   *  swept round it, then feathers of light drifting down */
  divineDescend(x: number, y: number, r = 120) {
    const ink = MOOD_INKS.divine;
    const still = this.reduced;
    const n = 6;
    for (let i = 0; i < n; i++) {
      const f = this.pick('ray');
      if (!f) break;
      // each ray points down at the point from above, a little fanned; the centre ones first, then outward
      const a = Math.PI / 2 + (i - (n - 1) / 2) * 0.12 + this.r(-0.04, 0.04);
      const order = Math.abs(i - (n - 1) / 2);
      this.add({ ...this.base(f, i % 2 ? ink.main : ink.second), x, y: y - r * 0.2, rot: a, size: Math.max(this.h * 0.6, r * 3), alpha: 0.55, fadeIn: 0.05, fadeOut: 0.9, life: 2, comp: 'lighter', anchor: 1, reveal: 0.55, revealFrom: 0, delay: order * 0.11 }, true);
    }
    this.divineHalo(x, y, r, 0.45);
    for (let i = 0; i < 7; i++) {
      const f = this.pick('feather');
      if (!f) break;
      this.add({ ...this.base(f, ink.glint), x: x + this.r(-1.4, 1.4) * r, y: y - this.r(0.6, 1.8) * r, vx: still ? 0 : this.r(-12, 12), vy: still ? 0 : this.r(20, 45), rot: this.r(-0.8, 0.8), vr: still ? 0 : this.r(-0.8, 0.8), size: this.r(18, 34), alpha: 0.9, fadeIn: 0.3, fadeOut: 0.8, life: this.r(1.8, 2.6), comp: 'lighter', delay: this.r(0.6, 1.4) }, true);
    }
    this.glitterIn(x, y, 12, ink.glint, r, 0.7);
  }

  /** 神々しい: one glowing halo swept round a point from the left, over the top, with a glint at its head */
  divineHalo(x: number, y: number, r = 120, delay = 0) {
    const ink = MOOD_INKS.divine;
    const f = this.pick('halo', 'rim');
    const sweep = 0.6;
    if (f) this.add({ ...this.base(f, ink.second), x, y, rot: this.r(-0.15, 0.15), vr: this.reduced ? 0 : 0.25, size: r * 1.8, grow: this.reduced ? 0 : 0.25, alpha: 0.9, fadeIn: 0.05, fadeOut: 0.7, life: 1.6, comp: 'lighter', arc: sweep, arcStart: Math.PI, delay }, true);
    for (let k = 1; k <= 5; k++) {
      const s = this.pick('star', 'glitter');
      if (!s) break;
      const th = k / 5;
      const a = Math.PI + th * Math.PI;
      this.add({ ...this.base(s, ink.glint), x: x + Math.cos(a) * r * 0.8, y: y + Math.sin(a) * r * 0.55, size: this.r(12, 20), alpha: 1, fadeIn: 0.02, fadeOut: 0.35, life: 0.45, comp: 'lighter', delay: delay + sweep * easeOutInv(th * 0.5) }, true);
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
          size: this.r(70, 150),
          stretch: 0.6,
          vStretch: 2.4,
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
      p.stretch += p.vStretch * t;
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
