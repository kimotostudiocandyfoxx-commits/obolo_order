// The Showtime RING: the voice orbs of My Record's home feed riding the plate's outer lane past the needle (owner 2026-12-30). 8 slots, 3 instanced draws (brass stands, pearl shells, the authors' face icons from one atlas),
// the icons are the poster's avatar heads (avatarThumb, silhouette first). Positions come from lib/saturnplay/showplayer.ts (slot angle + the plate's rotation).
import * as THREE from 'three';
import { avatarThumb } from '@/lib/avatar/thumb';
import { MEMBER_COLORS } from '@/lib/planet/memberColor';
import { NEEDLE, PLATE_TOP, SATURN_GENRES_LOCAL } from '@/lib/saturnplay/config';
import { PLAYER, ringPoint, slotWorldAngle, type Player } from '@/lib/saturnplay/showplayer';
import type { Orb } from '@/lib/saturnplay/types';
import { bend } from '@/components/meadow/look';
import { drawSilhouette } from './paint';

const CELL = 128, N = PLAYER.ringN, OY = 1.25, R = 0.95;
export type ShowRing = { group: THREE.Group; update(p: Player, camera: THREE.Camera, time: number, reduced: boolean): void; /** the world position of a slot's orb */ posOf(p: Player, k: number): { x: number; y: number; z: number }; /** the face icon of the orb in a slot (128 px canvas) */ iconOf(k: number): HTMLCanvasElement; dispose(): void };
export function createShowRing(): ShowRing {
  const group = new THREE.Group(); group.name = 'show-ring';
  const atlas = document.createElement('canvas'); atlas.width = CELL * 4; atlas.height = CELL * 2; const ag = atlas.getContext('2d')!; const atex = new THREE.CanvasTexture(atlas); atex.colorSpace = THREE.SRGBColorSpace; atex.anisotropy = 4;
  const icons: HTMLCanvasElement[] = Array.from({ length: N }, () => { const c = document.createElement('canvas'); c.width = c.height = CELL; return c; }); const bound: (string | null)[] = Array(N).fill(null); let gen = 0;
  const paintCell = (k: number) => { const x = (k % 4) * CELL, y = Math.floor(k / 4) * CELL; ag.clearRect(x, y, CELL, CELL); ag.drawImage(icons[k], x, y); atex.needsUpdate = true; };
  const bind = (k: number, orb: Orb) => { bound[k] = orb.workId; const my = ++gen; const g = icons[k].getContext('2d')!; g.clearRect(0, 0, CELL, CELL); drawSilhouette(g, 0, 0, CELL, orb.author.avatarSpec ? MEMBER_COLORS[orb.author.avatarSpec.colour].hex : '#d7c8ee'); paintCell(k);
    if (orb.author.avatarSpec) void avatarThumb(orb.author.avatarSpec, CELL, { framing: 'head' }).then((bm) => { if (bound[k] !== orb.workId || my === 0) return; g.clearRect(0, 0, CELL, CELL); g.save(); g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.clip(); g.fillStyle = '#ffffff44'; g.fillRect(0, 0, CELL, CELL); g.drawImage(bm, 0, 0, CELL, CELL); g.restore(); paintCell(k); }).catch(() => {}); };
  const quad = new THREE.PlaneGeometry(1, 1); const uvOff = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2); const qg = quad.clone(); qg.setAttribute('uvOff', uvOff);
  const iconM = bend(new THREE.MeshBasicMaterial({ map: atex, transparent: true, alphaTest: 0.04 }), 'ringicon'); iconM.onBeforeCompile = ((prev) => (sh: Parameters<NonNullable<THREE.Material['onBeforeCompile']>>[0], r: THREE.WebGLRenderer) => { prev?.call(iconM, sh, r); sh.vertexShader = 'attribute vec2 uvOff;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = vMapUv * vec2(0.25, 0.5) + uvOff;'); })(iconM.onBeforeCompile); iconM.customProgramCacheKey = () => 'bendringicon-uv';
  const iconMesh = new THREE.InstancedMesh(qg, iconM, N); iconMesh.name = 'ring-icons'; iconMesh.renderOrder = 2;
  const shellM = bend(new THREE.MeshPhongMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, shininess: 120, specular: '#ffffff', depthWrite: false }), 'ringshell'); const shells = new THREE.InstancedMesh(new THREE.SphereGeometry(R, 22, 14), shellM, N); shells.name = 'ring-shells'; shells.renderOrder = 3; shells.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
  const stand = new THREE.InstancedMesh(new THREE.LatheGeometry([[0.001, 0], [0.5, 0], [0.5, 0.1], [0.3, 0.2], [0.22, 0.42], [0.46, 0.6], [0.001, 0.62]].map(([x, y]) => new THREE.Vector2(x, y)), 14), bend(new THREE.MeshPhongMaterial({ color: '#d9ad4b', shininess: 60, specular: '#fff2c0' }), 'ringstand'), N); stand.name = 'ring-stands';
  for (const m of [iconMesh, shells, stand]) { m.frustumCulled = false; m.count = 0; group.add(m); }
  const tint = Object.fromEntries(SATURN_GENRES_LOCAL.map((g) => [g.id, new THREE.Color(g.tint)])); const M = new THREE.Matrix4(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), ID = new THREE.Quaternion(), Q = new THREE.Quaternion(); const GI = new Map(SATURN_GENRES_LOCAL.map((g, i) => [g.id as string, i]));
  const posOf = (p: Player, k: number) => { const a = slotWorldAngle(p, k), q = ringPoint(a); return { x: q.x, y: PLATE_TOP + OY, z: q.z }; };
  return {
    group, posOf, iconOf: (k) => icons[k],
    update(p, camera, time, reduced) {
      let n = 0; const up = new THREE.Vector3(0, 1, 0);
      for (let k = 0; k < N; k++) {
        const s = p.slots[k]; if (!s.orb || s.state === 'empty') continue; if (bound[k] !== s.orb.workId) bind(k, s.orb);
        const a = slotWorldAngle(p, k), q0 = ringPoint(a); const q = { x: q0.x, z: q0.z }; if (s.state === 'playing') { /* the playing orb comes a little toward the viewer */ const dx = camera.position.x - q.x, dz = camera.position.z - q.z, dl = Math.hypot(dx, dz) || 1, mv = reduced ? 1.1 : 1.1 * Math.min(1, s.t / 0.6); q.x += (dx / dl) * mv; q.z += (dz / dl) * mv; } const al = s.alpha; const playing = s.state === 'playing'; const lift = playing ? 0.35 + (reduced ? 0 : Math.sin(time * 2.2) * 0.04) : (reduced ? 0 : Math.sin(time * 1.4 + k) * 0.04); const sc = (0.45 + 0.55 * al) * (playing ? 1.14 : 1);
        Q.setFromAxisAngle(up, -a); M.compose(P.set(q.x, PLATE_TOP, q.z), Q, Sc.set(1, 1, 1)); stand.setMatrixAt(n, M);
        const y = PLATE_TOP + OY + lift; M.compose(P.set(q.x, y, q.z), ID, Sc.set(sc, sc, sc)); shells.setMatrixAt(n, M); shells.setColorAt(n, tint[s.orb.genre] ?? tint.murmur);
        M.compose(P.set(q.x, y, q.z), camera.quaternion, Sc.set(R * 1.9 * sc, R * 1.9 * sc, 1)); iconMesh.setMatrixAt(n, M); const gi = k; uvOff.setXY(n, (gi % 4) * 0.25, 0.5 - Math.floor(gi / 4) * 0.5); n++;
      }
      for (const m of [iconMesh, shells, stand]) { m.count = n; m.instanceMatrix.needsUpdate = true; } uvOff.needsUpdate = true; if (shells.instanceColor) shells.instanceColor.needsUpdate = true;
      void NEEDLE;
    },
    dispose() { for (const m of [iconMesh, shells, stand]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } atex.dispose(); },
  };
}
