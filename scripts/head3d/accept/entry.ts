// Acceptance harness (stage 3B): the PRODUCTION Moon body hero (createMoonBodyHero) with a given head, drawn front, orthographic, flat light.
// ?m=<member path under /lab/planet-mini/heads/ without .glb>&h=<px height>; window.shot() -> png data URL, window.info() -> sizes.
import * as THREE from 'three';
import { createMoonBodyHero } from '../../../apps/web/components/moon3d/heroRender';
import { FIG_BODY } from '../../../apps/web/lib/trip3d/moonWalk';
import { registerHeadFit } from '../../../apps/web/lib/user/head3dFit';
const q = new URLSearchParams(location.search);
(globalThis as { __robeDbg?: number }).__robeDbg = Number(q.get('dbg') || 0); // 1 = mask view (coat, trim, gem), 2 = mask view (tassels): the region masks as seen by the camera
if (q.get('s')) registerHeadFit(`/lab/planet-mini/heads/${q.get('m')}.glb`, { s: Number(q.get('s')), dy: Number(q.get('dy') || 0), dx: Number(q.get('dx') || 0), yaw: Number(q.get('yaw') || 0), roll: Number(q.get('roll') || 0), ...(q.get('chin') ? { chin: Number(q.get('chin')) } : {}), ...(q.get('gl') ? { glasses: JSON.parse(q.get('gl')!) } : {}) });
const H = Number(q.get('h') || 768), W = Math.round(H * 0.667);
const c = document.createElement('canvas'); c.width = W; c.height = H; document.body.appendChild(c);
const r = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setSize(W, H, false); r.setClearColor(0xffffff, 0);
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xffffff, 0xeeeeee, 2.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.0); sun.position.set(-0.3, 0.8, 1); scene.add(sun);
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 50);
const hero = createMoonBodyHero(q.get('m') || 'p2', cam, 1, undefined, undefined, q.get('body') === 'fig' ? FIG_BODY : undefined, q.get('mc') ? { color: q.get('mc') as never, style: (q.get('robe') || 'whitish') as never } : null);
scene.add(hero.root);
(window as any).ready = hero.ready.then(async (ok) => {
  const mode = (q.get('mode') as 'idle' | 'walk' | 'run') || 'idle';
  if (mode !== 'idle') hero.drive(mode, 0.6);
  for (let i = 0; i < Number(q.get('steps') || 10); i++) hero.tick(0.05);
  scene.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(hero.root);
  const hgt = bb.max.y - bb.min.y, cx = (bb.min.x + bb.max.x) / 2;
  // FIXED frame (the canonical figure height 0.7867 = 95 % of the picture, feet 2.5 % above the bottom), so a bigger head really draws bigger
  const frame = 0.7867 / 0.95, aspect = W / H;
  cam.left = cx - (frame * aspect) / 2; cam.right = cx + (frame * aspect) / 2; cam.bottom = bb.min.y - frame * 0.025; cam.top = cam.bottom + frame;
  cam.updateProjectionMatrix(); cam.position.set(cx, 0, 10); cam.lookAt(cx, 0, 0);
  // ?view=plaza: the plaza's third-person camera (perspective 38 deg, a little above, 3/4 turn 25 deg); ?view=lie: the sofa pose (the plaza rotates the whole player group so the face looks up: lying on the back) seen from the seated camera (above the face, tilted from the feet side)
  const view = q.get('view');
  if (view === 'plaza' || view === 'lie') {
    const pc = new THREE.PerspectiveCamera(view === 'lie' ? 42 : 38, W / H, 0.05, 50);
    if (view === 'lie') { hero.root.rotation.x = -Math.PI / 2; hero.root.position.y = 0; scene.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(hero.root), c2 = b2.getCenter(new THREE.Vector3()); pc.position.set(c2.x, c2.y + 1.15, c2.z + 0.32); pc.lookAt(c2.x, c2.y, c2.z + 0.04); }
    else { hero.root.rotation.y = 0.44; scene.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(hero.root), c2 = b2.getCenter(new THREE.Vector3()); pc.position.set(c2.x, c2.y + 0.42, c2.z + 1.55); pc.lookAt(c2.x, c2.y + 0.05, c2.z); }
    pc.updateProjectionMatrix(); (window as any).pcam = pc;
  }
  (window as any).box = { hgt, bb: [bb.min.toArray(), bb.max.toArray()], ok };
  return ok;
});
(window as any).shot = () => { r.render(scene, (window as any).pcam ?? cam); return c.toDataURL('image/png'); };
