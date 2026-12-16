import * as THREE from 'three';
import { BEND, bendCompile } from './bend';

/**
 * The painted look of the trip's 3D models (no lights, no glow): toon steps on the painted texture's lightness (a few soft tone
 * bands, like gouache), a faint paper grain, and an ink hull (an outline made by a slightly widened (about the trunk axis), flipped copy in ink colour,
 * drawn for the NEAREST trees only). Every material also wraps onto the planet (bend.ts).
 */
const NOISE = /* glsl */ `
float pHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(pHash(i), pHash(i+vec2(1,0)), f.x), mix(pHash(i+vec2(0,1)), pHash(i+vec2(1,1)), f.x), f.y); }
`;

/** tone steps + paper grain, on top of the bend */
export function paintCompile(shader: THREE.WebGLProgramParametersWithUniforms) {
  bendCompile(shader);
  shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 vPP;\nvoid main() {\n  vPP = position;');
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `varying vec3 vPP;\n${NOISE}\nvoid main() {`)
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      {
        float l = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        float q = (floor(l * 6.0 + 0.5) + 0.0) / 6.0;
        diffuseColor.rgb *= mix(1.0, (q + 0.03) / (l + 0.03), 0.5);
        // the baked models' brightest, flattest greens (big polygon leaves) are pulled toward the painted olive-green of the leaf cards
        float gx = diffuseColor.g - max(diffuseColor.r, diffuseColor.b);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.86, 0.9, 0.72), smoothstep(0.25, 0.6, gx));
        // leaf dabs over the leafy (green) parts: small brush-sized patches of lighter / darker leaf and thin dark seams, so a smooth baked crown reads as painted foliage
        float leafy = smoothstep(0.0, 0.12, gx);
        vec2 lp = vPP.xz * 70.0 + vPP.y * 47.0;
        float a1 = pNoise(lp);
        float a2 = pNoise(lp * 2.3 + 5.0);
        diffuseColor.rgb *= mix(1.0, 0.78 + 0.5 * a1 * (0.6 + 0.8 * a2), leafy);
        diffuseColor.rgb *= mix(1.0, 0.8, leafy * smoothstep(0.05, 0.0, abs(a1 - 0.5)));
        float gr = pHash(gl_FragCoord.xy * 0.75);
        diffuseColor.rgb *= 0.955 + 0.09 * gr;
      }`,
    );
}

/** the forest floor: big soft patches of lighter / darker moss over the painted tile (world-fixed, from the texture coordinates) + the bend */
export function groundCompile(shader: THREE.WebGLProgramParametersWithUniforms) {
  bendCompile(shader);
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `${NOISE}\nvoid main() {`)
    .replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      {
        vec2 gp = vMapUv * 0.05;
        float n = pNoise(gp) * 0.55 + pNoise(gp * 2.7 + 9.0) * 0.3 + pNoise(gp * 7.1) * 0.15;
        diffuseColor.rgb *= mix(vec3(0.78, 0.92, 0.78), vec3(1.16, 1.1, 0.86), n);
        diffuseColor.rgb *= 0.96 + 0.08 * pHash(gl_FragCoord.xy * 0.75);
      }`,
    );
}

/** the ink hull material: the model's inflated back faces in a deep ink green-brown (`uInk` is the inflation in the model's own unit-height space) */
export function inkHullMaterial(ink = '#1c2619', width = 0.011): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: ink, side: THREE.BackSide });
  m.onBeforeCompile = (shader) => {
    bendCompile(shader);
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x * (1.0 + ${(width * 4).toFixed(4)}), position.y * (1.0 + ${(width * 0.6).toFixed(4)}), position.z * (1.0 + ${(width * 4).toFixed(4)}));`);
  };
  m.customProgramCacheKey = () => 'inkhull';
  return m;
}

/** a sky dome: three colours stacked by the view direction's height (horizon haze → mid → zenith); ridden with the camera */
export function makeSkyDome(): { mesh: THREE.Mesh; set: (low: THREE.Color, mid: THREE.Color, top: THREE.Color) => void; dispose: () => void } {
  const uni = { uLow: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uTop: { value: new THREE.Color() } };
  const mat = new THREE.ShaderMaterial({
    uniforms: uni,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uLow; uniform vec3 uMid; uniform vec3 uTop; varying vec3 vD;
      void main(){ float h = vD.y; vec3 c = h < 0.0 ? mix(uLow, uLow, 1.0) : mix(uLow, uMid, smoothstep(0.0, 0.25, h)); c = mix(c, uTop, smoothstep(0.2, 0.8, h)); gl_FragColor = vec4(c, 1.0); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(230, 24, 16), mat);
  mesh.renderOrder = -12;
  mesh.frustumCulled = false;
  return {
    mesh,
    set: (low, mid, top) => (uni.uLow.value.copy(low), uni.uMid.value.copy(mid), uni.uTop.value.copy(top)),
    dispose: () => (mesh.geometry.dispose(), mat.dispose()),
  };
}

/** a painted cloud-sea texture (soft puffs with a darker belly, transparent between them), drawn once in code */
export function makeCloudSea(seed = 3): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  let s = seed;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) {
    const x = r() * S, y = r() * S, rad = 26 + r() * 70;
    for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
      const gr = g.createRadialGradient(x + ox, y + oy - rad * 0.2, rad * 0.1, x + ox, y + oy, rad);
      gr.addColorStop(0, 'rgba(255,252,244,0.95)');
      gr.addColorStop(0.6, 'rgba(244,238,228,0.75)');
      gr.addColorStop(1, 'rgba(206,214,230,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x + ox, y + oy, rad, 0, Math.PI * 2);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
void BEND;
