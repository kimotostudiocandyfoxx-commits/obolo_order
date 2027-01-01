'use client';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { createRider, type Mount, type Rider } from '@/lib/rider/rider';
import { createVenusCloudMount } from '@/lib/rider/venusCloudMount';
import { attachGlasses } from '@/lib/rider/glasses';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';
import { loadCloudBoard } from './board';

/**
 * /lab/venus-bati (QA, owner 2027-01-01: "compare the old cloud-shaped Venus Bati with the one now in the Venus scene"). ONE camera, the same rider on each candidate:
 *   old-cloud  = public/lab/planet-mini/venus-cloud.glb  (CHOSEN: mount 'venuscloud' with the real rider pipeline and the Bati glasses; face turned to +z)
 *   old-bati   = public/lab/planet-mini/bati-venus.glb   (the other earlier Venus Bati GLB)
 *   current    = the board in the Venus scene now (Saturn trike Bati, cream tint, cloud puff deck)
 *   concept    = the painted venusX11 no-face cloud deck (an image, no 3D yet)
 * ?animal=dog&color=sakura. Test API: window.__cmp.show(name) / view(name, yaw) / spin(yaw) / state().
 */
const CANDS = ['old-cloud', 'old-bati', 'current', 'concept'] as const;
type Cand = (typeof CANDS)[number];
const FILES: Record<string, string> = { 'old-cloud': '/lab/planet-mini/venus-cloud.glb', 'old-bati': '/lab/planet-mini/bati-venus.glb' };

async function glbMount(url: string, length = 1.0, sink = 0.1): Promise<Mount> {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); const gltf = await loader.loadAsync(url); const body = new THREE.Group(); body.add(gltf.scene);
  const box = new THREE.Box3().setFromObject(gltf.scene); const size = box.getSize(new THREE.Vector3()); const s = length / Math.max(size.x, size.z);
  gltf.scene.scale.setScalar(s); gltf.scene.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(gltf.scene); const c = b2.getCenter(new THREE.Vector3());
  gltf.scene.position.set(-c.x, -b2.min.y, -c.z); const root = new THREE.Group(); root.add(body); root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = []; gltf.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) meshes.push(m); });
  const top = new THREE.Box3().setFromObject(gltf.scene); const ray = new THREE.Raycaster(new THREE.Vector3(0, top.max.y + 1, 0), new THREE.Vector3(0, -1, 0)); const hit = ray.intersectObjects(meshes, false)[0];
  const seat = new THREE.Object3D(); seat.position.set(0, (hit ? hit.point.y : top.max.y * 0.8) - sink, 0); body.add(seat);
  const bx = new THREE.Box3().setFromObject(gltf.scene); const sz = bx.getSize(new THREE.Vector3());
  return { bati: { root, real: true, error: null, tick: () => undefined, dispose: () => undefined }, form: 'trike', root, seatNode: seat, box: bx, width: sz.x, length: sz.z, bodyMeshes: meshes, unit: 1 };
}

export default function BatiCompare() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current!; const q = new URLSearchParams(window.location.search);
    const animal = ((PROFILE_ANIMAL_IDS as readonly string[]).includes(q.get('animal') ?? '') ? q.get('animal') : 'dog') as ProfileAnimalId;
    const colour: MemberColorId = isMemberColorId(q.get('color')) ? (q.get('color') as MemberColorId) : 'sakura';
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(Math.min(3, window.devicePixelRatio)); el.appendChild(r.domElement);
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#fbe3d3'); scene.add(new THREE.HemisphereLight('#fff3e6', '#d7a891', 1.3), new THREE.AmbientLight('#fff0e4', 0.9)); const sun = new THREE.DirectionalLight('#fff0d4', 2.6); sun.position.set(-3, 5, 4); scene.add(sun);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(4, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#f7d3c0' })); ground.position.y = -0.02; scene.add(ground);
    const cam = new THREE.PerspectiveCamera(34, 390 / 844, 0.1, 50);
    const stage = new THREE.Group(); scene.add(stage); const sets: Partial<Record<Cand, THREE.Object3D>> = {}; const riders: Rider[] = []; const info: Record<string, unknown> = {}; let cur: Cand = 'current'; let yaw = 0.6; let pitch = 0.18; let dist = 3.6; let tick = 0;
    const place = () => { cam.position.set(Math.sin(yaw) * dist * Math.cos(pitch), 0.9 + Math.sin(pitch) * dist, Math.cos(yaw) * dist * Math.cos(pitch)); cam.lookAt(0, 0.85, 0); };
    const resize = () => { const w = el.clientWidth || 390, h = el.clientHeight || 844; r.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); };
    const show = (n: Cand) => { cur = n; for (const c of CANDS) { const o = sets[c]; if (o) o.visible = c === n; } };
    const finish = (name: Cand, root: THREE.Object3D, rider?: Rider | null) => { sets[name] = root; root.visible = false; stage.add(root); if (rider) riders.push(rider); info[name] = 'ready'; };
    (async () => {
      for (const n of ['old-cloud', 'old-bati'] as const) {
        try { const m = n === 'old-cloud' ? await createVenusCloudMount() : await glbMount(FILES[n]); if (n === 'old-cloud' && q.get('glasses') !== '0') attachGlasses(m.root, 'venuscloud', {}, m.bodyMeshes); const rd = await createRider(animal, colour, null, m, q.get('skin') === '0' ? { seatedSkin: false } : {}); finish(n, m.root, rd); } catch (e) { info[n] = 'failed ' + String(e).slice(0, 80); }
      }
      try { const b = loadCloudBoard(animal, colour, null); await b.ready; b.root.scale.setScalar(1 / 2.2); finish('current', b.root, null); (sets.current as THREE.Object3D & { __b?: typeof b }).__b = b; } catch (e) { info.current = 'failed ' + String(e).slice(0, 80); }
      try { const tex = await new THREE.TextureLoader().loadAsync('/concept-x11.webp'); tex.colorSpace = THREE.SRGBColorSpace; const pl = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.27), new THREE.MeshBasicMaterial({ map: tex })); pl.position.y = 1.0; finish('concept', pl); } catch (e) { info.concept = 'no image: ' + String(e).slice(0, 60); }
      show('current'); info.ready = true;
    })();
    let raf = 0; const clock = new THREE.Clock(); const loop = () => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, clock.getDelta()); tick += dt; riders.forEach((x) => x.update(dt)); (sets.current as (THREE.Object3D & { __b?: { update(dt: number, s: number): void } }) | undefined)?.__b?.update(dt, 0.2); place(); r.render(scene, cam); };
    resize(); window.addEventListener('resize', resize); loop();
    (window as unknown as { __cmp: unknown }).__cmp = {
      show, spin: (y: number) => { yaw = y; place(); }, cam: (y: number, p: number, d: number) => { yaw = y; pitch = p; dist = d; place(); },
      step: (sec: number) => { const n = Math.max(1, Math.round(sec * 30)); for (let i = 0; i < n; i++) riders.forEach((x) => x.update(1 / 30)); (sets.current as (THREE.Object3D & { __b?: { update(dt: number, s: number): void } }) | undefined)?.__b?.update(sec, 0.2); },
      state: () => ({ ...info, cur, tick }), names: CANDS,
    };
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); r.dispose(); el.innerHTML = ''; };
  }, []);
  return <div ref={host} style={{ position: 'fixed', inset: 0, background: '#fbe3d3' }} />;
}
