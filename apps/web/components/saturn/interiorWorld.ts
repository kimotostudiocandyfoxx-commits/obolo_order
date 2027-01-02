// The My Record house INTERIOR scene (owner-approved concept saturnIN1): a tall round honey-wood room, a brass axle, ONE long helix lane (dusty-plum vinyl groove, brass rails) winding up to a scalloped brass-horn ceiling.
// The member's OWN voices stand on it as pearl glass orbs on brass pedestals, newest at the bottom. Only a window of orbs and of helix turns is ever drawn: ~25 draws, < 40k triangles, however many voices there are.
import * as THREE from 'three';
import { SATURN_BASE } from '@/lib/saturn/trike';
import { IN, TURN, angleAt, cameraFor, heightAt, lanePoint, orbCentre, roomHeight, visibleRange, type OwnVoice } from '@/lib/saturnplay/interiorLayout';
import { SATURN_GENRES_LOCAL } from '@/lib/saturnplay/config';
import { rng } from './paint';

const MAXV = 26, SEG = 48, ORB_SC = 1.2, FLOOR_Y = -1.05, TWO_PI = Math.PI * 2;
const C = { honey: '#d9a566', honeyD: '#bf8a4c', honeyL: '#ecc48a', brass: '#c9a24e', brassL: '#e8cd86', plum: '#8c6a8e', plumD: '#6f5273', cream: '#fff4e0' };
/** the door is in the wall straight out from the porch (the bike starts there) */
export const DOOR_ANGLE = IN.a0 + IN.doorS * TURN;
const cv = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!]; };
const tex = (c: HTMLCanvasElement, repeat = false): THREE.CanvasTexture => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

/** wall: vertical planks, round windows, wall lamps, a shelf with a plant; the canvas covers 2*PI*wallR x 20 units and repeats upwards */
function wallTexture(): THREE.CanvasTexture {
  const [c, g] = cv(2048, 1024); const r = rng(7); g.fillStyle = C.honey; g.fillRect(0, 0, 2048, 1024);
  for (let i = 0; i < 32; i++) { const x = i * 64; g.fillStyle = i % 2 ? '#d4a05e' : '#deae72'; g.fillRect(x, 0, 64, 1024); g.fillStyle = 'rgba(120,76,36,0.22)'; g.fillRect(x, 0, 2, 1024); for (let k = 0; k < 7; k++) { g.fillStyle = `rgba(150,100,50,${0.05 + r() * 0.07})`; g.fillRect(x + 6 + r() * 50, r() * 1024, 1 + r() * 2, 30 + r() * 140); } }
  for (let b = 0; b < 4; b++) { g.fillStyle = 'rgba(120,76,36,0.28)'; g.fillRect(0, b * 256 + 124, 2048, 5); }
  const win = (cx: number, cy: number) => { // a round window: brass ring, pale sky, a soft cloud
    g.save(); g.translate(cx, cy); g.scale(1, 1.62); const gr = g.createLinearGradient(0, -50, 0, 50); gr.addColorStop(0, '#cfe3f3'); gr.addColorStop(1, '#fbe7d0'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 50, 0, TWO_PI); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(-12, 8, 13, 0, TWO_PI); g.arc(6, 4, 17, 0, TWO_PI); g.arc(24, 10, 11, 0, TWO_PI); g.fill();
    g.lineWidth = 9; g.strokeStyle = C.brass; g.beginPath(); g.arc(0, 0, 54, 0, TWO_PI); g.stroke(); g.lineWidth = 3; g.strokeStyle = C.brassL; g.beginPath(); g.arc(0, 0, 58, 0, TWO_PI); g.stroke(); g.restore();
  };
  const lamp = (cx: number, cy: number) => { /* a small brass wall lamp: bracket, shade ring and a flat cream disc (no baked glow: the real lamp light is the room's point light) */ g.fillStyle = C.brass; g.fillRect(cx - 5, cy - 8, 10, 40); g.fillStyle = '#fff1c4'; g.beginPath(); g.arc(cx, cy - 20, 20, 0, TWO_PI); g.fill(); g.lineWidth = 6; g.strokeStyle = C.brass; g.stroke(); g.lineWidth = 2; g.strokeStyle = C.brassL; g.beginPath(); g.arc(cx, cy - 20, 13, 0, TWO_PI); g.stroke(); };
  const plant = (cx: number, cy: number) => { g.fillStyle = C.honeyD; g.fillRect(cx - 120, cy, 240, 14); g.fillStyle = '#b97a64'; g.beginPath(); g.moveTo(cx - 26, cy); g.lineTo(cx + 26, cy); g.lineTo(cx + 18, cy - 44); g.lineTo(cx - 18, cy - 44); g.fill(); g.fillStyle = '#8fb083'; for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + (k - 4) * 0.34; g.beginPath(); g.ellipse(cx + Math.cos(a) * 40, cy - 44 + Math.sin(a) * 52, 15, 40, a + Math.PI / 2, 0, TWO_PI); g.fill(); } };
  for (let k = 0; k < 3; k++) { win(256 + k * 683, 330); lamp(256 + k * 683 + 341, 560); plant(256 + k * 683 + 170, 900); }
  return tex(c, true);
}
/** helix lane: dusty-plum vinyl; grooves run ALONG it (vertical lines in the canvas), with pale speckles and a soft sheen band so that scrolling the offset reads as the record turning */
function laneTexture(): THREE.CanvasTexture {
  const [c, g] = cv(256, 512); const r = rng(11); g.fillStyle = C.plum; g.fillRect(0, 0, 256, 512);
  for (let x = 6; x < 250; x += 3.4) { g.fillStyle = `rgba(${r() < 0.5 ? '70,44,80' : '178,150,190'},${0.14 + r() * 0.14})`; g.fillRect(x, 0, 1.2, 512); }
  for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(255,244,226,${0.1 + r() * 0.2})`; g.fillRect(10 + r() * 236, r() * 512, 1 + r() * 2, 4 + r() * 16); }
  const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,240,255,0.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 512);
  g.fillStyle = 'rgba(232,205,134,0.55)'; g.fillRect(0, 0, 8, 512); g.fillRect(248, 0, 8, 512);
  return tex(c, true);
}
function floorTexture(): THREE.CanvasTexture {
  const [c, g] = cv(768, 768); g.fillStyle = C.plumD; g.fillRect(0, 0, 768, 768); for (let rr = 40; rr < 384; rr += 5) { g.strokeStyle = `rgba(${rr % 10 ? '190,160,200' : '60,40,70'},0.2)`; g.lineWidth = 1.2; g.beginPath(); g.arc(384, 384, rr, 0, TWO_PI); g.stroke(); }
  g.fillStyle = C.brass; g.beginPath(); g.arc(384, 384, 36, 0, TWO_PI); g.fill(); g.fillStyle = C.cream; g.beginPath(); g.arc(384, 384, 20, 0, TWO_PI); g.fill(); return tex(c);
}
function doorTexture(): THREE.CanvasTexture {
  const [c, g] = cv(256, 400); g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(0, 0, 256, 400);
  const path = () => { g.beginPath(); g.moveTo(14, 400); g.lineTo(14, 128); g.arc(128, 128, 114, Math.PI, 0); g.lineTo(242, 400); g.closePath(); };
  path(); g.fillStyle = C.brass; g.fill(); g.save(); g.translate(128, 200); g.scale(0.88, 0.9); g.translate(-128, -200); path(); g.fillStyle = '#c98f58'; g.fill(); g.restore();
  g.strokeStyle = 'rgba(110,70,34,0.5)'; g.lineWidth = 3; for (let x = 52; x < 210; x += 38) { g.beginPath(); g.moveTo(x, 70); g.lineTo(x, 392); g.stroke(); }
  g.fillStyle = C.brassL; g.beginPath(); g.arc(196, 260, 10, 0, TWO_PI); g.fill(); g.fillStyle = C.cream; g.beginPath(); g.arc(128, 100, 30, 0, TWO_PI); g.fill(); g.lineWidth = 6; g.strokeStyle = C.brass; g.stroke(); // a round peephole
  return tex(c);
}
/** 8 soft genre marks on a 4x2 atlas (no emoji, no glow): a disc in the genre colour with a simple cream figure */
export function markAtlas(): THREE.CanvasTexture {
  const [c, g] = cv(512, 256);
  SATURN_GENRES_LOCAL.forEach((ge, i) => {
    const cx = (i % 4) * 128 + 64, cy = Math.floor(i / 4) * 128 + 64; g.fillStyle = ge.hex; g.beginPath(); g.arc(cx, cy, 58, 0, TWO_PI); g.fill(); g.lineWidth = 6; g.strokeStyle = C.brass; g.stroke(); g.fillStyle = 'rgba(255,250,236,0.95)'; g.strokeStyle = 'rgba(255,250,236,0.95)'; g.lineWidth = 7; g.lineCap = 'round';
    switch (ge.id) {
      case 'food': g.beginPath(); g.arc(cx, cy - 2, 26, 0, Math.PI); g.fill(); g.beginPath(); g.moveTo(cx - 30, cy - 2); g.lineTo(cx + 30, cy - 2); g.stroke(); break;
      case 'pet': g.beginPath(); g.ellipse(cx, cy + 12, 17, 14, 0, 0, TWO_PI); g.fill(); for (const [dx, dy] of [[-22, -8], [-8, -22], [8, -22], [22, -8]]) { g.beginPath(); g.arc(cx + dx, cy + dy, 7, 0, TWO_PI); g.fill(); } break;
      case 'vent': g.beginPath(); g.arc(cx - 14, cy + 4, 16, 0, TWO_PI); g.arc(cx + 6, cy - 8, 20, 0, TWO_PI); g.arc(cx + 22, cy + 6, 14, 0, TWO_PI); g.fill(); g.fillRect(cx - 22, cy + 4, 56, 16); break;
      case 'retire': g.beginPath(); g.ellipse(cx, cy, 14, 30, Math.PI / 4, 0, TWO_PI); g.fill(); g.beginPath(); g.moveTo(cx - 22, cy + 22); g.lineTo(cx + 12, cy - 12); g.stroke(); break;
      case 'fan': g.beginPath(); g.moveTo(cx, cy + 26); g.bezierCurveTo(cx - 44, cy - 6, cx - 18, cy - 38, cx, cy - 14); g.bezierCurveTo(cx + 18, cy - 38, cx + 44, cy - 6, cx, cy + 26); g.fill(); break;
      case 'game': g.beginPath(); g.roundRect(cx - 34, cy - 18, 68, 38, 16); g.fill(); g.strokeStyle = ge.hex; g.lineWidth = 6; g.beginPath(); g.moveTo(cx - 20, cy); g.lineTo(cx - 8, cy); g.moveTo(cx - 14, cy - 6); g.lineTo(cx - 14, cy + 6); g.stroke(); g.fillStyle = ge.hex; g.beginPath(); g.arc(cx + 16, cy - 2, 4, 0, TWO_PI); g.arc(cx + 24, cy + 6, 4, 0, TWO_PI); g.fill(); break;
      case 'murmur': g.beginPath(); g.roundRect(cx - 30, cy - 24, 60, 40, 16); g.fill(); g.beginPath(); g.moveTo(cx - 10, cy + 14); g.lineTo(cx - 18, cy + 30); g.lineTo(cx + 6, cy + 14); g.fill(); g.fillStyle = ge.hex; for (const dx of [-14, 0, 14]) { g.beginPath(); g.arc(cx + dx, cy - 4, 4, 0, TWO_PI); g.fill(); } break;
      default: for (let k = 0; k < 4; k++) { const hh = [14, 30, 22, 36][k]; g.fillRect(cx - 28 + k * 16, cy - hh / 2, 8, hh); } // voiceplay: little voice bars
    }
  });
  return tex(c);
}

/** a quad strip between two polylines (double sided, uv = across / along) */
function strip(a: THREE.Vector3[], b: THREE.Vector3[], v0: number, vStep: number): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let s = 0; s < a.length; s++) { pos.push(a[s].x, a[s].y, a[s].z, b[s].x, b[s].y, b[s].z); uv.push(0, v0 + s * vStep, 1, v0 + s * vStep); if (s) { const k = (s - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); return geo;
}
const merge = (gs: THREE.BufferGeometry[]): THREE.BufferGeometry => { const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = []; let o = 0; for (const g of gs) { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(u.getX(i), u.getY(i)); } for (const i of g.index!.array) idx.push(i + o); o += p.count; g.dispose(); } const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); m.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); m.setIndex(idx); return m; };

export type InteriorWorld = {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera;
  /** one frame: scroll position (continuous), time (s), the lift 0..1 of each lifted orb, reduced motion */
  update(s: number, thc: number, t: number, lifts: ReadonlyMap<number, number>, reduced: boolean): void;
  projectPoint(x: number, y: number, z: number, w: number, h: number): { x: number; y: number; ok: boolean };
  /** the orb's screen position for a viewport, and whether it is drawn / in front */
  project(i: number, w: number, h: number, lift?: number, up?: number): { x: number; y: number; ok: boolean };
  /** the plaque anchor at the lane edge */
  projectEdge(i: number, w: number, h: number): { x: number; y: number; ok: boolean };
  setIcon(c: HTMLCanvasElement): void; setIconTint(hex: string): void; resize(w: number, h: number): void; drawn(): [number, number]; dispose(): void;
};

export function createInteriorWorld(voices: readonly OwnVoice[]): InteriorWorld {
  const n = voices.length, nn = Math.max(n, 7), H = roomHeight(nn) + 2;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#e9c690'); scene.fog = new THREE.Fog('#e3bc83', 36, 95);
  const camera = new THREE.PerspectiveCamera(IN.fov, 0.46, 0.3, 180); const toDispose: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T): T => { toDispose.push(x); return x; };
  scene.add(new THREE.HemisphereLight('#fff1d8', '#d0a07a', 1.45)); const sun = new THREE.DirectionalLight('#fff0d0', 1.1); sun.position.set(-4, 14, 6); scene.add(sun); const lamp = new THREE.PointLight('#ffe2a8', 24, 22, 1.6); scene.add(lamp);
  // wall, axle, floor, door, ceiling horn
  const wt = keep(wallTexture()); wt.repeat.set(1, H / 40); const wallMat = new THREE.MeshLambertMaterial({ map: wt, side: THREE.BackSide }); const wall = new THREE.Mesh(keep(new THREE.CylinderGeometry(IN.wallR, IN.wallR, H + 2, 96, 1, true)), wallMat); wall.position.y = H / 2 - 0.5; wall.name = 'wall'; scene.add(wall);
  const brassM = keep(new THREE.MeshPhongMaterial({ color: C.brass, shininess: 60, specular: '#fff2c0' })); const axle = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.5, 0.58, H + 2, 20)), brassM); axle.position.y = H / 2 - 0.5; axle.name = 'axle'; scene.add(axle);
  const floorMat = new THREE.MeshLambertMaterial({ map: keep(floorTexture()) }); const floor = new THREE.Mesh(keep(new THREE.CircleGeometry(IN.wallR, 56)), floorMat); floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR_Y; floor.name = 'floor'; scene.add(floor);
  /* the painted room (saturnVQin1 wall with the portholes / shelf / lamps, saturnVQin2 honey planks): swapped in when loaded, the canvas textures stay as the fallback. The wall image repeats 6 x round (mirrored: seamless) and every ~11 u upwards. */
  { const loader = new THREE.TextureLoader(); const fin = (t: THREE.Texture) => { t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 4; toDispose.push(t); return t; };
    loader.load(`${SATURN_BASE}/interior-wall.webp`, (t) => { fin(t); const tw = (2 * Math.PI * IN.wallR) / 6; t.repeat.set(6, (H + 2) / (tw / (1024 / 590))); wallMat.map = t; wallMat.needsUpdate = true; });
    loader.load(`${SATURN_BASE}/interior-floor.webp`, (t) => { fin(t); t.repeat.set(5, 5); floorMat.map = t; floorMat.needsUpdate = true; }); }
  const door = new THREE.Mesh(keep(new THREE.PlaneGeometry(4.6, 7.0)), new THREE.MeshBasicMaterial({ map: keep(doorTexture()), transparent: true, alphaTest: 0.05 })); door.position.set(Math.cos(DOOR_ANGLE) * (IN.wallR - 0.06), FLOOR_Y + 3.5, Math.sin(DOOR_ANGLE) * (IN.wallR - 0.06)); door.lookAt(0, FLOOR_Y + 3.5, 0); door.name = 'door'; scene.add(door);
  { const rings = 9, seg = 96, pos: number[] = [], idx: number[] = []; const y0 = H - 0.5, y1 = H + 4.5; for (let j = 0; j <= rings; j++) { const q = j / rings; for (let s = 0; s < seg; s++) { const a = (s / seg) * TWO_PI, rr = (IN.wallR * (1 - q * 0.88)) * (1 + 0.07 * Math.cos(a * 8) * (1 - q * 0.6)); pos.push(Math.cos(a) * rr, y0 + (y1 - y0) * Math.pow(q, 0.8), Math.sin(a) * rr); } } for (let j = 0; j < rings; j++) for (let s = 0; s < seg; s++) { const a = j * seg + s, b = j * seg + ((s + 1) % seg); idx.push(a, b, a + seg, b, b + seg, a + seg); }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const horn = new THREE.Mesh(g, new THREE.MeshPhongMaterial({ color: '#d8b25c', shininess: 70, specular: '#fff2c0', side: THREE.DoubleSide })); horn.name = 'horn'; scene.add(horn); }
  // helix: one chunk per turn, built when first needed (3 meshes: groove top, wood sides/underside, brass rails)
  const lt = keep(laneTexture()); const laneM = new THREE.MeshLambertMaterial({ map: lt, side: THREE.DoubleSide }); const woodM = new THREE.MeshLambertMaterial({ color: '#e0b176', side: THREE.DoubleSide }); const railM = new THREE.MeshPhongMaterial({ color: C.brass, shininess: 55, specular: '#fff2c0', side: THREE.DoubleSide });
  const chunks = new Map<number, THREE.Group>(); const nChunks = Math.ceil(nn / IN.perTurn) + 2; /* chunk k covers indices k*perTurn .. (k+1)*perTurn; k = -1 is the porch at the door */ const r0 = IN.laneR - IN.laneW / 2, r1 = IN.laneR + IN.laneW / 2;
  const buildChunk = (k: number): THREE.Group => {
    const at = (s: number, r: number, dy = 0) => { const i = (k * IN.perTurn) + (s / SEG) * IN.perTurn; const a = angleAt(i); return new THREE.Vector3(Math.cos(a) * r, heightAt(i) + dy, Math.sin(a) * r); };
    const S = Array.from({ length: SEG + 1 }, (_, s) => s); const col = (r: number, dy: number) => S.map((s) => at(s, r, dy)); const v0 = k * SEG * 0.2, vs = 0.2; const T = 0.22;
    const top = strip(col(r0, 0), col(r1, 0), v0, vs); const wood = merge([strip(col(r0, -T), col(r1, -T), 0, 1), strip(col(r1, 0), col(r1, -T), 0, 1), strip(col(r0, 0), col(r0, -T), 0, 1)]);
    const rails = merge([strip(col(r1, 0.46), col(r1, 0), 0, 1), strip(col(r1 + 0.1, 0.46), col(r1 + 0.1, 0), 0, 1), strip(col(r1, 0.46), col(r1 + 0.1, 0.46), 0, 1), strip(col(r0, 0.3), col(r0, 0), 0, 1), strip(col(r0 - 0.08, 0.3), col(r0 - 0.08, 0), 0, 1), strip(col(r0, 0.3), col(r0 - 0.08, 0.3), 0, 1)]);
    const grp = new THREE.Group(); for (const [g, m, nm] of [[top, laneM, 'lane'], [wood, woodM, 'laneWood'], [rails, railM, 'rails']] as const) { const mesh = new THREE.Mesh(keep(g), m); mesh.name = nm; grp.add(mesh); } return grp;
  };
  // orbs
  const lathe = keep(new THREE.LatheGeometry([[0.001, 0], [0.55, 0], [0.55, 0.12], [0.34, 0.22], [0.24, 0.42], [0.3, 0.52], [0.52, 0.64], [0.5, 0.7], [0.001, 0.7]].map(([x, y]) => new THREE.Vector2(x, y)), 18));
  const ped = new THREE.InstancedMesh(lathe, brassM, MAXV); ped.name = 'pedestals'; const shellG = keep(new THREE.SphereGeometry(IN.orbD / 2, 22, 14));
  const shellM = new THREE.MeshPhongMaterial({ color: '#ffffff', transparent: true, opacity: 0.36, shininess: 120, specular: '#ffffff', depthWrite: false }); const shells = new THREE.InstancedMesh(shellG, shellM, MAXV); shells.name = 'shells'; shells.renderOrder = 3;
  const quad = keep(new THREE.PlaneGeometry(1, 1)); const iconM = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.04 }); const icons = new THREE.InstancedMesh(quad, iconM, MAXV); icons.name = 'icons'; icons.renderOrder = 2;
  const atlas = keep(markAtlas()); const markM = new THREE.MeshBasicMaterial({ map: atlas, transparent: true, alphaTest: 0.04 }); const uvOff = new THREE.InstancedBufferAttribute(new Float32Array(MAXV * 2), 2); const marks = new THREE.InstancedMesh(quad.clone(), markM, MAXV); marks.geometry.setAttribute('uvOff', uvOff); marks.name = 'marks';
  markM.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute vec2 uvOff;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = vMapUv * vec2(0.25, 0.5) + uvOff;'); };
  for (const m of [ped, shells, icons, marks]) { m.frustumCulled = false; m.count = 0; scene.add(m); } shells.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXV * 3), 3);
  const GI = new Map(SATURN_GENRES_LOCAL.map((g, i) => [g.id as string, i])); const tint = SATURN_GENRES_LOCAL.map((g) => new THREE.Color(g.tint)); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(); const ID = new THREE.Quaternion();
  let lo = 0, hi = -1, dpr = 1; let curF = 0;
  const update: InteriorWorld["update"] = (s, thc, t, lifts, reduced) => {
    curF = s; const cam = cameraFor(s, thc); camera.position.set(cam.pos.x, cam.pos.y, cam.pos.z); camera.lookAt(cam.look.x, cam.look.y, cam.look.z); lamp.position.set(cam.pos.x * 0.5, cam.pos.y + 1.5, cam.pos.z * 0.5);
    lt.offset.y = reduced ? 0 : -t * 0.03; // the lane turns very slowly
    const kLo = Math.max(-1, Math.floor((s - 8) / IN.perTurn)), kHi = Math.min(nChunks - 1, Math.floor((s + 17) / IN.perTurn));
    for (let k = kLo; k <= kHi; k++) if (!chunks.has(k)) { const g = buildChunk(k); chunks.set(k, g); scene.add(g); } for (const [k, g] of chunks) g.visible = k >= kLo && k <= kHi;
    [lo, hi] = visibleRange(s, n); const cnt = Math.max(0, hi - lo + 1); for (const m of [ped, shells, icons, marks]) m.count = cnt;
    for (let q = 0; q < cnt; q++) {
      const i = lo + q, c = orbCentre(i), lift = lifts.get(i) ?? 0, bob = reduced ? 0 : Math.sin(t * 1.3 + i * 1.7) * 0.05, a = angleAt(i), sc = 1 + 0.18 * lift;
      Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a); M.compose(P.set(c.x, c.y - IN.orbY, c.z), Q, Sc.set(ORB_SC, ORB_SC, ORB_SC)); ped.setMatrixAt(q, M);
      const oy = c.y + bob + lift * 1.0; M.compose(P.set(c.x, oy, c.z), ID, Sc.set(sc, sc, sc)); shells.setMatrixAt(q, M);
      M.compose(P.set(c.x, oy, c.z), camera.quaternion, Sc.set(1.02 * sc, 1.02 * sc, 1)); icons.setMatrixAt(q, M);
      const dx = camera.position.x - c.x, dz = camera.position.z - c.z, dl = Math.hypot(dx, dz) || 1; M.compose(P.set(c.x + (dx / dl) * 0.42, c.y - IN.orbY + 0.46, c.z + (dz / dl) * 0.42), camera.quaternion, Sc.set(0.44, 0.44, 1)); marks.setMatrixAt(q, M);
      const gi = GI.get(voices[i].genre) ?? 0; uvOff.setXY(q, (gi % 4) * 0.25, 0.5 - Math.floor(gi / 4) * 0.5); shells.setColorAt(q, tint[gi]);
    }
    for (const m of [ped, shells, icons, marks]) m.instanceMatrix.needsUpdate = true; uvOff.needsUpdate = true; if (shells.instanceColor) shells.instanceColor.needsUpdate = true;
  };
  const proj = (v: THREE.Vector3, w: number, h: number) => { camera.updateMatrixWorld(); const q = v.clone().project(camera); return { x: (q.x * 0.5 + 0.5) * w, y: (-q.y * 0.5 + 0.5) * h, ok: q.z < 1 && q.z > -1 }; };
  return {
    scene, camera, update,
    project(i, w, h, lift = 0, up = 0) { const c = orbCentre(i); return proj(new THREE.Vector3(c.x, c.y + lift * 1.0 + up, c.z), w, h); },
    projectPoint(x, y, z, w, h) { return proj(new THREE.Vector3(x, y, z), w, h); },
    projectEdge(i, w, h) { const p = lanePoint(i, r1 + 0.1); return proj(new THREE.Vector3(p.x, p.y + 1.4, p.z), w, h); },
    setIcon(c) { const t = keep(tex(c)); iconM.map = t; iconM.needsUpdate = true; }, setIconTint(hex) { iconM.color.set(hex); },
    resize(w, h) { camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); void dpr; void curF; },
    drawn: () => [lo, hi], dispose() { for (const d of toDispose) d.dispose(); },
  };
}
export { TURN };
