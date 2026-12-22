import * as THREE from 'three';

/**
 * The launch's ending (and the return): not a flat dark wash but a soft dissolve into a starry night. A screen-covering quad in front of the camera, drawn last, whose fragment shader paints a deep indigo gradient with
 * a faint painted noise, lets the scene dissolve away in patches (the noise decides where it goes first) and twinkles little four-point stars in as it deepens (each star has its own moment). No bloom, no glow. 1 draw
 * while k > 0, nothing otherwise. `set(k, t)`: 0 = clear, 1 = the starry night; `place(cam)` keeps it in front of the camera.
 */
const DIST = 0.4; // in front of the camera (its near plane is 0.1)
export type NightFade = { mesh: THREE.Mesh; set: (k: number, t: number) => void; place: (cam: THREE.PerspectiveCamera) => void; dispose: () => void };
export function createNightFade(scene: THREE.Scene): NightFade {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, fog: false,
    uniforms: { uK: { value: 0 }, uT: { value: 0 }, uAspect: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      precision highp float; varying vec2 vUv; uniform float uK, uT, uAspect;
      float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      float star(vec2 uv, float scale, float seed, float k) {
        vec2 g = uv * scale, id = floor(g), f = fract(g) - 0.5;
        float r = h21(id + seed);
        if (r > 0.42) return 0.0;                                   // most cells stay empty
        vec2 o = (vec2(h21(id + seed + 3.1), h21(id + seed + 7.7)) - 0.5) * 0.6;
        vec2 d = f - o; float dd = length(d);
        float born = smoothstep(r * 1.9 + 0.1, r * 1.9 + 0.3, k);   // each star twinkles in at its own moment
        float tw = 0.65 + 0.35 * sin(uT * (2.0 + r * 9.0) + r * 40.0);
        float core = smoothstep(0.075, 0.0, dd);
        float cross = smoothstep(0.02, 0.0, min(abs(d.x), abs(d.y))) * smoothstep(0.2, 0.0, dd) * 0.8;
        return (core + cross) * born * tw * (0.6 + r);
      }
      void main() {
        vec2 uv = vec2(vUv.x * uAspect, vUv.y);
        float n = vnoise(uv * 5.0) * 0.6 + vnoise(uv * 13.0) * 0.4;
        float a = clamp(uK * 1.35 - n * 0.35, 0.0, 1.0);             // the scene dissolves in patches, not all at once
        a = a * a * (3.0 - 2.0 * a);
        vec3 deep = vec3(0.04, 0.045, 0.13), mid = vec3(0.12, 0.12, 0.30);
        float v = 1.0 - length((vUv - vec2(0.5, 0.58)) * vec2(1.0, 0.9)) * 1.25;
        vec3 col = mix(deep, mid, clamp(v, 0.0, 1.0) * 0.8 + (n - 0.5) * 0.08);
        float s = star(uv, 9.0, 1.0, uK) + star(uv, 17.0, 5.0, uK) * 0.7 + star(uv, 31.0, 9.0, uK) * 0.5;
        col += vec3(1.0, 0.94, 0.78) * s;
        gl_FragColor = vec4(col, a);
      }`,
  });
  const geo = new THREE.PlaneGeometry(2, 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 1000; mesh.visible = false;
  scene.add(mesh);
  return {
    mesh,
    set: (k, t) => { mat.uniforms.uK.value = k; mat.uniforms.uT.value = t; mesh.visible = k > 0.002; },
    place: (cam) => { mat.uniforms.uAspect.value = cam.aspect; },
    dispose: () => { scene.remove(mesh); geo.dispose(); mat.dispose(); },
  };
}
