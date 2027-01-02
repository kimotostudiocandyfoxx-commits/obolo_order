// Painted pieces of the shared sunglasses (glasses.json): the lens with its rim as one flat plane per eye and the arched bridge as one plane: drawn once on a canvas (2D), so the frame has the original's rose-gold band with a dark orange-brown edge line on both sides, the soft mottled lens and the bridge with flared ends.
import * as THREE from 'three';
import G from './glasses.json';
const q = (a: number[], al = 1) => `rgba(${a[0]},${a[1]},${a[2]},${al})`;
/** deterministic soft blotches (no speckle) */
const rnd = (s: number) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
export type LensPlane = { texture: THREE.CanvasTexture; halfW: number; halfH: number };
/** one eye: lens (rx, ry half axes) + rim band, in HEAD-WIDTH units; the canvas covers the rim outer edge plus a 2 % margin */
export function lensPlane(rx: number, ry: number, seed = 1): LensPlane {
  const e = G.edgeW, rw = G.rimWidth; const ox = rx + rw + e + 0.004, oy = ry + rw + e + 0.004; const SC = 3200; const w = Math.ceil(2 * ox * SC), h = Math.ceil(2 * oy * SC); const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d')!; const cx = w / 2, cy = h / 2;
  // lens
  c.save(); c.beginPath(); c.ellipse(cx, cy, rx * SC, ry * SC, 0, 0, Math.PI * 2); c.clip(); c.fillStyle = q(G.lens.base); c.fillRect(0, 0, w, h);
  const r = rnd(seed); for (let i = 0; i < 46; i++) { const bx = cx + (r() - 0.5) * 2 * rx * SC, by = cy + (r() - 0.5) * 2 * ry * SC, br = (0.18 + r() * 0.3) * rx * SC; const g = c.createRadialGradient(bx, by, 0, bx, by, br); const light = r() > 0.45; const col = light ? G.lens.cloud : G.lens.edge; g.addColorStop(0, q(col, G.lens.mottle * (0.6 + r() * 0.8))); g.addColorStop(1, q(col, 0)); c.fillStyle = g; c.fillRect(bx - br, by - br, 2 * br, 2 * br); }
  const cl = c.createRadialGradient(cx + G.lens.cloudAt[0] * rx * SC, cy + G.lens.cloudAt[1] * ry * SC, 0, cx + G.lens.cloudAt[0] * rx * SC, cy + G.lens.cloudAt[1] * ry * SC, G.lens.cloudR * rx * SC); cl.addColorStop(0, q(G.lens.cloud, G.lens.cloudA)); cl.addColorStop(1, q(G.lens.cloud, 0)); c.fillStyle = cl; c.fillRect(0, 0, w, h);
  const vg = c.createRadialGradient(cx, cy, 0.7 * rx * SC, cx, cy, 1.05 * rx * SC); vg.addColorStop(0, q(G.lens.edge, 0)); vg.addColorStop(1, q(G.lens.edge, 0.55)); c.fillStyle = vg; c.fillRect(0, 0, w, h); c.restore();
  // rim: dark edge line outside, gold band (light top -> dark bottom), dark edge line inside
  const ring = (ax: number, ay: number, lw: number, style: string | CanvasGradient) => { c.beginPath(); c.ellipse(cx, cy, ax * SC, ay * SC, 0, 0, Math.PI * 2); c.lineWidth = lw * SC; c.strokeStyle = style; c.stroke(); };
  ring(rx + rw + e / 2, ry + rw + e / 2, e, q(G.ring.edge)); const gr = c.createLinearGradient(0, cy - (ry + rw) * SC, 0, cy + (ry + rw) * SC); gr.addColorStop(0, q(G.ring.top)); gr.addColorStop(0.42, q(G.ring.mid)); gr.addColorStop(1, q(G.ring.bot)); ring(rx + rw / 2, ry + rw / 2, rw, gr); ring(rx - e / 2 + 0.0004, ry - e / 2 + 0.0004, e * 0.9, q(G.ring.edge, 0.85));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { texture: t, halfW: ox, halfH: oy };
}
/** the bridge: thick arch with flared ends; `span` = width between the two attach points (HW), returns the texture and the plane size */
export function bridgePlane(span: number): { texture: THREE.CanvasTexture; w: number; h: number; yTop: number } {
  const B = G.bridge, e = G.edgeW; const SC = 3200; const w = span + 0.06, rise = B.endDy - B.peakDy; const h = rise + B.thick * B.flare + 0.05; const cv = document.createElement('canvas'); cv.width = Math.ceil(w * SC); cv.height = Math.ceil(h * SC); const c = cv.getContext('2d')!;
  const x0 = (w - span) / 2 * SC, x1 = (w + span) / 2 * SC; const yEnd = (h - (B.thick * B.flare) / 2 - 0.02) * SC; const yPeak = yEnd - rise * SC; const yC = 2 * yPeak - yEnd; const th = B.thick * SC;
  const grad = c.createLinearGradient(0, yPeak - th / 2, 0, yEnd + th / 2); grad.addColorStop(0, q(G.ring.top)); grad.addColorStop(0.45, q(G.ring.mid)); grad.addColorStop(1, q(G.ring.bot));
  c.lineCap = 'round'; const path = () => { c.beginPath(); c.moveTo(x0, yEnd); c.quadraticCurveTo((x0 + x1) / 2, yC, x1, yEnd); };
  path(); c.lineWidth = th + 2 * e * SC; c.strokeStyle = q(G.ring.edge); c.stroke(); for (const x of [x0, x1]) { c.beginPath(); c.ellipse(x, yEnd, (th * B.flare) / 2 + e * SC, (th * B.flare) / 2 + e * SC, 0, 0, Math.PI * 2); c.fillStyle = q(G.ring.edge); c.fill(); }
  path(); c.lineWidth = th; c.strokeStyle = grad; c.stroke(); for (const x of [x0, x1]) { c.beginPath(); c.ellipse(x, yEnd, (th * B.flare) / 2, (th * B.flare) / 2, 0, 0, Math.PI * 2); c.fillStyle = grad; c.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { texture: t, w, h, yTop: (yEnd - yPeak + th / 2) / SC };
}
