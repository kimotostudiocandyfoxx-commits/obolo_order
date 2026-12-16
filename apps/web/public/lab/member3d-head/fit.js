// Per-member 3D head fitted into the shared hood body (lab, 2026-12-16). THREE is passed in so the module works in the
// lab page and in the standalone viewer. See design/spec/member-3d-head.md.
export async function loadFit(THREE, GLTFLoader, MeshoptDecoder, urls) {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const load = (u) => new Promise((ok, no) => loader.load(u, ok, undefined, no));
  const [body, head] = await Promise.all([load(urls.body), load(urls.head)]);
  return { body: body.scene, head: head.scene };
}

/** brush grain + paper grain as small tiling textures made in code (no files) */
export function grainTextures(THREE) {
  const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); const d = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = f(i, j, w, h); const o = (j * w + i) * 4; d.data[o] = d.data[o + 1] = d.data[o + 2] = v; d.data[o + 3] = 255; } x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  let s = 12345; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const paper = mk(128, 128, () => 128 + (rnd() - 0.5) * 70);
  // streaky brush: noise blurred along one axis
  const N = 128, base = Array.from({ length: N * N }, () => rnd());
  const brush = mk(N, N, (i, j) => { let a = 0; for (let k = -6; k <= 6; k++) a += base[((j + N) % N) * N + ((i + k + N) % N)]; return 128 + (a / 13 - 0.5) * 220; });
  return { paper, brush };
}

/**
 * Painted-look material for the head (unlit colour map, so the painted face stays as drawn) with shader params:
 *  steps (posterise, 0 = off), brush (stroke overlay amount), grain (paper), tint (per-instance hue/value),
 *  rimShadow (painted shadow under the hood rim: world-space plane y + softness, front only), ink off here (second mesh).
 */
export function paintedMaterial(THREE, map, g, P) {
  const m = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide });
  map.colorSpace = THREE.SRGBColorSpace;
  const U = { uSteps: { value: P.steps }, uBrush: { value: P.brush }, uGrain: { value: P.grain }, uTint: { value: new THREE.Vector3(P.hue, P.sat, P.val) }, uRimY: { value: P.rimY }, uRimSoft: { value: P.rimSoft }, uRimAmt: { value: P.rimShadow }, uBrushTex: { value: g.brush }, uPaper: { value: g.paper }, uBand: { value: P.skinMatch ?? new THREE.Vector3(0, 0, 0) } };
  m.userData.U = U;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = (modelMatrix * vec4(transformed,1.0)).xyz;');
    s.fragmentShader = 'varying vec3 vW; uniform float uSteps,uBrush,uGrain,uRimY,uRimSoft,uRimAmt; uniform vec3 uTint; uniform sampler2D uBrushTex,uPaper;\n' +
      `vec3 hsvShift(vec3 c, vec3 t){ float a=t.x*6.2831853; float ca=cos(a), sa=sin(a); mat3 R=mat3(0.299+0.701*ca+0.168*sa,0.587-0.587*ca+0.330*sa,0.114-0.114*ca-0.497*sa, 0.299-0.299*ca-0.328*sa,0.587+0.413*ca+0.035*sa,0.114-0.114*ca+0.292*sa, 0.299-0.3*ca+1.25*sa,0.587-0.588*ca-1.05*sa,0.114+0.886*ca-0.203*sa); vec3 r=R*c; float l=dot(r,vec3(0.299,0.587,0.114)); r=mix(vec3(l),r,t.y); return r*t.z; }\n` +
      s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        vec3 pc = diffuseColor.rgb;
        pc = hsvShift(pc, uTint);
        if (uSteps > 0.5) { float L = dot(pc, vec3(0.299,0.587,0.114)); float Lq = floor(L*uSteps+0.5)/uSteps; Lq = mix(L, Lq, 0.55); pc *= (Lq+0.02)/(L+0.02); }
        vec2 sc = gl_FragCoord.xy / 160.0;
        float bs = texture2D(uBrushTex, vW.xy*3.2 + vW.zy*1.7).r - 0.5;
        pc *= 1.0 + bs * uBrush;
        float pg = texture2D(uPaper, sc).r - 0.5;
        pc *= 1.0 + pg * uGrain;
        // painted shadow under the hood rim: warm dark band that fades down from rim plane, on the front half only
        float rim = smoothstep(uRimY - uRimSoft, uRimY, vW.y);
        pc = mix(pc, pc * vec3(0.62,0.50,0.52), rim * uRimAmt);
        diffuseColor.rgb = pc;`);
  };
  m.customProgramCacheKey = () => 'painted-head';
  return m;
}

/** inverted-hull ink: width fades with camera distance (only near the camera), smooth normals kept in attribute sn */
export function addSmooth(THREE, geo) {
  const pos = geo.attributes.position, nor = geo.attributes.normal; const key = (i) => `${Math.round(pos.getX(i) * 4000)},${Math.round(pos.getY(i) * 4000)},${Math.round(pos.getZ(i) * 4000)}`;
  const acc = new Map();
  for (let i = 0; i < pos.count; i++) { const k = key(i); const v = acc.get(k) || new THREE.Vector3(); v.x += nor.getX(i); v.y += nor.getY(i); v.z += nor.getZ(i); acc.set(k, v); }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { const v = acc.get(key(i)).clone().normalize(); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z; }
  geo.setAttribute('sn', new THREE.BufferAttribute(out, 3));
}
export function inkHull(THREE, width, color, nearD, farD) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec3 sn;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float cd = length((modelViewMatrix * vec4(position,1.0)).xyz);
      float fade = 1.0 - smoothstep(${nearD.toFixed(2)}, ${farD.toFixed(2)}, cd);
      transformed += normalize(sn) * ${width.toFixed(5)} * fade;`);
  };
  m.customProgramCacheKey = () => `inkhull-${width}-${nearD}-${farD}`;
  return m;
}
