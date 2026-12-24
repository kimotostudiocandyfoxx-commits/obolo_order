// Draws the shared "looks" overlay sprites procedurally (SVG -> transparent PNG), pastel felt-like style, no AI image generation.
//   M3D_TOOLS=<dir with sharp> node scripts/profile/looks-sprites.mjs     -> design/spec/moon-core/profile-default/looks/*.png
// Frame of the lens sprites: the LEFT (viewer's left) sunglasses lens is the origin, its radius is 1 unit, +x = towards the nose, +y = down, 80 px per unit,
// canvas = 6 x 6 units centred on the origin. The right lens uses the mirrored sprite. Accent sprites: centre = origin, 3 x 3 units. Blush: 3 x 3 units.
// 'tint' sprites hold grey shading only (R channel, alpha = shape): the compositor colours them with a palette tint. Every other sprite is fixed colour.
import { mkdirSync } from 'node:fs';
import { ROOT, sharp } from './io.mjs';

const PPU = 80; const OUT = `${ROOT}/design/spec/moon-core/profile-default/looks`;
mkdirSync(OUT, { recursive: true });
const INK = '#6a4634', BROWN = '#7a5239';
const svg = (units, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${units * PPU}" height="${units * PPU}" viewBox="${-units / 2} ${-units / 2} ${units} ${units}"><defs>${defs}<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="0.012"/></filter></defs>${body}</svg>`;
const polar = (r, deg) => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)];
const f = (n) => n.toFixed(3);

// ---- soft: lashes (3 on the outer upper rim, flicking outward-up) ----
function lash() {
  let b = '';
  for (const [deg, len, bend] of [[198, 0.68, 0.16], [222, 0.78, 0.18], [248, 0.66, 0.16]]) {
    const [x0, y0] = polar(1.14, deg); const out = polar(1, deg - 8 > 180 ? deg - 8 : deg); // direction mostly radial, rotated toward the outside
    const ang = ((deg - 14) * Math.PI) / 180; const x1 = x0 + len * Math.cos(ang), y1 = y0 + len * Math.sin(ang);
    const cx = x0 + (len * 0.5) * Math.cos(ang) + bend * Math.sin(ang), cy = y0 + (len * 0.5) * Math.sin(ang) - bend * Math.cos(ang);
    b += `<path d="M${f(x0)} ${f(y0)} Q${f(cx)} ${f(cy)} ${f(x1)} ${f(y1)}" fill="none" stroke="${INK}" stroke-width="0.082" stroke-linecap="round"/>`; void out;
  }
  return svg(6, `<g filter="url(#soft)">${b}</g>`);
}
// ---- soft: faint blush, radial, no ring ----
const blush = () => svg(3, `<circle r="1.5" fill="url(#g)"/>`, `<radialGradient id="g"><stop offset="0" stop-color="#f4a6ac" stop-opacity="0.95"/><stop offset="0.45" stop-color="#f4a6ac" stop-opacity="0.6"/><stop offset="1" stop-color="#f4a6ac" stop-opacity="0"/></radialGradient>`);
// ---- soft: flower (5 petals) fill = grey shading, ink = outline + cream centre ----
const PET = [0, 72, 144, 216, 288];
const flowerFill = () => svg(3, PET.map((d) => `<g transform="rotate(${d - 90})"><ellipse cx="0.5" cy="0" rx="0.42" ry="0.31" fill="url(#p)"/></g>`).join(''), `<radialGradient id="p" cx="0.2" cy="0.5" r="0.9"><stop offset="0" stop-color="#cfcfcf"/><stop offset="1" stop-color="#f7f7f7"/></radialGradient>`);
const flowerInk = () => svg(3, PET.map((d) => `<g transform="rotate(${d - 90})"><ellipse cx="0.5" cy="0" rx="0.42" ry="0.31" fill="none" stroke="${INK}" stroke-opacity="0.75" stroke-width="0.04"/></g>`).join('') + `<circle r="0.23" fill="#fff1c2" stroke="${INK}" stroke-opacity="0.75" stroke-width="0.04"/><circle cx="-0.05" cy="-0.06" r="0.05" fill="#fffaf0"/>`);
// ---- soft: ribbon bow ----
const LOOP = (s) => `M0 0 C${s * 0.35} -0.7 ${s * 1.2} -0.8 ${s * 1.25} -0.05 C${s * 1.2} 0.7 ${s * 0.35} 0.55 0 0 Z`;
const TAIL = (s) => `M${s * 0.05} 0.1 C${s * 0.3} 0.55 ${s * 0.45} 0.9 ${s * 0.4} 1.2 L${s * 0.1} 1.0 L${s * -0.02} 1.2 C${s * -0.05} 0.8 ${s * -0.02} 0.4 ${s * 0.05} 0.1 Z`;
const ribbonFill = () => svg(3.2, `<path d="${LOOP(-1)}" fill="url(#p)"/><path d="${LOOP(1)}" fill="url(#p)"/><path d="${TAIL(-1)}" fill="#e2e2e2"/><path d="${TAIL(1)}" fill="#e2e2e2"/><ellipse rx="0.2" ry="0.22" fill="#d6d6d6"/>`, `<linearGradient id="p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6f6f6"/><stop offset="1" stop-color="#cdcdcd"/></linearGradient>`);
const ribbonInk = () => svg(3.2, [`<path d="${LOOP(-1)}"/>`, `<path d="${LOOP(1)}"/>`, `<path d="${TAIL(-1)}"/>`, `<path d="${TAIL(1)}"/>`, '<ellipse rx="0.2" ry="0.22"/>'].map((p) => p.replace('/>', ` fill="none" stroke="${INK}" stroke-opacity="0.75" stroke-width="0.04" stroke-linejoin="round"/>`)).join(''));
// ---- bold: brow-like tapered accent above the lens, inner end lower; temple marks ----
const taper = (x0, y0, x1, y1, wMid, bow) => { const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L; const mx = (x0 + x1) / 2 + nx * bow, my = (y0 + y1) / 2 + ny * bow;
  return `M${f(x0)} ${f(y0)} Q${f(mx + nx * wMid)} ${f(my + ny * wMid)} ${f(x1)} ${f(y1)} Q${f(mx - nx * wMid)} ${f(my - ny * wMid)} ${f(x0)} ${f(y0)} Z`; };
const brow = () => svg(6, `<g filter="url(#soft)"><path d="${taper(0.42, -1.62, -1.15, -2.12, 0.17, -0.12)}" fill="${INK}" fill-opacity="1"/></g>`);
const temple = () => svg(6, `<g filter="url(#soft)" fill="${BROWN}" fill-opacity="0.78"><path d="${taper(-1.55, -0.55, -2.35, -0.2, 0.085, 0.05)}"/><path d="${taper(-1.5, -0.05, -2.4, 0.35, 0.09, 0.05)}"/><path d="${taper(-1.45, 0.45, -2.3, 0.9, 0.085, 0.05)}"/></g>`);

export const SPRITES = { lash, blush, 'flower-fill': flowerFill, 'flower-ink': flowerInk, 'ribbon-fill': ribbonFill, 'ribbon-ink': ribbonInk, brow, temple };
for (const [name, fn] of Object.entries(SPRITES)) await sharp(Buffer.from(fn())).png({ compressionLevel: 9 }).toFile(`${OUT}/${name}.png`);
console.log('sprites written to', OUT);
