// Human 3D spike: the two small materials of the parts. (1) vertex-colour shell material (hair / beard / covering, one draw) with a cheap painted-outline darkening at grazing angles;
// (2) the ear material: atlas + coverage / inner mask, inner region recoloured with the same gradient map as the animals (region 'ear'), discard below coverage 0.5.
import * as THREE from 'three';
import type { Lch } from './palette';
const OUT = /* glsl */ `
varying vec3 vVN; varying vec3 vVP;`;
export function createShellMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: `${OUT} attribute vec3 color; varying vec3 vC; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.0); vVP=mv.xyz; vVN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `precision highp float; ${OUT} varying vec3 vC; uniform vec3 uL; void main(){ vec3 n=normalize(vVN); float ndv=abs(dot(n,normalize(-vVP))); float lit=0.7+0.3*(0.5*dot(n,uL)+0.5); float rim=mix(0.74,1.0,smoothstep(0.05,0.42,ndv)); gl_FragColor=vec4(vC*lit*rim,1.0); }`,
    uniforms: { uL: { value: new THREE.Vector3(0.3, 0.6, 0.75).normalize() } }, side: THREE.DoubleSide,
  });
}
export function createEarMaterial(atlas: THREE.Texture, mask: THREE.Texture): THREE.ShaderMaterial & { setEar(src: Lch, tint: Lch): void } {
  for (const t of [atlas, mask]) { t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; }
  const mat = new THREE.ShaderMaterial({
    vertexShader: `${OUT} varying vec2 vUv; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.0); vVP=mv.xyz; vVN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: /* glsl */ `precision highp float; ${OUT} varying vec2 vUv; uniform sampler2D uMap, uMask; uniform vec3 uSrc, uTint; uniform vec3 uL;
const float PI=3.14159265358979;
vec3 toLin(vec3 c){return mix(c/12.92,pow((c+0.055)/1.055,vec3(2.4)),step(vec3(0.04045),c));}
vec3 toSrgb(vec3 v){v=clamp(v,0.0,1.0);return mix(v*12.92,1.055*pow(v,vec3(1.0/2.4))-0.055,step(vec3(0.0031308),v));}
float cbrt(float x){return x<0.0?-pow(-x,1.0/3.0):pow(x,1.0/3.0);}
vec3 rgb2lab(vec3 c){vec3 q=toLin(c);float l=cbrt(0.4122214708*q.r+0.5363325363*q.g+0.0514459929*q.b),m=cbrt(0.2119034982*q.r+0.6806995451*q.g+0.1073969566*q.b),s=cbrt(0.0883024619*q.r+0.2817188376*q.g+0.6299787005*q.b);return vec3(0.2104542553*l+0.793617785*m-0.0040720468*s,1.9779984951*l-2.428592205*m+0.4505937099*s,0.0259040371*l+0.7827717662*m-0.808675766*s);}
vec3 lab2lin(float L,float a,float b){float l=L+0.3963377774*a+0.2158037573*b,m=L-0.1055613458*a-0.0638541728*b,s=L-0.0894841775*a-1.291485548*b;l=l*l*l;m=m*m*m;s=s*s*s;return vec3(4.0767416621*l-3.3077115913*m+0.2309699292*s,-1.2684380046*l+2.6097574011*m-0.3413193965*s,-0.0041960863*l-0.7034186147*m+1.707614701*s);}
bool inGamut(vec3 v){return all(greaterThanEqual(v,vec3(-0.0005)))&&all(lessThanEqual(v,vec3(1.0005)));}
vec2 gamutAB(float L,float C,float h){float cs=cos(h*PI/180.0),sn=sin(h*PI/180.0);if(inGamut(lab2lin(L,C*cs,C*sn)))return vec2(C*cs,C*sn);float lo=0.0,hi=C;for(int i=0;i<9;i++){float mid=(lo+hi)*0.5;if(inGamut(lab2lin(L,mid*cs,mid*sn)))lo=mid;else hi=mid;}return vec2(lo*cs,lo*sn);}
vec3 regionTarget(float L,float a,float b,vec3 ref,vec3 t){float C=length(vec2(a,b));float hD=mod(degrees(atan(b,a))+360.0,360.0);float d=L-ref.x;float R=max(0.05,0.985-t.x);float Ln=d>=0.0?t.x+R*(1.0-exp(-d/R)):t.x+d;float ratio=ref.y>1e-6?C/ref.y:1.0;float Cn=t.y*min(1.8,ratio);float dh=hD-ref.z;dh=mod(dh+540.0,360.0)-180.0;dh=clamp(dh,-60.0,60.0);float hn=t.z+0.3*dh;float Lc=clamp(Ln,0.0,1.0);return vec3(Lc,gamutAB(Lc,Cn,hn));}
void main(){ vec4 mk=texture2D(uMask,vUv); if(mk.g<0.5) discard; vec3 c=texture2D(uMap,vUv).rgb; float w=mk.r;
  if(w>0.004){ vec3 lab=rgb2lab(c); float wk=w*smoothstep(uSrc.x-0.42,uSrc.x-0.28,lab.x); vec3 n=regionTarget(lab.x,lab.y,lab.z,uSrc,uTint); vec3 o=lab+(n-lab)*wk; c=toSrgb(lab2lin(o.x,o.y,o.z)); }
  vec3 nn=normalize(vVN); if(!gl_FrontFacing) nn=-nn; float lit=0.78+0.22*(0.5*dot(nn,uL)+0.5); gl_FragColor=vec4(c*lit,1.0); }`,
    uniforms: { uMap: { value: atlas }, uMask: { value: mask }, uSrc: { value: new THREE.Vector3() }, uTint: { value: new THREE.Vector3() }, uL: { value: new THREE.Vector3(0.3, 0.6, 0.75).normalize() } }, side: THREE.DoubleSide,
  }) as THREE.ShaderMaterial & { setEar(src: Lch, tint: Lch): void };
  mat.setEar = (s, t) => { mat.uniforms.uSrc.value.set(s.L, s.C, s.h); mat.uniforms.uTint.value.set(t.L, t.C, t.h); };
  return mat;
}
