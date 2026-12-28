// Walk QA harness: the REAL loader (loadAnimal3d) + skinned animal in a scene with a scrolling ground.  Query: w, h, dsf
// window.__w: load(animal, colour, look), cam(view), drive(clip, speed), step(dt, n), draw(), metrics(...)
import * as THREE from 'three';
import { loadAnimal3d, type Animal3d } from '@/lib/animal3d/loadAnimal';
import { installMouth, MouthDriver } from '@/lib/chat3d/mouth';
import { makeStyleUniforms, patchStyle, setStyleUniforms, STYLE_BY_ID } from '@/lib/chatstage/waza/style';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
const q = new URLSearchParams(location.search); const W = +(q.get('w') ?? 390), H = +(q.get('h') ?? 844);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setPixelRatio(+(q.get('dsf') ?? 1)); renderer.setSize(W, H); document.body.style.margin = '0'; document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#efe6cc'); const cam = new THREE.PerspectiveCamera(22, W / H, 0.05, 80);
// ground: stripes along x every 0.25 z that scroll backwards at the figure's speed (the figure stays at the origin), plus a few dots
const ground = new THREE.Group(); scene.add(ground); const STR = 0.25; const stripes: THREE.Mesh[] = [];
for (let i = -30; i < 30; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 0.02), new THREE.MeshBasicMaterial({ color: i % 4 === 0 ? 0x8a7a55 : 0xb8a982 })); m.rotation.x = -Math.PI / 2; m.position.set(0, 0.0005, i * STR); ground.add(m); stripes.push(m); }
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: 0xe4d9b8 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.001; scene.add(floor);
let a: Animal3d | null = null; let worldZ = 0; let tsec = 0;
const VIEWS: Record<string, { yaw: number; pitch: number; dist: number; fov: number; y: number }> = {
  front: { yaw: 0, pitch: 4, dist: 3.1, fov: 22, y: 0.5 }, q34: { yaw: 38, pitch: 10, dist: 3.1, fov: 22, y: 0.5 }, side: { yaw: 90, pitch: 3, dist: 3.1, fov: 22, y: 0.5 }, back: { yaw: 180, pitch: 4, dist: 3.1, fov: 22, y: 0.5 },
  top: { yaw: 20, pitch: 62, dist: 3.6, fov: 22, y: 0.2 }, temple: { yaw: 0, pitch: 27, dist: 10.5, fov: 54, y: 0.4 }, legs: { yaw: 90, pitch: 2, dist: 1.5, fov: 22, y: 0.2 }, feet34: { yaw: 40, pitch: 8, dist: 1.6, fov: 22, y: 0.22 },
};
(window as any).__w = {
  ready: true,
  async load(animal: ProfileAnimalId, colour: MemberColorId = 'fuji', look: string | null = null) { if (a) { scene.remove(a.root); a.dispose(); } a = await loadAnimal3d(animal, q.get('base') ?? '/animal3d'); await a.setStyle(colour, (look as never) ?? null); scene.add(a.root); worldZ = 0; tsec = 0; a.rig?.reset(); return { rig: !!a.rig, tris: a.triangles }; },
  cam(view: string, o: Partial<{ yaw: number; pitch: number; dist: number; fov: number; y: number; x: number }> = {}) { const v = { ...VIEWS[view], ...o }; cam.fov = v.fov; cam.aspect = W / H; cam.updateProjectionMatrix(); const p = (v.pitch * Math.PI) / 180, yw = (v.yaw * Math.PI) / 180; const cx = o.x ?? 0; cam.position.set(cx + Math.sin(yw) * Math.cos(p) * v.dist, v.y + Math.sin(p) * v.dist, Math.cos(yw) * Math.cos(p) * v.dist); cam.lookAt(cx, v.y, 0); },
  /** speed = world speed in heights/s */
  drive(clip: string | null, speed = 0, omega = 0) { if (!a) return; if (clip === null) { a.rig?.setMoveSpeed(speed); a.rig?.setTurnRate(omega); } else { a.play(clip as never, { speed, blend: 0 }); a.rig?.setTurnRate(omega); } },
  step(dt: number, n = 1) { for (let i = 0; i < n; i++) { a?.update(dt); tsec += dt; worldZ += (a?.rig?.loco.v ?? 0) * dt; } const sh = ((worldZ % (STR * 4)) + STR * 4) % (STR * 4); ground.position.z = -sh; },
  draw() { renderer.render(scene, cam); return renderer.info.render; },
  /** world positions (model space of the figure, +z forward) of the foot bones and the toe tip, plus the root speed */
  feet() { if (!a?.rig) return null; a.root.updateMatrixWorld(true); const r = a.rig; const out: Record<string, number[]> = {}; for (const n of ['footL', 'footR', 'hips', 'head', 'handL', 'handR', 'hemFL', 'hemFR'] as const) { const v = new THREE.Vector3(); r.bones[n].getWorldPosition(v); out[n] = [v.x, v.y, v.z]; } return { ...out, v: r.loco.v, phase: r.loco.phase, worldZ }; },
  /** static pose: { bone: [rx, ry, rz] (rad) }; call after load, then draw */
  pose(m: Record<string, number[]>) { const r = a?.rig; if (!r) return; r.reset(); for (const [n, e] of Object.entries(m)) { const b = (r.bones as any)[n]; if (b) b.quaternion.setFromEuler(new THREE.Euler(e[0], e[1], e[2], 'YXZ')); } },
  period() { const l = a?.rig?.loco; return l ? 1 / Math.max(0.5, (l as any).lastF ?? 1) : 1; },
  info: () => ({ draws: renderer.info.render.calls, tris: renderer.info.render.triangles }),
  /** integration: the chat3d mouth decal + the waza style morph on the SKINNED material (patches read the rest position) */
  async integ(style: string, mouthState: 'closed' | 'small' | 'wide' | 'smile') { if (!a) return false; const tab = await (await fetch('/chat3d/mouth.json')).json(); const cal = tab[a.animal]; if (!(a as any)._mouth && cal) { const d = installMouth(a.material, cal); (a as any)._mouth = new MouthDriver(d); }
    const md = (a as any)._mouth as MouthDriver | undefined; if (md) { md.set(mouthState); for (let i = 0; i < 40; i++) md.update(1 / 30); }
    const u = ((a as any)._su ??= makeStyleUniforms()); setStyleUniforms(u, STYLE_BY_ID[style]?.params ?? STYLE_BY_ID.futsuu.params); const n = patchStyle(a.root, u); return { mouth: !!md, patched: n }; },
  /** perf: n animals (round robin over the 8), walking; returns ms / frame for update (JS) and render (software GL), and the same render with the bones left at the bind pose */
  async perf(n: number, animate = true) { const names: ProfileAnimalId[] = ['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala']; const group = new THREE.Group(); scene.add(group); const list: Animal3d[] = [];
    for (let i = 0; i < n; i++) { const an = await loadAnimal3d(names[i % 8], q.get('base') ?? '/animal3d'); await an.setStyle('sky', 'normal'); an.root.position.set(((i % 5) - 2) * 0.55, 0, -Math.floor(i / 5) * 0.6); group.add(an.root); list.push(an); an.setMoveSpeed(1.2); }
    cam.fov = 40; cam.aspect = W / H; cam.updateProjectionMatrix(); cam.position.set(0, 1.4, 4.2); cam.lookAt(0, 0.4, -0.3);
    for (let i = 0; i < 20; i++) { list.forEach((x) => x.update(1 / 60)); renderer.render(scene, cam); }
    let tu = 0, tr = 0; const F = 60; for (let i = 0; i < F; i++) { const t0 = performance.now(); if (animate) list.forEach((x) => x.update(1 / 60)); const t1 = performance.now(); renderer.render(scene, cam); const gl = renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); const t2 = performance.now(); tu += t1 - t0; tr += t2 - t1; }
    const info = { n, update_ms: tu / F, update_ms_per_animal: tu / F / n, render_ms: tr / F, draws: renderer.info.render.calls, tris: renderer.info.render.triangles };
    scene.remove(group); list.forEach((x) => x.dispose()); return info; },
  kazari(on: boolean) { void on; },
};
