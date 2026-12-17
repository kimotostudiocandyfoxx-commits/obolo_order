import * as THREE from 'three';
import { BEND, BEND_GLSL } from './bend';
import { PAINT } from './paint';

/**
 * The brush-made ambient layer of the simple Jupiter (R107, painterly direction): petals / pollen as small brush dabs, birds as two ink
 * strokes, ground mist as long horizontal strokes, and the signature sky of slowly swirling Starry-Night strokes. Everything is a
 * stroke texture drawn once in code; nothing here glows.
 */
const rng = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const tex = (c: HTMLCanvasElement) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

/** a leaf-shaped dab with bristle streaks (white; tinted per instance) */
export function makePetalTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = rng(5);
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.beginPath();
  g.ellipse(32, 32, 24, 11, 0.5, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 14; i++) {
    g.strokeStyle = `rgba(150,150,150,${0.25 + r() * 0.3})`;
    g.lineWidth = 1 + r() * 1.5;
    g.beginPath();
    g.moveTo(10 + r() * 6, 40 - r() * 14);
    g.lineTo(52 - r() * 6, 24 + r() * 14);
    g.stroke();
  }
  return tex(c);
}

/** a small bird: two tapered ink strokes (a shallow V) */
export function makeBirdTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  for (const sgn of [-1, 1]) {
    g.beginPath();
    g.moveTo(64, 36);
    g.quadraticCurveTo(64 + sgn * 30, 8, 64 + sgn * 58, 26);
    g.quadraticCurveTo(64 + sgn * 32, 22, 64, 44);
    g.closePath();
    g.fill();
  }
  return tex(c);
}

/** long horizontal brush streaks, soft at the ends (ground mist) */
export function makeMistTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d')!;
  const r = rng(9);
  for (let i = 0; i < 26; i++) {
    const y = 6 + r() * 52;
    const x0 = 10 + r() * 60;
    const x1 = 256 - 10 - r() * 60;
    const gr = g.createLinearGradient(x0, 0, x1, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.3, `rgba(255,255,255,${0.25 + r() * 0.25})`);
    gr.addColorStop(0.7, `rgba(255,255,255,${0.25 + r() * 0.25})`);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.strokeStyle = gr;
    g.lineWidth = 2 + r() * 5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x0, y);
    g.quadraticCurveTo((x0 + x1) / 2, y + (r() - 0.5) * 6, x1, y + (r() - 0.5) * 4);
    g.stroke();
  }
  return tex(c);
}

/** a soft round blob shadow */
export function makeBlobTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.55, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return tex(c);
}

/**
 * The signature sky: swirling brush strokes (two slow spirals and flowing bands) over the upper dome, plus stars as dabs, world-fixed
 * (the mesh turns with the planet). Violet-blue with a little gold; alpha fades toward the horizon so the painted panels and the haze show.
 */
export function makeSwirlSky(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime; varying vec3 vD;
      float H(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float N(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(H(i), H(i+vec2(1,0)), f.x), mix(H(i+vec2(0,1)), H(i+vec2(1,1)), f.x), f.y); }
      void main() {
        float e = vD.y;
        if (e < 0.02) discard;
        vec2 p = vec2(atan(vD.x, vD.z) * 1.6, e * 3.2);
        float t = uTime;
        // flowing bands
        vec2 q = p * vec2(1.4, 2.2);
        q += 0.7 * vec2(sin(q.y * 1.7 + t * 0.06), cos(q.x * 1.3 - t * 0.05));
        float band = sin(q.y * 5.0 + 1.4 * sin(q.x * 1.8 + t * 0.08));
        // two slow spirals; the brush follows the flow around the nearer one
        float sp = 0.0;
        float ang = 0.35;
        float best = 9.0;
        for (int k = 0; k < 2; k++) {
          vec2 c = k == 0 ? vec2(0.9, 1.5) : vec2(-1.6, 1.9);
          vec2 d = p - c;
          float r = length(d);
          float a = atan(d.y, d.x) + 2.4 / (r + 0.35) - t * (k == 0 ? 0.05 : -0.04);
          sp += sin(a * 3.0 + r * 11.0) * smoothstep(1.9, 0.2, r);
          if (r < best) { best = r; ang = atan(d.y, d.x) + 1.35 + 0.8 / (r + 0.4); }
        }
        float flowK = smoothstep(2.2, 0.5, best);
        float aa = mix(0.35 + 0.3 * band, ang, flowK);
        mat2 R = mat2(cos(aa), sin(aa), -sin(aa), cos(aa));
        vec2 sq = R * p * vec2(9.0, 34.0);
        float v = band * 0.45 + sp * 0.6;
        float stroke = H(floor(sq) * 0.37 + 3.1) - 0.5;
        float edge = smoothstep(0.0, 0.25, fract(sq.y)) * smoothstep(1.0, 0.75, fract(sq.y));
        v += stroke * 1.1 * edge;
        vec3 deep = vec3(0.09, 0.13, 0.36), mid = vec3(0.26, 0.38, 0.72), pale = vec3(0.9, 0.78, 0.45);
        vec3 col = mix(deep, mid, smoothstep(-0.7, 0.4, v));
        col = mix(col, pale, smoothstep(0.75, 1.3, v) * 0.7);
        // stars as dabs: 3D cells on the direction (uniform on the sphere: no stretching toward the zenith)
        vec3 q3 = vD * 46.0;
        vec3 id = floor(q3);
        float sh = fract(sin(dot(id, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        vec3 off = vec3(fract(sh * 7.13), fract(sh * 13.7), fract(sh * 3.91)) * 0.6 + 0.2;
        float star = step(0.93, sh) * smoothstep(0.2 + 0.12 * fract(sh * 31.0), 0.04, length(q3 - id - off));
        col = mix(col, vec3(1.0, 0.95, 0.75), star * (0.75 + 0.25 * sin(t * 1.3 + sh * 60.0)));
        float a = smoothstep(0.02, 0.35, e) * 0.62;
        a = max(a, star * smoothstep(0.02, 0.2, e));
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }`,
  });
}

/**
 * A painted tree illustration on a world-fixed plane (instanced): hue-rotated per instance (aHue, rad), revealed from the ground up while it
 * grows (aGrow 0..1, a ragged brush edge), soft alpha edge, depth fog. No lighting, no glow.
 */
export function cardMaterial(src: string, fogCol: THREE.Color, near: number, far: number): THREE.ShaderMaterial {
  const tex = new THREE.TextureLoader().load(src, undefined, undefined, () => undefined);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return new THREE.ShaderMaterial({
    uniforms: { uMap: { value: tex }, uTime: PAINT.time, uBendC: BEND.center, uBendR: BEND.radius, uFogC: { value: fogCol }, uFogNF: { value: new THREE.Vector2(near, far) } },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aHue; attribute float aGrow; attribute float aHide; uniform float uTime;
      varying vec2 vUv; varying float vHue; varying float vGrow; varying float vDepth; varying float vFace; varying float vHide;
      ${BEND_GLSL}
      void main() {
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        // a slow wind: the canopy sways, the trunk stays (offset grows with height on the card)
        float sway = 0.012 * length(instanceMatrix[1].xyz) * uv.y * uv.y;
        wp.xz += vec2(sin(uTime * 0.8 + aHue * 3.0 + wp.x * 0.04), cos(uTime * 0.65 + wp.z * 0.04)) * sway;
        // how squarely the plane faces the eye (an edge-on plane would smear into streaks: it dissolves instead; its crossed twin carries the tree)
        vec3 nW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * vec3(0.0, 0.0, 1.0));
        vFace = abs(dot(nW, normalize(cameraPosition - wp.xyz)));
        wp = bendWorld(wp);
        vec4 vc = viewMatrix * wp;
        gl_Position = projectionMatrix * vc;
        vDepth = -vc.z; vUv = uv; vHue = aHue; vGrow = aGrow; vHide = aHide;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform vec3 uFogC; uniform vec2 uFogNF;
      varying vec2 vUv; varying float vHue; varying float vGrow; varying float vDepth; varying float vFace; varying float vHide;
      void main() {
        vec4 t = texture2D(uMap, vUv);
        if (vHide > 0.001 && fract(sin(dot(gl_FragCoord.xy, vec2(63.7, 17.31))) * 43758.5453) < vHide) discard;
        if (vFace < 0.4 && fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) > smoothstep(0.08, 0.4, vFace)) discard;
        float n = fract(sin(dot(floor(vUv * 56.0), vec2(12.9898, 78.233))) * 43758.5453);
        if (vGrow < 0.999 && vUv.y > vGrow * 1.12 - 0.04 + (n - 0.5) * 0.14) discard;
        if (t.a < 0.42) discard;
        float cs = cos(vHue), sn = sin(vHue);
        mat3 Y2R = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);
        mat3 R2Y = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
        vec3 yiq = R2Y * t.rgb;
        yiq.yz = vec2(yiq.y * cs - yiq.z * sn, yiq.y * sn + yiq.z * cs);
        vec3 c = clamp(Y2R * yiq, 0.0, 1.0);
        float fg = smoothstep(uFogNF.x, uFogNF.y, vDepth);
        gl_FragColor = vec4(mix(c, uFogC, fg), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/**
 * A watercolour stroke atlas (2x2 cells, luminance in rgb, shape in alpha), drawn in code with ragged wet edges, a darker pooled rim and
 * paper-white holes: cell 0 = petal / leaf blob, 1 = five-petal flower, 2 = round dab with splatter, 3 = wet wash blob with larger holes.
 */
export function makeWatercolorAtlas(): THREE.CanvasTexture {
  const S = 512, C = S / 2;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const r = rng(23);
  const blob = (cx: number, cy: number, rx: number, ry: number, rot: number, rough: number, pts = 26) => {
    g.beginPath();
    const P: [number, number][] = [];
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const k = 1 + (r() - 0.5) * rough;
      let x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k;
      // a pointed tip on one side (petal)
      const x2 = x * Math.cos(rot) - y * Math.sin(rot), y2 = x * Math.sin(rot) + y * Math.cos(rot);
      P.push([cx + x2, cy + y2]);
    }
    g.moveTo((P[0][0] + P[P.length - 1][0]) / 2, (P[0][1] + P[P.length - 1][1]) / 2);
    for (let i = 0; i < P.length; i++) {
      const n = P[(i + 1) % P.length];
      g.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + n[0]) / 2, (P[i][1] + n[1]) / 2);
    }
    g.closePath();
  };
  const wet = (fill: number, rim: number) => {
    g.fillStyle = `rgb(${fill},${fill},${fill})`;
    g.fill();
    g.save();
    g.clip();
    g.strokeStyle = `rgba(${rim},${rim},${rim},0.85)`;
    g.lineWidth = 9;
    g.stroke();
    g.restore();
  };
  const holes = (cx: number, cy: number, R: number, n: number, maxr: number) => {
    // paper-white holes: erase some alpha inside
    g.save();
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, d = r() * R * 0.8;
      g.fillStyle = 'rgba(0,0,0,1)';
      g.beginPath();
      g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 3 + r() * maxr, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  };
  for (let cell = 0; cell < 4; cell++) {
    const ox = (cell % 2) * C, oy = Math.floor(cell / 2) * C, cx = ox + C / 2, cy = oy + C / 2;
    g.save();
    g.beginPath();
    g.rect(ox, oy, C, C);
    g.clip();
    if (cell === 0) {
      blob(cx, cy, C * 0.2, C * 0.4, 0.3 + r() * 0.3, 0.16);
      wet(222, 150);
      // a darker vein / pigment pool
      g.strokeStyle = 'rgba(150,150,150,0.5)';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(cx - 6, cy + C * 0.3);
      g.quadraticCurveTo(cx + 8, cy, cx + 14, cy - C * 0.3);
      g.stroke();
      holes(cx, cy, C * 0.3, 2, 6);
    } else if (cell === 1) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.3;
        blob(cx + Math.cos(a) * C * 0.2, cy + Math.sin(a) * C * 0.2, C * 0.17, C * 0.12, a, 0.14, 18);
        wet(i % 2 ? 226 : 205, 150);
      }
      blob(cx, cy, C * 0.07, C * 0.07, 0, 0.2, 12);
      wet(150, 110);
    } else if (cell === 2) {
      blob(cx, cy, C * 0.34, C * 0.32, 0, 0.3, 30);
      wet(232, 160);
      holes(cx, cy, C * 0.3, 4, 8);
      // splatter
      g.fillStyle = 'rgb(210,210,210)';
      for (let i = 0; i < 9; i++) {
        const a = r() * Math.PI * 2, d = C * (0.38 + r() * 0.1);
        g.beginPath();
        g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2 + r() * 5, 0, Math.PI * 2);
        g.fill();
      }
    } else {
      blob(cx, cy, C * 0.42, C * 0.36, 0.2, 0.42, 34);
      wet(238, 185);
      holes(cx, cy, C * 0.4, 7, 16);
    }
    g.restore();
  }
  const t = tex(c);
  t.generateMipmaps = true;
  t.anisotropy = 2;
  return t;
}

/** a 3D tree mesh (g3d look) with the card's look: painted texture, per-instance hue turn (aHue), ground-up reveal by height (aGrow), dither cross-fade (aHide), wind sway, fog */
export function meshTreeMaterial(map: THREE.Texture, fogCol: THREE.Color, near: number, far: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uMap: { value: map }, uSun: PAINT.sun, uToon: { value: (() => { try { return new URLSearchParams(window.location.search).get('world') === 'w1' ? 1 : 0; } catch { return 0; } })() }, uTime: PAINT.time, uBendC: BEND.center, uBendR: BEND.radius, uFogC: { value: fogCol }, uFogNF: { value: new THREE.Vector2(near, far) } },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aHue; attribute float aGrow; attribute float aHide; uniform float uTime;
      varying vec2 vUv; varying float vHue; varying float vGrow; varying float vDepth; varying float vHide; varying float vY; varying vec3 vN;
      ${BEND_GLSL}
      void main() {
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        float sway = 0.01 * length(instanceMatrix[1].xyz) * position.y * position.y;
        wp.xz += vec2(sin(uTime * 0.8 + aHue * 3.0 + wp.x * 0.04), cos(uTime * 0.65 + wp.z * 0.04)) * sway;
        wp = bendWorld(wp);
        vec4 vc = viewMatrix * wp;
        gl_Position = projectionMatrix * vc;
        vDepth = -vc.z; vUv = uv; vHue = aHue; vGrow = aGrow; vHide = aHide; vY = position.y;
        vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform vec3 uFogC; uniform vec2 uFogNF; uniform vec3 uSun; uniform float uToon;
      varying vec2 vUv; varying float vHue; varying float vGrow; varying float vDepth; varying float vHide; varying float vY; varying vec3 vN;
      float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main() {
        if (vHide > 0.001 && fract(sin(dot(gl_FragCoord.xy, vec2(63.7, 17.31))) * 43758.5453) < vHide) discard;
        if (vGrow < 0.999 && vY > vGrow * 1.1) discard;
        vec4 t = texture2D(uMap, vUv);
        float cs = cos(vHue), sn = sin(vHue);
        mat3 Y2R = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);
        mat3 R2Y = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
        vec3 yiq = R2Y * t.rgb;
        yiq.yz = vec2(yiq.y * cs - yiq.z * sn, yiq.y * sn + yiq.z * cs);
        vec3 c = clamp(Y2R * yiq, 0.0, 1.0);
        if (uToon > 0.5) {
          // W1 storybook gouache: desaturated warm olive greens (no blown-out highlights), a soft 3-tone read from the sun, paint mottling and bristle marks
          float l = dot(c, vec3(0.299, 0.587, 0.114));
          c = mix(vec3(l), c, 0.74);
          c *= vec3(0.92, 0.86, 0.68);
          c = c / (1.0 + 0.5 * c) * 1.3;
          float ndl = dot(normalize(vN), uSun);
          float m = (vn(vUv * 46.0) - 0.5) * 0.16 + (vn(vUv * 11.0) - 0.5) * 0.14 + (vn(vec2(vUv.x * 90.0, vUv.y * 9.0)) - 0.5) * 0.08;
          float tone = ndl * 0.5 + 0.5 + m;
          float t = 0.5 * smoothstep(0.26, 0.42, tone) + 0.5 * smoothstep(0.56, 0.72, tone);
          c *= mix(0.5, 1.0, t) * mix(vec3(0.86, 0.92, 1.1), vec3(1.05, 1.0, 0.9), t);
        }
        float fg = smoothstep(uFogNF.x, uFogNF.y, vDepth);
        gl_FragColor = vec4(mix(c, uFogC, fg), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
