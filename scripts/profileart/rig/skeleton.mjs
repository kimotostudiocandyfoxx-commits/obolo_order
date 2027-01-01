// The ONE skeleton of the 8 animals (same bone names / hierarchy, joints fitted per animal from fits.json). Bone rest rotation = identity (world-aligned axes), so a clip written for one animal retargets to all.
// Axes (model space): +y up, +z the animal faces, +x = the animal's LEFT (it faces +z, so +x is its left hand side).
export const BONES = [
  ['root', null], ['hips', 'root'], ['spine', 'hips'], ['chest', 'spine'], ['neck', 'chest'], ['head', 'neck'],
  ['earL', 'head'], ['earR', 'head'],
  ['upperArmL', 'chest'], ['foreArmL', 'upperArmL'], ['handL', 'foreArmL'], ['upperArmR', 'chest'], ['foreArmR', 'upperArmR'], ['handR', 'foreArmR'],
  ['upperLegL', 'hips'], ['lowerLegL', 'upperLegL'], ['footL', 'lowerLegL'], ['upperLegR', 'hips'], ['lowerLegR', 'upperLegR'], ['footR', 'lowerLegR'],
  ['tail1', 'hips'], ['tail2', 'tail1'], ['tail3', 'tail2'],
  ['hemFL', 'hips'], ['hemFR', 'hips'], ['hemBL', 'hips'], ['hemBR', 'hips'],
].map(([name, parent]) => ({ name, parent }));
export const BONE_NAMES = BONES.map((b) => b.name);
export const BONE_INDEX = Object.fromEntries(BONE_NAMES.map((n, i) => [n, i]));
const mir = (p) => [-p[0], p[1], p[2]];

/** world rest position of every joint + the tip of leaf bones, from one animal's fit (see fits.json) */
export function jointsOf(fit) {
  const f = fit, J = {};
  J.root = [f.x0, 0, f.z0 ?? 0]; J.hips = [f.x0, f.hipY, 0]; J.spine = [f.x0, f.spineY, 0]; J.chest = [f.x0, f.chestY, 0]; J.neck = [f.x0, f.neckY, 0]; J.head = [f.x0, f.headY, f.headZ ?? 0.02];
  const sh = (p, side) => (side === 'L' ? p : mir(p));
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1; const O = (p) => [f.x0 + sg * p[0], p[1], p[2]];
    J['ear' + s] = O(f.ear.base); J['upperArm' + s] = O(f.arm.shoulder); J['foreArm' + s] = O(f.arm.elbow); J['hand' + s] = O(f.arm.wrist);
    J['upperLeg' + s] = O(f.leg.hip); J['lowerLeg' + s] = O(f.leg.knee); J['foot' + s] = O(f.leg.ankle);
  }
  const T = f.tail; J.tail1 = [f.x0 + T[0][0], T[0][1], T[0][2]]; J.tail2 = [f.x0 + T[1][0], T[1][1], T[1][2]]; J.tail3 = [f.x0 + T[2][0], T[2][1], T[2][2]];
  const hr = f.hem; // hem bones sit at the hem height on a circle (radius / squash from the robe), 4 sectors
  J.hemFL = [f.x0 + hr.x, hr.y, hr.zf]; J.hemFR = [f.x0 - hr.x, hr.y, hr.zf]; J.hemBL = [f.x0 + hr.x, hr.y, hr.zb]; J.hemBR = [f.x0 - hr.x, hr.y, hr.zb];
  const tips = { headTip: [f.x0, 1.0, J.head[2]], earL: O2(f, f.ear.tip, 1), earR: O2(f, f.ear.tip, -1), handL: O2(f, f.arm.tip, 1), handR: O2(f, f.arm.tip, -1), footL: O2(f, f.leg.toe, 1), footR: O2(f, f.leg.toe, -1), tail3: [f.x0 + T[3][0], T[3][1], T[3][2]] };
  return { J, tips };
}
const O2 = (f, p, sg) => [f.x0 + sg * p[0], p[1], p[2]];

// ---- T / A-pose source bodies (design/spec/moon-core/TPOSE-EXPERIMENT.md) ------------------------------------------------------------------------------------------------------------------
// A fit may carry fit.bind = { arm: { shoulder, elbow, wrist, tip } } = the arm joints of the SOURCE MESH (T: arm along +x, A: 40 deg down), while fit.arm stays the STANDING layout the runtime nodes / clips use
// (same bone names, same node rest translations, identity rest rotations: every clip keeps working). The glb's inverseBindMatrices are the T / A bind (rotation + translation) of the three arm bones, so the identity pose
// (= "standing") is the source mesh skinned DOWN into the hanging pose; clip rotations that lift the arm bring the mesh back towards its bind shape.
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; const nrm3 = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
/** 3x3 (row-major) rotation taking unit vector a to unit vector b (shortest arc) */
export function arcMat(a, b) {
  a = nrm3(a); b = nrm3(b); const v = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  if (c < -0.99999) return [-1, 0, 0, 0, -1, 0, 0, 0, 1]; const k = 1 / (1 + c);
  return [1 + k * (-v[2] * v[2] - v[1] * v[1]), -v[2] + k * v[0] * v[1], v[1] + k * v[0] * v[2], v[2] + k * v[0] * v[1], 1 + k * (-v[2] * v[2] - v[0] * v[0]), -v[0] + k * v[1] * v[2], -v[1] + k * v[0] * v[2], v[0] + k * v[1] * v[2], 1 + k * (-v[1] * v[1] - v[0] * v[0])];
}
/** the STANDING arm joints of a bind arm: shoulder kept, every segment keeps its length and takes the direction of the template standing arm (default = the wolf's) */
export const STAND_DIRS = { upper: [0.035, -0.16, 0], fore: [0.025, -0.07, 0.02], hand: [0, -0.1, 0.01] };
export function hangArm(b, dirs = STAND_DIRS) {
  const len = (p, q) => Math.hypot(...sub3(q, p)); const step = (p, d, L) => { const u = nrm3(d); return [p[0] + u[0] * L, p[1] + u[1] * L, p[2] + u[2] * L]; };
  const elbow = step(b.shoulder, dirs.upper, len(b.shoulder, b.elbow)), wrist = step(elbow, dirs.fore, len(b.elbow, b.wrist)), tip = step(wrist, dirs.hand, len(b.wrist, b.tip));
  return { shoulder: [...b.shoulder], elbow, wrist, tip };
}
/** weights / mask code must see the SOURCE pose: arm joints of the bind, plain tube weighting (no sleeve cut / tube: the source mesh already has real sleeves); fit.bindArmSkin = also run the cloth-geodesic armSkin pass (weights.mjs) on the bind arm */
export const weightFit = (fit) => (fit.bind ? { ...fit, arm: fit.bind.arm, legacyArm: !fit.bindArmSkin, cutShoulder: undefined } : fit);
/** 4x4 column-major inverse bind matrix per bone, or null for every bone whose bind is pure translation */
export function bindIbms(fit) {
  if (!fit.bind) return null; const { J, tips } = jointsOf(fit); const { J: Jb, tips: tb } = jointsOf({ ...fit, arm: fit.bind.arm }); const out = {};
  for (const s of ['L', 'R']) {
    const seg = { ['upperArm' + s]: ['foreArm' + s, null], ['foreArm' + s]: ['hand' + s, null], ['hand' + s]: [null, 'hand' + s] };
    for (const [bn, [child, tipOf]] of Object.entries(seg)) {
      const a = child ? sub3(J[child], J[bn]) : sub3(tips[tipOf], J[bn]), b = child ? sub3(Jb[child], Jb[bn]) : sub3(tb[tipOf], Jb[bn]);
      const R = arcMat(a, b); // bind world rotation (stand -> bind)
      // IBM = R^T * T(-Jb): rows of R^T are the columns of R; column-major output
      const m = new Array(16).fill(0); const p = Jb[bn];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) m[c * 4 + r] = R[c * 3 + r]; // R is row-major, R^T[r][c] = R[c][r]: written column-major (column c, row r)
      for (let r = 0; r < 3; r++) m[12 + r] = -(m[0 * 4 + r] * p[0] + m[1 * 4 + r] * p[1] + m[2 * 4 + r] * p[2]); m[15] = 1; out[bn] = m;
    }
  }
  return out;
}
/** bones with local translations + world joint positions, in BONES order (ibm = inverse bind matrix when the fit has a T / A bind) */
export function bonesOf(fit) {
  const { J, tips } = jointsOf(fit); const idx = BONE_INDEX; const ib = bindIbms(fit);
  return BONES.map((b) => { const w = J[b.name]; const pw = b.parent ? J[b.parent] : [0, 0, 0]; return { name: b.name, parent: b.parent ? idx[b.parent] : -1, t: [w[0] - pw[0], w[1] - pw[1], w[2] - pw[2]], world: w, tip: tips[b.name] ?? null, ...(ib?.[b.name] ? { ibm: ib[b.name] } : {}) }; });
}
