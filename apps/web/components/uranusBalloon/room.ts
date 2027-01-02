import * as THREE from 'three';
import { PAST_CAP } from '@/lib/uranusBalloon/config';
import type { CraftWork } from '@/lib/uranusBalloon/works';
import { ROW, bandV, finish, paintMat, texture } from './kit';
import { createShowcase, loadWork, type Showcase } from './works3d';

/**
 * The inside of マイバルーン: the painted round room (goal painting uranusI1, on a curved screen behind) and, in front of it, a real round table with a patchwork cloth (uranusI3) that TURNS: the past works stand round its rim as real 3D models, 8 places, newest first.
 * A sideways drag turns the table (works beyond the 8 come in at the back, out of sight), a tap on the front work brings it close (Showcase: turn it with a finger).
 */
export const SLOTS = 8, STEP = (Math.PI * 2) / SLOTS;
/** which work stands in slot `s` when the table is turned by `turn` places (0 = the newest in front); null = an empty place. The slot at the back switches to the next 8 */
export function workAt(s: number, turn: number, total: number): number | null { const n = Math.min(total, PAST_CAP), i = s + SLOTS * Math.round((turn - s) / SLOTS); return i >= 0 && i < n ? i : null; }
export const clampTurn = (t: number, total: number): number => Math.max(-0.3, Math.min(Math.max(0, Math.min(total, PAST_CAP) - 1) + 0.3, t));
export type Room = { scene: THREE.Scene; camera: THREE.PerspectiveCamera; show: Showcase; setWorks(w: readonly CraftWork[]): void; turn(d: number): void; to(i: number): void; settle(): void; front(): number; pick(nx: number, ny: number): number | null; update(dt: number, reduced: boolean): void; ready(): boolean; dispose(): void };
export function createRoom(): Room {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#e6cfae'); const camera = new THREE.PerspectiveCamera(50, 0.46, 0.1, 60); camera.position.set(0, 3.05, 6.6); scene.add(camera); const show = createShowcase(); camera.add(show.root);
  // the painting stands square to the camera and always fills the picture (floor at the bottom); it slides a little sideways while the table turns
  const pic = texture('/uranus-balloon/inside.webp', { flipY: true }); const wall = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1), new THREE.MeshBasicMaterial({ map: pic })); wall.position.z = -16; camera.add(wall);
  const bands = texture('/uranus-balloon/bands.webp', { repeat: THREE.RepeatWrapping }), cloth = texture('/uranus-balloon/table.webp', { flipY: true, aniso: 8 }); const table = new THREE.Group(); scene.add(table); const TR = 2.35, TY = 1.05;
  const top = new THREE.Mesh(new THREE.CircleGeometry(TR, 64), new THREE.MeshBasicMaterial({ map: cloth })); top.rotation.x = -Math.PI / 2; top.position.y = TY; table.add(top);
  const wood = (g: THREE.BufferGeometry, rep: number) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rep, bandV(ROW.wood, 0.08 + uv.getY(i) * 0.5)); return new THREE.Mesh(finish(g, '#f0dcc6'), paintMat(bands, { grade: true })); };
  const rim = wood(new THREE.CylinderGeometry(TR + 0.03, TR, 0.24, 64, 1, true), 6); rim.position.y = TY - 0.12; const leg = wood(new THREE.LatheGeometry([[1.05, 0], [1.05, 0.2], [0.8, 0.3], [0.5, 0.5], [0.42, 1.2], [0.55, 1.6], [0.9, 1.9]].map(([x, y]) => new THREE.Vector2(x, y)), 32), 2); leg.position.y = TY - 2.1; table.add(rim, leg);
  let works: readonly CraftWork[] = [], t = 0, goal = 0, vel = 0, clock = 0, pending = 0; const slots = Array.from({ length: SLOTS }, (_, s) => { const g = new THREE.Group(); table.add(g); return { s, g, i: null as number | null, pop: 0 }; });
  const fill = () => { for (const q of slots) { const i = workAt(q.s, t, works.length); if (i === q.i) continue; q.i = i; q.g.clear(); q.pop = 0; if (i === null) continue; pending++; void loadWork(works[i]).then((o) => { pending--; if (o && q.i === i) { q.g.add(o); } }); } };
  const ray = new THREE.Raycaster();
  return {
    scene, camera, show, ready: () => pending === 0, setWorks(w) { works = w; for (const q of slots) q.i = null; slots.forEach((q) => q.g.clear()); fill(); }, front: () => Math.max(0, Math.min(works.length - 1, Math.round(goal))),
    to(i) { goal = Math.max(0, Math.min(Math.max(0, works.length - 1), i)); vel = 0; },
    turn(d) { goal = clampTurn(goal + d, works.length); vel = d; }, settle() { goal = Math.max(0, Math.min(Math.max(0, works.length - 1), Math.round(goal + Math.max(-1, Math.min(1, vel * 4))))); vel = 0; },
    pick(nx, ny) { ray.setFromCamera(new THREE.Vector2(nx, ny), camera); let best: number | null = null, d = 1e9; for (const q of slots) if (q.i !== null) { const h = ray.intersectObject(q.g, true)[0]; if (h && h.distance < d) { d = h.distance; best = q.i; } } return best; },
    update(dt, reduced) {
      clock += dt; t += (goal - t) * (1 - Math.exp(-dt * (reduced ? 40 : 9))); fill(); table.rotation.y = -t * STEP;
      for (const q of slots) { const a = q.s * STEP, near = Math.max(0, 1 - Math.abs((q.i ?? 1e9) - t)); q.pop = Math.min(1, q.pop + dt * 3); q.g.visible = !(show.on() && near > 0.4); q.g.position.set(Math.sin(a) * 1.78, TY + 0.01 + near * 0.03, Math.cos(a) * 1.78); q.g.rotation.y = a + (reduced ? 0 : Math.sin(clock * 0.9) * 0.3 * near); q.g.scale.setScalar((0.7 + near * 0.3) * (reduced ? 1 : q.pop)); }
      const vh = 2 * 16 * Math.tan((camera.fov * Math.PI) / 360), k = Math.max(vh * 1.02, (vh * camera.aspect * 1.06) / 1.5), room = Math.max(0, (1.5 * k - vh * camera.aspect) / 2); wall.scale.set(k, k, 1); wall.position.set(Math.max(-room, Math.min(room, -Math.sin(t * 0.35) * Math.min(room, 2.6) * 0.8 + (reduced ? 0 : Math.sin(clock * 0.12) * 0.1))), (k - vh) * 0.35, -16); camera.lookAt(0, 1.55, 0); show.root.position.set(0, 0.35, -3.4 / Math.min(1, Math.max(0.55, camera.aspect * 1.6))); show.update(dt, reduced);
    },
    dispose() { for (const x of [pic, bands, cloth]) x.dispose(); for (const m of [wall, top, rim, leg]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } },
  };
}
