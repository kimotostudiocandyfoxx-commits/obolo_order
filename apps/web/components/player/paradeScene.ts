/**
 * 船のパレード v2 (client 2026-12-08: 「船が幻想的じゃない…もっとでかいいい感じに生成したGPTで生成した船…動きが少ない感じも
 * 安い感じの原因かも」). Each member's OWN big ship scene — the painted night-sea picture of their ship (masts, lanterns,
 * the aurora, the moon; them DJing on deck: lib/player/ship sceneOf, the same pictures the song player uses) — is the
 * hero, brought to life:
 *  - SceneGL: one WebGL quad paints the scene with a shader — the ship bobbing and rolling on the swell (a soft mask round
 *    the hull), the sea rippling and its reflections shimmering, the aurora swaying and lifting with the music, the
 *    lanterns flickering on the beat; between members a mist-and-light wipe while the old ship sails off past the camera.
 *  - probeScene: where this picture's moon and its brightest lights (lanterns, mast tips) are, read once from a tiny copy.
 *  - ShipFx: glints twinkling on those lights, magic motes trailing from the mast tips, spray at the bow.
 * A picture WebGL can't use (no WebGL, or a cross-origin picture without CORS) falls back to a plain <img> (the caller).
 */

/** the waterline of the scenes (fraction of the picture's height): the hull meets the sea here */
export const SHIP_WL = 0.725;
/** the ship's hull centre / half width on the scene (fractions of its width) */
export const SHIP_X = 0.5;
export const SHIP_HALF = 0.31;

export interface SceneBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * where the 9:16 scene goes on a W×H screen: upright it covers the screen (the overflow cut off); on a wide screen it
 * stands in the middle a little taller than the screen, its sides fading into the harbour behind
 */
export function sceneBox(W: number, H: number, wide: boolean): SceneBox {
  if (wide) {
    // a short screen (a phone turned sideways): taller than the screen, so the ship (0.15…0.78 of the picture) fills it
    const height = H * (H < 520 ? 1.42 : 1.04);
    const width = Math.min(W * 0.62, height * (9 / 16));
    return {
      left: (W - width) / 2,
      top: H < 520 ? H * 0.5 - height * 0.46 : (H - height) / 2,
      width,
      height,
    };
  }
  const width = Math.max(W, H * (9 / 16));
  const height = width * (16 / 9);
  return { left: (W - width) / 2, top: (H - height) / 2, width, height };
}

export interface Spot {
  /** fractions of the picture */
  x: number;
  y: number;
  c: [number, number, number];
  /** one of the highest lights (a mast tip): magic trails from here */
  top: boolean;
}

export interface Probe {
  moon: { x: number; y: number; r: number } | null;
  spots: Spot[];
}

/**
 * the moon (the largest pale blob in the sky) and up to `max` bright lights on the ship, from RGBA pixels of a small
 * copy of the scene (w×h)
 */
export function probeScene(
  data: Uint8ClampedArray | number[],
  w: number,
  h: number,
  max = 16,
): Probe {
  const at = (x: number, y: number) => (y * w + x) * 4;
  // the moon: pale, bright, unsaturated cells in the upper sky, the biggest connected group
  const pale = new Uint8Array(w * h);
  const skyB = Math.floor(h * 0.42);
  for (let y = 0; y < skyB; y++)
    for (let x = 0; x < w; x++) {
      const i = at(x, y);
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const mn = Math.min(r, g, b);
      const mx = Math.max(r, g, b);
      if (mn > 175 && mx - mn < 70) pale[y * w + x] = 1;
    }
  let best: { n: number; sx: number; sy: number } | null = null;
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let k = 0; k < w * h; k++) {
    if (!pale[k] || seen[k]) continue;
    let n = 0;
    let sx = 0;
    let sy = 0;
    stack.push(k);
    seen[k] = 1;
    while (stack.length) {
      const q = stack.pop()!;
      const qx = q % w;
      const qy = (q - qx) / w;
      n++;
      sx += qx;
      sy += qy;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = qx + dx;
        const ny = qy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const nk = ny * w + nx;
        if (pale[nk] && !seen[nk]) {
          seen[nk] = 1;
          stack.push(nk);
        }
      }
    }
    if (!best || n > best.n) best = { n, sx, sy };
  }
  const moon =
    best && best.n >= 6
      ? {
          x: (best.sx / best.n + 0.5) / w,
          y: (best.sy / best.n + 0.5) / h,
          r: Math.sqrt(best.n / Math.PI) / w,
        }
      : null;

  // the ship's lights: local maxima of brightness on the ship (warm or coloured, or very bright)
  const lum = (x: number, y: number) => {
    const i = at(x, y);
    return data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
  };
  const cand: {
    x: number;
    y: number;
    l: number;
    c: [number, number, number];
  }[] = [];
  const y0 = Math.floor(h * 0.12);
  const y1 = Math.floor(h * 0.72);
  const x0 = Math.floor(w * 0.12);
  const x1 = Math.ceil(w * 0.88);
  for (let y = Math.max(2, y0); y < Math.min(h - 2, y1); y++)
    for (let x = Math.max(2, x0); x < Math.min(w - 2, x1); x++) {
      const l = lum(x, y);
      if (l < 170) continue;
      const i = at(x, y);
      const sat =
        Math.max(data[i], data[i + 1], data[i + 2]) -
        Math.min(data[i], data[i + 1], data[i + 2]);
      if (sat < 40 && l < 215) continue;
      let peak = true;
      for (let dy = -2; dy <= 2 && peak; dy++)
        for (let dx = -2; dx <= 2; dx++)
          if ((dx || dy) && lum(x + dx, y + dy) > l) {
            peak = false;
            break;
          }
      if (peak) cand.push({ x, y, l, c: [data[i], data[i + 1], data[i + 2]] });
    }
  cand.sort((a, b) => b.l - a.l);
  const kept: { x: number; y: number; c: [number, number, number] }[] = [];
  // spaced out (in px of the small copy, the picture's aspect kept)
  const minD = w * 0.07;
  for (const c of cand) {
    if (kept.length >= max) break;
    if (
      moon &&
      Math.hypot(c.x / w - moon.x, ((c.y / h - moon.y) * h) / w) < moon.r * 1.6
    )
      continue;
    if (kept.every((k) => Math.hypot(k.x - c.x, k.y - c.y) >= minD))
      kept.push(c);
  }
  const byHeight = [...kept]
    .sort((a, b) => a.y - b.y)
    .slice(0, Math.min(4, kept.length));
  const spots = kept.map((k) => ({
    x: (k.x + 0.5) / w,
    y: (k.y + 0.5) / h,
    c: k.c,
    top: byHeight.includes(k),
  }));
  return { moon, spots };
}

/** probe a decoded picture (null when it can't be read: a cross-origin picture without CORS) */
export function probeImage(img: HTMLImageElement): Probe | null {
  try {
    const w = 72;
    const h = 128;
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const x = cv.getContext("2d", { willReadFrequently: true });
    if (!x) return null;
    x.drawImage(img, 0, 0, w, h);
    return probeScene(x.getImageData(0, 0, w, h).data, w, h);
  } catch {
    return null;
  }
}

const VERT = `
attribute vec2 aP;
void main(){ gl_Position = vec4(aP, 0.0, 1.0); }
`;

const FRAG = `
precision mediump float;
uniform sampler2D uA;
uniform sampler2D uB;
uniform vec4 uBox;      // the scene's box in device px: left, top, width, height (top-left origin)
uniform vec2 uRes;      // the canvas in device px
uniform float uT;
uniform float uBob;     // the ship's lift (fraction of the picture's height)
uniform float uRoll;    // radians
uniform float uE;       // the music's loudness 0..1
uniform float uP;       // the beat pulse 0..1
uniform float uMix;     // 0: the old scene, 1: the new
uniform float uZB;      // the old scene's zoom while it leaves
uniform vec2 uPanB;     // and its slide
uniform float uFeather; // the box's side fade (0: none)
uniform float uCalm;    // reduced motion: 1
uniform float uHasA;
uniform float uHasB;
const float WL = ${SHIP_WL.toFixed(3)};

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

vec3 scene(sampler2D tex, vec2 uv, float live){
  float mv = (1.0 - uCalm) * live;
  // the ship: a soft mask round the hull and rigging; it rolls about its waterline and lifts on the swell
  float m = smoothstep(0.06, 0.2, uv.y) * (1.0 - smoothstep(WL - 0.03, WL + 0.07, uv.y)) * (1.0 - smoothstep(0.33, 0.47, abs(uv.x - 0.5)));
  vec2 p = (uv - vec2(0.5, WL)) * vec2(0.5625, 1.0);
  float a = uRoll * m * mv;
  p = vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a));
  vec2 q = p / vec2(0.5625, 1.0) + vec2(0.5, WL);
  q.y += uBob * m * mv;
  // the sea: ripples running towards us, stronger nearer; the reflections shimmer with them
  float w = smoothstep(0.55, 0.98, uv.y) * (1.0 - m * 0.85);
  q.x += sin(uv.y * 95.0 - uT * 2.3 + sin(uv.x * 13.0 + uT * 0.9) * 1.6) * 0.0032 * w * mv;
  q.y += sin(uv.x * 38.0 + uT * 1.6 + uv.y * 20.0) * 0.0022 * w * mv;
  // the sky: the aurora sways
  float s = 1.0 - smoothstep(0.18, 0.46, uv.y);
  q.x += sin(uv.y * 11.0 + uT * 0.55) * 0.0045 * s * mv;
  q.y += sin(uv.x * 7.0 + uT * 0.4) * 0.002 * s * mv;
  vec3 c = texture2D(tex, clamp(q, vec2(0.001), vec2(0.999))).rgb;
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  // sparkles on the water's bright reflections
  float sp = smoothstep(0.55, 0.92, l) * w;
  float tw = 0.5 + 0.5 * sin(uT * 6.5 + uv.x * 70.0 + uv.y * 150.0);
  c += c * sp * tw * (0.25 + uE * 0.55 + uP * 0.25) * mv;
  // the ship's lanterns flicker and swell on the beat
  float lb = smoothstep(0.62, 0.92, l) * m;
  vec2 cell = floor(uv * vec2(36.0, 64.0));
  c *= 1.0 + lb * (0.1 * sin(uT * 8.0 + hash(cell) * 30.0) + uP * 0.22) * mv;
  // the aurora brightens with the music
  // (only the aurora's coloured light — the white moon and the stars stay as painted)
  float satc = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  float aur = s * smoothstep(0.08, 0.5, c.g - c.r * 0.6 + c.b * 0.3) * smoothstep(0.12, 0.35, satc);
  c += c * aur * (0.18 + uE * 0.35 + uP * 0.15) * mv;
  return c;
}

void main(){
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 uv = (px - uBox.xy) / uBox.zw;
  if (uv.y < 0.0 || uv.y > 1.0) { gl_FragColor = vec4(0.0); return; }
  float fa = uFeather > 0.0 ? smoothstep(0.0, uFeather, uv.x) * smoothstep(0.0, uFeather, 1.0 - uv.x) : 1.0;
  if (fa <= 0.0) { gl_FragColor = vec4(0.0); return; }
  vec3 col;
  float alpha = 1.0;
  if (uMix >= 1.0 || uHasB < 0.5) {
    col = scene(uA, uv, 1.0);
    alpha = uHasA * (uHasB < 0.5 ? clamp(uMix, 0.0, 1.0) : 1.0);
  } else {
    vec3 a = uHasA > 0.5 ? scene(uA, uv, 1.0) : vec3(0.0);
    // the old ship sails off past us: it slides and grows while the mist takes it
    vec2 ub = (uv - vec2(0.5, 0.55)) / uZB + vec2(0.5, 0.55) + uPanB;
    vec3 b = scene(uB, ub, 0.6);
    float n = noise(uv * vec2(3.2, 5.0) + vec2(uT * 0.25, -uT * 0.1)) * 0.65 + (1.0 - uv.y) * 0.35;
    float k = uCalm > 0.5 ? uMix : smoothstep(n - 0.16, n + 0.16, uMix * 1.32 - 0.16);
    if (uHasA < 0.5) { col = b; alpha = 1.0 - k; }
    else col = mix(b, a, k);
    // the light at the mist's edge
    float edge = 1.0 - abs(k * 2.0 - 1.0);
    col += edge * edge * vec3(0.7, 0.9, 1.0) * 0.55 * (1.0 - uCalm);
  }
  alpha *= fa;
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

export interface SceneDraw {
  /** css px */
  box: SceneBox;
  t: number;
  bob: number;
  roll: number;
  energy: number;
  pulse: number;
  mix: number;
  zB: number;
  panB: [number, number];
  feather: number;
  calm: boolean;
}

/** the scene painter: one quad, two pictures (the new one and, while it changes, the old one) */
export class SceneGL {
  private gl: WebGLRenderingContext;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private tex: [WebGLTexture | null, WebGLTexture | null] = [null, null];
  private has: [boolean, boolean] = [false, false];
  /** which texture unit holds the current scene */
  private curI = 0;
  private scale = 1;
  private cssW = 1;
  private cssH = 1;
  lost = false;

  private constructor(
    private cv: HTMLCanvasElement,
    gl: WebGLRenderingContext,
  ) {
    this.gl = gl;
  }

  static create(cv: HTMLCanvasElement): SceneGL | null {
    let gl: WebGLRenderingContext | null = null;
    try {
      gl = cv.getContext("webgl", {
        premultipliedAlpha: true,
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "high-performance",
      }) as WebGLRenderingContext | null;
    } catch {
      gl = null;
    }
    if (!gl) return null;
    const s = new SceneGL(cv, gl);
    return s.init() ? s : null;
  }

  private init(): boolean {
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const o = gl.createShader(type)!;
      gl.shaderSource(o, src);
      gl.compileShader(o);
      return gl.getShaderParameter(o, gl.COMPILE_STATUS) ? o : null;
    };
    const v = sh(gl.VERTEX_SHADER, VERT);
    const f = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!v || !f) return false;
    const p = gl.createProgram()!;
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return false;
    gl.useProgram(p);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const loc = gl.getAttribLocation(p, "aP");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const n of [
      "uA",
      "uB",
      "uBox",
      "uRes",
      "uT",
      "uBob",
      "uRoll",
      "uE",
      "uP",
      "uMix",
      "uZB",
      "uPanB",
      "uFeather",
      "uCalm",
      "uHasA",
      "uHasB",
    ])
      this.u[n] = gl.getUniformLocation(p, n);
    for (let i = 0; i < 2; i++) {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      this.tex[i] = t;
    }
    this.cv.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.lost = true;
    });
    return true;
  }

  /** the canvas at W×H css px, its pixels ≤ the budget (`scale` lowers it on a slow device) */
  resize(W: number, H: number, scale = this.scale) {
    this.scale = scale;
    this.cssW = W;
    this.cssH = H;
    const dpr =
      Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2.0e6 / (W * H))) *
      scale;
    this.cv.width = Math.max(2, Math.round(W * dpr));
    this.cv.height = Math.max(2, Math.round(H * dpr));
  }

  get pixelScale() {
    return this.scale;
  }

  /**
   * a new scene comes in: the current one becomes the old one; returns false when this picture can't be painted (no
   * CORS): the caller shows it as an <img> instead
   */
  push(img: HTMLImageElement | null): boolean {
    const gl = this.gl;
    const next = 1 - this.curI;
    this.has[next] = false;
    if (img) {
      try {
        // (an earlier, unrelated error would read as this upload failing)
        for (let i = 0; i < 8 && gl.getError() !== gl.NO_ERROR; i++);
        gl.activeTexture(gl.TEXTURE0 + next);
        gl.bindTexture(gl.TEXTURE_2D, this.tex[next]);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          img,
        );
        this.has[next] = gl.getError() === gl.NO_ERROR;
      } catch {
        this.has[next] = false;
      }
    }
    this.curI = next;
    return this.has[next];
  }

  draw(d: SceneDraw) {
    if (this.lost) return;
    const gl = this.gl;
    const k = this.cv.width / this.cssW;
    const ky = this.cv.height / this.cssH;
    gl.viewport(0, 0, this.cv.width, this.cv.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const u = this.u;
    gl.uniform1i(u.uA, this.curI);
    gl.uniform1i(u.uB, 1 - this.curI);
    gl.uniform4f(
      u.uBox,
      d.box.left * k,
      d.box.top * ky,
      d.box.width * k,
      d.box.height * ky,
    );
    gl.uniform2f(u.uRes, this.cv.width, this.cv.height);
    gl.uniform1f(u.uT, d.t % 1000);
    gl.uniform1f(u.uBob, d.bob);
    gl.uniform1f(u.uRoll, d.roll);
    gl.uniform1f(u.uE, d.energy);
    gl.uniform1f(u.uP, d.pulse);
    gl.uniform1f(u.uMix, d.mix);
    gl.uniform1f(u.uZB, d.zB);
    gl.uniform2f(u.uPanB, d.panB[0], d.panB[1]);
    gl.uniform1f(u.uFeather, d.feather);
    gl.uniform1f(u.uCalm, d.calm ? 1 : 0);
    gl.uniform1f(u.uHasA, this.has[this.curI] ? 1 : 0);
    gl.uniform1f(u.uHasB, this.has[1 - this.curI] ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  dispose() {
    try {
      this.gl.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      /* gone already */
    }
  }
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function dotSprite(c: [number, number, number], size = 48): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const x = cv.getContext("2d")!;
  const h = size / 2;
  const g = x.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},1)`);
  g.addColorStop(0.22, `rgba(${c[0]},${c[1]},${c[2]},0.6)`);
  g.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
  x.fillStyle = g;
  x.fillRect(0, 0, size, size);
  return cv;
}

/** a four-pointed star glint */
function starSprite(size = 64): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const x = cv.getContext("2d")!;
  const h = size / 2;
  x.globalCompositeOperation = "lighter";
  const ray = (ang: number) => {
    x.save();
    x.translate(h, h);
    x.rotate(ang);
    const g = x.createLinearGradient(-h, 0, h, 0);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.5, "rgba(255,255,255,0.95)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g;
    x.fillRect(-h, -size * 0.025, size, size * 0.05);
    x.restore();
  };
  ray(0);
  ray(Math.PI / 2);
  const g = x.createRadialGradient(h, h, 0, h, h, h * 0.4);
  g.addColorStop(0, "rgba(255,255,255,0.95)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, size, size);
  return cv;
}

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  r: number;
  own: boolean;
  g: number;
}

export interface ShipBeat {
  pulse: number;
  level: number;
  hit: boolean;
}

/**
 * what lives on the ship: twinkling glints on its lights, magic trailing from the mast tips, spray at the bow — drawn
 * onto the light's back canvas (over the scene) after the light, so no extra full-screen layer
 */
export class ShipFx {
  private spots: Spot[] = [];
  private spotDots: HTMLCanvasElement[] = [];
  private star = typeof document !== "undefined" ? starSprite() : null;
  private white =
    typeof document !== "undefined" ? dotSprite([235, 250, 255]) : null;
  private own: HTMLCanvasElement | null = null;
  private motes: Mote[] = [];
  private spray: Mote[] = [];
  private sprayT = 0;
  private trailT = 0;
  private phase: number[] = [];
  lite = false;
  bornAt = 0;

  constructor(private calm: boolean) {}

  setScene(spots: Spot[], colour: [number, number, number], t: number) {
    this.spots = spots;
    this.spotDots = spots.map((s) =>
      dotSprite(
        [
          Math.min(255, s.c[0] + 30),
          Math.min(255, s.c[1] + 30),
          Math.min(255, s.c[2] + 30),
        ],
        40,
      ),
    );
    this.phase = spots.map(() => rnd(0, 6.3));
    this.own = dotSprite(colour);
    this.motes.length = 0;
    this.bornAt = t;
  }

  /** `at` maps a picture point (fractions) to the screen, with the ship's bob and roll */
  frame(
    c: CanvasRenderingContext2D | null,
    dpr: number,
    t: number,
    dt: number,
    b: ShipBeat,
    at: (fx: number, fy: number) => { x: number; y: number },
    box: SceneBox,
    fade: number,
  ) {
    if (!c || fade <= 0.01) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalCompositeOperation = "lighter";
    const unit = box.width;
    // glints on the ship's lights: each twinkles in its own time, all flare on the beat
    for (let i = 0; i < this.spots.length; i++) {
      const s = this.spots[i];
      const p = at(s.x, s.y);
      const tw =
        0.5 + 0.5 * Math.sin(t * (1.6 + (i % 5) * 0.37) + this.phase[i]);
      const a = (0.22 + tw * 0.35 + b.pulse * 0.45) * fade;
      const r = unit * (0.018 + tw * 0.01 + b.pulse * 0.012);
      c.globalAlpha = Math.min(1, a);
      c.drawImage(this.spotDots[i], p.x - r * 2, p.y - r * 2, r * 4, r * 4);
      // now and then a star glint flashes on one
      const flash = Math.pow(
        Math.max(0, Math.sin(t * 0.9 + this.phase[i] * 3.1)),
        24,
      );
      if (this.star && (flash > 0.05 || (b.hit && i % 4 === 0)) && !this.calm) {
        const sr = unit * (0.05 + flash * 0.05 + (b.hit ? 0.03 : 0));
        c.globalAlpha = Math.min(1, (flash + (b.hit ? 0.5 : 0)) * fade);
        c.drawImage(this.star, p.x - sr, p.y - sr, sr * 2, sr * 2);
      }
    }
    if (this.calm) {
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
      return;
    }
    // magic trailing from the mast tips, drifting up and away in the member's colour (more in loud parts)
    this.trailT += dt * (3 + b.level * 9 + (b.hit ? 20 : 0));
    const tops = this.spots.filter((s) => s.top);
    const cap = this.lite ? 40 : 90;
    while (this.trailT > 1 && tops.length) {
      this.trailT -= 1;
      if (this.motes.length >= cap) continue;
      const s = tops[Math.floor(Math.random() * tops.length)];
      const p = at(s.x, s.y);
      this.motes.push({
        x: p.x + rnd(-4, 4),
        y: p.y + rnd(-4, 4),
        vx: rnd(-18, -4) * (unit / 400),
        vy: rnd(-28, -8) * (unit / 400),
        born: t,
        life: rnd(1.6, 3.2),
        r: rnd(1.2, 3),
        own: Math.random() < 0.7,
        g: 0,
      });
    }
    for (let i = this.motes.length - 1; i >= 0; i--) {
      const m = this.motes[i];
      const age = t - m.born;
      if (age > m.life) {
        this.motes.splice(i, 1);
        continue;
      }
      m.x += (m.vx + Math.sin(t * 2 + m.born * 7) * 10) * dt;
      m.y += m.vy * dt;
      const a = Math.sin((age / m.life) * Math.PI) * fade;
      const r = m.r * (unit / 400) * (3 + b.pulse * 1.6);
      c.globalAlpha = a;
      c.drawImage(
        m.own && this.own ? this.own : this.white!,
        m.x - r,
        m.y - r,
        r * 2,
        r * 2,
      );
    }
    // spray at the bow: a steady froth, a burst on the beat
    this.sprayT += dt * (14 + b.level * 14) + (b.hit ? 10 : 0);
    const scap = this.lite ? 60 : 130;
    while (this.sprayT > 1) {
      this.sprayT -= 1;
      if (this.spray.length >= scap) continue;
      const side = Math.random() < 0.5 ? -1 : 1;
      const fx = SHIP_X + side * rnd(0.02, SHIP_HALF * 0.85);
      const p = at(fx, SHIP_WL + rnd(-0.004, 0.012));
      const k = unit / 400;
      this.spray.push({
        x: p.x,
        y: p.y,
        vx: side * rnd(10, 60) * k,
        vy: -rnd(30, 95) * k * (1 - (Math.abs(fx - SHIP_X) / SHIP_HALF) * 0.5),
        born: t,
        life: rnd(0.5, 1.1),
        r: rnd(0.8, 2.2),
        own: false,
        g: 160 * k,
      });
    }
    for (let i = this.spray.length - 1; i >= 0; i--) {
      const m = this.spray[i];
      const age = t - m.born;
      if (age > m.life) {
        this.spray.splice(i, 1);
        continue;
      }
      m.vy += m.g * dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      const a = (1 - age / m.life) * 0.85 * fade;
      const r = m.r * (unit / 400) * 2.6;
      c.globalAlpha = a;
      c.drawImage(this.white!, m.x - r, m.y - r, r * 2, r * 2);
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
  }
}
