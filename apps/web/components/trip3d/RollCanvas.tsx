'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { BEND, bendCompile } from '@/lib/trip3d/bend';
import { bendPoint, flightRadius } from '@/lib/trip3d/lens';
import { BL_ABSORB, BL_BACK, BL_OUT, FINALE_BURST, step, visitLandmarks, type TripInput, type TripState } from '@/lib/trip3d/engine';
import { CameraFollow } from '@/lib/trip3d/follow';
import { RING_LIFT, TERRAIN_GLSL, cellFeatures, groundH, type Mound, type RingPad } from '@/lib/trip3d/roll';
import { creatureAt, type Creature, type Decor } from '@/lib/trip3d/world';
import { LENS_FLIGHT_MAX, type TripSkin } from '@/lib/trip3d/skins';
import { PauseWhenHidden, SWIRL_INK, makeDab, useTextures, type TripView } from './TripCanvas';
import { TINTS, loadKororinAssets, makeKororins, type KororinAssets, type KororinCrowd } from './kororinCrowd';

/**
 * The Saturn trip's 3D view (client 2026-12-16; design/spec/trip-engine.md "Saturn"). The same shared engine as Jupiter, in its
 * rolling mode (lib/trip3d/roll.ts): you are your own kororin on the small planet of Saturn's rings. Painted look, no glow:
 * unlit shaders, flat painted shading, ink outlines and ink dabs. The ground is one shader that evaluates the engine's own terrain
 * function (so what you see is what you roll on) and is bent onto the tiny planet by the shared bend.
 */

const INK = ['#3a2f6b', '#6a5acd', '#d46a8a', '#e8b04a', '#7fc8b2'];
const smooth = (a: number, b: number, v: number) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const NSLOT_HI = 12;
const NSLOT_LO = 8;
const PCAP = 96;

/** the ground: painted tiles (code-drawn stand-ins until the painted ones arrive) */
function makeGroundCode(kind: 0 | 1): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  let seed = 5 + kind * 17;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const base = kind ? ['#b9a6d0', '#a897c4', '#cdb8d6', '#e2b9c6', '#9fb7cf'] : ['#f0d6e2', '#e8c9dc', '#f5e3d0', '#d9c6ea', '#f3dcb0'];
  g.fillStyle = base[0];
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 120; i++) {
    const x = r() * S, y = r() * S, rad = 26 + r() * 60;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, base[Math.floor(r() * base.length)] + 'bb');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 1400; i++) {
    g.save();
    g.translate(r() * S, r() * S);
    g.rotate(r() * Math.PI * 2);
    g.fillStyle = base[Math.floor(r() * base.length)] + (r() < 0.5 ? 'dd' : '88');
    g.beginPath();
    g.ellipse(0, 0, 2 + r() * 7, 1.2 + r() * 3, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** a boost ring painted in ink: a hoop of brush strokes in gold and rose (no glow) */
function makeRingTex(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const cols = ['#e8b04a', '#d46a8a', '#6a5acd', '#f3d98a'];
  g.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    g.strokeStyle = cols[k];
    g.lineWidth = 22 - k * 4;
    g.beginPath();
    g.arc(S / 2 + (k - 1.5) * 1.5, S / 2, 100 - k * 4, k * 0.4, Math.PI * 2 + k * 0.4 - 0.5);
    g.stroke();
  }
  g.strokeStyle = '#2d2457';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(S / 2, S / 2, 113, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.arc(S / 2, S / 2, 86, 0, Math.PI * 2);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const GLSL_BEND = /* glsl */ `
uniform vec3 uBendC; uniform float uBendR;
vec4 bendWorld(vec4 wp) {
  vec2 rel = wp.xz - uBendC.xz;
  float d = length(rel);
  if (d > 1e-5) { float a = d / uBendR; float rr = uBendR + wp.y; wp.xz = uBendC.xz + rel * (rr * sin(a) / d); wp.y = rr * cos(a) - uBendR; }
  return wp;
}
`;
const GROUND_VS = (mound: boolean) => /* glsl */ `
${GLSL_BEND}
${TERRAIN_GLSL}
uniform vec2 uOrigin; uniform vec2 uSnap;
${mound ? 'attribute vec4 iM;' : ''}
varying vec2 vAbs; varying float vH; varying vec3 vPos; varying float vDist;
void main() {
  ${mound ? 'vec2 wxz = iM.xy + position.xy * iM.z;' : 'vec2 wxz = position.xz + uSnap;'}
  vec2 ab = wxz + uOrigin;
  float h = terrainH(ab);
  ${mound ? 'h += moundH(ab, vec4(iM.xy + uOrigin, iM.z, iM.w)) + 0.05;' : ''}
  vec4 wp = bendWorld(vec4(wxz.x, h, wxz.y, 1.0));
  vAbs = ab; vH = h; vPos = wp.xyz;
  vec4 mv = viewMatrix * wp;
  vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const GROUND_FS = /* glsl */ `
uniform sampler2D uA; uniform sampler2D uB; uniform vec3 uFogC; uniform float uFogN; uniform float uFogF; uniform vec3 uInk; uniform float uDusk;
varying vec2 vAbs; varying float vH; varying vec3 vPos; varying float vDist;
vec2 mirror(vec2 u) { vec2 f = fract(u * 0.5) * 2.0; return 1.0 - abs(f - 1.0); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 uv = vAbs / 30.0;
  vec3 a = texture2D(uA, mirror(uv)).rgb;
  vec3 b = texture2D(uB, mirror(uv * 0.85 + 0.31)).rgb;
  float w = smoothstep(0.42, 0.62, vnoise(vAbs * 0.014) * 0.7 + vnoise(vAbs * 0.05) * 0.3);
  vec3 col = mix(a, b, w);
  // the rings' broad bands, as soft stripes of warm and cool
  float band = 0.5 + 0.5 * sin(vAbs.y * 0.03 + 2.5 * sin(vAbs.x * 0.012));
  col *= mix(vec3(1.04, 0.97, 1.04), vec3(1.05, 1.0, 0.9), band);
  // flat painted light: three soft steps from the slope
  vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
  if (n.y < 0.0) n = -n;
  float l = dot(n, normalize(vec3(0.4, 0.85, 0.3)));
  col *= 0.8 + 0.2 * smoothstep(0.62, 0.9, l) + 0.06 * smoothstep(0.88, 0.99, l);
  col = mix(col, col * vec3(0.9, 0.9, 1.06), smoothstep(0.5, -2.4, vH));
  // thin ink contour lines of the height, like a brushed map
  float hh = vH * 0.55;
  float ct = abs(fract(hh) - 0.5);
  col = mix(col, uInk, 0.1 * (1.0 - smoothstep(0.0, 0.03 + fwidth(hh) * 1.2, ct)));
  col = mix(col, vec3(1.0, 0.82, 0.7) * col, uDusk * 0.4);
  col = mix(col, uFogC, smoothstep(uFogN, uFogF, vDist));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

/** a small round hill: a polar grid (centre + rings), the instance shader lifts it by the same mound function the physics uses */
function moundGeo(): THREE.BufferGeometry {
  const rings = 8, seg = 26;
  const pos: number[] = [0, 0, 0];
  const idx: number[] = [];
  for (let r = 1; r <= rings; r++) for (let s = 0; s < seg; s++) pos.push(Math.cos((s / seg) * 6.2832) * (r / rings), Math.sin((s / seg) * 6.2832) * (r / rings), 0);
  for (let s = 0; s < seg; s++) idx.push(0, 1 + s, 1 + ((s + 1) % seg));
  for (let r = 1; r < rings; r++) for (let s = 0; s < seg; s++) {
    const a = 1 + (r - 1) * seg + s, b = 1 + (r - 1) * seg + ((s + 1) % seg), c = a + seg, d = b + seg;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

type Slot = { id: number | null; pos: THREE.Vector3 };
type Part = { p: THREE.Vector3; v: THREE.Vector3; age: number; life: number; size: number; col: number };

function World({ skin, st, inp, works, mini, lo, calm, onView }: { skin: TripSkin; st: TripState; inp: { current: TripInput }; works: string[]; mini: number; lo: boolean; calm: boolean; onView: (v: TripView) => void }) {
  const { camera, gl, size, scene } = useThree();
  const m = skin.motion;
  const rc = m.roll!;
  const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
  const lens = { fisheye: Math.min(LENS_FLIGHT_MAX, skin.lens.fisheye), curve: Math.min(LENS_FLIGHT_MAX, skin.lens.curve) };
  const FAR = lo ? 95 : 125;
  const R = flightRadius(Math.min(0.75, skin.lens.curve));
  const baseFov = 55 + lens.fisheye * 30;
  useEffect(() => {
    BEND.radius.value = R;
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = baseFov;
    cam.far = 400;
    cam.updateProjectionMatrix();
  }, [camera, R, baseFov]);
  useEffect(() => {
    st.world.cfg.radius = lo ? 3 : skin.world.radius;
    st.world.invalidate();
  }, [st, lo, skin]);

  const cards = skin.art.cards ?? [];
  const GA = '/lab/trip-saturn/ground-a.webp';
  const GB = '/lab/trip-saturn/ground-b.webp';
  const brushSrc = '/brushui/trail-0.webp';
  const urls = useMemo(() => [skin.art.backdrop, ...cards.map((c) => c.src), skin.art.frame, brushSrc, GA, GB, '/ui/bluena/orb-closed.webp', '/ui/bluena/orb-open.webp', ...works].filter(Boolean) as string[], [skin, works.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const tex = useTextures(urls, aniso);
  const [assets, setAssets] = useState<KororinAssets | null>(null);
  useEffect(() => {
    let live = true;
    loadKororinAssets().then((a) => (live ? setAssets(a) : (a.master.dispose(), a.faces.dispose())), (e) => console.warn('kororin assets', String(e)));
    return () => { live = false; };
  }, []);
  const gcA = useMemo(() => makeGroundCode(0), []);
  const gcB = useMemo(() => makeGroundCode(1), []);
  const dab = useMemo(() => makeDab(), []);
  const ringTex = useMemo(() => makeRingTex(), []);
  useEffect(() => () => { gcA.dispose(); gcB.dispose(); dab.dispose(); ringTex.dispose(); }, [gcA, gcB, dab, ringTex]);
  const colA = useMemo(() => new THREE.Color(skin.fog), [skin]);
  const colB = useMemo(() => new THREE.Color(skin.finaleSky), [skin]);
  const colS = useMemo(() => new THREE.Color(skin.sky), [skin]);
  useEffect(() => {
    scene.fog = new THREE.Fog(skin.fog, FAR * 0.5, FAR * 1.05);
    scene.background = new THREE.Color(skin.sky);
    return () => { scene.fog = null; scene.background = null; };
  }, [scene, skin, FAR]);

  // the ground material (uniforms are updated each frame)
  const ground = useMemo(() => {
    const mk = (mound: boolean) => new THREE.ShaderMaterial({
      vertexShader: GROUND_VS(mound), fragmentShader: GROUND_FS,
      uniforms: { uBendC: BEND.center, uBendR: BEND.radius, uOrigin: { value: new THREE.Vector2() }, uSnap: { value: new THREE.Vector2() }, uA: { value: gcA }, uB: { value: gcB }, uFogC: { value: new THREE.Color(skin.fog) }, uFogN: { value: FAR * 0.5 }, uFogF: { value: FAR * 1.05 }, uInk: { value: new THREE.Color('#3a2f6b') }, uDusk: { value: 0 } },
      side: THREE.DoubleSide,
    });
    return { plane: mk(false), mound: mk(true) };
  }, [gcA, gcB, skin, FAR]);
  useEffect(() => () => { ground.plane.dispose(); ground.mound.dispose(); }, [ground]);
  useEffect(() => {
    const a = tex[GA], b = tex[GB];
    for (const mt of [ground.plane, ground.mound]) {
      if (a) mt.uniforms.uA.value = a;
      if (b) mt.uniforms.uB.value = b;
    }
  }, [tex, ground]);
  const planeGeo = useMemo(() => { const g = new THREE.PlaneGeometry((FAR + 40) * 2, (FAR + 40) * 2, 88, 88); g.rotateX(-Math.PI / 2); return g; }, [FAR]);
  const mGeo = useMemo(() => moundGeo(), []);
  const mAttr = useMemo(() => new THREE.InstancedBufferAttribute(new Float32Array(64 * 4), 4), []);
  useEffect(() => { mGeo.setAttribute('iM', mAttr); }, [mGeo, mAttr]);
  useEffect(() => () => { planeGeo.dispose(); mGeo.dispose(); }, [planeGeo, mGeo]);

  const NS = lo ? NSLOT_LO : NSLOT_HI;
  const crowd = useRef<KororinCrowd | null>(null);
  useEffect(() => {
    if (!assets) return;
    const c = makeKororins(16, assets);
    crowd.current = c;
    scene.add(c.group);
    for (let i = 0; i < 16; i++) c.hide(i);
    return () => { scene.remove(c.group); c.dispose(); crowd.current = null; };
  }, [assets, scene]);

  const decorRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const moundRef = useRef<THREE.InstancedMesh>(null);
  const groundRef = useRef<THREE.Mesh>(null);
  const ringsRef = useRef<THREE.InstancedMesh>(null);
  const partsRef = useRef<THREE.InstancedMesh>(null);
  const swirl = useRef<THREE.InstancedMesh>(null);
  const bl = useRef<THREE.Group>(null);
  const blOpen = useRef<THREE.Mesh>(null);
  const blClosed = useRef<THREE.Mesh>(null);
  const pano = useRef<THREE.Mesh>(null);
  const absorbG = useRef<THREE.Group>(null);
  const absorbArt = useRef<THREE.Mesh>(null);
  const slots = useMemo<Slot[]>(() => Array.from({ length: 16 }, () => ({ id: null, pos: new THREE.Vector3() })), []);
  const parts = useMemo<Part[]>(() => Array.from({ length: PCAP }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), age: 9, life: 1, size: 0, col: 0 })), []);
  const partHead = useRef(0);
  const landscape = size.width > size.height * 1.15;
  const follow = useMemo(() => new CameraFollow({ back: landscape ? 7.5 : 9.5, up: landscape ? 3.6 : 5.2, lookAhead: 11, lookUp: landscape ? 0.4 : 0.2, yawRate: 40, posRate: calm ? 4 : 6, lookRate: calm ? 5 : 7, vertFollow: 0.55 }), [calm, landscape]);
  const blPos = useMemo(() => new THREE.Vector3(), []);
  const fpsRef = useRef({ n: 0, t: 0, v: 0, min: 999 });
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3(), p: new THREE.Vector3(), c: new THREE.Color(), v: new THREE.Vector3(), v2: new THREE.Vector3(), e: new THREE.Euler(0, 0, 0, 'YXZ') }), []);
  const caps = useMemo(() => {
    const cells = (2 * skin.world.radius + 1) ** 2 * 0.8;
    const out: number[] = cards.map(() => 8);
    for (const d of skin.world.decor) out[d.card] += Math.ceil(cells * d.p * (0.5 + d.max / 2) * 1.6) + 4;
    return out.map((n) => n + 24);
  }, [skin]); // eslint-disable-line react-hooks/exhaustive-deps
  const frame = skin.art.frame ? tex[skin.art.frame] : undefined;
  const gyCache = useMemo(() => new WeakMap<object, number>(), []);
  const feat = useMemo(() => ({ m: [] as Mound[], r: [] as RingPad[] }), []);
  const lastTrail = useRef(0);
  const spring = useRef({ t0: -9, amp: 0 });
  const prevDash = useRef<TripState['dash']>(null);
  const prevRing = useRef(-9);
  const prevBump = useRef(-9);
  const prevLand = useRef(-9);
  const dashK = useRef(0);
  const fovK = useRef(0);

  const burst = (x: number, y: number, z: number, n: number, speed: number, up: number, size: number, colors?: number[]) => {
    for (let i = 0; i < n; i++) {
      const p = parts[partHead.current++ % PCAP];
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.4 + Math.random() * 0.7);
      p.p.set(x, y, z);
      p.v.set(Math.cos(a) * sp, up * (0.5 + Math.random()), Math.sin(a) * sp);
      p.age = 0;
      p.life = 0.55 + Math.random() * 0.5;
      p.size = size * (0.6 + Math.random() * 0.7);
      p.col = colors ? colors[i % colors.length] : Math.floor(Math.random() * INK.length);
    }
  };

  useEffect(() => {
    onView({
      pick: (cx, cy) => {
        const rect = gl.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
        let best: number | null = null;
        let bd = 0.22;
        for (let i = 0; i < NS; i++) {
          const sl = slots[i + 1];
          if (sl.id == null || st.world.taken.has(sl.id)) continue;
          const bp = bendPoint(st.x - st.world.origin.x, st.z - st.world.origin.z, sl.pos.x, sl.pos.y + 1, sl.pos.z, BEND.radius.value);
          const p = tmp.v.set(bp[0], bp[1], bp[2]).project(camera);
          if (p.z > 1) continue;
          const d = Math.hypot((p.x - ndc.x) * (rect.width / rect.height), p.y - ndc.y);
          if (d < bd) (bd = d), (best = sl.id);
        }
        return best;
      },
      pickHome: (cx, cy) => {
        const rect = gl.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
        const o = st.world.origin;
        const hh = groundH(st.world.cfg.seed, st.world.cfg.cell, rc, 0, 0) + rc.homeScale * 0.4;
        const bp = bendPoint(st.x - o.x, st.z - o.z, -o.x, hh, -o.z, BEND.radius.value);
        const p = tmp.v.set(bp[0], bp[1], bp[2]).project(camera);
        if (p.z > 1) return false;
        return Math.hypot((p.x - ndc.x) * (rect.width / rect.height), p.y - ndc.y) < 0.3;
      },
      anchor: () => {
        const rect = gl.domElement.getBoundingClientRect();
        const o = st.world.origin;
        const p = tmp.p.set(st.x - o.x, st.y + 0.5, st.z - o.z).project(camera);
        return { x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height };
      },
      fps: () => fpsRef.current.v,
      fpsMin: () => fpsRef.current.min,
    });
  }, [onView, gl, camera, st, tmp, slots, NS, rc]);

  const bucket = useMemo(() => cards.map(() => [] as { d: Decor; dist: number }[]), [cards.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const near = useMemo(() => [] as Creature[], []);
  const cpos = useMemo(() => ({ x: 0, y: 0, z: 0, vx: 0, vz: 0 }), []);
  const seed = skin.world.seed;
  const cellS = skin.world.cell;
  const gy = (x: number, z: number) => groundH(st.world.cfg.seed, st.world.cfg.cell, rc, x, z);
  const decorY = (d: Decor) => {
    let v = gyCache.get(d);
    if (v === undefined) gyCache.set(d, (v = gy(d.x, d.z)));
    return v;
  };

  useFrame((_s, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const f = fpsRef.current;
    f.n++;
    f.t += rawDt;
    if (f.t > 0.5) { f.v = Math.round(f.n / f.t); f.min = Math.min(f.min, f.v); f.n = 0; f.t = 0; }
    step(st, inp.current, dt, m);
    const W = st.world;
    const RS = st.roll!;
    const ox = W.origin.x;
    const oz = W.origin.z;
    const t = st.t;
    const px = st.x - ox;
    const pz = st.z - oz;
    const hb = (window as unknown as { __trip?: { holdBl?: number } }).__trip?.holdBl;
    if (hb != null && st.bl.target != null) (st.bl.phase = 'absorb'), (st.bl.t = hb * BL_ABSORB), W.taken.add(st.bl.target);

    // sky colour toward a warm dusk as the finale nears
    const kF = smooth(0, 14, t - (m.duration - m.finale));
    if (scene.fog && scene.background) {
      (scene.fog as THREE.Fog).color.copy(colA).lerp(colB, kF * 0.85);
      (scene.background as THREE.Color).copy(colS).lerp(colB, kF * 0.85);
    }
    const fogC = (scene.fog as THREE.Fog | null)?.color;
    if (fogC) {
      ground.plane.uniforms.uFogC.value.copy(fogC);
      ground.mound.uniforms.uFogC.value.copy(fogC);
      crowd.current?.setFog(fogC, FAR * 0.5, FAR * 1.05);
    }
    ground.plane.uniforms.uDusk.value = kF;
    ground.mound.uniforms.uDusk.value = kF;

    // events → squash springs and ink bursts
    const myY = st.y;
    if (st.dash && !prevDash.current) burst(px, myY - 0.6, pz, 8, 3.2, 3, 1.3, [0, 1, 2]);
    if (!st.dash && prevDash.current) {
      spring.current = { t0: t, amp: 0.6 };
      burst(px, gy(st.x, st.z) + 0.3, pz, 20, 7, 5.5, 1.7);
    }
    prevDash.current = st.dash;
    if (RS.landAt !== prevLand.current) {
      prevLand.current = RS.landAt;
      if (!st.dash) spring.current = { t0: t, amp: 0.15 + RS.landK * 0.5 };
      burst(px, gy(st.x, st.z) + 0.3, pz, 5 + Math.floor(RS.landK * 7), 3.5, 2.5, 1.1, [3, 4, 0]);
    }
    if (RS.ringAt !== prevRing.current) {
      prevRing.current = RS.ringAt;
      burst(RS.ringPos.x - ox, RS.ringPos.y, RS.ringPos.z - oz, 18, 6, 2.5, 1.4, [3, 2, 3, 1]);
      fovK.current = 1;
    }
    if (RS.bumpAt !== prevBump.current) {
      prevBump.current = RS.bumpAt;
      burst(px, myY, pz, 6, 3, 3, 1, [1, 0]);
      spring.current = { t0: t, amp: 0.3 };
    }
    fovK.current *= Math.exp(-3 * dt);
    const cam0 = camera as THREE.PerspectiveCamera;
    const wantFov = baseFov + fovK.current * 7 + (RS.boost > 0 ? 4 : 0) + dashK.current * 5;
    if (Math.abs(cam0.fov - wantFov) > 0.05) { cam0.fov += (wantFov - cam0.fov) * (1 - Math.exp(-8 * dt)); cam0.updateProjectionMatrix(); }

    // camera: behind the (slowly swinging) heading
    follow.update(camera, tmp.v.set(px, st.y, pz), RS.camYaw, dt);
    const cx = camera.position.x;
    const cz = camera.position.z;
    const cy = camera.position.y;
    BEND.center.value.set(px, 0, pz);
    if (pano.current) pano.current.position.set(cx, cy + 22, cz);

    // ground: the plane follows you in coarse steps; the shader evaluates the same terrain function as the physics
    const step2 = ((FAR + 40) * 2) / 88;
    const sx = Math.round(px / step2) * step2;
    const sz = Math.round(pz / step2) * step2;
    for (const mt of [ground.plane, ground.mound]) {
      mt.uniforms.uOrigin.value.set(ox, oz);
      mt.uniforms.uSnap.value.set(sx, sz);
    }
    // mounds around: gathered from the cells near you
    {
      feat.m.length = 0;
      feat.r.length = 0;
      const ccx = Math.floor(st.x / cellS);
      const ccz = Math.floor(st.z / cellS);
      for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) cellFeatures(seed, cellS, ccx + dx, ccz + dz, rc, feat.m, feat.r);
      const arr = mAttr.array as Float32Array;
      let n = 0;
      for (const mo of feat.m) {
        if (n >= 64 || Math.hypot(mo.x - st.x, mo.z - st.z) > FAR + 10) continue;
        arr.set([mo.x - ox, mo.z - oz, mo.r, mo.h], n * 4);
        n++;
      }
      mAttr.needsUpdate = true;
      if (moundRef.current) moundRef.current.count = n;
    }

    // decor cards
    bucket.forEach((b) => (b.length = 0));
    const lim = FAR + 6;
    const consider = (d: Decor) => {
      const dist = Math.hypot(d.x - ox - cx, d.z - oz - cz);
      if (dist < (d.landmark ? FAR * 1.1 : lim)) bucket[d.card]?.push({ d, dist });
    };
    for (const c of W.active(st.x, st.z)) for (const d of c.decor) consider(d);
    for (const d of W.extraDecor) consider(d);
    cards.forEach((cd, k) => {
      const im = decorRefs.current[k];
      if (!im) return;
      let n = 0;
      const cap = caps[k] ?? 40;
      for (const { d, dist } of bucket[k]) {
        if (n >= cap) break;
        const fade = smooth(0, 1, (FAR + 4 - dist) / 26) * (d.landmark ? 1 : smooth(2.5, 9, dist));
        if (fade <= 0.01) continue;
        const hh = d.scale * fade;
        const wx = d.x - ox;
        const wz = d.z - oz;
        tmp.p.set(wx, decorY(d) + (cd.anchor === 'bottom' ? -0.05 : hh / 2), wz);
        tmp.q.setFromEuler(tmp.e.set(0, Math.atan2(cx - wx, cz - wz), 0, 'YXZ'));
        tmp.s.set(hh * cd.aspect * (d.flip ? -1 : 1), hh, 1);
        // the card's origin is its centre: lift a bottom-anchored one by half its height
        tmp.p.y += cd.anchor === 'bottom' ? hh / 2 : 0;
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        im.setMatrixAt(n++, tmp.m);
      }
      im.count = n;
      im.instanceMatrix.needsUpdate = true;
    });

    // boost rings (billboards in ink)
    if (ringsRef.current) {
      let n = 0;
      for (const r of feat.r) {
        if (RS.ringsHit.has(r.id) || Math.hypot(r.x - st.x, r.z - st.z) > FAR) continue;
        const wx = r.x - ox, wz = r.z - oz;
        const y = decorY({ x: r.x, z: r.z } as unknown as Decor) + RING_LIFT;
        const pulse = 1 + Math.sin(t * 3 + r.x) * 0.05;
        tmp.p.set(wx, y, wz);
        tmp.q.setFromEuler(tmp.e.set(0, Math.atan2(cx - wx, cz - wz), 0, 'YXZ'));
        tmp.s.setScalar(6.4 * pulse);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        if (n < 24) ringsRef.current.setMatrixAt(n++, tmp.m);
      }
      ringsRef.current.count = n;
      ringsRef.current.instanceMatrix.needsUpdate = true;
    }

    // the kororins
    const C = crowd.current;
    W.creaturesNear(st.x, st.z, FAR + 4, near);
    near.sort((a, b) => (a.x - st.x) ** 2 + (a.z - st.z) ** 2 - ((b.x - st.x) ** 2 + (b.z - st.z) ** 2));
    const top = near.length > NS ? near.slice(0, NS) : near;
    for (let i = 1; i <= NS; i++) if (slots[i].id != null && !top.some((c) => c.id === slots[i].id)) slots[i].id = null;
    for (const c of top) {
      if (slots.some((s, i) => i >= 1 && i <= NS && s.id === c.id)) continue;
      const free = slots.findIndex((s, i) => i >= 1 && i <= NS && s.id == null);
      if (free >= 0) slots[free].id = c.id;
    }
    const absorbing = st.bl.phase === 'absorb' ? st.bl.target : null;
    const ak = st.bl.phase === 'absorb' ? Math.min(1, (st.bl.t / BL_ABSORB) * 1.15) : -1;
    // Bluena's place (computed first: an absorbed kororin flies into it)
    const hx = Math.cos(st.yaw), hz = -Math.sin(st.yaw), fx = -Math.sin(st.yaw), fz = -Math.cos(st.yaw);
    const rest = tmp.p.set(px + hx * 1.7 - fx * 0.2, st.y + 2.0 + Math.sin(t * 1.7) * 0.15, pz + hz * 1.7 - fz * 0.2);
    const b = st.bl;
    const tgt = b.target != null ? W.creature(b.target) : null;
    const tslot = b.target != null ? slots.find((s) => s.id === b.target) : undefined;
    let tgtPos: THREE.Vector3 | null = null;
    if (tgt) {
      const flat = tslot ? tslot.pos : tmp.v.set(tgt.x - ox, gy(tgt.x, tgt.z) + 1.1, tgt.z - oz);
      const bp = bendPoint(px, pz, flat.x, flat.y + 0.6, flat.z, R);
      tgtPos = tmp.v2.set(bp[0], bp[1], bp[2]);
    }
    if (b.phase === 'idle' || !tgtPos) blPos.lerp(rest, 1 - Math.exp(-7 * dt));
    else if (b.phase === 'out') blPos.lerp(tgtPos, Math.min(1, b.t / BL_OUT) ** 2 * 0.6 + 0.08);
    else if (b.phase === 'absorb') blPos.lerp(tgtPos, 0.2);
    else blPos.lerp(rest, Math.min(1, 0.12 + (b.t / BL_BACK) * 0.5));

    if (C) {
      // you
      const sp = st.speed / (m.speed * rc.boostMul);
      const sK = Math.min(1, st.speed / m.speed);
      let sq = 0.05 * Math.sin(t * (7 + 9 * sK)) * (0.35 + sK);
      if (st.dash) {
        const k = Math.min(1, st.dash.t / st.dash.dur);
        const s1 = smooth(0, 0.15, k), s2 = smooth(0.8, 1, k);
        sq = 0.45 + (-0.3 - 0.45) * s1 + (0.55 + 0.3) * s2;
      } else {
        const sp0 = spring.current;
        const a = t - sp0.t0;
        if (a < 1.2) sq += sp0.amp * Math.exp(-a * 5.5) * Math.cos(a * 17);
        if (RS.air) sq -= 0.16;
      }
      C.set(0, { x: px, y: st.y + 0, z: pz, scale: 1.12, yaw: st.yaw, lean: st.dash ? -0.1 : Math.min(0.3, sK * 0.3) - (RS.air ? 0.1 : 0), bank: -st.yawRate * 0.05, squash: Math.max(-0.45, Math.min(0.7, sq)), tint: mini - 1, ear: mini - 1, face: mini - 1 });
      void sp;
      // the others
      for (let i = 1; i < 16; i++) {
        const sl = slots[i];
        const c = i <= NS && sl.id != null ? W.creature(sl.id) : null;
        if (!c || (W.taken.has(c.id) && c.id !== absorbing)) { C.hide(i); continue; }
        const cp = creatureAt(c, t, cpos);
        const bx = cp.x - ox, bz = cp.z - oz;
        const base = gy(cp.x, cp.z) + 1.0;
        const dist = Math.hypot(bx - cx, bz - cz);
        const grow = (1 + Math.min(1.6, Math.max(0, dist - 16) / 40)) * smooth(0, 1, (FAR + 2 - dist) / 24) * smooth(1.2, 5, dist);
        const hop = Math.abs(Math.sin(t * 3.1 + c.phase * 2)) * 0.7;
        sl.pos.set(bx, base + hop, bz);
        let sc = 1 * grow;
        let ex = bx, ey = base + hop, ez = bz;
        let sqq = 0.12 * Math.cos(t * 6.2 + c.phase * 2) * (hop < 0.12 ? 1 : 0.3) - (hop > 0.3 ? 0.12 : 0);
        if (c.id === absorbing && ak >= 0 && tgtPos) {
          // sucked into Bluena in an ink swirl: spins, shrinks, flies in
          ex = bx + (blPos.x - bx) * ak;
          ey = ey + (blPos.y - ey) * ak + Math.sin(ak * Math.PI) * 1.2;
          ez = bz + (blPos.z - bz) * ak;
          sc *= Math.max(0.02, 1 - ak * 0.98);
          sqq = -0.3 * ak;
        }
        C.set(i, { x: ex, y: ey, z: ez, scale: sc, yaw: Math.atan2(-cp.vx, -cp.vz) + (c.id === absorbing ? ak * 9 : 0), lean: 0.2, bank: 0, squash: sqq, tint: c.who - 1, ear: c.who - 1, face: c.who - 1 });
      }
      C.commit();
    }

    // Bluena
    const blLook = Math.atan2(cx - blPos.x, cz - blPos.z);
    if (bl.current) {
      bl.current.position.copy(blPos);
      bl.current.rotation.set(0, blLook, Math.sin(t * 1.3) * 0.08);
      bl.current.scale.setScalar(1.5 * (b.phase === 'absorb' ? 1.15 + Math.sin((b.t / BL_ABSORB) * Math.PI) * 0.25 : 1));
    }
    const isOpen = b.phase === 'out' || b.phase === 'absorb';
    if (blOpen.current) blOpen.current.visible = isOpen;
    if (blClosed.current) blClosed.current.visible = !isOpen;
    const kk = ak;
    if (absorbG.current) {
      absorbG.current.visible = kk >= 0 && !!tgtPos;
      if (kk >= 0 && tgtPos && tgt) {
        absorbG.current.position.copy(tgtPos).lerp(blPos, kk);
        absorbG.current.scale.setScalar(Math.max(0.02, 2.0 * (1 - kk * 0.98)));
        absorbG.current.rotation.set(0, blLook, kk * 5);
        const wm = absorbArt.current?.material as THREE.MeshBasicMaterial | undefined;
        const url = works[tgt.work % works.length];
        if (wm && tex[url] && wm.map !== tex[url]) (wm.map = tex[url]!), (wm.needsUpdate = true);
      }
    }
    if (swirl.current) {
      const n = swirl.current.count;
      for (let i = 0; i < n; i++) {
        let sc = 0.0001;
        let a = 0;
        tmp.p.copy(blPos);
        if (kk >= 0 && tgtPos) {
          const r0 = 0.9 + (i % 4) * 0.45;
          const ang = (i / n) * Math.PI * 2 + kk * 7;
          const rr = r0 * (1 - kk) + 0.15;
          tmp.p.set(tgtPos.x + (blPos.x - tgtPos.x) * kk + Math.cos(ang) * rr * Math.cos(blLook), tgtPos.y + (blPos.y - tgtPos.y) * kk + Math.sin(ang) * rr * 0.85, tgtPos.z + (blPos.z - tgtPos.z) * kk - Math.cos(ang) * rr * Math.sin(blLook) + 0.1);
          a = ang + Math.PI / 2;
          sc = (1 - kk * 0.55) * (kk > 0.88 ? (1 - kk) / 0.12 : 1);
        }
        tmp.q.setFromEuler(tmp.e.set(0, blLook, a, 'YXZ'));
        tmp.s.set(Math.max(0.0001, sc) * 2.4, Math.max(0.0001, sc) * 0.55, 1);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        swirl.current.setMatrixAt(i, tmp.m);
        swirl.current.setColorAt(i, tmp.c.set(SWIRL_INK[i % SWIRL_INK.length]));
      }
      swirl.current.instanceMatrix.needsUpdate = true;
      if (swirl.current.instanceColor) swirl.current.instanceColor.needsUpdate = true;
    }

    // the finale gate's burst, and a light ink trail behind you
    const fn = st.finale;
    if (fn && fn.arrived >= 0 && t - fn.arrived < FINALE_BURST && Math.floor(t * 10) !== Math.floor((t - dt) * 10)) burst(fn.x - ox, gy(fn.x, fn.z) + 6, fn.z - oz, 8, 11, 9, 2.6);
    if (t - lastTrail.current > 0.05 && st.speed > 3 && !RS.air && !st.dash) {
      lastTrail.current = t;
      const p = parts[partHead.current++ % PCAP];
      p.p.set(px - fx * 1.0 + (Math.random() - 0.5) * 0.6, st.y - 0.7, pz - fz * 1.0 + (Math.random() - 0.5) * 0.6);
      p.v.set(0, 0.25, 0);
      p.age = 0;
      p.life = 0.9;
      p.size = 0.9 + Math.random() * 0.4;
      p.col = RS.boost > 0 ? 3 : (mini + Math.floor(t * 3)) % 3 === 0 ? 2 : 1;
    }
    if (partsRef.current) {
      for (let i = 0; i < PCAP; i++) {
        const p = parts[i];
        p.age += dt;
        const k = p.age / p.life;
        if (k >= 1) {
          tmp.s.setScalar(0.0001);
          tmp.p.set(0, -50, 0);
        } else {
          p.v.y -= 9 * dt * (p.life > 0.95 ? 0 : 1);
          p.p.addScaledVector(p.v, dt);
          tmp.p.copy(p.p);
          tmp.s.setScalar(p.size * (1 - k * k) * 0.9);
        }
        tmp.q.copy(camera.quaternion);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        partsRef.current.setMatrixAt(i, tmp.m);
        partsRef.current.setColorAt(i, tmp.c.set(INK[p.col % INK.length]));
      }
      partsRef.current.instanceMatrix.needsUpdate = true;
      if (partsRef.current.instanceColor) partsRef.current.instanceColor.needsUpdate = true;
    }
    dashK.current += ((st.dash ? 1 : 0) - dashK.current) * (1 - Math.exp(-(st.dash ? 12 : 5) * dt));
    if (Math.floor(t * 4) !== Math.floor((t - dt) * 4)) visitLandmarks(st);
  });

  const backTex = skin.art.backdrop ? tex[skin.art.backdrop] : undefined;
  useEffect(() => {
    if (backTex) (backTex.wrapS = THREE.MirroredRepeatWrapping), backTex.repeat.set(3, 1), (backTex.needsUpdate = true);
  }, [backTex]);
  const brushTex = tex[brushSrc];
  return (
    <>
      {backTex ? (
        <mesh ref={pano} renderOrder={-10}>
          <cylinderGeometry args={[200, 200, 200 * ((2 * Math.PI * 200) / 3 / (1536 / 864)) / ((2 * Math.PI * 200) / 3) * 1.0 * (864 / 1536) * 3.2, 48, 1, true]} />
          <meshBasicMaterial map={backTex} side={THREE.BackSide} fog={false} depthWrite={false} />
        </mesh>
      ) : null}
      <mesh ref={groundRef} geometry={planeGeo} material={ground.plane} renderOrder={-5} frustumCulled={false} />
      <instancedMesh ref={moundRef} args={[mGeo, ground.mound, 64]} renderOrder={-4} frustumCulled={false} />
      {cards.map((c, k) => (
        <instancedMesh key={c.src} ref={(mm) => void (decorRefs.current[k] = mm)} args={[undefined, undefined, caps[k] ?? 40]} frustumCulled={false}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={tex[c.src]} transparent alphaTest={0.05} side={THREE.DoubleSide} visible={!!tex[c.src]} onBeforeCompile={bendCompile} />
        </instancedMesh>
      ))}
      <instancedMesh ref={ringsRef} args={[undefined, undefined, 24]} renderOrder={2} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={ringTex} transparent alphaTest={0.05} side={THREE.DoubleSide} onBeforeCompile={bendCompile} />
      </instancedMesh>
      <group ref={absorbG} visible={false}>
        <mesh renderOrder={4}><planeGeometry args={[2.0, 2.0]} /><meshBasicMaterial map={frame} transparent alphaTest={0.04} fog={false} visible={!!frame} /></mesh>
        <mesh ref={absorbArt} position={[0, 0, 0.02]} renderOrder={4}><planeGeometry args={[1.38, 1.38]} /><meshBasicMaterial transparent alphaTest={0.04} fog={false} /></mesh>
      </group>
      <group ref={bl}>
        <mesh ref={blClosed} renderOrder={4}>
          <planeGeometry args={[0.95, 0.95]} />
          <meshBasicMaterial map={tex['/ui/bluena/orb-closed.webp']} transparent alphaTest={0.05} fog={false} visible={!!tex['/ui/bluena/orb-closed.webp']} />
        </mesh>
        <mesh ref={blOpen} renderOrder={4} visible={false}>
          <planeGeometry args={[1.1, 1.1]} />
          <meshBasicMaterial map={tex['/ui/bluena/orb-open.webp']} transparent alphaTest={0.05} fog={false} />
        </mesh>
      </group>
      {brushTex ? (
        <instancedMesh ref={swirl} args={[undefined, undefined, 24]} renderOrder={5} frustumCulled={false}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={brushTex} transparent depthWrite={false} fog={false} />
        </instancedMesh>
      ) : null}
      <instancedMesh ref={partsRef} args={[undefined, undefined, PCAP]} renderOrder={3} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={dab} transparent depthWrite={false} opacity={0.85} onBeforeCompile={bendCompile} />
      </instancedMesh>
    </>
  );
}

export const RollCanvas = memo(function RollCanvas({ skin, st, inp, works, quality, mini, calm, paused, onView }: { skin: TripSkin; st: TripState; inp: { current: TripInput }; works: string[]; robe?: string; quality: 'hi' | 'lo'; mini: number; calm: boolean; paused: boolean; onView: (v: TripView) => void }) {
  const dpr: [number, number] = quality === 'hi' ? [1, 2] : [0.75, 1];
  return (
    <Canvas flat dpr={dpr} gl={{ antialias: quality === 'hi', alpha: false, powerPreference: 'high-performance' }} camera={{ fov: 60, near: 0.1, far: 400 }} style={{ position: 'absolute', inset: 0, touchAction: 'none' }}>
      <PauseWhenHidden paused={paused} />
      <World skin={skin} st={st} inp={inp} works={works} mini={mini} lo={quality === 'lo'} calm={calm} onView={onView} />
    </Canvas>
  );
});
