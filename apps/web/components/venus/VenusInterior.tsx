'use client';
// The INSIDE of the hall mushroom house (owner 2026-12-30): a round room in the mushroom's stem under the cap; the member's OWN past programmes stand as small discs on a spiral SHELF that winds up round the central column,
// newest at the bottom by the door. Drag up / down = climb the spiral (older programmes), the camera follows the shelf at eye height; tap the disc in front = open it in the radio player (resume, dial, +-15 s, speed); でる = the door.
// Its own scene (<= 30 draws, measured about 9). The pure layout is lib/venus/archive.ts. Lab: /lab/venus?inside=1 (fake past works ?own=N).
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VenusSource, PastWork } from '@/lib/venus/types';
import { ARCHIVE, genreOf } from '@/lib/venus/config';
import { cameraFor, createScroller, dateLabel, dragScroll, frontIndex, slotOfIndex, stepScroll, windowOf } from '@/lib/venus/archive';
import { pickScreen } from '@/lib/venus/cookies';
import { createFakeEngine, formatTime, type KV } from '@/lib/venus/radioResume';
import { venusTierSettings } from '@/lib/venus/tier';
import { reportGlOk } from '@/lib/gl/report';
import { RadioPlayer } from './RadioPlayer';
import { VenusInteriorPainted } from './VenusInteriorPainted';

export type VenusInteriorProps = { source: VenusSource; /** someone else's tower: look and listen, arrange nothing */ guest?: boolean; manual?: boolean; reducedMotion?: boolean; onExit?: () => void };
export type InteriorApi = { step(sec: number, hz?: number): void; state(): Record<string, unknown>; stats(): Record<string, unknown>; focus(i: number): void; drag(dy: number): void; tapFront(): string; flush(): Promise<void> };
const T = { out: 'でる', open: 'ひらく', empty: 'まだ ばんぐみが ないよ', hint: 'うえへ ひっぱると ふるい ばんぐみ' };
const FALLBACK_KV = (): KV => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; };

/** the waffle-cone honeycomb of the My Hall building (the ice-cream cone tower): a tiny canvas texture, tan with darker diagonal grooves */
function waffle(rx: number, ry: number): THREE.Texture {
  /* the painted waffle tile (venusI1, public/venus/waffle.webp); big cells, so fewer repeats than the old canvas grid */
  const t = new THREE.TextureLoader().load('/venus/waffle.webp'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx / 0.8, ry / 0.8); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** the painted room by default (public/venus/inside.webp); the 3D spiral with `?inside3d=1` */
export function VenusInterior(p: VenusInteriorProps) {
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('inside3d') !== '1') return <VenusInteriorPainted source={p.source} guest={p.guest} manual={p.manual} onExit={p.onExit} />;
  return <VenusInterior3d {...p} />;
}
function VenusInterior3d(p: VenusInteriorProps) {
  const host = useRef<HTMLDivElement>(null); const api = useRef<{ open: (i: number) => void } | null>(null);
  const [items, setItems] = useState<PastWork[] | null>(null); const [front, setFront] = useState(0); const [playing, setPlaying] = useState<PastWork | null>(null);
  const kv = useMemo((): KV => { try { return window.localStorage; } catch { return FALLBACK_KV(); } }, []);
  useEffect(() => { let on = true; void p.source.ownPast().then((r) => { if (on) setItems(r.slice(0, ARCHIVE.cap)); }).catch(() => { if (on) setItems([]); }); return () => { on = false; }; }, [p.source]);
  useEffect(() => {
    if (!items) return; const el = host.current!; let raf = 0; let disposed = false; const n = items.length; const tierS = venusTierSettings();
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!p.manual }); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tierS.maxDpr)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.prepend(renderer.domElement); renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#efc3b2'); scene.fog = new THREE.Fog('#efc3b2', 14, 46);
    const H = Math.max(9, (n / ARCHIVE.perTurn) * ARCHIVE.rise + 5); const R = ARCHIVE.roomR;
    scene.add(new THREE.HemisphereLight('#fff1e2', '#d9a08e', 1.5)); scene.add(new THREE.AmbientLight('#fff0e4', 0.9)); const sun = new THREE.DirectionalLight('#fff0d4', 1.4); sun.position.set(-3, 10, 4); scene.add(sun);
    const own: { geo: THREE.BufferGeometry; mat: THREE.Material }[] = []; const add = (m: THREE.Mesh) => { scene.add(m); own.push({ geo: m.geometry, mat: m.material as THREE.Material }); return m; };
    // the wall of the stem (soft cream-pink, lighter toward the top) and the floor
    { const g = new THREE.CylinderGeometry(R * 1.18, R, H, 40, 1, true); g.translate(0, H / 2, 0); /* a waffle CONE: the wall widens toward the scoop */ const pos = g.attributes.position; const col = new Float32Array(pos.count * 3); const c = new THREE.Color(); for (let i = 0; i < pos.count; i++) { const t = pos.getY(i) / H; c.set('#ffffff').lerp(new THREE.Color('#fbd3d6'), Math.max(0, (t - 0.55) / 0.45)); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: waffle(16, 7), vertexColors: true, side: THREE.BackSide }))); }
    add(new THREE.Mesh(new THREE.CircleGeometry(R, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#fbefe0' })));
    // the cap above: a pink dome with radial gill ribs (one merged mesh)
    { const g = new THREE.SphereGeometry(R * 1.18, 40, 8, 0, Math.PI * 2, 0, Math.PI / 2); g.translate(0, H, 0); g.scale(1, 0.55, 1); add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: '#f7b5c8', side: THREE.BackSide })));
      /* the cream drip ring where the scoop meets the cone, and the cherry hanging at the top */ const ring = new THREE.Mesh(new THREE.TorusGeometry(R * 1.17, 0.32, 8, 48).rotateX(Math.PI / 2).translate(0, H, 0), new THREE.MeshLambertMaterial({ color: '#fff6ee' })); add(ring); const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8).translate(0, H + R * 0.55 - 0.7, 0), new THREE.MeshLambertMaterial({ color: '#e8435a' })); add(cherry);
      const ribs: THREE.BufferGeometry[] = []; for (let k = 0; k < 36; k++) { const b = new THREE.BoxGeometry(0.1, 0.12, R * 0.9).toNonIndexed(); b.deleteAttribute('uv'); b.translate(0, 0, -R * 0.45); b.rotateY((k / 36) * Math.PI * 2); b.translate(0, H + 0.02, 0); ribs.push(b); } const merged = mergeGeometries(ribs.map((b) => { b.deleteAttribute('normal'); return b; }), false)!; merged.computeVertexNormals(); add(new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ color: '#f6e1d0', side: THREE.DoubleSide }))); }
    add(new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, H, 20).translate(0, H / 2, 0), new THREE.MeshLambertMaterial({ map: waffle(9, 4), color: '#ffffff' }))); // the central column (the cone tower's inner core)
    // the spiral shelf: a ribbon along the helix (inner radius 3.5, outer 5.0), a little thick, one mesh
    { const segs = Math.max(8, Math.ceil((n / ARCHIVE.perTurn) * 14) + 14); const pos: number[] = []; const idx: number[] = []; const turns = n / ARCHIVE.perTurn + 0.6; for (let s = 0; s <= segs; s++) { const a = (s / segs) * turns * Math.PI * 2 - 0.25; const y = (a / (Math.PI * 2)) * ARCHIVE.rise - 0.1; for (const r of [3.5, 5.0]) pos.push(Math.sin(a) * r, y, -Math.cos(a) * r); if (s > 0) { const b = s * 2; idx.push(b - 2, b - 1, b, b - 1, b + 1, b); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: '#d9c6ee', side: THREE.DoubleSide }))); }
    // the door behind the start (arched, honey wood)
    { const d = new THREE.Group(); const wood = new THREE.MeshLambertMaterial({ color: '#e0a96a' }); const b = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.4, 0.2), wood); b.position.y = 1.2; const arch = new THREE.CylinderGeometry(0.9, 0.9, 0.2, 18, 1, false, Math.PI / 2, Math.PI); arch.rotateX(Math.PI / 2); const a = new THREE.Mesh(arch, wood); a.position.y = 2.4; d.add(b, a); d.position.set(0, 0, R - 0.1); d.rotation.y = Math.PI; scene.add(d); own.push({ geo: b.geometry, mat: wood }, { geo: arch, mat: wood }); }
    // the programmes: upright discs (genre colour) with a cream label disc, standing on the shelf edge facing the stem; only a window is drawn
    const MAXI = ARCHIVE.window[0] + ARCHIVE.window[1] + 4;
    const discGeo = new THREE.LatheGeometry([[0.0, 0.1], [0.34, 0.1], [0.5, 0.12], [0.6, 0.08], [0.64, 0.0], [0.6, -0.08], [0.5, -0.1], [0.0, -0.1]].map(([x, y]) => new THREE.Vector2(x, y)), 28).rotateX(Math.PI / 2); /* a plump record cookie: rounded rim, slightly raised centre (lit, so it reads round, not flat) */ const labGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.14, 20).rotateX(Math.PI / 2); labGeo.translate(0, 0, 0.02);
    const discs = new THREE.InstancedMesh(discGeo, new THREE.MeshLambertMaterial({ color: '#ffffff' }), MAXI), labels = new THREE.InstancedMesh(labGeo, new THREE.MeshLambertMaterial({ color: '#fff4e6' }), MAXI); discs.frustumCulled = labels.frustumCulled = false; scene.add(discs, labels);
    const camera = new THREE.PerspectiveCamera(78, 0.46, 0.2, 80); const sc = createScroller(); const G = { t: 0, reduced: !!p.reducedMotion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, lastFront: -1, uiAt: 0 };
    const stats = { frames: 0, maxCalls: 0, maxTris: 0 }; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), col = new THREE.Color(); const ids: number[] = [];
    const resize = () => { const r = el.getBoundingClientRect(); const w = Math.max(1, r.width), h = Math.max(1, r.height); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }; resize(); const ro = new ResizeObserver(resize); ro.observe(el);
    const tick = (dt: number) => {
      G.t += dt; stepScroll(sc, dt, n, G.reduced); const cam = cameraFor(sc.focus); camera.position.set(cam.pos.x, cam.pos.y, cam.pos.z); camera.lookAt(cam.look.x, cam.look.y, cam.look.z);
      const w = windowOf(sc.focus, n); ids.length = 0; let k = 0;
      for (let i = w.from; i <= w.to && k < MAXI; i++, k++) { const s = slotOfIndex(i); const it = items[i]; const near = Math.abs(i - sc.focus); const sc2 = i === frontIndex(sc.focus, n) ? 1.18 : 1; P.set(s.x, s.y + 0.72 + (G.reduced ? 0 : Math.sin(G.t * 1.1 + i) * 0.02), s.z); q.setFromEuler(new THREE.Euler(0, -s.angle, 0)); S.setScalar(sc2 * (near > 8 ? 0.6 : 1)); m4.compose(P, q, S); discs.setMatrixAt(k, m4); P.addScaledVector(new THREE.Vector3(-Math.sin(s.angle), 0, Math.cos(s.angle)), 0.07); m4.compose(P, q, S); labels.setMatrixAt(k, m4); col.set(genreOf(it.genre)?.hex ?? '#f4dcc4').lerp(new THREE.Color('#fff6ea'), 0.3); discs.setColorAt(k, col); ids.push(i); }
      discs.count = labels.count = k; discs.instanceMatrix.needsUpdate = labels.instanceMatrix.needsUpdate = true; if (discs.instanceColor) discs.instanceColor.needsUpdate = true;
      const f = frontIndex(sc.focus, n); if (f !== G.lastFront) { G.lastFront = f; setFront(f); }
    };
    const draw = () => { renderer.render(scene, camera); const i = renderer.info.render; stats.frames++; stats.maxCalls = Math.max(stats.maxCalls, i.calls); stats.maxTris = Math.max(stats.maxTris, i.triangles); };
    let prev = performance.now(); const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000)); prev = now; tick(dt); draw(); };
    if (!p.manual) raf = requestAnimationFrame(loop); else { tick(1 / 60); draw(); } reportGlOk('venus-house');
    // input: vertical drag climbs the spiral; a tap on a disc: the front one opens, another one brings it to the front
    let down: { x: number; y: number; ly: number; moved: boolean } | null = null; const rect = () => el.getBoundingClientRect();
    const tapAt = (cx: number, cy: number) => { const r = rect(); const pts: { id: string; x: number; y: number; r: number }[] = []; ids.forEach((i) => { const s = slotOfIndex(i); const v = new THREE.Vector3(s.x, s.y + 0.72, s.z).project(camera); if (v.z > 1) return; const e = new THREE.Vector3(s.x, s.y + 0.72, s.z).add(new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).multiplyScalar(0.62)).project(camera); pts.push({ id: String(i), x: (v.x * 0.5 + 0.5) * r.width, y: (-v.y * 0.5 + 0.5) * r.height, r: Math.abs((e.x - v.x) * 0.5 * r.width) }); }); const hit = pickScreen(pts, cx - r.left, cy - r.top, 40); if (hit === null) return 'none'; const i = Number(hit); if (i === frontIndex(sc.focus, n)) { api.current?.open(i); return 'open'; } sc.focus = i; sc.v = 0; return 'focus'; };
    const onDown = (e: PointerEvent) => { if ((e.target as HTMLElement).closest('[data-ui]')) return; down = { x: e.clientX, y: e.clientY, ly: e.clientY, moved: false }; };
    const onMove = (e: PointerEvent) => { if (!down) return; const dy = e.clientY - down.ly; down.ly = e.clientY; if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) down.moved = true; if (down.moved) dragScroll(sc, dy, n); };
    const onUp = (e: PointerEvent) => { const d = down; down = null; if (d && !d.moved) tapAt(e.clientX, e.clientY); };
    const noScroll = (e: TouchEvent) => e.preventDefault(); el.addEventListener('touchmove', noScroll, { passive: false }); el.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
    api.current = { open: (i) => { if (items[i]) setPlaying(items[i]); } };
    const w = window as unknown as { __venusIn?: InteriorApi };
    w.__venusIn = { step(sec, hz = 60) { const c = Math.max(1, Math.round(sec * hz)); for (let i = 0; i < c; i++) tick(1 / hz); draw(); }, state: () => ({ n, focus: sc.focus, front: frontIndex(sc.focus, n), drawn: discs.count, H, ready: true }), stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, maxCalls: stats.maxCalls, maxTris: stats.maxTris }), focus: (i) => { sc.focus = i; sc.v = 0; tick(0); draw(); }, drag: (dy) => { dragScroll(sc, dy, n); }, tapFront: () => { const i = frontIndex(sc.focus, n); api.current?.open(i); return String(i); }, flush: () => new Promise((r) => setTimeout(r, 30)) };
    return () => { disposed = true; void disposed; cancelAnimationFrame(raf); ro.disconnect(); el.removeEventListener('touchmove', noScroll); el.removeEventListener('pointerdown', onDown); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); discs.dispose(); labels.dispose(); discGeo.dispose(); labGeo.dispose(); for (const o of own) { o.geo.dispose(); o.mat.dispose(); } renderer.dispose(); renderer.domElement.remove(); delete w.__venusIn; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);
  const cur = items && items.length ? items[Math.min(front, items.length - 1)] : null;
  const btn = { pointerEvents: 'auto' as const, border: '2px solid #d9c6ee', background: 'rgba(255,250,254,0.95)', color: '#6e5a86', borderRadius: 999, fontWeight: 700, fontSize: 16, padding: '12px 26px', boxShadow: '0 6px 18px rgba(120,70,60,0.2)' };
  return (
    <div ref={host} data-testid="venus-interior" style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', touchAction: 'none', background: '#efc3b2', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic","IPAGothic",system-ui,sans-serif', userSelect: 'none', WebkitUserSelect: 'none' }}>
      {items && items.length === 0 && <div style={{ position: 'absolute', left: 0, right: 0, top: '40%', display: 'flex', justifyContent: 'center' }}><div style={{ background: 'rgba(255,250,254,0.92)', color: '#6e5a86', borderRadius: 999, padding: '8px 20px' }}>{T.empty}</div></div>}
      {cur && !playing && <div data-testid="archive-card" style={{ position: 'absolute', left: 16, right: 16, bottom: 'max(96px, calc(env(safe-area-inset-bottom) + 84px))', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(255,250,254,0.94)', color: '#6a4a46', borderRadius: 22, padding: '10px 18px', textAlign: 'center', border: '2px solid #d9c6ee', minWidth: 220 }}><div style={{ fontWeight: 800, fontSize: 17 }}>{cur.title}</div><div style={{ fontSize: 12, opacity: 0.75, marginTop: 2 }}>{genreOf(cur.genre)?.word}  ・  {dateLabel(cur.postedAt)}  ・  {formatTime(cur.durationSec)}</div><div style={{ fontSize: 12, marginTop: 6 }}>{T.hint}</div></div></div>}
      {cur && !playing && <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(24px, env(safe-area-inset-bottom))', display: 'flex', justifyContent: 'center', gap: 10, pointerEvents: 'none' }}><button data-ui data-testid="open" style={btn} onClick={() => setPlaying(cur)}>{T.open}</button><button data-ui data-testid="out" style={btn} onClick={p.onExit}>{T.out}</button></div>}
      {(!cur || playing) && !playing && <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(24px, env(safe-area-inset-bottom))', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><button data-ui data-testid="out" style={btn} onClick={p.onExit}>{T.out}</button></div>}
      {playing && <PlayerOverlay work={playing} kv={kv} onClose={() => setPlaying(null)} />}
    </div>
  );
}
function PlayerOverlay({ work, kv, onClose }: { work: PastWork; kv: KV; onClose: () => void }) {
  const engine = useMemo(() => createFakeEngine(work.durationSec), [work.workId, work.durationSec]);
  useEffect(() => { const id = window.setInterval(() => engine.step?.(0.25), 250); return () => window.clearInterval(id); }, [engine]);
  return <div data-ui style={{ position: 'absolute', inset: 0 }}><RadioPlayer workId={work.workId} title={work.title} genreWord={genreOf(work.genre)?.word ?? ''} engine={engine} kv={kv} onClose={onClose} /></div>;
}
