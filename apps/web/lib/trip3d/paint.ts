import * as THREE from 'three';
import { BEND, BEND_GLSL, bendCompile } from './bend';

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
  shader.uniforms.uCut = PAINT.cut;
  shader.uniforms.uBark = PAINT.bark;
  shader.uniforms.uBarkTex = PAINT.barkTex;
  shader.uniforms.uHasBark = PAINT.hasBark;
  shader.uniforms.uLeafCut = PAINT.leafCut;
  shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 vPP;\nvoid main() {\n  vPP = position;');
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `varying vec3 vPP;\nuniform float uCut;\nuniform float uBark;\nuniform sampler2D uBarkTex;\nuniform float uHasBark;\nuniform float uLeafCut;\n${NOISE}\nvoid main() {`)
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      if (uCut > 0.0 && vPP.y > uCut) discard;
      {
        float l = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        float q = (floor(l * 6.0 + 0.5) + 0.0) / 6.0;
        diffuseColor.rgb *= mix(1.0, (q + 0.03) / (l + 0.03), 0.5);
        // the baked models' brightest, flattest greens (big polygon leaves) are pulled toward the painted olive-green of the leaf cards
        float gx = diffuseColor.g - max(diffuseColor.r, diffuseColor.b);
        if (uLeafCut > 0.5 && gx > 0.15) discard;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.86, 0.9, 0.72), smoothstep(0.25, 0.6, gx));
        // bark: the trunk and branches (not leafy) are graded toward the home painting's warm brown-grey with teal-cool shade
        float barkK = max(1.0 - smoothstep(0.0, 0.1, gx), 1.0 - smoothstep(0.26, 0.34, vPP.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.66, 0.54) + vec3(0.0, 0.02, 0.035), barkK * uBark);
        if (uHasBark > 0.5) {
          // the home's painted bark, mapped in 3D (triplanar on the model's own coordinates): ridged brown with ivy and golden light
          vec3 nn = abs(normalize(cross(dFdx(vPP), dFdy(vPP))));
          nn = pow(nn, vec3(4.0)); nn /= (nn.x + nn.y + nn.z + 1e-4);
          vec3 b = texture2D(uBarkTex, vPP.zy * 7.0).rgb * nn.x + texture2D(uBarkTex, vPP.xz * 7.0).rgb * nn.y + texture2D(uBarkTex, vPP.xy * 7.0).rgb * nn.z;
          diffuseColor.rgb = mix(diffuseColor.rgb, b * 0.95, barkK * uBark);
        }
        // leaf dabs over the leafy (green) parts: small brush-sized patches of lighter / darker leaf and thin dark seams, so a smooth baked crown reads as painted foliage
        float leafy = smoothstep(0.0, 0.12, gx);
        vec2 lp = vPP.xz * 70.0 + vPP.y * 47.0;
        float a1 = pNoise(lp);
        float a2 = pNoise(lp * 2.3 + 5.0);
        diffuseColor.rgb *= mix(1.0, 0.78 + 0.5 * a1 * (0.6 + 0.8 * a2), leafy);
        diffuseColor.rgb *= mix(1.0, 0.8, leafy * smoothstep(0.05, 0.0, abs(a1 - 0.5)));
        float gr = pHash(vPP.xz * 210.0 + vPP.y * 137.0);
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
export function makeSkyDome(): { mesh: THREE.Mesh; set: (low: THREE.Color, mid: THREE.Color, top: THREE.Color, star?: number) => void; dispose: () => void } {
  const uni = { uLow: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uTop: { value: new THREE.Color() }, uStar: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: uni,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uLow; uniform vec3 uMid; uniform vec3 uTop; uniform float uStar; varying vec3 vD;
      float sh(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main(){ vec3 d = normalize(vD); float h = d.y; vec3 c = h < 0.0 ? mix(uLow, uMid * 0.85, smoothstep(0.0, -0.55, h) * 0.75) : mix(uLow, uMid, smoothstep(0.0, 0.16, h)); c = mix(c, uTop, smoothstep(0.08, 0.55, h));
        // small painted star dabs in the deep part of the sky (flat points, no glow)
        vec3 g = floor(d * 170.0); float r = sh(g); vec3 fr = fract(d * 170.0) - 0.5;
        float st = step(0.9935, r) * (1.0 - smoothstep(0.18, 0.42, length(fr))) * smoothstep(0.12, 0.5, h) * uStar;
        c = mix(c, vec3(1.0, 0.95, 0.78), st);
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(230, 24, 16), mat);
  mesh.renderOrder = -12;
  mesh.frustumCulled = false;
  return {
    mesh,
    set: (low, mid, top, star = 0) => (uni.uLow.value.copy(low), uni.uMid.value.copy(mid), uni.uTop.value.copy(top), (uni.uStar.value = star)),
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

/** shared paint uniforms: `cut` = a tree model's height fraction above which its baked crown is not drawn (the stroke foliage replaces it); 0 = draw all */
export const PAINT = { barkTex: { value: null as THREE.Texture | null }, hasBark: { value: 0 }, /** 1 = drop the baked models' flat lime leaf polygons (the brush-stroke crown replaces them) */ leafCut: { value: 0 }, cut: { value: 0 }, /** 1 = grade bark toward the home painting's warm brown */ bark: { value: 0 }, time: { value: 0 }, /** the planet-fixed sun, as a direction in the local flat frame (kept turned with the planet by the canvas) */ sun: { value: new THREE.Vector3(0.5, 0.6, -0.6).normalize() }, /** the figure's screen position (uv) for the post-pass face mask */ anchor: { value: new THREE.Vector2(0.5, 0.3) }, /** ?paint=: stroke orientation follows the form (0..1) and impasto relief lighting (0/1) */ flow: { value: 1 }, imp: { value: 1 }, /** the adaptive detail step 0..2 (set by the canvas; the painterly pass thins out with it) */ detail: 0 };

/** a stroke atlas (2×2 cells): short thick brush strokes with bristle streaks and dry-brush ends, luminance in the colour, shape in the alpha; drawn once in code */
export function makeStrokeAtlas(): THREE.CanvasTexture {
  const S = 512, C = S / 2;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  let s = 17;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let cell = 0; cell < 4; cell++) {
    const ox = (cell % 2) * C, oy = Math.floor(cell / 2) * C;
    const len = C * (0.82 - (cell % 2) * 0.12), wid = C * (0.34 + (cell >> 1) * 0.1);
    const cx = ox + C / 2, cy = oy + C / 2;
    // bristles: many thin overlapping lines along the stroke, each with its own length / brightness, tapered at both ends
    for (let i = 0; i < 90; i++) {
      const t = (i / 90 - 0.5) * 2; // across the stroke
      const edge = 1 - Math.abs(t);
      const y = cy + t * wid * 0.5 + (r() - 0.5) * 4;
      const l0 = len * (0.5 + 0.5 * Math.sqrt(edge)) * (0.75 + r() * 0.25);
      const bend = (r() - 0.5) * 10;
      const light = 150 + r() * 105;
      g.strokeStyle = `rgba(${light},${light},${light},${0.55 + r() * 0.45})`;
      g.lineWidth = 2.2 + r() * 3.2;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx - l0 / 2, y + bend);
      g.quadraticCurveTo(cx, y - bend, cx + l0 / 2, y + bend * 0.4);
      g.stroke();
    }
    // a heavier loaded centre
    g.strokeStyle = 'rgba(235,235,235,0.9)';
    g.lineWidth = wid * 0.32;
    g.beginPath();
    g.moveTo(cx - len * 0.36, cy);
    g.lineTo(cx + len * 0.36, cy);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.anisotropy = 2;
  return t;
}

/**
 * One crown of brush strokes: `n` quads scattered through a unit ellipsoid (denser toward the top and the surface), as ONE geometry that
 * every tree instances (the instance matrix places and sizes the crown: x/z = crown radius, y = half crown height). Attributes per stroke:
 * aCenter (unit-ellipsoid position), aA = (rotation, width, height, atlas cell), aB = (palette, brightness, sway phase, 0).
 */
export function makeCrownStrokes(n: number, seed: number, size: number, cellMin = 0, cellN = 4): THREE.InstancedBufferGeometry | THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  let s = seed;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const corner = new Float32Array(n * 4 * 2), center = new Float32Array(n * 4 * 3), a = new Float32Array(n * 4 * 4), b = new Float32Array(n * 4 * 4), idx = new Uint16Array(n * 6);
  const cs = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  for (let i = 0; i < n; i++) {
    // direction on the sphere, biased up; radius biased to the surface (a shell with some volume so there is parallax inside)
    let x, y, z, l;
    do { x = r() * 2 - 1; y = r() * 2 - 1; z = r() * 2 - 1; l = x * x + y * y + z * z; } while (l > 1 || l < 0.01);
    l = Math.sqrt(l);
    const rad = 0.8 + 0.22 * r();
    x = (x / l) * rad; y = (y / l) * rad; z = (z / l) * rad;
    const rot = (r() - 0.5) * 1.5 + (r() < 0.5 ? 0.35 : -0.35);
    const sz = size * (0.75 + r() * 0.75);
    const cell = cellMin + Math.floor(r() * cellN);
    const pal = r(), br = 0.8 + r() * 0.4, ph = r() * 6.28;
    for (let k = 0; k < 4; k++) {
      const v = i * 4 + k;
      corner.set(cs[k], v * 2);
      center.set([x, y, z], v * 3);
      a.set([rot, sz * 1.5, sz, cell], v * 4);
      b.set([pal, br, ph, 0], v * 4);
    }
    idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 4 * 3), 3));
  geo.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2));
  geo.setAttribute('aCenter', new THREE.BufferAttribute(center, 3));
  geo.setAttribute('aA', new THREE.BufferAttribute(a, 4));
  geo.setAttribute('aB', new THREE.BufferAttribute(b, 4));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  return geo;
}

/** the stroke material: view-facing quads with per-stroke tilt/foreshortening, sway, palette + top light, atlas alpha test, fog, and the planet bend */
export function strokeMaterial(atlas: THREE.Texture, fogCol: THREE.Color, near: number, far: number, palette: string[]): THREE.ShaderMaterial {
  const pal = palette.map((c) => new THREE.Color(c));
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlas },
      uBendC: BEND.center,
      uBendR: BEND.radius,
      uTime: PAINT.time,
      uSun: PAINT.sun, uFlow: PAINT.flow, uImp: PAINT.imp,
      uPal: { value: pal },
      uFogC: { value: fogCol },
      uFogNF: { value: new THREE.Vector2(near, far) },
    },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec2 aCorner; attribute vec3 aCenter; attribute vec4 aA; attribute vec4 aB;
      uniform float uTime; uniform vec3 uSun; uniform vec3 uPal[4];
      varying vec2 vUv; varying vec3 vCol; varying float vDepth; varying float vCell; varying vec3 vN; varying vec3 vT1; varying vec3 vT2; varying float vNdl; varying vec2 vRot;
      uniform float uFlow;
      ${BEND_GLSL}
      void main() {
        vec4 wc = modelMatrix * instanceMatrix * vec4(aCenter, 1.0);
        float sc = length(instanceMatrix[0].xyz);
        float ssc = sqrt(sc * 52.0); // stroke size grows slower than the crown: a colossal crown has more strokes, not much bigger ones
        float sw = uTime * 0.9 + aB.z;
        wc.xyz += vec3(sin(sw + aCenter.z * 2.0), 0.0, cos(sw * 0.8 + aCenter.x * 2.0)) * 0.012 * sc * (0.5 + 0.5 * aCenter.y);
        // a fixed brush patch lying on the crown (tangent to the ellipsoid), not a view-facing card: it turns rigidly with the tree
        vec3 nO = normalize(aCenter + vec3(0.0001));
        mat3 RM = mat3(normalize(instanceMatrix[0].xyz), normalize(instanceMatrix[1].xyz), normalize(instanceMatrix[2].xyz));
        vec3 nW = normalize(mat3(modelMatrix) * (RM * nO));
        float ndl = dot(nW, uSun);
        vec3 tint = mix(vec3(0.8, 0.86, 1.1), vec3(1.14, 1.04, 0.84), smoothstep(-0.45, 0.55, ndl));
        float shade = 0.62 + 0.72 * smoothstep(-0.75, 0.8, ndl);
        vNdl = ndl;
        vN = nW;
        // mostly the crown's own surface normal (rigid), a little toward the eye so an edge-on stroke never thins to a sliver
        nW = normalize(mix(nW, normalize(cameraPosition - wc.xyz), 0.5));
        vec3 t1 = normalize(cross(vec3(0.0, 1.0, 0.0), nW) + vec3(0.0001, 0.0, 0.0));
        vec3 t2 = cross(nW, t1);
        float rotUse = mix(aA.x, 0.3 * sin(aB.z * 5.0) + 0.5 * aCenter.y, uFlow);
        float cr = cos(rotUse), sr = sin(rotUse);
        vRot = vec2(cr, sr);
        vT1 = t1; vT2 = t2;
        vec2 q0 = aCorner * vec2(aA.y, aA.z) * ssc * 1.0;
        vec2 q = vec2(q0.x * cr - q0.y * sr, q0.x * sr + q0.y * cr);
        wc.xyz += t1 * q.x + t2 * q.y;
        wc = bendWorld(wc);
        vec4 vc = viewMatrix * wc;
        gl_Position = projectionMatrix * vc;
        vDepth = -vc.z;
        vUv = aCorner + 0.5;
        vCell = aA.w;
        float p = aB.x * 4.0;
        vec3 base = p < 1.0 ? mix(uPal[0], uPal[1], p) : p < 2.0 ? mix(uPal[1], uPal[2], p - 1.0) : p < 3.0 ? mix(uPal[2], uPal[3], p - 2.0) : mix(uPal[3], uPal[0], p - 3.0);
        float light = 0.55 + 0.75 * clamp(aCenter.y * 0.7 + 0.45, 0.0, 1.0) + 0.05;
        vCol = base * aB.y * light * instanceColor * 1.8 * tint * shade;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas; uniform vec3 uFogC; uniform vec2 uFogNF;
      varying vec2 vUv; varying vec3 vCol; varying float vDepth; varying float vCell; varying vec3 vN; varying vec3 vT1; varying vec3 vT2; varying float vNdl; varying vec2 vRot;
      uniform float uImp; uniform vec3 uSun;
      void main() {
        vec2 cell = vec2(mod(vCell, 2.0), floor(vCell / 2.0));
        vec4 t = texture2D(uAtlas, (cell + vUv) * 0.5);
        if (t.a < 0.45 || vDepth < 2.2) discard;
        vec3 c = vCol * (0.55 + 0.9 * t.r);
        if (uImp > 0.5) {
          // impasto: the stroke's bristle ridges as a height field; the sun catches the ridges on the lit side and the shaded side darkens
          vec2 a0 = (cell + vUv) * 0.5;
          float e = 1.5 / 512.0;
          float hx = texture2D(uAtlas, a0 + vec2(e, 0.0)).r - texture2D(uAtlas, a0 - vec2(e, 0.0)).r;
          float hy = texture2D(uAtlas, a0 + vec2(0.0, e)).r - texture2D(uAtlas, a0 - vec2(0.0, e)).r;
          vec2 g = vec2(hx * vRot.x - hy * vRot.y, hx * vRot.y + hy * vRot.x);
          vec3 nb = normalize(vN - (g.x * vT1 + g.y * vT2) * 4.0);
          c *= 1.0 + 1.5 * (dot(nb, uSun) - vNdl);
        }
        float fg = smoothstep(uFogNF.x, uFogNF.y, vDepth);
        gl_FragColor = vec4(mix(c, uFogC, fg), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** the painterly screen pass: a cheap Kuwahara-style filter (4 sectors × 6 taps; flat patches of colour with kept edges, like oil paint) over the rendered frame */
export function makeKuwahara(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { tx: { value: null }, uDepth: { value: null }, px: { value: new THREE.Vector2(1, 1) }, uPaper: { value: 1 }, uWorld: { value: 0 }, uAnchor: { value: new THREE.Vector3(0.5, 0.3, 0.1) }, uNF: { value: new THREE.Vector2(0.1, 1000) } },
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D tx; uniform sampler2D uDepth; uniform vec2 px; uniform float uPaper; uniform float uWorld; uniform vec3 uAnchor; uniform vec2 uNF; varying vec2 vUv;
      float lin(vec2 uv){ float z = texture2D(uDepth, uv).x; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - (2.0 * z - 1.0) * (uNF.y - uNF.x)); }
      float LU(vec2 o){ return dot(texture2D(tx, vUv + o * px).rgb, vec3(.299, .587, .114)); }
      float H(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      vec3 S(vec2 o){ return texture2D(tx, vUv + o * px).rgb; }
      void main(){
        vec3 best = S(vec2(0.0)); float bv = 1e9;
        for (int k = 0; k < 4; k++) {
          float sx = (k == 0 || k == 3) ? 1.0 : -1.0;
          float sy = (k < 2) ? 1.0 : -1.0;
          vec3 a = S(vec2(0.0)), b = S(vec2(sx, 0.0)), c = S(vec2(0.0, sy)), d = S(vec2(sx, sy)), e = S(vec2(2.0 * sx, sy)), f = S(vec2(sx, 2.0 * sy));
          vec3 m = (a + b + c + d + e + f) / 6.0;
          float la = dot(a, vec3(.333)), lb = dot(b, vec3(.333)), lc = dot(c, vec3(.333)), ld = dot(d, vec3(.333)), le = dot(e, vec3(.333)), lf = dot(f, vec3(.333));
          float lm = dot(m, vec3(.333));
          float v = ((la-lm)*(la-lm) + (lb-lm)*(lb-lm) + (lc-lm)*(lc-lm) + (ld-lm)*(ld-lm) + (le-lm)*(le-lm) + (lf-lm)*(lf-lm)) / 6.0;
          if (v < bv) { bv = v; best = m; }
        }
        // canvas: a fixed woven weave + a few coarse bristle streaks (screen-fixed like a canvas under the paint, never flickering), a slightly warmer shade in the darks
        vec2 cp = vUv / px;
        float weave = 0.5 + 0.25 * sin(cp.x * 1.9) + 0.25 * sin(cp.y * 1.9);
        float streak = H(vec2(floor(cp.x / 3.0), floor(cp.y / 40.0))) - 0.5;
        float lum = dot(best, vec3(.333));
        best *= 1.0 + uPaper * (0.05 * (weave - 0.5) + 0.035 * streak);
        best += uPaper * vec3(0.018, 0.006, -0.012) * (1.0 - lum);
        if (uWorld > 0.5) {
          // WORLD LOOKS (lab, ?world=w1|w4): face mask (the figure and its face stay smooth), depth + colour edges, then the look's own grade
          float dm = length((vUv - uAnchor.xy) * vec2(px.y / px.x, 1.0));
          float mk = smoothstep(uAnchor.z, uAnchor.z * 2.6, dm);
          float d0 = lin(vUv);
          // a softly blurred depth (5 taps) so the outline of a faceted low-poly silhouette comes out rounded, not jagged
          float db = (lin(vUv + vec2(px.x * 1.6, 0.0)) + lin(vUv - vec2(px.x * 1.6, 0.0)) + lin(vUv + vec2(0.0, px.y * 1.6)) + lin(vUv - vec2(0.0, px.y * 1.6)) + d0) * 0.2;
          float e1 = abs(lin(vUv + vec2(px.x * 3.4, 0.0)) - db), e2 = abs(lin(vUv - vec2(px.x * 3.4, 0.0)) - db), e3 = abs(lin(vUv + vec2(0.0, px.y * 3.4)) - db), e4 = abs(lin(vUv - vec2(0.0, px.y * 3.4)) - db);
          float de = max(max(e1, e2), max(e3, e4)) / max(d0, 1.0);
          float depthEdge = smoothstep(0.02, 0.1, de);
          float gx = LU(vec2(1.5, 0.0)) - LU(vec2(-1.5, 0.0)), gy = LU(vec2(0.0, 1.5)) - LU(vec2(0.0, -1.5));
          float colEdge = smoothstep(0.16, 0.36, length(vec2(gx, gy)));
          float edge = max(depthEdge, colEdge * 0.55) * mk * (1.0 - 0.6 * smoothstep(120.0, 320.0, d0)); // outlines thin out with distance
          if (uWorld < 1.5) {
            // W1 storybook gouache: matte 3-tone, warm brown outline with a little width variation, cream paper grain
            float l = dot(best, vec3(.299, .587, .114));
            float tone = mix(mix(0.55, 0.84, smoothstep(0.12, 0.3, l)), 1.0, smoothstep(0.38, 0.62, l));
            best = mix(best, best * tone / max(l, 0.1), 0.42 * mk);
            float wv = 0.75 + 0.5 * H(floor(cp / 7.0));
            best = mix(best, vec3(0.3, 0.17, 0.09), clamp(edge * wv, 0.0, 1.0) * 0.85);
            best = mix(best, best * vec3(1.05, 1.0, 0.9), 0.35) + (H(cp * 0.5) - 0.5) * 0.03 * mk;
          } else {
            // W4 thick oil: relief from the luminance gradient (light from the upper left), warm daylight, a shodo-like ink edge (thickness varies, dry-brush breaks)
            float relief = (LU(vec2(-1.0, 0.0)) - LU(vec2(1.0, 0.0))) * 0.9 + (LU(vec2(0.0, -1.0)) - LU(vec2(0.0, 1.0))) * -0.9;
            best *= 1.0 + relief * 1.8 * mk;
            best *= vec3(1.06, 1.0, 0.92);
            float n = H(floor(cp / 5.0)) * 0.7 + H(floor(cp / 2.0)) * 0.3;
            float ink = smoothstep(0.3, 0.5, edge * (0.6 + n)) * step(0.2, n + edge * 0.5);
            best = mix(best, vec3(0.16, 0.1, 0.09), ink * 0.9); // deep sepia ink
          }
        }
        gl_FragColor = vec4(best, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** a stone-tile plaza floor drawn in code (the fallback while / if the painted tile is missing): warm flagstones, mossy joints, vertical warm streaks of reflected light */
export function makeStoneTile(): THREE.CanvasTexture {
  const S = 512, N = 4, T = S / N;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  let s = 9;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#8c7461';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const l = 118 + r() * 40;
      g.fillStyle = `rgb(${l + 22},${l},${l - 20})`;
      g.fillRect(i * T + 4, j * T + 4, T - 8, T - 8);
      for (let k = 0; k < 30; k++) {
        g.fillStyle = `rgba(${200 + r() * 40},${150 + r() * 40},${90 + r() * 40},${0.05 + r() * 0.1})`;
        g.fillRect(i * T + r() * T, j * T + r() * T, 6 + r() * 26, 3 + r() * 10);
      }
    }
  for (let i = 0; i < 160; i++) {
    g.fillStyle = `rgba(${70 + r() * 30},${95 + r() * 40},${40},${0.35 + r() * 0.4})`;
    const onV = r() < 0.5;
    g.fillRect(onV ? Math.round(r() * N) * T - 3 + r() * 3 : r() * S, onV ? r() * S : Math.round(r() * N) * T - 3 + r() * 3, onV ? 5 : 8 + r() * 16, onV ? 8 + r() * 16 : 5);
  }
  for (let i = 0; i < 6; i++) {
    const x = r() * S;
    const gr = g.createLinearGradient(x, 0, x + 26, 0);
    gr.addColorStop(0, 'rgba(255,214,150,0)');
    gr.addColorStop(0.5, 'rgba(255,214,150,0.2)');
    gr.addColorStop(1, 'rgba(255,214,150,0)');
    g.fillStyle = gr;
    g.fillRect(x, 0, 26, S);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** a soft radial alpha (1 in the middle, 0 at the rim) for a plaza that fades into the moss */
export function makeRadialAlpha(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, '#fff');
  gr.addColorStop(0.78, '#fff');
  gr.addColorStop(1, '#000');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** the player's frame on the planet (P up, T forward, B right), for the terrain ground shader: set every frame by the canvas */
export const TERR = { P: { value: new THREE.Vector3(0, 0, 1) }, T: { value: new THREE.Vector3(0, 1, 0) }, B: { value: new THREE.Vector3(1, 0, 0) } };

/**
 * The terrain ground (see world/terrain.ts): the same single ground mesh, but its vertex shader raises / carves it from the analytic
 * terrain field (mountains, canyon, river and lake beds) and its fragment shader paints the landforms: flowing painted water with
 * ripple and foam strokes (river ring, lake), violet rock with snow on the mountains, banded terracotta in the canyon and on the
 * mesas, relief shading from the height. No textures beyond the moss tile, no glow.
 */
export function terrainGroundCompile(terrainGlsl: string) {
  const COMMON = /* glsl */ `
    uniform vec3 uTP; uniform vec3 uTT; uniform vec3 uTB; uniform float uTTime;
    ${terrainGlsl}
    vec3 localDir(vec2 lp) {
      float d = length(lp);
      if (d < 1e-5) return uTP;
      float a = d / T_R;
      return normalize(uTP * cos(a) + (uTT * (-lp.y / d) + uTB * (lp.x / d)) * sin(a));
    }`;
  return (shader: THREE.WebGLProgramParametersWithUniforms) => {
    bendCompile(shader);
    shader.uniforms.uTP = TERR.P;
    shader.uniforms.uTT = TERR.T;
    shader.uniforms.uTB = TERR.B;
    shader.uniforms.uTTime = PAINT.time;
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `${COMMON}\nvarying vec2 vLP;\nvarying float vHt;\nvoid main() {`)
      .replace(
        /vec4 bwp = vec4\( transformed, 1\.0 \);[\s\S]*?gl_Position = projectionMatrix \* mvPosition;/,
        `vec4 bwp = modelMatrix * vec4( transformed, 1.0 );
        vLP = bwp.xz;
        float hh;
        terrainMasks(localDir(bwp.xz), hh);
        vHt = hh;
        bwp.y += hh;
        bwp = bendWorld( bwp );
        vec4 mvPosition = viewMatrix * bwp;
        gl_Position = projectionMatrix * mvPosition;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${NOISE}\n${COMMON}\nvarying vec2 vLP;\nvarying float vHt;\nvoid main() {`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
      {
        vec2 gp = vMapUv * 0.05;
        float n = pNoise(gp) * 0.55 + pNoise(gp * 2.7 + 9.0) * 0.3 + pNoise(gp * 7.1) * 0.15;
        diffuseColor.rgb *= mix(vec3(0.78, 0.92, 0.78), vec3(1.16, 1.1, 0.86), n);
        float hh;
        vec3 dd = localDir(vLP);
        vec4 tm = terrainMasks(dd, hh);
        float ang = tAng(dd), az = tAz(dd);
        // relief: brighter / darker with the slope seen on screen
        float rel = clamp((dFdx(hh) - 0.5 * dFdy(hh)) * 0.2, -0.25, 0.25);
        // mountains: violet-grey rock with warm lit faces, snow on the high ground (painted noise edge)
        float rockN = pNoise(vec2(az * 60.0, ang * 60.0)) * 0.6 + pNoise(vec2(az * 170.0, ang * 150.0)) * 0.4;
        vec3 rock = mix(vec3(0.24, 0.23, 0.40), vec3(0.62, 0.44, 0.40), smoothstep(0.4, 0.7, rockN + rel * 0.8));
        rock = mix(rock, vec3(0.22, 0.36, 0.40), (1.0 - smoothstep(0.0, 30.0, hh)) * 0.5);
        float rockK = smoothstep(0.2, 0.6, tm.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, rock, rockK);
        float snow = smoothstep(56.0, 70.0, hh + (rockN - 0.5) * 22.0) * rockK;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.93, 0.96), snow);
        // canyon walls and mesa tops: banded terracotta, dark teal floor in the cut
        float band = 0.5 + 0.5 * sin(hh * 1.1 + rockN * 3.0);
        vec3 sand = mix(vec3(0.72, 0.42, 0.30), vec3(0.86, 0.62, 0.42), band);
        float mesaK = max(smoothstep(0.03, 0.3, tm.w), smoothstep(3.0, 8.0, hh) * (1.0 - rockK));
        diffuseColor.rgb = mix(diffuseColor.rgb, sand, mesaK);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.34, 0.36), smoothstep(-14.0, -26.0, hh) * 0.7);
        diffuseColor.rgb *= 1.0 + rel;
        // water: clean blue-teal, flowing painted ripple strokes, foam strokes along the banks
        float w = max(tm.x, tm.y);
        if (w > 0.002) {
          vec2 p = vec2(az * T_R, ang * T_R);
          vec2 fq = tm.x > tm.y ? vec2(p.x * 0.30 - uTTime * 1.4, p.y * 1.6) : vec2(p.x * 0.5 + p.y * 0.2, (p.y - p.x * 0.2) * 0.5 - uTTime * 0.5);
          float n1 = pNoise(fq);
          float n2 = pNoise(fq * 2.4 + vec2(uTTime * 0.35, 4.0));
          vec3 deep = vec3(0.13, 0.43, 0.56);
          vec3 shallow = vec3(0.30, 0.72, 0.76);
          vec3 wc = mix(deep, shallow, 0.25 + 0.55 * n1 + 0.2 * n2);
          wc = mix(wc, vec3(0.86, 0.97, 0.95), smoothstep(0.66, 0.8, n1 * 0.55 + n2 * 0.45) * 0.6);
          float edge = smoothstep(0.0, 0.55, w) * (1.0 - smoothstep(0.55, 0.95, w));
          float foamN = pNoise(fq * vec2(1.6, 3.2) + 7.0);
          wc = mix(wc, vec3(0.95, 0.98, 0.96), edge * smoothstep(0.45, 0.62, foamN) * 0.8);
          diffuseColor.rgb = mix(diffuseColor.rgb, wc, smoothstep(0.0, 0.25, w));
        }
      }`,
      );
  };
}

/**
 * The category trees' stroke crowns (simple Jupiter): the same view-facing brush strokes as `strokeMaterial`, but each tree carries its
 * own three-stop palette (instance attributes aC0 / instanceColor / aC2 = dark / mid / light) and its own growth `aGrow` (0..1):
 * strokes pop in one by one as it grows and fly away one by one as it dissolves (a random delay per stroke from aB.z).
 */
export function catStrokeMaterial(atlas: THREE.Texture, fogCol: THREE.Color, near: number, far: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uAtlas: { value: atlas }, uBendC: BEND.center, uBendR: BEND.radius, uTime: PAINT.time, uSun: PAINT.sun, uFlow: PAINT.flow, uImp: PAINT.imp, uWc: { value: 0 }, uFogC: { value: fogCol }, uFogNF: { value: new THREE.Vector2(near, far) } },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec2 aCorner; attribute vec3 aCenter; attribute vec4 aA; attribute vec4 aB; attribute vec3 aC0; attribute vec3 aC2; attribute float aGrow;
      uniform float uTime; uniform vec3 uSun;
      varying vec2 vUv; varying vec3 vCol; varying float vDepth; varying float vCell; varying vec3 vN; varying vec3 vT1; varying vec3 vT2; varying float vNdl; varying vec2 vRot;
      uniform float uFlow;
      ${BEND_GLSL}
      void main() {
        float delay = aB.z * 0.0875;
        float zoneF = step(5.0, aGrow);
        float gk = aGrow - 10.0 * zoneF;
        float g = smoothstep(delay, delay + 0.42, gk);
        vec4 wc = modelMatrix * instanceMatrix * vec4(aCenter, 1.0);
        float sc = length(instanceMatrix[0].xyz);
        float ssc = sqrt(sc * 52.0) * mix(1.0, 0.55, zoneF);
        float sw = uTime * 0.9 + aB.z;
        wc.xyz += vec3(sin(sw + aCenter.z * 2.0), 0.0, cos(sw * 0.8 + aCenter.x * 2.0)) * 0.012 * sc * (0.5 + 0.5 * aCenter.y);
        // a fixed brush patch lying on the crown (tangent to the ellipsoid), not a view-facing card: it turns rigidly with the tree
        vec3 nO = normalize(aCenter + vec3(0.0001));
        mat3 RM = mat3(normalize(instanceMatrix[0].xyz), normalize(instanceMatrix[1].xyz), normalize(instanceMatrix[2].xyz));
        vec3 nW = normalize(mat3(modelMatrix) * (RM * nO));
        float ndl = dot(nW, uSun);
        vec3 tint = mix(vec3(0.8, 0.86, 1.1), vec3(1.14, 1.04, 0.84), smoothstep(-0.45, 0.55, ndl));
        float shade = 0.62 + 0.72 * smoothstep(-0.75, 0.8, ndl);
        vNdl = ndl;
        vN = nW;
        // mostly the crown's own surface normal (rigid), a little toward the eye so an edge-on stroke never thins to a sliver
        nW = normalize(mix(nW, normalize(cameraPosition - wc.xyz), 0.5));
        vec3 t1 = normalize(cross(vec3(0.0, 1.0, 0.0), nW) + vec3(0.0001, 0.0, 0.0));
        vec3 t2 = cross(nW, t1);
        float rotUse = mix(aA.x, 0.3 * sin(aB.z * 5.0) + 0.5 * aCenter.y, uFlow);
        float cr = cos(rotUse), sr = sin(rotUse);
        vRot = vec2(cr, sr);
        vT1 = t1; vT2 = t2;
        vec2 q0 = aCorner * vec2(aA.y, aA.z) * ssc * g;
        vec2 q = vec2(q0.x * cr - q0.y * sr, q0.x * sr + q0.y * cr);
        wc.xyz += t1 * q.x + t2 * q.y;
        wc = bendWorld(wc);
        vec4 vc = viewMatrix * wc;
        gl_Position = projectionMatrix * vc;
        vDepth = -vc.z;
        vUv = aCorner + 0.5;
        vCell = aA.w;
        float p = mix(aB.x, fract((atan(aCenter.z, aCenter.x) / 6.2832 + 0.5) + (aB.x - 0.5) * 0.22), zoneF);
        vec3 base = p < 0.5 ? mix(aC0, instanceColor, p * 2.0) : mix(instanceColor, aC2, p * 2.0 - 1.0);
        float light = 0.62 + 0.62 * clamp(aCenter.y * 0.7 + 0.45, 0.0, 1.0) + 0.05;
        vCol = base * aB.y * light * tint * shade;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas; uniform vec3 uFogC; uniform vec2 uFogNF;
      varying vec2 vUv; varying vec3 vCol; varying float vDepth; varying float vCell; varying vec3 vN; varying vec3 vT1; varying vec3 vT2; varying float vNdl; varying vec2 vRot;
      uniform float uImp; uniform vec3 uSun; uniform float uWc;
      void main() {
        vec2 cell = vec2(mod(vCell, 2.0), floor(vCell / 2.0));
        vec4 t = texture2D(uAtlas, (cell + vUv) * 0.5);
        if (t.a < 0.45 || vDepth < 2.2) discard;
        vec3 c = vCol * (0.55 + 0.9 * t.r);
        if (uImp > 0.5) {
          // impasto: the stroke's bristle ridges as a height field; the sun catches the ridges on the lit side and the shaded side darkens
          vec2 a0 = (cell + vUv) * 0.5;
          float e = 1.5 / 512.0;
          float hx = texture2D(uAtlas, a0 + vec2(e, 0.0)).r - texture2D(uAtlas, a0 - vec2(e, 0.0)).r;
          float hy = texture2D(uAtlas, a0 + vec2(0.0, e)).r - texture2D(uAtlas, a0 - vec2(0.0, e)).r;
          vec2 g = vec2(hx * vRot.x - hy * vRot.y, hx * vRot.y + hy * vRot.x);
          vec3 nb = normalize(vN - (g.x * vT1 + g.y * vT2) * 4.0);
          c *= 1.0 + 1.5 * (dot(nb, uSun) - vNdl);
        }
        if (uWc > 0.5) c = mix(c, vec3(1.0, 0.97, 0.9), 0.2); // watercolour: pale, paper showing through
        float fg = smoothstep(uFogNF.x, uFogNF.y, vDepth);
        gl_FragColor = vec4(mix(c, uFogC, fg), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** the lathe profiles of the three trunk families (radius, height) in unit height; radially symmetric, so the look never changes as you move round */
export function trunkGeometry(family: number): THREE.LatheGeometry {
  const P: [number, number][][] = [
    [[0.15, 0], [0.1, 0.07], [0.076, 0.3], [0.065, 0.66], [0.057, 1]],
    [[0.135, 0], [0.088, 0.05], [0.115, 0.22], [0.095, 0.48], [0.062, 0.74], [0.057, 1]],
    [[0.17, 0], [0.095, 0.09], [0.068, 0.3], [0.092, 0.52], [0.065, 0.78], [0.057, 1]],
  ];
  const pts = (P[family] ?? P[0]).map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(pts, 16);
}

/**
 * The branch frame of a category tree, in unit tree space (x/z in crown radii, y in tree heights — the instance scales it by (r, H, r)):
 * buttress roots at the foot, six main limbs that fork and REACH INTO the crown volume (their tips end inside the leaf mass, so a crown is
 * never floating), and hanging vines under the crown. One merged geometry with vertex colours (bark brown, vine green).
 */
export function limbGeometry(opt: { thick?: number; vines?: boolean } = {}): THREE.BufferGeometry {
  const TH = opt.thick ?? 1;
  const VINES = opt.vines ?? false; // no hanging vine lines (client R108)
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const bark = new THREE.Color('#8a6a4a'), dark = new THREE.Color('#5a4630'), vine = new THREE.Color('#5c8a3c');
  const tube = (pts: [number, number, number][], r0: number, r1: number, c0: THREE.Color, c1: THREE.Color) => {
    const S = 6;
    const base = pos.length / 3;
    for (let i = 0; i < pts.length; i++) {
      const t = i / (pts.length - 1);
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      // any normal to the tangent
      let nx = ty, ny = -tx, nz = 0;
      if (Math.hypot(nx, ny) < 0.2) (nx = 0), (ny = tz), (nz = -ty);
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
      const r = (r0 + (r1 - r0) * t) * TH;
      const c = c0.clone().lerp(c1, t);
      for (let k = 0; k < S; k++) {
        const an = (k / S) * Math.PI * 2;
        const cs = Math.cos(an), sn = Math.sin(an);
        pos.push(pts[i][0] + (nx * cs + bx * sn) * r, pts[i][1] + (ny * cs + by * sn) * r * 0.5, pts[i][2] + (nz * cs + bz * sn) * r);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < pts.length - 1; i++)
      for (let k = 0; k < S; k++) {
        const a = base + i * S + k, b = base + i * S + ((k + 1) % S), c = a + S, d = b + S;
        idx.push(a, b, c, b, d, c);
      }
  };
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  // buttress roots: out along the ground and up into the trunk
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    const rr = 0.2 + rnd() * 0.08;
    tube([[Math.cos(a) * rr, 0.004, Math.sin(a) * rr], [Math.cos(a) * rr * 0.6, 0.03, Math.sin(a) * rr * 0.6], [Math.cos(a) * 0.045, 0.14, Math.sin(a) * 0.045]], 0.018, 0.034, dark, bark);
  }
  // six main limbs from the trunk's upper half out into the crown, each forking once; tips end well inside the leaf mass
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const y0 = 0.34 + (i % 3) * 0.08;
    const ca = Math.cos(a), sa = Math.sin(a);
    const e = 0.52 + 0.06 * ((i * 3) % 2);
    const mid: [number, number, number] = [ca * e * 0.5, y0 + 0.14, sa * e * 0.5];
    const tip: [number, number, number] = [ca * e, 0.74 + 0.06 * (i % 2), sa * e];
    tube([[ca * 0.02, y0, sa * 0.02], mid, tip], 0.03, 0.012, bark, dark);
    for (const sgn of [-1, 1]) {
      const fa = a + sgn * 0.55;
      const f: [number, number, number] = [Math.cos(fa) * (e + 0.16), 0.82 + 0.05 * sgn, Math.sin(fa) * (e + 0.16)];
      tube([mid, [(mid[0] + f[0]) * 0.5, (mid[1] + f[1]) * 0.5 + 0.02, (mid[2] + f[2]) * 0.5], f], 0.016, 0.006, bark, dark);
    }
  }
  // a short leader up the middle of the crown
  tube([[0, 0.5, 0], [0.02, 0.7, 0.01], [0, 0.86, -0.02]], 0.03, 0.01, bark, dark);
  // hanging vines under the crown's rim
  for (let i = 0; i < (VINES ? 9 : 0); i++) {
    const a = rnd() * Math.PI * 2;
    const rr = 0.45 + rnd() * 0.35;
    const y = 0.58 + rnd() * 0.06;
    const len = 0.12 + rnd() * 0.16;
    tube([[Math.cos(a) * rr, y, Math.sin(a) * rr], [Math.cos(a) * rr * 1.02, y - len * 0.5, Math.sin(a) * rr * 1.02], [Math.cos(a) * rr * 1.03, y - len, Math.sin(a) * rr * 1.03]], 0.006, 0.003, vine, vine);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
