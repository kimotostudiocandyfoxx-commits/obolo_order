import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { bendRigid, curve } from '@/components/uranusBalloon/kit';
import ATLAS from '@/lib/marsplay/atlas.json';
import type { Card, CardKind } from '@/lib/marsplay/layout';

/** materials and loaders of My Mars. Everything visible is a painted model (public/mars/*.glb, scripts/marsplay/models.mjs) or a painted cut-out / tile, drawn UNLIT. The round planet and the one-piece bend of buildings are the Uranus kit's (second user: a candidate for lib/planet). */
const cache = new Map<string, THREE.Texture>();
export function tex(url: string, o: { wrap?: THREE.Wrapping; aniso?: number } = {}): THREE.Texture { let t = cache.get(url); if (!t) { t = new THREE.TextureLoader().load(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = o.aniso ?? 4; if (o.wrap) t.wrapS = t.wrapT = o.wrap; cache.set(url, t); } return t; }
export const freeTextures = (): void => { for (const t of cache.values()) t.dispose(); cache.clear(); };

export type Model = { geo: THREE.BufferGeometry; map: THREE.Texture | null; tris: number };
/** a fresh copy of a model per scene (front +z, base y = 0, centred); null when it cannot be loaded */
export const loadModel = (name: string): Promise<Model | null> => new GLTFLoader().loadAsync(`/mars/${name}.glb`).then((g): Model | null => { let m: THREE.Mesh | null = null; g.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && !m) m = o as THREE.Mesh; }); if (!m) return null; const x = m as THREE.Mesh, map = (x.material as THREE.MeshStandardMaterial).map; if (map) map.anisotropy = 8; return { geo: x.geometry, map, tris: (x.geometry.index?.count ?? x.geometry.attributes.position.count) / 3 }; }).catch(() => null);

/** image-to-3D comes back flatter than the painting: a little more depth and colour */
const GRADE = 'vec3 gc = pow(diffuseColor.rgb, vec3(1.16)) * vec3(1.0, 1.02, 1.05); float gl = dot(gc, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = clamp(mix(vec3(gl), gc, 0.97), 0.0, 1.0);';
/** repaint only the PINK cloth (wood, cream, brass, lilac screens stay) in the theatre's colour, keeping the brush strokes */
const TINT = `{ vec3 c = pow(diffuseColor.rgb, vec3(0.4545)); float sat = (c.r - min(c.g, c.b)) / max(c.r, 0.01); float pink = smoothstep(-0.1, -0.01, (c.b - c.g) / max(c.r, 0.01)) * smoothstep(0.1, 0.22, sat) * step(c.b, c.r * 0.985) * smoothstep(0.3, 0.5, c.r);
  pink *= 1.0 - step(abs(vLocal.x), uSkip.x) * step(vLocal.y, uSkip.y) * step(0.02, vLocal.z); /* the cushions keep their own colours */ float l = dot(c, vec3(0.35, 0.5, 0.15)) / 0.72; vec3 t = pow(min(vTint * l, vec3(1.0)), vec3(2.2)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(dot(t, vec3(0.3, 0.59, 0.11))), t, 0.8), pink); }`;
export function building(map: THREE.Texture | null, key: string, h: number, dz: number, tinted?: readonly [number, number], hide: readonly [number, number] = [3.4, 5.4]): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }); m.onBeforeCompile = (sh) => { // a building that comes between the camera and the visitor dissolves (a fine screen door)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHide;').replace('#include <project_vertex>', `vec4 hb = vec4(0.0, 0.0, 0.0, 1.0);
#ifdef USE_INSTANCING
hb = instanceMatrix * hb;
#endif
hb = modelMatrix * hb; vec2 hd = hb.xz - uFocus; vHide = smoothstep(${hide[0].toFixed(1)}, ${hide[1].toFixed(1)}, hd.y) * (1.0 - smoothstep(7.0, 10.0, abs(hd.x)));\n#include <project_vertex>`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHide;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vHide > 0.01 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy / 2.0), vec2(0.06711056, 0.00583715)))) < vHide * 1.02) discard;'); if (tinted) sh.uniforms.uSkip = { value: new THREE.Vector2(...tinted) };
    if (tinted) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTint;\nvarying vec3 vTint;\nvarying vec3 vLocal;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = aTint; vLocal = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${tinted ? 'varying vec3 vTint;\nvarying vec3 vLocal;\nuniform vec2 uSkip;' : ''}`).replace('#include <map_fragment>', `#include <map_fragment>\n${GRADE}\n${tinted ? 'diffuseColor.rgb = clamp(diffuseColor.rgb * vec3(0.99, 1.06, 1.22) + vec3(0.01, 0.012, 0.02), 0.0, 1.0);' + TINT : ''}`); };
  return bendRigid(m, 'mars-' + key, h, dz);
}
export type Inst = { x: number; y: number; z: number; yaw: number; s: number; tint: string };
export function tintedSet(m: Model, items: readonly Inst[], key: string, /** half width and height (model units) of the cushion area that is not repainted */ skip: readonly [number, number]): THREE.InstancedMesh {
  const a = new Float32Array(items.length * 3), c = new THREE.Color(); items.forEach((i, k) => { c.set(i.tint).convertLinearToSRGB(); a.set([c.r * 1.06, c.g, c.b * 0.9], k * 3); }); m.geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(a, 3));
  const im = new THREE.InstancedMesh(m.geo, building(m.map, key, 2.5, 2, skip), items.length); im.name = key; im.frustumCulled = false; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0); items.forEach((i, k) => im.setMatrixAt(k, M.compose(new THREE.Vector3(i.x, i.y, i.z), q.setFromAxisAngle(up, i.yaw), new THREE.Vector3(i.s, i.s, i.s)))); im.instanceMatrix.needsUpdate = true; return im;
}
const R = ATLAS as unknown as Record<CardKind | 'bankL@2' | 'bankR@2', readonly [number, number, number, number, number]>; /** the film area of the picture screen: x, y from the top, w, h as fractions of the cut-out */ export const SCREEN_IN = ATLAS._screen as readonly number[]; export const BANK = { L: R['bankL@2'], R: R['bankR@2'] }; export const aspect = (n: CardKind): number => R[n][4]; export const rectOf = (n: CardKind) => R[n];
/** the camera looks down from the south: the cut-outs lean back a little so that they are seen in their painted proportions */
const LEAN = -0.45;
export type Cards = { mesh: THREE.InstancedMesh; set(list: readonly (Card & { tilt?: number })[], ground: (x: number, z: number) => number): void };
/** all painted cut-outs in ONE draw. A card that stands between the camera and the visitor folds down. `sway` moves leaves a little */
/** soft cut-out edges (alpha to coverage) that leave the canvas itself opaque: otherwise the page behind the canvas shines through every edge as a light rim */
export function keepOpaque(m: THREE.Material): void { m.alphaToCoverage = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.ZeroFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; }
/** a cut-out right between the camera and the visitor folds down (`up` 1 .. 0); its shadow goes with it */
export const FOLD = 'vec2 fd = instanceMatrix[3].xz - uFocus; float side = abs(fd.x) - 0.42 * abs(instanceMatrix[0].x); float up = 1.0 - smoothstep(0.9, 2.4, fd.y) * (1.0 - smoothstep(14.0, 16.0, fd.y)) * (1.0 - smoothstep(0.9, 1.7, side));';
export function cardSet(cap: number, name: string, sway: { value: number }, fold = true): Cards {
  const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0); g.deleteAttribute('normal'); const rect = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), sw = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); g.setAttribute('iRect', rect); g.setAttribute('iSway', sw);
  const m = new THREE.MeshBasicMaterial({ map: tex('/mars/props.webp', { aniso: 4 }), side: THREE.DoubleSide, alphaTest: 0.45 }); keepOpaque(m);
  m.onBeforeCompile = (sh) => { sh.uniforms.uSway = sway; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iRect;\nattribute float iSway;\nuniform float uSway;\nvarying float vFar;').replace('#include <begin_vertex>', `#include <begin_vertex>
vMapUv = iRect.xy + uv * iRect.zw;
${fold ? FOLD + ' transformed.y *= up; transformed.x *= step(0.22, up);' : ''}
vFar = smoothstep(50.0, 100.0, length(instanceMatrix[3].xz - uFocus));
transformed.x += sin(uSway + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z) * iSway * uv.y * uv.y;`); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFar;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = pow(diffuseColor.rgb, vec3(1.18)) * 1.03; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.98, 0.76, 0.86), vFar * 0.5);'); };
  curve(m, 'mars-card' + (fold ? 'f' : '')); const im = new THREE.InstancedMesh(g, m, cap); im.name = name; im.frustumCulled = false; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  return { mesh: im, set(list, ground) { const n = Math.min(cap, list.length); for (let k = 0; k < n; k++) { const c = list[k], r = R[c.n]; M.compose(new THREE.Vector3(c.x, c.y ?? ground(c.x, c.z) - c.h * 0.03, c.z), q.setFromEuler(e.set(fold && c.y === undefined ? LEAN : 0, c.yaw ?? 0, c.tilt ?? 0)), new THREE.Vector3(c.h * r[4], c.h, 1)); im.setMatrixAt(k, M); rect.setXYZW(k, c.flip ? r[0] + r[2] : r[0], r[1], c.flip ? -r[2] : r[2], r[3]); sw.setX(k, /^(tree|bush|flowers|green)/.test(c.n) ? 0.012 : 0); } im.count = n; im.instanceMatrix.needsUpdate = true; rect.needsUpdate = true; sw.needsUpdate = true; } };
}
