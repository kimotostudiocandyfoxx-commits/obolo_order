import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { AvatarClip, AvatarHandle, AvatarPose, AvatarProvider } from '@/lib/trip3d/avatar';
import { BEND } from '@/lib/trip3d/bend';

/**
 * The town's placeholder walker (a stand-in until the shared 3D mini is passed to TownScene as `avatars`): the KIMORIN-style
 * hood figure, painted texture, three soft light steps, robe recoloured, an ink outline, a procedural walk (legs and arms swing
 * under the robe, the body bobs). Seen from behind and the side. It implements the AvatarProvider contract (lib/trip3d/avatar.ts).
 */
const INK = '#3b2140';
const WALK_GLSL = /* glsl */ `
uniform float uPhase;
uniform float uAmp;
uniform float uOutline;
varying float vShade;
vec3 walkBend(vec3 p) {
  float leg = clamp((-0.12 - p.y) / 0.44, 0.0, 1.0);
  float side = p.x >= 0.0 ? 1.0 : -1.0;
  float sw = sin(uPhase);
  p.z += side * sw * 0.12 * leg * uAmp;
  p.y += max(0.0, side * sw) * 0.03 * leg * uAmp;
  float arm = clamp((abs(p.x) - 0.19) / 0.15, 0.0, 1.0) * step(-0.05, p.y) * step(p.y, 0.32);
  p.z -= side * sw * 0.08 * arm * uAmp;
  return p;
}
`;
const BEND_FN = /* glsl */ `
uniform vec3 uBendC;
uniform float uBendR;
vec4 bendWorld(vec4 wp) {
  vec2 rel = wp.xz - uBendC.xz;
  float d = length(rel);
  if (d > 1e-5) {
    float a = d / uBendR;
    float rr = uBendR + wp.y;
    wp.xz = uBendC.xz + rel * (rr * sin(a) / d);
    wp.y = rr * cos(a) - uBendR;
  }
  return wp;
}
`;
const HSV_GLSL = /* glsl */ `
vec3 rgb2hsv(vec3 c){vec4 K=vec4(0.,-1./3.,2./3.,-1.);vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));float d=q.x-min(q.w,q.y);return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-10)),d/(q.x+1e-10),q.x);}
vec3 hsv2rgb(vec3 c){vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.);return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y);}
`;
type Robe = { hue: number; sat: number; val: number } | null;
type WalkU = { uPhase: { value: number }; uAmp: { value: number } };

function hexToRobe(hex?: string): Robe {
  if (!hex) return null;
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return { hue: hsl.h, sat: Math.min(1, hsl.s * 1.1), val: Math.min(1.5, hsl.l * 1.7) };
}

function walkerMaterial(map: THREE.Texture | null, robe: Robe, outline: boolean, u: WalkU): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial(outline ? { color: INK, side: THREE.BackSide } : { map });
  const extra = { uOutline: { value: outline ? 0.012 : 0 }, uRobe: { value: new THREE.Vector3(robe?.hue ?? 0, robe?.sat ?? 1, robe?.val ?? 1) }, uRobeOn: { value: robe && !outline ? 1 : 0 } };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u, extra, { uBendC: BEND.center, uBendR: BEND.radius });
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `${BEND_FN}\n${WALK_GLSL}\nvoid main() {`)
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = walkBend(vec3(position)) + normalize(normal) * uOutline;
vec3 wn = normalize(mat3(modelMatrix) * normal);
float lit = clamp(dot(wn, normalize(vec3(-0.45, 0.85, 0.35))), 0.0, 1.0);
vShade = lit > 0.55 ? 1.0 : (lit > 0.18 ? 0.86 : 0.72);`,
      )
      .replace('#include <project_vertex>', 'vec4 bwp = bendWorld(modelMatrix * vec4(transformed, 1.0));\nvec4 mvPosition = viewMatrix * bwp;\ngl_Position = projectionMatrix * mvPosition;');
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `uniform vec3 uRobe;\nuniform float uRobeOn;\nvarying float vShade;\n${HSV_GLSL}\nvoid main() {`);
    if (!outline)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
if (uRobeOn > 0.5) {
  vec3 h = rgb2hsv(diffuseColor.rgb);
  float red = 1.0 - smoothstep(0.03, 0.09, min(h.x, 1.0 - h.x));
  float robe = red * smoothstep(0.35, 0.55, h.y) * smoothstep(0.06, 0.18, h.z);
  vec3 nc = hsv2rgb(vec3(uRobe.x, clamp(h.y * uRobe.y, 0.0, 1.0), clamp(h.z * uRobe.z, 0.0, 1.0)));
  diffuseColor.rgb = mix(diffuseColor.rgb, nc, robe);
}
diffuseColor.rgb *= vShade;`,
      );
  };
  m.customProgramCacheKey = () => (outline ? 'walker-ink' : 'walker');
  return m;
}

/** the stand-in player: an empty root now, the hood figure fills it when its model has loaded */
function createWalker(opts: { who: number; robe: string }): AvatarHandle {
  const H = 1.55;
  const root = new THREE.Group();
  const u: WalkU = { uPhase: { value: 0 }, uAmp: { value: 0 } };
  let clip: AvatarClip = 'idle';
  let rate = 1;
  let amp = 0;
  let t = 0;
  let model: THREE.Group | null = null;
  let scale = 1;
  const disposers: (() => void)[] = [];
  let dead = false;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  void loader.loadAsync('/lab/uranus-town/walker.glb').then((gltf) => {
    if (dead) return;
    const mesh = gltf.scene.getObjectByProperty('isMesh', true) as THREE.Mesh;
    const map = ((mesh.material as THREE.MeshStandardMaterial).map ?? null) as THREE.Texture | null;
    if (map) map.colorSpace = THREE.SRGBColorSpace;
    mesh.updateMatrix();
    const geo = (mesh.geometry as THREE.BufferGeometry).clone().applyMatrix4(mesh.matrix);
    const mat = walkerMaterial(map, hexToRobe(opts.robe), false, u);
    const ink = walkerMaterial(null, null, true, u);
    scale = H / 1.126;
    model = new THREE.Group();
    const body = new THREE.Mesh(geo, mat);
    const line = new THREE.Mesh(geo, ink);
    body.frustumCulled = line.frustumCulled = false;
    model.add(line, body);
    model.scale.setScalar(scale);
    model.position.y = 0.563 * scale;
    root.add(model);
    disposers.push(() => (geo.dispose(), mat.dispose(), ink.dispose(), map?.dispose()));
  });
  const socket = (y: number, x = 0, z = 0) => {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    root.add(o);
    return o;
  };
  const sockets = { head: socket(H * 0.88), handL: socket(H * 0.45, -0.3), handR: socket(H * 0.45, 0.3), back: socket(H * 0.6, 0, -0.25), feet: socket(0) };
  return {
    object: root,
    sockets,
    play(c, r = 1) {
      clip = c;
      rate = r;
    },
    update(pose: AvatarPose) {
      const walking = clip === 'fly'; // the move loop (the town plays it as the walk)
      const target = walking ? Math.min(1, 0.45 + rate * 0.35) : 0;
      amp += (target - amp) * (1 - Math.exp(-pose.dt * 9));
      if (walking) t += pose.dt * (4.6 + rate * 3.4);
      u.uPhase.value = t;
      u.uAmp.value = amp;
      if (!model) return;
      model.position.y = 0.563 * scale + Math.abs(Math.sin(t)) * 0.07 * amp + Math.sin(pose.t * 1.4) * 0.012 * (1 - amp);
      model.rotation.z = Math.sin(t) * 0.035 * amp;
      model.rotation.x = 0.06 * amp;
    },
    dispose() {
      dead = true;
      disposers.forEach((d) => d());
    },
  };
}

/** the town's stand-in avatars (the shared 3D mini replaces it: pass another AvatarProvider to TownScene) */
export const placeholderTownAvatars: AvatarProvider = {
  kind: 'model',
  createPlayer: createWalker,
  createCreature() {
    throw new Error('the town has no creatures');
  },
  dispose() {},
};
