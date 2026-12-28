'use client';
// /lab/animalhair — try on the animal hair / wigs (kazari slot) on the 8 animal3d animals: animal, hair style, hair colour (16), fur (member) colour, look, turn. iPad / iPhone portrait: canvas fills the screen, pickers at the bottom (scroll).
// Query: animal, style (none|<id>), hair, color, look (soft|normal|bold|none), view=<yaw deg>, turn=0 (stop), zoom=1 (head close-up), bg=<hex>.  Uses the animal3d loader + lib/animal3d-hair/kazari.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { MEMBER_COLOR_IDS, type MemberColorId } from '@/lib/planet/memberColor';
import { PROFILE_ANIMAL_IDS, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { LOOK_IDS, LOOK_JA, type LookId } from '@/lib/profile/looksOverlay';
import { loadAnimal3d, type Animal3d } from '@/lib/animal3d/loadAnimal';
import { HAIR_COLOURS, HAIR_COLOUR_IDS } from '@/lib/animal3d-hair/palette';
import { FIT } from '@/lib/animal3d-hair/fit';
import { CAP_KINDS, KAZARI_STYLES, allowedStyles, createKazari, createKazariSet, setKazariColour, setKazariSetColours, type CapKind, type CapMode, type KazariStyleId } from '@/lib/animal3d-hair/kazari';

const pick = <T extends string>(v: string | null, all: readonly T[], d: T): T => (v && (all as readonly string[]).includes(v) ? (v as T) : d);
const css = (t: number[]) => `rgb(${t.map((v) => Math.round(v * 255)).join(',')})`;

export function AnimalHairLab() {
  const host = useRef<HTMLDivElement>(null);
  const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const [animal, setAnimal] = useState<ProfileAnimalId>(pick(q.get('animal'), PROFILE_ANIMAL_IDS, 'cat'));
  const [style, setStyle] = useState<KazariStyleId | 'none'>(pick(q.get('style'), ['none', ...KAZARI_STYLES.map((s) => s.id)] as const, 'bob'));
  const [hair, setHair] = useState<string>(pick(q.get('hair'), HAIR_COLOUR_IDS as readonly string[], 'chestnut'));
  const [colour, setColour] = useState<MemberColorId>(pick(q.get('color'), MEMBER_COLOR_IDS, 'sakura'));
  const [look, setLook] = useState<LookId | null>(q.get('look') === 'none' ? null : pick(q.get('look'), LOOK_IDS, 'soft'));
  // round 4 (cap + hair sets): かぶりもの = none | beanie | cap | beret; mode over (cap over the hair) | under (hair cropped under the cap edge) | set (cap + hair painted as one set)
  const [capKind, setCapKind] = useState<CapKind | 'none'>(pick(q.get('cap'), ['none', ...CAP_KINDS.map((c) => c.id)] as const, 'none'));
  const [capMode, setCapMode] = useState<CapMode>(pick(q.get('capmode'), ['over', 'under', 'set'] as const, 'under'));
  const [capColour, setCapColour] = useState<string>(pick(q.get('capcolour'), HAIR_COLOUR_IDS as readonly string[], 'sky'));
  const [info, setInfo] = useState('');
  const api = useRef<{ set(a: Animal3d | null): void; hair(m: THREE.Object3D | null): void; colour(c: string, cap?: string): void; yaw(d: number | null): void; zoom(z: boolean): void } | null>(null);
  const cur = useRef<Animal3d | null>(null);

  useEffect(() => {
    const el = host.current!; const W = () => el.clientWidth, H = () => el.clientHeight;
    const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setPixelRatio(Math.min(3, window.devicePixelRatio || 1)); renderer.setSize(W(), H());
    el.appendChild(renderer.domElement); renderer.domElement.style.touchAction = 'none';
    const scene = new THREE.Scene(); scene.background = new THREE.Color(q.get('bg') ? `#${q.get('bg')}` : '#f3ecd9');
    const cam = new THREE.PerspectiveCamera(22, W() / H(), 0.05, 50); let bbW = 0.5; let zoom = q.get('zoom') === '1'; let animalId: string = 'cat';
    const frame = () => { const t = Math.tan((cam.fov * Math.PI) / 360); if (zoom) { const f = FIT[animalId]; const y = f ? f.c[1] + 0.02 : 0.78; const d = Math.max(0.5 / t, 0.62 / (2 * t * cam.aspect)); cam.position.set(0, y, d); cam.lookAt(0, y, 0); } else { const d = Math.max(4.2, ((bbW / 2) * 1.15) / (t * cam.aspect)); cam.position.set(0, 0.3, d); cam.lookAt(0, 0.3, 0); } };
    frame();
    const group = new THREE.Group(); scene.add(group); let hairMesh: THREE.Object3D | null = null; let yaw = Number(q.get('view') ?? 0); let auto = q.get('turn') !== '0' && q.get('view') == null; let drag: number | null = null; let raf = 0; let last = performance.now();
    api.current = {
      set(a) { if (cur.current && cur.current !== a) { group.remove(cur.current.root); cur.current.dispose(); } if (a) { group.add(a.root); animalId = a.animal; const b = new THREE.Box3().setFromObject(a.root); bbW = b.max.x - b.min.x; frame(); } },
      hair(m) { if (hairMesh) { group.remove(hairMesh); hairMesh.traverse((o) => { const x = o as THREE.Mesh; x.geometry?.dispose(); const mt = x.material as THREE.ShaderMaterial | undefined; (mt?.uniforms?.uAtlas?.value as THREE.Texture | undefined)?.dispose(); mt?.dispose(); }); } hairMesh = m; if (m) group.add(m); },
      colour(c, cap) { if (!hairMesh) return; if (hairMesh.type === 'Group') setKazariSetColours(hairMesh as THREE.Group, c, cap ?? 'sky'); else setKazariColour(hairMesh as THREE.Mesh, c); },
      yaw(d) { if (d == null) auto = true; else { yaw = d; auto = false; } }, zoom(z) { zoom = z; frame(); },
    };
    const onDown = (e: PointerEvent) => { drag = e.clientX; auto = false; }; const onMove = (e: PointerEvent) => { if (drag != null) { yaw += (e.clientX - drag) * 0.6; drag = e.clientX; } }; const onUp = () => { drag = null; };
    renderer.domElement.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
    const onResize = () => { renderer.setSize(W(), H()); cam.aspect = W() / H(); cam.updateProjectionMatrix(); frame(); }; window.addEventListener('resize', onResize);
    const loop = (t: number) => { raf = requestAnimationFrame(loop); const dt = (t - last) / 1000; last = t; if (auto) yaw += dt * 22; group.rotation.y = (yaw * Math.PI) / 180; renderer.render(scene, cam); };
    raf = requestAnimationFrame(loop);
    (window as unknown as { __animalhair?: unknown }).__animalhair = { yaw: (d: number) => { yaw = d; auto = false; }, stats: () => ({ draws: renderer.info.render.calls, tris: renderer.info.render.triangles, textures: renderer.info.memory.textures }) };
    return () => { cancelAnimationFrame(raf); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('resize', onResize); cur.current?.dispose(); renderer.dispose(); renderer.domElement.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allowed = allowedStyles(animal);
  useEffect(() => { // animal + hair (rebuilt when the animal or the style changes; the hair colour is a uniform)
    let dead = false; setInfo('loading');
    (async () => {
      const a = await loadAnimal3d(animal); if (dead) { a.dispose(); return; }
      const prev = cur.current; api.current?.set(a); cur.current = a; void prev;
      await a.setStyle(colour, look); api.current?.hair(null);
      if (capKind !== 'none') { const m = await createKazariSet(animal, { item: style !== 'none' && (allowed as string[]).includes(style) ? style : null, colour: hair, cap: { kind: capKind, mode: capMode, colour: capColour } }, '/animal3d', { dpr: Math.min(3, window.devicePixelRatio || 1) }); if (dead) return; api.current?.hair(m); }
      else if (style !== 'none' && (allowed as string[]).includes(style)) { const m = await createKazari(animal, { item: style, colour: hair }, '/animal3d', { dpr: Math.min(3, window.devicePixelRatio || 1) }); if (dead) return; api.current?.hair(m); }
      setInfo(`${animal} / ${style}${capKind !== 'none' ? ` + ${capKind} (${capMode})` : ''}${style !== 'none' && !(allowed as string[]).includes(style) ? ' (not offered for this animal)' : ''}`);
    })().catch((e) => setInfo(`error ${String(e).slice(0, 80)}`));
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animal, style, capKind, capMode]);
  useEffect(() => { void cur.current?.setStyle(colour, look); }, [colour, look]);
  useEffect(() => { api.current?.colour(hair, capColour); }, [hair, capColour]);
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#f3ecd9' }}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} data-animalhair={`${animal}-${style}-${hair}-${colour}-${look ?? 'none'}-${capKind}-${capMode}`} />
      <Panel {...{ capKind, setCapKind, capMode, setCapMode, capColour, setCapColour, animal, setAnimal, style, setStyle, hair, setHair, colour, setColour, look, setLook, info, allowed, onZoom: (z: boolean) => api.current?.zoom(z), onYaw: (d: number | null) => api.current?.yaw(d) }} />
    </div>
  );
}

function Panel(p: { capKind: CapKind | 'none'; setCapKind(c: CapKind | 'none'): void; capMode: CapMode; setCapMode(m: CapMode): void; capColour: string; setCapColour(c: string): void; animal: ProfileAnimalId; setAnimal(a: ProfileAnimalId): void; style: string; setStyle(s: KazariStyleId | 'none'): void; hair: string; setHair(h: string): void; colour: MemberColorId; setColour(c: MemberColorId): void; look: LookId | null; setLook(l: LookId | null): void; info: string; allowed: KazariStyleId[]; onZoom(z: boolean): void; onYaw(d: number | null): void }) {
  const btn = (on: boolean): React.CSSProperties => ({ padding: '6px 9px', borderRadius: 14, border: '1px solid #b9a98a', background: on ? '#6b5a3c' : '#fff8e8', color: on ? '#fff' : '#4a3d27', fontSize: 13, whiteSpace: 'nowrap' });
  const row: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 4 };
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '46%', overflowY: 'auto', padding: 8, display: 'grid', gap: 6, background: 'rgba(243,236,217,.9)' }}>
      <div style={{ fontSize: 11, color: '#6b5a3c' }}>{p.info}</div>
      <div style={row}>{PROFILE_ANIMAL_IDS.map((a) => <button key={a} style={btn(a === p.animal)} onClick={() => p.setAnimal(a)}>{a}</button>)}</div>
      <div style={row}><button style={btn(p.style === 'none')} onClick={() => p.setStyle('none')}>なし</button>{KAZARI_STYLES.map((s) => { const ok = p.allowed.includes(s.id); return <button key={s.id} disabled={!ok} style={{ ...btn(p.style === s.id), opacity: ok ? 1 : 0.35 }} onClick={() => p.setStyle(s.id)}>{s.ja}</button>; })}</div>
      <div style={row} data-testid="caprow"><span style={{ fontSize: 12, alignSelf: 'center' }}>かぶりもの+かみ</span><button style={btn(p.capKind === 'none')} onClick={() => p.setCapKind('none')}>なし</button>{CAP_KINDS.map((c) => <button key={c.id} style={btn(p.capKind === c.id)} onClick={() => p.setCapKind(c.id)}>{c.ja}</button>)}
        {(['over', 'under', 'set'] as const).map((m) => <button key={m} style={btn(p.capMode === m)} onClick={() => p.setCapMode(m)}>{m === 'over' ? 'かぶせる' : m === 'under' ? 'かみを帽子の下へ' : 'セット'}</button>)}</div>
      <div style={row}>{HAIR_COLOUR_IDS.map((c) => <button key={'cap' + c} aria-label={'cap-' + c} style={{ width: 22, height: 22, borderRadius: 4, border: c === p.capColour ? '3px solid #4a3d27' : '1px solid #b9a98a', background: css(HAIR_COLOURS[c].base) }} onClick={() => p.setCapColour(c)} />)}</div>
      <div style={row}>{HAIR_COLOUR_IDS.map((c) => <button key={c} aria-label={c} style={{ width: 28, height: 28, borderRadius: 14, border: c === p.hair ? '3px solid #4a3d27' : '1px solid #b9a98a', background: css(HAIR_COLOURS[c].base) }} onClick={() => p.setHair(c)} />)}</div>
      <div style={row}>{MEMBER_COLOR_IDS.map((c) => <button key={c} style={btn(c === p.colour)} onClick={() => p.setColour(c)}>{c}</button>)}</div>
      <div style={row}>{[null, ...LOOK_IDS].map((l) => <button key={l ?? 'none'} style={btn(l === p.look)} onClick={() => p.setLook(l)}>{l ? LOOK_JA[l] : 'なし'}</button>)}
        <button style={btn(false)} onClick={() => p.onZoom(true)}>アップ</button><button style={btn(false)} onClick={() => p.onZoom(false)}>全身</button>
        {[0, 35, 90, 180].map((d) => <button key={d} style={btn(false)} onClick={() => p.onYaw(d)}>{d}°</button>)}<button style={btn(false)} onClick={() => p.onYaw(null)}>回す</button></div>
    </div>
  );
}
