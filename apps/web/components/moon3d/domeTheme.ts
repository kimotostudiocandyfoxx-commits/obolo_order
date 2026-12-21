import * as THREE from 'three';
import { DEG, DOME, type V3 } from '@/lib/moon3d/params';
import { DOME_THEMES, angToUv, dirToAng, paintDomeBackground, type DomeStyleId } from '@/lib/bluena/domeThemes';
import type { DomeBg } from './domeBg';
import { adjacentIds, planetSlot } from '@/lib/bluena/planetView';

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

// ---- the per-planet backdrops (the seated dome's planet strip) ----
/** the generated epic backdrops: the Moon view (the owner picked C). Other planets use the painted theme 1 tinted by the planet's colour until their own image is chosen. */
export const PLANET_IMAGES: Record<string, string> = { moon: '/lab/moon/epic/C_moon_horizon_dusk.webp' };
const IMG_SPAN = 150; // the 3:2 picture covers 150 deg of azimuth by the 98 deg of elevation (about 1.5:1)
export type PlanetBg = DomeBg & { setPlanet: (id: string) => void };
export function createDomePlanetBg(o: { decorate?: <M extends THREE.Material>(m: M) => M; eye: V3; gaze: V3; light: boolean; reduced: boolean; images?: Record<string, string> }): PlanetBg {
  const D = <M extends THREE.Material>(m: M): M => (o.decorate ? o.decorate(m) : m);
  const R = DOME.r, T = DOME_THEMES[1], images = o.images ?? PLANET_IMAGES;
  const group = new THREE.Group(); group.name = 'domePlanetBg';
  const eye = new THREE.Vector3(o.eye.x, o.eye.y, o.eye.z), gazeAz = Math.atan2(o.gaze.x, o.gaze.z);
  const W = o.light ? 1024 : 2048, H = W / 2;
  const sph = new THREE.SphereGeometry(R, o.light ? 32 : 64, o.light ? 12 : 24, 0, Math.PI * 2, 0, Math.PI / 2);
  const pos = sph.attributes.position, uvP = new Float32Array(pos.count * 2), uvI = new Float32Array(pos.count * 2), v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).sub(eye); const a = dirToAng(v, gazeAz), tp = angToUv(a.az, a.el), ti = angToUv(a.az, a.el, IMG_SPAN); uvP[i * 2] = tp.u; uvP[i * 2 + 1] = tp.v; uvI[i * 2] = ti.u; uvI[i * 2 + 1] = ti.v; }
  const uvAttr = new THREE.BufferAttribute(uvP.slice(), 2); sph.setAttribute('uv', uvAttr);
  const wallMat = D(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  const wall = new THREE.Mesh(sph, wallMat); wall.renderOrder = 5; group.add(wall);
  const ringG = new THREE.TorusGeometry(R * 0.999, T.base.r, 6, o.light ? 48 : 112); ringG.rotateX(Math.PI / 2); ringG.translate(0, 0.04, 0);
  const ringMat = D(new THREE.MeshBasicMaterial({ color: T.base.color, transparent: true, opacity: 0, depthWrite: false })); const ring = new THREE.Mesh(ringG, ringMat); ring.renderOrder = 7; group.add(ring);
  group.visible = false;
  type Entry = { tex: THREE.Texture; image: boolean };
  const cache = new Map<string, Entry>(), loading = new Set<string>();
  const mkTex = (cv: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; return t; };
  const painted = (id: string): Entry => {
    const k = `${id}:painted`, hit = cache.get(k); if (hit) return hit;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d')!;
    paintDomeBackground(g, 1, W, H); g.globalCompositeOperation = 'source-atop'; const c = planetSlot(id)?.color ?? '#8f8be0'; const n = parseInt(c.slice(1), 16);
    g.fillStyle = `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},0.30)`; g.fillRect(0, 0, W, H);
    const e = { tex: mkTex(cv), image: false }; cache.set(k, e); return e;
  };
  const load = (id: string) => {
    const url = images[id]; if (!url || loading.has(id) || cache.has(`${id}:image`)) return; loading.add(id);
    const im = new Image(); im.decoding = 'async';
    im.onload = () => {
      loading.delete(id);
      const cv = document.createElement('canvas'); cv.width = Math.min(im.naturalWidth, W); cv.height = Math.round((cv.width * im.naturalHeight) / im.naturalWidth); const g = cv.getContext('2d')!;
      g.drawImage(im, 0, 0, cv.width, cv.height);
      // a flat scrim behind the rows (darker toward the lower middle) so the thumbnails and labels stay legible
      const gr = g.createLinearGradient(0, 0, 0, cv.height); gr.addColorStop(0, 'rgba(3,2,14,0)'); gr.addColorStop(0.35, 'rgba(3,2,14,0.28)'); gr.addColorStop(1, 'rgba(3,2,14,0.62)'); g.fillStyle = gr; g.fillRect(0, 0, cv.width, cv.height);
      cache.set(`${id}:image`, { tex: mkTex(cv), image: true });
    };
    im.onerror = () => { loading.delete(id); };
    im.src = url;
  };
  const keyFor = (id: string) => (cache.has(`${id}:image`) ? `${id}:image` : `${id}:painted`);
  let want = 'moon', shown = '', k = 0, progress = 0, lastT = -1;
  const apply = (key: string) => {
    shown = key; const [id, kind] = key.split(':'), e = kind === 'image' ? cache.get(key)! : painted(id);
    wallMat.map = e.tex; wallMat.needsUpdate = true; uvAttr.array.set(e.image ? uvI : uvP); uvAttr.needsUpdate = true;
  };
  const release = () => { const keep = new Set(adjacentIds(want)); for (const [key, e] of cache) { if (!keep.has(key.split(':')[0]) && key !== shown) { e.tex.dispose(); cache.delete(key); } } };
  const setPlanet = (id: string) => { want = id; for (const a of adjacentIds(id)) load(a); if (o.reduced) { apply(keyFor(id)); k = 1; } release(); };
  load('moon'); apply(keyFor('moon')); k = 1;
  const setProgress = (p: number) => { progress = p; group.visible = p > 0.001; ringMat.opacity = p; wallMat.opacity = p * k; };
  const tick = (t: number) => {
    const dt = lastT < 0 ? 0 : Math.min(0.1, t - lastT); lastT = t;
    if (!group.visible) return;
    const wk = keyFor(want);
    if (wk !== shown) { // a short fade to dark, the swap, then the fade up (0.25 s + 0.25 s)
      if (o.reduced) { apply(wk); k = 1; } else { k -= dt / 0.25; if (k <= 0) { k = 0; apply(wk); } }
    } else if (k < 1) k = o.reduced ? 1 : Math.min(1, k + dt / 0.25);
    wallMat.opacity = progress * k;
    if (!o.reduced && !o.light) wall.rotation.y = Math.sin(t * 0.05) * T.drift * DEG * 0.12;
  };
  const tris = (sph.index ? sph.index.count / 3 : pos.count / 3) + ringG.index!.count / 3;
  return { group, setProgress, tick, setFolder: () => undefined, setPlanet, dispose: () => { sph.dispose(); ringG.dispose(); wallMat.dispose(); ringMat.dispose(); for (const e of cache.values()) e.tex.dispose(); cache.clear(); }, stats: { tris, draws: 2 } };
}
