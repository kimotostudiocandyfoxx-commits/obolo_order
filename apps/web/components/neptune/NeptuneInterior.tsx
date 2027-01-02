'use client';
// The INSIDE of My Bubble (NEPTUNE-DESIGN-V2 section 5): a cosy round room inside the soap bubble. The wall is a curved shelf of game cartridges, 8 columns x 11 rows = the 88 cap, newest lowest, past games (older than 88 h) only;
// a small arcade cabinet stands by the door, a round porthole shows the painted sea, a round rug, warm lamps. Drag sideways turns the room, drag up / down climbs the rows. Tap a cartridge (or the cabinet) = the seashell console opens on that game.
// ¥0 stand-in: procedural geometry (1 draw for the shelves + cartridges, a few for the room); the painted room (neptI1) replaces it when it exists. ?manual=1 hands the clock to window.__neptuneIn.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { SHELF, genreOf, siteById, NEPTUNE_GENRES } from '@/lib/neptune/config';
import { PlanetFollowers } from '@/components/follower/PlanetFollowers';
import { Heart } from '@/components/planet/plaza/Heart';
import { usePushed } from '@/lib/planet/plaza/hooks';
import { closedShellThumb, tintOfGame } from './closedShellThumb';
import type { NeptuneGame, NeptuneSource } from '@/lib/neptune/types';
import { ShellConsole } from './ShellConsole';

export type InteriorApi = { state(): Record<string, unknown>; turn(cols: number): void; climb(rows: number): void; tap(n: number): boolean; tapCabinet(): boolean; step(sec: number): void };
const T = { listBtn: 'いちらん', exit: 'でる', empty: 'まだ ゲームがないよ', cabinet: '' };
const mat = (hex: string): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color: hex });

function Interior3d({ source, manual, onExit }: { source: NeptuneSource; manual?: boolean; onExit: () => void }) {
  const host = useRef<HTMLDivElement>(null); const [games, setGames] = useState<NeptuneGame[] | null>(null); const [play, setPlay] = useState<NeptuneGame | null>(null);
  const [label, setLabel] = useState<string | null>(null); const api = useRef<{ tap: (n: number) => boolean; cab: () => boolean } | null>(null);
  useEffect(() => { let off = false; void source.ownPast().then((g) => { if (!off) setGames(g); }).catch(() => { if (!off) setGames([]); }); return () => { off = true; }; }, [source]);
  useEffect(() => {
    if (!games) return; const el = host.current!; let raf = 0; let disposed = false;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!manual }); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace; el.prepend(renderer.domElement); renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#e6f4f3'); scene.add(new THREE.HemisphereLight('#fffaf2', '#f1e2f0', 1.6)); scene.add(new THREE.AmbientLight('#fff6ea', 0.9));
    const R = 4.2, ROW_H = 1.25, ROW0 = 0.4, PER = 14; /* 14 cartridges round each shelf, 7 shelves = the 88 cap (this room's own layout: a phone shows about 4 x 3) */ const cam = new THREE.PerspectiveCamera(66, 0.5, 0.1, 60);
    // room: floor + rug + ceiling film + wall backdrop ring
    const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 40), mat('#f5ead6')); floor.rotation.x = -Math.PI / 2; scene.add(floor);
    const rug = new THREE.Mesh(new THREE.CircleGeometry(R * 0.55, 32), mat('#cfeadf')); rug.rotation.x = -Math.PI / 2; rug.position.y = 0.01; scene.add(rug); const rug2 = new THREE.Mesh(new THREE.RingGeometry(R * 0.38, R * 0.44, 32), mat('#e9c9da')); rug2.rotation.x = -Math.PI / 2; rug2.position.y = 0.02; scene.add(rug2);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.3, R + 0.3, 16, 48, 1, true), new THREE.MeshLambertMaterial({ color: '#eaf7f2', side: THREE.BackSide })); wall.position.y = 8; scene.add(wall);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(R + 0.3, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#dff0f2', side: THREE.BackSide, transparent: true, opacity: 0.55 })); dome.position.y = 12; scene.add(dome);
    // shelf wall: boards (torus rings) + cartridges for slot n: column (angle) = n % 8, row = n / 8
    const rows = Math.ceil(SHELF.cap / PER); const boards: THREE.BufferGeometry[] = []; for (let r = 0; r <= rows; r++) { const g = new THREE.TorusGeometry(R - 0.05, 0.05, 6, 64); g.rotateX(Math.PI / 2); g.translate(0, ROW0 + r * ROW_H - 0.07, 0); boards.push(g); }
    const bm = new THREE.Mesh(mergeGeos(boards), mat('#b98f6e')); scene.add(bm);
    const cg = new THREE.BoxGeometry(1.3, 1.0, 0.22); const cart = new THREE.InstancedMesh(cg, new THREE.MeshLambertMaterial(), SHELF.cap); cart.count = 0; scene.add(cart); const idx: number[] = []; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
    const n = Math.min(games.length, SHELF.cap);
    for (let i = 0; i < n; i++) { const sr = Math.floor(i / PER), sc = i % PER, a = (sc / PER) * Math.PI * 2; const s = { row: sr, col: sc }; e.set(0, a + Math.PI, 0); q.setFromEuler(e); m.compose(new THREE.Vector3(Math.sin(a) * (R - 0.25), ROW0 + s.row * ROW_H + 0.5 + ((i * 7) % 3) * 0.02, Math.cos(a) * (R - 0.25)), q, new THREE.Vector3(1, 1, 1)); cart.setMatrixAt(i, m); cart.setColorAt(i, c.set(genreOf(games[i].genre)?.hex ?? '#cccccc').lerp(new THREE.Color('#ffffff'), 0.3)); idx.push(i); }
    const lab = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.5, 0.05), new THREE.MeshLambertMaterial({ color: '#fff7ea' }), SHELF.cap); lab.count = n; const lm = new THREE.Matrix4(), lv = new THREE.Vector3(); for (let i = 0; i < n; i++) { cart.getMatrixAt(i, lm); lv.setFromMatrixPosition(lm); const a = ((i % PER) / PER) * Math.PI * 2; lm.setPosition(lv.x - Math.sin(a) * 0.15, lv.y + 0.08, lv.z - Math.cos(a) * 0.15); lab.setMatrixAt(i, lm); } scene.add(lab);
    cart.count = n; cart.instanceMatrix.needsUpdate = true; if (cart.instanceColor) cart.instanceColor.needsUpdate = true;
    // the arcade cabinet by the door (angle 0 = the door side, +z), a porthole opposite, lamps
    const cab = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.4, 1.0), mat('#a8a0d8')); body.position.y = 1.2; cab.add(body); const scr = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.06), mat('#9fd8f0')); scr.position.set(0, 1.7, 0.53); cab.add(scr); const deck = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.2, 0.7), mat('#f4b3c6')); deck.position.set(0, 1.0, 0.6); cab.add(deck);
    cab.position.set(-1.6, 0, 1.6); cab.rotation.y = -Math.PI / 5 + Math.PI * 0.05; scene.add(cab); cab.name = 'cabinet';
    const port = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), new THREE.MeshBasicMaterial({ color: '#8fd2e4' })); port.position.set(0, 3.6, -(R - 0.08)); scene.add(port); const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.12, 8, 32), mat('#c9a35a')); ring.position.copy(port.position); scene.add(ring);
    new THREE.TextureLoader().load('/neptune/water.webp', (t) => { t.colorSpace = THREE.SRGBColorSpace; (port.material as THREE.MeshBasicMaterial).map = t; (port.material as THREE.MeshBasicMaterial).color.set('#ffffff'); (port.material as THREE.MeshBasicMaterial).needsUpdate = true; });
    for (const a of [0.8, 2.4, 4.0, 5.5]) { const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), new THREE.MeshBasicMaterial({ color: '#f7d98a' })); lamp.position.set(Math.sin(a) * (R - 0.5), ROW0 + (rows + 0.3) * ROW_H, Math.cos(a) * (R - 0.5)); scene.add(lamp); }
    const S = { yaw: 0, row: 0, time: 0 }; // yaw: the room turns; row: the first visible row (float)
    const resize = () => { const r = el.getBoundingClientRect(); renderer.setSize(Math.max(1, r.width), Math.max(1, r.height), false); cam.aspect = Math.max(1, r.width) / Math.max(1, r.height); cam.updateProjectionMatrix(); }; resize(); const ro = new ResizeObserver(resize); ro.observe(el);
    const place = () => { const yawA = S.yaw; cam.position.set(0, 2.3 + S.row * ROW_H, 0); cam.lookAt(Math.sin(yawA) * 5, 2.2 + S.row * ROW_H, Math.cos(yawA) * 5); };
    const draw = () => { place(); renderer.render(scene, cam); }; draw();
    let down: { x: number; y: number; yaw: number; row: number; moved: boolean } | null = null; const cv = renderer.domElement; const ray = new THREE.Raycaster();
    const tapAt = (cx: number, cy: number): boolean => { const r = cv.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), cam); const hc = ray.intersectObject(cab, true)[0]; const hi = ray.intersectObject(cart)[0]; if (hi && hi.instanceId !== undefined && (!hc || hi.distance < hc.distance)) { setPlay(games[hi.instanceId]); return true; } if (hc) { if (games[0]) { setPlay(games[0]); return true; } } return false; };
    const pd = (ev: PointerEvent) => { down = { x: ev.clientX, y: ev.clientY, yaw: S.yaw, row: S.row, moved: false }; };
    const pm = (ev: PointerEvent) => { if (!down) return; const dx = ev.clientX - down.x, dy = ev.clientY - down.y; if (Math.abs(dx) + Math.abs(dy) > 6) down.moved = true; S.yaw = down.yaw - dx * 0.006; S.row = Math.max(0, Math.min(Math.max(0, Math.ceil(n / PER) - 3), down.row + dy * 0.012)); draw(); };
    const pu = (ev: PointerEvent) => { const d = down; down = null; if (d && !d.moved) tapAt(ev.clientX, ev.clientY); };
    cv.addEventListener('pointerdown', pd); window.addEventListener('pointermove', pm); window.addEventListener('pointerup', pu);
    let prev = performance.now(); const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (now - prev) / 1000); prev = now; S.time += dt; draw(); }; if (!manual) raf = requestAnimationFrame(loop);
    const w = window as unknown as { __neptuneIn?: InteriorApi };
    w.__neptuneIn = { state: () => ({ games: n, yaw: S.yaw, row: S.row, tris: renderer.info.render.triangles, calls: renderer.info.render.calls }), turn: (cols) => { S.yaw += (cols / SHELF.cols) * Math.PI * 2; draw(); }, climb: (r) => { S.row = Math.max(0, S.row + r); draw(); }, tap: (k) => { if (!games[k]) return false; setPlay(games[k]); return true; }, tapCabinet: () => { if (!games[0]) return false; setPlay(games[0]); return true; }, step: () => draw() };
    setLabel(n === 0 ? T.empty : null); api.current = null;
    return () => { disposed = true; void disposed; cancelAnimationFrame(raf); ro.disconnect(); cv.removeEventListener('pointerdown', pd); window.removeEventListener('pointermove', pm); window.removeEventListener('pointerup', pu); cart.dispose(); lab.dispose(); renderer.dispose(); cv.remove(); delete w.__neptuneIn; };
  }, [games, manual]);
  const btn: React.CSSProperties = { border: '2px solid #bfe3ea', background: 'rgba(244,252,253,0.95)', color: '#3f6f86', borderRadius: 999, fontWeight: 700, fontSize: 16, padding: '8px 22px', boxShadow: '0 6px 18px rgba(50,110,140,0.18)' };
  return (
    <div ref={host} data-testid="neptune-inside" style={{ position: 'absolute', inset: 0, zIndex: 4, background: '#dff2f4', touchAction: 'none', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic",system-ui,sans-serif', userSelect: 'none' }}>
      {!play && <button data-ui data-testid="inside-exit" style={{ ...btn, position: 'absolute', left: 12, top: 'max(12px, env(safe-area-inset-top))' }} onClick={onExit}>{T.exit}</button>}
      {label && <div style={{ position: 'absolute', left: 0, right: 0, top: '45%', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ ...btn }}>{label}</div></div>}
      <PlanetFollowers scene="room" />
      {play && <ShellConsole game={play} manual={manual} onClose={() => setPlay(null)} />}
    </div>
  );
}
function mergeGeos(gs: THREE.BufferGeometry[]): THREE.BufferGeometry { let pos: number[] = [], idx: number[] = [], base = 0; for (const g of gs) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) pos.push(p.getX(i), p.getY(i), p.getZ(i)); if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base); base += p.count; } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(idx); o.computeVertexNormals(); void NEPTUNE_GENRES; return o; }

/**
 * The PAINTED inside (default): the painting neptI1 (public/neptune/inside.webp) as a scrollable room (drag sideways), with tap hotspots: the arcade cabinet opens the seashell console on the newest game, the bookshelf opens the list of past games
 * (painted capsules by genre, newest first, at most the 88 cap), the door goes out. The 3D stand-in above (`?inside3d=1`) stays for tuning. A real 3D room needs the shelf-wall texture neptI3 and the cabinet model (neptI4 -> Tripo).
 */
export default function NeptuneInterior(p: { /** 'my' = My Bubble; otherwise the id of the oshi building entered */ site?: string; source: NeptuneSource; manual?: boolean; onExit: () => void; avatar?: { animal: string; colour: string; look?: string | null } }) {
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('inside3d') === '1') return <Interior3d {...p} />;
  return <PaintedInside {...p} site={p.site ?? 'my'} />;
}
/** where the 8 x 4 shelf cells of the painted room sit, in percent of the picture (tuned on the repaint neptI1b); newest work lowest-left, filling upwards */
const PSHELF = { x: 39.8, y: 24, w: 46.2, h: 37.6, cols: 8, rows: 4 } as const;
/** the cells the painted arcade cabinet stands in front of (last column, the two lowest rows) stay empty */
const PSHELF_SLOTS: readonly { col: number; row: number }[] = Array.from({ length: PSHELF.cols * PSHELF.rows }, (_, i) => ({ col: i % PSHELF.cols, row: PSHELF.rows - 1 - Math.floor(i / PSHELF.cols) })).filter((c) => !(c.col === PSHELF.cols - 1 && c.row >= 2));
/** an oshi building's room is a smaller cousin of My Bubble's: 6 x 3 cells (the three lower rows, columns 1 to 6), the same painted shelf; until the room's own painting (neptR1) is in, the same picture tinted by genre */
/** the oshi room picture (neptR1): a shelf of 7 x 3 cells on the back wall */
const OSHI_GRID = { x: 39.9, y: 27.2, w: 45.9, h: 30.8, cols: 7, rows: 3 } as const;
const OSHI_SLOTS: readonly { col: number; row: number }[] = Array.from({ length: OSHI_GRID.cols * OSHI_GRID.rows }, (_, i) => ({ col: i % OSHI_GRID.cols, row: OSHI_GRID.rows - 1 - Math.floor(i / OSHI_GRID.cols) }));
const OSHI_ROOM = '/neptune/inside-oshi.webp';
function PaintedInside({ source, manual, onExit, avatar, site }: { site: string; source: NeptuneSource; manual?: boolean; onExit: () => void; avatar?: { animal: string; colour: string; look?: string | null } }) {
  const [games, setGames] = useState<NeptuneGame[] | null>(null); const [play, setPlay] = useState<NeptuneGame | null>(null); const [page, setPage] = useState(0); const pushed = usePushed('neptune'); const swipe = useRef<number | null>(null); const oshiSite = site === 'my' ? null : siteById(site); const slots = oshiSite ? OSHI_SLOTS : PSHELF_SLOTS; const GR = oshiSite ? OSHI_GRID : PSHELF; const genreIdx = Math.max(0, NEPTUNE_GENRES.findIndex((g) => g.id === oshiSite?.genre)); const [roomOk, setRoomOk] = useState(false);
  useEffect(() => { if (!oshiSite) return; const i = new Image(); i.onload = () => setRoomOk(true); i.onerror = () => setRoomOk(false); i.src = OSHI_ROOM; }, [oshiSite]); const sc = useRef<HTMLDivElement>(null); const [thumbs, setThumbs] = useState<Record<string, string>>({});
  useEffect(() => { let off = false; for (const g of games ?? []) { const t = tintOfGame(g, (x) => genreOf(x)?.hex); void closedShellThumb(t, 128).then((u) => { if (u && !off) setThumbs((m) => (m[t] ? m : { ...m, [t]: u })); }); } return () => { off = true; }; }, [games]);
  useEffect(() => { let off = false; void (site === 'my' ? source.ownPast() : source.oshiPast(siteById(site)?.genre ?? 'action', 30)).then((g) => { if (!off) setGames(g); }).catch(() => { if (!off) setGames([]); }); return () => { off = true; }; }, [source]);
  useEffect(() => { const el = sc.current; if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) * (site === 'my' ? 0.66 : 0.8); }, [games]);
  useEffect(() => { const w = window as unknown as { __neptuneIn?: InteriorApi }; w.__neptuneIn = { state: () => ({ games: games?.length ?? 0, page, painted: true }), turn: () => undefined, climb: () => undefined, tap: (k) => { if (!games?.[k]) return false; setPlay(games[k]); return true; }, tapCabinet: () => { if (!games?.[0]) return false; setPlay(games[0]); return true; }, step: () => undefined, ...{ showPage: (n: number) => setPage(n) } } as InteriorApi; return () => { delete w.__neptuneIn; }; }, [games, page]);
  const btn: React.CSSProperties = { border: '2px solid #bfe3ea', background: 'rgba(244,252,253,0.95)', color: '#3f6f86', borderRadius: 999, fontWeight: 700, fontSize: 16, padding: '8px 22px', boxShadow: '0 6px 18px rgba(50,110,140,0.18)' };
  const hot = (l: number, t: number, w: number, h: number, id: string, onClick: () => void) => <button key={id} data-ui data-testid={id} aria-label={id} onClick={onClick} style={{ position: 'absolute', left: `${l}%`, top: `${t}%`, width: `${w}%`, height: `${h}%`, border: 'none', background: 'transparent', borderRadius: 24 }} />;
  return (
    <div data-testid="neptune-inside" style={{ position: 'absolute', inset: 0, zIndex: 4, background: '#cfe9ee', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic",system-ui,sans-serif', userSelect: 'none' }}>
      <div ref={sc} style={{ position: 'absolute', inset: 0, overflowX: 'auto', overflowY: 'hidden', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none' }}>
        <div style={{ position: 'relative', height: '100%', aspectRatio: '1.5', minWidth: '100%', backgroundImage: `url(${oshiSite && roomOk ? OSHI_ROOM : '/neptune/inside.webp'})`, backgroundSize: '100% 100%', filter: oshiSite && !roomOk ? `hue-rotate(${genreIdx * 45 - 30}deg) saturate(1.1)` : undefined }}>
          {oshiSite && roomOk && <>
            {/* the genre's prop (neptQ4, one of eight) on the floor at the right, with a soft shadow; multiplied onto the wall so the paper colour drops out and the bubbles keep their soft edges */}
            <div aria-hidden style={{ position: 'absolute', left: '66.5%', top: '82%', width: '14%', height: '5%', borderRadius: '50%', background: 'radial-gradient(ellipse, rgba(90,70,50,0.32), rgba(90,70,50,0) 70%)', pointerEvents: 'none' }} />
            <div aria-hidden data-testid="oshi-prop" style={{ position: 'absolute', left: '66%', top: '57%', width: '15%', height: '30%', backgroundImage: 'url(/neptune/props.webp)', backgroundSize: '400% 200%', backgroundPosition: `${(genreIdx % 4) * (100 / 3)}% ${Math.floor(genreIdx / 4) * 100}%`, mixBlendMode: 'multiply', WebkitMaskImage: 'radial-gradient(ellipse at 50% 52%, #000 58%, transparent 74%)', maskImage: 'radial-gradient(ellipse at 50% 52%, #000 58%, transparent 74%)', pointerEvents: 'none' }} />
          </>}
          {oshiSite && roomOk && <div aria-hidden style={{ position: 'absolute', inset: 0, background: NEPTUNE_GENRES[genreIdx]?.hex ?? '#c9b6ea', opacity: 0.16, mixBlendMode: 'multiply', pointerEvents: 'none' }} />}
          {hot(9, 38, 11, 42, 'inside-door', onExit)}
          {hot(77, 44, 15, 44, 'inside-cabinet', () => { if (games?.[0]) setPlay(games[0]); })}
          <div data-ui data-testid="inside-shelf" onPointerDown={(e) => { swipe.current = e.clientX; }} onPointerUp={(e) => { const x0 = swipe.current; swipe.current = null; if (x0 === null) return; const d = e.clientX - x0, pages = Math.ceil((games?.length ?? 0) / slots.length); if (d < -40) setPage((q) => Math.min(pages - 1, q + 1)); else if (d > 40) setPage((q) => Math.max(0, q - 1)); }} style={{ position: 'absolute', left: `${GR.x}%`, top: `${GR.y}%`, width: `${GR.w}%`, height: `${GR.h}%`, touchAction: 'pan-y' }} />
          {(games ?? []).slice(page * slots.length, (page + 1) * slots.length).map((g, i) => { const { col, row } = slots[i], cw = GR.w / GR.cols, chh = GR.h / GR.rows, t = tintOfGame(g, (x) => genreOf(x)?.hex), url = thumbs[t];
            return <button key={g.id} data-ui data-testid={`shelf-${i}`} aria-label={g.title} onClick={() => setPlay(g)} style={{ position: 'absolute', left: `${GR.x + col * cw + cw / 2}%`, top: `${GR.y + row * chh + chh / 2 + 1}%`, transform: 'translate(-50%,-50%)', height: `${chh * 1.05}%`, aspectRatio: '1', padding: 0, border: 'none', background: url ? `url(${url}) center / contain no-repeat` : 'rgba(255,255,255,0.4)', borderRadius: '30%', filter: 'drop-shadow(0 3px 3px rgba(90,80,70,0.35))' }} />; })}
          </div>
      </div>
      {!play && <button data-ui data-testid="inside-exit" style={{ ...btn, position: 'absolute', left: 12, top: 'max(12px, env(safe-area-inset-top))' }} onClick={onExit}>{T.exit}</button>}
      {oshiSite && !play && <Heart on={pushed.has(oshiSite.genre ?? 'action')} onPush={() => { pushed.toggle(oshiSite.genre ?? 'action'); void source.push?.(oshiSite.genre ?? 'action'); }} paper="#f4fcfd" ink="#3f6f86" shade="#bfe3ea" />}
      {!play && (games?.length ?? 0) > slots.length && <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(14px, env(safe-area-inset-bottom))', display: 'flex', justifyContent: 'center', gap: 8, pointerEvents: 'none' }}>{Array.from({ length: Math.ceil((games?.length ?? 0) / slots.length) }, (_, k) => <span key={k} style={{ width: 9, height: 9, borderRadius: '50%', background: k === page ? '#f4a3bd' : 'rgba(255,255,255,0.8)' }} />)}</div>}
      {play && <ShellConsole key={play.id} tint={play ? tintOfGame(play, (g) => genreOf(g)?.hex) : undefined} avatar={avatar} game={play} manual={manual} onClose={() => setPlay(null)} />}
    </div>
  );
}
