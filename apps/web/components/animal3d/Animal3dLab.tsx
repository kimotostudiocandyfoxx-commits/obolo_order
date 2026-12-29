'use client';
// /lab/animal3d?animal=dog&color=ruri&look=soft  — the 8 default-profile animals in 3D (Phase C), member-colour recolour in the shader, 3 looks as baked overlays.
// iPhone portrait first: the canvas is the whole screen, a slow auto-turn (drag to turn by hand), pickers at the bottom. Query: animal, color, look (soft|normal|bold|none), turn=0 (stop), view=<yaw deg>, bg=<hex>, outline=0|1
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { MEMBER_COLOR_IDS, type MemberColorId } from '@/lib/planet/memberColor';
import { PROFILE_ANIMAL_IDS, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { STORY_CHARACTERS } from '@/lib/animal3d-rig/story';
import { LOOK_IDS, LOOK_JA, type LookId } from '@/lib/profile/looksOverlay';
import { ROBE_IDS, ROBE_JA, type RobeId } from '@/lib/profile/robePattern';
import { loadAnimal3d, type Animal3d } from '@/lib/animal3d/loadAnimal';

const pick = <T extends string>(v: string | null, all: readonly T[], d: T): T => (v && (all as readonly string[]).includes(v) ? (v as T) : d);

export function Animal3dLab() {
  const host = useRef<HTMLDivElement>(null);
  const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const [animal, setAnimal] = useState<ProfileAnimalId>(pick(q.get('animal'), [...PROFILE_ANIMAL_IDS, ...STORY_CHARACTERS] as unknown as readonly ProfileAnimalId[], 'dog')); // ?animal=fox: the story fox (not a profile animal), listed once /animal3d/fox.glb exists
  const [story, setStory] = useState<ProfileAnimalId[]>([]);
  useEffect(() => { STORY_CHARACTERS.forEach((c) => void fetch(`/animal3d/${c}.glb`, { method: 'HEAD' }).then((r) => { if (r.ok) setStory((x) => [...x, c as unknown as ProfileAnimalId]); }).catch(() => {})); }, []);
  const [colour, setColour] = useState<MemberColorId>(pick(q.get('color'), MEMBER_COLOR_IDS, 'sakura'));
  const [robe, setRobe] = useState<RobeId>(pick(q.get('robe'), ROBE_IDS, 'classic'));
  const [look, setLook] = useState<LookId | null>(q.get('look') === 'none' ? null : pick(q.get('look'), LOOK_IDS, 'normal'));
  const [info, setInfo] = useState('');
  const api = useRef<{ set(a: Animal3d | null): void; style(c: MemberColorId, l: LookId | null, r: RobeId): void } | null>(null);

  useEffect(() => {
    const el = host.current!; const W = () => el.clientWidth, H = () => el.clientHeight;
    const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(W(), H());
    el.appendChild(renderer.domElement); renderer.domElement.style.touchAction = 'none';
    const scene = new THREE.Scene(); scene.background = new THREE.Color(q.get('bg') ? `#${q.get('bg')}` : '#f3ecd9');
    const cam = new THREE.PerspectiveCamera(22, W() / H(), 0.05, 50); let bbW = 0.5;
    // the figure sits in the part above the picker panel (bottom ~24%): look a little below its middle, far enough to fit the figure's width
    const frame = () => { const t = Math.tan((cam.fov * Math.PI) / 360), d = Math.max(4.2, ((bbW / 2) * 1.15) / (t * cam.aspect)); cam.position.set(0, 0.3, d); cam.lookAt(0, 0.3, 0); };
    frame();
    let cur: Animal3d | null = null; let yaw = Number(q.get('view') ?? 0); let auto = q.get('turn') !== '0'; let drag: number | null = null; let raf = 0; let last = performance.now();
    api.current = {
      set(a) { if (cur) { scene.remove(cur.root); cur.dispose(); } cur = a; if (a) { scene.add(a.root); const b = new THREE.Box3().setFromObject(a.root); bbW = b.max.x - b.min.x; frame(); } },
      style(c, l, r) { void cur?.setStyle(c, l, r); },
    };
    const onDown = (e: PointerEvent) => { drag = e.clientX; auto = false; }; const onMove = (e: PointerEvent) => { if (drag != null) { yaw += (e.clientX - drag) * 0.6; drag = e.clientX; } }; const onUp = () => { drag = null; };
    renderer.domElement.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
    const onResize = () => { renderer.setSize(W(), H()); cam.aspect = W() / H(); cam.updateProjectionMatrix(); frame(); }; window.addEventListener('resize', onResize);
    const loop = (t: number) => { raf = requestAnimationFrame(loop); const dt = (t - last) / 1000; last = t; if (auto) yaw += dt * 22; if (cur) cur.root.rotation.y = (yaw * Math.PI) / 180; renderer.render(scene, cam); };
    raf = requestAnimationFrame(loop);
    (window as unknown as { __animal3d?: unknown }).__animal3d = { yaw: (d: number) => { yaw = d; auto = false; }, stats: () => ({ draws: renderer.info.render.calls, tris: renderer.info.render.triangles, textures: renderer.info.memory.textures }) };
    return () => { cancelAnimationFrame(raf); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('resize', onResize); cur?.dispose(); renderer.dispose(); renderer.domElement.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { // load the animal
    let dead = false; setInfo('loading');
    loadAnimal3d(animal).then((a) => { if (dead) { a.dispose(); return; } api.current?.set(a); void a.setStyle(colour, look, robe); setInfo(`${animal}: ${a.triangles} tris`); }).catch((e) => setInfo(`error ${String(e).slice(0, 80)}`));
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animal]);
  useEffect(() => { api.current?.style(colour, look, robe); }, [colour, look, robe]);

  const btn = (on: boolean): React.CSSProperties => ({ padding: '6px 9px', borderRadius: 14, border: '1px solid #b9a98a', background: on ? '#6b5a3c' : '#fff8e8', color: on ? '#fff' : '#4a3d27', fontSize: 13 });
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#f3ecd9' }}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} data-animal3d={`${animal}-${colour}-${look ?? 'none'}${robe === 'classic' ? '' : `-${robe}`}`} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 8, display: 'grid', gap: 6, background: 'rgba(243,236,217,.85)' }}>
        <div style={{ fontSize: 11, color: '#6b5a3c' }}>{info}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{[...PROFILE_ANIMAL_IDS, ...story].map((a) => <button key={a} style={btn(a === animal)} onClick={() => setAnimal(a)}>{a}</button>)}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{MEMBER_COLOR_IDS.map((c) => <button key={c} style={btn(c === colour)} onClick={() => setColour(c)}>{c}</button>)}</div>
        <div style={{ display: 'flex', gap: 4 }}>{[null, ...LOOK_IDS].map((l) => <button key={l ?? 'none'} style={btn(l === look)} onClick={() => setLook(l)}>{l ? LOOK_JA[l] : 'なし'}</button>)}</div>
        <div style={{ display: 'flex', gap: 4 }}>{ROBE_IDS.map((r) => <button key={r} style={btn(r === robe)} onClick={() => setRobe(r)}>{ROBE_JA[r]}</button>)}</div>
      </div>
    </div>
  );
}
