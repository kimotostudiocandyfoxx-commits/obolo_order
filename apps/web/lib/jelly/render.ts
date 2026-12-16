/**
 * Mercury's light-jellyfish (lab): drawing with canvas 2D. Normal blending only (no additive glow — the light is
 * painted: a brighter painted copy of the bell cross-fades in as the bell breathes and closes).
 *
 * Per member at ¥0: the shared design recoloured to the member's colour (once, cached), the Mercury mini's painted
 * body and head (minis2 atlas, robe → member colour, blank face → skin) with the code-drawn chibi face and the chosen
 * ears, riding inside the bowl.
 */
import { drawChibiFace, type EarAtlas, type FaceState, type Member2, type MiniDef2 } from '@/lib/rig/minis2';
import { TENT_POINTS, sliceScale, type JellyDef, type JellyState } from './jelly';

export const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });

type RGB = [number, number, number];
function rgb2hsv(r: number, g: number, b: number): RGB {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  let h = 0;
  if (d > 1e-6) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
    if (h < 0) h += 1;
  }
  return [h, mx > 0 ? d / mx : 0, mx];
}
function hsv2rgb(h: number, s: number, v: number): RGB {
  const f = (n: number) => {
    const k = (n + h * 6) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)];
}
const sm = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function canvasOf(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/**
 * The shared design recoloured toward the member's colour: hue moved most of the way, saturation part of the way,
 * the painting's light kept (so the painted inner light, brush strokes and gold stay readable). White / black members
 * get a pearl / smoky wash instead of a hue.
 */
export function tinted(src: CanvasImageSource & { width: number; height: number }, col: RGB, amount = 0.58): HTMLCanvasElement {
  const c = canvasOf(src.width, src.height);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(src, 0, 0);
  const id = g.getImageData(0, 0, c.width, c.height);
  const d = id.data;
  // the member's colour as a ramp over the painting's own light: shadows deep, mids the colour, lights toward cream
  // the colour brought to a useful brightness (very dark / very light members still read as a colour)
  const mx = Math.max(col[0], col[1], col[2], 1);
  const lift = Math.min(1.6, Math.max(0.85, 225 / mx));
  const cr = Math.max(col[0] * lift, 40) / 255;
  const cg = Math.max(col[1] * lift, 40) / 255;
  const cb = Math.max(col[2] * lift, 52) / 255;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 3) continue;
    const r = d[i] / 255;
    const gg = d[i + 1] / 255;
    const b = d[i + 2] / 255;
    const L = 0.3 * r + 0.55 * gg + 0.15 * b;
    const [h, s, v] = rgb2hsv(r, gg, b);
    // gold leaf and the brightest light keep more of their own colour
    const gold = sm(0.7, 0.9, v) * (1 - sm(0.12, 0.2, Math.abs(h - 0.12))) * sm(0.2, 0.4, s);
    const hi = sm(0.78, 1, L);
    const k = Math.min(1.3, 0.1 + 1.45 * Math.pow(L, 1.15));
    let tr = cr * k;
    let tg = cg * k;
    let tb = cb * k;
    tr += (0.98 - tr) * hi * 0.6;
    tg += (0.95 - tg) * hi * 0.6;
    tb += (0.86 - tb) * hi * 0.6;
    const w = amount * (1 - 0.75 * gold);
    d[i] = Math.min(255, (r + (tr - r) * w) * 255);
    d[i + 1] = Math.min(255, (gg + (tg - gg) * w) * 255);
    d[i + 2] = Math.min(255, (b + (tb - b) * w) * 255);
  }
  g.putImageData(id, 0, 0);
  return c;
}

/** the Mercury mini's robe → member colour and the painted blank face / hands → member skin (minis2's shader, in JS) */
function recolourMini(g: CanvasRenderingContext2D, w: number, h: number, col: RGB, skin: RGB) {
  const id = g.getImageData(0, 0, w, h);
  const d = id.data;
  const t = rgb2hsv(col[0] / 255, col[1] / 255, col[2] / 255);
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 3) continue;
    let r = d[i] / 255;
    let gg = d[i + 1] / 255;
    let b = d[i + 2] / 255;
    const [hx, hy, hz] = rgb2hsv(r, gg, b);
    const red = 1 - sm(0.035, 0.085, Math.min(hx, 1 - hx));
    const w = red * sm(0.3, 0.55, hy);
    const v = Math.min(1, hz * (0.45 + 0.9 * t[2]));
    const s = t[1] < 0.12 ? t[1] : hy + (t[1] - hy) * 0.6;
    const n = hsv2rgb(t[0], s, v);
    r += (n[0] - r) * w;
    gg += (n[1] - gg) * w;
    b += (n[2] - b) * w;
    const sk = (1 - w) * sm(0.015, 0.035, hx) * (1 - sm(0.11, 0.15, hx)) * sm(0.08, 0.15, hy) * (1 - sm(0.55, 0.65, hy)) * sm(0.5, 0.68, hz);
    const L = hz / 0.86;
    const f = 0.35 + 0.72 * L;
    r += (Math.min(1, (skin[0] / 255) * f) - r) * sk;
    gg += (Math.min(1, (skin[1] / 255) * f) - gg) * sk;
    b += (Math.min(1, (skin[2] / 255) * f) - b) * sk;
    d[i] = r * 255;
    d[i + 1] = gg * 255;
    d[i + 2] = b * 255;
  }
  g.putImageData(id, 0, 0);
}

export interface RiderKit {
  def: MiniDef2;
  atlas: HTMLImageElement;
  ears: EarAtlas;
  earsImg: HTMLImageElement;
}

export async function loadRiderKit(base = '/rig/minis2'): Promise<RiderKit> {
  const [def, ears] = await Promise.all([
    fetch(`${base}/mercury/def.json`).then((r) => r.json() as Promise<MiniDef2>),
    fetch(`${base}/ears.json`).then((r) => r.json() as Promise<EarAtlas>),
  ]);
  const [atlas, earsImg] = await Promise.all([loadImage(`${base}/mercury/${def.atlas}`), loadImage(`${base}/${ears.src}`)]);
  return { def, atlas, ears, earsImg };
}

/** the rider's crop in def px: x, y, w, h (ears above the hood included); its seat (bottom of the body) */
export const RIDER_BOX = { x: 40, y: -120, w: 320, h: 390, seatY: 258 };

/** one member riding (body, head, ears, face) drawn once per face state into a canvas (def px × k) */
export function riderCanvas(kit: RiderKit, m: Member2, state: FaceState, k = 0.5): HTMLCanvasElement {
  const B = RIDER_BOX;
  const c = canvasOf(B.w * k, B.h * k);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const def = kit.def;
  const at = (x: number, y: number) => [(x - B.x) * k, (y - B.y) * k] as const;
  // ears behind the head
  const E = def.ears;
  const ek = kit.ears.kinds[m.ears];
  const eh = E.size * ek.scale * k;
  for (const [side, base, rot] of [['l', E.l, -E.tilt], ['r', E.r, E.tilt]] as const) {
    const r = ek[side];
    const ew = (eh * r[2]) / r[3];
    const [px, py] = at(base[0], base[1]);
    g.save();
    g.translate(px, py);
    g.rotate(rot);
    g.drawImage(kit.earsImg, r[0], r[1], r[2], r[3], -ew / 2, -eh * 0.92, ew, eh);
    g.restore();
  }
  // body and head (the boat part is the old ride: left out)
  for (const p of [...def.parts].filter((p) => p.id !== 'boat').sort((a, b) => a.z - b.z)) {
    const [x, y] = at(p.at[0], p.at[1]);
    g.drawImage(kit.atlas, p.uv[0], p.uv[1], p.uv[2], p.uv[3], x, y, p.at[2] * k, p.at[3] * k);
  }
  recolourMini(g, c.width, c.height, m.colour, m.spec.skin);
  // the face
  const F = def.face;
  const fs = Math.max(F.rx, F.ry) / 0.46;
  const S = Math.round(fs * 2 * k);
  const fc = canvasOf(S, S);
  const fg = fc.getContext('2d')!;
  const mx = Math.max(F.rx, F.ry);
  drawChibiFace(fg, S, m.spec, state, m.acc, false, [F.rx / mx, F.ry / mx]);
  const [fx, fy] = at(F.x - fs, F.y - fs);
  g.drawImage(fc, fx, fy, S, S);
  return c;
}

export interface JellyArt {
  def: JellyDef;
  img: HTMLCanvasElement | HTMLImageElement;
  lit: HTMLCanvasElement | HTMLImageElement;
  /** the tentacle atlas */
  tat: HTMLCanvasElement | HTMLImageElement;
}

let moteSprite: HTMLCanvasElement | null = null;
function mote(): HTMLCanvasElement {
  if (moteSprite) return moteSprite;
  const c = canvasOf(32, 32);
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,246,214,0.95)');
  gr.addColorStop(0.35, 'rgba(250,232,180,0.55)');
  gr.addColorStop(1, 'rgba(240,220,170,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 32, 32);
  moteSprite = c;
  return c;
}

export interface DrawOpts {
  dpr: number;
  rider?: HTMLCanvasElement | null;
  /** how many bell slices (fewer when there are many jellies) */
  slices?: number;
  /** tentacle detail: 1 every segment, 2 every other (small jellies far away) */
  tstep?: number;
  motes?: boolean;
  t: number;
}

function bellSlices(g: CanvasRenderingContext2D, src: CanvasImageSource, def: JellyDef, st: JellyState, f0: number, f1: number, n: number) {
  const [bx, by, bw, bh] = def.bell;
  const cy = by + bh / 2;
  const j0 = Math.floor(f0 * n);
  const j1 = Math.ceil(f1 * n);
  const sh = bh / n;
  for (let j = j0; j < j1; j++) {
    const ss = sliceScale(st.sx, (j + 0.5) / n);
    const w = bw * ss;
    g.drawImage(src, bx, by + j * sh, bw, sh + 1, -w / 2, by + j * sh - cy, w, sh + 1);
  }
}

/** one jelly: tentacles behind, the bell (+ its painted inner light), the rider inside, the bowl's front over it, motes */
export function drawJelly(g: CanvasRenderingContext2D, art: JellyArt, st: JellyState, o: DrawOpts) {
  const { def } = art;
  const dpr = o.dpr;
  const n = o.slices ?? 10;
  const aturn = Math.abs(st.turn);
  // tentacles
  def.tents.forEach((tn, i) => {
    const ch = st.tents[i];
    if (!ch) return;
    const [sx, sy, sw, sh] = tn.r;
    const segH = sh / (TENT_POINTS - 1);
    const w = sw * st.s * Math.max(0.25, aturn);
    const ts = o.tstep ?? 1;
    for (let j = 0; j < ch.length - 1; j += ts) {
      const a = ch[j];
      const b = ch[Math.min(ch.length - 1, j + ts)];
      const span = Math.min(ts, ch.length - 1 - j);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx) - Math.PI / 2;
      const c = Math.cos(ang) * dpr;
      const s = Math.sin(ang) * dpr;
      g.setTransform(c, s, -s, c, a.x * dpr, a.y * dpr);
      g.drawImage(art.tat, sx, sy + j * segH, sw, segH * span + 1.5, -w / 2, -0.5, w, len + 1.5);
    }
  });
  // the bell
  const ca = Math.cos(st.angle);
  const sa = Math.sin(st.angle);
  const kx = st.s * st.turn * dpr;
  const ky = st.s * st.sy * dpr;
  g.setTransform(ca * kx, sa * kx, -sa * ky, ca * ky, st.x * dpr, st.y * dpr);
  bellSlices(g, art.img, def, st, 0, 1, n);
  if (st.light > 0.06) {
    g.globalAlpha = Math.min(1, st.light);
    bellSlices(g, art.lit, def, st, 0, 1, n);
    g.globalAlpha = 1;
  }
  // the rider: seated in the bowl, sinking a touch as the bell closes, then the bowl's front painted over it
  if (o.rider) {
    const [, by, , bh] = def.bell;
    const cy = by + bh / 2;
    const R = def.rim;
    const rw = R.rx * 2 * 0.62;
    const k = rw / o.rider.width;
    const rh = o.rider.height * k;
    const seat = (RIDER_BOX.seatY - RIDER_BOX.y) / RIDER_BOX.h;
    const ry = R.cy + R.ry * 0.55 - rh * seat + st.k * R.ry * 0.25 - cy;
    g.save();
    g.beginPath();
    g.rect(-R.rx * 1.2, ry - rh, R.rx * 2.4, R.cy + R.ry * 1.6 - cy - (ry - rh));
    g.clip();
    g.drawImage(o.rider, -rw / 2, ry, rw, rh);
    g.restore();
    g.globalAlpha = 0.62;
    bellSlices(g, art.img, def, st, (R.cy - by) / bh, 1, n);
    g.globalAlpha = 1;
  }
  // motes rising around the bell (painted specks, normal blend)
  if (o.motes !== false) {
    const sp = mote();
    const [, , bw, bh] = def.bell;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let m = 0; m < 4; m++) {
      const ph = (o.t * 0.12 + m * 0.25 + st.phase) % 1;
      const ang = m * 2.1 + st.phase * 6;
      const r = bw * st.s * (0.55 + 0.15 * Math.sin(ang * 3));
      const x = st.x + Math.cos(ang + o.t * 0.2) * r * 0.8;
      const y = st.y + bh * st.s * (0.4 - ph * 1.1);
      const a = Math.sin(ph * Math.PI) * 0.7;
      const size = 3 + 3 * ((m * 37) % 5) / 5;
      g.globalAlpha = a;
      g.drawImage(sp, x - size, y - size, size * 2, size * 2);
    }
    g.globalAlpha = 1;
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
}
