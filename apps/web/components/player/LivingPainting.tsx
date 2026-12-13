'use client';

/**
 * client 2026-12-13 — the "living painting": the Mars trip's painted key frame itself flies forward, so every pixel on screen
 * is the original brushwork (a video model smooths the strokes into CG within ~3 s). A depth map per painting drives a
 * constant-speed forward dolly toward the vanishing point: near rock grows and slides out past the edges faster than the far
 * canyon (true parallax), with a slight sway. When one painting's travel is used up, a brush sweep covers the screen and the
 * next painting (painted further along the same canyon) takes over. One WebGL quad, one draw per frame: cheap on iPhone.
 * Reduced motion: the painting stands still. WebGL missing: a plain <img>.
 */
import { useEffect, useRef, useState } from 'react';
import { BrushSweep } from '@/components/brush';

export interface LivingFrame {
  /** the painting (web path) */
  src: string;
  /** its depth map (white = near), same framing */
  depth: string;
  /** the vanishing point in the painting, 0–1 */
  vanish: [number, number];
}

const VERT = `attribute vec2 p; varying vec2 v; void main(){ v = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
const FRAG = `precision highp float;
varying vec2 v;
uniform sampler2D img; uniform sampler2D dep;
uniform vec2 vp; uniform float camZ; uniform vec2 fit; uniform vec2 sway;
const float NEAR = 1.0; const float FAR = 9.0;
void main(){
  vec2 t = vec2(0.5) + (vec2(v.x, 1.0 - v.y) - vec2(0.5)) * fit;
  vec2 c = vp + sway;
  vec2 s = t;
  for (int i = 0; i < 6; i++) {
    float d = texture2D(dep, s).r;
    float D = mix(FAR, NEAR, d);
    float k = D / (D - camZ);
    s = c + (t - c) / k;
  }
  gl_FragColor = texture2D(img, clamp(s, 0.0, 1.0));
}`;

function load(src: string) {
  return new Promise<HTMLImageElement>((ok, no) => {
    const i = new Image();
    i.crossOrigin = 'anonymous';
    i.onload = () => ok(i);
    i.onerror = no;
    i.src = src;
  });
}

export function LivingPainting({ frames, segMs = 9000, travel = 0.55, paused = false }: { frames: LivingFrame[]; segMs?: number; travel?: number; paused?: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [idx, setIdx] = useState(0);
  const [sweep, setSweep] = useState(0);
  const [fallback, setFallback] = useState(false);
  const state = useRef({ idx: 0, t0: 0, swept: false, pausedAt: 0 });
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const reduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    const cvs = cv.current;
    if (!cvs) return;
    const ctx = cvs.getContext('webgl', { antialias: false, premultipliedAlpha: false });
    if (!ctx) return setFallback(true);
    const c: HTMLCanvasElement = cvs;
    const gl: WebGLRenderingContext = ctx;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return setFallback(true);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(prog, n);
    const tex = (unit: number, im: HTMLImageElement) => {
      const t = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
      return t;
    };
    gl.uniform1i(u('img'), 0);
    gl.uniform1i(u('dep'), 1);
    let dead = false;
    let raf = 0;
    const loaded: { img: HTMLImageElement; dep: HTMLImageElement }[] = [];
    let aspect = 2 / 3;
    let shown = -1;
    const bind = (i: number) => {
      const f = loaded[i];
      if (!f) return false;
      tex(0, f.img);
      tex(1, f.dep);
      aspect = f.img.naturalWidth / f.img.naturalHeight;
      shown = i;
      return true;
    };
    (async () => {
      try {
        for (const f of frames) {
          const [img, dep] = await Promise.all([load(f.src), load(f.depth)]);
          if (dead) return;
          loaded.push({ img, dep });
          if (loaded.length === 1) {
            bind(0);
            state.current.t0 = performance.now();
            raf = requestAnimationFrame(draw);
          }
        }
      } catch {
        if (!dead && !loaded.length) setFallback(true);
      }
    })();
    function draw(now: number) {
      if (dead) return;
      const st = state.current;
      if (pausedRef.current) {
        if (!st.pausedAt) st.pausedAt = now;
        raf = requestAnimationFrame(draw);
        return;
      }
      if (st.pausedAt) {
        st.t0 += now - st.pausedAt;
        st.pausedAt = 0;
      }
      if (st.idx !== shown && !bind(st.idx)) {
        raf = requestAnimationFrame(draw);
        return;
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(c.clientWidth * dpr);
      const h = Math.round(c.clientHeight * dpr);
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      gl.viewport(0, 0, w, h);
      const view = w / h;
      // cover-fit the painting into the screen
      gl.uniform2f(u('fit'), view < aspect ? view / aspect : 1, view < aspect ? 1 : aspect / view);
      const f = frames[st.idx];
      gl.uniform2f(u('vp'), f.vanish[0], f.vanish[1]);
      const k = reduced ? 0 : Math.min(1, (now - st.t0) / segMs);
      gl.uniform1f(u('camZ'), k * travel);
      const ts = (now - st.t0) / 1000;
      gl.uniform2f(u('sway'), reduced ? 0 : Math.sin(ts * 0.45) * 0.006, reduced ? 0 : Math.sin(ts * 0.31 + 1) * 0.004);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      // the travel used up: a brush sweep covers the screen and the next painting takes over
      if (!reduced && frames.length > 1 && k > 0.9 && !st.swept) {
        st.swept = true;
        setSweep((n) => n + 1);
      }
      raf = requestAnimationFrame(draw);
    }
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
    };
  }, [frames, segMs, travel, reduced]);

  const next = () => {
    const st = state.current;
    st.idx = (st.idx + 1) % frames.length;
    st.t0 = performance.now();
    st.swept = false;
    setIdx(st.idx);
  };

  if (fallback) return <img src={frames[idx]?.src} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />;
  return (
    <>
      <canvas ref={cv} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />
      <BrushSweep run={sweep} planet="mars" ms={1100} onCovered={next} zIndex={6} />
    </>
  );
}
