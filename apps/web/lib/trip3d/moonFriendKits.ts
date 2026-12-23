import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createFriendKits, ROBE_RED, type HeadPart, type KitDraw, type KitOptions } from '@/lib/trip3d/friendKits';

/**
 * MOON FRIEND KIT (owner 2026-12-20, "月用のダチ"): the Jupiter simplified friend (lib/trip3d/friendKits.ts, form 'winged': the member's own
 * head on a tiny robed body that sits on a tiny winged Bati) re-posed for the Moon: NO Bati, NO ground, the little robed body FLOATS in low
 * gravity - legs relaxed and tucked up, a slight curl, arms loose and drifting, a slow bob and lean, and two or three tiny flat dab sparkles
 * drifting round it. The head is exactly Jupiter's (same real-head / yaw-atlas card swap, same scale), so every user's face still reads.
 *
 * Same kit interface as Jupiter's: `createMoonFriendKits(o: KitOptions)` takes the same options and returns the same object
 * ({ group, setHeads, update, circleOf, headMesh, tris }); the caller passes the same KitDraw list (the `kit` field is ignored: every friend
 * floats). Swap Jupiter for Moon with one line:
 *   const create = source === 'moonKit' ? createMoonFriendKits : createFriendKits;
 *
 * How: the head side (real heads for the nearest few, baked cards for the rest) is Jupiter's own code, reused as it is through
 * createFriendKits; its Bati bodies and wings are switched off and replaced by two instanced meshes of our own:
 *   body   - one mesh, one material: robe bell, collar / hem trim, tucked legs, loose arms, hands - ~400 triangles, 1 draw for everyone
 *   sparks - 3 flat diamonds per friend (6 triangles), orbiting in the vertex shader, 1 draw for everyone
 * Everything else (bob, lean, curl) is CPU matrices per friend, so the whole crowd is 2 extra draws on top of the head draws.
 * BODY (owner 2026-12-20, "the coded body looks cheap"): the default body is now a real modelled chibi body (public/lab/moon/friend_body.glb:
 * robe with woven trim, tassel clasp, baggy trousers, lace boots, hands; ONE fixed floating pose, ~950 triangles, a 512 px texture, the same mesh
 * for every friend, drawn as ONE instanced mesh; made from the owner's reference with scripts/moonassets/body-*.mjs). The coded body below stays as
 * the fallback: it is used until the GLB has loaded, when it fails to load, and with `body: 'coded'` (lab: ?body=coded). The pose is never animated
 * on the skeleton (there is none): the code only bobs / leans / yaws the whole body, exactly as before.
 * Units: 1 = the figure height; the caller scales (KitDraw.s). The figure's feet hang at MOON_FLOAT.feet (a hover above the given y).
 */

/**
 * SCALE CONSTANTS for the plaza (figure units: 1 = the figure height scale KitDraw.s multiplies; the Jupiter friend's head is 0.31 tall and
 * sits at neck 0.325, so a Jupiter friend is 0.635 tall from its Bati's bottom to the top of its head).
 *
 * Measured on the owner's reference (design/concepts/moon/refs/ref_friends.webp, figures e02 e05 e10 e12, averaged, px of the 1536 wide sheet):
 * head (hair top to chin) 133 / 133 / 127 / 135 -> 132, whole figure (hair top to boot sole) 360 / 365 / 362 / 365 -> 363, so head : total = 0.36
 * (2.75 heads tall); hood-top to sole = 232 = 1.75 head heights; head width ~130, robe width (cuff to cuff) ~140, so head : robe = 0.93.
 * The Moon body is therefore 0.54 tall (1.75 x the Jupiter head 0.31), twice the old 0.27, with the Jupiter head kept as it is.
 */
export const MOON_FLOAT = {
  /** the head's neck height (the jaw sits 0.07 below the top of the collar, inside it) */
  neck: 0.55,
  /** the hip pivot the body leans about */
  pivotY: 0.33,
  /** how far above the given y the figure floats (the lowest foot is at feet) */
  hover: 0.1,
  /** lowest point of the modelled body above its own origin (the coded body: 0.14) */
  feet: 0.08,
} as const;
/** the coded fallback body (made for Jupiter's neck): neck, hip pivot and lowest point */
const CODED = { neck: 0.325, pivotY: 0.2, feet: 0.14 } as const;
/** the Jupiter head's neck height: where Jupiter's own head code puts the head (the Moon lifts it by MOON_FLOAT.neck - this) */
export const JUPITER_NECK = 0.325;
/** the figure heights above the given y, figure units (before KitDraw.s) */
export const MOON_FRIEND = {
  /** the head (Jupiter's, unchanged) */
  headH: 0.31,
  /** the modelled body: sole to the top of the collar */
  bodyH: 0.54,
  /** from the lowest boot to the top of the head */
  height: MOON_FLOAT.neck + 0.31 - MOON_FLOAT.feet,
  /** the top of the head above the given y (hover included) */
  headTop: MOON_FLOAT.hover + MOON_FLOAT.neck + 0.31,
  /** the circle a tap / hit test should use: centre height above the given y (body + head) and radius, figure units */
  hitCy: MOON_FLOAT.hover + (MOON_FLOAT.feet + MOON_FLOAT.neck + 0.31) / 2,
  hitR: 0.36,
} as const;
/** the whole Moon friend (lowest boot to top of head) against a Jupiter friend (Bati bottom 0 to top of head 0.635) */
export const MOON_FRIEND_HEIGHT_UNITS = MOON_FRIEND.height / (JUPITER_NECK + MOON_FRIEND.headH);
/** the Moon figure's head : whole figure height (the reference measures 0.36) */
export const MOON_HEAD_RATIO = MOON_FRIEND.headH / MOON_FRIEND.height;

/** the modelled body: front +z, collar top at y 0.62 (0.07 above MOON_FLOAT.neck: the head sinks into the collar), height 0.54, hands outermost */
/** the skin-coloured neck patch inside the collar (figure units): radii, height, centre; 20 triangles */
export const NECK_PATCH = { rTop: 0.045, rBottom: 0.055, h: 0.15, y: 0.55, z: 0.012, zScale: 0.74 } as const;
export const NECK_PATCH_TRIS = 20;
export const MOON_BODY_URL = '/lab/moon/friend_body.glb';
export type MoonKitOptions = KitOptions & { body?: 'coded' | 'glb'; bodyUrl?: string };

/** the gentle floating motion of one friend: all small, all slow (low gravity) */
export type MoonPose = { bob: number; roll: number; pitch: number; yaw: number };
export function moonPose(t: number, ph: number, flap = 1): MoonPose {
  const w = t * flap;
  return {
    bob: 0.022 * Math.sin(w * 0.9 + ph) + 0.008 * Math.sin(w * 1.7 + ph * 2.1),
    roll: 0.075 * Math.sin(w * 0.55 + ph * 1.3),
    // a small constant lean back (a curl, floating on its back a little) plus a slow nod
    pitch: -0.08 + 0.05 * Math.sin(w * 0.42 + ph * 0.7),
    yaw: 0.1 * Math.sin(w * 0.3 + ph * 0.9),
  };
}

/** where the neck ends up (figure units, relative to where it would be unleaned) when the body leans about the hip pivot */
export function moonNeckShift(p: MoonPose, coded = false): { dx: number; dy: number; dz: number } {
  const e = new THREE.Euler(p.pitch, 0, p.roll, 'XYZ');
  const D = coded ? CODED : MOON_FLOAT;
  const v = new THREE.Vector3(0, D.neck - D.pivotY, 0);
  const r = v.clone().applyEuler(e);
  return { dx: r.x - v.x, dy: r.y - v.y, dz: r.z - v.z };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// geometry
// ---------------------------------------------------------------------------------------------------------------------------------
/** the parts of the body mesh (attribute aPart) */
const P = { robe: 0, skin: 1, trim: 2, boot: 3 } as const;

function part(g: THREE.BufferGeometry, k: number, arm = 0, side = 0) {
  const n = g.attributes.position.count;
  g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(k), 1));
  // aArm: how much the piece drifts (hands most, sleeves and legs a little); aSide: left / right phase
  g.setAttribute('aArm', new THREE.BufferAttribute(new Float32Array(n).fill(arm), 1));
  g.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array(n).fill(side), 1));
  for (const a of ['uv', 'color']) if (g.attributes[a]) g.deleteAttribute(a);
  return g.index ? g.toNonIndexed() : g;
}
function ball(r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, w = 6, h = 4) {
  const g = new THREE.SphereGeometry(r, w, h);
  g.scale(sx, sy, sz);
  g.translate(x, y, z);
  return g;
}

/**
 * The floating body, front = +z. Robe bell (the same soft bell as Jupiter's tiny body, a touch smaller and tilted back), cream collar and hem
 * bands, two thighs raised forward with the shins folded back under (tucked), dark boots hanging relaxed, two loose arms out and a little
 * up with round hands. About 400 triangles.
 */
export function floatBodyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // the robe: a bell, wider at the hem
  const robe = new THREE.SphereGeometry(0.066, 8, 5);
  {
    const pa = robe.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      const y = pa.getY(i) / 0.066;
      const w = 1.1 + 0.16 * Math.max(0, -y) - 0.1 * Math.max(0, y) * Math.max(0, y);
      pa.setXYZ(i, pa.getX(i) * w, pa.getY(i), pa.getZ(i) * w);
    }
    robe.scale(1, 1.1, 0.95);
    robe.translate(0, 0.262, 0);
    robe.computeVertexNormals();
  }
  parts.push(part(robe, P.robe));
  // cream trim: the hem band and the collar (thin tori, no texture)
  const hem = new THREE.TorusGeometry(0.074, 0.007, 3, 10);
  hem.rotateX(Math.PI / 2);
  hem.translate(0, 0.205, 0);
  parts.push(part(hem, P.trim));
  const collar = new THREE.TorusGeometry(0.05, 0.007, 3, 8);
  collar.rotateX(Math.PI / 2);
  collar.translate(0, 0.322, -0.004);
  parts.push(part(collar, P.trim));
  // tucked legs: knees raised forward (trousers), the shins folded back under the hem with the boots just peeking below, a little different each: relaxed
  for (const [s, ky] of [[-1, 0.2], [1, 0.18]] as const) {
    parts.push(part(ball(0.027, s * 0.034, ky + 0.004, 0.07, 1, 0.95, 1.2, 6, 4), P.boot, 0.25, s));
    parts.push(part(ball(0.025, s * 0.036, ky - 0.032, 0.034, 1, 1.1, 1.3, 6, 4), P.boot, 0.5, s));
  }
  // loose arms: a sleeve then a round hand, hanging out and a little forward, drifting
  for (const s of [-1, 1] as const) {
    parts.push(part(ball(0.025, s * 0.078, 0.272, 0.004, 1.2, 1.3, 1, 6, 4), P.robe, 0.35, s));
    parts.push(part(ball(0.022, s * 0.1, 0.238, 0.03, 1, 1, 1, 6, 4), P.skin, 1, s));
  }
  const g = mergeGeometries(parts)!;
  // a slight curl: the whole body tipped back about the hip, feet forward (the head stays put: the neck is above the pivot)
  g.translate(0, -CODED.pivotY + 0.025, 0); // raised so the robe's collar meets the chin (no neck gap)
  g.rotateX(-0.05);
  g.translate(0, CODED.pivotY, 0);
  return g;
}

/** the sparkles: tiny flat four-point dabs (a flat diamond each, 2 triangles) with their orbit in aSp (radius, height, phase) */
export const SPARKS = [
  { r: 0.2, h: 0.12, ph: 0.4, s: 0.03 },
  { r: 0.24, h: 0.42, ph: 2.5, s: 0.024 },
  { r: 0.17, h: 0.62, ph: 4.4, s: 0.028 },
] as const;
export function sparkGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], sp: number[] = [];
  for (const k of SPARKS) {
    const a = k.s, b = k.s * 0.42;
    // a vertical diamond, slightly tall, two triangles; DoubleSide so it never vanishes
    const v = [[0, a, 0], [b, 0, 0], [0, -a, 0], [-b, 0, 0]];
    for (const i of [[0, 1, 2], [0, 2, 3]]) for (const j of i) { pos.push(...v[j]); sp.push(k.r, k.h, k.ph); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aSp', new THREE.Float32BufferAttribute(sp, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * The first mesh of a loaded body GLB as plain float geometry (position, normal, uv, index) plus its colour map, and a per-vertex skin mask
 * (aSkinM: 1 on the hands, 0 elsewhere) so every member's own skin tone can replace the baked tan: a vertex counts as hand when it is out at
 * the arm tips (|x| beyond the torso, between waist and shoulder height) and its texel looks like skin (orange, not the red robe or cream trim).
 */
export function bodyFromGltf(scene: THREE.Object3D): { geo: THREE.BufferGeometry; map: THREE.Texture | null } | null {
  let mesh: THREE.Mesh | null = null;
  scene.traverse((c) => { if (!mesh && (c as THREE.Mesh).isMesh) mesh = c as THREE.Mesh; });
  if (!mesh) return null;
  const m = mesh as THREE.Mesh;
  const src = m.geometry;
  const geo = new THREE.BufferGeometry();
  // copied element by element: the glTF attribute may be interleaved or normalised
  for (const a of ['position', 'normal', 'uv']) {
    const at = src.attributes[a] as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
    if (!at) continue;
    const f = new Float32Array(at.count * at.itemSize);
    for (let i = 0; i < at.count; i++) for (let k = 0; k < at.itemSize; k++) f[i * at.itemSize + k] = k === 0 ? at.getX(i) : k === 1 ? at.getY(i) : k === 2 ? at.getZ(i) : at.getW(i);
    geo.setAttribute(a, new THREE.BufferAttribute(f, at.itemSize));
  }
  if (src.index) geo.setIndex(Array.from(src.index.array));
  m.updateWorldMatrix(true, false);
  geo.applyMatrix4(m.matrixWorld);
  geo.computeBoundingBox();
  const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
  return { geo, map: mat?.map ?? null };
}
export function skinMaskOf(geo: THREE.BufferGeometry, map: THREE.Texture | null): Float32Array {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  const out = new Float32Array(pos.count);
  const img = map?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!uv || !img || !img.width || typeof document === 'undefined') return out;
  const W = 256, cv = document.createElement('canvas');
  cv.width = cv.height = W;
  const g = cv.getContext('2d', { willReadFrequently: true });
  if (!g) return out;
  g.drawImage(img, 0, 0, W, W);
  const px = g.getImageData(0, 0, W, W).data;
  const flip = map!.flipY;
  geo.computeBoundingBox();
  const bb = geo.boundingBox!, H = bb.max.y - bb.min.y, hw = bb.max.x;
  for (let i = 0; i < pos.count; i++) {
    // out at the arm tips (beyond half the half-width), between 30% and 75% of the body height
    const fy = (pos.getY(i) - bb.min.y) / H;
    if (Math.abs(pos.getX(i)) < hw * 0.5 || fy > 0.75 || fy < 0.3) continue;
    const u = uv.getX(i), v = flip ? 1 - uv.getY(i) : uv.getY(i);
    const k = (Math.min(W - 1, Math.max(0, Math.floor(v * W))) * W + Math.min(W - 1, Math.max(0, Math.floor(u * W)))) * 4;
    const r = px[k] + 1, gg = px[k + 1], b = px[k + 2];
    if (r > 150 && gg / r > 0.5 && gg / r < 0.85 && b / r > 0.3 && b / r < 0.62) out[i] = 1;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// the kit
// ---------------------------------------------------------------------------------------------------------------------------------
/** a member's skin from the front of the head texture (median texel at cheek height), as Jupiter's kit does; null when it cannot be read */
export function skinOf(hp: HeadPart): THREE.Color | null {
  const img = hp.map?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  const uv = hp.geo.attributes.uv as THREE.BufferAttribute | undefined;
  if (!img || !uv || !img.width || typeof document === 'undefined') return null;
  const W = 128, H = 128, cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(img, 0, 0, W, H);
  const px = g.getImageData(0, 0, W, H).data;
  const Pp = hp.geo.attributes.position as THREE.BufferAttribute;
  let zMax = -1e9;
  for (let i = 0; i < Pp.count; i++) zMax = Math.max(zMax, Pp.getZ(i));
  const cols: number[][] = [];
  const flip = hp.map!.flipY;
  for (let i = 0; i < Pp.count; i++) {
    const y = Pp.getY(i), z = Pp.getZ(i), x = Pp.getX(i);
    if (y < 0.3 || y > 0.55 || Math.abs(x) < 0.05 || Math.abs(x) > 0.2 || z < zMax - 0.18) continue;
    const u = uv.getX(i), v = flip ? 1 - uv.getY(i) : uv.getY(i);
    const k = (Math.min(H - 1, Math.max(0, Math.floor(v * H))) * W + Math.min(W - 1, Math.max(0, Math.floor(u * W)))) * 4;
    cols.push([px[k], px[k + 1], px[k + 2]]);
  }
  if (cols.length < 5) return null;
  cols.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
  const m = cols[Math.floor(cols.length * 0.6)];
  return new THREE.Color().setRGB(m[0] / 255, m[1] / 255, m[2] / 255, THREE.SRGBColorSpace);
}

/**
 * Where a head's chin is, in head units (the head GLB is unit height with its neck at y 0): the lowest point of the front-centre strip of
 * the mesh (the face; hair hanging at the sides or the back does not count). Heads differ by a few hundredths, and the kit lowers each head
 * by its own difference to MOON_CHIN so every chin sits the same depth inside the collar.
 */
export function chinOf(geo: THREE.BufferGeometry): number {
  if (typeof geo.userData.chinOverride === 'number') return geo.userData.chinOverride - ((geo.userData.headDy as number | undefined) ?? 0); // stage 3B: the chin from the face (head fit), not the lowest front-centre vertex (braids)
  const P = geo.attributes.position as THREE.BufferAttribute;
  let zMax = -1e9;
  for (let i = 0; i < P.count; i++) zMax = Math.max(zMax, P.getZ(i));
  let m = 1e9;
  for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i)) < 0.1 && P.getZ(i) > zMax - 0.15) m = Math.min(m, P.getY(i));
  // stage 3B: a head fit's vertical offset (head units, + = up) is carried as a chin shift: the kit then seats the head that much higher / lower
  return m > 1e8 ? MOON_CHIN : m - ((geo.userData.headDy as number | undefined) ?? 0);
}
/** the chin height (head units) the body's collar was fitted to */
export const MOON_CHIN = 0.12;

export const SKIN_DEFAULT = '#f2c9a5';
const TRIM = new THREE.Color('#f7ead6');
const BOOT = new THREE.Color('#5a4440');
const SPARK_WHITE = new THREE.Color('#ffffff');

export function createMoonFriendKits(o: MoonKitOptions) {
  // the head side is Jupiter's, as it is (form 'winged' so nothing else is built that the Moon would not use)
  const { body: bodyOpt, bodyUrl, ...ko } = o;
  const inner = createFriendKits({ ...ko, form: 'winged' });
  const { keep, max } = o;
  const group = inner.group;
  // switch Jupiter's Bati bodies and wings off (the first 2 * KITS children: body, wings per kit); the heads (cards, pillows, full heads) stay
  let off = 0;
  for (const c of group.children) {
    if ((c as THREE.InstancedMesh).isInstancedMesh && off < 12) ((c.visible = false), off++);
  }
  const timeU = { value: 0 };
  const toon = (p: THREE.MeshToonMaterialParameters, key: string) => {
    const m = keep(o.decorate(new THREE.MeshToonMaterial({ gradientMap: o.gradientMap, ...p }), key));
    return m;
  };

  // body mesh: aPart picks the colour, aRobeCol / aSkin come per friend
  const bg = keep(floatBodyGeometry());
  const aRobeCol = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  const aSkin = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  const aFlapB = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
  bg.setAttribute('aRobeCol', aRobeCol);
  bg.setAttribute('aSkin', aSkin);
  bg.setAttribute('aFlap', aFlapB);
  const bodyMat = toon({ color: 0xffffff }, 'kmoonbody');
  {
    const prev = bodyMat.onBeforeCompile;
    bodyMat.onBeforeCompile = (sh, r) => {
      prev?.call(bodyMat, sh, r);
      sh.uniforms.uMoonT = timeU;
      sh.vertexShader =
        'uniform float uMoonT;\nattribute float aPart;\nattribute float aArm;\nattribute float aSide;\nattribute vec2 aFlap;\nattribute vec3 aRobeCol;\nattribute vec3 aSkin;\nvarying float vPart;\nvarying vec3 vRobe;\nvarying vec3 vSkin;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
vPart = aPart; vRobe = aRobeCol; vSkin = aSkin;
{ float w = uMoonT * aFlap.x * 1.1 + aFlap.y + aSide * 1.6;
  transformed.y += aArm * 0.014 * sin(w);
  transformed.z += aArm * 0.008 * sin(w * 0.8 + 1.0);
  transformed.x += aArm * aSide * 0.006 * sin(w * 0.6); }`,
        );
      sh.fragmentShader =
        'varying float vPart;\nvarying vec3 vRobe;\nvarying vec3 vSkin;\n' +
        sh.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
  if (vPart > 2.5) diffuseColor.rgb = vec3(${BOOT.r.toFixed(3)}, ${BOOT.g.toFixed(3)}, ${BOOT.b.toFixed(3)});
  else if (vPart > 1.5) diffuseColor.rgb = vec3(${TRIM.r.toFixed(3)}, ${TRIM.g.toFixed(3)}, ${TRIM.b.toFixed(3)});
  else if (vPart > 0.5) diffuseColor.rgb = vSkin;
  else diffuseColor.rgb = vRobe;`,
        );
    };
    const k0 = bodyMat.customProgramCacheKey.bind(bodyMat);
    bodyMat.customProgramCacheKey = () => k0() + 'moonbody';
  }
  const body = new THREE.InstancedMesh(bg, bodyMat, max);
  // sparks: flat, one pale tint per friend (the instance colour), orbit + twinkle in the vertex shader
  const sg = keep(sparkGeometry());
  const aFlapS = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
  sg.setAttribute('aFlap', aFlapS);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  keep(sparkMat);
  o.decorate(sparkMat, 'kmoonspark');
  {
    const prev = sparkMat.onBeforeCompile;
    sparkMat.onBeforeCompile = (sh, r) => {
      prev?.call(sparkMat, sh, r);
      sh.uniforms.uMoonT = timeU;
      sh.vertexShader =
        'uniform float uMoonT;\nattribute vec3 aSp;\nattribute vec2 aFlap;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
{ float a = uMoonT * aFlap.x * 0.45 + aFlap.y + aSp.z;
  float tw = 0.55 + 0.45 * sin(uMoonT * aFlap.x * 1.6 + aSp.z * 3.0 + aFlap.y);
  float c = cos(a * 2.0), s = sin(a * 2.0);
  transformed = vec3(transformed.x * c, transformed.y, transformed.x * s) * tw + vec3(cos(a) * aSp.x, aSp.y + 0.012 * sin(a * 1.7), sin(a) * aSp.x); }`,
        );
    };
    const k0 = sparkMat.customProgramCacheKey.bind(sparkMat);
    sparkMat.customProgramCacheKey = () => k0() + 'moonspark';
  }
  const sparks = new THREE.InstancedMesh(sg, sparkMat, max);
  sparks.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  for (const m of [body, sparks]) (m.frustumCulled = false), (m.count = 0), group.add(m);

  // the modelled body: loaded once, one instanced mesh for everyone; until it is there (or if it never is) the coded body above draws
  let glb: THREE.InstancedMesh | null = null;
  const wantGlb = bodyOpt !== 'coded' && !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('body') === 'coded');
  if (wantGlb && typeof window !== 'undefined') {
    new GLTFLoader().loadAsync(bodyUrl ?? MOON_BODY_URL).then((gl) => {
      const b = bodyFromGltf(gl.scene);
      if (!b || !b.map) return;
      let geo = b.geo;
      keep(b.map);
      b.map.colorSpace = THREE.SRGBColorSpace;
      const mask0 = skinMaskOf(geo, b.map);
      // a skin-coloured neck inside the collar (open cylinder, NECK_PATCH_TRIS triangles): whatever the head's shape, no dark gap shows
      // between the jaw and the robe. Its UV points at a hand texel so the shader's skin mix gives it the member's skin tone.
      const nv = geo.attributes.position.count;
      let hu = 0.5, hv = 0.5;
      for (let i = 0; i < nv; i++) if (mask0[i] > 0) { hu = (geo.attributes.uv as THREE.BufferAttribute).getX(i); hv = (geo.attributes.uv as THREE.BufferAttribute).getY(i); break; }
      const neck = new THREE.CylinderGeometry(NECK_PATCH.rTop, NECK_PATCH.rBottom, NECK_PATCH.h, 10, 1, true);
      neck.scale(1, 1, NECK_PATCH.zScale);
      neck.translate(0, NECK_PATCH.y, NECK_PATCH.z);
      const nuv = neck.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < nuv.count; i++) nuv.setXY(i, hu, hv);
      const merged = mergeGeometries([geo, neck], false);
      if (!merged) return;
      const mask = new Float32Array(merged.attributes.position.count);
      mask.set(mask0);
      mask.fill(1, nv);
      geo.dispose();
      geo = merged;
      keep(geo);
      geo.setAttribute('aSkinM', new THREE.BufferAttribute(mask, 1));
      geo.setAttribute('aSkin', aSkin);
      const mat = toon({ map: b.map, color: 0xffffff }, 'kmoonglb');
      const prev = mat.onBeforeCompile;
      mat.onBeforeCompile = (sh, r) => {
        prev?.call(mat, sh, r);
        sh.vertexShader =
          'attribute float aSkinM;\nattribute vec3 aSkin;\nvarying float vSkinM;\nvarying vec3 vSkinC;\n' +
          sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkinM = aSkinM; vSkinC = aSkin;');
        sh.fragmentShader =
          'varying float vSkinM;\nvarying vec3 vSkinC;\n' +
          sh.fragmentShader.replace(
            '#include <color_fragment>',
            `#include <color_fragment>
  { float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, vSkinC * clamp(lum / 0.42, 0.5, 1.25), smoothstep(0.3, 0.7, vSkinM)); }`,
          );
      };
      const k0 = mat.customProgramCacheKey.bind(mat);
      mat.customProgramCacheKey = () => k0() + 'moonglb';
      const im = new THREE.InstancedMesh(geo, mat, max);
      im.frustumCulled = false;
      im.count = 0;
      group.add(im);
      glb = im;
      body.visible = false;
    }).catch(() => { /* keep the coded body */ });
  }

  const skins: (THREE.Color | null)[] = [];
  let nHeads = 0;
  const chins: number[] = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qy = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  const piv = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Matrix4(), tmp3 = new THREE.Matrix4();
  const c = new THREE.Color(), white = SPARK_WHITE;
  const tb = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  const YUP = new THREE.Vector3(0, 1, 0);

  return {
    ...inner,
    group,
    setHeads(list: (HeadPart | null)[]) {
      nHeads = list.length;
      list.forEach((hp, i) => ((skins[i] = hp ? skinOf(hp) : null), (chins[i] = hp ? chinOf(hp.geo) : MOON_CHIN)));
      inner.setHeads(list);
    },
    /** draw these friends this frame (same list as Jupiter's; every friend floats whatever its `kit`) */
    update(list: KitDraw[], t: number, cam: THREE.Camera) {
      timeU.value = t;
      const heads: KitDraw[] = [];
      let n = 0;
      for (const f of list) {
        if (n >= max) break;
        const pose = moonPose(t, f.ph, f.flap || 1);
        const gl = !!glb;
        const D = gl ? MOON_FLOAT : CODED;
        const sh = moonNeckShift(pose, !gl);
        const s = f.s;
        // the body: face (yaw) + a slow wander, then the lean about the hip pivot (figure units, scaled)
        qy.setFromAxisAngle(YUP, f.face + pose.yaw);
        q.setFromEuler(e.set(pose.pitch, 0, pose.roll, 'XYZ'));
        q.premultiply(qy);
        const hov = (MOON_FLOAT.hover + pose.bob) * s;
        piv.set(0, D.pivotY * s, 0);
        // M = T(pos + hover) * T(pivot) * R * S * T(-pivot) with pivot scaled
        tmp2.compose(p.set(f.x, f.y + hov, f.z).add(piv), q, sc.set(s, s, s));
        tmp3.makeTranslation(0, -D.pivotY, 0);
        m4.multiplyMatrices(tmp2, tmp3);
        (glb ?? body).setMatrixAt(n, m4);
        // sparks follow the friend's yaw only (they drift on their own), not the lean
        tmp2.compose(p.set(f.x, f.y + hov, f.z), qy, sc.set(gl ? s * 1.5 : s, gl ? s * 1.5 : s, gl ? s * 1.5 : s));
        sparks.setMatrixAt(n, tmp2);
        const rob = o.robeOf?.(f.who) ?? ROBE_RED;
        c.set(rob.base);
        aRobeCol.setXYZ(n, c.r, c.g, c.b);
        const sk = nHeads ? skins[f.who % nHeads] : null;
        const skc = sk ?? c.set(SKIN_DEFAULT);
        aSkin.setXYZ(n, skc.r, skc.g, skc.b);
        aFlapB.setXY(n, f.flap || 1, f.ph);
        aFlapS.setXY(n, f.flap || 1, f.ph);
        sparks.setColorAt(n, c.set(f.accent).lerp(white, 0.72));
        // the head follows the leaning neck (the hovering body drags it along): delegate with the shifted anchor, kit 'sit' (neck 0.325)
        tmp.set(sh.dx, 0, sh.dz).applyQuaternion(qy);
        heads.push({ ...f, kit: 'sit', x: f.x + tmp.x * s, y: f.y + hov + (sh.dy + (gl ? MOON_FLOAT.neck - JUPITER_NECK + (MOON_CHIN - (nHeads ? chins[f.who % nHeads] ?? MOON_CHIN : MOON_CHIN)) * MOON_FRIEND.headH : 0)) * s, z: f.z + tmp.z * s, flap: f.flap });
        n++;
      }
      inner.update(heads, t, cam);
      const act = glb ?? body;
      act.count = sparks.count = n;
      if (act !== body) body.count = 0;
      act.instanceMatrix.needsUpdate = sparks.instanceMatrix.needsUpdate = true;
      if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
      aRobeCol.needsUpdate = aSkin.needsUpdate = aFlapB.needsUpdate = aFlapS.needsUpdate = true;
    },
    /** which body draws now: 'glb' (loaded) or 'coded' (fallback / not loaded yet) */
    chins: () => chins.slice(),
    bodyKind: () => (glb ? 'glb' : 'coded') as 'glb' | 'coded',
    tris() {
      const out = inner.tris();
      for (const k of Object.keys(out)) if (/Body$|Wings$/.test(k)) delete out[k];
      out.moonBody = tb(glb ? glb.geometry : bg); // includes the neck patch
      out.moonSparks = tb(sg);
      return out;
    },
  };
}
export type MoonFriendKits = ReturnType<typeof createMoonFriendKits>;
