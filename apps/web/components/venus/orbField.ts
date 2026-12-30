import * as THREE from 'three';
import { ORBS, genreOf } from '@/lib/venus/config';
import { PLAY_POS, bob, slotPos, type OrbPlan } from '@/lib/venus/orbPlan';

/**
 * The floating radio orbs (ラジオ玉) of the bowl: a glass-cloud bubble tinted by the genre (ONE instanced draw) and the host's face inside it (ONE instanced billboard draw from a 3x3 face atlas).
 * Matte, opaque, no glow. `update` places them from the pure plan (lib/venus/orbPlan.ts) around the lying listener; `project` gives the screen discs for tapping.
 */
const CELL = 96, GRID = 3;
const FACE_VS = `attribute vec4 aCell; varying vec2 vUv; void main(){ vUv = aCell.xy + uv * aCell.zw; vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0,0.0,0.0,1.0); float s = length(vec3(instanceMatrix[0])); c.xy += position.xy * s * 1.12; c.z += s * 1.04; gl_Position = projectionMatrix * c; }`;
const FACE_FS = `uniform sampler2D map;\nvarying vec2 vUv;\nvoid main(){\n gl_FragColor = texture2D(map, vUv);\n if (gl_FragColor.a < 0.5) discard;\n #include <colorspace_fragment>\n}`;
export type OrbScreen = { id: string; x: number; y: number; r: number; slot: number };
export type OrbField = {
  group: THREE.Group; update(plan: OrbPlan, o: { eye: THREE.Vector3; bodyYaw: number; fade: number; t: number; reduced: boolean; ground: number }): void;
  project(camera: THREE.Camera, w: number, h: number): OrbScreen[]; world(slot: number): THREE.Vector3; dispose(): void;
};
export function createOrbField(max: number = ORBS.max): OrbField {
  const group = new THREE.Group(); group.name = 'orbs';
  const shellGeo = new THREE.SphereGeometry(1, 18, 12); const shellMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: new THREE.Color('#5a4a48') }); /* a soft fill so the shaded side stays pearly (not a glow: the colour is dark) */ const shells = new THREE.InstancedMesh(shellGeo, shellMat, max); shells.name = 'orbShells'; shells.frustumCulled = false; shells.count = 0; group.add(shells);
  const c = document.createElement('canvas'); c.width = c.height = CELL * GRID; const g = c.getContext('2d')!; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const faceGeo = new THREE.PlaneGeometry(1.2, 1.2); const cells = new Float32Array(max * 4); const cellAttr = new THREE.InstancedBufferAttribute(cells, 4); faceGeo.setAttribute('aCell', cellAttr);
  const faceMat = new THREE.ShaderMaterial({ vertexShader: FACE_VS, fragmentShader: FACE_FS, uniforms: { map: { value: tex } } }); const faces = new THREE.InstancedMesh(faceGeo, faceMat, max); faces.name = 'orbFaces'; faces.frustumCulled = false; faces.count = 0; group.add(faces);
  const drawn = new Map<number, string>(); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(); const tint = new THREE.Color();
  const worlds: THREE.Vector3[] = Array.from({ length: max }, () => new THREE.Vector3()); const scales: number[] = Array.from({ length: max }, () => 0); let ids: { id: string; slot: number; i: number }[] = [];
  const face = (slot: number, hex: string, seed: number) => {
    const x = (slot % GRID) * CELL, y = Math.floor(slot / GRID) * CELL; g.clearRect(x, y, CELL, CELL);
    g.fillStyle = hex; g.beginPath(); g.arc(x + 48, y + 52, 38, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(x + 16, y + 30); g.lineTo(x + 24, y + 4); g.lineTo(x + 42, y + 22); g.fill(); g.beginPath(); g.moveTo(x + 80, y + 30); g.lineTo(x + 72, y + 4); g.lineTo(x + 54, y + 22); g.fill();
    g.fillStyle = '#5b4a45'; g.beginPath(); g.arc(x + 34, y + 50, 4.5, 0, Math.PI * 2); g.arc(x + 62, y + 50, 4.5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#5b4a45'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.arc(x + 48, y + 58 + (seed % 3), 9, 0.2, Math.PI - 0.2); g.stroke();
    g.fillStyle = 'rgba(240,130,130,0.45)'; g.beginPath(); g.arc(x + 24, y + 62, 6, 0, Math.PI * 2); g.arc(x + 72, y + 62, 6, 0, Math.PI * 2); g.fill(); tex.needsUpdate = true;
  };
  const fwd = new THREE.Vector3(), right = new THREE.Vector3();
  return {
    group,
    update(plan, o) {
      const f = new THREE.Vector3(Math.sin(o.bodyYaw), 0, Math.cos(o.bodyYaw)); fwd.copy(f); right.set(Math.cos(o.bodyYaw), 0, -Math.sin(o.bodyYaw)); ids = []; let n = 0;
      for (const po of plan.orbs) {
        if (n >= max) break; const i = n++; const base = slotPos(po.slot); let k = 1;
        const bb = bob(po.slot, o.t, o.reduced); let lx = base.x + bb.x, ly = base.y + bb.y, lz = base.z;
        if (po.state === 'coming') { const u = Math.min(1, po.t / 1.2), e = u * u * (3 - 2 * u); lx = base.x + (PLAY_POS.x - base.x) * e; ly = base.y + (PLAY_POS.y - base.y) * e; lz = base.z + (PLAY_POS.z - base.z) * e; }
        else if (po.state === 'playing' || po.state === 'ended') { lx = PLAY_POS.x; ly = PLAY_POS.y + (o.reduced ? 0 : Math.sin(o.t * 1.3) * 0.12); lz = PLAY_POS.z; }
        else if (po.state === 'leaving') { const u = Math.min(1, po.t / 2.2); ly += u * 7; k = 1 - u; }
        const sz = ORBS.size * (po.state === 'playing' || po.state === 'ended' ? 0.62 : 1) * k * o.fade;
        P.set(o.eye.x + right.x * lx + fwd.x * lz, o.eye.y + ly, o.eye.z + right.z * lx + fwd.z * lz); worlds[i].copy(P); scales[i] = sz; S.setScalar(Math.max(1e-4, sz)); m.compose(P, q, S); shells.setMatrixAt(i, m); faces.setMatrixAt(i, m);
        const gen = genreOf(po.orb.genre); tint.set(gen?.hex ?? '#f4dcc4').lerp(new THREE.Color('#fff8ef'), 0.8); shells.setColorAt(i, tint);
        const key = `${po.orb.workId}:${po.orb.author.colour}`; if (drawn.get(po.slot) !== key) { drawn.set(po.slot, key); face(po.slot, po.orb.author.colour, po.slot); }
        const cx = (po.slot % GRID) / GRID, cy = 1 - (Math.floor(po.slot / GRID) + 1) / GRID; cells[i * 4] = cx; cells[i * 4 + 1] = cy; cells[i * 4 + 2] = 1 / GRID; cells[i * 4 + 3] = 1 / GRID; ids.push({ id: po.orb.workId, slot: po.slot, i });
      }
      shells.count = faces.count = n; shells.instanceMatrix.needsUpdate = faces.instanceMatrix.needsUpdate = true; if (shells.instanceColor) shells.instanceColor.needsUpdate = true; cellAttr.needsUpdate = true; group.visible = o.fade > 0.01 && n > 0;
    },
    project(camera, w, h) {
      const out: OrbScreen[] = []; const v = new THREE.Vector3(); const e = new THREE.Vector3();
      for (const it of ids) { v.copy(worlds[it.i]).project(camera); if (v.z > 1 || v.z < -1) continue; e.copy(worlds[it.i]).add(new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).multiplyScalar(scales[it.i])).project(camera); const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h; out.push({ id: it.id, x, y, r: Math.abs((e.x - v.x) * 0.5 * w), slot: it.slot }); }
      return out;
    },
    world: (slot) => worlds[ids.find((x) => x.slot === slot)?.i ?? 0],
    dispose() { shellGeo.dispose(); shellMat.dispose(); faceGeo.dispose(); faceMat.dispose(); tex.dispose(); shells.dispose(); faces.dispose(); },
  };
}
