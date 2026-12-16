/**
 * The painted rig's WebGL2 renderer (client 2026-12-14): every part is a small textured mesh; the CPU skins the vertices
 * (a figure is a few hundred of them) and one draw call per part paints it. Eyelids and the open mouth are small
 * textures made once from the face's own colours, laid over the face and moved by the head bone. Ink strokes at the
 * cloth tips come from the shared brush atlas (lib/brush/atlas). View turns: the old view is drawn into an offscreen
 * picture and wiped away by a brush-shaped noise edge while the new one shows through.
 */
import { buildMesh, deform, solve, apply, type Mat, type Mesh, type RigDef, type RigFace, type RigView, type Vec } from './rig';
import { frameAt, type Clip } from './anim';

const VS = `#version 300 es
in vec2 a_pos; in vec2 a_uv; uniform vec2 u_res; uniform vec3 u_place; out vec2 v_uv;
void main(){ vec2 p = a_pos * u_place.z + u_place.xy; v_uv = a_uv;
  gl_Position = vec4(p.x / u_res.x * 2.0 - 1.0, 1.0 - p.y / u_res.y * 2.0, 0.0, 1.0); }`;
const FS = `#version 300 es
precision mediump float; in vec2 v_uv; uniform sampler2D u_tex; uniform float u_alpha; uniform vec4 u_tint; uniform vec4 u_recol; uniform vec4 u_skin; out vec4 o;
vec3 rgb2hsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));
  vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); float e=1e-10;
  return vec3(abs(q.z+(q.w-q.y)/(6.*d+e)),d/(q.x+e),q.x); }
vec3 hsv2rgb(vec3 c){ vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.); return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y); }
void main(){ vec4 c = texture(u_tex, v_uv);
  // the robe's colour (member look 4.3): the saturated reds (hue -25°..12°) move to u_recol.x keeping their value; trim,
  // skin, brooch and boots stay (low saturation or other hues). u_recol.w = 0: off
  if (u_recol.w > 0.5 && c.a > 0.0) { vec3 rgb = c.rgb / c.a; vec3 h = rgb2hsv(rgb); float hd = h.x > 0.5 ? h.x - 1.0 : h.x;
    // an edge pixel (part see-through) is a paler mix of the robe: it follows at a lower saturation, else the
    // painted red stays as a fringe round a recoloured robe (round 5)
    float s0 = c.a < 0.97 ? 0.16 : 0.38;
    // the robe's orange highlights (hue up to ~29°) are much more saturated than skin: they follow too (round 5 —
    // they stayed as orange patches and edges on a recoloured robe)
    float hi = mix(0.04, 0.082, smoothstep(0.66, 0.78, h.y));
    float k = smoothstep(-0.075, -0.06, hd) * (1.0 - smoothstep(hi - 0.012, hi, hd)) * smoothstep(s0, s0 + 0.12, h.y);
    vec3 n = hsv2rgb(vec3(fract(u_recol.x + hd * 0.6), clamp(h.y * u_recol.y, 0., 1.), clamp(h.z * u_recol.z, 0., 1.)));
    c.rgb = mix(rgb, n, k) * c.a; }
  // the shared body's skin (hands, neck: hue 13°..40°, mid saturation — not the cream trim, not the robe's red) takes
  // the member's skin tone: u_skin.rgb = member skin ÷ shared skin, u_skin.w = 0: off (round 5)
  if (u_skin.w > 0.5 && c.a > 0.0) { vec3 rgb = c.rgb / c.a; vec3 h = rgb2hsv(rgb);
    float k = smoothstep(0.036, 0.05, h.x) * (1.0 - smoothstep(0.10, 0.12, h.x)) * smoothstep(0.2, 0.3, h.y) * (1.0 - smoothstep(0.72, 0.82, h.y)) * smoothstep(0.3, 0.42, h.z);
    c.rgb = mix(rgb, clamp(rgb * u_skin.rgb, 0., 1.), k) * c.a; }
  c.rgb = mix(c.rgb, u_tint.rgb * c.a, u_tint.a); o = c * u_alpha; }`;
// the turn wipe: the old view (offscreen) shown where a brushy noise is above the wipe edge
const WFS = `#version 300 es
precision mediump float; in vec2 v_uv; uniform sampler2D u_tex; uniform float u_k; uniform float u_dir; out vec4 o;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main(){ vec2 uv = vec2(v_uv.x, 1.0 - v_uv.y); vec4 c = texture(u_tex, uv);
  float x = u_dir > 0.0 ? v_uv.x : 1.0 - v_uv.x;
  // brush bristle lanes: streaks along the wipe plus a ragged edge
  float lanes = n(vec2(v_uv.y * 90.0, 2.0)) * 0.14 + n(v_uv * vec2(6.0, 40.0)) * 0.1;
  float edge = x + lanes - (u_k * 1.4 - 0.2);
  o = c * smoothstep(0.0, 0.04, edge); }`;

function program(gl: WebGL2RenderingContext, fs: string) {
  const sh = (t: number, s: string) => {
    const x = gl.createShader(t)!;
    gl.shaderSource(x, s);
    gl.compileShader(x);
    if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x) ?? 'shader');
    return x;
  };
  const p = gl.createProgram()!;
  gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, 'a_pos');
  gl.bindAttribLocation(p, 1, 'a_uv');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
  return p;
}

const loadBitmap = async (src: string) => {
  const r = await fetch(src);
  if (!r.ok) throw new Error(`rig part ${src} ${r.status}`);
  return createImageBitmap(await r.blob(), { premultiplyAlpha: 'premultiply' });
};

interface GPart {
  mesh: Mesh;
  tex: WebGLTexture;
  vao: WebGLVertexArrayObject;
  pos: WebGLBuffer;
  buf: Float32Array;
  n: number;
}
interface GView {
  view: RigView;
  parts: GPart[];
  lid?: WebGLTexture;
  mouth?: WebGLTexture;
  /** fitted face states' atlas and its size */
  states?: { tex: WebGLTexture; w: number; h: number };
}

export interface Figure {
  view: string;
  clip: Clip;
  /** feet centre on the canvas, CSS px */
  x: number;
  y: number;
  /** on-screen figure height, CSS px */
  height: number;
  seed?: number;
  /** a mouth level 0..1 from audio (talk) */
  level?: number;
  side?: 'l' | 'r';
  /** a turn in progress: the old view and when it started (s) */
  from?: { view: string; t0: number; dir: 1 | -1 };
  /** the ink strokes at the cloth tips */
  ink?: boolean;
  /** head size in code (1 = as painted): a cuter, bigger head for free */
  head?: number;
  /** body proportion in code (likeness lab): the whole figure scaled about the feet, the head kept at `head` —
   *  [sx, sy] e.g. [0.95, 1.08] = a slimmer, longer body (more heads tall) */
  body?: [number, number];
  /** limb lengths in code (likeness lab, body C): the whole arm (sleeve + hand) and the hands alone, 1 = as painted */
  limbs?: { arm?: number; hand?: number; neck?: number };
  /** speech (lib/rig/lipsync mouthAt): viseme a → b by k — drawn with the fitted face states */
  speech?: { a: string; b: string; k: number; amp?: number };
  /** an expression of the fitted face states */
  expr?: 'smile' | 'surprise' | 'sad';
  /** head nod (radians) added to the head, e.g. lipsync nodAt */
  nod?: number;
  /** the robe's colour (member look 4.3): the painted reds moved to this hue (0..1) with saturation / value scales —
   *  see robeColour() for the 9 start colours */
  robe?: { hue: number; sat?: number; val?: number };
  /** the member's skin tone (0..255): the shared body's hands and neck take it (the member's own face / head parts
   *  are already painted in it) */
  skin?: [number, number, number];
}

export interface InkSprite {
  img: CanvasImageSource;
}

export interface RigStats {
  fps: number;
  ms: number;
  verts: number;
  draws: number;
}

/** turn length, seconds */
export const TURN_S = 0.32;

export class RigRenderer {
  private gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private wipe: WebGLProgram;
  private views = new Map<string, GView>();
  private quad: { vao: WebGLVertexArrayObject; pos: WebGLBuffer; uv: WebGLBuffer };
  private fbo: { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number } | null = null;
  private ink: { tex: WebGLTexture; w: number; h: number }[] = [];
  private u: Record<string, WebGLUniformLocation | null>;
  private uw: Record<string, WebGLUniformLocation | null>;
  stats: RigStats = { fps: 0, ms: 0, verts: 0, draws: 0 };
  private frames = 0;
  private fpsT = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private def: RigDef,
    private base: string,
  ) {
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: true });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.prog = program(gl, FS);
    this.wipe = program(gl, WFS);
    const loc = (p: WebGLProgram, ks: string[]) => Object.fromEntries(ks.map((k) => [k, gl.getUniformLocation(p, k)]));
    this.u = loc(this.prog, ['u_res', 'u_place', 'u_tex', 'u_alpha', 'u_tint', 'u_recol', 'u_skin']);
    this.uw = loc(this.wipe, ['u_res', 'u_place', 'u_tex', 'u_k', 'u_dir']);
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const pos = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, pos);
    gl.bufferData(gl.ARRAY_BUFFER, 8 * 4, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const uv = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, uv);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
    this.quad = { vao, pos, uv };
    gl.bindVertexArray(null);
  }

  private texture(src: TexImageSource): WebGLTexture {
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

  /** the parts' pictures, meshes, and the face's eyelid / mouth pictures; `face` swaps the face window's picture */
  private memberSkin?: [number, number, number];

  hasView(id: string): boolean {
    return this.views.has(id);
  }

  async load(face?: { view: string; part: string; src: string }[], faceAt?: Record<string, Partial<RigFace>>, only?: readonly string[]): Promise<void> {
    const gl = this.gl;
    // the member's skin tone from their fitted face (front first): the shared hands and neck follow it
    const sk0 = (faceAt?.front ?? Object.values(faceAt ?? {})[0]) as { skin?: [number, number, number] } | undefined;
    this.memberSkin = sk0?.skin;
    for (const v0 of Object.values(this.def.views)) {
      // `only`: just these views now (a chat loads the standing view first and each pose when it is first struck);
      // calling again adds more — a view already loaded is kept
      if (only && (!only.includes(v0.id) || this.views.has(v0.id))) continue;
      // a member's own face: its eyes and mouth where that face has them (landmarks found once).
      // Method D (2026-12-16): the member's head is one painting placed in the hood, so their face part has its own
      // box (`box`, bigger than the shared face window); a view with no shared face (member-43d hood down) takes the
      // member's fitted face whole, carried by the part `part` (the one-painting head 'head1')
      const fa = faceAt?.[v0.id] as (Partial<RigFace> & { box?: { x: number; y: number; w: number; h: number }; part?: string }) | undefined;
      const own = !!fa && (!!v0.face || (!!fa.eyes && !!fa.mouth && !!fa.bone && !!fa.eyeW));
      const carrier = fa?.part ?? 'face';
      const view: RigView = own
        ? {
            ...v0,
            face: { ...(v0.face ?? {}), ...fa } as RigFace,
            parts: v0.parts.map((p) => (p.id === carrier ? { ...p, face: true, ...(fa?.box && face?.some((f) => f.view === v0.id && f.part === p.id) ? fa.box : {}) } : p)),
          }
        : v0;
      const parts: GPart[] = [];
      for (const p of [...view.parts].sort((a, b) => a.z - b.z)) {
        const swap = face?.find((f) => f.view === view.id && f.part === p.id);
        const bmp = await loadBitmap(swap ? swap.src : `${this.base}/${p.src}`);
        const mesh = buildMesh(p, view.bones);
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
        parts.push({ mesh, tex: this.texture(bmp), vao, pos, buf: new Float32Array(mesh.rest.length), n: mesh.idx.length });
        bmp.close();
      }
      const gv: GView = { view, parts };
      const st = view.face?.states;
      if (st) {
        const bmp = await loadBitmap(face?.find((f) => f.view === view.id && f.part === 'states')?.src ?? `${this.base}/${st.src}`);
        gv.states = { tex: this.texture(bmp), w: bmp.width, h: bmp.height };
        bmp.close();
      }
      if (view.face) {
        gv.lid = this.texture(lidPicture(view.face.skin));
        gv.mouth = this.texture(mouthPicture());
      }
      this.views.set(view.id, gv);
    }
  }

  /** the ink sprites (tinted brush strokes from the shared atlas) used at the cloth tips */
  setInk(list: CanvasImageSource[]) {
    this.ink = list.map((img) => {
      const c = img as HTMLCanvasElement;
      return { tex: this.texture(c), w: c.width, h: c.height };
    });
  }

  private place(view: RigView, f: Figure, dpr: number): [number, number, number] {
    const s = (f.height / this.def.height) * dpr;
    return [f.x * dpr - view.cx * s, f.y * dpr - view.ground * s, s];
  }

  private drawQuad(m: Mat, x: number, y: number, w: number, h: number, tex: WebGLTexture, alpha: number) {
    const gl = this.gl;
    const pts = [apply(m, x, y), apply(m, x + w, y), apply(m, x, y + h), apply(m, x + w, y + h)].flat();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad.pos);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(pts));
    gl.bindVertexArray(this.quad.vao);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1f(this.u.u_alpha, alpha);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.stats.draws++;
  }

  /** a sub-rectangle (atlas px) of a texture on a quad */
  private drawCell(m: Mat, box: [number, number, number, number], tex: { tex: WebGLTexture; w: number; h: number }, at: Vec, alpha: number) {
    if (alpha <= 0.01) return;
    const gl = this.gl;
    const [x, y, w, h] = box;
    const u0 = at[0] / tex.w, v0 = at[1] / tex.h, u1 = (at[0] + w) / tex.w, v1 = (at[1] + h) / tex.h;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad.uv);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array([u0, v0, u1, v0, u0, v1, u1, v1]));
    this.drawQuad(m, x, y, w, h, tex.tex, alpha);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad.uv);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
  }

  /** one figure's view, with the given time */
  private drawView(gv: GView, f: Figure, t: number, dpr: number, alpha: number) {
    const gl = this.gl;
    const fr = frameAt(f.clip, t, { seed: f.seed, level: f.level, side: f.side });
    const [bx, by] = f.body ?? [1, 1];
    if (bx !== 1 || by !== 1) {
      const r = fr.pose.root ?? {};
      fr.pose.root = { ...r, sx: (r.sx ?? 1) * bx, sy: (r.sy ?? 1) * by };
    }
    const la = f.limbs?.arm ?? 1;
    const lh = f.limbs?.hand ?? 1;
    if (la !== 1 || lh !== 1)
      for (const side of ['l', 'r']) {
        // a longer arm: the upper arm stretched along its length (its children follow); bigger hands on top
        const a = fr.pose[`arm_${side}`] ?? {};
        fr.pose[`arm_${side}`] = { ...a, sy: (a.sy ?? 1) * la, sx: (a.sx ?? 1) * (1 + (la - 1) * 0.3) };
        const h = fr.pose[`hand_${side}`] ?? {};
        fr.pose[`hand_${side}`] = { ...h, sx: ((h.sx ?? 1) * lh) / (1 + (la - 1) * 0.3), sy: ((h.sy ?? 1) * lh) / la };
      }
    if (f.limbs?.neck) {
      // a shorter neck: the head set down on the shoulders (view px)
      const h = fr.pose.head ?? {};
      fr.pose.head = { ...h, dy: (h.dy ?? 0) + f.limbs.neck };
    }
    const hs = f.head ?? 1;
    if (hs !== 1 || bx !== 1 || by !== 1) {
      const h = fr.pose.head ?? {};
      // the head undoes the body's stretch, so its own size is exactly `head`
      fr.pose.head = { ...h, sx: ((h.sx ?? 1) * hs) / bx, sy: ((h.sy ?? 1) * hs) / by };
    }
    if (f.nod) {
      const h = fr.pose.head ?? {};
      fr.pose.head = { ...h, rot: (h.rot ?? 0) + f.nod, dy: (h.dy ?? 0) + f.nod * 30 };
    }
    const world = solve(gv.view.bones, fr.pose);
    const place = this.place(gv.view, f, dpr);
    gl.useProgram(this.prog);
    gl.uniform2f(this.u.u_res, this.canvas.width, this.canvas.height);
    gl.uniform3f(this.u.u_place, place[0], place[1], place[2]);
    gl.uniform1i(this.u.u_tex, 0);
    gl.uniform4f(this.u.u_tint, 0, 0, 0, 0);
    const rc = f.robe;
    const robeOn = (on: boolean) => gl.uniform4f(this.u.u_recol, rc?.hue ?? 0, rc?.sat ?? 1, rc?.val ?? 1, on && rc ? 1 : 0);
    const sk = f.skin ?? this.memberSkin;
    const skinOn = (on: boolean) => gl.uniform4f(this.u.u_skin, sk ? sk[0] / SHARED_SKIN[0] : 1, sk ? sk[1] / SHARED_SKIN[1] : 1, sk ? sk[2] / SHARED_SKIN[2] : 1, on && sk ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    const face = gv.view.face;
    for (const p of gv.parts) {
      deform(p.mesh, world, { t: t + (f.seed ?? 0), sway: fr.sway, breath: fr.breath, wind: fr.wind }, p.buf);
      gl.bindBuffer(gl.ARRAY_BUFFER, p.pos);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, p.buf);
      gl.bindVertexArray(p.vao);
      gl.bindTexture(gl.TEXTURE_2D, p.tex);
      robeOn(!p.mesh.part.face);
      skinOn(!p.mesh.part.face && p.mesh.part.id !== 'head1');
      gl.uniform1f(this.u.u_alpha, alpha);
      gl.drawElements(gl.TRIANGLES, p.n, gl.UNSIGNED_SHORT, 0);
      this.stats.draws++;
      this.stats.verts += p.buf.length / 2;
      if (p.mesh.part.face && face) {
        const hm = world.get(face.bone);
        if (!hm) continue;
        const st = face.states;
        robeOn(false);
        skinOn(false);
        if (st && gv.states) {
          // fitted states: eyes (blink stages or an expression), then the mouth (two visemes blended)
          const b = fr.blink;
          const eye = b > 0.82 ? 'blink_100' : b > 0.5 ? 'blink_67' : b > 0.15 ? 'blink_34' : f.expr ? `x_${f.expr}` : '';
          const ec = eye && st.cells[eye]?.e;
          if (ec) this.drawCell(hm, st.eyes, gv.states, ec, alpha);
          if (f.speech) {
            const ca = f.speech.a !== 'rest' ? st.cells[`v_${f.speech.a}`]?.m : undefined;
            const cb = f.speech.b !== 'rest' ? st.cells[`v_${f.speech.b}`]?.m : undefined;
            // round 2 (2026-12-14): the first shape fully, the next one faded in over it — a cross-fade of two
            // half-transparent mouths let the painted closed lips show through between them (a ghost mouth)
            if (ca) this.drawCell(hm, st.mouth, gv.states, ca, cb ? alpha : alpha * (1 - f.speech.k));
            if (cb) this.drawCell(hm, st.mouth, gv.states, cb, alpha * f.speech.k);
          } else if (f.expr && st.cells[`x_${f.expr}`]?.m) this.drawCell(hm, st.mouth, gv.states, st.cells[`x_${f.expr}`].m!, alpha);
          continue;
        }
        // eyelids: the lid comes down from the top of each eye
        if (fr.blink > 0.02 && gv.lid)
          for (const [ex, ey] of face.eyes) {
            const w = face.eyeW * 1.35;
            const h = face.eyeW * 0.72 * fr.blink;
            this.drawQuad(hm, ex - w / 2, ey - face.eyeW * 0.4, w, Math.max(1, h), gv.lid, alpha);
          }
        if (fr.mouth > 0.04 && gv.mouth) {
          const w = face.mouthW * (0.75 + 0.25 * fr.mouth);
          const h = face.mouthW * 0.62 * fr.mouth;
          this.drawQuad(hm, face.mouth[0] - w / 2, face.mouth[1] - h * 0.35, w, h, gv.mouth, alpha);
        }
      }
    }
    if (f.ink && this.ink.length && gv.view.hem) {
      let k = 0;
      for (const hem of gv.view.hem) {
        const m = world.get(hem.bone);
        if (!m) continue;
        for (const [hx, hy] of hem.pts) {
          const sp = this.ink[k++ % this.ink.length];
          const life = (t * 0.55 + k * 0.37) % 1;
          const a = Math.sin(life * Math.PI) * 0.55 * alpha;
          if (a < 0.02) continue;
          const drift = life * 26;
          const w = 34 + (k % 3) * 10;
          const h = (w * sp.h) / sp.w;
          const sway = 8 * Math.sin(t * 1.7 + k) - fr.wind * 2;
          this.drawQuad(m, hx - w / 2 + sway * life, hy + drift * 0.4, w, h, sp.tex, a);
        }
      }
    }
  }

  private ensureFbo() {
    const gl = this.gl;
    const { width: w, height: h } = this.canvas;
    if (this.fbo && this.fbo.w === w && this.fbo.h === h) return this.fbo;
    if (this.fbo) {
      gl.deleteFramebuffer(this.fbo.fb);
      gl.deleteTexture(this.fbo.tex);
    }
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.fbo = { fb, tex, w, h };
    return this.fbo;
  }

  /** paint every figure at time t (seconds) */
  render(figs: readonly Figure[], t: number, dpr: number) {
    const gl = this.gl;
    const t0 = performance.now();
    this.stats.verts = 0;
    this.stats.draws = 0;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // back to front by feet line
    for (const f of [...figs].sort((a, b) => a.y - b.y)) {
      const gv = this.views.get(f.view);
      if (!gv) continue;
      const k = f.from ? (t - f.from.t0) / TURN_S : 1;
      const old = f.from && k < 1 ? this.views.get(f.from.view) : undefined;
      // during a turn the body dips a little (a squash, as in 2D games) so the switch reads as a motion
      const dip = old ? 1 - 0.035 * Math.sin(Math.PI * k) : 1;
      const fig = { ...f, height: f.height * dip };
      this.drawView(gv, fig, t, dpr, 1);
      if (old) {
        const fb = this.ensureFbo();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb.fb);
        gl.clear(gl.COLOR_BUFFER_BIT);
        this.drawView(old, fig, t, dpr, 1);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.useProgram(this.wipe);
        gl.uniform2f(this.uw.u_res, this.canvas.width, this.canvas.height);
        gl.uniform3f(this.uw.u_place, 0, 0, 1);
        gl.uniform1i(this.uw.u_tex, 0);
        gl.uniform1f(this.uw.u_k, k);
        gl.uniform1f(this.uw.u_dir, f.from!.dir);
        const W = this.canvas.width;
        const H = this.canvas.height;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.quad.pos);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array([0, 0, W, 0, 0, H, W, H]));
        gl.bindVertexArray(this.quad.vao);
        gl.bindTexture(gl.TEXTURE_2D, fb.tex);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    }
    const ms = performance.now() - t0;
    this.stats.ms = this.stats.ms * 0.9 + ms * 0.1;
    this.frames++;
    const now = performance.now();
    if (!this.fpsT) this.fpsT = now;
    if (now - this.fpsT > 1000) {
      this.stats.fps = (this.frames * 1000) / (now - this.fpsT);
      this.frames = 0;
      this.fpsT = now;
    }
  }
}

/** the eyelid: the skin's colour, darker towards the lash line at the bottom, soft at the sides */
export function lidPicture(skin: [number, number, number]): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 40;
  const g = c.getContext('2d')!;
  const [r, gg, b] = skin;
  const grad = g.createLinearGradient(0, 0, 0, 40);
  grad.addColorStop(0, `rgba(${r},${gg},${b},0)`);
  grad.addColorStop(0.25, `rgb(${r},${gg},${b})`);
  grad.addColorStop(0.8, `rgb(${Math.round(r * 0.86)},${Math.round(gg * 0.8)},${Math.round(b * 0.8)})`);
  grad.addColorStop(1, `rgb(${Math.round(r * 0.86)},${Math.round(gg * 0.8)},${Math.round(b * 0.8)})`);
  g.fillStyle = grad;
  g.beginPath();
  g.ellipse(32, 14, 30, 26, 0, 0, Math.PI);
  g.lineTo(2, 0);
  g.fill();
  // the lash: a tapered painted stroke along the lid's edge
  g.strokeStyle = 'rgba(40,22,26,0.9)';
  g.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    g.lineWidth = 3.2 - i;
    g.beginPath();
    g.ellipse(32, 14 + i * 0.4, 27 - i * 3, 24, 0, 0.18 * Math.PI, 0.82 * Math.PI);
    g.stroke();
  }
  return c;
}

/** the open mouth: a deep warm shadow with a soft painted edge and a hint of the upper teeth */
export function mouthPicture(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 40;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 22, 2, 32, 20, 30);
  grad.addColorStop(0, 'rgb(70,18,24)');
  grad.addColorStop(0.7, 'rgb(96,30,36)');
  grad.addColorStop(1, 'rgba(120,48,50,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.ellipse(32, 20, 30, 18, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(236,226,220,0.7)';
  g.beginPath();
  g.ellipse(32, 6, 16, 4, 0, 0, Math.PI);
  g.fill();
  return c;
}

/** the shared painted body's skin tone (turn3; src/fit-front.json colours.skin) */
export const SHARED_SKIN: [number, number, number] = [245, 161.5, 116];

/** the start look's 9 robe colours as robe recolours (hue 0..1, saturation and value scales); 'red' = as painted */
export const ROBE_COLOURS: Record<string, { hue: number; sat: number; val: number } | null> = {
  red: null,
  cobalt: { hue: 0.6, sat: 0.95, val: 0.95 },
  teal: { hue: 0.49, sat: 0.9, val: 0.85 },
  green: { hue: 0.36, sat: 0.8, val: 0.8 },
  gold: { hue: 0.12, sat: 0.95, val: 1.1 },
  violet: { hue: 0.77, sat: 0.8, val: 0.9 },
  pink: { hue: 0.92, sat: 0.6, val: 1.15 },
  black: { hue: 0.0, sat: 0.15, val: 0.42 },
  white: { hue: 0.08, sat: 0.12, val: 1.6 },
};
