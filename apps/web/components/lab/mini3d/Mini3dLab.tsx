'use client';

/**
 * /lab/mini3d — does "one template, many characters" stay light? (client 2026-12-16)
 *   ?n=8|12|20 (realistic live cap near a player) | 100 | 300 (stress)
 *   ?skin=ball|limbs|wings|jelly|mini     the shared body and what a planet turns it into
 *   ?mode=3d (default, InstancedMesh) | quad (one instanced 2D billboard) | dom (N <div>, JS moves them) | css (N <div>, CSS keyframes)
 *   ?ablate=draws|uniq|skinned|trans|lambert|shadow   the things that break it
 *   ?ink=1 ink outline pass   ?respawn=1 rotate members in and out (attribute rewrite)   ?dpr=1|2   ?debug=1 readout
 * Painted look: sRGB output once, no tone mapping, flat painted shading, no glow.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { cfg, buildReal, loadReal, type RealBody, type RealKind, buildBillboards, buildInstanced, buildLit, buildQuads, buildRigLike, buildSeparate, buildSkinned, loadAtlas, makeCrowd, makeUniforms, SKINS, type Atlas, type Crowd, type Skin } from './miniParts';

interface Stats {
  frames: number;
  ms: number; // sum of rAF intervals
  render: number; // JS ms inside gl.render (command encoding)
  update: number; // JS ms in our per-frame update
  calls: number;
  tris: number;
  worst: number;
  note: string;
  built: number;
}
declare global {
  interface Window {
    __m3?: Stats;
    __m3reset?: () => void;
  }
}

const GROUND_HW = 3.2;
const ELEV = (38 * Math.PI) / 180;
type Acc = 'none' | 'balloon' | 'wings' | 'jelly';
const PLANET: Record<string, { ball: Skin; acc: Acc }> = { uranus: { ball: 'limbs', acc: 'balloon' }, jupiter: { ball: 'wings', acc: 'wings' }, mercury: { ball: 'jelly', acc: 'jelly' } };

interface Panel {
  label: string;
  group: THREE.Group;
  tris: number;
  update?: (t: number, cam: THREE.Camera) => void;
  meshes: THREE.InstancedMesh[];
  dispose: () => void;
}

function Rig({ q, atlas, n, onTris, reals }: { q: URLSearchParams; atlas: Atlas; n: number; onTris: (t: number) => void; reals: Partial<Record<RealKind, RealBody>> }) {
  const { scene, camera, gl, size } = useThree();
  const planet = PLANET[q.get('planet') ?? 'uranus'] ?? PLANET.uranus;
  const skin = (SKINS.includes(q.get('skin') as Skin) ? q.get('skin') : planet.ball) as Skin;
  const acc = (q.get('acc') ?? planet.acc) as Acc;
  const ablate = q.get('ablate') ?? '';
  const mode = q.get('mode') ?? '3d';
  const ink = q.get('ink') === '1';
  const respawn = q.get('respawn') === '1';
  const split = mode === 'split';
  const NC = split ? 4 : 1;
  const aspect = size.width / NC / size.height;
  const hd = ((GROUND_HW * 2.15) / aspect / 2) * 0.88 / Math.sin(ELEV);
  const crowd = useMemo<Crowd>(() => makeCrowd(n, GROUND_HW, hd), [n, hd]);
  const uni = useMemo(() => makeUniforms(), []);
  const panels = useRef<Panel[]>([]);
  const st = useRef<Stats>({ frames: 0, ms: 0, render: 0, update: 0, calls: 0, tris: 0, worst: 0, note: '', built: 0 });

  useEffect(() => {
    const cam = camera as THREE.OrthographicCamera;
    const w = GROUND_HW * 2.15;
    cam.left = -w / 2; cam.right = w / 2; cam.top = w / aspect / 2; cam.bottom = -w / aspect / 2;
    cam.near = 0.1; cam.far = 80;
    cam.position.set(0, 16 * Math.sin(ELEV), 16 * Math.cos(ELEV));
    cam.lookAt(0, 0.5, 0);
    cam.updateProjectionMatrix();
  }, [camera, aspect]);

  useEffect(() => {
    gl.toneMapping = THREE.NoToneMapping;
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.setClearColor('#efe3c9');
    gl.info.autoReset = false;
    const orig = gl.render.bind(gl);
    gl.render = (sc: THREE.Object3D, c: THREE.Camera) => {
      const t0 = performance.now();
      orig(sc, c);
      st.current.render += performance.now() - t0;
      st.current.calls = gl.info.render.calls;
      st.current.tris = gl.info.render.triangles;
    };
    window.__m3 = st.current;
    window.__m3reset = () => Object.assign(st.current, { frames: 0, ms: 0, render: 0, update: 0, worst: 0 });
    return () => { gl.render = orig; };
  }, [gl]);

  useEffect(() => {
    const t0 = performance.now();
    cfg.lo = q.get('seg') === 'lo';
    gl.shadowMap.enabled = ablate === 'shadow';
    const mk = (kind: string): Panel => {
      if (ablate === 'shadow' || ablate === 'lambert') { const b = buildLit(crowd, ablate === 'shadow'); return { label: ablate, group: b.group, tris: b.tris, meshes: [], dispose: b.dispose }; }
      if (ablate === 'draws' || ablate === 'uniq') { const b = buildSeparate(crowd, atlas, ablate === 'uniq', ablate); st.current.note = b.note; return { label: ablate, group: b.group, tris: b.tris, update: b.update, meshes: [], dispose: b.dispose }; }
      if (ablate === 'skinned') { const b = buildSkinned(crowd, atlas); return { label: 'skinned', group: b.group, tris: b.tris, update: b.update, meshes: [], dispose: b.dispose }; }
      if (kind === 'quad') { const b = buildQuads(crowd, atlas, uni); return { label: 'ball sprite', group: b.group, tris: b.tris, meshes: b.meshes, dispose: b.dispose }; }
      if (kind === 'bb') { const b = buildBillboards(crowd, atlas, uni); return { label: 'C billboard', group: b.group, tris: b.tris, meshes: b.meshes, dispose: b.dispose }; }
      if (kind === 'rig') { const b = buildRigLike(crowd, atlas); return { label: 'C rig', group: b.group, tris: b.tris, update: b.update, meshes: [], dispose: b.dispose }; }
      if (kind.startsWith('real:')) { const rk = kind.slice(5) as RealKind; const rb = reals[rk]; if (rb) { const b = buildReal(rk, rb, crowd, atlas, uni, ); return { label: kind, group: b.group, tris: b.tris, meshes: b.meshes, dispose: b.dispose }; } }
      const sk = (kind.startsWith('real:') ? (kind === 'real:body43' ? 'body' : 'mini') : kind.slice(5)) as Skin;
      const b = buildInstanced(sk, crowd, atlas, uni, { ink, trans: ablate === 'trans', acc });
      return { label: sk, group: b.group, tris: b.tris, meshes: b.meshes, dispose: b.dispose };
    };
    const realD = q.get('planet') === 'jupiter' ? 'real:jupiter' : q.get('planet') === 'mercury' ? 'skin:mini' : 'real:uranus';
    const useReal = q.get('real') !== '0';
    const kinds = split ? [`skin:${skin}`, useReal ? 'real:body43' : 'skin:body', 'bb', useReal ? realD : 'skin:mini'] : [mode === '3d' ? (q.get('body') ? `real:${q.get('body')}` : `skin:${skin}`) : mode];
    const ps = kinds.map(mk);
    panels.current = ps;
    st.current.built = performance.now() - t0;
    onTris(ps.reduce((a, p) => a + p.tris, 0));
    ps.forEach((p) => scene.add(p.group));
    return () => { ps.forEach((p) => { scene.remove(p.group); p.dispose(); }); };
  }, [scene, gl, crowd, atlas, uni, skin, acc, ablate, mode, ink, onTris, split, reals, q]);

  const respawnAt = useRef(0);
  useFrame((state, dt) => {
    const t0 = performance.now();
    const t = state.clock.elapsedTime;
    gl.info.reset();
    uni.uT.value = t;
    const g = (Math.sin(t * 0.8) + 1) / 2;
    uni.uGrow.value = q.get('grow') === 'cycle' ? Math.min(1.15, g * 1.3) : 1;
    for (const p of panels.current) p.update?.(t, camera);
    if (respawn && t - respawnAt.current > 0.5) {
      // a member is collected and a new one appears elsewhere: rewrite one instance's data and re-upload the buffers
      respawnAt.current = t;
      const i = Math.floor(Math.random() * crowd.n);
      crowd.iA[i * 4 + 2] = Math.random();
      crowd.iB[i * 4 + 3] = Math.floor(Math.random() * 8);
      const seen = new Set<THREE.BufferAttribute>();
      for (const p of panels.current) for (const m of p.meshes) for (const k of ['iA', 'iB']) {
        const at = m.geometry.getAttribute(k) as THREE.BufferAttribute;
        if (!seen.has(at)) { at.needsUpdate = true; seen.add(at); }
      }
    }
    const s = st.current;
    s.update += performance.now() - t0;
    s.frames++;
    s.ms += dt * 1000;
    if (dt * 1000 > s.worst) s.worst = dt * 1000;
  });
  return split ? <SplitRender panels={panels} nc={NC} /> : null;
}

/** split view: the same camera and the same members, four forms side by side (A ball, B 4.3-head 3D, C 2D billboards, D planet mini 3D) */
function SplitRender({ panels, nc }: { panels: React.MutableRefObject<Panel[]>; nc: number }) {
  const { gl, camera, scene, size } = useThree();
  // a positive priority takes over the rendering from the canvas
  useFrame(() => {
    const w = size.width / nc, h = size.height;
    gl.setScissorTest(true);
    gl.autoClear = false;
    gl.clear();
    panels.current.forEach((p, i) => {
      panels.current.forEach((o, j) => { o.group.visible = i === j; });
      gl.setViewport(i * w, 0, w, h);
      gl.setScissor(i * w, 0, w, h);
      gl.render(scene, camera);
    });
    panels.current.forEach((o) => { o.group.visible = true; });
    gl.setScissorTest(false);
  }, 1);
  return null;
}

/** DOM versions of the same crowd: the 2D sprite way (N elements) */
function DomCrowd({ q, n, atlasReady }: { q: URLSearchParams; n: number; atlasReady: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const css = q.get('mode') === 'css';
  const st = useRef<Stats>({ frames: 0, ms: 0, render: 0, update: 0, calls: 0, tris: 0, worst: 0, note: '', built: 0 });
  const [size, setSize] = useState({ w: 390, h: 780 });
  useEffect(() => {
    const f = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    f();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  const crowd = useMemo(() => makeCrowd(n, GROUND_HW, (GROUND_HW / (size.w / size.h)) * 0.9 / Math.SQRT1_2), [n, size]);
  useEffect(() => {
    window.__m3 = st.current;
    window.__m3reset = () => Object.assign(st.current, { frames: 0, ms: 0, render: 0, update: 0, worst: 0 });
    if (css) return;
    const els = Array.from(ref.current?.children ?? []) as HTMLElement[];
    let raf = 0, last = performance.now();
    const px = (size.w / (GROUND_HW * 2.15)) ; // pixels per ground unit across
    const loop = (now: number) => {
      const t0 = performance.now();
      const t = now / 1000;
      for (let i = 0; i < els.length; i++) {
        const ph = t * crowd.iD[i * 4] + crowd.iA[i * 4 + 2] * 6.2831853;
        const R = crowd.iA[i * 4 + 3] * 0.9;
        const x = crowd.iA[i * 4] + R * Math.cos(ph), z = crowd.iA[i * 4 + 1] + R * Math.sin(ph);
        const hop = Math.abs(Math.sin(ph * 7)) * 0.1;
        els[i].style.transform = `translate(${size.w / 2 + x * px}px, ${size.h / 2 + z * px * Math.SQRT1_2 - hop * px}px) translate(-50%,-50%)`;
      }
      st.current.update += performance.now() - t0;
      st.current.frames++;
      st.current.ms += now - last;
      st.current.worst = Math.max(st.current.worst, now - last);
      last = now;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [crowd, css, size, atlasReady]);
  // CSS mode: keyframes only (compositor), no JS per frame
  useEffect(() => {
    if (!css) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => { st.current.frames++; st.current.ms += now - last; st.current.worst = Math.max(st.current.worst, now - last); last = now; raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [css]);
  const px = size.w / (GROUND_HW * 2.15);
  return (
    <div ref={ref} className="absolute inset-0 overflow-hidden" style={{ background: '#efe3c9' }}>
      <style>{`@keyframes m3bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}} @keyframes m3orb{from{transform:rotate(0) translateX(var(--r)) rotate(0)}to{transform:rotate(360deg) translateX(var(--r)) rotate(-360deg)}}`}</style>
      {Array.from({ length: n }, (_, i) => {
        const s = crowd.iA[i * 4 + 3] * 2.2 * px;
        const hue = (i * 47) % 360;
        const face = Math.floor(crowd.iB[i * 4 + 3]);
        const inner = (
          <div style={{ position: 'relative', width: s, height: s * 1.134 }}>
            <img src="/kororin/hood/master.webp" alt="" draggable={false} style={{ width: '100%', height: '100%', filter: `hue-rotate(${hue}deg)`, willChange: 'transform' }} />
            <div style={{ position: 'absolute', left: '36%', top: '40%', width: '28%', height: '42%', backgroundImage: 'url(/lab/mini3d/faces.webp)', backgroundSize: '400% 200%', backgroundPosition: `${(face % 4) * 33.333}% ${Math.floor(face / 4) * 100}%` }} />
          </div>
        );
        return css ? (
          <div key={i} style={{ position: 'absolute', left: size.w / 2 + crowd.iA[i * 4] * px, top: size.h / 2 + crowd.iA[i * 4 + 1] * px * Math.SQRT1_2, transform: 'translate(-50%,-50%)' }}>
            <div style={{ ['--r' as string]: `${crowd.iA[i * 4 + 3] * 0.9 * px}px`, animation: `m3orb ${14 / crowd.iD[i * 4]}s linear ${-crowd.iA[i * 4 + 2] * 10}s infinite` }}>
              <div style={{ animation: `m3bob 0.45s ease-in-out ${-crowd.iA[i * 4 + 2]}s infinite` }}>{inner}</div>
            </div>
          </div>
        ) : (
          <div key={i} style={{ position: 'absolute', left: 0, top: 0, willChange: 'transform' }}>{inner}</div>
        );
      })}
    </div>
  );
}

export function Mini3dLab() {
  const [q, setQ] = useState<URLSearchParams | null>(null);
  const [atlas, setAtlas] = useState<Atlas | null>(null);
  const [reals, setReals] = useState<Partial<Record<RealKind, RealBody>> | null>(null);
  const [tris, setTris] = useState(0);
  const [hud, setHud] = useState('');
  useEffect(() => setQ(new URLSearchParams(window.location.search)), []);
  useEffect(() => { loadAtlas().then(setAtlas).catch(() => setAtlas(null)); }, []);
  useEffect(() => {
    Promise.all((['uranus', 'jupiter', 'body43'] as RealKind[]).map((k) => loadReal(k).then((b) => [k, b] as const).catch(() => null))).then((r) => setReals(Object.fromEntries(r.filter(Boolean) as [RealKind, RealBody][])));
  }, []);
  const n = Math.max(1, Math.min(2000, Number(q?.get('n') ?? 12)));
  const debug = q?.get('debug') === '1';
  useEffect(() => {
    if (!debug && !q) return;
    let prev = { f: 0, ms: 0, r: 0, u: 0 };
    const id = window.setInterval(() => {
      const s = window.__m3;
      if (!s) return;
      const df = Math.max(1, s.frames - prev.f);
      const fps = (df / Math.max(1, s.ms - prev.ms)) * 1000;
      setHud(`${fps.toFixed(0)} fps  ${((s.ms - prev.ms) / df).toFixed(1)} ms/frame  js ${((s.render - prev.r + s.update - prev.u) / df).toFixed(2)} ms  worst ${s.worst.toFixed(0)} ms\ncalls ${s.calls}  tris ${s.tris || tris}  n ${n}`);
      prev = { f: s.frames, ms: s.ms, r: s.render, u: s.update };
    }, 1000);
    return () => clearInterval(id);
  }, [debug, q, n, tris]);
  if (!q) return null;
  const mode = q.get('mode') ?? '3d';
  const dom = mode === 'dom' || mode === 'css';
  return (
    <div className="fixed inset-0" style={{ background: '#efe3c9', touchAction: 'none' }}>
      {dom ? (
        <DomCrowd q={q} n={n} atlasReady={!!atlas} />
      ) : atlas && reals ? (
        <Canvas orthographic dpr={Number(q.get('dpr') ?? 1)} gl={{ antialias: true, powerPreference: 'high-performance' }} camera={{ position: [0, 10, 12], zoom: 1 }}>
          <Rig q={q} atlas={atlas} n={n} onTris={setTris} reals={reals} />
        </Canvas>
      ) : null}
      {debug ? (
        <pre data-testid="m3-hud" className="pointer-events-none absolute left-2 top-2 z-10 m-0 font-mono text-[10px] leading-tight text-black/60">{hud}</pre>
      ) : null}
    </div>
  );
}
