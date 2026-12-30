// The genre hall of a course's plaza (SATURN-EXPLORE-DESIGN 4.10, owner 2026-12-30): one small round building in the Tier A palette (cream, honey, brass, pink; no glow, no black outline) that GROWS in 8 stages by the number of works,
// additive pieces only (lib/saturnplay/explore/hall.ts). Stage 0 = the foundation plinth only (an empty or sleeping course). Procedural (merged vertex-coloured geometry), 2 draws (body, brass), < 4k triangles. Local frame: +z = the front (the door faces the parking ring), y up from the plaza floor.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bend } from '@/components/meadow/look';
import { HALL, piecesOf, type HallPiece, type HallStage } from '@/lib/saturnplay/explore/hall';

const cream = '#f3e8d2', stone = '#f2e6d0', honey = '#c9a85a', brass = '#d9ad4b', brass2 = '#f0cf7a', pink = '#f6b3c9', door = '#9a6a3c', glass = '#8fb2c8', dark = '#3b2c4d', pearl = '#fff6e6';
type Part = { g: THREE.BufferGeometry; brass?: boolean };
const col = (g: THREE.BufferGeometry, hex: THREE.ColorRepresentation) => { const k = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const plain = (g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n; };
const Y0 = 0.35; // the plinth top
/** the geometry of every piece (parts are tagged brass / body) */
function piece(name: HallPiece | 'foundation'): Part[] {
  const out: Part[] = []; const P = (g: THREE.BufferGeometry, hex: string, b = false) => out.push({ g: col(g, hex), brass: b });
  switch (name) {
    case 'foundation':
      P(new THREE.CylinderGeometry(HALL.footprint, HALL.footprint + 0.15, 0.35, 28).translate(0, 0.175, 0), cream); P(new THREE.TorusGeometry(HALL.footprint, 0.1, 6, 36).rotateX(Math.PI / 2).translate(0, 0.35, 0), brass, true); P(new THREE.CylinderGeometry(2.7, 2.7, 0.06, 24).translate(0, 0.38, 0), '#e9d9ad'); break;
    case 'cottage':
      P(new THREE.CylinderGeometry(1.9, 2.1, 2.4, 20).translate(0, Y0 + 1.2, 0), stone); P(new THREE.SphereGeometry(2.0, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1).translate(0, Y0 + 2.4, 0), honey); P(new THREE.TorusGeometry(1.98, 0.09, 5, 24).rotateX(Math.PI / 2).translate(0, Y0 + 2.4, 0), brass, true); break;
    case 'door':
      P(new THREE.BoxGeometry(0.95, 1.4, 0.3).translate(0, Y0 + 0.7, 2.02), door); P(new THREE.CylinderGeometry(0.475, 0.475, 0.3, 12, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI).translate(0, Y0 + 1.4, 2.02), door);
      for (const sx of [-1, 1]) P(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 12).rotateX(Math.PI / 2).rotateY(sx * 0.95).translate(Math.sin(sx * 0.95) * 1.98, Y0 + 1.5, Math.cos(sx * 0.95) * 1.98), glass);
      P(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 5).translate(1.6, Y0 + 1.3, 2.2), brass, true); P(new THREE.ConeGeometry(0.35, 0.7, 3).rotateZ(-Math.PI / 2).translate(1.95, Y0 + 2.4, 2.2), pink); break;
    case 'balcony-horn': {
      P(new THREE.TorusGeometry(2.3, 0.1, 5, 28).rotateX(Math.PI / 2).translate(0, Y0 + 1.9, 0), cream); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; P(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 5).translate(Math.sin(a) * 2.3, Y0 + 1.6, Math.cos(a) * 2.3), brass, true); }
      const neck = new THREE.CatmullRomCurve3([new THREE.Vector3(0, Y0 + 2.9, -0.3), new THREE.Vector3(0, Y0 + 3.9, -0.7), new THREE.Vector3(0, Y0 + 4.5, -1.4)]); P(new THREE.TubeGeometry(neck, 10, 0.14, 6), brass2, true);
      const prof: THREE.Vector2[] = []; for (let i = 0; i <= 8; i++) { const t = i / 8; prof.push(new THREE.Vector2(0.14 + 1.0 * Math.pow(t, 2.2), t * 1.5)); } const horn = new THREE.LatheGeometry(prof, 16); horn.rotateX(Math.PI / 2 - 0.5); horn.translate(0, Y0 + 4.5, -1.4); P(horn, '#e3b552', true); break; }
    case 'annex-left': case 'annex-right': { const sx = name === 'annex-left' ? -1 : 1; P(new THREE.CylinderGeometry(1.0, 1.1, 1.5, 14).translate(sx * 2.9, Y0 + 0.75, 0.9), cream); P(new THREE.SphereGeometry(1.05, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1).translate(sx * 2.9, Y0 + 1.5, 0.9), pink); P(new THREE.TorusGeometry(1.06, 0.06, 5, 16).rotateX(Math.PI / 2).translate(sx * 2.9, Y0 + 1.5, 0.9), brass, true); break; }
    case 'turntable-roof':
      P(new THREE.CylinderGeometry(2.4, 2.4, 0.2, 24).translate(0, Y0 + 3.0, 0), dark); P(new THREE.CylinderGeometry(0.9, 0.9, 0.05, 16).translate(0, Y0 + 3.13, 0), '#f1dfae');
      { const arm = new THREE.CatmullRomCurve3([new THREE.Vector3(2.2, Y0 + 3.2, -1.4), new THREE.Vector3(1.8, Y0 + 3.6, -0.4), new THREE.Vector3(0.9, Y0 + 3.5, 0.9)]); P(new THREE.TubeGeometry(arm, 10, 0.07, 5), brass2, true); P(new THREE.SphereGeometry(0.25, 8, 6).translate(2.2, Y0 + 3.3, -1.4), brass, true); } break;
    case 'lamp-posts':
      for (const a of [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4]) { const x = Math.sin(a) * 4.9, z = Math.cos(a) * 4.9; P(new THREE.CylinderGeometry(0.07, 0.11, 2.1, 6).translate(x, 1.05, z), brass, true); P(new THREE.SphereGeometry(0.3, 8, 6).translate(x, 2.25, z), pearl); } break;
    case 'spire':
      P(new THREE.CylinderGeometry(0.06, 0.1, 2.8, 6).translate(0, Y0 + 4.5, 0), brass2, true); P(new THREE.SphereGeometry(0.4, 10, 8).translate(0, Y0 + 6.0, 0), pearl);
      for (let k = 0; k < 12; k++) { const a0 = (k / 12) * Math.PI * 2, a1 = ((k + 0.7) / 12) * Math.PI * 2, am = (a0 + a1) / 2, R = 2.4, tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([Math.sin(a0) * R, Y0 + 3.45, Math.cos(a0) * R, Math.sin(a1) * R, Y0 + 3.45, Math.cos(a1) * R, Math.sin(am) * R, Y0 + 2.9, Math.cos(am) * R], 3)); tri.setIndex([0, 1, 2, 2, 1, 0]); tri.computeVertexNormals(); P(tri, ['#f9c6d6', '#fff4e0', '#cfc8e8', '#fff4e0'][k % 4]); } break;
  }
  return out;
}
export type Hall = { group: THREE.Group; setStage(s: HallStage): void; stage(): HallStage; dispose(): void };
/** the hall at a stage; `setStage` rebuilds the two merged meshes (cheap: a few k triangles) */
export function createHall(stage: HallStage = 0): Hall {
  const group = new THREE.Group(); group.name = 'hall'; let cur: HallStage = -1 as unknown as HallStage; let meshes: THREE.Mesh[] = [];
  const bodyMat = bend(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'hallbody'), brassMat = bend(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: 0x665533, side: THREE.DoubleSide }), 'hallbrass');
  const build = (s: HallStage) => { for (const m of meshes) { group.remove(m); m.geometry.dispose(); } meshes = []; const parts: Part[] = [...piece('foundation'), ...piecesOf(s).flatMap((p) => piece(p))]; for (const [isBrass, mat, name] of [[false, bodyMat, 'hallBody'], [true, brassMat, 'hallBrass']] as const) { const gs = parts.filter((p) => !!p.brass === isBrass).map((p) => plain(p.g)); if (!gs.length) continue; const m = new THREE.Mesh(mergeGeometries(gs)!, mat); m.name = name; m.frustumCulled = false; group.add(m); meshes.push(m); } };
  const api: Hall = { group, stage: () => cur, setStage(s) { if (s === cur) return; cur = s; build(s); }, dispose() { for (const m of meshes) m.geometry.dispose(); bodyMat.dispose(); brassMat.dispose(); } };
  api.setStage(stage); return api;
}
