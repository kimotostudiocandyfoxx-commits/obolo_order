/**
 * The slime kororins' renderer: every kororin of a home is one bent grid (slime.ts slimeMesh) cut from one atlas,
 * with a soft ground shadow each — all in ONE draw call (30 on Saturn's home: 30 × 96 small triangles).
 * WebGL 1 is enough (premultiplied alpha, no extensions). No WebGL: `ok` is false and the caller shows plain pictures.
 */
import { GRID_VERTS, GRID_X, GRID_Y, slimeMesh, STILL, type SlimePose } from './slime';

/** a rectangle in the atlas, in pixels */
export type Cell = [x: number, y: number, w: number, h: number];

export interface SlimeItem {
  /** the ground point under the kororin (CSS px in the canvas) and the picture's height on screen */
  x: number;
  y: number;
  height: number;
  /** the picture's width for its height */
  aspect: number;
  cell: Cell;
  /** the slime's pose, or the old motion's plain scales (the side-by-side) */
  pose?: SlimePose;
  old?: { y: number; sx: number; sy: number };
  /** where the ball ends and the hood starts (0..1 of the height) */
  body?: number;
  /** the picture's feet in the cell: how far above the cell's bottom the ball stands (0..1), so the squash stays on the ground */
  foot?: number;
  alpha?: number;
}

const VS = `attribute vec2 p;attribute vec2 t;attribute float a;uniform vec2 r;varying vec2 v;varying float o;
void main(){v=t;o=a;gl_Position=vec4(p.x/r.x*2.-1.,1.-p.y/r.y*2.,0.,1.);}`;
const FS = `precision mediump float;uniform sampler2D s;varying vec2 v;varying float o;void main(){gl_FragColor=texture2D(s,v)*o;}`;

/** floats per vertex: x, y, u, v, alpha */
const STRIDE = 5;
const QUAD_VERTS = 4;
const VERTS_EACH = GRID_VERTS + QUAD_VERTS;
const TRIS_EACH = GRID_X * GRID_Y * 2 + 2;

export class SlimeBatch {
  readonly ok: boolean;
  private gl: WebGLRenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private vbo: WebGLBuffer | null = null;
  private ibo: WebGLBuffer | null = null;
  private tex: WebGLTexture | null = null;
  private data = new Float32Array(0);
  private cap = 0;
  private aw = 1;
  private ah = 1;
  private shadow: Cell = [0, 0, 1, 1];
  private mesh = new Float32Array(GRID_VERTS * 2);
  /** the last frame's draw calls and triangles (the lab's readout) */
  draws = 0;
  tris = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = (canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false }) as WebGLRenderingContext | null) ?? null;
    this.gl = gl;
    if (!gl) {
      this.ok = false;
      return;
    }
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    this.ok = !!gl.getProgramParameter(prog, gl.LINK_STATUS);
    this.prog = prog;
    this.vbo = gl.createBuffer();
    this.ibo = gl.createBuffer();
    this.tex = gl.createTexture();
  }

  /** the atlas (a canvas or picture) and the soft shadow's cell in it */
  setAtlas(src: TexImageSource, width: number, height: number, shadow: Cell) {
    const gl = this.gl;
    if (!gl || !this.ok) return;
    this.aw = width;
    this.ah = height;
    this.shadow = shadow;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private grow(n: number) {
    const gl = this.gl!;
    if (n <= this.cap) return;
    this.cap = Math.max(n, this.cap * 2, 8);
    this.data = new Float32Array(this.cap * VERTS_EACH * STRIDE);
    // the indices never change: per kororin its shadow quad, then its grid
    const idx = new Uint16Array(this.cap * TRIS_EACH * 3);
    let o = 0;
    for (let k = 0; k < this.cap; k++) {
      const b = k * VERTS_EACH;
      idx[o++] = b; idx[o++] = b + 1; idx[o++] = b + 2; idx[o++] = b + 2; idx[o++] = b + 1; idx[o++] = b + 3;
      const g = b + QUAD_VERTS;
      for (let j = 0; j < GRID_Y; j++)
        for (let i = 0; i < GRID_X; i++) {
          const a = g + j * (GRID_X + 1) + i;
          const c = a + GRID_X + 1;
          idx[o++] = a; idx[o++] = a + 1; idx[o++] = c; idx[o++] = c; idx[o++] = a + 1; idx[o++] = c + 1;
        }
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  }

  /** draw the kororins (far ones first: sort by `y` before); `dpr` the canvas' pixels per CSS px */
  draw(items: readonly SlimeItem[], dpr: number) {
    const gl = this.gl;
    if (!gl || !this.ok) return;
    const n = Math.min(items.length, 400);
    this.grow(n);
    const d = this.data;
    const [sx0, sy0, sw, sh] = this.shadow;
    let o = 0;
    const put = (x: number, y: number, u: number, v: number, a: number) => {
      d[o++] = x * dpr; d[o++] = y * dpr; d[o++] = u / this.aw; d[o++] = v / this.ah; d[o++] = a;
    };
    for (let k = 0; k < n; k++) {
      const it = items[k];
      const h = it.height;
      const w = h * it.aspect;
      const al = it.alpha ?? 1;
      const foot = (it.foot ?? 0) * h;
      const lift = it.pose ? it.pose.y : (it.old?.y ?? 0);
      const squash = it.pose ? it.pose.s : (it.old ? it.old.sy - 1 : 0);
      // the shadow: wider when squashed, smaller and paler in the air
      const air = Math.min(1, lift * 2.2);
      const swd = w * 0.42 * (1 + Math.max(0, -squash) * 0.8) * (1 - air * 0.45);
      const shh = swd * 0.26;
      const sa = al * 0.5 * (1 - air * 0.6);
      const gx = it.x + (it.pose ? it.pose.x * w : 0);
      put(gx - swd, it.y - shh, sx0, sy0, sa);
      put(gx + swd, it.y - shh, sx0 + sw, sy0, sa);
      put(gx - swd, it.y + shh, sx0, sy0 + sh, sa);
      put(gx + swd, it.y + shh, sx0 + sw, sy0 + sh, sa);
      // the body: the slime's bent grid, or the old plain scales
      const [cx, cy, cw, ch] = it.cell;
      if (it.old) {
        const p = this.mesh;
        let q = 0;
        for (let j = 0; j <= GRID_Y; j++)
          for (let i = 0; i <= GRID_X; i++) {
            p[q++] = (i / GRID_X - 0.5) * w * it.old.sx;
            p[q++] = (j / GRID_Y) * h * it.old.sy + it.old.y * h;
          }
      } else slimeMesh(it.pose ?? STILL, w, h, this.mesh, it.body ?? 0.74);
      const m = this.mesh;
      let q = 0;
      for (let j = 0; j <= GRID_Y; j++)
        for (let i = 0; i <= GRID_X; i++) {
          const mx = m[q++];
          const my = m[q++];
          put(it.x + mx, it.y + foot - my, cx + (i / GRID_X) * cw, cy + ch - (j / GRID_Y) * ch, al);
        }
    }
    const cv = this.canvas;
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, d.subarray(0, n * VERTS_EACH * STRIDE), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    const B = STRIDE * 4;
    const pa = gl.getAttribLocation(this.prog!, 'p');
    const ta = gl.getAttribLocation(this.prog!, 't');
    const aa = gl.getAttribLocation(this.prog!, 'a');
    gl.enableVertexAttribArray(pa);
    gl.vertexAttribPointer(pa, 2, gl.FLOAT, false, B, 0);
    gl.enableVertexAttribArray(ta);
    gl.vertexAttribPointer(ta, 2, gl.FLOAT, false, B, 8);
    gl.enableVertexAttribArray(aa);
    gl.vertexAttribPointer(aa, 1, gl.FLOAT, false, B, 16);
    gl.uniform2f(gl.getUniformLocation(this.prog!, 'r'), cv.width, cv.height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(gl.getUniformLocation(this.prog!, 's'), 0);
    gl.drawElements(gl.TRIANGLES, n * TRIS_EACH * 3, gl.UNSIGNED_SHORT, 0);
    this.draws = 1;
    this.tris = n * TRIS_EACH;
  }

  dispose() {
    const gl = this.gl;
    if (!gl) return;
    gl.deleteBuffer(this.vbo);
    gl.deleteBuffer(this.ibo);
    gl.deleteTexture(this.tex);
    if (this.prog) gl.deleteProgram(this.prog);
  }
}

/** a soft round shadow drawn into an atlas cell (dark plum ink, not black) */
export function drawShadow(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const grd = g.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, w / 2);
  grd.addColorStop(0, 'rgba(38,22,48,0.75)');
  grd.addColorStop(0.6, 'rgba(38,22,48,0.4)');
  grd.addColorStop(1, 'rgba(38,22,48,0)');
  g.save();
  g.translate(x + w / 2, y + h / 2);
  g.scale(1, h / w);
  g.translate(-(x + w / 2), -(y + h / 2));
  g.fillStyle = grd;
  g.fillRect(x, y + h / 2 - w / 2, w, w);
  g.restore();
}
