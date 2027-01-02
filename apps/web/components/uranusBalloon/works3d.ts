import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { CraftWork } from '@/lib/uranusBalloon/works';

/** Members' 3D works as scene objects: fitted into a 1-unit box standing on y = 0, front to +z, painted look (unlit). One model file is loaded once and shared by every work that uses it. */
const FAR_COPY = new Set(['/uranus-balloon/bear.glb', '/uranus-balloon/diorama.glb']);
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); const cache = new Map<string, Promise<THREE.Group | null>>();
/** the sample bear / diorama were modelled from ONE picture: their unseen back came out greyer, so it is lifted to the front's warmth */
const liftBack = (m: THREE.MeshBasicMaterial): void => { m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vBack;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBack = smoothstep(0.12, -0.22, position.x);'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBack;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = min(vec3(1.0), mix(diffuseColor.rgb, pow(diffuseColor.rgb, vec3(0.9)) * vec3(1.2, 1.15, 1.1), vBack * 0.8));'); }; m.customProgramCacheKey = () => 'ub-lift'; };
/** `far` = the small copy when there is one (the works that float round My Balloon) */
export async function loadWork(w: Pick<CraftWork, 'glb' | 'yaw'>, far = false): Promise<THREE.Group | null> {
  if (far && FAR_COPY.has(w.glb)) { const [full, lo] = await Promise.all([loadWork(w), loader.loadAsync(w.glb.replace('.glb', '-lo.glb')).catch(() => null)]); if (full && lo) { let g: THREE.BufferGeometry | null = null; lo.scene.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) g = m.geometry; }); if (g) full.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) m.geometry = g!; }); } return full; }
  let p = cache.get(w.glb); if (!p) { p = loader.loadAsync(w.glb).then((g) => { const o = g.scene; o.traverse((x) => { const m = x as THREE.Mesh; if (!m.isMesh) return; const old = m.material as THREE.MeshStandardMaterial; const mt = new THREE.MeshBasicMaterial({ map: old.map, color: old.map ? 0xffffff : old.color, vertexColors: old.vertexColors, side: old.side }); if (w.glb.startsWith('/uranus-balloon/')) liftBack(mt); m.material = mt; }); o.rotation.y = w.yaw ?? 0; o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), k = 1 / Math.max(s.x, s.y, s.z); const r = new THREE.Group(); o.position.set(-c.x, -b.min.y, -c.z); const f = new THREE.Group(); f.scale.setScalar(k); f.add(o); r.add(f); r.userData.h = s.y * k; return r; }).catch(() => { cache.delete(w.glb); return null; }); cache.set(w.glb, p); } return p.then((g) => { if (!g) return null; const c = g.clone(true); c.userData.h = g.userData.h; return c; });
}
/** small still pictures of works (for the row of buttons), drawn once with a throw-away renderer */
const thumbs = new Map<string, string>();
export async function thumbsOf(list: readonly CraftWork[], px = 160): Promise<Record<string, string>> {
  const need = [...new Map(list.filter((w) => !thumbs.has(w.glb)).map((w) => [w.glb, w])).values()];
  if (need.length) { const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(px, px); const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.1, 20); for (const w of need) { const o = await loadWork(w); if (!o) continue; o.rotation.y = -0.45; s.add(o); const h = o.userData.h as number; cam.position.set(0, h * 0.5 + 0.55, 2.7); cam.lookAt(0, h * 0.5, 0); r.render(s, cam); thumbs.set(w.glb, r.domElement.toDataURL('image/png')); s.remove(o); } r.dispose(); r.forceContextLoss(); }
  return Object.fromEntries(list.map((w) => [w.id, thumbs.get(w.glb) ?? '']));
}
/** the work being looked at: floats in front of the camera on a turning stand, swings in once, turns by itself until a finger turns it */
export type Showcase = { root: THREE.Group; show(w: CraftWork | null): Promise<boolean>; drag(dx: number, dy: number): void; zoom(k: number): void; update(dt: number, reduced: boolean): void; on(): boolean; state(): { id: string | null; yaw: number; touched: boolean } };
/** a round cream cloth with a stitched lilac hem behind the work, so it reads in front of any scenery */
function backdrop(): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!; g.fillStyle = '#d9cdf0'; g.fillRect(0, 0, 512, 512); g.beginPath(); g.arc(256, 256, 226, 0, 7); g.fillStyle = '#fdf8ee'; g.fill(); g.setLineDash([20, 15]); g.lineCap = 'round'; g.lineWidth = 6; g.strokeStyle = '#fffaf0'; g.beginPath(); g.arc(256, 256, 238, 0, 7); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ map: t })); m.position.z = -0.6; return m;
}
export function createShowcase(): Showcase {
  const root = new THREE.Group(); root.name = 'showcase'; root.visible = false; const pivot = new THREE.Group(); root.add(pivot); const back = backdrop(); root.add(back); let id: string | null = null, yaw = 0, pitch = 0.1, vy = 0, touched = false, k = 0, z = 1;
  return {
    root, on: () => !!id, state: () => ({ id, yaw, touched }),
    async show(w) { if (!w) { id = null; root.visible = false; pivot.clear(); return true; } id = w.id; const o = await loadWork(w); if (id !== w.id) return false; pivot.clear(); if (!o) { id = null; return false; } o.position.y = -(o.userData.h as number) / 2; pivot.add(o); pivot.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) { m.frustumCulled = false; } }); yaw = -1.3; pitch = 0.12; vy = 0; z = 1; touched = false; k = 0; root.visible = true; return true; },
    drag(dx, dy) { touched = true; vy = dx * 0.012 * 60; yaw += dx * 0.012; pitch = Math.max(-0.5, Math.min(0.9, pitch + dy * 0.008)); }, zoom(f) { z = Math.max(0.7, Math.min(1.9, z * f)); },
    update(dt, reduced) { if (!id) return; k = Math.min(1, k + dt / 0.5); const e = 1 - (1 - k) ** 3; if (!touched) yaw += reduced ? (0.35 - yaw) * Math.min(1, dt * 5) : dt * (k < 1 ? 3 : 1.1); else { yaw += vy * dt; vy *= Math.exp(-dt * 4); } pivot.rotation.set(pitch, yaw, 0, 'XYZ'); pivot.scale.setScalar((0.6 + 0.4 * e) * z * 1.25); back.scale.setScalar((0.5 + 0.5 * e) * 1.06); },
  };
}
