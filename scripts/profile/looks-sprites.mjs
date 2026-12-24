// Draws the shared "looks" overlay sprites procedurally (SVG -> transparent PNG), pastel felt-like style, no AI image generation.
//   M3D_TOOLS=<dir with sharp> node scripts/profile/looks-sprites.mjs     -> design/spec/moon-core/profile-default/looks/*.png
// Frame of the lens sprites: the LEFT (viewer's left) sunglasses lens is the origin, its radius is 1 unit, +x = towards the nose, +y = down, 80 px per unit,
// canvas = 6 x 6 units centred on the origin. The right lens uses the mirrored sprite. Blush / swirl: 3 x 3 units.
// 'tint' sprites hold grey shading only (R channel, alpha = shape): the compositor colours them with a palette tint. Every other sprite is fixed colour.
import { mkdirSync } from 'node:fs';
import { ROOT, sharp } from './io.mjs';

const PPU = 80; const OUT = `${ROOT}/design/spec/moon-core/profile-default/looks`;
mkdirSync(OUT, { recursive: true });
const INK = '#6a4634';
const svg = (units, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${units * PPU}" height="${units * PPU}" viewBox="${-units / 2} ${-units / 2} ${units} ${units}"><defs>${defs}<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="0.012"/></filter></defs>${body}</svg>`;
const polar = (r, deg) => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)];
const f = (n) => n.toFixed(3);

// ---- soft: lashes (3 on the outer upper rim, flicking outward-up; ~65% of the first version's length, 2/3 of its width) ----
function lash() {
  let b = '';
  for (const [deg, len, bend] of [[198, 0.45, 0.11], [222, 0.5, 0.12], [248, 0.43, 0.11]]) {
    const [x0, y0] = polar(1.14, deg); const out = polar(1, deg - 8 > 180 ? deg - 8 : deg); // direction mostly radial, rotated toward the outside
    const ang = ((deg - 14) * Math.PI) / 180; const x1 = x0 + len * Math.cos(ang), y1 = y0 + len * Math.sin(ang);
    const cx = x0 + (len * 0.5) * Math.cos(ang) + bend * Math.sin(ang), cy = y0 + (len * 0.5) * Math.sin(ang) - bend * Math.cos(ang);
    b += `<path d="M${f(x0)} ${f(y0)} Q${f(cx)} ${f(cy)} ${f(x1)} ${f(y1)}" fill="none" stroke="${INK}" stroke-width="0.056" stroke-linecap="round"/>`; void out;
  }
  return svg(6, `<g filter="url(#soft)">${b}</g>`);
}
// ---- soft: faint blush, radial, no ring ----
const blush = () => svg(3, `<circle r="1.5" fill="url(#g)"/>`, `<radialGradient id="g"><stop offset="0" stop-color="#f4a6ac" stop-opacity="0.95"/><stop offset="0.45" stop-color="#f4a6ac" stop-opacity="0.6"/><stop offset="1" stop-color="#f4a6ac" stop-opacity="0"/></radialGradient>`);
// ---- bold: brow-like tapered accent above the lens, inner end lower ----
const taper = (x0, y0, x1, y1, wMid, bow) => { const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L; const mx = (x0 + x1) / 2 + nx * bow, my = (y0 + y1) / 2 + ny * bow;
  return `M${f(x0)} ${f(y0)} Q${f(mx + nx * wMid)} ${f(my + ny * wMid)} ${f(x1)} ${f(y1)} Q${f(mx - nx * wMid)} ${f(my - ny * wMid)} ${f(x0)} ${f(y0)} Z`; };
const brow = () => svg(6, `<g filter="url(#soft)"><path d="${taper(0.42, -1.62, -1.15, -2.12, 0.17, -0.12)}" fill="${INK}" fill-opacity="1"/></g>`);
// ---- bold: swirl cheek mark (grey shading, tinted with the member colour at composite time). Archimedean spiral, 2 turns, radius 1 unit = the sprite's scale, soft felt-pen edge ----
function swirl() {
  const pts = []; const TURNS = 2.1, N = 90; for (let i = 0; i <= N; i++) { const t = i / N; const a = t * TURNS * 2 * Math.PI - Math.PI / 2; const rad = 0.1 + 0.9 * t; pts.push(`${f(rad * Math.cos(a))} ${f(rad * Math.sin(a))}`); }
  const d = 'M' + pts.join(' L');
  return svg(3, `<g filter="url(#soft)" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${d}" stroke="#f2f2f2" stroke-opacity="0.55" stroke-width="0.27"/><path d="${d}" stroke="#dcdcdc" stroke-width="0.15"/></g>`);
}

export const SPRITES = { lash, blush, brow, swirl };
for (const [name, fn] of Object.entries(SPRITES)) await sharp(Buffer.from(fn())).png({ compressionLevel: 9 }).toFile(`${OUT}/${name}.png`);
console.log('sprites written to', OUT);
