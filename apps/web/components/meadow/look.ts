import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CZ, edgeR, rng } from '@/lib/meadow/world';

/**
 * The meadow's look kit (design/spec/meadow-look.md): the curved-world bend shared by every world material, soft 3-step toon
 * materials, and the procedural pieces (ground, layered cliff, plump trees, bushes, tufts, flowers, cloud puffs, path) — all small
 * canvases made once and low-poly geometry, no post pass.
 */

export const PAL = {
  grass: '#92d248',
  grassL: '#b6e462',
  grassD: '#74bc3e',
  path: '#e8ca7e',
  cliffLip: '#eeaa68',
  cliff1: '#dd8a45',
  cliff2: '#c8753b',
  cliff3: '#a95d2e',
  trunk: '#d79c5e',
  crown: '#5fb257',
  skyTop: '#8cc0f2',
  skyMid: '#c4bdf0',
  skyLow: '#fdd6bd',
  cloud: '#fbf8f4',
  cloudS: '#d6d6f2',
};

/** the globe bend: y -= k * |xz - focus|^2 (the meadow rolls away like a small planet); shared uniforms for every world material */
export const BEND = { uBend: { value: 0.006 }, uFocus: { value: new THREE.Vector2() } };
export const bendY = (x: number, z: number) => -BEND.uBend.value * ((x - BEND.uFocus.value.x) ** 2 + (z - BEND.uFocus.value.y) ** 2);

export function bend<M extends THREE.Material>(m: M, key = ''): M {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uBend = BEND.uBend;
    sh.uniforms.uFocus = BEND.uFocus;
    sh.vertexShader = 'uniform float uBend;\nuniform vec2 uFocus;\n' + sh.vertexShader.replace(
      '#include <project_vertex>',
      `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vec4 bw = modelMatrix * mvPosition;
vec2 bd = bw.xz - uFocus;
bw.y -= uBend * dot(bd, bd);
mvPosition = viewMatrix * bw;
gl_Position = projectionMatrix * mvPosition;`,
    );
  };
  m.customProgramCacheKey = () => 'bend' + key;
  return m;
}

/**
 * Quiet grow-in for small ground details (owner 12/19: tufts, flowers, bushes, small shells popped in): in the vertex shader, each instance
 * scales 0..1 (and rises a little from the ground) by its distance from GROW.uGrowC: full inside uGrowR.x, nothing past uGrowR.y. No CPU
 * work, no new draws, no new triangles; a scene sets the centre (the hero / camera focus) and the band each frame (a band that ends at or
 * inside the scene's own cull radius = no pop at the cull edge). Big landmarks use the brush appear instead (plazaFx). Chains after
 * bend() (it rewrites the bend's mvPosition line), so the ink hull of the same instances grows with them. ?growIn=off.
 */
export const GROW = { uGrowC: { value: new THREE.Vector2(0, 0) }, uGrowR: { value: new THREE.Vector2(1e6, 2e6) }, uGrowRise: { value: 0.35 } };
export const growInOn = () => typeof window === 'undefined' || new URLSearchParams(window.location.search).get('growIn') !== 'off';
/** `band`: this material's own (full, none) radii (a uniform the scene may change); default the shared GROW.uGrowR */
export function growIn<M extends THREE.Material>(m: M, key = '', band?: { value: THREE.Vector2 }): M {
  if (!growInOn()) return m;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uGrowC = GROW.uGrowC;
    sh.uniforms.uGrowR = band ?? GROW.uGrowR;
    sh.uniforms.uGrowRise = GROW.uGrowRise;
    const line = 'vec4 mvPosition = vec4( transformed, 1.0 );';
    if (!sh.vertexShader.includes(line)) return;
    sh.vertexShader = 'uniform vec2 uGrowC;\nuniform vec2 uGrowR;\nuniform float uGrowRise;\n' + sh.vertexShader.replace(
      line,
      `vec4 gO = vec4( 0.0, 0.0, 0.0, 1.0 );
#ifdef USE_INSTANCING
  gO = instanceMatrix * gO;
#endif
gO = modelMatrix * gO;
float gK = 1.0 - smoothstep( uGrowR.x, uGrowR.y, distance( gO.xz, uGrowC ) );
transformed = transformed * gK - vec3( 0.0, ( 1.0 - gK ) * uGrowRise, 0.0 );
${line}`,
    );
  };
  const k0 = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => k0() + 'grow' + key;
  return m;
}

let grad: THREE.DataTexture | null = null;
/** the soft 3-step toon ramp (shadow / mid / light with short soft edges) */
export function toonRamp() {
  if (grad) return grad;
  const v = [128, 128, 128, 128, 140, 180, 196, 200, 204, 230, 255, 255, 255, 255, 255, 255];
  const d = new Uint8Array(v.length * 4);
  v.forEach((x, i) => d.set([x, x, x, 255], i * 4));
  grad = new THREE.DataTexture(d, v.length, 1, THREE.RGBAFormat);
  grad.minFilter = grad.magFilter = THREE.LinearFilter;
  grad.needsUpdate = true;
  return grad;
}
/** the ramp is shared by every toon material of a scene; each scene's teardown disposes it (three keeps a per-renderer entry keyed by the texture, which would otherwise pin the lost WebGL context of every old scene) and the next scene builds a new one */
export function disposeToonRamp() {
  grad?.dispose();
  grad = null;
}
export const toon = (o: THREE.MeshToonMaterialParameters = {}, key = '') => bend(new THREE.MeshToonMaterial({ gradientMap: toonRamp(), ...o }), key);

const col = (h: string) => new THREE.Color(h);

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true, repeat = false) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** the grass pattern: near-white tile with small soft triangles and three-leaf tufts in close greens (multiplied by the patch colour) */
export function grassTex() {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 256);
    const r = rng(5);
    const tri = (x: number, y: number, s: number, rot: number, fill: string) => {
      for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) {
        g.save();
        g.translate(x + ox, y + oy);
        g.rotate(rot);
        g.fillStyle = fill;
        g.beginPath();
        g.moveTo(0, -s);
        g.lineTo(s * 0.9, s * 0.6);
        g.lineTo(-s * 0.9, s * 0.6);
        g.closePath();
        g.fill();
        g.restore();
      }
    };
    // a loose jittered grid of small triangles (two tones), like a printed pattern: low contrast
    for (let n = 0; n < 11; n++) {
      // a small cluster of 4-7 triangles of one tone
      const cx = r() * 256, cy = r() * 256, k = r();
      const fill = k < 0.55 ? 'rgba(240,255,170,1)' : k < 0.85 ? 'rgba(206,236,186,1)' : 'rgba(196,232,214,1)';
      const m = 4 + Math.floor(r() * 4);
      for (let i = 0; i < m; i++) tri(cx + (r() - 0.5) * 60, cy + (r() - 0.5) * 60, 7 + r() * 3, (r() - 0.5) * 0.6, fill);
    }
    // a few three-leaf tufts
    for (let n = 0; n < 3; n++) {
      const x = r() * 256, y = r() * 256;
      for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) {
        g.fillStyle = 'rgba(175,220,175,0.9)';
        for (let k = 0; k < 3; k++) {
          const a = -Math.PI / 2 + (k - 1) * 0.9;
          g.beginPath();
          g.ellipse(x + ox + Math.cos(a) * 4, y + oy + Math.sin(a) * 4, 4.2, 2.4, a, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
  }, true, true);
}

/** a soft round blob (shadows) */
export function blobTex() {
  return canvasTex(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.55, 'rgba(255,255,255,0.8)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
  }, false);
}

/** a puffy cloud: overlapping round lumps, white tops, lavender undersides, soft rim (alpha) */
export function cloudTex() {
  return canvasTex(256, 160, (g) => {
    const r = rng(17);
    const lumps: [number, number, number][] = [];
    for (let i = 0; i < 9; i++) lumps.push([40 + r() * 176, 70 + r() * 40 - Math.sin(((i + 0.5) / 9) * Math.PI) * 26, 26 + r() * 22]);
    lumps.push([128, 105, 60]);
    // shadow layer then light layer offset upward: a soft cel look
    for (const [x, y, s] of lumps) {
      g.fillStyle = PAL.cloudS;
      g.beginPath();
      g.arc(x, y + 4, s, 0, Math.PI * 2);
      g.fill();
    }
    for (const [x, y, s] of lumps) {
      g.fillStyle = PAL.cloud;
      g.beginPath();
      g.arc(x - s * 0.08, y - s * 0.16, s * 0.9, 0, Math.PI * 2);
      g.fill();
    }
    // a soft rounded underside (owner 12/19: the old straight cut read as a cloud sliced off at the bottom): erase below a gentle downward
    // arc in feathered steps, so the cloud's foot curves and melts away (also a clean curve under alphaTest, where it is used)
    g.globalCompositeOperation = 'destination-out';
    const STEPS = 7;
    for (let k = 0; k < STEPS; k++) {
      g.globalAlpha = 1 / (STEPS - k);
      const y0 = 150 - (STEPS - 1 - k) * 3.2;
      g.beginPath();
      g.moveTo(0, 160);
      g.lineTo(0, y0 - 26);
      g.bezierCurveTo(70, y0 + 2, 186, y0 + 2, 256, y0 - 26);
      g.lineTo(256, 160);
      g.closePath();
      g.fill();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  });
}

/** a small banded Jupiter (soft, painted, no glow): the sky disc; paintJupiter is the same painting on any 2D canvas (256 px units) */
export function jupiterTex() {
  return canvasTex(256, 256, paintJupiter);
}
export function paintJupiter(g: CanvasRenderingContext2D) {
  g.save();
  g.beginPath();
  g.arc(128, 128, 120, 0, Math.PI * 2);
  g.clip();
  const bands = ['#f6e6d2', '#efcfae', '#f7e8d6', '#e9c09e', '#f4e1ca', '#e2b494', '#f3e2cd', '#ecc7a6', '#f7eadb'];
  bands.forEach((b, i) => {
    g.fillStyle = b;
    g.fillRect(0, 8 + i * 27, 256, 30);
  });
  g.fillStyle = '#d58b6a';
  g.beginPath();
  g.ellipse(160, 170, 22, 12, 0, 0, Math.PI * 2);
  g.fill();
  // soft shade on the lower right
  const gr = g.createRadialGradient(100, 90, 30, 128, 128, 140);
  gr.addColorStop(0, 'rgba(255,255,255,0.15)');
  gr.addColorStop(1, 'rgba(120,110,170,0.35)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  g.restore();
}

/** a little flower (white petals, warm centre): tinted per instance */
export function flowerTex() {
  return canvasTex(64, 64, (g) => {
    g.translate(32, 32);
    for (let k = 0; k < 5; k++) {
      g.rotate((Math.PI * 2) / 5);
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(0, -12, 8, 11, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#ffd25a';
    g.beginPath();
    g.arc(0, 0, 7, 0, Math.PI * 2);
    g.fill();
  });
}

/** the path's cross-section: sandy dirt fading out with a slightly wavy edge (u across, v along) */
export function pathTex() {
  return canvasTex(64, 256, (g) => {
    const r = rng(3);
    g.fillStyle = PAL.path;
    g.beginPath();
    // the band runs 16 px past the top and bottom (the edge waves repeat every 256 px): the blur below would otherwise fade the fill at
    // the tile's ends, and the repeat showed as a thin dark crease across the path every tile (audit r2, 12/19)
    for (let y = -16; y <= 272; y += 2) g.lineTo(32 - (23 + Math.sin((y / 256) * Math.PI * 4) * 2.5 + Math.sin((y / 256) * Math.PI * 10) * 1.2), y);
    for (let y = 272; y >= -16; y -= 2) g.lineTo(32 + (23 + Math.sin((y / 256) * Math.PI * 6 + 1) * 2.5 + Math.sin((y / 256) * Math.PI * 8) * 1.2), y);
    g.closePath();
    g.filter = 'blur(3px)';
    g.fill();
    g.filter = 'none';
    g.fillStyle = 'rgba(214,180,120,0.55)';
    for (let i = 0; i < 18; i++) {
      g.beginPath();
      g.ellipse(14 + r() * 36, r() * 256, 2.5, 1.6, 0, 0, Math.PI * 2);
      g.fill();
    }
  }, true, true);
}

// ------------------------------------------------------------------------------------------------------------------------------
// geometry
// ------------------------------------------------------------------------------------------------------------------------------

const SEG = 64;
/** the meadow top: a polar grid out to the lobed edge, patch colours in vertex colours, world-space uv for the pattern */
export function groundGeo() {
  const RINGS = 16;
  const pos: number[] = [], uv: number[] = [], colr: number[] = [], idx: number[] = [];
  const cM = col(PAL.grass), cL = col(PAL.grassL), cD = col(PAL.grassD), c = new THREE.Color();
  pos.push(0, 0, CZ);
  uv.push(0, CZ / 6);
  colr.push(cM.r, cM.g, cM.b);
  for (let i = 1; i <= RINGS; i++) {
    const f = Math.pow(i / RINGS, 0.8);
    for (let j = 0; j < SEG; j++) {
      const a = (j / SEG) * Math.PI * 2;
      const r = edgeR(a) * f;
      const x = Math.cos(a) * r, z = CZ + Math.sin(a) * r;
      pos.push(x, 0, z);
      uv.push(x / 6, z / 6);
      // a soft radial tone (light in the middle, deeper green toward the rim) with gentle large patches
      c.copy(cL).lerp(cD, THREE.MathUtils.smoothstep(f, 0.25, 1.0));
      const n = Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.09 - 0.4) + 0.6 * Math.sin((x + z) * 0.05 + 2);
      c.lerp(cM, 0.25 + 0.15 * n);
      colr.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < SEG; j++) idx.push(0, 1 + ((j + 1) % SEG), 1 + j);
  for (let i = 1; i < RINGS; i++)
    for (let j = 0; j < SEG; j++) {
      const a = 1 + (i - 1) * SEG + j, b = 1 + (i - 1) * SEG + ((j + 1) % SEG), c2 = a + SEG, d = b + SEG;
      idx.push(a, b, c2, b, d, c2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** the edge: a rounded grass lip rolling over, then orange-brown earth layers with rounded steps, tapering under the clouds */
export function cliffGeo() {
  // [radial offset, y, colour]
  const P: [number, number, string][] = [
    // the rounded grass lip rolling over the edge
    [0, 0, PAL.grass], [0.38, -0.12, PAL.grass], [0.62, -0.42, PAL.grassD], [0.58, -0.72, '#4e9a36'], [0.36, -0.9, '#4e9a36'],
    // band 1: light clay, a soft bulge, a rounded step in
    [0.3, -0.9, PAL.cliffLip], [0.48, -1.3, PAL.cliffLip], [0.5, -2.0, PAL.cliffLip], [0.36, -2.35, PAL.cliffLip],
    [0.2, -2.38, PAL.cliff1], [0.42, -2.75, PAL.cliff1], [0.45, -3.7, PAL.cliff1], [0.28, -4.05, PAL.cliff1],
    [0.1, -4.08, PAL.cliff2], [0.3, -4.45, PAL.cliff2], [0.26, -5.6, PAL.cliff2], [0.0, -6.0, PAL.cliff2],
    [-0.1, -6.02, PAL.cliff3], [-0.3, -7.2, PAL.cliff3], [-1.6, -8.8, PAL.cliff3], [-5, -11, PAL.cliff3],
  ];

  const pos: number[] = [], colr: number[] = [], idx: number[] = [];
  const c = new THREE.Color();
  for (let j = 0; j <= SEG; j++) {
    const a = (j / SEG) * Math.PI * 2;
    const r0 = edgeR(a);
    // the layers wobble a little round the island (not machined)
    const wob = Math.sin(a * 9 + 1) * 0.25 + Math.sin(a * 14) * 0.15;
    for (const [dr, y, hex] of P) {
      const r = r0 + dr + (y < -1 ? wob : 0);
      pos.push(Math.cos(a) * r, y + (y < -3 ? Math.sin(a * 6) * 0.25 : 0), CZ + Math.sin(a) * r);
      c.set(hex);
      colr.push(c.r, c.g, c.b);
    }
  }
  const n = P.length;
  for (let j = 0; j < SEG; j++)
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = (j + 1) * n + i;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** a round lump with smooth normals and a gentle bumpy surface (cauliflower-ish), w x h x w */
export function lump(r: number, x: number, y: number, z: number, seed: number, detail = 1) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(r, detail).deleteAttribute('normal').deleteAttribute('uv'));
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + 0.07 * Math.sin(v.x * 5.1 + seed) * Math.sin(v.y * 4.3 + seed * 2) * Math.sin(v.z * 4.7 - seed);
    v.multiplyScalar(k);
    v.y *= 0.86;
    p.setXYZ(i, v.x + x, v.y + y, v.z + z);
  }
  g.computeVertexNormals();
  return g;
}

/** a plump crown: 5-6 round leaf lumps clustered (unit tree height = 1; the crown sits from ~0.42 to 1) */
export function crownGeo(seed: number) {
  const r = rng(seed);
  const parts = [lump(0.26, 0, 0.7, 0, seed, 1)];
  const n = 5;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + r() * 0.4;
    parts.push(lump(0.17 + r() * 0.04, Math.cos(a) * 0.25, 0.57 + r() * 0.12, Math.sin(a) * 0.25, seed + k + 1));
  }
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.7 + r() * 0.4;
    parts.push(lump(0.13 + r() * 0.03, Math.cos(a) * 0.13, 0.82 + r() * 0.06, Math.sin(a) * 0.13, seed + k + 20));
  }
  parts.push(lump(0.13, 0, 0.95, 0, seed + 9));
  return shadeUnder(plushNormals(mergeGeometries(parts.map((p) => p.toNonIndexed())), 0, 0.72, 0, 0.65));
}

/** the far LOD of a crown: the same silhouette from 5 bigger lumps (~40 % of the triangles) */
export function crownGeoLo(seed: number) {
  const r = rng(seed);
  const parts = [lump(0.3, 0, 0.72, 0, seed, 1)];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + r() * 0.4;
    parts.push(lump(0.2, Math.cos(a) * 0.22, 0.6 + r() * 0.08, Math.sin(a) * 0.22, seed + k + 1));
  }
  return shadeUnder(plushNormals(mergeGeometries(parts.map((p) => p.toNonIndexed())), 0, 0.72, 0, 0.65));
}

/**
 * see-through for things between the camera and the player: an instanced float `aFade` (0 = solid .. 1 = gone) or, for a single mesh,
 * the uniform `uFade`, dissolves the surface with a 4x4 ordered dither (no transparency sorting, no extra draw)
 */
export function fadeable<M extends THREE.Material>(m: M, instanced: boolean, key = ''): M & { userData: { fade?: { value: number } } } {
  const prev = m.onBeforeCompile;
  const u = { value: 0 };
  (m.userData as { fade?: { value: number } }).fade = u;
  m.transparent = true;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uFade = u;
    sh.vertexShader = (instanced ? 'attribute float aFade;\n' : 'uniform float uFade;\n') + 'varying float vFade;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = ' + (instanced ? 'aFade' : 'uFade') + ';');
    // a smooth alpha fade (the R111 4x4 dither read as screen noise at dpr 1); the material is drawn in the transparent pass
    sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a *= 1.0 - vFade * 0.82;');
  };
  const k0 = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => k0() + 'fade' + (instanced ? 'i' : 'u') + key;
  return m as M & { userData: { fade?: { value: number } } };
}


/** vertex colours that darken the undersides of round lumps a little (a cheap baked occlusion: lumps read as lumps) */
export function shadeUnder(g: THREE.BufferGeometry, lo = 0.72) {
  const n = g.attributes.normal as THREE.BufferAttribute;
  const c = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const y = n.getY(i);
    // undersides darker and a little cooler, tops a little warmer (multiplied by the crown colour)
    const k = THREE.MathUtils.smoothstep(y, -0.7, 0.75);
    c.set([lo + (1 - lo) * k, lo + 0.04 + (0.96 - lo) * k, Math.min(1, lo + 0.12) + (0.78 - lo - 0.12) * k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

/** a clean trunk with a flared base and soft roots (unit tree height) */
export function trunkGeo() {
  const prof: THREE.Vector2[] = [];
  const pts: [number, number][] = [[0.13, 0], [0.105, 0.025], [0.082, 0.08], [0.068, 0.2], [0.062, 0.4], [0.058, 0.55], [0, 0.56]];
  for (const [x, y] of pts) prof.push(new THREE.Vector2(x, y));
  const lathe = new THREE.LatheGeometry(prof, 9);
  lathe.deleteAttribute('uv');
  const roots: THREE.BufferGeometry[] = [lathe];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    const s = new THREE.SphereGeometry(0.045, 6, 3);
    s.deleteAttribute('uv');
    s.scale(2.9, 0.9, 1.25);
    s.rotateY(-a);
    s.translate(Math.cos(a) * 0.1, 0.02, Math.sin(a) * 0.1);
    roots.push(s);
  }
  return mergeGeometries(roots.map((g) => g.toNonIndexed()));
}

/** a plump bush: 3-4 round balls (unit = about 1 wide) */
export function bushGeo() {
  const parts = [lump(0.52, 0, 0.4, 0, 1), lump(0.4, 0.48, 0.3, 0.12, 2), lump(0.38, -0.45, 0.28, 0.14, 3)];
  return shadeUnder(plushNormals(mergeGeometries(parts.map((p) => p.toNonIndexed())), 0, 0.2, 0.1, 0.6), 0.52);
}

/** a short grass tuft: three bent blades */
export function tuftGeo() {
  const pos: number[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI + 0.3;
    const lean = (k - 1) * 0.18;
    const cx = Math.cos(a), cz = Math.sin(a);
    const w = 0.11;
    pos.push(-cx * w, 0, -cz * w, cx * w, 0, cz * w, lean * 1.6, 0.26 + (k === 1 ? 0.07 : 0), lean * 0.4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  // blades read lit from above: point the normals up
  const nrm = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0.3);
  return g;
}

/** the path ribbon along a smooth curve through the points (v along the length, u across), lying just above the grass */
export function pathGeo(points: [number, number][], width = 3) {
  const curve0 = 0;
  void curve0;
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.35);
  const N = 90;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const len = curve.getLength();
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const p = curve.getPointAt(t), d = curve.getTangentAt(t);
    const w = (width / 2) * (1 + 0.18 * Math.sin(t * 17));
    const nx = -d.z, nz = d.x;
    pos.push(p.x + nx * w, 0.04, p.z + nz * w, p.x - nx * w, 0.04, p.z - nz * w);
    uv.push(0, (t * len) / 6, 1, (t * len) / 6);
    if (i < N) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** a puffy cloud cluster: 4-5 round lumps on a flat-ish base (unit ~ 2 wide), undersides shaded lavender by vertex colour */
export function cloudGeo(seed: number) {
  const r = rng(seed);
  const parts = [lump(0.62, 0, 0.1, 0, seed, 1)];
  for (let k = 0; k < 2; k++) {
    const a = (k / 2) * Math.PI * 2 + r();
    parts.push(lump(0.5 + r() * 0.15, Math.cos(a) * 0.6, r() * 0.15 - 0.05, Math.sin(a) * 0.45, seed + k + 1));
  }
  const g = plushNormals(mergeGeometries(parts.map((p) => p.toNonIndexed())), 0, -0.1, 0, 0.6);
  const n = g.attributes.normal as THREE.BufferAttribute;
  const c = new Float32Array(n.count * 3);
  const top = new THREE.Color('#ffffff'), low = new THREE.Color('#d8d4f6'), t = new THREE.Color();
  for (let i = 0; i < n.count; i++) {
    t.copy(low).lerp(top, THREE.MathUtils.smoothstep(n.getY(i), -0.5, 0.35));
    c.set([t.r, t.g, t.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

/** a leafy grass tuft (5-7 rounded leaves fanning up, two greens), painted once; drawn as small camera-tilted cards */
export function tuftTex() {
  return canvasTex(128, 128, (g) => {
    const leaf = (a: number, len: number, w: number, col: string) => {
      g.save();
      g.translate(64, 120);
      g.rotate(a);
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(-w, -len * 0.35, -w * 0.6, -len * 0.85, 0, -len);
      g.bezierCurveTo(w * 0.6, -len * 0.85, w, -len * 0.35, 0, 0);
      g.fill();
      g.restore();
    };
    const L: [number, number, number][] = [[-0.95, 62, 15], [0.95, 60, 15], [-0.5, 86, 17], [0.5, 84, 17], [-0.12, 100, 18], [0.18, 92, 17]];
    for (const [a, l, w] of L) leaf(a, l, w, '#3e9a4e');
    for (const [a, l, w] of L) leaf(a * 0.96, l * 0.9, w * 0.55, '#4fb05a');
  });
}

/** plush shading: bend each vertex normal toward the direction from a centre (the whole cluster shades like one soft ball) */
export function plushNormals(g: THREE.BufferGeometry, cx: number, cy: number, cz: number, k = 0.7) {
  const p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute;
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    a.set(p.getX(i) - cx, (p.getY(i) - cy) * 1.15, p.getZ(i) - cz).normalize();
    b.fromBufferAttribute(n, i).lerp(a, k).normalize();
    n.setXYZ(i, b.x, b.y, b.z);
  }
  return g;
}

/** leafy dapple on round foliage: a cheap 3D scallop pattern in object space (lighter leaf clumps, darker gaps), no texture */
export function leafy<M extends THREE.Material>(m: M, freq = 9, key = ''): M {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    sh.vertexShader = 'varying vec3 vLeafP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeafP = position;');
    sh.fragmentShader = 'varying vec3 vLeafP;\n' + sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  { vec3 q = vLeafP * ${freq.toFixed(1)};
    float f = sin(q.x + 1.7 * sin(q.y * 0.7)) * sin(q.y * 1.1 + 1.3) * sin(q.z + 2.1 + 1.3 * sin(q.x * 0.6));
    float d = smoothstep(-0.15, 0.45, f);
    diffuseColor.rgb *= mix(vec3(0.84, 0.88, 0.92), vec3(1.07, 1.07, 0.98), d); }`,
    );
    prev?.call(m, sh, r);
  };
  const k0 = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => k0() + 'leafy' + key;
  return m;
}
