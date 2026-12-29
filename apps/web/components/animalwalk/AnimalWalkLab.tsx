'use client';
// /lab/animalwalk?animal=dog&color=ruri&clip=auto|idle|walk|run|turn&speed=1&cam=side|q34|front|back|top|temple&kazari=1
// The skeleton + procedural gait of the 8 animals (ANIMAL-RIG.md). The figure stays at the origin and the ground scrolls at its speed (so a sliding foot is visible against the stripes).
// iPhone portrait first: the canvas is the whole screen, the controls sit in the bottom panel. Speed = the world speed in figure heights per second (the Moon plaza walks at 1.74, the temple at 3.1-4.1).
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { MEMBER_COLOR_IDS, type MemberColorId } from '@/lib/planet/memberColor';
import { PROFILE_ANIMAL_IDS, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { loadAnimal3d, type Animal3d } from '@/lib/animal3d/loadAnimal';
import { createKazari } from '@/lib/animal3d-hair/kazari';
import { STORY_CHARACTERS } from '@/lib/animal3d-rig/story';
import { EMOTES, type ClipName } from '@/lib/animal3d-rig/locomotion';

const pick = <T extends string>(v: string | null, all: readonly T[], d: T): T => (v && (all as readonly string[]).includes(v) ? (v as T) : d);
const CLIP_IDS = ['auto', 'idle', 'walk', 'run', 'turn'] as const;
const CAMS = { side: { yaw: 90, pitch: 3, dist: 4.8, fov: 22, y: 0.17 }, q34: { yaw: 38, pitch: 10, dist: 4.8, fov: 22, y: 0.17 }, front: { yaw: 0, pitch: 4, dist: 4.8, fov: 22, y: 0.17 }, back: { yaw: 180, pitch: 4, dist: 4.8, fov: 22, y: 0.17 }, top: { yaw: 20, pitch: 62, dist: 5, fov: 22, y: 0 }, temple: { yaw: 0, pitch: 27, dist: 10.5, fov: 54, y: 0.15 } } as const;
type CamId = keyof typeof CAMS;
const STR = 0.25;

export function AnimalWalkLab() {
  const host = useRef<HTMLDivElement>(null);
  const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const [animal, setAnimal] = useState<ProfileAnimalId>(pick(q.get('animal'), [...PROFILE_ANIMAL_IDS, ...STORY_CHARACTERS] as unknown as readonly ProfileAnimalId[], 'dog')); // ?animal=fox: the story fox is the 9th character (listed once /animal3d/fox.glb exists)
  const [colour, setColour] = useState<MemberColorId>(pick(q.get('color'), MEMBER_COLOR_IDS, 'sakura'));
  const [clip, setClip] = useState<(typeof CLIP_IDS)[number]>(pick(q.get('clip'), CLIP_IDS, 'auto'));
  const [speed, setSpeed] = useState(Number(q.get('speed') ?? 1));
  const [cam, setCam] = useState<CamId>(pick(q.get('cam'), Object.keys(CAMS) as CamId[], 'q34'));
  const [kazari, setKazari] = useState(q.get('kazari') === '1');
  const [story, setStory] = useState<ProfileAnimalId[]>([]); // story characters (the fox) whose model exists: the 9th, 10th... character, never in the profile list
  useEffect(() => { STORY_CHARACTERS.forEach((c) => void fetch(`/animal3d/${c}.glb`, { method: 'HEAD' }).then((r) => { if (r.ok) setStory((x) => [...x, c as unknown as ProfileAnimalId]); }).catch(() => {})); }, []);
  const [info, setInfo] = useState(''); const [hud, setHud] = useState('');
  const st = useRef({ animal: null as Animal3d | null, speed, clip, cam, kazari, scene: null as THREE.Scene | null, hair: null as THREE.Object3D | null, omega: 2.2 });
  Object.assign(st.current, { speed, clip, cam });

  useEffect(() => {
    const el = host.current!; const W = () => el.clientWidth, H = () => el.clientHeight;
    const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(W(), H()); el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#efe6cc'); st.current.scene = scene; const camera = new THREE.PerspectiveCamera(22, W() / H(), 0.05, 80);
    const ground = new THREE.Group(); scene.add(ground); for (let i = -30; i < 30; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 0.02), new THREE.MeshBasicMaterial({ color: i % 4 === 0 ? 0x8a7a55 : 0xb8a982 })); m.rotation.x = -Math.PI / 2; m.position.set(0, 0.0005, i * STR); ground.add(m); }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: 0xe4d9b8 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.001; scene.add(floor);
    const place = () => { const c = CAMS[st.current.cam]; camera.fov = c.fov; camera.aspect = W() / H(); camera.updateProjectionMatrix(); const p = (c.pitch * Math.PI) / 180, yw = (c.yaw * Math.PI) / 180; camera.position.set(Math.sin(yw) * Math.cos(p) * c.dist, c.y + Math.sin(p) * c.dist, Math.cos(yw) * Math.cos(p) * c.dist); camera.lookAt(0, c.y, 0); };
    const onResize = () => { renderer.setSize(W(), H()); place(); }; window.addEventListener('resize', onResize);
    let raf = 0, last = performance.now(), worldZ = 0, frames = 0, acc = 0, fps = 0, slide = 0; const prevF: (THREE.Vector3 | null)[] = [null, null];
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (t - last) / 1000); last = t; place(); const a = st.current.animal;
      if (a?.rig) {
        const c = st.current.clip; if (c === 'auto') a.setMoveSpeed(st.current.speed); else a.play(c as ClipName, { speed: c === 'turn' ? st.current.omega : st.current.speed, blend: 0.15 });
        a.update(dt); worldZ += a.rig.loco.v * dt; ground.position.z = -(((worldZ % (STR * 4)) + STR * 4) % (STR * 4));
        // foot slide (planted ankle ground-frame speed, px/s at the 390x844 front camera = 700 px per height)
        a.root.updateMatrixWorld(true); let worst = 0; (['footL', 'footR'] as const).forEach((n, i) => { const p = a.rig!.bones[n].getWorldPosition(new THREE.Vector3()); p.z += worldZ; const planted = (a.rig!.loco.lastPose?.stance[i] ?? false) && p.y < a.rig!.dims.ankleY + 0.0008; if (planted && prevF[i] && dt > 0) worst = Math.max(worst, (p.distanceTo(prevF[i]!) / dt) * 700); prevF[i] = planted ? p : null; }); if (a.rig.loco.settled) slide = Math.max(slide * 0.97, worst);
      }
      renderer.render(scene, camera); frames++; acc += dt; if (acc > 0.5) { fps = frames / acc; frames = 0; acc = 0; setHud(`${a?.rig ? a.rig.loco.clip : 'unskinned'} v ${(a?.rig?.loco.v ?? 0).toFixed(2)} h/s · ${(a?.rig?.loco.lastF ?? 0).toFixed(1)} cyc/s · slide ${slide.toFixed(1)} px/s · ${fps.toFixed(0)} fps · ${renderer.info.render.calls} draws ${renderer.info.render.triangles} tris`); }
    };
    raf = requestAnimationFrame(loop);
    (window as unknown as { __animalwalk?: unknown }).__animalwalk = { get animal() { return st.current.animal; }, emote: (n: never) => st.current.animal?.emote(n) };
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); st.current.animal?.dispose(); renderer.dispose(); renderer.domElement.remove(); };
  }, []);

  const attachHair = async (a: Animal3d, on: boolean) => {
    const s = st.current; if (s.hair) { s.hair.removeFromParent(); s.hair = null; } if (!on || !a.rig) return;
    const m = await createKazari(a.animal, { item: 'bob', colour: 'honey' }, '/animal3d', { dpr: 2 }); if (s.animal !== a) return; a.rig.attach(m, 'head'); s.hair = m;
  };
  useEffect(() => { // load the animal
    let dead = false; setInfo('loading');
    loadAnimal3d(animal).then(async (a) => { if (dead) { a.dispose(); return; } const s = st.current; if (s.animal) { s.animal.root.removeFromParent(); s.animal.dispose(); } s.animal = a; s.scene?.add(a.root); await a.setStyle(colour, 'normal'); setInfo(`${animal}: ${a.triangles} tris, ${a.rig ? a.rig.skeleton.bones.length + ' bones' : 'no skeleton'}`); await attachHair(a, st.current.kazari); }).catch((e) => setInfo(`error ${String(e).slice(0, 80)}`));
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animal]);
  useEffect(() => { void st.current.animal?.setStyle(colour, 'normal'); }, [colour]);
  useEffect(() => { st.current.kazari = kazari; if (st.current.animal) void attachHair(st.current.animal, kazari); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [kazari]);

  const btn = (on: boolean): React.CSSProperties => ({ padding: '5px 8px', borderRadius: 14, border: '1px solid #b9a98a', background: on ? '#6b5a3c' : '#fff8e8', color: on ? '#fff' : '#4a3d27', fontSize: 12 });
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#efe6cc' }}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} data-animalwalk={`${animal}-${colour}-${clip}`} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 8, display: 'grid', gap: 5, background: 'rgba(243,236,217,.9)' }}>
        <div style={{ fontSize: 11, color: '#6b5a3c' }}>{info} · {hud}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{[...PROFILE_ANIMAL_IDS, ...story].map((a) => <button key={a} style={btn(a === animal)} onClick={() => setAnimal(a)}>{a}</button>)}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{MEMBER_COLOR_IDS.map((c) => <button key={c} style={btn(c === colour)} onClick={() => setColour(c)}>{c}</button>)}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{CLIP_IDS.map((c) => <button key={c} style={btn(c === clip)} onClick={() => setClip(c)}>{c}</button>)}<span style={{ width: 8 }} />{(Object.keys(CAMS) as CamId[]).map((c) => <button key={c} style={btn(c === cam)} onClick={() => setCam(c)}>{c}</button>)}</div>
        <label style={{ fontSize: 12, color: '#4a3d27', display: 'flex', alignItems: 'center', gap: 6 }}>speed {speed.toFixed(2)} h/s<input type="range" min={0} max={5} step={0.05} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} style={{ flex: 1 }} /></label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}><button style={btn(kazari)} onClick={() => setKazari(!kazari)}>kazari (hair on the head bone)</button>{EMOTES.map((e) => <button key={e} style={btn(false)} onClick={() => st.current.animal?.emote(e)}>{e}</button>)}</div>
      </div>
    </div>
  );
}
