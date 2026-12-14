/**
 * The record race's drawing (client 2026-12-07: 「レースのところはいろんな部分がカタカタ」). Measured on a 4×-slowed
 * phone at devicePixelRatio 3: the frame was spent closing thousands of tiny road quads, resampling the big sky picture,
 * scaling the full-size sprites and name text every frame, and running a canvas `filter` on the rider. Everything that
 * doesn't change frame to frame is now drawn ONCE into an offscreen canvas and only blitted; the road is a few long
 * strips plus stroked grooves.
 */
import { tint } from './controls';
import { MAGIC_ROUND } from './controls';
import type { Projected } from '@/lib/player/race/track';

/**
 * Does this browser's 2D canvas run `filter`? (client 2026-12-07, R54 on iPad: Safari has no canvas filter — a
 * `filter` there is silently ignored, so nothing may depend on one.)
 */
let filterOk: boolean | null = null;
export function canvasFilter(): boolean {
  if (filterOk != null) return filterOk;
  try {
    const g = document.createElement('canvas').getContext('2d');
    if (!g || !('filter' in g)) return (filterOk = false);
    g.filter = 'blur(2px)';
    filterOk = g.filter === 'blur(2px)';
  } catch {
    filterOk = false;
  }
  return filterOk;
}

/** a shape's silhouette in one colour (no filter: the picture, then the colour kept only where it is) */
function silhouette(src: CanvasImageSource, w: number, h: number, colour: string): HTMLCanvasElement {
  const c = mk(w, h);
  const g = c.getContext('2d')!;
  g.drawImage(src, 0, 0, w, h);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = colour;
  g.fillRect(0, 0, w, h);
  return c;
}

export const mk = (w: number, h: number): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};

/** what a back view's alpha says: where the head starts, how wide the shoulders are, where the waist is (image px) */
export interface BackShape {
  head: number;
  shoulder: number;
  waist: number;
  cx: number;
  w: number;
  h: number;
}

/**
 * Measure a back view (client 2026-12-07: 「カートに乗ってるように見えない」): the head's top, the shoulder width (the
 * body's typical width just below the head) and the waist (the narrowest row in the middle band), from its alpha —
 * so every member's back and every cast back sits in the seat the same way. A picture that can't be read (a host
 * without CORS) gets typical standing-figure proportions.
 */
export function measureBack(img: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width: number; height: number }): BackShape {
  const iw = (img.naturalWidth || img.width) as number;
  const ih = (img.naturalHeight || img.height) as number;
  const guess: BackShape = { head: ih * 0.03, shoulder: iw * 0.5, waist: ih * 0.52, cx: iw / 2, w: iw, h: ih };
  try {
    const S = 160 / Math.max(iw, ih);
    const w = Math.max(8, Math.round(iw * S));
    const h = Math.max(8, Math.round(ih * S));
    const c = mk(w, h);
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    const rows: { l: number; r: number }[] = [];
    let top = -1;
    let bottom = -1;
    for (let y = 0; y < h; y++) {
      let l = -1;
      let r = -1;
      for (let x = 0; x < w; x++)
        if (d[(y * w + x) * 4 + 3] > 96) {
          if (l < 0) l = x;
          r = x;
        }
      rows.push({ l, r });
      if (l >= 0) {
        if (top < 0) top = y;
        bottom = y;
      }
    }
    if (top < 0 || bottom - top < 10) return guess;
    const fh = bottom - top;
    const widths = (from: number, to: number) => {
      const out: number[] = [];
      for (let y = Math.round(top + fh * from); y <= Math.round(top + fh * to); y++) if (rows[y].l >= 0) out.push(rows[y].r - rows[y].l + 1);
      return out.sort((a, b) => a - b);
    };
    const sh = widths(0.14, 0.34);
    const shoulder = sh.length ? sh[Math.floor(sh.length * 0.6)] : w * 0.5;
    // the waist: the narrowest row between 40 % and 62 % (arms by the sides can hide it: then 52 %)
    let waist = top + fh * 0.52;
    let minW = Infinity;
    for (let y = Math.round(top + fh * 0.4); y <= Math.round(top + fh * 0.62); y++) {
      const rw = rows[y].l >= 0 ? rows[y].r - rows[y].l : Infinity;
      if (rw < minW * 0.97) {
        minW = rw;
        waist = y;
      }
    }
    let cx = 0;
    let n = 0;
    for (let y = Math.round(top + fh * 0.14); y <= Math.round(top + fh * 0.34); y++)
      if (rows[y].l >= 0) {
        cx += (rows[y].l + rows[y].r) / 2;
        n++;
      }
    return { head: top / S, shoulder: shoulder / S, waist: waist / S, cx: (n ? cx / n : w / 2) / S, w: iw, h: ih };
  } catch {
    return guess;
  }
}

/**
 * Where the rider sits on the kart picture (fractions of its square), from the painted kart (640 px): the seat's cushion
 * line, behind the tonearm bar, is at about y 0.545; the seat is 0.21 wide; the cockpit body is drawn over everything
 * below that line (the rider's hips sink in, like the Mercury minis' boat → character → front layer).
 */
const SEAT_OLD = { waistY: 0.57, cutY: 0.546, shoulder: 0.34, cx: 0.5 };
export const SEAT = { waistY: 0.57, cutY: 0.546, shoulder: 0.34, cx: 0.5 };
/**
 * quality pass 2026-12-08 (proposal #1: the ride's vehicle is the home's): the home's own pastel record kart painted from
 * behind (public/planets/saturn/race/kart-back.webp, a 640 square, the kart's top at 0.355): the cockpit's rim in front
 * of the seat at y 0.662, the seat back 0.32 wide. Not tinted — its own pastel colours, like on the home.
 */
export const SEAT_BACK = { waistY: 0.685, cutY: 0.662, shoulder: 0.32, cx: 0.5 };
export type KartCanvas = HTMLCanvasElement & { seat?: typeof SEAT };

/** the home's kart from behind as the race's kart canvas (its own colours, its own seat) */
export function backKart(img: HTMLImageElement | null): KartCanvas | null {
  if (!img || !img.naturalWidth) return null;
  const c = mk(img.naturalWidth, img.naturalHeight) as KartCanvas;
  c.getContext('2d')!.drawImage(img, 0, 0);
  c.seat = SEAT_BACK;
  return c;
}

export interface Ride {
  canvas: HTMLCanvasElement;
  /** extra height above the kart's square (css px at this kart width) where the rider's head goes */
  top: number;
  /** the blur's margin on every side (css px) */
  pad: number;
}

/**
 * The kart with its rider sitting IN it, as one sprite: the tinted kart → the rider's contact shadow on the seat → the
 * rider (scaled by their shoulders, waist on the seat line, tinted with the kart's colour, shaded toward the cockpit, a
 * rim of the colour on their top edge) → the kart's front (everything below the seat line) over their hips.
 */
export function buildRide(kart: KartCanvas, rider: { img: CanvasImageSource; shape: BackShape; filter: string } | null, kw: number, dpr: number, colour: string): Ride {
  const SEAT = kart.seat ?? SEAT_OLD;
  const K = kw * dpr;
  let topCss = 0;
  let place: { x: number; y: number; w: number; h: number; sx: number; sy: number; sw: number; sh: number } | null = null;
  if (rider) {
    const s = rider.shape;
    let scale = (SEAT.shoulder * kw) / Math.max(1, s.shoulder);
    // a long torso (a tall coat, a hood) never towers over the kart: head-to-seat at most 0.42 of the kart
    const torso = (s.waist - s.head) * scale;
    if (torso > kw * 0.42) scale *= (kw * 0.42) / torso;
    const waistCss = SEAT.waistY * kw;
    const headCss = waistCss - (s.waist - s.head) * scale;
    // only what is above the cockpit is drawn (a little below the waist so no gap shows at the rim)
    const cropTo = s.waist + (s.waist - s.head) * 0.12;
    topCss = Math.max(0, -headCss + 4);
    place = {
      x: SEAT.cx * kw - s.cx * scale,
      y: headCss + topCss,
      w: s.w * scale,
      h: (cropTo - s.head) * scale,
      sx: 0,
      sy: s.head,
      sw: s.w,
      sh: cropTo - s.head,
    };
  }
  const c = mk(K, (kw + topCss) * dpr);
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  g.drawImage(kart, 0, topCss, kw, kw);
  if (rider && place) {
    // the rider alone, with the kart's colour on them
    const r = mk(place.w * dpr, place.h * dpr);
    const rg = r.getContext('2d')!;
    rg.scale(dpr, dpr);
    if (rider.filter && canvasFilter()) rg.filter = rider.filter;
    rg.drawImage(rider.img, place.sx, place.sy, place.sw, place.sh, 0, 0, place.w, place.h);
    if (canvasFilter()) rg.filter = 'none';
    rg.globalCompositeOperation = 'source-atop';
    rg.fillStyle = tint(colour, 0.14);
    rg.fillRect(0, 0, place.w, place.h);
    // shaded toward the cockpit (the lower body is in the seat's shadow)
    const sh = rg.createLinearGradient(0, place.h * 0.55, 0, place.h);
    sh.addColorStop(0, 'rgba(10,6,20,0)');
    sh.addColorStop(1, 'rgba(10,6,20,.55)');
    rg.fillStyle = sh;
    rg.fillRect(0, 0, place.w, place.h);
    // a rim of the kart's colour on the top edges (light from the course's glow)
    const rim = rg.createLinearGradient(0, 0, 0, place.h * 0.35);
    rim.addColorStop(0, tint(colour, 0.35));
    rim.addColorStop(1, tint(colour, 0));
    rg.globalCompositeOperation = 'source-atop';
    rg.fillStyle = rim;
    rg.fillRect(0, 0, place.w, place.h);
    // the contact shadow on the seat back, then the rider
    g.save();
    g.globalAlpha = 0.38;
    g.drawImage(silhouette(r, r.width, r.height, '#000'), place.x + kw * 0.012, place.y + kw * 0.018, place.w, place.h);
    g.restore();
    g.drawImage(r, place.x, place.y, place.w, place.h);
    // the cockpit's front over the hips: the kart again, only below the seat line
    const cut = SEAT.cutY * kw;
    g.drawImage(kart, 0, cut * (kart.height / kw), kart.width, kart.height - cut * (kart.height / kw), 0, topCss + cut, kw, kw - cut);
  }
  // a touch of depth of field (client 2026-12-07: the kart is right in front of the camera; the road ahead stays sharp),
  // made once here — never a filter per frame
  const blurPx = Math.max(0.6, kw / 320) * dpr;
  const out = mk(c.width + 8, c.height + 8);
  const og = out.getContext('2d')!;
  if (canvasFilter()) {
    og.filter = `blur(${blurPx.toFixed(2)}px)`;
    og.drawImage(c, 4, 4);
    og.filter = 'none';
  } else {
    // (no canvas filter, Safari: a soft blur from four half-strength copies a fraction of a pixel apart)
    const d = Math.min(1.2, blurPx * 0.6);
    og.globalAlpha = 0.5;
    og.drawImage(c, 4 - d, 4);
    og.drawImage(c, 4 + d, 4);
    og.globalAlpha = 0.5;
    og.drawImage(c, 4, 4 - d);
    og.drawImage(c, 4, 4 + d);
    og.globalAlpha = 1;
  }
  return { canvas: out, top: topCss, pad: 4 / dpr };
}

/** the kart painted in a colour: the white/grey body multiplied by the colour, its alpha kept */
export function tintedKart(kart: HTMLImageElement | null, colour: string): HTMLCanvasElement | null {
  if (!kart || !kart.naturalWidth) return null;
  const c = mk(kart.naturalWidth, kart.naturalHeight);
  const g = c.getContext('2d')!;
  g.drawImage(kart, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = colour;
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(kart, 0, 0);
  g.globalCompositeOperation = 'source-over';
  return c;
}

/**
 * The hologram of whoever is on the mic (client 2026-12-07: 「ホログラムみたいに」): their chibi recoloured to a
 * light-only cyan + member-colour projection with scanlines and a glowing edge, made once per chibi.
 */
export function buildHologram(img: HTMLImageElement, colour: string, px: number): HTMLCanvasElement {
  const iw = img.naturalWidth || 1;
  const ih = img.naturalHeight || 1;
  const s = px / Math.max(iw, ih);
  const w = Math.max(8, Math.round(iw * s));
  const h = Math.max(8, Math.round(ih * s));
  const pad = Math.round(px * 0.08);
  const c = mk(w + pad * 2, h + pad * 2);
  const g = c.getContext('2d')!;
  // the shape in light: desaturated (a blend — Safari has no canvas filter), then washed with cyan and the member's colour
  const body = mk(w, h);
  const bg = body.getContext('2d')!;
  bg.drawImage(img, 0, 0, w, h);
  bg.globalCompositeOperation = 'saturation';
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, w, h);
  bg.globalCompositeOperation = 'destination-in';
  bg.drawImage(img, 0, 0, w, h);
  bg.globalCompositeOperation = 'source-atop';
  const wash = bg.createLinearGradient(0, 0, 0, h);
  wash.addColorStop(0, 'rgba(90,225,255,.5)');
  wash.addColorStop(1, tint(colour, 0.5));
  bg.fillStyle = wash;
  bg.fillRect(0, 0, w, h);
  // scanlines: every third line darker
  bg.fillStyle = 'rgba(0,10,30,.3)';
  for (let y = 0; y < h; y += 3) bg.fillRect(0, y, w, 1);
  // a soft dark panel behind (audit R54: on a bright sky the light figure was too faint to read)
  const pr = g.createRadialGradient(c.width / 2, c.height * 0.55, 0, c.width / 2, c.height * 0.55, Math.max(c.width, c.height) * 0.55);
  pr.addColorStop(0, 'rgba(6,10,28,.55)');
  pr.addColorStop(0.7, 'rgba(6,10,28,.25)');
  pr.addColorStop(1, 'rgba(6,10,28,0)');
  g.fillStyle = pr;
  g.fillRect(0, 0, c.width, c.height);
  // the glowing edge: the shape's cyan silhouette in eight soft offset copies (no blur filter)
  const glow = silhouette(body, w, h, 'rgb(120,240,255)');
  const r = Math.max(2, Math.round(px * 0.018));
  g.globalAlpha = 0.22;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    g.drawImage(glow, pad + Math.cos(a) * r, pad + Math.sin(a) * r);
  }
  g.globalAlpha = 0.96;
  g.drawImage(body, pad, pad);
  g.globalAlpha = 1;
  return c;
}

/** the projector's cone of light (drawn once; stretched to the hologram's size) */
export function buildBeam(colour: string): HTMLCanvasElement {
  const c = mk(128, 256);
  const g = c.getContext('2d')!;
  const grd = g.createLinearGradient(0, 256, 0, 0);
  grd.addColorStop(0, 'rgba(160,250,255,.55)');
  grd.addColorStop(0.5, tint(colour, 0.18));
  grd.addColorStop(1, 'rgba(160,250,255,0)');
  g.fillStyle = grd;
  g.beginPath();
  g.moveTo(64 - 6, 256);
  g.lineTo(64 + 6, 256);
  g.lineTo(128, 0);
  g.lineTo(0, 0);
  g.closePath();
  g.fill();
  return c;
}

/** offscreen caches keyed by what they depend on */
export class RaceCache {
  private skies = new Map<string, HTMLCanvasElement>();
  private groundKey = '';
  private groundG: CanvasGradient | null = null;
  private tints = new Map<string, string>();
  private figs = new Map<number, HTMLCanvasElement>();
  private tags = new Map<string, HTMLCanvasElement>();
  private rideKey = '';
  private rideV: Ride | null = null;
  private holos = new Map<string, HTMLCanvasElement>();
  private beamC: HTMLCanvasElement | null = null;

  /**
   * The sky as one seamless strip (client 2026-12-07: 「空の継ぎ目が見える」): the picture and its mirror image side by
   * side, so tiling it never shows an edge; sized to the screen (device px) once, then only blitted.
   */
  sky(img: HTMLImageElement, W: number, H: number, horizon: number, dpr: number): HTMLCanvasElement {
    // client 2026-12-08 (the scenery changes during a lap): up to three skies kept (the one shown, the one fading in,
    // the next one made ahead); the sky is soft anyway, so it is kept at ≤ 1.25× to stay light on an iPad's memory
    dpr = Math.min(dpr, 1.25);
    const key = `${img.src}|${W}|${H}|${Math.round(horizon)}|${dpr}`;
    const hit = this.skies.get(key);
    if (hit) {
      this.skies.delete(key);
      this.skies.set(key, hit);
      return hit;
    }
    const c = this.paintSky(img, W, H, horizon, dpr);
    this.skies.set(key, c);
    while (this.skies.size > 3) this.skies.delete(this.skies.keys().next().value as string);
    return c;
  }

  private paintSky(img: HTMLImageElement, W: number, H: number, horizon: number, dpr: number): HTMLCanvasElement {
    let sh = horizon + H * 0.14;
    let sw = (img.naturalWidth / img.naturalHeight) * sh * 1.15;
    if (sw < W * 0.7) {
      sh *= (W * 0.7) / sw;
      sw = W * 0.7;
    }
    const pw = Math.round(sw * dpr);
    const ph = Math.round(sh * dpr);
    const c = mk(pw * 2, ph);
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, pw, ph);
    g.save();
    g.translate(pw * 2, 0);
    g.scale(-1, 1);
    g.drawImage(img, 0, 0, pw, ph);
    g.restore();
    return c;
  }

  ground(g: CanvasRenderingContext2D, horizon: number, H: number): CanvasGradient {
    const key = `${Math.round(horizon)}|${H}`;
    if (this.groundG && key === this.groundKey) return this.groundG;
    const grd = g.createLinearGradient(0, horizon, 0, H);
    // quality pass 2026-12-08: a pastel cloud floor of Saturn's record world (it was near-black)
    grd.addColorStop(0, 'rgba(240,200,236,0)');
    grd.addColorStop(0.1, '#e7c2ef');
    grd.addColorStop(0.45, '#bf96e0');
    grd.addColorStop(1, '#7a58ad');
    this.groundG = grd;
    this.groundKey = key;
    return grd;
  }

  tint(colour: string, a: number): string {
    const key = `${colour}|${a}`;
    let v = this.tints.get(key);
    if (!v) {
      v = tint(colour, a);
      this.tints.set(key, v);
    }
    return v;
  }

  /** a kororin's picture at a fixed small size (scaling a 1024-px picture every frame was costly) */
  figure(who: number, img: HTMLImageElement | undefined): HTMLCanvasElement | null {
    const hit = this.figs.get(who);
    if (hit) return hit;
    if (!img || !img.complete || !img.naturalWidth) return null;
    const S = 288;
    const c = mk(S, S);
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    const r = Math.min(S / img.naturalWidth, S / img.naturalHeight);
    const w = img.naturalWidth * r;
    const h = img.naturalHeight * r;
    g.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
    this.figs.set(who, c);
    return c;
  }

  /** a name plate, drawn once per name / size / colour */
  tag(name: string, fs: number, colour: string, dpr: number): HTMLCanvasElement {
    const key = `${name}|${fs}|${colour}|${dpr}`;
    const hit = this.tags.get(key);
    if (hit) return hit;
    const probe = mk(4, 4).getContext('2d')!;
    probe.font = `bold ${fs}px ${MAGIC_ROUND}`;
    const tw = Math.ceil(probe.measureText(name).width + fs);
    const th = Math.ceil(fs * 1.45);
    const c = mk(tw * dpr, th * dpr);
    const g = c.getContext('2d')!;
    g.scale(dpr, dpr);
    // client 2026-12-14 (ピルはやめて筆に): a short stroke of night ink with ragged ends, not a rounded pill
    brushBand(g, tw, th, name.length * 7 + fs, 'rgba(24,10,36,.78)');
    g.font = `bold ${fs}px ${MAGIC_ROUND}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = colour;
    g.fillText(name, tw / 2, th / 2 + 0.5);
    if (this.tags.size > 600) this.tags.clear();
    this.tags.set(key, c);
    return c;
  }

  ride(kart: HTMLCanvasElement, rider: { img: CanvasImageSource; shape: BackShape; filter: string; key: string } | null, kw: number, dpr: number, colour: string): Ride {
    const key = `${Math.round(kw)}|${dpr}|${colour}|${rider?.key ?? ''}|${kart.width}|${(kart as KartCanvas).seat ? 'back' : 'old'}`;
    if (this.rideV && key === this.rideKey) return this.rideV;
    this.rideV = buildRide(kart, rider, kw, dpr, colour);
    this.rideKey = key;
    return this.rideV;
  }

  holo(src: string, img: HTMLImageElement | undefined, colour: string, px: number): HTMLCanvasElement | null {
    const key = `${src}|${colour}|${Math.round(px / 32)}`;
    const hit = this.holos.get(key);
    if (hit) return hit;
    if (!img || !img.complete || !img.naturalWidth) return null;
    const c = buildHologram(img, colour, Math.round(px / 32) * 32);
    if (this.holos.size > 16) this.holos.clear();
    this.holos.set(key, c);
    return c;
  }

  beam(colour: string): HTMLCanvasElement {
    if (!this.beamC) this.beamC = buildBeam(colour);
    return this.beamC;
  }
}

/**
 * The road pieces that can be seen, as RUNS of points near → far: going near → far, a point is kept only where it rises
 * above everything nearer (a hill's crest hides what is behind it). Each run is one long strip per layer (instead of a
 * quad per segment). `hidden` are the segments behind a crest (their kororins are not drawn).
 */
export function visibleRuns(segs: Projected[], H: number): { runs: Projected[][]; hidden: Set<number> } {
  const runs: Projected[][] = [];
  const hidden = new Set<number>();
  let maxY = H;
  let cur: Projected[] | null = null;
  for (let n = 0; n < segs.length - 1; n++) {
    const a = segs[n];
    const b = segs[n + 1];
    if (b.y >= maxY || b.y >= a.y) {
      if (a.y >= maxY) hidden.add(a.n);
      cur = null;
      continue;
    }
    if (!cur) {
      cur = [a.y > maxY ? { ...a, y: maxY } : a];
      runs.push(cur);
    }
    cur.push(b);
    maxY = b.y;
  }
  return { runs, hidden };
}

/** one strip of the road at lateral offset f (road half-widths), half-width hw: left edge out, right edge back */
function strip(g: CanvasRenderingContext2D, run: Projected[], f: (p: Projected) => number, hw: number, upto = Infinity) {
  let last = run.length - 1;
  while (last > 0 && run[last].n >= upto) last--;
  if (last < 1) return;
  let p = run[0];
  g.moveTo(p.x + p.w * (f(p) - hw), p.y);
  for (let i = 1; i <= last; i++) {
    p = run[i];
    g.lineTo(p.x + p.w * (f(p) - hw), p.y);
  }
  for (let i = last; i >= 0; i--) {
    p = run[i];
    g.lineTo(p.x + p.w * (f(p) + hw), p.y);
  }
  g.closePath();
}

/** a groove: a polyline along the road at lateral offset f, between depths from…to */
function groove(g: CanvasRenderingContext2D, run: Projected[], f: number, from: number, to: number) {
  let started = false;
  for (const p of run) {
    if (p.n < from) continue;
    if (p.n > to) break;
    const x = p.x + p.w * f;
    if (!started) {
      g.moveTo(x, p.y);
      started = true;
    } else g.lineTo(x, p.y);
  }
}

/** the grooves: fine lines across the record's surface (denser near the rim, like a real record) */
const GROOVES = [-0.95, -0.88, -0.8, -0.71, -0.6, -0.48, -0.36, -0.22, -0.1, 0.1, 0.22, 0.36, 0.48, 0.6, 0.71, 0.8, 0.88, 0.95];
const at = (v: number) => () => v;

/**
 * The road as a record: label-coloured rims with a white edge, black vinyl, fine grooves, a glossy highlight that slides
 * across with the motion, Saturn-ring gates that flash (the record labels on the road are gone: client 2026-12-07 「黄色い円盤は何の役目？」). A handful of long strips and strokes.
 */
export function drawRecordRoad(g: CanvasRenderingContext2D, runs: Projected[][], z: number, now: number, pulse: number, colour: string, flash: Map<number, number>) {
  const fill = (style: string, add: (run: Projected[]) => void) => {
    g.beginPath();
    for (const run of runs) add(run);
    g.fillStyle = style;
    g.fill();
  };
  // the rims only (the vinyl covers the middle: no need to paint the whole road twice)
  fill(colour, (r) => {
    strip(g, r, at(-1.06), 0.065);
    strip(g, r, at(1.06), 0.065);
  });
  fill('rgba(255,255,255,.85)', (r) => {
    strip(g, r, at(-1.09), 0.012);
    strip(g, r, at(1.09), 0.012);
  });
  // a glossy deep-lavender vinyl (it was plain black)
  fill('#2a1d45', (r) => strip(g, r, at(0), 1.0));
  // the grooves: thin strokes, a little thicker near the camera (three depth bands), two tones
  const bands: [number, number, number][] = [
    [0, 18, 2.2],
    [18, 42, 1.4],
    [42, 80, 0.9],
  ];
  for (const [from, to, lw] of bands) {
    g.lineWidth = lw;
    g.beginPath();
    for (const run of runs) for (let i = 0; i < GROOVES.length; i += 2) groove(g, run, GROOVES[i], from, to + 1);
    g.strokeStyle = `rgba(226,200,255,${(0.24 + pulse * 0.1).toFixed(3)})`;
    g.stroke();
    g.lineWidth = lw * 0.7;
    g.beginPath();
    for (const run of runs) for (let i = 1; i < GROOVES.length; i += 2) groove(g, run, GROOVES[i], from, to + 1);
    g.strokeStyle = 'rgba(190,170,235,.18)';
    g.stroke();
  }
  // the glossy sheen: a wide soft band and a narrow bright one, sliding across with the motion
  const s1 = Math.sin(z / 9000 + now / 2600) * 0.5;
  const s2 = s1 + 0.32;
  // (the wide 5% sheen band was dropped: barely visible, a fifth of the road filled again every frame)
  fill('rgba(255,255,255,.1)', (r) => strip(g, r, (p) => s2 + Math.sin(p.n * 0.05) * 0.06, 0.035, 80));
  // label-coloured inner rings near the rims
  fill(tint(colour, 0.7), (r) => {
    strip(g, r, at(-0.97), 0.008);
    strip(g, r, at(0.97), 0.008);
  });
  // the centre dashes (every other run of four segments)
  g.beginPath();
  for (const run of runs)
    for (let i = 0; i < run.length - 1; i++) {
      const a = run[i];
      if ((a.seg.i >> 2) % 2) continue;
      const b = run[i + 1];
      g.moveTo(a.x - a.w * 0.006, a.y);
      g.lineTo(b.x - b.w * 0.006, b.y - 0.5);
      g.lineTo(b.x + b.w * 0.006, b.y - 0.5);
      g.lineTo(a.x + a.w * 0.006, a.y);
    }
  g.fillStyle = tint(colour, 0.5 + pulse * 0.3);
  g.fill();
  // Saturn-ring gates over it (drawn far → near)
  for (let ri = runs.length - 1; ri >= 0; ri--) {
    const run = runs[ri];
    for (let i = run.length - 2; i >= 0; i--) {
      const a = run[i];
      const b = run[i + 1];
      if (a.seg.gate && a.n > 1) {
        const f = flash.get(a.seg.i) ?? 0;
        const lw = Math.max(2, a.w * 0.045);
        const cy = a.y - a.w * 0.5;
        // client 2026-12-14 (ネオンの輪はやめて筆に): Saturn's ring painted in two loose strokes — a deep ink under, the
        // label colour over (brighter as the kart passes through), never added light
        inkRing(g, a.x, cy, a.w * 1.22, a.w * 0.62, 'rgba(40,18,60,.5)', lw * 2.6, a.seg.i);
        inkRing(g, a.x, cy, a.w * 1.22, a.w * 0.62, tint(colour, 0.7 + f * 0.3), lw * (1.1 + f * 0.6), a.seg.i + 3);
      }
    }
  }
}

/** a 4-point star */
export function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, colour: string) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  g.fillStyle = colour;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rr = i % 2 === 0 ? r : r * 0.28;
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    g.lineTo(x + px * c - py * s, y + px * s + py * c);
  }
  g.closePath();
  g.fill();
}

/** until the painted kart loads: a simple code kart (rounded body, record wheels) */
export function drawCodeKart(g: CanvasRenderingContext2D, kw: number, colour: string) {
  const h = kw * 0.42;
  g.fillStyle = '#111';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(s * kw * 0.36, h * 0.15, kw * 0.12, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = colour;
    g.beginPath();
    g.arc(s * kw * 0.36, h * 0.15, kw * 0.035, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#111';
  }
  g.fillStyle = colour;
  g.beginPath();
  g.roundRect(-kw * 0.3, -h * 0.35, kw * 0.6, h * 0.55, kw * 0.08);
  g.fill();
  g.fillStyle = '#ff5f7a';
  g.fillRect(-kw * 0.24, -h * 0.05, kw * 0.08, h * 0.08);
  g.fillRect(kw * 0.16, -h * 0.05, kw * 0.08, h * 0.08);
}

/** prefers-reduced-motion (the hologram flickers less) */
export const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** a picture drawn once at most `maxH` px tall (scaling a big picture every frame is costly); null until it loads */
export function shrinkTo(img: HTMLImageElement | null, maxH: number): HTMLCanvasElement | null {
  if (!img || !img.naturalWidth) return null;
  const k = Math.min(1, maxH / img.naturalHeight);
  const c = mk(Math.max(1, Math.round(img.naturalWidth * k)), Math.max(1, Math.round(img.naturalHeight * k)));
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

/** the start gate stands over the road this many segments from the start (passed under a moment after 3・2・1) */
export const GATE_SEG = 7;
/** a roadside landmark every this many segments, sides alternating */
export const SIDE_GAP = 11;

/**
 * quality pass 2026-12-08 (the race ran on a plain dark road): Saturn's pastel landmarks along the course — a jukebox
 * tower, a cotton-candy cloud tree, a record lighthouse, a turntable carousel — standing off the road's edges, and the
 * start gate over the road; far → near, on the road's own projection (hidden behind a crest: not drawn).
 */
export function drawRoadside(g: CanvasRenderingContext2D, runs: Projected[][], hidden: Set<number>, sides: readonly (HTMLCanvasElement | null)[], gate: HTMLCanvasElement | null, W: number, H: number) {
  const n = sides.length;
  for (let ri = runs.length - 1; ri >= 0; ri--) {
    const run = runs[ri];
    for (let i = run.length - 1; i >= 0; i--) {
      const p = run[i];
      if (p.n < 1 || hidden.has(p.n)) continue;
      const si = p.seg.i;
      if (gate && si === GATE_SEG) {
        const w = p.w * 2.75;
        const h = (w * gate.height) / gate.width;
        if (h < H * 2.2) {
          g.globalAlpha = Math.min(1, p.n / 3);
          g.drawImage(gate, p.x - w / 2, p.y - h * 0.97, w, h);
          g.globalAlpha = 1;
        }
      }
      if (!n || si % SIDE_GAP !== 4) continue;
      const k = Math.floor(si / SIDE_GAP);
      const img = sides[k % n];
      if (!img) continue;
      const side = k % 2 ? 1 : -1;
      const h = p.w * 2.1;
      const w = (h * img.width) / img.height;
      if (h < 6 || h > H * 1.5) continue;
      const cx = p.x + side * (p.w * 1.3 + w * 0.5);
      if (cx + w / 2 < 0 || cx - w / 2 > W) continue;
      // fade in far away
      g.globalAlpha = Math.max(0, Math.min(1, (90 - p.n) / 20));
      g.drawImage(img, cx - w / 2, p.y - h * 0.96, w, h);
      g.globalAlpha = 1;
    }
  }
}

/** a little deterministic noise in [0, 1) */
function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * A ring painted with a brush (client 2026-12-14: 光る輪はやめて筆に): three loose strokes that start and end at
 * different places, each tapering at its ends, round an ellipse — never a closed neon line.
 */
export function inkRing(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, colour: string, width: number, seed: number) {
  g.save();
  g.strokeStyle = colour;
  g.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const a0 = (k / 3) * Math.PI * 2 + hash(seed + k) * 0.8;
    const len = Math.PI * 2 * (0.3 + hash(seed * 3 + k) * 0.12);
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const t0 = a0 + (len * i) / steps;
      const t1 = a0 + (len * (i + 1)) / steps;
      const taper = Math.sin(((i + 0.5) / steps) * Math.PI);
      g.lineWidth = Math.max(0.8, width * (0.45 + taper * 0.7));
      const wob = 1 + (hash(seed + k * 9 + i) - 0.5) * 0.04;
      g.beginPath();
      g.ellipse(x, y, rx * wob, ry * wob, 0, t0, t1);
      g.stroke();
    }
  }
  g.restore();
}

/** a short horizontal stroke of paint with ragged ends filling (0,0)–(w,h): for name plates drawn once */
export function brushBand(g: CanvasRenderingContext2D, w: number, h: number, seed: number, fill: string) {
  g.fillStyle = fill;
  g.beginPath();
  const n = 10;
  const inset = h * 0.35;
  g.moveTo(inset * (0.4 + hash(seed) * 0.6), h * 0.12);
  for (let i = 1; i <= n; i++) g.lineTo(inset + ((w - 2 * inset) * i) / n, h * (0.06 + hash(seed + i) * 0.1));
  g.lineTo(w - inset * (0.2 + hash(seed + 31) * 0.5), h * 0.3);
  g.lineTo(w - hash(seed + 32) * inset * 0.4, h * 0.55);
  g.lineTo(w - inset * (0.3 + hash(seed + 33) * 0.6), h * 0.88);
  for (let i = n; i >= 0; i--) g.lineTo(inset + ((w - 2 * inset) * i) / n, h * (0.86 + hash(seed + 50 + i) * 0.1));
  g.lineTo(hash(seed + 34) * inset * 0.5, h * 0.62);
  g.lineTo(inset * (0.2 + hash(seed + 35) * 0.4), h * 0.3);
  g.closePath();
  g.fill();
}
