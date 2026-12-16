/**
 * Client 2026-12-16: the hooded kororin (the gatekeeper's ball of the satmer trial: a starry glass ball, a small hood
 * with a gold emblem on top, a thin gold ornament down the middle, a simple cute face) as EVERY member's Saturn
 * kororin — route (a): one shared painted ball, and the member put on it in code at no cost a member:
 *  - the night sky inside the glass and the hood take the member's colour (the gold stays gold)
 *  - the chosen ears (fox, cat, rabbit, bear, the tiny hamster) on the hood, in the hood's colour
 *  - the mini face: dot eyes, a tiny ω mouth, blush — and the member's cues (brows, glasses, freckles, a mole,
 *    sunglasses); never a realistic face
 * Three face states are drawn once a member (open, blink, happy) into the home's atlas (slimeGl.ts).
 */
import type { Cell } from './slimeGl';

export type EarKind = 'fox' | 'cat' | 'rabbit' | 'bear' | 'hamster';
export type FaceState = 'open' | 'blink' | 'happy';
export const FACE_STATES: FaceState[] = ['open', 'blink', 'happy'];

export interface HoodMember {
  id: string;
  colour: [number, number, number];
  ears: EarKind;
  /** the face's cues */
  eye?: [number, number, number];
  eyeSize?: number;
  brows?: { col: [number, number, number]; thick: number; tilt: number } | null;
  glasses?: 'round' | 'square' | null;
  sunglasses?: boolean;
  freckles?: boolean;
  mole?: [number, number] | null;
}

/** the shared painting's measures (public/lab/kororin-slime/design.json), in the master's pixels */
export interface HoodDesign {
  src: string;
  w: number;
  h: number;
  /** the face's centre and the ball's radius */
  face: [cx: number, cy: number];
  ball: [cx: number, cy: number, r: number];
  /** where the ears stand on the hood: left and right base points, and the fox ear's height */
  ears: { l: [number, number]; r: [number, number]; size: number };
  /** above this line (y px) the hood starts: the slime's `body` */
  hoodY: number;
}

export interface EarAtlas {
  src: string;
  aw: number;
  ah: number;
  kinds: Record<EarKind, { l: [number, number, number, number]; r: [number, number, number, number]; scale: number }>;
}

const rgb2hsv = (r: number, g: number, b: number): [number, number, number] => {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  let h = 0;
  if (d > 0) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, mx ? d / mx : 0, mx / 255];
};
const hsv2rgb = (h: number, s: number, v: number): [number, number, number] => {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
};

/** is this pixel the gold of the trim, the emblem, the ornament or a star (kept as it is)? */
export const isGold = (h: number, s: number, v: number) => h > 18 && h < 68 && s > 0.22 && v > 0.42;

/**
 * The member's colour on the shared ball. The master's night sky is blue: only the sky's pixels (blue, and the teal
 * where it melts into the gold) turn to the member's hue — the gold swirl, the chain, the trim, the stars and the
 * glass highlights stay exactly as painted, so the painting keeps its richness. A pale or dark member colour (white,
 * grey, black) takes the saturation away and shifts the lightness. `data`: RGBA, changed in place.
 */
export function recolour(data: Uint8ClampedArray, colour: [number, number, number], shade = 1) {
  const [mh, ms, mv] = rgb2hsv(colour[0], colour[1], colour[2]);
  // white, grey and black have no hue to give the sky (a very dark or very pale colour's slight tint counts as none)
  const grey = ms < 0.14 || mv < 0.22 || (mv > 0.9 && ms < 0.2);
  const gain = (0.62 + mv * 0.5) * shade;
  const lift = 0.03;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const [h, s, v] = rgb2hsv(data[i], data[i + 1], data[i + 2]);
    // how much of a sky pixel this is: 1 for blue to violet (and red, the ears' own colour), fading out toward the gold
    const hueW = h >= 150 || h < 12 ? 1 : h > 78 ? (h - 78) / 72 : 0;
    const w = hueW * Math.min(1, s / 0.16) * (s < 0.14 && v > 0.78 ? 0.15 : 1);
    if (w <= 0.01) continue;
    let v2 = Math.min(1, (Math.pow(v, 0.74) * 1.28 + lift) * gain);
    let s2 = grey ? ms : Math.min(1, ms * (0.72 + (1 - v2) * 0.5) * Math.min(1.25, 0.55 + s));
    let hue = mh;
    if (grey) {
      // client 2026-12-16 (white / grey / black read clean): no hue to keep, so the sky goes into a clean band of
      // lightness — a white member a pale moonlit sky, a black one a deep night (never muddy), grey in between — with
      // a whisper of cool blue so the painted stars still sit in a sky
      const dark = mv < 0.35;
      v2 = Math.min(1, (dark ? 0.06 : 0.1) + mv * 0.52 + Math.pow(v, 0.85) * (dark ? 0.34 : 0.4));
      s2 = dark ? 0.26 : 0.06 + (1 - mv) * 0.06;
      hue = dark ? 232 : 214;
    }
    const [r, g, b] = hsv2rgb(hue, s2, v2);
    data[i] = r * w + data[i] * (1 - w);
    data[i + 1] = g * w + data[i + 1] * (1 - w);
    data[i + 2] = b * w + data[i + 2] * (1 - w);
  }
}

const css = (c: readonly number[], a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;

/**
 * The mini face of a kororin, drawn round (cx, cy) for a ball of radius R: two shiny dot eyes, a tiny ω mouth, soft
 * blush, and the member's cues. `gap`: half the space kept free in the middle for the gold ornament (px).
 */
export function drawFace(g: CanvasRenderingContext2D, cx: number, cy: number, R: number, m: HoodMember, state: FaceState, gap = 0) {
  const ex = R * 0.33 + gap * 0.5;
  const er = R * 0.076 * (m.eyeSize ?? 1);
  const ey = cy;
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // blush
  for (const sgn of [-1, 1]) {
    const bx = cx + sgn * (ex + R * 0.2);
    const by = ey + R * 0.2;
    const grd = g.createRadialGradient(bx, by, 0, bx, by, R * 0.17);
    grd.addColorStop(0, 'rgba(255,138,150,0.95)');
    grd.addColorStop(0.65, 'rgba(255,138,150,0.7)');
    grd.addColorStop(1, 'rgba(255,138,150,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.ellipse(bx, by, R * 0.17, R * 0.12, 0, 0, Math.PI * 2);
    g.fill();
  }
  if (m.freckles)
    for (const sgn of [-1, 1])
      for (const [fx, fy] of [[0.08, 0.02], [0.2, -0.03], [0.31, 0.03]] as const) {
        g.fillStyle = 'rgba(120,60,40,0.75)';
        g.beginPath();
        g.arc(cx + sgn * (ex + R * fx), ey + R * (0.11 + fy), R * 0.014, 0, Math.PI * 2);
        g.fill();
      }
  // eyes
  const ink = '#15101c';
  if (!m.sunglasses)
    for (const sgn of [-1, 1]) {
      const x = cx + sgn * ex;
      if (state === 'open') {
        g.fillStyle = ink;
        g.beginPath();
        g.ellipse(x, ey, er, er * 1.08, 0, 0, Math.PI * 2);
        g.fill();
        if (m.eye) {
          // a hint of the member's eye colour low in the eye
          g.fillStyle = css(m.eye, 0.55);
          g.beginPath();
          g.ellipse(x, ey + er * 0.35, er * 0.62, er * 0.5, 0, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(x - er * 0.32, ey - er * 0.38, er * 0.33, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.arc(x + er * 0.3, ey + er * 0.36, er * 0.14, 0, Math.PI * 2);
        g.fill();
      } else {
        // blink: a soft line; happy: an arc (^ ^)
        g.strokeStyle = ink;
        g.lineWidth = er * 0.5;
        g.beginPath();
        if (state === 'happy') g.arc(x, ey + er * 0.55, er * 0.95, Math.PI * 1.15, Math.PI * 1.85);
        else {
          g.moveTo(x - er, ey + er * 0.1);
          g.quadraticCurveTo(x, ey + er * 0.55, x + er, ey + er * 0.1);
        }
        g.stroke();
      }
    }
  // brows
  if (m.brows && !m.sunglasses) {
    g.strokeStyle = css(m.brows.col);
    g.lineWidth = er * 0.42 * m.brows.thick;
    for (const sgn of [-1, 1]) {
      const x = cx + sgn * ex;
      const y = ey - er * 2.1;
      g.beginPath();
      g.moveTo(x - sgn * er * 0.9, y + m.brows.tilt * er * 0.5);
      g.lineTo(x + sgn * er * 0.9, y - m.brows.tilt * er * 0.5);
      g.stroke();
    }
  }
  if (m.mole) {
    g.fillStyle = 'rgba(40,24,30,0.9)';
    g.beginPath();
    g.arc(cx + m.mole[0] * R, ey + m.mole[1] * R, R * 0.02, 0, Math.PI * 2);
    g.fill();
  }
  // the mouth: a tiny ω just under the eyes' line (a small open smile when happy)
  const my = ey + R * 0.13;
  const mw = R * 0.075;
  g.strokeStyle = ink;
  g.lineWidth = R * 0.022;
  g.beginPath();
  if (state === 'happy') {
    g.fillStyle = '#7a2434';
    g.moveTo(cx - mw * 1.1, my - mw * 0.2);
    g.quadraticCurveTo(cx, my + mw * 1.9, cx + mw * 1.1, my - mw * 0.2);
    g.closePath();
    g.fill();
  } else {
    g.arc(cx - mw / 2, my - mw * 0.1, mw / 2, 0, Math.PI);
    g.moveTo(cx + mw, my - mw * 0.1);
    g.arc(cx + mw / 2, my - mw * 0.1, mw / 2, 0, Math.PI);
  }
  g.stroke();
  // glasses / sunglasses over the eyes (gold rims, like the ornament)
  if (m.glasses || m.sunglasses) {
    const gr = er * (m.sunglasses ? 2.0 : 1.9);
    g.lineWidth = R * 0.02;
    g.strokeStyle = '#d9b25a';
    for (const sgn of [-1, 1]) {
      const x = cx + sgn * ex;
      g.beginPath();
      if (m.glasses === 'square' && !m.sunglasses) g.roundRect(x - gr, ey - gr * 0.8, gr * 2, gr * 1.6, gr * 0.3);
      else g.arc(x, ey, gr, 0, Math.PI * 2);
      if (m.sunglasses) {
        const grd = g.createLinearGradient(x, ey - gr, x, ey + gr);
        grd.addColorStop(0, '#1c1626');
        grd.addColorStop(1, '#4a3a55');
        g.fillStyle = grd;
        g.fill();
      }
      g.stroke();
      if (m.sunglasses) {
        g.strokeStyle = 'rgba(255,255,255,0.55)';
        g.beginPath();
        g.arc(x, ey, gr * 0.62, Math.PI * 1.1, Math.PI * 1.45);
        g.stroke();
        g.strokeStyle = '#d9b25a';
      }
    }
    g.beginPath();
    g.moveTo(cx - ex + gr, ey - gr * 0.15);
    g.quadraticCurveTo(cx, ey - gr * 0.45, cx + ex - gr, ey - gr * 0.15);
    g.stroke();
  }
  g.restore();
}

export interface HoodSprite {
  /** this member's three cells in the atlas (open, blink, happy) */
  cells: Record<FaceState, Cell>;
  aspect: number;
  body: number;
}

/**
 * One member's kororin drawn three times (the face states) into `g` at (x, y), each `S` px tall; returns the cells.
 * `master`: the shared painting; `earImg`: the minis' ear atlas (the ears are tinted like the hood).
 */
export function drawHoodBall(g: CanvasRenderingContext2D, x: number, y: number, S: number, m: HoodMember, d: HoodDesign, master: CanvasImageSource, ear: EarAtlas, earImg: CanvasImageSource, tmp: HTMLCanvasElement): HoodSprite {
  const k = S / d.h;
  const W = Math.round(d.w * k);
  // the ears add room above the hood: the picture is drawn lower in a taller cell
  const eh = d.ears.size * ear.kinds[m.ears].scale * k;
  const pad = Math.ceil(Math.max(0, eh - d.ears.l[1] * k) + 2);
  const H = S + pad;
  tmp.width = W;
  tmp.height = H;
  const t = tmp.getContext('2d', { willReadFrequently: true })!;
  t.clearRect(0, 0, W, H);
  // ears first (behind the hood), then the ball over them
  const e = ear.kinds[m.ears];
  for (const side of ['l', 'r'] as const) {
    const [ax, ay, aw, ah] = e[side];
    const hgt = eh;
    const wid = (aw / ah) * hgt;
    const [bx, by] = d.ears[side];
    t.drawImage(earImg, ax, ay, aw, ah, bx * k - wid / 2, pad + by * k - hgt * 0.86, wid, hgt);
  }
  // the ears in the hood's shade (the painted ears are lighter than the hood), then the ball over them
  const earPx = t.getImageData(0, 0, W, H);
  recolour(earPx.data, m.colour, 0.8);
  t.putImageData(earPx, 0, 0);
  const ball = document.createElement('canvas');
  ball.width = W;
  ball.height = S;
  const bg = ball.getContext('2d', { willReadFrequently: true })!;
  bg.drawImage(master, 0, 0, W, S);
  const img = bg.getImageData(0, 0, W, S);
  recolour(img.data, m.colour);
  bg.putImageData(img, 0, 0);
  t.drawImage(ball, 0, pad);
  const cells = {} as Record<FaceState, Cell>;
  FACE_STATES.forEach((st, i) => {
    const cx = x + i * (W + 2);
    g.drawImage(tmp, cx, y);
    drawFace(g, cx + d.face[0] * k, y + pad + d.face[1] * k, d.ball[2] * k, m, st, d.ball[2] * k * 0.1);
    cells[st] = [cx, y, W, H];
  });
  return { cells, aspect: W / H, body: 1 - (pad + d.hoodY * k) / H };
}
