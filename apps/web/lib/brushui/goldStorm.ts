/**
 * The gold brush-storm (client 2026-12-14, 「カットインはもっと迫力を」): the chapter wipe's Van Gogh pile-up of tiny strokes
 * (BrushSweep), made into a cut-in's base — in a blink thousands of small painted strokes in many golds (antique, ochre,
 * bright, pale, a few near-white) pile up like manga focus lines (集中線): every stroke lies along a ray towards the
 * character, the strokes denser and shorter at the screen's edge, a clear oval left round the character. It forms from the
 * edge inward in ~0.3 s, holds still (a held frame costs nothing: the laid strokes are kept in a texture), then breaks away: the strokes fly outward
 * along their rays and fade, the inner ones first.
 *
 * Painted pigment, never light: every stroke is a sprite of the shared brush atlas (white paint with its own bristle
 * ridges) multiplied by its gold, laid with normal (over) blending — no additive blending, no bloom.
 *
 * planGoldStorm is pure (tested); GoldStormGl draws it with WebGL2 in one instanced draw call (all timing in the vertex
 * shader, the CPU writes the dabs once); GoldStormCanvas is the canvas2D fallback with fewer strokes.
 */
import type { BrushAtlas, BrushFrame } from '@/lib/brush/atlas';

export type Rgb = readonly [number, number, number];

/** the golds by layer, under → over: antique/umber undercoat, ochre and middle golds, bright golds, pale golds, near-white */
export const GOLD_CLASSES: { share: number; kinds: ('mid' | 'dry' | 'bold' | 'thin' | 'knife')[]; size: number; colours: string[]; spear?: boolean }[] = [
  { share: 0.38, kinds: ['mid', 'dry', 'knife'], size: 1.2, colours: ['#3f2a0c', '#563a12', '#6b4a17', '#7d561b'] },
  { share: 0.26, kinds: ['mid', 'dry', 'bold'], size: 1.0, colours: ['#9c6e22', '#b17f2a', '#a8782c', '#8f6420'] },
  { share: 0.2, kinds: ['bold', 'mid', 'thin'], size: 0.85, colours: ['#d4a23f', '#e2b553', '#ebc566', '#c99a3a'] },
  { share: 0.09, kinds: ['thin', 'bold'], size: 0.75, colours: ['#f2d68c', '#f6e1a6', '#efd9a0'] },
  // the focus lines' spears: long thin bright strokes whose inner end reaches the clear oval (the speed of the 集中線)
  { share: 0.05, kinds: ['thin', 'bold'], size: 1.9, colours: ['#f7e3a8', '#ecc76a', '#fff3d2'], spear: true },
  { share: 0.02, kinds: ['thin'], size: 0.6, colours: ['#fff6df', '#fffaee'] },
];

export const hexRgb = (h: string): Rgb => {
  const v = parseInt(h.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
};

export interface StormDab {
  frame: string;
  /** css px of the stroke's middle when fully laid */
  x: number;
  y: number;
  /** the ray's direction from the focus (unit), the stroke lies along it */
  dx: number;
  dy: number;
  /** css px; the height keeps the sprite's own shape (uniform scale only) */
  w: number;
  h: number;
  /** a hair of turn off the ray, radians */
  tilt: number;
  colour: Rgb;
  alpha: number;
  /** seconds from the start: the stroke is drawn on from its outer end over DRAW_ON */
  tIn: number;
  /** seconds after the break starts that this stroke lets go */
  outDelay: number;
  /** css px it flies outward while breaking away */
  fly: number;
  /** 0 = undercoat … 5 = near-white highlight (draw order) */
  cls: number;
}

export interface StormPlan {
  w: number;
  h: number;
  dabs: StormDab[];
  /** when the base is laid (s) */
  formed: number;
}

export const DRAW_ON = 0.075;
export const BREAK_S = 0.3;
/** strokes are laid in waves this long; a finished wave is painted once into a kept texture and never redrawn */
export const WAVE_S = 0.03;

/** a seeded random (mulberry32) */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** distance from (fx,fy) along (dx,dy) to the rectangle's edge (0..w × 0..h) */
export function toEdge(fx: number, fy: number, dx: number, dy: number, w: number, h: number) {
  const tx = dx > 1e-6 ? (w - fx) / dx : dx < -1e-6 ? -fx / dx : Infinity;
  const ty = dy > 1e-6 ? (h - fy) / dy : dy < -1e-6 ? -fy / dy : Infinity;
  return Math.max(0, Math.min(tx, ty));
}

export interface StormOpts {
  /** css px of the drawing area */
  w: number;
  h: number;
  /** the focus (the character's middle), css px */
  fx: number;
  fy: number;
  /** the clear oval round the focus, css px half-axes */
  rx: number;
  ry: number;
  /** how many strokes */
  count: number;
  seed?: number;
  /** css px of the longest stroke (default: 17% of the short side) */
  maxLen?: number;
  /** how long the base takes to form, s */
  formS?: number;
  /**
   * false: the strokes stop short of the area's edge at ragged lengths (a band inside a screen: never a straight cut along
   * the box); true (default): they run off it (a full-screen cut-in)
   */
  bleed?: boolean;
}

/**
 * The strokes, sorted under → over. Directions are bunched round ~70 rays (a little jitter), so the strokes read as focus
 * lines, not as an even fur; radii lean towards the edge (denser there), lengths shrink towards the edge.
 */
export function planGoldStorm(o: StormOpts, frames: Record<string, BrushFrame>, byKind: Record<string, string[]>): StormPlan {
  const r = rng(o.seed ?? 7);
  const short = Math.min(o.w, o.h);
  // (capped: on a tablet the strokes stay brush-sized, there are just more of them)
  const maxLen = o.maxLen ?? Math.min(short * 0.17, 104);
  const formS = o.formS ?? 0.3;
  const bleed = o.bleed ?? true;
  const rays = Math.max(36, Math.round(70 * Math.sqrt((o.w * o.h) / (393 * 852))));
  const rayAngles = Array.from({ length: rays }, (_, i) => ((i + r() * 0.6) / rays) * Math.PI * 2);
  const dabs: StormDab[] = [];
  let acc = 0;
  const cuts = GOLD_CLASSES.map((c) => (acc += c.share));
  // each ray's paintable area (it grows with the ray's reach²): a long ray to a far corner gets as many strokes per area as
  // a short one, so the far corners are as covered as the sides
  const reach = rayAngles.map((a) => {
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const inner = 1 / Math.sqrt((dx * dx) / (o.rx * o.rx) + (dy * dy) / (o.ry * o.ry));
    const outer = toEdge(o.fx, o.fy, dx, dy, o.w, o.h) + (bleed ? short * 0.05 : 0);
    return Math.max(0, outer * outer - inner * inner);
  });
  const total = reach.reduce((a, b) => a + b, 0) || 1;
  let run = 0;
  const cdf = reach.map((v) => (run += v / total));
  const pickRay = () => {
    const u = r();
    const i = cdf.findIndex((c) => u <= c);
    return rayAngles[i < 0 ? rays - 1 : i];
  };
  for (let i = 0; i < o.count; i++) {
    const u = r();
    const cls = Math.max(0, cuts.findIndex((c) => u <= c));
    const k = GOLD_CLASSES[cls];
    // a ray (and a hair off it), the highlights tighter on their ray
    const base = k.spear ? rayAngles[Math.floor(r() * rays)] : pickRay();
    const a = base + (r() - 0.5) * (cls >= 3 ? 0.03 : 0.075);
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    // the clear oval's radius on this ray, and the edge (a little past it, so no stroke ends short of the screen)
    const inner = 1 / Math.sqrt((dx * dx) / (o.rx * o.rx) + (dy * dy) / (o.ry * o.ry));
    const edge = toEdge(o.fx, o.fy, dx, dy, o.w, o.h);
    const outer = edge + (bleed ? short * 0.05 : 0);
    if (outer <= inner + 8) continue;
    // denser towards the edge; a spear starts at the clear oval
    // (even per area along the ray — rad² uniform — then leaning a little more to the edge)
    const t = k.spear ? r() * 0.25 : Math.pow(r(), 0.8);
    const rad = k.spear ? inner + (outer - inner) * t : Math.sqrt(inner * inner + (outer * outer - inner * inner) * t);
    // where it sits between the oval (0) and the edge (1)
    const at = (rad - inner) / (outer - inner);
    const kindList = k.kinds.flatMap((kind) => byKind[kind] ?? []);
    const frame = kindList[Math.floor(r() * kindList.length)];
    const f = frame ? frames[frame] : undefined;
    if (!f) continue;
    // shorter towards the edge; the highlights thin and short
    const len = maxLen * k.size * (k.spear ? 1 : 1.05 - 0.6 * at) * (0.65 + 0.55 * r());
    // a stroke never reaches into the clear oval: its inner end stays outside it; inside a band its outer tip stops a
    // ragged way short of the box (so the box's edge never shows as a straight cut)
    let mid = Math.max(rad, inner + len * 0.5);
    if (!bleed) {
      const stop = edge - short * (0.015 + 0.06 * r());
      if (mid + len * 0.5 > stop) mid = stop - len * 0.5;
      if (mid - len * 0.5 < inner) continue;
    }
    const jitter = (r() - 0.5) * 0.12;
    const [cr, cg, cb] = hexRgb(k.colours[Math.floor(r() * k.colours.length)]);
    // value variation: ±7% per stroke (pigment, not a flat fill)
    const v = 0.93 + r() * 0.14;
    dabs.push({
      frame,
      x: o.fx + dx * mid,
      y: o.fy + dy * mid,
      dx,
      dy,
      w: len,
      h: (len * f.h) / f.w,
      tilt: jitter,
      colour: [Math.min(1, cr * v), Math.min(1, cg * v), Math.min(1, cb * v)],
      alpha: cls === 0 ? 0.95 : k.spear ? 0.9 : 0.8 + 0.18 * r(),
      // edge first, converging; the undercoat leads and the highlights come last
      tIn: Math.max(0, (1 - at) * (formS - DRAW_ON - 0.06) * 0.8 + cls * 0.012 + r() * 0.05),
      // the inner ones let go first
      outDelay: at * 0.13 + r() * 0.06,
      fly: short * (0.12 + 0.18 * r()) * (0.6 + 0.6 * at),
      cls,
    });
  }
  // laid in waves (edge first); inside a wave under → over, so a wave can be painted once, in order, when it is done
  dabs.sort((p, q) => Math.floor(p.tIn / WAVE_S) - Math.floor(q.tIn / WAVE_S) || p.cls - q.cls);
  return { w: o.w, h: o.h, dabs, formed: formS };
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * One stroke at time `t` (s since the start), the break starting at `brk` (s; Infinity while holding) — the same maths as
 * the vertex shader (keep them in step): how much of it is laid (0..1, from its outer end), where its middle is, its alpha.
 */
export function dabAt(d: StormDab, t: number, brk: number) {
  const grow = smooth(d.tIn, d.tIn + DRAW_ON, t);
  // (no break yet: Infinity — kept out of the maths, Infinity − Infinity is NaN)
  const k = Number.isFinite(brk) ? smooth(brk + d.outDelay, brk + d.outDelay + BREAK_S, t) : 0;
  const off = d.fly * k * k;
  return { grow, x: d.x + d.dx * off, y: d.y + d.dy * off, alpha: d.alpha * (grow > 0 ? 1 : 0) * (1 - k), k };
}

// ───────────────────────────── WebGL2 ─────────────────────────────

const FLOATS = 20;

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 a_quad;
layout(location=1) in vec4 i_pos;   // x, y, dx, dy
layout(location=2) in vec4 i_size;  // w, h, tilt, fly
layout(location=3) in vec4 i_uv;    // u0, v0, u1, v1
layout(location=4) in vec4 i_col;   // rgb, alpha
layout(location=5) in vec4 i_time;  // tIn, outDelay, sheet, -
uniform float u_t;
uniform float u_brk;
uniform vec2 u_px;    // 2 / css size
out vec2 v_uv;
out vec4 v_col;
flat out float v_sheet;
float sm(float a, float b, float v){ float t = clamp((v - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
void main(){
  float grow = sm(i_time.x, i_time.x + ${DRAW_ON.toFixed(3)}, u_t);
  float k = sm(u_brk + i_time.y, u_brk + i_time.y + ${BREAK_S.toFixed(3)}, u_t);
  vec2 dir = i_pos.zw;
  vec2 c = i_pos.xy + dir * (i_size.w * k * k);
  float a = i_col.a * (1.0 - k) * step(0.0005, grow);
  // drawn on from its outer end (outward is +x): the laid part is the stroke's last \`grow\`, f its place along the stroke
  float f = 1.0 - grow + grow * (a_quad.x + 0.5);
  vec2 q = vec2((f - 0.5) * i_size.x, a_quad.y * i_size.y * (1.0 - 0.35 * k));
  float r = atan(dir.y, dir.x) + i_size.z;
  vec2 s = c + vec2(q.x * cos(r) - q.y * sin(r), q.x * sin(r) + q.y * cos(r));
  gl_Position = vec4(s.x * u_px.x - 1.0, 1.0 - s.y * u_px.y, 0.0, 1.0);
  v_uv = vec2(mix(i_uv.x, i_uv.z, f), mix(i_uv.y, i_uv.w, a_quad.y + 0.5));
  v_col = vec4(i_col.rgb, a);
  v_sheet = i_time.z;
  if (a < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FS = `#version 300 es
precision mediump float;
in vec2 v_uv;
in vec4 v_col;
flat in float v_sheet;
uniform sampler2D u_s0;
uniform sampler2D u_s1;
out vec4 o;
void main(){
  vec4 t = v_sheet < 0.5 ? texture(u_s0, v_uv) : texture(u_s1, v_uv);
  o = vec4(t.rgb * v_col.rgb, t.a) * v_col.a;
}`;

function program(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const p = gl.createProgram()!;
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`gold storm shader: ${gl.getShaderInfoLog(s)}`);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`gold storm link: ${gl.getProgramInfoLog(p)}`);
  return p;
}

const BLIT_VS = `#version 300 es
layout(location=0) in vec2 a_quad;
out vec2 v_uv;
void main(){ v_uv = a_quad + 0.5; gl_Position = vec4(a_quad * 2.0, 0.0, 1.0); }`;
const BLIT_FS = `#version 300 es
precision mediump float;
in vec2 v_uv;
uniform sampler2D u_tex;
out vec4 o;
void main(){ o = texture(u_tex, v_uv); }`;

/** a wave of strokes: a run of the plan (sorted by wave), when its first starts and its last is fully laid */
export interface StormWave {
  from: number;
  to: number;
  t0: number;
  t1: number;
}

/** the plan's waves (the plan is sorted by wave) */
export function stormWaves(plan: StormPlan): StormWave[] {
  const out: StormWave[] = [];
  plan.dabs.forEach((d, i) => {
    const w = Math.floor(d.tIn / WAVE_S);
    const last = out[out.length - 1];
    if (last && Math.floor(last.t0 / WAVE_S) === w) {
      last.to = i + 1;
      last.t1 = Math.max(last.t1, d.tIn + DRAW_ON);
    } else out.push({ from: i, to: i + 1, t0: d.tIn, t1: d.tIn + DRAW_ON });
  });
  return out;
}

/**
 * The WebGL2 painter. While the base forms, a wave whose strokes are all laid is painted ONCE into a kept texture; a frame
 * draws that texture and only the strokes still being laid. Once all are laid a frame is just the kept picture — and the
 * hold draws nothing at all (draw() says so: the caller stops asking). The break redraws every stroke (they all move).
 * The context, the sheets and the program are made once per page and reused by every cut-in (makeGoldPainter).
 */
export class GoldStormGl {
  private gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private blit: WebGLProgram;
  private vao: WebGLVertexArrayObject;
  private quad: WebGLBuffer;
  private buf: WebGLBuffer;
  private count = 0;
  private waves: StormWave[] = [];
  private kept = 0;
  private fbo: { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number } | null = null;
  private u: Record<string, WebGLUniformLocation | null>;
  private css = { w: 1, h: 1 };

  static supported() {
    try {
      return typeof document !== 'undefined' && !!document.createElement('canvas').getContext('webgl2');
    } catch {
      return false;
    }
  }

  constructor(readonly canvas: HTMLCanvasElement, private atlas: BrushAtlas) {
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2 unavailable');
    this.gl = gl;
    this.prog = program(gl, VS, FS);
    this.blit = program(gl, BLIT_VS, BLIT_FS);
    this.u = Object.fromEntries(['u_t', 'u_brk', 'u_px', 'u_s0', 'u_s1'].map((n) => [n, gl.getUniformLocation(this.prog, n)]));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    atlas.sheets.slice(0, 2).forEach((img, i) => {
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    });
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.quad = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    for (let i = 0; i < 5; i++) {
      gl.enableVertexAttribArray(1 + i);
      gl.vertexAttribDivisor(1 + i, 1);
    }
    this.point(0);
    gl.bindVertexArray(null);
  }

  /** the instanced attributes start at stroke `first` (WebGL2 has no base instance) */
  private point(first: number) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    for (let i = 0; i < 5; i++) gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, FLOATS * 4, first * FLOATS * 4 + i * 16);
  }

  /** css size and pixel ratio (the canvas never gets more than `dpr` × css pixels) */
  resize(cssW: number, cssH: number, dpr: number) {
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.css = { w: cssW, h: cssH };
    const gl = this.gl;
    if (!this.fbo || this.fbo.w !== w || this.fbo.h !== h) {
      if (this.fbo) {
        gl.deleteFramebuffer(this.fbo.fb);
        gl.deleteTexture(this.fbo.tex);
      }
      const tex = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fb = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.fbo = { fb, tex, w, h };
    }
  }

  setPlan(plan: StormPlan) {
    const { frames, sheets } = this.atlas.manifest;
    const data = new Float32Array(plan.dabs.length * FLOATS);
    const kept: StormDab[] = [];
    for (const d of plan.dabs) {
      const f = frames[d.frame];
      const sh = f && sheets[f.s];
      if (!f || !sh) continue;
      data.set([d.x, d.y, d.dx, d.dy, d.w, d.h, d.tilt, d.fly, f.x / sh.w, f.y / sh.h, (f.x + f.w) / sh.w, (f.y + f.h) / sh.h, d.colour[0], d.colour[1], d.colour[2], d.alpha, d.tIn, d.outDelay, f.s, 0], kept.length * FLOATS);
      kept.push(d);
    }
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, kept.length * FLOATS), gl.STATIC_DRAW);
    this.count = kept.length;
    this.waves = stormWaves({ ...plan, dabs: kept });
    this.kept = 0;
    if (this.fbo) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo.fb);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
  }

  private strokes(t: number, brk: number, from: number, to: number) {
    if (to <= from) return;
    const gl = this.gl;
    gl.useProgram(this.prog);
    gl.uniform1f(this.u.u_t, t);
    gl.uniform1f(this.u.u_brk, Number.isFinite(brk) ? brk : 1e6);
    gl.uniform2f(this.u.u_px, 2 / this.css.w, 2 / this.css.h);
    gl.uniform1i(this.u.u_s0, 0);
    gl.uniform1i(this.u.u_s1, 1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao);
    this.point(from);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, to - from);
    gl.bindVertexArray(null);
  }

  /**
   * One frame at `t` (s), the break from `brk` (Infinity while holding). Returns false when nothing will change until
   * the break (every stroke laid and kept): the caller may stop drawing.
   */
  draw(t: number, brk: number): boolean {
    const gl = this.gl;
    const breaking = Number.isFinite(brk) && t >= brk;
    // the waves now fully laid are painted once into the kept picture
    if (!breaking && this.fbo) {
      let k = this.kept;
      while (k < this.waves.length && this.waves[k].t1 <= t) k++;
      if (k > this.kept) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo.fb);
        gl.viewport(0, 0, this.fbo.w, this.fbo.h);
        this.strokes(t, Infinity, this.waves[this.kept].from, this.waves[k - 1].to);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        this.kept = k;
      }
    }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!this.count) return false;
    if (breaking || !this.fbo) {
      this.strokes(t, brk, 0, this.count);
      return true;
    }
    // the kept picture, then the strokes still being laid
    if (this.kept > 0) {
      gl.useProgram(this.blit);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.fbo.tex);
      gl.uniform1i(gl.getUniformLocation(this.blit, 'u_tex'), 2);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(this.vao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);
    }
    const from = this.kept < this.waves.length ? this.waves[this.kept].from : this.count;
    let to = from;
    for (let k = this.kept; k < this.waves.length && this.waves[k].t0 <= t; k++) to = this.waves[k].to;
    this.strokes(t, brk, from, to);
    return this.kept < this.waves.length;
  }

  dispose() {
    const ext = this.gl.getExtension('WEBGL_lose_context');
    ext?.loseContext();
  }
}

// ───────────────────────────── canvas2D fallback ─────────────────────────────

const toHex = (c: Rgb) => `#${c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;

export class GoldStormCanvas {
  private g: CanvasRenderingContext2D;
  private plan: StormPlan | null = null;
  private tints: (HTMLCanvasElement | null)[] = [];
  private dpr = 1;

  constructor(readonly canvas: HTMLCanvasElement, private atlas: BrushAtlas) {
    const g = canvas.getContext('2d');
    if (!g) throw new Error('canvas2d unavailable');
    this.g = g;
  }

  resize(cssW: number, cssH: number, dpr: number) {
    this.canvas.width = Math.max(1, Math.round(cssW * dpr));
    this.canvas.height = Math.max(1, Math.round(cssH * dpr));
    this.dpr = dpr;
  }

  setPlan(plan: StormPlan) {
    this.plan = plan;
    // colours quantised a little so the tint cache stays small
    this.tints = plan.dabs.map((d) => this.atlas.tint(d.frame, toHex(d.colour.map((v) => Math.round(v * 20) / 20) as unknown as Rgb)));
  }

  draw(t: number, brk: number): boolean {
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.plan) return false;
    this.plan.dabs.forEach((d, i) => {
      const img = this.tints[i];
      if (!img) return;
      const s = dabAt(d, t, brk);
      if (s.alpha < 0.004) return;
      const rot = Math.atan2(d.dy, d.dx) + d.tilt;
      g.globalAlpha = s.alpha;
      g.setTransform(Math.cos(rot) * this.dpr, Math.sin(rot) * this.dpr, -Math.sin(rot) * this.dpr, Math.cos(rot) * this.dpr, s.x * this.dpr, s.y * this.dpr);
      // laid from its outer end: the visible part is the last `grow` of the sprite
      const gw = d.w * s.grow;
      const sx = img.width * (1 - s.grow);
      const hh = d.h * (1 - 0.35 * s.k);
      g.drawImage(img, sx, 0, img.width - sx, img.height, d.w / 2 - gw, -hh / 2, gw, hh);
    });
    g.globalAlpha = 1;
    const last = this.plan.dabs.reduce((m, d) => Math.max(m, d.tIn + DRAW_ON), 0);
    return Number.isFinite(brk) || t < last;
  }

  dispose() {}
}
