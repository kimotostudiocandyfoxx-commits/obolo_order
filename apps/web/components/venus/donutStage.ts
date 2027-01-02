import * as THREE from 'three';
import { DONUT } from '@/lib/venus/config';

/**
 * The favourite halls' DONUT STAGE, built in code as the stand-in until the painted Tripo donut (venusT20) lands: a low plump biscuit-dough ring with thick glaze that drips over its edge (the glaze is the instance colour, so each hall gets
 * chocolate / strawberry / mint / lilac while the dough, sprinkles and cream keep their own colours), a soft cream cloud bed in the hole, and 3 rounded cream steps at the front notch.
 * Local frame: the hall centre is the origin, y = 0 is the hall's ground height, +z is the way to My Hall (the front notch).
 */
const RC = (DONUT.outerR + DONUT.innerR) / 2, RX = (DONUT.outerR - DONUT.innerR) / 2, RY = 2.5, YC = -0.7;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** the tube's height factor: the ring dips to nearly nothing in the front notch so the rider walks in over the steps */
const notch = (th: number) => 1 - 0.8 * Math.exp(-Math.pow(wrap(th) / 0.22, 2));
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** 0..1: how far the glaze runs down the outside at this angle (a few soft tongues) */
const drip = (th: number) => { const w = 0.5 + 0.5 * Math.sin(th * 7 + 0.6) * Math.sin(th * 3 + 1.1) + 0.2 * Math.sin(th * 11); const t = Math.min(1, Math.max(0, (w - 0.4) / 0.45)); return t * t * (3 - 2 * t); };
const tube = (th: number, phi: number, grow = 1): [number, number, number] => { const f = notch(th); const r = RC + RX * grow * Math.cos(phi); return [Math.sin(th) * r, YC + RY * f * grow * Math.sin(phi), Math.cos(th) * r]; };

export type StageGeo = { dough: THREE.BufferGeometry; glaze: THREE.BufferGeometry; extras: THREE.BufferGeometry; tris: number };

function grid(nu: number, nv: number, at: (u: number, v: number) => [number, number, number], col: (u: number, v: number) => THREE.Color, wrapU = true): THREE.BufferGeometry {
  const pos: number[] = [], cl: number[] = [], idx: number[] = []; const cols = nu + (wrapU ? 0 : 1);
  for (let i = 0; i < cols; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv; pos.push(...at(u, v)); const c = col(u, v); cl.push(c.r, c.g, c.b); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const i2 = wrapU ? (i + 1) % nu : i + 1; const a = i * (nv + 1) + j, b = i2 * (nv + 1) + j, c = i2 * (nv + 1) + j + 1, d = i * (nv + 1) + j + 1; idx.push(a, d, b, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const merge = (gs: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const pos: number[] = [], cl: number[] = []; for (const g0 of gs) { const g = g0.index ? g0.toNonIndexed() : g0; pos.push(...(g.attributes.position.array as Float32Array)); cl.push(...(g.attributes.color.array as Float32Array)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.computeVertexNormals(); return g;
};
const paint = (g: THREE.BufferGeometry, hex: string): THREE.BufferGeometry => { const c = new THREE.Color(hex); const n = g.attributes.position.count; const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };

export function buildStage(detail: 'hi' | 'lo'): StageGeo {
  const hi = detail === 'hi'; const NU = hi ? 44 : 16, NV = hi ? 12 : 5;
  const dough0 = new THREE.Color('#dea15a'), dough1 = new THREE.Color('#f1c283'), cream = new THREE.Color('#fff3e4'), tmp = new THREE.Color();
  // dough: the whole tube; golden on top, a little darker toward the foot
  const dough = grid(NU, NV, (u, v) => tube(u * Math.PI * 2, v * Math.PI * 2 - Math.PI * 0.5 - 0.0), (u, v) => tmp.copy(dough0).lerp(dough1, 0.5 + 0.5 * Math.sin(v * Math.PI * 2 - Math.PI * 0.5)));
  // glaze: from the inner shoulder over the top to the outer side; drips run lower at some angles. White vertex colour = the hall's colour through the instance colour
  const glaze = grid(NU, hi ? 10 : 4, (u, v) => { const th = u * Math.PI * 2; const phiIn = Math.PI * 0.93; const phiOut = 0.3 - 1.25 * drip(th) - 0.04 * Math.sin(th * 13); const phi = phiIn + (phiOut - phiIn) * v; return tube(th, phi, 1.045); }, () => new THREE.Color('#ffffff'));
  const ex: THREE.BufferGeometry[] = [];
  // cream cloud bed in the hole (a plump soft dome, slightly lumpy)
  const bedR = DONUT.innerR + 0.5;
  ex.push(grid(hi ? 28 : 12, hi ? 6 : 3, (u, v) => { const th = u * Math.PI * 2, r = v * bedR; const k = 1 - Math.pow(v, 2); const bump = 0.07 * Math.sin(th * 5 + v * 6) * k; return [Math.sin(th) * r, -0.1 + 1.55 * Math.pow(Math.max(0, k), 0.6) * 0.32 + 0.05 + bump, Math.cos(th) * r]; }, (u, v) => tmp.set('#fff7ee').lerp(cream.clone().multiplyScalar(0.97), v)));
  // 3 rounded cream steps leading up to the notch (front = +z)
  for (let s = 0; s < 3; s++) { const g = new THREE.CylinderGeometry(2.7 - s * 0.16, 2.95 - s * 0.16, 0.62, hi ? 16 : 10, 1); g.scale(1, 1, 0.78); g.translate(0, -0.6 + 0.3 * s, RC + RX + 1.6 - s * 1.5); ex.push(paint(g, s === 1 ? '#fde6ee' : '#fff3e4')); }
  if (hi) {
    // sprinkles + candy dots + hearts on the glaze, a few cream dabs
    const SP = ['#fff6ee', '#f7a8c4', '#9fdcc8', '#ffe58a', '#b9a4ec', '#ffffff'];
    const surf = (th: number, phi: number): THREE.Vector3 => { const p = tube(th, phi, 1.06); return new THREE.Vector3(p[0], p[1], p[2]); };
    for (let i = 0; i < 200; i++) {
      const th = hash(i * 1.7) * Math.PI * 2; if (Math.abs(wrap(th)) < 0.42) continue; const phi = 0.2 + hash(i * 3.1) * 2.5; const dr = drip(th); if (phi < 0.4 - dr * 0.5) continue;
      const p = surf(th, phi), a = surf(th + 0.01, phi), b = surf(th, phi + 0.01); const n = new THREE.Vector3().crossVectors(a.clone().sub(p), b.clone().sub(p)).normalize(); if (n.y < 0) n.negate();
      const t1 = a.sub(p).normalize(), t2 = new THREE.Vector3().crossVectors(n, t1).normalize(); const ang = hash(i * 7.3) * 6.28; const dir = t1.clone().multiplyScalar(Math.cos(ang)).addScaledVector(t2, Math.sin(ang));
      const kind = i % 6; const col = new THREE.Color(SP[(i * 5 + kind) % SP.length]); const c0 = p.clone().addScaledVector(n, 0.05);
      const side = new THREE.Vector3().crossVectors(n, dir).normalize();
      const len = kind === 5 ? 0.2 : 0.36, wd = kind === 5 ? 0.2 : 0.11; const pts: THREE.Vector3[] = kind === 4
        ? [c0.clone().addScaledVector(dir, -0.28).addScaledVector(side, 0.28), c0.clone().addScaledVector(dir, 0.0).addScaledVector(side, -0.3), c0.clone().addScaledVector(dir, 0.28).addScaledVector(side, 0.28)].map((q) => q)
        : [c0.clone().addScaledVector(dir, -len).addScaledVector(side, -wd), c0.clone().addScaledVector(dir, len).addScaledVector(side, -wd), c0.clone().addScaledVector(dir, len).addScaledVector(side, wd), c0.clone().addScaledVector(dir, -len).addScaledVector(side, wd)];
      const pos = kind === 4 ? [...pts[0].toArray(), ...pts[1].toArray(), ...pts[2].toArray()] : [...pts[0].toArray(), ...pts[1].toArray(), ...pts[2].toArray(), ...pts[0].toArray(), ...pts[2].toArray(), ...pts[3].toArray()];
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const cc = kind === 4 ? new THREE.Color('#f6a0bd') : col; g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill(0).flatMap(() => [cc.r, cc.g, cc.b]), 3)); ex.push(g);
    }
    for (let i = 0; i < 12; i++) { const th = (i / 12) * Math.PI * 2 + 0.2; if (Math.abs(wrap(th)) < 0.5) continue; const p = surf(th, 1.0 + 0.5 * hash(i)); const g = new THREE.SphereGeometry(0.42 + 0.14 * hash(i + 4), 8, 5); g.scale(1, 0.62, 1); g.translate(p.x, p.y + 0.12, p.z); ex.push(paint(g, '#fff6ea')); }
  }
  const ge = merge(ex); const g1 = dough, g2 = glaze;
  return { dough: g1, glaze: g2, extras: ge, tris: (g1.index!.count + g2.index!.count) / 3 + ge.attributes.position.count / 3 };
}

/** one instanced stage set: dough + glaze (tinted per hall) + extras; the same fill() shape as `tintedSet` */
export type StageSet = { group: THREE.Group; fill(items: { x: number; y: number; z: number; yaw: number; tint: string }[]): void; count(): number; tris: number; dispose(): void };
export function stageSet(detail: 'hi' | 'lo', capacity: number, name: string): StageSet {
  const geo = buildStage(detail); const group = new THREE.Group(); group.name = name;
  const mk = (g: THREE.BufferGeometry, tinted: boolean) => { const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffeee6', emissiveIntensity: tinted ? 0.0 : 0.22, side: tinted ? THREE.FrontSide : THREE.DoubleSide }); const im = new THREE.InstancedMesh(g, mat, capacity); im.frustumCulled = false; im.count = 0; const w = new THREE.Color('#ffffff'); for (let i = 0; i < capacity; i++) im.setColorAt(i, w); group.add(im); return im; };
  const d = mk(geo.dough, false), gl = mk(geo.glaze, true), ex = mk(geo.extras, false); gl.material.side = THREE.DoubleSide;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), c = new THREE.Color(); const white = new THREE.Color('#ffffff');
  return {
    group, tris: geo.tris,
    fill(items) {
      const n = Math.min(capacity, items.length);
      for (let i = 0; i < n; i++) { const a = items[i]; q.setFromEuler(e.set(0, a.yaw, 0)); m.compose(p.set(a.x, a.y, a.z), q, s); for (const im of [d, gl, ex]) im.setMatrixAt(i, m); gl.setColorAt(i, c.set(a.tint).lerp(white, 0.12)); }
      for (const im of [d, gl, ex]) { im.count = n; im.visible = n > 0; im.instanceMatrix.needsUpdate = true; } if (gl.instanceColor) gl.instanceColor.needsUpdate = true;
    },
    count: () => d.count,
    dispose() { for (const im of [d, gl, ex]) { im.geometry.dispose(); (im.material as THREE.Material).dispose(); } },
  };
}
