import * as THREE from 'three';
import { wingTex } from './paint';

/**
 * THE SWAP POINT for the look of a displayed work (one file): the frame geometry (a 1 x 1 mat quad + two wing quads, parts 0 / 1 / 2),
 * the vertex shader (ring / window pose from per-instance slot floats, front +15 %, back faded, wing flap, edit wiggle) and the fragment
 * shader (round brush-ring mat by default, `uShape` = 1 for the square mat). When the shared Jupiter frame kit (components/frame) lands,
 * replace the mat / wing painting here (e.g. sample the kit's rim and wing textures) and keep the uniforms and attributes.
 */
export const frameWingTex = wingTex;

export const frameVS = /* glsl */ `
attribute float part;
attribute float aSlot;
attribute float aCell;
attribute float aVis;
attribute float aPhase;
attribute vec4 aFly;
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
  if (part > 0.5) {
    float side = part < 1.5 ? -1.0 : 1.0;
    float hx = side * 0.42;
    float u = p.x - hx;
    float flap = 0.5 + 0.5 * sin(uTime * (2.2 + 7.0 * fw) + aPhase);
    float a = 0.2 + 0.8 * flap;
    p.x = hx + u * cos(a);
    p.z = -abs(u) * sin(a) - 0.02;
    p.y += abs(u) * 0.16 * (flap - 0.5);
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
}`;
export const frameFS = /* glsl */ `
uniform sampler2D uAtlas;
uniform sampler2D uWing;
uniform vec3 uHaze;
uniform float uHasAtlas;
uniform float uDim;
uniform float uShape;
varying vec2 vUv;
varying float vPart;
varying float vFade;
varying float vCell;
varying float vFront;
vec3 s2l(vec3 c) { return pow(c, vec3(2.2)); }
float sdRR(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec3 col;
  float a = 1.0;
  if (vPart < 0.5) {
    vec2 q = vUv - 0.5;
    vec2 cuv0 = vec2(mod(vCell, 4.0), 3.0 - floor(vCell / 4.0));
    if (uShape < 0.5) {
      // ROUND (default): a hand-painted wood-gold brush ring, a thin cream mat, the work cut to a circle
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
      // SQUARE: a rounded-square mat showing the whole (square) work
      float wob = (noise(q * 9.0 + vCell * 3.1) - 0.5) * 0.02;
      float d = sdRR(q, vec2(0.488), 0.12) + wob;
      a = 1.0 - smoothstep(-0.006, 0.006, d);
      if (a < 0.02) discard;
      float lit = clamp(0.5 + (-q.x + q.y) * 0.8, 0.0, 1.0);
      vec3 rim = mix(s2l(vec3(0.66, 0.40, 0.20)), s2l(vec3(0.95, 0.72, 0.40)), lit);
      rim *= 0.9 + 0.16 * noise(vec2(atan(q.y, q.x) * 7.0, length(q) * 26.0));
      rim = mix(rim, s2l(vec3(1.0, 0.86, 0.6)), vFront * 0.25 * lit);
      rim = mix(rim, s2l(vec3(0.40, 0.24, 0.12)), smoothstep(-0.024, -0.004, d));
      col = rim;
      float dm = sdRR(q, vec2(0.418), 0.09) + wob * 0.5;
      vec3 mat = s2l(vec3(0.99, 0.945, 0.85)) * (0.95 + 0.07 * noise(q * 42.0));
      col = mix(col, mat, smoothstep(0.004, -0.004, dm));
      vec2 hb = vec2(0.37);
      float di = sdRR(q, hb, 0.05);
      col = mix(col, s2l(vec3(0.85, 0.64, 0.28)), smoothstep(0.016, 0.009, di) * step(dm, 0.0));
      if (di < 0.004) {
        vec2 iuv = clamp(q / (hb * 2.0) + 0.5, 0.002, 0.998);
        vec3 img = mix(s2l(vec3(0.93, 0.87, 0.76)), texture2D(uAtlas, (cuv0 + iuv) / 4.0).rgb, uHasAtlas);
        img *= 0.8 + 0.2 * smoothstep(0.0, -0.06, di);
        col = mix(col, img, smoothstep(0.004, -0.002, di));
      }
    }
  } else {
    vec4 t = texture2D(uWing, vUv);
    a = smoothstep(0.3, 0.6, t.a);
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
  quad(-0.42, -0.08, -1.08, 0.58, 0, 1, 1);
  quad(0.42, -0.08, 1.08, 0.58, 0, 1, 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(idx);
  return g;
}

