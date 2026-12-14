'use client';

import { useEffect, useRef } from 'react';
import type { AcStage } from '@/lib/acHome/stages';
import { screenCovered } from '@/lib/brush/covered';

/**
 * Client 2026-12-13 (ホームの動画はやめる — 読み込みが重い、読み込み後にぼやっと・カタっとなる): the home's motion is the
 * painting itself, redrawn in one WebGL canvas, never a video. The video loops were 640×960 over a 1440×2160 still (they
 * kept about 40% of the brush detail where they showed, so the picture went soft the moment they faded in). Here every
 * pixel is the painting's own, nudged a few pixels and cross-blended so it loops with no seam, inside the stage's flow
 * mask (public/ac/flow/<planet>.png, scripts/home-flow/masks.py):
 *  R — a slow drift along a gently curving flow (open sky, clouds, aurora), the stars twinkling;
 *  G — falling water (a two-phase flow straight down, each streak on its own beat);
 *  B — breathe (light shafts, sun and door glows): the light swells and settles, nothing is displaced;
 *  A — ripple, stored as 1 − ripple (wet floor, sea, ice): a small sideways ripple.
 * Client 2026-12-13 (川の揺らめきが川以外にもかかって歪む): the masks are drawn by hand per painting (round 2), so a planet,
 * a rail, a rock or a building never moves; only displacement channels (R, G, A) nudge pixels, and only inside them.
 * Reduced motion, no WebGL, a hidden tab: nothing drawn / paused (the painting under it is the same picture). About 30
 * frames a second at most, pixel ratio capped for phones, one canvas per home.
 */
type Flow = NonNullable<AcStage['flow']>;

const VS = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
const FS = `precision mediump float;
uniform sampler2D img;uniform sampler2D msk;
uniform vec2 res;uniform vec2 isz;uniform vec2 pos;uniform float t;
uniform vec2 dir;uniform float amp;uniform float per;uniform float tw;
uniform float famp;uniform float fper;uniform float samp;uniform float sspd;uniform float sw;
float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
 return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
vec4 two(vec2 uv,vec2 d,float pr,float ph){
 float p0=fract(t/pr+ph),p1=fract(t/pr+ph+0.5);
 vec4 c0=texture2D(img,uv-d*(p0-0.5));vec4 c1=texture2D(img,uv-d*(p1-0.5));
 return mix(c0,c1,clamp((abs(p0-0.5)*2.-0.5)*1.7+0.5,0.,1.));
}
void main(){
 vec2 fc=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);
 float s=max(res.x/isz.x,res.y/isz.y);vec2 dsz=isz*s;vec2 off=(res-dsz)*pos;
 vec2 uv=(fc-off)/dsz;
 if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.){gl_FragColor=vec4(0.);return;}
 vec4 mk=texture2D(msk,uv);
 vec3 m=mk.rgb;float rp=clamp((1.-mk.a)/.96,0.,1.);
 float wsum=m.r+m.g+m.b+rp;
 if(wsum<0.004){gl_FragColor=vec4(0.);return;}
 vec4 base=texture2D(img,uv);
 vec3 acc=vec3(0.);float wa=0.;
 if(m.r>0.004){
  vec2 q=uv*vec2(2.2,3.3);
  float a=(n(q+t*0.006)-0.5)*1.2;
  vec2 f=vec2(dir.x*cos(a)-dir.y*sin(a),dir.x*sin(a)+dir.y*cos(a))*(0.65+0.7*n(q*1.7+11.));
  // client 2026-12-13 (ホーム第3弾：空が動かない): a slow swirl on top — the sky's brush strokes churning in place like a
  // Van Gogh sky: a curl of a noise field that flows on (never resets, so nothing ghosts), bounded to sw px, eased in
  // from the first frame (t = 0 moves nothing)
  vec2 qs=uv*vec2(2.6,3.9)+vec2(t*.11,-t*.07);float e=.02;
  vec2 cu=vec2(n(qs+vec2(0,e))-n(qs-vec2(0,e)),-(n(qs+vec2(e,0))-n(qs-vec2(e,0))))/(2.*e);
  vec2 qs2=uv*vec2(5.5,8.)+vec2(-t*.09,t*.13)+4.;
  cu+=.5*vec2(n(qs2+vec2(0,e))-n(qs2-vec2(0,e)),-(n(qs2+vec2(e,0))-n(qs2-vec2(e,0))))/(2.*e);
  vec2 swd=cu*.45*sw*smoothstep(0.,3.,t)*m.r/isz;
  vec4 c=two(uv+swd,f*amp*m.r/isz,per,n(uv*vec2(5.,7.5)+3.));
  // the stars: small bright points on the dark sky twinkle, each on its own slow beat
  vec2 px=1.5/isz;
  float l=dot(c.rgb,vec3(.299,.587,.114));
  float ln=(dot(texture2D(img,uv+vec2(px.x,0)).rgb,vec3(.33))+dot(texture2D(img,uv-vec2(px.x,0)).rgb,vec3(.33))
   +dot(texture2D(img,uv+vec2(0,px.y)).rgb,vec3(.33))+dot(texture2D(img,uv-vec2(0,px.y)).rgb,vec3(.33)))*.25;
  float star=smoothstep(.10,.24,l-ln)*smoothstep(.45,.7,l);
  vec2 cell=floor(uv*isz/3.);
  c.rgb*=1.+tw*star*sin(t*(1.1+2.3*h(cell))+6.283*h(cell+7.));
  acc+=c.rgb*m.r;wa+=m.r;
 }
 if(m.g>0.004){
  // falling water: each column on its own speed, a slight sideways wander
  float col=n(vec2(uv.x*isz.x/6.,1.7));
  vec2 d=vec2((n(vec2(uv.x*40.,t*.3))-.5)*.15,1.)*famp*(0.7+0.6*col)/isz;
  vec4 c=two(uv,d,fper*(0.8+0.4*col),col);
  acc+=c.rgb*m.g;wa+=m.g;
 }
 if(m.b>0.004){
  // breathe: the painted light swells and settles on its own slow beat (no pixel moves)
  float l=dot(base.rgb,vec3(.299,.587,.114));
  vec3 c=base.rgb*(1.+0.11*smoothstep(.45,.9,l)*(0.5+0.5*sin(t*.55+uv.x*4.+uv.y*2.5)));
  acc+=c*m.b;wa+=m.b;
 }
 if(rp>0.004){
  // a ripple: a soft sideways shift, rows on their own phase, slower and smaller far away (up the floor)
  float row=uv.y*isz.y;
  float near=smoothstep(.55,1.,uv.y)*.7+.3;
  float rip=sin(row*0.11+t*sspd+n(vec2(uv.x*3.,row*.02))*6.283)*0.6+sin(row*0.043-t*sspd*0.7)*0.4;
  vec4 c=texture2D(img,uv+vec2(rip*samp*near*rp/isz.x,0.));
  float l=dot(c.rgb,vec3(.299,.587,.114));
  c.rgb*=1.+0.05*smoothstep(.55,.9,l)*sin(t*.9+uv.x*5.+uv.y*3.);
  acc+=c.rgb*rp;wa+=rp;
 }
 vec3 col=acc/max(wa,1e-4);
 float a=clamp(wsum,0.,1.);
 gl_FragColor=vec4(mix(base.rgb,col,1.)*a,a);
}`;

export function AcStageFlow({ stage, pos, flow }: { stage: AcStage; pos: [number, number]; flow: Flow }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const posRef = useRef(pos);
  posRef.current = pos;
  const key = JSON.stringify(flow);
  useEffect(() => {
    const canvas = cv.current;
    if (!canvas) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const q = new URLSearchParams(window.location.search);
    if (q.get('acflow') === 'off' || q.get('acsky') === 'off') return;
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
      const tx = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tx);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      // the flow mask keeps its RGB as drawn (its alpha is a fourth channel, not coverage)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, unit === 1 ? gl.NONE : gl.BROWSER_DEFAULT_WEBGL);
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
    const d = flow.drift ?? { dir: 0, amp: 0, period: 20, twinkle: 0 };
    Promise.all([load(stage.src), load(flow.mask)])
      .then(([img, msk]) => {
        if (dead) return;
        tex(0, img);
        tex(1, msk);
        gl.uniform1i(U('img'), 0);
        gl.uniform1i(U('msk'), 1);
        gl.uniform2f(U('isz'), img.naturalWidth, img.naturalHeight);
        gl.uniform2f(U('dir'), Math.cos(d.dir), Math.sin(d.dir));
        gl.uniform1f(U('amp'), d.amp);
        gl.uniform1f(U('per'), d.period);
        gl.uniform1f(U('tw'), d.twinkle);
        gl.uniform1f(U('famp'), flow.fall?.amp ?? 0);
        gl.uniform1f(U('fper'), flow.fall?.period ?? 2.4);
        gl.uniform1f(U('samp'), flow.shimmer?.amp ?? 0);
        gl.uniform1f(U('sspd'), flow.shimmer?.speed ?? 0.6);
        gl.uniform1f(U('sw'), q.get('acswirl') === 'off' ? 0 : d.swirl ?? 18);
        gl.clearColor(0, 0, 0, 0);
        // client 2026-12-13 (カタつかない): on a slow device the painting's motion drops to a softer resolution and 20 frames a
        // second before anything stutters (the frame time is watched while it runs)
        let avg = 16.7;
        let prevRaf = 0;
        let slow = false;
        const frame = (now: number) => {
          raf = requestAnimationFrame(frame);
          if (prevRaf && !document.hidden) avg = avg * 0.95 + Math.min(120, now - prevRaf) * 0.05;
          prevRaf = now;
          if (!slow && avg > 30) slow = true;
          else if (slow && avg < 19) slow = false;
          if (document.hidden || screenCovered(canvas) || now - last < (slow ? 66 : 41)) return; // 24 fps (15 when slow): the motion is slow, so it reads as smooth
          last = now;
          const dpr = Math.min(window.devicePixelRatio || 1, 1.5) * (slow ? 0.6 : 1);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage.src, key]);
  // no fade: the first frame drawn is the painting itself (t = 0 nudges nothing), so it appears with no jump
  return <canvas ref={cv} aria-hidden data-testid="ac-stage-flow" className="pointer-events-none absolute inset-0 h-full w-full" style={{ opacity: 0 }} />;
}
