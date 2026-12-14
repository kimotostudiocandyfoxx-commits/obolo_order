/**
 * Planet minis (client 2026-12-14): the homes show cute planet-specific deformed minis — the Jupiter butterfly, the Mars
 * ムーフォー rider, the Saturn kororin — built on the same painted rig (lib/rig/rig.ts). One body per planet is painted once
 * and cut into parts; everything personal is layered in code at no cost per member: the member's colour on the robe
 * (or the kororin's whole ball), the chosen animal ears, sunglasses, and a small copy of the member's caricature face.
 *
 * One WebGL2 canvas draws every mini on screen (a home: 10–30). Pure rig maths come from rig.ts; this file only adds
 * the minis' own parts (wings, saucer, ball), their motions and the recolour.
 */
import { buildMesh, deform, solve, apply, type Mat, type Mesh, type Pose, type RigBone, type RigPart, type Vec } from './rig';

export type MiniKind = 'butterfly' | 'mufo' | 'kororin';
export type EarKind = 'fox' | 'cat' | 'rabbit' | 'bear' | 'hamster';
export const EAR_KINDS: EarKind[] = ['fox', 'cat', 'rabbit', 'bear', 'hamster'];

export interface MiniPart extends RigPart {
  /** 'robe': the member's colour replaces the painted red (cream trim, skin, boots keep theirs); 'ball': the whole
   *  picture's hues turn toward the member's colour (the kororin); 'glass': drawn faint (a cockpit dome over the rider) */
  paint?: 'robe' | 'ball' | 'glass';
}

export interface MiniDef {
  id: string;
  kind: MiniKind;
  /** the view's size and the reference height (the figure's own height in view px) */
  w: number;
  h: number;
  height: number;
  ground: number;
  cx: number;
  bones: RigBone[];
  parts: MiniPart[];
  /** the face window (an ellipse, view px) the member's face is laid into, on this bone, at this z */
  face?: { x: number; y: number; rx: number; ry: number; bone: string; z: number };
  /** where the ears stand (their base centre, view px), their height in view px, drawn at z (behind the hood: lower) */
  ears?: { l: Vec; r: Vec; size: number; z: number; tiltL: number; tiltR: number; bone: string };
  /** the kororin's own painted-in-code face (dot eyes, blush, mouth), view px */
  dots?: { eyes: [Vec, Vec]; r: number; mouth: Vec; blush: [Vec, Vec] };
}

export interface MiniFace {
  src: string;
  /** the face picture's size and its eye centres / eye width in the picture's own px */
  w: number;
  h: number;
  eyes: [Vec, Vec];
  eyeW: number;
  skin: [number, number, number];
  glasses?: boolean;
}

export interface Member {
  id: string;
  /** the member's colour 0..255 */
  colour: [number, number, number];
  ears: EarKind;
  face?: MiniFace | null;
  acc?: 'none' | 'sun';
}

export interface Mini {
  member: Member;
  /** feet (or the ball's / saucer's bottom) centre on the canvas, CSS px, and on-screen height */
  x: number;
  y: number;
  height: number;
  seed: number;
  /** a tap reaction started at this time (s) */
  tapAt?: number;
  flip?: boolean;
}

export interface EarSet {
  l: { src: string; w: number; h: number };
  r: { src: string; w: number; h: number };
  /** the reference ear height (the fox's, sheet px): every kind keeps its own size relative to it (hamster: tiny) */
  ref: number;
}

const VS = `#version 300 es
in vec2 a_pos; in vec2 a_uv; uniform vec2 u_res; uniform vec3 u_place; uniform float u_flip; uniform float u_cx; out vec2 v_uv;
void main(){ float x = u_flip > 0.5 ? 2.0 * u_cx - a_pos.x : a_pos.x; vec2 p = vec2(x, a_pos.y) * u_place.z + u_place.xy;
 gl_Position = vec4(p.x / u_res.x * 2.0 - 1.0, 1.0 - p.y / u_res.y * 2.0, 0.0, 1.0); v_uv = a_uv; }`;

// premultiplied textures; u_mode 0 as painted, 1 robe recolour (reds only), 2 ball hue turn, 3 faint glass, 4 solid
// colour × alpha (eyelids, dots); u_oval > 0: an oval feathered mask (the face window)
const FS = `#version 300 es
precision mediump float; in vec2 v_uv; uniform sampler2D u_tex; uniform float u_alpha; uniform int u_mode;
uniform vec3 u_col; uniform vec3 u_skin; uniform float u_oval; out vec4 o;
vec3 rgb2hsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));
 vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); float e=1e-10;
 return vec3(abs(q.z+(q.w-q.y)/(6.*d+e)), d/(q.x+e), q.x); }
vec3 hsv2rgb(vec3 c){ vec3 p=abs(fract(c.xxx+vec3(0.,2./3.,1./3.))*6.-3.); return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y); }
void main(){
 vec4 c = texture(u_tex, v_uv);
 if (u_mode == 4) { o = vec4(u_col, 1.0) * c.a * u_alpha; return; }
 if (c.a > 0.002 && (u_mode == 1 || u_mode == 2)) {
  vec3 rgb = c.rgb / c.a; vec3 h = rgb2hsv(rgb); vec3 t = rgb2hsv(u_col);
  if (u_mode == 1) {
   // the painted deep red: hue near 0, fairly saturated, not the cream trim or the skin
   float red = 1.0 - smoothstep(0.035, 0.085, min(h.x, 1.0 - h.x));
   float w = red * smoothstep(0.30, 0.55, h.y);
   // keep the painting's light: the value is mapped around the member colour's own value (dark colours stay dark)
   float v = clamp(h.z * (0.45 + 0.9 * t.z), 0.0, 1.0);
   float s = t.y < 0.12 ? t.y : mix(h.y, t.y, 0.6);
   rgb = mix(rgb, hsv2rgb(vec3(t.x, s, v)), w);
   // the painted skin (hands, the rim of the face window) in the member's own skin tone
   if (u_skin.r > 0.0) {
    float sk = (1.0 - w) * smoothstep(0.015, 0.03, h.x) * (1.0 - smoothstep(0.12, 0.15, h.x)) * smoothstep(0.1, 0.16, h.y) * (1.0 - smoothstep(0.5, 0.6, h.y)) * smoothstep(0.55, 0.7, h.z);
    rgb = mix(rgb, u_skin * (0.55 + 0.5 * h.z), sk);
   }
  } else {
   // the kororin: the ball's own swirls and sparkle kept, washed in the member's colour (so a crowd reads by colour)
   float L = dot(rgb, vec3(0.3, 0.55, 0.15));
   vec3 tint = u_col * (0.42 + 0.95 * L) + vec3(0.10) * smoothstep(0.82, 1.0, L);
   rgb = mix(rgb, clamp(tint, 0.0, 1.0), 0.68);
  }
  c = vec4(rgb * c.a, c.a);
 }
 if (u_oval > 0.0) { vec2 d = (v_uv - 0.5) * 2.0; float r = length(d); c *= 1.0 - smoothstep(0.78, 1.0, r); }
 float a = u_mode == 3 ? 0.34 : 1.0;
 o = c * u_alpha * a;
}`;

const ease = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)));
/** a 0→1→0 pulse of length len starting at 0 */
const pulse = (u: number, len: number) => (u > 0 && u < len ? Math.sin((u / len) * Math.PI) : 0);

export interface MiniFrame {
  pose: Pose;
  sway: number;
  breath: number;
  blink: number;
  /** the whole mini lifted (px up) */
  lift: number;
}

export function blinkOf(t: number, seed: number): number {
  const period = 3.3 + (seed % 7) * 0.29;
  const k = (t + seed * 1.37) % period;
  const one = (s: number) => (k > s && k < s + 0.15 ? Math.sin(((k - s) / 0.15) * Math.PI) : 0);
  return Math.max(one(0), seed % 3 === 0 ? one(0.28) : 0);
}

/** each mini's motion: calm, seeded so a crowd never moves in step; `tap` = seconds since a tap (or -1) */
export function miniFrame(kind: MiniKind, t: number, seed: number, tap: number): MiniFrame {
  const s = seed * 0.73;
  const pose: Pose = {};
  const tw = (k: number) => {
    const p = 4.1 + (seed % 5) * 0.45 + k * 1.3;
    const u = (t + seed * 0.9 + k * 1.7) % p;
    return pulse(u, 0.24);
  };
  const tapK = tap >= 0 ? pulse(tap, 0.7) : 0;
  pose.ear_l = { rot: -0.04 * Math.sin((t + s) * 1.4) - 0.22 * tw(0) - 0.3 * tapK };
  pose.ear_r = { rot: 0.04 * Math.sin((t + s) * 1.4 + 0.5) + 0.22 * tw(1) + 0.3 * tapK };
  const f: MiniFrame = { pose, sway: 1, breath: Math.sin((t + s) * 1.7), blink: blinkOf(t, seed), lift: 0 };
  if (kind === 'butterfly') {
    // three wing beats, then a glide with the wings open (Jupiter's rhythm); a tap: a quick flurry and a hop
    const cyc = 3.4 + (seed % 4) * 0.3;
    const u = (t + s) % cyc;
    const beat = u < 1.05 ? Math.abs(Math.sin((u / 0.35) * Math.PI)) : 0.12 + 0.06 * Math.sin(t * 2.1 + s);
    const flurry = tap >= 0 && tap < 0.9 ? Math.abs(Math.sin(tap * 22)) : 0;
    const k = Math.max(beat, flurry);
    pose.wing_l = { sx: 1 - 0.5 * k, rot: -0.06 * k };
    pose.wing_r = { sx: 1 - 0.5 * k, rot: 0.06 * k };
    f.lift = 7 + 5 * Math.sin((t + s) * 2.1) + 3 * beat + 26 * ease(tap / 0.25) * (1 - ease((tap - 0.35) / 0.55)) * (tap >= 0 && tap < 0.9 ? 1 : 0);
    pose.root = { rot: 0.035 * Math.sin((t + s) * 1.3) };
    pose.head = { rot: 0.05 * Math.sin((t + s) * 0.9) + 0.12 * tapK };
    pose.arm_l = { rot: -0.18 - 0.08 * Math.sin((t + s) * 2.1) - 0.5 * tapK };
    pose.arm_r = { rot: 0.18 + 0.08 * Math.sin((t + s) * 2.1 + 0.7) + 0.5 * tapK };
    f.sway = 1.3;
  } else if (kind === 'mufo') {
    // the saucer hovers and rocks; the rider sways, and on a tap waves from the cockpit
    f.lift = 6 + 5 * Math.sin((t + s) * 1.6);
    pose.root = { rot: 0.05 * Math.sin((t + s) * 1.1) };
    pose.rider = { rot: -0.04 * Math.sin((t + s) * 1.1 + 0.4), dy: -1.5 * f.breath };
    pose.head = { rot: 0.06 * Math.sin((t + s) * 0.8) };
    const wave = tap >= 0 && tap < 2.2 ? ease(tap / 0.3) * (1 - ease((tap - 1.8) / 0.4)) : 0;
    pose.arm_r = { rot: 0.25 + wave * (2.3 + 0.28 * Math.sin(tap * 11)) };
    pose.arm_l = { rot: -0.25 - 0.05 * Math.sin((t + s) * 1.7) };
  } else {
    // the kororin hops now and then (a small squash on landing), rolls a little side to side
    const cyc = 2.6 + (seed % 5) * 0.35;
    const u = (t + s) % cyc;
    const hop = u < 0.5 ? Math.sin((u / 0.5) * Math.PI) : 0;
    const land = pulse(u - 0.5, 0.16);
    const big = tap >= 0 && tap < 0.75 ? Math.sin((tap / 0.75) * Math.PI) : 0;
    const bigLand = tap >= 0 ? pulse(tap - 0.75, 0.18) : 0;
    f.lift = 14 * hop + 44 * big;
    const sq = 0.07 * Math.max(land, bigLand * 1.3) - 0.04 * Math.max(hop, big);
    pose.root = { rot: 0.08 * Math.sin((t + s) * 1.2) + (tap >= 0 && tap < 0.75 ? tap * 8.4 : 0) * 0.0, sx: 1 + sq, sy: 1 - sq };
  }
  return f;
}

function program(gl: WebGL2RenderingContext) {
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    return s;
  };
  const p = gl.createProgram()!;
  gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
  gl.bindAttribLocation(p, 0, 'a_pos');
  gl.bindAttribLocation(p, 1, 'a_uv');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
  return p;
}

async function bitmap(src: string | HTMLCanvasElement): Promise<TexImageSource> {
  if (typeof src !== 'string') return src;
  const r = await fetch(src);
  if (!r.ok) throw new Error(`${src}: ${r.status}`);
  return createImageBitmap(await r.blob(), { premultiplyAlpha: 'premultiply' });
}

interface GPart {
  mesh: Mesh;
  tex: WebGLTexture;
  vao: WebGLVertexArrayObject;
  pos: WebGLBuffer;
  buf: Float32Array;
  n: number;
  part: MiniPart;
}

/** a dark, slightly glossy round pair of sunglasses, painted in canvas (eye centres given) */
export function sunglassesPicture(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const g = c.getContext('2d')!;
  const lens = (x: number) => {
    const gr = g.createRadialGradient(x - 10, 34, 4, x, 48, 42);
    gr.addColorStop(0, '#3a3550');
    gr.addColorStop(1, '#0f0d18');
    g.fillStyle = gr;
    g.beginPath();
    g.ellipse(x, 48, 44, 38, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#2a2018';
    g.lineWidth = 6;
    g.stroke();
    g.strokeStyle = 'rgba(255,240,220,0.55)';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(x - 6, 42, 26, Math.PI * 1.1, Math.PI * 1.45);
    g.stroke();
  };
  lens(66);
  lens(190);
  g.strokeStyle = '#2a2018';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(108, 40);
  g.quadraticCurveTo(128, 30, 148, 40);
  g.stroke();
  return c;
}

/** a soft round dot (eyes, blush, eyelids) for the solid-colour mode */
function dotPicture(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 20, 32, 32, 31);
  gr.addColorStop(0, 'rgba(0,0,0,1)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return c;
}

/** the kororin's mouth, a small 'ω' / ':3' line */
function mouthPicture(open: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#000';
  g.fillStyle = '#000';
  g.lineWidth = 7;
  g.lineCap = 'round';
  if (open) {
    g.beginPath();
    g.ellipse(48, 32, 14, 16, 0, 0, Math.PI * 2);
    g.fill();
  } else {
    g.beginPath();
    g.arc(32, 24, 15, 0.15 * Math.PI, 0.95 * Math.PI);
    g.arc(64, 24, 15, 0.05 * Math.PI, 0.85 * Math.PI);
    g.stroke();
  }
  return c;
}

export interface MiniStats {
  fps: number;
  ms: number;
  draws: number;
}

export class MiniRenderer {
  private gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private u: Record<string, WebGLUniformLocation | null>;
  private quad: { vao: WebGLVertexArrayObject; pos: WebGLBuffer };
  private defs = new Map<string, { def: MiniDef; parts: GPart[] }>();
  private tex = new Map<string, { t: WebGLTexture; w: number; h: number }>();
  private ears = new Map<EarKind, EarSet>();
  stats: MiniStats = { fps: 0, ms: 0, draws: 0 };
  private frames = 0;
  private fpsT = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: true });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.prog = program(gl);
    this.u = Object.fromEntries(['u_res', 'u_place', 'u_tex', 'u_alpha', 'u_mode', 'u_col', 'u_skin', 'u_oval', 'u_flip', 'u_cx'].map((k) => [k, gl.getUniformLocation(this.prog, k)]));
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const pos = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, pos);
    gl.bufferData(gl.ARRAY_BUFFER, 8 * 4, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const uv = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, uv);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
    this.quad = { vao, pos };
    gl.bindVertexArray(null);
  }

  private upload(src: TexImageSource): WebGLTexture {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !(src instanceof ImageBitmap));
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  /** a texture by key (a URL, or a canvas made once) */
  async texture(key: string, src?: HTMLCanvasElement): Promise<WebGLTexture> {
    const got = this.tex.get(key);
    if (got) return got.t;
    const b = await bitmap(src ?? key);
    const t = this.upload(b);
    this.tex.set(key, { t, w: (b as { width: number }).width, h: (b as { height: number }).height });
    if (b instanceof ImageBitmap) b.close();
    return t;
  }

  async addDef(def: MiniDef, base: string) {
    const gl = this.gl;
    const parts: GPart[] = [];
    for (const p of [...def.parts].sort((a, b) => a.z - b.z)) {
      const mesh = buildMesh(p, def.bones);
      const vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      const pos = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, pos);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.rest, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const uv = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, uv);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.uv, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
      const ib = gl.createBuffer()!;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.idx, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      parts.push({ mesh, tex: await this.texture(`${base}/${p.src}`), vao, pos, buf: new Float32Array(mesh.rest.length), n: mesh.idx.length, part: p });
    }
    this.defs.set(def.id, { def, parts });
  }

  async addEars(kind: EarKind, set: EarSet, base: string) {
    this.ears.set(kind, set);
    await this.texture(`${base}/${set.l.src}`);
    await this.texture(`${base}/${set.r.src}`);
  }
  private earBase = '';
  setEarBase(b: string) {
    this.earBase = b;
  }

  async prepare() {
    await this.texture('dot', dotPicture());
    await this.texture('sun', sunglassesPicture());
    await this.texture('mouth', mouthPicture(false));
    await this.texture('mouth-o', mouthPicture(true));
  }

  private quadAt(m: Mat, x: number, y: number, w: number, h: number, rot = 0) {
    const gl = this.gl;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const pt = (px: number, py: number): Vec => {
      const dx = px - cx;
      const dy = py - cy;
      return apply(m, cx + dx * c - dy * s, cy + dx * s + dy * c);
    };
    const pts = [pt(x, y), pt(x + w, y), pt(x, y + h), pt(x + w, y + h)].flat();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad.pos);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(pts));
    gl.bindVertexArray(this.quad.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.stats.draws++;
  }

  private mode(m: number, col: [number, number, number] = [0, 0, 0], oval = 0, alpha = 1) {
    const gl = this.gl;
    gl.uniform1i(this.u.u_mode, m);
    gl.uniform3f(this.u.u_col, col[0] / 255, col[1] / 255, col[2] / 255);
    gl.uniform1f(this.u.u_oval, oval);
    gl.uniform1f(this.u.u_alpha, alpha);
  }

  private bind(key: string) {
    const got = this.tex.get(key);
    if (got) this.gl.bindTexture(this.gl.TEXTURE_2D, got.t);
    return got;
  }

  /** draw every mini (sorted back to front by y) at time t (s) */
  draw(minis: readonly (Mini & { def: string })[], t: number) {
    const gl = this.gl;
    const t0 = performance.now();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(this.canvas.clientWidth * dpr);
    const H = Math.round(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
    }
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.prog);
    gl.uniform2f(this.u.u_res, W, H);
    gl.uniform1i(this.u.u_tex, 0);
    gl.activeTexture(gl.TEXTURE0);
    this.stats.draws = 0;
    const order = [...minis].sort((a, b) => a.y - b.y);
    for (const m of order) {
      const d = this.defs.get(m.def);
      if (d) this.drawOne(d.def, d.parts, m, t, dpr);
    }
    this.frames++;
    const now = performance.now();
    this.stats.ms = this.stats.ms * 0.9 + (now - t0) * 0.1;
    if (now - this.fpsT > 1000) {
      this.stats.fps = (this.frames * 1000) / (now - this.fpsT || 1);
      this.frames = 0;
      this.fpsT = now;
    }
  }

  private drawOne(def: MiniDef, parts: GPart[], m: Mini, t: number, dpr: number) {
    const gl = this.gl;
    const tap = m.tapAt !== undefined ? t - m.tapAt : -1;
    const fr = miniFrame(def.kind, t, m.seed, tap);
    // ears: their own bones, parented to the head (or the ball), jointed at the ear's base
    const bones = [...def.bones];
    if (def.ears) {
      bones.push({ id: 'ear_l', parent: def.ears.bone, x: def.ears.l[0], y: def.ears.l[1] });
      bones.push({ id: 'ear_r', parent: def.ears.bone, x: def.ears.r[0], y: def.ears.r[1] });
    }
    const world = solve(bones, fr.pose);
    const s = (m.height / def.height) * dpr;
    gl.uniform3f(this.u.u_place, m.x * dpr - def.cx * s, (m.y - fr.lift) * dpr - def.ground * s, s);
    gl.uniform1f(this.u.u_flip, m.flip ? 1 : 0);
    gl.uniform1f(this.u.u_cx, def.cx);
    const col = m.member.colour;
    const sk = m.member.face?.skin;
    gl.uniform3f(this.u.u_skin, sk ? sk[0] / 255 : 0, sk ? sk[1] / 255 : 0, sk ? sk[2] / 255 : 0);
    // the layers between the painted parts, by z: ears, face, accessories
    type Extra = { z: number; fn: () => void };
    const extras: Extra[] = [];
    const ear = this.ears.get(m.member.ears);
    if (def.ears && ear) {
      const e = def.ears;
      const one = (side: 'l' | 'r') => {
        const pic = ear[side];
        const k = e.size / ear.ref;
        const w = pic.w * k;
        const eh = pic.h * k;
        const [bx, by] = e[side];
        // the left ear stands left of its base point, the right one right of it (their own pictures are cut that way)
        const x = bx - w / 2;
        this.bind(`${this.earBase}/${pic.src}`);
        this.mode(1, col);
        this.quadAt(world.get(`ear_${side}`)!, x, by - eh, w, eh, side === 'l' ? e.tiltL : e.tiltR);
      };
      extras.push({ z: e.z, fn: () => (one('l'), one('r')) });
    }
    const face = m.member.face;
    if (def.face && face) {
      const f = def.face;
      extras.push({
        z: f.z,
        fn: () => {
          const hm = world.get(f.bone)!;
          // the face picture fitted into the window by its eyes (the eye line at 46% of the window's height)
          const sc = Math.max((f.rx * 2) / face.w, (f.ry * 2) / face.h) * 1.02;
          const ex = (face.eyes[0][0] + face.eyes[1][0]) / 2;
          const ey = (face.eyes[0][1] + face.eyes[1][1]) / 2;
          const x = f.x - ex * sc;
          const y = f.y - f.ry * 0.12 - (ey - face.h * 0.38) * sc - face.h * 0.38 * sc;
          this.bind(face.src);
          this.mode(0, [0, 0, 0], 1);
          this.quadAt(hm, x, y, face.w * sc, face.h * sc);
          // blink: the skin-coloured lids close over each eye
          if (fr.blink > 0.02) {
            this.bind('dot');
            this.mode(4, face.skin, 0);
            for (const [qx, qy] of face.eyes) {
              const w = face.eyeW * sc * 1.25;
              const h = face.eyeW * sc * 0.85 * fr.blink;
              this.quadAt(hm, x + qx * sc - w / 2, y + qy * sc - face.eyeW * sc * 0.45, w, Math.max(0.5, h));
            }
          }
          if (m.member.acc === 'sun' && !face.glasses) {
            this.bind('sun');
            this.mode(0);
            const w = Math.abs(face.eyes[1][0] - face.eyes[0][0]) * sc * 2.05;
            this.quadAt(hm, x + ex * sc - w / 2, y + ey * sc - w * 0.2, w, w * 0.375);
          }
        },
      });
    }
    if (def.dots) {
      const dt = def.dots;
      extras.push({
        z: 50,
        fn: () => {
          const hm = world.get('root')!;
          this.bind('dot');
          // blush, then the eyes (squeezed shut on a blink / a happy tap), then the mouth
          this.mode(4, [255, 128, 150], 0, 0.55);
          for (const [bx, by] of dt.blush) this.quadAt(hm, bx - dt.r * 1.7, by - dt.r * 1.05, dt.r * 3.4, dt.r * 2.1);
          this.mode(4, [24, 18, 30]);
          const happy = tap >= 0 && tap < 1.2;
          for (const [qx, qy] of dt.eyes) {
            const h = dt.r * 2 * Math.max(0.12, 1 - (happy ? 0.85 : fr.blink));
            this.quadAt(hm, qx - dt.r, qy - h / 2, dt.r * 2, h);
          }
          if (m.member.acc === 'sun') {
            this.bind('sun');
            this.mode(0);
            const w = Math.abs(dt.eyes[1][0] - dt.eyes[0][0]) * 2.1;
            this.quadAt(hm, (dt.eyes[0][0] + dt.eyes[1][0]) / 2 - w / 2, dt.eyes[0][1] - w * 0.19, w, w * 0.375);
          }
          this.bind(happy ? 'mouth-o' : 'mouth');
          this.mode(4, [40, 22, 30]);
          this.quadAt(hm, dt.mouth[0] - dt.r * 0.85, dt.mouth[1] - dt.r * 0.35, dt.r * 1.7, dt.r * 1.13);
        },
      });
    }
    extras.sort((a, b) => a.z - b.z);
    let ei = 0;
    for (const p of parts) {
      while (ei < extras.length && extras[ei].z < p.part.z) extras[ei++].fn();
      deform(p.mesh, world, { t: t + m.seed, sway: fr.sway, breath: fr.breath }, p.buf);
      gl.bindBuffer(gl.ARRAY_BUFFER, p.pos);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, p.buf);
      gl.bindVertexArray(p.vao);
      gl.bindTexture(gl.TEXTURE_2D, p.tex);
      const md = p.part.paint === 'robe' ? 1 : p.part.paint === 'ball' ? 2 : p.part.paint === 'glass' ? 3 : 0;
      this.mode(md, col);
      gl.drawElements(gl.TRIANGLES, p.n, gl.UNSIGNED_SHORT, 0);
      this.stats.draws++;
    }
    while (ei < extras.length) extras[ei++].fn();
  }
}
