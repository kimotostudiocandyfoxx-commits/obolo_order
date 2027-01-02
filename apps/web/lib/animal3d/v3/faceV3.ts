// ANIMAL V3 parts built in code on top of ANY animal mesh (ANIMAL-RIG.md "Rebuild v3"): 1. a 3D sunglasses model, 2. crisp face decals on a mesh shrink-wrapped to the face, never baked into the body texture.
// Everything is placed from FACE_TABLE in head-width units; the head width is measured on the mesh at the eye line. Parts live in ROOT space and are attached to the head bone (rig.attach subtracts the bone rest position).
import * as THREE from 'three';
import type { AvatarModel } from '@/lib/avatar/load';
import { FACE_TABLE, type FaceSpec, type V3AnimalId } from './animalFace';
import G from './glasses.json';
import { bridgePlane, lensPlane } from './glassesFrame';

export type V3Look = 'normal' | 'bold' | 'soft';
export type V3Opts = { /** test bench only: a flat clean fur / skin fill drawn under the marks to hide the face baked into the current body texture */ bench?: boolean; look?: V3Look; tint?: string; glasses?: boolean; marks?: boolean; /** base url of the extracted marks (public/animal3d-v3/marks) */ marksBase?: string; /** 'art' (default): glasses / marks keep the ORIGINAL art size (head width of the art / art scale), 'mesh': scale with the head width measured on the mesh */ size?: 'art' | 'mesh' };
export type MarkInfo = { name: string; kind: string; u: number; dy: number; w: number; h: number; file: string; colour?: number[]; strokes?: { pts: { u: number; dy: number; w: number }[] }[]; ellipse?: { u: number; dy: number; rx: number; ry: number; peak: number[]; profile: number[] } };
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


export function buildFaceV3(model: AvatarModel, animal: V3AnimalId, o: V3Opts = {}): V3Face {
  const S = FACE_TABLE[animal]; const root = model.root; const surf0 = (() => { const a = S.art; return { eyeY: (a.feetY - a.eyeY) / a.pxPerUnit }; })(); const eyeY = surf0.eyeY;
  const surf = new HeadSurface(model.mesh, root, { x: 0.45, y0: eyeY - 0.3, y1: eyeY + 0.3 });
  // head width on the mesh at the eye line: outermost x over the depth range of the skull (z 0 .. 0.2)
  let xr = 0, xl = 0; for (let z = -0.1; z <= 0.2; z += 0.02) { const a = surf.side(1, eyeY, z), b = surf.side(-1, eyeY, z); if (a !== null) xr = Math.max(xr, a); if (b !== null) xl = Math.min(xl, b); }
  const hwMesh = xr - xl; const hw = o.size === 'mesh' && hwMesh > 0 ? hwMesh : S.art.hw / S.art.pxPerUnit; const cxm = (xr + xl) / 2; const Y = (dy: number) => eyeY - dy * hw, Xv = (u: number) => cxm + u * hw;
  let marksData: { file: MarksFile; imgs: Map<string, HTMLImageElement> } | null = null; let redraw: () => void = () => undefined; let marksReady: Promise<void> = Promise.resolve();
  const group = new THREE.Group(); group.name = 'animalV3'; const disposables: { dispose(): void }[] = [];
  const info: Record<string, number> = { hw, eyeY, cx: cxm, hwMesh };
  const front = (u: number, dy: number) => surf.front(Xv(u), Y(dy));

  if (o.glasses !== false) {
    // shared glasses design (glasses.json, sampled from the original): per eye one painted plane (soft mottled charcoal lens + rose-gold rim band with dark orange-brown edge lines on both sides), one painted plane for the arched bridge with flared ends, thick short temple stubs with a step and a round end cap that touch the rim, arms that run back into the fur
    const L = S.lens, B = S.bridge, TP = S.temple; const c3 = (a: number[]) => new THREE.Color(a[0] / 255, a[1] / 255, a[2] / 255).convertSRGBToLinear();
    const goldFlat = new THREE.MeshBasicMaterial({ color: c3(G.ring.mid) }); const capMat = new THREE.MeshBasicMaterial({ color: c3(G.temple.cap.color) }); const edgeMat = new THREE.MeshBasicMaterial({ color: c3(G.ring.edge) }); disposables.push(goldFlat, capMat, edgeMat);
    const planeMat = (t: THREE.Texture) => { const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.04, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); disposables.push(m, t); return m; };
    const planeZ: number[] = [], pitch: number[] = [];
    for (const s of [-1, 1]) { const cu = s * L.du; const P: { x: number; y: number; z: number }[] = []; for (let a = -1; a <= 1.001; a += 0.25) for (let b = -1; b <= 1.001; b += 0.25) { if (a * a + b * b > 1.1) continue; const h = front(cu + a * L.rim, L.dy + b * L.rim); if (h) P.push({ x: a * L.rim * hw, y: -b * L.rim * hw, z: h.z }); }
      let sz = 0, sy = 0, syy = 0, szy = 0; for (const p of P) { sz += p.z; sy += p.y; syy += p.y * p.y; szy += p.z * p.y; } const n = P.length || 1; const mz = sz / n, my = sy / n; const c = (szy - n * mz * my) / ((syy - n * my * my) || 1); const res = P.map((p) => p.z - (mz + c * (p.y - my))).sort((u, v) => u - v); const lift = res.length ? res[Math.floor((res.length - 1) * 0.92)] : 0; // above (almost) every sample: the lens hardly sinks into the fur / muzzle but does not float far in front either
      planeZ.push(mz + c * (0 - my) + Math.max(0, lift) + L.gap * hw); pitch.push(Math.atan(Math.max(-0.6, Math.min(0.6, c)))); }
    const zP = Math.max(planeZ[0], planeZ[1]); const rw = G.rimWidth, e = G.edgeW; const tube = TP.thick * hw / 2;
    [-1, 1].forEach((s, k) => {
      const g = new THREE.Group(); g.position.set(Xv(s * L.du), Y(L.dy), zP); g.rotation.order = 'YXZ'; g.rotation.y = s * L.wrap; g.rotation.x = pitch[k] * 0.8; group.add(g);
      const lp = lensPlane(L.rx, L.ry, 3 + k); const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * lp.halfW * hw, 2 * lp.halfH * hw), planeMat(lp.texture)); m.renderOrder = 3; g.add(m);
      // temple stub: starts INSIDE the rim band at its outer side (touches), short and thick, with a step and a round cap; then the arm runs back and into the fur
      const y0 = Y(L.dy + TP.dy); const rimOutX = L.rx + rw + e; const ax = Xv(s * (L.du + rimOutX * Math.sqrt(Math.max(0.2, 1 - (TP.dy / (L.ry + rw + e)) ** 2)) - rw * 0.6)); const len = TP.len * hw + rw * 0.6 * hw, th = TP.thick * hw;
      const stub = new THREE.Mesh(new THREE.CylinderGeometry(th / 2, th / 2, len, 14), goldFlat); stub.rotation.z = Math.PI / 2; stub.position.set(ax + s * len / 2, y0, zP - 0.0004); group.add(stub);
      const step = new THREE.Mesh(new THREE.CylinderGeometry(TP.stepThick * hw / 2, TP.stepThick * hw / 2, th * 0.55, 14), goldFlat); step.rotation.z = Math.PI / 2; step.position.set(ax + s * len * TP.stepAt, y0, zP - 0.0004); group.add(step);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(th / 2 + TP.capExtra * hw, 14, 10), capMat); cap.position.set(ax + s * len, y0, zP - 0.0004); cap.scale.set(0.7, 1, 1); group.add(cap);
      const endX = ax + s * len; const pts = [new THREE.Vector3(endX, y0, zP - 0.0004)]; const nArm = 8; for (let i = 1; i <= nArm; i++) { const z = zP - 0.004 * hw - (i / nArm) * TP.arm * hw; let x = surf.side(s, y0, z); if (x === null) x = endX; const sink = i >= nArm - 2 ? 0.03 * hw : -0.006 * hw; const xo = x - s * sink; pts.push(new THREE.Vector3(s > 0 ? Math.max(xo, endX - 0.0) : Math.min(xo, endX + 0.0), y0, z)); }
      group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, tube * 0.9, 8), goldFlat)); void edgeMat;
    });
    // bridge: one painted plane, arch above the lens middle, flared ends that sit on the rims
    const span = 2 * (L.du - (L.rx + rw * 0.5)) ; const bp = bridgePlane(span); const bm = new THREE.Mesh(new THREE.PlaneGeometry(bp.w * hw, bp.h * hw), planeMat(bp.texture)); const yEndPlane = (bp.h - (G.bridge.thick * G.bridge.flare) / 2 - 0.02); bm.position.set(Xv(0), Y(B.endDy) + (yEndPlane - bp.h / 2) * hw, zP + 0.0012); bm.renderOrder = 4; group.add(bm);
    info.glassesZ = zP;
  }

  let decal: { mat: THREE.MeshBasicMaterial; tex: THREE.CanvasTexture; draw(l: V3Look, tint?: string): void } | null = null;
  if (o.marks !== false) {
    const W = o.bench ? { u: 0.5, top: -0.4, bottom: 0.36 } : S.window; const SC = 2048 / (2 * W.u); const cw = 2048, ch = Math.round((W.bottom - W.top) * SC); const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const c = cv.getContext('2d')!; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true;
    const CX = (u: number) => (u + W.u) * SC, CY = (dy: number) => (dy - W.top) * SC;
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
      else if (marksData && has('blush') && look === 'soft') { const bl = MK.filter((m) => m.ellipse); const avg = (k: 'dy' | 'rx' | 'ry') => bl.reduce((a, m) => a + (m.ellipse as NonNullable<MarkInfo['ellipse']>)[k], 0) / bl.length; const uA = bl.reduce((a, m) => a + Math.abs((m.ellipse as NonNullable<MarkInfo['ellipse']>).u), 0) / bl.length; const e0 = bl[0].ellipse as NonNullable<MarkInfo['ellipse']>; const peak = [0, 1, 2].map((k) => Math.round(bl.reduce((a, m) => a + (m.ellipse as NonNullable<MarkInfo['ellipse']>).peak[k], 0) / bl.length)); for (const s of [-1, 1]) { const cx = CX(s * uA), cy = CY(avg('dy')), rx = avg('rx') * 1.5 * SC, ry = avg('ry') * 1.5 * SC; const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); e0.profile.forEach((_, i) => g.addColorStop(Math.min(1, ((i + 0.5) * 0.15) / 1.5), `rgba(${peak[0]},${peak[1]},${peak[2]},${(bl.reduce((a, m) => a + (m.ellipse as NonNullable<MarkInfo['ellipse']>).profile[i], 0) / bl.length).toFixed(3)})`)); g.addColorStop(1, `rgba(${peak[0]},${peak[1]},${peak[2]},0)`); c.save(); c.translate(cx, cy); c.scale(rx, ry); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, Math.PI * 2); c.fill(); c.restore(); } }
      if (marksData) for (const m of MK) if (/^(moon|petals|spiral|lash|mouth|whisk)/.test(m.name)) stamp(m);
      tex.needsUpdate = true;
    };
    // shrink-wrapped grid over the face window
    const nu = 96, nv = 80; const pos: number[] = [], uv: number[] = [], ix: number[] = []; let lastZ = 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = -W.u + (2 * W.u * i) / nu, dy = W.top + ((W.bottom - W.top) * j) / nv; const h = front(u, dy); const z = h ? h.z + 0.0022 : lastZ; if (h) lastZ = z; pos.push(Xv(u), Y(dy), z); uv.push(i / nu, 1 - j / nv); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, d = a + nu + 1, e = d + 1; ix.push(a, d, b, b, d, e); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false }); const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 2; group.add(mesh); disposables.push(geo, mat, tex);
    decal = { mat, tex, draw }; let curLook: V3Look = o.look ?? 'bold', curTint = o.tint; redraw = () => draw(curLook, curTint); draw(curLook, curTint);
    const base = o.marksBase ?? MARKS_BASE; marksReady = (async () => { try { const file = (await (await fetch(`${base}/${animal}.marks.json`)).json()) as MarksFile; const imgs = new Map<string, HTMLImageElement>(); await Promise.all([...file.marks.map((m) => m.file), ].map(async (f) => { imgs.set(f, await loadImg(`${base}/${f}`)); })); marksData = { file, imgs }; redraw();
      // whiskers (cat, hamster): thin tapered ribbons from measured points, lying just in front of the cheek at their roots (the tips reach past the head outline like in the art)
      for (const m of file.marks) if (m.strokes && m.name.startsWith('whisk')) for (const st of m.strokes) { const p = st.pts; if (p.length < 2) continue; const root = p[p.length - 1]; const h0 = front(root.u, root.dy) ?? front(root.u * 0.7, root.dy); const z = (h0 ? h0.z : 0.2) + 0.004 * hw; const pos: number[] = [], idx: number[] = [];
        p.forEach((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)]; let tx = (b.u - a.u) * hw, ty = -(b.dy - a.dy) * hw; const n = Math.hypot(tx, ty) || 1; tx /= n; ty /= n; const wd = Math.max(0.0009, q.w * hw) * (i === 0 ? 0.6 : 1) / 2; const x = Xv(q.u), y = Y(q.dy); pos.push(x - ty * wd, y + tx * wd, z, x + ty * wd, y - tx * wd, z); if (i > 0) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } });
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const mt = new THREE.MeshBasicMaterial({ color: new THREE.Color((m.colour ?? [80, 60, 50])[0] / 255, (m.colour ?? [80, 60, 50])[1] / 255, (m.colour ?? [80, 60, 50])[2] / 255).convertSRGBToLinear(), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); const mesh = new THREE.Mesh(g, mt); mesh.renderOrder = 5; group.add(mesh); disposables.push(g, mt); }
       } catch { /* fallback vector shapes stay */ } })();
  }
  return { ready: marksReady, group, hw, eyeY, info, setLook: (l, t) => { decal?.draw(l, t); redraw = () => decal?.draw(l, t); }, dispose: () => { disposables.forEach((d) => d.dispose()); group.removeFromParent(); } };
}

/** attach the v3 parts to a loaded avatar's head bone (no-op for an unskinned model) */
export function attachFaceV3(model: AvatarModel, animal: V3AnimalId, o: V3Opts = {}): V3Face { const f = buildFaceV3(model, animal, o); model.attach(f.group, 'head'); return f; }
