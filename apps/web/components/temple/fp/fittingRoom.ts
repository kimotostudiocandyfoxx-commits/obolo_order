import * as THREE from 'three';
import { T, TR, R, merge, paint, makeOutlineMat, type Decorate, type Part } from '../hallBuild';
import { PAL, bannerTex, lanternTex } from '../templeArt';
import { canvasTex, rng } from '@/components/moon3d/paint';
import { loadGateGlb } from '../gateAssets';
import { DECK_R, SWAP_AT } from '@/lib/temple/swap';
import { doorTweenDone, doorTweenValue, type DoorTween } from '@/lib/moon3d/rocket';

/**
 * The FITTING ROOM (試着室), built procedurally (no model downloads; look target = design/concepts/moon/profile-art/gate-frext_*.webp / gate-frint_*.webp, spec: design/spec/moon-core/TEMPLE-START.md).
 *   BOOTH  the outside: a striped lavender-and-cream tent-like booth against the hall's west wall, a gold crescent-moon sign with a hanging star, curtains tied back with gold tassels, a small step. In the hall scene.
 *   ROOM   the inside: a round curtained room, a small round pedestal for the avatar, a big crescent-moon mirror behind (fake reflection: a flipped small copy of the avatar in the glass), shelves with kazari (ribbon, hat, flower crown, crown, bonnet, wig, glasses) at both sides, a stool, a paper lantern. Drawn ALONE (the hall is hidden).
 * One draw per material, vertex-baked colours, no lights, no shadow maps, no bloom. Booth ~3 draws, room ~10 draws.
 */
/** (owner 2026-12-29: the DAIS SWAP, TEMPLE-START.md section 18) the booth no longer stands in the middle of the hall: it shares the rocket dais' place at the hall's far end. The round dais with the rocket and this booth (on its round
 *  deck) swap: one sinks into the pit, the other rises out of it (lib/temple/swap.ts); only one is drawn at a time. The booth is built in its old frame (back plane at BACK_Z, curtain toward +z) and the wrapper group is moved by
 *  DZ so that its centre stands on the dais' centre. Its curtain faces the entrance. */
export const BACK_Z = 2.0;
const LOCAL = { x: -5.6, z: 3.4 } as const;
const BOOTH_ROT = -Math.PI / 2;
const BOOTH_T = { x: LOCAL.z, z: BACK_Z - LOCAL.x };
/** the booth's centre in the old frame, and the move that puts it on the dais' centre */
const OLD_AT = { x: 0, z: BACK_Z + 0.7 } as const;
const DZ = SWAP_AT.z - OLD_AT.z;
/** the booth's centre in the hall (world) */
export const BOOTH_AT = { x: SWAP_AT.x, z: SWAP_AT.z } as const;
/** depth of the booth from the back to its front plane */
const BD = 1.4;
/** where the curtain is (the world point the first-person walker steps up to) */
/** the booth is shown BOOTH_S times larger than it was built (owner 2026-12-29: a bit larger), about its centre */
export const BOOTH_S = 1.3;
export const BOOTH_FRONT = { x: 0, z: OLD_AT.z + (BD - 0.7) * BOOTH_S + 0.5 + DZ };
/** the booth's body for the walkers (three round solids across its width; the curtain's front stays free) */
export const BOOTH_SOLIDS: { x: number; z: number; r: number }[] = [{ x: 0, z: SWAP_AT.z, r: 2.45 }];
/** where the hero steps out (on the deck, in front of the curtain, facing it) */
export const BOOTH_EXIT = { x: 0, z: BOOTH_FRONT.z + 1.6 };
/** the room is built far from the hall (the hall is hidden while it shows) */
export const ROOM_AT = { x: 0, z: -80 } as const;
const GOLD = PAL.gold, CREAM = PAL.cream, LAV = '#bda8e0', LAVD = PAL.lavD, PINK = PAL.pink;
/** the doorway flap's size and place as fractions of the dome's box (width, height, how far out the front the flap hangs, its bottom): tuned on the renders */
/** the dome stands on a thin round plinth (owner 2026-12-29: the walking animal sank into the old 0.7-high stage): its floor is the deck's, plus the dome's own step (its inner floor is 0.32 of its model height up) */
const DOME_Y = 0.04;
const FLAP = { w: 0.5, h: 0.62, x: 0.66 };
const stripe = (v: number, w: number, a: string, b: string) => (Math.floor(v / w) % 2 === 0 ? a : b);
const LIGHT = new THREE.Vector3(-0.42, 0.8, 0.44).normalize();
/** like hallBuild's paint, but ONE colour per triangle (taken at its centre): crisp stripes on a coarse mesh, no gradient across a face */
function paintFlat(geo: Part, c: (p: THREE.Vector3) => THREE.ColorRepresentation, m?: THREE.Matrix4, lo = 0.72): Part {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute('uv'); g.computeVertexNormals();
  const pos = g.attributes.position as THREE.BufferAttribute, nor = g.attributes.normal as THREE.BufferAttribute, n = pos.count, out = new Float32Array(n * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), mid = new THREE.Vector3(), nn = new THREE.Vector3(), col = new THREE.Color();
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); d.fromBufferAttribute(pos, i + 2); mid.copy(a).add(b).add(d).multiplyScalar(1 / 3);
    nn.fromBufferAttribute(nor, i).add(a.fromBufferAttribute(nor, i + 1)).add(b.fromBufferAttribute(nor, i + 2)).normalize();
    col.set(c(mid)); const sh = lo + (1 - lo) * (0.5 + 0.5 * nn.dot(LIGHT));
    for (let k = 0; k < 3; k++) { out[(i + k) * 3] = col.r * sh; out[(i + k) * 3 + 1] = col.g * sh; out[(i + k) * 3 + 2] = col.b * sh; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  if (m) g.applyMatrix4(m);
  return g;
}
const box = (w: number, h: number, d: number, c: THREE.ColorRepresentation | ((p: THREE.Vector3) => THREE.ColorRepresentation), x = 0, y = 0, z = 0, m?: THREE.Matrix4) => paint(new THREE.BoxGeometry(w, h, d), c, T(x, y + h / 2, z).multiply(m ?? new THREE.Matrix4()));

/** a crescent outline (opening toward +x): outer circle radius R, inner circle radius r centred at (off, 0); returned as a flat polygon */
export function crescentPoints(R0: number, r: number, off: number, n = 40): THREE.Vector2[] {
  const x0 = (R0 * R0 - r * r + off * off) / (2 * off), y0 = Math.sqrt(Math.max(0, R0 * R0 - x0 * x0));
  const t0 = Math.atan2(y0, x0), pts: THREE.Vector2[] = [];
  for (let i = 0; i <= n; i++) { const a = t0 + ((Math.PI * 2 - 2 * t0) * i) / n; pts.push(new THREE.Vector2(Math.cos(a) * R0, Math.sin(a) * R0)); }
  const pa = Math.atan2(-y0, x0 - off), pb = Math.atan2(y0, x0 - off) - Math.PI * 2;
  for (let i = 1; i < n; i++) { const a = pa + ((pb - pa) * i) / n; pts.push(new THREE.Vector2(off + Math.cos(a) * r, Math.sin(a) * r)); }
  return pts;
}
const crescentShape = (R0: number, r: number, off: number, s = 1) => new THREE.Shape(crescentPoints(R0 * s, r * s, off * s).map((p) => p.clone()));
const starShape = (R0: number, k = 4) => { const s = new THREE.Shape(); for (let i = 0; i < k * 2; i++) { const a = Math.PI / 2 + (i * Math.PI) / k, rr = i % 2 ? R0 * 0.3 : R0; (i ? s.lineTo : s.moveTo).call(s, Math.cos(a) * rr, Math.sin(a) * rr); } s.closePath(); return s; };
const extrude = (shape: THREE.Shape, depth: number, bevel = 0.012) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 });
const tri = (g: THREE.BufferGeometry) => (g.index ? g.index.count / 3 : g.attributes.position.count / 3);

// ---------------------------------------------------------------- the booth (outside, in the hall)
export type Booth = { group: THREE.Group; tris: number; /** swap in the generated dome tent (public/temple/fit/dome.glb, TEMPLE-START.md section 12); resolves false when the file is missing (the procedural booth stays) */ loadGen: () => Promise<boolean>; setVisible: (v: boolean) => void; /** the swap's lift: the booth + deck offset in world y (<= 0; lib/temple/swap.ts) */ setLift: (y: number) => void;
  /** the cloth flap over the doorway (TEMPLE-START.md section 19): it parts to both sides when open; `update(dt)` runs its tween (the Moon's door curves); present once the dome has loaded */
  /** the dome's box in the booth's local frame (null until it has loaded): its front distance from the centre, half width, height */
  measure: () => { front: number; halfW: number; height: number; centreX: number } | null;
  door: { open: () => void; close: () => void; openness: () => number; setOpen: (k: number) => void; update: (dt: number) => void }; dispose: () => void };
export function buildBooth(o: { decorate: Decorate; outline?: boolean }): Booth {
  const g = new THREE.Group(); g.name = 'fitting-booth';
  const inner = new THREE.Group(); inner.name = 'fitting-booth-body'; inner.rotation.y = BOOTH_ROT; inner.scale.setScalar(BOOTH_S); inner.position.set(OLD_AT.x + BOOTH_S * (BOOTH_T.x - OLD_AT.x), 0, OLD_AT.z + BOOTH_S * (BOOTH_T.z - OLD_AT.z)); g.add(inner);
  const { x: cx, z: cz } = LOCAL;
  const P: Part[] = [], hulls: Part[] = [];
  const hullOf = (geo: Part) => { const h = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k of Object.keys(h.attributes)) if (k !== 'position' && k !== 'normal') h.deleteAttribute(k); hulls.push(h); };
  // the booth stands on a cream podium (the hall has a low plinth at this spot; the podium hides it and makes the booth a little stage)
  const Y0 = 0.72, lift = new THREE.Matrix4().makeTranslation(0, Y0 - 0.1, 0);
  const add = (geo: Part, hull = false) => { geo.applyMatrix4(lift); P.push(geo); if (hull) hullOf(geo); };
  const addRaw = (geo: Part, hull = false) => { P.push(geo); if (hull) hullOf(geo); };
  const fx = cx + BD; // the front plane of the opening
  const HW = 1.55, OP = 0.98, PH = 3.15; // half width of the booth, half width of the opening, post height
  // floor step and the warm inside (a soft pink rug on cream): the podium, also used alone under the generated dome
  const podium = (): { raw: Part[]; lifted: Part[] } => ({
    raw: [box(BD, Y0, 2 * HW + 0.3, CREAM, cx + BD / 2, 0, cz), box(0.5, Y0 / 2, 2 * HW + 0.3, '#efe4f3', cx + BD + 0.25, 0, cz), box(BD + 0.02, 0.05, 2 * HW + 0.36, GOLD, cx + BD / 2 + 0.01, Y0, cz)],
    lifted: [paint(new THREE.CylinderGeometry(0.62, 0.62, 0.04, 24), '#f3d6e2', T(cx + 0.8, 0.12, cz))],
  });
  { const pd = podium(); pd.raw.forEach((x, i) => addRaw(x, i < 2)); pd.lifted.forEach((x) => add(x)); }
  // side cloth walls and the back cloth: lavender / cream stripes (crisp, one colour per face), the inside is lighter than the outside
  for (const s of [-1, 1]) add(paintFlat(new THREE.BoxGeometry(BD, PH, 0.1, 14, 1, 1), (p) => stripe(p.x + 20, 0.2, LAV, CREAM), T(cx + BD / 2, 0.1 + PH / 2, cz + s * HW)));
  add(paintFlat(new THREE.BoxGeometry(0.08, PH, 2 * HW, 1, 1, 16), (p) => stripe(p.z + 20, 0.2, '#d8c9ee', '#fbf4e6'), T(cx + 0.08, 0.1 + PH / 2, cz)));
  // front posts of cream marble with gold bands and gold finials
  for (const s of [-1, 1]) {
    add(box(0.26, PH, 0.26, CREAM, fx, 0.1, cz + s * (OP + 0.08)), true);
    for (const y of [0.4, PH - 0.5]) add(box(0.32, 0.09, 0.32, GOLD, fx, y, cz + s * (OP + 0.08)));
    add(paint(new THREE.SphereGeometry(0.17, 10, 8), GOLD, T(fx, 0.1 + PH + 0.1, cz + s * (OP + 0.08))));
  }
  add(box(0.34, 0.22, 2 * (OP + 0.08) + 0.3, CREAM, fx, 0.1 + PH, cz), true); // the lintel
  add(box(0.36, 0.07, 2 * (OP + 0.08) + 0.34, GOLD, fx, 0.1 + PH + 0.22, cz));
  // the tent roof: an oval cone in crisp lavender / cream stripes, a gold ring at its base and a gold ball at its tip
  const RY = 0.1 + PH + 0.28, RH = 1.25;
  const cone = new THREE.ConeGeometry(1, RH, 36, 1, true); cone.scale(BD / 2 + 0.1, 1, HW + 0.18);
  add(paintFlat(cone, (p) => stripe(Math.atan2(p.x / (BD / 2 + 0.1), p.z / (HW + 0.18)) + Math.PI * 2, (Math.PI * 2) / 12, LAV, CREAM), T(cx + BD / 2 + 0.05, RY + RH / 2, cz)));
  const ring = new THREE.TorusGeometry(1, 0.045, 6, 36); ring.rotateX(Math.PI / 2); ring.scale(BD / 2 + 0.1, 1, HW + 0.18);
  add(paint(ring, GOLD, T(cx + BD / 2 + 0.05, RY, cz)));
  add(paint(new THREE.SphereGeometry(0.12, 8, 6), GOLD, T(cx + BD / 2 + 0.05, RY + RH + 0.04, cz)));
  // a valance of small pennants hanging under the lintel (cream and pink)
  for (let i = 0; i < 8; i++) { const pz = cz - OP + 0.12 + (i * (2 * OP - 0.24)) / 7; add(paint(new THREE.ConeGeometry(0.11, 0.24, 4), i % 2 ? PINK : CREAM, T(fx + 0.1, 0.1 + PH - 0.2, pz).multiply(R(Math.PI, Math.PI / 4, 0)))); }
  // the curtains, drawn aside: eight pleats at alternating depth (lavender, one cream edge), a gold cord across and a tassel
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const zc = cz + s * (OP - 0.02 + i * 0.075 - 0.0), w = 0.1, off = i % 2 ? 0.05 : 0;
      add(box(0.05, PH - 0.12, w, i === 7 ? CREAM : i % 2 ? LAVD : LAV, fx + 0.1 + off, 0.1, zc));
    }
    add(box(0.05, 0.06, 0.62, GOLD, fx + 0.16, 1.15, cz + s * (OP + 0.28)));
    add(paint(new THREE.SphereGeometry(0.09, 8, 6), GOLD, T(fx + 0.17, 1.08, cz + s * (OP + 0.02))));
    add(paint(new THREE.ConeGeometry(0.07, 0.26, 8), GOLD, T(fx + 0.17, 0.88, cz + s * (OP + 0.02)).multiply(R(Math.PI, 0, 0))));
  }
  // the crescent sign over the entrance with a hanging star, on a gold bracket
  add(box(0.06, 0.05, 0.7, GOLD, fx + 0.12, 0.1 + PH + 0.55, cz));
  const cres = extrude(crescentShape(0.8, 0.69, 0.38), 0.09);
  add(paint(cres, GOLD, TR(fx + 0.14, 0.1 + PH + 1.55, cz, 0, Math.PI / 2, 0)));
  const star = extrude(starShape(0.3), 0.06, 0.01);
  add(paint(star, GOLD, TR(fx + 0.14, 0.1 + PH + 1.45, cz - 0.3, 0, Math.PI / 2, 0)));
  add(box(0.04, 0.9, 0.04, GOLD, fx + 0.12, 0.1 + PH + 0.55, cz + 0.32));
  const geo = merge(P);
  const stone = o.decorate(new THREE.MeshBasicMaterial({ vertexColors: true }), 'tbooth');
  const mesh = new THREE.Mesh(geo, stone); mesh.frustumCulled = false; inner.add(mesh);
  let hullMesh: THREE.Mesh | null = null, hullGeo: THREE.BufferGeometry | null = null, outMat: THREE.Material | null = null;
  if (o.outline !== false && hulls.length) { hullGeo = merge(hulls); outMat = makeOutlineMat(o.decorate, 0.025); hullMesh = new THREE.Mesh(hullGeo, outMat); hullMesh.frustumCulled = false; inner.add(hullMesh); }
  let genTris = 0, proc = true, genDone = false;
  // the flap's tween (the Moon's door curves): openness 0 = shut (the panels meet), 1 = open (they are gathered at the posts)
  const flaps: { piv: THREE.Group; sd: number }[] = []; let flapMat: THREE.Material | null = null, domeBox: { front: number; halfW: number; height: number; centreX: number } | null = null;
  let tween: DoorTween = { from: 0, to: 0, t: 99 }, doorK = 0;
  const applyDoor = (k: number) => { doorK = k; const m = Math.min(1, k), sw = Math.sin(m * Math.PI); for (const f of flaps) { f.piv.scale.z = Math.max(0.03, 1 - m * 0.97); f.piv.visible = m < 0.985;/* fully open: tucked away behind the tied curtains, nothing left standing */ f.piv.rotation.x = f.sd * 0.035 * sw; f.piv.position.x = f.piv.userData.x0 + 0.03 * sw; } };
  const door: Booth['door'] = {
    open: () => { if (tween.to === 1 && (!doorTweenDone(tween) || doorK > 0.98)) return; tween = { from: doorK, to: 1, t: 0 }; },
    close: () => { if (tween.to === 0 && (!doorTweenDone(tween) || doorK < 0.02)) return; tween = { from: doorK, to: 0, t: 0 }; },
    openness: () => doorK, setOpen: (k) => { tween = { from: k, to: k > 0.5 ? 1 : 0, t: 99 }; applyDoor(k); },
    update: (dt) => { if (!doorTweenDone(tween)) { tween.t += dt; applyDoor(doorTweenValue(tween)); if (doorTweenDone(tween)) applyDoor(tween.to); } },
  };
  const disposables: { dispose(): void }[] = [];
  const loadGen = async (): Promise<boolean> => {
    if (genDone) return true;
    try {
      const dome = await loadGateGlb('dome', 'fit');
      if (genDone) return true;
      // the dome tent
      const SC = 1.12, mat = o.decorate(new THREE.MeshBasicMaterial({ map: dome.map }), 'tdome'); disposables.push(mat, dome.geo, dome.map);
      const dm = new THREE.Mesh(dome.geo, mat); dm.scale.setScalar(SC); dm.rotation.y = Math.PI / 2; dm.position.set(cx + 0.75, DOME_Y, cz); dm.frustumCulled = false; inner.add(dm);
      // (owner 2026-12-29: no wall-like backdrop: the arched niche frame, its flat back and the sign are gone; the dome tent stands alone on a ROUND plinth, so it looks designed from every side)
      const plG = new THREE.CylinderGeometry(1.9, 2.0, DOME_Y, 48); plG.translate(cx + 0.75, DOME_Y / 2, cz);
      const rimG = new THREE.TorusGeometry(1.9, 0.045, 6, 48); rimG.rotateX(Math.PI / 2); rimG.translate(cx + 0.75, DOME_Y, cz);
      const pGeo = merge([paint(plG, CREAM, undefined, 1), paint(rimG, GOLD)]); disposables.push(pGeo); const pm = new THREE.Mesh(pGeo, stone); pm.frustumCulled = false; inner.add(pm);
      const nGeo = pGeo;
      // the doorway's cloth flap: two lavender / cream striped panels that hang in the dome's front opening and part to the sides (gathered at the posts); the stripes continue the tent's. Measured from the dome's own box (front toward +x after its quarter turn).
      dome.geo.computeBoundingBox(); const bb = dome.geo.boundingBox!;
      // the INNER curtain (owner 2026-12-29: the first flap looked cheap): two pleated lavender cloth panels with a cream edge and a gold hem, hung just behind the dome's own draped, tied-back curtains; shut they meet in the middle, open they gather and tuck away behind the tied curtains
      const floorY = DOME_Y + 0.32 * SC;
      const fW = (bb.max.x - bb.min.x) * SC * FLAP.w, fH = (bb.max.y - bb.min.y) * SC * FLAP.h, fX = cx + 0.75 + bb.max.z * SC * FLAP.x, fY = floorY;
      flapMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); o.decorate(flapMat, 'tflap'); disposables.push(flapMat);
      const PW = fW / 2 * 1.04, NX = 22, NY = 14, LIGHTC = new THREE.Color('#dcd0f0'), DARKC = new THREE.Color('#b7a3da'), CREAMC = new THREE.Color('#f3ead6'), GOLDC = new THREE.Color('#d9b868'), tmp = new THREE.Color();
      for (const sd of [-1, 1]) {
        const pg = new THREE.PlaneGeometry(PW, fH, NX, NY); pg.rotateY(Math.PI / 2); pg.translate(0, fH / 2, -sd * PW / 2); // its outer edge at z = 0 (the pivot), the panel toward the middle; bottom at y = 0
        const pp = pg.attributes.position as THREE.BufferAttribute, cols = new Float32Array(pp.count * 3);
        for (let i = 0; i < pp.count; i++) {
          const u = Math.abs(pp.getZ(i)) / PW, v = pp.getY(i) / fH; // u 0 = the pivot (outer), 1 = the middle; v 0 = the hem
          const ph = u * Math.PI * 2 * 6.5 + Math.sin(v * 5) * 0.35, fold = Math.sin(ph);
          pp.setX(i, pp.getX(i) + 0.055 * fold * (0.55 + 0.45 * v)); // pleats: deeper toward the top where the cloth is gathered
          tmp.copy(DARKC).lerp(LIGHTC, 0.5 + 0.5 * fold).multiplyScalar(0.92 + 0.08 * v);
          if (u > 0.955) tmp.copy(CREAMC); // the leading edge
          if (v < 0.045 || v > 0.965) tmp.copy(GOLDC); // hem and heading
          cols[i * 3] = tmp.r; cols[i * 3 + 1] = tmp.g; cols[i * 3 + 2] = tmp.b;
        }
        pg.setAttribute('color', new THREE.BufferAttribute(cols, 3)); disposables.push(pg);
        const piv = new THREE.Group(); piv.position.set(fX, fY, cz + sd * fW / 2); const mm = new THREE.Mesh(pg, flapMat); mm.frustumCulled = false; piv.add(mm); inner.add(piv); piv.userData.x0 = fX; flaps.push({ piv, sd });
      }
      applyDoor(doorK);
      domeBox = { front: bb.max.z * SC, halfW: (bb.max.x - bb.min.x) * SC / 2, height: (bb.max.y - bb.min.y) * SC, centreX: cx + 0.75 };
      mesh.visible = false; if (hullMesh) hullMesh.visible = false; proc = false; genDone = true; genTris = tri(dome.geo) + tri(nGeo);
      return true;
    } catch { return false; }
  };
  // the round DECK the booth stands on (the swap's lift plate, TEMPLE-START.md section 18): cream stone, flush with the floor, a gold rim, a lavender ring and a small gold star inlay in front of the curtain. It plugs the pit's cut, so the
  // booth stands on a round floor of its own. ONE draw (the booth's stone material), ~700 triangles. The booth group is moved by DZ, so the deck is built in the old frame (its centre is OLD_AT).
  const DK: Part[] = [], dx0 = OLD_AT.x, dz0 = OLD_AT.z, sides = 56;
  const slab = new THREE.CylinderGeometry(DECK_R - 0.03, DECK_R - 0.03, 0.5, sides); slab.translate(dx0, -0.25, dz0); DK.push(paint(slab, CREAM, undefined, 1));
  const rimG = new THREE.TorusGeometry(DECK_R - 0.07, 0.05, 6, sides); rimG.rotateX(Math.PI / 2); DK.push(paint(rimG, GOLD, T(dx0, 0.012, dz0)));
  for (const [r0, r1, c] of [[DECK_R - 0.5, DECK_R - 0.3, '#e7dcf3'], [DECK_R - 1.1, DECK_R - 1.0, GOLD]] as const) { const rg = new THREE.RingGeometry(r0, r1, sides, 1); rg.rotateX(-Math.PI / 2); DK.push(paint(rg, c, T(dx0, 0.012, dz0))); }
  const deckGeo = merge(DK), deck = new THREE.Mesh(deckGeo, stone); deck.frustumCulled = false; deck.name = 'booth-deck'; g.add(deck);
  g.position.set(0, 0, DZ);
  const extra = tri(deckGeo);
  return { group: g, get tris() { return extra + (proc ? tri(geo) + (hullGeo ? tri(hullGeo) : 0) : genTris); }, loadGen, setVisible: (v) => { g.visible = v; }, setLift: (y) => { g.position.y = y; }, door, measure: () => domeBox, dispose: () => { g.removeFromParent(); deckGeo.dispose(); geo.dispose(); stone.dispose(); hullGeo?.dispose(); outMat?.dispose(); for (const d of disposables) d.dispose(); } };
}

// ---------------------------------------------------------------- the room (inside)
export type Room = {
  group: THREE.Group;
  tris: () => number;
  /** the pedestal's top (world), where the avatar stands */
  stand: THREE.Vector3;
  /** put the avatar (1 unit tall, feet at y = 0, scaled by the host) on the pedestal; its mirror image appears in the glass */
  setAvatar: (root: THREE.Object3D | null, scale: number) => void;
  /** the avatar's turn (rad) and the idle animation (t seconds) */
  update: (t: number, yaw: number) => void;
  /** swap in the generated shelves, stool and crescent mirror (public/temple/fit/*.glb); each piece swaps on its own, a missing file keeps the procedural one; resolves to the list of pieces that arrived */
  loadGen: () => Promise<string[]>;
  setVisible: (v: boolean) => void;
  dispose: () => void;
};
const glassTex = () => canvasTex(256, 256, (g) => {
  const r = rng(11);
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#bcd7f2'); gr.addColorStop(0.6, '#e4ecf8'); gr.addColorStop(1, '#efe6f4'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  for (let n = 0; n < 9; n++) { g.fillStyle = 'rgba(255,255,255,0.65)'; const x = r() * 256, y = 40 + r() * 170; for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(x + k * 16, y + (k % 2) * 4, 22 + r() * 14, 9 + r() * 5, 0, 0, 6.3); g.fill(); } }
  g.fillStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); g.moveTo(40, 0); g.lineTo(84, 0); g.lineTo(20, 256); g.lineTo(-24, 256); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(104, 0); g.lineTo(118, 0); g.lineTo(54, 256); g.lineTo(40, 256); g.closePath(); g.fill();
});
const floorTexRoom = () => canvasTex(256, 256, (g) => {
  const r = rng(5), S = 128;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#e2d9f1' : '#f7efe3'; g.fillRect(i * S, j * S, S, S); }
  for (let n = 0; n < 60; n++) { g.fillStyle = `rgba(${r() < 0.5 ? '190,170,215' : '255,255,255'},0.12)`; g.beginPath(); g.ellipse(r() * 256, r() * 256, 10 + r() * 30, 6 + r() * 14, r() * 3, 0, 6.3); g.fill(); }
  g.strokeStyle = 'rgba(190,160,110,0.55)'; g.lineWidth = 2; g.strokeRect(0, 0, 256, 256); g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 256); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke();
});
export function buildRoom(o: { reduced?: boolean }): Room {
  const g = new THREE.Group(); g.name = 'fitting-room'; g.position.set(ROOM_AT.x, 0, ROOM_AT.z);
  const keep: { dispose(): void }[] = [];
  const own = <X extends { dispose(): void }>(x: X) => (keep.push(x), x);
  const bg = (v: Part) => own(v);
  // ---- floor: a checker disc (1 draw)
  const floorG = bg(new THREE.CircleGeometry(4.2, 40)); floorG.rotateX(-Math.PI / 2);
  { const uv = floorG.attributes.uv as THREE.BufferAttribute, p = floorG.attributes.position as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 2.2, p.getZ(i) / 2.2); }
  const ft = own(floorTexRoom()); ft.wrapS = ft.wrapT = THREE.RepeatWrapping;
  const floor = new THREE.Mesh(floorG, own(new THREE.MeshBasicMaterial({ map: ft }))); floor.position.y = 0; g.add(floor);
  // ---- the cloth wall: a round room of lavender / cream stripes with soft pleats (open toward the camera side only by distance), a gold valance ring
  const RW = 3.6, HW = 4.0;
  const wall = new THREE.CylinderGeometry(RW, RW, HW, 72, 6, true); wall.translate(0, HW / 2, 0);
  const wp = wall.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < wp.count; i++) { const a = Math.atan2(wp.getX(i), wp.getZ(i)); const k = 1 + 0.018 * Math.sin(a * 22) * (1 - wp.getY(i) / HW * 0.5); wp.setXYZ(i, wp.getX(i) * k, wp.getY(i), wp.getZ(i) * k); }
  // (owner 2026-12-29: no wall-like backdrop) soft wide pleats, the colour deepens round the sides and toward the floor, so the cloth reads as a ROUND tent
  const tmpC = new THREE.Color();
  const wallP = paintFlat(wall, (p) => { const an = Math.atan2(p.x, p.z), sh = 0.8 + 0.2 * Math.cos(an - Math.PI), vy = 0.9 + 0.1 * Math.min(1, p.y / 3); tmpC.set(stripe(an + Math.PI * 2, (Math.PI * 2) / 20, '#d3c3ee', '#f8f0e8')).lerp(new THREE.Color('#e4d9f3'), 0.3).multiplyScalar(sh * vy); return tmpC.clone(); }, undefined, 0.97);
  own(wall);
  const wallM = new THREE.Mesh(own(wallP), own(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }))); g.add(wallM);
  // ---- the tent ceiling: an inside-out cone
  const ceil = new THREE.ConeGeometry(RW + 0.1, 1.4, 36, 1, true); ceil.translate(0, HW + 0.7 - 0.05, 0);
  const ceilP = paintFlat(ceil, (p) => stripe(Math.atan2(p.x, p.z) + Math.PI * 2, (Math.PI * 2) / 12, '#c3b0e4', '#fbf3e6'), undefined, 0.92);
  g.add(new THREE.Mesh(own(ceilP), own(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }))));
  // ---- props in ONE vertex-coloured draw: pedestal, mirror frame, shelves with kazari, stool, valance, curtain tie-backs
  const P: Part[] = [], PM: Part[] = [], PS: Part[] = [], PT: Part[] = [];
  let tgt = P;
  const add = (p: Part) => tgt.push(p);
  const PED_H = 0.3;
  add(paint(new THREE.CylinderGeometry(0.72, 0.76, 0.1, 32), CREAM, T(0, 0.05, 0)));
  add(paint(new THREE.CylinderGeometry(0.62, 0.62, PED_H - 0.1, 32), '#efe4f3', T(0, 0.1 + (PED_H - 0.1) / 2, 0)));
  add(paint(new THREE.TorusGeometry(0.62, 0.025, 6, 40), GOLD, T(0, PED_H - 0.01, 0).multiply(R(Math.PI / 2, 0, 0))));
  add(paint(new THREE.TorusGeometry(0.73, 0.02, 6, 40), GOLD, T(0, 0.1, 0).multiply(R(Math.PI / 2, 0, 0))));
  // the crescent mirror on the back wall (z = -2.55): a thick gold frame, then the glass in front of it
  const MZ = -2.55, MY = 2.0, CR = 1.2, CI = 1.08, CO = 0.5;
  tgt = PM;
  add(paint(extrude(crescentShape(CR, CI, CO, 1.045), 0.07, 0.02), GOLD, T(0.1, MY, MZ - 0.06)));
  for (const [sx, sy, sc] of [[-0.95, 1.25, 0.14], [-1.5, 0.25, 0.11], [-0.7, -1.2, 0.12]] as const) add(paint(extrude(starShape(sc), 0.03, 0.006), GOLD, T(sx, MY + sy, MZ + 0.0)));
  // shelves: two tall cabinets facing the middle, three tiers each, with the kazari
  tgt = PS;
  const item = (kind: number, x: number, y: number, z: number) => {
    switch (kind) {
      case 0: // ribbon bow
        add(paint(new THREE.ConeGeometry(0.07, 0.14, 8), PINK, T(x - 0.07, y + 0.07, z).multiply(R(0, 0, Math.PI / 2))));
        add(paint(new THREE.ConeGeometry(0.07, 0.14, 8), PINK, T(x + 0.07, y + 0.07, z).multiply(R(0, 0, -Math.PI / 2))));
        add(paint(new THREE.SphereGeometry(0.04, 8, 6), '#e29aab', T(x, y + 0.07, z))); break;
      case 1: // round straw hat
        add(paint(new THREE.CylinderGeometry(0.17, 0.17, 0.015, 18), '#ecd9a6', T(x, y + 0.01, z)));
        add(paint(new THREE.SphereGeometry(0.09, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#ecd9a6', T(x, y + 0.02, z)));
        add(paint(new THREE.TorusGeometry(0.085, 0.012, 5, 14), PINK, T(x, y + 0.04, z).multiply(R(Math.PI / 2, 0, 0)))); break;
      case 2: // flower crown
        add(paint(new THREE.TorusGeometry(0.11, 0.02, 5, 16), '#86bd8f', T(x, y + 0.03, z).multiply(R(Math.PI / 2, 0, 0))));
        for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; add(paint(new THREE.SphereGeometry(0.03, 6, 5), k % 2 ? '#ffffff' : PINK, T(x + Math.cos(a) * 0.11, y + 0.05, z + Math.sin(a) * 0.11))); } break;
      case 3: // small crown
        add(paint(new THREE.CylinderGeometry(0.1, 0.09, 0.06, 12), GOLD, T(x, y + 0.03, z)));
        for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; add(paint(new THREE.ConeGeometry(0.025, 0.07, 5), GOLD, T(x + Math.cos(a) * 0.085, y + 0.095, z + Math.sin(a) * 0.085))); } break;
      case 4: // bonnet
        add(paint(new THREE.SphereGeometry(0.11, 12, 9), '#fbf3e6', T(x, y + 0.09, z).multiply(new THREE.Matrix4().makeScale(1, 0.9, 1)))); add(paint(new THREE.TorusGeometry(0.09, 0.012, 5, 14), PINK, T(x, y + 0.04, z).multiply(R(Math.PI / 2, 0, 0)))); break;
      case 5: // lavender wig on a stand
        add(paint(new THREE.CylinderGeometry(0.02, 0.03, 0.14, 6), CREAM, T(x, y + 0.07, z)));
        add(paint(new THREE.SphereGeometry(0.115, 12, 9), '#b79fdc', T(x, y + 0.2, z)));
        add(paint(new THREE.CylinderGeometry(0.1, 0.12, 0.22, 12, 1, true), '#b79fdc', T(x, y + 0.14, z))); break;
      default: // round glasses
        for (const s of [-1, 1]) add(paint(new THREE.TorusGeometry(0.045, 0.01, 5, 14), GOLD, T(x + s * 0.06, y + 0.06, z)));
        add(box(0.04, 0.01, 0.01, GOLD, x, y + 0.06, z));
    }
  };
  for (const s of [-1, 1]) {
    const sx = s * 1.85, sz = -1.55, rot = R(0, -s * 0.8, 0); // the cabinets stand ON the circle, turned to the middle (no flat wall behind them)
    const place = (px: number, py: number, pz: number) => new THREE.Vector3(px, py, pz).applyMatrix4(T(sx, 0, sz).multiply(rot));
    const sPart = (geo: Part) => { geo.applyMatrix4(T(sx, 0, sz).multiply(rot)); add(geo); };
    sPart(box(0.9, 0.12, 0.5, CREAM, 0, 0, 0)); // base
    sPart(box(0.06, 2.1, 0.5, CREAM, -0.42, 0.12, 0)); sPart(box(0.06, 2.1, 0.5, CREAM, 0.42, 0.12, 0));
    sPart(box(0.9, 0.08, 0.5, GOLD, 0, 2.22, 0)); sPart(box(0.8, 2.1, 0.04, '#e9dff3', 0, 0.12, -0.23));
    for (const y of [0.62, 1.22, 1.82]) sPart(box(0.84, 0.035, 0.46, y === 0.62 ? CREAM : CREAM, 0, y, 0.0));
    for (const y of [0.62, 1.22, 1.82]) sPart(box(0.84, 0.015, 0.46, GOLD, 0, y + 0.035, 0));
    const set = s < 0 ? [[0, 1, 2], [3, 4, 5], [6, 0, 1]] : [[5, 3, 2], [1, 6, 4], [0, 2, 3]];
    [0.62, 1.22, 1.82].forEach((y, ri) => set[ri].forEach((kind, ci) => { const p = place(-0.27 + ci * 0.27, y + 0.05, 0.04); item(kind, p.x, p.y, p.z); }));
  }
  // the stool (lavender cushion, cream legs) at the front right
  tgt = PT;
  const SX = -1.0, SZ = 1.25;
  add(paint(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 20), '#b9a3de', T(SX, 0.46, SZ)));
  add(paint(new THREE.TorusGeometry(0.3, 0.02, 5, 20), GOLD, T(SX, 0.42, SZ).multiply(R(Math.PI / 2, 0, 0))));
  for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.78; add(paint(new THREE.CylinderGeometry(0.025, 0.02, 0.42, 6), CREAM, T(SX + Math.cos(a) * 0.2, 0.21, SZ + Math.sin(a) * 0.2))); }
  tgt = P;
  // heavy curtains drawn aside at both edges of the back wall (concept A / B): eight pleats at alternating depth, a gold tie-back and tassel
  for (const sd of [-1, 1]) {
    const cxm = sd * 2.2, czm = -2.55 + Math.abs(sd) * 0.0, rotc = R(0, -sd * 0.62, 0);
    for (let i = 0; i < 9; i++) { const pw = 0.14, off = i % 2 ? 0.08 : 0; add(paint(new THREE.BoxGeometry(pw, 3.7, 0.07), i % 3 === 2 ? '#f6eddf' : i % 2 ? '#a996d6' : '#bba8e2', T(cxm, 1.95, czm).multiply(rotc).multiply(T(sd * (i * 0.12 - 0.5), 0, off)))); }
    add(paint(new THREE.TorusGeometry(0.35, 0.03, 5, 16), GOLD, T(cxm + sd * -0.02, 1.35, czm + 0.1).multiply(rotc).multiply(R(0, Math.PI / 2, 0))));
    add(paint(new THREE.ConeGeometry(0.07, 0.3, 8), GOLD, T(cxm, 1.05, czm + 0.2).multiply(rotc).multiply(R(Math.PI, 0, 0))));
  }
  // a gold valance ring at the top of the wall
  add(paint(new THREE.TorusGeometry(RW - 0.04, 0.05, 6, 60), GOLD, T(0, HW - 0.05, 0).multiply(R(Math.PI / 2, 0, 0))));
  // the lantern's gold cap and cord
  add(box(0.015, 1.1, 0.015, GOLD, 0, 3.0, 0.2));
  const props = merge(P); own(props);
  const vm = own(new THREE.MeshBasicMaterial({ vertexColors: true }));
  g.add(new THREE.Mesh(props, vm));
  // the three pieces a generated model can replace (TEMPLE-START.md section 12): mirror frame, shelves, stool; each its own merged draw, hidden when its model is in
  const procMesh = { mirror: new THREE.Mesh(own(merge(PM)), vm), shelf: new THREE.Mesh(own(merge(PS)), vm), stool: new THREE.Mesh(own(merge(PT)), vm) };
  for (const m of Object.values(procMesh)) g.add(m);
  // ---- the glass of the mirror (a textured crescent just in front of the frame) and the reflection's place
  const gs = crescentShape(CR, CI, CO, 1);
  const glass = new THREE.ShapeGeometry(gs, 24); own(glass);
  { const p = glass.attributes.position as THREE.BufferAttribute, uv = glass.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + CR) / (2 * CR), (p.getY(i) + CR) / (2 * CR)); }
  const glassMesh = new THREE.Mesh(glass, own(new THREE.MeshBasicMaterial({ map: own(glassTex()) }))); glassMesh.position.set(0.1, MY, MZ + 0.012); g.add(glassMesh);
  // ---- the lantern and two banners
  const lan = new THREE.Mesh(own(new THREE.SphereGeometry(0.34, 14, 10)), own(new THREE.MeshBasicMaterial({ map: own(lanternTex()) }))); lan.scale.set(1, 1.15, 1); lan.position.set(0, 2.55, 0.2); g.add(lan);
  const bt = own(bannerTex());
  const bm = own(new THREE.MeshBasicMaterial({ map: bt, transparent: true, side: THREE.DoubleSide }));
  const bgeo = own(new THREE.PlaneGeometry(0.62, 1.86));
  const banners = new THREE.InstancedMesh(bgeo, bm, 2); const m4 = new THREE.Matrix4();
  banners.setMatrixAt(0, m4.compose(new THREE.Vector3(-2.35, 2.45, -2.5), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)));
  banners.setMatrixAt(1, m4.compose(new THREE.Vector3(2.45, 2.45, -2.5), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1))); banners.frustumCulled = false; g.add(banners);
  // ---- the avatar's place: a stand node on the pedestal and its image in the glass (a small mirrored copy in the thick part of the crescent)
  const stand = new THREE.Group(); stand.position.set(0, PED_H, 0); g.add(stand);
  const image = new THREE.Group(); image.position.set(-0.7, MY - 0.65, MZ + 0.05); g.add(image);
  let avatar: THREE.Object3D | null = null, copy: THREE.Object3D | null = null;
  const IMG_S = 0.42;
  let genTris = 0;
  const procTris = () => Object.values(procMesh).reduce((n, m) => n + (m.visible ? tri(m.geometry) : 0), 0);
  const triCount = () => tri(props) + procTris() + genTris + tri(wallP) + tri(ceilP) + tri(floorG) + tri(glass) + 800;
  return {
    group: g, tris: triCount, stand: new THREE.Vector3(ROOM_AT.x, PED_H, ROOM_AT.z),
    setAvatar(root, scale) {
      if (avatar) { stand.remove(avatar); avatar = null; }
      if (copy) { image.remove(copy); copy = null; }
      if (!root) return;
      root.position.set(0, 0, 0); root.scale.setScalar(scale); root.visible = true; stand.add(root); avatar = root;
      copy = root.clone(true); copy.scale.setScalar(scale * IMG_S); copy.position.set(0, 0, 0); copy.scale.z *= 0.35; image.add(copy);
    },
    update(t, yaw) {
      if (avatar) { avatar.rotation.y = yaw; avatar.position.y = o.reduced ? 0 : Math.sin(t * 1.6) * 0.012; }
      if (copy) copy.rotation.y = Math.PI - yaw; // the image of something that faces the camera shows its back
    },
    async loadGen() {
      const got: string[] = [];
      const tex = (m: { map: THREE.Texture }, side: THREE.Side = THREE.FrontSide) => own(new THREE.MeshBasicMaterial({ map: own(m.map), side }));
      await Promise.all([
        loadGateGlb('shelf', 'fit').then((sh) => {
          const im = new THREE.InstancedMesh(own(sh.geo), tex(sh, THREE.DoubleSide), 2), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
          [-1, 1].forEach((s, k) => im.setMatrixAt(k, m4.compose(new THREE.Vector3(s * 1.85, 0, -1.55), q.setFromEuler(e.set(0, -s * 0.8, 0)), new THREE.Vector3(1, 1, 1))));
          im.frustumCulled = false; g.add(im); procMesh.shelf.visible = false; genTris += tri(sh.geo) * 2; got.push('shelf');
        }).catch(() => undefined),
        loadGateGlb('stool', 'fit').then((st) => {
          const m = new THREE.Mesh(own(st.geo), tex(st)); m.position.set(-1.0, 0, 0.95); m.rotation.y = 0.5; g.add(m); procMesh.stool.visible = false; genTris += tri(st.geo); got.push('stool');
        }).catch(() => undefined),
        loadGateGlb('mirror', 'fit').then((mi) => {
          const m = new THREE.Mesh(own(mi.geo), tex(mi)); m.position.set(0, 0, MZ + 0.35); m.frustumCulled = false; g.add(m);
          procMesh.mirror.visible = false; glassMesh.visible = false; image.visible = false; genTris += tri(mi.geo); got.push('mirror');
        }).catch(() => undefined),
      ]);
      return got;
    },
    setVisible: (v) => { g.visible = v; },
    dispose: () => { g.removeFromParent(); for (const k of keep) k.dispose(); },
  };
}
