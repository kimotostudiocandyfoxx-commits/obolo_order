// Rider seat hiding (shared by every mount): nothing of the animal may show BELOW the mount's underside (legs / hem that hang through a belly or a cloud: the "planks" under the Saturn trike and the Venus cloud).
// A fragment whose position, in the MOUNT's local frame, has y < uClipY is discarded. Additive patch of the animal ShaderMaterial (same technique as chat3d/mouth.ts): a world-position varying in the vertex stage, a world -> mount matrix + the level as uniforms.
import * as THREE from 'three';
export type ClipBelow = { set(worldToMount: THREE.Matrix4, y: number, behindZ?: number): void; off(): void };
export function installClipBelow(mat: THREE.ShaderMaterial): ClipBelow | null {
  if (!mat.fragmentShader.includes('void main() {') || !mat.vertexShader.includes('gl_Position =') || mat.fragmentShader.includes('uClipY')) return null;
  mat.fragmentShader = mat.fragmentShader.replace(/precision highp float;/, (m) => m + '\nvarying vec3 vClipW; uniform mat4 uClipM; uniform float uClipY, uClipOn, uClipZ;\n').replace('void main() {', 'void main() {\n  if (uClipOn > 0.5 && ((uClipM * vec4(vClipW, 1.0)).y < uClipY || (uClipM * vec4(vClipW, 1.0)).z < uClipZ)) discard;');
  if (!mat.fragmentShader.includes('varying vec3 vClipW')) mat.fragmentShader = 'varying vec3 vClipW; uniform mat4 uClipM; uniform float uClipY, uClipOn, uClipZ;\n' + mat.fragmentShader;
  mat.vertexShader = 'varying vec3 vClipW;\n' + mat.vertexShader.replace('gl_Position =', 'vClipW = (modelMatrix * vec4(transformed, 1.0)).xyz; gl_Position =');
  Object.assign(mat.uniforms, { uClipM: { value: new THREE.Matrix4() }, uClipY: { value: -1e9 }, uClipOn: { value: 0 }, uClipZ: { value: -1e9 } }); mat.needsUpdate = true;
  return { set(m, y, z = -1e9) { mat.uniforms.uClipM.value.copy(m); mat.uniforms.uClipY.value = y; mat.uniforms.uClipZ.value = z; mat.uniforms.uClipOn.value = 1; }, off() { mat.uniforms.uClipOn.value = 0; } };
}
/** the underside of the mount under the seat, in the mount's local frame: rays up through the body meshes over the footprint; the PCT-th percentile (0..1) of the lowest hits, or null if nothing is hit */
export function mountUnderside(mount: { root: THREE.Object3D; bodyMeshes: THREE.Mesh[]; width: number; length: number }, pct = 0.6): number | null {
  mount.root.updateMatrixWorld(true); const ray = new THREE.Raycaster(); const ys: number[] = []; const dirW = new THREE.Vector3(0, 1, 0).transformDirection(mount.root.matrixWorld);
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const x = (-0.5 + i / 8) * mount.width, z = (-0.25 + (j / 8) * 0.85) * mount.length; const o = new THREE.Vector3(x, -3, z).applyMatrix4(mount.root.matrixWorld); ray.set(o, dirW); const h = ray.intersectObjects(mount.bodyMeshes, true)[0]; if (h) ys.push(mount.root.worldToLocal(h.point.clone()).y); }
  if (ys.length < 6) return null; ys.sort((a, b) => a - b); return ys[Math.min(ys.length - 1, Math.floor(ys.length * pct))];
}

/** the rear surface of the mount body at the rider's height, in the mount's local frame: rays running toward +z over the footprint between yLo and yHi, median of the first hits (the bbox would include wheels / decorations that stick out further back); with MountTune.clipBehind nothing of the rider (the tail that pokes out through the rear panel) is drawn behind it */
export function mountRearZ(mount: { root: THREE.Object3D; bodyMeshes: THREE.Mesh[]; width: number; length: number }, yLo: number, yHi: number): number | null {
  mount.root.updateMatrixWorld(true); const ray = new THREE.Raycaster(); const zs: number[] = []; const dirW = new THREE.Vector3(0, 0, 1).transformDirection(mount.root.matrixWorld);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const x = (-0.25 + (i / 4) * 0.5) * mount.width, y = yLo + (j / 3) * (yHi - yLo); const o = new THREE.Vector3(x, y, -3).applyMatrix4(mount.root.matrixWorld); ray.set(o, dirW); const h = ray.intersectObjects(mount.bodyMeshes, false); if (h.length) zs.push(new THREE.Vector3().copy(h[0].point).applyMatrix4(new THREE.Matrix4().copy(mount.root.matrixWorld).invert()).z); }
  if (zs.length < 5) return null; zs.sort((a, b) => a - b); return zs[Math.floor(zs.length / 2)];
}
