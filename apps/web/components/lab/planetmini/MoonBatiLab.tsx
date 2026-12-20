'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { createMoonBati, MOON_CARRY_NAMES, MOON_WING_NAMES, parseCarry, parseWing, type MoonBati, type MoonCarry, type MoonWing } from './moonBati';

type View = 'front' | 'side' | 'back' | 'close';
type Mode = 'idle' | 'fly' | 'follow' | 'present';
const VIEWS: View[] = ['front', 'side', 'back', 'close'], MODES: Mode[] = ['idle', 'fly', 'follow', 'present'];
/** camera [position, target] per view (the Bati is about 1 unit tall, feet at y = 0) */
const CAM: Record<View, [number[], number[]]> = {
  front: [[0, 0.62, 3.1], [0, 0.55, 0]], side: [[3.1, 0.62, 0.2], [0, 0.55, 0]], back: [[0, 0.7, -3.1], [0, 0.55, 0]], close: [[0.9, 0.78, 1.7], [0, 0.55, -0.05]],
};
const FOLLOW_RATE = 6; // lib/moon3d/feel.ts

export function MoonBatiLab() {
  const host = useRef<HTMLDivElement>(null);
  const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const [wing, setWing] = useState<MoonWing>(parseWing(q.get('wing')));
  const [carry, setCarry] = useState<MoonCarry | 0>(q.get('carry') === '0' ? 0 : parseCarry(q.get('carry')));
  const [view, setView] = useState<View>((VIEWS.find((v) => v === q.get('view')) ?? 'front'));
  const [mode, setMode] = useState<Mode>((MODES.find((v) => v === q.get('mode')) ?? 'idle'));
  const api = useRef<{ setWing: (w: MoonWing) => void; setCarry: (c: MoonCarry | 0) => void; setView: (v: View) => void; setMode: (m: Mode) => void } | null>(null);
  useEffect(() => { api.current?.setWing(wing); }, [wing]);
  useEffect(() => { api.current?.setCarry(carry); }, [carry]);
  useEffect(() => { api.current?.setView(view); }, [view]);
  useEffect(() => { api.current?.setMode(mode); }, [mode]);

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#f3ead6');
    scene.add(new THREE.HemisphereLight('#fffaf0', '#d9cfe8', 1.5));
    const sun = new THREE.DirectionalLight('#fff6e6', 1.6); sun.position.set(2, 4, 3); scene.add(sun);
    const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
    // ground disc (flat cream), only a hint
    const ground = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshLambertMaterial({ color: '#efe4cb' })); ground.rotation.x = -Math.PI / 2; scene.add(ground);
    const bati: MoonBati = createMoonBati({ wing, carry });
    const holder = new THREE.Group(); holder.add(bati.root); scene.add(holder);
    // follow mode: a stand-in hero walks a circle, Bati trails behind-right (the plaza's FOLLOW_RATE lerp, bob 0.12 + sin(2.1 t) * 0.05)
    const hero = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.9, 6, 12), new THREE.MeshLambertMaterial({ color: '#cfc2ea' })); hero.position.y = 0.9; hero.visible = false; scene.add(hero);
    let view0: View = view, mode0: Mode = mode, t = 0;
    const freeze = q.get('t') !== null ? Number(q.get('t')) : null;
    const hp = new THREE.Vector3(), bp = new THREE.Vector3(1.4, 0, -1.2), look = new THREE.Vector3(), cp = new THREE.Vector3();
    const resize = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); };
    resize(); window.addEventListener('resize', resize);
    const applyMode = () => {
      hero.visible = mode0 === 'follow';
      bati.state.flapAmp = mode0 === 'idle' ? 0.45 : 1; bati.state.lean = mode0 === 'fly' ? 0.28 : 0; bati.state.presented = mode0 === 'present' ? 1 : 0;
      if (mode0 !== 'follow') { holder.position.set(0, 0, 0); holder.rotation.set(0, 0, 0); }
    };
    applyMode();
    api.current = {
      setWing: (w) => bati.setWing(w), setCarry: (c) => bati.setCarry(c), setView: (v) => { view0 = v; }, setMode: (m) => { mode0 = m; applyMode(); },
    };
    const step = (dt: number) => {
      t += dt;
      if (mode0 === 'follow') {
        const a = t * 0.45, R = 4.5;
        hp.set(Math.cos(a) * R, 0, Math.sin(a) * R); hero.position.set(hp.x, 0.9, hp.z);
        const tan = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), side = new THREE.Vector3(-tan.z, 0, tan.x);
        bati.state.swayX = Math.sin(t * 1.3) * 0.5; bati.state.swayZ = Math.cos(t * 0.9) * 0.3;
        const want = hp.clone().addScaledVector(tan, -1.5).addScaledVector(side, 1.1);
        bp.lerp(want, 1 - Math.exp(-FOLLOW_RATE * dt));
        holder.position.set(bp.x, 0.12 + Math.sin(t * 2.1) * 0.05, bp.z);
        holder.rotation.y = Math.atan2(tan.x, tan.z);
        hero.rotation.y = Math.atan2(tan.x, tan.z);
        look.copy(bp).lerp(hp, 0.5); cp.set(look.x * 1.5 + 0, 2.6, look.z * 1.5);
        cam.position.lerp(cp, 0.1); cam.lookAt(look.x, 0.8, look.z);
        return;
      }
      const [p, tg] = CAM[view0]; cam.position.set(p[0], p[1], p[2]); cam.lookAt(tg[0], tg[1], tg[2]);
      if (mode0 === 'fly') { holder.position.y = 0.2 + Math.sin(t * 2.6 * 1.25) * 0.035; bati.state.swayX = 0.5 * Math.sin(t * 0.9); }
      if (mode0 === 'present') holder.position.y = 0.35;
    };
    let raf = 0, last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (freeze === null) { bati.tick(dt); step(dt); }
      renderer.render(scene, cam);
      raf = requestAnimationFrame(frame);
    };
    if (freeze !== null) { bati.tick(freeze); step(0.001); }
    raf = requestAnimationFrame(frame);
    (window as unknown as { __moonBati: unknown }).__moonBati = { bati, tickTo: (s: number) => { bati.tick(s); step(0.001); }, stats: () => bati.stats(), setWing: (w: MoonWing) => bati.setWing(w), setCarry: (c: MoonCarry | 0) => bati.setCarry(c), setView: (v: View) => { view0 = v; step(0); }, setMode: (m: Mode) => { mode0 = m; applyMode(); } };
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); bati.dispose(); renderer.dispose(); renderer.domElement.remove(); api.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const btn = (on: boolean) => ({ padding: '6px 12px', borderRadius: 14, border: '1px solid #b9a6e2', background: on ? '#b9a6e2' : '#fff8e8', color: '#4a3d6a', font: '600 13px system-ui', cursor: 'pointer' } as const);
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />
      {q.get('ui') !== '0' && <div data-ui style={{ position: 'absolute', left: 12, top: 12, display: 'flex', gap: 6, flexWrap: 'wrap', maxWidth: 'calc(100% - 24px)' }}>
        {([1, 2, 3] as MoonWing[]).map((w) => <button key={w} style={btn(wing === w)} onClick={() => setWing(w)}>{w} {MOON_WING_NAMES[w]}</button>)}
        {([1, 2, 3] as MoonCarry[]).map((c) => <button key={'c' + c} style={btn(carry === c)} onClick={() => setCarry(c)}>carry {c} {MOON_CARRY_NAMES[c]}</button>)}
        {VIEWS.map((v) => <button key={v} style={btn(view === v)} onClick={() => setView(v)}>{v}</button>)}
        {MODES.map((m) => <button key={m} style={btn(mode === m)} onClick={() => setMode(m)}>{m}</button>)}
      </div>}
    </div>
  );
}
