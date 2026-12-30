// Close-ups of the Bati glasses with a rider on top, for all 8 animals (components/meadow/animalPlaza.ts buildAnimalRider, the plaza's own builder). ?form=jupiter|mercury ?look=normal|soft|bold ?order=old|new ?w= ?h=
// Renders a 4x2 grid (one cell per animal) from the front, framed on the Bati's face; window.__done = true when finished.
import * as THREE from 'three';
import { buildAnimalRider } from '@/components/meadow/animalPlaza';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { MEMBER_COLOR_IDS } from '@/lib/planet/memberColor';
const q = new URLSearchParams(location.search); const W = +(q.get('w') ?? 390), H = +(q.get('h') ?? 844), DSF = +(q.get('dsf') ?? 3);
const form = (q.get('form') ?? 'jupiter') as 'jupiter' | 'mercury', look = q.get('look') ?? 'normal', yaw = (+(q.get('yaw') ?? 0) * Math.PI) / 180, dist = +(q.get('dist') ?? 1.5), animals = (q.get('animals') ?? '').split(',').filter(Boolean);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setPixelRatio(DSF); renderer.setSize(W, H); renderer.setScissorTest(true);
document.body.style.margin = '0'; document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#dfe9f5'); scene.add(new THREE.HemisphereLight(0xffffff, 0xbfe0a0, 2.2)); const dl = new THREE.DirectionalLight(0xffffff, 2); dl.position.set(1, 3, 4); scene.add(dl);
const cols = 2, rows = 4, cw = W / cols, ch = H / rows;
(async () => {
  for (let i = 0; i < 8; i++) {
    if (animals.length && !animals.includes(PROFILE_ANIMAL_IDS[i])) continue;
    const spec = { v: 1 as const, kind: 'animal' as const, animal: PROFILE_ANIMAL_IDS[i], colour: MEMBER_COLOR_IDS[(i * 5 + 2) % 8], look: look as 'normal', robe: undefined };
    console.warn('building', i); const r = await buildAnimalRider(spec, form, 1);
    scene.add(r.root); for (let k = 0; k < 6; k++) r.tick(0.05); r.root.updateMatrixWorld(true);
    // a fixed aim from the mount's body box (identical with and without glasses, so the two renders can be compared pixel for pixel): the middle of the face, 0.28 of the body height
    const mb = r.rider.mount.box, mr = r.rider.mount.root; const aim = mr.localToWorld(new THREE.Vector3((mb.min.x + mb.max.x) / 2, mb.min.y + 0.28 * (mb.max.y - mb.min.y), mb.max.z));
    const fwd = new THREE.Vector3(0, 0, 1).transformDirection(mr.matrixWorld); fwd.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const cam = new THREE.PerspectiveCamera(30, cw / ch, 0.02, 40); cam.position.copy(aim).addScaledVector(fwd, dist).add(new THREE.Vector3(0, 0.1, 0)); cam.lookAt(aim);
    const x = (i % cols) * cw, y = H - (Math.floor(i / cols) + 1) * ch;
    renderer.setViewport(x, y, cw, ch); renderer.setScissor(x, y, cw, ch); renderer.render(scene, cam);
    scene.remove(r.root); r.dispose();
  }
  (window as unknown as { __done: boolean }).__done = true;
})().catch((e) => { console.error('harness failed', String(e?.stack ?? e)); });
