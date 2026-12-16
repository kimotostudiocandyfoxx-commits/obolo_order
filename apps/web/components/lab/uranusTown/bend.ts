import * as THREE from 'three';
import { planet } from './townScene';

/**
 * The small planet on the GPU: every bent material wraps its world position onto a sphere of radius planet.R whose top
 * is the walker (BEND.center). Same maths as bendPoint() in townScene.ts. Shared uniforms: moving the walker moves
 * the planet for every material at once.
 */
export const BEND = { center: { value: new THREE.Vector3() }, radius: { value: planet.R } };

export const BEND_GLSL = /* glsl */ `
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

const PROJECT = /* glsl */ `
vec4 bwp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  bwp = instanceMatrix * bwp;
#endif
bwp = bendWorld( modelMatrix * bwp );
vec4 mvPosition = viewMatrix * bwp;
gl_Position = projectionMatrix * mvPosition;
`;

/** a material's onBeforeCompile that bends it (pass as a JSX prop or set on a material) */
export function bendCompile(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.uBendC = BEND.center;
  shader.uniforms.uBendR = BEND.radius;
  shader.vertexShader = shader.vertexShader.replace('void main() {', `${BEND_GLSL}\nvoid main() {`).replace('#include <project_vertex>', PROJECT);
}

export function bend<M extends THREE.Material>(m: M): M {
  m.onBeforeCompile = bendCompile;
  m.customProgramCacheKey = () => 'bend';
  return m;
}
