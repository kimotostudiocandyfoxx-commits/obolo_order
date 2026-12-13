'use client';

import { useEffect, useRef } from 'react';
import type { AcStage } from '@/lib/acHome/stages';

/**
 * Client 2026-12-13 (夜空・雲がゆっくりじわっと動く — the painting's own sky drifting as if time passes, the brush touch
 * kept exactly): the still itself, redrawn in WebGL over the sky only (the stage's `sky.mask`, soft edges, the planet,
 * spires and Earth left out), with a slow two-phase flow-map drift — every pixel is the painting's own, only nudged a few
 * pixels along a gently curving flow and cross-blended so it loops forever with no seam — and the stars twinkling.
 * Sits over the cinemagraph (the water and light loop stays below). Reduced motion, no WebGL, a hidden tab: nothing drawn
 * / paused; about 30 frames a second at most (a slow sky does not need more), pixel ratio capped for phones.
 */
type Sky = NonNullable<AcStage['sky']>;

const VS = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
const FS = `precision mediump float;
uniform sampler2D img;uniform sampler2D msk;
uniform vec2 res;uniform vec2 isz;uniform vec2 pos;uniform float t;
uniform vec2 dir;uniform float amp;uniform float per;uniform float tw;
float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
 return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){
 vec2 fc=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);
 float s=max(res.x/isz.x,res.y/isz.y);vec2 dsz=isz*s;vec2 off=(res-dsz)*pos;
 vec2 uv=(fc-off)/dsz;
 if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.){gl_FragColor=vec4(0.);return;}
 float m=texture2D(msk,uv).r;
 if(m<0.004){gl_FragColor=vec4(0.);return;}
 // a gently curving flow (the clouds bend and change shape as they go), slower in some places than others
 vec2 q=uv*vec2(2.2,3.3);
 float a=(n(q+t*0.006)-0.5)*1.2;
 vec2 f=vec2(dir.x*cos(a)-dir.y*sin(a),dir.x*sin(a)+dir.y*cos(a))*(0.65+0.7*n(q*1.7+11.));
 // two phases half a cycle apart, each region on its own beat (no global softening pulse), the blend kept short
 float ph=n(uv*vec2(5.,7.5)+3.);
 float p0=fract(t/per+ph),p1=fract(t/per+ph+0.5);
 vec2 d=f*amp*m/isz;
 vec4 c0=texture2D(img,uv-d*(p0-0.5));vec4 c1=texture2D(img,uv-d*(p1-0.5));
 vec4 c=mix(c0,c1,clamp((abs(p0-0.5)*2.-0.5)*1.7+0.5,0.,1.));
 // the stars: small bright points on the dark sky twinkle (each on its own slow beat)
 vec2 px=1.5/isz;
 float l=dot(c.rgb,vec3(.299,.587,.114));
 float ln=(dot(texture2D(img,uv+vec2(px.x,0)).rgb,vec3(.33))+dot(texture2D(img,uv-vec2(px.x,0)).rgb,vec3(.33))
  +dot(texture2D(img,uv+vec2(0,px.y)).rgb,vec3(.33))+dot(texture2D(img,uv-vec2(0,px.y)).rgb,vec3(.33)))*.25;
 float star=smoothstep(.10,.24,l-ln)*smoothstep(.45,.7,l);
 float beat=sin(t*(1.1+2.3*h(floor(uv*isz/3.)))+6.283*h(floor(uv*isz/3.)+7.));
 c.rgb*=1.+tw*star*beat;
 gl_FragColor=vec4(c.rgb*m,m);
}`;

export function AcSkyDrift({ stage, pos, sky }: { stage: AcStage; pos: [number, number]; sky: Sky }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const posRef = useRef(pos);
  posRef.current = pos;
  useEffect(() => {
    const canvas = cv.current;
    if (!canvas) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (new URLSearchParams(window.location.search).get('acsky') === 'off') return;
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) return;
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
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = (k: string) => gl.getUniformLocation(prog, k);
    const tex = (unit: number, img: HTMLImageElement) => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    };
    const load = (src: string) =>
      new Promise<HTMLImageElement>((ok, no) => {
        const i = new Image();
        i.decoding = 'async';
        i.onload = () => ok(i);
        i.onerror = no;
        i.src = src;
      });
    let raf = 0;
    let dead = false;
    let last = 0;
    const t0 = performance.now();
    Promise.all([load(stage.src), load(sky.mask)])
      .then(([img, msk]) => {
        if (dead) return;
        tex(0, img);
        tex(1, msk);
        gl.uniform1i(U('img'), 0);
        gl.uniform1i(U('msk'), 1);
        gl.uniform2f(U('isz'), img.naturalWidth, img.naturalHeight);
        gl.uniform2f(U('dir'), Math.cos(sky.dir), Math.sin(sky.dir));
        gl.uniform1f(U('amp'), sky.amp);
        gl.uniform1f(U('per'), sky.period);
        gl.uniform1f(U('tw'), sky.twinkle);
        gl.clearColor(0, 0, 0, 0);
        const frame = (now: number) => {
          raf = requestAnimationFrame(frame);
          if (document.hidden || now - last < 33) return;
          last = now;
          const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
          const w = Math.round(canvas.clientWidth * dpr);
          const h = Math.round(canvas.clientHeight * dpr);
          if (!w || !h) return;
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
            gl.viewport(0, 0, w, h);
          }
          gl.uniform2f(U('res'), w, h);
          gl.uniform2f(U('pos'), posRef.current[0], posRef.current[1]);
          gl.uniform1f(U('t'), (now - t0) / 1000);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          if (canvas.style.opacity !== '1') canvas.style.opacity = '1';
        };
        raf = requestAnimationFrame(frame);
      })
      .catch(() => {});
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
    };
  }, [stage.src, sky.mask, sky.dir, sky.amp, sky.period, sky.twinkle]);
  return (
    <canvas
      ref={cv}
      aria-hidden
      data-testid="ac-sky-drift"
      className="pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-1000"
      style={{ opacity: 0 }}
    />
  );
}
