// QA harness (not shipped): the two Uranus Bati candidates, ridden, for the owner's choice.  ?mode=pair | one (&bati=top|saucer) | turn  &animal=dog&color=sakura&yaw=0.5   window.__uranus.step(sec)
import * as THREE from 'three';
import { createRider, type Rider } from '@/lib/rider/rider';
import { createUranusMount, type UranusBati } from '@/lib/rider/uranusBatiMount';
import { attachGlasses } from '@/lib/rider/glasses';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
const q = new URLSearchParams(location.search), mode = q.get('mode') ?? 'pair', animal = (q.get('animal') ?? 'dog') as ProfileAnimalId, colour = (q.get('color') ?? 'sakura') as MemberColorId, glasses = q.get('glasses') !== '0', rider = q.get('norider') !== '1';
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(devicePixelRatio); r.setSize(innerWidth, innerHeight); document.body.style.margin = '0'; document.body.appendChild(r.domElement);
const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight('#ffffff', '#e9dcf0', 1.9), new THREE.AmbientLight('#fff6f2', 0.5)); const sun = new THREE.DirectionalLight('#fff3e6', 1.6); sun.position.set(-3, 6, 6); scene.add(sun);
const L = new THREE.TextureLoader(); const sky = L.load('/uranus-balloon/sky.webp', (t) => { t.colorSpace = THREE.SRGBColorSpace; const ar = innerWidth / innerHeight / 2; t.repeat.set(ar, 1); t.offset.set(0.62 - ar / 2, 0); }); sky.wrapS = THREE.RepeatWrapping; scene.background = sky;
const cards = L.load('/uranus-balloon/cards.webp', (t) => { t.colorSpace = THREE.SRGBColorSpace; });
const cloud = (x: number, y: number, z: number, w: number, u: [number, number, number, number, number]) => { const g = new THREE.PlaneGeometry(w, w / u[4]); const uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, u[0] + uv.getX(i) * u[2], 1 - u[1] - (1 - uv.getY(i)) * u[3]); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: cards, transparent: true, depthWrite: false })); m.position.set(x, y, z); m.renderOrder = z; scene.add(m); return m; };
const WIDE: [number, number, number, number, number] = [0.0039, 0.0039, 0.4922, 0.2041, 2.416];
const list: UranusBati[] = mode === 'pair' ? ['top', 'saucer'] : [(q.get('bati') ?? 'top') as UranusBati]; const items: { root: THREE.Group; rider: Rider | null; bati: { tick(dt: number): void }; kind: string; i: number }[] = [];
const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 60); const pair = mode === 'pair'; cam.position.set(0, pair ? 2.1 : 1.5, pair ? 13 : +(q.get('dist') ?? 8.6)); cam.lookAt(0, pair ? 0  : 0.8, 0);
let t = 0; const baseYaw = +(q.get('yaw') ?? 0.55);
const puffs = list.map((_, i) => [cloud(-0.5, 0, -1.6, 4.6, WIDE), cloud(0.9, 0, -1.9, 4, WIDE)].map((m) => { m.userData.i = i; return m; })).flat();
const api = {
  step(sec: number, hz = 60) { const n = Math.max(1, Math.round(sec * hz)); for (let k = 0; k < n; k++) { const dt = 1 / hz; t += dt; for (const it of items) { const y0 = pair ? (it.i ? -2.7 : 0.5) : 0; it.root.rotation.y = mode === 'fix' ? baseYaw : mode === 'turn' ? t * 0.9 : baseYaw + Math.sin(t * 0.55) * 0.75; it.root.rotation.z = Math.cos(t * 0.55) * 0.05; it.root.position.set(Math.sin(t * 0.7 + it.i) * 0.12, y0, 0); if (it.rider) it.rider.update(dt); else it.bati.tick(dt); } puffs.forEach((m, j) => { const i = m.userData.i as number; m.position.x = ((((j % 2 ? 1.2 : -1) - t * 0.35 * (j % 2 ? 1 : 0.7) + 4) % 8) + 8) % 8 - 4; m.position.y = (pair ? (i ? -2.7 : 0.5) : 0) - 0.1 + (j % 2) * 0.25; }); } r.render(scene, cam); },
  state: () => ({ riderReady: items.length === list.length && items.every((i) => i.rider || !rider), kinds: items.map((i) => i.kind), calls: r.info.render.calls, tris: r.info.render.triangles }),
};
void Promise.all(list.map(async (k, i) => { const m = await createUranusMount(k); scene.add(m.root); if (glasses) { const g = attachGlasses(m.root, m.form, {}, m.bodyMeshes); await (g?.userData.ready as Promise<boolean> | undefined); } const ri = rider ? await createRider(animal, colour, 'normal', m, {}) : null; items.push({ root: m.root, rider: ri, bati: m.bati, kind: m.kind, i }); })).then(() => { api.step(0.5); (window as unknown as { __uranus: typeof api }).__uranus = api; }).catch((e) => console.error(String(e), (e as Error).stack));
