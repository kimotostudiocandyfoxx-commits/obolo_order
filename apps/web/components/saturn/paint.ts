// Canvas-painted textures for My Saturn (no image files, cost 0): the vinyl record tile (grooves = lanes), the sand tile, the soft shadow blob, the genre word labels and the orb icon silhouette.
import * as THREE from 'three';
import type { Plate } from '@/lib/saturnplay/config';

const tex = (c: HTMLCanvasElement, o: { repeat?: number; srgb?: boolean; aniso?: number } = {}) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = o.aniso ?? 8; if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(o.repeat, o.repeat); } t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
const mk = (w: number, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
export const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** a vinyl record seen from above, square tile mapped on a disc of radius R: fine grooves (lilac-grey), faint cream lane lines at the lane boundaries, a cream label inside rLabel, a cream rim, a conic sheen */
export function recordTexture(plate: Plate, size = 1536, o: { grooveHex?: string; vinyl?: string; lanes?: boolean } = {}): THREE.CanvasTexture {
  const [c, g] = mk(size); const cx = size / 2, k = size / 2 / plate.R; const rnd = rng(plate.R * 13 + 7);
  const base = o.vinyl ?? '#7d6a98'; g.fillStyle = base; g.fillRect(0, 0, size, size);
  const clip = () => { g.beginPath(); g.arc(cx, cx, size / 2 - 1, 0, Math.PI * 2); g.clip(); }; g.save(); clip();
  // grooves: many hairline rings alternating light / dark, with per-ring jitter (hand-made look)
  const step = Math.max(1.6, (size / 2) / (plate.R * 3.4)); // ring spacing in px (about 0.3 u)
  for (let r = plate.rLabel * k + 6; r < size / 2 - 6; r += step) { const j = rnd(); g.strokeStyle = j < 0.5 ? 'rgba(60,40,90,0.20)' : j < 0.8 ? 'rgba(255,255,255,0.10)' : 'rgba(30,20,60,0.12)'; g.lineWidth = Math.max(0.6, step * 0.4); g.beginPath(); g.arc(cx, cx, r, 0, Math.PI * 2); g.stroke(); }
  // a smooth lane band tint (the road to read) between the outer / inner lane edges, with cream lane lines
  if (o.lanes !== false) {
    const rIn = (plate.rMid - plate.laneW * 1.5) * k, rOut = (plate.rMid + plate.laneW * 1.5) * k;
    g.strokeStyle = 'rgba(160,140,190,0.22)'; g.lineWidth = rOut - rIn; g.beginPath(); g.arc(cx, cx, (rIn + rOut) / 2, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(255,243,214,0.55)'; g.lineWidth = Math.max(1.5, 0.07 * k);
    for (const e of [-1.5, -0.5, 0.5, 1.5]) { g.setLineDash(e === -1.5 || e === 1.5 ? [] : [0.9 * k, 0.8 * k]); g.beginPath(); g.arc(cx, cx, (plate.rMid + e * plate.laneW) * k, 0, Math.PI * 2); g.stroke(); }
    g.setLineDash([]);
  }
  // a track gap between songs (dark ring) and a conic sheen
  g.strokeStyle = 'rgba(30,20,50,0.35)'; g.lineWidth = Math.max(1.5, 0.16 * k); g.beginPath(); g.arc(cx, cx, (plate.rLabel + (plate.R - plate.rLabel) * 0.12) * k, 0, Math.PI * 2); g.stroke();
  const cg = (g as CanvasRenderingContext2D & { createConicGradient?: (a: number, x: number, y: number) => CanvasGradient }).createConicGradient?.(0.4, cx, cx);
  if (cg) { cg.addColorStop(0, 'rgba(255,255,255,0)'); cg.addColorStop(0.08, 'rgba(255,255,255,0.18)'); cg.addColorStop(0.16, 'rgba(255,255,255,0)'); cg.addColorStop(0.5, 'rgba(255,255,255,0)'); cg.addColorStop(0.58, 'rgba(255,240,255,0.15)'); cg.addColorStop(0.66, 'rgba(255,255,255,0)'); cg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = cg; g.fillRect(0, 0, size, size); }
  g.restore();
  // label (cream) + a ring pattern + the rim
  g.fillStyle = '#f3e4bd'; g.beginPath(); g.arc(cx, cx, plate.rLabel * k, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(190,150,80,0.55)'; for (const f of [0.9, 0.72]) { g.lineWidth = Math.max(1, 0.09 * k); g.beginPath(); g.arc(cx, cx, plate.rLabel * k * f, 0, Math.PI * 2); g.stroke(); }
  g.strokeStyle = '#efdcb0'; g.lineWidth = Math.max(3, 0.55 * k); g.beginPath(); g.arc(cx, cx, size / 2 - 0.3 * k, 0, Math.PI * 2); g.stroke();
  return tex(c);
}
/** paint the generated record (saturn-saturnVQrec1, the disc fills the square) onto My Record's canvas texture and lay the lane band + lane lines over it, so the lanes still read; called once the picture has loaded */
export function paintRecordFromImage(t: THREE.CanvasTexture, plate: Plate, img: CanvasImageSource, ribbon?: HTMLImageElement) {
  const c = t.image as HTMLCanvasElement, size = c.width, g = c.getContext('2d')!, cx = size / 2, k = size / 2 / plate.R;
  g.save(); g.beginPath(); g.arc(cx, cx, size / 2 - 1, 0, Math.PI * 2); g.clip(); g.drawImage(img, 0, 0, size, size);
  const rIn = (plate.rMid - plate.laneW * 1.5) * k, rOut = (plate.rMid + plate.laneW * 1.5) * k;
  if (ribbon && ribbon.naturalWidth > 2) { /* the painted road ribbon (saturnVQribbon1: cream kerbs with brass rivets, vinyl road, two dashed lane lines) wrapped round the ring: 3 mirrored repeats (seamless), 240 thin radial slices */
    const W = ribbon.naturalWidth, Hh = ribbon.naturalHeight, pad = plate.laneW * 0.4 * k, r0 = rIn - pad, r1 = rOut + pad, rm = (r0 + r1) / 2, N = 360, REP = 3;
    for (let i = 0; i < N; i++) { const th = (i / N) * Math.PI * 2, ph = (i / N) * REP, kk = Math.floor(ph), f = ph - kk, sw = W / (N / REP); const u = kk % 2 ? 1 - f : f; const sx = Math.min(W - sw, Math.max(0, u * W - (kk % 2 ? 0 : 0))); g.save(); g.translate(cx, cx); g.rotate(th + Math.PI / 2); const dw = (2 * Math.PI * rm) / N + 3.6; g.scale(kk % 2 ? -1 : 1, 1); g.drawImage(ribbon, sx, 0, sw, Hh, kk % 2 ? -dw : 0, -r1, dw, r1 - r0); g.restore(); }
    g.setLineDash([]); g.restore(); t.needsUpdate = true; return;
  }
  g.strokeStyle = 'rgba(190,170,215,0.20)'; g.lineWidth = rOut - rIn; g.beginPath(); g.arc(cx, cx, (rIn + rOut) / 2, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(255,243,214,0.62)'; g.lineWidth = Math.max(1.5, 0.07 * k);
  for (const e of [-1.5, -0.5, 0.5, 1.5]) { g.setLineDash(e === -1.5 || e === 1.5 ? [] : [0.9 * k, 0.8 * k]); g.beginPath(); g.arc(cx, cx, (plate.rMid + e * plate.laneW) * k, 0, Math.PI * 2); g.stroke(); }
  g.setLineDash([]); g.restore(); t.needsUpdate = true;
}
/** hand-made groove wobble: multiply the painted vinyl groove tile (saturn-saturnVQrec2) over a favourite record's canvas, clipped to the disc, softly */
export function paintGrooveOverlay(t: THREE.CanvasTexture, img: CanvasImageSource) {
  const c = t.image as HTMLCanvasElement, size = c.width, g = c.getContext('2d')!; g.save(); g.beginPath(); g.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2); g.clip(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.26; g.drawImage(img, 0, 0, size, size); g.restore(); t.needsUpdate = true;
}
/** the sand: warm butter with soft brush streaks, tiled */
export function sandTexture(): THREE.CanvasTexture {
  const [c, g] = mk(256); const r = rng(5); g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) { const x = r() * 256, y = r() * 256, l = 10 + r() * 30, a = (r() - 0.5) * 0.5; g.strokeStyle = r() < 0.5 ? 'rgba(214,170,110,0.16)' : 'rgba(255,255,255,0.35)'; g.lineWidth = 1 + r() * 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); for (const [dx, dy] of [[-256, 0], [256, 0], [0, -256], [0, 256]]) { g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l); g.stroke(); } }
  return tex(c, { repeat: 90, aniso: 4 });
}
/** a soft round shadow */
export function blobTexture(): THREE.CanvasTexture { const [c, g] = mk(64); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(60,40,90,0.55)'); gr.addColorStop(1, 'rgba(60,40,90,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return tex(c); }
/** the orb's pearly highlight (an overlay on the glass): a soft white arc top-left */
export function pearlTexture(): THREE.CanvasTexture { const [c, g] = mk(128); const gr = g.createRadialGradient(44, 40, 2, 64, 64, 62); gr.addColorStop(0, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.25)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.05)'); gr.addColorStop(1, 'rgba(255,255,255,0.3)'); g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 63, 0, Math.PI * 2); g.fill(); return tex(c, { aniso: 1 }); }
/** a floating word flag for a favourite record */
export function wordTexture(word: string, hex: string): THREE.CanvasTexture {
  const [c, g] = mk(256, 96); const r = 44; g.fillStyle = 'rgba(255,250,236,0.94)'; g.strokeStyle = hex; g.lineWidth = 8; g.beginPath(); g.roundRect(8, 10, 240, 76, r); g.fill(); g.stroke();
  g.fillStyle = '#6a5384'; g.font = '700 38px "Hiragino Maru Gothic ProN","Yu Gothic",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(word, 128, 50, 210); return tex(c, { aniso: 2 });
}
/** the stand-in icon while the baked avatar head is pending: a member-colour round head with two ears (quiet silhouette) */
export function drawSilhouette(g: CanvasRenderingContext2D, x: number, y: number, s: number, hex: string) {
  g.save(); g.translate(x, y); g.fillStyle = hex; g.globalAlpha = 0.85; g.beginPath(); g.arc(s * 0.5, s * 0.56, s * 0.3, 0, Math.PI * 2); g.fill();
  for (const sx of [0.3, 0.7]) { g.beginPath(); g.ellipse(s * sx, s * 0.28, s * 0.09, s * 0.14, 0, 0, Math.PI * 2); g.fill(); }
  g.globalAlpha = 0.9; g.fillStyle = '#5a4570'; for (const sx of [0.4, 0.6]) { g.beginPath(); g.arc(s * sx, s * 0.56, s * 0.028, 0, Math.PI * 2); g.fill(); } g.restore();
}

/** the favourite records' lane: the painted road strip (public/saturn/road-strip.webp: grooves + cream kerb, road runs along y) turned on its side and wrapped round the lane ring at partial alpha over the white vinyl, so the per-place vertex colour tints grooves, road and kerb (every oshi record gets the start road in its own colour) */
export function paintLaneRoad(t: THREE.CanvasTexture, plate: Plate, road: HTMLImageElement, alpha = 0.6) {
  const c = t.image as HTMLCanvasElement, size = c.width, g = c.getContext('2d')!, cx = size / 2, k = size / 2 / plate.R;
  const Wr = road.naturalWidth, Hr = road.naturalHeight; const tr = document.createElement('canvas'); tr.width = Hr; tr.height = Wr; const tg = tr.getContext('2d')!; tg.translate(0, Wr); tg.rotate(-Math.PI / 2); tg.drawImage(road, 0, 0); /* now x runs along the road */
  const rIn = (plate.rMid - plate.laneW * 1.5) * k, rOut = (plate.rMid + plate.laneW * 1.5) * k, pad = plate.laneW * 0.3 * k, r0 = rIn - pad, r1 = rOut + pad, rm = (r0 + r1) / 2, N = 240, REP = 3;
  g.save(); g.beginPath(); g.arc(cx, cx, size / 2 - 1, 0, Math.PI * 2); g.clip(); g.globalAlpha = alpha;
  for (let i = 0; i < N; i++) { const th = (i / N) * Math.PI * 2, ph = (i / N) * REP, kk = Math.floor(ph), f = ph - kk, sw = Hr / (N / REP), u = kk % 2 ? 1 - f : f, sx = Math.min(Hr - sw, Math.max(0, u * Hr)); g.save(); g.translate(cx, cx); g.rotate(th + Math.PI / 2); const dw = (2 * Math.PI * rm) / N + 2.5; g.scale(kk % 2 ? -1 : 1, 1); g.drawImage(tr, sx, 0, sw, Wr, kk % 2 ? -dw : 0, -r1, dw, r1 - r0); g.restore(); }
  g.restore(); t.needsUpdate = true;
}
