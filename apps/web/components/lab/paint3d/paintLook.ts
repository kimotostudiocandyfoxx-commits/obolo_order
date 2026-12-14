/**
 * 3D を筆の絵に見せる試し (client 2026-12-14, /lab/paint3d): the painted look for any GLB — a figure or a prop.
 *
 * Template (design/style-ac/paint3d/notes.md):
 *  - colour: the model's own texture (Hunyuan bakes the painting's colours in; a bought model gets its atlas repainted
 *    first — tools/glbtex.py), pulled back toward the painting (contrast, less saturation, warm)
 *  - light: 3 painted value steps whose borders are broken by the brush field (no clean CG terminator), shadows coloured
 *    from the planet palette, never black
 *  - strokes: a brush-stroke field in OBJECT space (triplanar) — the strokes stay on the cloth when it turns (no swimming)
 *  - edge: an inked hull (back faces pushed out) whose width breathes with the same field; and (c) brush dabs that live
 *    on the mesh's vertices and only show where the surface turns away (the silhouette), drawn like the GL brush's dabs
 *  - motion: the same displacement in every pass (idle breath, the robe's hem swaying) so outline and dabs follow
 */
type Three = typeof import('three');
type T = typeof import('three');

export interface PaintPalette {
  /** the light side's tint, the turning side, the shadow (coloured, never black) */
  light: string;
  mid: string;
  shade: string;
  /** ink of the outline and the edge dabs */
  ink: string;
  /** a warm rim on edges turned to the light */
  rim: string;
}

export const PALETTE_WARM: PaintPalette = { light: '#fff1d8', mid: '#d9a58a', shade: '#5b3a5e', ink: '#3b2230', rim: '#ffcf8a' };

/** a brush-stroke field painted once on a canvas: thousands of short, slightly curved strokes in a few directions */
export function makeStrokeField(THREE: Three, size = 512, seed = 7): import('three').CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgb(128,128,128)';
  g.fillRect(0, 0, size, size);
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const n = Math.round((size * size) / 260);
  for (let i = 0; i < n; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    // two families of directions (cross-hatched like a painter's strokes) with a little scatter
    const a = (rnd() < 0.62 ? 0.35 : -1.05) + (rnd() - 0.5) * 0.5;
    const len = size * (0.04 + rnd() * 0.09);
    const w = size * (0.008 + rnd() * 0.016);
    const v = Math.round(60 + rnd() * 140);
    g.strokeStyle = `rgba(${v},${v},${v},${0.35 + rnd() * 0.5})`;
    g.lineWidth = w;
    g.lineCap = 'round';
    g.beginPath();
    for (const ox of [-size, 0, size])
      for (const oy of [-size, 0, size]) {
        const x0 = x + ox;
        const y0 = y + oy;
        g.moveTo(x0 - Math.cos(a) * len * 0.5, y0 - Math.sin(a) * len * 0.5);
        g.quadraticCurveTo(x0 + Math.sin(a) * len * 0.12, y0 - Math.cos(a) * len * 0.12, x0 + Math.cos(a) * len * 0.5, y0 + Math.sin(a) * len * 0.5);
      }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

/** a soft round dab with a bristle edge (the GL brush's dab, as a sprite for the edge dabs) */
export function makeDab(THREE: Three, size = 64): import('three').CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size - 0.5;
      const v = (y + 0.5) / size - 0.5;
      // an elongated dab (the shader turns it along the edge) with bristle streaks along its length
      const r = Math.hypot(u * 1.0, v * 2.6) * 2;
      const bristle = 0.75 + 0.25 * Math.sin(v * 90 + Math.sin(u * 13) * 2);
      const a = Math.max(0, 1 - r * r) * bristle;
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(Math.min(1, a * 1.4) * 255);
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** the displacement every pass shares: breath in the chest, the robe's lower part swaying (model space, y up 0..1) */
const MOTION = /* glsl */ `
  uniform float uTime; uniform float uSway; uniform vec2 uYRange;
  vec3 motion(vec3 p) {
    float h = clamp((p.y - uYRange.x) / (uYRange.y - uYRange.x), 0.0, 1.0);
    // breath: the chest band swells a little
    float chest = smoothstep(0.55, 0.68, h) * (1.0 - smoothstep(0.72, 0.84, h));
    p.xz *= 1.0 + chest * 0.012 * sin(uTime * 1.9);
    p.y += smoothstep(0.5, 1.0, h) * 0.004 * sin(uTime * 1.9);
    // the robe: the lower it is, the more it sways; a travelling wave around the hem
    float low = pow(1.0 - smoothstep(0.08, 0.62, h), 1.6);
    float ang = atan(p.z, p.x);
    float wave = sin(uTime * 1.25 + ang * 2.0 + h * 5.0) + 0.45 * sin(uTime * 2.1 - ang * 3.0);
    p.x += low * uSway * 0.022 * wave;
    p.z += low * uSway * 0.014 * cos(uTime * 1.1 + ang * 2.0);
    return p;
  }`;

/** triplanar sample of the stroke field in object space */
const TRIPLANAR = /* glsl */ `
  uniform sampler2D uField; uniform float uFieldScale;
  float field(vec3 p, vec3 n) {
    vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z + 1e-4);
    float a = texture2D(uField, p.zy * uFieldScale).r;
    float b = texture2D(uField, p.xz * uFieldScale + 0.37).r;
    float c = texture2D(uField, p.xy * uFieldScale + 0.71).r;
    return a * w.x + b * w.y + c * w.z;
  }`;

export interface PaintUniforms {
  uTime: { value: number };
  uSway: { value: number };
  uYRange: { value: import('three').Vector2 };
}

export interface PaintSet {
  body: import('three').ShaderMaterial;
  hull: import('three').ShaderMaterial;
  dabs: import('three').ShaderMaterial;
  shared: PaintUniforms;
  /** 'npr' = painted light + strokes; 'tex' = the model's texture as it comes (flat, for the comparison) */
  setMode(m: 'tex' | 'npr'): void;
}

export function paintMaterials(
  THREE: T,
  map: import('three').Texture | null,
  field: import('three').Texture,
  dab: import('three').Texture,
  pal: PaintPalette,
  yRange: [number, number],
  fieldScale: number,
): PaintSet {
  if (map) map.colorSpace = THREE.SRGBColorSpace;
  const shared: PaintUniforms = {
    uTime: { value: 0 },
    uSway: { value: 1 },
    uYRange: { value: new THREE.Vector2(yRange[0], yRange[1]) },
  };
  const lightDir = new THREE.Vector3(-0.45, 0.7, 0.55).normalize();
  const body = new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uMap: { value: map },
      uField: { value: field },
      uFieldScale: { value: fieldScale },
      uLight: { value: lightDir },
      uLightC: { value: new THREE.Color(pal.light) },
      uMidC: { value: new THREE.Color(pal.mid) },
      uShadeC: { value: new THREE.Color(pal.shade) },
      uRim: { value: new THREE.Color(pal.rim) },
      uMode: { value: 1 },
      uFront: { value: null as import('three').Texture | null },
      uFrontDepth: { value: null as import('three').Texture | null },
      uFrontOn: { value: 0 },
      uImgRect: { value: new THREE.Vector4(0, 0, 1, 1) },
      uBoxX: { value: new THREE.Vector2(-0.5, 0.5) },
      uZRange: { value: new THREE.Vector2(-1, 1) },
      uGain: { value: new THREE.Vector3(1, 1, 1) },
      uBias: { value: new THREE.Vector3(0, 0, 0) },
      uGradeK: { value: 0 },
    },
    vertexShader: /* glsl */ `
      ${MOTION}
      varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP; varying vec3 vOn;
      void main() {
        vec3 p = motion(position);
        vUv = uv; vP = p; vOn = normal;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      ${TRIPLANAR}
      uniform sampler2D uMap; uniform vec3 uLight; uniform vec3 uLightC; uniform vec3 uMidC; uniform vec3 uShadeC; uniform vec3 uRim;
      uniform float uMode;
      uniform sampler2D uFront; uniform sampler2D uFrontDepth; uniform float uFrontOn; uniform vec4 uImgRect;
      uniform vec2 uBoxX; uniform vec2 uZRange; uniform vec3 uGain; uniform vec3 uBias; uniform float uGradeK;
      varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP; varying vec3 vOn;
      void main() {
        vec3 paint = texture2D(uMap, vUv).rgb;
        // the 3D maker's colours graded toward the painting's (measured: mean/spread per channel, tools/grade.py)
        vec3 sp = pow(max(paint, 0.0), vec3(1.0 / 2.2));
        sp = clamp(mix(sp, sp * uGain + uBias, uGradeK), 0.0, 1.0);
        paint = pow(sp, vec3(2.2));
        // the painting itself, projected from the front onto the surfaces it really shows (the front depth decides),
        // so the face, the brooch and the trims are the painter's strokes, not the 3D maker's blur
        float fw = 0.0;
        if (uFrontOn > 0.5) {
          vec2 q = vec2((vP.x - uBoxX.x) / (uBoxX.y - uBoxX.x), vP.y);
          vec2 iuv = vec2(mix(uImgRect.x, uImgRect.z, q.x), mix(uImgRect.w, uImgRect.y, q.y));
          float zFront = texture2D(uFrontDepth, q).r;                         // the nearest surface's z, normalised
          float z = (vP.z - uZRange.x) / (uZRange.y - uZRange.x);
          float seen = smoothstep(0.035, 0.012, zFront - z);                    // this point is that surface
          float facing = smoothstep(0.05, 0.45, normalize(vOn).z);
          vec4 fp = texture2D(uFront, iuv);
          fw = seen * facing * fp.a;
          paint = mix(paint, fp.rgb, fw);
        }
        if (uMode < 0.5) { gl_FragColor = vec4(paint, 1.0);
          #include <colorspace_fragment>
          return; }
        vec3 n = normalize(vN);
        if (!gl_FrontFacing) n = -n;
        float f = field(vP, normalize(vOn));          // 0..1 around 0.5: the brush strokes on the surface
        // pull the generated texture back toward the painting: flatter values (the light will shape it), warm
        float lum = dot(paint, vec3(0.299, 0.587, 0.114));
        paint = mix(vec3(lum), paint, 0.9);
        paint = clamp((paint - 0.4) * 1.04 + 0.4, 0.0, 1.0);
        // painted light: 3 gentle steps, their borders broken by the strokes (a painter's edge, not a CG terminator);
        // shadows stay light and coloured — the painting is mostly in its local colour, light only shapes it
        float d = dot(n, normalize(uLight)) + (f - 0.5) * 0.7;
        float lit = smoothstep(0.12, 0.2, d);
        float turn = smoothstep(-0.38, -0.3, d);
        vec3 shadeC = paint * mix(vec3(0.8), uShadeC * 1.7 + 0.25, 0.3);
        vec3 midC = paint * mix(vec3(0.95), uMidC * 1.15, 0.2);
        vec3 litC = paint * mix(vec3(1.05), uLightC * 1.08, 0.35);
        vec3 c = mix(shadeC, midC, turn);
        c = mix(c, litC, lit);
        // the face keeps the painting's own flat light (a shaded face reads as a doll): a soft mask in model space
        float face = smoothstep(0.075, 0.04, abs(vP.x)) * smoothstep(0.79, 0.82, vP.y) * (1.0 - smoothstep(0.9, 0.93, vP.y)) * step(0.0, vP.z);
        c = mix(c, paint * 1.04, max(face * (1.0 - uFrontOn), face * 0.85));
        // the strokes carry value and a little hue of their own (bristle marks), most visible in the light
        c *= 1.0 + (f - 0.5) * (0.5 + 0.25 * lit) * (1.0 - face);
        c += (f - 0.5) * vec3(0.05, 0.01, -0.04);
        // a warm rim on the side turned to the light
        float fr = pow(1.0 - max(dot(n, normalize(vV)), 0.0), 3.0);
        c += uRim * smoothstep(0.5, 0.85, fr) * smoothstep(-0.2, 0.4, dot(n, normalize(uLight))) * 0.14;
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.DoubleSide,
  });
  const hull = new THREE.ShaderMaterial({
    uniforms: { ...shared, uField: { value: field }, uFieldScale: { value: fieldScale }, uInk: { value: new THREE.Color(pal.ink) }, uWidth: { value: 0.0028 } },
    vertexShader: /* glsl */ `
      ${MOTION}
      ${TRIPLANAR}
      uniform float uWidth;
      void main() {
        vec3 p = motion(position);
        // the line breathes with the brush field: thick-thin like an inked brush line
        float f = field(p, normal);
        float w = uWidth * (0.2 + 1.6 * smoothstep(0.35, 0.8, f));
        vec4 mv = modelViewMatrix * vec4(p + normal * w, 1.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uInk;
      void main() { gl_FragColor = vec4(uInk, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
  });
  const dabs = new THREE.ShaderMaterial({
    uniforms: { ...shared, uDab: { value: dab }, uInk: { value: new THREE.Color(pal.ink) }, uRim: { value: new THREE.Color(pal.rim) }, uSize: { value: 16 }, uLight: { value: lightDir } },
    vertexShader: /* glsl */ `
      ${MOTION}
      uniform float uSize; uniform vec3 uLight;
      attribute float aSeed;
      varying float vA; varying float vAng; varying float vWarm;
      void main() {
        vec3 p = motion(position);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        vec3 v = normalize(-mv.xyz);
        float edge = 1.0 - abs(dot(n, v));            // 1 where the surface turns away: the silhouette
        vA = smoothstep(0.72, 0.93, edge) * (0.55 + 0.45 * fract(aSeed * 7.13));
        vWarm = step(0.0, dot(n, normalize((viewMatrix * vec4(uLight, 0.0)).xyz))) * step(0.72, fract(aSeed * 3.7));
        // the dab lies along the edge: perpendicular to the normal's screen direction
        vec4 pn = projectionMatrix * vec4(n, 0.0);
        vAng = atan(pn.y, pn.x) + 1.5708 + (fract(aSeed * 11.0) - 0.5) * 0.5;
        gl_Position = projectionMatrix * mv;
        gl_PointSize = vA > 0.01 ? uSize * (0.6 + 0.8 * fract(aSeed * 5.3)) * (1.0 / -mv.z) : 0.0;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDab; uniform vec3 uInk; uniform vec3 uRim;
      varying float vA; varying float vAng; varying float vWarm;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float c = cos(vAng), s = sin(vAng);
        vec2 r = vec2(c * q.x + s * q.y, -s * q.x + c * q.y) + 0.5;
        float a = texture2D(uDab, r).a * vA;
        if (a < 0.02) discard;
        vec3 col = mix(uInk, uRim, vWarm * 0.85);
        gl_FragColor = vec4(col, a * 0.6);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
  return {
    body,
    hull,
    dabs,
    shared,
    setMode(m) {
      body.uniforms.uMode.value = m === 'npr' ? 1 : 0;
      hull.visible = m === 'npr';
      dabs.visible = m === 'npr';
    },
  };
}

/**
 * the front depth (for projecting the source painting): a CPU raster of the mesh seen straight from the front — per
 * cell the nearest surface's z, normalised to zRange. q = ((x - boxX.x) / width, y) with y in 0..1 (the model's height).
 */
export function frontDepth(THREE: Three, geo: import('three').BufferGeometry, boxX: [number, number], zRange: [number, number], n = 384): import('three').DataTexture {
  const z = new Float32Array(n * n).fill(-1);
  const pos = geo.attributes.position;
  const idx = geo.index;
  const tri = idx ? idx.count / 3 : pos.count / 3;
  const X = (i: number) => ((pos.getX(i) - boxX[0]) / (boxX[1] - boxX[0])) * n;
  const Y = (i: number) => pos.getY(i) * n;
  const Z = (i: number) => (pos.getZ(i) - zRange[0]) / (zRange[1] - zRange[0]);
  for (let t = 0; t < tri; t++) {
    const a = idx ? idx.getX(t * 3) : t * 3;
    const b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
    const ax = X(a), ay = Y(a), bx = X(b), by = Y(b), cx = X(c), cy = Y(c);
    const az = Z(a), bz = Z(b), cz = Z(c);
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(n - 1, Math.ceil(Math.max(ax, bx, cx)));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(n - 1, Math.ceil(Math.max(ay, by, cy)));
    const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(den) < 1e-9) continue;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const w1 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / den;
        const w2 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / den;
        const w3 = 1 - w1 - w2;
        if (w1 < -0.02 || w2 < -0.02 || w3 < -0.02) continue;
        const zz = w1 * az + w2 * bz + w3 * cz;
        const k = y * n + x;
        if (zz > z[k]) z[k] = zz;
      }
  }
  const data = new Uint8Array(n * n * 4);
  for (let k = 0; k < n * n; k++) {
    const v = Math.round(Math.max(0, Math.min(1, z[k])) * 255);
    data[k * 4] = data[k * 4 + 1] = data[k * 4 + 2] = v;
    data[k * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}
