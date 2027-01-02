// QA harness (not shipped): the popcorn cart Bati with a rider on a plain curved ground.  cart.html?animal=rabbit&color=sakura&view=front|side|ride|low   window.__cart.step(sec) drives time
import * as THREE from 'three';
import { createRider } from '@/lib/rider/rider';
import { createCartMount } from '@/lib/rider/marsCartMount';
import { attachGlasses } from '@/lib/rider/glasses';
import { bend, BEND } from '@/components/meadow/look';
import { clipReport } from '@/lib/rider/clipCheck';
import { kFor } from '@/lib/planet/sphereGround';
const q = new URLSearchParams(location.search); const view = q.get('view') ?? 'ride'; const H = 2.2;
const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setPixelRatio(devicePixelRatio); R.setSize(innerWidth, innerHeight); document.body.append(R.domElement); R.outputColorSpace = THREE.SRGBColorSpace;
const S = new THREE.Scene(); S.background = new THREE.Color('#dfe3f2'); S.add(new THREE.HemisphereLight('#ffffff', '#e8d8d4', 1.7), new THREE.AmbientLight('#fff4ee', 0.7)); const sun = new THREE.DirectionalLight('#fff0e0', 1.5); sun.position.set(-20, 40, 30); S.add(sun);
BEND.uBend.value = kFor(H, 1.2);
const cv = document.createElement('canvas'); cv.width = cv.height = 256; { const g = cv.getContext('2d')!; g.fillStyle = '#ecd9cf'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#e0c8bd'; for (let i = 0; i < 26; i++) { g.beginPath(); g.ellipse((i * 97) % 256, (i * 61) % 256, 5 + (i % 4) * 2, 3 + (i % 3), 0, 0, 7); g.fill(); } } const gt = new THREE.CanvasTexture(cv); gt.colorSpace = THREE.SRGBColorSpace; gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(36, 36); gt.anisotropy = 8;
const gg = new THREE.PlaneGeometry(260, 260, 90, 90); gg.rotateX(-Math.PI / 2); const ground = new THREE.Mesh(gg, bend(new THREE.MeshBasicMaterial({ map: gt }), 'qa')); ground.frustumCulled = false; S.add(ground);
const sh = document.createElement('canvas'); sh.width = sh.height = 64; { const g = sh.getContext('2d')!, k = g.createRadialGradient(32, 32, 4, 32, 32, 31); k.addColorStop(0, 'rgba(150,100,110,.5)'); k.addColorStop(1, 'rgba(150,100,110,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); } const shadow = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sh), transparent: true, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02;
const cam = new THREE.PerspectiveCamera(view === 'ride' ? 60 : view === 'low' || view === 'tour' ? 50 : 30, innerWidth / innerHeight, 0.1, 900);
(async () => {
  const mount = await createCartMount(); const holder = new THREE.Group(); holder.scale.setScalar(H); holder.add(mount.root); S.add(holder); holder.add(shadow); shadow.scale.setScalar(1 / H); S.updateMatrixWorld(true);
  const g = q.get('glasses') === '0' ? null : attachGlasses(mount.root, 'popcart', {}, mount.bodyMeshes); await g?.userData.ready;
  const rider = await createRider((q.get('animal') ?? 'dog') as never, (q.get('color') ?? 'sakura') as never, 'normal' as never, mount); rider.update(1 / 60); const top = mount.fit(rider);
  let t = 0; const drive = view === 'ride' || view === 'low' || view === 'tour'; const fx = new THREE.Vector3(0, 0, 0); let fh = Math.PI;
  const tick = (dt: number) => {
    t += dt; if (drive) { const v = Math.min(6, t * 6), h = Math.PI + Math.sin(t * 0.9) * 0.75; fh = h; fx.x += Math.sin(h) * v * dt; fx.z += Math.cos(h) * v * dt; holder.rotation.set(0, h, 0); } else { fh = view === 'front' ? 0.35 : view === 'face' ? 0 : Math.PI / 2; holder.rotation.y = fh; }
    holder.position.copy(fx); BEND.uFocus.value.set(fx.x, fx.z); rider.update(dt);
    if (view === 'ride') { cam.position.set(fx.x, 10.5, fx.z + 11); cam.lookAt(fx.x, 1.2, fx.z - 3.5); } else if (view === 'low') { cam.position.set(fx.x - Math.sin(fh) * 9, 5.4, fx.z - Math.cos(fh) * 9); cam.lookAt(fx.x + Math.sin(fh) * 3, 1.6, fx.z + Math.cos(fh) * 3); } else if (view === 'tour') { const k = Math.min(1, Math.max(0, (t - 1.8) / 2.4)), e = k * k * (3 - 2 * k), a = fh + 0.45 + e * (Math.PI - 0.45); cam.position.set(fx.x + Math.sin(a) * 10, 2.9 + e * 2.6, fx.z + Math.cos(a) * 10); cam.lookAt(fx.x + Math.sin(fh) * 3 * e ** 6, 2 - 0.4 * e, fx.z + Math.cos(fh) * 3 * e ** 6); } else { cam.position.set(0, view === 'front' ? 3.2 : 2.8, 17); cam.lookAt(0, 2.3, 0); }
    mount.look(cam);
  };
  tick(1 / 60);
  const w = window as unknown as Record<string, unknown>;
  w.__cart = { step: (s: number, hz = 60) => { const n = Math.max(1, Math.round(s * hz)); for (let i = 0; i < n; i++) tick(1 / hz); R.render(S, cam); }, state: () => ({ top, shown: mount.awningShown(), wheel: mount.wheels[0].rotation.x, calls: R.info.render.calls, tris: R.info.render.triangles, assets: !!g?.userData.asset }), clip: () => { const c = clipReport(rider, mount); return { pct: c.insidePct, parts: c.byPart }; } };
})().catch((e) => { console.error(String(e?.stack ?? e)); });
