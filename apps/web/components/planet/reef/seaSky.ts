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
  // dry sand in the middle, the wet darker edge at the waterline
  [PAL.grassL]: '#fbedc9', [PAL.grass]: '#f3dcab', [PAL.grassD]: '#dcbb87', '#4e9a36': '#cfae7e',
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

/**
 * the sand's painted detail (colour-preserving like the meadow tiles: `inv` = 1 / its mean colour, so it adds grain and ripple strokes
 * without changing the vertex colours): fine light / dark grains, soft wind ripples, a few tiny shell bits
 */
export function sandDetail(size = 256): { tex: THREE.Texture; inv: THREE.Vector3 } {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  let s = 13;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  g.fillStyle = '#e9d3a6';
  g.fillRect(0, 0, size, size);
  const wrap = (x: number, y: number, f: (x: number, y: number) => void) => {
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) f(x + ox, y + oy);
  };
  // soft ripple strokes (light crest over a darker trough)
  for (let i = 0; i < 26; i++) {
    const x = r() * size, y = r() * size, w = 18 + r() * 30, k = r() < 0.5;
    wrap(x, y, (px, py) => {
      g.globalAlpha = 0.28;
      g.strokeStyle = k ? '#c9ab7a' : '#fff4dc';
      g.lineWidth = 2 + r() * 2;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(px - w, py);
      g.quadraticCurveTo(px, py - 5, px + w, py + 2);
      g.stroke();
    });
  }
  // grains
  for (let i = 0; i < 900; i++) {
    const x = r() * size, y = r() * size;
    g.globalAlpha = 0.25 + r() * 0.35;
    g.fillStyle = r() < 0.55 ? '#b8935f' : '#fffaf0';
    g.fillRect(x, y, 1 + r() * 1.5, 1 + r() * 1.5);
  }
  // tiny shell bits
  for (let i = 0; i < 10; i++) {
    const x = r() * size, y = r() * size;
    wrap(x, y, (px, py) => {
      g.globalAlpha = 0.6;
      g.fillStyle = r() < 0.5 ? '#f7c9c4' : '#fff6ee';
      g.beginPath();
      g.ellipse(px, py, 2 + r() * 2, 1.4 + r(), r() * 3, 0, Math.PI * 2);
      g.fill();
    });
  }
  g.globalAlpha = 1;
  const d = g.getImageData(0, 0, size, size).data;
  const m = [0, 0, 0], col = new THREE.Color();
  for (let i = 0; i < d.length; i += 4) {
    col.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace);
    m[0] += col.r;
    m[1] += col.g;
    m[2] += col.b;
  }
  const n = d.length / 4;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return { tex, inv: new THREE.Vector3(n / m[0], n / m[1], n / m[2]) };
}

/** the live islands the sea material knows (render coordinates: x, z, radius, 1 = on), at most SEA_ISLES */
export const SEA_ISLES = 9;
/**
 * the open sea's material (sea style): the plaza's painted water tile (caustics) as colour-preserving detail over a depth colour:
 * pale turquoise shallows with sand showing through round every live island, a soft broken foam line at its edge, deeper teal further
 * out with slow large-scale colour drift; tiny flat white sea-glass dabs here and there (no glow). The caller bends it (globe curve).
 */
export function seaMaterial(tile: { tex: THREE.Texture; inv: THREE.Vector3 } | null, tileScale: number) {
  const isl = { value: Array.from({ length: SEA_ISLES }, () => new THREE.Vector4(0, 0, 1, 0)) };
  const uTime = { value: 0 };
  const uTile = { value: tile?.tex ?? null }, uInv = { value: tile?.inv ?? new THREE.Vector3(1, 1, 1) }, uHasTile = { value: tile ? 1 : 0 };
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uIsl: isl, uSeaT: uTime, uTile, uTileInv: uInv, uHasTile });
    sh.vertexShader = 'varying vec2 vSeaW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeaW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = `uniform vec4 uIsl[${SEA_ISLES}];\nuniform float uSeaT;\nuniform sampler2D uTile;\nuniform vec3 uTileInv;\nuniform float uHasTile;\nvarying vec2 vSeaW;
float sh1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sh1(i), sh1(i + vec2(1, 0)), f.x), mix(sh1(i + vec2(0, 1)), sh1(i + vec2(1, 1)), f.x), f.y); }
vec3 s2l(vec3 c) { return pow(c, vec3(2.2)); }
` + sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  {
    // distance to the nearest live island, in its radii (with a wobble so the shallows are not circles)
    float dn = 9.0;
    for (int i = 0; i < ${SEA_ISLES}; i++) {
      vec4 q = uIsl[i];
      if (q.w < 0.5) continue;
      vec2 v = vSeaW - q.xy;
      float a = atan(v.y, v.x);
      float wob = 1.0 + 0.1 * sin(a * 3.0 + q.x * 0.01) + 0.06 * sin(a * 7.0 + q.y * 0.02);
      dn = min(dn, length(v) / (q.z * wob));
    }
    float big = sn(vSeaW * 0.004) * 0.6 + sn(vSeaW * 0.011) * 0.4;
    vec3 deep = mix(s2l(vec3(0.50, 0.79, 0.83)), s2l(vec3(0.58, 0.84, 0.85)), big);
    vec3 mid = s2l(vec3(0.58, 0.87, 0.84));
    vec3 shal = s2l(vec3(0.76, 0.95, 0.87));
    vec3 sandW = s2l(vec3(0.93, 0.91, 0.76));
    vec3 col = mix(deep, mid, smoothstep(3.4, 2.0, dn));
    col = mix(col, shal, smoothstep(2.0, 1.25, dn));
    col = mix(col, sandW, smoothstep(1.3, 1.0, dn) * 0.75);
    // the painted water tile on top (colour-preserving): caustic light, pebble shade
    if (uHasTile > 0.5) {
      vec3 t = texture2D(uTile, vSeaW * ${tileScale.toFixed(4)}).rgb * uTileInv;
      col *= mix(vec3(1.0), t, mix(0.38, 0.9, smoothstep(2.6, 1.2, dn)));
    }
    // a soft broken foam line round each island, and a fainter second line further out (slow drift)
    float n1 = sn(vSeaW * 0.18 + uSeaT * 0.15);
    float foam = smoothstep(0.12, 0.0, abs(dn - 1.07 - 0.03 * sin(uSeaT * 0.8))) * smoothstep(0.2, 0.55, n1);
    foam += 0.45 * smoothstep(0.06, 0.0, abs(dn - 1.32 - 0.04 * sin(uSeaT * 0.6 + 1.0))) * smoothstep(0.45, 0.8, n1);
    col = mix(col, s2l(vec3(1.0, 0.99, 0.96)), clamp(foam, 0.0, 0.85));
    // sea-glass dabs: tiny flat white flecks, sparse, slowly appearing and fading (no glow)
    vec2 cell = floor(vSeaW * 0.12);
    float h = sh1(cell);
    vec2 fp = fract(vSeaW * 0.12) - vec2(0.3 + 0.4 * sh1(cell + 3.1), 0.3 + 0.4 * sh1(cell + 7.7));
    float tw = 0.5 + 0.5 * sin(uSeaT * 1.3 + h * 40.0);
    float dab = step(0.93, h) * smoothstep(0.07, 0.03, length(fp * vec2(1.0, 2.2))) * tw * smoothstep(1.4, 2.4, dn);
    col = mix(col, s2l(vec3(1.0)), dab * 0.8);
    diffuseColor.rgb = col;
  }`,
    );
  };
  m.customProgramCacheKey = () => 'seasky';
  const setTile = (t: { tex: THREE.Texture; inv: THREE.Vector3 }) => ((uTile.value = t.tex), (uInv.value = t.inv), (uHasTile.value = 1));
  return { mat: m, isl, uTime, setTile };
}
