import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from './paint';
import { paintVerts, type Design } from './padDesigns';
import type { PadVariant } from '@/lib/moon3d/summon';
import type { ShellData } from './shellGlb';

/**
 * The SHELL pads (owner's favourite: ?pad=5 classic scallop = 5a, ?pad=7 conch / spiral hybrid = 5b, ?pad=8 big cloud-edged clam with a crescent pearl = 5c).
 * One merged mesh; the LID's vertices carry aLid = 1 and the stone material (SummonPad.tsx) swings them about the hinge by uLidA in the vertex shader, so the lid
 * opens and shuts with no extra draw. The lid is modelled SHUT (lying over the bowl); open = rotated about the hinge by LID_OPEN (about 55 degrees), so it frames the hologram
 * from behind without hiding it. Flat hand-painted look through vertex colours: a nacre pink-cream gradient inside the bowl, ribs and groove shading outside,
 * a darker warm rose-brown lip line so it reads on the pale quilt floor. <= 2.5k triangles each. No glow.
 */
export const LID_OPEN = 1.15; // rad, ~66 deg: more upright than the 55 asked for, so that from the plaza camera (33 deg down) the lid stands behind the bowl instead of reading as a flat disc
const C = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
const CREAM = C(0.98, 0.88, 0.78), BLUSH = C(1, 0.7, 0.78), ROSE = C(0.8, 0.42, 0.5), LIP = C(0.5, 0.26, 0.32), NACRE = C(1, 0.85, 0.88), WHITE = C(1, 0.97, 0.95), LILAC = C(0.78, 0.72, 0.94);
const mix = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, Math.min(1, Math.max(0, t)));
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

type Pt = { r: number; y: number; col: (a: number, rib: number) => THREE.Color; groove?: number };
type ShellOpts = { seg: number; ribs: number; rim: number; groove: number; fan: number; hingeZ: number };
/** a ribbed, scalloped, fan-squashed surface of revolution built by hand (so the colours can follow the ribs); the profile is a closed loop (a thick wall) */
function shellLathe(R: number, prof: Pt[], o: ShellOpts, closed = true): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const n = prof.length;
  for (let i = 0; i < o.seg; i++) {
    const a = (i / o.seg) * Math.PI * 2;
    const rib = 0.5 + 0.5 * Math.cos(a * o.ribs); // 1 on a rib's crest, 0 in a groove
    for (let j = 0; j < n; j++) {
      const p = prof[j];
      const t = smooth(0.25, 1, p.r / R);
      let r = p.r * (1 + o.rim * (rib - 0.5) * smooth(0.7, 1, p.r / R));
      let x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (z < 0) z *= o.fan; // the fan: the back (hinge side) is flatter than the front
      const y = p.y - o.groove * (1 - rib) * t * (p.groove ?? 1);
      pos.push(x, y, z);
      const c = p.col(a, rib);
      col.push(c.r * 0.9, c.g * 0.9, c.b * 0.9);
    }
  }
  for (let i = 0; i < o.seg; i++) {
    const i2 = (i + 1) % o.seg;
    for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = i2 * n + j, c = i2 * n + j + 1, d = i * n + j + 1; idx.push(a, b, d, b, c, d); }
    if (closed) { const j = n - 1, a = i * n + j, b = i2 * n + j, c = i2 * n, d = i * n; idx.push(a, b, d, b, c, d); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const uv = new Float32Array((pos.length / 3) * 2); for (let k = 0; k < pos.length / 3; k++) { uv[k * 2] = pos[k * 3] * 0.5 + 0.5; uv[k * 2 + 1] = pos[k * 3 + 2] * 0.5 + 0.5; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const flag = (g: THREE.BufferGeometry, lid: number) => { g.setAttribute('aLid', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(lid), 1)); return g; };
const ensureIdx = (g: THREE.BufferGeometry) => (g.index ? g : (g.setIndex([...Array(g.attributes.position.count).keys()]), g));
const pearl = (x: number, y: number, z: number, s: number, c: THREE.Color, lid: number, seed: number, w = 8, h = 5) => { const g = new THREE.SphereGeometry(s, w, h); g.scale(1, 0.62, 1); g.translate(x, y, z); return flag(paintVerts(g, c, 0.04, seed), lid); };

export function buildShell(v: PadVariant, R: number, light: boolean): Design {
  const bowl: THREE.BufferGeometry[] = [], lid: THREE.BufferGeometry[] = [];
  const inst: number[][] = [];
  const rr = rng(500 + v);
  const add = (type: number, x: number, y: number, z: number, w: number, h: number, rot: number, g: number, seed: number, speed: number, p1: number, p2: number) => inst.push([x, y, z, type, w, h, rot, g, seed, speed, p1, p2]);
  const SEG = light ? 26 : v === 8 ? 28 : 34;
  const hingeZ = -R * 0.8;
  let top = 0.13, hingeY = 0.27;
  // colours by profile point: outside = cream-rose with rib shading, lip = dark rose line, inside = nacre gradient
  const outside = (k: number) => (_a: number, rib: number) => mix(mix(ROSE, CREAM, 0.05 + 0.95 * smooth(0.2, 0.8, rib)), WHITE, k);
  const lipC = () => LIP.clone();
  const inside = (t: number) => (_a: number, rib: number) => mix(mix(BLUSH, NACRE, t), CREAM, 0.3 * smooth(0.2, 0.8, rib) + t * 0.4);

  if (v === 5) {
    // 5a: a classic scallop
    const o: ShellOpts = { seg: SEG, ribs: 13, rim: 0.07, groove: 0.03, fan: 0.8, hingeZ };
    const bowlProf: Pt[] = [
      { r: 0, y: 0.02, col: outside(0.1) }, { r: R * 0.7, y: 0.02, col: outside(0.1) }, { r: R * 0.98, y: 0.1, col: outside(0.1) }, { r: R * 1.06, y: 0.23, col: outside(0.2), groove: 0.4 },
      { r: R * 1.03, y: 0.3, col: lipC, groove: 0 }, { r: R * 0.95, y: 0.29, col: lipC, groove: 0 }, { r: R * 0.9, y: 0.23, col: inside(0.9) }, { r: R * 0.65, y: 0.14, col: inside(0.55) }, { r: R * 0.3, y: 0.115, col: inside(0.25) }, { r: 0, y: 0.11, col: inside(0.15) },
    ];
    bowl.push(flag(shellLathe(R, bowlProf, o), 0));
    const lidProf: Pt[] = [
      { r: R * 1.06, y: 0.28, col: lipC, groove: 0 }, { r: R * 1.04, y: 0.36, col: outside(0.1) }, { r: R * 0.86, y: 0.56, col: outside(0) }, { r: R * 0.56, y: 0.74, col: outside(0.1) }, { r: R * 0.26, y: 0.82, col: outside(0.25) }, { r: 0, y: 0.84, col: outside(0.3) },
      { r: 0, y: 0.78, col: inside(0.2) }, { r: R * 0.3, y: 0.76, col: inside(0.3) }, { r: R * 0.6, y: 0.68, col: inside(0.6) }, { r: R * 0.88, y: 0.5, col: inside(0.85) }, { r: R * 0.99, y: 0.33, col: inside(1) },
    ];
    lid.push(flag(shellLathe(R, lidProf, o), 1));
    // the hinge: a soft cream pill with two small ears
    const h = new THREE.CapsuleGeometry(0.1, R * 0.5, 4, 8); h.rotateZ(Math.PI / 2); h.translate(0, hingeY, hingeZ + 0.02); bowl.push(flag(paintVerts(h, mix(CREAM, ROSE, 0.3), 0.05, 5), 0));
    for (const sx of [-1, 1]) { const e = new THREE.SphereGeometry(0.17, 8, 5); e.scale(1.3, 0.35, 0.8); e.translate(sx * R * 0.62, 0.2, hingeZ + 0.1); bowl.push(flag(paintVerts(e, mix(CREAM, ROSE, 0.4), 0.05, 6 + sx), 0)); }
    bowl.push(pearl(-R * 0.32, 0.135, R * 0.42, 0.065, WHITE, 0, 11), pearl(R * 0.12, 0.135, R * 0.52, 0.045, WHITE, 0, 12), pearl(R * 0.4, 0.14, R * 0.35, 0.055, C(1, 0.92, 0.95), 0, 13));
    top = 0.13; hingeY = 0.27;
  } else if (v === 7) {
    // 5b: a conch / spiral hybrid: a wide flared smooth mouth (the bowl), a coiled whorl tower behind it, a round operculum for the lid
    const o: ShellOpts = { seg: SEG, ribs: 0, rim: 0, groove: 0, fan: 0.9, hingeZ };
    const bowlProf: Pt[] = [
      { r: 0, y: 0.02, col: outside(0.1) }, { r: R * 0.7, y: 0.02, col: outside(0.1) }, { r: R * 1.0, y: 0.1, col: outside(0.15) }, { r: R * 1.12, y: 0.24, col: outside(0.3) },
      { r: R * 1.08, y: 0.33, col: lipC, groove: 0 }, { r: R * 1.0, y: 0.32, col: lipC, groove: 0 }, { r: R * 0.95, y: 0.24, col: inside(0.9) }, { r: R * 0.65, y: 0.14, col: inside(0.55) }, { r: R * 0.3, y: 0.115, col: inside(0.25) }, { r: 0, y: 0.11, col: inside(0.15) },
    ];
    bowl.push(flag(shellLathe(R, bowlProf, o), 0));
    // the whorl: a spiral tube that narrows, banded pink / cream, standing behind the mouth and leaning back
    const pts: THREE.Vector3[] = [];
    const N = 22;
    for (let i = 0; i <= N; i++) { const t = i / N, a = t * Math.PI * 5.2, rad = 0.55 * R * (1 - t * 0.8); pts.push(new THREE.Vector3(Math.cos(a) * rad * 0.9, 0.34 + t * 1.05 * R, hingeZ - 0.15 + Math.sin(a) * rad * 0.45 - t * 0.25)); }
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 56, 0.22 * R, 7, false);
    const tp = tube.attributes.position, taper = new Float32Array(tp.count * 3);
    for (let i = 0; i < tp.count; i++) { const t = Math.min(1, Math.max(0, (tp.getY(i) - 0.3) / (1.05 * R))); const c = mix(mix(BLUSH, CREAM, 0.5 + 0.5 * Math.sin(t * 30)), WHITE, t * 0.4); taper[i * 3] = c.r * 0.9; taper[i * 3 + 1] = c.g * 0.9; taper[i * 3 + 2] = c.b * 0.9; }
    tube.setAttribute('color', new THREE.BufferAttribute(taper, 3));
    // taper the tube toward the tip
    for (let i = 0; i < tp.count; i++) { const t = Math.min(1, Math.max(0, (tp.getY(i) - 0.34) / (1.05 * R))); const k = 1 - t * 0.7; const cx = 0, cz = hingeZ - 0.15 - t * 0.25; tp.setX(i, cx + (tp.getX(i) - cx) * (0.55 + 0.45 * k)); tp.setZ(i, cz + (tp.getZ(i) - cz) * (0.6 + 0.4 * k)); }
    tube.computeVertexNormals();
    bowl.push(flag(ensureIdx(tube), 0));
    // the operculum: a round plate with a spiral groove, hinged at the back, lies over the mouth when shut
    const lidProf: Pt[] = [
      { r: R * 1.04, y: 0.34, col: lipC, groove: 0 }, { r: R * 0.98, y: 0.4, col: outside(0.2) }, { r: R * 0.6, y: 0.46, col: outside(0.35) }, { r: 0, y: 0.48, col: outside(0.4) },
      { r: 0, y: 0.43, col: inside(0.3) }, { r: R * 0.6, y: 0.41, col: inside(0.6) }, { r: R * 0.97, y: 0.36, col: inside(0.9) },
    ];
    lid.push(flag(shellLathe(R, lidProf, { ...o, ribs: 7, groove: 0.035, rim: 0.03 }), 1));
    bowl.push(pearl(-R * 0.3, 0.135, R * 0.45, 0.06, WHITE, 0, 21), pearl(R * 0.25, 0.135, R * 0.5, 0.045, WHITE, 0, 22));
    top = 0.13; hingeY = 0.3;
  } else {
    // 5c: a larger cloud-edged clam: puffy cloud-bump rims on both valves, plush smooth lid, a crescent pearl on the back lip
    const RR = R * 1.1;
    const o: ShellOpts = { seg: SEG, ribs: 9, rim: 0.0, groove: 0.018, fan: 0.88, hingeZ: -RR * 0.8 };
    const bowlProf: Pt[] = [
      { r: 0, y: 0.03, col: outside(0.2) }, { r: RR * 0.7, y: 0.03, col: outside(0.2) }, { r: RR * 0.96, y: 0.1, col: outside(0.25) }, { r: RR * 1.0, y: 0.2, col: outside(0.3) },
      { r: RR * 0.97, y: 0.27, col: lipC, groove: 0 }, { r: RR * 0.9, y: 0.26, col: inside(0.9) }, { r: RR * 0.62, y: 0.15, col: inside(0.55) }, { r: RR * 0.3, y: 0.125, col: inside(0.25) }, { r: 0, y: 0.12, col: inside(0.15) },
    ];
    bowl.push(flag(shellLathe(RR, bowlProf, o), 0));
    const lidProf: Pt[] = [
      { r: RR * 1.0, y: 0.26, col: lipC, groove: 0 }, { r: RR * 0.99, y: 0.36, col: outside(0.3) }, { r: RR * 0.8, y: 0.6, col: outside(0.25) }, { r: RR * 0.5, y: 0.78, col: outside(0.35) }, { r: 0, y: 0.84, col: outside(0.4) },
      { r: 0, y: 0.78, col: inside(0.3) }, { r: RR * 0.5, y: 0.72, col: inside(0.55) }, { r: RR * 0.82, y: 0.54, col: inside(0.85) }, { r: RR * 0.96, y: 0.31, col: inside(1) },
    ];
    lid.push(flag(shellLathe(RR, lidProf, o), 1));
    // cloud bumps along both rims
    const n = light ? 10 : 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, z = Math.sin(a), rad = RR * 1.0, zz = z < 0 ? z * rad * 0.88 : z * rad;
      bowl.push(pearl(Math.cos(a) * rad, 0.24, zz, 0.15, mix(CREAM, WHITE, 0.5), 0, 30 + i, 6, 4));
      if (i % 2 === 0) lid.push(pearl(Math.cos(a) * rad * 0.97, 0.3, (z < 0 ? z * 0.88 : z) * rad * 0.97, 0.13, mix(CREAM, WHITE, 0.4), 1, 60 + i, 6, 4));
    }
    // the crescent pearl on the back lip of the bowl (flat, pale gold-cream)
    const cres = new THREE.TorusGeometry(0.17, 0.055, 6, 14, Math.PI * 1.35); cres.rotateZ(Math.PI * 0.82); cres.rotateX(-0.5); cres.translate(0, 0.37, -RR * 0.74);
    bowl.push(flag(paintVerts(cres, C(1, 0.92, 0.66), 0.05, 41), 0));
    bowl.push(pearl(-RR * 0.3, 0.145, RR * 0.45, 0.06, WHITE, 0, 42), pearl(RR * 0.22, 0.145, RR * 0.52, 0.045, WHITE, 0, 43));
    top = 0.13; hingeY = 0.26;
    void LILAC;
  }
  const geo = mergeGeometries([...bowl, ...lid], false)!;
  [...bowl, ...lid].forEach((g) => g.dispose());
  // the idle vision: a few flat dabs and strokes over the open bowl, one thin ring band at the lip
  const RS = v === 8 ? R * 1.1 : R;
  add(0, 0, 0.36, 0, RS * 0.78, 0.8, rr() * 6, 0, rr(), 0.18, 0, 0.4);
  for (let i = 0; i < (light ? 4 : 7); i++) add(1, (rr() - 0.5) * RS * 0.7, 0.3, (rr() - 0.2) * RS * 0.5, 0.09 + rr() * 0.07, 0.5 + rr() * 0.4, 0, 0, rr(), 0.1 + rr() * 0.1, 0, 0.8);
  for (let i = 0; i < (light ? 5 : 9); i++) add(2, 0, 0.3, 0, 0.07 + rr() * 0.08, RS * (0.3 + rr() * 0.4), 0, 0, rr(), 0.1 + rr() * 0.12, 0, 0.9);
  // the soft shadow disc under the shell (type 5: a flat dark-lilac filled ellipse)
  add(5, 0, 0.012, 0.05, RS * 1.45, 0, 0, 0, 0.5, 0, 5, 0.34);
  // the seam pulse (group 3): flat marks round the closed seam, shown by uSeam (SummonPad.tsx)
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + rr() * 0.3; add(2, Math.cos(a) * RS * 0.95, 0.3, Math.sin(a) * RS * 0.8, 0.06 + rr() * 0.05, 0.0, 0, 3, rr(), 0.3 + rr() * 0.4, 0, 0.9); }
  return { geo, top, inst, reflect: false, dial: false, lid: { hingeY, hingeZ: v === 8 ? -R * 1.1 * 0.8 : hingeZ, open: LID_OPEN } };
}

/** the modelled shell (summon_shell.glb): its merged geometry, its own texture, the lid hinge; the vision marks are the procedural clam's, lifted to the bowl floor */
export function buildGlbShell(sh: ShellData, R: number, light: boolean): Design {
  const base = buildShell(8, R, light);
  const k = R; // the modelled bowl is 2.3 wide at R = 1: it is scaled to the pad's radius (a clone: the loaded geometry is cached)
  const geo = sh.geo.clone(); geo.scale(k, k, k);
  const top = sh.floorY * k + 0.02;
  const dy = top - base.top;
  for (const i of base.inst) if (i[3] !== 5) i[1] += dy; // everything but the ground shadow rides up to the modelled bowl's floor
  base.geo.dispose();
  return { geo, top, inst: base.inst, reflect: false, dial: false, lid: { hingeY: sh.hingeY * k, hingeZ: sh.hingeZ * k, open: LID_OPEN, modelled: sh.thetaM }, map: sh.map };
}
