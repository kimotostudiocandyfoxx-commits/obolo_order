// Offline QA harness for the animal 3D models (esbuild bundle -> page.html; driven by playwright). Not shipped. Query: glb, maskA, maskB, stats, animal, colour
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createAnimalMaterial } from '../../apps/web/lib/animal3d/animalMaterial';
import { tintsOf } from '../../apps/web/lib/profile/recolourAnimal';
import { robeHem } from '../../apps/web/lib/profile/robePattern';
import { recolourTintsFor, resolveTint } from '../../apps/web/lib/profile/looksOverlay';

const q = new URLSearchParams(location.search);
const W = +(q.get('w') ?? 390), H = +(q.get('h') ?? 844);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setPixelRatio(+(q.get('dsf') ?? 1)); renderer.setSize(W, H); document.body.style.margin = '0'; document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(q.get('bg') ?? '#f3ecd9');
const cam = new THREE.PerspectiveCamera(+(q.get('fov') ?? 22), W / H, 0.05, 50);
const loadTex = (u: string) => new Promise<THREE.Texture>((res, rej) => new THREE.TextureLoader().load(u, res, undefined, rej)); const loadOpt = (u: string) => loadTex(u).catch(() => null) as Promise<THREE.Texture | null>;
const base = q.get('base')!; const animal = q.get('animal')!;
const stats = await (await fetch(`${base}/${animal}.stats.json`)).json();
const gltf = await new GLTFLoader().loadAsync(`${base}/${animal}.glb`);
const NAMES = ['fixed', 'robe', 'trim', 'boot', 'ear', 'forehead', 'cheek', 'blush', 'tail'];
let mesh: THREE.Mesh | null = null; gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && !mesh) mesh = o as THREE.Mesh; });
const orig = (mesh as unknown as THREE.Mesh).material as THREE.MeshStandardMaterial;
const mat = createAnimalMaterial({ map: orig.map!, maskA: await loadTex(`${base}/${animal}.maskA.png`), maskB: await loadTex(`${base}/${animal}.maskB.png`), maskC: await loadTex(`${base}/${animal}.maskC.png`), stats: NAMES.map((n) => (n === 'fixed' ? null : stats.stats[n] ?? null)), shade: +(q.get('shade') ?? 0), outline: q.get('olo') ? { lo: +q.get('olo')!, hi: +q.get('ohi')! } : stats.outline });
const looksMeta = await (await fetch(`${base}/${animal}.looks.json`)).json().catch(() => null);
const looksTex: Record<string, { ovA: THREE.Texture | null; ovB: THREE.Texture | null }> = {};
if (looksMeta) for (const l of ['soft', 'normal', 'bold']) looksTex[l] = { ovA: await loadOpt(`${base}/${animal}.look-${l}.A.png`), ovB: looksMeta.looks[l].tint ? await loadOpt(`${base}/${animal}.look-${l}.B.png`) : null };
// REJECTED candidates, kept only so the contact sheet can show them next to the chosen patterns (not in the app)
const rejected = (t: any[], id: string) => { const o = t.slice(), r = t[1], tr = t[2], b = t[3]; const cl = (x: number, a: number, c: number) => Math.min(c, Math.max(a, x));
  if (id === 'deep') { o[1] = { L: cl(r.L - 0.26, 0.42, 0.62), C: Math.min(0.17, r.C * 1.25), h: r.h }; o[2] = { L: 0.965, C: 0.022, h: 85 }; o[3] = { L: cl(r.L - 0.2, 0.46, 0.68), C: Math.min(0.17, r.C * 1.2), h: r.h }; }
  if (id === 'midnight') { o[1] = { L: 0.30, C: 0.05, h: r.h }; o[2] = { L: 0.86, C: Math.min(0.15, tr.C * 1.4), h: tr.h }; o[3] = { L: 0.8, C: Math.min(0.15, b.C * 1.2), h: b.h }; }
  return o; };
const applyColourLook = (colour: string, look: string | null, robe = 'classic') => {
  const isRej = robe === 'deep' || robe === 'midnight'; const tints = isRej ? rejected(tintsOf(animal as any, colour as any), robe) : tintsOf(animal as any, colour as any, robe as any); (mat as any).setRobeHem(robeHem(tintsOf(animal as any, colour as any), robe as any));
  if (!look || !looksTex[look]) { mat.setTints(tints); mat.setLook(null); return; }
  const rt = recolourTintsFor(animal as any, look as any, tints).slice(); if (looksMeta?.blushFur && rt[7] && tints[7] && (rt[7]!.L !== tints[7]!.L || rt[7]!.C !== tints[7]!.C || rt[7]!.h !== tints[7]!.h)) rt[7] = looksMeta.blushFur;
  mat.setTints(rt);
  const byName: Record<string, any> = {}; NAMES.forEach((n, i) => { if (tints[i]) byName[n] = tints[i]; });
  const tn = looksMeta.looks[look].tint; mat.setLook({ ovA: looksTex[look].ovA, ovB: looksTex[look].ovB, tint: tn ? resolveTint(tn, byName) : null });
};
const plain = new THREE.MeshBasicMaterial({ map: orig.map! }); orig.map!.colorSpace = THREE.NoColorSpace;
(mesh as unknown as THREE.Mesh).material = mat; scene.add(gltf.scene);
const bb = new THREE.Box3().setFromObject(gltf.scene); const bbW = bb.max.x - bb.min.x, bbCx = (bb.max.x + bb.min.x) / 2;
const fitDist = (fov: number, aspect: number) => { const t = Math.tan((fov * Math.PI) / 360); return Math.max(0.5 * 1.1 / t, (bbW / 2) * 1.12 / (t * aspect)); };
// UV-space dump: the same material on a full-screen quad whose uv = the pixel (1024x1024 canvas, orthographic): the output is the recoloured albedo atlas texel by texel
const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); const ocam = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, 2); ocam.position.z = 1;
(window as any).__a3d = {
  uvdump(colour: string) { mat.setTints(tintsOf(animal as any, colour as any)); const sc = new THREE.Scene(); sc.add(quad); const g = quad.geometry as THREE.PlaneGeometry; const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); uv.needsUpdate = true; renderer.setSize(1024, 1024); renderer.setPixelRatio(1); renderer.render(sc, ocam); for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); return renderer.domElement.toDataURL('image/png'); },
  ready: true,
  /** colour: member colour id or 'src' (plain albedo, no recolour); yawDeg: turn of the model (0 = front) */
  show(colour: string, yawDeg: number, opts: { dist?: number; y?: number; fov?: number; look?: string | null; x?: number; robe?: string } = {}) {
    if (colour === 'src') (mesh as unknown as THREE.Mesh).material = plain; else { (mesh as unknown as THREE.Mesh).material = mat; applyColourLook(colour, opts.look ?? null, opts.robe); }
    gltf.scene.rotation.y = (yawDeg * Math.PI) / 180;
    cam.fov = opts.fov ?? +(q.get('fov') ?? 22); cam.aspect = W / H; cam.updateProjectionMatrix();
    const d = opts.dist ?? fitDist(cam.fov, W / H); cam.position.set(opts.x ?? 0, opts.y ?? 0.52, d); cam.lookAt(opts.x ?? 0, opts.y ?? 0.52, 0);
    renderer.render(scene, cam);
    return renderer.info.render;
  },
  info: () => ({ draws: renderer.info.render.calls, tris: renderer.info.render.triangles, tex: renderer.info.memory.textures }),
};
