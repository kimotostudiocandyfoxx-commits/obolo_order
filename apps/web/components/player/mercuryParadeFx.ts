/**
 * 船のパレード's night-sea atmosphere (client 2026-12-08: 「船などが固まってる感じがして、少ししょぼく見えた…幻想的な感じ」).
 *
 * Two canvases around the boats, drawn from the parade's one frame loop:
 *  - back (over the harbour picture, under the boats): the aurora breathing, stars twinkling, the moon's glow and its
 *    shimmering road on the water, sparkles on the swell, a mist band at the horizon, the next two boats waiting far
 *    out, sky lanterns in the member's colour rising when their boat arrives, glowing motes over the water, the wake
 *    and the beat's ripple rings round the hull, and the light path that opens on the water for an arriving boat.
 *  - front (over the boats, under the words and buttons): petals in the member's colour drifting by, and the
 *    sea-glow sparks that rise from the wake on the beat.
 *
 * The music drives it: SongDeck.energy() (the low end) gives a beat pulse (an onset over its running mean); a song
 * the graph cannot hear falls back to a steady pulse, so the scene never goes dead. Pixel budget per canvas, no
 * ctx.filter, nothing allocated per frame except the few new particles, everything gentler with reduced motion.
 */

export interface ParadeScene {
  /** the harbour picture's natural size and where its key points sit (fractions of the picture) */
  pic: { w: number; h: number; horizon: number; moon: { x: number; y: number; r: number } };
  /** object-position y of the picture (cover) */
  posY: number;
  /** v2 (the members' own ship scenes): the picture's box on the screen in css px, instead of cover */
  box?: { left: number; top: number; width: number; height: number };
  /** where the two waiting boats float, as fractions of the screen's width */
  waitAt?: readonly [number, number];
}

export const PARADE_SCENE: Record<'tall' | 'wide', ParadeScene> = {
  tall: { pic: { w: 864, h: 1536, horizon: 0.425, moon: { x: 0.713, y: 0.128, r: 0.088 } }, posY: 0.7 },
  wide: { pic: { w: 1536, h: 864, horizon: 0.525, moon: { x: 0.66, y: 0.183, r: 0.043 } }, posY: 0.7 },
};

/** where the picture's point (fx, fy) lands on a W×H screen with object-fit: cover and object-position 50% posY */
export function coverPoint(s: ParadeScene, W: number, H: number, fx: number, fy: number): { x: number; y: number; k: number } {
  if (s.box) return { x: s.box.left + fx * s.box.width, y: s.box.top + fy * s.box.height, k: s.box.width / s.pic.w };
  const k = Math.max(W / s.pic.w, H / s.pic.h);
  const dw = s.pic.w * k;
  const dh = s.pic.h * k;
  const ox = (W - dw) * 0.5;
  const oy = (H - dh) * s.posY;
  return { x: ox + fx * dw, y: oy + fy * dh, k };
}

/** a beat follower: onsets of the low end over its running mean; a steady pulse when the music can't be heard */
export class BeatFollow {
  private mean = 0;
  private lastHit = -10;
  private lastHeard = -10;
  /** 0…1, jumps to 1 on a beat and decays */
  pulse = 0;
  /** 0…1, the music's loudness, smoothed (choruses lift it) */
  level = 0;
  /** true on the frame a beat landed */
  hit = false;

  step(e: number, t: number, dt: number) {
    this.hit = false;
    if (e > 0.02) this.lastHeard = t;
    const heard = t - this.lastHeard < 2.5;
    if (heard) {
      this.mean += (e - this.mean) * Math.min(1, dt * 3);
      this.level += (e - this.level) * Math.min(1, dt * 1.2);
      if (e > this.mean * 1.18 + 0.03 && e > 0.18 && t - this.lastHit > 0.28) this.beat(t);
    } else {
      // no sound to hear (no CORS, or between songs): a calm 100 bpm so the sea keeps breathing
      this.level += (0.35 - this.level) * Math.min(1, dt * 0.5);
      if (t - this.lastHit > 0.6) this.beat(t);
    }
    this.pulse = Math.max(0, this.pulse - dt * 3.2);
  }

  private beat(t: number) {
    this.lastHit = t;
    this.pulse = 1;
    this.hit = true;
  }
}

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  ph: number;
  hue: 0 | 1;
}
interface Lantern {
  /** a far one drifting up from the horizon (drawn behind the boats) */
  far: boolean;
  x: number;
  y: number;
  vy: number;
  sway: number;
  ph: number;
  born: number;
  s: number;
}
interface Ring {
  born: number;
  x: number;
  y: number;
  w: number;
}
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  r: number;
}
interface Petal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  s: number;
  ph: number;
  tone: number;
}

export interface BoatNow {
  /** centre x of the hull on the screen */
  x: number;
  /** the waterline y on the screen */
  y: number;
  /** hull width on the screen */
  w: number;
  /** px/s, negative sailing left */
  vx: number;
}

export interface WaitingBoat {
  img: HTMLImageElement | null;
  colour: string;
}

const rgb = (hex: string): [number, number, number] => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [190, 215, 255];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgba = (c: [number, number, number], a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;

/** a soft round light, drawn once and stamped (much cheaper than a gradient per particle) */
function dot(c: [number, number, number], size = 64): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const x = cv.getContext('2d')!;
  const h = size / 2;
  const g = x.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0, rgba(c, 1));
  g.addColorStop(0.25, rgba(c, 0.55));
  g.addColorStop(1, rgba(c, 0));
  x.fillStyle = g;
  x.fillRect(0, 0, size, size);
  return cv;
}

/** a paper sky lantern in a colour, glowing from inside */
function lanternSprite(c: [number, number, number]): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = 48;
  cv.height = 72;
  const x = cv.getContext('2d')!;
  const glow = x.createRadialGradient(24, 34, 2, 24, 34, 34);
  glow.addColorStop(0, rgba(c, 0.55));
  glow.addColorStop(1, rgba(c, 0));
  x.fillStyle = glow;
  x.fillRect(0, 0, 48, 72);
  const body = x.createLinearGradient(0, 18, 0, 54);
  body.addColorStop(0, 'rgba(255,250,225,0.98)');
  body.addColorStop(0.55, rgba([Math.min(255, c[0] + 80), Math.min(255, c[1] + 70), Math.min(255, c[2] + 40)], 0.95));
  body.addColorStop(1, rgba(c, 0.9));
  x.fillStyle = body;
  x.beginPath();
  x.moveTo(15, 20);
  x.quadraticCurveTo(24, 14, 33, 20);
  x.lineTo(35, 50);
  x.quadraticCurveTo(24, 56, 13, 50);
  x.closePath();
  x.fill();
  x.fillStyle = 'rgba(255,240,180,0.95)';
  x.beginPath();
  x.ellipse(24, 51, 5, 2.2, 0, 0, Math.PI * 2);
  x.fill();
  return cv;
}

/** a petal (an almond shape) in a colour */
function petalSprite(c: [number, number, number]): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = 32;
  cv.height = 20;
  const x = cv.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 32, 20);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(1, rgba(c, 0.95));
  x.fillStyle = g;
  x.beginPath();
  x.moveTo(2, 10);
  x.quadraticCurveTo(16, -2, 30, 10);
  x.quadraticCurveTo(16, 22, 2, 10);
  x.fill();
  return cv;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class ParadeFx {
  private back: CanvasRenderingContext2D | null;
  /** the big soft lights (aurora, moon halo, mist, the colour under the hull, the light path): very few pixels */
  private glow: CanvasRenderingContext2D | null;
  private glowCv: HTMLCanvasElement | null = null;
  private gdpr = 0.3;
  private front: CanvasRenderingContext2D | null;
  private W = 390;
  private H = 844;
  private dpr = 1;
  private scene: ParadeScene = PARADE_SCENE.tall;
  /** v2: the scene picture the light is fitted to (null: the harbour picture) */
  private custom: ParadeScene | null = null;
  private calm: boolean;
  private colour: [number, number, number] = [127, 227, 255];
  private dots = { white: null as HTMLCanvasElement | null, cyan: null as HTMLCanvasElement | null, own: null as HTMLCanvasElement | null, gold: null as HTMLCanvasElement | null };
  private lantern: HTMLCanvasElement | null = null;
  private petal: HTMLCanvasElement | null = null;
  private motes: Mote[] = [];
  private lanterns: Lantern[] = [];
  private rings: Ring[] = [];
  private sparks: Spark[] = [];
  private petals: Petal[] = [];
  private stars: { x: number; y: number; r: number; ph: number; sp: number }[] = [];
  private glints: { fx: number; d: number; ph: number; sp: number; len: number }[] = [];
  private sea: { fx: number; fy: number; ph: number; sp: number }[] = [];
  private waiting: WaitingBoat[] = [];
  private waitDots: HTMLCanvasElement[] = [];
  private waitEls: HTMLImageElement[] = [];
  private aur: HTMLCanvasElement[] = [];
  private mist: HTMLCanvasElement | null = null;
  /** a slow device: fewer particles and a smaller canvas (decided from the frame times) */
  private lite = false;
  private slow = 0;
  private backCv: HTMLCanvasElement | null = null;
  private frontCv: HTMLCanvasElement | null = null;
  private arrivedAt = -100;
  private launchAt = -100;
  private ringT = 0;
  readonly beat = new BeatFollow();

  constructor(glow: HTMLCanvasElement, back: HTMLCanvasElement, front: HTMLCanvasElement, calm: boolean) {
    this.glowCv = glow;
    this.backCv = back;
    this.frontCv = front;
    this.glow = glow.getContext('2d');
    this.back = back.getContext('2d');
    this.front = front.getContext('2d');
    this.calm = calm;
    this.dots.white = dot([235, 248, 255]);
    this.dots.cyan = dot([120, 240, 255]);
    this.dots.gold = dot([255, 222, 150]);
    this.aur = [dot([90, 255, 200], 96), dot([170, 120, 255], 96)];
    this.mist = (() => {
      const c = document.createElement('canvas');
      c.width = 4;
      c.height = 64;
      const x = c.getContext('2d')!;
      const g = x.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, 'rgba(170,205,255,0)');
      g.addColorStop(0.5, 'rgba(170,205,255,1)');
      g.addColorStop(1, 'rgba(170,205,255,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, 4, 64);
      return c;
    })();
    this.setColour('#7fe3ff');
    for (let i = 0; i < 70; i++) this.stars.push({ x: Math.random(), y: Math.random(), r: rnd(0.6, 1.8), ph: rnd(0, 6.3), sp: rnd(0.8, 2.6) });
    for (let i = 0; i < 64; i++) this.glints.push({ fx: rnd(-1, 1), d: Math.pow(Math.random(), 0.8), ph: rnd(0, 6.3), sp: rnd(1.2, 3.4), len: rnd(0.5, 1.4) });
    for (let i = 0; i < 46; i++) this.sea.push({ fx: Math.random(), fy: Math.pow(Math.random(), 0.7), ph: rnd(0, 6.3), sp: rnd(1.5, 4) });
  }

  setColour(hex: string) {
    this.colour = rgb(hex);
    this.dots.own = dot(this.colour);
    this.lantern = lanternSprite(this.colour);
    this.petal = petalSprite(this.colour);
  }

  /** the two far boats are <img>s placed by the frame loop (crisp at any size) */
  setWaitingEls(els: HTMLImageElement[]) {
    this.waitEls = els;
  }

  setWaiting(w: WaitingBoat[]) {
    this.waiting = w.slice(0, 2);
    this.waitDots = this.waiting.map((wb) => dot(rgb(wb.colour), 32));
  }

  /** the back canvas (over the scene, under the boats) and its scale, for the ship's own sparkle (paradeScene ShipFx) */
  get backLayer(): { c: CanvasRenderingContext2D | null; dpr: number } {
    return { c: this.back, dpr: this.dpr };
  }

  /** v2: fit the light to a scene picture (its box, horizon and moon); null: back to the harbour picture */
  setScene(s: ParadeScene | null) {
    this.custom = s;
    if (s) this.scene = s;
  }

  resize(backCv: HTMLCanvasElement, frontCv: HTMLCanvasElement, W: number, H: number, wide: boolean) {
    // soft gradients only: ~40 k pixels are plenty, stretched by the browser
    this.gdpr = Math.min(0.5, Math.sqrt(4e4 / (W * H)));
    if (this.glowCv) {
      this.glowCv.width = Math.max(8, Math.round(W * this.gdpr));
      this.glowCv.height = Math.max(8, Math.round(H * this.gdpr));
    }
    this.W = W;
    this.H = H;
    this.scene = this.custom ?? (wide ? PARADE_SCENE.wide : PARADE_SCENE.tall);
    // soft light needs few pixels: each canvas is drawn at ≤ ~0.5 M pixels and stretched (cheap on every phone)
    this.dpr = Math.min(window.devicePixelRatio || 1, 1, Math.sqrt((this.lite ? 0.3e6 : 0.5e6) / (W * H)));
    for (const cv of [backCv, frontCv]) {
      cv.width = Math.round(W * this.dpr);
      cv.height = Math.round(H * this.dpr);
    }
    if (!this.motes.length) {
      const n = this.calm ? 14 : 34;
      for (let i = 0; i < n; i++) this.motes.push(this.newMote(true));
    }
  }

  private horizonY() {
    return coverPoint(this.scene, this.W, this.H, 0.5, this.scene.pic.horizon).y;
  }

  private newMote(anywhere: boolean): Mote {
    const hy = this.horizonY();
    return {
      x: rnd(0, this.W),
      y: anywhere ? rnd(hy - this.H * 0.04, this.H) : this.H + 10,
      vx: rnd(-6, 6),
      vy: rnd(-16, -5),
      r: rnd(1.4, 3.4),
      ph: rnd(0, 6.3),
      hue: Math.random() < 0.55 ? 1 : 0,
    };
  }

  /** a new boat starts sailing in: the light path opens now, its lanterns lift a little later */
  arrive(t: number, hex: string) {
    this.setColour(hex);
    this.arrivedAt = t;
    this.launchAt = t + 2.6;
  }

  private drawLanterns(c: CanvasRenderingContext2D, far: boolean, t: number, dt: number, hy: number, calm: boolean) {
    const L = this.lantern!;
    const m = Math.min(this.W, this.H);
    for (let i = this.lanterns.length - 1; i >= 0; i--) {
      const l = this.lanterns[i];
      if (l.far !== far) continue;
      const age = t - l.born;
      if (age < 0) continue;
      // the near ones lift fast, then float (the hot air settling)
      const v = far ? l.vy : l.vy * (0.35 + 0.65 * Math.exp(-age * 0.5));
      l.y += v * dt * (calm ? 0.5 : 1);
      const x = l.x + Math.sin(t * 0.8 + l.ph) * l.sway;
      // smaller and fainter as they climb (going away)
      const climb = Math.max(0, Math.min(1, (hy - l.y) / (hy * 0.95)));
      const s = l.s * (1 - climb * 0.6) * m * (far ? 0.06 : 0.085);
      const a = Math.min(1, age / 0.5) * (1 - climb * 0.55) * (0.82 + 0.18 * Math.sin(t * 6 + l.ph));
      if (l.y < -s * 2 || a <= 0.02) {
        this.lanterns.splice(i, 1);
        continue;
      }
      c.globalAlpha = a;
      c.drawImage(L, x - s / 2, l.y - s * 0.75, s, s * 1.5);
    }
    c.globalAlpha = 1;
  }

  private shoot: { x: number; y: number; vx: number; vy: number; born: number } | null = null;
  private nextShoot = 4;
  /** now and then a shooting star crosses the sky (more often when the song is loud) */
  private shootingStars(c: CanvasRenderingContext2D, t: number, dt: number, hy: number) {
    if (!this.shoot && t > this.nextShoot) {
      const fromLeft = Math.random() < 0.5;
      this.shoot = { x: fromLeft ? rnd(0, 0.4) * this.W : rnd(0.6, 1) * this.W, y: rnd(0.03, 0.3) * hy, vx: (fromLeft ? 1 : -1) * rnd(320, 520), vy: rnd(90, 170), born: t };
      this.nextShoot = t + rnd(5, 11) * (1.2 - this.beat.level * 0.6);
    }
    const s = this.shoot;
    if (!s) return;
    const age = t - s.born;
    if (age > 1.1) {
      this.shoot = null;
      return;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    const a = Math.sin((age / 1.1) * Math.PI);
    const len = 0.22;
    const tx = s.x - s.vx * len;
    const ty = s.y - s.vy * len;
    const g = c.createLinearGradient(tx, ty, s.x, s.y);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(1, `rgba(235,250,255,${(0.9 * a).toFixed(3)})`);
    c.strokeStyle = g;
    c.lineWidth = 2;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(tx, ty);
    c.lineTo(s.x, s.y);
    c.stroke();
    const r = 7;
    c.globalAlpha = a;
    c.drawImage(this.dots.white!, s.x - r, s.y - r, r * 2, r * 2);
    c.globalAlpha = 1;
  }

  /** the lighter version (fewer motes and stars, fewer pixels), also asked for by the show's adaptive quality */
  setLite(on: boolean) {
    if (!on || this.lite || !this.backCv || !this.frontCv) return;
    this.lite = true;
    this.motes.length = Math.min(this.motes.length, 14);
    this.stars.length = Math.min(this.stars.length, 36);
    this.glints.length = Math.min(this.glints.length, 36);
    this.sea.length = Math.min(this.sea.length, 24);
    this.resize(this.backCv, this.frontCv, this.W, this.H, this.W > this.H * 1.05);
  }

  frame(t: number, dt: number, energy: number, boat: BoatNow | null) {
    const b = this.beat;
    b.step(energy, t, dt);
    // a phone that can't keep up (frames over ~24 ms for a while) gets the lighter version once
    if (!this.lite) {
      this.slow = dt > 0.024 ? this.slow + dt : Math.max(0, this.slow - dt * 0.5);
      if (this.slow > 1.2) this.setLite(true);
    }
    const back = this.back;
    const front = this.front;
    if (!back || !front) return;
    const { W, H, dpr } = this;
    const hy = this.horizonY();
    const calm = this.calm;

    const glow = this.glow;
    // ═══ glow (big soft lights, few pixels) ═══
    if (glow) {
      glow.setTransform(this.gdpr, 0, 0, this.gdpr, 0, 0);
      glow.clearRect(0, 0, W, H);
      glow.globalCompositeOperation = 'lighter';
    }
    const G = glow ?? back;
    // ═══ back ═══
    back.setTransform(dpr, 0, 0, dpr, 0, 0);
    back.clearRect(0, 0, W, H);
    back.globalCompositeOperation = 'lighter';

    // the aurora breathing: two slow bands of light sweeping across it, brighter on the beat and in loud parts
    {
      const top = coverPoint(this.scene, W, H, 0.5, 0.02).y;
      const bot = coverPoint(this.scene, W, H, 0.5, this.scene.pic.horizon * 0.72).y;
      const hgt = bot - top;
      const lift = 0.07 + b.level * 0.16 + b.pulse * 0.08;
      for (let i = 0; i < 2; i++) {
        const cx = ((t * (0.035 + i * 0.02) + i * 0.5) % 1.4 - 0.2) * W;
        const rw = W * 0.5;
        G.globalAlpha = Math.min(1, lift * (i ? 0.8 : 1));
        G.drawImage(this.aur[i], cx - rw, top + hgt * (0.1 + i * 0.12), rw * 2, hgt * 0.8);
      }
      G.globalAlpha = 1;
    }

    // stars twinkling above the aurora
    {
      const skyB = hy * 0.82;
      const d = this.dots.white!;
      for (const s of this.stars) {
        const a = 0.25 + 0.75 * Math.max(0, Math.sin(t * s.sp + s.ph));
        if (a < 0.3) continue;
        const r = s.r * (2.6 + a * 2);
        back.globalAlpha = a * 0.75;
        back.drawImage(d, s.x * W - r, s.y * skyB - r, r * 2, r * 2);
      }
      back.globalAlpha = 1;
    }

    // the moon: a halo breathing with the music
    const m = this.scene.pic.moon;
    const mp = coverPoint(this.scene, W, H, m.x, m.y);
    const mr = m.r * this.scene.pic.w * mp.k;
    {
      const halo = mr * (2.3 + b.level * 0.5 + b.pulse * 0.25);
      // (a painted scene has its own bright moon: only a faint breath over it)
      G.globalAlpha = this.custom ? 0.08 + b.pulse * 0.06 : 0.28 + b.pulse * 0.12;
      G.drawImage(this.dots.white!, mp.x - halo, mp.y - halo, halo * 2, halo * 2);
      G.globalAlpha = 1;
    }

    // the moon's road on the water: short glints that shiver, wider towards us
    {
      const d = this.dots.white!;
      const span = H - hy;
      for (const g of this.glints) {
        const yy = hy + g.d * span;
        const spread = (0.012 + g.d * 0.16) * W;
        const x = mp.x + g.fx * spread + Math.sin(t * g.sp * 0.7 + g.ph) * spread * 0.18;
        const a = Math.max(0, Math.sin(t * g.sp + g.ph)) * (0.35 + g.d * 0.4) * (0.75 + b.pulse * 0.4);
        if (a < 0.05) continue;
        const len = (6 + g.d * 46) * g.len;
        back.globalAlpha = Math.min(1, a);
        back.drawImage(d, x - len / 2, yy - (1.2 + g.d * 2.4), len, 2.4 + g.d * 4.8);
      }
      back.globalAlpha = 1;
    }

    // sparkles on the swell (the member's colour mixed in)
    {
      const span = H - hy;
      for (let i = 0; i < this.sea.length; i++) {
        const s = this.sea[i];
        const a = Math.pow(Math.max(0, Math.sin(t * s.sp + s.ph)), 6);
        if (a < 0.08) continue;
        const r = (1.6 + s.fy * 5) * (1 + b.pulse * 0.5);
        back.globalAlpha = a * 0.9;
        back.drawImage(i % 3 === 0 ? this.dots.own! : this.dots.cyan!, s.fx * W - r * 2, hy + 6 + s.fy * span - r * 2, r * 4, r * 4);
      }
      back.globalAlpha = 1;
    }

    // the next boats, waiting far out: little silhouettes with a lantern each, drifting on the horizon
    back.globalCompositeOperation = 'source-over';
    {
      // (v2: the waiting ones are their own big ships, cropped: big enough to read)
      const bw = Math.min(W, H) * (this.custom ? 0.15 : 0.095);
      this.waiting.forEach((wb, i) => {
        const side = i === 0 ? -1 : 1;
        const wa = this.scene.waitAt;
        const x = (wa ? W * wa[i] : W * (0.5 + side * (0.28 + i * 0.04))) + Math.sin(t * 0.13 + i * 2) * W * (wa ? 0.012 : 0.03);
        const y = hy + H * 0.026 + i * H * 0.008 + Math.sin(t * 1.1 + i) * 1.2;
        const s = bw * (1 - i * 0.18);
        const el = this.waitEls[i];
        if (el) {
          if (wb.img && el.dataset.src !== wb.img.src) {
            el.src = wb.img.src;
            el.dataset.src = wb.img.src;
          }
          el.style.width = `${s.toFixed(0)}px`;
          el.style.opacity = wb.img ? '0.9' : '0';
          el.style.transform = `translate3d(${(x - s / 2).toFixed(1)}px, ${(y - s * 0.8).toFixed(1)}px, 0) rotate(${(Math.sin(t * 0.9 + i) * 2).toFixed(2)}deg) scaleX(${side > 0 ? -1 : 1})`;
        }
        back.globalCompositeOperation = 'lighter';
        back.globalAlpha = 0.45 + 0.3 * Math.sin(t * 2.3 + i);
        const gr = s * 0.32;
        if (this.waitDots[i]) back.drawImage(this.waitDots[i], x - gr, y - s * 0.45 - gr, gr * 2, gr * 2);
        // its reflection, a soft streak below
        back.globalAlpha = 0.22;
        back.drawImage(this.dots.gold!, x - s * 0.08, y, s * 0.16, s * 0.9);
        back.globalAlpha = 1;
        back.globalCompositeOperation = 'source-over';
      });
    }

    // the mist on the horizon, drifting
    {
      const mh = H * 0.07;
      G.globalCompositeOperation = 'source-over';
      G.globalAlpha = 0.1 + Math.sin(t * 0.3) * 0.03;
      G.drawImage(this.mist!, 0, hy - mh, W, mh * 2);
      G.globalAlpha = 1;
      G.globalCompositeOperation = 'lighter';
    }

    back.globalCompositeOperation = 'lighter';

    // the light path: when a boat sails in, a road of its colour opens on the water from the horizon to it
    const sinceArrive = t - this.arrivedAt;
    if (boat && this.custom) {
      // v2 (the ship painted big in its scene, the horizon behind it): the road opens on the water in front of the bow,
      // from the hull to us — once the new ship is through the mist (arrivedAt is set a little ahead)
      if (sinceArrive >= 0 && sinceArrive < 7) {
        const a = Math.min(1, sinceArrive / 0.8) * Math.max(0, 1 - Math.max(0, sinceArrive - 4) / 3);
        const g = G.createLinearGradient(0, boat.y, 0, H);
        g.addColorStop(0, rgba(this.colour, 0.55 * a));
        g.addColorStop(0.6, rgba(this.colour, 0.22 * a));
        g.addColorStop(1, rgba(this.colour, 0));
        G.fillStyle = g;
        const topW = boat.w * 0.28;
        const botW = boat.w * 0.95;
        G.beginPath();
        G.moveTo(boat.x - topW, boat.y + 4);
        G.lineTo(boat.x + topW, boat.y + 4);
        G.lineTo(boat.x + botW, H);
        G.lineTo(boat.x - botW, H);
        G.closePath();
        G.fill();
      }
    } else if (boat && sinceArrive < 7) {
      const a = Math.min(1, sinceArrive / 0.8) * Math.max(0, 1 - Math.max(0, sinceArrive - 4) / 3);
      const g = G.createLinearGradient(0, hy, 0, boat.y + 20);
      g.addColorStop(0, rgba(this.colour, 0));
      g.addColorStop(0.45, rgba(this.colour, 0.32 * a));
      g.addColorStop(1, rgba(this.colour, 0.7 * a));
      G.fillStyle = g;
      const topW = W * 0.02;
      const botW = boat.w * 0.7;
      const cx = mp.x * 0.35 + boat.x * 0.65;
      G.beginPath();
      G.moveTo(cx - topW, hy);
      G.lineTo(cx + topW, hy);
      G.lineTo(boat.x + botW / 2, boat.y + 18);
      G.lineTo(boat.x - botW / 2, boat.y + 18);
      G.closePath();
      G.fill();
    }

    // the member's colour pooling under the hull, swelling on the beat
    if (boat) {
      const r = boat.w * (0.62 + b.pulse * 0.1);
      // (v2: below the waterline only, so it lights the sea and not the painted hull)
      G.globalAlpha = (0.45 + b.level * 0.3) * (this.custom ? 0.6 : 1);
      G.drawImage(this.dots.own!, boat.x - r, boat.y - (this.custom ? 0 : r * 0.32), r * 2, r * (this.custom ? 0.4 : 0.64));
      G.globalAlpha = 1;
    }

    // ripple rings round the hull on the beat; the wake while sailing
    if (boat && !calm) {
      if (b.hit) this.rings.push({ born: t, x: boat.x, y: boat.y, w: boat.w });
      this.ringT += dt;
      const moving = Math.abs(boat.vx) > 25;
      if (moving && this.ringT > 0.12) {
        this.ringT = 0;
        // the wake spreads behind the stern (the boats sail left: the stern is to the right)
        this.rings.push({ born: t - 0.4, x: boat.x + Math.sign(-boat.vx || 1) * boat.w * 0.38, y: boat.y + 2, w: boat.w * 0.45 });
      }
      back.lineWidth = 1.6;
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        const age = t - r.born;
        if (age > 2.2) {
          this.rings.splice(i, 1);
          continue;
        }
        const k = age / 2.2;
        const rx = r.w * (0.45 + k * 0.7);
        back.strokeStyle = `rgba(200,250,255,${(0.32 * (1 - k)).toFixed(3)})`;
        back.beginPath();
        back.ellipse(r.x, r.y, rx, rx * 0.16, 0, 0, Math.PI * 2);
        back.stroke();
      }
    }

    // sky lanterns: a dozen rise from the water when the boat comes in (and a few always drift up, far away)
    if (t >= this.launchAt && this.launchAt > 0) {
      const n = calm ? 4 : 12;
      for (let i = 0; i < n; i++) {
        const ox = boat ? boat.x + rnd(-0.75, 0.75) * boat.w : rnd(0.2, 0.8) * W;
        // from the deck (about the top of the hull), lifting off one after another
        this.lanterns.push({ far: false, x: ox, y: (boat ? boat.y - boat.w * rnd(0.35, 0.6) : H * 0.6), vy: rnd(-70, -42), sway: rnd(6, 16), ph: rnd(0, 6.3), born: t + i * rnd(0.15, 0.32), s: rnd(0.8, 1.25) });
      }
      this.launchAt = -100;
    }
    if (!calm && Math.random() < dt * 0.25 && this.lanterns.length < 30) {
      this.lanterns.push({ far: true, x: rnd(0.1, 0.9) * W, y: hy + rnd(4, 30), vy: rnd(-9, -5), sway: rnd(2, 5), ph: rnd(0, 6.3), born: t, s: rnd(0.3, 0.5) });
    }
    this.drawLanterns(back, true, t, dt, hy, calm);
    this.shootingStars(back, t, dt, hy);

    // glowing motes over the water, pulsing on the beat
    {
      for (let i = 0; i < this.motes.length; i++) {
        const p = this.motes[i];
        p.x += (p.vx + Math.sin(t * 0.7 + p.ph) * 8) * dt;
        p.y += p.vy * dt * (calm ? 0.4 : 1);
        if (p.y < hy - H * 0.08 || p.x < -20 || p.x > W + 20) this.motes[i] = this.newMote(false);
        const tw = 0.45 + 0.55 * Math.sin(t * 2.2 + p.ph);
        const r = p.r * (3.6 + b.pulse * 2.8);
        back.globalAlpha = Math.min(1, Math.max(0, tw));
        back.drawImage(p.hue ? this.dots.cyan! : this.dots.own!, p.x - r, p.y - r, r * 2, r * 2);
      }
      back.globalAlpha = 1;
    }
    back.globalCompositeOperation = 'source-over';

    // ═══ front ═══
    front.setTransform(dpr, 0, 0, dpr, 0, 0);
    front.clearRect(0, 0, W, H);
    if (calm) this.drawLanterns(front, false, t, dt, hy, calm);
    if (calm) return;

    // the boat's sky lanterns, in front of everything on the water
    this.drawLanterns(front, false, t, dt, hy, calm);

    // sea-glow sparks rising from the wake on the beat
    if (boat && b.hit) {
      const n = 5 + Math.round(b.level * 8);
      for (let i = 0; i < n; i++)
        this.sparks.push({ x: boat.x + rnd(-0.5, 0.5) * boat.w, y: boat.y + rnd(-6, 8), vx: rnd(-14, 14), vy: rnd(-70, -30), born: t, life: rnd(0.9, 1.7), r: rnd(1.6, 3.6) });
    }
    front.globalCompositeOperation = 'lighter';
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      const age = t - s.born;
      if (age > s.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy *= 1 - dt * 0.8;
      const a = 1 - age / s.life;
      const r = s.r * 3.2;
      front.globalAlpha = a;
      front.drawImage(i % 2 ? this.dots.cyan! : this.dots.own!, s.x - r, s.y - r, r * 2, r * 2);
    }
    front.globalAlpha = 1;
    front.globalCompositeOperation = 'source-over';

    // petals drifting by, more when the song is loud
    const want = Math.round((8 + b.level * 18) * (this.lite ? 0.5 : 1));
    if (this.petals.length < want && Math.random() < dt * 4) {
      this.petals.push({ x: W + 20, y: rnd(-0.1, 0.75) * H, vx: rnd(-60, -28), vy: rnd(8, 26), rot: rnd(0, 6.3), vr: rnd(-2, 2), s: rnd(0.6, 1.3), ph: rnd(0, 6.3), tone: Math.random() });
    }
    const P = this.petal!;
    for (let i = this.petals.length - 1; i >= 0; i--) {
      const p = this.petals[i];
      p.x += (p.vx - b.pulse * 18) * dt;
      p.y += (p.vy + Math.sin(t * 1.3 + p.ph) * 14) * dt;
      p.rot += p.vr * dt;
      if (p.x < -30 || p.y > H + 30) {
        this.petals.splice(i, 1);
        continue;
      }
      const s = p.s * Math.min(W, H) * 0.035;
      front.save();
      front.globalAlpha = 0.55 + p.tone * 0.35;
      front.translate(p.x, p.y);
      front.rotate(p.rot);
      // the flutter: the petal turning over (squashed)
      front.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(t * 2.4 + p.ph)));
      front.drawImage(P, -s / 2, -s * 0.31, s, s * 0.62);
      front.restore();
    }
  }
}
