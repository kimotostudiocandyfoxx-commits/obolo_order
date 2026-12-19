import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex, lump } from './look';
import { rng } from '@/lib/meadow/world';

/**
 * My Tree grows (owner 2026-12-19, v2 after the first look): 8 stages by the works displayed inside it (thresholds in
 * lib/planet/planets.ts growthStage), plus stage 0 = a sprout. ONE base tree (the gouache GLB tree-mytree-g3d: door, steps), never 8
 * models, and every bit of tree foliage is the ORIGINAL crown (owner: added puffs looked bolted on):
 *   - the tree grows TALLER faster than wider: the trunk between the door and the crown stretches upward (k), the crown spreads (cw),
 *     the whole tree scales a little (w); 0 extra triangles;
 *   - higher stages stack more crowns: copies of the GLB's own crown shell (same mesh language, painted texture, normals and ink outline;
 *     simplified once at load), a second and a third tier on top and a shoulder crown;
 *   - wider buttress roots (bark from the same atlas);
 *   - the small coloured things (flowers, window, mushrooms, lanterns, blossoms, swing, fruit, bunting): ONE vertex-coloured toon mesh
 *     with no ink hull (small details).
 * All tree parts are merged into one geometry: 1 draw + its ink hull. Only one My Tree is drawn per plaza (cost = the largest stage).
 * Unit space = the GLB normalised to height 1, base at y 0, centred; local +X is the door side (HOME_YAW turns it to face the camera).
 */

/** per stage: w = overall scale (x the old meadow tree), k = trunk stretch between the door and the crown, cw = crown spread */
export const GROW = [
  { w: 0.42, k: 1, cw: 1 }, // 0: the sprout (its own small geometry)
  { w: 0.55, k: 1, cw: 1 },
  { w: 0.6, k: 1.9, cw: 1.02 },
  { w: 0.66, k: 2.8, cw: 1.05 },
  { w: 0.73, k: 3.7, cw: 1.09 },
  { w: 0.8, k: 4.6, cw: 1.13 },
  { w: 0.88, k: 5.5, cw: 1.17 },
  { w: 0.98, k: 6.5, cw: 1.21 },
  { w: 1.12, k: 7.6, cw: 1.25 },
] as const;
/** the tree's overall scale per stage (its width; the height also grows with the trunk stretch and the stacked crowns) */
export const STAGE_SCALE: readonly number[] = GROW.map((g) => g.w);
export const MAX_STAGE = 8;
/** the trunk band that stretches: above the door and the steps, below the crown */
const Y0 = 0.25, Y1 = 0.33;

// the GLB atlas: a bark patch (flipY = false: v is the image row) for the roots; a leaf patch for the sprout
const LEAF_UV = { u: 0.19, v: 0.16, a: 0.04 };
const BARK_UV = { u: 0.715, v: 0.56, a: 0.025 };

function uvPaint(g: THREE.BufferGeometry, kind: 'leaf' | 'bark') {
  const p = g.attributes.position as THREE.BufferAttribute;
  const uv = new Float32Array(p.count * 2);
  const c = kind === 'leaf' ? LEAF_UV : BARK_UV;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    uv[i * 2] = c.u + c.a * Math.sin(x * 5 + y * 1.7 + z * 1.1);
    uv[i * 2 + 1] = c.v + c.a * Math.sin(z * 5 - y * 2.3 + x * 0.7);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
/** a leaf lump (the sprout only): radius r, squashed to sy, stretched along z by sz, centred at (x, y, z) */
function clump(r: number, x: number, y: number, z: number, seed: number, detail = 1, sy = 1, sz = 1) {
  const g = lump(r, 0, 0, 0, seed, detail);
  g.scale(1, sy, sz).translate(x, y, z);
  g.computeVertexNormals();
  return uvPaint(g, 'leaf');
}
/** a stretched bark lump (a buttress root) */
function barkLump(r: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw: number) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(r, 1).deleteAttribute('normal').deleteAttribute('uv'));
  g.scale(sx, sy, sz).rotateY(yaw).translate(x, y, z);
  g.computeVertexNormals();
  return uvPaint(g, 'bark');
}
function branch(from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number, cap = false) {
  const len = from.distanceTo(to);
  const g = new THREE.CylinderGeometry(r1, r0, len, 8, 2, !cap);
  g.translate(0, len / 2, 0);
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())));
  g.translate(from.x, from.y, from.z);
  return uvPaint(g, 'bark');
}
/** the angle a (0 = the door side, + toward local +Z) and radius r on the ground plane */
const at = (a: number, r: number, y: number) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);

/** the base tree and two caps of its own crown (the original triangles, unsimplified) for the stacked crowns */
export type HomeParts = { base: THREE.BufferGeometry; capA: THREE.BufferGeometry };
/** the part of the GLB crown above y0, as its own geometry with its bottom at y 0 */
function capOf(base: THREE.BufferGeometry, y0: number) {
  const P = base.attributes.position as THREE.BufferAttribute;
  const I = base.index!.array;
  const idx: number[] = [];
  for (let t = 0; t < I.length; t += 3) if (Math.min(P.getY(I[t]), P.getY(I[t + 1]), P.getY(I[t + 2])) > y0) idx.push(I[t], I[t + 1], I[t + 2]);
  const shell = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) shell.setAttribute(k, base.attributes[k]);
  shell.setIndex(idx);
  const flat = shell.toNonIndexed();
  const g = mergeVertices(flat, 1e-5);
  flat.dispose();
  g.translate(0, -y0, 0);
  // tuck the open rim in a little (it sits buried in the crown below, so no hole shows)
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = THREE.MathUtils.smoothstep(y, 0, 0.07);
    const r = 0.6 + 0.4 * k;
    p.setXYZ(i, p.getX(i) * r, y, p.getZ(i) * r);
  }
  return g;
}
/** the crown's upper part (y > 0.64: ~1.3k triangles) reused as the upper tier: the same mesh, paint, normals and outline */
export function prepareHome(base: THREE.BufferGeometry): HomeParts {
  return { base, capA: capOf(base, CAP_A) };
}
const CAP_A = 0.64;

/** how far the crown is lifted at a stage (the trunk stretch) */
export const liftOf = (stage: number) => (Y1 - Y0) * (GROW[Math.max(0, Math.min(MAX_STAGE, stage))].k - 1);
/**
 * the base tree at a stage: the trunk band stretched, the crown lifted rigidly and spread (normals kept: the painted shading stays).
 * Per triangle: the crown (above the band, or hanging leaf lumps out from the trunk) moves as one piece, so its lumps never smear into
 * long drapes; the trunk, the door, the steps and the roots stretch only inside the band (both meet at the band's top).
 */
function stretched(src: THREE.BufferGeometry, k: number, cw: number) {
  const g = src.toNonIndexed();
  const p = g.attributes.position as THREE.BufferAttribute;
  const lift = (Y1 - Y0) * (k - 1);
  for (let t = 0; t < p.count; t += 3) {
    let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j < 3; j++) (cx += p.getX(t + j) / 3), (cy += p.getY(t + j) / 3), (cz += p.getZ(t + j) / 3);
    // trunk radius in the band ~0.13-0.27 (the door bulge on the +x side reaches ~0.29)
    const front = cx > 0 && Math.abs(Math.atan2(cz, cx)) < 0.55;
    const crown = cy > Y1 || (cy > Y0 && Math.hypot(cx, cz) > (front ? 0.3 : 0.24));
    for (let j = t; j < t + 3; j++) {
      const y = p.getY(j);
      const y2 = crown ? y + lift : y < Y0 ? y : y < Y1 ? Y0 + (y - Y0) * k : y + lift;
      const s = crown ? 1 + (cw - 1) * THREE.MathUtils.smoothstep(y, Y0, Y1 + 0.18) : 1;
      p.setXYZ(j, p.getX(j) * s, y2, p.getZ(j) * s);
    }
  }
  return g;
}
/** a stacked copy of a crown cap: scale s, its bottom at (x, y, z), turned by yaw so it does not repeat the same face */
function capCopy(cap: THREE.BufferGeometry, s: number, x: number, y: number, z: number, yaw: number) {
  return cap.clone().rotateY(yaw).scale(s, s * 1.1, s).translate(x, y, z);
}
/** the parts added at a stage (cumulative), unit space, all in the base format */
function growthParts(parts: HomeParts, stage: number) {
  const out: THREE.BufferGeometry[] = [];
  const S = (n: number) => stage >= n;
  const top = 1 + liftOf(stage), cw = GROW[stage].cw;
  // 4: buttress roots, wider with each stage
  if (S(4)) {
    const rk = 1 + (stage - 4) * 0.14;
    [0.95, -0.95, 2.3, -2.3].forEach((a) => out.push(barkLump(0.065 * rk, Math.cos(a) * 0.3 * rk, 0.02, Math.sin(a) * 0.3 * rk, 2.6, 0.8, 1.25, -a)));
  }
  // 6: a second crown tier rises out of the top (the crown's own upper half, grown again), taller at 7 and 8
  if (S(6)) {
    const sA = (stage >= 8 ? 0.86 : stage >= 7 ? 0.8 : 0.74) * cw;
    out.push(capCopy(parts.capA, sA, -0.03, top - 0.3 + (stage - 6) * 0.03, 0.02, 2.4));
  }
  return out;
}

/**
 * stage 0: a sprout: a mossy mound, a stem rising out of it, two round leaves whose inner ends overlap the stem top (one joint, no
 * gaps), and a bud that covers the joint. The tiny door is in the deco mesh.
 */
function sproutParts() {
  const top = new THREE.Vector3(-0.03, 0.74, 0.01);
  const out: THREE.BufferGeometry[] = [clump(0.44, 0, 0.0, 0, 51, 2, 0.55)];
  out.push(branch(new THREE.Vector3(-0.05, 0.06, 0), top.clone().setY(top.y + 0.03), 0.08, 0.055, true));
  for (const s of [-1, 1]) {
    // the leaf is built with its base at the joint, reaching out along z, then tilted up about the joint
    const g = clump(0.16, 0, 0, s * 0.19, 52 + s, 2, 0.42, 1.45);
    g.rotateX(-s * 0.42).translate(top.x, top.y + (s > 0 ? 0.01 : -0.01), top.z);
    out.push(g);
  }
  out.push(clump(0.085, top.x, top.y + 0.05, top.z, 55, 2, 1.1));
  return out;
}

function indexedPNU(g: THREE.BufferGeometry) {
  const o = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) o.setAttribute(k, g.attributes[k]);
  o.setIndex(g.index ? g.index : Array.from({ length: g.attributes.position.count }, (_, i) => i));
  return o;
}

/** the tree geometry for a stage (indexed position / normal / uv; boundingBox set: its max.y is the unit height) */
export function homeGeoFor(parts: HomeParts, stage: number) {
  const st = Math.max(0, Math.min(MAX_STAGE, stage));
  const list = st <= 0 ? sproutParts() : [stretched(parts.base, GROW[st].k, GROW[st].cw), ...growthParts(parts, st)];
  const g = mergeGeometries(list.map(indexedPNU));
  for (const p of list) if (p !== parts.base) p.dispose();
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

// ---- the coloured deco (one vertex-coloured mesh) ------------------------------------------------------------------------------------
type Piece = { g: THREE.BufferGeometry; c: string };
const col = (g: THREE.BufferGeometry, c: string): Piece => ({ g, c });
function ico(r: number, d = 0) {
  return new THREE.IcosahedronGeometry(r, d);
}
function flower(p: THREE.Vector3, petal: string, s = 1): Piece[] {
  // a flat five-lobed petal disc and a round yellow heart (~40 triangles)
  const petals = new THREE.CircleGeometry(0.04 * s, 10);
  const pp = petals.attributes.position as THREE.BufferAttribute;
  for (let i = 1; i < pp.count; i++) {
    const a = Math.atan2(pp.getY(i), pp.getX(i)), k = 0.72 + 0.28 * Math.abs(Math.cos(a * 2.5));
    pp.setXY(i, pp.getX(i) * k, pp.getY(i) * k);
  }
  petals.rotateX(-Math.PI / 2).rotateZ(0.25).translate(p.x, p.y + 0.016 * s, p.z);
  return [col(petals, petal), col(ico(0.014 * s).scale(1, 0.6, 1).translate(p.x, p.y + 0.02 * s, p.z), '#ffd65a')];
}
function lantern(top: THREE.Vector3, drop: number, body: string): Piece[] {
  const y = top.y - drop;
  return [
    col(new THREE.CylinderGeometry(0.003, 0.003, drop, 3, 1, true).translate(top.x, top.y - drop / 2, top.z), '#7a5236'),
    col(new THREE.ConeGeometry(0.03, 0.022, 6).translate(top.x, y - 0.002, top.z), '#8a5a3a'),
    col(new THREE.CylinderGeometry(0.026, 0.022, 0.05, 6).translate(top.x, y - 0.036, top.z), body),
    col(new THREE.CylinderGeometry(0.012, 0.012, 0.008, 6).translate(top.x, y - 0.065, top.z), '#8a5a3a'),
  ];
}
function mushroom(p: THREE.Vector3, s: number, cap: string): Piece[] {
  return [
    col(new THREE.CylinderGeometry(0.014 * s, 0.018 * s, 0.04 * s, 6).translate(p.x, p.y + 0.02 * s, p.z), '#f6ead0'),
    col(new THREE.SphereGeometry(0.036 * s, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1).translate(p.x, p.y + 0.036 * s, p.z), cap),
    col(ico(0.006 * s).translate(p.x + 0.014 * s, p.y + 0.058 * s, p.z + 0.006 * s), '#fbf3e6'),
    col(ico(0.005 * s).translate(p.x - 0.008 * s, p.y + 0.06 * s, p.z - 0.012 * s), '#fbf3e6'),
  ];
}
/** a thing facing local +X (the camera side) at a surface point */
function facing(g: THREE.BufferGeometry, p: THREE.Vector3, n: THREE.Vector3) {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(n.x, 0, n.z).normalize());
  return g.applyQuaternion(q).translate(p.x, p.y, p.z);
}

/** surface finder on the tree geometry (rays toward the trunk axis) */
function surfaceOf(tree: THREE.BufferGeometry) {
  const mesh = new THREE.Mesh(tree, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const ray = new THREE.Raycaster();
  return {
    side(a: number, y: number, cy = y) {
      const o = at(a, 2, y);
      ray.set(o, new THREE.Vector3(0, cy, 0).sub(o).normalize());
      const h = ray.intersectObject(mesh, false)[0];
      return h ? { p: h.point, n: o.clone().setY(0).normalize() } : null;
    },
    under(a: number, r: number) {
      ray.set(at(a, r, 0.05), new THREE.Vector3(0, 1, 0));
      const h = ray.intersectObject(mesh, false).find((x) => x.point.y > Y1 - 0.04);
      return h ? h.point : null;
    },
  };
}

/** the coloured deco for a stage, built on that stage's tree geometry; non-indexed position / normal / color */
export function decoGeoFor(tree: THREE.BufferGeometry, stage: number) {
  const ps: Piece[] = [];
  const S = (k: number) => stage >= k;
  const r = rng(90 + stage);
  // the main crown's band (it rises with the trunk stretch)
  const cb = Y1 + liftOf(stage), ct = 1 + liftOf(stage);
  if (stage <= 0) {
    // the sprout's tiny round door and a pebble step
    const d = new THREE.CircleGeometry(0.075, 12).scale(1, 1.3, 1);
    ps.push(col(facing(d, new THREE.Vector3(0.4, 0.09, 0), new THREE.Vector3(1, 0, 0)), '#a8673c'));
    ps.push(col(facing(new THREE.TorusGeometry(0.08, 0.012, 4, 14).scale(1, 1.3, 1), new THREE.Vector3(0.395, 0.09, 0), new THREE.Vector3(1, 0, 0)), '#e6ddc8'));
    ps.push(col(new THREE.CylinderGeometry(0.07, 0.08, 0.025, 8).translate(0.52, 0.012, 0), '#e6ddc8'));
    ps.push(...flower(at(0.75, 0.45, 0), '#ffffff', 1.3));
  }
  const surf = surfaceOf(tree);
  // 1: three flowers by the steps
  if (S(1)) [[0.62, 0.44, '#ffffff'], [-0.66, 0.43, '#ffb3c8'], [0.95, 0.4, '#ffe27a']].forEach(([a, rr, c]) => ps.push(...flower(at(a as number, rr as number, 0), c as string, 1.5)));
  // 2: a round window beside the door
  if (S(2)) {
    const wy = Math.min(0.3, Y0 + 0.07 * GROW[stage].k);
    const h = surf.side(-0.62, wy, wy);
    if (h) {
      const p = h.p.clone().addScaledVector(h.n, 0.006);
      ps.push(col(facing(new THREE.CircleGeometry(0.045, 12), p, h.n), '#5c7fa8'));
      ps.push(col(facing(new THREE.TorusGeometry(0.048, 0.011, 4, 14), p, h.n), '#f2e2b8'));
      ps.push(col(facing(new THREE.BoxGeometry(0.09, 0.008, 0.006), p.clone().addScaledVector(h.n, 0.004), h.n), '#f2e2b8'));
      ps.push(col(facing(new THREE.BoxGeometry(0.008, 0.09, 0.006), p.clone().addScaledVector(h.n, 0.004), h.n), '#f2e2b8'));
    }
  }
  // 3: mushrooms at the roots
  if (S(3)) ps.push(...mushroom(at(1.05, 0.36, 0), 1.3, '#f5907c'), ...mushroom(at(-1.15, 0.37, 0), 1.0, '#f2b63c'), ...mushroom(at(-1.0, 0.44, 0), 0.75, '#f5907c'));
  // 4: two lanterns hang under the crown
  const lanternsAt = [[0.75, 0.46], [-0.75, 0.46], ...(S(7) ? [[1.45, 0.5], [-1.45, 0.5]] : [])];
  if (S(4)) for (const [a, rr] of lanternsAt) { const t = surf.under(a, rr); if (t) ps.push(...lantern(t, 0.05, a > 0 ? '#ffd27a' : '#ffb07c')); }
  // 5: blossoms on the crown's front
  const dots = (n: number, colours: string[], rad: number, seed: number) => {
    const rr = rng(seed);
    for (let i = 0, k = 0; i < n * 4 && k < n; i++) {
      const a = (rr() - 0.5) * 2.4, y = cb + 0.1 + rr() * (ct - cb - 0.18);
      const h = surf.side(a, y, y);
      if (!h || h.p.y < cb + 0.06) continue;
      ps.push(col(new THREE.SphereGeometry(rad, 5, 3).scale(1, 0.8, 1).translate(h.p.x, h.p.y, h.p.z), colours[k % colours.length]));
      k++;
    }
  };
  if (S(5)) dots(stage >= 8 ? 12 : 9, ['#f7a9c0', '#ffd3df', '#f39ab4'], 0.028, 7);
  // 6: a swing under the right branch
  if (S(6)) {
    // a swing hangs from the crown's underside on the right
    const t = surf.under(1.05, 0.5);
    if (t) {
      const low = 0.14;
      for (const dz of [-0.045, 0.045]) ps.push(col(new THREE.CylinderGeometry(0.003, 0.003, t.y - low, 3, 1, true).translate(t.x, (t.y + low) / 2, t.z + dz), '#7a5236'));
      ps.push(col(new THREE.BoxGeometry(0.05, 0.012, 0.12).translate(t.x, low, t.z), '#d39a5e'));
    }
  }
  // 7: fruit
  if (S(7)) dots(6, ['#f6b14a', '#ffe08a'], 0.026, 19);
  // 8: bunting between the two branch tips, and a ring of flowers
  if (S(8)) {
    // bunting strung under the crown, from one side to the other across the front
    const A = surf.under(-1.2, 0.55) ?? new THREE.Vector3(0.2, cb, -0.5), B = surf.under(1.2, 0.55) ?? new THREE.Vector3(0.2, cb, 0.5);
    const n = 11, pts: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const p = A.clone().lerp(B, t);
      p.y -= Math.sin(t * Math.PI) * 0.1;
      p.x += Math.sin(t * Math.PI) * 0.34;
      pts.push(p);
    }
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[i + 1];
      ps.push(col(branchLine(a, b, 0.0025), '#7a5236'));
      const m = a.clone().lerp(b, 0.5);
      const tri = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a.x + 0.002, a.y, a.z), new THREE.Vector3(m.x + 0.002, m.y - 0.06, m.z), new THREE.Vector3(b.x + 0.002, b.y, b.z)]);
      tri.computeVertexNormals();
      ps.push(col(tri, ['#ef6f8e', '#f2d45a', '#8cc4f4', '#fbf3e6'][i % 4]));
    }
    for (let i = 0; i < 5; i++) ps.push(...flower(at(-2.0 + i * 1.0 + r() * 0.2, 0.52 + r() * 0.06, 0), ['#ffffff', '#ffb3c8', '#ffe27a'][i % 3], 1.4));
  }
  return bake(ps);
}
function branchLine(a: THREE.Vector3, b: THREE.Vector3, r: number) {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r, r, len, 3, 1, true).translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  return g.translate(a.x, a.y, a.z);
}
function bake(ps: Piece[]) {
  const c = new THREE.Color();
  const gs = ps.map(({ g, c: hex }) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
    if (!n.attributes.normal) n.computeVertexNormals();
    c.set(hex);
    const a = new Float32Array(n.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
    n.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return n;
  });
  const g = gs.length ? mergeGeometries(gs) : new THREE.BufferGeometry();
  for (const x of gs) x.dispose();
  for (const p of ps) p.g.dispose();
  return g;
}

// ---- the stage-up moment -------------------------------------------------------------------------------------------------------------
/** a painted leaf-dab card set: Van Gogh style short strokes in leaf greens, blossom pink and cream (4 cells, alpha cut, no glow) */
function dabTex() {
  return canvasTex(256, 64, (g) => {
    const cols = [['#5fb257', '#9ad46a', '#3d8a4f'], ['#f7a9c0', '#ffd3df', '#d9809e'], ['#9ad46a', '#c8f0a0', '#5fb257'], ['#ffe08a', '#fff6de', '#f5b95a']];
    cols.forEach((cc, k) => {
      const ox = k * 64;
      for (let s = 0; s < 4; s++) {
        g.strokeStyle = cc[s % 3];
        g.lineWidth = 15 - s * 2.5;
        g.lineCap = 'round';
        g.beginPath();
        const y = 22 + s * 7;
        g.moveTo(ox + 12, y + 6);
        g.quadraticCurveTo(ox + 32, y - 10 + s * 2, ox + 52, y + 2);
        g.stroke();
      }
    });
  });
}

export type StageFx = { mesh: THREE.InstancedMesh; start: (x: number, y: number, z: number, size: number) => void; tick: (dt: number, cam: THREE.Camera) => void; dispose: () => void };
/** the puff of painted dabs at a stage-up: ~28 short strokes burst from the crown, drift and shrink away (one draw, only while it runs) */
export function createStageFx(bendMat: <M extends THREE.Material>(m: M, key: string) => M): StageFx {
  const N = 28;
  const tex = dabTex();
  const geo = new THREE.PlaneGeometry(1, 0.42);
  const cell = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  geo.setAttribute('aCell', cell);
  const mat = bendMat(new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, fog: false }), 'growdab');
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.vertexShader = 'attribute float aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = vec2((uv.x + aCell) * 0.25, uv.y);\n#endif');
  };
  const k0 = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => k0() + 'growdab';
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 2;
  const ps = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), rot: 0, spin: 0, s: 1, life: 0 }));
  let t = 9;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), qz = new THREE.Quaternion(), sc = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
  return {
    mesh,
    start(x, y, z, size) {
      const r = rng((Date.now() & 0xffff) + 3);
      ps.forEach((d, i) => {
        const a = r() * Math.PI * 2, up = r();
        d.p.set(x + Math.cos(a) * size * 0.35, y + (up - 0.3) * size * 0.5, z + Math.sin(a) * size * 0.35);
        d.v.set(Math.cos(a) * (2 + r() * 3), 1.5 + up * 3.5, Math.sin(a) * (2 + r() * 3)).multiplyScalar(size / 7);
        d.rot = r() * Math.PI * 2;
        d.spin = (r() - 0.5) * 4;
        d.s = (0.7 + r() * 0.6) * size * 0.3;
        d.life = 0.75 + r() * 0.5;
        cell.setX(i, i % 4);
      });
      cell.needsUpdate = true;
      t = 0;
      mesh.visible = true;
    },
    tick(dt, cam) {
      if (!mesh.visible) return;
      t += dt;
      let alive = 0;
      ps.forEach((d, i) => {
        const k = t / d.life;
        const s = k >= 1 ? 0 : d.s * Math.sin(Math.min(1, k * 4) * Math.PI * 0.5) * (1 - k * k);
        if (s > 0) alive++;
        d.v.y -= 6 * dt * (d.s / 1.2);
        d.v.multiplyScalar(Math.exp(-1.8 * dt));
        d.p.addScaledVector(d.v, dt);
        d.rot += d.spin * dt;
        qz.setFromAxisAngle(Z, d.rot);
        q.copy(cam.quaternion).multiply(qz);
        mesh.setMatrixAt(i, m.compose(d.p, q, sc.set(s, s, s)));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (!alive && t > 0.3) mesh.visible = false;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}

/**
 * the tree's scale through a stage-up (t = seconds since it started): a little squash, the swap to the new stage at the bottom of the
 * squash (SWAP_AT), then a soft spring to the new size with one small overshoot. No glow, no flash.
 */
export const SWAP_AT = 0.16;
export const GROW_DUR = 1.1;
export function growScale(t: number, from: number, to: number) {
  if (t < SWAP_AT) return from * (1 - 0.07 * Math.sin((t / SWAP_AT) * Math.PI * 0.5));
  const u = Math.min(1, (t - SWAP_AT) / (GROW_DUR - SWAP_AT));
  const start = from * 0.93;
  // damped spring toward `to`
  const e = 1 - Math.exp(-6 * u) * Math.cos(u * 9);
  return start + (to - start) * (u >= 1 ? 1 : e);
}
