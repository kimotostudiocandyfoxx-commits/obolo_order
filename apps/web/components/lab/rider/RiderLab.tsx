'use client';
// /lab/rider?form=jupiter|mercury&animal=dog&color=sakura&look=normal&cam=q34&mode=straddle|side&fly=1
// The user's animal RIDING its mount: Bati on Jupiter, the jelly on Mercury (RIDER.md). Lab only: no server, no kazari. iPhone portrait first; the controls sit in the bottom panel.
// Bati flies (a bobbing loop + the wing flaps of the planet-mini Bati); the rider is parented to Bati's back seat and carried by it.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { MEMBER_COLOR_IDS, type MemberColorId } from '@/lib/planet/memberColor';
import { PROFILE_ANIMAL_IDS, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { LOOK_IDS, type LookId } from '@/lib/profile/looksOverlay';
import { createMount, createRider, flightAt, type Mount, type Rider, type BatiRideForm as RideForm } from '@/lib/rider/rider';
import { ROBE_IDS, type RobeId } from '@/lib/profile/robePattern';
import type { RideMode } from '@/lib/rider/ridePose';

const pick = <T extends string>(v: string | null, all: readonly T[], d: T): T => (v && (all as readonly string[]).includes(v) ? (v as T) : d);
const CAMS = { side: { yaw: 90, pitch: 4 }, q34: { yaw: 40, pitch: 12 }, front: { yaw: 0, pitch: 6 }, back: { yaw: 180, pitch: 8 }, top: { yaw: 25, pitch: 55 } } as const;
type CamId = keyof typeof CAMS;

export default function RiderLab() {
  const host = useRef<HTMLDivElement>(null);
  const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const [form, setForm] = useState<RideForm>(pick(q.get('form'), ['jupiter', 'mercury'] as const, 'jupiter'));
  const [animal, setAnimal] = useState<ProfileAnimalId>(pick(q.get('animal'), PROFILE_ANIMAL_IDS, 'dog'));
  const [colour, setColour] = useState<MemberColorId>(pick(q.get('color'), MEMBER_COLOR_IDS, 'sakura'));
  const [look, setLook] = useState<LookId>(pick(q.get('look'), LOOK_IDS, 'normal'));
  const [cam, setCam] = useState<CamId>(pick(q.get('cam'), Object.keys(CAMS) as CamId[], 'q34'));
  const [robe, setRobe] = useState<RobeId>(pick(q.get('robe'), ROBE_IDS, 'classic' as RobeId));
  const [mode, setMode] = useState<RideMode>(pick(q.get('mode'), ['straddle', 'side'] as const, 'straddle'));
  const [fly, setFly] = useState(q.get('fly') !== '0');
  const [info, setInfo] = useState(''); const [hud, setHud] = useState('');
  const st = useRef({ mount: null as Mount | null, rider: null as Rider | null, scene: null as THREE.Scene | null, cam, fly, mode, form, base: new THREE.Vector3() });
  Object.assign(st.current, { cam, fly, mode });

  useEffect(() => {
    const el = host.current!; const W = () => el.clientWidth, H = () => el.clientHeight;
    const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(W(), H()); el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#dfe9f5'); st.current.scene = scene; const camera = new THREE.PerspectiveCamera(28, W() / H(), 0.02, 60);
    const onResize = () => renderer.setSize(W(), H()); window.addEventListener('resize', onResize);
    let raf = 0, last = performance.now(), frames = 0, acc = 0, fps = 0, clock = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (t - last) / 1000); last = t; const s = st.current; const m = s.mount, r = s.rider; if (!m) return;
      clock += dt; if (s.fly) flightAt(clock, m.root); else { m.root.position.set(0, 0, 0); m.root.rotation.set(0, 0, 0); }
      if (r) { r.tune.mode = s.mode; r.update(dt); } else m.bati.tick(dt);
      m.root.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(m.root); const c = bb.getCenter(new THREE.Vector3()); const size = bb.getSize(new THREE.Vector3()); const rad = Math.max(size.x, size.y, size.z) * 1.25;
      const cc = CAMS[s.cam]; const p = (cc.pitch * Math.PI) / 180, y = (cc.yaw * Math.PI) / 180; const d = rad / Math.tan((28 * Math.PI) / 360) / 2 * (W() / H() < 0.7 ? 0.7 / (W() / H()) : 1);
      camera.aspect = W() / H(); camera.updateProjectionMatrix(); const base = s.base.set(0, 0.4, 0); void base; camera.position.set(Math.sin(y) * Math.cos(p) * d, 0.5 + Math.sin(p) * d, Math.cos(y) * Math.cos(p) * d); camera.lookAt(0, 0.62, 0); void c;
      renderer.render(scene, camera); frames++; acc += dt; if (acc > 0.5) { fps = frames / acc; frames = 0; acc = 0; setHud(`${fps.toFixed(0)} fps · ${renderer.info.render.calls} draws ${renderer.info.render.triangles} tris`); }
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); st.current.rider?.dispose(); renderer.dispose(); renderer.domElement.remove(); };
  }, []);

  useEffect(() => { // (re)build the mount + rider
    let dead = false; setInfo('loading'); const s = st.current;
    (async () => {
      try {
        s.rider?.dispose(); s.rider = null;
        if (!s.mount || s.form !== form) { s.mount?.bati.dispose(); s.mount = null; const m = await createMount(form); if (dead) return; s.mount = m; s.form = form; s.scene?.add(m.root); }
        const r = await createRider(animal, colour, look, s.mount!, { robe, tune: { mode: st.current.mode } }); if (dead) { r.dispose(); return; } s.rider = r;
        setInfo(`${animal} on ${form}: ${r.animal.triangles} tris + mount`);
      } catch (e) { setInfo(`error ${String(e).slice(0, 90)}`); }
    })();
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, animal]);
  useEffect(() => { void st.current.rider?.setStyle(colour, look, robe); }, [colour, look, robe]);

  const btn = (on: boolean): React.CSSProperties => ({ padding: '5px 8px', borderRadius: 14, border: '1px solid #b9a98a', background: on ? '#6b5a3c' : '#fff8e8', color: on ? '#fff' : '#4a3d27', fontSize: 12 });
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#dfe9f5' }}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} data-rider={`${form}-${animal}-${colour}-${look}`} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 8, display: 'grid', gap: 5, background: 'rgba(243,236,217,.9)' }}>
        <div style={{ fontSize: 11, color: '#6b5a3c' }}>{info} · {hud}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{(['jupiter', 'mercury'] as const).map((f) => <button key={f} style={btn(f === form)} onClick={() => setForm(f)}>{f === 'jupiter' ? 'Jupiter · Bati' : 'Mercury · jelly'}</button>)}<button style={btn(fly)} onClick={() => setFly(!fly)}>fly</button>{(['straddle', 'side'] as const).map((m) => <button key={m} style={btn(m === mode)} onClick={() => setMode(m)}>{m}</button>)}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{PROFILE_ANIMAL_IDS.map((a) => <button key={a} style={btn(a === animal)} onClick={() => setAnimal(a)}>{a}</button>)}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{MEMBER_COLOR_IDS.map((c) => <button key={c} style={btn(c === colour)} onClick={() => setColour(c)}>{c}</button>)}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{ROBE_IDS.map((r) => <button key={r} style={btn(r === robe)} onClick={() => setRobe(r)}>{r}</button>)}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{LOOK_IDS.map((l) => <button key={l} style={btn(l === look)} onClick={() => setLook(l)}>{l}</button>)}<span style={{ width: 8 }} />{(Object.keys(CAMS) as CamId[]).map((c) => <button key={c} style={btn(c === cam)} onClick={() => setCam(c)}>{c}</button>)}</div>
      </div>
    </div>
  );
}
