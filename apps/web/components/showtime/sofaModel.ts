import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The Showtime sofa, PROCEDURAL PLACEHOLDER of the client's pick (2026-12-18): r69 sofa #4, the plump bean-shaped sofa with a plaid throw
 * draped over one arm, in a SOFTER pastel (dusty mist lilac, warm and calm, not saturated). Puffy lobes all round (a 4-lobe back, rolled arms,
 * two seat cushions, a rolled front), a cream round pillow and a lilac button pillow, the cream / lilac plaid throw with a fringe.
 * One merged geometry with painted vertex colours (one draw), < 3k triangles. World units (the hero is 2.9 tall).
 * Local frame: +z = the front (where you look when seated), +y up, origin = the floor centre. Swappable later: ?sofaglb=/path.glb
 * (loadSofaGlb); SOFA.eye stays the camera's contract.
 */
export const SOFA = {
  /** the seated eye (local): a little behind the seat centre, cushion height + a seated head */
  eye: new THREE.Vector3(0, 2.0, -0.05), // the pouf's top is at 1.32: the seated eye ~0.7 above it
  width: 4.5,
  depth: 2.3,
  height: 2.45,
};

export const SOFA_COL = {
  body: '#cdbde0',
  bodyL: '#dccfeb',
  bodyD: '#b9a7d0',
  creamPillow: '#fbf3e6',
  lilacPillow: '#bba4d8',
  plaidA: '#f7f0e7',
  plaidB: '#e3d6ef',
  plaidC: '#cfbde2',
  fringe: '#f7efe2',
  foot: '#d8c7a8',
};

type PaintOpts = { under?: number; mottle?: number; seed?: number; topLift?: number };
/** paint a part: base colour (or its own vertex colours), darker undersides, a little gouache mottling */
export function paint(g: THREE.BufferGeometry, hex: string, o: PaintOpts = {}) {
  // smooth normals from the indexed source (puffy, not faceted); then non-indexed so every part merges
  if (!g.attributes.normal) g.computeVertexNormals();
  const geo = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') geo.deleteAttribute(k);
  const c0 = new THREE.Color(hex);
  const n = geo.attributes.normal as THREE.BufferAttribute;
  const p = geo.attributes.position as THREE.BufferAttribute;
  const pre = geo.attributes.color as THREE.BufferAttribute | undefined;
  const col = new Float32Array(n.count * 3);
  const under = o.under ?? 0.8, mot = o.mottle ?? 0.04, lift = o.topLift ?? 0.04;
  for (let i = 0; i < n.count; i++) {
    const ny = n.getY(i);
    const k = THREE.MathUtils.smoothstep(ny, -0.8, 0.7);
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const m = Math.sin(x * 5.1 + Math.sin(y * 3.7) * 1.3) * Math.sin(z * 4.3 + y * 2.1 + (o.seed ?? 0)) * mot;
    const s = under + (1 - under) * k + m + (ny > 0.6 ? lift : 0);
    const r = pre ? pre.getX(i) : c0.r, gg = pre ? pre.getY(i) : c0.g, b = pre ? pre.getZ(i) : c0.b;
    col[i * 3] = Math.min(1, r * s * (ny < 0 ? 0.97 : 1.0));
    col[i * 3 + 1] = Math.min(1, gg * s * (ny < 0 ? 0.96 : 1.0));
    col[i * 3 + 2] = Math.min(1, b * s * (ny < 0 ? 1.03 : 1.0));
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

const puff = (rx: number, ry: number, rz: number, w = 12, h = 8) => new THREE.SphereGeometry(1, w, h).scale(rx, ry, rz);

/**
 * the plaid throw: a sheet draped across an arm (its cross-section an ellipse centred at (cx, cy), radii ax / ay), running along z from z0 to
 * z1, hanging down on both sides; plaid by per-face colour (one cell per quad), a fringe of little tassels along the outer hem.
 * `outer` = which x side is the outside of the arm (-1 = toward -x).
 */
export function throwGeometry(cx: number, cy: number, ax: number, ay: number, z0: number, z1: number, outer: 1 | -1, dropIn = 0.45, dropOut = 0.75, fine = false): THREE.BufferGeometry {
  const NU = fine ? 16 : 10, NV = fine ? 10 : 6;
  const a0 = Math.PI * 0.2, a1 = Math.PI * 0.92; // from the inner side (toward the seat), over the top, to the outer side
  const tIn = 0.16, tOut = 0.7;
  const at = (a: number): [number, number] => [cx - outer * Math.cos(a) * (ax + 0.05), cy + Math.sin(a) * (ay + 0.05)];
  const pts: THREE.Vector3[][] = [];
  for (let i = 0; i <= NU; i++) {
    const u = i / NU;
    const row: THREE.Vector3[] = [];
    for (let j = 0; j <= NV; j++) {
      const z = z0 + (z1 - z0) * (j / NV);
      let x: number, y: number;
      if (u < tIn) {
        [x, y] = at(a0);
        y -= (1 - u / tIn) * dropIn;
      } else if (u < tOut) [x, y] = at(a0 + ((u - tIn) / (tOut - tIn)) * (a1 - a0));
      else {
        const k = (u - tOut) / (1 - tOut);
        [x, y] = at(a1);
        x += outer * 0.06 * k;
        y -= k * dropOut;
      }
      row.push(new THREE.Vector3(x, y - Math.sin((j / NV) * Math.PI) * 0.03, z + Math.sin(u * 7 + j) * 0.02));
    }
    pts.push(row);
  }
  const pos: number[] = [], colr: number[] = [];
  const cA = new THREE.Color(SOFA_COL.plaidA), cB = new THREE.Color(SOFA_COL.plaidB), cC = new THREE.Color(SOFA_COL.plaidC);
  for (let i = 0; i < NU; i++)
    for (let j = 0; j < NV; j++) {
      const a = pts[i][j], b = pts[i + 1][j], c = pts[i + 1][j + 1], d = pts[i][j + 1];
      const both = i % 2 === 1 && j % 2 === 1, one = i % 2 === 1 || j % 2 === 1;
      const cc = both ? cC : one ? cB : cA;
      // a thin cloth: both windings
      for (const tri of [[a, b, c], [a, c, d], [a, c, b], [a, d, c]]) for (const v of tri) (pos.push(v.x, v.y, v.z), colr.push(cc.r, cc.g, cc.b));
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  const parts = [paint(g, '#ffffff', { under: 0.86, mottle: 0.02 })];
  for (let j = 0; j <= NV; j++) {
    const p = pts[NU][j];
    parts.push(paint(new THREE.ConeGeometry(0.045, 0.2, 5, 1).rotateX(Math.PI).translate(p.x, p.y - 0.1, p.z), SOFA_COL.fringe, { under: 0.85, mottle: 0 }));
  }
  return mergeGeometries(parts)!;
}

/** the sofa as one painted geometry */
export function sofaGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const P = (g: THREE.BufferGeometry, hex: string, o?: PaintOpts) => parts.push(paint(g, hex, o));
  // the bean body: a fat soft loaf, with a rolled front edge
  P(puff(2.15, 0.6, 1.1, 16, 9).translate(0, 0.6, 0), SOFA_COL.bodyD, { under: 0.74 });
  P(new THREE.CapsuleGeometry(0.34, 2.9, 3, 10).rotateZ(Math.PI / 2).translate(0, 0.52, 0.78), SOFA_COL.body, { under: 0.76 });
  // two plump seat cushions
  for (const s of [-1, 1]) P(puff(0.98, 0.3, 0.78, 12, 7).translate(s * 0.63, 1.02, 0.22), SOFA_COL.bodyL, { under: 0.8, topLift: 0.05, seed: s });
  // the back: four big lobes (the middle two a little higher), the bean silhouette
  [-1.38, -0.47, 0.47, 1.38].forEach((x, i) => P(puff(0.66, 0.74, 0.5, 12, 8).translate(x, 1.52 + (i === 1 || i === 2 ? 0.12 : 0), -0.62 + Math.abs(x) * 0.08), i % 2 ? SOFA_COL.body : SOFA_COL.bodyL, { under: 0.8, seed: i }));
  // rolled arms
  for (const s of [-1, 1]) P(puff(0.56, 0.6, 1.05, 12, 8).translate(s * 1.78, 1.08, 0.08), SOFA_COL.body, { under: 0.76, seed: s * 3 });
  // pillows: a cream round one (left), a lilac button one (right)
  P(puff(0.44, 0.44, 0.2, 12, 8).rotateX(-0.3).rotateZ(-0.15).translate(-0.78, 1.55, -0.12), SOFA_COL.creamPillow, { under: 0.82, mottle: 0.02 });
  P(puff(0.42, 0.42, 0.22, 12, 8).rotateX(-0.25).rotateZ(0.2).translate(1.22, 1.78, -0.25), SOFA_COL.lilacPillow, { under: 0.8, mottle: 0.02 });
  P(new THREE.SphereGeometry(0.06, 6, 4).translate(1.22, 1.83, -0.02), SOFA_COL.creamPillow, { under: 0.9, mottle: 0 });
  // short hidden feet
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) P(new THREE.CylinderGeometry(0.14, 0.11, 0.16, 6).translate(sx * 1.5, 0.08, sz * 0.6), SOFA_COL.foot, { under: 0.75, mottle: 0 });
  // the plaid throw over the left arm (the viewer's left when facing the sofa: -x)
  parts.push(throwGeometry(-1.78, 1.08, 0.56, 0.6, -0.45, 0.85, -1));
  const g = mergeGeometries(parts)!;
  g.computeBoundingSphere();
  return g;
}

export const triCount = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;

/**
 * The seated foreground (first person): the bean sofa's puffy arms rising at the lower corners (the plaid throw over the left one) and the
 * seat cushions' soft front edge along the bottom. Built in CAMERA space (camera at the origin looking down -z, +y up) for the foreground pass,
 * so it frames a narrow phone screen as well as a wide one (`aspect`: width / height). Kept to the bottom ~18 %.
 */
export function cockpitGeometry(aspect: number, fovDeg = 62): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const P = (g: THREE.BufferGeometry, hex: string, o?: PaintOpts) => parts.push(paint(g, hex, o));
  const tanV = Math.tan(THREE.MathUtils.degToRad(fovDeg / 2));
  const z = -2.2;
  const edgeX = tanV * aspect * -z, bottomY = -tanV * -z;
  // arm size follows the screen width (phone portrait: slim corner puffs; landscape: rounder)
  const r = Math.max(0.2, Math.min(0.6, edgeX * 0.36));
  for (const s of [-1, 1]) {
    const ax = s * (edgeX - r * 0.45);
    P(puff(r, 0.38, 1.1, 18, 12).translate(ax, bottomY - 0.1, z), SOFA_COL.body, { under: 0.74, seed: s });
    P(puff(r * 0.95, 0.36, 0.9, 14, 8).translate(ax - s * r * 0.15, bottomY - 0.4, z + 0.55), SOFA_COL.bodyD, { under: 0.72, seed: s + 2 });
  }
  // the throw over the left arm
  parts.push(throwGeometry(-(edgeX - r * 0.45), bottomY - 0.1, r, 0.38, z - 0.5, z + 0.55, -1, 0.25, 0.4, true));
  // the cushions' front edge across the bottom
  for (const s of [-1, 1]) P(puff(edgeX * 0.6, 0.22, 0.6, 18, 8).translate(s * edgeX * 0.42, bottomY - 0.2, z + 0.25), SOFA_COL.bodyL, { under: 0.8, topLift: 0.05 });
  const g = mergeGeometries(parts)!;
  g.computeBoundingSphere();
  return g;
}

/** a GLB sofa in place of the placeholder (same local frame expected: floor at y=0, front +z; scaled to SOFA.width) */
export async function loadSofaGlb(url: string): Promise<THREE.Object3D | null> {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  return new Promise((ok) =>
    new GLTFLoader().load(
      url,
      (g) => {
        const root = g.scene;
        const bb = new THREE.Box3().setFromObject(root);
        const w = Math.max(0.01, bb.max.x - bb.min.x);
        root.scale.setScalar(SOFA.width / w);
        root.position.y = (-bb.min.y * SOFA.width) / w;
        ok(root);
      },
      undefined,
      () => ok(null),
    ),
  );
}
