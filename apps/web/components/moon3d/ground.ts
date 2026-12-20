import * as THREE from 'three';
import { bend } from '@/components/meadow/look';
import { CRATER_CLEAR_R, PLATE_R, polarRings, type CraterMode, type FloorId } from '@/lib/moon3d/groundOpts';
import { canvasTex, rng } from './paint';

/**
 * The moon floor: ONE dense polar mesh (so the Jupiter globe bend can curve it), painted by ONE small tileable texture chosen by ?floor=1..5, plus the craters by
 * ?crater=a|b|c|none. All flat / toon, unlit (MeshBasicMaterial), no glow. The only cost is at load (a 512 px canvas painted once); nothing runs per frame.
 * Floors: 1 pastel two-tone with large dry-brush strokes; 2 watercolour wash with paper grain; 3 Jupiter's own painted ground tile (a-ground.webp) in moon colours;
 * 4 quilted patchwork echoing the sofa; 5 long soft dune ripples.
 * Craters: (a) hand-painted stamp atlas as instanced decals (1 draw), (b) a painted ground map with craters baked in over the plaza plate (1 draw, 1 texture),
 * (c) craters drawn in the floor's own fragment shader (cells + brush-noise rim bands, no extra draw, no texture).
 */
export const TILE: Record<FloorId, number> = { '1': 16, '2': 22, '3': 9, '4': 12, '4a': 11, '4b': 8, '4c': 12, '4d': 12, '4e': 8, '4f': 8, '4g': 12, '5': 26 };
const S = 512;
/** the floor fades into the night between these distances from the plaza centre (avatar heights): Jupiter's island is ~11.7 across, the bent horizon shows ~20 */
export const NIGHT_FADE = [7, 16] as const;

/** draw `f` at the 9 wrapped offsets so the tile is seamless */
const wrap = (g: CanvasRenderingContext2D, f: () => void) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.save(); g.translate(ox, oy); f(); g.restore(); } };

function paintFloor(id: FloorId, g: CanvasRenderingContext2D) {
  const r = rng(id.charCodeAt(0) * 101 + (id.charCodeAt(1) || 0) * 17 + 7);
  if (id === '1') {
    g.fillStyle = '#e8e0d4'; g.fillRect(0, 0, S, S);
    // large soft lavender and cream dry-brush strokes: a wide band made of many thin bristle lines, ragged ends
    for (let n = 0; n < 26; n++) {
      const x = r() * S, y = r() * S, len = 150 + r() * 220, wd = 26 + r() * 40, a = (r() - 0.5) * 0.5;
      const col = r() < 0.6 ? '#d3cade' : r() < 0.5 ? '#f3ede2' : '#c9c3d6';
      wrap(g, () => {
        g.save(); g.translate(x, y); g.rotate(a);
        for (let k = 0; k < 16; k++) { const yy = (k / 16 - 0.5) * wd, l2 = len * (0.7 + r() * 0.3); g.globalAlpha = 0.22 + r() * 0.35; g.strokeStyle = col; g.lineWidth = 2 + r() * 4; g.beginPath(); g.moveTo(-l2 / 2 + r() * 18, yy); g.lineTo(l2 / 2 - r() * 18, yy + (r() - 0.5) * 4); g.stroke(); }
        g.restore();
      });
    }
    g.globalAlpha = 1;
  } else if (id === '2') {
    g.fillStyle = '#e9e3da'; g.fillRect(0, 0, S, S);
    // watercolour washes: big soft pools with a slightly darker pooled edge
    for (let n = 0; n < 34; n++) {
      const x = r() * S, y = r() * S, rad = 50 + r() * 120;
      const cols = ['#d9d0e6', '#cfdbe6', '#eadccf', '#dccfdc', '#d3e0d8'];
      const col = cols[Math.floor(r() * cols.length)];
      wrap(g, () => { g.globalAlpha = 0.16 + r() * 0.12; g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rad, rad * (0.6 + r() * 0.4), r() * 3, 0, 6.3); g.fill(); g.globalAlpha = 0.1; g.strokeStyle = '#a99fbd'; g.lineWidth = 2; g.stroke(); });
    }
    g.globalAlpha = 1;
    // paper grain
    for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(120,105,130,0.07)' : 'rgba(255,255,255,0.18)'; g.fillRect(r() * S, r() * S, 1 + r() * 1.5, 1 + r() * 1.5); }
  } else if (id === '3') {
    g.fillStyle = '#ddd6e4'; g.fillRect(0, 0, S, S); // replaced by the Jupiter tile when it loads (loadJupiterTile)
  } else if (id === '4') {
    g.fillStyle = '#c9c0d8'; g.fillRect(0, 0, S, S);
    const C = 64, cols = ['#f3ece0', '#e3dbee', '#dbe5ee', '#f0dfe3'];
    for (let j = 0; j < S / C; j++) for (let i = 0; i < S / C; i++) {
      const x = i * C + 4, y = j * C + 4, w = C - 8, k = Math.floor(r() * cols.length);
      g.fillStyle = cols[(k + i + j) % cols.length];
      g.beginPath(); g.roundRect(x, y, w, w, 18); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.ellipse(x + w * 0.38, y + w * 0.34, w * 0.22, w * 0.14, -0.5, 0, 6.3); g.fill();
      g.strokeStyle = 'rgba(150,135,170,0.45)'; g.lineWidth = 1.5; g.setLineDash([5, 5]); g.beginPath(); g.roundRect(x + 5, y + 5, w - 10, w - 10, 14); g.stroke(); g.setLineDash([]);
    }
  } else if (id !== '5') {
    paintQuilt(id, g, r);
  } else {
    g.fillStyle = '#ebe3d6'; g.fillRect(0, 0, S, S);
    // long soft dune ripples: sinuous stripes (cream / lavender) that wrap, with fine dry-brush dots
    for (let k = 0; k < 22; k++) {
      const y0 = (k / 22) * S, col = k % 2 ? 'rgba(206,196,224,0.55)' : 'rgba(250,244,232,0.6)';
      g.strokeStyle = col; g.lineWidth = 8 + r() * 9; g.lineCap = 'round'; g.beginPath();
      for (let x = 0; x <= S; x += 8) { const y = y0 + Math.sin((x / S) * Math.PI * 2 * 2 + k) * 9 + Math.sin((x / S) * Math.PI * 2 * 5 + k * 2) * 3; if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); }
      g.stroke();
    }
    for (let i = 0; i < 1400; i++) { g.fillStyle = r() < 0.5 ? 'rgba(160,145,185,0.18)' : 'rgba(255,255,255,0.3)'; g.fillRect(r() * S, r() * S, 2, 1.5); }
  }
}


/** the quilt family (owner 12/20: pattern 4 direction): every variant is one seamless 512 px tile of soft stitched cells, painted once */
type Q = { C: number; base: string; cols: string[]; rad: number; stitch: string; style: 'cells' | 'puff' | 'argyle'; buttons?: boolean; stars?: boolean };
const QUILT: Record<string, Q> = {
  // larger softer cells, lavender and cream, visible stitching lines and tiny tufted button dots at the corners
  '4a': { C: 128, base: '#cfc6e0', cols: ['#f6efe4', '#e8e1f3', '#f0e8f4', '#f3ece2'], rad: 44, stitch: 'rgba(130,114,165,0.75)', style: 'cells', buttons: true },
  // pale blue + cream + lavender, smaller cells
  '4b': { C: 32, base: '#b6c4dc', cols: ['#dbe8f2', '#f4ecdf', '#e6dff1', '#cfe0ee'], rad: 9, stitch: 'rgba(120,135,170,0.6)', style: 'cells' },
  // (4c: the medallion is in the shader) a calm mid-size quilt as the base
  '4c': { C: 64, base: '#cdc4de', cols: ['#f1eadf', '#e3dcee', '#ebe3f1', '#f2e9e4'], rad: 20, stitch: 'rgba(135,118,170,0.6)', style: 'cells' },
  // a few tiny flat embroidered stars and crescent moons, sparse
  '4d': { C: 64, base: '#c9c0da', cols: ['#f1eadf', '#e5deef', '#ece4f2', '#f2ebe3'], rad: 20, stitch: 'rgba(135,118,170,0.55)', style: 'cells', stars: true },
  // 4g = 4d without the stars and moons: the plain quilt (owner 12/20, the default): same cells, colours, stitching
  '4g': { C: 64, base: '#c9c0da', cols: ['#f1eadf', '#e5deef', '#ece4f2', '#f2ebe3'], rad: 20, stitch: 'rgba(135,118,170,0.55)', style: 'cells' },
  // cloud-quilt: puffy pillow cells with soft dry-brush shading, half-offset rows
  '4e': { C: 128, base: '#c4bad8', cols: ['#fbf4ea', '#efe8f6', '#f6ecf1', '#e9eff6'], rad: 52, stitch: 'rgba(140,124,175,0.5)', style: 'puff' },
  // warmer cream + peach + lavender with diamond (argyle) stitching
  '4f': { C: 128, base: '#dfc7bc', cols: ['#f8efe2', '#f6d9c8', '#e5dcef', '#f3e4d9'], rad: 0, stitch: 'rgba(150,118,140,0.65)', style: 'argyle' },
};
function star(g: CanvasRenderingContext2D, x: number, y: number, R: number) { g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? R * 0.45 : R; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); }
function moon(g: CanvasRenderingContext2D, x: number, y: number, R: number) { g.beginPath(); g.arc(x, y, R, 0.5, Math.PI * 2 - 0.5); g.arc(x + R * 0.45, y, R * 0.78, Math.PI * 2 - 0.9, 0.9, true); g.closePath(); g.fill(); }
function paintQuilt(id: FloorId, g: CanvasRenderingContext2D, r: () => number) {
  const q = QUILT[id];
  g.fillStyle = q.base; g.fillRect(0, 0, S, S);
  const N = S / q.C;
  if (q.style === 'argyle') {
    for (let j = -1; j <= N; j++) for (let i = -1; i <= N; i++) {
      const cx = i * q.C + (j % 2 ? q.C / 2 : 0), cy = j * q.C / 2 + q.C / 2, h = q.C / 2 - 3;
      wrap(g, () => {
        g.fillStyle = q.cols[(i + j * 2 + 40) % q.cols.length]; g.beginPath(); g.moveTo(cx, cy - h); g.lineTo(cx + h, cy); g.lineTo(cx, cy + h); g.lineTo(cx - h, cy); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(cx - h * 0.2, cy - h * 0.25, h * 0.3, h * 0.14, -0.5, 0, 6.3); g.fill();
        g.strokeStyle = q.stitch; g.lineWidth = 1.6; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(cx, cy - h + 7); g.lineTo(cx + h - 7, cy); g.lineTo(cx, cy + h - 7); g.lineTo(cx - h + 7, cy); g.closePath(); g.stroke(); g.setLineDash([]);
      });
    }
    return;
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const off = q.style === 'puff' && j % 2 ? q.C / 2 : 0, pad = q.style === 'puff' ? 3 : Math.max(2, q.C / 16);
    const x = i * q.C + off + pad, y = j * q.C + pad, w = q.C - pad * 2, k = (i * 3 + j * 5 + Math.floor(r() * 4)) % q.cols.length;
    wrap(g, () => {
      if (q.style === 'puff') {
        const gr = g.createRadialGradient(x + w * 0.36, y + w * 0.32, w * 0.05, x + w * 0.5, y + w * 0.5, w * 0.62);
        gr.addColorStop(0, '#fffaf2'); gr.addColorStop(0.55, q.cols[k]); gr.addColorStop(1, 'rgba(165,148,195,1)');
        g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, w, w, q.rad); g.fill();
        // soft dry-brush shading along the lower edge
        for (let b = 0; b < 4; b++) { g.strokeStyle = `rgba(150,132,185,${0.06 + r() * 0.08})`; g.lineWidth = 2 + r() * 2; g.beginPath(); const yy = y + w * (0.7 + b * 0.04); g.moveTo(x + w * 0.2 + r() * 8, yy); g.lineTo(x + w * 0.8 - r() * 8, yy + (r() - 0.5) * 3); g.stroke(); }
      } else {
        g.fillStyle = q.cols[k]; g.beginPath(); g.roundRect(x, y, w, w, q.rad); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.ellipse(x + w * 0.38, y + w * 0.34, w * 0.22, w * 0.14, -0.5, 0, 6.3); g.fill();
        g.strokeStyle = q.stitch; g.lineWidth = q.C > 100 ? 2.2 : 1.4; g.setLineDash(q.C > 100 ? [8, 7] : [4, 4]); g.beginPath(); g.roundRect(x + q.C / 12, y + q.C / 12, w - q.C / 6, w - q.C / 6, Math.max(2, q.rad - q.C / 12)); g.stroke(); g.setLineDash([]);
      }
    });
  }
  if (q.buttons) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) wrap(g, () => { const x = i * q.C, y = j * q.C; g.fillStyle = '#9f92bb'; g.beginPath(); g.arc(x, y, 6.5, 0, 6.3); g.fill(); g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.arc(x - 1.8, y - 2, 2.2, 0, 6.3); g.fill(); g.strokeStyle = 'rgba(80,66,110,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - 2.5, y - 2.5); g.lineTo(x + 2.5, y + 2.5); g.moveTo(x + 2.5, y - 2.5); g.lineTo(x - 2.5, y + 2.5); g.stroke(); });
  if (q.stars) {
    // a few tiny flat embroidered stars and crescents (gold-cream thread), sparse: about 7 per tile, never on neighbouring cells
    const used = new Set<number>();
    for (let n = 0; n < 7; n++) {
      let i = 0, j = 0, tries = 0;
      do { i = Math.floor(r() * N); j = Math.floor(r() * N); tries++; } while (used.has(i * 100 + j) && tries < 20);
      used.add(i * 100 + j);
      const cx = i * q.C + q.C / 2, cy = j * q.C + q.C / 2;
      wrap(g, () => { g.fillStyle = n % 3 === 2 ? '#e8b6c4' : '#f1cf7c'; if (n % 2) moon(g, cx - 3, cy, 12); else star(g, cx, cy + 1, 13); });
    }
  }
}

/** Jupiter's painted ground tile (public/lab/trip-jupiter/meadow-tex/a-ground.webp, used on every planet) as colour-preserving DETAIL on a moon colour */
function loadJupiterTile(g: CanvasRenderingContext2D, tex: THREE.CanvasTexture): Promise<void> {
  return new Promise((ok) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = S;
      const cg = c.getContext('2d')!; cg.drawImage(img, 0, 0, S, S);
      const d = cg.getImageData(0, 0, S, S); let m = 0;
      for (let i = 0; i < d.data.length; i += 4) m += (d.data[i] + d.data[i + 1] + d.data[i + 2]) / 3;
      m /= d.data.length / 4;
      const base = [221, 214, 228];
      for (let i = 0; i < d.data.length; i += 4) { const l = (d.data[i] + d.data[i + 1] + d.data[i + 2]) / 3 / m; const k = 0.55 + 0.45 * l; for (let q = 0; q < 3; q++) d.data[i + q] = Math.max(0, Math.min(255, base[q] * k)); }
      g.putImageData(d, 0, 0); tex.needsUpdate = true; ok();
    };
    img.onerror = () => ok();
    img.src = '/lab/trip-jupiter/meadow-tex/a-ground.webp';
  });
}

function polarGeometry(radii: number[], sectors: number, tile: number): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i < radii.length; i++) for (let j = 0; j <= sectors; j++) { const a = (j / sectors) * Math.PI * 2, x = Math.cos(a) * radii[i], z = Math.sin(a) * radii[i]; pos.push(x, 0, z); uv.push(x / tile, z / tile); }
  const row = sectors + 1;
  for (let i = 0; i < radii.length - 1; i++) for (let j = 0; j < sectors; j++) { const a = i * row + j, b = a + 1, c = a + row, d = c + 1; idx.push(a, b, c, b, d, c); /* counter-clockwise seen from above (+y): the floor is front-facing */ }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** code craters in the floor's fragment shader: one crater per ~14 unit cell (hash), a darker flat bowl, a lighter raised rim band whose edge is broken by brush noise, a flat shade crescent */
const CRATER_GLSL = `
vec2 mh2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
float mn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = mh2(i).x, b = mh2(i + vec2(1.0, 0.0)).x, c = mh2(i + vec2(0.0, 1.0)).x, d = mh2(i + vec2(1.0, 1.0)).x; return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
vec3 craters(vec3 col, vec2 p){
  const float CELL = 14.0;
  vec2 cell = floor(p / CELL);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 id = cell + vec2(float(i), float(j));
    vec2 h = mh2(id), h2 = mh2(id + 17.0);
    if (h2.x < 0.4) continue;
    vec2 c = (id + 0.2 + 0.6 * h) * CELL;
    float R = 1.1 + h2.y * 2.4;
    if (length(c) < ${CRATER_CLEAR_R.toFixed(1)} + R) continue;
    vec2 q = p - c;
    float ang = atan(q.y, q.x);
    // brush noise: the edge wobbles and breaks into dry-brush streaks
    float wob = 1.0 + 0.10 * (mn(q * 1.7 + id) - 0.5) + 0.05 * sin(ang * 7.0 + h.x * 6.0);
    float d = length(q) / R / wob;
    float streak = mn(vec2(ang * 5.0, d * 6.0) + id);
    float rim = smoothstep(1.02, 0.9, d) * smoothstep(0.66, 0.78, d) * (0.55 + 0.45 * smoothstep(0.25, 0.7, streak));
    float bowl = smoothstep(0.78, 0.7, d);
    float crescent = bowl * smoothstep(0.1, 0.5, dot(normalize(q + 1e-4), normalize(vec2(-0.6, -0.8))) * d);
    col = mix(col, vec3(0.70, 0.66, 0.78), bowl * 0.62);
    col = mix(col, vec3(0.58, 0.54, 0.68), crescent * 0.5);
    col = mix(col, vec3(0.97, 0.94, 0.89), rim * 0.78);
  }
  return col;
}`;

export type Ground = { group: THREE.Group; ready: Promise<void>; dispose: () => void; tris: () => number };

export function createGround(o: { floor: FloorId; crater: CraterMode; light: boolean }): Ground {
  const group = new THREE.Group();
  group.name = 'ground';
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);
  const pr = polarRings(o.light);
  const geo = keep(polarGeometry(pr.radii, pr.sectors, TILE[o.floor]));
  let g2: CanvasRenderingContext2D | null = null;
  const tex = keep(canvasTex(S, S, (g) => { g2 = g; paintFloor(o.floor, g); }));
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = o.light ? 1 : 4;
  const mat = keep(new THREE.MeshBasicMaterial({ map: tex }));
  // (b) the painted ground map lives IN the floor's shader (over the plaza plate, fading out at its rim): no second surface, so no depth fighting with the bent floor
  const plate = { uPlate: { value: null as THREE.Texture | null }, uPlateOn: { value: 0 } };
  {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      prev?.call(mat, sh, r);
      sh.uniforms.uPlate = plate.uPlate; sh.uniforms.uPlateOn = plate.uPlateOn;
      sh.vertexShader = 'varying vec2 vCp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCp = position.xz;');
      const frag = o.crater === 'none' || o.crater === 'a' ? '#include <map_fragment>'
        : o.crater === 'c'
        ? '#include <map_fragment>\ndiffuseColor.rgb = craters(diffuseColor.rgb, vCp);'
        : `#include <map_fragment>
float pm = (1.0 - smoothstep(${(PLATE_R * 0.72).toFixed(2)}, ${PLATE_R.toFixed(2)}, length(vCp))) * uPlateOn;
diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(uPlate, vCp / ${(PLATE_R * 2).toFixed(2)} + 0.5).rgb, pm);`;
      // the edge of the plaza fades into the night (the sky's horizon blue), so the horizon is soft, never an abrupt cut; floor 4c lays a stitched rug medallion round the sofa
      const lin = (hex: string) => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
      const tail = `
float rr = length(vCp);
${o.floor === '4c' ? `{
  float md = 1.0 - smoothstep(8.5, 13.0, rr);
  diffuseColor.rgb = mix(diffuseColor.rgb, ${lin('#e2daec')}, (1.0 - md) * 0.55);
  float ang = atan(vCp.y, vCp.x);
  for (int k = 0; k < 4; k++) { float R0 = 4.6 + float(k) * 1.6; float ln = smoothstep(0.09, 0.0, abs(rr - R0)); float dash = step(0.5, fract(ang * R0 * 1.3)); diffuseColor.rgb = mix(diffuseColor.rgb, ${lin('#8f80b4')}, ln * dash * md * 0.85); }
  float band = smoothstep(0.0, 0.12, rr - 10.0) * (1.0 - smoothstep(0.55, 0.7, rr - 10.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, ${lin('#cbbfe3')}, band * 0.7);
}` : ''}
diffuseColor.rgb = mix(diffuseColor.rgb, ${lin('#454b88')}, smoothstep(${NIGHT_FADE[0].toFixed(1)}, ${NIGHT_FADE[1].toFixed(1)}, rr));`;
      sh.fragmentShader = 'varying vec2 vCp;\nuniform sampler2D uPlate;\nuniform float uPlateOn;\n' + (o.crater === 'c' ? CRATER_GLSL : '') + '\n' + sh.fragmentShader.replace('#include <map_fragment>', frag + tail);
    };
  }
  bend(mat, 'gr' + o.floor + o.crater);
  const floor = new THREE.Mesh(geo, mat);
  floor.frustumCulled = false;
  group.add(floor);
  let tris = pr.rings * pr.sectors * 2;
  const loads: Promise<void>[] = [];
  if (o.floor === '3' && g2) loads.push(loadJupiterTile(g2, tex));

  if (o.crater === 'a') {
    // painted stamp decals: one instanced draw. atlas.webp (alpha) + atlas.json (rects) come from the dispatch-only crater workflow
    const N = o.light ? 10 : 16;
    const dg = keep(new THREE.PlaneGeometry(1, 1, 4, 4)); dg.rotateX(-Math.PI / 2); // 4x4 so the quad follows the globe bend
    const rect = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
    dg.setAttribute('aRect', rect);
    const dm = keep(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    const prev = dm.onBeforeCompile;
    dm.onBeforeCompile = (sh, r) => {
      prev?.call(dm, sh, r);
      sh.vertexShader = 'attribute vec4 aRect;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = ( mapTransform * vec3( aRect.xy + uv * aRect.zw, 1.0 ) ).xy;\n#endif');
    };
    bend(dm, 'dec');
    const im = new THREE.InstancedMesh(dg, dm, N);
    im.frustumCulled = false; im.visible = false; im.renderOrder = 1;
    group.add(im);
    tris += N * 32;
    loads.push((async () => {
      try {
        const meta = await (await fetch('/lab/moon3d/craters/atlas.json')).json() as { size: [number, number]; stamps: { x: number; y: number; w: number; h: number }[] };
        const t = await new THREE.TextureLoader().loadAsync('/lab/moon3d/craters/atlas.webp');
        t.colorSpace = THREE.SRGBColorSpace; keep(t);
        dm.map = t; dm.needsUpdate = true;
        const r = rng(33), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
        const asp = meta.size[0] / meta.size[1];
        for (let i = 0; i < N; i++) {
          const st = meta.stamps[i % meta.stamps.length];
          rect.setXYZW(i, st.x, 1 - st.y - st.h, st.w, st.h); // texture v runs up
          const a = r() * Math.PI * 2, d = CRATER_CLEAR_R + 2 + Math.pow(r(), 0.7) * 26, size = 1.8 + r() * 3.2;
          const w = (size * st.w * asp) / Math.max(st.w * asp, st.h), h = (size * st.h) / Math.max(st.w * asp, st.h);
          p.set(Math.cos(a) * d, 0.06, Math.sin(a) * d); e.set(0, r() * Math.PI * 2, 0); q.setFromEuler(e); sc.set(w, 1, h);
          im.setMatrixAt(i, m4.compose(p, q, sc));
        }
        rect.needsUpdate = true; im.instanceMatrix.needsUpdate = true; im.visible = true;
      } catch (err) { console.warn('moon3d: crater atlas not available', err); }
    })());
  }
  if (o.crater === 'b') {
    loads.push((async () => {
      try { const t = await new THREE.TextureLoader().loadAsync('/lab/moon3d/craters/groundmap.webp'); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; keep(t); plate.uPlate.value = t; plate.uPlateOn.value = 1; } catch (err) { console.warn('moon3d: ground map not available', err); }
    })());
  }
  return { group, ready: Promise.all(loads).then(() => undefined), dispose: () => { group.removeFromParent(); disposables.forEach((d) => d.dispose()); }, tris: () => tris };
}
