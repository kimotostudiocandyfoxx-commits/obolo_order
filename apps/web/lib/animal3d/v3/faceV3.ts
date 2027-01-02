// ANIMAL V3 parts built in code on top of ANY animal mesh (ANIMAL-RIG.md "Rebuild v3"): 1. a 3D sunglasses model, 2. crisp face decals on a mesh shrink-wrapped to the face, never baked into the body texture.
// Everything is placed from FACE_TABLE in head-width units; the head width is measured on the mesh at the eye line. Parts live in ROOT space and are attached to the head bone (rig.attach subtracts the bone rest position).
import * as THREE from 'three';
import type { AvatarModel } from '@/lib/avatar/load';
import { FACE_TABLE, type FaceSpec } from './animalFace';

export type V3Look = 'normal' | 'bold' | 'soft';
export type V3Opts = { /** test bench only: a flat clean fur / skin fill drawn under the marks to hide the face baked into the current body texture */ bench?: boolean; look?: V3Look; tint?: string; glasses?: boolean; marks?: boolean; /** base url of the extracted marks (public/animal3d-v3/marks) */ marksBase?: string };
export type MarkInfo = { name: string; kind: string; u: number; dy: number; w: number; h: number; file: string };
export type MarksFile = { marks: MarkInfo[]; lens?: { side: 'L' | 'R'; file: string; u: number; dy: number; r: number }[] };
export const MARKS_BASE = '/animal3d-v3/marks';
const loadImg = (url: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
export type V3Face = { /** resolves when the marks / lens pictures are loaded and drawn */ ready: Promise<void>; group: THREE.Group; hw: number; eyeY: number; setLook(l: V3Look, tint?: string): void; info: Record<string, number>; dispose(): void };

/** head triangles of the rest-pose mesh in ROOT space, with a front ray (along -z) and a side ray (along -/+x) */
export class HeadSurface {
  private t: Float32Array; constructor(mesh: THREE.Mesh, root: THREE.Object3D, box: { x: number; y0: number; y1: number }) {
    root.updateMatrixWorld(true); const m = new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld); const pos = mesh.geometry.getAttribute('position'), idx = mesh.geometry.index; const n = idx ? idx.count : pos.count; const out: number[] = []; const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < n; i += 3) { let keep = false; for (let k = 0; k < 3; k++) { const j = idx ? idx.getX(i + k) : i + k; v[k].fromBufferAttribute(pos, j).applyMatrix4(m); } for (let k = 0; k < 3; k++) if (Math.abs(v[k].x) < box.x && v[k].y > box.y0 && v[k].y < box.y1) keep = true; if (keep) for (let k = 0; k < 3; k++) out.push(v[k].x, v[k].y, v[k].z); }
    this.t = new Float32Array(out);
  }
  /** highest z hit of a ray at (x, y) running toward -z (front of a +z facing head) */
  front(x: number, y: number): { z: number; nx: number; ny: number; nz: number } | null {
    const t = this.t; let best: { z: number; nx: number; ny: number; nz: number } | null = null;
    for (let i = 0; i < t.length; i += 9) {
      const ax = t[i], ay = t[i + 1], az = t[i + 2], bx = t[i + 3], by = t[i + 4], bz = t[i + 5], cx = t[i + 6], cy = t[i + 7], cz = t[i + 8];
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-12) continue; const l1 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, l2 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d, l3 = 1 - l1 - l2; if (l1 < 0 || l2 < 0 || l3 < 0) continue;
      const z = l1 * az + l2 * bz + l3 * cz; if (best && z <= best.z) continue; const ux = bx - ax, uy = by - ay, uz = bz - az, wx = cx - ax, wy = cy - ay, wz = cz - az; let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L; if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; } best = { z, nx, ny, nz };
    }
    return best;
  }
  /** outermost |x| at height y for depth z (the head side), sign = +1 right / -1 left: a ray toward the centre along x at (y, z) */
  side(sign: number, y: number, z: number): number | null {
    const t = this.t; let best: number | null = null;
    for (let i = 0; i < t.length; i += 9) {
      const ay = t[i + 1], az = t[i + 2], by = t[i + 4], bz = t[i + 5], cy = t[i + 7], cz = t[i + 8]; const d = (bz - cz) * (ay - cy) + (cy - by) * (az - cz); if (Math.abs(d) < 1e-12) continue;
      const l1 = ((bz - cz) * (y - cy) + (cy - by) * (z - cz)) / d, l2 = ((cz - az) * (y - cy) + (ay - cy) * (z - cz)) / d, l3 = 1 - l1 - l2; if (l1 < 0 || l2 < 0 || l3 < 0) continue;
      const x = l1 * t[i] + l2 * t[i + 3] + l3 * t[i + 6]; if (x * sign <= 0) continue; if (best === null || x * sign > best * sign) best = x;
    }
    return best;
  }
}

const gold = (s: FaceSpec) => new THREE.MeshStandardMaterial({ color: new THREE.Color(s.gold), roughness: 0.32, metalness: 0.35, emissive: new THREE.Color(s.gold), emissiveIntensity: 0.34 });

export function buildFaceV3(model: AvatarModel, animal: keyof typeof FACE_TABLE, o: V3Opts = {}): V3Face {
  const S = FACE_TABLE[animal]; const root = model.root; const surf0 = (() => { const a = S.art; return { eyeY: (a.feetY - a.eyeY) / a.pxPerUnit }; })(); const eyeY = surf0.eyeY;
  const surf = new HeadSurface(model.mesh, root, { x: 0.45, y0: eyeY - 0.3, y1: eyeY + 0.3 });
  // head width on the mesh at the eye line: outermost x over the depth range of the skull (z 0 .. 0.2)
  let xr = 0, xl = 0; for (let z = -0.1; z <= 0.2; z += 0.02) { const a = surf.side(1, eyeY, z), b = surf.side(-1, eyeY, z); if (a !== null) xr = Math.max(xr, a); if (b !== null) xl = Math.min(xl, b); }
  const hw = xr - xl || S.art.hw / S.art.pxPerUnit; const cxm = (xr + xl) / 2; const Y = (dy: number) => eyeY - dy * hw, Xv = (u: number) => cxm + u * hw;
  let lensMatRef: THREE.MeshBasicMaterial[] = []; let marksData: { file: MarksFile; imgs: Map<string, HTMLImageElement> } | null = null; let redraw: () => void = () => undefined; let marksReady: Promise<void> = Promise.resolve();
  const group = new THREE.Group(); group.name = 'animalV3'; const disposables: { dispose(): void }[] = [];
  const info: Record<string, number> = { hw, eyeY, cx: cxm };
  const front = (u: number, dy: number) => surf.front(Xv(u), Y(dy));

  if (o.glasses !== false) {
    const gm = gold(S); disposables.push(gm); const lensMs = [0, 1].map(() => new THREE.MeshBasicMaterial({ color: 0x1a1512, transparent: true, depthWrite: true })); lensMs.forEach((m) => disposables.push(m)); lensMatRef = lensMs; const rimOutM = new THREE.MeshBasicMaterial({ color: 0x9a6a34 }); disposables.push(rimOutM); const hiM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false }); disposables.push(hiM);
    const L = S.lens; const planeZ: number[] = [], tilt: number[] = [];
    for (const s of [-1, 1]) {
      const cu = s * L.du, cy = L.dy; let zf = -9; const samp: { x: number; z: number }[] = [];
      for (let a = -1; a <= 1.001; a += 0.25) for (let b = -1; b <= 1.001; b += 0.25) { if (a * a + b * b > 1.1) continue; const h = front(cu + a * L.rim, cy + b * L.rim); if (h) { zf = Math.max(zf, h.z); if (b === 0 && Math.abs(a) === 0.5) samp.push({ x: Math.sign(a), z: h.z }); } }
      const zr = samp.filter((p) => p.x > 0).map((p) => p.z)[0], zl = samp.filter((p) => p.x < 0).map((p) => p.z)[0]; const tl = zr !== undefined && zl !== undefined ? Math.atan2(zr - zl, 1.2 * L.r * hw) : 0; planeZ.push(zf + L.gap * hw); tilt.push(tl);
    }
    const zP = planeZ[0] * 0 + Math.max(planeZ[0], planeZ[1]);
    [-1, 1].forEach((s, k) => {
      const g = new THREE.Group(); g.position.set(Xv(s * L.du), Y(L.dy), zP); g.rotation.y = s * S.lens.wrap; void tilt[k]; group.add(g);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(L.r * hw, 64), lensMs[k]); g.add(lens);
      const hi = new THREE.Mesh(new THREE.CircleGeometry(L.r * hw * 0.26, 24), hiM); hi.position.set(-L.r * hw * 0.38, L.r * hw * 0.42, 0.0006); hi.scale.set(1, 0.6, 1); hi.rotation.z = 0.6; g.add(hi);
      const rim = new THREE.Mesh(new THREE.TorusGeometry((L.rim - L.wire) * hw, L.wire * hw, 10, 72), gm); rim.position.z = 0.0008; g.add(rim);
      const rimO = new THREE.Mesh(new THREE.TorusGeometry((L.rim - L.wire) * hw, L.wire * hw * 1.25, 8, 72), rimOutM); rimO.position.z = -L.wire * hw * 1.2; g.add(rimO); // thin warm-brown edge like the painted rim, keeps it visible at small size
      // temple: from the rim side, out and back along the head side surface at ear height
      const y0 = Y(L.dy + S.temple.dy), start = new THREE.Vector3(Xv(s * (L.du + L.rim - L.wire)), y0, zP); const pts = [start.clone()]; const outX = Xv(s * S.temple.outU); pts.push(new THREE.Vector3(outX, y0, zP - 0.02 * hw));
      for (let i = 1; i <= 5; i++) { const z = zP - 0.02 * hw - (i / 5) * S.temple.len * hw; let x = surf.side(s, y0, z); if (x === null) x = outX; const xo = x + s * 0.012 * hw; pts.push(new THREE.Vector3(s > 0 ? Math.max(xo, outX - 0.0) : Math.min(xo, outX - 0.0), y0, z)); }
      group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, L.wire * hw * 0.85, 8), gm));
    });
    // bridge: a small arch between the two rims
    const bx = L.du - L.rim + L.wire, by = Y(S.bridge.dy); const br = new THREE.QuadraticBezierCurve3(new THREE.Vector3(Xv(-bx), by, zP), new THREE.Vector3(Xv(0), by + S.bridge.rise * hw, zP + 0.002), new THREE.Vector3(Xv(bx), by, zP)); group.add(new THREE.Mesh(new THREE.TubeGeometry(br, 16, L.wire * hw * 0.9, 8), gm));
    info.glassesZ = zP;
  }

  let decal: { mat: THREE.MeshBasicMaterial; tex: THREE.CanvasTexture; draw(l: V3Look, tint?: string): void } | null = null;
  if (o.marks !== false) {
    const W = o.bench ? { u: 0.5, top: -0.4, bottom: 0.36 } : S.window; const SC = 2048 / (2 * W.u); const cw = 2048, ch = Math.round((W.bottom - W.top) * SC); const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const c = cv.getContext('2d')!; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true;
    const CX = (u: number) => (u + W.u) * SC, CY = (dy: number) => (dy - W.top) * SC;
    const spiral = (su: number, look: V3Look, tint: string) => { // one cheek swirl, mirrored by `su` (+1 right, -1 left)
      const P = S.swirl; const cx = CX(su * P.du), cy = CY(P.dy); const R = P.r * SC; c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = tint; c.lineWidth = P.stroke * SC; c.beginPath(); const N = 120, T = P.turns * Math.PI * 2;
      for (let i = 0; i <= N; i++) { const t = i / N; const a = -su * (t * T) + Math.PI * 0.9; const r = R * (0.16 + 0.84 * t) ; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; i ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.stroke(); c.restore(); void look;
    };
    const draw = (look: V3Look, tint = '#9bb0dc') => {
      c.clearRect(0, 0, cw, ch);
      if (o.bench) { // flat clean fur above / skin below the eye line (bench only)
        const g = c.createLinearGradient(0, CY(-0.02), 0, CY(0.07)); g.addColorStop(0, S.fur); g.addColorStop(1, S.cream); c.fillStyle = g; c.fillRect(0, 0, cw, ch);
        c.globalCompositeOperation = 'destination-in'; const m = c.createRadialGradient(cw / 2, ch * 0.55, ch * 0.2, cw / 2, ch * 0.55, ch * 0.62); m.addColorStop(0, '#000'); m.addColorStop(0.72, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = m; c.save(); c.translate(cw / 2, ch * 0.55); c.scale(cw / ch * 0.9, 1); c.translate(-cw / 2, -ch * 0.55); c.fillRect(-cw, 0, cw * 3, ch); c.restore(); c.globalCompositeOperation = 'source-over';
      }
      const stamp = (m: MarkInfo, flipTint?: string | null, alpha = 1) => { const im = marksData?.imgs.get(m.file); if (!im) return; const w = m.w * SC, h = m.h * SC, x = CX(m.u) - w / 2, y = CY(m.dy) - h / 2; if (!flipTint) { c.globalAlpha = alpha; c.drawImage(im, x, y, w, h); c.globalAlpha = 1; return; }
        const t = document.createElement('canvas'); t.width = Math.max(1, Math.round(w)); t.height = Math.max(1, Math.round(h)); const tc = t.getContext('2d')!; tc.drawImage(im, 0, 0, t.width, t.height); tc.globalCompositeOperation = 'source-atop'; tc.globalAlpha = 0.8; tc.fillStyle = flipTint; tc.fillRect(0, 0, t.width, t.height); c.globalAlpha = alpha; c.drawImage(t, x, y); c.globalAlpha = 1; };
      const MK = marksData?.file.marks ?? []; const has = (p: string) => MK.some((m) => m.name.startsWith(p));
      // cheek marks by look: normal = pink swirl, bold = member-tinted swirl (as painted), soft = blush; marks come from the ORIGINAL art (public/animal3d-v3/marks), the vector shapes below are only the fallback
      if (marksData && has('swirl') && look !== 'soft') { for (const m of MK) if (m.name.startsWith('swirl')) stamp(m, look === 'normal' ? '#f08aa8' : null); }
      else if (marksData && has('blush') && look === 'soft') { for (const m of MK) if (m.name.startsWith('blush')) stamp(m); }
      else if (look === 'soft') { for (const s of [-1, 1]) { const B = S.blush, cx = CX(s * B.du), cy = CY(B.dy), R = B.r * SC; const g = c.createRadialGradient(cx, cy, 0, cx, cy, R); g.addColorStop(0, 'rgba(255,140,150,0.75)'); g.addColorStop(0.6, 'rgba(255,140,150,0.45)'); g.addColorStop(1, 'rgba(255,140,150,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(cx, cy, R, R * 0.8, 0, 0, Math.PI * 2); c.fill(); } }
      else if (!marksData) for (const s of [-1, 1]) spiral(s, look, look === 'bold' ? tint : '#f08aa8');
      if (marksData) for (const m of MK) if (/^(moon|petals|spiral|lash|mouth|whisk)/.test(m.name)) stamp(m);
      if (!marksData || !has('mouth')) { // vector fallback: closed omega mouth
        const M = S.mouth; const mx = CX(M.du), my = CY(M.dy), w = M.w * SC, h = M.h * SC; c.strokeStyle = S.ink; c.lineWidth = M.stroke * SC; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(mx - w / 2, my - h * 0.5); c.bezierCurveTo(mx - w * 0.5, my + h * 0.55, mx - w * 0.06, my + h * 0.7, mx, my - h * 0.32); c.bezierCurveTo(mx + w * 0.06, my + h * 0.7, mx + w * 0.5, my + h * 0.55, mx + w / 2, my - h * 0.5); c.stroke(); }
      tex.needsUpdate = true;
    };
    // shrink-wrapped grid over the face window
    const nu = 96, nv = 80; const pos: number[] = [], uv: number[] = [], ix: number[] = []; let lastZ = 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = -W.u + (2 * W.u * i) / nu, dy = W.top + ((W.bottom - W.top) * j) / nv; const h = front(u, dy); const z = h ? h.z + 0.0022 : lastZ; if (h) lastZ = z; pos.push(Xv(u), Y(dy), z); uv.push(i / nu, 1 - j / nv); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, d = a + nu + 1, e = d + 1; ix.push(a, d, b, b, d, e); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false }); const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 2; group.add(mesh); disposables.push(geo, mat, tex);
    decal = { mat, tex, draw }; let curLook: V3Look = o.look ?? 'bold', curTint = o.tint; redraw = () => draw(curLook, curTint); draw(curLook, curTint);
    const base = o.marksBase ?? MARKS_BASE; marksReady = (async () => { try { const file = (await (await fetch(`${base}/${animal}.marks.json`)).json()) as MarksFile; const imgs = new Map<string, HTMLImageElement>(); await Promise.all([...file.marks.map((m) => m.file), ...(file.lens ?? []).map((l) => l.file)].map(async (f) => { imgs.set(f, await loadImg(`${base}/${f}`)); })); marksData = { file, imgs }; redraw();
      (file.lens ?? []).forEach((l, i) => { const im = imgs.get(l.file); const m = lensMatRef[i]; if (im && m) { const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; m.map = t; m.color.set(0xffffff); m.needsUpdate = true; disposables.push(t); } }); } catch { /* fallback vector shapes stay */ } })();
  }
  return { ready: marksReady, group, hw, eyeY, info, setLook: (l, t) => { decal?.draw(l, t); redraw = () => decal?.draw(l, t); }, dispose: () => { disposables.forEach((d) => d.dispose()); group.removeFromParent(); } };
}

/** attach the v3 parts to a loaded avatar's head bone (no-op for an unskinned model) */
export function attachFaceV3(model: AvatarModel, animal: keyof typeof FACE_TABLE, o: V3Opts = {}): V3Face { const f = buildFaceV3(model, animal, o); model.attach(f.group, 'head'); return f; }
