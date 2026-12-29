// Fox cheek swirls (PROFILE-3D.md section 7j): Tripo baked every painted cheek swirl TWICE into the albedo, a sharp spiral plus an offset, wider, paler ghost (the owner saw it as "double cheeks, one blurry").
// This step runs on the texel buffers of a3d-masks.mjs BEFORE the masks / stats are measured:
//  1. ERASE: in a cheek zone (front-facing texels, |x| 0.07..0.19, y 0.64..0.72) every texel that is bluer than the local fur is pulled back to the fur colour (smooth in the blueness, so no hard edge);
//  2. PAINT: ONE clean swirl per cheek, taken from the painting itself (a3d-refs/fox-front.jpg, the blue spiral at the painted left cheek; the right cheek is its mirror image, x -> -x), placed in the model's front projection
//     (similarity: scale = lens spacing of the art / of the model, anchor = A3D_CHEEKFIX 'cx,cy' = centre of the swirl, mirrored about x = 0), ink colour = the albedo's own swirl blue (median of its saturated texels) modulated by the painting's tone.
// env A3D_CHEEKFIX = "cx,cy[,scale[,rot]]"  (model units, centre of the LEFT swirl as x<0; scale in model units per art pixel, default 0.000739; rot in degrees)
import { createRequire } from 'node:module';
import { join } from 'node:path';
const req = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'));
const sharp = req('sharp');
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export async function cheekFix({ W, H, cover, POS, NRM, TD }, spec, artPath) {
  const [cx, cy, sc = 0.000739, rotDeg = 0] = spec.split(',').map(Number), rot = rotDeg * Math.PI / 180;
  // sprite: the painted LEFT cheek swirl (art x 250..450, y 440..565): alpha from the red drop against the cream fur (cream R ~ 252, blue R ~ 105)
  const { data, info } = await sharp(artPath).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const AW = info.width;
  const X0 = 250, X1 = 450, Y0 = 440, Y1 = 565, SW = X1 - X0, SH = Y1 - Y0; const al = new Float32Array(SW * SH), cr = new Float32Array(SW * SH * 3);
  let sx = 0, sy = 0, sn = 0;
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) { const i = ((y + Y0) * AW + x + X0) * 3, r = data[i], g = data[i + 1], b = data[i + 2]; const a = sm(0.12, 0.45, (252 - r) / 150) * sm(8, 30, b - r); al[y * SW + x] = a; for (let c = 0; c < 3; c++) cr[(y * SW + x) * 3 + c] = data[i + c]; sx += a * x; sy += a * y; sn += a; }
  const ex = sx / sn, ey = sy / sn; // alpha centroid = the swirl anchor
  // ink colour of the albedo: median of the saturated blue texels in the cheek zone; fur colour: median of the cream texels
  const inZone = (o) => cover[o] && NRM[o * 3 + 2] > 0.15 && Math.abs(POS[o * 3]) > 0.07 && Math.abs(POS[o * 3]) < 0.19 && POS[o * 3 + 1] > 0.64 && POS[o * 3 + 1] < 0.72;
  const med = (a) => { a.sort((p, q) => p - q); return a[a.length >> 1]; };
  const inkR = [], inkG = [], inkB = [], furR = [], furG = [], furB = [];
  for (let o = 0; o < W * H; o++) { if (!inZone(o)) continue; const r = TD[o * 3], g = TD[o * 3 + 1], b = TD[o * 3 + 2]; if (b - r > 70) { inkR.push(r); inkG.push(g); inkB.push(b); } else if (b - r < -10 && r > 238 && g > 225) { furR.push(r); furG.push(g); furB.push(b); } }
  const ink = [med(inkR), med(inkG), med(inkB)], fur = [med(furR), med(furG), med(furB)];
  // art ink reference: the median colour of the sprite's opaque texels
  const aR = [], aG = [], aB = []; for (let k = 0; k < SW * SH; k++) if (al[k] > 0.9) { aR.push(cr[k * 3]); aG.push(cr[k * 3 + 1]); aB.push(cr[k * 3 + 2]); } const aInk = [med(aR), med(aG), med(aB)];
  // 1. erase
  let nErase = 0, nPaint = 0;
  for (let o = 0; o < W * H; o++) { if (!inZone(o)) continue; const r = TD[o * 3], g = TD[o * 3 + 1], b = TD[o * 3 + 2]; const t = sm(-9, 6, b - r); if (t <= 0) continue; TD[o * 3] = Math.round(r + (fur[0] - r) * t); TD[o * 3 + 1] = Math.round(g + (fur[1] - g) * t); TD[o * 3 + 2] = Math.round(b + (fur[2] - b) * t); nErase++; }
  // 2. paint (bilinear sprite sample; texel footprint ~ 0.0011 model units ~ 1.5 art px, so the sprite is sampled directly)
  const bil = (arr, ch, nch, fx, fy) => { const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0; let v = 0; for (const [dx, dy, w] of [[0, 0, (1 - tx) * (1 - ty)], [1, 0, tx * (1 - ty)], [0, 1, (1 - tx) * ty], [1, 1, tx * ty]]) { const xx = Math.max(0, Math.min(SW - 1, x0 + dx)), yy = Math.max(0, Math.min(SH - 1, y0 + dy)); v += w * arr[(yy * SW + xx) * nch + ch]; } return v; };
  for (let o = 0; o < W * H; o++) {
    if (!inZone(o)) continue; const px = POS[o * 3], py = POS[o * 3 + 1]; const side = px < 0 ? -1 : 1;
    // local model offset from the swirl centre (left swirl frame: mirror the right one into it)
    const dy = py - cy, lx = side < 0 ? px - cx : -px - cx; const ux = lx * Math.cos(rot) + dy * Math.sin(rot), uy = -lx * Math.sin(rot) + dy * Math.cos(rot);
    const fx = ex + ux / sc, fy = ey - uy / sc; if (fx < 0 || fy < 0 || fx > SW - 1 || fy > SH - 1) continue;
    const a = bil(al, 0, 1, fx, fy); if (a <= 0.01) continue;
    for (let c = 0; c < 3; c++) { const tone = Math.max(0.8, Math.min(1.2, bil(cr, c, 3, fx, fy) / (aInk[c] || 1))); const col = Math.min(255, ink[c] * tone); TD[o * 3 + c] = Math.round(TD[o * 3 + c] * (1 - a) + col * a); }
    nPaint++;
  }
  console.log('cheek fix: erased', nErase, 'painted', nPaint, 'ink', ink.join(','), 'fur', fur.join(','), 'sprite centroid', ex.toFixed(1), ey.toFixed(1));
  return nErase + nPaint;
}
