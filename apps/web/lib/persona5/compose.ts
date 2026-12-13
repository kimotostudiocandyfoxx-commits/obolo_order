/**
 * Persona system v5 (client 2026-12-13; design/style-ac/persona-system/DESIGN.md): a member's persona picture is put
 * together IN THE APP from layers, so switching persona, pose, expression or outfit accent costs nothing and is instant.
 *   1. the shared BODY (outfit, pose, hands; pre-made and hand-checked; its face window already filled with the hood's
 *      dark inside),
 *   2. its bare skin (hands, wrists) shifted to the member's own skin tone,
 *   3. the OUTFIT ACCENT: the body's teal accent repainted in the chosen swatch (grey luminance layer + 'color' blend),
 *   4. the member's HEAD (one of their head set: an expression at the body's head angle), scaled and placed on the
 *      body's old face (cheek row and face width), shaded under the hood and clipped to the body's face window.
 * The member's IMAGE COLOUR is never painted on cloth: it is only light (the aura behind the figure, auraOf).
 */
export type Lab = [number, number, number];
export interface FaceAnchor {
  cx: number;
  cy: number;
  w: number;
  top: number;
}
export interface BodyMeta {
  src: string;
  win: string;
  acc: string;
  skin: string;
  w: number;
  h: number;
  face: FaceAnchor;
  skinLab: Lab;
  /** the head angle the body needs (the member's head set is painted per angle) */
  angle: 'front' | 'left' | 'right';
  /** the hood covers the top and sides of the head: the head is shaded under its rim */
  hood: boolean;
}
export interface HeadMeta {
  src: string;
  w: number;
  h: number;
  face: FaceAnchor;
  skinLab: Lab;
}
export interface Layers {
  body: HTMLImageElement;
  win: HTMLImageElement;
  acc: HTMLImageElement;
  skin: HTMLImageElement;
  head: HTMLImageElement;
}

/** how much bigger than the old face the new face is drawn (so no old face edge peeks out; the window clips it) */
export const HEAD_SCALE = 1.06;

const srgbToLin = (c: number) => (c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92);
const linToSrgb = (c: number) => (c > 0.0031308 ? 1.055 * Math.max(c, 0) ** (1 / 2.4) - 0.055 : 12.92 * c);
const fwd = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
const inv = (f: number) => (f ** 3 > 0.008856 ? f ** 3 : (f - 16 / 116) / 7.787);
export function rgbToLab(r: number, g: number, b: number): Lab {
  const R = srgbToLin(r / 255), G = srgbToLin(g / 255), B = srgbToLin(b / 255);
  const x = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, y = 0.2126 * R + 0.7152 * G + 0.0722 * B, z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const fx = fwd(x), fy = fwd(y), fz = fwd(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
export function labToRgb([L, a, bb]: Lab): [number, number, number] {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - bb / 200;
  const x = inv(fx) * 0.95047, y = inv(fy), z = inv(fz) * 1.08883;
  const r = 3.2406 * x - 1.5372 * y - 0.4986 * z, g = -0.9689 * x + 1.8758 * y + 0.0415 * z, b = 0.0557 * x - 0.204 * y + 1.057 * z;
  const to = (c: number) => Math.min(255, Math.max(0, Math.round(linToSrgb(c) * 255)));
  return [to(r), to(g), to(b)];
}

/** where the head goes on the body: its scale and top-left corner, matching the cheek row and the face width */
export function headPlacement(body: Pick<BodyMeta, 'face'>, head: Pick<HeadMeta, 'face'>, k = HEAD_SCALE): { s: number; x: number; y: number } {
  const s = (body.face.w / head.face.w) * k;
  return { s, x: body.face.cx - head.face.cx * s, y: body.face.cy - head.face.cy * s };
}

/** the Lab shift that takes the body's painted skin to the member's (only lightness and warmth, softened a little) */
export function skinShift(from: Lab, to: Lab): Lab {
  return [(to[0] - from[0]) * 0.9, (to[1] - from[1]) * 0.9, (to[2] - from[2]) * 0.9];
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** put the picture together on `out` (sized to the body). `accent`: a hex swatch, or null for the body's own teal */
export function compose(out: HTMLCanvasElement, L: Layers, body: BodyMeta, head: HeadMeta, accent: string | null): void {
  const { w, h } = body;
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(L.body, 0, 0, w, h);

  // 2. the hands' skin to the member's skin tone
  const [, sc] = canvas(w, h);
  sc.drawImage(L.skin, 0, 0, w, h);
  const mask = sc.getImageData(0, 0, w, h).data;
  const img = ctx.getImageData(0, 0, w, h);
  const px = img.data;
  const d = skinShift(body.skinLab, head.skinLab);
  for (let i = 0; i < px.length; i += 4) {
    const m = mask[i + 3];
    if (m < 8) continue;
    const lab = rgbToLab(px[i], px[i + 1], px[i + 2]);
    const [r, g, b] = labToRgb([lab[0] + d[0], lab[1] + d[1], lab[2] + d[2]]);
    const t = m / 255;
    px[i] = px[i] + (r - px[i]) * t;
    px[i + 1] = px[i + 1] + (g - px[i + 1]) * t;
    px[i + 2] = px[i + 2] + (b - px[i + 2]) * t;
  }
  ctx.putImageData(img, 0, 0);

  // 3. the outfit accent in the chosen swatch
  if (accent) {
    const [ac, a] = canvas(w, h);
    a.drawImage(L.acc, 0, 0, w, h);
    a.globalCompositeOperation = 'color';
    a.fillStyle = accent;
    a.fillRect(0, 0, w, h);
    a.globalCompositeOperation = 'destination-in';
    a.drawImage(L.acc, 0, 0, w, h);
    ctx.drawImage(ac, 0, 0);
  }

  // 4. the member's head, shaded under the hood, clipped to the face window
  const [hc, hx] = canvas(w, h);
  const p = headPlacement(body, head);
  hx.drawImage(L.head, p.x, p.y, head.w * p.s, head.h * p.s);
  if (body.hood) {
    const top = body.face.top - body.face.w * 0.35;
    const g = hx.createLinearGradient(0, top, 0, body.face.cy + body.face.w * 0.2);
    g.addColorStop(0, 'rgba(24,16,34,0.62)');
    g.addColorStop(0.45, 'rgba(24,16,34,0.22)');
    g.addColorStop(1, 'rgba(24,16,34,0)');
    hx.globalCompositeOperation = 'source-atop';
    hx.fillStyle = g;
    hx.fillRect(0, 0, w, h);
  }
  hx.globalCompositeOperation = 'destination-in';
  hx.drawImage(L.win, 0, 0, w, h);
  ctx.drawImage(hc, 0, 0);
}

/** the aura: the finished figure's silhouette filled with the member's image colour (blurred behind it by CSS) */
export function auraOf(out: HTMLCanvasElement, figure: HTMLCanvasElement, colour: string): void {
  out.width = figure.width;
  out.height = figure.height;
  const c = out.getContext('2d')!;
  c.clearRect(0, 0, out.width, out.height);
  c.drawImage(figure, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = colour;
  c.fillRect(0, 0, out.width, out.height);
  c.globalCompositeOperation = 'source-over';
}

/** おまかせ: the outfit accent that sits best with the image colour (a near-complementary swatch, never the same hue) */
export function omakaseAccent(imageHex: string, swatches: readonly { id: string; hex: string }[]): string {
  const hue = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (d < 0.08) return -1;
    const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  };
  const target = hue(imageHex);
  if (target < 0) return swatches[0].id;
  // an analogous-complement: 150° away reads as "goes together" without clashing (pure 180° fights the aura)
  const want = (target + 150) % 360;
  let best = swatches[0], bd = 999;
  for (const s of swatches) {
    const h = hue(s.hex);
    if (h < 0) continue;
    const dd = Math.min(Math.abs(h - want), 360 - Math.abs(h - want));
    if (dd < bd) {
      bd = dd;
      best = s;
    }
  }
  return best.id;
}
