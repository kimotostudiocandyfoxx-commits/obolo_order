import * as THREE from 'three';
import { FRAME_GEO } from '@/components/frame/frameGeometry';
import { THEMES, themeOf, type FrameTheme } from '@/components/frame/themes';
import { wingTex } from './paint';
import { planetTheme } from '@/lib/planet/current';

/**
 * THE SWAP POINT for the look of a displayed work (one file): the frame geometry (a 1 x 1 mat quad + two wing quads, parts 0 / 1 / 2),
 * the vertex shader (ring / window pose from per-instance slot floats, front +15 %, back faded, wing flap, edit wiggle) and the fragment
 * shader. It draws the SHARED WINGED FRAME KIT (components/frame, design/spec/winged-frame.md) in WebGL: the theme's generated wooden
 * ring art over the picture (hole = theme.hole of D) and its painted wing art, placed by FRAME_GEO (root, rest tilt) and flapped round the
 * root like the DOM kit (rotate -16 .. +7 deg about the rest tilt). Square (the shared setting) = the picture in a rounded square with a
 * drawn wood ring. Until the art has loaded the round frame is drawn procedurally (no wings).
 */
/** the current planet's frame kit (read when used: the page sets the planet before the scene mounts) */
const kit = () => themeOf(planetTheme());
/** the wing art: the planet's own, or (a drawn placeholder theme) the template's white feathers */
const wingKit = () => (kit().art.wing ? kit() : THEMES.jupiter);
/**
 * the figure-8 (SaleLayer variant b) in ring diameters, y up, centred on the whole figure: the DOM kit puts the upper ring (0.68 D) at
 * 0.38 D and the lower one (0.48 D) at 0.88 D from the top; the figure spans 0.04 .. 1.12 D, so its centre is 0.58 D
 */
/** the front title plate's top under a figure-8, from the slot centre in ring diameters: on the lower ring's lower edge */
export const SALE_PLATE_Y = 0.47;
export const SALE8 = { du: 0.68, dl: 0.48, uy: 0.58 - 0.38, ly: 0.58 - 0.88, h: 1.08, wx: 0.3, wk: 1.12 };
const KW = (() => {
  const g = FRAME_GEO.wing;
  const KIT = wingKit();
  const ah = g.h * 0.84, aw = ah * (KIT.art.wingAspect ?? 0.8);
  const [ru, rv] = KIT.art.wingRoot ?? [0.9, 0.8];
  return { aw, ah, ru, rv, rx: g.rootX, ry: -g.rootY, ang: KIT.art.wingAng ?? g.angle };
})();
/** the kit's art as textures (ring, wing); `onLoad` fires when both are ready */
export function loadFrameArt(onLoad: (ring: THREE.Texture, wing: THREE.Texture) => void) {
  const L = new THREE.TextureLoader();
  const t = (url: string) => new Promise<THREE.Texture>((res, rej) => L.load(url, (x) => ((x.colorSpace = THREE.SRGBColorSpace), (x.anisotropy = 4), res(x)), undefined, rej));
  const KIT = kit();
  // a planet without frame art yet (PlanetKit placeholder): its ring drawn from the theme (palette + decoration, like the DOM kit), the
  // template's wing art; Jupiter: its generated art as before
  const ring = KIT.art.frame ? t(KIT.art.frame) : Promise.resolve(drawnRingTex(KIT));
  const wing = wingKit().art.wing;
  if (!wing) return;
  void Promise.all([ring, t(wing)]).then(([r, w]) => onLoad(r, w)).catch(() => undefined);
}
/** a theme's ring painted on a canvas (the round kit's 'ring art' for themes that have none): the hole is clear */
export function drawnRingTex(th: FrameTheme): THREE.Texture {
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const C = S / 2, rIn = th.hole * S - 2, rOut = S * 0.488;
  const gr = g.createLinearGradient(0, 0, S, S);
  th.ring.palette.forEach((col, i) => gr.addColorStop([0, 0.35, 0.7, 1][i], col));
  g.beginPath();
  g.arc(C, C, rOut, 0, Math.PI * 2);
  g.arc(C, C, rIn, 0, Math.PI * 2, true);
  g.fillStyle = gr;
  g.fill('evenodd');
  const mid = (rIn + rOut) / 2, band = rOut - rIn;
  const spokes = (n: number, len: number, w: number, col: string) => {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      g.beginPath();
      g.moveTo(C + Math.cos(a) * (mid - len / 2), C + Math.sin(a) * (mid - len / 2));
      g.lineTo(C + Math.cos(a) * (mid + len / 2), C + Math.sin(a) * (mid + len / 2));
      g.stroke();
    }
  };
  const k = th.ring.kind;
  if (k === 'vinyl') for (const f of [0.3, 0.55, 0.8]) (g.strokeStyle = 'rgba(120,125,150,.6)'), (g.lineWidth = 1.5), g.beginPath(), g.arc(C, C, rIn + band * f, 0, Math.PI * 2), g.stroke();
  if (k === 'film') spokes(20, band * 0.35, band * 0.16, '#e8d9c4');
  if (k === 'sign') spokes(16, 2, band * 0.18, '#f7fcff');
  if (k === 'record') (g.strokeStyle = '#fff3c8'), (g.lineWidth = 3), g.beginPath(), g.arc(C, C, rOut - 4, 0, Math.PI * 2), g.stroke();
  if (k === 'book') (g.strokeStyle = '#f0dfc0'), (g.lineWidth = 5), g.setLineDash([7, 5]), g.beginPath(), g.arc(C, C, rOut - 5, 0, Math.PI * 2), g.stroke(), g.setLineDash([]);
  if (k === 'shell') spokes(30, band * 0.6, 3, th.ring.palette[2]);
  if (k === 'dial') spokes(36, band * 0.3, 2.6, '#fff1e4');
  // the dark edges, as the DOM kit
  g.strokeStyle = th.ring.edge;
  g.globalAlpha = 0.6;
  g.lineWidth = 4;
  g.beginPath();
  g.arc(C, C, rIn + 1, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 3;
  g.beginPath();
  g.arc(C, C, rOut - 1.5, 0, Math.PI * 2);
  g.stroke();
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
export const kitHole = () => kit().hole;
/** the picture's fit in the hole for the room shader (uFit: 1 cover, 0.7071 contain) and the label colour round a contained picture (linear) */
export const kitFit = () => (kit().fit === 'contain' ? Math.SQRT1_2 : 1);
export const kitHoleBg = () => new THREE.Color(kit().holeBg ?? '#fff0e6');
export const frameWingTex = wingTex;

export const frameVS = /* glsl */ `
attribute float part;
attribute float aSlot;
attribute float aCell;
attribute float aVis;
attribute float aPhase;
attribute vec4 aFly;
attribute float aSale;
uniform float uRot;
uniform float uTime;
uniform float uY;
uniform float uR;
uniform float uS;
uniform float uStep;
uniform float uWin;
uniform float uWiggle;
varying vec2 vUv;
varying float vPart;
varying float vFade;
varying float vCell;
varying float vFront;
varying float vFace;
varying float vSale;
varying vec2 vLocal;
void main() {
  float d = mod(aSlot - uRot + uS * 0.5, uS) - uS * 0.5;
  float th = d * uStep;
  float c = cos(th);
  float front = smoothstep(0.8, 1.0, c);
  // the window layout: works beyond +-uWin fade and shrink away (a closed ring has uWin = 99)
  float show = smoothstep(uWin + 0.75, uWin - 0.25, abs(d));
  float sc = (1.0 + 0.15 * front) * (0.8 + 0.2 * (c * 0.5 + 0.5)) * (0.55 + 0.45 * show);
  float yaw = th * 0.55;
  float bob = 0.05 * sin(uTime * 1.3 + aPhase);
  vec3 base = vec3(sin(th) * uR, uY + bob, cos(th) * uR);
  float fade = min(1.0, (1.0 - c) * 0.3 + (1.0 - show) * 0.6);
  sc *= step(0.01, show + aFly.w);
  float fw = aFly.w;
  base = mix(base, aFly.xyz, fw);
  yaw = mix(yaw, 0.0, fw);
  sc = mix(sc, 0.62, fw) * aVis;
  fade *= 1.0 - fw;
  vec3 p = position;
  // FOR SALE (variant b, the figure-8 of the frame kit, lib/work/sale.ts saleFrameOf): the mat quad grows to the figure's height
  // (SALE8.h, centred), the wings follow the upper ring (smaller, raised)
  vSale = aSale;
  vLocal = p.xy;
  if (aSale > 0.5 && part < 0.5) { p.y *= ${SALE8.h.toFixed(3)}; vLocal = p.xy; }
  if (part > 0.5) {
    // the kit's wing: rotate round its root in the frame's plane (like the DOM kit), the tip tucked a little behind
    float side = part < 1.5 ? -1.0 : 1.0;
    vec2 root = vec2(side * ${KW.rx.toFixed(3)}, ${KW.ry.toFixed(3)});
    float flap = 0.5 + 0.5 * sin(uTime * (3.5 + 8.0 * fw) + aPhase);
    float a = -side * radians(${KW.ang.toFixed(1)} + mix(16.0, -7.0, flap));
    vec2 v = p.xy - root;
    p.xy = root + vec2(cos(a) * v.x - sin(a) * v.y, sin(a) * v.x + cos(a) * v.y);
    p.z = -0.02 - length(v) * 0.12 * flap;
    // the figure-8: the wings sit on the UPPER ring's sides, a little bigger (the DOM kit's wingFit: root 0.3 D out, k 1.12)
    if (aSale > 0.5) p.xy = (p.xy - root) * ${SALE8.wk.toFixed(3)} + vec2(side * ${SALE8.wx.toFixed(3)}, ${SALE8.uy.toFixed(3)} + root.y * ${SALE8.wk.toFixed(3)});
  }
  // edit mode: every frame wiggles a little (like icons waiting to be moved)
  float wz = uWiggle * 0.05 * sin(uTime * 17.0 + aPhase * 3.0);
  p.xy = vec2(cos(wz) * p.x - sin(wz) * p.y, sin(wz) * p.x + cos(wz) * p.y);
  p *= sc * 1.22;
  float cy = cos(yaw), sy = sin(yaw);
  p = vec3(cy * p.x + sy * p.z, p.y, -sy * p.x + cy * p.z) + base;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  vUv = uv;
  vPart = part;
  vFade = fade;
  vCell = aCell;
  vFront = front * (1.0 - fw);
  // how squarely the frame faces the camera (wings seen edge-on would read as long white blades: they fade out)
  vec3 nrm = vec3(sin(yaw), 0.0, cos(yaw));
  vFace = abs(dot(nrm, normalize(cameraPosition - base)));
}`;
export const frameFS = /* glsl */ `
uniform sampler2D uAtlas;
uniform sampler2D uRingArt;
uniform sampler2D uWingArt;
uniform float uArt;
uniform float uHole;
// 1 = the picture fills the hole (cover); 0.7071 = the whole picture inside the circle (contain: Mercury's jackets), uHoleBg round it
uniform float uFit;
uniform vec3 uHoleBg;
uniform sampler2D uWing;
uniform vec3 uHaze;
uniform float uHasAtlas;
uniform float uDim;
uniform float uShape;
uniform sampler2D uEight;
varying float vSale;
varying vec2 vLocal;
varying vec2 vUv;
varying float vPart;
varying float vFade;
varying float vCell;
varying float vFront;
varying float vFace;
vec3 s2l(vec3 c) { return pow(c, vec3(2.2)); }
float sdRR(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec3 col;
  float a = 1.0;
  if (vPart < 0.5 && vSale > 0.5) {
    // FOR SALE: the figure-8 (frame kit variant b): an upper ring with the teaser crop (the atlas cell holds the crop), a smaller lower
    // ring with the coin 8 over it; the theme's ring art on both (or a painted wood ring until it has loaded); round in either shape setting
    vec2 cuv0 = vec2(mod(vCell, 4.0), 3.0 - floor(vCell / 4.0));
    vec2 cu = vec2(0.0, ${SALE8.uy.toFixed(3)}), cl = vec2(0.0, ${SALE8.ly.toFixed(3)});
    float ru = ${(SALE8.du / 2).toFixed(3)}, rl = ${(SALE8.dl / 2).toFixed(3)};
    a = 0.0;
    col = vec3(0.0);
    for (int k = 0; k < 2; k++) {
      vec2 c = k == 0 ? cu : cl;
      float rr = k == 0 ? ru : rl;
      vec2 ql = (vLocal - c) / (rr * 2.0);
      float r = length(ql);
      if (r > 0.5) continue;
      vec4 ring = uArt > 0.5 ? texture2D(uRingArt, ql + 0.5) : vec4(s2l(vec3(0.83, 0.6, 0.29)) * (0.85 + 0.25 * noise(vec2(atan(ql.y, ql.x) * 14.0, r * 40.0))), smoothstep(uHole - 0.01, uHole + 0.01, r) * (1.0 - smoothstep(0.48, 0.5, r)));
      float inHole = 1.0 - smoothstep(uHole - 0.004, uHole + 0.004, r);
      vec2 iuv = clamp(ql / (uHole * 2.0) + 0.5, 0.002, 0.998);
      vec3 img = k == 0 ? mix(s2l(vec3(0.93, 0.87, 0.76)), texture2D(uAtlas, (cuv0 + iuv) / 4.0).rgb, uHasAtlas) : texture2D(uEight, iuv).rgb;
      img *= 0.7 + 0.3 * smoothstep(uHole, uHole - 0.08, r);
      float ak = max(ring.a, inHole);
      vec3 ck = mix(img, ring.rgb, ring.a);
      // the lower ring is drawn over the upper one (as the DOM kit stacks them)
      col = k == 0 ? ck : mix(col, ck, step(0.03, ak));
      a = max(a, ak);
    }
    if (a < 0.03) discard;
  } else if (vPart < 0.5) {
    vec2 q = vUv - 0.5;
    vec2 cuv0 = vec2(mod(vCell, 4.0), 3.0 - floor(vCell / 4.0));
    if (uShape < 0.5 && uArt > 0.5) {
      // ROUND with the kit: the picture in the hole (soft inner shadow), the generated wooden ring over it
      float r = length(q);
      vec4 ring = texture2D(uRingArt, vUv);
      float inHole = 1.0 - smoothstep(uHole - 0.004, uHole + 0.004, r);
      vec2 iuv0 = q / (uHole * 2.0 * uFit) + 0.5;
      vec2 iuv = clamp(iuv0, 0.002, 0.998);
      vec3 img = mix(s2l(vec3(0.93, 0.87, 0.76)), texture2D(uAtlas, (cuv0 + iuv) / 4.0).rgb, uHasAtlas);
      if (uFit < 0.99 && (iuv0.x < 0.0 || iuv0.x > 1.0 || iuv0.y < 0.0 || iuv0.y > 1.0)) img = uHoleBg;
      img *= 0.66 + 0.34 * smoothstep(uHole, uHole - 0.08, r);
      a = max(ring.a, inHole);
      if (a < 0.03) discard;
      col = mix(img, ring.rgb, ring.a);
    } else if (uShape < 0.5) {
      // ROUND (procedural, until the kit art has loaded): a hand-painted wood-gold brush ring, a thin cream mat, the work cut to a circle
      float r = length(q);
      float ang = atan(q.y, q.x);
      float wob = (noise(vec2(ang * 2.6 + vCell, 1.7)) - 0.5) * 0.024;
      float d = r - 0.488 - wob;
      a = 1.0 - smoothstep(-0.006, 0.006, d);
      if (a < 0.02) discard;
      float lit = clamp(0.5 + (-q.x + q.y) * 1.1, 0.0, 1.0);
      vec3 rim = mix(s2l(vec3(0.66, 0.40, 0.20)), s2l(vec3(0.96, 0.74, 0.42)), lit);
      // brush streaks running round the ring, a dry-brush break here and there
      float streak = noise(vec2(ang * 16.0 + vCell, r * 46.0));
      rim *= 0.86 + 0.24 * streak;
      rim = mix(rim, s2l(vec3(1.0, 0.88, 0.62)), vFront * 0.25 * lit);
      rim = mix(rim, s2l(vec3(0.40, 0.24, 0.12)), smoothstep(-0.022, -0.003, d));
      col = rim;
      float dm = r - 0.418 - wob * 0.5;
      vec3 mat = s2l(vec3(0.99, 0.945, 0.85)) * (0.95 + 0.07 * noise(q * 42.0));
      col = mix(col, mat, smoothstep(0.004, -0.004, dm));
      float di = r - 0.392;
      col = mix(col, s2l(vec3(0.85, 0.64, 0.28)), smoothstep(0.014, 0.008, di) * step(dm, 0.0));
      if (di < 0.004) {
        vec2 iuv = clamp(q / 0.784 + 0.5, 0.002, 0.998);
        vec3 img = mix(s2l(vec3(0.93, 0.87, 0.76)), texture2D(uAtlas, (cuv0 + iuv) / 4.0).rgb, uHasAtlas);
        img *= 0.8 + 0.2 * smoothstep(0.0, -0.06, di);
        col = mix(col, img, smoothstep(0.004, -0.002, di));
      }
    } else {
      // SQUARE (the kit's square shape): the whole picture in a rounded-square hole (side 0.858 D) inside a drawn polished-wood ring
      float d = sdRR(q, vec2(0.497), 0.15);
      a = 1.0 - smoothstep(-0.005, 0.005, d);
      if (a < 0.02) discard;
      float t = clamp(0.5 + (q.x + q.y) * 0.75, 0.0, 1.0);
      vec3 wood = t < 0.35 ? mix(s2l(vec3(0.953, 0.788, 0.514)), s2l(vec3(0.831, 0.604, 0.290)), t / 0.35)
                : t < 0.7 ? mix(s2l(vec3(0.831, 0.604, 0.290)), s2l(vec3(0.604, 0.373, 0.165)), (t - 0.35) / 0.35)
                : mix(s2l(vec3(0.604, 0.373, 0.165)), s2l(vec3(0.788, 0.545, 0.259)), (t - 0.7) / 0.3);
      // grain running along the band, a soft bevel highlight, the dark edges
      float along = abs(q.x) > abs(q.y) ? q.y : q.x;
      wood *= 0.88 + 0.2 * noise(vec2(along * 7.0 + vCell, (abs(q.x) + abs(q.y)) * 60.0));
      float dIn = sdRR(q, vec2(0.429), 0.172);
      float bev = smoothstep(0.03, 0.0, abs(d + 0.035));
      wood = mix(wood, s2l(vec3(1.0, 0.91, 0.74)), bev * 0.35 * clamp(0.5 - (q.x + q.y), 0.0, 1.0));
      wood = mix(wood, s2l(vec3(0.42, 0.24, 0.08)), smoothstep(-0.016, -0.002, d) * 0.7);
      wood = mix(wood, s2l(vec3(0.42, 0.24, 0.08)), smoothstep(0.016, 0.0, abs(dIn)) * 0.55);
      col = wood;
      if (dIn < 0.0) {
        vec2 iuv = clamp(q / 0.858 + 0.5, 0.002, 0.998);
        vec3 img = mix(s2l(vec3(0.93, 0.87, 0.76)), texture2D(uAtlas, (cuv0 + iuv) / 4.0).rgb, uHasAtlas);
        img *= 0.66 + 0.34 * smoothstep(0.0, -0.07, dIn);
        col = mix(wood, img, smoothstep(0.0, -0.004, dIn));
      }
    }
  } else {
    vec4 t = texture2D(uWingArt, vUv);
    a = smoothstep(0.25, 0.6, t.a) * uArt * smoothstep(0.35, 0.7, vFace);
    if (a < 0.02) discard;
    col = t.rgb;
  }
  col = mix(col, uHaze, min(1.0, vFade + uDim));
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

/** one frame = the mat quad + two wing quads (part 0 / 1 / 2); the wings hinge at the mat's sides, upper half */
export function frameGeo() {
  const pos: number[] = [], uv: number[] = [], part: number[] = [], idx: number[] = [];
  const quad = (x0: number, y0: number, x1: number, y1: number, u0: number, u1: number, p: number) => {
    const b = pos.length / 3;
    pos.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0);
    uv.push(u0, 0, u1, 0, u1, 1, u0, 1);
    part.push(p, p, p, p);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  quad(-0.5, -0.5, 0.5, 0.5, 0, 1, 0);
  // the kit's wings: the picture's root (wingRoot) sits on the ring's side (FRAME_GEO.wing.rootX / rootY); the right one is the mirror
  const { aw, ah, ru, rv, rx, ry } = KW;
  const y0 = ry - (1 - rv) * ah, y1 = ry + rv * ah;
  quad(-rx - ru * aw, y0, -rx + (1 - ru) * aw, y1, 0, 1, 1);
  quad(rx + ru * aw, y0, rx - (1 - ru) * aw, y1, 0, 1, 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(idx);
  return g;
}

