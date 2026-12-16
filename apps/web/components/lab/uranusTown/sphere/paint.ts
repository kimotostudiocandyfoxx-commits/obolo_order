import * as THREE from 'three';
import { BEND } from '@/lib/trip3d/bend';

/**
 * The painted-look materials of the sphere town (client 2026-12-16: toon steps, ink hull near only, paper grain, no glow):
 *  - toonMaterial: a baked 3D model lit by 3 soft steps (MeshToonMaterial + a 3-pixel ramp), wrapped onto the planet by the shared
 *    bend, with a per-instance tint (hue shift, saturation, value from the instance's `aTint`) and a paper grain in screen space;
 *  - inkMaterial: the ink hull (back faces pushed out along the smooth normal) whose width fades with distance, drawn only for the
 *    nearest copies by the instancer.
 */
export const PAINT = { time: { value: 0 } };

let ramp: THREE.DataTexture | null = null;
export function ramp3(): THREE.DataTexture {
  if (ramp) return ramp;
  const d = new Uint8Array([198, 188, 210, 255, 236, 228, 218, 255, 255, 252, 240, 255]);
  ramp = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;
  return ramp;
}

const BEND_VS = /* glsl */ `
uniform vec3 uBendC;
uniform float uBendR;
vec4 bendWorld(vec4 wp) {
  vec2 rel = wp.xz - uBendC.xz;
  float d = length(rel);
  if (d > 1e-5) {
    float a = d / uBendR;
    float rr = uBendR + wp.y;
    wp.xz = uBendC.xz + rel * (rr * sin(a) / d);
    wp.y = rr * cos(a) - uBendR;
  }
  return wp;
}
`;
const PROJECT = /* glsl */ `
vec4 bwp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  bwp = instanceMatrix * bwp;
#endif
bwp = bendWorld( modelMatrix * bwp );
vec4 mvPosition = viewMatrix * bwp;
gl_Position = projectionMatrix * mvPosition;
`;
const TINT_FS = /* glsl */ `
varying vec3 vTint;
vec3 tintColour(vec3 c, vec3 t) {
  // t.x: hue turn (in 1/ turns), t.y: saturation scale, t.z: value scale (YIQ rotation: cheap and good enough for paint)
  float a = t.x * 6.2831853;
  float cs = cos(a), sn = sin(a);
  mat3 toYiq = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
  mat3 toRgb = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);
  vec3 y = toYiq * c;
  y.yz = mat2(cs, sn, -sn, cs) * y.yz * t.y;
  return clamp(toRgb * y, 0.0, 2.0) * t.z;
}
float paperGrain(vec2 p) {
  p = floor(p * 0.5);
  float h = fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
  return h - 0.5;
}
`;

/** a bendable, tinted, painted material for an instanced model (map = its baked colours, or vertex colours when null) */
export function toonMaterial(map: THREE.Texture | null, opts: { vertexColors?: boolean; sway?: number; double?: boolean } = {}): THREE.MeshToonMaterial {
  if (map) map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshToonMaterial({ map, gradientMap: ramp3(), vertexColors: !!opts.vertexColors, side: opts.double ? THREE.DoubleSide : THREE.FrontSide });
  const sway = opts.sway ?? 0;
  m.onBeforeCompile = (s) => {
    s.uniforms.uBendC = BEND.center;
    s.uniforms.uBendR = BEND.radius;
    s.uniforms.uTime = PAINT.time;
    s.vertexShader = `${BEND_VS}\nuniform float uTime;\nattribute vec3 aTint;\nvarying vec3 vTint;\n` +
      s.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvTint = aTint;\n${sway ? `{ float h = max(position.y, 0.0); transformed.x += sin(uTime * 1.1 + instanceMatrix[3].x * 0.37) * h * h * ${sway.toFixed(3)}; }` : ''}`)
        .replace('#include <project_vertex>', PROJECT);
    s.fragmentShader = `${TINT_FS}\n` +
      s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = tintColour(diffuseColor.rgb, vTint);')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.rgb *= 1.0 + paperGrain(gl_FragCoord.xy) * 0.07;');
  };
  m.customProgramCacheKey = () => `town-toon-${map ? 'm' : 'v'}-${sway}-${opts.double ? 'd' : 's'}`;
  return m;
}

export function inkMaterial(thickness: number, color = '#3b2230'): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uBendC = BEND.center;
    s.uniforms.uBendR = BEND.radius;
    s.vertexShader = `${BEND_VS}\nattribute vec3 sn;\nattribute float aInk;\n` +
      s.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed += normalize(sn) * ${thickness.toFixed(4)} * aInk;`)
        .replace('#include <project_vertex>', PROJECT);
  };
  m.customProgramCacheKey = () => `town-ink-${thickness}`;
  return m;
}

/** smooth normals for the ink hull: average over vertices at the same position */
export function addSmoothNormals(geo: THREE.BufferGeometry) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const key = (i: number) => `${Math.round(pos.getX(i) * 2000)},${Math.round(pos.getY(i) * 2000)},${Math.round(pos.getZ(i) * 2000)}`;
  const acc = new Map<string, THREE.Vector3>();
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    const v = acc.get(k) ?? new THREE.Vector3();
    v.x += nor.getX(i);
    v.y += nor.getY(i);
    v.z += nor.getZ(i);
    acc.set(k, v);
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const v = acc.get(key(i))!.clone().normalize();
    out[i * 3] = v.x;
    out[i * 3 + 1] = v.y;
    out[i * 3 + 2] = v.z;
  }
  geo.setAttribute('sn', new THREE.BufferAttribute(out, 3));
}

/**
 * One instanced prop kind: a main mesh (painted, tinted) and an ink mesh (only the nearest copies), with fixed capacity.
 * Per frame: begin(), add(...) for every copy to show (nearest first is best), end().
 */
export class Instancer {
  main: THREE.InstancedMesh;
  ink: THREE.InstancedMesh | null = null;
  n = 0;
  nInk = 0;
  private tint: Float32Array;
  private inkW: Float32Array;
  private dummy = new THREE.Object3D();
  constructor(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    readonly cap: number,
    inkMat: THREE.Material | null,
    inkCap = 8,
  ) {
    const g = geo.clone();
    this.tint = new Float32Array(cap * 3);
    g.setAttribute('aTint', new THREE.InstancedBufferAttribute(this.tint, 3).setUsage(THREE.DynamicDrawUsage));
    this.main = new THREE.InstancedMesh(g, mat, cap);
    this.main.frustumCulled = false;
    this.main.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.main.count = 0;
    if (inkMat) {
      const gi = geo.clone();
      this.inkW = new Float32Array(inkCap);
      gi.setAttribute('aInk', new THREE.InstancedBufferAttribute(this.inkW, 1).setUsage(THREE.DynamicDrawUsage));
      this.ink = new THREE.InstancedMesh(gi, inkMat, inkCap);
      this.ink.frustumCulled = false;
      this.ink.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.ink.count = 0;
    } else this.inkW = new Float32Array(0);
  }
  begin() {
    this.n = 0;
    this.nInk = 0;
  }
  /** add a copy at local (x, y, z) turned `ry`, scaled (sx, sy, sz); tint = [hue turns, sat, value]; inkW 0..1 = how thick the ink is here (0 = none) */
  add(x: number, y: number, z: number, ry: number, sx: number, sy: number, sz: number, t0: number, t1: number, t2: number, inkW = 0): boolean {
    if (this.n >= this.cap) return false;
    const d = this.dummy;
    d.position.set(x, y, z);
    d.rotation.set(0, ry, 0);
    d.scale.set(sx, sy, sz);
    d.updateMatrix();
    this.main.setMatrixAt(this.n, d.matrix);
    this.tint[this.n * 3] = t0;
    this.tint[this.n * 3 + 1] = t1;
    this.tint[this.n * 3 + 2] = t2;
    this.n++;
    if (this.ink && inkW > 0.02 && this.nInk < this.ink.instanceMatrix.count) {
      this.ink.setMatrixAt(this.nInk, d.matrix);
      this.inkW[this.nInk] = inkW;
      this.nInk++;
    }
    return true;
  }
  end() {
    this.main.count = this.n;
    this.main.instanceMatrix.needsUpdate = true;
    (this.main.geometry.getAttribute('aTint') as THREE.InstancedBufferAttribute).needsUpdate = true;
    if (this.ink) {
      this.ink.count = this.nInk;
      this.ink.instanceMatrix.needsUpdate = true;
      (this.ink.geometry.getAttribute('aInk') as THREE.InstancedBufferAttribute).needsUpdate = true;
    }
  }
  dispose() {
    this.main.geometry.dispose();
    this.ink?.geometry.dispose();
    this.main.dispose();
    this.ink?.dispose();
  }
}
