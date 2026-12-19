import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PAL } from '@/components/meadow/look';
import { ensureWords } from '@/components/frame/wordPaint';
import { drawSails, mastGeo, MAST_H, SAIL_H, SAIL_W, shellGeo, YARD_W, type ShellKind } from './reefWorld';

/**
 * Mercury's sea trip look kit (design/spec/sea-explore.md): what the shared sky scene (components/sky/SkyCanvas, style 'sea') draws
 * instead of Jupiter's clouds, trees and uchiwa. The painted pastel sea tile, the sand islet colours, one big shell per island, small
 * shells round it and a mast with the island's word on a sail (the reef's own sail paint), all instanced: 4 draws for every island.
 */

type Keep = <T extends { dispose(): void }>(x: T) => T;

/** the sand-and-coral swap for the floating island geometry (grass top -> warm sand, clay bands -> coral pinks) */
const SAND: Record<string, string> = {
  [PAL.grassL]: '#fbedc9', [PAL.grass]: '#f5e0b0', [PAL.grassD]: '#ecd29e', '#4e9a36': '#e4c48e',
  [PAL.cliffLip]: '#f7cdb8', [PAL.cliff1]: '#f2b0a8', [PAL.cliff2]: '#e396a0', [PAL.cliff3]: '#cf8697',
  '#9a5730': '#bd7a8c', '#8f502c': '#b07385', '#86492a': '#a56c80', '#7d4427': '#9b667a',
};
export const sandColour = (hex: string): string => SAND[hex] ?? hex;

/** the open sea: a seamless painted tile (soft turquoise swells, lighter crests, foam flecks; no hard lines) */
export function seaWaterTile(size = 512): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  let s = 71;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  // a flat base (a gradient across the tile would show its edges as lines when it repeats)
  g.fillStyle = '#96dcd2';
  g.fillRect(0, 0, size, size);
  // every mark is painted with its copies across the tile edges (seamless)
  const wrap = (x: number, y: number, rad: number, f: (x: number, y: number) => void) => {
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) if (x + ox > -rad && x + ox < size + rad && y + oy > -rad && y + oy < size + rad) f(x + ox, y + oy);
  };
  const blob = (x: number, y: number, rx: number, ry: number, col: string, a: number) =>
    wrap(x, y, Math.max(rx, ry), (px, py) => {
      const gr = g.createRadialGradient(px, py, 0, px, py, rx);
      gr.addColorStop(0, col);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.globalAlpha = a;
      g.fillStyle = gr;
      g.save();
      g.translate(px, py);
      g.scale(1, ry / rx);
      g.translate(-px, -py);
      g.beginPath();
      g.arc(px, py, rx, 0, Math.PI * 2);
      g.fill();
      g.restore();
    });
  // deep patches, light shallows, then the swell crests as soft horizontal dabs, then foam flecks
  for (let i = 0; i < 14; i++) blob(r() * size, r() * size, 60 + r() * 90, 30 + r() * 40, '#6cc4c6', 0.35);
  for (let i = 0; i < 16; i++) blob(r() * size, r() * size, 50 + r() * 80, 20 + r() * 30, '#c4f0e2', 0.4);
  for (let i = 0; i < 70; i++) {
    const x = r() * size, y = r() * size, w = 10 + r() * 26;
    wrap(x, y, w, (px, py) => {
      g.globalAlpha = 0.35 + r() * 0.3;
      g.strokeStyle = r() < 0.7 ? '#e8fbf4' : '#bfeee6';
      g.lineWidth = 1.5 + r() * 2;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(px - w, py);
      g.quadraticCurveTo(px, py - 4 - r() * 4, px + w, py);
      g.stroke();
    });
  }
  for (let i = 0; i < 40; i++) blob(r() * size, r() * size, 3 + r() * 5, 2 + r() * 3, '#ffffff', 0.6);
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** a small shell (about 1 tall, base at 0): a squashed ribbed dome, ~80 triangles, vertex colours white -> pink at the ribs */
export function smallShellGeo(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.6, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = g.attributes.position, col: number[] = [];
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), rib = 0.5 + 0.5 * Math.cos(a * 10);
    p.setY(i, p.getY(i) * 1.15 * (0.92 + 0.08 * rib));
    c.set('#fff4ee').lerp(new THREE.Color('#f6c2c8'), 0.5 * rib + 0.2 * (1 - p.getY(i)));
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** the big shell of an island (the reef's sculpted landmark, one kind for every island: fewer triangles, R-PERF) */
export const bigShellGeo = (kind: ShellKind = 'conch'): THREE.BufferGeometry => shellGeo(kind);
/** the reef's driftwood mast */
export const skyMastGeo = (): THREE.BufferGeometry => mastGeo();

/**
 * the sails: one atlas (the reef's cloth paint, 4 x 2 cells, one word each), one instanced draw; `aCell` picks the cell. A sail is placed
 * hanging from its mast's yard (the caller writes the instance matrices in sail units: width YARD_W at scale 1).
 */
export function createSkySails(keep: Keep, words: string[], cap: number) {
  const cv = document.createElement('canvas');
  cv.width = SAIL_W * 4;
  cv.height = SAIL_H * 2;
  const g2 = cv.getContext('2d')!;
  const fallback = '"Hiragino Maru Gothic ProN", "M PLUS Rounded 1c", sans-serif';
  drawSails(g2, words, fallback);
  const atlas = keep(new THREE.CanvasTexture(cv));
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = 4;
  void ensureWords(words).then(() => (drawSails(g2, words, fallback), (atlas.needsUpdate = true)));
  const SW = YARD_W - 0.15, SH = SW * (SAIL_H / SAIL_W);
  const geo = new THREE.PlaneGeometry(SW, SH, 6, 3);
  // billow: out in the middle, more toward the free bottom edge (as the reef's)
  const p = geo.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const fx = p.getX(k) / SW + 0.5, fy = 0.5 - p.getY(k) / SH;
    p.setZ(k, 0.3 * Math.sin(Math.PI * fx) * (0.25 + 0.75 * fy));
  }
  geo.computeVertexNormals();
  // the sail hangs from the yard: its top-left corner at the mast
  geo.translate(SW / 2 + 0.05, MAST_H - 0.16 - SH / 2, 0.06);
  const aCell = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
  geo.setAttribute('aCell', aCell);
  const mat = keep(new THREE.MeshBasicMaterial({ map: atlas, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }));
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aCell;\n' + sh.vertexShader.replace(
      '#include <uv_vertex>',
      '#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv = vec2((mod(aCell, 4.0) + uv.x) / 4.0, 1.0 - (floor(aCell / 4.0) + 1.0 - uv.y) / 2.0);\n#endif',
    );
  };
  mat.customProgramCacheKey = () => 'skysail';
  const mesh = new THREE.InstancedMesh(keep(geo), mat, cap);
  mesh.frustumCulled = false;
  mesh.count = 0;
  return { mesh, aCell };
}
/** one merged geometry helper for tests and counts */
export const trisOf = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
export const merged = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map((x) => (x.index ? x.toNonIndexed() : x)))!;
