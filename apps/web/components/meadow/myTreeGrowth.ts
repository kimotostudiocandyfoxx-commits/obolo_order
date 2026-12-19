import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex, lump } from './look';
import { rng } from '@/lib/meadow/world';

/**
 * My Tree grows (owner 2026-12-19, v3): 8 stages by the works displayed inside it (thresholds in lib/planet/planets.ts growthStage),
 * plus stage 0 = a sprout. ONE base tree (the gouache GLB tree-mytree-g3d: door, steps), never 8 models, always in its own proportions
 * (uniform scale only; the v2 trunk stretch was rejected), and every bit of tree foliage is the ORIGINAL crown:
 *   - the crown gets fuller and wider in tiers: pieces of the crown's own surface (its side clumps, mid-tone paint: never the sunlit
 *     yellow top) are copied and pushed outward as new clumps; their rims stay on the crown (no seams, no floating puffs);
 *   - branches reach outward under the new clumps, the buttress roots widen;
 *   - the lanterns and the swing: a small painted props mesh (brushy vertex colour, panels / grain / rope twist) with its own ink hull;
 *   - the small coloured things (the window, the bunting): ONE vertex-coloured toon mesh
 *     with no ink hull (small details).
 * All tree parts are merged into one geometry: 1 draw + its ink hull. Only one My Tree is drawn per plaza (cost = the largest stage).
 * Unit space = the GLB normalised to height 1, base at y 0, centred; local +X is the door side (HOME_YAW turns it to face the camera).
 */

/** the tree's uniform scale per stage (x the old meadow tree); stage 0 is the sprout (its own small geometry) */
export const STAGE_SCALE: readonly number[] = [0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.32];
export const MAX_STAGE = 8;
/** the crown's underside (lanterns, the swing and the bunting hang below it) */
const Y1 = 0.33;
/** the crown's centre (the new clumps push out from here) */
const CROWN_C = new THREE.Vector3(0, 0.62, 0);

// the GLB atlas: a bark patch (flipY = false: v is the image row) for the roots / branches; a leaf patch for the sprout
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
  const g = new THREE.CylinderGeometry(r1, r0, len, 7, 1, !cap);
  g.translate(0, len / 2, 0);
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())));
  g.translate(from.x, from.y, from.z);
  return uvPaint(g, 'bark');
}
/** the angle a (0 = the door side, + toward local +Z) and radius r on the ground plane */
const at = (a: number, r: number, y: number) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);

/**
 * the new clumps: [the stage they appear, the direction from the crown centre, how far they push out]. All roughly horizontal (the
 * crown's sides: mid-tone paint), mirrored left / right, so the crown widens in tiers: the middle sides (3), the upper front sides (5),
 * the lower back sides (7); every clump grows a little more at each later stage.
 */
const CLUMPS: { at: number; dir: [number, number, number]; push: number }[] = [
  { at: 3, dir: [0.2, -0.02, 1], push: 0.1 }, { at: 3, dir: [0.2, -0.02, -1], push: 0.1 },
  { at: 5, dir: [0.75, 0.12, 0.66], push: 0.09 }, { at: 5, dir: [0.75, 0.12, -0.66], push: 0.09 },
  { at: 7, dir: [-0.35, -0.22, 0.92], push: 0.1 }, { at: 7, dir: [-0.35, -0.22, -0.92], push: 0.1 },
];
/** a clump copies the crown surface inside this cone round its direction */
const CLUMP_COS = Math.cos((21 * Math.PI) / 180);

/** the base tree and the crown pieces the new clumps are made of */
export type HomeParts = { base: THREE.BufferGeometry; pieces: THREE.BufferGeometry[] };
/** cut each clump's piece out of the GLB crown (its original triangles: mesh, paint, normals) */
export function prepareHome(base: THREE.BufferGeometry): HomeParts {
  const P = base.attributes.position as THREE.BufferAttribute;
  const I = base.index!.array;
  const v = new THREE.Vector3();
  const pieces = CLUMPS.map((c) => {
    const d = new THREE.Vector3(...c.dir).normalize();
    const idx: number[] = [];
    for (let t = 0; t < I.length; t += 3) {
      v.set(0, 0, 0);
      for (let j = 0; j < 3; j++) v.x += P.getX(I[t + j]) / 3, v.y += P.getY(I[t + j]) / 3, v.z += P.getZ(I[t + j]) / 3;
      if (v.y < 0.36) continue;
      if (v.sub(CROWN_C).normalize().dot(d) > CLUMP_COS) idx.push(I[t], I[t + 1], I[t + 2]);
    }
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, base.attributes[k]);
    g.setIndex(idx);
    const flat = g.toNonIndexed();
    const out = mergeVertices(flat, 1e-5);
    flat.dispose();
    return out;
  });
  return { base, pieces };
}
/** a clump at a stage: its piece pushed out from the crown centre, most in the middle, its rim staying on the crown */
function clumpAt(piece: THREE.BufferGeometry, dir: THREE.Vector3, push: number) {
  const g = piece.clone();
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3(), r = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    r.copy(v).sub(CROWN_C).normalize();
    // the middle moves out as one piece (the lumps keep their shape and paint), only the rim eases back onto the crown
    const w = THREE.MathUtils.smoothstep(r.dot(dir), CLUMP_COS, CLUMP_COS + (1 - CLUMP_COS) * 0.45);
    v.addScaledVector(dir, push * w).y += 0.015 * w;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}
/** the parts added at a stage (cumulative), unit space, all in the base format */
function growthParts(parts: HomeParts, stage: number) {
  const out: THREE.BufferGeometry[] = [];
  const S = (n: number) => stage >= n;
  CLUMPS.forEach((c, i) => {
    if (!S(c.at)) return;
    out.push(clumpAt(parts.pieces[i], new THREE.Vector3(...c.dir).normalize(), c.push + 0.015 * (stage - c.at)));
  });
  // 4: buttress roots, wider with each stage
  if (S(4)) {
    // low and long (they read as roots spreading over the ground, never as boulders), reaching a little further at each stage
    const rk = 1 + (stage - 4) * 0.06;
    [1.05, -1.05, 2.3, -2.3].forEach((a) => out.push(barkLump(0.06 * rk, Math.cos(a) * 0.31 * rk, 0.01, Math.sin(a) * 0.31 * rk, 2.8, 0.55, 1.0, -a)));
  }
  // 6: branches reach outward (not up) under the side clumps
  if (S(6)) for (const s of [-1, 1]) out.push(branch(new THREE.Vector3(0.02, 0.3, s * 0.12), new THREE.Vector3(0.08, 0.42, s * (0.56 + 0.03 * (stage - 6))), 0.045, 0.025));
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
  const list = st <= 0 ? sproutParts() : [parts.base, ...growthParts(parts, st)];
  const g = mergeGeometries(list.map(indexedPNU));
  for (const p of list) if (p !== parts.base) p.dispose();
  g.computeBoundingSphere();
  g.computeBoundingBox();
  leafMaskOf(g, st <= 0 ? 'sprout' : 'tree');
  return g;
}

/**
 * The member-colour mask (owner 12/19: the colour went onto the trunk, roots, stairs and moss): a vertex attribute `aLeaf`, 1 on the
 * crown's foliage, 0 on the trunk, roots, door, stairs (and on the sprout's mound and stem). The leaf shader (HOME_LEAF_GLSL) tints a texel
 * with the member colour only where aLeaf is 1 AND the paint is leaf green; everything else keeps the tree's own painted colours.
 * Unit space (the GLB tree, the sprout model: both height 1, base at 0).
 */
export function leafMaskOf(g: THREE.BufferGeometry, kind: 'tree' | 'sprout') {
  const p = g.attributes.position as THREE.BufferAttribute;
  const a = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z);
    // the crown: high up, or out from the trunk; the trunk's forks under the crown (near the axis) stay bark
    // (the door side's trunk bulges out to ~0.29: there the crown starts further out)
    const front = x > 0 && Math.abs(Math.atan2(z, x)) < 0.6;
    a[i] = kind === 'sprout' ? (y > 0.58 ? 1 : 0) : y > 0.5 || (y > 0.4 && r > 0.2) || (y > 0.24 && r > (front ? 0.3 : 0.24)) ? 1 : 0;
  }
  g.setAttribute('aLeaf', new THREE.BufferAttribute(a, 1));
  return g;
}
/**
 * the plaza leaf shader for My Tree (MeadowCanvas leafMat with mask): the painted map re-tinted with the tree's own green (uBaseCrown, as it
 * always was), then the member colour (vCrown) laid only on the masked foliage where the paint is green (bark, wood, stone and
 * the trunk's moss keep their own colours). Expects `vCrown`, `vLeaf`, `uBaseCrown`.
 */
export const HOME_LEAF_GLSL = `
  { vec3 c0 = diffuseColor.rgb;
    float ratio = c0.g / max(c0.r, 0.02);
    float leaf = smoothstep(0.6, 0.8, ratio);
    float lum = dot(c0, vec3(0.3, 0.55, 0.15));
    float k = smoothstep(0.18, 0.62, lum);
    vec3 baseT = mix(uBaseCrown * 0.62, uBaseCrown * 1.12 + vec3(0.08, 0.07, -0.04), k);
    vec3 memT = mix(vCrown * 0.62, vCrown * 1.12 + vec3(0.08, 0.07, -0.04), k);
    vec3 col = mix(c0 * vec3(1.0, 0.93, 0.86), baseT, leaf);
    diffuseColor.rgb = mix(col, memT, leaf * vLeaf * step(0.002, distance(vCrown, uBaseCrown))); }`;

// ---- the coloured deco (one vertex-coloured mesh) ------------------------------------------------------------------------------------
type Piece = { g: THREE.BufferGeometry; c: string };
const col = (g: THREE.BufferGeometry, c: string): Piece => ({ g, c });
/** a thing facing local +X (the camera side) at a surface point */
function facing(g: THREE.BufferGeometry, p: THREE.Vector3, n: THREE.Vector3) {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(n.x, 0, n.z).normalize());
  return g.applyQuaternion(q).translate(p.x, p.y, p.z);
}

/** a flat thing (facing +Z) turned to face the 3D normal n (kept upright: its local Y stays as near world up as the normal allows) */
function facing3(g: THREE.BufferGeometry, p: THREE.Vector3, n: THREE.Vector3) {
  const z = n.clone().normalize(), x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x);
  return g.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z)).translate(p.x, p.y, p.z);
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
    /** the surface's own normal round a hit (a plane through four nearby hits, facing out): a flat thing laid here sits on the bark */
    normalAt(a: number, y: number) {
      const hit = (aa: number, yy: number) => this.side(aa, yy)?.p ?? null;
      const l = hit(a - 0.09, y), r = hit(a + 0.09, y), u = hit(a, y + 0.05), d = hit(a, y - 0.05);
      const rad = at(a, 1, 0);
      if (!l || !r || !u || !d) return rad;
      const n = r.clone().sub(l).cross(u.clone().sub(d)).normalize();
      return n.dot(rad) < 0 ? n.negate() : n;
    },
    /** how far the surface stands out along n at q (positive: the bark is in front of q) */
    proud(q: THREE.Vector3, n: THREE.Vector3) {
      ray.set(q.clone().addScaledVector(n, 0.3), n.clone().negate());
      const h = ray.intersectObject(mesh, false)[0];
      return h ? 0.3 - h.distance : -1;
    },
    under(a: number, r: number) {
      ray.set(at(a, r, 0.05), new THREE.Vector3(0, 1, 0));
      const h = ray.intersectObject(mesh, false).find((x) => x.point.y > Y1 - 0.07);
      return h ? h.point : null;
    },
  };
}

/** the coloured deco for a stage, built on that stage's tree geometry; non-indexed position / normal / color */
export function decoGeoFor(tree: THREE.BufferGeometry, stage: number, opts: { sproutModel?: boolean } = {}) {
  const ps: Piece[] = [];
  const S = (k: number) => stage >= k;
  const cb = Y1;
  if (stage <= 0 && !opts.sproutModel) {
    // the procedural sprout's tiny round door and a pebble step
    const d = new THREE.CircleGeometry(0.075, 12).scale(1, 1.3, 1);
    ps.push(col(facing(d, new THREE.Vector3(0.4, 0.09, 0), new THREE.Vector3(1, 0, 0)), '#a8673c'));
    ps.push(col(facing(new THREE.TorusGeometry(0.08, 0.012, 4, 14).scale(1, 1.3, 1), new THREE.Vector3(0.395, 0.09, 0), new THREE.Vector3(1, 0, 0)), '#e6ddc8'));
    ps.push(col(new THREE.CylinderGeometry(0.07, 0.08, 0.025, 8).translate(0.52, 0.012, 0), '#e6ddc8'));
  }
  const surf = surfaceOf(tree);
  // 2: a round window beside the door
  if (S(2)) {
    // (owner 12/19: its lower left sank into the bark) laid on the trunk's own surface normal, pushed out just enough that no point of
    // the ring is inside the bark, with a thin darker contact ring behind it
    const h = surf.side(-0.62, 0.24, 0.24);
    if (h) {
      const n = surf.normalAt(-0.62, 0.24);
      const R = 0.06;
      let out = 0;
      for (let k = 0; k < 16; k++) {
        const t = (k / 16) * Math.PI * 2;
        const tang = new THREE.Vector3(0, 1, 0).cross(n).normalize();
        const up = n.clone().cross(tang).normalize();
        const q = h.p.clone().addScaledVector(tang, Math.cos(t) * R).addScaledVector(up, Math.sin(t) * R);
        out = Math.max(out, surf.proud(q, n));
      }
      const p = h.p.clone().addScaledVector(n, Math.max(0, out) + 0.008);
      ps.push(col(facing3(new THREE.TorusGeometry(0.056, 0.009, 4, 16), p.clone().addScaledVector(n, -0.006), n), '#7a5236'));
      ps.push(col(facing3(new THREE.CircleGeometry(0.045, 14), p, n), '#5c7fa8'));
      ps.push(col(facing3(new THREE.TorusGeometry(0.048, 0.011, 4, 16), p, n), '#f2e2b8'));
      ps.push(col(facing3(new THREE.BoxGeometry(0.09, 0.008, 0.006), p.clone().addScaledVector(n, 0.004), n), '#f2e2b8'));
      ps.push(col(facing3(new THREE.BoxGeometry(0.008, 0.09, 0.006), p.clone().addScaledVector(n, 0.004), n), '#f2e2b8'));
    }
  }
  // 4+: the lanterns and (6+) the swing are the painted props mesh (propsGeoFor); no code-made berries or blossoms (owner)
  // 8: bunting (the flat flowers and mushrooms that lay by the roots were removed: owner, they read as unclear flat patches)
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

// ---- the hanging props (lanterns, swing): painted vertex colour + their own ink hull ----------------------------------------------------
/** brushy paint on a piece: a base colour, a darker stroke colour by a pattern (fn of the local position), soft shade underneath */
type Paint = { base: string; stroke: string; pat: (x: number, y: number, z: number) => number };
function painted(g: THREE.BufferGeometry, paint: Paint): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
  n.computeVertexNormals();
  const p = n.attributes.position as THREE.BufferAttribute, nn = n.attributes.normal as THREE.BufferAttribute;
  const a = new THREE.Color(paint.base), b = new THREE.Color(paint.stroke), c = new THREE.Color();
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    c.copy(a).lerp(b, THREE.MathUtils.clamp(paint.pat(x, y, z), 0, 1));
    // a dry-brush wobble and a soft darker underside (no flat fill)
    const k = (1 + 0.07 * Math.sin(x * 211 + y * 157) * Math.sin(z * 173 - y * 97)) * (0.86 + 0.14 * THREE.MathUtils.smoothstep(nn.getY(i), -0.8, 0.6));
    col.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  n.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return n;
}
/** a paper lantern: a hook cord, a wooden cap, a round warm paper body with ribs (darker rib lines between the panels), a bottom ring */
function lanternProp(top: THREE.Vector3, drop: number, s: number, paper: string) {
  const y = top.y - drop;
  // bottom to top (the lathe's faces point outward)
  const prof = [[0.004, -0.066], [0.016, -0.064], [0.03, -0.047], [0.03, -0.02], [0.018, -0.004], [0.005, 0.0]].map(([r, h]) => new THREE.Vector2(r * s, h * s));
  const body = new THREE.LatheGeometry(prof, 7);
  const bp = body.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) {
    const a = Math.atan2(bp.getZ(i), bp.getX(i)), k = 1 + 0.06 * Math.cos(a * 7);
    bp.setXYZ(i, bp.getX(i) * k, bp.getY(i), bp.getZ(i) * k);
  }
  body.translate(top.x, y - 0.008 * s, top.z);
  const cx = top.x, cz = top.z;
  const rib = (x: number, _y: number, z: number) => Math.pow(Math.abs(Math.cos(Math.atan2(z - cz, x - cx) * 3.5)), 14);
  const wood: Paint = { base: '#9a643c', stroke: '#6e4428', pat: (x, yy) => 0.5 + 0.5 * Math.sin(yy * 400 + x * 50) };
  return [
    painted(new THREE.CylinderGeometry(0.0035, 0.0035, drop, 3, 1, true).translate(top.x, top.y - drop / 2 + 0.004, top.z), { base: '#7a5236', stroke: '#5c3c26', pat: (_x, yy) => 0.5 + 0.5 * Math.sin(yy * 900) }),
    painted(new THREE.ConeGeometry(0.027 * s, 0.017 * s, 7, 1, true).translate(top.x, y, top.z), wood),
    painted(body, { base: paper, stroke: '#e3a05a', pat: rib }),
    painted(new THREE.CylinderGeometry(0.012 * s, 0.014 * s, 0.008 * s, 7, 1, true).translate(top.x, y - 0.076 * s, top.z), wood),
  ];
}
/** a swing: two twisted ropes and a rounded plank seat with wood grain */
function swingProp(top: THREE.Vector3, low: number) {
  const out: THREE.BufferGeometry[] = [];
  for (const dz of [-0.05, 0.05]) {
    const len = top.y - low;
    const rope = new THREE.CylinderGeometry(0.005, 0.005, len, 4, 5, true).translate(top.x, (top.y + low) / 2, top.z + dz);
    out.push(painted(rope, { base: '#c39a62', stroke: '#8c6438', pat: (x, yy, z) => 0.5 + 0.5 * Math.sin(yy * 260 + Math.atan2(z - top.z - dz, x - top.x) * 2) }));
  }
  const seat = new THREE.CapsuleGeometry(0.014, 0.13, 2, 6).rotateX(Math.PI / 2).scale(1.6, 0.7, 1).translate(top.x, low - 0.004, top.z);
  out.push(painted(seat, { base: '#cf9a5e', stroke: '#9a6a3e', pat: (x, yy, z) => 0.5 + 0.5 * Math.sin(x * 160 + Math.sin(z * 40) * 2 + yy * 30) }));
  return out;
}
/** the lanterns (4+, two more at 7) and the swing (6+) hanging under the crown: one vertex-coloured geometry (null below stage 4) */
export function propsGeoFor(parts: HomeParts, stage: number): THREE.BufferGeometry | null {
  if (stage < 4) return null;
  const surf = surfaceOf(parts.base);
  const out: THREE.BufferGeometry[] = [];
  const lanterns: [number, number][] = [[0.75, 0.46], [-0.75, 0.46], ...(stage >= 7 ? ([[1.45, 0.5], [-1.45, 0.5]] as [number, number][]) : [])];
  lanterns.forEach(([a, r], i) => {
    const t = surf.under(a, r);
    if (t) out.push(...lanternProp(t, 0.045, 1.15, i % 2 ? '#ffe0a8' : '#ffecc0'));
  });
  if (stage >= 6) {
    const t = surf.under(1.05, 0.5);
    if (t) out.push(...swingProp(t, 0.14));
  }
  if (!out.length) return null;
  const g = mergeGeometries(out);
  for (const x of out) x.dispose();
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
