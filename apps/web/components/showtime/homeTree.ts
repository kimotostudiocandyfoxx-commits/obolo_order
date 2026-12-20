import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { toon } from '@/components/meadow/look';
import { FLAGS, hullOf } from '@/components/meadow/extras';
import { STAGE_SCALE, decoGeoFor, homeGeoFor, prepareHome, propsGeoFor } from '@/components/meadow/myTreeGrowth';
import type { TreeSpot } from '@/lib/meadow/world';

/**
 * The player's (or the visited host's) real My Tree in the Showtime stage (owner 12/19: the tree seen while sitting down on an oshi seat
 * was a generic tree): the same GLB, growth stage, deco, lanterns / swing, leaf tint, yaw and ink hull as the plaza draws it
 * (components/meadow/MeadowCanvas.tsx, myTreeGrowth.ts). Async; nothing is drawn until it is in (the stage keeps the generic tree off).
 */
type Keep = <T extends { dispose(): void }>(x: T) => T;
const HOME_YAW = -Math.PI / 2;
const HOME_COL = '#74c75a';

function floatGeo(src: THREE.BufferGeometry) {
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) {
    const at = src.attributes[k] as THREE.BufferAttribute | undefined;
    if (!at) continue;
    const f = new Float32Array(at.count * at.itemSize);
    for (let i = 0; i < at.count; i++) for (let c = 0; c < at.itemSize; c++) f[i * at.itemSize + c] = at.getComponent(i, c);
    g.setAttribute(k, new THREE.BufferAttribute(f, at.itemSize));
  }
  if (src.index) g.setIndex(Array.from(src.index.array as ArrayLike<number>));
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}
function loadGlb(url: string): Promise<{ geo: THREE.BufferGeometry; map: THREE.Texture | null } | null> {
  const gl = new GLTFLoader();
  gl.setMeshoptDecoder(MeshoptDecoder);
  return new Promise((ok) =>
    gl.load(url, (gq) => {
      let mesh: THREE.Mesh | null = null;
      gq.scene.updateMatrixWorld(true);
      gq.scene.traverse((o) => { if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
      if (!mesh) return ok(null);
      const m0 = mesh as THREE.Mesh;
      const geo = floatGeo(m0.geometry);
      geo.applyMatrix4(m0.matrixWorld);
      geo.computeBoundingBox();
      const bb = geo.boundingBox!;
      const h = bb.max.y - bb.min.y;
      geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
      geo.scale(1 / h, 1 / h, 1 / h);
      geo.computeBoundingBox();
      const map = (m0.material as THREE.MeshStandardMaterial).map ?? null;
      if (map) map.colorSpace = THREE.SRGBColorSpace;
      ok({ geo, map });
    }, undefined, () => ok(null)),
  );
}
/** the plaza's leaf material: the painted map with the leaves re-tinted by aCrown (bark kept) */
function leafMat(map: THREE.Texture | null, key: string) {
  const m = toon({ map }, key);
  const inner = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    sh.vertexShader = 'attribute vec3 aCrown;\nvarying vec3 vCrown;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrown = aCrown;');
    sh.fragmentShader = 'varying vec3 vCrown;\n' + sh.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
  { vec3 c0 = diffuseColor.rgb;
    float leaf = smoothstep(0.6, 0.8, c0.g / max(c0.r, 0.02));
    float lum = dot(c0, vec3(0.3, 0.55, 0.15));
    vec3 tinted = mix(vCrown * 0.62, vCrown * 1.12 + vec3(0.08, 0.07, -0.04), smoothstep(0.18, 0.62, lum));
    diffuseColor.rgb = mix(c0 * vec3(1.0, 0.93, 0.86), tinted, leaf); }`,
    );
    inner?.call(m, sh, r);
  };
  return m;
}

/**
 * the GLBs parsed once per page (R132 perf: the parse and prepareHome were long tasks inside the cinematic entry): the plaza warms them
 * while the player is near a seat (warmHomeTree); a disposed geometry / texture is simply uploaded again by the next stage
 */
let mainP: Promise<{ geo: THREE.BufferGeometry; map: THREE.Texture | null; parts: ReturnType<typeof prepareHome> } | null> | null = null;
let sproutP: Promise<{ geo: THREE.BufferGeometry; map: THREE.Texture | null } | null> | null = null;
const mainGlb = () => (mainP ??= loadGlb('/lab/planet-mini/tree-mytree-g3d.glb').then((g) => (g ? { ...g, parts: prepareHome(g.geo) } : null)));
const sproutGlb = () => (sproutP ??= loadGlb('/lab/planet-mini/tree-sprout-g3d.glb'));
/** parse My Tree (and its sprout) ahead of time, in the background */
export function warmHomeTree(stage = 7) {
  void mainGlb();
  if (stage <= 1) void sproutGlb();
}

/** builds My Tree at `stage` on the tree spot; resolves with its group (added by the caller), or null */
export async function createHomeTree(keep: Keep, t: TreeSpot, stage: number, isGone: () => boolean): Promise<THREE.Group | null> {
  const s = Math.max(0, Math.min(STAGE_SCALE.length - 1, Math.round(stage)));
  const sprout = s <= 1;
  const [got, sg] = await Promise.all([mainGlb(), sprout ? sproutGlb() : Promise.resolve(null)]);
  if (!got || isGone()) return null;
  // (shared, cached: not handed to `keep`, so a stage's dispose leaves them for the next sitting)
  const parts = got.parts;
  const useSprout = sprout && !!sg;
  const treeGeo = useSprout ? sg!.geo.clone() : keep(homeGeoFor(parts, s));
  if (useSprout) keep(treeGeo);
  treeGeo.computeBoundingBox();
  const crown = new Float32Array(new THREE.Color(HOME_COL).toArray());
  treeGeo.setAttribute('aCrown', new THREE.InstancedBufferAttribute(crown, 3));
  const map = useSprout ? sg!.map : got.map;

  const im = new THREE.InstancedMesh(treeGeo, keep(leafMat(map, useSprout ? 'stleafsprout' : 'stleafhome')), 1);
  const H = t.h * STAGE_SCALE[s];
  im.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3(t.x, 0, t.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, HOME_YAW, 0)), new THREE.Vector3(H, H, H)));
  im.frustumCulled = false;
  const g = new THREE.Group();
  g.add(im);
  if (FLAGS.outline) g.add(hullOf(im, 0.01, 'sthome', keep));
  const deco = new THREE.InstancedMesh(keep(decoGeoFor(treeGeo, s, { sproutModel: useSprout })), keep(toon({ vertexColors: true, side: THREE.DoubleSide }, 'stmtdeco')), 1);
  deco.instanceMatrix = im.instanceMatrix;
  deco.frustumCulled = false;
  g.add(deco);
  const pg = propsGeoFor(parts, s);
  if (pg) {
    const props = new THREE.InstancedMesh(keep(pg), keep(toon({ vertexColors: true }, 'stmtprops')), 1);
    props.instanceMatrix = im.instanceMatrix;
    props.frustumCulled = false;
    g.add(props);
    if (FLAGS.outline) g.add(hullOf(props, 0.004, 'stmtprops', keep));
  }
  return g;
}
