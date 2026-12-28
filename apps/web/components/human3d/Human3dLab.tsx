'use client';
// /lab/human3d?skin=3&hair=short&hc=2&beard=full&cover=hijab&ears=dog&look=normal&color=sakura  — the human parts avatar in 3D (spike, PROFILE-HUMAN-3D.md).
// iPhone portrait first: the canvas is the whole screen, slow auto-turn (drag to turn by hand), pickers at the bottom. Query: skin 0..11, hair (short|bob|long|curls|bun|none), hc = hair colour 0..13, beard (full|goatee|none), bc = beard colour (same|0..13),
// cover (hijab|turban|none), cc = cover colour (robe|0..11), ears (dog|cat|rabbit|sheep|wolf|deer|hamster|koala|none), contour (mochi = the one head, default; raw = unwarped model), look (soft|normal|bold|none), color (member colour), turn=0 (stop), view=<yaw deg>, bg=<hex>.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { MEMBER_COLOR_IDS, type MemberColorId } from '@/lib/planet/memberColor';
import { loadHuman3d, type Human3d, type HumanSpec } from '@/lib/human3d/loadHuman';
import { BEARD_IDS, COVER_IDS, HAIR_IDS_ALL as HAIR_IDS } from '@/lib/human3d/parts';
import { CONTOURS, LEGACY_CONTOURS, EARS, HAIR_HEX, LOOKS, SKIN, lchToSrgb } from '@/lib/human3d/palette';

const pick = <T extends string>(v: string | null, all: readonly T[], d: T | null): T | null => (v && (all as readonly string[]).includes(v) ? (v as T) : d);
const num = (v: string | null, max: number, d: number | null) => { const n = v == null || v === '' ? NaN : Number(v); return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n) : d; };
const hex = (t: ReturnType<typeof lchToSrgb>) => `rgb(${t.map((x) => Math.round(x * 255)).join(',')})`;

export function Human3dLab() {
  const host = useRef<HTMLDivElement>(null);
  const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const [spec, setSpec] = useState<HumanSpec>(() => {
    const hair = pick(q.get('hair'), HAIR_IDS, 'short'), beard = pick(q.get('beard'), BEARD_IDS, null), cover = pick(q.get('cover'), COVER_IDS, null);
    return {
      skin: num(q.get('skin'), 11, 3) ?? 3, hair: q.get('hair') === 'none' || !hair ? null : { id: hair, c: num(q.get('hc'), 13, 2) ?? 2 },
      beard: beard ? { id: beard, c: q.get('bc') == null || q.get('bc') === 'same' ? 'same' : num(q.get('bc'), 13, 1) ?? 1 } : null,
      cover: cover ? { id: cover, c: q.get('cc') == null || q.get('cc') === 'robe' ? 'robe' : num(q.get('cc'), 11, 3) ?? 3 } : null,
      ears: q.get('ears') === 'none' ? null : pick(q.get('ears'), EARS, 'dog'), contour: pick(q.get('contour'), [...CONTOURS, ...LEGACY_CONTOURS, 'raw'] as const, 'mochi') ?? 'mochi',
      color: pick(q.get('color'), MEMBER_COLOR_IDS, 'sakura') ?? 'sakura', look: q.get('look') === 'none' ? null : pick(q.get('look'), LOOKS, 'normal'), hairMode: q.get('hm') === 'shell' ? 'shell' : 'sheet',
    };
  });
  const [info, setInfo] = useState('');
  const api = useRef<{ set(h: Human3d): void; spec(s: HumanSpec): void } | null>(null);

  useEffect(() => {
    const el = host.current!; const W = () => el.clientWidth, H = () => el.clientHeight;
    const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(W(), H());
    el.appendChild(renderer.domElement); renderer.domElement.style.touchAction = 'none';
    const scene = new THREE.Scene(); scene.background = new THREE.Color(q.get('bg') ? `#${q.get('bg')}` : '#f3ecd9');
    const cam = new THREE.PerspectiveCamera(22, W() / H(), 0.05, 50);
    const frame = () => { const t = Math.tan((cam.fov * Math.PI) / 360), d = Math.max(4.2, ((0.8 / 2) * 1.15) / (t * cam.aspect)); cam.position.set(0, 0.36, d); cam.lookAt(0, 0.36, 0); }; frame();
    let cur: Human3d | null = null; let yaw = Number(q.get('view') ?? 0); let auto = q.get('turn') !== '0'; let drag: number | null = null; let raf = 0; let last = performance.now();
    api.current = { set(h) { if (cur) { scene.remove(cur.root); cur.dispose(); } cur = h; scene.add(h.root); }, spec(s) { void cur?.setSpec(s); } };
    const onDown = (e: PointerEvent) => { drag = e.clientX; auto = false; }, onMove = (e: PointerEvent) => { if (drag != null) { yaw += (e.clientX - drag) * 0.6; drag = e.clientX; } }, onUp = () => { drag = null; };
    renderer.domElement.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
    const onResize = () => { renderer.setSize(W(), H()); cam.aspect = W() / H(); cam.updateProjectionMatrix(); frame(); }; window.addEventListener('resize', onResize);
    const loop = (t: number) => { raf = requestAnimationFrame(loop); const dt = (t - last) / 1000; last = t; if (auto) yaw += dt * 22; if (cur) cur.root.rotation.y = (yaw * Math.PI) / 180; renderer.render(scene, cam); };
    raf = requestAnimationFrame(loop);
    (window as unknown as { __human3d?: unknown }).__human3d = { yaw: (d: number) => { yaw = d; auto = false; }, stats: () => ({ draws: renderer.info.render.calls, tris: renderer.info.render.triangles, textures: renderer.info.memory.textures, ...(cur?.stats() ?? {}) }) };
    let dead = false; setInfo('loading');
    loadHuman3d().then(async (h) => { if (dead) { h.dispose(); return; } api.current?.set(h); await h.setSpec(spec); setInfo(`human3d: ${h.stats().triangles} tris`); }).catch((e) => setInfo(`error ${String(e).slice(0, 80)}`));
    return () => { dead = true; cancelAnimationFrame(raf); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('resize', onResize); cur?.dispose(); renderer.dispose(); renderer.domElement.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { api.current?.spec(spec); }, [spec]);

  const btn = (on: boolean): React.CSSProperties => ({ padding: '5px 8px', borderRadius: 14, border: '1px solid #b9a98a', background: on ? '#6b5a3c' : '#fff8e8', color: on ? '#fff' : '#4a3d27', fontSize: 12 });
  const row: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 3, alignItems: 'center' };
  const set = (p: Partial<HumanSpec>) => setSpec((s) => ({ ...s, ...p }));
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#f3ecd9' }}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} data-human3d={JSON.stringify(spec)} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 6, display: 'grid', gap: 4, background: 'rgba(243,236,217,.88)', maxHeight: '36%', overflowY: 'auto' }}>
        <div style={{ fontSize: 11, color: '#6b5a3c' }}>{info}</div>
        <div style={row}>{SKIN.map((s, i) => <button key={i} aria-label={`skin ${i}`} style={{ width: 22, height: 22, borderRadius: 11, border: i === spec.skin ? '2px solid #333' : '1px solid #b9a98a', background: hex(lchToSrgb(s)) }} onClick={() => set({ skin: i })} />)}</div>
        <div style={row}>{[null, ...HAIR_IDS].map((h) => <button key={h ?? 'bald'} style={btn((spec.hair?.id ?? null) === h)} onClick={() => set({ hair: h ? { id: h, c: spec.hair?.c ?? 2 } : null })}>{h ?? 'bald'}</button>)}
          {HAIR_HEX.map((c, i) => <button key={c} aria-label={`hair colour ${i}`} style={{ width: 18, height: 18, borderRadius: 9, border: spec.hair?.c === i ? '2px solid #333' : '1px solid #b9a98a', background: c }} onClick={() => spec.hair && set({ hair: { ...spec.hair, c: i } })} />)}</div>
        <div style={row}>{[null, ...BEARD_IDS].map((b) => <button key={b ?? 'nobeard'} style={btn((spec.beard?.id ?? null) === b)} onClick={() => set({ beard: b ? { id: b, c: 'same' } : null })}>{b ?? 'no beard'}</button>)}{[null, ...COVER_IDS].map((c) => <button key={c ?? 'nocover'} style={btn((spec.cover?.id ?? null) === c)} onClick={() => set({ cover: c ? { id: c, c: 'robe' } : null })}>{c ?? 'no cover'}</button>)}</div>
        <div style={row}>{EARS.map((e) => <button key={e} style={btn(e === spec.ears)} onClick={() => set({ ears: e })}>{e}</button>)}</div>
        <div style={row}>{[null, ...LOOKS].map((l) => <button key={l ?? 'nolook'} style={btn((spec.look ?? null) === l)} onClick={() => set({ look: l })}>{l ?? 'look off'}</button>)}</div>
        <div style={row}>{MEMBER_COLOR_IDS.map((c) => <button key={c} style={btn(c === spec.color)} onClick={() => set({ color: c as MemberColorId })}>{c}</button>)}</div>
      </div>
    </div>
  );
}
