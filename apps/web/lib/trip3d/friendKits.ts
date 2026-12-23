import type { MemberColorId } from '@/lib/planet/memberColor';
import type { RobeStyle } from '@/lib/memberColor/robeRecolour';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FriendKitId } from '@/lib/planet/planets';
import { HEAD_H_NOMINAL, chinOfGeo, headFitFor, type CleanGlassesFit } from '@/lib/user/head3dFit';

/**
 * FRIEND KITS (client 2026-12-18, R114 feedback): light "simplified friend" bodies that carry a member's own head, shared by every planet
 * scene. Three kits, all procedural, shared and instanced (per kit: 1 body draw + 1 wing draw, whatever the crowd size):
 *   cloud     - the head on a small pastel cloud cushion (4 low puffs, tinted, never plain white) with two tiny stubby wings that flap fast
 *   butterfly - a tiny plain sphere body (no face, no dots) with a soft collar, and two BIG spotted wings that swing back and forth
 *   crane     - a low-poly paper crane (flat facets) in pastel paper, wings flap up and down; the crane's neck is kept low (under the chin)
 * Heads: the member's full 3D head for the nearest few (1 draw each), a camera-facing head card from a baked atlas for the rest (1 draw),
 * or with headMode 'face' a "pillow" head for everyone (the head card bulged into a dome, 256 tris, 1 draw). The head is scaled against
 * the body (headScale, ~0.6: a hero-sized head on a tiny body reads creepy).
 * Units: 1 = the figure height; the caller scales (s). Every body is <= 300 triangles. Colours: one accent per friend (the tree it belongs
 * to); each kit derives its pastel body / wing / spot colours from it.
 * The host scene injects its look: the toon ramp and a material decorator (e.g. the meadow's globe bend).
 */
export type KitId = 'sit' | 'stand' | 'lie' | 'cloud' | 'butterfly' | 'crane';
export const KITS: KitId[] = ['sit', 'stand', 'lie', 'cloud', 'butterfly', 'crane'];
/** the tiny-body-on-a-tiny-Bati kits (postures of one design) */
export const RIDER = (k: KitId) => k === 'sit' || k === 'stand' || k === 'lie';
/** the kits `mix` picks from (sit is the default on its own) */
const MIX: KitId[] = ['cloud', 'butterfly', 'crane'];
export type KitMode = KitId | 'mix';
/** ?friend=sit|cloud|butterfly|crane|mix (default sit, client 2026-12-18 after R115); anything else (e.g. 'leaf') returns null so the
 *  caller can keep its own look */
export function kitModeFrom(q: string | null): KitMode | null {
  if (!q) return 'sit';
  return q === 'mix' || (KITS as string[]).includes(q) ? (q as KitMode) : null;
}
/** a friend's kit: fixed per friend (a small hash of its id in mix mode) */
export function kitOf(mode: KitMode, id: number): KitId {
  if (mode !== 'mix') return mode;
  const h = Math.imul(id + 0x9e37, 0x85ebca6b) >>> 0;
  return MIX[(h >>> 7) % 3];
}


/**
 * A skin-coloured neck under the chin, merged into the head so that a head seated a little high, or hair hanging in front of the chin, never shows a gap
 * between chin and collar (stage 3B round 3). The stub's uv points at a chin texel of the head's own texture (its skin colour); it ends inside the robe collar.
 * Head units (unit height, neck at y 0), after the fit has been applied; the radius and length scale with the fit's size.
 */
export function addNeckStub(g: THREE.BufferGeometry, s: number, dx: number, chinOver: number | null): void {
  const pos = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute | undefined;
  if (!uv) return;
  const chin = chinOver ?? chinOfGeo(pos);
  let zMax = -1e9;
  for (let i = 0; i < pos.count; i++) zMax = Math.max(zMax, pos.getZ(i));
  let best = -1, bd = 1e9;
  const ty = chin + 0.06 * s;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getZ(i) < zMax - 0.25 * s) continue;
    const d = Math.abs(pos.getY(i) - ty) + Math.abs(Math.abs(pos.getX(i) - dx) - 0.09 * s) * 0.5;
    if (d < bd) { bd = d; best = i; }
  }
  if (best < 0) return;
  const u = uv.getX(best), v = uv.getY(best);
  const N = 12, r = 0.085 * s, y0 = chin - 0.55 * s, y1 = chin + 0.03 * s, z0 = -0.015 * s;
  const P: number[] = [], Nn: number[] = [], U: number[] = [], I: number[] = [];
  const base = pos.count;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
    for (const y of [y0, y1]) { P.push(dx + r * c, y, z0 + r * sn); Nn.push(c, 0, sn); U.push(u, v); }
  }
  for (let k = 0; k < N; k++) {
    const a = base + 2 * k, b = base + 2 * ((k + 1) % N);
    I.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const cat = (at: THREE.BufferAttribute, extra: number[]) => { const f = new Float32Array(at.count * at.itemSize + extra.length); for (let i = 0; i < at.count; i++) for (let c = 0; c < at.itemSize; c++) f[i * at.itemSize + c] = at.getComponent(i, c); f.set(extra, at.count * at.itemSize); return new THREE.BufferAttribute(f, at.itemSize); };
  const nrm = g.attributes.normal as THREE.BufferAttribute;
  const idx = g.index ? Array.from(g.index.array as ArrayLike<number>) : Array.from({ length: pos.count }, (_, i) => i);
  g.setAttribute('position', cat(pos, P)); g.setAttribute('normal', cat(nrm, Nn)); g.setAttribute('uv', cat(uv, U));
  g.setIndex(idx.concat(I));
  g.userData.neckStub = true;
  g.userData.chinOverride = chin; // the stub hangs below the chin: the kit must seat the face's chin, not the stub's bottom
}

/** the S tier is a 720-triangle shrink-wrap: its lens spacing renders about 6 % narrower than M / R (measured on e07, e10 long-hair and e04, stage 3B round 4), so its fit scale is raised by this factor */
export const S_TIER_SCALE = 1.06;
export const isSTier = (url: string): boolean => /(^|\/)s\.glb(\?|#|$)/.test(url);

/**
 * A CLEAN pair of round sunglasses merged into the head in its UNIT frame (before the fit turns / scales the head), placed on the baked glasses that the core found in the mesh: a flat lens
 * disc (the head texture's own dark lens texel), a gold rim (torus), a bridge and two short arms (the gold rim texel). The baked glasses, sometimes crooked, stay underneath, hidden by
 * the slightly larger lenses and the rim in front. Same material as the head, so the lighting and the tone match.
 */
export function addCleanGlasses(g: THREE.BufferGeometry, gl: CleanGlassesFit): void {
  const P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = [];
  const base = (g.attributes.position as THREE.BufferAttribute).count;
  const vert = (x: number, y: number, z: number, nx: number, ny: number, nz: number, uv: [number, number]) => { P.push(x, y, z); N.push(nx, ny, nz); U.push(uv[0], uv[1]); return base + P.length / 3 - 1; };
  const front = gl.z + 0.004, R = gl.rad, tube = Math.max(0.006, R * 0.1);
  const cs = [gl.l, gl.r];
  for (const c of cs) {
    // lens: a disc, a little domed
    const k0 = vert(c[0], c[1], front + R * 0.05, 0, 0, 1, gl.uvDark);
    const M = 28;
    for (let k = 0; k <= M; k++) { const a = (k / M) * Math.PI * 2; vert(c[0] + Math.cos(a) * R * 0.97, c[1] + Math.sin(a) * R * 0.97, front, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 1, gl.uvDark); }
    for (let k = 1; k <= M; k++) I.push(k0, k0 + k, k0 + k + 1);
    // rim: a torus around the lens, tube cross-section 8 sided
    const T = 8, rows: number[][] = [];
    for (let k = 0; k < M; k++) {
      const a = (k / M) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), row: number[] = [];
      for (let t = 0; t < T; t++) { const b = (t / T) * Math.PI * 2, cb = Math.cos(b), sb = Math.sin(b); row.push(vert(c[0] + ca * (R + tube * cb), c[1] + sa * (R + tube * cb), front + tube * sb * 0.9 + tube * 0.4, ca * cb, sa * cb, sb, gl.uvGold)); }
      rows.push(row);
    }
    for (let k = 0; k < M; k++) for (let t = 0; t < T; t++) { const a = rows[k][t], b = rows[k][(t + 1) % T], d = rows[(k + 1) % M][t], e = rows[(k + 1) % M][(t + 1) % T]; I.push(a, d, b, b, d, e); }
  }
  // bridge and arms: thin gold boxes (4 triangles each side is plenty at this size)
  const bar = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, len = Math.hypot(dx, dy, dz) || 1, ux = dx / len, uy = dy / len, uz = dz / len;
    let px = -uy, py = ux, pz = 0; const pl = Math.hypot(px, py, pz) || 1; px /= pl; py /= pl;
    const qx = uy * pz - uz * py, qy = uz * px - ux * pz, qz = ux * py - uy * px, h = tube * 0.9;
    const ring = (x: number, y: number, z: number) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => vert(x + (px * a + qx * b) * h, y + (py * a + qy * b) * h, z + (pz * a + qz * b) * h, px * a + qx * b, py * a + qy * b, pz * a + qz * b, gl.uvGold));
    const A = ring(x0, y0, z0), B = ring(x1, y1, z1);
    for (let k = 0; k < 4; k++) { const k1 = (k + 1) % 4; I.push(A[k], B[k], A[k1], A[k1], B[k], B[k1]); }
  };
  bar(gl.l[0] + R + tube, gl.l[1] + 0.01 * R, front + tube * 0.5, gl.r[0] - R - tube, gl.r[1] + 0.01 * R, front + tube * 0.5);
  bar(gl.l[0] - R - tube, gl.l[1], front, gl.l[0] - R - tube * 1.4, gl.l[1], front - 0.26);
  bar(gl.r[0] + R + tube, gl.r[1], front, gl.r[0] + R + tube * 1.4, gl.r[1], front - 0.26);
  const cat = (at: THREE.BufferAttribute, extra: number[]) => { const f = new Float32Array(at.count * at.itemSize + extra.length); for (let i = 0; i < at.count; i++) for (let c = 0; c < at.itemSize; c++) f[i * at.itemSize + c] = at.getComponent(i, c); f.set(extra, at.count * at.itemSize); return new THREE.BufferAttribute(f, at.itemSize); };
  const idx = g.index ? Array.from(g.index.array as ArrayLike<number>) : Array.from({ length: base }, (_, i) => i);
  g.setAttribute('position', cat(g.attributes.position as THREE.BufferAttribute, P)); g.setAttribute('normal', cat(g.attributes.normal as THREE.BufferAttribute, N)); g.setAttribute('uv', cat(g.attributes.uv as THREE.BufferAttribute, U));
  g.setIndex(idx.concat(I));
  g.userData.cleanGlasses = true;
}

export type HeadPart = { geo: THREE.BufferGeometry; map: THREE.Texture | null };
/** a member's head GLB: first mesh, plain floats, front to +z (yaw), unit height, neck at y 0 */
export function loadHead(url: string, yawDeg: number): Promise<HeadPart | null> {
  return new Promise((ok) => {
    const l = new GLTFLoader();
    l.setMeshoptDecoder(MeshoptDecoder);
    l.load(
      url,
      (gq) => {
        let mesh: THREE.Mesh | null = null;
        gq.scene.updateMatrixWorld(true);
        gq.scene.traverse((o) => { if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
        if (!mesh) return ok(null);
        const m0 = mesh as THREE.Mesh;
        const src = m0.geometry;
        const g = new THREE.BufferGeometry();
        for (const k of ['position', 'normal', 'uv']) {
          const at = src.attributes[k] as THREE.BufferAttribute | undefined;
          if (!at) continue;
          const f = new Float32Array(at.count * at.itemSize);
          for (let i = 0; i < at.count; i++) for (let c = 0; c < at.itemSize; c++) f[i * at.itemSize + c] = at.getComponent(i, c);
          g.setAttribute(k, new THREE.BufferAttribute(f, at.itemSize));
        }
        if (src.index) g.setIndex(Array.from(src.index.array as ArrayLike<number>));
        g.applyMatrix4(m0.matrixWorld);
        g.rotateY(THREE.MathUtils.degToRad(yawDeg));
        g.computeBoundingBox();
        const b = g.boundingBox!;
        const h = b.max.y - b.min.y;
        g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
        g.scale(1 / h, 1 / h, 1 / h);
        const fit0 = headFitFor(url), fit = fit0 && isSTier(url) ? { ...fit0, s: fit0.s * S_TIER_SCALE } : fit0; // stage 3B
        if (fit?.glasses && g.attributes.uv && !isSTier(url)) addCleanGlasses(g, fit.glasses); // the clean pair, in the unit frame, before the fit turns the head: the member's own head size on the canonical body (lib/user/head3dFit.ts); none = unchanged
        if (fit) {
          g.rotateY(fit.yaw); g.scale(fit.s, fit.s, fit.s);
          if (fit.chin != null) g.userData.chinOverride = fit.chin * fit.s; // long braids hang in front of the chin: the face's chin, scaled with the head
          if (fit.roll) { const ch = (g.userData.chinOverride as number | undefined) ?? chinOfGeo(g.attributes.position as THREE.BufferAttribute); g.translate(0, -ch, 0); g.rotateZ(fit.roll); g.translate(0, ch, 0); } // the tilt of the 2D head: about the chin, which the kit seats
          g.translate(fit.dx / HEAD_H_NOMINAL, 0, 0); g.userData.headDy = fit.dy / HEAD_H_NOMINAL;
        } // turn about the neck axis, size about the neck, then sideways (head units; the kit scales by HEAD_H_NOMINAL)
        if (!g.attributes.normal) g.computeVertexNormals();
        if (fit) addNeckStub(g, fit.s, fit.dx / HEAD_H_NOMINAL, (g.userData.chinOverride as number | undefined) ?? null);
        const map = (m0.material as THREE.MeshStandardMaterial).map ?? null;
        if (map) map.colorSpace = THREE.SRGBColorSpace;
        ok({ geo: g, map });
      },
      undefined,
      () => ok(null),
    );
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------
// geometry and textures
// ---------------------------------------------------------------------------------------------------------------------------------
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}
/** paint the whole geometry one vertex colour (so pieces can share a draw and still differ) */
function paint(g: THREE.BufferGeometry, hex: string) {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
}
/** soft "plush" normals: bend them toward the direction from a centre (rounder toon shading on low-poly balls) */
function plush(g: THREE.BufferGeometry, cx: number, cy: number, cz: number, k = 0.5) {
  const p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute;
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    a.set(p.getX(i) - cx, (p.getY(i) - cy) * 1.15, p.getZ(i) - cz).normalize();
    b.fromBufferAttribute(n, i).lerp(a, k).normalize();
    n.setXYZ(i, b.x, b.y, b.z);
  }
  return g;
}
/** flat triangles (paper facets), each wound to face away from a centre */
function facets(tris: [number[], number[], number[]][], centre: number[]) {
  const pos: number[] = [];
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), M = new THREE.Vector3(), O = new THREE.Vector3(...centre);
  for (const [a, b, c] of tris) {
    A.fromArray(a), B.fromArray(b), C.fromArray(c);
    N.subVectors(B, A).cross(C.clone().sub(A));
    M.copy(A).add(B).add(C).multiplyScalar(1 / 3).sub(O);
    if (N.dot(M) < 0) pos.push(...a, ...c, ...b);
    else pos.push(...a, ...b, ...c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** butterfly: a tiny plain ball with a soft collar (vertex-coloured; the instance colour tints both) - 240 tris */
function butterflyBody() {
  const b = new THREE.SphereGeometry(0.1, 10, 7);
  b.translate(0, 0.21, 0);
  plush(b, 0, 0.21, 0, 0.3);
  const c = new THREE.TorusGeometry(0.072, 0.03, 5, 12);
  c.rotateX(Math.PI / 2);
  c.translate(0, 0.3, 0);
  return mergeGeometries([paint(b, '#ffffff'), paint(c, '#fff4e2')]);
}
/** cloud: four low puffs (a cushion the head sits in) - 256 tris */
function cloudBody() {
  const puffs: [number, number, number, number][] = [[0, 0.22, 0, 0.16], [-0.14, 0.19, 0.02, 0.105], [0.14, 0.19, 0.02, 0.105], [0, 0.2, -0.11, 0.115]];
  const gs = puffs.map(([x, y, z, r]) => {
    const g = new THREE.SphereGeometry(r, 8, 5);
    g.scale(1, 0.78, 1);
    g.translate(x, y, z);
    return paint(plush(g, 0, 0.2, 0, 0.45), '#ffffff');
  });
  return mergeGeometries(gs);
}
/** crane: an origami body (8 facets), a neck kept low and forward (under the chin), a small bent beak, a raised tail - 20 tris */
function craneBody() {
  // the iconic origami crane PROFILE, turned side-on to the viewer (the friend faces the player, the crane's long axis runs across):
  // a diamond body, the neck rising to the left with the head bent down, the tail rising to the right, both clear of the friend's face
  const F = [-0.27, 0.24, 0], K = [0.27, 0.24, 0], T = [0, 0.31, 0], D = [0, 0.15, 0], L = [0, 0.23, 0.11], R = [0, 0.23, -0.11];
  const body: [number[], number[], number[]][] = [[T, F, L], [T, L, K], [T, K, R], [T, R, F], [D, L, F], [D, K, L], [D, R, K], [D, F, R]];
  const n1 = [-0.24, 0.21, 0.05], n2 = [-0.24, 0.21, -0.05], n3 = [-0.22, 0.28, 0], P = [-0.5, 0.56, 0], Q = [-0.62, 0.46, 0];
  const neck: [number[], number[], number[]][] = [[n1, n2, P], [n2, n3, P], [n3, n1, P], [[-0.5, 0.54, 0.028], [-0.5, 0.54, -0.028], Q], [[-0.5, 0.54, -0.028], [-0.485, 0.585, 0], Q], [[-0.485, 0.585, 0], [-0.5, 0.54, 0.028], Q]];
  const t1 = [0.24, 0.21, 0.05], t2 = [0.24, 0.21, -0.05], t3 = [0.22, 0.28, 0], TT = [0.56, 0.54, 0];
  const tail: [number[], number[], number[]][] = [[t1, t2, TT], [t2, t3, TT], [t3, t1, TT]];
  return paint(facets([...body, ...neck, ...tail], [0, 0.24, 0]), '#ffffff');
}

/**
 * sit: the friend SEATED on a tiny Bati of its own (client 2026-12-18): a plump round Bati (smaller than the 0.5 head, a little bigger than
 * the body) with two calm dot eyes, and on it a tiny rounded body (about half the head) in the member's clothing colour, legs forward over
 * the Bati's front and two hand nubs. One mesh; aPart picks the colour (0 Bati = instance tint, 1 body = per-friend colour, 2 eyes) - 372 tris
 */
/** the Bati's cat-like mouth (owner 12/19, as the hero Bati's face): two small lower half-rings side by side, centred at (0, y, z), facing +z */
function catMouth(y: number, z: number, w: number) {
  const one = (x: number) => {
    const g = new THREE.TorusGeometry(w, w * 0.3, 3, 4, Math.PI);
    g.rotateZ(Math.PI);
    g.translate(x, y + w * 0.55, z);
    return g;
  };
  return [one(-w), one(w)];
}
/** a compact blush disc on a surface point (x, y, z) facing out from the centre line */
function blushDisc(x: number, y: number, z: number, r: number) {
  const g = new THREE.CircleGeometry(r, 6);
  g.lookAt(new THREE.Vector3(x, 0, z));
  g.translate(x * 1.004, y, z + 0.0015);
  return g;
}
function riderBody(pose: 'sit' | 'stand' | 'lie') {
  // aPart: 0 Bati (instance tint), 1 robe (the robe texture on the body's own uv), 2 eyes, 3 skin (hands / feet, the member's skin)
  const part = (g: THREE.BufferGeometry, k: number) => {
    const n = g.attributes.position.count;
    g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(k), 1));
    if (k !== 1) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    return g.index ? g.toNonIndexed() : g;
  };
  const bati = new THREE.SphereGeometry(0.12, 10, 8);
  bati.scale(1.18, 0.86, 1.05);
  bati.translate(0, 0.14, 0);
  plush(bati, 0, 0.14, 0, 0.35);
  const nub = (x: number, y: number, z: number, r: number) => {
    const g = new THREE.SphereGeometry(r, 5, 4);
    g.translate(x, y, z);
    return g;
  };
  const eye = (x: number) => {
    // two small calm eyes high on the Bati's front (low dots read as nostrils)
    const g = new THREE.SphereGeometry(0.0108, 4, 3);
    g.scale(1, 1, 0.5);
    g.translate(x, 0.182, 0.114);
    return g;
  };
  // the robe: a soft bell (wider at the hem, round shoulders) so the head sits ON it with no neck; uv for the robe pattern
  const body = new THREE.SphereGeometry(0.068, 9, 6);
  {
    const pa = body.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      const y = pa.getY(i) / 0.068; // -1 bottom .. 1 top
      const w = 1.12 + 0.16 * Math.max(0, -y) - 0.1 * Math.max(0, y) * Math.max(0, y);
      pa.setXYZ(i, pa.getX(i) * w, pa.getY(i), pa.getZ(i) * w);
    }
  }
  let limbs: THREE.BufferGeometry[];
  if (pose === 'sit') {
    // seated: legs forward over the Bati's front (bare feet), little hands on the lap at the front corners of the robe
    body.scale(1, 1.08, 0.92);
    body.translate(0, 0.3, -0.012);
    limbs = [nub(-0.034, 0.25, 0.072, 0.027), nub(0.034, 0.25, 0.072, 0.027), nub(-0.066, 0.272, 0.04, 0.024), nub(0.066, 0.272, 0.04, 0.024)];
  } else if (pose === 'stand') {
    // standing upright on the Bati's top: two little feet under it, hands at the sides
    body.scale(0.95, 1.3, 0.9);
    body.translate(0, 0.335, 0);
    limbs = [nub(-0.03, 0.258, 0.012, 0.028), nub(0.03, 0.258, 0.012, 0.028), nub(-0.07, 0.33, 0.01, 0.025), nub(0.07, 0.33, 0.01, 0.025)];
  } else {
    // lying on its tummy along the Bati like the hero: body long front-to-back, feet up at the back, hands holding the front
    body.scale(0.95, 0.72, 1.45);
    body.translate(0, 0.265, -0.035);
    limbs = [nub(-0.028, 0.3, -0.12, 0.026), nub(0.028, 0.3, -0.12, 0.026), nub(-0.06, 0.255, 0.07, 0.025), nub(0.06, 0.255, 0.07, 0.025)];
  }
  // the face as the hero Bati's (owner 12/19): round eyes, the cat mouth just under them, two compact blush spots out and a little below
  const ez = (y: number, x: number) => 0.12 * 1.05 * Math.sqrt(Math.max(0, 1 - ((y - 0.14) / (0.12 * 0.86)) ** 2 - (x / (0.12 * 1.18)) ** 2));
  return mergeGeometries([part(bati, 0), part(body, 1), ...limbs.map((g) => part(g, 3)), part(eye(-0.046), 2), part(eye(0.046), 2),
    ...catMouth(0.167, ez(0.167, 0) + 0.0015, 0.0062).map((g) => part(g, 2)),
    part(blushDisc(-0.068, 0.17, ez(0.17, 0.068), 0.012), 4), part(blushDisc(0.068, 0.17, ez(0.17, 0.068), 0.012), 4)]);
}
/** sit: the hero's own Bati wings (the painted pastel wing, mirrored), sized to the little Bati, hinged on its flanks - 4 tris */
const SIT_HINGE = { x: 0.11, y: 0.15, z: -0.01 };
function sitWings() {
  const wh = 0.3, ww = wh * (342 / 512);
  const one = (side: number) => {
    const g = new THREE.PlaneGeometry(ww, wh);
    g.translate(ww / 2, wh * 0.1, 0);
    // the hero's resting pose (pitch -0.2, roll 0.25), then mirrored for the left
    g.rotateZ(0.25);
    g.rotateX(-0.2);
    if (side < 0) {
      g.scale(-1, 1, 1);
      const ix = g.index!;
      for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); }
    }
    g.translate(side * SIT_HINGE.x, SIT_HINGE.y, SIT_HINGE.z);
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(side), 1));
    g.computeVertexNormals();
    return g;
  };
  return mergeGeometries([one(1), one(-1)]);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Mercury: the simplified JELLY kit (PlanetConfig.rider.friendKit 'jelly'; design/spec/planet-characters.md). The finished lab model
// (createPlanetMini 'mercury': the member sits IN a pink-opal jelly bell up to the chest, both hands on the front rim, a calm painted face
// on the bell, curly pale tentacles) reduced to: one lathe bell with a rim opening, the tiny robe inside it, two hand nubs on the rim, a dot
// face (eyes, smile, blush) - one mesh, one material, no texture but the shared robe atlas; and six tentacles (the "wings" draw) that sway
// in the vertex shader. The bell pulses softly (vertex shader, per-friend phase), the tentacles trail it.
// ---------------------------------------------------------------------------------------------------------------------------------
/** the jelly bell's profile (radius, height) from the skirt up to the rim opening, in figure units */
const JELLY_BELL: [number, number][] = [[0.118, 0.068], [0.158, 0.082], [0.176, 0.118], [0.17, 0.168], [0.148, 0.218], [0.118, 0.252], [0.098, 0.27], [0.086, 0.262]];
/** the bell's pulse centre and the neck height of the member sitting in it */
const JELLY = { cy: 0.16, neck: 0.335, rim: 0.27 };
/** Saturn: the same bell as a squashed ball (no scalloped skirt), the member sits in the dip on top (planet-saturn.md §3, Tier S) */
const RING_BALL: [number, number][] = [[0.1, 0.07], [0.15, 0.085], [0.178, 0.12], [0.185, 0.17], [0.166, 0.22], [0.125, 0.255], [0.098, 0.27], [0.086, 0.262]];
const bellR = (y: number, prof: [number, number][] = JELLY_BELL) => {
  for (let i = 1; i < prof.length; i++) {
    const [r0, y0] = prof[i - 1], [r1, y1] = prof[i];
    if (y >= Math.min(y0, y1) && y <= Math.max(y0, y1)) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0 || 1);
  }
  return prof[2][0];
};
/** jelly: bell + robe + hands + face, aPart 0 bell (instance tint), 1 robe (atlas), 2 eyes / mouth, 3 skin, 4 blush; aShade lifts the
 *  bell's crown and rim toward white (the opal look) - about 640 tris */
function jellyBody(prof: [number, number][] = JELLY_BELL, lobes = true) {
  const part = (g: THREE.BufferGeometry, k: number, shade?: (x: number, y: number, z: number) => number) => {
    const n = g.attributes.position.count;
    g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(k), 1));
    const sh = new Float32Array(n);
    if (shade) for (let i = 0; i < n; i++) sh[i] = shade(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i));
    g.setAttribute('aShade', new THREE.BufferAttribute(sh, 1));
    if (k !== 1) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    return g.index ? g.toNonIndexed() : g;
  };
  // the bell: a 14-sided lathe, the skirt scalloped (7 soft lobes), the rim rolled inward so the opening reads
  const bell = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 14);
  {
    const p = bell.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
      const lobe = !lobes ? 1 : 1 + 0.07 * Math.cos(a * 7) * THREE.MathUtils.smoothstep(0.125 - y, 0, 0.05);
      p.setXYZ(i, x * lobe, y, z * lobe);
    }
    bell.computeVertexNormals();
    plush(bell, 0, JELLY.cy, 0, 0.3);
  }
  // closed: a floor just inside the rim opening (no see-through round the robe) and a soft underside under the skirt
  const floor = new THREE.CircleGeometry(0.092, 10);
  floor.rotateX(-Math.PI / 2);
  floor.translate(0, 0.258, 0);
  const under = new THREE.CircleGeometry(0.122, 14);
  under.rotateX(Math.PI / 2);
  under.translate(0, 0.07, 0);
  // the robe: the same soft bell as the winged kit, sat low in the opening (the rim at its chest)
  const body = new THREE.SphereGeometry(0.068, 9, 6);
  {
    const pa = body.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      const y = pa.getY(i) / 0.068;
      const w = 1.12 + 0.16 * Math.max(0, -y) - 0.1 * Math.max(0, y) * Math.max(0, y);
      pa.setXYZ(i, pa.getX(i) * w, pa.getY(i), pa.getZ(i) * w);
    }
    body.scale(1, 1.08, 0.92);
    body.translate(0, 0.31, -0.008);
  }
  const nub = (x: number, y: number, z: number, r: number) => {
    const g = new THREE.SphereGeometry(r, 5, 4);
    g.translate(x, y, z);
    return g;
  };
  // the face on the bell's front: two calm dot eyes, a small smile, two blush spots (all on the surface, a hair proud of it)
  const fy = 0.172, fz = (y: number) => bellR(y, prof) * 0.985;
  const eye = (x: number) => {
    const g = new THREE.SphereGeometry(0.0118, 5, 4);
    g.scale(1, 1, 0.45);
    g.translate(x, fy, Math.sqrt(Math.max(0, fz(fy) ** 2 - x * x)));
    return g;
  };
  const mouth = catMouth(fy - 0.017, fz(fy - 0.017) + 0.002, 0.0068);
  const blush = (x: number) => {
    const g = new THREE.CircleGeometry(0.0145, 6);
    const y = fy - 0.012, z = Math.sqrt(Math.max(0, fz(y) ** 2 - x * x));
    g.lookAt(new THREE.Vector3(x, 0, z));
    g.translate(x * 1.004, y, z + 0.002);
    return g;
  };
  // hands on the front rim (skin), a little apart, like the lab model's "both hands on the rim"
  const hands = [nub(-0.052, JELLY.rim + 0.006, 0.072, 0.024), nub(0.052, JELLY.rim + 0.006, 0.072, 0.024)];
  return mergeGeometries([
    part(bell, 0, (x, y, z) => 0.34 * THREE.MathUtils.smoothstep(y, 0.18, 0.265) + 0.22 * (1 - THREE.MathUtils.smoothstep(y, 0.07, 0.11)) + 0.07 * Math.sin(Math.atan2(z, x) * 3 + y * 20)),
    part(floor, 0, () => -0.25), part(under, 0, () => 0.3),
    part(body, 1),
    ...hands.map((g) => part(g, 3)),
    part(eye(-0.05), 2), part(eye(0.05), 2), ...mouth.map((g) => part(g, 2)),
    part(blush(-0.078), 4), part(blush(0.078), 4),
  ]);
}
/** jelly: six tentacles hanging from under the skirt (three-sided tapering tubes, 5 segments; aT 0 root .. 1 tip, aSide = the
 *  tentacle's angle for its own sway phase) - 216 tris */
function jellyTentacles() {
  const pos: number[] = [], at: number[] = [], sd: number[] = [], idx: number[] = [];
  const N = 6, K = 6;
  for (let k = 0; k < K; k++) {
    const a = (k / K) * Math.PI * 2 + Math.PI / K;
    const base = pos.length / 3;
    for (let j = 0; j <= N; j++) {
      const t = j / N;
      // down and a little outward, the tip curling out (the lab model's curly tentacles)
      const r = 0.095 + 0.012 * t + 0.03 * t * t * t, y = 0.085 - 0.155 * t + 0.025 * t * t * t;
      // a soft S along the tentacle (sideways, its own phase), thick at the root, a fine tip
      const side = 0.03 * Math.sin(t * 4.6 + k * 1.3) * Math.sqrt(t);
      const cx = Math.cos(a) * r - Math.sin(a) * side, cz = Math.sin(a) * r + Math.cos(a) * side, w = 0.022 * (1 - 0.7 * t) + 0.003;
      for (let s = 0; s < 3; s++) {
        const b = a + (s * Math.PI * 2) / 3;
        pos.push(cx + Math.cos(b) * w, y, cz + Math.sin(b) * w);
        at.push(t);
        sd.push(a);
      }
    }
    for (let j = 0; j < N; j++)
      for (let s = 0; s < 3; s++) {
        const a0 = base + j * 3 + s, a1 = base + j * 3 + ((s + 1) % 3), b0 = a0 + 3, b1 = a1 + 3;
        idx.push(a0, a1, b0, a1, b1, b0);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(at, 1));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(sd, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Pluto: the simplified CRESCENT kit (PlanetConfig.rider.friendKit 'crescent'; design/spec/planet-pluto.md §3). The finished lab model
// (createPlanetMini 'pluto': the member sits in the hollow of a crescent-moon Bati, a tiny star on the tip) reduced to: a swept crescent
// (a tapered tube along an arc, 9 x 6 segments, thick in the middle), the tiny robe in the hollow, two hand nubs on the tips, a dot face
// on the belly - one mesh, the jelly kit's parts / robe atlas; and a tiny star on one tip (the "wings" draw). The crescent rocks like a
// cradle (the whole thing, vertex shader, per-friend phase) and the star bobs. ~460 triangles.
// ---------------------------------------------------------------------------------------------------------------------------------
const CRES = { R: 0.17, A: 1.3, cy: 0.235, tube: 0.05, neck: 0.335, pivotY: 0.2 };
function crescentBody() {
  const part = (g: THREE.BufferGeometry, k: number, shade?: (x: number, y: number, z: number) => number) => {
    const n = g.attributes.position.count;
    g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(k), 1));
    const sh = new Float32Array(n);
    if (shade) for (let i = 0; i < n; i++) sh[i] = shade(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i));
    g.setAttribute('aShade', new THREE.BufferAttribute(sh, 1));
    if (k !== 1) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    return g.index ? g.toNonIndexed() : g;
  };
  // the crescent: a tapered tube along the arc (a smile, tips up), thick at the bottom
  const NU = 9, NV = 6, pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= NU; j++) {
    const u = j / NU, a = (u * 2 - 1) * CRES.A;
    const cx = Math.sin(a) * CRES.R, cyy = CRES.cy - Math.cos(a) * CRES.R;
    const r = CRES.tube * Math.pow(Math.sin(Math.PI * (0.06 + 0.88 * u)), 0.75) + 0.006;
    for (let i = 0; i < NV; i++) {
      const th = (i / NV) * Math.PI * 2;
      // ring in the plane spanned by the arc's radial direction (sin a, -cos a) and z
      const rx = Math.sin(a), ry = -Math.cos(a);
      pos.push(cx + rx * Math.cos(th) * r * 1.0, cyy + ry * Math.cos(th) * r * 1.0, Math.sin(th) * r * 1.25);
    }
  }
  for (let j = 0; j < NU; j++)
    for (let i = 0; i < NV; i++) {
      const a0 = j * NV + i, a1 = j * NV + ((i + 1) % NV), b0 = a0 + NV, b1 = a1 + NV;
      idx.push(a0, b0, a1, a1, b0, b1);
    }
  const cres = new THREE.BufferGeometry();
  cres.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  cres.setIndex(idx);
  cres.computeVertexNormals();
  plush(cres, 0, CRES.cy - CRES.R * 0.4, 0, 0.35);
  // the robe in the hollow (the same soft bell as the jelly kit's, sat low)
  const body = new THREE.SphereGeometry(0.068, 9, 6);
  {
    const pa = body.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      const y = pa.getY(i) / 0.068;
      const w = 1.12 + 0.16 * Math.max(0, -y) - 0.1 * Math.max(0, y) * Math.max(0, y);
      pa.setXYZ(i, pa.getX(i) * w, pa.getY(i), pa.getZ(i) * w);
    }
    body.scale(1, 1.08, 0.92);
    body.translate(0, 0.292, -0.004);
  }
  const nub = (x: number, y: number, z: number, r: number) => { const g = new THREE.SphereGeometry(r, 5, 4); g.translate(x, y, z); return g; };
  // the face on the belly's front (the lowest, thickest part)
  const fy = CRES.cy - CRES.R + 0.004, fz = CRES.tube * 1.25 * 0.97;
  const eye = (x: number) => { const g = new THREE.SphereGeometry(0.0095, 5, 4); g.scale(1, 1, 0.5); g.translate(x, fy + 0.012, fz); return g; };
  const mouth = catMouth(fy - 0.004, fz + 0.002, 0.0055);
  const blush = (x: number) => { const g = new THREE.CircleGeometry(0.011, 6); g.translate(x, fy + 0.002, fz + 0.002); return g; };
  const hands = [nub(-0.062, 0.275, 0.055, 0.021), nub(0.062, 0.275, 0.055, 0.021)];
  return mergeGeometries([
    part(cres, 0, (x, y, z) => 0.3 * THREE.MathUtils.smoothstep(y, CRES.cy - 0.06, CRES.cy + 0.02) + 0.07 * Math.sin(Math.atan2(z, x) * 3 + y * 20)),
    part(body, 1),
    ...hands.map((g) => part(g, 3)),
    part(eye(-0.026), 2), part(eye(0.026), 2), ...mouth.map((g) => part(g, 2)),
    part(blush(-0.04), 4), part(blush(0.04), 4),
  ]);
}
/** crescent: the tiny star on the right tip (a flattened octahedron, 8 tris), aSide / aT / aFlap / aWing2 as the other wings */
function crescentStar() {
  const g = new THREE.OctahedronGeometry(0.04, 0);
  g.scale(1, 1.15, 0.45);
  g.translate(Math.sin(CRES.A) * CRES.R + 0.012, CRES.cy - Math.cos(CRES.A) * CRES.R + 0.075, 0);
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(1), 1));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(1), 1));
  return g;
}

/** Saturn: the ring, a flat 16-segment torus tilted 20 degrees about the ball's centre (128 tris); it turns slowly in the vertex shader */
function ringBand() {
  const g = new THREE.TorusGeometry(0.265, 0.02, 4, 16);
  g.rotateX(Math.PI / 2);
  g.scale(1, 0.45, 1);
  g.rotateZ(THREE.MathUtils.degToRad(20));
  g.translate(0, JELLY.cy, 0);
  return g;
}
const ringBody = () => jellyBody(RING_BALL, false);

// ---------------------------------------------------------------------------------------------------------------------------------
// Venus: the simplified CLOUD-SEAT kit (PlanetConfig.rider.friendKit 'cloudseat'; design/spec/planet-venus.md §3). Four soft puff spheres
// with the member sunk to the waist, the tiny robe + hands as the jelly kit, a sculpted face (two dot eyes and blush: no drawn mouth, the
// hero's cloud keeps its modelled face) and two wisp ribbons trailing behind. The puffs breathe out of phase (each puff's phase is in its
// uv.x, read by the jelly material's pulse). The jelly material and tentacle (wisp) material are reused: one program per kit, ~420 tris.
// ---------------------------------------------------------------------------------------------------------------------------------
const PUFFS: { x: number; y: number; z: number; r: number }[] = [
  { x: -0.078, y: 0.15, z: 0.066, r: 0.108 }, { x: 0.078, y: 0.15, z: 0.066, r: 0.108 },
  { x: -0.07, y: 0.16, z: -0.07, r: 0.105 }, { x: 0.07, y: 0.16, z: -0.07, r: 0.105 },
];
/** the front surface of the puffs at (x, y): the z where the face's dots sit */
const puffFrontZ = (x: number, y: number) => {
  let z = 0;
  for (const p of PUFFS) {
    const d2 = (x - p.x) ** 2 + (y - p.y) ** 2;
    if (d2 < p.r * p.r) z = Math.max(z, p.z + Math.sqrt(p.r * p.r - d2));
  }
  return z;
};
function cloudSeatBody() {
  const part = (g: THREE.BufferGeometry, k: number, shade: (x: number, y: number, z: number) => number, phase = 0) => {
    const n = g.attributes.position.count;
    g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(k), 1));
    const sh = new Float32Array(n);
    for (let i = 0; i < n; i++) sh[i] = shade(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i));
    g.setAttribute('aShade', new THREE.BufferAttribute(sh, 1));
    // uv: the robe keeps its own; every other part carries its puff's breathing phase in uv.x (0..1 of a turn)
    if (k !== 1) {
      const uv = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) uv[i * 2] = phase;
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    return g.index ? g.toNonIndexed() : g;
  };
  const out: THREE.BufferGeometry[] = [];
  PUFFS.forEach((p, i) => {
    const g = new THREE.SphereGeometry(p.r, 9, 6);
    // a soft lumpy puff: a little wider than tall, a gentle bulge toward the outside
    const pa = g.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < pa.count; k++) {
      const a = Math.atan2(pa.getZ(k), pa.getX(k));
      const l = 1 + 0.05 * Math.sin(a * 3 + i * 1.7 + pa.getY(k) * 14);
      pa.setXYZ(k, pa.getX(k) * l * 1.05, pa.getY(k) * 0.92, pa.getZ(k) * l * 1.05);
    }
    g.translate(p.x, p.y, p.z);
    out.push(part(g, 0, (x, y) => 0.38 * THREE.MathUtils.smoothstep(y, p.y, p.y + p.r) - 0.2 * (1 - THREE.MathUtils.smoothstep(y, p.y - p.r, p.y - p.r * 0.3)), i / 4));
  });
  // the robe, sat low in the puffs (as the jelly kit's)
  const body = new THREE.SphereGeometry(0.068, 9, 6);
  {
    const pa = body.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      const y = pa.getY(i) / 0.068;
      const w = 1.12 + 0.16 * Math.max(0, -y) - 0.1 * Math.max(0, y) * Math.max(0, y);
      pa.setXYZ(i, pa.getX(i) * w, pa.getY(i), pa.getZ(i) * w);
    }
    body.scale(1, 1.08, 0.92);
    body.translate(0, 0.31, -0.008);
  }
  out.push(part(body, 1, () => 0));
  const nub = (x: number, y: number, z: number, r: number) => {
    const g = new THREE.SphereGeometry(r, 5, 4);
    g.translate(x, y, z);
    return g;
  };
  // hands resting on the front puffs
  for (const sx of [-1, 1]) out.push(part(nub(sx * 0.054, 0.245, 0.085, 0.024), 3, () => 0));
  // the face on the front puffs: two calm dot eyes, two blush spots; no mouth
  const fy = 0.175;
  for (const sx of [-1, 1]) {
    const x = sx * 0.048, e = new THREE.SphereGeometry(0.0118, 5, 4);
    e.scale(1, 1, 0.45);
    e.translate(x, fy, puffFrontZ(x, fy) - 0.002);
    out.push(part(e, 2, () => 0));
    const b = new THREE.CircleGeometry(0.0145, 6), bx = sx * 0.078, by = fy - 0.026;
    b.lookAt(new THREE.Vector3(bx, 0, 0.1));
    b.translate(bx, by, puffFrontZ(bx, by) + 0.001);
    out.push(part(b, 4, () => 0));
  }
  return mergeGeometries(out);
}
/** cloud seat: two wisp ribbons curling back from behind the puffs (aT 0 root .. 1 tip, aSide = the ribbon's own phase), 5 segments each */
function cloudWisps() {
  const pos: number[] = [], at: number[] = [], sd: number[] = [], idx: number[] = [];
  const N = 5;
  [-1, 1].forEach((sx, k) => {
    const base = pos.length / 3;
    for (let j = 0; j <= N; j++) {
      const t = j / N;
      // back and out, rising a little then drifting down, tapering to a point
      const cx = sx * (0.1 + 0.07 * t), cy = 0.1 + 0.07 * Math.sin(t * 2.4) - 0.03 * t * t, cz = -0.1 - 0.2 * t, w = 0.034 * (1 - 0.82 * t) + 0.002;
      pos.push(cx - sx * w, cy + w * 0.4, cz, cx + sx * w, cy - w * 0.4, cz);
      at.push(t, t);
      sd.push(k * 2.1, k * 2.1);
    }
    for (let j = 0; j < N; j++) {
      const a = base + j * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(at, 1));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(sd, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** cloud-seat friends: cream-white puffs with a breath of the friend's accent */
const CLOUD_CREAM = new THREE.Color('#fff4ea');

/** butterfly wings: two big cupped cards (3x3 grid each), pivot at the body - 36 tris */
function butterflyWings() {
  const one = (side: number) => {
    const pos: number[] = [], uv: number[] = [], sd: number[] = [], idx: number[] = [];
    const N = 3;
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        const u = i / N, v = j / N;
        pos.push(side * (0.03 + u * 0.62), 0.04 + v * 0.62, -0.05 - u * u * 0.12 - (v - 0.5) * (v - 0.5) * 0.06);
        uv.push(u, v);
        sd.push(side);
      }
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
        if (side > 0) idx.push(a, b, c, b, d, c);
        else idx.push(a, c, b, b, c, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(sd, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  return mergeGeometries([one(1), one(-1)]);
}
/** cloud: two tiny stubby wings (2x2 cards) at the back of the cushion - 16 tris */
function cloudWings() {
  const one = (side: number) => {
    const g = new THREE.PlaneGeometry(0.32, 0.27, 2, 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / 0.32 + 0.5;
      p.setXYZ(i, side * (0.1 + u * 0.32), 0.33 + p.getY(i) + u * 0.06, -0.08 - u * u * 0.06);
    }
    if (side < 0) {
      // mirrored positions mirror the painted wing too; just keep the winding outward
      const ix = g.index!;
      for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); }
    }
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(new Array(p.count).fill(side), 1));
    g.computeVertexNormals();
    return g;
  };
  return mergeGeometries([one(1), one(-1)]);
}
/** crane: two long paper wings, each three facets with a raised fold - 6 tris */
function craneWings() {
  const one = (side: number) => {
    // the two wings rise from the back in a tall V behind the head (the crane is side-on, so they read as its raised wings), creased
    const B1 = [side * 0.13, 0.29, -0.03], B2 = [-side * 0.03, 0.29, -0.06], T = [side * 0.33, 0.78, -0.2];
    const M = [side * 0.17, 0.55, -0.08];
    const pos = [...B1, ...B2, ...M, ...B1, ...M, ...T, ...M, ...B2, ...T];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(new Array(9).fill(side), 1));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(18).fill(0.5), 2));
    g.computeVertexNormals();
    return g;
  };
  return mergeGeometries([one(1), one(-1)]);
}

/** wing paint masks (alpha = shape, R = base, G = spots / highlight, B = rim and veins); the shader colours them per friend */
function butterflyWingTex() {
  return canvasTex(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256);
    const upper = () => { g.beginPath(); g.moveTo(10, 150); g.bezierCurveTo(40, 40, 170, -10, 236, 40); g.bezierCurveTo(262, 70, 230, 128, 150, 140); g.closePath(); };
    const lower = () => { g.beginPath(); g.moveTo(10, 150); g.bezierCurveTo(70, 150, 190, 150, 200, 200); g.bezierCurveTo(206, 246, 120, 258, 70, 220); g.bezierCurveTo(40, 200, 20, 175, 10, 150); g.closePath(); };
    for (const sh of [upper, lower]) {
      sh();
      g.fillStyle = 'rgb(255,0,0)';
      g.fill();
      g.lineWidth = 9;
      g.strokeStyle = 'rgb(255,0,255)';
      g.stroke();
    }
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgb(0,255,0)';
    for (const [x, y, r] of [[190, 52, 16], [150, 40, 10], [212, 86, 9], [150, 200, 14], [112, 222, 9]] as [number, number, number][]) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    g.lineWidth = 14;
    g.strokeStyle = 'rgb(0,255,0)';
    g.beginPath();
    g.moveTo(70, 120);
    g.quadraticCurveTo(140, 96, 196, 118);
    g.stroke();
    g.lineWidth = 3;
    g.strokeStyle = 'rgb(0,0,150)';
    for (const [x, y] of [[200, 40], [220, 100], [180, 200], [100, 220]] as [number, number][]) {
      g.beginPath();
      g.moveTo(14, 150);
      g.quadraticCurveTo((14 + x) / 2, (150 + y) / 2 - 10, x, y);
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
  });
}
function cloudWingTex() {
  return canvasTex(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128);
    // a little rounded wing (three feather scallops at the tip), a soft highlight at the root
    g.beginPath();
    g.moveTo(6, 70);
    g.bezierCurveTo(10, 20, 80, 6, 112, 26);
    g.arc(110, 46, 16, -Math.PI / 2, Math.PI / 2);
    g.arc(100, 76, 14, -Math.PI / 2, Math.PI / 2);
    g.arc(84, 100, 13, -Math.PI / 3, Math.PI * 0.75);
    g.bezierCurveTo(50, 118, 12, 104, 6, 70);
    g.closePath();
    g.fillStyle = 'rgb(255,0,0)';
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = 'rgb(255,0,200)';
    g.stroke();
    g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(30, 60, 4, 30, 60, 50);
    gr.addColorStop(0, 'rgb(0,255,0)');
    gr.addColorStop(1, 'rgb(0,0,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(30, 60, 50, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'destination-in';
    g.fill();
    g.globalCompositeOperation = 'source-over';
  });
}

/** the pillow head: front dome (face card) + back dome (hair colour), unit square, bottom at y 0 - 256 tris */
function pillowGeo() {
  const dome = (back: boolean) => {
    const g = new THREE.PlaneGeometry(1, 1, 8, 8);
    const pa = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i) * 2, y = pa.getY(i) * 2;
      pa.setZ(i, 0.02 + 0.3 * (1 - Math.min(1, (x * x + y * y) * 0.8)));
    }
    g.computeVertexNormals();
    if (back) g.rotateY(Math.PI);
    g.setAttribute('aBack', new THREE.BufferAttribute(new Float32Array(pa.count).fill(back ? 1 : 0), 1));
    return g;
  };
  const g = mergeGeometries([dome(false), dome(true)]);
  g.translate(0, 0.5, 0);
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// the instanced crowd
// ---------------------------------------------------------------------------------------------------------------------------------
export type KitDraw = {
  x: number; y: number; z: number;
  /** yaw (rad, 0 = facing +z) */
  face: number;
  /** figure scale (world units per figure unit) */
  s: number;
  who: number;
  kit: KitId;
  /** the friend's accent (its tree's colour) */
  accent: string;
  /** flap rate (rad/s before the kit's own factor) and phase */
  flap: number; ph: number;
  head: 'full' | 'card';
  /** stable id (the head swap fades per friend) and the distance to the player */
  id?: number;
  d?: number;
  /** stage 3B: this friend's own robe colour (a friend without a generated head still wears their member colour); absent = the kit's robeMc(who) */
  mc?: { color: MemberColorId; style: RobeStyle } | null;
};
/** the members' heads pre-rendered at YAW_STEPS yaws (k * 360/YAW_STEPS deg, turned left), for far head cards that keep the friend's
 *  real facing instead of staring at the camera; cell(who, k) indexes a cols x rows atlas (row 0 at the texture's bottom) */
export const YAW_STEPS = 8;
export type YawAtlas = { tex: THREE.Texture; cols: number; rows: number; cell: (who: number, k: number) => number };
/** a member's robe (per-member data, red for everyone in the demo): base colour, trim colour, the pattern of the trim */
export type RobeSpec = { base: string; trim: string; pattern: 'zigzag' | 'dots' | 'plain' };
export type KitOptions = {
  keep: <T extends { dispose(): void }>(x: T) => T;
  max: number;
  /** a 4 x 4 atlas holding the members' front head cards */
  cardTex: THREE.Texture;
  /** atlas cell of a member's head card */
  headCell: (who: number) => number;
  gradientMap: THREE.Texture;
  /** the host's look applied to every material (e.g. the globe bend); key = a program cache key */
  decorate: <M extends THREE.Material>(m: M, key: string) => M;
  headScale?: number;
  headMode?: 'full' | 'face';
  /** the hero Bati's painted wing (one wing, root on the left), for the sit kit */
  heroWingUrl?: string;
  /** far head cards by yaw (optional; without it the cards are the front view from cardTex) */
  yawAtlas?: YawAtlas;
  /** a member's robe (default ROBE_RED for everyone) */
  robeOf?: (who: number) => RobeSpec;
  /** the simplified Bati the rider kits sit on (PlanetConfig.rider.friendKit): 'winged' (Jupiter, the default) or 'jelly' (Mercury) */
  form?: FriendKitId;
  /** how many of the nearest friends may wear the real 3D head, and the distances at which the swap starts / undoes (hysteresis) */
  fullHeads?: number;
  fullIn?: number;
  fullOut?: number;
  /** the host's vertex bend (the meadow's globe: how far a world point at x, z is drawn lower). When given, a real head outside the
   *  camera's view is not drawn (no visual change: it was drawn off screen; owner 12/19, the plaza under 65k) */
  bendDrop?: (x: number, z: number) => number;
};
export const ROBE_RED: RobeSpec = { base: '#c23a2c', trim: '#f7ead6', pattern: 'zigzag' };
/** the sit kit's per-friend clothing colours (by member) */
/** the robe every member wears (body-robe.glb: red with a cream embroidered trim), as a small painted pattern for the tiny body: the
 *  front opening and the hem / collar bands with a little zigzag stitch, a darker sash */
export const ROBE = { base: '#c23a2c', shade: '#9d2a20', trim: '#f7ead6', stitch: '#c23a2c', sash: '#4a3a3a' };
/** the robes as rows of one small atlas (one row per distinct spec): base, soft fold shading, trim bands at the collar / hem and the front
 *  opening with the spec's pattern, a dark sash */
function robeAtlas(specs: RobeSpec[]) {
  const RH = 128;
  return canvasTex(256, RH * specs.length, (g) => {
    specs.forEach((sp, row) => {
      const oy = row * RH;
      g.fillStyle = sp.base;
      g.fillRect(0, oy, 256, RH);
      const gr = g.createLinearGradient(0, oy, 0, oy + RH);
      gr.addColorStop(0, 'rgba(0,0,0,0)');
      gr.addColorStop(1, 'rgba(60,20,15,0.28)');
      g.fillStyle = gr;
      g.fillRect(0, oy, 256, RH);
      const band = (y: number, h: number) => {
        g.fillStyle = sp.trim;
        g.fillRect(0, oy + y, 256, h);
        g.strokeStyle = sp.base;
        g.fillStyle = sp.base;
        g.lineWidth = 2;
        if (sp.pattern === 'zigzag') {
          g.beginPath();
          for (let x = 0; x <= 256; x += 6) g.lineTo(x, oy + y + (x % 12 ? h * 0.25 : h * 0.75));
          g.stroke();
        } else if (sp.pattern === 'dots') for (let x = 4; x < 256; x += 9) (g.beginPath(), g.arc(x, oy + y + h / 2, 1.8, 0, Math.PI * 2), g.fill());
      };
      band(4, 14);
      band(98, 12);
      g.fillStyle = 'rgba(50,35,35,0.85)';
      g.fillRect(0, oy + 70, 256, 7);
      g.fillStyle = sp.trim;
      for (const x0 of [64 - 9, 64 + 5]) g.fillRect(x0, oy, 5, RH);
    });
  });
}
const KIT_FLAP = { sit: 1, stand: 1, lie: 1, butterfly: 1, cloud: 2.6, crane: 1.2 } as const;
/** neck height of the head per kit */
const NECK = { sit: 0.325, stand: 0.375, lie: 0.24, butterfly: 0.3, cloud: 0.3, crane: 0.3 } as const;
/** how far forward the head sits (lying: at the front of the Bati) */
const HEAD_Z = { sit: 0, stand: 0, lie: 0.1, butterfly: 0, cloud: 0, crane: 0 } as const;
/** the jelly's pulse / tentacle rate against the friend's flap rate (a jellyfish breathes slower than a wing beats) */
const JELLY_PULSE = 0.45;
/** jelly friends: a pastel of the friend's accent drawn toward the hero jelly's pink opal */
const JELLY_PINK = new THREE.Color('#f49ab9');
/** ring friends: the hero Bati's butter gold drawn a little toward the friend's accent */
const RING_GOLD = new THREE.Color('#f1d48a');
/** crescent friends: a pale cream-lilac drawn toward the friend's accent */
const CRES_CREAM = new THREE.Color('#f6eed8');

/** a friend's back anchor this frame (world; no longer drawn: the back circle was an old rejected idea, owner 12/19), which way the friend faces, and the top of its head (for the tap pop / overlay) */
export type CircleAt = { x: number; y: number; z: number; face: number; s: number; headTop: number; accent: string; who: number };

export function createFriendKits(o: KitOptions) {
  const { keep, max } = o;
  const HS = o.headScale ?? 0.5;
  const HEAD_H = 0.62 * HS;
  /** Mercury's jelly in place of the winged Bati for the rider kits (sit / stand / lie all sit in the bell) */
  /** Saturn's ringed ball: rides the jelly kit's parts, atlas and tint path (ball + a slowly turning ring) */
  const RG = o.form === 'ring';
  /** Venus's cloud seat (four puffs, two wisps): rides the jelly kit's parts, atlas and tint path */
  const CS = o.form === 'cloudseat';
  const JL = o.form === 'jelly' || RG || CS;
  /** Pluto's crescent (cradle rocks, a tiny star bobs): rides the jelly kit's parts, atlas and tint path */
  const CR = o.form === 'crescent';
  const OWN = JL || CR;
  const group = new THREE.Group();
  const flapU = { value: 0 };
  const toon = (p: THREE.MeshToonMaterialParameters, key: string) => keep(o.decorate(new THREE.MeshToonMaterial({ gradientMap: o.gradientMap, ...p }), key));
  const wingMat = (kit: KitId, map: THREE.Texture | null) => {
    const m = toon({ ...(map ? { map } : {}), alphaTest: map ? (RIDER(kit) ? 0.35 : 0.5) : 0, side: THREE.DoubleSide, ...(RIDER(kit) && map ? { emissiveMap: map, emissive: new THREE.Color(0.3, 0.3, 0.3) } : {}) }, 'kw' + kit);
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      sh.uniforms.uFlapT = flapU;
      const swing =
        RIDER(kit)
          ? `// the hero's stroke: a swing about the vertical axis through the flank hinge
    vec3 piv = vec3(${SIT_HINGE.x.toFixed(3)} * aSide, ${SIT_HINGE.y.toFixed(3)}, ${SIT_HINGE.z.toFixed(3)});
    float ang = (0.35 + 0.18 + 0.22 * sw) * aSide;
    float c = cos(ang), s = sin(ang);
    vec3 p = transformed - piv;
    transformed = piv + vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);`
          : kit === 'butterfly'
          ? `float ang = (0.68 + 0.42 * sw) * aSide;
    float c = cos(ang), s = sin(ang);
    transformed = vec3(transformed.x * c + transformed.z * s, transformed.y, -transformed.x * s + transformed.z * c);`
          : `vec3 piv = vec3(${kit === 'cloud' ? '0.1' : '0.05'} * aSide, ${kit === 'cloud' ? '0.3' : '0.28'}, 0.0);
    float ang = (${kit === 'cloud' ? '0.2 + 0.55' : '0.05 + 0.45'} * sw) * aSide;
    float c = cos(ang), s = sin(ang);
    vec3 p = transformed - piv;
    transformed = piv + vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z);`;
      sh.vertexShader = 'uniform float uFlapT;\nattribute float aSide;\nattribute vec2 aFlap;\nattribute vec3 aWing2;\nvarying vec3 vWing2;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  { vWing2 = aWing2;
    float sw = sin(uFlapT * aFlap.x * ${KIT_FLAP[kit].toFixed(2)} + aFlap.y);
    ${swing} }`,
      );
      sh.fragmentShader = 'varying vec3 vWing2;\n' + sh.fragmentShader;
      if (RIDER(kit)) {
        /* the painted wing as it is (like the hero's) */
      } else if (map)
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <map_fragment>', 'vec4 wingS = texture2D(map, vMapUv);\n  diffuseColor.a *= wingS.a;')
          .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vWing2, wingS.g) * (1.0 - 0.5 * wingS.b);');
      else sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = vWing2;');
      prev?.call(m, sh, r);
    };
    const k0 = m.customProgramCacheKey.bind(m);
    m.customProgramCacheKey = () => k0() + 'kitwing' + kit;
    return m;
  };
  type Part = { body: THREE.InstancedMesh; wings: THREE.InstancedMesh; aWing2: THREE.InstancedBufferAttribute; aFlap: THREE.InstancedBufferAttribute; aBodyCol: THREE.InstancedBufferAttribute; aRobe: THREE.InstancedBufferAttribute; n: number };
  const parts = {} as Record<KitId, Part>;
  const bodyGeos = CR
    ? { sit: crescentBody, stand: crescentBody, lie: crescentBody, butterfly: butterflyBody, cloud: cloudBody, crane: craneBody }
    : JL
    ? { sit: RG ? ringBody : CS ? cloudSeatBody : jellyBody, stand: RG ? ringBody : CS ? cloudSeatBody : jellyBody, lie: RG ? ringBody : CS ? cloudSeatBody : jellyBody, butterfly: butterflyBody, cloud: cloudBody, crane: craneBody }
    : { sit: () => riderBody('sit'), stand: () => riderBody('stand'), lie: () => riderBody('lie'), butterfly: butterflyBody, cloud: cloudBody, crane: craneBody };
  const wingGeos = CR
    ? { sit: crescentStar, stand: crescentStar, lie: crescentStar, butterfly: butterflyWings, cloud: cloudWings, crane: craneWings }
    : JL
    ? { sit: RG ? ringBand : CS ? cloudWisps : jellyTentacles, stand: RG ? ringBand : CS ? cloudWisps : jellyTentacles, lie: RG ? ringBand : CS ? cloudWisps : jellyTentacles, butterfly: butterflyWings, cloud: cloudWings, crane: craneWings }
    : { sit: sitWings, stand: sitWings, lie: sitWings, butterfly: butterflyWings, cloud: cloudWings, crane: craneWings };
  const heroWing = () => {
    const t = new THREE.TextureLoader().load(o.heroWingUrl ?? '/lab/planet-mini/jupiter-wing2.webp');
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  let heroWingTex: THREE.Texture | null = null;
  const heroWingOnce = () => (heroWingTex ??= heroWing());
  const wingTexs = OWN
    ? { sit: () => null, stand: () => null, lie: () => null, butterfly: butterflyWingTex, cloud: cloudWingTex, crane: () => null }
    : { sit: heroWingOnce, stand: heroWingOnce, lie: heroWingOnce, butterfly: butterflyWingTex, cloud: cloudWingTex, crane: () => null };
  // sit: the body colour per friend (aBodyCol) and the eye colour, on top of the Bati's instance tint
  // robes: one atlas row per distinct spec; each friend picks its row (aRobe)
  const robeSpecs: RobeSpec[] = [];
  const robeRow = (who: number) => {
    const sp = o.robeOf?.(who) ?? ROBE_RED;
    let k = robeSpecs.findIndex((x) => x.base === sp.base && x.trim === sp.trim && x.pattern === sp.pattern);
    if (k < 0) (k = robeSpecs.length), robeSpecs.push(sp);
    return k;
  };
  for (let w = 0; w < 16; w++) robeRow(w);
  let robeT: THREE.Texture | null = null;
  const sitMat = () => {
    robeT ??= keep(robeAtlas(robeSpecs));
    robeT.colorSpace = THREE.SRGBColorSpace;
    const m = toon({ color: 0xffffff, map: robeT }, 'kbsit');
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      prev?.call(m, sh, r);
      sh.vertexShader = 'attribute float aPart;\nattribute vec3 aBodyCol;\nattribute float aRobe;\nvarying float vPart;\nvarying vec3 vBodyCol;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = aPart;\nvBodyCol = aBodyCol;').replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv.y = (vMapUv.y + ${robeSpecs.length - 1}.0 - aRobe) / ${robeSpecs.length}.0;\n#endif`);
      sh.fragmentShader = 'varying float vPart;\nvarying vec3 vBodyCol;\n' + sh.fragmentShader.replace('#include <map_fragment>', '').replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n  if (vPart > 3.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.52, 0.58), 0.8);\n  else if (vPart > 2.5) diffuseColor.rgb = vBodyCol;\n  else if (vPart > 1.5) diffuseColor.rgb = vec3(0.22, 0.16, 0.13);\n  else if (vPart > 0.5) diffuseColor.rgb = texture2D(map, vMapUv).rgb;',
      ).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  if (vPart < 0.5 || vPart > 3.5) totalEmissiveRadiance += diffuseColor.rgb * 0.28;');
    };
    const k0 = m.customProgramCacheKey.bind(m);
    m.customProgramCacheKey = () => k0() + 'sitparts';
    return m;
  };
  // jelly (Mercury): the sit kit's parts and robe atlas, plus a soft bell pulse (per-friend rate / phase from aFlap), the opal lift
  // (aShade) and the blush; one program for every jelly friend
  const jellyMat = (rock = false) => {
    robeT ??= keep(robeAtlas(robeSpecs));
    robeT.colorSpace = THREE.SRGBColorSpace;
    const m = toon({ color: 0xffffff, map: robeT }, CS ? 'kbcloudseat' : 'kbjelly');
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      prev?.call(m, sh, r);
      sh.uniforms.uFlapT = flapU;
      sh.vertexShader = 'uniform float uFlapT;\nattribute vec2 aFlap;\nattribute float aPart;\nattribute float aShade;\nattribute vec3 aBodyCol;\nattribute float aRobe;\nvarying float vPart;\nvarying float vShade;\nvarying vec3 vBodyCol;\nvarying vec3 vJP;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vPart = aPart;
vShade = aShade;
vBodyCol = aBodyCol;
vJP = position;
${rock ? `{ float ra = 0.075 * sin(uFlapT * aFlap.x * ${JELLY_PULSE.toFixed(2)} * 1.4 + aFlap.y); float cs = cos(ra), sn = sin(ra); vec3 pv = transformed - vec3(0.0, ${CRES.pivotY.toFixed(3)}, 0.0); transformed = vec3(0.0, ${CRES.pivotY.toFixed(3)}, 0.0) + vec3(pv.x * cs - pv.y * sn, pv.x * sn + pv.y * cs, pv.z); }` : ''}
if (!${rock} && abs(aPart - 1.0) > 0.5 && abs(aPart - 3.0) > 0.5) {
  // the bell (and the face painted on it) breathes: wider and lower, then narrower and taller; the robe and the hands stay
  float pu = sin(uFlapT * aFlap.x * ${JELLY_PULSE.toFixed(2)} + aFlap.y${CS ? ' + uv.x * 6.2832' : ''});
  transformed.xz *= 1.0 + 0.035 * pu;
  transformed.y = ${JELLY.cy.toFixed(3)} + (transformed.y - ${JELLY.cy.toFixed(3)}) * (1.0 - 0.05 * pu);
}`,
      ).replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv.y = (vMapUv.y + ${robeSpecs.length - 1}.0 - aRobe) / ${robeSpecs.length}.0;\n#endif`);
      sh.fragmentShader = 'varying float vPart;\nvarying float vShade;\nvarying vec3 vBodyCol;\nvarying vec3 vJP;\n' + sh.fragmentShader.replace('#include <map_fragment>', '').replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  if (vPart > 3.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.58, 0.62), 0.75);
  else if (vPart > 2.5) diffuseColor.rgb = vBodyCol;
  else if (vPart > 1.5) diffuseColor.rgb = vec3(0.3, 0.2, 0.24);
  else if (vPart > 0.5) diffuseColor.rgb = texture2D(map, vMapUv).rgb;
  else if (${CS ? 'true' : 'false'}) {
    // cloud puffs: plain warm cream, the crown lifted and the underside shaded (no opal patches)
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.98, 0.95), max(vShade, 0.0)) * (1.0 + min(vShade, 0.0) * 0.6);
  } else {
    // opal: soft lilac / sky-blue patches drifting over the tint (the hero jelly's watercolour), the crown and skirt lifted
    float pa = 0.5 + 0.5 * sin(vJP.x * 38.0 + vJP.y * 22.0) * sin(vJP.z * 31.0 - vJP.y * 17.0);
    vec3 opal = mix(vec3(0.78, 0.84, 1.0), vec3(0.9, 0.78, 1.0), step(0.0, vJP.x));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * opal * 1.08, smoothstep(0.45, 0.9, pa) * 0.55);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.97, 0.98), max(vShade, 0.0)) * (1.0 + min(vShade, 0.0));
  }`,
      ).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  if (vPart < 0.5 || vPart > 3.5) totalEmissiveRadiance += diffuseColor.rgb * 0.26;');
    };
    const k0 = m.customProgramCacheKey.bind(m);
    m.customProgramCacheKey = () => k0() + 'jellyparts' + (CS ? 'cs' : '');
    return m;
  };
  // the tentacles: pale, one toon colour per friend (the instance colour), swaying from the root (still) to the tip (most)
  const tentacleMat = () => {
    const m = toon({ color: 0xffffff, ...(CS ? { side: THREE.DoubleSide } : {}) }, CS ? 'kwcloudseat' : 'kwjelly');
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      sh.uniforms.uFlapT = flapU;
      sh.vertexShader = 'uniform float uFlapT;\nattribute float aSide;\nattribute float aT;\nattribute vec2 aFlap;\nattribute vec3 aWing2;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  { float w = uFlapT * aFlap.x * ${JELLY_PULSE.toFixed(2)} + aFlap.y;
    float k = aT * aT;
    // a travelling wave down each tentacle (its own phase), plus the bell's pulse lifting the tips
    transformed.x += sin(w * 0.9 + aSide * 1.7 - aT * 3.2) * 0.03 * k;
    transformed.z += cos(w * 0.7 + aSide * 2.3 - aT * 2.6) * 0.026 * k;
    transformed.y += sin(w) * 0.012 * aT; }`,
      );
      prev?.call(m, sh, r);
    };
    const k0 = m.customProgramCacheKey.bind(m);
    m.customProgramCacheKey = () => k0() + 'kwjelly' + (CS ? 'cs' : '');
    return m;
  };
  // the crescent's star: pale gold, rides the crescent's rock and bobs a little
  const starMat = () => {
    const m = toon({ color: 0xffffff }, 'kwstar');
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      sh.uniforms.uFlapT = flapU;
      sh.vertexShader = 'uniform float uFlapT;\nattribute float aSide;\nattribute float aT;\nattribute vec2 aFlap;\nattribute vec3 aWing2;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  { float w = uFlapT * aFlap.x * ${JELLY_PULSE.toFixed(2)} * 1.4 + aFlap.y;
    float ra = 0.075 * sin(w), cs = cos(ra), sn = sin(ra);
    vec3 pv = transformed - vec3(0.0, ${CRES.pivotY.toFixed(3)}, 0.0);
    transformed = vec3(0.0, ${CRES.pivotY.toFixed(3)}, 0.0) + vec3(pv.x * cs - pv.y * sn, pv.x * sn + pv.y * cs, pv.z);
    transformed.y += sin(uFlapT * aFlap.x * 0.9 + aFlap.y * 1.7) * 0.012; }`,
      );
      prev?.call(m, sh, r);
    };
    const k0 = m.customProgramCacheKey.bind(m);
    m.customProgramCacheKey = () => k0() + 'kwstar';
    return m;
  };
  // Saturn's ring: one toon colour per friend, turning slowly about the ball's vertical axis (the tilt wobbles round it)
  const ringMat = () => {
    const m = toon({ color: 0xffffff, side: THREE.DoubleSide }, 'kwring');
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      sh.uniforms.uFlapT = flapU;
      sh.vertexShader = 'uniform float uFlapT;\nattribute vec2 aFlap;\nattribute vec3 aWing2;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  { float a = uFlapT * aFlap.x * 0.35 + aFlap.y; float c = cos(a), s = sin(a);
    transformed = vec3(transformed.x * c + transformed.z * s, transformed.y + sin(uFlapT * aFlap.x * ${JELLY_PULSE.toFixed(2)} + aFlap.y) * 0.006, -transformed.x * s + transformed.z * c); }`,
      );
      prev?.call(m, sh, r);
    };
    const k0 = m.customProgramCacheKey.bind(m);
    m.customProgramCacheKey = () => k0() + 'kwring';
    return m;
  };
  for (const kit of KITS) {
    const bg = keep(bodyGeos[kit]());
    const aBodyCol = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    const aRobe = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    if (RIDER(kit)) bg.setAttribute('aBodyCol', aBodyCol), bg.setAttribute('aRobe', aRobe);
    const aFlap = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
    if (OWN && RIDER(kit)) bg.setAttribute('aFlap', aFlap);
    const body = new THREE.InstancedMesh(bg, RIDER(kit) ? (OWN ? jellyMat(CR) : sitMat()) : toon({ vertexColors: true }, 'kb' + kit), max);
    body.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    const wg = keep(wingGeos[kit]());
    const aWing2 = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    wg.setAttribute('aWing2', aWing2);
    wg.setAttribute('aFlap', aFlap);
    const tex = wingTexs[kit]();
    const wings = new THREE.InstancedMesh(wg, OWN && RIDER(kit) ? (CR ? starMat() : RG ? ringMat() : tentacleMat()) : wingMat(kit, tex ? keep(tex) : null), max);
    wings.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    for (const m of [body, wings]) (m.frustumCulled = false), (m.count = 0), group.add(m);
    parts[kit] = { body, wings, aWing2, aFlap, aBodyCol, aRobe, n: 0 };
  }
  // head cards (camera-facing) and pillow heads (?head=face), both from the same atlas cells
  const cellUv = (g: THREE.BufferGeometry, a: THREE.InstancedBufferAttribute) => g.setAttribute('aCell', a);
  const cardGeo = keep(new THREE.PlaneGeometry(1, 1));
  const aCell = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  cellUv(cardGeo, aCell);
  // head cards: from the yaw atlas when given (the card shows the head turned the way the friend faces), else the front cards; aFade
  // dissolves a card (screen-space dither) while the real 3D head fades in at the same place, size and yaw
  const YA = o.yawAtlas;
  const aFade = new THREE.InstancedBufferAttribute(new Float32Array(max).fill(1), 1);
  cardGeo.setAttribute('aFade', aFade);
  const cardMat = keep(o.decorate(new THREE.MeshBasicMaterial({ map: YA?.tex ?? o.cardTex, alphaTest: 0.5, side: THREE.DoubleSide }), 'khc'));
  {
    const prev = cardMat.onBeforeCompile;
    cardMat.onBeforeCompile = (sh, r) => {
      prev?.call(cardMat, sh, r);
      const cols = (YA?.cols ?? 4).toFixed(1), rows = (YA?.rows ?? 4).toFixed(1);
      sh.vertexShader = 'attribute float aCell;\nattribute float aFade;\nvarying float vFade;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\nvFade = aFade;\n#ifdef USE_MAP\nvMapUv = (uv + vec2(mod(aCell, ${cols}), floor(aCell / ${cols}))) / vec2(${cols}, ${rows});\n#endif`);
      sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n  if (vFade < 0.999 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) > vFade) discard;');
    };
    const k0 = cardMat.customProgramCacheKey.bind(cardMat);
    cardMat.customProgramCacheKey = () => k0() + 'khc' + (YA ? 'yaw' : '');
  }
  const cards = new THREE.InstancedMesh(cardGeo, cardMat, max);
  const pGeo = keep(pillowGeo());
  const pCell = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  cellUv(pGeo, pCell);
  const pMat = toon({ map: o.cardTex, alphaTest: 0.5, side: THREE.DoubleSide, color: 0xffffff }, 'kpillow');
  {
    const prev = pMat.onBeforeCompile;
    pMat.onBeforeCompile = (sh, r) => {
      prev?.call(pMat, sh, r);
      sh.vertexShader = 'attribute float aCell;\nattribute float aBack;\nvarying float vBack;\nvarying vec2 vCell0;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvCell0 = vec2(mod(aCell, 4.0), floor(aCell / 4.0)) * 0.25;\nvMapUv = vCell0 + uv * 0.25;\n#endif\nvBack = aBack;');
      sh.fragmentShader = 'varying float vBack;\nvarying vec2 vCell0;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  if (vBack > 0.5) diffuseColor.rgb = texture2D(map, vCell0 + vec2(0.5, 0.86) * 0.25).rgb * 0.92;`);
    };
    const k0 = pMat.customProgramCacheKey.bind(pMat);
    pMat.customProgramCacheKey = () => k0() + 'kpillow';
  }
  const pillows = new THREE.InstancedMesh(pGeo, pMat, max);
  // (the magic circle once drawn on every rider's back is gone: an old rejected idea, owner 12/19; its anchor stays for the tap ring)
  const circleAt = new Map<number, CircleAt>();
  const CIRCLE = { y: 0.24, z: -0.165 };
  const cpos = new THREE.Vector3();
  for (const m of [cards, pillows]) (m.frustumCulled = false), (m.count = 0), group.add(m);
  // full heads: plain meshes per member, reused
  const headParts: (HeadPart | null)[] = [];
  const headMats: (THREE.Material | null)[] = [];
  const headPool: THREE.Mesh[] = [];
  /** per friend: 0 = head card .. 1 = real 3D head (eased), and who may wear the real head now (rank + distance, with hysteresis) */
  const headFade = new Map<number, number>();
  const fullNow = new Set<number>();
  const FULL = o.fullHeads ?? 3, F_IN = o.fullIn ?? 8, F_OUT = o.fullOut ?? 9.5;
  const hFrus = new THREE.Frustum(), hPV = new THREE.Matrix4(), hSph = new THREE.Sphere();
  let lastT = 0;
  const headSkin: (THREE.Color | null)[] = [];
  /** the member's skin: median texel of the front of the face (cheeks / nose height), from the head's own texture */
  const skinOf = (hp: HeadPart): THREE.Color | null => {
    const img = hp.map?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
    const uv = hp.geo.attributes.uv as THREE.BufferAttribute | undefined;
    if (!img || !uv || !img.width) return null;
    const W = 128, H = 128, cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, W, H);
    const px = g.getImageData(0, 0, W, H).data;
    const P = hp.geo.attributes.position as THREE.BufferAttribute;
    let zMax = -1e9;
    for (let i = 0; i < P.count; i++) zMax = Math.max(zMax, P.getZ(i));
    const cols: number[][] = [];
    const flip = hp.map!.flipY;
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i), z = P.getZ(i), x = P.getX(i);
      if (y < 0.3 || y > 0.55 || Math.abs(x) < 0.05 || Math.abs(x) > 0.2 || z < zMax - 0.18) continue;
      const u = uv.getX(i), v = flip ? 1 - uv.getY(i) : uv.getY(i);
      const k = (Math.min(H - 1, Math.max(0, Math.floor(v * H))) * W + Math.min(W - 1, Math.max(0, Math.floor(u * W)))) * 4;
      cols.push([px[k], px[k + 1], px[k + 2]]);
    }
    if (cols.length < 5) return null;
    cols.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
    const m = cols[Math.floor(cols.length * 0.6)];
    return new THREE.Color().setRGB(m[0] / 255, m[1] / 255, m[2] / 255, THREE.SRGBColorSpace);
  };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  const c = new THREE.Color(), white = new THREE.Color('#ffffff'), cream = new THREE.Color('#fff7e4');
  const tb = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  return {
    group,
    setHeads(list: (HeadPart | null)[]) {
      list.forEach((hp, i) => {
        headParts[i] = hp;
        headMats[i] = hp ? toon({ map: hp.map ?? undefined, color: 0xffffff }, 'khead') : null;
        headSkin[i] = hp ? skinOf(hp) : null;
      });
    },
    /** draw these friends this frame (nearest first; the first FULL ones may wear a full head) */
    update(list: KitDraw[], t: number, cam: THREE.Camera) {
      flapU.value = t;
      if (o.bendDrop) (cam.updateMatrixWorld(), hFrus.setFromProjectionMatrix(hPV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)));
      const dt = Math.min(0.1, Math.max(0, t - lastT));
      lastT = t;
      const seen = new Set<number>();
      for (const k of KITS) parts[k].n = 0;
      let nc = 0, nh = 0, np = 0, n = 0;
      circleAt.clear();
      for (const f of list) {
        const rank = n;
        if (n++ >= max) break;
        // the real head: the nearest FULL within F_IN take it, it is given back past F_OUT or below rank FULL (no flicker at the edge)
        const id = f.id ?? -1 - rank, dd = f.d ?? (f.head === 'full' ? 0 : 99);
        seen.add(id);
        if (fullNow.has(id) ? rank > FULL || dd > F_OUT : rank < FULL && dd < F_IN) fullNow.has(id) ? fullNow.delete(id) : fullNow.add(id);
        let hf = headFade.get(id) ?? (fullNow.has(id) ? 1 : 0);
        hf += Math.max(-dt * 3.2, Math.min(dt * 3.2, (fullNow.has(id) ? 1 : 0) - hf));
        headFade.set(id, hf);
        const P = parts[f.kit];
        const i = P.n++;
        q.setFromEuler(e.set(0, f.face, 0));
        m.compose(p.set(f.x, f.y, f.z), q, sc.set(f.s, f.s, f.s));
        P.body.setMatrixAt(i, m);
        P.wings.setMatrixAt(i, m);
        const acc = c.set(f.accent);
        // the kit's colours from the accent: pastel bodies, saturated butterfly wings, paper-pastel cranes
        if (OWN && RIDER(f.kit)) {
          // the jelly: the accent drawn toward the pink opal and lifted, the tentacles paler still; the robe and skin as the winged kit
          const bell = (CR ? CRES_CREAM : RG ? RING_GOLD : CS ? CLOUD_CREAM : JELLY_PINK).clone().lerp(acc, CR ? 0.42 : RG ? 0.22 : CS ? 0.1 : 0.35);
          P.body.setColorAt(i, bell);
          const sk = headParts.length ? headSkin[f.who % headParts.length] : null;
          P.aRobe.setX(i, robeRow(f.who));
          P.aBodyCol.setXYZ(i, ...((sk ?? c.set('#f2c9a5')).toArray() as [number, number, number]));
          P.wings.setColorAt(i, CR ? white : RG ? RING_GOLD.clone().lerp(acc, 0.1).lerp(white, 0.15) : bell.lerp(white, 0.25));
          P.aWing2.setXYZ(i, 1, 1, 1);
          c.set(f.accent);
        } else if (RIDER(f.kit)) {
          // the Bati in a soft pastel of the friend's accent (opal-ish), the body in the member's clothes, the hero's wings untinted
          P.body.setColorAt(i, acc.clone().lerp(white, 0.5));
          const sk = headParts.length ? headSkin[f.who % headParts.length] : null;
          P.aRobe.setX(i, robeRow(f.who));
          P.aBodyCol.setXYZ(i, ...((sk ?? c.set('#f2c9a5')).toArray() as [number, number, number]));
          P.wings.setColorAt(i, white);
          P.aWing2.setXYZ(i, 1, 1, 1);
          c.set(f.accent);
        } else if (f.kit === 'butterfly') {
          P.body.setColorAt(i, acc.clone().lerp(white, 0.72));
          P.wings.setColorAt(i, acc);
          P.aWing2.setXYZ(i, ...(acc.clone().lerp(cream, 0.82).toArray() as [number, number, number]));
        } else if (f.kit === 'cloud') {
          P.body.setColorAt(i, acc.clone().lerp(white, 0.55));
          P.wings.setColorAt(i, acc.clone().lerp(white, 0.3));
          P.aWing2.setXYZ(i, ...(acc.clone().lerp(white, 0.85).toArray() as [number, number, number]));
        } else {
          const paper = acc.clone().lerp(white, 0.38);
          P.body.setColorAt(i, paper);
          P.wings.setColorAt(i, paper);
          P.aWing2.setXYZ(i, ...(paper.toArray() as [number, number, number]));
        }
        P.aFlap.setXY(i, f.flap, f.ph);
        const neck = OWN && RIDER(f.kit) ? JELLY.neck : NECK[f.kit];
        if (RIDER(f.kit)) {
          // the back anchor (behind the Bati and the body): where the tap ring starts
          const fwx = Math.sin(f.face), fwz = Math.cos(f.face);
          cpos.set(f.x + fwx * CIRCLE.z * f.s, f.y + (CIRCLE.y + Math.sin(t * 1.3 + f.ph) * 0.01) * f.s, f.z + fwz * CIRCLE.z * f.s);
          if (f.id != null) circleAt.set(f.id, { x: cpos.x, y: cpos.y, z: cpos.z, face: f.face, s: f.s, headTop: f.y + (neck + HEAD_H) * f.s, accent: f.accent, who: f.who });
        }
        // the head's ground point (forward of the centre for the lying pose)
        const hz = (OWN && RIDER(f.kit) ? 0 : HEAD_Z[f.kit]) * f.s, hx0 = f.x + Math.sin(f.face) * hz, hz0 = f.z + Math.cos(f.face) * hz;
        const hp = headParts.length ? headParts[f.who % headParts.length] : null;
        if (o.headMode === 'face') {
          const hs = HEAD_H * 1.05 * f.s;
          pillows.setMatrixAt(np, m.compose(p.set(hx0, f.y + (neck - HEAD_H * 0.06) * f.s, hz0), q, sc.set(hs, hs, hs)));
          pCell.setX(np++, o.headCell(f.who));
        } else {
          // at most FULL real heads at once (the nearer wins a hand-over); a further one shows its card (no pile-up of 4k heads in a
          // quick turn: owner 12/19, the plaza under 65k at every spot)
          const ease0 = hf * hf * (3 - 2 * hf);
          const ease = hp && ease0 > 0.001 && nh >= FULL ? 0 : ease0;
          if (hp && ease > 0.001) {
            // the real head, dissolving in (alpha-hash dither, no sorting) at exactly the card's place, size and yaw
            let h = headPool[nh];
            if (!h) {
              h = new THREE.Mesh(hp.geo, toon({ map: hp.map ?? undefined, color: 0xffffff, alphaHash: true }, 'kheadf'));
              h.frustumCulled = false;
              headPool.push(h);
              group.add(h);
            }
            const hm = h.material as THREE.MeshToonMaterial;
            if (hm.map !== hp.map) (hm.map = hp.map), (hm.needsUpdate = true);
            hm.opacity = ease;
            hm.transparent = false;
            h.geometry = hp.geo;
            h.visible = true;
            h.position.set(hx0, f.y + neck * f.s, hz0);
            h.quaternion.copy(q);
            h.scale.setScalar(HEAD_H * f.s);
            if (o.bendDrop) {
              // off screen = not drawn: a generous sphere at the head's drawn (bent) place
              const bs = hp.geo.boundingSphere ?? (hp.geo.computeBoundingSphere(), hp.geo.boundingSphere!);
              hSph.center.set(hx0, f.y + neck * f.s, hz0).applyMatrix4(group.matrixWorld);
              hSph.center.y -= o.bendDrop(hSph.center.x, hSph.center.z);
              hSph.radius = (bs.center.length() + bs.radius) * HEAD_H * f.s * group.matrixWorld.getMaxScaleOnAxis() * 1.3 + 0.1;
              h.visible = hFrus.intersectsSphere(hSph);
            }
            nh++;
          }
          if (!hp || ease < 0.999) {
            // the card: the head turned the way the friend faces relative to the camera (yaw atlas), dissolving out as the real head comes in
            p.set(hx0, f.y + (neck + HEAD_H * 0.46) * f.s, hz0);
            const cs = HEAD_H * (YA ? 1.12 : 1.05) * f.s;
            cards.setMatrixAt(nc, m.compose(p, cam.quaternion, sc.set(cs, cs, 1)));
            let cell = o.headCell(f.who);
            if (YA) {
              const rel = f.face - Math.atan2(cam.position.x - hx0, cam.position.z - hz0);
              const k = (((Math.round(rel / ((Math.PI * 2) / YAW_STEPS)) % YAW_STEPS) + YAW_STEPS) % YAW_STEPS);
              cell = YA.cell(f.who, k);
            }
            aFade.setX(nc, hp ? 1 - ease : 1);
            aCell.setX(nc++, cell);
          }
        }
      }
      for (const id of [...headFade.keys()]) if (!seen.has(id)) (headFade.delete(id), fullNow.delete(id));
      for (let i = nh; i < headPool.length; i++) headPool[i].visible = false;
      for (const k of KITS) {
        const P = parts[k];
        P.body.count = P.wings.count = P.n;
        P.body.instanceMatrix.needsUpdate = P.wings.instanceMatrix.needsUpdate = true;
        if (P.body.instanceColor) P.body.instanceColor.needsUpdate = true;
        if (P.wings.instanceColor) P.wings.instanceColor.needsUpdate = true;
        P.aWing2.needsUpdate = P.aFlap.needsUpdate = P.aBodyCol.needsUpdate = P.aRobe.needsUpdate = true;
      }
      cards.count = nc;
      pillows.count = np;
      cards.instanceMatrix.needsUpdate = pillows.instanceMatrix.needsUpdate = true;
      aCell.needsUpdate = pCell.needsUpdate = aFade.needsUpdate = true;
    },
    /** a friend's magic circle this frame (null when it is not drawn as a rider kit) */
    circleOf(id: number): CircleAt | null {
      return circleAt.get(id) ?? null;
    },
    /** the head alone (for baking the head cards) */
    headMesh(who: number) {
      const hp = headParts[who % Math.max(1, headParts.length)];
      return hp ? new THREE.Mesh(hp.geo, headMats[who % headParts.length]!) : null;
    },
    /** triangles per piece (bodies and wings per kit, the head options) */
    tris() {
      const out: Record<string, number> = {};
      for (const k of KITS) (out[k + 'Body'] = tb(parts[k].body.geometry)), (out[k + 'Wings'] = tb(parts[k].wings.geometry));
      out.fullHead = headParts[0] ? tb(headParts[0].geo) : 0;
      out.pillow = tb(pGeo);
      out.card = 2;
      return out;
    },
  };
}
