import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HIP_Y, LEG_A0, LEG_A1, LEG_TRI, cadenceFor, gaitFor, strideFig } from '@/lib/trip3d/gait';
import { ROBE_GLSL_DECL, ROBE_GLSL_FRAG, robeVec, type RobeVec } from '@/lib/memberColor/robe3d';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { RobeStyle } from '@/lib/memberColor/robeRecolour';
import { createFriendKits, loadHead, ROBE_RED, type HeadPart, type KitDraw } from '@/lib/trip3d/friendKits';
import {
  JUPITER_NECK, MOON_CHIN, MOON_FRIEND, NECK_PATCH, SKIN_DEFAULT, bodyFromGltf, chinOf, skinMaskOf, skinOf, type MoonKitOptions,
} from '@/lib/trip3d/moonFriendKits';

/**
 * MOON WALK KIT (owner 2026-12-20: on the Moon the friends and the hero WALK and RUN on the ground, with the same shared chibi body).
 *
 * `createMoonWalkKits(o)` has the same signature and return shape as createMoonFriendKits / createFriendKits ({ group, setHeads, update, circleOf,
 * headMesh, tris }) plus setMotion / motionOf / bodyKind. The head side is Jupiter's own code, as in the floating kit (real heads for the nearest,
 * baked yaw cards for the rest). The body is ONE standing chibi mesh (public/lab/moon/friend_body_stand.glb: 1150 triangles, a 512 px texture,
 * origin at the feet, front +z) drawn as ONE instanced mesh. There is no skeleton: the walk / run / idle pose is a VERTEX SHADER deformation
 * driven by soft region weights that are computed once from the vertex positions (walkRigOf) and a per-friend vec4 (aMove: phase, amp, run, idleT):
 *   legs   swing from the hips in opposite phase, the swinging foot lifts; arms swing from the shoulders against the legs (run: forearm bend)
 *   torso  bobs (twice per cycle), leans forward (run more), twists a little, sways side to side; the robe hem drags and sways
 *   idle   breathing and a slow weight shift (amp 0)
 * The head follows the body's neck exactly (walkNeckShift mirrors the shader), so the chin never leaves the collar.
 *
 * Driving it (lib/moon3d): `kit.setMotion(id, { mode: 'idle' | 'walk' | 'run', speed?: world units / s, heading?: rad })` per friend (id = KitDraw.id,
 * or the list index when there is none). Without setMotion a friend idles. The phase is integrated from the cadence, so a change of mode blends
 * smoothly (amp / run are low-passed). `speed` (when given) sets the cadence: one cycle covers WALK_STRIDE figure units of ground (x KitDraw.s).
 */
export type MoonGait = 'idle' | 'walk' | 'run';
export type MoonMotion = { mode: MoonGait; speed?: number; heading?: number; /** 0..1: how much of a run the pose is (default: 1 for 'run', else 0). A continuous value blends walk -> run with the speed (no snap at a threshold) */ run?: number };

/** the standing body: neck (the head anchor), figure units above the feet; the hip and shoulder pivots the shader swings about */
export const WALK = {
  url: '/lab/moon/friend_body_stand.glb',
  /** the head anchor: the collar top is at 0.54, the jaw sits 0.07 inside it (the same fit as the floating body) */
  neck: 0.47,
  hipY: HIP_Y, hipX: 0.045,
  shoulderY: 0.4, shoulderX: 0.11,
  elbowY: 0.31, elbowX: 0.165,
  /** ground covered by one full cycle (two steps) at full amplitude, figure units (lib/trip3d/gait.ts: 4 * hipY * sin(leg amplitude): the planted boot does not slide) */
  stride: strideFig(1, 0),
  strideRun: strideFig(1, 1),
  /** the cadences (cycles per second) used when no ground speed is given */
  walkHz: 1.6,
  runHz: 2.0,
  /** the tap / hit circle for a standing friend (figure units above the feet) */
  hitCy: 0.39,
  hitR: 0.4,
  height: 0.47 + 0.31,
  /** rest pose of the arms (owner 12/23, stage 3B): hang DOWN like the member's 2D figure. Radians the sleeves are rotated in about each shoulder (the modelled body holds them out); 0 = the old pose */
  armDown: 0.7,
} as const;
const robeVecs = new Map<string, RobeVec>();
const robeVecCached = (c: MemberColorId, st: RobeStyle): RobeVec => { const k = c + '|' + st; let v = robeVecs.get(k); if (!v) robeVecs.set(k, (v = robeVec(c, st))); return v; };
/** the pivots and anchors a body needs: the Moon body (WALK) or the body modelled from the shared 2D figure body (FIG_BODY, stage 3B) */
export type BodyProfile = { url: string; neck: number; hipY: number; hipX: number; shoulderY: number; shoulderX: number; elbowY: number; elbowX: number; armDown: number; walkHz: number; runHz: number; stride: number; strideRun: number; neckPatch: boolean; /** the robe mask atlas of this body (R coat, G trim, B gem, A tassels + cords): the member colour is evaluated against it in the fragment shader (lib/memberColor/robe3d.ts); absent = no robe recolour */ maskUrl?: string; /** optional: where the colour-rule skin mask may apply (hands, neck stump): the colour rule alone also catches worn patches of the robe trim */ skinGate?: (x: number, y: number) => boolean; /** the soft region weights (left leg, right leg, left arm, right arm) per vertex */ rig: (geo: THREE.BufferGeometry) => Float32Array };
/**
 * THE FIGURE BODY (stage 3B, owner 12/23: "build the 3D body from the 2D body the generator makes for everyone, no pose change"): public/lab/head3d/body/body-fig.glb, made by
 * scripts/head3d/body-lab.mjs (head-less turnaround of the figure body -> Tripo) and scripts/head3d/body-derive.mjs (front +z, feet at 0, the clasp at 0.4026 = the 2D figure's clasp
 * height, 4000 triangles, 1024 webp). Arms already hang down (no armDown), the neck is the model's own skin-coloured stump (no neck patch). `neck` = where the head's chin seat is measured from.
 */
export const FIG_BODY_URL = '/lab/head3d/body/body-fig.glb';
export const FIG_BODY: BodyProfile = {
  url: FIG_BODY_URL, neck: 0.47, hipY: 0.19, hipX: 0.04, shoulderY: 0.4, shoulderX: 0.09, elbowY: 0.33, elbowX: 0.12, armDown: 0,
  walkHz: 1.6, runHz: 2.0, stride: strideFig(1, 0), strideRun: strideFig(1, 1), neckPatch: false, maskUrl: '/lab/head3d/body/body-fig.mask.png',
  skinGate: (x, y) => (Math.abs(x) > 0.125 && y > 0.2 && y < 0.24) || (y > 0.45 && Math.abs(x) < 0.07),
  rig(geo) {
    const P = geo.attributes.position as THREE.BufferAttribute;
    const out = new Float32Array(P.count * 4);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i);
      // legs: boots and trousers, fading out through the robe hem (the hem rides along a little); the side from x
      const leg = ss(0.2, 0.12, y);
      const left = ss(-0.01, 0.015, x);
      out[i * 4] = leg * left; out[i * 4 + 1] = leg * (1 - left);
      // arms: sleeves, cuffs and hands, out beside the torso (|x| > 0.1) between the shoulder and the lower hem
      const arm = ss(0.1, 0.125, Math.abs(x)) * ss(0.25, 0.29, y) * ss(0.47, 0.42, y);
      out[i * 4 + 2] = arm * left; out[i * 4 + 3] = arm * (1 - left);
    }
    return out;
  },
};
/** the Moon body as a profile (what every friend wore before stage 3B) */
export const MOON_BODY: BodyProfile = { url: WALK.url, neck: WALK.neck, hipY: WALK.hipY, hipX: WALK.hipX, shoulderY: WALK.shoulderY, shoulderX: WALK.shoulderX, elbowY: WALK.elbowY, elbowX: WALK.elbowX, armDown: WALK.armDown, walkHz: WALK.walkHz, runHz: WALK.runHz, stride: WALK.stride, strideRun: WALK.strideRun, neckPatch: true, rig: (g) => walkRigOf(g) };
/** the whole standing friend (feet to top of head) against a Jupiter friend (0.635) */
export const WALK_HEIGHT_UNITS = WALK.height / (JUPITER_NECK + MOON_FRIEND.headH);

const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** the pose scalars of one friend: amp 0..1 (0 = idle, 1 = moving), run 0..1 (walk -> run), phase (rad), idleT (s) */
export function walkPose(amp: number, run: number, ph: number, idleT: number) {
  const sw = Math.sin(ph);
  return {
    sw,
    bob: amp * (0.004 + 0.008 * run) * Math.cos(2 * ph) + (1 - amp) * 0.003 * Math.sin(idleT * 1.8),
    lean: amp * (0.03 + 0.14 * run),
    twist: amp * (0.07 + 0.05 * run) * sw,
    sway: amp * 0.01 * sw + (1 - amp) * 0.006 * Math.sin(idleT * 0.6),
  };
}
/** where the neck goes (figure units, relative to standing still) and how far the torso yaws: the same maths as the vertex shader */
export function walkNeckShift(amp: number, run: number, ph: number, idleT: number, B: Pick<BodyProfile, 'hipY' | 'neck'> = WALK) {
  const p = walkPose(amp, run, ph, idleT);
  const piv = B.hipY;
  // the neck is far above the hips (weight 1): lean about the hip pivot, then twist about the vertical axis, then bob / sway
  const y = B.neck - piv, c = Math.cos(p.lean), s = Math.sin(p.lean);
  let ny = piv + y * c, nz = y * s, nx = 0;
  const ct = Math.cos(p.twist), st = Math.sin(p.twist);
  const tx = nx * ct + nz * st, tz = -nx * st + nz * ct;
  nx = tx + p.sway; nz = tz; ny += p.bob;
  return { dx: nx, dy: ny - B.neck, dz: nz, yaw: p.twist };
}

/** the soft region weights per vertex: (left leg, right leg, left arm, right arm), from the vertex positions (+x = the figure's left in the shader) */
export function walkRigOf(geo: THREE.BufferGeometry): Float32Array {
  const P = geo.attributes.position as THREE.BufferAttribute;
  const out = new Float32Array(P.count * 4);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i);
    // legs: everything below the robe hem, fading out through the hem; the side from x (a soft split at the middle, so no tear at the crotch)
    const leg = ss(0.215, 0.135, y) * ss(0.16, 0.12, Math.abs(x));
    const left = ss(-0.012, 0.02, x);
    out[i * 4] = leg * left;
    out[i * 4 + 1] = leg * (1 - left);
    // arms: sleeves and hands, out beyond the torso and above the hem
    const arm = ss(0.115, 0.165, Math.abs(x)) * ss(0.22, 0.27, y);
    out[i * 4 + 2] = arm * left;
    out[i * 4 + 3] = arm * (1 - left);
  }
  return out;
}

const glslPose = (WALK: Pick<BodyProfile, 'hipY' | 'hipX' | 'shoulderY' | 'shoulderX' | 'elbowY' | 'elbowX' | 'armDown'>) => `
vec3 rotZ(vec3 p, vec3 piv, float a) { vec3 d = p - piv; float c = cos(a), s = sin(a); return piv + vec3(d.x * c - d.y * s, d.x * s + d.y * c, d.z); }
vec3 rotX(vec3 p, vec3 piv, float a) { vec3 d = p - piv; float c = cos(a), s = sin(a); return piv + vec3(d.x, d.y * c - d.z * s, d.y * s + d.z * c); }
float ssm(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
vec3 walkPose(vec3 p0, vec4 rig, vec4 mv) {
  float ph = mv.x, amp = mv.y, run = mv.z, it = mv.w;
  float sw = sin(ph);
  vec3 p = p0;
  float legA = min(amp * (${LEG_A0} + ${LEG_A1} * run), 1.4);
  float armAmp = amp * (0.3 + 0.4 * run) + (1.0 - amp) * 0.03 * sin(it * 1.3); // moderate: the arms swing less than before (the legs got longer strides)
  float lift = amp * (0.022 + 0.03 * run);
  // legs about the hips, opposite phases (forward = a negative angle about x). The leg wave is a smoothed triangle and the angle is asin(sin(A) * wave), so the boot's fore-aft
  // position is LINEAR in the wave: a planted boot slides back at a near-constant speed (lib/trip3d/gait.ts), matched to the ground speed by the cadence. The rigid leg's arc
  // (the boot rising as the leg swings) is cancelled, so a planted boot stays on the ground; only the swinging boot lifts.
  float lw = ${1 - LEG_TRI} * sin(ph) + ${LEG_TRI} * 0.6366198 * asin(sin(ph));
  float th = asin(clamp(sin(legA) * lw, -1.0, 1.0));
  p = rotX(p, vec3( ${WALK.hipX}, ${WALK.hipY}, 0.0), -th * rig.x);
  p = rotX(p, vec3(-${WALK.hipX}, ${WALK.hipY}, 0.0),  th * rig.y);
  p.y -= ${WALK.hipY} * (1.0 - cos(th)) * (rig.x + rig.y);
  p.y += lift * (max(0.0, cos(ph)) * rig.x + max(0.0, -cos(ph)) * rig.y) * ssm(0.2, 0.05, p0.y);
  // arms hang down (the rest pose of the 2D figure): in about the shoulders, weighted like the swing, so the swing below turns the lowered arm
  p = rotZ(p, vec3( ${WALK.shoulderX}, ${WALK.shoulderY}, 0.0), -${WALK.armDown.toFixed(3)} * rig.z);
  p = rotZ(p, vec3(-${WALK.shoulderX}, ${WALK.shoulderY}, 0.0),  ${WALK.armDown.toFixed(3)} * rig.w);
  // arms about the shoulders against the legs, the forearm bends forward in a run
  float fa = ssm(0.17, 0.27, abs(p0.x)); // a wider ramp: the forearm bends in with the sleeve, no tear at the elbow
  p = rotX(p, vec3( ${WALK.shoulderX}, ${WALK.shoulderY}, 0.0),  armAmp * sw * rig.z);
  p = rotX(p, vec3(-${WALK.shoulderX}, ${WALK.shoulderY}, 0.0), -armAmp * sw * rig.w);
  float bend = -run * amp * 0.32; // was 0.7: the run forearm bend made the sleeve cuff and hand spiky (owner 12/20, soften)
  p = rotX(p, vec3( ${WALK.elbowX}, ${WALK.elbowY}, 0.0), bend * fa * rig.z);
  p = rotX(p, vec3(-${WALK.elbowX}, ${WALK.elbowY}, 0.0), bend * fa * rig.w);
  // the robe hem drags behind and sways
  float hem = (1.0 - ssm(0.17, 0.38, p0.y)) * ssm(0.15, 0.19, p0.y);
  p.z -= amp * (0.008 + 0.014 * run) * hem;
  p.x += amp * 0.008 * sin(ph + 1.0) * hem;
  // the torso: lean about the hips, twist, bob, sway; breathing in idle
  float wt = ssm(0.12, 0.3, p0.y);
  float lean = amp * (0.03 + 0.14 * run);
  float twist = amp * (0.07 + 0.05 * run) * sw;
  p = rotX(p, vec3(0.0, ${WALK.hipY}, 0.0), lean * wt);
  float ct = cos(twist * wt), st = sin(twist * wt);
  p.xz = vec2(p.x * ct + p.z * st, -p.x * st + p.z * ct);
  float bob = amp * (0.004 + 0.008 * run) * cos(2.0 * ph) + (1.0 - amp) * 0.003 * sin(it * 1.8);
  float swx = amp * 0.01 * sw + (1.0 - amp) * 0.006 * sin(it * 0.6);
  p.y += bob * wt;
  p.x += swx * wt;
  return p;
}
`;

const GLSL_POSE = glslPose(WALK);

/**
 * FAR HEADS (owner 12/20: a far friend drawn as a flat head card looked unnatural: the baked card is unlit, shows one yaw per 45 deg, billboards without the body's lean / twist, and
 * its neck sat differently). The walking kit now draws EVERY head itself as a real 3D head, with the same material, neck anchor, chin fit and body lean / twist as the near ones:
 *   real   the member's full head (4000 triangles) for the nearest `realHeads` friends (default REAL_HEADS), with distance hysteresis
 *   lod    a decimated copy of the same head (about 1200-2000 triangles, public/lab/moon/heads_lod, made by scripts/moonassets/heads-lod.mjs: same UVs, the full head's texture) for the rest
 * Natural at every angle, nothing baked, nothing to cross-fade. `heads: 'bake'` keeps Jupiter's baked head cards (comparison), `heads: '3d'` makes every head real.
 * One instanced mesh per member and level (a member's friends share it): the draws are the members on screen, not the friends.
 */
export const REAL_HEADS = 3;
/** a head is real inside HEAD_IN (the plaza passes Jupiter units as the distance) and goes back to the LOD past HEAD_OUT; both only while it is among the nearest `realHeads` */
export const HEAD_IN = 16, HEAD_OUT = 18;
export type HeadMode = 'lod' | 'bake' | '3d';
export type MoonWalkOptions = MoonKitOptions & { /** stage 3B: the member's robe colour and style per `who` (figure body only); null = the texture's own red */ robeMc?: (who: number) => { color: MemberColorId; style: RobeStyle } | null; /** stage 3B: the body to draw (default MOON_BODY); FIG_BODY = the body modelled from the 2D figure body */ profile?: BodyProfile; heads?: HeadMode; realHeads?: number; /** the LOD head GLB per member (same order as setHeads) */ headLodUrls?: string[]; /** perf: when set, setHeads gets the LOD heads and a member's full head (4000 tris) is fetched here the first time one of its friends is drawn as a real head */ lazyFull?: (member: number) => Promise<HeadPart | null> };

export function createMoonWalkKits(o: MoonWalkOptions) {
  const { body: _b, bodyUrl, profile, heads: headsOpt = 'lod', realHeads = REAL_HEADS, headLodUrls, lazyFull, ...ko } = o;
  const P: BodyProfile = profile ?? MOON_BODY;
  const GL = P === MOON_BODY ? GLSL_POSE : glslPose(P);
  const ownHeads = headsOpt !== 'bake';
  const realN = headsOpt === '3d' ? 9999 : realHeads;
  const inner = createFriendKits({ ...ko, form: 'winged', ...(ownHeads ? { fullHeads: 0 } : {}) });
  const { keep, max } = o;
  const group = inner.group;
  let off = 0;
  // Jupiter's Bati bodies and wings are off; with our own heads its head cards and pillows (the next two instanced meshes) are off too
  for (const c of group.children) if ((c as THREE.InstancedMesh).isInstancedMesh && off < (ownHeads ? 14 : 12)) ((c.visible = false), off++);

  const aMove = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
  const aSkin = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  // stage 3B: the member's robe colour + style as 5 per-instance vec4 (lib/memberColor/robe3d.ts), evaluated against the mask atlas in the fragment shader (figure body only)
  const aR = [0, 1, 2, 3].map(() => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4));
  let walk: THREE.InstancedMesh | null = null;
  let failed = false;
  if (typeof window !== 'undefined') {
    new GLTFLoader().loadAsync(bodyUrl ?? P.url).then((gl) => {
      const b = bodyFromGltf(gl.scene);
      if (!b || !b.map) { failed = true; return; }
      b.map.colorSpace = THREE.SRGBColorSpace;
      keep(b.map);
      const geo0 = b.geo;
      const mask0 = skinMaskOf(geo0, b.map);
      if (P.skinGate) { const pp = geo0.attributes.position as THREE.BufferAttribute; for (let i = 0; i < mask0.length; i++) if (!P.skinGate(pp.getX(i), pp.getY(i))) mask0[i] = 0; }
      const rig0 = P.rig(geo0);
      // the skin-coloured neck inside the collar (as the floating body has it), shifted down to the standing neck height
      const nv = geo0.attributes.position.count;
      let hu = 0.5, hv = 0.5;
      for (let i = 0; i < nv; i++) if (mask0[i] > 0) { hu = (geo0.attributes.uv as THREE.BufferAttribute).getX(i); hv = (geo0.attributes.uv as THREE.BufferAttribute).getY(i); break; }
      const neck = new THREE.CylinderGeometry(NECK_PATCH.rTop, NECK_PATCH.rBottom, NECK_PATCH.h, 10, 1, true);
      neck.scale(1, 1, NECK_PATCH.zScale);
      neck.translate(0, WALK.neck, NECK_PATCH.z);
      const nuv = neck.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < nuv.count; i++) nuv.setXY(i, hu, hv);
      const geo = P.neckPatch ? mergeGeometries([geo0, neck], false) : geo0;
      if (!geo) { failed = true; return; }
      keep(geo);
      const n = geo.attributes.position.count;
      const mask = new Float32Array(n); mask.set(mask0); if (P.neckPatch) mask.fill(1, nv);
      const rig = new Float32Array(n * 4); rig.set(rig0); // the neck patch rides the torso only
      const vm = new Float32Array(n * 2); { const pp = geo.attributes.position as THREE.BufferAttribute; for (let i = 0; i < n; i++) { vm[i * 2] = mask[i]; if (P.maskUrl) { const t = Math.min(1, Math.max(0, (pp.getY(i) - 0.401) / 0.037)); vm[i * 2 + 1] = t * t * (3 - 2 * t); } } } // x = the skin mask (colour rule), y = the hood weight (the lining of the hood is lighter in the full style)
      geo.setAttribute('aVM', new THREE.BufferAttribute(vm, 2));
      geo.setAttribute('aRig', new THREE.BufferAttribute(rig, 4));
      geo.setAttribute('aSkin', aSkin);
      aR.forEach((a, k) => geo.setAttribute('aR' + 'ABCD'[k], a));
      geo.setAttribute('aMove', aMove);
      let maskTex: THREE.Texture | null = null;
      if (P.maskUrl) { maskTex = keep(new THREE.TextureLoader().load(P.maskUrl)); maskTex.flipY = false; maskTex.generateMipmaps = false; maskTex.minFilter = THREE.LinearFilter; }
      const mat = keep(o.decorate(new THREE.MeshToonMaterial({ gradientMap: o.gradientMap, map: b.map, color: 0xffffff }), 'kmoonwalk'));
      const prev = mat.onBeforeCompile;
      mat.onBeforeCompile = (sh, r) => {
        prev?.call(mat, sh, r);
        if (maskTex) { sh.uniforms.uRobeMask = { value: maskTex }; sh.uniforms.uRobeDbg = { value: (globalThis as { __robeDbg?: number }).__robeDbg ?? 0 }; }
        sh.vertexShader =
          'attribute vec3 aSkin;\nattribute vec4 aRA; attribute vec4 aRB; attribute vec4 aRC; attribute vec4 aRD; attribute vec2 aVM;\nattribute vec4 aRig;\nattribute vec4 aMove;\nvarying float vSkinM;\nvarying vec3 vSkinC;\nvarying vec4 vRA; varying vec4 vRB; varying vec4 vRC; varying vec4 vRD; varying float vHood;\n' + GL +
          sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkinM = aVM.x; vSkinC = aSkin; vRA = aRA; vRB = aRB; vRC = aRC; vRD = aRD; vHood = aVM.y;\ntransformed = walkPose(transformed, aRig, aMove);');
        sh.fragmentShader =
          'varying float vSkinM;\nvarying vec3 vSkinC;\n' + (P.maskUrl ? ROBE_GLSL_DECL : '') +
          sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' + (P.maskUrl ? '  if (uRobeDbg > 0.5) { vec4 mk = texture2D(uRobeMask, vMapUv); gl_FragColor = vec4(uRobeDbg < 1.5 ? mk.rgb : vec3(mk.a), 1.0); }' : '')).replace(
            '#include <color_fragment>',
            `#include <color_fragment>
  { float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, vSkinC * clamp(lum / 0.42, 0.5, 1.25), smoothstep(0.3, 0.7, vSkinM)); }
  ${P.maskUrl ? ROBE_GLSL_FRAG : ''}
`,
          );
      };
      const k0 = mat.customProgramCacheKey.bind(mat);
      mat.customProgramCacheKey = () => k0() + 'moonwalk' + (P === MOON_BODY ? '' : 'fig');
      const im = new THREE.InstancedMesh(geo, mat, max);
      im.frustumCulled = false;
      im.count = 0;
      group.add(im);
      walk = im;
    }).catch(() => { failed = true; });
  }

  const skins: (THREE.Color | null)[] = [];
  const chins: number[] = [];
  let nHeads = 0;
  // our own head layer: per member a full and a LOD instanced mesh, one material (the head texture, toon ramp, the host's bend)
  type HeadSet = { full: THREE.InstancedMesh; lod: THREE.InstancedMesh; nFull: number; nLod: number; fullMat: THREE.MeshToonMaterial | null; asked: boolean };
  const headSets: HeadSet[] = [];
  const realNow = new Set<number>();
  const HEAD_H = 0.62 * (o.headScale ?? 0.5);
  const buildHeads = (list: (HeadPart | null)[]) => {
    list.forEach((hp, i) => {
      if (!hp) return;
      const mat = keep(o.decorate(new THREE.MeshToonMaterial({ gradientMap: o.gradientMap, map: hp.map ?? undefined, color: 0xffffff }), 'kmoonhead'));
      // lazy full heads: the 'full' mesh has its own material (the full head's texture is swapped in when it arrives); same shader, so no extra program
      const fullMat = lazyFull ? keep(o.decorate(new THREE.MeshToonMaterial({ gradientMap: o.gradientMap, map: hp.map ?? undefined, color: 0xffffff }), 'kmoonhead')) : null;
      const mk = (geo: THREE.BufferGeometry, m0: THREE.Material = mat) => { const m = new THREE.InstancedMesh(geo, m0, max); m.frustumCulled = false; m.count = 0; group.add(m); return m; };
      const set: HeadSet = { full: mk(hp.geo, fullMat ?? mat), lod: mk(hp.geo), nFull: 0, nLod: 0, fullMat, asked: false };
      headSets[i] = set;
      // the decimated head replaces the full geometry in the LOD mesh once it has loaded (until then, or if it fails, the LOD mesh shows the full head)
      const url = headLodUrls?.[i];
      if (url) void loadHead(url, -90).then((lp) => { if (lp) { keep(lp.geo); set.lod.geometry = lp.geo; } }).catch(() => {});
    });
  };
  type St = { mode: MoonGait; speed?: number; heading?: number; runT?: number; phase: number; amp: number; run: number; idleT: number; yaw?: number; seen: boolean };
  const state = new Map<number, St>();
  let lastT: number | null = null;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), tmp = new THREE.Vector3();
  const YUP = new THREE.Vector3(0, 1, 0), XAXIS = new THREE.Vector3(1, 0, 0);
  const qh = new THREE.Quaternion(), qx = new THREE.Quaternion();
  const c = new THREE.Color();
  const tb = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  const stOf = (id: number): St => {
    let s = state.get(id);
    if (!s) { s = { mode: 'idle', phase: 0, amp: 0, run: 0, idleT: 0, seen: false }; state.set(id, s); }
    return s;
  };
  /** the angle difference b - a wrapped to [-pi, pi] */
  const wrap = (d: number) => Math.atan2(Math.sin(d), Math.cos(d));

  return {
    ...inner,
    group,
    setHeads(list: (HeadPart | null)[]) {
      nHeads = list.length;
      list.forEach((hp, i) => ((skins[i] = hp ? skinOf(hp) : null), (chins[i] = hp ? chinOf(hp.geo) : MOON_CHIN)));
      inner.setHeads(list);
      if (ownHeads) buildHeads(list);
    },
    /** drive one friend (id = KitDraw.id): its gait, the ground speed (world units / s, sets the cadence) and heading (rad, 0 = +z) */
    setMotion(id: number, m: MoonMotion) {
      const s = stOf(id);
      s.mode = m.mode;
      s.speed = m.speed;
      s.heading = m.heading;
      s.runT = m.run;
    },
    motionOf: (id: number): MoonMotion => { const s = state.get(id); return s ? { mode: s.mode, speed: s.speed, heading: s.heading } : { mode: 'idle' }; },
    update(list: KitDraw[], t: number, cam: THREE.Camera) {
      const dt = lastT == null ? 0 : Math.min(0.1, Math.max(0, t - lastT));
      lastT = t;
      const heads: KitDraw[] = [];
      let n = 0;
      for (const hs of headSets) if (hs) hs.nFull = hs.nLod = 0;
      for (const f of list) {
        if (n >= max) break;
        const s = stOf(f.id ?? n);
        const moving = s.mode !== 'idle';
        const runT = s.runT ?? (s.mode === 'run' ? 1 : 0);
        // the gait from the ground speed (figure units / s): the pose amplitude it asks for, and the cadence that keeps the planted boot still (lib/trip3d/gait.ts)
        const sf = s.speed != null && moving ? s.speed / f.s : null;
        const want = sf != null ? gaitFor(sf, s.run) : { hz: s.mode === 'run' ? P.runHz : P.walkHz, amp: 1 };
        if (!s.seen) { s.seen = true; s.phase = f.ph + t * want.hz * Math.PI * 2; s.amp = moving ? want.amp : 0; s.run = runT; }
        const k = 1 - Math.exp(-dt * 8);
        s.amp += ((moving ? want.amp : 0) - s.amp) * k;
        s.run += (runT - s.run) * k;
        const cad = sf != null ? cadenceFor(sf, s.amp, s.run) : moving ? want.hz : 1;
        s.phase += dt * cad * Math.PI * 2;
        s.idleT += dt;
        // the body's yaw: the caller's heading (smoothed) or KitDraw.face
        const wantYaw = s.heading ?? f.face;
        s.yaw = s.yaw == null ? wantYaw : s.yaw + wrap(wantYaw - s.yaw) * Math.min(1, dt * 10 + (dt === 0 ? 1 : 0));
        const yaw = s.heading == null ? f.face : s.yaw;
        const idleT = s.idleT + f.ph * 3;
        q.setFromAxisAngle(YUP, yaw);
        m4.compose(p.set(f.x, f.y, f.z), q, sc.set(f.s, f.s, f.s));
        walk?.setMatrixAt(n, m4);
        aMove.setXYZW(n, s.phase, s.amp, s.run, idleT);
        const rob = o.robeOf?.(f.who) ?? ROBE_RED;
        void rob;
        const sk = nHeads ? skins[f.who % nHeads] : null;
        const skc = sk ?? c.set(SKIN_DEFAULT);
        aSkin.setXYZ(n, skc.r, skc.g, skc.b);
        const mc = P.maskUrl ? f.mc ?? o.robeMc?.(f.who) ?? null : null;
        const rv = mc ? robeVecCached(mc.color, mc.style) : null;
        aR.forEach((a, k) => { const v4 = rv ? rv['ABCD'[k] as 'A'] : [0, 0, 0, 0]; a.setXYZW(n, v4[0], v4[1], v4[2], v4[3]); });
        // the head: the body's neck (leaning, bobbing, twisting) plus the chin fit, delegated to Jupiter's head code ('sit' neck 0.325)
        const ns = walkNeckShift(s.amp, s.run, s.phase, idleT, P);
        const chin = nHeads ? chins[f.who % nHeads] ?? MOON_CHIN : MOON_CHIN;
        tmp.set(ns.dx, 0, ns.dz).applyQuaternion(q);
        const up = P.neck - JUPITER_NECK + ns.dy + (MOON_CHIN - chin) * MOON_FRIEND.headH;
        if (ownHeads) {
          // OUR head: the neck anchor (leaning, bobbing, twisting with the body: the same walkNeckShift) plus the chin fit; the head turns with the torso (yaw + twist) and tips with its lean
          const set = headSets[nHeads ? f.who % nHeads : 0];
          if (set) {
            const rank = n, dd = f.d ?? 0, id = f.id ?? n;
            const was = realNow.has(id), real = rank < realN && (headsOpt === '3d' || (was ? dd < HEAD_OUT : dd < HEAD_IN));
            if (real !== was) (real ? realNow.add(id) : realNow.delete(id));
            if (real && lazyFull && !set.asked) {
              set.asked = true;
              void lazyFull((nHeads ? f.who % nHeads : 0)).then((fp) => { if (fp && set.fullMat) { keep(fp.geo); set.full.geometry = fp.geo; set.fullMat.map = fp.map ?? null; set.fullMat.needsUpdate = true; } }).catch(() => undefined);
            }
            const pose = walkPose(s.amp, s.run, s.phase, idleT);
            qh.setFromAxisAngle(YUP, yaw + ns.yaw);
            qx.setFromAxisAngle(XAXIS, pose.lean);
            qh.multiply(qx);
            const mesh = real ? set.full : set.lod, k = real ? set.nFull++ : set.nLod++;
            m4.compose(p.set(f.x + tmp.x * f.s, f.y + (P.neck + ns.dy + (MOON_CHIN - chin) * MOON_FRIEND.headH) * f.s, f.z + tmp.z * f.s), qh, sc.set(HEAD_H * f.s, HEAD_H * f.s, HEAD_H * f.s));
            mesh.setMatrixAt(k, m4);
          }
        } else heads.push({ ...f, kit: 'sit', face: yaw + ns.yaw, x: f.x + tmp.x * f.s, y: f.y + up * f.s, z: f.z + tmp.z * f.s });
        n++;
      }
      inner.update(heads, t, cam);
      for (const hs of headSets) if (hs) { hs.full.count = hs.nFull; hs.lod.count = hs.nLod; hs.full.instanceMatrix.needsUpdate = hs.lod.instanceMatrix.needsUpdate = true; }
      if (walk) {
        walk.count = n;
        walk.instanceMatrix.needsUpdate = true;
      }
      aMove.needsUpdate = aSkin.needsUpdate = true;
      for (const a of aR) a.needsUpdate = true;
    },
    chins: () => chins.slice(),
    /** how many heads are drawn real / LOD this frame (debug) */
    headStats: () => headSets.reduce((a, h) => (h ? { real: a.real + h.nFull, lod: a.lod + h.nLod } : a), { real: 0, lod: 0 }),
    bodyKind: () => (walk ? 'walk' : failed ? 'failed' : 'loading') as 'walk' | 'failed' | 'loading',
    tris() {
      const out = inner.tris();
      for (const k of Object.keys(out)) if (/Body$|Wings$/.test(k)) delete out[k];
      if (walk) out.moonWalkBody = tb(walk.geometry);
      return out;
    },
  };
}
export type MoonWalkKits = ReturnType<typeof createMoonWalkKits>;

/**
 * The hero (the player's own figure): the same kit with one friend, the player's head at index 0 of setHeads. Drive it each frame with
 * `drive(x, y, z, heading, mode, speed)` and draw with `update([...])`; the head / neck / chin fit is the friends' path, so the hero looks the same.
 */
export function createMoonHeroKit(o: Omit<MoonWalkOptions, 'max'>) {
  const kit = createMoonWalkKits({ ...o, max: 1 });
  return {
    ...kit,
    drive(x: number, y: number, z: number, heading: number, mode: MoonGait, speed: number, s = 1, who = 0) {
      kit.setMotion(0, { mode, speed, heading });
      return { x, y, z, face: heading, s, who, kit: 'sit' as const, accent: '#ffffff', flap: 1, ph: 0, head: 'full' as const, id: 0, d: 0 } satisfies KitDraw;
    },
  };
}
