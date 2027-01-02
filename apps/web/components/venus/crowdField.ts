import * as THREE from 'three';
import { avatarThumb } from '@/lib/avatar/thumb';
import type { AvatarSpec } from '@/lib/avatar/spec';
import { groundHeight } from '@/lib/venus/bowl';
import { walkerPos, type Walker } from '@/lib/venus/crowd';
import { RIDER_H } from '@/lib/venus/config';
import { venusBendY } from './world';

/**
 * The friends and oshi riding round the halls: ONE draw of cards. Each card = their own animal (baked on the device, lib/avatar/thumb.ts) sitting in a painted cloud (public/venus/clouds.webp). A rider is there as soon as their picture is baked; the cookie they carry is drawn by the cookie field.
 */
const CELL = 192, COLS = 4, ROWS = 3, H = RIDER_H * 1.9;
export type CrowdField = { mesh: THREE.InstancedMesh; set(w: readonly Walker[], spec: (w: Walker) => AvatarSpec): void; /** `stop` = this rider waits (their programme is being met) */ update(dt: number, camera: THREE.Camera, visible: boolean, stop: string | null): void; /** every rider on the screen: the point over their head, where the cookie floats */ riders(): { w: Walker; x: number; y: number; z: number }[]; dispose(): void };
export function createCrowdField(max: number): CrowdField {
  const n = Math.min(max, COLS * ROWS), cv = document.createElement('canvas'); cv.width = CELL * COLS; cv.height = CELL * ROWS; const g = cv.getContext('2d')!, tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(1, 1), cells = new Float32Array(n * 2), cell = new THREE.InstancedBufferAttribute(cells, 2); geo.setAttribute('aCell', cell); const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide }); mat.userData.bent = true;
  mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;').replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = vMapUv * vec2(${(1 / COLS).toFixed(6)}, ${(1 / ROWS).toFixed(6)}) + aCell;\n#endif`); };
  const mesh = new THREE.InstancedMesh(geo, mat, n); mesh.name = 'crowd'; mesh.frustumCulled = false; mesh.count = 0; let dead = false;
  const cloud = new Promise<HTMLImageElement | null>((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = '/venus/clouds.webp'; });
  let list: Walker[] = [], out: { w: Walker; x: number; y: number; z: number }[] = []; const cellOf = new Map<string, number>(), ready = new Set<string>(), clock = new Map<string, number>(); const M = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  const bake = async (w: Walker, spec: AvatarSpec, c: number) => {
    const [b, cl] = await Promise.all([avatarThumb(spec, CELL).catch(() => null), cloud]); if (dead || !b) return; const x = (c % COLS) * CELL, y = Math.floor(c / COLS) * CELL;
    g.clearRect(x, y, CELL, CELL); g.save(); g.beginPath(); g.rect(x + 1, y + 1, CELL - 2, CELL - 2); g.clip(); if (cl) { const cw = cl.width / 2, ch = cl.height / 3, sx = (c % 2) * cw, sy = (c % 3) * ch; g.globalAlpha = 0.9; g.drawImage(cl, sx, sy, cw, ch, x + 12, y + 96, 168, 76); g.globalAlpha = 1; g.drawImage(b, x + 24, y + 2, 144, 144); g.drawImage(cl, sx, sy, cw, ch, x + 2, y + 112, 188, 80); } else g.drawImage(b, x, y, CELL, CELL); g.restore(); tex.needsUpdate = true; ready.add(w.id);
  };
  return {
    mesh,
    set(w, spec) { list = w.slice(0, n); for (const x of list) if (!cellOf.has(x.id) && cellOf.size < n) { const c = cellOf.size; cellOf.set(x.id, c); void bake(x, spec(x), c); } },
    update(dt, camera, visible, stop) {
      out = []; for (const w of list) { if (!ready.has(w.id)) continue; if (w.id !== stop) clock.set(w.id, (clock.get(w.id) ?? 0) + dt); const t = clock.get(w.id) ?? 0, p = walkerPos(w, t), y = groundHeight(p.x, p.z) + Math.sin(t * 1.6 + w.a0) * 0.1; if (!visible) continue;
        const i = out.length, c = cellOf.get(w.id)!, yaw = Math.atan2(camera.position.x - p.x, camera.position.z - p.z); M.compose(P.set(p.x, y + H * 0.44 + venusBendY(p.x, p.z), p.z), Q.setFromAxisAngle(Y, yaw), S.set(H, H, 1)); mesh.setMatrixAt(i, M); cells[i * 2] = (c % COLS) / COLS; cells[i * 2 + 1] = 1 - (Math.floor(c / COLS) + 1) / ROWS; out.push({ w, x: p.x, y: y + H * 1.08, z: p.z }); }
      mesh.count = out.length; mesh.visible = out.length > 0; mesh.instanceMatrix.needsUpdate = true; cell.needsUpdate = true;
    },
    riders: () => out,
    dispose() { dead = true; geo.dispose(); tex.dispose(); mat.dispose(); mesh.dispose(); },
  };
}
