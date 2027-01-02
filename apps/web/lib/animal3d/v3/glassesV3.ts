// The real 3D sunglasses of the v3 animals: two rims (round tubes along the measured ellipse), two lenses, arched bridge with ball joints, short temple stubs with a round end, arms into the fur. ONE mesh, ONE material, one 512 atlas per animal
// (public/animal3d-v3/glasses/<a>.jpg, sampled from that animal's original by scripts/profileart/v3/build-frame-atlas.py); all sizes from frame.json (head widths, measured sub-pixel on the original).
// * Every point is placed by its FRONT position (x, y from the original) and then pushed to its depth, so the front view is the original's upright ellipse however much the frame wraps round the face (no rotation = no skew).
// * Tubes are coloured by the position ACROSS THE TUBE AS SEEN FROM THE CAMERA: the painted dark line stays on both silhouettes and the light edge stays on its side in every view. Unlit, like the body.
import * as THREE from 'three';
import type { HeadSurface } from './surface';
export type FrameSpec = { cu: number; cdy: number; du: number; rx: number; ry: number; tube: number; bridge: { peak: number; end: number; thick: number; joint: number; block: number }; stub: { dy: number; thick: number; len: number; /** how far the arm's end shows past the stub */ cap?: number }; edge: number[] };
export type Ribbon = { pts: { x: number; y: number; z: number; w: number }[]; colour: number[] };
const ROW = { rim: 328, bridge: 368, stub: 408 } as const; const LENS = 320, ATLAS = 512;

const VERT = /* glsl */ `attribute vec3 aTan; attribute vec4 aFlat; attribute float aKind; varying vec2 vUv; varying vec3 vN, vT, vP; varying vec4 vFlat; varying float vKind;
void main() { vUv = uv; vFlat = aFlat; vKind = aKind; vN = normalMatrix * normal; vT = normalMatrix * aTan; vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p; }`;
const FRAG = /* glsl */ `precision highp float; uniform sampler2D uMap; uniform bool isOrthographic; varying vec2 vUv; varying vec3 vN, vT, vP; varying vec4 vFlat; varying float vKind;
void main() {
  vec3 c;
  if (vKind < 0.5) c = texture2D(uMap, vUv).rgb;
  else if (vKind < 2.5) {
    vec3 V = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(-vP); vec3 T = normalize(vT), N = normalize(vN); vec3 B = cross(V, T); float bl = length(B); float s = bl > 0.05 ? dot(N, B / bl) : 0.0; float t = abs(dot(N, T));
    c = texture2D(uMap, vec2(vUv.x, vUv.y + (0.5 - 0.5 * clamp(s, -1.0, 1.0)) * 31.0 / 512.0)).rgb;
    c = mix(c, vFlat.rgb, vKind > 1.5 ? max(vFlat.a, smoothstep(0.62, 0.9, t)) : vFlat.a);
  } else c = vFlat.rgb;
  gl_FragColor = vec4(c, 1.0);
}`;
const V3 = THREE.Vector3;
class Buf {
  p: number[] = []; n: number[] = []; t: number[] = []; uv: number[] = []; f: number[] = []; k: number[] = []; i: number[] = [];
  v(p: THREE.Vector3, n: THREE.Vector3, t: THREE.Vector3, u: number, w: number, kind: number, f: number[], shade = 0) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.t.push(t.x, t.y, t.z); this.uv.push(u, w); this.f.push(f[0] / 255, f[1] / 255, f[2] / 255, shade); this.k.push(kind); return this.k.length - 1; }
  /** a tube along pts with radius r[i]; closed = a ring whose last point repeats the first; round ends are part of the radius profile */
  tube(pts: THREE.Vector3[], r: number[], row: number, us: number[], kind: number, flat: number[], seg: number, closed = false, shade = 0) {
    const n = pts.length; const ring: number[][] = [];
    for (let i = 0; i < n; i++) {
      const a = pts[i > 0 ? i - 1 : closed ? n - 2 : 0], c = pts[i < n - 1 ? i + 1 : closed ? 1 : n - 1]; const T = c.clone().sub(a).normalize();
      const up = Math.abs(T.z) < 0.8 ? new V3(0, 0, 1) : new V3(0, 1, 0); const A = new V3().crossVectors(up, T).normalize(), B = new V3().crossVectors(T, A).normalize(); const ia = Math.max(0, i - 1), ic = Math.min(n - 1, i + 1); const slope = closed ? 0 : (r[ic] - r[ia]) / (pts[ic].distanceTo(pts[ia]) || 1); const ids: number[] = [];
      for (let k = 0; k <= seg; k++) { const w = (k / seg) * Math.PI * 2; const d = A.clone().multiplyScalar(Math.cos(w)).addScaledVector(B, Math.sin(w)); ids.push(this.v(pts[i].clone().addScaledVector(d, r[i]), d.clone().addScaledVector(T, -slope).normalize(), T, us[i], (row + 0.5) / ATLAS, kind, flat, shade)); }
      ring.push(ids);
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) this.i.push(ring[i][k], ring[i][k + 1], ring[i + 1][k], ring[i][k + 1], ring[i + 1][k + 1], ring[i + 1][k]);
  }
}
export type GlassesResult = { geometry: THREE.BufferGeometry; info: Record<string, number> };
export const glassesMaterial = (map: THREE.Texture): THREE.ShaderMaterialParameters => ({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uMap: { value: map } }, side: THREE.DoubleSide, toneMapped: false });
/** X(u), Y(dy) = head widths -> root space; hw = one head width in root units; ribbons = whiskers, drawn by the same mesh */
export function buildGlasses(F: FrameSpec, surf: HeadSurface, X: (u: number) => number, Y: (dy: number) => number, hw: number, ribbons: Ribbon[] = []): GlassesResult {
  const b = new Buf(); const rt = (F.tube * hw) / 2, gap = 0.0035 * hw, seg = 8, NR = 48, rad = Math.PI * 2; const { cu, cdy } = F; const ox = F.rx + F.tube / 2, oy = F.ry + F.tube / 2; const depth = (u: number, dy: number) => surf.front(X(u), Y(dy)) ?? -1;
  // the lens plane z = z0 + bx * q + cy * p (q = outward, p = down, head widths from the lens centre), the same for both eyes: the lowest plane that clears the fur of both sides
  const P: { q: number; p: number; z: number }[] = []; const M = 10; for (let i = -M; i <= M; i++) for (let j = -M; j <= M; j++) { const q = (i / M) * ox, p = (j / M) * oy; if ((i * i + j * j) / (M * M) > 1.02) continue; P.push({ q, p, z: Math.max(depth(cu + F.du + q, cdy + p), depth(cu - F.du - q, cdy + p)) }); }
  let best = { c: 1e9, z0: 0, bx: 0, cy: 0 };
  for (let i = 0; i <= 24; i++) for (let j = -12; j <= 12; j++) { const bx = (-i / 24) * 0.8 * hw, cy = (j / 12) * 0.3 * hw; let z0 = -1e9, mean = 0; for (const s of P) { const e = s.z - bx * s.q - cy * s.p; if (e > z0) z0 = e; mean += e; } const c = z0 - mean / P.length + 0.004 * Math.abs(cy) + 0.002 * Math.abs(bx); if (c < best.c) best = { c, z0, bx, cy }; }
  const z0 = best.z0 + gap; const plane = (q: number, p: number) => z0 + best.bx * q + best.cy * p;
  /** a point of the rim at angle a (0 = top, clockwise seen from the front) of the eye on side s (+1 = screen right) */
  const rimPt = (s: number, a: number, k = 1) => { const dx = Math.sin(a) * F.rx * k, p = -Math.cos(a) * F.ry * k; return new V3(X(cu + s * F.du + dx), Y(cdy + p), plane(s * dx, p)); };
  const NZ = new V3(0, 0, 1), TX = new V3(1, 0, 0);
  for (const s of [-1, 1]) {
    // lens: a flat fan a little behind the rim's front, out to the middle of the tube
    const ids: number[] = []; for (let i = -1; i <= NR; i++) { const a = (i / NR) * rad, k = i < 0 ? 0 : 1; const v = rimPt(s, a, k); v.z -= rt * 0.25; ids.push(b.v(v, NZ, TX, (LENS / 2 + k * Math.sin(a) * (LENS / 2 - 2)) / ATLAS, (LENS / 2 - k * Math.cos(a) * (LENS / 2 - 2)) / ATLAS, 0, F.edge)); } for (let i = 1; i <= NR; i++) b.i.push(ids[0], ids[i + 1], ids[i]);
    const pts: THREE.Vector3[] = [], us: number[] = []; for (let i = 0; i <= NR; i++) { pts.push(rimPt(s, (i / NR) * rad)); us.push(Math.min(0.998, Math.max(0.002, i / NR))); } b.tube(pts, pts.map(() => rt), ROW.rim, us, 1, F.edge, seg, true);
    // temple stub: a pill from the rim's centre line outwards (round, outlined end), then the arm straight back into the fur
    const S = F.stub, rs = (S.thick * hw) / 2, q0 = F.rx * Math.sqrt(Math.max(0.2, 1 - (S.dy / F.ry) ** 2)), q1 = F.rx + S.len, rr = Math.min(rs * 0.8, (q1 - q0) * hw * 0.5) / hw; const zs = (q: number) => plane(F.rx, S.dy) + best.bx * 0.8 * (q - F.rx) - rt * 0.2; const at = (q: number) => new V3(X(cu + s * (F.du + q)), Y(cdy + S.dy), zs(q));
    const sp: THREE.Vector3[] = [], sr: number[] = []; for (const t of [0, 0.5, 0.95]) { sp.push(at(q0 + (q1 - rr - q0) * t)); sr.push(rs); } for (let i = 0; i <= 9; i++) { const a = (i / 9) * (Math.PI / 2); sp.push(at(q1 - rr + rr * Math.sin(a))); sr.push(i === 9 ? 1e-4 : rs * (0.45 + 0.55 * Math.cos(a))); }
    if (s < 0) { sp.reverse(); sr.reverse(); } b.tube(sp, sr, ROW.stub, sp.map(() => 0.5), 2, F.edge, seg + 2);
    // the arm: bends back behind the stub and runs into the fur; on the wolf its darker bend shows past the stub, as painted
    const cap = S.cap ?? 0, ra = rs * (cap ? 0.74 : 0.62), ya = Y(cdy + S.dy) - (cap ? rs * 0.2 : 0), xo = X(cu + s * (F.du + q1 + cap)) - s * (cap ? ra : rs * 0.85), ap: THREE.Vector3[] = []; const z1 = zs(q1) - rt * 0.3; if (cap) { ap.push(at(q1 - 0.008)); ap[0].y = ya; for (let i = 0; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2), r = ra * 1.1; ap.push(new V3(xo - s * r * (1 - Math.sin(a)), ya, z1 - r * (1 - Math.cos(a)))); } }
    const zb = ap.length ? ap[ap.length - 1].z : z1; for (let i = cap ? 1 : 0; i <= 9; i++) { const z = zb - i * 0.03 * hw; ap.push(new V3(xo, ya, z)); const sx = surf.side(s, ya, z); if (i > 1 && sx !== null && sx * s > xo * s + ra * 1.3) break; } if (s < 0) ap.reverse(); b.tube(ap, ap.map(() => ra), ROW.stub, ap.map(() => 0.5), 1, F.edge, seg, false, cap ? 0.5 : 0.15);
  }
  // bridge: from rim to rim, arched in the front view as drawn and bulged forward just enough to clear the fur
  const B = F.bridge, x1 = F.du - F.rx, NB = 20, rb = (B.thick * hw) / 2, zEnd = plane(-F.rx, B.end); const yb = (t: number) => B.end + (B.peak - B.end) * (1 - t * t); let bulge = rb * 0.6; for (let i = -9; i <= 9; i++) { const t = i / 10; bulge = Math.max(bulge, (depth(cu + t * x1, cdy + yb(t)) + rb * 0.55 + gap - zEnd) / (1 - t * t)); }
  const bp: THREE.Vector3[] = [], br: number[] = [], bu: number[] = []; for (let i = 0; i <= NB; i++) { const t = -1 + (2 * i) / NB; bp.push(new V3(X(cu + t * x1), Y(cdy + yb(t)), zEnd + bulge * (1 - t * t))); br.push(rb); bu.push(0.01 + (0.98 * i) / NB); } b.tube(bp, br, ROW.bridge, bu, 1, F.edge, seg);
  // a short joint block between each rim and the bridge, its ends outlined
  for (const s of [-1, 1]) { const jp: THREE.Vector3[] = [], jr: number[] = [], rj = (B.joint * hw) / 2; for (const [t, r] of [[0, 0.6], [0.05, 0.92], [0.3, 1], [0.75, 1], [0.93, 0.9], [1, 0.55], [1.001, 0.001]]) { const u = s * (x1 - t * B.block); const k = u / x1; jp.push(new V3(X(cu + u), Y(cdy + B.end + (B.peak - B.end) * (1 - k * k) * 0.5), zEnd + bulge * (1 - k * k) + rb * 0.25)); jr.push(r * rj); } if (s > 0) { jp.reverse(); jr.reverse(); } b.tube(jp, jr, ROW.stub, jp.map(() => 0.5), 2, F.edge, seg); }
  for (const r of ribbons) { let prev = -1; r.pts.forEach((q, i) => { const a = r.pts[Math.max(0, i - 1)], c = r.pts[Math.min(r.pts.length - 1, i + 1)]; let tx = c.x - a.x, ty = c.y - a.y; const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L; const h = q.w / 2; const i0 = b.v(new V3(q.x - ty * h, q.y + tx * h, q.z), NZ, TX, 0, 0, 3, r.colour); b.v(new V3(q.x + ty * h, q.y - tx * h, q.z), NZ, TX, 0, 0, 3, r.colour); if (prev >= 0) b.i.push(prev, prev + 1, i0, prev + 1, i0 + 1, i0); prev = i0; }); }
  const g = new THREE.BufferGeometry(); const set = (name: string, a: number[], n: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n)); set('position', b.p, 3); set('normal', b.n, 3); set('aTan', b.t, 3); set('uv', b.uv, 2); set('aFlat', b.f, 4); set('aKind', b.k, 1); g.setIndex(b.i);
  return { geometry: g, info: { glassesZ: z0, wrap: best.bx / hw, pitch: best.cy / hw, meanGap: best.c / hw, bulge: bulge / hw, glassesTris: b.i.length / 3 } };
}
