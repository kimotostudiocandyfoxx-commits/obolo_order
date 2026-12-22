import { COVER_S, DEFAULT_PALETTE, STROKE_GROW, UNCOVER_S, coverProgress, hexToRgb } from '@/lib/moon3d/brushCover';

/**
 * The BRUSH COVER (the planet-jump transition, owner 12/22): a full-screen canvas OVER the page with its own tiny WebGL context, so it does not depend on the plaza's scene and survives a client-side navigation.
 * Its fragment shader paints many strokes: three layers of oriented capsule strokes on a Starry-Night swirl flow field, each stroke with its own palette colour nudged in hue and lightness, a bristle texture
 * along its length, a dry-brush edge, and painted on from its tail to its head at a time of its own (lib/moon3d/brushCover.ts strokeStart / strokeReveal: the same maths); an underpainting comes in under them at the
 * end so nothing stays uncovered. No bloom, no glow, no flat fill. One instance lives on `globalThis.__moonBrush`: the plaza drives it by `set(k)` each frame, the arrival page takes it over and uncovers it.
 */
export type BrushCover = {
  canvas: HTMLCanvasElement;
  /** 0 = clear, 1 = completely painted */
  set: (k: number) => void; get: () => number;
  setPalette: (p: string[]) => void;
  /** animate the progress from `from` to `to` over `ms` (eased like coverProgress); resolves when done */
  animate: (from: number, to: number, ms: number) => Promise<void>;
  /** the fraction of the screen painted (alpha > 0.9), read from the canvas (tests / debug) */
  coverage: () => number;
  /** compile and draw once while hidden, so the first real frame does not stall */
  warm: () => void;
  /** remove the canvas (after an uncover) */
  release: () => void;
};
const VERT = 'attribute vec2 aPos; varying vec2 vUv; void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }';
const FRAG = `
precision highp float;
varying vec2 vUv; uniform float uK, uAspect, uMode, uFade; uniform vec3 uPal[8];
const float GROW = ${STROKE_GROW.toFixed(3)};
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 h22(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
// the flow: swirls round three centres (Starry Night) plus a slow wave
float flow(vec2 p) {
  vec2 v = vec2(0.0);
  vec2 c[3]; c[0] = vec2(0.30 * uAspect, 0.64); c[1] = vec2(0.80 * uAspect, 0.34); c[2] = vec2(0.56 * uAspect, 0.90);
  for (int i = 0; i < 3; i++) { vec2 d = p - c[i]; v += vec2(-d.y, d.x) / (dot(d, d) + 0.05); }
  v += 0.9 * vec2(cos(p.y * 7.0 + vn(p * 3.0) * 3.0), sin(p.x * 6.0 + vn(p * 3.0 + 9.0) * 3.0));
  return atan(v.y, v.x);
}
vec3 pal(int idx) { vec3 c = uPal[0]; for (int i = 0; i < 8; i++) { if (i == idx) c = uPal[i]; } return c; }
// one layer of strokes: returns premultiplied colour in rgb and coverage in a
vec4 layer(vec2 p, float cell, float wR, float lR, float seed, float k) {
  vec4 acc = vec4(0.0);
  vec2 g = p / cell, id0 = floor(g);
  for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
    vec2 id = id0 + vec2(float(dx), float(dy));
    vec2 r = h22(id + seed);
    vec2 centre = (id + 0.5 + (r - 0.5) * 0.55) * cell;
    float hh = h21(id * 1.31 + seed * 3.7);
    float sweep = clamp((centre.x / uAspect + (1.0 - centre.y)) * 0.5, 0.0, 1.0);
    float t0 = (0.6 * hh + 0.4 * sweep) * (1.0 - GROW);
    float rv = smoothstep(t0, t0 + GROW, k);
    if (rv <= 0.001) continue;
    float ang = flow(centre) + (h21(id + seed + 4.4) - 0.5) * 0.5;
    vec2 d = p - centre;
    vec2 l = vec2(cos(ang) * d.x + sin(ang) * d.y, -sin(ang) * d.x + cos(ang) * d.y) / cell;
    float hw = wR * (0.8 + 0.4 * h21(id + seed + 3.3)), hl = lR * (0.8 + 0.4 * h21(id + seed + 5.1));
    float head = rv * 2.0 * hl - hl;                              // painted from the tail to the head
    float vis = smoothstep(head + 0.03, head - 0.06, l.x);
    vec2 q = vec2(max(abs(l.x) - hl + hw, 0.0), l.y);
    float dist = length(q) - hw;
    float shape = smoothstep(0.05, -0.05, dist);
    float bristle = vn(vec2(l.x * 2.5, l.y * 22.0) + id * 7.0);
    float dry = smoothstep(0.0, 0.45, 1.0 - abs(l.y) / hw + bristle * 0.6 - 0.2);
    float a = shape * vis * dry * 0.93;
    if (a <= 0.003) continue;
    vec3 col = pal(int(floor(hh * 8.0 * 0.999)));
    col += (vec3(h21(id + 1.1), h21(id + 2.2), h21(id + 3.3)) - 0.5) * 0.18;      // each stroke a little off in hue and lightness
    col *= 0.86 + 0.3 * bristle;
    col += 0.07 * (0.5 - abs(l.y) / hw);                                        // thick paint: lighter in the middle
    col = clamp(col, 0.0, 1.0);
    acc.rgb = acc.rgb * (1.0 - a) + col * a; acc.a = acc.a + a * (1.0 - acc.a);
  }
  return acc;
}
void main() {
  if (uMode > 0.5) { vec3 c = uPal[5] * 0.6 + uPal[6] * 0.4; gl_FragColor = vec4(c * uFade, uFade); return; }   // reduced motion: a plain cross-fade
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  float u0 = clamp(uK, 0.0, 1.0), u1 = clamp((uK - 0.12) / 0.88, 0.0, 1.0), u2 = clamp((uK - 0.25) / 0.75, 0.0, 1.0);
  // the underpainting: dark painted noise, in under the strokes at the end
  float under = smoothstep(0.78, 1.0, uK);
  float n = vn(p * 4.0) * 0.6 + vn(p * 11.0) * 0.4;
  vec3 ub = mix(uPal[5], uPal[6], n);
  vec4 acc = vec4(ub * under, under);
  vec4 s;
  s = layer(p, 0.24, 0.36, 1.0, 1.0, u0); acc.rgb = acc.rgb * (1.0 - s.a) + s.rgb; acc.a = acc.a + s.a * (1.0 - acc.a);
  s = layer(p, 0.135, 0.36, 0.95, 5.0, u1); acc.rgb = acc.rgb * (1.0 - s.a) + s.rgb; acc.a = acc.a + s.a * (1.0 - acc.a);
  s = layer(p, 0.075, 0.36, 0.9, 9.0, u2); acc.rgb = acc.rgb * (1.0 - s.a) + s.rgb; acc.a = acc.a + s.a * (1.0 - acc.a);
  gl_FragColor = vec4(acc.rgb, acc.a);
}`;
type G = typeof globalThis & { __moonBrush?: BrushCover };
export function getBrushCover(o: { reduced?: boolean } = {}): BrushCover | null {
  if (typeof document === 'undefined') return null;
  const g = globalThis as G;
  if (g.__moonBrush) return g.__moonBrush;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100vw', height: '100dvh', zIndex: '2147483000', pointerEvents: 'none', display: 'none' });
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram()!; gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('brush cover: shader failed', gl.getProgramInfoLog(prog)); return null; }
  gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n: string) => gl.getUniformLocation(prog, n);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  let k = 0, reduced = !!o.reduced, pal = DEFAULT_PALETTE.flatMap((h) => hexToRgb(h)), w = 0, h = 0;
  const size = () => {
    const scale = Math.min(1, 0.55 * (window.devicePixelRatio || 1)), cw = Math.max(2, Math.round(window.innerWidth * scale)), ch = Math.max(2, Math.round(window.innerHeight * scale));
    if (cw !== w || ch !== h) { w = cw; h = ch; canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  };
  const draw = () => {
    size();
    gl.uniform1f(U('uK'), k); gl.uniform1f(U('uAspect'), w / h); gl.uniform1f(U('uMode'), reduced ? 1 : 0); gl.uniform1f(U('uFade'), k); gl.uniform3fv(U('uPal[0]'), new Float32Array(pal));
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  let timer = 0;
  const api: BrushCover = {
    canvas,
    set: (v) => {
      k = Math.min(1, Math.max(0, v));
      if (!canvas.isConnected && k > 0) document.body.appendChild(canvas);
      canvas.style.display = k > 0.001 ? 'block' : 'none'; canvas.style.pointerEvents = k > 0.5 ? 'auto' : 'none';
      if (k > 0.001) draw(); else { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    },
    get: () => k,
    warm: () => { const keep = k; k = 0.5; draw(); k = keep; gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); },
    setPalette: (p) => { if (p.length >= 8) pal = p.slice(0, 8).flatMap((c) => hexToRgb(c)); },
    animate: (from, to, ms) => new Promise<void>((res) => {
      cancelAnimationFrame(timer); const t0 = performance.now(), up = to > from, span = Math.max(1, ms);
      const step = (now: number) => { const u = Math.min(1, (now - t0) / span), e = coverProgress(u * COVER_S, COVER_S); api.set(up ? from + (to - from) * e : to + (from - to) * (1 - e)); if (u < 1) timer = requestAnimationFrame(step); else { api.set(to); res(); } };
      timer = requestAnimationFrame(step);
    }),
    coverage: () => { const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 230) n++; return n / (w * h); },
    release: () => { cancelAnimationFrame(timer); k = 0; canvas.style.display = 'none'; canvas.remove(); },
  };
  g.__moonBrush = api;
  void UNCOVER_S;
  return api;
}
export const releaseBrushCover = () => { const g = globalThis as G; g.__moonBrush?.release(); };
