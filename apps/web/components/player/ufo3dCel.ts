import type { LoopGrade } from '@/lib/player/marsFilm';

/**
 * 火星のUFOを本物の3Dに (client 2026-12-12/13): the cel look shared by the lab's Ufo3d and the film mode's traffic
 * (ufo3dSprite). The painted texture keeps its colours (no PBR), light in 3 flat steps (the darkest a coloured shade, not
 * black), a rim in the height's colour on grazing edges, the height's haze when far, and a tint (a member's colour or a
 * traffic disc's own) as a soft multiply that keeps the strokes.
 */
type Three = typeof import('three');

export interface CelUniforms {
  uShade: { value: import('three').Color };
  uShadeK: { value: number };
  uRim: { value: import('three').Color };
  uTint: { value: import('three').Color };
  uTintK: { value: number };
  uFar: { value: number };
  uHaze: { value: import('three').Color };
}

export function celMaterial(THREE: Three, old: import('three').MeshStandardMaterial, grade: LoopGrade, tint?: string | null): import('three').ShaderMaterial & { uniforms: CelUniforms } {
  const map = old.map ?? null;
  if (map) map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uLight: { value: new THREE.Vector3(0.3, 0.75, -0.6).normalize() },
      uShade: { value: new THREE.Color(grade.shade) },
      uShadeK: { value: grade.shadeK },
      uRim: { value: new THREE.Color(grade.rim) },
      uTint: { value: new THREE.Color(tint ?? '#ffffff') },
      uTintK: { value: tint ? 0.28 : 0 },
      uFar: { value: 0 },
      uHaze: { value: new THREE.Color(grade.glow) },
      uMap: { value: map },
      uHasMap: { value: map ? 1 : 0 },
      uBase: { value: old.color ?? new THREE.Color('#c86040') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform float uHasMap; uniform vec3 uBase;
      uniform vec3 uLight; uniform vec3 uShade; uniform float uShadeK; uniform vec3 uRim;
      uniform vec3 uTint; uniform float uTintK; uniform float uFar; uniform vec3 uHaze;
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        vec3 paint = uHasMap > 0.5 ? texture2D(uMap, vUv).rgb : uBase;
        // the 3D maker's texture comes out softer and pinker than the painting: a little contrast and
        // saturation back, and warmed toward the painting's copper
        paint = clamp((paint - 0.45) * 1.18 + 0.45, 0.0, 1.0);
        float lum = dot(paint, vec3(0.299, 0.587, 0.114));
        paint = mix(vec3(lum), paint, 0.82) * vec3(0.98, 0.95, 1.04);
        // the tint: a soft multiply toward it (keeps the painted strokes)
        paint = mix(paint, paint * uTint * 1.6, uTintK);
        vec3 n = normalize(vN);
        float d = dot(n, normalize(uLight));
        // 3 flat steps, the darkest not black (painted shadow is coloured)
        float k = d > 0.35 ? 1.0 : d > -0.15 ? 0.78 : 0.58;
        vec3 c = paint * k;
        c = mix(c, c * (0.55 + uShade * 0.9), uShadeK * (1.0 - k * 0.6));
        // rim: edges seen at a grazing angle, brighter on the side the sun is (behind, low ahead)
        float f = pow(1.0 - max(dot(n, normalize(vV)), 0.0), 2.4);
        float side = clamp(0.55 + 0.6 * n.y, 0.0, 1.0);
        c += uRim * smoothstep(0.35, 0.85, f) * 0.85 * side;
        // far: into the height's haze
        c = mix(c, uHaze * 0.9, uFar * uFar * 0.4);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  return mat as import('three').ShaderMaterial & { uniforms: CelUniforms };
}

/** a grade's light put on a cel material (the grade may be a blend of two heights) */
export function setCelGrade(m: { uniforms: CelUniforms }, g: LoopGrade): void {
  m.uniforms.uShade.value.set(g.shade);
  m.uniforms.uShadeK.value = g.shadeK;
  m.uniforms.uRim.value.set(g.rim);
  m.uniforms.uHaze.value.set(g.glow);
}

/** load a GLB (meshopt-ready), centre it and scale it to 1 unit wide; returns the model under a yaw → pitch → bank rig */
export async function loadUfoModel(THREE: Three, src: string): Promise<{ rig: import('three').Group; meshes: import('three').Mesh[]; aspect: number }> {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(src);
  const model = gltf.scene;
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  model.position.sub(centre);
  const unit = new THREE.Group();
  unit.add(model);
  unit.scale.setScalar(1 / Math.max(size.x, size.z, 1e-6));
  const rig = new THREE.Group();
  rig.add(unit);
  const meshes: import('three').Mesh[] = [];
  model.traverse((o) => {
    const m = o as import('three').Mesh;
    if (m.isMesh) meshes.push(m);
  });
  return { rig, meshes, aspect: size.y / Math.max(size.x, size.z, 1e-6) };
}
