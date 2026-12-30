// Close-ups of the Bati glasses with a rider on top, for all 8 animals (components/meadow/animalPlaza.ts buildAnimalRider, the plaza's own builder). ?form=jupiter|mercury ?look=normal|soft|bold ?order=old|new ?w= ?h=
// Renders a 4x2 grid (one cell per animal) from the front, framed on the Bati's face; window.__done = true when finished.
import * as THREE from 'three';
import { buildAnimalRider } from '@/components/meadow/animalPlaza';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { MEMBER_COLOR_IDS } from '@/lib/planet/memberColor';
const q = new URLSearchParams(location.search); const W = +(q.get('w') ?? 390), H = +(q.get('h') ?? 844), DSF = +(q.get('dsf') ?? 3);
const form = (q.get('form') ?? 'jupiter') as 'jupiter' | 'mercury', look = q.get('look') ?? 'normal';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setPixelRatio(DSF); renderer.setSize(W, H); renderer.setScissorTest(true);
document.body.style.margin = '0'; document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#dfe9f5'); scene.add(new THREE.HemisphereLight(0xffffff, 0xbfe0a0, 2.2)); const dl = new THREE.DirectionalLight(0xffffff, 2); dl.position.set(1, 3, 4); scene.add(dl);
const cols = 2, rows = 4, cw = W / cols, ch = H / rows;
(async () => {
  for (let i = 0; i < 8; i++) {
    const spec = { v: 1 as const, kind: 'animal' as const, animal: PROFILE_ANIMAL_IDS[i], colour: MEMBER_COLOR_IDS[(i * 5 + 2) % 8], look: look as 'normal', robe: undefined };
    console.warn('building', i); const r = await buildAnimalRider(spec, form, 1);
    scene.add(r.root); for (let k = 0; k < 6; k++) r.tick(0.05); r.root.updateMatrixWorld(true);
    let g: THREE.Object3D | null = null; r.root.traverse((o) => { if (o.name === 'batiGlasses') g = o; });
    const gp = g ? (g as THREE.Object3D).getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 0.3, 0.3);
    const bb = new THREE.Box3().setFromObject(r.root); const c = bb.getCenter(new THREE.Vector3());
    // front = the direction the glasses face (the mount faces +z in its root frame, the carrier may be turned): take the glasses' own +z in world space
    const fwd = g ? new THREE.Vector3(0, 0, 1).transformDirection((g as THREE.Object3D).matrixWorld) : new THREE.Vector3(0, 0, 1);
    const cam = new THREE.PerspectiveCamera(30, cw / ch, 0.02, 40); const look0 = new THREE.Vector3(gp.x, gp.y - 0.12, gp.z);
    cam.position.copy(look0).addScaledVector(fwd, 1.5).add(new THREE.Vector3(0, 0.18, 0)); cam.lookAt(look0);
    const x = (i % cols) * cw, y = H - (Math.floor(i / cols) + 1) * ch;
    renderer.setViewport(x, y, cw, ch); renderer.setScissor(x, y, cw, ch); renderer.render(scene, cam);
    scene.remove(r.root); r.dispose();
  }
  (window as unknown as { __done: boolean }).__done = true;
})().catch((e) => { console.error('harness failed', String(e?.stack ?? e)); });
