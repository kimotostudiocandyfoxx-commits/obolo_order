// ANIMAL V3 parts on a bare-face body (ANIMAL-RIG.md "Rebuild v3"): the real 3D sunglasses (glassesV3.ts) and the face marks as one crisp picture on a grid shrink-wrapped to the face (faceCanvas.ts). Nothing is baked into the body texture.
// Placed from FACE_TABLE in head widths (original art scale); parts live in ROOT space and hang on the head bone (rig.attach subtracts the bone rest position). Two draws per avatar besides the body.
import * as THREE from 'three';
import type { AvatarModel } from '@/lib/avatar/load';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { FACE_TABLE, type V3AnimalId } from './animalFace';
import { buildGlasses, glassesMaterial, type Ribbon } from './glassesV3';
import { HeadSurface } from './surface';
import { mouthAtlasTexture, type MouthCalibJson, type MouthDecal } from '@/lib/chat3d/mouth';
import { faceTexture, loadImage, loadMarks, V3_BASE } from './faceCanvas';

export type V3Face = { group: THREE.Group; info: Record<string, number>; /** the open mouths of the chat (MouthDriver drives it); mouthCal = where it sits, in model space */ mouth: MouthDecal; mouthCal: MouthCalibJson; /** look null = the original painting's marks; colour null = its own colours */ setLook(look: LookId | null, colour: MemberColorId | null): Promise<void>; dispose(): void };
const FACE_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// uMo*: the open mouths of the chat (lib/chat3d/mouth.ts glyph atlas: small / wide / smile) drawn over the face picture; the painted mouth fades out by uMoE. Same glyph frame as the decal of the present animals: d in half mouth widths, y up
const FACE_FRAG = /* glsl */ `precision highp float; uniform sampler2D uMap, uMoAtlas; uniform vec3 uMoW, uMoInk; uniform vec4 uMoBox; uniform float uMoE; varying vec2 vUv;
void main() { vec4 c = texture2D(uMap, vUv);
  if (uMoE > 0.002) { vec2 d = (vUv - uMoBox.xy) / uMoBox.zw; if (abs(d.x) < 1.8 && d.y < 0.7 && d.y > -1.7) { if (abs(d.x) < 1.35 && abs(d.y) < 0.6) c *= 1.0 - uMoE; vec2 g = clamp(vec2((d.x + 1.8) / 3.6, (0.7 - d.y) / 2.4), vec2(0.004), vec2(0.996));
    vec3 a = texture2D(uMoAtlas, vec2(g.x / 3.0, g.y)).rgb * uMoW.x + texture2D(uMoAtlas, vec2((g.x + 1.0) / 3.0, g.y)).rgb * uMoW.y + texture2D(uMoAtlas, vec2((g.x + 2.0) / 3.0, g.y)).rgb * uMoW.z;
    c = mix(c, vec4(0.38, 0.13, 0.15, 1.0), a.g); c = mix(c, vec4(0.9, 0.43, 0.48, 1.0), a.b); c = mix(c, vec4(uMoInk, 1.0), a.r); } }
  gl_FragColor = c; if (c.a < 0.004) discard; }`;
const atlases = new Map<string, Promise<THREE.Texture>>();
const atlas = (a: string) => { let p = atlases.get(a); if (!p) { p = loadImage(`${V3_BASE}/glasses/${a}.jpg`).then((im) => { const t = new THREE.Texture(im); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }); p.catch(() => atlases.delete(a)); atlases.set(a, p); } return p; };
type Shared = { glasses: THREE.BufferGeometry; face: THREE.BufferGeometry; info: Record<string, number> };
/** geometry per body mesh, shared by every avatar of that animal */
const shared = new WeakMap<THREE.BufferGeometry, Shared>();

function buildGeometry(model: AvatarModel, a: V3AnimalId, whiskers: Ribbon[], setRibbonZ: (front: (u: number, dy: number) => number | null, X: (u: number) => number, Y: (d: number) => number, hw: number) => void): Shared {
  const S = FACE_TABLE[a], eyeY = (S.art.feetY - S.art.eyeY) / S.art.pxPerUnit, hw = S.art.hw / S.art.pxPerUnit; const surf = new HeadSurface(model.mesh, model.root, { x: 0.3, y0: eyeY - 0.25, y1: eyeY + 0.25 });
  let xr = 0, xl = 0; for (let z = -0.1; z <= 0.2; z += 0.02) { const r = surf.side(1, eyeY, z), l = surf.side(-1, eyeY, z); if (r !== null) xr = Math.max(xr, r); if (l !== null) xl = Math.min(xl, l); } const cx = (xr + xl) / 2;
  const X = (u: number) => cx + u * hw, Y = (dy: number) => eyeY - dy * hw; const front = (u: number, dy: number) => surf.front(X(u), Y(dy)); setRibbonZ(front, X, Y, hw); const g = buildGlasses(S.frame, surf, X, Y, hw, whiskers);
  const W = S.window, nu = 46, nv = 34, pos: number[] = [], uv: number[] = [], ix: number[] = []; const hu = W.u / nu, hv = (W.bottom - W.top) / nv / 2; const zs: (number | null)[] = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = -W.u + (2 * W.u * i) / nu, d = W.top + ((W.bottom - W.top) * j) / nv; let z = front(u, d); if (z !== null) for (const [a, b] of [[hu, 0], [-hu, 0], [0, hv], [0, -hv]]) { const k = front(u + a, d + b); if (k !== null && k > z && k - z < 0.01) z = k; } zs.push(z); } // the highest point around each grid point: no fur tip pokes through the picture
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const z = zs[j * (nu + 1) + i]; pos.push(X(-W.u + (2 * W.u * i) / nu), Y(W.top + ((W.bottom - W.top) * j) / nv), (z ?? 0) + 0.0018); uv.push(i / nu, 1 - j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i, e = [q, q + 1, q + nu + 1, q + nu + 2]; const z = e.map((k) => zs[k]); if (z.some((v) => v === null)) continue; const zz = z as number[]; if (Math.max(...zz) - Math.min(...zz) > 0.05) continue; ix.push(e[0], e[2], e[1], e[1], e[2], e[3]); } // no sheet over the outline or across a deep step (ear / fringe)
  const face = new THREE.BufferGeometry(); face.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); face.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); face.setIndex(ix);
  return { glasses: g.geometry, face, info: { hw, eyeY, cx, hwMesh: xr - xl, faceTris: ix.length / 3, ...g.info } };
}

/** builds the parts on a loaded avatar and hangs them on its head bone */
export async function attachFaceV3(model: AvatarModel, a: V3AnimalId): Promise<V3Face> {
  const S = FACE_TABLE[a]; const [map, marks] = await Promise.all([atlas(a), loadMarks(a)]); let sh = shared.get(model.mesh.geometry);
  if (!sh) { // whiskers (cat, hamster): thin tapered ribbons from measured points, just in front of the cheek at their roots, the tips past the head outline as painted
    const rib: Ribbon[] = []; sh = buildGeometry(model, a, rib, (front, X, Y, hw) => { for (const m of marks.list) if (m.name.startsWith('whisk') && m.strokes) for (const st of m.strokes) { const P = st.pts; if (P.length < 2) continue; const r = P[P.length - 1]; const z = (front(r.u, r.dy) ?? front(r.u * 0.7, r.dy) ?? 0.2) + 0.004 * hw; rib.push({ colour: m.colour ?? [80, 60, 50], pts: P.map((p, i) => ({ x: X(p.u), y: Y(p.dy), z, w: Math.max(0.0009, p.w * hw) * (i === 0 ? 0.6 : 1) })) }); } }); shared.set(model.mesh.geometry, sh); }
  const group = new THREE.Group(); group.name = 'animalV3'; const gm = new THREE.ShaderMaterial(glassesMaterial(map)); const glasses = new THREE.Mesh(sh.glasses, gm); glasses.name = 'glassesV3';
  const mo = marks.list.find((m) => m.name === 'mouth'), W = S.window, mu = mo?.u ?? 0, md = mo?.dy ?? 0.17, mh = ((mo?.w ?? 0.17) / 2) * 0.93; // the crop has a little air round the drawn mouth
  const fm = new THREE.ShaderMaterial({ vertexShader: FACE_VERT, fragmentShader: FACE_FRAG, uniforms: { uMap: { value: null }, uMoAtlas: { value: null }, uMoW: { value: new THREE.Vector3() }, uMoE: { value: 0 }, uMoInk: { value: new THREE.Vector3(...(mo?.colour ?? [92, 50, 23]).map((v) => v / 255)) }, uMoBox: { value: new THREE.Vector4((mu + W.u) / (2 * W.u), 1 - (md - W.top) / (W.bottom - W.top), mh / (2 * W.u), mh / (W.bottom - W.top)) } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, premultipliedAlpha: true }); const face = new THREE.Mesh(sh.face, fm); face.name = 'faceV3'; face.visible = false; group.add(glasses, face); model.attach(group, 'head');
  const mouth: MouthDecal = { setWeights(w) { fm.uniforms.uMoAtlas.value ??= mouthAtlasTexture(); fm.uniforms.uMoW.value.set(w[1], w[2], w[3]); fm.uniforms.uMoE.value = Math.min(1, Math.max(0, 1 - w[0])); }, setColours(c) { if (c.ink) fm.uniforms.uMoInk.value.set(...c.ink); }, dispose() { /* shared atlas */ } };
  const hw = sh.info.hw, my = sh.info.eyeY - md * hw, mx = sh.info.cx + mu * hw; const mouthCal: MouthCalibJson = { centre: [mx, my, 0.15], hw: mh * hw, hh: 0.29 * mh * hw, rot: 0, ink: (mo?.colour ?? [92, 50, 23]) as [number, number, number], fill: (mo?.bgRgb ?? [253, 240, 224]) as [number, number, number] };
  let stamp = 0; return { group, info: sh.info, mouth, mouthCal, async setLook(look, colour) { const my = ++stamp; const t = await faceTexture(a, S, look, colour); if (my !== stamp) return; fm.uniforms.uMap.value = t; face.visible = true; }, dispose() { stamp++; gm.dispose(); fm.dispose(); group.removeFromParent(); } };
}
