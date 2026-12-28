// Human 3D round 7, method (b): hair from a 3-view GPT hair sheet. The offline pipeline (scripts/profileart/h7/*) carves a visual hull of the hair from the three view masks (front / side / back of the
// turnaround sheet), subtracts the head, simplifies it (meshoptimizer) to <= 3000 triangles and packs the neutral grey hair art of the three views into ONE 1024x1024 atlas (R = luminance relative to the hair mean, G = mask).
// At run time the atlas is PROJECTED onto the hull in model space (front / back by |n.z|, side by |n.x|), alpha-cut by the painted mask (crisp painted hairline and silhouette), and recoloured by a gradient map of the
// luminance (hair colour = one of the 14 hair colours). The projection uses the UNWARPED model position (attribute rp), the rendered position follows the mochi contour warp (warpPoint), like the shells.
import * as THREE from 'three';
import { warpPoint, CONTOUR_SCALE } from './parts';
import type { V3 } from './geom';

export type HullAsset = { id: string; pos: number[]; idx: number[]; crownQ: number; stats?: { tris: number } };
/** registration of the sheet views to model space (measured on the bald sheet: ground row 940, 874 px per model unit; view centres) */
export const SHEET = { S: 874, ground: 940, fc: 284, sc: 255.5, bc: 223, row0: 24, rows: 576 };
export function createHullMaterial(atlas: THREE.Texture): THREE.ShaderMaterial & { setColour(base: [number, number, number], tip?: number): void } {
  atlas.colorSpace = THREE.NoColorSpace; atlas.flipY = false; atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.magFilter = THREE.LinearFilter; atlas.anisotropy = 4; atlas.needsUpdate = true;
  const { S, ground, fc, sc, bc, row0, rows } = SHEET;
  const mat = new THREE.ShaderMaterial({
    vertexShader: `attribute vec3 rp; varying vec3 vR; varying vec3 vN; varying vec3 vNv; varying vec3 vVP; void main(){ vR=rp; vN=normal; vNv=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vVP=mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: /* glsl */ `precision highp float; varying vec3 vR; varying vec3 vN; varying vec3 vNv; varying vec3 vVP; uniform sampler2D uAtlas; uniform vec3 uBase; uniform vec3 uL; uniform float uTip; uniform float uCut;
const float S=${S.toFixed(1)}; 
vec4 tile(vec2 t, vec2 colrow){ // colrow = column / row in the sheet view (px); t = tile origin in the atlas (px)
  vec2 uv=vec2(colrow.x/512.0, (colrow.y-${row0.toFixed(1)})/${rows.toFixed(1)}); uv=clamp(uv,vec2(0.002),vec2(0.998)); return texture2D(uAtlas,(t+uv*512.0)/1024.0); }
void main(){
  vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; vec3 a=pow(abs(n),vec3(4.0)); float wy=a.y; a.x+=wy*0.5; a.z+=wy*0.5; a/=(a.x+a.z+1e-5);
  float row=${ground.toFixed(1)}-vR.y*S;
  vec4 tf=tile(n.z>=0.0?vec2(0.0,0.0):vec2(0.0,512.0), n.z>=0.0?vec2(${fc.toFixed(1)}+vR.x*S,row):vec2(${bc.toFixed(1)}-vR.x*S,row));
  vec4 ts=tile(vec2(512.0,0.0), vec2(${sc.toFixed(1)}-vR.z*S,row));
  float m=mix(a.z*tf.g+a.x*ts.g, max(tf.g,ts.g), smoothstep(0.35,0.8,wy)); if(m<uCut) discard;
  float rel=(a.z*tf.r+a.x*ts.r)*2.0;                    // luminance relative to the mean of the painted hair (1 = the base colour)
  float conf=max(abs(n.z),abs(n.x));                    // grazing surfaces (the walls of the hull seen edge-on) would show the stretched ink outline of the sheet: fade them to the mean tone
  rel=mix(1.0,rel,smoothstep(0.42,0.78,conf));
  rel=max(1.0+(rel-1.0)*1.5,0.5);                       // a little more painted contrast; the ink outline is only a soft darkening
  vec3 c=uBase*pow(rel,1.15);
  c+=mix(vec3(1.0),uBase,0.35)*max(rel-1.12,0.0)*0.55;  // painted sheen -> lighter tone of the same hue
  
  c=mix(c,c*1.08+vec3(0.01),uTip*smoothstep(0.7,0.55,vR.y));
  vec3 nv=normalize(vNv); float ndv=clamp(dot(nv,normalize(-vVP)),0.0,1.0); float wrap=0.5+0.5*dot(normalize(vN),uL);
  c*=0.88+0.18*wrap; c=mix(c,c*1.12+vec3(0.03,0.02,0.01),pow(1.0-ndv,2.6)*0.35);
  gl_FragColor=vec4(clamp(c,0.0,1.0),1.0); }`,
    uniforms: { uAtlas: { value: atlas }, uBase: { value: new THREE.Vector3(0.3, 0.2, 0.15) }, uL: { value: new THREE.Vector3(0.3, 0.6, 0.75).normalize() }, uTip: { value: 0 }, uCut: { value: -1 } }, side: THREE.FrontSide,
  }) as THREE.ShaderMaterial & { setColour(base: [number, number, number], tip?: number): void };
  mat.setColour = (b, tip = 0) => { mat.uniforms.uBase.value.set(b[0], b[1], b[2]); mat.uniforms.uTip.value = tip; };
  return mat;
}
/** geometry of a hull asset: position = contour-warped, rp = raw model position (texture projection) */
export function hullGeometry(a: HullAsset, contourK: readonly [number, number, number]): THREE.BufferGeometry {
  const n = a.pos.length / 3, P = new Float32Array(a.pos), W = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const w = warpPoint([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]] as V3, contourK); W[i * 3] = w[0]; W[i * 3 + 1] = w[1]; W[i * 3 + 2] = w[2]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(W, 3)); g.setAttribute('rp', new THREE.BufferAttribute(P, 3)); g.setIndex(a.idx); g.computeVertexNormals(); return g;
}
export const HULL_CONTOUR = CONTOUR_SCALE.mochi;
