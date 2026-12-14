/**
 * Pluto's own ink (stage 2 polish, client 2026-12-14: 冥王星 — その惑星らしい筆のエフェクト、グローなし).
 *
 * Pluto is snow, night and books, so its effects are written in ink on paper rather than lit: a falling book leaves a
 * trail of small brush dabs (lilac, haze and snow-white paint, pale-gold flecks — ink and gold leaf shaken off its pages)
 * instead of a glowing streak; the sparks it sheds are tiny ink stars. Every dab is one stroke cut out of the brush atlas
 * (public/brushui, white on clear), tinted once into a small canvas, then drawn with plain `source-over` at a uniform
 * scale — never stretched, never additive. Cheap: a few dozen drawImage calls a frame.
 */

const SPRITES = ['dry-0', 'dry-2', 'dry-4', 'band-1', 'star-0', 'star-2', 'bloom-1'] as const;
type SpriteId = (typeof SPRITES)[number];

/** Pluto's ink: night indigo, the lilac of its sky, pale gold (the books' gilt), snow white */
export const PLUTO_INK = { night: '#2e2a5e', lilac: '#a7b4ff', haze: '#d9ccff', gilt: '#f1dca0', snow: '#fbf8ff' } as const;

const cache = new Map<string, HTMLCanvasElement>();
const loads = new Map<SpriteId, Promise<HTMLImageElement | null>>();

function load(id: SpriteId): Promise<HTMLImageElement | null> {
  let p = loads.get(id);
  if (!p) {
    p = new Promise((res) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = `/brushui/${id}.webp`;
    });
    loads.set(id, p);
  }
  return p;
}

/** one stroke tinted into its own small canvas (made once per sprite and colour) */
function tinted(im: HTMLImageElement, id: string, colour: string, max = 96): HTMLCanvasElement {
  const key = `${id}|${colour}|${max}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(im.naturalWidth * k));
  c.height = Math.max(1, Math.round(im.naturalHeight * k));
  const x = c.getContext('2d')!;
  x.drawImage(im, 0, 0, c.width, c.height);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = colour;
  x.fillRect(0, 0, c.width, c.height);
  cache.set(key, c);
  return c;
}

export interface InkArt {
  /** trail dabs: [canvas, colour weight] */
  dabs: HTMLCanvasElement[];
  /** tiny ink stars */
  stars: HTMLCanvasElement[];
}

/** the trail's strokes, tinted in Pluto's ink (resolves even if a file is missing: fewer dabs) */
export async function loadPlutoInk(accent?: string): Promise<InkArt> {
  const ims = await Promise.all(SPRITES.map((id) => load(id)));
  const by = new Map<SpriteId, HTMLImageElement>();
  SPRITES.forEach((id, i) => ims[i] && by.set(id, ims[i]!));
  const dabs: HTMLCanvasElement[] = [];
  const stars: HTMLCanvasElement[] = [];
  // on Pluto's night sky the ink is pale (lilac, haze, snow) with a deeper lilac for body — night indigo would vanish
  const ink = ['#7d76c8', PLUTO_INK.lilac, PLUTO_INK.haze, PLUTO_INK.haze, PLUTO_INK.snow, accent ?? PLUTO_INK.lilac];
  for (const id of ['dry-0', 'dry-2', 'dry-4', 'band-1'] as const) {
    const im = by.get(id);
    if (im) for (const c of ink) dabs.push(tinted(im, id, c));
  }
  for (const id of ['star-0', 'star-2', 'bloom-1'] as const) {
    const im = by.get(id);
    if (im) for (const c of [PLUTO_INK.gilt, PLUTO_INK.snow, PLUTO_INK.haze]) stars.push(tinted(im, id, c, 48));
  }
  return { dabs, stars };
}

interface Dab {
  x: number;
  y: number;
  r: number;
  size: number;
  img: number;
  star: boolean;
  life: number;
  max: number;
  vx: number;
  vy: number;
}

/**
 * A trail of brush dabs behind a moving point. `emit` each frame with the head's position and the direction the trail
 * runs (away from the motion); `draw` paints and ages them. Dabs are laid along the motion, each turned to it with a
 * little jitter, the newest biggest; flecks of gilt and snow-white ink stars fall off and drift down.
 */
export class InkTrail {
  private dabs: Dab[] = [];
  private seed = 1;
  constructor(private art: InkArt | null = null, private cap = 140) {}
  setArt(a: InkArt | null) {
    this.art = a;
  }
  private rnd() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }
  clear() {
    this.dabs.length = 0;
  }
  /** lay new dabs between the head and a point `len` back along (dx, dy); `w` the trail's width; `amount` 0–1 */
  emit(x: number, y: number, dx: number, dy: number, len: number, w: number, amount: number, behind = 0) {
    const a = this.art;
    if (!a || !a.dabs.length || amount <= 0.01) return;
    const l = Math.hypot(dx, dy) || 1;
    const ux = dx / l;
    const uy = dy / l;
    // start behind the thing that leaves the trail (a book covers its own head)
    x += ux * behind;
    y += uy * behind;
    const ang = Math.atan2(uy, ux);
    const n = Math.round(4 * amount) + 1;
    for (let i = 0; i < n; i++) {
      // most near the head, a few thrown further back
      // laid near the moving head: the motion itself draws the trail out (dabs stay where they landed)
      const t = Math.pow(this.rnd(), 1.6) * Math.min(len * 0.5, w * 0.9);
      const side = (this.rnd() - 0.5) * w * 0.7;
      this.dabs.push({
        x: x + ux * t - uy * side,
        y: y + uy * t + ux * side,
        r: ang + (this.rnd() - 0.5) * 0.5,
        size: w * (0.45 + this.rnd() * 0.5),
        img: Math.floor(this.rnd() * a.dabs.length),
        star: false,
        life: 0,
        max: 0.9 + this.rnd() * 0.9,
        vx: ux * 10,
        vy: uy * 10 + 8,
      });
    }
    if (a.stars.length && this.rnd() < 0.55 * amount)
      this.dabs.push({
        x: x + (this.rnd() - 0.5) * w,
        y: y + (this.rnd() - 0.5) * w,
        r: this.rnd() * Math.PI * 2,
        size: w * (0.16 + this.rnd() * 0.16),
        img: Math.floor(this.rnd() * a.stars.length),
        star: true,
        life: 0,
        max: 1 + this.rnd() * 0.8,
        vx: (this.rnd() - 0.5) * 50,
        vy: 24 + this.rnd() * 40,
      });
    if (this.dabs.length > this.cap) this.dabs.splice(0, this.dabs.length - this.cap);
  }
  /** one fleck lifting off an open page: a small pale dab or a gilt star that rises slowly and soaks away */
  drift(x: number, y: number, w: number) {
    const a = this.art;
    if (!a) return;
    const star = this.rnd() < 0.55 && a.stars.length > 0;
    if (!star && !a.dabs.length) return;
    this.dabs.push({
      x,
      y,
      r: -Math.PI / 2 + (this.rnd() - 0.5) * 0.9,
      size: star ? w * (0.1 + this.rnd() * 0.1) : w * (0.2 + this.rnd() * 0.16),
      img: Math.floor(this.rnd() * (star ? a.stars.length : a.dabs.length)),
      star,
      life: 0,
      max: 1.6 + this.rnd() * 1.4,
      vx: (this.rnd() - 0.5) * 16,
      vy: -(18 + this.rnd() * 26),
    });
    if (this.dabs.length > this.cap) this.dabs.splice(0, this.dabs.length - this.cap);
  }
  /** the book opening: a ring of ink spatter and gilt flecks flung out from (x, y) */
  burst(x: number, y: number, w: number, n = 22) {
    const a = this.art;
    if (!a) return;
    for (let j = 0; j < n; j++) {
      const ang = (j / n) * Math.PI * 2 + this.rnd() * 0.3;
      const sp = 60 + this.rnd() * 130;
      const star = j % 3 !== 0 && a.stars.length > 0;
      if (!star && !a.dabs.length) continue;
      this.dabs.push({
        x,
        y,
        r: ang,
        size: star ? w * (0.12 + this.rnd() * 0.12) : w * (0.35 + this.rnd() * 0.3),
        img: Math.floor(this.rnd() * (star ? a.stars.length : a.dabs.length)),
        star,
        life: 0,
        max: 1 + this.rnd() * 0.6,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp * 0.8 - 40,
      });
    }
    if (this.dabs.length > this.cap) this.dabs.splice(0, this.dabs.length - this.cap);
  }
  get count() {
    return this.dabs.length;
  }
  /** paint and age; `fade` 0–1 dims the whole trail (the book opening, leaving) */
  draw(ctx: CanvasRenderingContext2D, dt: number, fade = 1) {
    const a = this.art;
    if (!a || !this.dabs.length) return;
    const prevOp = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'source-over';
    let keep = 0;
    for (const d of this.dabs) {
      d.life += dt;
      if (d.life >= d.max) continue;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.star && d.vy > 0) d.vy += 30 * dt;
      const u = d.life / d.max;
      // ink lands at once, then soaks away
      const alpha = (u < 0.08 ? u / 0.08 : 1 - (u - 0.08) / 0.92) * fade * (d.star ? 0.95 : 0.85);
      const img = d.star ? a.stars[d.img % a.stars.length] : a.dabs[d.img % a.dabs.length];
      const s = d.size * (d.star ? 1 : 1 - u * 0.25);
      const h = s * (img.height / img.width);
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.r);
      ctx.drawImage(img, -s / 2, -h / 2, s, h);
      ctx.restore();
      this.dabs[keep++] = d;
    }
    this.dabs.length = keep;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = prevOp;
  }
}
