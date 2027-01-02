import * as THREE from 'three';
import { BEND } from '@/components/meadow/look';

/**
 * RIGID bend for standing props (lamp posts, trees, bushes, painted cards): the shared bend (components/meadow/look.ts) drops every VERTEX by its own distance from the focus, so a tall thing far from the player leans away from the ground
 * normal (its top falls further than its foot). Here the drop is taken at the INSTANCE ORIGIN (or the mesh origin) and applied to the whole object, so it sinks with the sphere but stays upright. Same uniforms as `bend()`.
 */
export function bendRigid<M extends THREE.Material>(m: M, key = ''): M {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uBend = BEND.uBend; sh.uniforms.uFocus = BEND.uFocus;
    sh.vertexShader = 'uniform float uBend;\nuniform vec2 uFocus;\n' + sh.vertexShader.replace('#include <project_vertex>', `vec4 mvPosition = vec4( transformed, 1.0 );
vec4 bo = vec4( 0.0, 0.0, 0.0, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
  bo = instanceMatrix * bo;
#endif
vec4 bw = modelMatrix * mvPosition;
vec4 bow = modelMatrix * bo;
vec2 bd = bow.xz - uFocus;
bw.y -= uBend * dot(bd, bd);
mvPosition = viewMatrix * bw;
gl_Position = projectionMatrix * mvPosition;`);
  };
  m.customProgramCacheKey = () => 'rigid' + key;
  return m;
}
