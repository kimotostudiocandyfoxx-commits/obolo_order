import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * The Showtime sofa, PROCEDURAL PLACEHOLDER until the client picks the final design (design/style-ac/planetmini/b75 sofa #6, ranked first:
 * a plump peach-coral scallop-shell loveseat, channelled shell back, rolled arms with gold piping, round pillows, gold ball feet, and a
 * little round side table with a teacup and a small lamp). One merged geometry with painted vertex colours (one draw), < 3k triangles.
 * Units: world units (the hero is 2.9 tall). Local frame: +z = the front (where you look when seated), +y up, origin = floor centre.
 * Swappable: pass a GLB url (?sofaglb=) to loadSofaGlb; SOFA.eye stays the contract for the camera.
 */
export const SOFA = {
  /** the seated eye (local): a little behind the seat centre, cushion height + a seated head */
  eye: new THREE.Vector3(0, 2.05, -0.1),
  width: 4.3,
  depth: 2.2,
  height: 2.85,
};

export const SOFA_COL = {
  fabric: '#f5a28e',
  fabricL: '#f8b4a0',
  fabricD: '#e2846f',
  gold: '#e3b14e',
  goldL: '#f4d27a',
  pink: '#f7b6c0',
  cream: '#fbf0dc',
  marble: '#f8f3ea',
  china: '#fffaf2',
  shade: '#fff1d2',
};

/** paint a part: base colour, darker undersides, a little gouache mottling (vertex colours) */
function paint(g: THREE.BufferGeometry, hex: string, o: { under?: number; mottle?: number; seed?: number; topLift?: number } = {}) {
  const geo = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
  geo.computeVertexNormals();
  const c0 = new THREE.Color(hex);
  const n = geo.attributes.normal as THREE.BufferAttribute;
  const p = geo.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(n.count * 3);
  const under = o.under ?? 0.8, mot = o.mottle ?? 0.05, lift = o.topLift ?? 0.05;
  for (let i = 0; i < n.count; i++) {
    const ny = n.getY(i);
    const k = THREE.MathUtils.smoothstep(ny, -0.8, 0.7);
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const m = Math.sin(x * 5.1 + Math.sin(y * 3.7) * 1.3) * Math.sin(z * 4.3 + y * 2.1 + (o.seed ?? 0)) * mot;
    const s = under + (1 - under) * k + m + (ny > 0.6 ? lift : 0);
    col[i * 3] = Math.min(1, c0.r * s * (ny < 0 ? 0.98 : 1.0));
    col[i * 3 + 1] = Math.min(1, c0.g * s * (ny < 0 ? 0.96 : 1.0));
    col[i * 3 + 2] = Math.min(1, c0.b * s * (ny < 0 ? 1.04 : 1.0));
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

const rbox = (w: number, h: number, d: number, r: number, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, r) as THREE.BufferGeometry;

/** the sofa (and its side table) as one painted geometry; `withTable` false = the sofa alone */
export function sofaGeometry(withTable = true): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const P = (g: THREE.BufferGeometry, hex: string, o?: Parameters<typeof paint>[2]) => parts.push(paint(g, hex, o));
  // base tub and the gold band at its foot
  P(rbox(3.95, 0.62, 1.95, 0.28, 1).translate(0, 0.5, 0), SOFA_COL.fabricD, { under: 0.72 });
  P(rbox(4.02, 0.1, 2.02, 0.05, 1).translate(0, 0.22, 0), SOFA_COL.gold, { under: 0.75, mottle: 0.03 });
  // the seat cushion (plump) with a gold piping along its front edge
  P(rbox(3.0, 0.46, 1.62, 0.22).translate(0, 0.98, 0.12), SOFA_COL.fabricL, { under: 0.78, topLift: 0.04 });
  P(new THREE.CylinderGeometry(0.045, 0.045, 2.9, 6, 1).rotateZ(Math.PI / 2).translate(0, 0.77, 0.94), SOFA_COL.gold, { under: 0.8, mottle: 0.02 });
  // rolled arms (capsules along z) on their side blocks, a gold ring on each arm's front
  for (const s of [-1, 1]) {
    P(rbox(0.82, 0.62, 1.86, 0.24, 1).translate(s * 1.62, 0.86, 0), SOFA_COL.fabricD, { under: 0.74 });
    P(new THREE.CapsuleGeometry(0.44, 1.15, 2, 10).rotateX(Math.PI / 2).translate(s * 1.7, 1.32, 0.02), SOFA_COL.fabric, { under: 0.74, seed: s });
    P(new THREE.TorusGeometry(0.33, 0.05, 4, 12).translate(s * 1.7, 1.32, 1.02), SOFA_COL.gold, { under: 0.82, mottle: 0.02 });
  }
  // the shell back: a fan of 7 plump channels round a pivot behind the seat, on a half-disc panel, gold trim along the rim
  const piv = new THREE.Vector3(0, 1.0, -0.72);
  const back = new THREE.CylinderGeometry(1.95, 1.95, 0.36, 12, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
  P(back.rotateX(-0.16).translate(piv.x, piv.y, piv.z - 0.12), SOFA_COL.fabricD, { under: 0.78 });
  const N = 7;
  for (let i = 0; i < N; i++) {
    const a = (-0.5 + i / (N - 1)) * Math.PI * 0.86;
    const L = 1.05 + 0.34 * Math.cos(a * 1.1);
    const g = new THREE.SphereGeometry(1, 8, 6).scale(0.36, L / 2 + 0.34, 0.3);
    g.translate(0, L / 2 + 0.2, 0);
    g.rotateZ(-a);
    g.rotateX(-0.16);
    g.scale(1, 1, 0.82);
    g.translate(piv.x, piv.y, piv.z + 0.1);
    P(g, i % 2 ? SOFA_COL.fabric : SOFA_COL.fabricL, { under: 0.8, seed: i });
  }
  P(new THREE.TorusGeometry(2.02, 0.055, 4, 18, Math.PI).rotateX(-0.16).translate(piv.x, piv.y, piv.z - 0.06), SOFA_COL.gold, { under: 0.82, mottle: 0.02 });
  // round pillows (pink, cream) with gold buttons
  ([[-1, SOFA_COL.pink], [1, SOFA_COL.cream]] as const).forEach(([s, c]) => {
    const pl = new THREE.SphereGeometry(0.44, 10, 6).scale(1, 1, 0.46).rotateX(-0.32).rotateZ(s * 0.18).translate(s * 1.05, 1.58, -0.18);
    P(pl, c, { under: 0.8, mottle: 0.03 });
    P(new THREE.SphereGeometry(0.07, 6, 4).translate(s * 1.03, 1.6, 0.03), SOFA_COL.gold, { under: 0.85, mottle: 0 });
  });
  // gold ball feet
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) P(new THREE.SphereGeometry(0.19, 6, 4).scale(1, 0.8, 1).translate(sx * 1.66, 0.13, sz * 0.74), SOFA_COL.goldL, { under: 0.7, mottle: 0.02 });
  if (withTable) {
    // the side table (on the sofa's +x side): marble top on a gold pedestal; a teacup and a small unlit lamp on it
    const tx = 2.95, tz = 0.45;
    P(new THREE.CylinderGeometry(0.52, 0.52, 0.09, 12).translate(tx, 1.12, tz), SOFA_COL.marble, { under: 0.8, mottle: 0.02 });
    P(new THREE.CylinderGeometry(0.54, 0.54, 0.04, 12, 1, true).translate(tx, 1.06, tz), SOFA_COL.gold, { under: 0.8, mottle: 0 });
    const stem = new THREE.LatheGeometry([[0.3, 0], [0.3, 0.06], [0.12, 0.12], [0.08, 0.35], [0.11, 0.6], [0.07, 0.85], [0.12, 1.06], [0, 1.07]].map(([x, y]) => new THREE.Vector2(x, y)), 8);
    P(stem.translate(tx, 0, tz), SOFA_COL.gold, { under: 0.72, mottle: 0.02 });
    P(new THREE.CylinderGeometry(0.2, 0.16, 0.035, 10).translate(tx - 0.12, 1.185, tz + 0.2), SOFA_COL.china, { under: 0.85, mottle: 0 });
    const cup = new THREE.LatheGeometry([[0.07, 0], [0.11, 0.03], [0.14, 0.12], [0.15, 0.17], [0.12, 0.17], [0, 0.04]].map(([x, y]) => new THREE.Vector2(x, y)), 8);
    P(cup.translate(tx - 0.12, 1.2, tz + 0.2), SOFA_COL.china, { under: 0.8, mottle: 0 });
    P(new THREE.TorusGeometry(0.15, 0.012, 3, 12).rotateX(Math.PI / 2).translate(tx - 0.12, 1.36, tz + 0.2), SOFA_COL.pink, { under: 0.9, mottle: 0 });
    const lb = new THREE.LatheGeometry([[0.12, 0], [0.12, 0.03], [0.05, 0.06], [0.09, 0.16], [0.03, 0.28], [0.025, 0.5], [0, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)), 8);
    P(lb.translate(tx + 0.12, 1.16, tz - 0.2), SOFA_COL.goldL, { under: 0.75, mottle: 0 });
    P(new THREE.CylinderGeometry(0.13, 0.27, 0.32, 10, 1).translate(tx + 0.12, 1.75, tz - 0.2), SOFA_COL.shade, { under: 0.82, mottle: 0.03 });
  }
  const g = mergeGeometries(parts)!;
  g.computeBoundingSphere();
  return g;
}

export const triCount = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;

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

/**
 * The seated foreground (first person): the sofa's rolled arms coming in from the lower corners, their gold rings, the cushion's front edge
 * with its piping across the bottom and the two round pillows' edges at the sides. Built in CAMERA space (camera at the origin looking down
 * -z, +y up) for the foreground pass, so the arms frame a narrow phone screen as well as a wide one (`aspect`: width / height).
 */
export function cockpitGeometry(aspect: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const P = (g: THREE.BufferGeometry, hex: string, o?: Parameters<typeof paint>[2]) => parts.push(paint(g, hex, o));
  // how far out the arms sit: just inside the screen's side edges at their depth (vertical fov 62 deg)
  const tanH = Math.tan(THREE.MathUtils.degToRad(31)) * Math.max(0.42, Math.min(1.2, aspect));
  for (const s of [-1, 1]) {
    const z0 = -1.25, z1 = -2.6;
    const ax = s * (tanH * 1.6 + 0.02);
    // a rolled arm pointing away from the viewer, its far end a little lower (seen from above the cushion)
    const arm = new THREE.CapsuleGeometry(0.34, z0 - z1, 3, 12).rotateX(Math.PI / 2 + 0.12).translate(ax, -0.78, (z0 + z1) / 2);
    P(arm, SOFA_COL.fabric, { under: 0.7, seed: s });
    P(new THREE.TorusGeometry(0.25, 0.04, 4, 14).rotateX(0.12).translate(ax, -0.78 - 0.08, z1 - 0.32), SOFA_COL.gold, { under: 0.85, mottle: 0.02 });
    // the arm's side block underneath (lower, darker)
    P(rbox(0.62, 0.5, 1.9, 0.2, 1).translate(ax + s * 0.06, -1.2, (z0 + z1) / 2 + 0.1), SOFA_COL.fabricD, { under: 0.7 });
  }
  // the cushion's front edge and piping across the bottom of the view
  P(rbox(tanH * 3.6, 0.36, 1.0, 0.16).translate(0, -1.32, -1.7), SOFA_COL.fabricL, { under: 0.78, topLift: 0.05 });
  P(new THREE.CylinderGeometry(0.035, 0.035, tanH * 3.4, 6, 1).rotateZ(Math.PI / 2).translate(0, -1.47, -2.2), SOFA_COL.gold, { under: 0.85, mottle: 0.02 });
  const g = mergeGeometries(parts)!;
  g.computeBoundingSphere();
  return g;
}
