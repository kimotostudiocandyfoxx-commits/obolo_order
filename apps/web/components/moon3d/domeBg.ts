import * as THREE from 'three';
import { DEG, DOME, type V3 } from '@/lib/moon3d/params';
import { canvasTex, rng } from './paint';

/**
 * The inside of the CLOSED dome (seated view): a seamless inner sphere with no panel lines, so it reads as one round glass ball and not as the
 * Moon's starry outside sky.
 *   variant 1: a soft radial gradient (lighter blue-violet where you look, darker toward the edges = vignette) + ONE thin curved glass rim near the floor
 *   variant 2: + slowly drifting hand-painted dry-brush cloud swirls on the inner wall (a procedural seeded brush atlas, flat, no glow) and two
 *              faint flat curved reflection strokes painted into the same atlas
 *   variant 3: + the focused folder's works as a loose constellation of flat brush dabs (<= 88) that drift slowly closer, one extra draw
 *   'glass' (an option; the owner kept ?domebg=old as the default): the smooth gradient sphere of variant 1 behind a polished glass-pane frame: evenly spaced
 *              curved ribs (20 meridians every 18 deg and 4 latitude rings every 18 deg, built as thin flat ribbons of constant world width so they thin with
 *              distance, no 1-px lines = no aliasing or wobble), a well-finished base rim (a ring and a hairline inside it) and three flat painted
 *              reflection strokes (no glow). Cost: 3 draws.
 * Cost: variant 1 = 2 draws, 2 = 3, 3 = 4; all built once, hidden; setProgress only changes opacity. Light mode = variant 1 (static). Reduced effects = no drift.
 * ?domebg=old (the default) is the previous panes + frame lines (glassDome.ts).
 */
export type DomeBgVariant = 1 | 2 | 3 | 'glass';
export type DomeBg = {
  group: THREE.Group;
  setProgress: (p: number) => void;
  tick: (t: number) => void;
  /** the focused folder: how many works (<= 88 stars are drawn) and a seed (its id) for the constellation's shape */
  setFolder: (n: number, seed: string) => void;
  /** the planet strip's choice: swaps the backdrop (a short fade through dark) */
  setPlanet?: (id: string) => void;
  setView?: (w: number, h: number) => void;
  dispose: () => void;
  stats: { tris: number; draws: number };
};
const hashS = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export const STARS_MAX = 88;

export function createDomeBg(o: { decorate?: <M extends THREE.Material>(m: M) => M; eye: V3; gaze: V3; variant: DomeBgVariant; light: boolean; reduced: boolean }): DomeBg {
  const D = <M extends THREE.Material>(m: M): M => (o.decorate ? o.decorate(m) : m);
  const R = DOME.r;
  const group = new THREE.Group();
  group.name = 'domeBg';
  const variant: DomeBgVariant = o.light && o.variant !== 'glass' ? 1 : o.variant;
  const glass = variant === 'glass';
  const eye = new THREE.Vector3(o.eye.x, o.eye.y, o.eye.z);
  const gaze = new THREE.Vector3(o.gaze.x, o.gaze.y, o.gaze.z).normalize();

  // ---- the inner sphere: smooth vertex-colour gradient (no seams: shared vertices, no per-face colour) ----
  const segU = o.light ? 24 : 48, segV = o.light ? 8 : 16;
  const sph = new THREE.SphereGeometry(R, segU, segV, 0, Math.PI * 2, 0, Math.PI / 2);
  const pos = sph.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const cC = new THREE.Color('#5d62b8'), cM = new THREE.Color('#3c3f94'), cE = new THREE.Color('#1c1f52'), tmp = new THREE.Color();
  const v = new THREE.Vector3();
  const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).sub(eye).normalize();
    const a = Math.acos(Math.min(1, Math.max(-1, v.dot(gaze)))) / DEG; // the angle from the gaze line
    const t = smooth(0, 85, a);
    if (t < 0.5) tmp.copy(cC).lerp(cM, t * 2); else tmp.copy(cM).lerp(cE, (t - 0.5) * 2);
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  sph.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const wallMat = D(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  const wall = new THREE.Mesh(sph, wallMat);
  wall.renderOrder = 5;
  group.add(wall);

  // ---- the one thin curved glass rim near the floor ----
  const rimG = new THREE.TorusGeometry(R * 0.999, 0.05, 5, o.light ? 48 : 96);
  rimG.rotateX(Math.PI / 2);
  rimG.translate(0, 0.04, 0);
  const rimMat = D(new THREE.MeshBasicMaterial({ color: '#e9edff', transparent: true, opacity: 0, depthWrite: false }));
  const rim = new THREE.Mesh(rimG, rimMat);
  rim.renderOrder = 7;
  group.add(rim);

  // ---- glass: ribs and reflection strokes as one merged ribbon mesh (vertex alpha), a hairline inside the rim ----
  let ribs: THREE.Mesh | null = null, ribGeo: THREE.BufferGeometry | null = null, ribMat: THREE.MeshBasicMaterial | null = null, hairG: THREE.TorusGeometry | null = null, hairMat: THREE.MeshBasicMaterial | null = null;
  if (glass) {
    const P: number[] = [], C: number[] = [], I: number[] = [];
    const gAz0 = Math.atan2(gaze.x, gaze.z);
    const RR = R * 1.003;
    const at = (az: number, el: number) => [RR * Math.sin(az) * Math.cos(el), RR * Math.sin(el), RR * Math.cos(az) * Math.cos(el)] as const;
    /** a flat ribbon along (az, el) points on the sphere: world width w(t), alpha a(t) */
    const ribbon = (pts: [number, number][], w: (t: number) => number, a: (t: number) => number, closed = false) => {
      const n = pts.length, base = P.length / 3;
      for (let i = 0; i < n; i++) {
        const [az, el] = pts[i], q = at(az, el);
        const [az2, el2] = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], [az1, el1] = pts[closed ? (i + n - 1) % n : Math.max(0, i - 1)];
        const p2 = at(az2, el2), p1 = at(az1, el1);
        const tx = p2[0] - p1[0], ty = p2[1] - p1[1], tz = p2[2] - p1[2];
        // side = normal x tangent
        const nx = q[0] / RR, ny = q[1] / RR, nz = q[2] / RR;
        let sx = ny * tz - nz * ty, sy = nz * tx - nx * tz, sz = nx * ty - ny * tx;
        const sl = Math.hypot(sx, sy, sz) || 1; const hw = w(i / (n - 1)) / 2; sx = (sx / sl) * hw; sy = (sy / sl) * hw; sz = (sz / sl) * hw;
        P.push(q[0] - sx, q[1] - sy, q[2] - sz, q[0] + sx, q[1] + sy, q[2] + sz);
        const al = a(i / (n - 1));
        C.push(1, 1, 1, al, 1, 1, 1, al);
      }
      for (let i = 0; i < n - 1; i++) { const k = base + i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      if (closed) { const k = base + (n - 1) * 2; I.push(k, k + 1, base, k + 1, base + 1, base); }
    };
    const NM = 20, NR = o.light ? 48 : 120, NE = o.light ? 20 : 44, W = 0.017;
    const off = 9 * DEG; // a rib pair straddles the line of sight, so the centre pane is clean
    for (let k = 0; k < NM; k++) { // meridians: from the rim up to a small ring near the top, thinning towards the top
      const az = gAz0 + off + (k / NM) * Math.PI * 2;
      const pts: [number, number][] = [];
      for (let i = 0; i <= NE; i++) pts.push([az, (0.6 + (i / NE) * 76.4) * DEG]);
      ribbon(pts, (t) => W * (1 - 0.45 * t), () => 0.62);
    }
    for (const eDeg of [18, 36, 54, 72]) { // latitude rings, evenly spaced
      const pts: [number, number][] = [];
      for (let i = 0; i < NR; i++) pts.push([(i / NR) * Math.PI * 2, eDeg * DEG]);
      ribbon(pts, () => W * (eDeg > 60 ? 0.85 : 1), () => 0.62, true);
    }
    // the top cap ring
    { const pts: [number, number][] = []; for (let i = 0; i < 48; i++) pts.push([(i / 48) * Math.PI * 2, 77 * DEG]); ribbon(pts, () => W * 0.8, () => 0.62, true); }
    // flat painted reflection strokes (white, tapered ends, no glow): in the upper left and right of the view, one faint low one
    const stroke = (az0: number, az1: number, el: number, width: number, alpha: number) => {
      const pts: [number, number][] = [];
      for (let i = 0; i <= 28; i++) { const t = i / 28; pts.push([gAz0 + (az0 + (az1 - az0) * t) * DEG, (el + Math.sin(t * Math.PI) * 1.2) * DEG]); }
      ribbon(pts, (t) => width * Math.sin(Math.PI * Math.min(1, Math.max(0.05, t))), (t) => alpha * Math.min(1, Math.sin(Math.PI * t) * 2.2));
    };
    stroke(-66, -24, 45, 0.16, 0.26); stroke(-62, -38, 47.6, 0.07, 0.2);
    stroke(30, 58, 62, 0.14, 0.22); stroke(-18, 10, 27, 0.1, 0.14);
    ribGeo = new THREE.BufferGeometry();
    ribGeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    ribGeo.setAttribute('color', new THREE.Float32BufferAttribute(C, 4));
    ribGeo.setIndex(I);
    ribGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R * 1.2);
    ribMat = D(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    ribs = new THREE.Mesh(ribGeo, ribMat);
    ribs.frustumCulled = false;
    ribs.renderOrder = 6;
    group.add(ribs);
    // the base rim: the ring above plus a hairline just inside it
    hairG = new THREE.TorusGeometry(R * 0.985, 0.018, 4, o.light ? 48 : 128);
    hairG.rotateX(Math.PI / 2); hairG.translate(0, 0.16, 0);
    hairMat = D(new THREE.MeshBasicMaterial({ color: '#e9edff', transparent: true, opacity: 0, depthWrite: false }));
    const hair = new THREE.Mesh(hairG, hairMat);
    hair.renderOrder = 7;
    group.add(hair);
  }

  // ---- clouds: a seeded dry-brush atlas on a slightly smaller sphere, drifting round slowly ----
  let cloud: THREE.Mesh | null = null, cloudTex: THREE.CanvasTexture | null = null, cloudMat: THREE.MeshBasicMaterial | null = null, cloudGeo: THREE.SphereGeometry | null = null;
  if (variant === 2 || variant === 3) {
    const W = 1024, H = 256;
    cloudTex = canvasTex(W, H, (g, w, h) => {
      g.lineCap = 'round'; g.lineJoin = 'round';
      const r = rng(20261220);
      // bristles: a stroke is five thin parallel polylines with small gaps (dry brush); swirls bend slowly
      const stroke = (x0: number, y0: number, len: number, bend: number, width: number, rgba: string) => {
        for (let b = 0; b < 5; b++) {
          g.strokeStyle = rgba; g.lineWidth = Math.max(1.5, width / 5 + r() * 1.5);
          const off = (b - 2) * (width / 5);
          for (const sx of [-w, 0, w]) {
            g.beginPath();
            let gap = false;
            for (let i = 0; i <= 14; i++) {
              const t = i / 14, x = x0 + sx + t * len, y = y0 + off + Math.sin(t * 3.1 + bend) * width * 0.9 + t * bend * 8;
              if (!gap && r() < 0.05) gap = true; else if (gap && r() < 0.4) gap = false;
              if (gap || i === 0) g.moveTo(x, y); else g.lineTo(x, y);
            }
            g.stroke();
          }
        }
      };
      for (let i = 0; i < 46; i++) {
        const light = r() < 0.62;
        stroke(r() * w, 30 + r() * (h - 60), 120 + r() * 260, (r() - 0.5) * 3, 16 + r() * 34, light ? `rgba(176,170,238,${0.07 + r() * 0.1})` : `rgba(22,24,80,${0.1 + r() * 0.12})`);
      }
      // two faint flat curved reflection strokes (white, thin, no glow)
      g.strokeStyle = 'rgba(255,255,255,0.2)'; g.lineWidth = 3;
      for (const [y, a, ph] of [[h * 0.5, 14, 0.5], [h * 0.68, 10, 2.2]] as const) { g.beginPath(); for (let x = 0; x <= w; x += 8) { const yy = y + Math.sin((x / w) * Math.PI * 2 + ph) * a; if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy); } g.stroke(); }
    });
    cloudTex.wrapS = THREE.RepeatWrapping;
    cloudGeo = new THREE.SphereGeometry(R * 0.996, o.light ? 24 : 48, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    cloudMat = D(new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    cloud = new THREE.Mesh(cloudGeo, cloudMat);
    cloud.renderOrder = 6;
    group.add(cloud);
  }

  // ---- the constellation: the focused folder's works as flat dabs drifting closer (one Points draw) ----
  let starsGeo: THREE.BufferGeometry | null = null, starsMat: THREE.PointsMaterial | null = null, starsTex: THREE.CanvasTexture | null = null, stars: THREE.Points | null = null;
  const sp = new Float32Array(STARS_MAX * 3), sc = new Float32Array(STARS_MAX * 4);
  const sAz = new Float32Array(STARS_MAX), sEl = new Float32Array(STARS_MAX), sPh = new Float32Array(STARS_MAX), sSp = new Float32Array(STARS_MAX), sHit = new Float32Array(STARS_MAX), sTone = new Float32Array(STARS_MAX);
  let nStars = 0, folderT0 = 0, fadeIn = 1;
  if (variant === 3) {
    // a rounded brush dab (an irregular blob), not the outside sky's four-point star
    starsTex = canvasTex(48, 48, (g) => {
      const r = rng(7); g.fillStyle = '#fff'; g.beginPath();
      for (let i = 0; i <= 14; i++) { const a = (i / 14) * 6.2832, rad = 15 + r() * 3.5; g.lineTo(24 + Math.cos(a) * rad, 24 + Math.sin(a) * rad); }
      g.closePath(); g.fill();
    }, false);
    starsGeo = new THREE.BufferGeometry();
    starsGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3).setUsage(THREE.DynamicDrawUsage));
    starsGeo.setAttribute('color', new THREE.BufferAttribute(sc, 4).setUsage(THREE.DynamicDrawUsage));
    starsGeo.setDrawRange(0, 0);
    starsGeo.boundingSphere = new THREE.Sphere(eye.clone(), R * 2);
    starsMat = D(new THREE.PointsMaterial({ map: starsTex, size: 0.2, sizeAttenuation: true, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, alphaTest: 0.02 }));
    stars = new THREE.Points(starsGeo, starsMat);
    stars.frustumCulled = false;
    stars.renderOrder = 7;
    group.add(stars);
  }
  const gAz = Math.atan2(gaze.x, gaze.z);
  const dir = new THREE.Vector3();
  const setFolder = (n: number, seed: string) => {
    if (!starsGeo) return;
    nStars = Math.min(STARS_MAX, Math.max(0, n));
    const r = rng(hashS(seed) ^ 0x51ed);
    // a loose constellation: centres of a few clusters in front of the gaze, each star scattered round one
    const cl = Array.from({ length: 4 }, () => ({ az: (r() - 0.5) * 90, el: 25 + r() * 50 }));
    for (let i = 0; i < nStars; i++) {
      const c = cl[i % cl.length];
      sAz[i] = c.az + (r() + r() + r() - 1.5) * 26; sEl[i] = Math.max(8, Math.min(82, c.el + (r() + r() - 1) * 20));
      sPh[i] = r(); sSp[i] = 0.012 + r() * 0.012; sTone[i] = r();
      const a = gAz + sAz[i] * DEG, e = sEl[i] * DEG;
      dir.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
      const b = eye.dot(dir), c0 = eye.lengthSq() - R * R;
      sHit[i] = -b + Math.sqrt(Math.max(0, b * b - c0));
    }
    starsGeo.setDrawRange(0, nStars);
    folderT0 = lastT; fadeIn = 0;
  };

  let prog = 0, lastT = 0;
  group.visible = false;
  const setProgress = (p: number) => {
    prog = Math.min(1, Math.max(0, p));
    group.visible = prog > 0.002;
    wallMat.opacity = 0.94 * prog; // nearly opaque: the glass is closed, the outside sky is not seen through it
    rimMat.opacity = 0.7 * prog;
    if (cloudMat) cloudMat.opacity = 0.95 * prog;
    if (ribMat) ribMat.opacity = 0.95 * prog;
    if (hairMat) hairMat.opacity = 0.55 * prog;
    if (starsMat) starsMat.opacity = prog * prog;
  };
  setProgress(0);
  const tick = (t: number) => {
    const dt = Math.min(0.05, Math.max(0, t - lastT)); lastT = t;
    if (prog <= 0.002) return;
    if (cloud && !o.reduced) cloud.rotation.y += dt * 0.012;
    if (starsGeo && nStars > 0) {
      fadeIn = Math.min(1, fadeIn + dt / 1.2);
      for (let i = 0; i < nStars; i++) {
        const k = o.reduced ? 0.45 : (sPh[i] + (t - folderT0) * sSp[i]) % 1; // 0 far .. 1 near; a star is born faint, comes closer, fades
        const f = 0.985 - 0.4 * k;
        const a = gAz + sAz[i] * DEG, e = sEl[i] * DEG, ce = Math.cos(e);
        sp[i * 3] = eye.x + Math.sin(a) * ce * sHit[i] * f; sp[i * 3 + 1] = eye.y + Math.sin(e) * sHit[i] * f; sp[i * 3 + 2] = eye.z + Math.cos(a) * ce * sHit[i] * f;
        const al = (o.reduced ? 0.7 : Math.sin(Math.PI * k) * 0.8) * fadeIn;
        const tone = sTone[i];
        sc[i * 4] = 0.86 + 0.14 * tone; sc[i * 4 + 1] = 0.84 + 0.1 * tone; sc[i * 4 + 2] = 1; sc[i * 4 + 3] = al;
      }
      (starsGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (starsGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    }
  };
  const dispose = () => {
    [sph, rimG, cloudGeo, starsGeo, ribGeo, hairG].forEach((g) => g?.dispose());
    [wallMat, rimMat, cloudMat, starsMat, ribMat, hairMat].forEach((m) => m?.dispose());
    [cloudTex, starsTex].forEach((t) => t?.dispose());
  };
  return { group, setProgress, tick, setFolder, dispose, stats: { tris: sph.index!.count / 3 + (rimG.index?.count ?? 0) / 3 + (ribGeo?.index ? ribGeo.index.count / 3 : 0) + (hairG?.index ? hairG.index.count / 3 : 0) + (cloudGeo?.index ? cloudGeo.index.count / 3 : 0), draws: 2 + (glass ? 2 : 0) + (variant === 2 || variant === 3 ? 1 : 0) + (variant === 3 ? 1 : 0) } };
}
