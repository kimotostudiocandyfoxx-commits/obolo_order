// ANIMAL V3 bench. ?animal=wolf&body=raw&glb=/src/wolf.glb&rot=0 (unrigged body) or body=rig (the loader, ?animalv3=1 in the query); look=''|soft|normal|bold, color=source|<member colour>, robe=classic.., view=front|side|back (orthographic at ART scale of that animal:
// the picture lies on profile-default/<a>.webp pixel for pixel) or yaw=35&zoom=head|body|lens (perspective); pose=... via rig; w,h,dsf
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadAvatarModel } from '@/lib/avatar/load';
import { attachFaceV3, type V3Face } from '@/lib/animal3d/v3/faceV3';
import { FACE_TABLE } from '@/lib/animal3d/v3/animalFace';
import { loadTrikeRider } from '@/components/saturn/trike'; import { createRider, createMount } from '@/lib/rider/rider'; import { createPenguinMount } from '@/lib/rider/plutoPenguinMount'; import { createWhaleMount } from '@/lib/rider/neptuneWhaleMount';
import { statsOf } from '@/lib/profile/recolourAnimal';
type R = { setPixelRatio(v: number): void; setSize(w: number, h: number): void; domElement: HTMLCanvasElement; render(s: THREE.Scene, c: THREE.Camera): void; info: { render: { calls: number; triangles: number } } };
const g = window as unknown as Record<string, unknown> & { __renderer?: () => R };
// comparison with the original only: the painted colour of the trim's LATTICE (regionStats has the mean of lattice + cream borders; the v3 mask tints the lattice alone)
const LATTICE: Record<string, { L: number; C: number; h: number }> = { wolf: { L: 0.787, C: 0.018, h: 275 }, dog: { L: 0.779, C: 0.068, h: 95 }, cat: { L: 0.794, C: 0.051, h: 336 }, rabbit: { L: 0.787, C: 0.099, h: 24 }, hamster: { L: 0.91, C: 0.092, h: 92 }, koala: { L: 0.894, C: 0.029, h: 251 }, deer: { L: 0.806, C: 0.032, h: 129 }, sheep: { L: 0.815, C: 0.091, h: 57 } };
async function run(search: string): Promise<HTMLCanvasElement> {
const q = new URLSearchParams(search); const W = +(q.get('w') ?? 1024), H = +(q.get('h') ?? 1536), DSF = +(q.get('dsf') ?? 1); const animal = (q.get('animal') ?? 'wolf') as never; const view = q.get('view'); const look = (q.get('look') || null) as never; const colour = q.get('color') ?? 'source';
const r: R = g.__renderer ? g.__renderer() : new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(DSF); r.setSize(W, H);
const scene = new THREE.Scene(); scene.background = new THREE.Color(q.get('bg') ?? '#ffffff');
  if (q.get('form')) { // riding: the real rider code on a mount (form=trike | penguin | whale | venuscloud | ...)
    const form = q.get('form')!; let root: THREE.Object3D; let tick: (dt: number) => void; const col = (colour === 'source' ? 'ruri' : colour) as never, lk = (look ?? 'normal') as never;
    if (form === 'trike') { const t = loadTrikeRider(animal, col, lk); await t.ready; root = t.root; tick = (dt) => t.update(dt, 0.5); } else { const mount = form === 'penguin' ? await createPenguinMount() : form === 'whale' ? await createWhaleMount() : await createMount(form as never, undefined, { glasses: true }); const rd = await createRider(animal, col, lk, mount, {}); root = mount.root; tick = (dt) => rd.update(dt); }
    scene.add(root); for (let i = 0; i < 40; i++) tick(1 / 30); scene.updateMatrixWorld(true); const c = new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3()), sz = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()); const d = Math.max(sz.x, sz.y, sz.z) * 2.3, yw = (+(q.get('yaw') ?? 35) * Math.PI) / 180, pt = (+(q.get('pitch') ?? 8) * Math.PI) / 180;
    const pc = new THREE.PerspectiveCamera(32, W / H, 0.05, 100); pc.position.set(c.x + Math.sin(yw) * d * Math.cos(pt), c.y + Math.sin(pt) * d, c.z + Math.cos(yw) * d * Math.cos(pt)); pc.lookAt(c); r.render(scene, pc); g.__info = { calls: r.info.render.calls, tris: r.info.render.triangles }; return r.domElement; }
  let face: V3Face | null = null; let root: THREE.Object3D; let gz = 0.2;
  if (q.get('body') === 'raw') {
    const gl = await new GLTFLoader().loadAsync(q.get('glb')!); const o = gl.scene; o.rotation.y = (+(q.get('rot') ?? 0) * Math.PI) / 180; const holder = new THREE.Group(); holder.add(o); scene.add(holder); let mesh: THREE.Mesh | null = null; o.traverse((m) => { const k = m as THREE.Mesh; if (k.isMesh) { mesh ??= k; const t = (k.material as THREE.MeshStandardMaterial).map!; t.colorSpace = THREE.SRGBColorSpace; k.material = new THREE.MeshBasicMaterial({ map: t }); } });
    const bb = new THREE.Box3().setFromObject(holder); const s = 1 / (bb.max.y - bb.min.y); o.scale.setScalar(s); holder.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(holder); o.position.set(-(b2.min.x + b2.max.x) / 2, -b2.min.y, -(b2.min.z + b2.max.z) / 2); holder.updateMatrixWorld(true); root = holder;
    if (q.get('v3') !== '0') { face = await attachFaceV3({ root: holder, mesh, attach: (x: THREE.Object3D) => holder.add(x) } as never, animal); await face.setLook(look, colour === 'source' ? null : (colour as never)); }
  } else {
    const a = await loadAvatarModel(animal, { style: { colour: (colour === 'source' ? 'sakura' : colour) as never, look, robe: q.get('robe') } }); root = a.root; scene.add(root); face = (a as unknown as { v3?: V3Face }).v3 ?? null;
    if (colour === 'source') { const own = statsOf(animal); if (LATTICE[animal as string]) own[2] = LATTICE[animal as string]; a.material.setTints(own); await face?.setLook(look, null); } // the painting's own colours, for the comparison with the original
    if (q.get('move')) { a.setMoveSpeed(+q.get('move')!); for (let i = 0; i < +(q.get('steps') ?? 40); i++) a.update(1 / 30); } else a.update(0.016);
    if (q.get('arm')) { const k = +q.get('arm')!; for (const s of ['L', 'R']) { const b = root.getObjectByName('upperArm' + s); if (b) b.rotation[(q.get('axis') ?? 'z') as 'z'] += (q.get('axis') === 'x' ? -1 : s === 'L' ? 1 : -1) * k; } }
  }
  const info = face?.info ?? {}; gz = info.glassesZ ?? gz; scene.updateMatrixWorld(true); const S = FACE_TABLE[animal as keyof typeof FACE_TABLE].art, ppu = S.pxPerUnit; let cam: THREE.Camera;
  if (view) { const k = +(q.get('k') ?? 1); const cy = (S.feetY - (+(q.get('py') ?? H / 2))) / ppu, fx = (info.cx ?? 0) + (+(q.get('px') ?? W / 2) - S.cx) / ppu; const yaw = view === 'side' ? Math.PI / 2 : view === 'back' ? Math.PI : view === 'turn' ? (+(q.get('yaw') ?? 0) * Math.PI) / 180 : 0; const o = new THREE.OrthographicCamera(-W / 2 / ppu / k, W / 2 / ppu / k, H / 2 / ppu / k, -H / 2 / ppu / k, 0.01, 50); const c = new THREE.Vector3(view === 'front' ? fx : 0, cy, view === 'side' ? +(q.get('cz') ?? 0) : 0); o.position.set(c.x + Math.sin(yaw) * 10, c.y, c.z + Math.cos(yaw) * 10); o.lookAt(c); cam = o; }
  else { const yaw = (+(q.get('yaw') ?? 0) * Math.PI) / 180, pit = (+(q.get('pitch') ?? 4) * Math.PI) / 180; const z = q.get('zoom') ?? 'body'; const ey = info.eyeY ?? 0.77; const t = z === 'lens' ? new THREE.Vector3(0, ey - 0.02, 0.1) : z === 'head' ? new THREE.Vector3(0, ey, 0) : new THREE.Vector3(0, 0.5, 0); const d = +(q.get('dist') ?? (z === 'lens' ? 1.5 : z === 'head' ? 2.2 : 3.4)); const pc = new THREE.PerspectiveCamera(z === 'body' ? 22 : 17, W / H, 0.05, 50); pc.position.set(t.x + Math.sin(yaw) * Math.cos(pit) * d, t.y + Math.sin(pit) * d, t.z + Math.cos(yaw) * Math.cos(pit) * d); pc.lookAt(t); cam = pc; }
  r.render(scene, cam); g.__info = { ...info, calls: r.info.render.calls, tris: r.info.render.triangles }; return r.domElement;
}
// the CPU renderer (qa/cpu-bench.mjs) calls __run itself; in the browser the page's query is the job
g.__run = run; if (!g.__renderer) { g.__ready = false; document.body.style.margin = '0'; void run(location.search).then((c) => { document.body.appendChild(c); g.__ready = true; }).catch((e) => { console.error('ERR', (e as Error)?.stack ?? e); g.__ready = 'err'; }); }
