import * as THREE from 'three';
import { DEG, DOME, type V3 } from '@/lib/moon3d/params';
import { DOME_THEMES, angToUv, dirToAng, paintDomeBackground, type DomeStyleId } from '@/lib/bluena/domeThemes';
import type { DomeBg } from './domeBg';

/**
 * The inside of the seated dome in one of the five premium cosmic THEMES (?domestyle=1..5, lib/bluena/domeThemes.ts): a hemisphere wearing ONE procedurally painted texture
 * (<= 2048 x 1024, painted once, mipmapped; the painting is laid out in the view's own angles, so it is where the eye expects it), plus a matte base ring (and a hairline inside it).
 * Flat: MeshBasicMaterial, no glow, no haze, no star sprites. Cost: 2-3 draws, < 3k tris, one texture. Light mode: a half-size texture, no drift. Reduced effects: no drift.
 */
export function createDomeTheme(o: { decorate?: <M extends THREE.Material>(m: M) => M; eye: V3; gaze: V3; style: DomeStyleId; light: boolean; reduced: boolean }): DomeBg {
  const D = <M extends THREE.Material>(m: M): M => (o.decorate ? o.decorate(m) : m);
  const R = DOME.r, T = DOME_THEMES[o.style];
  const group = new THREE.Group(); group.name = 'domeTheme';
  const eye = new THREE.Vector3(o.eye.x, o.eye.y, o.eye.z), gazeAz = Math.atan2(o.gaze.x, o.gaze.z);
  const W = o.light ? 1024 : 2048, H = W / 2;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!; paintDomeBackground(g, o.style, W, H);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 4;
  const sph = new THREE.SphereGeometry(R, o.light ? 32 : 64, o.light ? 12 : 24, 0, Math.PI * 2, 0, Math.PI / 2);
  const pos = sph.attributes.position, uv = new Float32Array(pos.count * 2), v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).sub(eye); const a = dirToAng(v, gazeAz), t = angToUv(a.az, a.el); uv[i * 2] = t.u; uv[i * 2 + 1] = t.v; }
  sph.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const wallMat = D(new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  const wall = new THREE.Mesh(sph, wallMat); wall.renderOrder = 5; group.add(wall);
  const ringG = new THREE.TorusGeometry(R * 0.999, T.base.r, 6, o.light ? 48 : 112); ringG.rotateX(Math.PI / 2); ringG.translate(0, 0.04, 0);
  const ringMat = D(new THREE.MeshBasicMaterial({ color: T.base.color, transparent: true, opacity: 0, depthWrite: false }));
  const ring = new THREE.Mesh(ringG, ringMat); ring.renderOrder = 7; group.add(ring);
  let hairG: THREE.TorusGeometry | null = null, hairMat: THREE.MeshBasicMaterial | null = null;
  if (T.base.hair) { hairG = new THREE.TorusGeometry(R * 0.985, T.base.r * 0.28, 4, o.light ? 48 : 112); hairG.rotateX(Math.PI / 2); hairG.translate(0, 0.1, 0); hairMat = D(new THREE.MeshBasicMaterial({ color: T.base.hair, transparent: true, opacity: 0, depthWrite: false })); const h = new THREE.Mesh(hairG, hairMat); h.renderOrder = 7; group.add(h); }
  group.visible = false;
  const setProgress = (p: number) => { group.visible = p > 0.001; wallMat.opacity = p; ringMat.opacity = p; if (hairMat) hairMat.opacity = p; };
  // a very small slow drift of the painting (static in reduced effects / light mode)
  const tick = (t: number) => { if (!o.reduced && !o.light && group.visible) wall.rotation.y = Math.sin(t * 0.05) * T.drift * DEG * 0.12; };
  const tris = (sph.index ? sph.index.count / 3 : pos.count / 3) + ringG.index!.count / 3 + (hairG ? hairG.index!.count / 3 : 0);
  return {
    group, setProgress, tick, setFolder: () => undefined,
    dispose: () => { sph.dispose(); ringG.dispose(); hairG?.dispose(); wallMat.dispose(); ringMat.dispose(); hairMat?.dispose(); tex.dispose(); },
    stats: { tris, draws: 2 + (hairG ? 1 : 0) },
  };
}
