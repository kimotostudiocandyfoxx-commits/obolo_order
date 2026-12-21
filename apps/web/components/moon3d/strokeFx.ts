import * as THREE from 'three';
import { bendY } from '@/components/meadow/look';
import { ATLAS, ATLAS_PX, DISSOLVE_AT, FLICK_CELLS, GROW, STROKE_CELLS, WIPE_AT, paintAtlas, rng32 } from '@/lib/moon3d/strokeAtlas';

/**
 * THE MOON'S OPAQUE BRUSH EFFECTS (owner 12/21: translucent effects and round shapes look cheap; everything in OUR brush look): ONE instanced draw, no alpha blending at all.
 * Every stroke is an alpha-TESTED quad of the shared hand-painted atlas (lib/moon3d/strokeAtlas.ts: ragged bristle ends, streaks, calligraphic C / S curves, hooks, elongated flicks),
 * coloured in flat opaque palette colours. A stroke is DRAWN on (its tip runs out), flies on, and is WIPED away from its base with a dither dissolve at the very end: it never fades.
 * Families (all through this one mesh): appear (strokes sweep up from below the spot, flicks thrown out, a spiral of broken arc strokes on the floor), arcRing (just the floor arcs),
 * flicks (a few rising streaks), trail (the hero's running dust: short elongated flicks dropped behind). Units: avatar heights, ground at y = 0 (the bend is added here).
 * Light mode: fewer strokes; reduced effects: nothing is drawn (the callers still scale the figure).
 */
export const CAP = 220;
export const MOON_PAL = ['#fff3e4', '#d9d0f2', '#f8c9a8', '#e59a86', '#fbd5dc'];
const VERT = `
attribute vec4 aP;   // x y z, flat (0 = stands up facing the camera, 1 = lies on the floor)
attribute vec4 aA;   // length, width, angle, cell
attribute vec4 aC;   // r g b, seed
attribute vec2 aL;   // life 0..1 , visible-span start
uniform float uCols;
varying vec2 vUv;
varying vec3 vCol;
varying float vLife, vSeed;
void main() {
  float life = aL.x;
  vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
  vec3 dir, nrm;
  float th = aA.z;
  if (aP.w < 0.5) { dir = right * sin(th) + vec3(0.0, cos(th), 0.0); nrm = right * cos(th) - vec3(0.0, sin(th), 0.0); }
  else { dir = vec3(cos(th), 0.0, sin(th)); nrm = vec3(-sin(th), 0.0, cos(th)); }
  // the visible part of the stroke [a, b]: drawn on from the base, wiped away from the base (never faded)
  float b = smoothstep(0.0, ${GROW.toFixed(3)}, life);
  float a = min(b, smoothstep(${WIPE_AT.toFixed(3)}, 0.97, life));
  float y01 = position.y + 0.5;
  float along = mix(a, b, y01);
  vec3 wp = aP.xyz + dir * along * aA.x + nrm * position.x * aA.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  float cell = aA.w, cx = mod(cell, uCols), cy = floor(cell / uCols);
  vUv = vec2((cx + (position.x + 0.5)) / uCols, 1.0 - (cy + 1.0 - along) / uCols);
  vCol = aC.rgb; vLife = life; vSeed = aC.a;
}`;
const FRAG = `
uniform sampler2D uMap;
varying vec2 vUv;
varying vec3 vCol;
varying float vLife, vSeed;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec4 t = texture2D(uMap, vUv);
  if (t.a < 0.5) discard;
  float d = smoothstep(${DISSOLVE_AT.toFixed(3)}, 1.0, vLife);
  if (d > 0.0 && h21(floor(gl_FragCoord.xy / 2.0) + vSeed * 37.0) < d) discard;
  gl_FragColor = vec4(vCol * t.r, 1.0);
  #include <colorspace_fragment>
}`;

export type StrokeFx = {
  mesh: THREE.Mesh;
  /** a figure of height h appears at (x, y, z): strokes sweep up, flicks fly, a floor spiral of arc strokes; false = nothing drawn (reduced / full) */
  appear: (x: number, y: number, z: number, h: number, palette?: string[], more?: { area?: number; count?: number }) => boolean;
  /** just the floor spiral of broken arc strokes, expanding from radius r */
  arcRing: (x: number, y: number, z: number, r: number, palette?: string[], o?: { count?: number; dur?: number; grow?: number }) => boolean;
  /** a few streaks rising from a spot (ambient) */
  flicks: (x: number, y: number, z: number, spread: number, palette?: string[], n?: number) => boolean;
  /** the running trail: one short flick dropped behind the boots */
  drop: (x: number, y: number, z: number, scale: number, palette?: string[]) => boolean;
  update: (dt: number, cam: THREE.Camera) => void;
  /** test hooks: freeze the effects' own clock (scale 0) and step it by hand */
  debug: { scale: (k: number) => void; step: (sec: number) => void };
  live: () => number;
  dispose: () => void;
};
type P = { on: boolean; t: number; dur: number; delay: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; flat: number; len: number; wid: number; ang: number; spin: number; cell: number; col: THREE.Color; seed: number; grow: number };

export function createStrokeFx(o: { scene: THREE.Object3D; light: boolean; reduced?: boolean }): StrokeFx {
  const atlas = paintAtlas();
  const tex = new THREE.DataTexture(new Uint8Array(atlas.data.buffer.slice(0) as ArrayBuffer), ATLAS_PX, ATLAS_PX, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.flipY = false; tex.needsUpdate = true;
  // flipY false: row 0 of the data is the TOP of the atlas, matching the vertex shader's uv (cell row 0 on top)
  const quad = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad.index; g.setAttribute('position', quad.attributes.position);
  const aP = new Float32Array(CAP * 4), aA = new Float32Array(CAP * 4), aC = new Float32Array(CAP * 4), aL = new Float32Array(CAP * 2);
  const iP = new THREE.InstancedBufferAttribute(aP, 4), iA = new THREE.InstancedBufferAttribute(aA, 4), iC = new THREE.InstancedBufferAttribute(aC, 4), iL = new THREE.InstancedBufferAttribute(aL, 2);
  iP.setUsage(THREE.DynamicDrawUsage); iA.setUsage(THREE.DynamicDrawUsage); iC.setUsage(THREE.DynamicDrawUsage); iL.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aP', iP); g.setAttribute('aA', iA); g.setAttribute('aC', iC); g.setAttribute('aL', iL);
  g.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uMap: { value: tex }, uCols: { value: ATLAS.cols } }, transparent: false, depthWrite: true, depthTest: true, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 4;
  o.scene.add(mesh);
  const ps: P[] = Array.from({ length: CAP }, () => ({ on: false, t: 0, dur: 1, delay: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, flat: 0, len: 1, wid: 1, ang: 0, spin: 0, cell: 0, col: new THREE.Color(), seed: 0, grow: 1 }));
  let live = 0, seq = 1, tScale = 1, extraT = 0;
  const per = o.light ? 0.55 : 1;
  const r = rng32(9917);
  const camRight = new THREE.Vector3();
  let rx = 1, rz = 0;
  const free = () => { for (let i = 0; i < CAP; i++) if (!ps[i].on) return ps[i]; return null; };
  const spawn = (p: Omit<Partial<P>, 'col'> & { x: number; y: number; z: number; len: number; wid: number; cell: number; col: string; dur: number }): boolean => {
    const s = free(); if (!s) return false;
    const { col, ...rest } = p;
    Object.assign(s, { on: true, t: 0, delay: 0, vx: 0, vy: 0, vz: 0, flat: 0, ang: 0, spin: 0, grow: 1, seed: (seq++ % 997) / 997 }, rest);
    s.col.set(col);
    s.y += bendY(s.x, s.z);
    live++;
    return true;
  };
  const pal = (palette: string[] | undefined, i: number) => (palette ?? MOON_PAL)[i % (palette ?? MOON_PAL).length];
  const ok = () => !o.reduced;
  const arcRing: StrokeFx['arcRing'] = (x, y, z, rad, palette, opt = {}) => {
    if (!ok()) return false;
    const n = Math.max(3, Math.round((opt.count ?? 9) * per)), dur = opt.dur ?? 1.2, gr = opt.grow ?? 1.9;
    const a0 = r() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * 6.2832 + (r() - 0.5) * 0.25, rr = rad * (0.85 + r() * 0.3);
      // each arc stroke lies on the floor along the circle (a tangent), the whole ring spiralling out as it goes
      spawn({ x: x + Math.cos(a) * rr, y: y + 0.015, z: z + Math.sin(a) * rr, flat: 1, ang: a + Math.PI / 2 + 0.35, len: rad * (0.55 + r() * 0.35), wid: rad * (0.1 + r() * 0.06), cell: STROKE_CELLS[(i * 3 + 1) % 8], col: pal(palette, i), dur: dur * (0.85 + r() * 0.3), delay: r() * 0.12, vx: Math.cos(a) * rad * (gr - 1) / dur, vz: Math.sin(a) * rad * (gr - 1) / dur });
    }
    return true;
  };
  return {
    mesh,
    appear(x, y, z, h, palette, more = {}) {
      if (!ok()) return false;
      const k = (more.count ?? 1) * per, area = more.area ?? 1;
      const nS = Math.max(4, Math.round(8 * k)), nF = Math.max(3, Math.round(9 * k));
      for (let i = 0; i < nS; i++) {
        const a = r() * 6.2832, rad = area * h * 0.34 * Math.sqrt(r()), tilt = (r() - 0.5) * 0.6;
        spawn({ x: x + Math.cos(a) * rad, y: y - 0.05 * h, z: z + Math.sin(a) * rad, vy: h * (0.7 + r() * 0.7), vx: Math.sin(tilt) * h * 0.25, len: h * (0.5 + r() * 0.5), wid: h * (0.11 + r() * 0.08), ang: tilt, spin: (r() - 0.5) * 0.5, cell: STROKE_CELLS[Math.floor(r() * 8)], col: pal(palette, i), dur: 0.8 + r() * 0.4, delay: r() * 0.22 });
      }
      for (let i = 0; i < nF; i++) {
        const a = r() * 6.2832, sp = h * (0.5 + r() * 0.9), up = h * (0.5 + r() * 0.9), vh = Math.cos(a) * sp, rad = h * 0.2 * r();
        spawn({ x: x + Math.cos(a) * rad, y: y + h * 0.1 * r(), z: z + Math.sin(a) * rad, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: up, len: h * (0.16 + r() * 0.16), wid: h * (0.05 + r() * 0.04), ang: Math.atan2(vh * rx + Math.sin(a) * sp * rz, up) * 0.9, cell: FLICK_CELLS[Math.floor(r() * 8)], col: pal(palette, i + 2), dur: 0.55 + r() * 0.35, delay: 0.05 + r() * 0.25 });
      }
      arcRing(x, y, z, h * 0.5 * area, palette, { count: Math.round(10 * (more.count ?? 1)), dur: 1.1, grow: 1.9 });
      return true;
    },
    arcRing,
    flicks(x, y, z, spread, palette, n = 2) {
      if (!ok()) return false;
      for (let i = 0; i < Math.max(1, Math.round(n * per)); i++) {
        const a = r() * 6.2832, rad = spread * Math.sqrt(r());
        spawn({ x: x + Math.cos(a) * rad, y, z: z + Math.sin(a) * rad, vy: 0.5 + r() * 0.5, len: 0.2 + r() * 0.2, wid: 0.05 + r() * 0.03, ang: (r() - 0.5) * 0.6, cell: FLICK_CELLS[Math.floor(r() * 8)], col: pal(palette, i + Math.floor(r() * 5)), dur: 0.8 + r() * 0.5 });
      }
      return true;
    },
    drop(x, y, z, scale, palette) {
      if (!ok()) return false;
      const a = r() * 6.2832;
      return spawn({ x: x + (r() - 0.5) * 0.1 * scale, y, z: z + (r() - 0.5) * 0.1 * scale, vy: 0.25 * scale, vx: Math.cos(a) * 0.12 * scale, vz: Math.sin(a) * 0.12 * scale, len: 0.2 * scale * (0.7 + r() * 0.6), wid: 0.06 * scale, ang: (r() - 0.5) * 1.2, cell: FLICK_CELLS[Math.floor(r() * 8)], col: pal(palette, Math.floor(r() * 5)), dur: 0.55 });
    },
    debug: { scale: (k) => { tScale = k; }, step: (sec) => { extraT += sec; } },
    update(dt0, cam) {
      const dt = dt0 * tScale + extraT; extraT = 0;
      cam.updateMatrixWorld();
      camRight.set(cam.matrixWorld.elements[0], 0, cam.matrixWorld.elements[2]).normalize();
      rx = camRight.x; rz = camRight.z;
      let n = 0;
      for (let i = 0; i < CAP; i++) {
        const p = ps[i];
        if (!p.on) continue;
        if (p.delay > 0) { p.delay -= dt; if (p.delay > 0) continue; }
        p.t += dt;
        const life = p.t / p.dur;
        if (life >= 1) { p.on = false; live--; continue; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.ang += p.spin * dt;
        p.vy *= 1 - 0.8 * dt;
        aP[n * 4] = p.x; aP[n * 4 + 1] = p.y; aP[n * 4 + 2] = p.z; aP[n * 4 + 3] = p.flat;
        aA[n * 4] = p.len * 1.25; aA[n * 4 + 1] = p.wid * (p.cell >= 8 ? 7.5 : 5.5); // the painted stroke fills about 1/6 (a flick 1/8) of its cell's width and 4/5 of its height
        aA[n * 4 + 2] = p.ang; aA[n * 4 + 3] = p.cell;
        aC[n * 4] = p.col.r; aC[n * 4 + 1] = p.col.g; aC[n * 4 + 2] = p.col.b; aC[n * 4 + 3] = p.seed;
        aL[n * 2] = life; aL[n * 2 + 1] = 0;
        n++;
      }
      g.instanceCount = n;
      iP.needsUpdate = iA.needsUpdate = iC.needsUpdate = iL.needsUpdate = true;
    },
    live: () => live,
    dispose() { mesh.removeFromParent(); quad.dispose(); g.dispose(); mat.dispose(); tex.dispose(); },
  };
}
