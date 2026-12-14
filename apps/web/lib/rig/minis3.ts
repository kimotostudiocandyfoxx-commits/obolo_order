/**
 * client 2026-12-14 (planet minis, third way): the minis stay the member's own PAINTED mini (made once per planet the
 * member visits, by the production models — no part split: their hands and feet are too small to cut). They move as
 * WHOLE pictures: a bob, a breath (near-uniform scale about the feet), a sway, a soft grid warp for wings / cloth /
 * tentacles, a hop on tap — every mini on its own seed so a crowd never moves in step. A tap brings the camera in, ink
 * strokes swirl round the mini and it becomes the member's 4.3-head rig figure (lib/rig, public/rig/member-43); back
 * reverses it. Lab: /lab/minis3.
 */

export type MiniKind = 'wings' | 'saucer' | 'ball';

/** a planet's whole-sprite motion: how far it bobs / sways / breathes, and its warp style */
export interface MiniMotion {
  kind: MiniKind;
  /** bob height as a share of the sprite's height */
  bob: number;
  bobPeriod: number;
  /** sway (radians) about the feet */
  tilt: number;
  tiltPeriod: number;
  /** breath: vertical / horizontal scale amplitude (kept near-uniform: no ugly stretch) */
  breathY: number;
  breathX: number;
  breathPeriod: number;
  /** the soft warp: amplitude as a share of width */
  warp: number;
}

export const MOTION: Record<'jupiter' | 'mars' | 'saturn', MiniMotion> = {
  // the butterfly: wing tips beat three times, then glide open; the body bobs with the beat
  jupiter: { kind: 'wings', bob: 0.035, bobPeriod: 1.9, tilt: 0.04, tiltPeriod: 3.7, breathY: 0.012, breathX: 0.008, breathPeriod: 3.1, warp: 0.045 },
  // the ムーフォー saucer: hovers and rocks; the lower rim ripples softly
  mars: { kind: 'saucer', bob: 0.04, bobPeriod: 2.6, tilt: 0.055, tiltPeriod: 3.3, breathY: 0.01, breathX: 0.008, breathPeriod: 3.4, warp: 0.012 },
  // the kororin ball: sits, breathes, and now and then hops with a small squash on landing
  saturn: { kind: 'ball', bob: 0.0, bobPeriod: 2.2, tilt: 0.03, tiltPeriod: 4.1, breathY: 0.018, breathX: 0.012, breathPeriod: 2.7, warp: 0.01 },
};

/** a small seeded random (mulberry32) */
export function rand(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface CrowdSpot {
  /** feet centre, 0..1 of the screen */
  x: number;
  y: number;
  /** height as a share of the screen height (deeper = smaller) */
  h: number;
  seed: number;
  /** a mirror so a crowd isn't all facing one way */
  flip: boolean;
}

/**
 * where n minis stand: in the lower part of the home, deeper ones higher and smaller, never on top of each other
 * (a simple dart throw with a spacing that shrinks until all fit)
 */
export function crowd(n: number, aspect: number, seed = 7): CrowdSpot[] {
  const r = rand(seed);
  const out: CrowdSpot[] = [];
  let gap = n <= 10 ? 0.2 : 0.13;
  let tries = 0;
  while (out.length < n && tries < 20000) {
    tries++;
    if (tries % 2500 === 0) gap *= 0.88;
    const depth = r(); // 0 far … 1 near
    const y = 0.5 + depth * 0.4;
    const x = 0.08 + r() * 0.84;
    const h = (n <= 10 ? 0.085 : 0.065) + depth * (n <= 10 ? 0.055 : 0.04);
    // compare in screen units (x scaled by the aspect so a wide screen spreads wider)
    if (out.some((o) => Math.hypot((o.x - x) * aspect, (o.y - y) * 1.1) < gap * (0.6 + depth * 0.6))) continue;
    out.push({ x, y, h, seed: Math.floor(r() * 1e6), flip: r() < 0.45 });
  }
  return out.sort((a, b) => a.y - b.y);
}

/** the butterfly's wing beat: three beats then a glide, 0 = open … 1 = closed in */
export function wingBeat(t: number, seed: number): number {
  const cycle = 3.4;
  const s = (t + (seed % 997) * 0.013) % cycle;
  if (s < 1.05) return 0.5 - 0.5 * Math.cos((s / 0.35) * Math.PI * 2); // three beats
  return 0.08 * (0.5 - 0.5 * Math.cos(((s - 1.05) / (cycle - 1.05)) * Math.PI * 2)); // glide: barely moving
}

/** a tap hop: height (share of sprite height) and a squash on landing, for `k` seconds since the tap */
export function hopAt(k: number): { lift: number; squash: number } {
  const T = 0.46;
  if (k < 0 || k > T + 0.22) return { lift: 0, squash: 0 };
  if (k <= T) {
    const p = k / T;
    return { lift: 0.32 * 4 * p * (1 - p), squash: p < 0.08 ? 0.05 * (1 - p / 0.08) : 0 };
  }
  const p = (k - T) / 0.22;
  return { lift: 0, squash: 0.06 * Math.sin(p * Math.PI) * (1 - p * 0.4) };
}

/** the kororin's own little hops now and then (seeded) */
export function idleHop(t: number, seed: number): number {
  const cycle = 5 + (seed % 7) * 0.6;
  const s = (t + (seed % 113) * 0.17) % cycle;
  return s < 0.68 ? s : -1;
}

/**
 * the transformation timeline (seconds), mini → figure: the camera comes in, ink swirls in round the mini, covers it,
 * the figure comes out of the ink, the strokes fly off. `back` plays it the other way.
 */
export const TF = { cam: 0.55, swirlIn: 0.25, cover: 0.62, swap: 0.78, out: 1.05, end: 1.55 } as const;

export interface TfState {
  /** camera blend 0 = home … 1 = close on the mini */
  cam: number;
  /** ink strokes: their radius factor (1 = round the mini … 0.35 tight), their opacity, and whether they fly out */
  ink: { r: number; a: number; burst: number };
  /** the mini: opacity and scale */
  mini: { a: number; s: number };
  /** the figure: opacity and scale */
  fig: { a: number; s: number; rise: number };
}

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const span = (t: number, a: number, b: number) => ease((t - a) / (b - a));

export function tfAt(t: number): TfState {
  const cam = span(t, 0, TF.cam);
  const inK = span(t, TF.swirlIn, TF.cover);
  const outK = span(t, TF.out, TF.end);
  const a = Math.min(inK * 1.15, 1) * (1 - outK);
  return {
    cam,
    ink: { r: 1.25 - 0.85 * inK + 1.4 * outK, a, burst: outK },
    mini: { a: 1 - span(t, TF.cover - 0.1, TF.swap), s: 1 - 0.35 * span(t, TF.swirlIn, TF.swap) },
    fig: { a: span(t, TF.swap - 0.06, TF.out + 0.12), s: 0.82 + 0.18 * span(t, TF.swap - 0.06, TF.end), rise: 1 - span(t, TF.swap, TF.end) },
  };
}

// ——— the crowd renderer: one textured grid per mini, the warp in the vertex shader ———

const VS = `#version 300 es
in vec2 a_uv;
uniform vec2 u_res;
uniform vec4 u_box;     // feet x, feet y, width, height (CSS px * dpr)
uniform vec4 u_m;       // breathX scale, breathY scale, tilt (rad), lift (px)
uniform vec4 u_w;       // kind (0 wings, 1 saucer, 2 ball), warp amount, beat 0..1, time
uniform float u_flip;
uniform float u_seed;
out vec2 v_uv;
void main() {
  vec2 uv = a_uv;
  v_uv = vec2(u_flip > 0.5 ? 1.0 - uv.x : uv.x, uv.y);
  // local, feet at (0,0), up is -y
  vec2 p = vec2((uv.x - 0.5) * u_box.z, (uv.y - 1.0) * u_box.w);
  float t = u_w.w;
  float k = u_w.x;
  float side = uv.x - 0.5;
  if (k < 0.5) {
    // wings: the outer thirds draw in toward the body with the beat, tips most (a fold, not a stretch)
    float far = smoothstep(0.16, 0.5, abs(side));
    p.x -= sign(side) * far * far * u_w.z * u_w.y * u_box.z * 3.2;
    p.y += far * u_w.z * u_w.y * u_box.w * 0.6;
  } else if (k < 1.5) {
    // saucer: the lower rim ripples round
    float low = smoothstep(0.55, 1.0, uv.y);
    p.y += low * sin(t * 3.1 + uv.x * 9.0 + u_seed) * u_w.y * u_box.w;
  } else {
    // ball: a soft jelly wobble at the top
    float top = 1.0 - uv.y;
    p.x += top * top * sin(t * 2.3 + u_seed) * u_w.y * u_box.z;
  }
  // a breath of cloth everywhere but the feet
  float body = uv.y * (1.0 - uv.y) * 4.0;
  p.x += body * sin(t * 1.7 + uv.y * 5.0 + u_seed) * 0.006 * u_box.z;
  // breath (about the feet), sway, lift
  p *= vec2(u_m.x, u_m.y);
  float c = cos(u_m.z), s = sin(u_m.z);
  p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  p.y -= u_m.w;
  vec2 q = u_box.xy + p;
  vec2 clip = q / u_res * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision mediump float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform float u_a;
out vec4 o;
void main() { o = texture(u_tex, v_uv) * u_a; }`;

const GRID = 12;

export interface MiniDraw {
  img: number;
  /** feet centre and size in CSS px */
  x: number;
  y: number;
  w: number;
  h: number;
  seed: number;
  flip: boolean;
  /** seconds since its last tap hop (or a big number) */
  hop: number;
  alpha: number;
  scale: number;
}

export class MiniCrowd {
  private gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private vao: WebGLVertexArrayObject;
  private n: number;
  private tex: WebGLTexture[] = [];
  private u: Record<string, WebGLUniformLocation | null>;
  draws = 0;

  constructor(private canvas: HTMLCanvasElement, private motion: MiniMotion) {
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: true });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(p, 0, 'a_uv');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
    this.prog = p;
    this.u = Object.fromEntries(['u_res', 'u_box', 'u_m', 'u_w', 'u_flip', 'u_seed', 'u_tex', 'u_a'].map((k) => [k, gl.getUniformLocation(p, k)]));
    // a GRID×GRID mesh of uvs, as triangles
    const uv: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) uv.push(i / GRID, j / GRID);
    for (let j = 0; j < GRID; j++)
      for (let i = 0; i < GRID; i++) {
        const a = j * (GRID + 1) + i;
        idx.push(a, a + 1, a + GRID + 1, a + 1, a + GRID + 2, a + GRID + 1);
      }
    this.n = idx.length;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const b = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uv), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const e = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.vao = vao;
  }

  add(img: TexImageSource): number {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.tex.push(t);
    return this.tex.length - 1;
  }

  render(list: readonly MiniDraw[], t: number, dpr: number) {
    const gl = this.gl;
    const W = this.canvas.width;
    const H = this.canvas.height;
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);
    gl.uniform2f(this.u.u_res, W, H);
    gl.uniform1i(this.u.u_tex, 0);
    gl.activeTexture(gl.TEXTURE0);
    const m = this.motion;
    const kind = m.kind === 'wings' ? 0 : m.kind === 'saucer' ? 1 : 2;
    this.draws = 0;
    for (const d of list) {
      if (d.alpha <= 0.002) continue;
      const sd = d.seed;
      const ph = (sd % 1000) / 1000;
      const T = t + ph * 17;
      const breath = Math.sin((T / m.breathPeriod) * Math.PI * 2);
      let bob = m.bob * d.h * (0.5 - 0.5 * Math.cos((T / m.bobPeriod) * Math.PI * 2));
      const beat = m.kind === 'wings' ? wingBeat(T, sd) : 0;
      if (m.kind === 'wings') bob += beat * d.h * 0.02;
      const tilt = m.tilt * Math.sin((T / m.tiltPeriod) * Math.PI * 2 + ph * 3);
      // hops: the tap's, and the kororin's own now and then
      let hop = hopAt(d.hop);
      if (m.kind === 'ball' && d.hop > 1) {
        const ih = idleHop(t, sd);
        if (ih >= 0) {
          const h2 = hopAt(ih);
          hop = { lift: h2.lift * 0.45, squash: h2.squash * 0.8 };
        }
      }
      const sx = (1 + m.breathX * breath + hop.squash * 0.6) * d.scale;
      const sy = (1 + m.breathY * breath - hop.squash) * d.scale;
      gl.uniform4f(this.u.u_box, d.x * dpr, d.y * dpr, d.w * dpr, d.h * dpr);
      gl.uniform4f(this.u.u_m, sx, sy, tilt, (bob + hop.lift * d.h) * dpr);
      gl.uniform4f(this.u.u_w, kind, m.warp, beat, T);
      gl.uniform1f(this.u.u_flip, d.flip ? 1 : 0);
      gl.uniform1f(this.u.u_seed, (sd % 628) / 100);
      gl.uniform1f(this.u.u_a, d.alpha);
      gl.bindTexture(gl.TEXTURE_2D, this.tex[d.img]);
      gl.drawElements(gl.TRIANGLES, this.n, gl.UNSIGNED_SHORT, 0);
      this.draws++;
    }
    gl.bindVertexArray(null);
  }
}

// ——— the transformation's ink: brush-atlas strokes swirling round a point (canvas 2D) ———

export interface Swirl {
  /** stroke sprites (tinted brush-atlas frames) */
  sprites: CanvasImageSource[];
  strokes: { a0: number; r0: number; spin: number; size: number; sprite: number; lag: number; rot: number }[];
}

export function makeSwirl(sprites: CanvasImageSource[], count: number, seed: number): Swirl {
  const r = rand(seed);
  const strokes = Array.from({ length: count }, () => ({
    a0: r() * Math.PI * 2,
    r0: 0.35 + r() * 0.8,
    spin: (1.6 + r() * 2.2) * (r() < 0.82 ? 1 : -1),
    size: 0.22 + r() * 0.42,
    sprite: Math.floor(r() * Math.max(1, sprites.length)),
    lag: r() * 0.18,
    rot: (r() - 0.5) * 0.6,
  }));
  return { sprites, strokes };
}

/**
 * draw the swirl at (cx, cy) of radius R (CSS px) for transformation state `s` and time t: strokes lie along the
 * tangent (they sweep round), tighten while covering, then fly off outward and fade. Uniform scale only.
 */
export function drawSwirl(ctx: CanvasRenderingContext2D, sw: Swirl, cx: number, cy: number, R: number, s: TfState['ink'], t: number, ay = 0.9) {
  if (s.a <= 0.003 || !sw.sprites.length) return;
  for (const k of sw.strokes) {
    const sp = sw.sprites[k.sprite] as HTMLCanvasElement;
    const ang = k.a0 + t * k.spin * (1 - s.burst * 0.6);
    const rr = R * k.r0 * Math.max(0.2, s.r - k.lag * (1 - s.burst));
    const x = cx + Math.cos(ang) * rr;
    // the path is an upright ellipse round a figure (ay > 1); on the burst the strokes drift up as they fly off — ふわっと
    const y = cy + Math.sin(ang) * rr * ay - s.burst * R * (0.35 + k.lag * 2);
    const len = R * k.size * (1 + s.burst * 0.5);
    const sc = len / Math.max(1, sp.width);
    ctx.save();
    ctx.globalAlpha = Math.min(1, s.a * (0.8 + 0.25 * Math.sin(k.a0 * 3 + t * 2)));
    ctx.translate(x, y);
    ctx.rotate(ang + (k.spin > 0 ? Math.PI / 2 : -Math.PI / 2) + k.rot);
    ctx.scale(sc, sc);
    ctx.drawImage(sp, -sp.width / 2, -sp.height / 2);
    ctx.restore();
  }
}
