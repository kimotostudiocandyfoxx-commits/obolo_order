// Painted-sheet hair (method P1 / P3): the 3-view GPT hair sheet's neutral-luminance atlas (R = luminance relative to the hair mean, G = mask) PROJECTED onto either the visual hull of the sheet (P1: public/animal3d-hair/<animal>-<style>.json)
// or onto a procedural shell geometry (P3, hybrid), alpha-cut by the painted mask and recoloured by the soft 3-stop gradient (shadow / base / light) of the hair colour. Same shader rules as material.ts (felt grain, thin warm outline, contact shadow).
// Sheet registration: the bald-sheet layout of scripts/profileart/ah-shots.mjs (ground row 940, 874 px per unit, view centres 284 / 255.5 / 223 in view-local columns, atlas tiles 512 px).
import * as THREE from 'three';
import { FIT } from './fit';
import { HAIR_COLOURS, type HairTriple } from './palette';

export const SHEET = { S: 874, ground: 940, fc: 284, sc: 255.5, bc: 223, row0: 24, rows: 576 };
export type HullAsset = { id: string; pos: number[]; idx: number[]; ties?: number[][]; crownQ?: number; edge?: [number, number, number] | null };
/** hair crop above a hat edge (deg elevation in head-normalised space: front / side / back; q = head radii, only the near-head shell is cropped) */
export type HairCrop = { front: number; side: number; back: number; q: number };
const FELT = /* glsl */ `
float hH3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hVn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hH3(i), hH3(i + vec3(1,0,0)), f.x), mix(hH3(i + vec3(0,1,0)), hH3(i + vec3(1,1,0)), f.x), f.y), mix(mix(hH3(i + vec3(0,0,1)), hH3(i + vec3(1,0,1)), f.x), mix(hH3(i + vec3(0,1,1)), hH3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float hFelt(vec3 vP) { float px = max(fwidth(vP.x) + fwidth(vP.y) + fwidth(vP.z), 1e-5), fineFade = 1.0 - smoothstep(0.35, 0.9, px * 230.0), midFade = 1.0 - smoothstep(0.35, 0.9, px * 80.0);
  return (hVn(vP * 70.0) - 0.5) * 0.026 * midFade + (hVn(vP * 210.0 + 7.3) - 0.5) * 0.050 * fineFade + (hVn(vP * vec3(30.0, 160.0, 30.0) + 3.1) - 0.5) * 0.026 * fineFade + 0.008; }`;
const FRAG = /* glsl */ `precision highp float; ${FELT}
uniform sampler2D uAtlas; uniform vec3 uShade, uBase, uLight, uTie; uniform vec4 uTies[4]; uniform float uOutPx, uCut, uContrast, uGrain, uPaint; uniform vec3 uHeadC, uHeadR; uniform vec4 uEar[2]; uniform float uEarScale; uniform vec4 uCrop;
varying vec3 vPos; varying float vQ; varying vec3 vR; varying vec3 vN; varying vec3 vNv; varying vec3 vVP;
float hsEdge(float ndv) { float d = 0.5 * ndv / max(fwidth(ndv), 1e-3); return 1.0 - smoothstep(uOutPx * 0.55, uOutPx * 1.25 + 0.6, d); }
vec3 hsLine(vec3 c) { return c * vec3(0.60, 0.47, 0.43) + vec3(0.045, 0.028, 0.022); }
const float S=${SHEET.S.toFixed(1)};
vec4 tile(vec2 t, vec2 colrow){ vec2 uv=vec2(colrow.x/512.0, (colrow.y-${SHEET.row0.toFixed(1)})/${SHEET.rows.toFixed(1)}); uv=clamp(uv,vec2(0.002),vec2(0.998)); return texture2D(uAtlas,(t+uv*512.0)/1024.0); }
void main(){
  { vec3 qd=normalize((vPos-uHeadC)/uHeadR); for(int i=0;i<2;i++){ if(uEar[i].w>0.0 && distance(qd,uEar[i].xyz)<uEar[i].w*uEarScale) discard; } }   // the wearer's ears come out IN FRONT of the hair (round hole at the ear root of ITS head fit)
  if(uCrop.w>0.0){ vec3 q=(vPos-uHeadC)/uHeadR; float qq=length(q); vec3 qd=q/qq; float el=asin(clamp(qd.y,-1.0,1.0)); float az=abs(atan(qd.x,qd.z)); float cut=uCrop.x+(uCrop.y-uCrop.x)*smoothstep(0.49,1.26,az)+(uCrop.z-uCrop.y)*smoothstep(1.75,2.62,az); if(el>cut && qq<uCrop.w) discard; }   // round 4 (cap + hair set): the shell of the hair above the hat edge is cropped away (tails / locks farther out than uCrop.w head radii stay)
  vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; vec3 a=pow(abs(n),vec3(4.0)); float wy=a.y; a.x+=wy*0.5; a.z+=wy*0.5; a/=(a.x+a.z+1e-5);
  float row=${SHEET.ground.toFixed(1)}-vR.y*S;
  vec4 tf=tile(n.z>=0.0?vec2(0.0,0.0):vec2(0.0,512.0), n.z>=0.0?vec2(${SHEET.fc.toFixed(1)}+vR.x*S,row):vec2(${SHEET.bc.toFixed(1)}-vR.x*S,row));
  vec4 tb=tile(vec2(0.0,512.0), vec2(${SHEET.bc.toFixed(1)}-vR.x*S,row));
  vec4 ts=tile(vec2(512.0,0.0), vec2(${SHEET.sc.toFixed(1)}-vR.z*S,row));
  float m=max(tf.g,ts.g); if(m<uCut) discard;
  float rel=(a.z*tf.r+a.x*ts.r)*2.0; float conf=max(abs(n.z),abs(n.x)); rel=mix(1.0,rel,smoothstep(0.42,0.78,conf));
  vec3 nv=normalize(vNv); if(!gl_FrontFacing) nv=-nv; float ndv=clamp(dot(nv,normalize(-vVP)),0.0,1.0); float wrap=0.5+0.5*dot(normalize(vN),normalize(vec3(-0.35,0.65,0.7)));
  float t=clamp(0.5+(rel-1.0)*uContrast,0.0,1.0); vec3 c=t<0.5?mix(uShade,uBase,t*2.0):mix(uBase,uLight,(t-0.5)*2.0);
  float tieP=max(a.z*step(0.0,-n.z)*tb.b,a.x*ts.b); float tieN=0.0; for(int i=0;i<4;i++){ if(uTies[i].w>0.0) tieN=max(tieN,1.0-smoothstep(uTies[i].w*2.6,uTies[i].w*3.4,distance(vR,uTies[i].xyz))); } float tieM=smoothstep(0.3,0.6,tieP/max(a.z*step(0.0,-n.z)+a.x,0.3))*tieN;
  c=mix(c,uTie*(0.9+0.25*clamp(rel,0.5,1.3)-0.1),tieM);
  c*=0.93+0.14*wrap;
  float ao=smoothstep(1.0,1.12,min(vQ,1.2)); c*=mix(vec3(0.80,0.74,0.72),vec3(1.0),ao);
  c*=1.0+hFelt(vR)*uGrain;
  float y=dot(c,vec3(0.299,0.587,0.114)); c+=max(0.22-y,0.0)*vec3(1.0,0.78,0.62);
  c=mix(c,hsLine(c),hsEdge(ndv)*0.85);
  gl_FragColor=vec4(clamp(c,0.0,1.0),1.0); }`;
const VERT = `attribute vec3 rp; attribute float qa; varying vec3 vPos; varying float vQ; varying vec3 vR; varying vec3 vN; varying vec3 vNv; varying vec3 vVP; void main(){ vPos=position; vR=rp; vQ=qa; vN=normal; vNv=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vVP=mv.xyz; gl_Position=projectionMatrix*mv; }`;
const earVec = (e?: { az: number; el: number; rad: number }) => { if (!e) return new THREE.Vector4(0, 0, 0, 0); const a = (e.az * Math.PI) / 180, l = (e.el * Math.PI) / 180; return new THREE.Vector4(Math.cos(l) * Math.sin(a), Math.sin(l), Math.cos(l) * Math.cos(a), e.rad); };
export type HullMaterial = THREE.ShaderMaterial & { setColour(t: HairTriple): void; setTies(t?: number[][]): void; setCrop(c?: HairCrop | null): void };
export function createHullMaterial(atlas: THREE.Texture, animal: string, dpr = 2): HullMaterial {
  atlas.colorSpace = THREE.NoColorSpace; atlas.flipY = false; atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.magFilter = THREE.LinearFilter; atlas.anisotropy = 4; atlas.needsUpdate = true;
  const f = FIT[animal];
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, uniforms: { uAtlas: { value: atlas }, uShade: { value: new THREE.Vector3() }, uTie: { value: new THREE.Vector3() }, uTies: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uBase: { value: new THREE.Vector3() }, uLight: { value: new THREE.Vector3() }, uOutPx: { value: 1.3 * dpr }, uCut: { value: 0.5 }, uContrast: { value: 1.6 }, uGrain: { value: 1 }, uPaint: { value: 1 }, uHeadC: { value: new THREE.Vector3(...f.c) }, uHeadR: { value: new THREE.Vector3(...f.r) }, uEar: { value: [0, 1].map((i) => earVec(f.ears[i])) }, uEarScale: { value: 0 }, uCrop: { value: new THREE.Vector4(0, 0, 0, 0) } } }) as HullMaterial;
  (mat as HullMaterial).setTies = (ties) => { for (let i = 0; i < 4; i++) { const t = ties?.[i]; mat.uniforms.uTies.value[i].set(t?.[0] ?? 0, t?.[1] ?? 0, t?.[2] ?? 0, t?.[3] ?? 0); } };
  mat.setCrop = (c) => { const D = Math.PI / 180; mat.uniforms.uCrop.value.set((c?.front ?? 0) * D, (c?.side ?? 0) * D, (c?.back ?? 0) * D, c ? c.q : 0); };
  mat.setColour = (t) => { mat.uniforms.uShade.value.set(...t.shade); mat.uniforms.uBase.value.set(...t.base); mat.uniforms.uLight.value.set(...t.light); mat.uniforms.uTie.value.set(...t.tie); };
  return mat;
}
/** geometry of a hull asset (positions in model space; qa = distance from the head centre in head radii: 1 on the skull, > 1 standing off it) */
export function hullGeometry(a: { pos: number[]; idx: number[] }, animal: string, from?: string): THREE.BufferGeometry {
  const f = FIT[animal]; const P = Float32Array.from(a.pos), n = P.length / 3, Q = new Float32Array(n); const RP = Float32Array.from(P);
  // retarget (a hull made on animal `from` worn by `animal`): per-axis head-ellipsoid normalisation; the projection coordinates (rp) keep the sheet registration
  if (from && from !== animal) { const g = FIT[from]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = f.c[k] + (P[i * 3 + k] - g.c[k]) * (f.r[k] / g.r[k]); if (f.hairLift) for (let i = 0; i < n; i++) P[i * 3 + 1] += f.hairLift; }
  for (let i = 0; i < n; i++) Q[i] = Math.hypot((P[i * 3] - f.c[0]) / f.r[0], (P[i * 3 + 1] - f.c[1]) / f.r[1], (P[i * 3 + 2] - f.c[2]) / f.r[2]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('rp', new THREE.BufferAttribute(RP, 3)); g.setAttribute('qa', new THREE.BufferAttribute(Q, 1)); g.setIndex(a.idx); g.computeVertexNormals(); return g;
}
const texLoader = new THREE.TextureLoader();
const loadTex = (url: string) => new Promise<THREE.Texture>((res, rej) => texLoader.load(url, res, undefined, rej));
/** P1: the visual hull of the hair sheet `hullId` (= "<animal>-<style>"); `base` is the animal3d asset base, the hull assets live next to it in <base>-hair/ */
export async function createHullHair(animal: string, hullId: string, colour: string, base: string, opts?: { dpr?: number; cut?: number; contrast?: number; from?: string; crop?: HairCrop | null }): Promise<THREE.Mesh> {
  const dir = `${base}-hair`; const [asset, atlas] = await Promise.all([fetch(`${dir}/${hullId}.json`).then((r) => r.json()), loadTex(`${dir}/${hullId}.png`)]);
  const mat = createHullMaterial(atlas, animal, opts?.dpr ?? 2); mat.setColour(HAIR_COLOURS[colour] ?? HAIR_COLOURS.chestnut); mat.setTies(asset.ties); if (opts?.crop) mat.setCrop(opts.crop); if (opts?.cut !== undefined) mat.uniforms.uCut.value = opts.cut; if (opts?.contrast !== undefined) mat.uniforms.uContrast.value = opts.contrast;
  const m = new THREE.Mesh(hullGeometry(asset, animal, opts?.from), mat); m.name = `hairhull-${hullId}`; m.userData.edge = asset.edge ?? null; m.frustumCulled = false; return m;
}
/** P3 (hybrid): the sheet atlas projected on a procedural shell geometry */
export async function applySheetToGeometry(geo: THREE.BufferGeometry, animal: string, hullId: string, colour: string, base: string, opts?: { dpr?: number; cut?: number; contrast?: number; from?: string }): Promise<THREE.Mesh> {
  const dir = `${base}-hair`; const atlas = await loadTex(`${dir}/${hullId}.png`); const f = FIT[animal]; const p = geo.getAttribute('position') as THREE.BufferAttribute; const Q = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) Q[i] = Math.hypot((p.getX(i) - f.c[0]) / f.r[0], (p.getY(i) - f.c[1]) / f.r[1], (p.getZ(i) - f.c[2]) / f.r[2]);
  geo.setAttribute('rp', new THREE.BufferAttribute(Float32Array.from(p.array as Float32Array), 3)); geo.setAttribute('qa', new THREE.BufferAttribute(Q, 1));
  const mat = createHullMaterial(atlas, animal, opts?.dpr ?? 2); mat.setColour(HAIR_COLOURS[colour] ?? HAIR_COLOURS.chestnut); if (opts?.cut !== undefined) mat.uniforms.uCut.value = opts.cut; if (opts?.contrast !== undefined) mat.uniforms.uContrast.value = opts.contrast;
  const m = new THREE.Mesh(geo, mat); m.name = `hairhybrid-${hullId}`; m.frustumCulled = false; return m;
}
