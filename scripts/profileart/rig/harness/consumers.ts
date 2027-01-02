import * as THREE from 'three';
import { loadTrikeRider } from '@/components/saturn/trike';
import { createRider, createMount } from '@/lib/rider/rider';
import { createVenusCloudMount } from '@/lib/rider/venusCloudMount';
import { createPenguinMount } from '@/lib/rider/plutoPenguinMount';
import { createWhaleMount } from '@/lib/rider/neptuneWhaleMount';
import { createUranusMount } from '@/lib/rider/uranusBatiMount';
import { createCartMount } from '@/lib/rider/marsCartMount';
import { attachGlasses } from '@/lib/rider/glasses';
const q = new URLSearchParams(location.search); const W = +(q.get('w') ?? 390), H = +(q.get('h') ?? 844), DSF = +(q.get('dsf') ?? 2);
const form = q.get('form') ?? 'trike', animal = (q.get('animal') ?? 'dog') as never, look = (q.get('look') ?? 'normal') as never, colour = (q.get('color') ?? 'sakura') as never;
document.body.style.margin = '0'; const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(DSF); r.setSize(W, H); document.body.appendChild(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(q.get('bg') ?? '#8fa4d8'); scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7fa0, 1.6)); const dl = new THREE.DirectionalLight(0xffffff, 1.4); dl.position.set(2, 4, 3); scene.add(dl);
const cam = new THREE.PerspectiveCamera(32, W / H, 0.05, 100);
(window as any).__ready = false;
(async () => {
  let root: THREE.Object3D; let tick: (dt: number) => void = () => undefined;
  if (form === 'trike') { const t = loadTrikeRider(animal, colour, look); await t.ready; root = t.root; tick = (dt) => t.update(dt, 0.5); }
  else { const mount = form === 'popcart' ? await createCartMount() : form === 'uranustop' ? await createUranusMount('top') : form === 'venuscloud' ? await createVenusCloudMount() : form === 'penguin' ? await createPenguinMount() : form === 'whale' ? await createWhaleMount() : await createMount(form as never, undefined, { glasses: true });
    if (form === 'venuscloud') attachGlasses(mount.root, 'venuscloud');
    const rd = await createRider(animal, colour, look, mount, {}); root = mount.root; const g = new THREE.Group(); g.add(mount.root); tick = (dt) => rd.update(dt); root = g; }
  scene.add(root); for (let i = 0; i < 40; i++) tick(1 / 30);
  root.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(root); const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3()); const d = Math.max(sz.x, sz.y * 0.6, sz.z) * 3.0 + 0.5;
  const yaw = +(q.get('yaw') ?? 35) * Math.PI / 180; const pit = +(q.get('pitch') ?? 8) * Math.PI / 180; cam.position.set(c.x + Math.sin(yaw) * d * Math.cos(pit), c.y + Math.sin(pit) * d + (q.get('pitch') ? 0 : sz.y * 0.25 - Math.sin(8 * Math.PI / 180) * d), c.z + Math.cos(yaw) * d * Math.cos(pit)); cam.lookAt(c); r.render(scene, cam); (window as any).__ready = true;
})().catch((e) => { console.error('ERR', e?.message ?? e); (window as any).__ready = 'err'; });
