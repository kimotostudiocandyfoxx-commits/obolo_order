// OrbField (SATURN-DESIGN A4, d3): every visible ボイス玉 in 4 instanced draws: pearly glass shells, the poster's avatar-head icons (camera-facing sprites INSIDE the shell, one atlas), brass stands, soft shadow blobs.
// No bloom, no post-process. The icon atlas is 16 cells x 128 px; a cell is filled with the member-colour silhouette at once and replaced by the device-baked avatarThumb(spec, 128, {framing:'head'}) when it arrives.
import * as THREE from 'three';
import { SATURN_BASE } from '@/lib/saturn/trike';
import { avatarThumb } from '@/lib/avatar/thumb';
import { MEMBER_COLORS } from '@/lib/planet/memberColor';
import { genreOf } from '@/lib/saturnplay/config';
import type { OrbPlan } from '@/lib/saturnplay/orbPlan';
import { orbWorld } from '@/lib/saturnplay/orbPlan';
import type { Orb } from '@/lib/saturnplay/types';
import { BEND, bend, bendY } from '@/components/meadow/look';
import { blobTexture, drawSilhouette } from './paint';

const CELL = 128, GRID = 4, MAXO = 16;
export type OrbItem = { orb: Orb; lane: number; state: string; w: { x: number; y: number; z: number; scale: number; alpha: number } };
export type OrbField = { group: THREE.Group; update(plan: OrbPlan, time: number): void; /** the course race feeds its own placed orbs (world positions from lib/saturnplay/course/orbPlan) */ updateItems(items: OrbItem[]): void; /** screen-space hit: nearest orb (workId) within px of (sx, sy) */ pick(cam: THREE.Camera, sx: number, sy: number, w: number, h: number, px: number): { workId: string; lane: number } | null; iconOf(orb: Orb): HTMLCanvasElement; stats(): { visible: number; baked: number; pending: number }; dispose(): void };

export function createOrbField(o: { /** false = orbs in the air (no brass stand, no shadow on the record) */ stands?: boolean } = {}): OrbField {
  const group = new THREE.Group(); group.name = 'orbField';
  // atlas
  const atlas = document.createElement('canvas'); atlas.width = atlas.height = CELL * GRID; const ag = atlas.getContext('2d')!;
  const atex = new THREE.CanvasTexture(atlas); atex.colorSpace = THREE.SRGBColorSpace; atex.anisotropy = 4;
  const cellOf = new Map<string, number>(); const lastUse = new Map<string, number>(); const free: number[] = Array.from({ length: GRID * GRID }, (_, i) => i); const icons = new Map<string, HTMLCanvasElement>(); let baked = 0, pending = 0; let frame = 0;
  const claim = (orb: Orb): number => {
    const k = orb.workId; const got = cellOf.get(k); if (got !== undefined) { lastUse.set(k, frame); return got; }
    let cell = free.pop(); if (cell === undefined) { let oldest = '', t = Infinity; for (const [id, u] of lastUse) if (u < t) { t = u; oldest = id; } cell = cellOf.get(oldest)!; cellOf.delete(oldest); lastUse.delete(oldest); icons.delete(oldest); }
    cellOf.set(k, cell); lastUse.set(k, frame);
    const hex = orb.author.avatarSpec ? MEMBER_COLORS[orb.author.avatarSpec.colour].hex : '#d7c8ee'; const x = (cell % GRID) * CELL, y = Math.floor(cell / GRID) * CELL;
    ag.clearRect(x, y, CELL, CELL); drawSilhouette(ag, x, y, CELL, hex); atex.needsUpdate = true;
    const ic = document.createElement('canvas'); ic.width = ic.height = 128; ic.getContext('2d')!.drawImage(atlas, x, y, CELL, CELL, 0, 0, 128, 128); icons.set(k, ic);
    if (orb.author.avatarSpec) { pending++; void avatarThumb(orb.author.avatarSpec, CELL, { framing: 'head' }).then((bm) => { if (cellOf.get(k) !== cell) return; ag.clearRect(x, y, CELL, CELL); ag.drawImage(bm, x, y, CELL, CELL); atex.needsUpdate = true; const c2 = icons.get(k); if (c2) { const g2 = c2.getContext('2d')!; g2.clearRect(0, 0, 128, 128); g2.drawImage(bm, 0, 0, 128, 128); } baked++; }).catch(() => { /* no GL / asset: the silhouette stays */ }).finally(() => { pending--; }); }
    return cell;
  };
  // shells (outer pearl glass; the inner icon sprite is drawn before, the shell after, depthWrite off)
  const shellGeo = new THREE.SphereGeometry(0.5, 18, 12);
  const shellMat = new THREE.MeshPhongMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, shininess: 120, specular: 0xffffff, depthWrite: false, side: THREE.FrontSide });
  const shells = new THREE.InstancedMesh(shellGeo, bend(shellMat, 'orb'), MAXO); shells.renderOrder = 3; shells.frustumCulled = false; shells.count = 0;
  shells.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXO * 3).fill(1), 3);
  // icon sprites: billboards inside the shell
  const quad = new THREE.PlaneGeometry(1, 1); const aCell = new THREE.InstancedBufferAttribute(new Float32Array(MAXO), 1), aAlpha = new THREE.InstancedBufferAttribute(new Float32Array(MAXO), 1); quad.setAttribute('aCell', aCell); quad.setAttribute('aAlpha', aAlpha);
  const iconMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: atex }, uBend: BEND.uBend, uFocus: BEND.uFocus }, vertexShader: `uniform float uBend; uniform vec2 uFocus; attribute float aCell; attribute float aAlpha; varying vec2 vUv; varying vec2 vL; varying float vA;
    void main(){ vL = position.xy; float col = mod(aCell, ${GRID}.0); float row = floor(aCell / ${GRID}.0); vUv = (vec2(col, ${GRID - 1}.0 - row) + uv) / ${GRID}.0; vA = aAlpha;
      vec4 c = modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.); vec2 bd = c.xz - uFocus; c.y -= uBend * dot(bd, bd); float s = length(instanceMatrix[0].xyz); vec4 mv = viewMatrix * c; mv.xy += position.xy * s; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec2 vL; varying float vA; void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb, t.a * vA * smoothstep(0.5, 0.45, length(vL))); /* a round portrait: the square edge of the picture showed inside the pearl */ }` });
  const icon = new THREE.InstancedMesh(quad, iconMat, MAXO); icon.renderOrder = 2; icon.frustumCulled = false; icon.count = 0;
  // painted glass bubbles (saturnVQorb2, white keyed to alpha, 3 x 2 atlas): a billboard over the icon, bigger than the icon so the face stays readable; cell by genre colour
  const bubTex = new THREE.TextureLoader().load(`${SATURN_BASE}/orb-bubbles.webp`); bubTex.colorSpace = THREE.NoColorSpace;
  const bubQ = new THREE.PlaneGeometry(1, 1); const bCell = new THREE.InstancedBufferAttribute(new Float32Array(MAXO), 1), bAlpha = new THREE.InstancedBufferAttribute(new Float32Array(MAXO), 1); bubQ.setAttribute('aCell', bCell); bubQ.setAttribute('aAlpha', bAlpha);
  const bubMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: bubTex }, uBend: BEND.uBend, uFocus: BEND.uFocus }, vertexShader: `uniform float uBend; uniform vec2 uFocus; attribute float aCell; attribute float aAlpha; varying vec2 vUv; varying float vA;
    void main(){ float col = mod(aCell, 3.0); float row = floor(aCell / 3.0); vUv = (vec2(col, 1.0 - row) + uv) / vec2(3.0, 2.0); vA = aAlpha;
      vec4 c = modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.); vec2 bd = c.xz - uFocus; c.y -= uBend * dot(bd, bd); float s = length(instanceMatrix[0].xyz); vec4 mv = viewMatrix * c; mv.xy += position.xy * s; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vA; void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb, t.a * vA); }` });
  const bubbles = new THREE.InstancedMesh(bubQ, bubMat, MAXO); bubbles.renderOrder = 4; bubbles.frustumCulled = false; bubbles.count = 0; bubbles.name = 'orb-bubbles';
  const BUBBLE_OF_GENRE: Record<string, number> = { food: 3, pet: 3, vent: 5, retire: 4, fan: 1, game: 2, murmur: 0, voiceplay: 4 };
  // brass stands (lathe)
  const stand = new THREE.LatheGeometry([[0.0, 0], [0.34, 0], [0.34, 0.04], [0.26, 0.1], [0.14, 0.2], [0.1, 0.34], [0.2, 0.4], [0.0, 0.42]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
  const standMat = new THREE.MeshPhongMaterial({ color: 0xd9ad4b, shininess: 60, specular: 0xfff2c0 }); const stands = new THREE.InstancedMesh(stand, bend(standMat, 'orb'), MAXO); stands.frustumCulled = false; stands.count = 0; stands.renderOrder = 1;
  // shadow blobs
  const blobGeo = new THREE.PlaneGeometry(1, 1); blobGeo.rotateX(-Math.PI / 2); const blobMat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.8 }); const blobs = new THREE.InstancedMesh(blobGeo, bend(blobMat, 'orb'), MAXO); blobs.frustumCulled = false; blobs.count = 0; blobs.renderOrder = 0;
  group.add(blobs, stands, icon, shells, bubbles); if (o.stands === false) shells.visible = false; /* in the air the painted bubble alone is enough (one draw less) */
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), col = new THREE.Color();
  let hits: { workId: string; lane: number; x: number; y: number; z: number }[] = [];
  const render = (items: OrbItem[]) => {
    frame++; let n = 0; hits = [];
    for (const it of items) {
      if (it.state === 'gone' || n >= MAXO) continue; const w = it.w; if (w.alpha <= 0.01) continue;
      const cell = claim(it.orb); const tint = genreOf(it.orb.genre)?.tint ?? '#ffffff';
      const size = w.scale; pos.set(w.x, w.y, w.z); sc.set(size, size, size); m.compose(pos, q, sc); shells.setMatrixAt(n, m); sc.set(size * 1.08, size * 1.08, size * 1.08); m.compose(pos, q, sc); bubbles.setMatrixAt(n, m); bCell.setX(n, BUBBLE_OF_GENRE[it.orb.genre] ?? 0); bAlpha.setX(n, Math.min(1, w.alpha * 1.05)); sc.set(size, size, size); m.compose(pos, q, sc); col.set(tint); shells.setColorAt(n, col);
      sc.set(size * 0.9, size * 0.9, size * 0.9); m.compose(pos, q, sc); icon.setMatrixAt(n, m); aCell.setX(n, cell); aAlpha.setX(n, Math.min(1, w.alpha * 1.1));
      const k = Math.max(0.01, w.alpha); sc.set(k, k, k); pos.set(w.x, 0.3, w.z); m.compose(pos, q, sc); stands.setMatrixAt(n, m);
      sc.set(size * 1.2 * k, 1, size * 1.2 * k); m.compose(new THREE.Vector3(w.x, 0.32, w.z), q, sc); blobs.setMatrixAt(n, m);
      if (it.state === 'idle') hits.push({ workId: it.orb.workId, lane: it.lane, x: w.x, y: w.y + bendY(w.x, w.z), z: w.z });
      n++;
    }
    shells.count = icon.count = bubbles.count = n; stands.count = blobs.count = o.stands === false ? 0 : n; bubbles.instanceMatrix.needsUpdate = true; bCell.needsUpdate = bAlpha.needsUpdate = true;
    shells.instanceMatrix.needsUpdate = icon.instanceMatrix.needsUpdate = stands.instanceMatrix.needsUpdate = blobs.instanceMatrix.needsUpdate = true; if (shells.instanceColor) shells.instanceColor.needsUpdate = true; aCell.needsUpdate = aAlpha.needsUpdate = true;
  };
  return {
    group,
    update(plan, time) {
      const items: OrbItem[] = []; if (plan.plate) for (const r of plan.rows) for (const o of r.orbs) { if (o.state === 'gone') continue; items.push({ orb: o.orb, lane: o.lane, state: o.state, w: orbWorld(plan, r, o, time) }); }
      render(items);
    },
    updateItems(items) { render(items); },
    pick(cam, sx, sy, w, h, px) { let best: { workId: string; lane: number } | null = null, bd = px * px; const v = new THREE.Vector3(); for (const o of hits) { v.set(o.x, o.y, o.z).project(cam); if (v.z > 1) continue; const dx = (v.x * 0.5 + 0.5) * w - sx, dy = (-v.y * 0.5 + 0.5) * h - sy; const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = { workId: o.workId, lane: o.lane }; } } return best; },
    iconOf(orb) { claim(orb); return icons.get(orb.workId)!; },
    stats: () => ({ visible: shells.count, baked, pending }),
    dispose() { for (const o of [shells, icon, stands, blobs, bubbles]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } atex.dispose(); },
  };
}
