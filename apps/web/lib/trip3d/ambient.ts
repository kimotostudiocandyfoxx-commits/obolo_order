import * as THREE from 'three';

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
        // stars as dabs
        vec2 sc = p * vec2(26.0, 26.0);
        vec2 si = floor(sc);
        float sh = H(si);
        float star = step(0.985, sh) * smoothstep(0.38, 0.12, length(fract(sc) - 0.5));
        col = mix(col, vec3(1.0, 0.95, 0.75), star * (0.7 + 0.3 * sin(t * 1.3 + sh * 60.0)));
        float a = smoothstep(0.02, 0.35, e) * 0.62;
        a = max(a, star * smoothstep(0.02, 0.2, e));
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }`,
  });
}
