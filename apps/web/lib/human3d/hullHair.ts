// Human 3D round 7, method (b): hair from a 3-view GPT hair sheet. The offline pipeline (scripts/profileart/h7/*) carves a visual hull of the hair from the three view masks (front / side / back of the
// turnaround sheet), subtracts the head, simplifies it (meshoptimizer) to <= 3000 triangles and packs the neutral grey hair art of the three views into ONE 1024x1024 atlas (R = luminance relative to the hair mean, G = mask).
// At run time the atlas is PROJECTED onto the hull in model space (front / back by |n.z|, side by |n.x|), alpha-cut by the painted mask (crisp painted hairline and silhouette), and recoloured by a gradient map of the
// luminance (hair colour = one of the 14 hair colours). The projection uses the UNWARPED model position (attribute rp), the rendered position follows the mochi contour warp (warpPoint), like the shells.
import * as THREE from 'three';
import { warpPoint, CONTOUR_SCALE, type HeadMap } from './parts';
import type { V3 } from './geom';
import { HS_EDGE_GLSL, HS_FELT_GLSL, onHs, hsVec, outlinePx, type SoftTriple } from './styleMatch';

export type HullAsset = { id: string; pos: number[]; idx: number[]; crownQ: number; stats?: { tris: number } };
/** registration of the sheet views to model space (measured on the bald sheet: ground row 940, 874 px per model unit; view centres) */
export const SHEET = { S: 874, ground: 940, fc: 284, sc: 255.5, bc: 223, row0: 24, rows: 576 };
export type HullMaterial = THREE.ShaderMaterial & { setColour(base: [number, number, number], tip?: number): void; setSoft(t: SoftTriple): void; dispose(): void };
export function createHullMaterial(atlas: THREE.Texture): HullMaterial {
  atlas.colorSpace = THREE.NoColorSpace; atlas.flipY = false; atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.magFilter = THREE.LinearFilter; atlas.anisotropy = 4; atlas.needsUpdate = true;
  const { S, ground, fc, sc, bc, row0, rows } = SHEET;
  const mat = new THREE.ShaderMaterial({
    vertexShader: `attribute vec3 rp; attribute float qa; varying float vQ; varying vec3 vR; varying vec3 vN; varying vec3 vNv; varying vec3 vVP; void main(){ vR=rp; vQ=qa; vN=normal; vNv=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vVP=mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: /* glsl */ `precision highp float; ${HS_EDGE_GLSL} ${HS_FELT_GLSL} uniform vec4 uHS; uniform vec3 uShadeS, uBaseS, uLightS; varying float vQ; varying vec3 vR; varying vec3 vN; varying vec3 vNv; varying vec3 vVP; uniform sampler2D uAtlas; uniform vec3 uBase; uniform vec3 uL; uniform float uTip; uniform float uCut;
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
  float rel0=rel; bool soft=uHS.x>0.5, outl=uHS.y>0.5, felt=uHS.z>0.5, shd=uHS.w>0.5;
  vec3 nv=normalize(vNv); if(!gl_FrontFacing) nv=-nv; float ndv=clamp(dot(nv,normalize(-vVP)),0.0,1.0); float wrap=0.5+0.5*dot(normalize(vN),uL);
  vec3 c;
  if(soft){ // round 9 T1: 3-stop gradient map shadow (darker, redder) / base / light of the SOFT palette: no pure black, painted contrast compressed
    float t=clamp(0.5+(rel0-1.0)*(felt?1.15:1.6),0.0,1.0); c=t<0.5?mix(uShadeS,uBaseS,t*2.0):mix(uBaseS,uLightS,(t-0.5)*2.0);
  } else {
    rel=max(1.0+(rel-1.0)*(felt?0.55:1.5),0.5);                       // a little more painted contrast; the ink outline is only a soft darkening
    c=uBase*pow(rel,1.15); c+=mix(vec3(1.0),uBase,0.35)*max(rel-1.12,0.0)*(felt?0.15:0.55);  // painted sheen -> lighter tone of the same hue
  }
  c=mix(c,c*1.08+vec3(0.01),uTip*smoothstep(0.7,0.55,vR.y));
  if(shd){ c*=0.95+0.08*wrap; } else { c*=0.88+0.18*wrap; c=mix(c,c*1.12+vec3(0.03,0.02,0.01),pow(1.0-ndv,2.6)*0.35); }
  if(vQ>1.5){ vec3 cb=soft?uBaseS:uBase; c=cb*clamp(pow(soft?rel0:rel,0.6),soft?0.9:0.72,soft?1.08:1.0)*(shd?0.95+0.08*wrap:0.88+0.18*wrap); }
  float ao=smoothstep(1.0,1.11,min(vQ,1.2));                         // round 8: contact shadow / root darkening where the hair meets the head surface (no gap read under the fringe)
  c*= shd?mix(vec3(0.80,0.74,0.72),vec3(1.0),ao):vec3(mix(0.70,1.0,ao));
  if(felt) c*=1.0+hsFelt(vR);                                         // round 9 T3: the body's fine felt grain
  if(soft){ float y=dot(c,vec3(0.299,0.587,0.114)); c+=max(0.27-y,0.0)*vec3(1.0,0.78,0.62); } // floor guard: a warm brown floor, never black
  if(outl){ c=mix(c,hsLine(c),hsEdge(ndv)*0.85); }                    // round 9 T2: the shared thin warm-brown edge line
  gl_FragColor=vec4(clamp(c,0.0,1.0),1.0); }`,
    uniforms: { uHS: { value: new THREE.Vector4() }, uOutPx: { value: 2 }, uShadeS: { value: new THREE.Vector3(0.2, 0.14, 0.1) }, uBaseS: { value: new THREE.Vector3(0.3, 0.2, 0.15) }, uLightS: { value: new THREE.Vector3(0.4, 0.3, 0.2) }, uAtlas: { value: atlas }, uBase: { value: new THREE.Vector3(0.3, 0.2, 0.15) }, uL: { value: new THREE.Vector3(0.3, 0.6, 0.75).normalize() }, uTip: { value: 0 }, uCut: { value: -1 } }, side: THREE.DoubleSide,
  }) as HullMaterial;
  const off = onHs(() => { mat.uniforms.uHS.value.set(...hsVec()); mat.uniforms.uOutPx.value = outlinePx(); }); const disp = mat.dispose.bind(mat); mat.dispose = () => { off(); disp(); };
  mat.setSoft = (t) => { mat.uniforms.uShadeS.value.set(...t.shade); mat.uniforms.uBaseS.value.set(...t.base); mat.uniforms.uLightS.value.set(...t.light); };
  mat.setColour = (b, tip = 0) => { mat.uniforms.uBase.value.set(b[0], b[1], b[2]); mat.uniforms.uTip.value = tip; };
  return mat;
}
/** real head surface radius (unwarped model space) along a direction from the head map centre (same lookup as parts.ts ep) */
const mapR = (m: HeadMap, th: number, ph: number): number => {
  const fu = (((th / (Math.PI * 2)) % 1) + 1) % 1 * m.nu, fv = Math.min(m.nv - 1, Math.max(0, (ph / Math.PI + 0.5) * (m.nv - 1))), i0 = Math.floor(fu) % m.nu, i1 = (i0 + 1) % m.nu, j0 = Math.min(m.nv - 2, Math.floor(fv)), a = fu - Math.floor(fu), b = fv - j0;
  return (m.r[j0 * m.nu + i0] * (1 - a) + m.r[j0 * m.nu + i1] * a) * (1 - b) + (m.r[(j0 + 1) * m.nu + i0] * (1 - a) + m.r[(j0 + 1) * m.nu + i1] * a) * b;
};
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** round 8: shrink-wrap of the visual hull onto the real head. The front view cannot tell how far the fringe stands off the forehead (the hull fills the whole depth box: a visor / cap brim with a gap under it), so in the
 *  fringe zone (front, above the sunglasses) the stand-off (radius / head radius - 1) is scaled by 0.3 (slight volume, follows the forehead curve); the zone fades out by smoothstep and the map is monotone so nothing tears or folds. Returns q = radius / head radius (after). */
export const FRINGE_K = 0.7; // the stand-off of the hull above the real head is scaled by (1 - 0.7) in the fringe zone
export function hugHull(P: Float32Array, map: HeadMap | undefined, count = P.length / 3): Float32Array {
  const n = P.length / 3, Q = new Float32Array(n); if (!map) { Q.fill(1.3); return Q; }
  for (let i = 0; i < n; i++) {
    if (i >= count) { Q[i] = 1.2; continue; }
    const dx = P[i * 3] - map.c[0], dy = P[i * 3 + 1] - map.c[1], dz = P[i * 3 + 2] - map.c[2], r = Math.hypot(dx, dy, dz) || 1e-6, th = Math.atan2(dx, dz), ph = Math.asin(Math.max(-1, Math.min(1, dy / r))), R = mapR(map, th, ph), q = r / R;
    const wz = sm(0.05, 0.45, dz / r) * sm(0.8, 0.9, P[i * 3 + 1]); // front, above the sunglasses line (wide fade: the map q -> q' is monotone, so nothing folds or tears)
    const qn = q > 1 ? 1 + (q - 1) * (1 - FRINGE_K * wz) : q;
    if (qn !== q) { const k = qn / q; P[i * 3] = map.c[0] + dx * k; P[i * 3 + 1] = map.c[1] + dy * k; P[i * 3 + 2] = map.c[2] + dz * k; }
    Q[i] = qn;
  }
  return Q;
}
/** geometry of a hull asset: position = contour-warped, rp = raw model position (texture projection, NOT changed by the hug: the painted hair stays where it was drawn), qa = radius / head radius */
export function hullGeometry(a: HullAsset, contourK: readonly [number, number, number], map?: HeadMap, extra?: { pos: number[]; idx: number[]; nCap: number } | null): THREE.BufferGeometry {
  // `extra` = round 8 free geometry (back cap, face-framing locks) in RAW model space, merged into the same geometry / draw / material (the painted tiles are projected on it too)
  const n0 = a.pos.length / 3, n = n0 + (extra ? extra.pos.length / 3 : 0), P = new Float32Array(n * 3), W = new Float32Array(n * 3); P.set(a.pos); if (extra) P.set(extra.pos, a.pos.length);
  const H = Float32Array.from(P), Q = hugHull(H, map, n0), idx = extra ? a.idx.concat(extra.idx.map((i) => i + n0)) : a.idx;
  if (extra) for (let i = n0; i < n; i++) Q[i] = i - n0 < extra.nCap ? 2 : 1.2; // 2 = back cap (tame painted luminance)
  for (let i = 0; i < n; i++) { const w = warpPoint([H[i * 3], H[i * 3 + 1], H[i * 3 + 2]] as V3, contourK); W[i * 3] = w[0]; W[i * 3 + 1] = w[1]; W[i * 3 + 2] = w[2]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(W, 3)); g.setAttribute('rp', new THREE.BufferAttribute(P, 3)); g.setAttribute('qa', new THREE.BufferAttribute(Q, 1)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export const HULL_CONTOUR = CONTOUR_SCALE.mochi;
