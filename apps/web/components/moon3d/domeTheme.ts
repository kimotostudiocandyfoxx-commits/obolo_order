import * as THREE from 'three';
import { DEG, DOME, type V3 } from '@/lib/moon3d/params';
import { DOME_THEMES, angToUv, dirToAng, paintDomeBackground, type DomeStyleId } from '@/lib/bluena/domeThemes';
import type { DomeBg } from './domeBg';
import { adjacentIds, backdropUrl, coverUv, PLANET_IMAGES } from '@/lib/bluena/planetView';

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

// ---- the per-planet backdrops (the seated dome's planet strip): ONE flat full-screen picture, no code-drawn lines ----
export type PlanetBg = DomeBg & { setPlanet: (id: string) => void; setView: (w: number, h: number) => void };
export function createDomePlanetBg(o: { decorate?: <M extends THREE.Material>(m: M) => M; eye: V3; gaze: V3; light: boolean; reduced: boolean; images?: Record<string, { land: string; port?: string[] }>; variant?: number }): PlanetBg {
  const images = o.images ?? PLANET_IMAGES, variant = o.variant ?? 1;
  const group = new THREE.Group(); group.name = 'domePlanetBg';
  // a full-screen quad drawn first (no depth), so the rows and labels come over it; cover-fit by a uv transform, a tiny drift as the parallax (<= 12 px)
  const U = { map: { value: null as THREE.Texture | null }, uOpacity: { value: 0 }, uScale: { value: new THREE.Vector2(1, 1) }, uOff: { value: new THREE.Vector2(0, 0) }, uShift: { value: new THREE.Vector2(0, 0) } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; uniform vec2 uShift; void main(){ vUv = uv; gl_Position = vec4(position.xy * 1.03 + uShift, 0.0, 1.0); }',
    fragmentShader: 'varying vec2 vUv; uniform sampler2D map; uniform float uOpacity; uniform vec2 uScale; uniform vec2 uOff; void main(){ vec4 c = texture2D(map, vUv * uScale + uOff); gl_FragColor = vec4(c.rgb, c.a * uOpacity); #include <colorspace_fragment>\n }',
  });
  const quadG = new THREE.PlaneGeometry(2, 2); const quad = new THREE.Mesh(quadG, mat); quad.frustumCulled = false; quad.renderOrder = 5; group.add(quad);
  group.visible = false;
  let W = 390, H = 844;
  type Entry = { tex: THREE.Texture; aspect: number };
  const cache = new Map<string, Entry>(), loading = new Set<string>();
  const mkTex = (cv: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; return t; };
  /** a plain deep-space dark gradient with a few hand-dabbed stars (a planet without its own picture yet): no drawn lines */
  const plain = (): Entry => {
    const k = 'plain', hit = cache.get(k); if (hit) return hit;
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 1024; const g = cv.getContext('2d')!;
    const gr = g.createLinearGradient(0, 0, 0, 1024); gr.addColorStop(0, '#15133a'); gr.addColorStop(0.5, '#0c0b26'); gr.addColorStop(1, '#06061a'); g.fillStyle = gr; g.fillRect(0, 0, 512, 1024);
    let sd = 1234567; const r = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
    for (let i = 0; i < 70; i++) { const x = r() * 512, y = r() * 1024, rad = 0.8 + r() * 1.7; g.fillStyle = r() < 0.5 ? 'rgba(240,230,200,0.85)' : 'rgba(205,214,240,0.8)'; g.beginPath(); for (let j = 0; j < 6; j++) { const a = (j / 6) * 6.2832 + r() * 0.8, d = rad * (0.6 + r() * 0.8); j ? g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d) : g.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } g.closePath(); g.fill(); }
    const e = { tex: mkTex(cv), aspect: 0.5 }; cache.set(k, e); return e;
  };
  const urlFor = (id: string) => backdropUrl(id, W / H, variant, images);
  const keyOf = (id: string) => { const u = urlFor(id); return u && cache.has(u) ? u : 'plain'; };
  const load = (id: string) => {
    const url = urlFor(id); if (!url || loading.has(url) || cache.has(url)) return; loading.add(url);
    const im = new Image(); im.decoding = 'async';
    im.onload = () => {
      loading.delete(url);
      const cv = document.createElement('canvas'); cv.width = Math.min(im.naturalWidth, o.light ? 1024 : 2048); cv.height = Math.round((cv.width * im.naturalHeight) / im.naturalWidth); const g = cv.getContext('2d')!;
      g.drawImage(im, 0, 0, cv.width, cv.height);
      // a flat dark scrim (calmer toward the middle and lower part) so rows, thumbnails and labels stay legible
      const gr = g.createLinearGradient(0, 0, 0, cv.height); gr.addColorStop(0, 'rgba(3,2,14,0)'); gr.addColorStop(0.3, 'rgba(3,2,14,0.25)'); gr.addColorStop(1, 'rgba(3,2,14,0.6)'); g.fillStyle = gr; g.fillRect(0, 0, cv.width, cv.height);
      cache.set(url, { tex: mkTex(cv), aspect: cv.width / cv.height });
    };
    im.onerror = () => { loading.delete(url); };
    im.src = url;
  };
  let want = 'moon', shown = '', k = 0, progress = 0, lastT = -1;
  const fit = () => { const e = cache.get(shown) ?? plain(); const c = coverUv(e.aspect, W / H); U.uScale.value.set(c.sx, c.sy); U.uOff.value.set(c.ox, c.oy); };
  const apply = (key: string) => { shown = key; const e = key === 'plain' ? plain() : cache.get(key)!; U.map.value = e.tex; fit(); };
  const release = () => { const keep = new Set(adjacentIds(want).map(urlFor)); for (const [key, e] of cache) { if (key !== 'plain' && !keep.has(key) && key !== shown) { e.tex.dispose(); cache.delete(key); } } };
  const setPlanet = (id: string) => { want = id; for (const a of adjacentIds(id)) load(a); if (o.reduced) { apply(keyOf(id)); k = 1; } release(); };
  const setView = (w: number, h: number) => { W = Math.max(1, w); H = Math.max(1, h); for (const a of adjacentIds(want)) load(a); if (shown) fit(); };
  load('moon'); apply('plain'); k = 1;
  const setProgress = (p: number) => { progress = p; group.visible = p > 0.001; U.uOpacity.value = p * k; };
  const tick = (t: number) => {
    const dt = lastT < 0 ? 0 : Math.min(0.1, t - lastT); lastT = t;
    if (!group.visible) return;
    const wk = keyOf(want);
    if (wk !== shown) { if (o.reduced) { apply(wk); k = 1; } else { k -= dt / 0.25; if (k <= 0) { k = 0; apply(wk); } } } // a short fade to dark, the swap, then the fade up
    else if (k < 1) k = o.reduced ? 1 : Math.min(1, k + dt / 0.25);
    U.uOpacity.value = progress * k;
    if (!o.reduced && !o.light) U.uShift.value.set((Math.sin(t * 0.05) * 6 * 2) / W, (Math.cos(t * 0.04) * 4 * 2) / H); // <= 6 px of parallax
  };
  return { group, setProgress, tick, setFolder: () => undefined, setPlanet, setView, dispose: () => { quadG.dispose(); mat.dispose(); for (const e of cache.values()) e.tex.dispose(); cache.clear(); }, stats: { tris: 2, draws: 1 } };
}
