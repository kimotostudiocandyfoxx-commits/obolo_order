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

/** bones with local translations + world joint positions, in BONES order */
export function bonesOf(fit) {
  const { J, tips } = jointsOf(fit); const idx = BONE_INDEX;
  return BONES.map((b) => { const w = J[b.name]; const pw = b.parent ? J[b.parent] : [0, 0, 0]; return { name: b.name, parent: b.parent ? idx[b.parent] : -1, t: [w[0] - pw[0], w[1] - pw[1], w[2] - pw[2]], world: w, tip: tips[b.name] ?? null }; });
}
