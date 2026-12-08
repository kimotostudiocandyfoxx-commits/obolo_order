/**
 * Motes: a light, shared atmosphere layer for the shows (client 2026-12-08: 「エフェクトを入れたり、モーションを組んだり…
 * 雰囲気を上げて」). One small canvas of soft lights: specks drifting in the air (dust in a projector's beam, sparkles
 * over clouds), twinkling and swelling on the beat, and an emitter that sends things up from a point (music notes from
 * a radio, sparks from a stage). The show's own frame loop calls `frame` (no second loop); the canvas is drawn at a
 * small pixel budget and stretched (soft light needs few pixels), with pre-drawn sprites, no gradients per frame and
 * no ctx.filter. Fewer and slower with reduced motion.
 */

export interface MotesOptions {
  /** how many drift at once (halved with reduced motion) */
  count: number;
  /** colours of the specks (hex) */
  colours: string[];
  /** the share of the screen they live in: [left, top, right, bottom] as fractions */
  area?: [number, number, number, number];
  /** px/s upward drift (negative falls) */
  rise?: number;
  /** speck radius in px (before the glow) */
  size?: [number, number];
  /** what the emitter sends up: soft dots, or ♪ notes */
  emit?: 'dots' | 'notes';
  /** how the specks add: 'lighter' (light on a dark scene) or 'source-over' (a bright sky, where added light vanishes) */
  blend?: GlobalCompositeOperation;
}

const hexRgb = (hex: string): [number, number, number] => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [255, 240, 220];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

function softDot(hex: string): HTMLCanvasElement {
  const [r, g, b] = hexRgb(hex);
  const c = document.createElement('canvas');
  c.width = c.height = 48;
  const x = c.getContext('2d')!;
  const gr = x.createRadialGradient(24, 24, 0, 24, 24, 24);
  gr.addColorStop(0, `rgba(${r},${g},${b},1)`);
  gr.addColorStop(0.3, `rgba(${r},${g},${b},.5)`);
  gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = gr;
  x.fillRect(0, 0, 48, 48);
  return c;
}

function noteSprite(hex: string, glyph: string): HTMLCanvasElement {
  const [r, g, b] = hexRgb(hex);
  const c = document.createElement('canvas');
  c.width = c.height = 56;
  const x = c.getContext('2d')!;
  x.font = '900 36px system-ui, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  // readable on a bright sky and a dark one: a soft glow, a deep outline, the colour, a white shine
  x.shadowColor = `rgba(${r},${g},${b},.9)`;
  x.shadowBlur = 8;
  x.lineJoin = 'round';
  x.lineWidth = 5;
  x.strokeStyle = 'rgba(70,24,52,.55)';
  x.strokeText(glyph, 28, 30);
  x.shadowBlur = 0;
  x.fillStyle = `rgb(${r},${g},${b})`;
  x.fillText(glyph, 28, 30);
  x.fillStyle = 'rgba(255,255,255,.45)';
  x.fillText(glyph, 27, 28);
  return c;
}

interface Speck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  ph: number;
  c: number;
}
interface Flyer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  s: number;
  c: number;
  rot: number;
}

export class Motes {
  private ctx: CanvasRenderingContext2D | null;
  private cv: HTMLCanvasElement;
  private W = 390;
  private H = 844;
  private dpr = 1;
  private o: Required<MotesOptions>;
  private dots: HTMLCanvasElement[] = [];
  private notes: HTMLCanvasElement[] = [];
  private specks: Speck[] = [];
  private flyers: Flyer[] = [];
  private calm: boolean;
  private slow = 0;
  private lite = false;

  constructor(cv: HTMLCanvasElement, o: MotesOptions) {
    this.cv = cv;
    this.ctx = cv.getContext('2d');
    this.calm = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.o = { area: [0, 0, 1, 1], rise: 8, size: [1.2, 3], emit: 'dots', blend: 'lighter', ...o };
    this.setColours(o.colours);
  }

  setColours(colours: string[]) {
    this.o.colours = colours.length ? colours : ['#fff3e0'];
    this.dots = this.o.colours.map(softDot);
    this.notes = this.o.emit === 'notes' ? this.o.colours.flatMap((c) => [noteSprite(c, '♪'), noteSprite(c, '♫')]) : [];
  }

  resize(W: number, H: number) {
    this.W = W;
    this.H = H;
    this.dpr = Math.min(window.devicePixelRatio || 1, 1, Math.sqrt((this.lite ? 0.2e6 : 0.35e6) / (W * H)));
    this.cv.width = Math.max(8, Math.round(W * this.dpr));
    this.cv.height = Math.max(8, Math.round(H * this.dpr));
    const want = Math.round(this.o.count * (this.calm ? 0.5 : 1) * (this.lite ? 0.5 : 1));
    while (this.specks.length < want) this.specks.push(this.speck(true));
    this.specks.length = want;
  }

  private speck(anywhere: boolean): Speck {
    const [l, t, r, b] = this.o.area;
    const rise = this.o.rise;
    return {
      x: (l + Math.random() * (r - l)) * this.W,
      y: anywhere ? (t + Math.random() * (b - t)) * this.H : (rise >= 0 ? b : t) * this.H,
      vx: (Math.random() - 0.5) * 10,
      vy: -rise * (0.5 + Math.random()),
      r: this.o.size[0] + Math.random() * (this.o.size[1] - this.o.size[0]),
      ph: Math.random() * 6.3,
      c: Math.floor(Math.random() * this.dots.length),
    };
  }

  /** send `n` things up from (x, y) on the screen (notes from the radio, sparks from a stage) */
  burst(x: number, y: number, n: number, t: number, spread = 40, drift = 0) {
    if (this.calm) n = Math.min(n, 2);
    for (let i = 0; i < n; i++)
      this.flyers.push({ x: x + (Math.random() - 0.5) * spread, y, vx: drift + (Math.random() - 0.5) * 50, vy: -(50 + Math.random() * 60), born: t + i * 0.06, life: 1.6 + Math.random() * 1.2, s: 0.7 + Math.random() * 0.6, c: Math.floor(Math.random() * Math.max(1, this.notes.length || this.dots.length)), rot: (Math.random() - 0.5) * 0.6 });
  }

  /** one frame: `pulse` 0…1 (1 on the beat, decaying) */
  frame(t: number, dt: number, pulse: number) {
    const c = this.ctx;
    if (!c) return;
    // a phone that can't keep up gets half the specks and a smaller canvas, once
    if (!this.lite) {
      this.slow = dt > 0.024 ? this.slow + dt : Math.max(0, this.slow - dt * 0.5);
      if (this.slow > 1.5) {
        this.lite = true;
        this.resize(this.W, this.H);
      }
    }
    const { W, H, dpr } = this;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    c.globalCompositeOperation = this.o.blend;
    const [l, tp, r, b] = this.o.area;
    const k = this.calm ? 0.35 : 1;
    for (let i = 0; i < this.specks.length; i++) {
      const p = this.specks[i];
      p.x += (p.vx + Math.sin(t * 0.6 + p.ph) * 9) * dt * k;
      p.y += p.vy * dt * k;
      if (p.y < tp * H - 20 || p.y > b * H + 20 || p.x < l * W - 20 || p.x > r * W + 20) this.specks[i] = this.speck(false);
      const tw = 0.4 + 0.6 * Math.max(0, Math.sin(t * 1.9 + p.ph));
      const rr = p.r * (3.2 + pulse * 2.2);
      c.globalAlpha = tw * (0.7 + pulse * 0.3);
      c.drawImage(this.dots[p.c], p.x - rr, p.y - rr, rr * 2, rr * 2);
    }
    c.globalCompositeOperation = 'source-over';
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i];
      const age = t - f.born;
      if (age < 0) continue;
      if (age > f.life) {
        this.flyers.splice(i, 1);
        continue;
      }
      f.x += (f.vx + Math.sin(t * 2 + i) * 18) * dt;
      f.y += f.vy * dt;
      f.vy *= 1 - dt * 0.6;
      const a = Math.min(1, age / 0.25) * (1 - age / f.life);
      const s = (this.notes.length ? 38 : 16) * f.s * (0.8 + Math.min(1, age * 2) * 0.3);
      c.globalAlpha = a;
      if (this.notes.length) {
        c.save();
        c.translate(f.x, f.y);
        c.rotate(f.rot + Math.sin(t * 3 + i) * 0.2);
        c.drawImage(this.notes[f.c % this.notes.length], -s / 2, -s / 2, s, s);
        c.restore();
      } else c.drawImage(this.dots[f.c % this.dots.length], f.x - s, f.y - s, s * 2, s * 2);
    }
    c.globalAlpha = 1;
  }
}

/** a beat's pulse from its clock: 1 on each beat, decaying (0 with no clock) */
export function beatPulse(now: number, t0: number, bpm: number, sharp = 5): number {
  if (!bpm || !Number.isFinite(t0) || now < t0) return 0;
  const ph = ((now - t0) * bpm) / 60;
  return Math.exp(-(ph - Math.floor(ph)) * sharp);
}
