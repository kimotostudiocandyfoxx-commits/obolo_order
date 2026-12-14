/**
 * The WebGL2 brush renderer (client 2026-12-13, 「生きている絵」): every dab is one instanced quad that samples the shared
 * brush atlas (public/brush/brush-*.webp), tinted per dab, in normal or additive blending. All motion is in the vertex
 * shader (dabs.ts has the same maths in JS), so after a layer is uploaded a frame costs the CPU a few uniforms and one
 * draw call per layer, whatever the dab count.
 *
 * - DPR cap (default 1.5): the canvas never has more pixels than that — overdraw is what costs on a phone GPU.
 * - Slow layers (layer.fps < 60) are drawn into their own texture at that rate and composited from it between.
 * - LOD: `lod` (0..1) draws that share of every layer; dabs are shuffled when packed so any prefix is an even sample.
 */
import { DAB_FLOATS, DEFAULT_LOOK, HUE_X, SHIMMER_K, packDabs, shuffled, type AtlasInfo, type DabLayer, type DabLook } from './dabs';

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 a_quad;
layout(location=1) in vec4 i_pos;
layout(location=2) in vec4 i_size;
layout(location=3) in vec4 i_uv;
layout(location=4) in vec4 i_col;
layout(location=5) in vec4 i_life;
layout(location=6) in vec4 i_wave;
layout(location=7) in vec4 i_fx;
uniform float u_time;
uniform vec4 u_xform;
uniform vec3 u_pal[3];
uniform float u_hueSpeed;
uniform float u_shimSpeed;
uniform float u_alpha;
uniform float u_still;
out vec2 v_uv;
out vec4 v_col;
flat out float v_sheet;
vec3 pal(float k){
  float u = fract(k) * 3.0;
  float i = floor(u);
  float t = smoothstep(0.0, 1.0, u - i);
  vec3 a = i < 0.5 ? u_pal[0] : (i < 1.5 ? u_pal[1] : u_pal[2]);
  vec3 b = i < 0.5 ? u_pal[1] : (i < 1.5 ? u_pal[2] : u_pal[0]);
  return mix(a, b, t);
}
void main(){
  vec2 p = i_pos.xy;
  float a = i_col.a * u_alpha;
  if (i_life.y > 0.0 && u_still < 0.5) {
    float ph = fract((u_time - i_life.x) / i_life.y);
    p += i_pos.zw * ph * i_life.y;
    a *= smoothstep(0.0, max(i_life.z, 1e-4), ph) * (1.0 - smoothstep(1.0 - i_life.w, 1.0, ph));
  }
  if (i_wave.x != 0.0 && u_still < 0.5) {
    p.x += i_wave.x * sin(i_wave.y * i_pos.y + i_wave.z * u_time + i_wave.w);
    p.y += 0.35 * i_wave.x * sin(i_wave.y * i_pos.x - 0.7 * i_wave.z * u_time + 1.3 * i_wave.w);
  }
  if (i_fx.y > 0.0) a *= 1.0 - i_fx.y + i_fx.y * (0.5 + 0.5 * sin(${SHIMMER_K.toFixed(4)} * p.x - u_shimSpeed * u_time + i_fx.w * 3.0));
  vec3 c = i_col.rgb;
  if (i_fx.z > 0.0) c = mix(c, pal(i_fx.w + u_time * u_hueSpeed + p.x * ${HUE_X.toFixed(5)}), i_fx.z);
  float r = i_size.z + i_size.w * u_time;
  vec2 q = a_quad * i_size.xy;
  q = vec2(q.x * cos(r) - q.y * sin(r), q.x * sin(r) + q.y * cos(r));
  vec2 s = p + q;
  gl_Position = vec4(s * u_xform.xy + u_xform.zw, 0.0, 1.0);
  v_uv = mix(i_uv.xy, i_uv.zw, a_quad + 0.5);
  v_col = vec4(c, clamp(a, 0.0, 1.0));
  v_sheet = i_fx.x;
  // a dab with nothing to show is pushed off screen (no fragments at all)
  if (v_col.a < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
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
  // the sheet is premultiplied white paint: its own light and dark (the bristle ridges) times the dab colour
  o = vec4(t.rgb * v_col.rgb, t.a) * v_col.a;
}`;

const COMP_VS = `#version 300 es
layout(location=0) in vec2 a_quad;
out vec2 v_uv;
void main(){ v_uv = a_quad + 0.5; gl_Position = vec4(a_quad * 2.0, 0.0, 1.0); }`;
const COMP_FS = `#version 300 es
precision mediump float;
in vec2 v_uv;
uniform sampler2D u_tex;
out vec4 o;
void main(){ o = texture(u_tex, v_uv); }`;

/** a baked layer bent by its sway: the grid's points are stage px at rest; the picture is read where the point rests */
const WARP_VS = `#version 300 es
layout(location=0) in vec2 a_p;
uniform float u_time;
uniform vec4 u_xform;
uniform vec4 u_warp;
out vec2 v_uv;
void main(){
  vec2 p = a_p;
  float ph = u_warp.w * p.x;
  vec2 d = vec2(u_warp.x * sin(u_warp.y * p.y + u_warp.z * u_time + ph), 0.35 * u_warp.x * sin(u_warp.y * p.x - 0.7 * u_warp.z * u_time + 1.3 * ph));
  vec2 rest = p * u_xform.xy + u_xform.zw;
  v_uv = rest * 0.5 + 0.5;
  gl_Position = vec4((p + d) * u_xform.xy + u_xform.zw, 0.0, 1.0);
}`;
const GRID = 28;

interface GlLayer {
  def: DabLayer;
  vao: WebGLVertexArrayObject;
  buf: WebGLBuffer;
  count: number;
  look: DabLook;
}

/** what a frame draws, in order: a live layer, or a group of layers drawn into one texture (slow, or baked and bent) */
interface Pass {
  layers: GlLayer[];
  /** live: drawn straight to the screen every frame */
  live: boolean;
  fps: number;
  blend: 'normal' | 'add';
  warp?: { amp: number; freq: number; speed: number; k: number; vao: WebGLVertexArrayObject; buf: WebGLBuffer; n: number };
  fbo?: { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number; last: number; lod: number };
}

function compile(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const p = gl.createProgram()!;
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`brush shader: ${gl.getShaderInfoLog(s)}`);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`brush program: ${gl.getProgramInfoLog(p)}`);
  return p;
}

export interface GlBrushStats {
  layers: number;
  dabs: number;
  drawn: number;
  lod: number;
  /** slow-layer redraws this frame */
  cached: number;
}

export class GlBrush {
  readonly gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private comp: WebGLProgram;
  private warpProg: WebGLProgram;
  private wu: Record<string, WebGLUniformLocation | null> = {};
  private passes: Pass[] = [];
  private quad: WebGLBuffer;
  private compVao: WebGLVertexArrayObject;
  private tex: WebGLTexture[] = [];
  private layers: GlLayer[] = [];
  private u: Record<string, WebGLUniformLocation | null> = {};
  private atlas: AtlasInfo;
  /** box size in CSS px and the stage fit (CSS px a stage px, offsets) */
  private box = { w: 1, h: 1, s: 1, ox: 0, oy: 0 };
  lod = 1;
  stats: GlBrushStats = { layers: 0, dabs: 0, drawn: 0, lod: 1, cached: 0 };

  static supported(): boolean {
    if (typeof document === 'undefined') return false;
    try {
      return !!document.createElement('canvas').getContext('webgl2');
    } catch {
      return false;
    }
  }

  constructor(readonly canvas: HTMLCanvasElement, atlas: AtlasInfo, sheets: TexImageSource[]) {
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2 unavailable');
    this.gl = gl;
    this.atlas = atlas;
    this.prog = compile(gl, VS, FS);
    this.comp = compile(gl, COMP_VS, COMP_FS);
    this.warpProg = compile(gl, WARP_VS, COMP_FS);
    for (const n of ['u_time', 'u_xform', 'u_pal', 'u_hueSpeed', 'u_shimSpeed', 'u_alpha', 'u_still', 'u_s0', 'u_s1']) this.u[n] = gl.getUniformLocation(this.prog, n);
    for (const n of ['u_time', 'u_xform', 'u_warp', 'u_tex']) this.wu[n] = gl.getUniformLocation(this.warpProg, n);
    this.quad = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
    this.compVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.compVao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    for (const img of sheets) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.tex.push(t);
    }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }

  /** replace all layers (packs and uploads once) */
  setLayers(defs: readonly DabLayer[], looks: Record<string, DabLook> = {}) {
    const gl = this.gl;
    this.disposeLayers();
    defs.forEach((def, li) => {
      const { data, count } = packDabs(shuffled(def.dabs, 7 + li * 131), this.atlas);
      const vao = gl.createVertexArray()!;
      const buf = gl.createBuffer()!;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      for (let k = 0; k < 7; k++) {
        gl.enableVertexAttribArray(1 + k);
        gl.vertexAttribPointer(1 + k, 4, gl.FLOAT, false, DAB_FLOATS * 4, k * 16);
        gl.vertexAttribDivisor(1 + k, 1);
      }
      gl.bindVertexArray(null);
      this.layers.push({ def, vao, buf, count, look: looks[def.id] ?? DEFAULT_LOOK });
    });
    this.passes = this.buildPasses();
    this.stats.layers = this.layers.length;
    this.stats.dabs = this.layers.reduce((n, l) => n + l.count, 0);
  }

  /** consecutive layers with one `share` (or one baked sway) become one texture; a slow layer its own; the rest live */
  private buildPasses(): Pass[] {
    const out: Pass[] = [];
    for (const l of this.layers) {
      const d = l.def;
      const prev = out[out.length - 1];
      const key = d.share ?? (d.warp ? `warp:${JSON.stringify(d.warp)}` : undefined);
      if (key && prev && !prev.live && (prev.layers[0].def.share ?? (prev.layers[0].def.warp ? `warp:${JSON.stringify(prev.layers[0].def.warp)}` : undefined)) === key) {
        prev.layers.push(l);
        prev.fps = Math.min(prev.fps, d.fps ?? 60);
        continue;
      }
      const fps = d.fps ?? 60;
      out.push({ layers: [l], live: !d.warp && !d.share && fps >= 60, fps, blend: d.blend });
    }
    for (const p of out) {
      const w = p.layers[0].def.warp;
      if (w) p.warp = { ...w, ...this.warpGrid(p.layers, w.amp) };
    }
    return out;
  }

  /** a GRID×GRID mesh over the group's dabs (stage px), a margin for the sway */
  private warpGrid(layers: GlLayer[], amp: number) {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const l of layers)
      for (const d of l.def.dabs) {
        const r = Math.max(d.w, d.h ?? d.w) * 0.6;
        x0 = Math.min(x0, d.x - r);
        y0 = Math.min(y0, d.y - r);
        x1 = Math.max(x1, d.x + r);
        y1 = Math.max(y1, d.y + r);
      }
    if (!Number.isFinite(x0)) [x0, y0, x1, y1] = [0, 0, 1, 1];
    const m = Math.abs(amp) * 1.5 + 2;
    x0 -= m;
    y0 -= m;
    x1 += m;
    y1 += m;
    const pts: number[] = [];
    const at = (i: number, j: number) => [x0 + ((x1 - x0) * i) / GRID, y0 + ((y1 - y0) * j) / GRID];
    for (let j = 0; j < GRID; j++)
      for (let i = 0; i < GRID; i++) {
        const a = at(i, j);
        const b = at(i + 1, j);
        const c = at(i, j + 1);
        const e = at(i + 1, j + 1);
        pts.push(...a, ...b, ...c, ...b, ...e, ...c);
      }
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    const buf = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    return { vao, buf, n: pts.length / 2 };
  }

  /** the layer's look (palette, speeds) can change without re-uploading */
  setLook(id: string, look: DabLook) {
    for (const l of this.layers) if (l.def.id === id) l.look = look;
  }

  /** the box in CSS px and the canvas's pixel ratio (already capped by the caller) */
  resize(cssW: number, cssH: number, dpr: number, fit: { s: number; ox: number; oy: number }) {
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.box = { w: cssW, h: cssH, ...fit };
    for (const p of this.passes) if (p.fbo) p.fbo.last = -1;
  }

  private ensureFbo(l: Pass) {
    const gl = this.gl;
    const w = this.canvas.width;
    const h = this.canvas.height;
    if (l.fbo && l.fbo.w === w && l.fbo.h === h) return l.fbo;
    if (l.fbo) {
      gl.deleteFramebuffer(l.fbo.fb);
      gl.deleteTexture(l.fbo.tex);
    }
    // a bent (baked) picture is read between pixels: linear; a slow layer is read pixel for pixel
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const filt = l.warp ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filt);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    l.fbo = { fb, tex, w, h, last: -1, lod: -1 };
    return l.fbo;
  }

  private drawLayer(l: GlLayer, t: number, still = false) {
    const gl = this.gl;
    const n = still ? l.count : Math.min(l.count, Math.ceil(l.count * Math.max(l.def.minLod ?? 0, this.lod)));
    if (n <= 0) return 0;
    const { w, h, s, ox, oy } = this.box;
    gl.useProgram(this.prog);
    gl.uniform1f(this.u.u_time, t);
    gl.uniform4f(this.u.u_xform, (2 * s) / w, (-2 * s) / h, (2 * ox) / w - 1, 1 - (2 * oy) / h);
    gl.uniform3fv(this.u.u_pal, l.look.palette.flatMap((c) => [c[0], c[1], c[2]]));
    gl.uniform1f(this.u.u_hueSpeed, l.look.hueSpeed);
    gl.uniform1f(this.u.u_shimSpeed, l.look.shimSpeed);
    gl.uniform1f(this.u.u_alpha, l.look.alpha);
    gl.uniform1f(this.u.u_still, still ? 1 : 0);
    gl.uniform1i(this.u.u_s0, 0);
    gl.uniform1i(this.u.u_s1, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[0]);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[1] ?? this.tex[0]);
    if (l.def.blend === 'add') gl.blendFunc(gl.ONE, gl.ONE);
    else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(l.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.bindVertexArray(null);
    return n;
  }

  /** one frame at time t (seconds) */
  render(t: number) {
    const gl = this.gl;
    let drawn = 0;
    let cached = 0;
    gl.enable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    // textures first: a baked group once (again after a resize), a slow group when its turn comes
    for (const p of this.passes) {
      if (p.live) continue;
      const fb = this.ensureFbo(p);
      // (a level of detail under the group's own floor draws the same dabs: no redraw for it)
      const eff = Math.max(this.lod, Math.min(...p.layers.map((l) => l.def.minLod ?? 0)));
      const due = p.warp ? fb.last < 0 : fb.last < 0 || t - fb.last >= 1 / p.fps || t < fb.last || fb.lod !== eff;
      if (!due) continue;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb.fb);
      gl.viewport(0, 0, fb.w, fb.h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (const l of p.layers) drawn += this.drawLayer(l, p.warp ? 0 : t, !!p.warp);
      fb.last = p.warp ? 0 : t;
      fb.lod = eff;
      cached++;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const { w, h, s, ox, oy } = this.box;
    for (const p of this.passes) {
      if (p.live) {
        drawn += this.drawLayer(p.layers[0], t);
        continue;
      }
      if (!p.fbo) continue;
      gl.blendFunc(gl.ONE, p.blend === 'add' ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, p.fbo.tex);
      if (p.warp) {
        gl.useProgram(this.warpProg);
        gl.uniform1f(this.wu.u_time, t);
        gl.uniform4f(this.wu.u_xform, (2 * s) / w, (-2 * s) / h, (2 * ox) / w - 1, 1 - (2 * oy) / h);
        gl.uniform4f(this.wu.u_warp, p.warp.amp, p.warp.freq, p.warp.speed, p.warp.k);
        gl.uniform1i(this.wu.u_tex, 0);
        gl.bindVertexArray(p.warp.vao);
        gl.drawArrays(gl.TRIANGLES, 0, p.warp.n);
      } else {
        gl.useProgram(this.comp);
        gl.bindVertexArray(this.compVao);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.bindVertexArray(null);
    }
    this.stats = { ...this.stats, drawn, lod: this.lod, cached };
  }

  private disposeLayers() {
    const gl = this.gl;
    for (const l of this.layers) {
      gl.deleteVertexArray(l.vao);
      gl.deleteBuffer(l.buf);
    }
    for (const p of this.passes) {
      if (p.fbo) {
        gl.deleteFramebuffer(p.fbo.fb);
        gl.deleteTexture(p.fbo.tex);
      }
      if (p.warp) {
        gl.deleteVertexArray(p.warp.vao);
        gl.deleteBuffer(p.warp.buf);
      }
    }
    this.layers = [];
    this.passes = [];
  }

  dispose() {
    const gl = this.gl;
    this.disposeLayers();
    for (const t of this.tex) gl.deleteTexture(t);
    gl.deleteBuffer(this.quad);
    gl.deleteVertexArray(this.compVao);
    gl.deleteProgram(this.prog);
    gl.deleteProgram(this.comp);
    gl.deleteProgram(this.warpProg);
  }
}
