import * as THREE from 'three';
import { canvasTex, rng } from '@/components/moon3d/paint';
import type { MeadowId } from '@/lib/temple/gate';

/**
 * The hall's painted textures: small canvases made ONCE at load (no per-frame cost), colours sampled from the concept art (design/concepts/earth-temple/hq/hall.webp): cream marble,
 * lavender, pale gold, pink, pale sky blue. Flat storybook gouache feel: soft washes, no gradients that read as glow, no bloom.
 */
export const PAL = {
  cream: '#f4ebdd', creamD: '#e6d9c8', marble: '#efe4d4', lav: '#cdbfe3', lavD: '#b3a2d6', lavL: '#e4dcf1', gold: '#e3c47c', goldD: '#c9a45a', pink: '#f1b9c6', pinkD: '#e29aab',
  sky: '#bcdaf3', skyL: '#e3f0fa', mint: '#a3d1a8', leaf: '#86bd8f', teal: '#7cc4ba', rocketPink: '#eba9b6', ink: '#7a6a8c',
} as const;

const wrap = <T,>(g: CanvasRenderingContext2D, W: number, H: number, f: () => T) => { for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) { g.save(); g.translate(ox, oy); f(); g.restore(); } };

export type FloorId = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h' | 'i' | 'j' | 'k' | 'i0' | 'p';
export const FLOOR_IDS: FloorId[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'i0', 'p'];
export const floorFrom = (q: string | null | undefined): FloorId => (q && (FLOOR_IDS as string[]).includes(q) ? (q as FloorId) : DEFAULT_FLOOR);
/** the default until the owner chooses (recommendation: A, cream slabs with brown brush joints: it keeps the hall pale and calm, carries the "brown brush edge" of the other shapes onto the floor, and the medallion/stations read on it) */
export const DEFAULT_FLOOR: FloorId = 'i';
const BROWN = '#8a5f3c';

/** a wobbly hand-drawn brush line from (x0,y0) to (x1,y1): several thin bristle passes, slightly shifted, broken ends */
function brushLine(g: CanvasRenderingContext2D, r: () => number, x0: number, y0: number, x1: number, y1: number, w: number, col: string, a = 0.7) {
  const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 14));
  const nx = -(y1 - y0), ny = x1 - x0, nl = Math.hypot(nx, ny) || 1;
  for (let k = 0; k < 3; k++) {
    g.strokeStyle = col; g.globalAlpha = a * (0.45 + r() * 0.5); g.lineWidth = w * (0.45 + r() * 0.55); g.lineCap = 'round';
    g.beginPath();
    const off = (k - 1) * w * 0.35;
    for (let i = 0; i <= n; i++) { const t = i / n, wob = (r() - 0.5) * w * 0.9; g.lineTo(x0 + (x1 - x0) * t + (nx / nl) * (off + wob), y0 + (y1 - y0) * t + (ny / nl) * (off + wob)); }
    g.stroke();
  }
  g.globalAlpha = 1;
}
const mottle = (g: CanvasRenderingContext2D, r: () => number, S: number, cols: string[], n: number, a0: number) => {
  for (let i = 0; i < n; i++) { const x = r() * S, y = r() * S, rad = 30 + r() * 90; g.globalAlpha = a0 * (0.5 + r() * 0.8); g.fillStyle = cols[Math.floor(r() * cols.length)]; wrap(g, S, S, () => { g.beginPath(); g.ellipse(x, y, rad, rad * (0.45 + r() * 0.55), r() * 3, 0, 6.3); g.fill(); }); }
  g.globalAlpha = 1;
};
const grain = (g: CanvasRenderingContext2D, r: () => number, S: number, n: number) => { for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? 'rgba(150,130,160,0.06)' : 'rgba(255,255,255,0.14)'; g.fillRect(r() * S, r() * S, 1.5, 1.5); } };

type Marble = {
  base: string; /** soft cloud washes (colour, alpha) */ clouds: [string, number][]; cloudN: number;
  /** dominant brush direction (rad) for the dry-brush streaks */ dir: number; streaks: [string, number][];
  veins: { col: string; w: number; a: number; n: number; len: number }[];
  /** marbled-paper swirls: flowing wavy bands */ swirls?: [string, number][]; speckle?: [string, number];
};
/** hand-painted marble on a seamless 512 px tile: soft cloud washes, long dry-brush streaks along `dir` (visible stroke direction), wandering veins painted with the bristle brush, optional marbled-paper swirls and star dust */
function paintMarble(g: CanvasRenderingContext2D, S: number, seed: number, mb: Marble) {
  const r = rng(seed);
  g.fillStyle = mb.base; g.fillRect(0, 0, S, S);
  for (let i = 0; i < mb.cloudN; i++) {
    const [col, a] = mb.clouds[i % mb.clouds.length], x = r() * S, y = r() * S, rad = 60 + r() * 130;
    g.globalAlpha = a * (0.5 + r() * 0.7); g.fillStyle = col;
    wrap(g, S, S, () => { g.beginPath(); g.ellipse(x, y, rad, rad * (0.35 + r() * 0.5), mb.dir + (r() - 0.5) * 0.8, 0, 6.3); g.fill(); });
  }
  g.globalAlpha = 1;
  if (mb.swirls) {
    for (let k = 0; k < 14; k++) {
      const [col, a] = mb.swirls[k % mb.swirls.length], y0 = (k / 14) * S + r() * 20, amp = 14 + r() * 26, ph = r() * 6.3, fr = 1 + Math.floor(r() * 2);
      g.strokeStyle = col; g.globalAlpha = a * (0.6 + r() * 0.6); g.lineWidth = 8 + r() * 22; g.lineCap = 'round';
      wrap(g, S, S, () => { g.beginPath(); for (let x = -8; x <= S + 8; x += 8) { const yy = y0 + Math.sin((x / S) * 6.283 * fr + ph) * amp + Math.sin((x / S) * 6.283 * (fr + 2) + ph * 2) * amp * 0.35; if (x === -8) g.moveTo(x, yy); else g.lineTo(x, yy); } g.stroke(); });
    }
    g.globalAlpha = 1;
  }
  // dry-brush streaks: many thin bristle lines along the direction, ragged ends
  for (let i = 0; i < 70; i++) {
    const [col, a] = mb.streaks[i % mb.streaks.length], x = r() * S, y = r() * S, len = 90 + r() * 230;
    g.save(); g.translate(x, y); g.rotate(mb.dir + (r() - 0.5) * 0.35);
    for (let b = 0; b < 7; b++) { g.strokeStyle = col; g.globalAlpha = a * (0.3 + r() * 0.7); g.lineWidth = 1 + r() * 2.5; const yy = (b - 3) * 4 + (r() - 0.5) * 2, l2 = len * (0.55 + r() * 0.45); g.beginPath(); g.moveTo(-l2 / 2, yy); g.lineTo(l2 / 2, yy + (r() - 0.5) * 6); g.stroke(); }
    g.restore();
  }
  g.globalAlpha = 1;
  // veins: wandering polylines, each drawn as a brush line per segment, sometimes forking
  for (const v of mb.veins) {
    for (let n = 0; n < v.n; n++) {
      let x = r() * S, y = r() * S, a = mb.dir + (r() - 0.5) * 1.1;
      const fork: [number, number, number][] = [];
      for (let k = 0; k < v.len; k++) {
        const nx = x + Math.cos(a) * (22 + r() * 22), ny = y + Math.sin(a) * (22 + r() * 22);
        const segs: [number, number, number, number][] = [[x, y, nx, ny]];
        for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.save(); g.translate(ox, oy); brushLine(g, r, x, y, nx, ny, v.w * (1 - k / (v.len * 1.4)), v.col, v.a); g.restore(); }
        void segs;
        if (r() < 0.14) fork.push([nx, ny, a + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.6)]);
        x = nx; y = ny; a += (r() - 0.5) * 0.7;
      }
      for (const [fx, fy, fa] of fork) { let px = fx, py = fy, pa = fa; for (let k = 0; k < Math.floor(v.len / 2); k++) { const nx = px + Math.cos(pa) * 20, ny = py + Math.sin(pa) * 20; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.save(); g.translate(ox, oy); brushLine(g, r, px, py, nx, ny, v.w * 0.5, v.col, v.a * 0.8); g.restore(); } px = nx; py = ny; pa += (r() - 0.5) * 0.8; } }
    }
  }
  g.globalAlpha = 1;
  if (mb.speckle) { const [col, n] = mb.speckle; for (let i = 0; i < n; i++) { g.fillStyle = col; g.globalAlpha = 0.4 + r() * 0.5; const x = r() * S, y = r() * S, sz = 0.8 + r() * 1.8; g.fillRect(x, y, sz, sz); if (r() < 0.06) { g.fillRect(x - 2.5, y + 0.3, 6, 1); g.fillRect(x + 0.3, y - 2.5, 1, 6); } } g.globalAlpha = 1; }
  grain(g, r, S, 3500);
}
const MARBLES: Record<string, Marble> = {
  // F pearl white, lavender and pink clouds, thin pale-gold veins
  f: { base: '#f8f3ee', clouds: [['#d9cdee', 0.26], ['#f3cdd8', 0.24], ['#fffaf2', 0.3]], cloudN: 26, dir: -0.5, streaks: [['#e7dcf3', 0.35], ['#fbdde4', 0.3], ['#ffffff', 0.5]], veins: [{ col: '#d2ae62', w: 2.4, a: 0.75, n: 4, len: 14 }, { col: '#c9b6e2', w: 3, a: 0.4, n: 3, len: 12 }] },
  // G cream, mint and sky-blue marbling swirls (marbled paper)
  g: { base: '#f6efdf', clouds: [['#cfe9dc', 0.2], ['#cfe4f3', 0.22], ['#fff8e6', 0.3]], cloudN: 18, dir: 0.1, streaks: [['#d4eadf', 0.3], ['#d3e5f4', 0.3], ['#fffaf0', 0.45]], swirls: [['#b9dfd0', 0.34], ['#bdd8ee', 0.34], ['#f6efdf', 0.5], ['#e9f4e4', 0.3]], veins: [{ col: '#8fb8b0', w: 2, a: 0.35, n: 3, len: 12 }] },
  // H pink-beige, sakura colour bleeding, brown brush veins
  h: { base: '#f4e6dc', clouds: [['#f2bfcb', 0.3], ['#f9d9cf', 0.3], ['#e9cdbd', 0.22], ['#fff4ea', 0.3]], cloudN: 30, dir: -0.3, streaks: [['#efc9c8', 0.3], ['#fbefe6', 0.45], ['#dcb9a6', 0.25]], veins: [{ col: '#8a5f3c', w: 3, a: 0.55, n: 4, len: 13 }, { col: '#b98466', w: 2, a: 0.35, n: 3, len: 11 }] },
  // I (chosen by the owner) pale lavender-grey marble: soft white and deeper lavender / grey-violet sweeping brush veins, cloudy washes, dry-brush streaks. NO yellow or gold anywhere
  i: { base: '#e6e1ee', clouds: [['#d1c8e2', 0.3], ['#f2eef8', 0.35], ['#cfd4e6', 0.24], ['#dccfe6', 0.2]], cloudN: 26, dir: -0.75, streaks: [['#f7f4fb', 0.5], ['#cbc1df', 0.35], ['#b9b0d2', 0.2]], veins: [{ col: '#fbf8ff', w: 7, a: 0.7, n: 3, len: 12 }, { col: '#a99cc9', w: 3.2, a: 0.42, n: 4, len: 14 }, { col: '#8f84b4', w: 2, a: 0.28, n: 3, len: 12 }] },
  // i0 the previous I (with pale-gold veins), kept for comparison
  i0: { base: '#e6e1ee', clouds: [['#d1c8e2', 0.3], ['#f2eef8', 0.35], ['#cfd4e6', 0.22]], cloudN: 24, dir: -0.75, streaks: [['#f7f4fb', 0.5], ['#cbc1df', 0.35]], veins: [{ col: '#fbf8ff', w: 7, a: 0.7, n: 3, len: 12 }, { col: '#d9b86a', w: 3, a: 0.75, n: 3, len: 14 }, { col: '#a99cc9', w: 2, a: 0.3, n: 3, len: 12 }] },
  // J warm ivory, tamago yellow and coral clouds, sparse brown veins
  j: { base: '#f8f0dc', clouds: [['#f8dc8c', 0.28], ['#f4b9a0', 0.24], ['#fff6e0', 0.35]], cloudN: 26, dir: 0.35, streaks: [['#f5e0a8', 0.35], ['#f7c8b0', 0.28], ['#fffaf0', 0.45]], veins: [{ col: '#8a5f3c', w: 2.4, a: 0.5, n: 3, len: 12 }] },
  // K night garden: pale blue-lavender, deeper indigo veins, gold star dust
  k: { base: '#dfe3f3', clouds: [['#c3c9e8', 0.3], ['#e9e3f6', 0.3], ['#b9c6e6', 0.22], ['#f3f0fb', 0.3]], cloudN: 28, dir: -0.55, streaks: [['#f0f2fb', 0.4], ['#b4bce0', 0.3]], veins: [{ col: '#6e76b8', w: 3.4, a: 0.5, n: 4, len: 14 }, { col: '#9da6d6', w: 2, a: 0.4, n: 3, len: 12 }], speckle: ['#e6c872', 130] },
};

/**
 * The floor, five painted treatments (one 512 px tile each, repeated every 6.4 units; ?floor=a..e). All matte storybook gouache, no mirror, no glow; one draw whichever is chosen.
 *  a cream stone slabs with irregular hand-painted joints in soft brown brush   b cream with brush strokes (the big rug is the medallion)   c two close creams in a soft diamond check with watercolour mottling
 *  d warm wood planks with brush grain   e pale lavender marble with painted veins and thin gold inlay lines
 */
/** the generated hall's floor: the painted soft cream / lavender marble tile (scripts/profileart job `hfloor`), a seamless 2x2-tile picture */
/** a painted picture from public/temple/hall as a texture (sRGB, mipmapped) */
export function paintedTex(url: string, wrap = false): THREE.Texture {
  const t = new THREE.TextureLoader().load(url);
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
export function paintedFloorTex(): THREE.Texture {
  const t = new THREE.TextureLoader().load('/temple/hall/floor.webp');
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
export function floorTex(v: FloorId = DEFAULT_FLOOR): THREE.Texture {
  if (v === 'p') return paintedFloorTex();
  const S = 512;
  const t = canvasTex(S, S, (g) => {
    const r = rng(11 + v.charCodeAt(0));
    if (MARBLES[v]) { paintMarble(g, S, 31 + v.charCodeAt(0), MARBLES[v]); return; }
    if (v === 'a') {
      g.fillStyle = '#f3e9d8'; g.fillRect(0, 0, S, S);
      const slabs = [[0, 0, 190, 150], [190, 0, 322, 150], [0, 150, 250, 190], [250, 150, 262, 190], [0, 340, 150, 172], [150, 340, 250, 172], [400, 340, 112, 172]];
      const tones = ['#f6eddd', '#efe3d0', '#f4e6d6', '#ede5d8', '#f1e9dc', '#f5ebe0', '#eee1ce'];
      slabs.forEach(([x, y, w, h], i) => { g.fillStyle = tones[i]; g.fillRect(x + 3, y + 3, w - 6, h - 6); });
      mottle(g, r, S, ['#e8d9c2', '#f9f2e6', '#e5dcec'], 26, 0.16);
      grain(g, r, S, 4000);
      g.save(); g.beginPath(); g.rect(0, 0, S, S); g.clip();
      for (const [x, y, w, h] of slabs) { brushLine(g, r, x, y, x + w, y, 5, BROWN, 0.55); brushLine(g, r, x, y, x, y + h, 5, BROWN, 0.55); }
      for (const x of [0, S]) brushLine(g, r, x, 0, x, S, 5, BROWN, 0.5);
      brushLine(g, r, 0, S, S, S, 5, BROWN, 0.5);
      g.restore();
      // a few paint dabs of lavender
      for (let i = 0; i < 6; i++) { g.globalAlpha = 0.14; g.fillStyle = '#cdbfe3'; g.beginPath(); g.ellipse(r() * S, r() * S, 40 + r() * 30, 12 + r() * 8, r() * 3, 0, 6.3); g.fill(); }
      g.globalAlpha = 1;
    } else if (v === 'b') {
      g.fillStyle = '#f5ecdc'; g.fillRect(0, 0, S, S);
      mottle(g, r, S, ['#efe1cb', '#faf3e6', '#ecdfd4'], 30, 0.18);
      for (let i = 0; i < 34; i++) { const x = r() * S, y = r() * S, a = r() * 3.1; g.save(); g.translate(x, y); g.rotate(a); brushLine(g, r, -40 - r() * 50, 0, 40 + r() * 50, 0, 6, r() < 0.5 ? '#e7d8c0' : '#fbf5ea', 0.35); g.restore(); }
      grain(g, r, S, 4500);
    } else if (v === 'c') {
      g.fillStyle = '#f2e7d4'; g.fillRect(0, 0, S, S);
      const D = S / 4;
      for (let j = -1; j < 5; j++) for (let i = -1; i < 5; i++) {
        const cx = i * D + (j % 2 ? D / 2 : 0), cy = j * (D / 2) + D / 2, odd = (i + j) % 2 === 0;
        g.fillStyle = odd ? '#f7eedd' : '#eadcc4';
        wrap(g, S, S, () => { g.beginPath(); g.moveTo(cx, cy - D / 2); g.lineTo(cx + D / 2, cy); g.lineTo(cx, cy + D / 2); g.lineTo(cx - D / 2, cy); g.closePath(); g.fill(); });
      }
      mottle(g, r, S, ['#e9d2c0', '#fbf4e8', '#d9e3d6', '#e3d9ea'], 44, 0.16);
      grain(g, r, S, 4000);
    } else if (v === 'd') {
      g.fillStyle = '#dcb98a'; g.fillRect(0, 0, S, S);
      const P = S / 4;
      for (let j = 0; j < 4; j++) {
        const off = (j % 2) * (S / 4);
        for (let k = -1; k < 3; k++) {
          const x = off + k * (S * 0.5), tone = ['#e1c093', '#d7b283', '#e6c89b', '#dcb98a'][(j + k + 8) % 4];
          g.fillStyle = tone; wrap(g, S, S, () => g.fillRect(x + 2, j * P + 2, S * 0.5 - 4, P - 4));
          for (let n = 0; n < 7; n++) wrap(g, S, S, () => brushLine(g, r, x + 8, j * P + 8 + n * (P - 16) / 6, x + S * 0.5 - 8, j * P + 8 + n * (P - 16) / 6 + (r() - 0.5) * 5, 2.2, r() < 0.5 ? '#b98f60' : '#f0d9b0', 0.3));
          wrap(g, S, S, () => { brushLine(g, r, x, j * P, x + S * 0.5, j * P, 4, '#7a5636', 0.55); brushLine(g, r, x, j * P, x, j * P + P, 4, '#7a5636', 0.55); });
        }
      }
      grain(g, r, S, 3500);
    } else {
      g.fillStyle = '#e6def2'; g.fillRect(0, 0, S, S);
      mottle(g, r, S, ['#d9cdee', '#f2edf9', '#e0d5ef', '#f6eef4'], 36, 0.22);
      for (let n = 0; n < 7; n++) { g.strokeStyle = n % 3 ? 'rgba(160,138,204,0.2)' : 'rgba(255,255,255,0.4)'; g.lineWidth = 1 + r() * 2; g.lineJoin = 'round'; let x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { const nx = x + 40 + r() * 50, ny = y + (r() - 0.5) * 60; g.quadraticCurveTo(x + 20, y + (r() - 0.5) * 50, nx, ny); x = nx; y = ny; } wrap(g, S, S, () => g.stroke()); }
      const C = S / 2;
      for (const k of [0, C]) { g.strokeStyle = PAL.gold; g.lineWidth = 4; g.globalAlpha = 0.9; g.beginPath(); g.moveTo(k, 0); g.lineTo(k, S); g.moveTo(0, k); g.lineTo(S, k); g.stroke(); g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1; g.stroke(); g.globalAlpha = 1; }
      grain(g, r, S, 4000);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** the round inlay in front of the dais (transparent outside the disc). b = the big painted rug: lavender and pale gold with petal marks; the others share the gold-ring compass */
export function medallionTex(v: FloorId = DEFAULT_FLOOR): THREE.CanvasTexture {
  const S = 512, c = S / 2;
  return canvasTex(S, S, (g) => {
    g.clearRect(0, 0, S, S);
    const r = rng(77);
    const disc = (R: number, col: string) => { g.fillStyle = col; g.beginPath(); g.arc(c, c, R, 0, 6.3); g.fill(); };
    if (v === 'b') {
      disc(c - 4, '#f7efe0'); disc(c - 20, '#d9cdee'); disc(c - 70, '#efe7f8'); disc(c - 120, '#cdbfe3'); disc(c - 175, '#f3ebf8');
      for (const [R, w, col] of [[c - 10, 5, PAL.gold], [c - 72, 3, PAL.goldD], [c - 122, 3, PAL.gold], [c - 176, 4, PAL.gold]] as const) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(c, c, R, 0, 6.3); g.stroke(); }
      // petal marks between the two outer rings (three round leaves on a short stem)
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * 6.283, R = c - 46, x = c + Math.cos(a) * R, y = c + Math.sin(a) * R;
        g.fillStyle = k % 2 ? '#cdbfe3' : '#e3d9f0';
        for (let l = 0; l < 3; l++) { const b = a + (l - 1) * 0.9; g.beginPath(); g.arc(x + Math.cos(b) * 9, y + Math.sin(b) * 9, 9, 0, 6.3); g.fill(); }
        g.strokeStyle = BROWN; g.globalAlpha = 0.5; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 14, a - 1.5, a + 1.5); g.stroke(); g.globalAlpha = 1;
      }
      g.fillStyle = PAL.gold; g.beginPath(); for (let k = 0; k < 16; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 8, rr = k % 2 ? 26 : k % 4 === 0 ? 108 : 70; g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr); } g.closePath(); g.fill();
      g.fillStyle = '#fff6df'; g.beginPath(); g.arc(c, c, 13, 0, 6.3); g.fill();
      g.strokeStyle = BROWN; g.globalAlpha = 0.55; g.lineWidth = 3; g.beginPath(); g.arc(c, c, c - 5, 0, 6.3); g.stroke(); g.globalAlpha = 1;
      void r;
      return;
    }
    const lav = v === 'i', G1 = lav ? '#fbf8ff' : PAL.gold, G2 = lav ? '#b3a6d2' : PAL.goldD;
    disc(c - 4, '#f6eee1'); disc(c - 26, '#e3d9f0'); disc(c - 90, '#f3ebf8'); disc(c - 150, '#d9cdea');
    for (const [R, w, col] of [[c - 8, 5, G1], [c - 30, 3, G2], [c - 94, 3, G1], [c - 154, 4, G1]] as const) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(c, c, R, 0, 6.3); g.stroke(); }
    g.strokeStyle = G2; g.lineWidth = 2;
    for (let k = 0; k < 48; k++) { const a = (k / 48) * 6.283; g.beginPath(); g.moveTo(c + Math.cos(a) * (c - 60), c + Math.sin(a) * (c - 60)); g.lineTo(c + Math.cos(a) * (c - 84), c + Math.sin(a) * (c - 84)); g.stroke(); }
    g.fillStyle = lav ? '#cfc3e6' : G1; g.beginPath();
    for (let k = 0; k < 16; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 8, rr = k % 2 ? 34 : (k % 4 === 0 ? 142 : 96); g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr); }
    g.closePath(); g.fill();
    g.fillStyle = '#fff6df'; g.beginPath(); g.arc(c, c, 16, 0, 6.3); g.fill();
    // a soft brown brush edge round the whole inlay
    g.strokeStyle = BROWN; g.globalAlpha = 0.5; g.lineWidth = 3; g.beginPath(); g.arc(c, c, c - 5, 0, 6.3); g.stroke(); g.globalAlpha = 1;
  });
}

/** a column shaft: warm cream to lavender gradient with painted vertical brush streaks, a few wandering ivy vines with white blossoms low down, worn gold band stripes (u = round the shaft, v = up) */
export function columnTex(): THREE.CanvasTexture {
  const W = 512, H = 1024;
  const t = canvasTex(W, H, (g) => {
    const r = rng(41);
    const gr = g.createLinearGradient(0, H, 0, 0);
    gr.addColorStop(0, '#e6d9ea'); gr.addColorStop(0.35, '#f2e8de'); gr.addColorStop(0.75, '#f6efe4'); gr.addColorStop(1, '#ece2f2');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // vertical brush streaks (wrap in u)
    for (let i = 0; i < 90; i++) {
      const x = r() * W, w = 4 + r() * 16, y0 = r() * H * 0.4, y1 = H * (0.5 + r() * 0.5);
      g.globalAlpha = 0.06 + r() * 0.1; g.fillStyle = r() < 0.5 ? '#c9b8e0' : r() < 0.5 ? '#fffaf0' : '#e2cdb8';
      for (const ox of [-W, 0, W]) g.fillRect(x + ox, y0, w, y1 - y0);
    }
    g.globalAlpha = 1;
    // a lighter lit side and a softer shaded side (the sun is up-left): one soft band
    const lg = g.createLinearGradient(0, 0, W, 0); lg.addColorStop(0, 'rgba(255,255,255,0.16)'); lg.addColorStop(0.5, 'rgba(255,255,255,0)'); lg.addColorStop(1, 'rgba(120,100,150,0.12)'); g.fillStyle = lg; g.fillRect(0, 0, W, H);
    // worn gold bands (shaft v: y 0.9 and 7.0 of a 0.63..8.13 shaft)
    for (const f of [0.036, 0.85]) {
      const y = H * (1 - f) - 14;
      g.fillStyle = PAL.gold; g.fillRect(0, y, W, 28);
      for (let n = 0; n < 160; n++) { g.fillStyle = r() < 0.5 ? 'rgba(201,164,90,0.7)' : 'rgba(255,240,200,0.6)'; g.fillRect(r() * W, y + r() * 28, 3 + r() * 14, 1.5); }
      brushLine(g, r, 0, y, W, y, 3, BROWN, 0.45); brushLine(g, r, 0, y + 28, W, y + 28, 3, BROWN, 0.45);
    }
    grain(g, r, W, 3000);
  });
  t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

/** a wall bay: cream stucco, a lavender wainscot, one tall arched window onto pale sky with soft clouds and treetops, gold trim. Tiled along the wall (one tile per column bay) */
export function wallTex(): THREE.CanvasTexture {
  const W = 400, H = 1024;
  const t = canvasTex(W, H, (g) => {
    const r = rng(5);
    g.fillStyle = '#f5ecdf'; g.fillRect(0, 0, W, H);
    for (let n = 0; n < 40; n++) { g.globalAlpha = 0.1; g.fillStyle = r() < 0.5 ? '#eadcc9' : '#fbf5ea'; g.beginPath(); g.ellipse(r() * W, r() * H, 30 + r() * 80, 20 + r() * 60, r() * 3, 0, 6.3); g.fill(); }
    g.globalAlpha = 1;
    // wainscot
    g.fillStyle = '#d7cbe9'; g.fillRect(0, H - 250, W, 250);
    g.fillStyle = PAL.gold; g.fillRect(0, H - 254, W, 8);
    g.strokeStyle = 'rgba(150,130,190,0.5)'; g.lineWidth = 3; g.strokeRect(50, H - 215, W - 100, 170);
    // the window: arch top
    const x0 = 70, x1 = W - 70, y0 = 190, y1 = H - 330, cx = W / 2, rad = (x1 - x0) / 2;
    const path = () => { g.beginPath(); g.moveTo(x0, y1); g.lineTo(x0, y0 + rad); g.arc(cx, y0 + rad, rad, Math.PI, 0); g.lineTo(x1, y1); g.closePath(); };
    g.save(); path(); g.clip();
    const sg = g.createLinearGradient(0, y0, 0, y1); sg.addColorStop(0, '#a9d0f0'); sg.addColorStop(0.55, '#d3e8f7'); sg.addColorStop(1, '#f6efe3');
    g.fillStyle = sg; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (let n = 0; n < 5; n++) { g.fillStyle = 'rgba(255,255,255,0.8)'; const cx2 = x0 + r() * (x1 - x0), cy2 = y0 + 40 + r() * 280; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(cx2 + k * 16 - 24, cy2 + (k % 2) * 6, 22 + r() * 10, 0, 6.3); g.fill(); } }
    // distant treetops + towers
    for (let n = 0; n < 7; n++) { g.fillStyle = n % 2 ? '#e1d9f0' : '#ece6f6'; g.beginPath(); g.arc(x0 + n * 34 + r() * 10, y1 - 10, 38 + r() * 24, 0, 6.3); g.fill(); }
    g.restore();
    // glazing bars + trim
    g.strokeStyle = PAL.gold; g.lineWidth = 6; path(); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.moveTo(cx, y0); g.lineTo(cx, y1); g.moveTo(x0, y0 + rad + 120); g.lineTo(x1, y0 + rad + 120); g.stroke();
    // a gold dado line near the top and a soft cornice band
    g.fillStyle = PAL.gold; g.fillRect(0, 60, W, 6); g.fillStyle = '#eadfce'; g.fillRect(0, 0, W, 54);
  });
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4;
  return t;
}

/** the far wall: a great glazed arch onto pale sky, soft clouds, far treetops and a few pastel towers, gold mullions (the halo ring emblem is 3D, in front of it) */
export function backWallTex(): THREE.CanvasTexture {
  const W = 1024, H = 1024;
  return canvasTex(W, H, (g) => {
    const r = rng(9);
    g.fillStyle = '#f5ecdf'; g.fillRect(0, 0, W, H);
    const cx = W / 2, rad = 400, y0 = 90, y1 = H - 40;
    const path = () => { g.beginPath(); g.moveTo(cx - rad, y1); g.lineTo(cx - rad, y0 + rad); g.arc(cx, y0 + rad, rad, Math.PI, 0); g.lineTo(cx + rad, y1); g.closePath(); };
    g.save(); path(); g.clip();
    const sg = g.createLinearGradient(0, y0, 0, y1); sg.addColorStop(0, '#a6cdee'); sg.addColorStop(0.5, '#d4e8f7'); sg.addColorStop(1, '#f8efe2');
    g.fillStyle = sg; g.fillRect(0, 0, W, H);
    for (let n = 0; n < 9; n++) { g.fillStyle = 'rgba(255,255,255,0.78)'; const px = cx - rad + r() * rad * 2, py = y0 + 60 + r() * 520; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(px + k * 22 - 44, py + (k % 2) * 8, 26 + r() * 14, 0, 6.3); g.fill(); } }
    for (let n = 0; n < 24; n++) { g.fillStyle = n % 3 ? '#e1d9f0' : n % 2 ? '#ece6f6' : '#f3e4ea'; g.beginPath(); g.arc(cx - rad + n * 34 + r() * 14, y1 - 190 + r() * 60 - (n % 4) * 16, 48 + r() * 36, 0, 6.3); g.fill(); }
    g.fillStyle = '#efe7f4'; g.fillRect(0, y1 - 120, W, 140);
    g.restore();
    g.strokeStyle = PAL.gold; g.lineWidth = 9; path(); g.stroke();
    g.lineWidth = 4; for (const k of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(cx + rad * k, y0 + rad - Math.sqrt(Math.max(0, rad * rad - (rad * k) ** 2))); g.lineTo(cx + rad * k, y1); g.stroke(); }
    g.beginPath(); g.moveTo(cx - rad, y0 + rad + 220); g.lineTo(cx + rad, y0 + rad + 220); g.stroke();
  });
}

/** a soft daytime sky (gradient + a few cloud puffs) for the sky dome behind the glass */
export function daySkyTex(): THREE.CanvasTexture {
  const W = 512, H = 256;
  return canvasTex(W, H, (g) => {
    const r = rng(3);
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#9cc7ec'); gr.addColorStop(0.45, '#cfe5f6'); gr.addColorStop(0.75, '#f3ecf4'); gr.addColorStop(1, '#f8ead9');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let n = 0; n < 16; n++) { g.fillStyle = 'rgba(255,255,255,0.7)'; const x = r() * W, y = 40 + r() * 120; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(x + k * 20, y + (k % 2) * 5, 30 + r() * 20, 12 + r() * 8, 0, 0, 6.3); g.fill(); } }
  });
}

/** a lavender banner with a gold star and a crescent, a cream fringe */
export function bannerTex(): THREE.CanvasTexture {
  const W = 128, H = 384;
  return canvasTex(W, H, (g) => {
    // a swallowtail end (two points and a notch) instead of a fringe, with a small pale-gold star charm in the notch
    g.fillStyle = '#c2b3e0'; g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, H - 52); g.lineTo(W * 0.78, H - 14); g.lineTo(W / 2, H - 58); g.lineTo(W * 0.22, H - 14); g.lineTo(0, H - 52); g.closePath(); g.fill();
    g.strokeStyle = PAL.gold; g.lineWidth = 5; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(10, 0, 22, H - 70);
    g.fillStyle = PAL.gold;
    const star = (x: number, y: number, R: number) => { g.beginPath(); for (let k = 0; k < 8; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 4, rr = k % 2 ? R * 0.34 : R; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); };
    star(W / 2, 100, 36); star(W / 2, 180, 15);
    g.beginPath(); g.arc(W / 2, 262, 26, 0.6, Math.PI * 2 - 0.6); g.arc(W / 2 + 12, 262, 20, Math.PI * 2 - 1, 1, true); g.closePath(); g.fill();
    star(W / 2, H - 34, 12); // the charm
  });
}

/** the monban's one eye emblem: a pale-gold circle, an eye, a pearl (transparent around it) */
export function eyeTex(): THREE.CanvasTexture {
  const S = 256, c = S / 2;
  return canvasTex(S, S, (g) => {
    g.clearRect(0, 0, S, S);
    g.strokeStyle = PAL.gold; g.fillStyle = 'rgba(0,0,0,0)';
    g.lineWidth = 10; g.beginPath(); g.ellipse(c, c, 100, 56, 0, 0, 6.3); g.stroke();
    g.lineWidth = 6; g.beginPath(); g.moveTo(c - 100, c); g.quadraticCurveTo(c, c - 80, c + 100, c); g.quadraticCurveTo(c, c + 80, c - 100, c); g.stroke();
    g.fillStyle = PAL.gold; g.beginPath(); g.arc(c, c, 30, 0, 6.3); g.fill();
    g.fillStyle = '#fff4d4'; g.beginPath(); g.arc(c - 6, c - 7, 12, 0, 6.3); g.fill();
    g.strokeStyle = PAL.gold; g.lineWidth = 7; g.beginPath(); g.moveTo(c, c - 84); g.lineTo(c, c - 122); g.moveTo(c - 52, c - 70); g.lineTo(c - 72, c - 100); g.moveTo(c + 52, c - 70); g.lineTo(c + 72, c - 100); g.stroke();
  });
}

/** the tabard on the monban's cloak: cream with a lavender stripe and three gold stars */
export function tabardTex(): THREE.CanvasTexture {
  const W = 128, H = 256;
  return canvasTex(W, H, (g) => {
    g.fillStyle = '#f7efe0'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#bfaee0'; g.fillRect(W / 2 - 18, 0, 36, H);
    g.fillStyle = PAL.gold;
    for (const y of [60, 130, 200]) { g.beginPath(); for (let k = 0; k < 8; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 4, rr = k % 2 ? 4 : 13; g.lineTo(W / 2 + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); }
    g.strokeStyle = PAL.goldD; g.lineWidth = 3; g.strokeRect(2, 2, W - 4, H - 4);
  });
}

/** a small round pink-white lantern glow-free paper texture (vertical ribs) */
export function lanternTex(): THREE.CanvasTexture {
  return canvasTex(64, 64, (g) => {
    g.fillStyle = '#f6c6d1'; g.fillRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(230,150,170,0.7)'; g.lineWidth = 2; for (let x = 4; x < 64; x += 8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 64); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, 18, 64, 10);
  });
}

/** the large-scale colour wash of the marble floors, baked into the floor's VERTEX colours (no texture, no draw): two soft tints that drift across the hall so the tile's repetition is not read; (x, z) in world units -> 0..1 mix */
export const FLOOR_WASH: Partial<Record<FloorId, [string, string]>> = { f: ['#f3dfe8', '#e6def5'], g: ['#e2f1e8', '#e1edf7'], h: ['#f7dde0', '#f6e6d4'], i: ['#ebe5f4', '#e4e6f3'], i0: ['#ebe5f4', '#f6f1e2'], j: ['#fbefc6', '#f8d9c8'], k: ['#d7ddf2', '#e6dff4'] };
export const washAt = (x: number, z: number) => 0.5 + 0.5 * (Math.sin(x * 0.55 + 1.3) * Math.sin(z * 0.23 + 0.7) * 0.7 + Math.sin(x * 0.21 - z * 0.37 + 2.1) * 0.5 + Math.sin(z * 0.61 + x * 0.17) * 0.2);


// ---------------------------------------------------------------- the gate front (meadow) textures
/** one loaded-brush stroke: a ribbon of bristle lines along a gentle bow, tapering at both ends, every bristle with its own tone and weight (dry at the ends), so it reads as a brush dragged over paper; seamless (drawn again wrapped) */
function brushStroke(g: CanvasRenderingContext2D, r: () => number, S: number, x: number, y: number, ang: number, len: number, w: number, cols: readonly string[], alpha: number, bow = 0) {
  const nb = Math.max(2, Math.round(w / 2.4)), dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx, steps = Math.max(3, Math.round(len / 14));
  const lines: { pts: [number, number][]; col: string; a: number; lw: number }[] = [];
  for (let b = 0; b < nb; b++) {
    const u = nb === 1 ? 0 : (b / (nb - 1)) * 2 - 1, edge = Math.sqrt(Math.max(0.02, 1 - u * u * 0.9)), t0 = r() * 0.1 + (1 - edge) * 0.25, t1 = 1 - r() * 0.16 - (1 - edge) * 0.25, pts: [number, number][] = [];
    for (let i = 0; i <= steps; i++) { const t = t0 + (t1 - t0) * (i / steps), side = u * (w / 2) * Math.min(1, 0.55 + Math.sin(Math.PI * t) * 0.6) + (r() - 0.5) * 0.7, bw = bow * len * 4 * t * (1 - t) * 0.25; pts.push([x + dx * len * t + nx * (side + bw), y + dy * len * t + ny * (side + bw)]); }
    lines.push({ pts, col: cols[Math.floor(r() * cols.length)], a: alpha * (0.55 + r() * 0.45), lw: Math.max(1.4, (w / nb) * (1.5 + r() * 0.8)) });
  }
  const ext = len + w;
  for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
    if (x + ox < -ext || x + ox > S + ext || y + oy < -ext || y + oy > S + ext) continue;
    for (const l of lines) { g.strokeStyle = l.col; g.globalAlpha = l.a; g.lineWidth = l.lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); l.pts.forEach(([px, py], i) => (i ? g.lineTo(px + ox, py + oy) : g.moveTo(px + ox, py + oy))); g.stroke(); }
  }
  g.globalAlpha = 1;
}
/** a soft watercolour bloom: a pale pool with a slightly darker, broken rim where the pigment gathered */
function wcBloom(g: CanvasRenderingContext2D, r: () => number, S: number, x: number, y: number, rad: number, col: string, a: number, rim: string) {
  const sx = 0.6 + r() * 0.9, rot = r() * 3;
  for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
    if (x + ox < -rad * 2 || x + ox > S + rad * 2 || y + oy < -rad * 2 || y + oy > S + rad * 2) continue;
    g.save(); g.translate(x + ox, y + oy); g.rotate(rot); g.scale(sx, 1);
    const gr = g.createRadialGradient(0, 0, rad * 0.1, 0, 0, rad); gr.addColorStop(0, col); gr.addColorStop(0.8, col); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.globalAlpha = a; g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rad, 0, 6.3); g.fill();
    g.globalAlpha = a * 0.55; g.strokeStyle = rim; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, rad * 0.86, r() * 3, r() * 3 + 3.4); g.stroke();
    g.restore();
  }
  g.globalAlpha = 1;
}
/** painted flower dabs: a few touches of pigment (never neat circles) with a butter dot; white / pink / lavender / butter */
function flowerDabs(g: CanvasRenderingContext2D, r: () => number, S: number, n: number, sz: number, cluster = 0) {
  const petal = ['#ffffff', '#ffffff', '#fffaf2', '#fbd0de', '#f6bfd2', '#e2d6f6', '#cdbff0', '#fff0a8', '#ffe27d'];
  let cx = r() * S, cy = r() * S;
  for (let i = 0; i < n; i++) {
    if (!cluster || i % cluster === 0) { cx = r() * S; cy = r() * S; }
    const x = cluster ? cx + (r() - 0.5) * 70 : r() * S, y = cluster ? cy + (r() - 0.5) * 46 : r() * S, rad = sz * (0.7 + r() * 0.8), col = petal[Math.floor(r() * petal.length)], k = 3 + Math.floor(r() * 3), a0 = r() * 6.3;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      if (x + ox < -12 || x + ox > S + 12 || y + oy < -12 || y + oy > S + 12) continue;
      g.fillStyle = col;
      for (let j = 0; j < k; j++) { const a = a0 + (j / k) * 6.283; g.globalAlpha = 0.78 + (j % 2) * 0.18; g.beginPath(); g.ellipse(x + ox + Math.cos(a) * rad * 0.8, y + oy + Math.sin(a) * rad * 0.8, rad * 0.78, rad * 0.5, a, 0, 6.3); g.fill(); }
      g.globalAlpha = 0.95; g.fillStyle = r() < 0.6 ? '#f1c85e' : '#e9a14f'; g.beginPath(); g.arc(x + ox, y + oy, rad * 0.32, 0, 6.3); g.fill();
    }
  }
  g.globalAlpha = 1;
}
/** a few lupine spikes (lavender touches up a short stem) */
function lupines(g: CanvasRenderingContext2D, r: () => number, S: number, n: number) {
  for (let i = 0; i < n; i++) {
    const x = r() * S, y = r() * S, h = 22 + r() * 24, col = ['#a99bd6', '#b9a8e0', '#9a8ccb'][i % 3];
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      if (x + ox < -20 || x + ox > S + 20 || y + oy < -50 || y + oy > S + 20) continue;
      g.strokeStyle = '#7fb263'; g.globalAlpha = 0.8; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x + ox, y + oy + 6); g.lineTo(x + ox, y + oy - h * 0.4); g.stroke();
      g.fillStyle = col; for (let k = 0; k < 6; k++) { g.globalAlpha = 0.9; g.beginPath(); g.ellipse(x + ox + (k % 2 ? 1.8 : -1.8), y + oy - h * 0.3 - k * (h * 0.12), 3.2 - k * 0.25, 2.3, 0, 0, 6.3); g.fill(); }
    }
  }
  g.globalAlpha = 1;
}
const YG = ['#e2f0a0', '#d2e888', '#eef5b4', '#c3e07a', '#dbec92'] as const; // yellow-greens, the lit grass
const MG = ['#9ccb6a', '#86bb62', '#a8d278', '#7cb25c'] as const; // mid greens
const DG = ['#5f9a52', '#6aa75a', '#548f4d'] as const; // the deep greens, kept few
const WY = ['#eef0a8', '#f2eeb4', '#e8ea9c'] as const; // warm butter highlights
/** the ground painting variants (?meadow=a..e); tile = how many world units one 1024 px tile covers */
export const MEADOW_TILE: Record<MeadowId, number> = { a: 12, b: 10, c: 14, d: 12, e: 9 };
export const MEADOW_NAMES: Record<MeadowId, string> = { a: 'broad flat strokes', b: 'short dabs', c: 'long sweeping strokes', d: 'mottled wash with dabs', e: 'upward grass flicks' };
/**
 * The meadow, painted as if with a brush (owner: "like painted with a brush, so it feels like a meadow"). Five variants, each a seamless 1024 px tile of layered yellow-green gouache strokes with the flowers dabbed on;
 * every stroke is a bundle of bristle lines (see brushStroke), so ends are dry and the paper shows. Procedural canvas, drawn once.
 *  a  broad flat strokes   - wide flat brush, mostly across the view, in three layers (pale wash, mid, deep touches)
 *  b  short dabs           - stubby pounced dabs in layered greens, flowers in drifts
 *  c  long sweeping        - long bowed diagonal sweeps, like wind over the field
 *  d  mottled wash         - wet-in-wet pools with gathered rims, then small dabs on top
 *  e  upward flicks        - short upward blade flicks in rows over a broad wash (the most "grass")
 */
export function meadowTex(id: MeadowId = 'a'): THREE.CanvasTexture {
  const S = 1024;
  const t = canvasTex(S, S, (g) => {
    const r = rng(61 + id.charCodeAt(0));
    const pick = <T2,>(a: readonly T2[]) => a[Math.floor(r() * a.length)];
    g.fillStyle = '#c3db86'; g.fillRect(0, 0, S, S);
    if (id === 'a') {
      for (let i = 0; i < 70; i++) brushStroke(g, r, S, r() * S, r() * S, (r() - 0.5) * 0.3, 260 + r() * 260, 54 + r() * 40, YG, 0.62, (r() - 0.5) * 0.2);
      for (let i = 0; i < 120; i++) brushStroke(g, r, S, r() * S, r() * S, (r() - 0.5) * 0.45, 130 + r() * 170, 24 + r() * 22, MG, 0.5 + r() * 0.2, (r() - 0.5) * 0.3);
      for (let i = 0; i < 150; i++) brushStroke(g, r, S, r() * S, r() * S, (r() - 0.5) * 0.6, 70 + r() * 110, 12 + r() * 12, r() < 0.5 ? YG : WY, 0.55, (r() - 0.5) * 0.3);
      for (let i = 0; i < 110; i++) brushStroke(g, r, S, r() * S, r() * S, (r() - 0.5) * 0.7, 40 + r() * 70, 7 + r() * 8, DG, 0.7);
      flowerDabs(g, r, S, 330, 4.6, 5); lupines(g, r, S, 26);
    } else if (id === 'b') {
      for (let i = 0; i < 60; i++) wcBloom(g, r, S, r() * S, r() * S, 70 + r() * 80, pick(YG), 0.35, '#b7d37a');
      for (const [cols, n, a] of [[DG, 520, 0.7], [MG, 900, 0.7], [YG, 1100, 0.62], [WY, 520, 0.7]] as const) for (let i = 0; i < n; i++) brushStroke(g, r, S, r() * S, r() * S, -Math.PI / 2 + (r() - 0.5) * 2.2, 12 + r() * 26, 9 + r() * 12, cols, a);
      flowerDabs(g, r, S, 420, 4.2, 7);
    } else if (id === 'c') {
      for (let i = 0; i < 80; i++) brushStroke(g, r, S, r() * S, r() * S, -0.42 + (r() - 0.5) * 0.3, 420 + r() * 320, 20 + r() * 34, YG, 0.55, 0.18 * (r() - 0.3));
      for (let i = 0; i < 130; i++) brushStroke(g, r, S, r() * S, r() * S, -0.42 + (r() - 0.5) * 0.35, 300 + r() * 300, 9 + r() * 16, MG, 0.55, 0.2 * (r() - 0.3));
      for (let i = 0; i < 110; i++) brushStroke(g, r, S, r() * S, r() * S, -0.42 + (r() - 0.5) * 0.4, 200 + r() * 260, 5 + r() * 9, r() < 0.5 ? WY : DG, 0.65, 0.22 * (r() - 0.3));
      flowerDabs(g, r, S, 300, 4.4, 4); lupines(g, r, S, 18);
    } else if (id === 'd') {
      for (let i = 0; i < 90; i++) wcBloom(g, r, S, r() * S, r() * S, 60 + r() * 110, pick(['#d5e78d', '#a8d17b', '#e5efa6', '#98c870', '#dfe9a0'] as const), 0.55, '#7fb35e');
      for (let i = 0; i < 40; i++) wcBloom(g, r, S, r() * S, r() * S, 26 + r() * 40, pick(['#f3d9e4', '#e3dcf3'] as const), 0.28, '#d8c8e6'); // a little pink / lavender wash gathered in the pools
      for (const [cols, n] of [[MG, 520], [DG, 380], [YG, 640]] as const) for (let i = 0; i < n; i++) brushStroke(g, r, S, r() * S, r() * S, -Math.PI / 2 + (r() - 0.5) * 1.5, 14 + r() * 30, 6 + r() * 9, cols, 0.7);
      flowerDabs(g, r, S, 360, 4.4, 6); lupines(g, r, S, 22);
    } else {
      for (let i = 0; i < 50; i++) brushStroke(g, r, S, r() * S, r() * S, (r() - 0.5) * 0.3, 220 + r() * 200, 40 + r() * 40, YG, 0.42);
      for (const [cols, n, a] of [[DG, 800, 0.7], [MG, 1400, 0.7], [YG, 1500, 0.7], [WY, 700, 0.8]] as const) for (let i = 0; i < n; i++) brushStroke(g, r, S, r() * S, r() * S, -Math.PI / 2 + (r() - 0.5) * 0.8, 20 + r() * 34, 3 + r() * 4.5, cols, a, (r() - 0.5) * 0.5);
      flowerDabs(g, r, S, 300, 3.8, 3); lupines(g, r, S, 24);
    }
    grain(g, r, S, 7000);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
/**
 * A tileable stone-detail layer (grey, mean 0.5) that the generated buildings multiply over their own (soft, 1024 px for a whole building) texture, projected in WORLD space so it is as sharp as
 * the camera is near: ashlar courses 0.5 high with staggered joints, a tone per block, a fine speckle and a few dry-brush streaks. One tile = 4 x 4 world units (512 px, 128 px per unit).
 */
export function wallDetailTex(): THREE.CanvasTexture {
  const S = 512;
  const t = canvasTex(S, S, (g) => {
    const r = rng(83);
    g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
    const rows = 8, rh = S / rows;
    for (let k = 0; k < rows; k++) {
      const n = k % 3 === 1 ? 3 : 4, bw = S / n, off = (k % 2) * bw * 0.5 + (k % 3) * 11;
      for (let b = 0; b < n; b++) {
        const x = off + b * bw, tone = 128 + (r() - 0.5) * 26;
        wrap(g, S, S, () => { g.fillStyle = `rgb(${tone},${tone},${tone})`; g.fillRect(x + 1.5, k * rh + 1.5, bw - 3, rh - 3); });
      }
    }
    for (let k = 0; k < rows; k++) { // joints: a soft dark line along each course, a short one between blocks
      const n = k % 3 === 1 ? 3 : 4, bw = S / n, off = (k % 2) * bw * 0.5 + (k % 3) * 11;
      g.fillStyle = 'rgba(70,70,70,0.55)'; g.fillRect(0, k * rh - 1, S, 3);
      for (let b = 0; b < n; b++) { const x = off + b * bw; wrap(g, S, S, () => g.fillRect(x - 1.5, k * rh, 3, rh)); }
    }
    for (let i = 0; i < 38; i++) { const x = r() * S, y = r() * S, len = 40 + r() * 120; g.strokeStyle = r() < 0.5 ? 'rgba(60,60,60,0.10)' : 'rgba(255,255,255,0.10)'; g.lineWidth = 3 + r() * 5; wrap(g, S, S, () => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 10, y + len); g.stroke(); }); }
    for (let i = 0; i < 9000; i++) { const v = r() < 0.5 ? 'rgba(40,40,40,0.16)' : 'rgba(255,255,255,0.20)'; g.fillStyle = v; g.fillRect(r() * S, r() * S, 1 + r() * 1.6, 1 + r() * 1.6); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
/**
 * The far backdrop of the gate front (a painted card behind the temple, 4:1): pale lavender-blue mountains in two ranges, a hazy blue-green hill, a tree line of dark cypresses and round blossom trees with
 * cream towers (lavender cone roofs, one glass dome) among them, melting into the meadow's haze at the bottom. Transparent above the mountains. Owner (portrait view): side buildings, bushes and the
 * mountain silhouette were missing round the temple.
 */
export function backdropTex(): THREE.CanvasTexture {
  const W = 1024, H = 256;
  return canvasTex(W, H, (g) => {
    const r = rng(97); g.clearRect(0, 0, W, H);
    const ridge = (base: number, amp: number, fr: number, ph: number, col: string, top: string) => {
      const gr = g.createLinearGradient(0, base - amp * 2, 0, H); gr.addColorStop(0, top); gr.addColorStop(1, col);
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W; x += 2) g.lineTo(x, base - amp * (0.55 + 0.45 * Math.sin(x * fr + ph) * Math.sin(x * fr * 0.37 + ph * 2) + 0.25 * Math.sin(x * fr * 2.3 + ph)));
      g.lineTo(W, H); g.closePath(); g.globalAlpha = 0.82; g.fill(); g.globalAlpha = 1;
    };
    ridge(128, 44, 0.011, 0.6, '#bfc3e4', '#e3e6f6');
    ridge(146, 30, 0.019, 2.1, '#b0c6dc', '#d3e0ee');
    ridge(162, 17, 0.03, 4.0, '#bcd4c4', '#d6e6d0');
    // tree line: cypress spikes and round crowns, back row paler, front row greener
    const tree = (x: number, base: number, h: number, kind: number, tone: number) => {
      const d = [['#8fb391', '#7da582'], ['#6f9a72', '#5d8a64']][tone];
      if (kind === 0) { g.fillStyle = d[0]; g.beginPath(); g.moveTo(x, base - h); g.quadraticCurveTo(x + h * 0.22, base - h * 0.45, x + h * 0.1, base); g.lineTo(x - h * 0.1, base); g.quadraticCurveTo(x - h * 0.22, base - h * 0.45, x, base - h); g.fill(); }
      else { g.fillStyle = kind === 1 ? d[1] : ['#f2cddb', '#f7dfe7', '#ead9f2'][Math.floor(r() * 3)]; g.beginPath(); g.ellipse(x, base - h * 0.55, h * 0.42, h * 0.5, 0, 0, 6.3); g.fill(); g.fillStyle = '#c9b49a'; g.fillRect(x - 1.5, base - h * 0.15, 3, h * 0.15); }
    };
    for (let x = -10; x < W + 10; x += 9 + r() * 12) tree(x, 168, 26 + r() * 20, r() < 0.45 ? 0 : r() < 0.6 ? 1 : 2, 0);
    // the towers: cream shaft, lavender cone, gold tip; and the glass dome building among them
    const towerAt = (x: number, h: number, w: number) => {
      g.fillStyle = '#efe5d2'; g.fillRect(x - w / 2, 180 - h, w, h);
      g.fillStyle = '#d8ccea'; g.beginPath(); g.moveTo(x - w * 0.72, 180 - h); g.lineTo(x, 180 - h - w * 2.3); g.lineTo(x + w * 0.72, 180 - h); g.closePath(); g.fill();
      g.fillStyle = '#d9c68f'; g.fillRect(x - 1, 180 - h - w * 2.3 - 5, 2, 7);
      g.fillStyle = '#a9bcdc'; g.fillRect(x - 1.5, 180 - h * 0.65, 3, 9);
    };
    for (const [x, h, w] of [[96, 62, 13], [150, 40, 10], [330, 74, 14], [392, 46, 10], [640, 50, 11], [700, 78, 14], [870, 58, 12], [930, 38, 10]] as const) towerAt(x, h, w);
    g.fillStyle = '#efe5d2'; g.fillRect(500, 150, 70, 30); g.fillStyle = '#c5d4ee'; g.beginPath(); g.ellipse(535, 150, 34, 30, 0, Math.PI, 0); g.fill(); g.strokeStyle = '#d9c68f'; g.lineWidth = 1.5; g.stroke();
    for (let x = -10; x < W + 10; x += 7 + r() * 9) tree(x, 192 + r() * 6, 20 + r() * 22, r() < 0.4 ? 0 : r() < 0.55 ? 1 : 2, 1);
    // melt into the meadow haze at the bottom, solid below
    const hz = g.createLinearGradient(0, 168, 0, H); hz.addColorStop(0, 'rgba(230,237,220,0)'); hz.addColorStop(0.55, 'rgba(230,237,220,0.9)'); hz.addColorStop(1, 'rgba(230,237,220,1)');
    g.fillStyle = hz; g.fillRect(0, 168, W, H - 168);
    // soften everything a little: it is far away
    g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.18; g.fillStyle = '#eaf0fa'; g.fillRect(0, 0, W, 190); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  });
}
/** the pale stone path: irregular cream slabs with a soft brown brush edge, tinted pink/lavender here and there, grass tufts between (one tile = 3 x 3 units) */
export function pathTex(): THREE.CanvasTexture {
  const W = 256, H = 256;
  const t = canvasTex(W, H, (g) => {
    const r = rng(67);
    g.fillStyle = '#e9dcc4'; g.fillRect(0, 0, W, H);
    const slabs = [[0, 0, 130, 90], [130, 0, 126, 100], [0, 90, 96, 80], [96, 100, 160, 70], [0, 170, 150, 86], [150, 170, 106, 86]];
    const tones = ['#f8f1e2', '#f5ead9', '#f8ede8', '#f3ecf1', '#f8f1e2', '#f4eadb'];
    slabs.forEach(([x, y, w, h], i) => { g.fillStyle = tones[i]; g.beginPath(); g.roundRect(x + 4, y + 4, w - 8, h - 8, 14); g.fill(); g.strokeStyle = '#8a5f3c'; g.globalAlpha = 0.4; g.lineWidth = 2.4; g.stroke(); g.globalAlpha = 1; });
    mottle(g, r, W, ['#f6dde0', '#e4daf0', '#fffaf0'], 14, 0.2);
    grain(g, r, W, 1200);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
/** a painted daytime sky for the meadow: blue to pale gradient, soft clouds, layered lavender-blue mountains at the horizon (equirect; the horizon is the middle row) */
export function meadowSkyTex(): THREE.CanvasTexture {
  const W = 1024, H = 512;
  return canvasTex(W, H, (g) => {
    const r = rng(71);
    const gr = g.createLinearGradient(0, 0, 0, H / 2);
    gr.addColorStop(0, '#79b2e8'); gr.addColorStop(0.55, '#aed3f2'); gr.addColorStop(1, '#eaf2f8');
    g.fillStyle = gr; g.fillRect(0, 0, W, H / 2);
    g.fillStyle = '#e4efe0'; g.fillRect(0, H / 2, W, H / 2);
    for (let n = 0; n < 15; n++) { const x = r() * W, y = 60 + r() * 130, s = 0.6 + r() * 1.0; g.fillStyle = 'rgba(255,255,255,0.78)'; for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(x + k * 26 * s, y + (k % 2) * 8, 34 * s, 16 * s, 0, 0, 6.3); g.fill(); } g.fillStyle = 'rgba(206,215,240,0.45)'; g.beginPath(); g.ellipse(x + 60 * s, y + 14 * s, 90 * s, 8 * s, 0, 0, 6.3); g.fill(); }
    for (const [col, amp, base, seed] of [['#c9cfe8', 46, 0.5, 3], ['#b9bfe0', 34, 0.505, 8], ['#cfc4e6', 22, 0.512, 5]] as const) {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, H / 2 + 6);
      for (let x = 0; x <= W; x += 2) g.lineTo(x, H * base - amp * (0.5 + 0.5 * Math.sin(x * 0.011 + seed) * Math.sin(x * 0.0043 + seed * 2)) - amp * 0.3 * Math.sin(x * 0.03 + seed));
      g.lineTo(W, H / 2 + 6); g.closePath(); g.fill();
    }
    g.fillStyle = 'rgba(240,232,247,0.6)'; g.fillRect(0, H / 2 - 18, W, 26);
  });
}
/** a tuft of grass blades (transparent around it), for the instanced grass cards */
export function grassTex(): THREE.CanvasTexture {
  const S = 128;
  return canvasTex(S, S, (g) => {
    const r = rng(73); g.clearRect(0, 0, S, S);
    for (let i = 0; i < 16; i++) { const x = 24 + r() * 80, h = 40 + r() * 70, lean = (r() - 0.5) * 36; g.fillStyle = ['#9fcd86', '#b8dc98', '#86bd79', '#cfe8a8'][i % 4]; g.beginPath(); g.moveTo(x - 4, S); g.quadraticCurveTo(x + lean * 0.3, S - h * 0.6, x + lean, S - h); g.quadraticCurveTo(x + lean * 0.4 + 2, S - h * 0.5, x + 4, S); g.closePath(); g.fill(); }
  });
}
/** a flower on a stem: grey-white petals and a yellow heart (tinted pink / white / lavender per instance), a light green stem */
export function flowerTex(): THREE.CanvasTexture {
  const S = 128;
  return canvasTex(S, S, (g) => {
    g.clearRect(0, 0, S, S);
    g.strokeStyle = '#d6ecc4'; g.lineWidth = 3; g.beginPath(); g.moveTo(S / 2, S); g.quadraticCurveTo(S / 2 + 6, S * 0.6, S / 2, S * 0.38); g.stroke();
    g.fillStyle = '#d9f0c6'; g.beginPath(); g.ellipse(S / 2 + 12, S * 0.72, 12, 5, -0.5, 0, 6.3); g.fill();
    g.fillStyle = '#ffffff';
    for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283; g.beginPath(); g.ellipse(S / 2 + Math.cos(a) * 15, S * 0.32 + Math.sin(a) * 15, 11, 7, a, 0, 6.3); g.fill(); }
    g.fillStyle = '#ffe9a0'; g.beginPath(); g.arc(S / 2, S * 0.32, 8, 0, 6.3); g.fill();
  });
}
/** a flowering tree: brown trunk, a cloud crown of pink and white blossom lumps with a soft brown brush edge (transparent around it) */
export function treeTex(): THREE.CanvasTexture {
  const W = 256, H = 320;
  return canvasTex(W, H, (g) => {
    const r = rng(79); g.clearRect(0, 0, W, H);
    g.fillStyle = '#b08a68'; g.beginPath(); g.moveTo(W / 2 - 14, H); g.lineTo(W / 2 - 8, H * 0.55); g.lineTo(W / 2 + 8, H * 0.55); g.lineTo(W / 2 + 14, H); g.closePath(); g.fill();
    g.strokeStyle = '#8a5f3c'; g.globalAlpha = 0.5; g.lineWidth = 2; g.stroke(); g.globalAlpha = 1;
    for (let i = 0; i < 38; i++) {
      const a = r() * 6.283, rr = r() * 80, x = W / 2 + Math.cos(a) * rr * 1.15, y = H * 0.36 + Math.sin(a) * rr * 0.85, s = 24 + r() * 22;
      g.fillStyle = ['#f9d4e0', '#fff5f8', '#f4bfd1', '#ffffff', '#fbe3ea', '#ead9f2'][i % 6];
      g.beginPath(); g.arc(x, y, s, 0, 6.3); g.fill(); g.strokeStyle = '#8a5f3c'; g.globalAlpha = 0.18; g.lineWidth = 1.5; g.stroke(); g.globalAlpha = 1;
    }
  });
}
/** the temple's main door: a lavender double door under a round arch (transparent corners), gold star, handles, a soft brown brush edge */
export function doorTex(): THREE.CanvasTexture {
  const W = 256, H = 384;
  return canvasTex(W, H, (g) => {
    g.clearRect(0, 0, W, H);
    const rad = W / 2 - 6;
    const path = () => { g.beginPath(); g.moveTo(6, H); g.lineTo(6, 6 + rad); g.arc(W / 2, 6 + rad, rad, Math.PI, 0); g.lineTo(W - 6, H); g.closePath(); };
    path(); g.fillStyle = '#c6b8e6'; g.fill();
    g.save(); path(); g.clip();
    g.fillStyle = '#d7cbee'; g.fillRect(W / 2 + 3, 0, W, H); g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(14, 0, 20, H);
    g.restore();
    g.strokeStyle = PAL.gold; g.lineWidth = 6; path(); g.stroke(); g.lineWidth = 4; g.beginPath(); g.moveTo(W / 2, 6); g.lineTo(W / 2, H); g.stroke();
    g.fillStyle = PAL.gold; g.beginPath(); for (let k = 0; k < 8; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 4, rr = k % 2 ? 9 : 28; g.lineTo(W / 2 + Math.cos(a) * rr, 120 + Math.sin(a) * rr); } g.closePath(); g.fill();
    g.beginPath(); g.arc(W / 2 - 16, H * 0.62, 6, 0, 6.3); g.arc(W / 2 + 16, H * 0.62, 6, 0, 6.3); g.fill();
    g.strokeStyle = BROWN; g.globalAlpha = 0.5; g.lineWidth = 3; g.stroke(); g.globalAlpha = 1;
  });
}

/* ======================= hall polish (HALL-ASSETS-PLAN.md round 2): painted wall bay, painted sky for the roof and the dome ======================= */

/** a soft airbrushed cloud: overlapping radial puffs, white on top, a blush / lavender underside (alpha is the texture's own, drawn on an opaque sky) */
function paintCloud(g: CanvasRenderingContext2D, r: () => number, x: number, y: number, s: number, tint = 0.5) {
  const puffs = 7 + Math.floor(r() * 5);
  for (const layer of [0, 1]) for (let k = 0; k < puffs; k++) {
    const px = x + (k / (puffs - 1) - 0.5) * s * 1.7 + (r() - 0.5) * s * 0.25, py = y + (layer ? s * 0.16 : -Math.sin((k / (puffs - 1)) * Math.PI) * s * 0.3) + (r() - 0.5) * s * 0.1;
    const rad = s * (0.28 + Math.sin((k / (puffs - 1)) * Math.PI) * 0.3) * (0.8 + r() * 0.4);
    const gr = g.createRadialGradient(px, py, rad * 0.1, px, py, rad);
    if (layer) { gr.addColorStop(0, `rgba(245,214,226,${0.55 * tint})`); gr.addColorStop(1, 'rgba(236,214,240,0)'); } else { gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); }
    g.fillStyle = gr; g.beginPath(); g.arc(px, py, rad, 0, 6.3); g.fill();
  }
}

/** the sky seen through the dome, top-down (1024 px, centre = the zenith, radius 512 px = the dome's rim): deep-ish blue at the top, a pale rosy haze toward the rim, soft cumulus clouds and a few brush-drawn light rays */
export function domeSkyTex(): THREE.CanvasTexture {
  const S = 1024;
  const t = canvasTex(S, S, (g) => {
    const r = rng(77), c = S / 2;
    const gr = g.createRadialGradient(c, c, 0, c, c, c * 1.05);
    gr.addColorStop(0, '#8dc3ee'); gr.addColorStop(0.5, '#b4d9f3'); gr.addColorStop(0.82, '#dbeaf7'); gr.addColorStop(1, '#f6e9ee');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    // light rays from the zenith (very soft)
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2 + r() * 0.2; g.save(); g.translate(c, c); g.rotate(a); const lg = g.createLinearGradient(0, 0, c, 0); lg.addColorStop(0, 'rgba(255,250,230,0.28)'); lg.addColorStop(1, 'rgba(255,250,230,0)'); g.fillStyle = lg; g.beginPath(); g.moveTo(0, -6); g.lineTo(c, -40 - r() * 30); g.lineTo(c, 40 + r() * 30); g.lineTo(0, 6); g.fill(); g.restore(); }
    // clouds: a ring of big ones near the rim, medium ones between, a thin wisp near the zenith
    for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.283 + r() * 0.3, d = c * (0.66 + r() * 0.2); paintCloud(g, r, c + Math.cos(a) * d, c + Math.sin(a) * d, 120 + r() * 70, 0.45); }
    for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283 + 0.5 + r() * 0.4, d = c * (0.3 + r() * 0.2); paintCloud(g, r, c + Math.cos(a) * d, c + Math.sin(a) * d, 80 + r() * 50, 0.4); }
    for (let k = 0; k < 3; k++) paintCloud(g, r, c + (r() - 0.5) * 140, c + (r() - 0.5) * 140, 50 + r() * 30, 0.3);
    // paper grain
    for (let i = 0; i < 5000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(150,170,200,0.05)' : 'rgba(255,255,255,0.1)'; g.fillRect(r() * S, r() * S, 2, 2); }
  });
  t.anisotropy = 4;
  return t;
}

/** the flat roof of the hall between the dome and the cream frame, top-down over the hall footprint (512 x 1024: u = x across, v = z along): a lighter, hazier sky with long low clouds */
export function roofSkyTex(): THREE.CanvasTexture {
  const W = 512, H = 1024;
  const t = canvasTex(W, H, (g) => {
    const r = rng(78);
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#a9d3f1'); gr.addColorStop(0.5, '#c8e3f6'); gr.addColorStop(1, '#bddcf3');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 16; k++) { paintCloud(g, r, r() * W, (k + r() * 0.8) * (H / 16), 70 + r() * 60, 0.4); }
    for (let i = 0; i < 4000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(150,170,200,0.05)' : 'rgba(255,255,255,0.1)'; g.fillRect(r() * W, r() * H, 2, 2); }
  });
  t.anisotropy = 4;
  return t;
}

/**
 * One painted wall bay of the generated hall (512 x 1024; u = one column bay of 3.6 units with the column standing on the bay edges, v = y from -3 (bottom) to 10.4 (top)): warm cream stucco, a lavender panelled wainscot with a gold rail,
 * one tall arched window onto painted sky and clouds in a thick gold frame with glazing bars and a fan, a sill, a lavender cartouche with a gold star above, a cornice. The bay edges are plain stucco so it tiles.
 */
export function hallWallTex(): THREE.CanvasTexture {
  const W = 512, H = 1024, Y = (y: number) => ((10.4 - y) / 13.4) * H, X = (u: number) => u * W;
  const t = canvasTex(W, H, (g) => {
    const r = rng(15);
    g.fillStyle = '#f6eee1'; g.fillRect(0, 0, W, H);
    for (let n = 0; n < 60; n++) { g.globalAlpha = 0.1; g.fillStyle = r() < 0.5 ? '#ead9c6' : '#fffaf0'; g.beginPath(); g.ellipse(r() * W, r() * H, 40 + r() * 80, 30 + r() * 70, r() * 3, 0, 6.3); g.fill(); }
    g.globalAlpha = 1;
    // lavender wash rising from the wainscot, a warmer wash high up
    const wash = g.createLinearGradient(0, Y(4.5), 0, Y(0.4)); wash.addColorStop(0, 'rgba(214,200,236,0)'); wash.addColorStop(1, 'rgba(214,200,236,0.45)'); g.fillStyle = wash; g.fillRect(0, Y(4.5), W, Y(0.4) - Y(4.5));
    // wainscot panel (y -3..1.5)
    g.fillStyle = '#d9cdec'; g.fillRect(0, Y(1.5), W, H - Y(1.5));
    for (let n = 0; n < 40; n++) { g.globalAlpha = 0.1; g.fillStyle = r() < 0.5 ? '#efe7fa' : '#c4b4de'; g.beginPath(); g.ellipse(r() * W, Y(1.5) + r() * (H - Y(1.5)), 40 + r() * 90, 20 + r() * 40, (r() - 0.5) * 0.6, 0, 6.3); g.fill(); }
    g.globalAlpha = 1;
    g.fillStyle = PAL.gold; g.fillRect(0, Y(1.5) - 7, W, 10); g.fillStyle = '#fbf3e0'; g.fillRect(0, Y(1.5) - 12, W, 5);
    g.strokeStyle = 'rgba(140,120,185,0.55)'; g.lineWidth = 4; g.strokeRect(X(0.2), Y(1.2), X(0.6), Y(0) - Y(1.2));
    g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 2; g.strokeRect(X(0.2) + 5, Y(1.2) + 5, X(0.6) - 10, Y(0) - Y(1.2) - 10);
    // sill + the window (centre u .5, 2.0 wide = u .22..78, y 2.9..8.3 with a round top)
    const x0 = X(0.2), x1 = X(0.8), cx = X(0.5), rad = (x1 - x0) / 2, yb = Y(2.9), yt = Y(8.3), ya = yt + rad;
    g.fillStyle = '#efe4d0'; g.fillRect(x0 - 14, yb, x1 - x0 + 28, 20); g.fillStyle = PAL.gold; g.fillRect(x0 - 14, yb + 20, x1 - x0 + 28, 5);
    const path = (grow = 0) => { g.beginPath(); g.moveTo(x0 - grow, yb); g.lineTo(x0 - grow, ya); g.arc(cx, ya, rad + grow, Math.PI, 0); g.lineTo(x1 + grow, yb); g.closePath(); };
    // thick cream reveal then the gold frame
    path(26); g.fillStyle = '#efe5d3'; g.fill(); path(26); g.strokeStyle = 'rgba(138,95,60,0.5)'; g.lineWidth = 3; g.stroke();
    path(0); g.save(); g.clip();
    const sg = g.createLinearGradient(0, yt, 0, yb); sg.addColorStop(0, '#9ccbf0'); sg.addColorStop(0.55, '#c9e3f7'); sg.addColorStop(1, '#f2ecea'); g.fillStyle = sg; g.fillRect(x0, yt, x1 - x0, yb - yt);
    for (let k = 0; k < 4; k++) paintCloud(g, r, x0 + r() * (x1 - x0), yt + 70 + k * ((yb - yt - 100) / 4) + r() * 20, 48 + r() * 24, 0.8);
    for (let k = 0; k < 6; k++) { g.fillStyle = k % 2 ? '#e0d6f0' : '#ebe4f6'; g.beginPath(); g.arc(x0 + k * 38 + r() * 14, yb - 4, 40 + r() * 20, 0, 6.3); g.fill(); }
    g.restore();
    g.strokeStyle = PAL.gold; g.lineWidth = 12; path(0); g.stroke(); g.strokeStyle = 'rgba(255,248,225,0.7)'; g.lineWidth = 3; path(-4); g.stroke();
    g.strokeStyle = PAL.gold; g.lineWidth = 5; g.beginPath(); g.moveTo(cx, yt); g.lineTo(cx, yb); g.moveTo(x0, ya + 90); g.lineTo(x1, ya + 90); g.stroke();
    g.lineWidth = 3; for (let k = 1; k < 4; k++) { const a = Math.PI + (k * Math.PI) / 4; g.beginPath(); g.moveTo(cx, ya + 90); g.lineTo(cx + Math.cos(a) * rad * 1.02, ya + Math.sin(a) * rad * 1.02 + (a === Math.PI * 1.5 ? 0 : 0)); g.stroke(); }
    g.beginPath(); g.arc(cx, ya + 90, rad * 0.55, Math.PI, 0); g.stroke();
    // keystone cartouche + gold star above the window, with two soft pink swags
    const ky = yt - 74;
    g.fillStyle = '#d9cdec'; g.beginPath(); g.ellipse(cx, ky, 54, 40, 0, 0, 6.3); g.fill(); g.strokeStyle = PAL.gold; g.lineWidth = 5; g.stroke();
    g.fillStyle = PAL.gold; g.beginPath(); for (let k = 0; k < 8; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 4, rr = k % 2 ? 7 : 26; g.lineTo(cx + Math.cos(a) * rr, ky + Math.sin(a) * rr); } g.closePath(); g.fill();
    for (const s of [-1, 1]) { g.strokeStyle = 'rgba(236,170,190,0.75)'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx + s * 60, ky + 4); g.quadraticCurveTo(cx + s * 130, ky + 50, cx + s * 175, ky - 6); g.stroke(); }
    // cornice
    g.fillStyle = '#eadfce'; g.fillRect(0, 0, W, Y(9.7)); g.fillStyle = PAL.gold; g.fillRect(0, Y(9.7), W, 7); g.fillStyle = '#d9cdec'; g.fillRect(0, Y(9.7) + 7, W, 16);
    // bay edges: a faint pilaster line each side (plain, so the tile joins)
    for (const x of [6, W - 6]) { g.fillStyle = 'rgba(190,160,110,0.25)'; g.fillRect(x - 3, Y(8.8), 6, Y(1.5) - Y(8.8)); }
    for (let i = 0; i < 6000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(150,130,160,0.05)' : 'rgba(255,255,255,0.12)'; g.fillRect(r() * W, r() * H, 2, 2); }
  });
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8;
  return t;
}
