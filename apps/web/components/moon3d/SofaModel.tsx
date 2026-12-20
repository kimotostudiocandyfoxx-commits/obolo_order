import * as THREE from 'three';
import { SOFA, TABLE, seatPoses, sofaGeom, type SeatPose, type SofaParams } from '@/lib/moon3d/params';
import { PAL, fluffTex, toonMat } from './paint';

/**
 * THE REPLACEABLE SOFA MODULE (placeholder). The final sofa design replaces this file; the rest of the Moon 3D code only uses this contract:
 *   buildSofa(params?) -> { group, seats }
 *   group : everything standing in the plaza centre (sofa, the small round side table), arc centre at the origin, opening toward +z, ground at y = 0
 *   seats : where each person lies (SeatPose from lib/moon3d/params.ts); the lying figure's up axis follows `up`, its front follows `front`
 * Size and recline are the constants SOFA / TABLE in lib/moon3d/params.ts (default: ~3.0 avatar heights long, reclined ~52 deg, head end higher).
 * Look: a smooth pastel shell outside, a fluffy cream seat inside (the owner's two references). Placeholder crescent = partial lathe round the centre.
 */
export type SofaBuild = { group: THREE.Group; seats: SeatPose[]; /** the table's top centre, where Bluena stands */ tableTop: THREE.Vector3; dispose: () => void };

function lathe(pts: [number, number][], span: number, mat: THREE.Material): THREE.Mesh {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 20, Math.PI - span / 2, span);
  return new THREE.Mesh(g, mat);
}

export function buildSofa(p: SofaParams = SOFA): SofaBuild {
  const g = sofaGeom(p);
  const group = new THREE.Group();
  const yTop = p.footY + g.rise;
  const shellMat = toonMat({ color: PAL.shell, side: THREE.DoubleSide });
  const fluff = fluffTex();
  fluff.repeat.set(7, 15);
  const cushMat = toonMat({ color: '#ffffff', map: fluff, side: THREE.DoubleSide });
  const shell = lathe([
    [p.rIn + 0.12, 0], [g.rOut + 0.3, 0], [g.rOut + 0.3, yTop + 0.45], [g.rOut + 0.05, yTop + 0.56], [g.rOut - 0.12, yTop + 0.2],
    [g.rOut - 0.12, yTop - p.thick], [p.rIn + 0.12, p.footY - p.thick], [p.rIn + 0.12, 0],
  ], g.span + 0.22, shellMat);
  const cushion = lathe([[p.rIn, p.footY], [g.rOut, yTop], [g.rOut, yTop - p.thick], [p.rIn, p.footY - p.thick], [p.rIn, p.footY]], g.span, cushMat);
  // low-side rolled front edge of the seat
  const roll = lathe((() => { const pts: [number, number][] = []; for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI * 2; pts.push([p.rIn + 0.02 + Math.cos(a) * 0.13, p.footY - 0.02 + Math.sin(a) * 0.13]); } return pts; })(), g.span, cushMat);
  group.add(shell, cushion, roll);
  // pillows at the head end of each seat
  const seats = seatPoses(p);
  const pillowGeo = new THREE.SphereGeometry(0.3, 10, 7);
  const pillowMat = toonMat({ color: '#ffd9e2' });
  for (const s of seats) {
    const m = new THREE.Mesh(pillowGeo, pillowMat);
    m.position.set(s.origin.x + s.up.x * 1.28 + s.front.x * 0.14, s.origin.y + s.up.y * 1.28 + s.front.y * 0.14, s.origin.z + s.up.z * 1.28 + s.front.z * 0.14);
    m.scale.set(1.15, 0.5, 0.8);
    m.lookAt(m.position.clone().add(new THREE.Vector3(s.up.x, s.up.y, s.up.z)));
    group.add(m);
  }
  // the small round side table in the middle of the crescent
  const wood = toonMat({ color: PAL.wood });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(TABLE.r, TABLE.r, 0.05, 18), wood);
  top.position.y = TABLE.h;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, TABLE.h, 8), toonMat({ color: '#c9a574' }));
  stem.position.y = TABLE.h / 2;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.04, 14), wood);
  foot.position.y = 0.02;
  group.add(top, stem, foot);
  group.name = 'sofa';
  const geos = new Set<THREE.BufferGeometry>();
  group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) geos.add(m.geometry); });
  return { group, seats, tableTop: new THREE.Vector3(0, TABLE.h + 0.03, 0), dispose: () => { geos.forEach((x) => x.dispose()); fluff.dispose(); } };
}
