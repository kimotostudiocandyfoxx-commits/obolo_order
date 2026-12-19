import * as THREE from 'three';
import { C, canvas, leaf, blossom, rng, stroke, tex } from './paint';

/**
 * The richer painted pass for the tree rooms (My Tree and the oshi rooms, owner 12/19: "flat single colours look cheap"):
 * gouache brush strokes that follow a soft flow (the Van Gogh scene wipe's feel), painted wood grain, moss, knots, flat light shafts and
 * warm-brown ink rim lines. Everything is painted once into the existing canvases (no extra textures for the shell, no extra draws);
 * the dais and the rail get one small texture each (they were vertex colour only). `?roomlook=flat` keeps the old flat paint.
 */
export const RICH = typeof window === 'undefined' || new URLSearchParams(window.location.search).get('roomlook') !== 'flat';
export const INK = '#5b3a22';

/** many short tapered strokes whose angle follows a smooth flow field (angle(x, y) in radians); light and dark of the base, low alpha */
export function brushFlow(g: CanvasRenderingContext2D, W: number, H: number, o: { n: number; seed: number; len: [number, number]; wid: [number, number]; angle: (x: number, y: number) => number; light: string; dark: string; a?: number; x0?: number; y0?: number }) {
  const R = rng(o.seed);
  const a = o.a ?? 0.16;
  for (let i = 0; i < o.n; i++) {
    const x = (o.x0 ?? 0) + R() * W, y = (o.y0 ?? 0) + R() * H;
    const len = o.len[0] + R() * (o.len[1] - o.len[0]), wid = o.wid[0] + R() * (o.wid[1] - o.wid[0]);
    const col = R() > 0.5 ? o.light : o.dark;
    stroke(g, x, y, len, wid, o.angle(x, y) + (R() - 0.5) * 0.25, col, a * (0.6 + R() * 0.8));
    // a thin bristle line inside some strokes (the gouache drag)
    if (R() > 0.6) stroke(g, x + 1.5, y - 1, len * 0.8, Math.max(1, wid * 0.22), o.angle(x, y), col, a * 0.9);
  }
}
/** a wobbly warm-brown ink line along points (never black; two passes, the second thinner and lighter) */
export function inkLine(g: CanvasRenderingContext2D, pts: [number, number][], w: number, seed = 1, col = INK, close = false) {
  const R = rng(seed);
  g.save();
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = col;
  for (let p = 0; p < 2; p++) {
    g.globalAlpha = p ? 0.35 : 0.85;
    g.lineWidth = w * (p ? 0.5 : 1);
    g.beginPath();
    pts.forEach(([x, y], i) => {
      const jx = (R() - 0.5) * w * 0.5, jy = (R() - 0.5) * w * 0.5;
      if (i) g.lineTo(x + jx, y + jy);
      else g.moveTo(x + jx, y + jy);
    });
    if (close) g.closePath();
    g.stroke();
  }
  g.restore();
}
/** a horizontal ink line across the whole width (wraps: tiles seamlessly) */
export function inkRow(g: CanvasRenderingContext2D, W: number, y: number, w: number, seed: number, amp = 1.5) {
  const pts: [number, number][] = [];
  for (let x = -8; x <= W + 8; x += 24) pts.push([x, y + Math.sin(x * 0.05 + seed) * amp]);
  inkLine(g, pts, w, seed);
}
/** a painted knot: a dark oval with an ink ring and a light lip */
export function knot(g: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number) {
  g.fillStyle = 'rgba(105,58,24,.55)';
  g.beginPath();
  g.ellipse(x, y, s * 0.6, s, 0, 0, Math.PI * 2);
  g.fill();
  const pts: [number, number][] = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return [x + Math.cos(a) * s * 0.75, y + Math.sin(a) * s * 1.2]; });
  inkLine(g, pts, Math.max(1.5, s * 0.22), seed, INK, true);
  stroke(g, x - s * 0.2, y - s * 0.5, s * 0.9, s * 0.25, -1.2, 'rgba(255,226,170,.45)');
}
/** a soft moss patch: overlapping green dabs with a few light tips */
export function moss(g: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number) {
  const R = rng(seed);
  for (let i = 0; i < 18; i++) stroke(g, x + (R() - 0.5) * s * 2, y + (R() - 0.5) * s * 0.7, s * (0.35 + R() * 0.4), s * 0.2, (R() - 0.5) * 0.8, [C.leaf2, C.leaf1, '#5d8f3a'][i % 3], 0.85);
  for (let i = 0; i < 6; i++) stroke(g, x + (R() - 0.5) * s * 1.6, y - s * 0.2 + (R() - 0.5) * s * 0.4, s * 0.25, s * 0.08, (R() - 0.5) * 0.6, C.leaf3, 0.9);
}
/** flat painted light shafts (no glow): pale translucent bands from the top, slanted */
export function shafts(g: CanvasRenderingContext2D, W: number, H: number, seed: number, n = 2, col = 'rgba(255,236,196,0.11)') {
  const R = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = (i + 0.3 + R() * 0.4) * (W / n), w = 50 + R() * 70, sl = 120 + R() * 80;
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + w, 0);
    g.lineTo(x + w + sl, H);
    g.lineTo(x + sl - w * 0.4, H);
    g.closePath();
    g.fill();
  }
}
/** a vertical vignette band (darker at the top and bottom of a tile) */
export function vignetteY(g: CanvasRenderingContext2D, W: number, H: number, top = 0.28, bot = 0.24) {
  const v = g.createLinearGradient(0, 0, 0, H);
  v.addColorStop(0, `rgba(70,36,14,${top})`);
  v.addColorStop(0.22, 'rgba(70,36,14,0)');
  v.addColorStop(0.8, 'rgba(70,36,14,0)');
  v.addColorStop(1, `rgba(70,36,14,${bot})`);
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
}

/** the dais (lathe uv: u round, v along the profile bottom -> top: 0 underside, 0.2-0.6 the wooden rim, 0.6-1 the mossy top) */
export function daisTex() {
  const W = 1024, H = 256;
  const [c, g] = canvas(W, H);
  const yOf = (v: number) => H * (1 - v);
  // underside: dark wood
  g.fillStyle = '#7d4a26';
  g.fillRect(0, yOf(0.2), W, H - yOf(0.2));
  // the rim: honey wood with horizontal grain
  const rim = g.createLinearGradient(0, yOf(0.62), 0, yOf(0.2));
  rim.addColorStop(0, '#d79c5e');
  rim.addColorStop(0.5, '#c48549');
  rim.addColorStop(1, '#9a5f33');
  g.fillStyle = rim;
  g.fillRect(0, yOf(0.62), W, yOf(0.2) - yOf(0.62));
  brushFlow(g, W, yOf(0.2) - yOf(0.62), { n: 160, seed: 3, len: [40, 120], wid: [3, 7], angle: () => 0, light: 'rgba(255,226,170,1)', dark: 'rgba(110,60,25,1)', a: 0.22, y0: yOf(0.62) });
  for (let i = 0; i < 9; i++) knot(g, (i + 0.5) * (W / 9), yOf(0.42), 6, 40 + i);
  // the top: moss green with brushy swirls and small flowers
  const top = g.createLinearGradient(0, 0, 0, yOf(0.62));
  top.addColorStop(0, '#a7d86e');
  top.addColorStop(1, '#79b54e');
  g.fillStyle = top;
  g.fillRect(0, 0, W, yOf(0.62));
  brushFlow(g, W, yOf(0.62), { n: 260, seed: 7, len: [14, 34], wid: [4, 9], angle: (x) => Math.sin(x * 0.02) * 0.9, light: 'rgba(214,240,150,1)', dark: 'rgba(70,130,55,1)', a: 0.35 });
  const R = rng(5);
  for (let i = 0; i < 26; i++) blossom(g, R() * W, R() * yOf(0.66), 4 + R() * 3, R() > 0.5 ? '#fff4ea' : C.pink, '#f2c95a', R() * 6);
  // moss lip hanging over the rim, then the ink rim lines
  for (let x = 0; x < W; x += 38) moss(g, x + 10, yOf(0.62), 12, 90 + x);
  inkRow(g, W, yOf(0.64), 4, 11, 2.5);
  inkRow(g, W, yOf(0.21), 3.5, 13);
  return tex(c, { repeat: true });
}
/** the thin rail ring (torus uv: u round the ring, v round the tube): gold wood, an ink edge on the outside, a light bead on top */
export function railTex() {
  const W = 512, H = 64;
  const [c, g] = canvas(W, H);
  g.fillStyle = C.gold;
  g.fillRect(0, 0, W, H);
  brushFlow(g, W, H, { n: 90, seed: 21, len: [30, 80], wid: [2, 5], angle: () => 0, light: 'rgba(255,236,180,1)', dark: 'rgba(140,90,30,1)', a: 0.3 });
  g.fillStyle = 'rgba(255,240,200,.6)';
  g.fillRect(0, H * 0.42, W, H * 0.14);
  inkRow(g, W, H * 0.04, 4, 3, 0.6);
  inkRow(g, W, H * 0.96, 4, 4, 0.6);
  return tex(c, { repeat: true });
}

/**
 * ink rims on a MeshBasicMaterial (the trees' outline look without a hull draw): where the surface turns away from the camera, the colour
 * goes to warm-brown ink. Works with instancing; costs one dot product per pixel.
 */
export function inkRim<M extends THREE.MeshBasicMaterial>(m: M, w = 0.62, k = 0.85, col = INK): M {
  if (!RICH) return m;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uInk = { value: new THREE.Color(col) };
    sh.uniforms.uInkW = { value: w };
    sh.uniforms.uInkK = { value: k };
    sh.vertexShader = 'varying vec3 vInkN;\nvarying vec3 vInkV;\n' + sh.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
  { vec3 n0 = normal;
  #ifdef USE_INSTANCING
    n0 = mat3(instanceMatrix) * n0;
  #endif
    vInkN = normalize(normalMatrix * n0); vInkV = normalize(-mvPosition.xyz); }`,
    );
    sh.fragmentShader = 'uniform vec3 uInk;\nuniform float uInkW;\nuniform float uInkK;\nvarying vec3 vInkN;\nvarying vec3 vInkV;\n' + sh.fragmentShader.replace(
      '#include <dithering_fragment>',
      `#include <dithering_fragment>
  { float rr = 1.0 - abs(dot(normalize(vInkN), normalize(vInkV)));
    float ink = smoothstep(uInkW, uInkW + 0.1, rr);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, uInk, ink * uInkK); }`,
    );
  };
  const k0 = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => k0() + 'inkrim';
  return m;
}
