'use client';
// The inside of マイバルーン and of every 推しのバルーン (PLANET-RECIPE-V2, "What is the same as Jupiter, and what should differ"): Uranus's own way. The works stand on a turning table in a painted round room: drag = spin the table, tap a work = it comes close with title and maker, turns
// round once, and a finger turns it to every side; tap it again = Bluena keeps it (my own work instead shows my tools: order, pin, back to the Moon); tap beside it = it goes back. What stands on the table comes from the shared rules (lib/planet/plaza). でる top left; in a 推しのバルーン the one 推す heart top right. ?manual=1 = window.__uranusIn.step (QA).
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { INSIDE_OUT, INSIDE_WORDS } from '@/lib/planet/insideUi';
import { PlanetFollowers } from '@/components/follower/PlanetFollowers';
import { Heart } from '@/components/planet/plaza/Heart';
import { MoonUndo, OwnerTools } from '@/components/planet/plaza/OwnerTools';
import { useMyPlace, usePushed } from '@/lib/planet/plaza/hooks';
import { keepInPouch } from '@/lib/planet/plaza/pouch';
import { oshi88 } from '@/lib/planet/plaza/rules';
import { GENRES, NAMES, genreOf, siteById } from '@/lib/uranusBalloon/config';
import { readCraft, type CraftSource, type CraftWork } from '@/lib/uranusBalloon/works';
import { uranusKnobs, uranusTier } from '@/lib/uranusBalloon/tier';
import { CLOTH_MS, Cloth } from './Cloth';
import { MY_LOOK, cabinOf, createRoom } from './room';
import { openSound } from './sound';

const INK = '#6b5a4c', CREAM = 'rgba(255,251,243,0.95)';
const T = { kept: 'ブルーナに入れた', mine: 'まだ作品がないよ。作ると ここに ならぶよ', none: 'まだ飾られた作品がないよ' };
type Shown = { work: CraftWork; kept: boolean };
export function UranusInterior(p: { site: string; /** someone else's plaza: I may look and keep, not rearrange */ guest?: { displayName: string } | null; source: CraftSource; manual?: boolean; reducedMotion?: boolean; onExit: () => void }) {
  const genre = siteById(p.site)?.genre ?? null, word = genreOf(genre)?.word;
  const host = useRef<HTMLDivElement>(null); const [works, setWorks] = useState<CraftWork[] | null>(null); const [front, setFront] = useState(0); const [shown, setShown] = useState<Shown | null>(null); const shownRef = useRef(shown); shownRef.current = shown; const [cover, setCover] = useState(true); const [calm] = useState(() => !!p.reducedMotion || (typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches));
  const api = useRef<{ out(): void; back(): void; works(w: CraftWork[]): void } | null>(null);
  const place = useMyPlace({ planet: 'uranus', read: readCraft, now: p.source.now, owner: !p.guest }, () => (genre ? Promise.resolve([]) : p.source.ownPast())), own = genre ? null : place, mine = p.guest ? null : own, ver = own?.version(), pushed = usePushed('uranus'); const [undo, setUndo] = useState(0);
  const put = (s: Shown | null) => { shownRef.current = s; setShown(s); };
  useEffect(() => {
    const el = host.current!; let dead = false, raf = 0, all: CraftWork[] = [], at = -1, leaving = false; const reduced = calm;
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!p.manual }); r.setPixelRatio(Math.min(window.devicePixelRatio || 1, uranusKnobs(uranusTier()).dpr)); const cv = r.domElement; el.prepend(cv); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
    const g = genreOf(genre), room = createRoom(g ? cabinOf(g, GENRES.indexOf(g)) : MY_LOOK), snd = openSound(!!p.manual);
    /** new list: the work being looked at keeps its place in front */
    const fill = (w: CraftWork[]) => { if (dead) return; const held = shownRef.current?.work.id ?? all[room.front()]?.id, i = w.findIndex((x) => x.id === held); all = w; setWorks(w); room.setWorks(w); room.to(Math.max(0, i >= 0 ? i : Math.min(room.front(), w.length - 1))); };
    if (genre) void p.source.shelf(genre, 400).then((w) => fill(oshi88(w, readCraft, p.source.now?.() ?? Date.now()))).catch(() => fill([]));
    const size = () => { const b = el.getBoundingClientRect(); r.setSize(Math.max(1, b.width), Math.max(1, b.height), false); room.camera.aspect = Math.max(1, b.width) / Math.max(1, b.height); room.camera.updateProjectionMatrix(); }; size(); const ro = new ResizeObserver(size); ro.observe(el); const lift = window.setTimeout(() => setCover(false), 60);
    const tick = (dt: number) => { room.update(dt, reduced); const f = room.front(); if (f !== at) { if (at >= 0) snd.cue('table'); at = f; setFront(f); } }; const draw = () => r.render(room.scene, room.camera); let prev = performance.now(); const loop = (n: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (n - prev) / 1000)); prev = n; tick(dt); draw(); }; if (p.manual) { tick(1 / 60); draw(); } else raf = requestAnimationFrame(loop);
    const taste = (i: number) => { const w = all[i]; if (!w) return; room.to(i); snd.cue('look'); put({ work: w, kept: false }); void room.show.show(w); };
    const back = () => { snd.cue('close'); put(null); void room.show.show(null); };
    const again = () => { const s = shownRef.current; if (!s || s.kept || s.work.author.userId === 'me') return; put({ ...s, kept: true }); keepInPouch(s.work.id); void p.source.keep(s.work.id); snd.cue('keep'); };
    const out = () => { if (leaving) return; leaving = true; snd.cue('out'); setCover(true); window.setTimeout(() => { if (!dead) p.onExit(); }, reduced ? 220 : CLOTH_MS); };
    api.current = { out, back, works: fill };
    let d: { x: number; y: number; sx: number; sy: number; moved: boolean } | null = null;
    const pd = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('[data-ui]')) { d = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false }; if (shownRef.current) room.show.skip(); } };
    const pm = (e: PointerEvent) => { if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) d.moved = true; if (d.moved) { if (shownRef.current) room.show.drag(dx, dy); else room.turn(-dx / Math.max(150, el.clientWidth * 0.38)); } d.x = e.clientX; d.y = e.clientY; };
    const pu = (e: PointerEvent) => { if (!d) return; const moved = d.moved; d = null; const b = el.getBoundingClientRect(), nx = ((e.clientX - b.left) / b.width) * 2 - 1, ny = -((e.clientY - b.top) / b.height) * 2 + 1; if (shownRef.current) { if (!moved) { if (room.onShow(nx, ny)) again(); else back(); } return; } if (moved) { room.settle(); return; } const i = room.pick(nx, ny); if (i !== null) taste(i); };
    const pc = () => { if (d && !shownRef.current) room.settle(); d = null; }, no = (e: TouchEvent) => { e.preventDefault(); }, wh = (e: WheelEvent) => { if (shownRef.current) { e.preventDefault(); room.show.zoom(e.deltaY > 0 ? 0.93 : 1.07); } };
    el.addEventListener('pointerdown', pd); window.addEventListener('pointermove', pm); window.addEventListener('pointerup', pu); window.addEventListener('pointercancel', pc); el.addEventListener('touchmove', no, { passive: false }); el.addEventListener('wheel', wh, { passive: false });
    const W = window as unknown as { __uranusIn?: unknown }, q = { step(s: number, hz = 60) { for (let i = 0; i < Math.max(1, Math.round(s * hz)); i++) tick(1 / hz); draw(); }, turn(n: number) { room.to(room.front() + n); }, spin(d: number) { room.turn(d); }, settle: () => room.settle(), taste, back, again, drag: (x: number, y: number) => room.show.drag(x, y), state: () => ({ ready: all.length > 0 && room.ready(), site: p.site, front: room.front(), total: all.length, kept: shownRef.current?.kept ?? false, show: room.show.state(), cues: snd.log }), stats: () => ({ calls: r.info.render.calls, tris: r.info.render.triangles }) }; W.__uranusIn = q;
    return () => { dead = true; window.clearTimeout(lift); snd.stop(); cancelAnimationFrame(raf); ro.disconnect(); el.removeEventListener('pointerdown', pd); window.removeEventListener('pointermove', pm); window.removeEventListener('pointerup', pu); window.removeEventListener('pointercancel', pc); el.removeEventListener('touchmove', no); el.removeEventListener('wheel', wh); room.dispose(); r.dispose(); cv.remove(); if (W.__uranusIn === q) delete W.__uranusIn; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (own) api.current?.works(own.works()); }, [own, ver]);
  const corner: React.CSSProperties = { position: 'absolute', top: 'max(12px, env(safe-area-inset-top))', height: 46, minWidth: 46, boxSizing: 'border-box', border: '2px solid #e5d3ba', background: CREAM, color: INK, borderRadius: 999, fontWeight: 700, fontSize: 15, boxShadow: '0 6px 18px rgba(110,80,40,0.16)' }, plate: React.CSSProperties = { background: CREAM, color: INK, borderRadius: 18, padding: '8px 20px', textAlign: 'center' }, tool: React.CSSProperties = { background: '#fffdf8', border: '2px solid #e5d3ba' };
  const w = shown?.work ?? works?.[front], row: React.CSSProperties = { position: 'absolute', left: 16, right: 16, display: 'flex', justifyContent: 'center', pointerEvents: 'none' };
  return (
    <div ref={host} data-testid="uranus-inside" data-site={p.site} style={{ position: 'fixed', inset: 0, overflow: 'hidden', touchAction: 'none', background: '#e6cfae', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic","IPAGothic",system-ui,sans-serif', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <div style={{ ...row, left: 96, right: 96, top: 'max(20px, calc(env(safe-area-inset-top) + 8px))' }}><div style={{ ...plate, borderRadius: 999, padding: '5px 16px', fontWeight: 700, whiteSpace: 'nowrap' }}>{word ?? (p.guest ? `${p.guest.displayName}のバルーン` : NAMES.mine)}</div></div>
      {works && !works.length ? <div style={{ ...row, bottom: '30%' }}><div style={plate}>{genre || p.guest ? T.none : T.mine}</div></div> : w ? <div style={{ ...row, bottom: 'max(72px, calc(env(safe-area-inset-bottom) + 48px))' }}><div data-testid="title" style={plate}><div style={{ fontWeight: 800 }}>{w.title}</div><div style={{ fontSize: 13, opacity: 0.85, marginTop: 2 }}>{w.author.displayName}</div>{shown?.kept ? <div style={{ fontSize: 12, opacity: 0.8, marginTop: 3 }}>{T.kept}</div> : null}{shown && mine ? <div style={{ marginTop: 8 }}><OwnerTools place={mine} id={shown.work.id} look={tool} onMoon={() => { api.current?.back(); setUndo((n) => n + 1); }} /></div> : null}</div></div> : null}
      <button data-ui data-testid="out" style={{ ...corner, ...INSIDE_OUT }} onClick={() => api.current?.out()}>{INSIDE_WORDS.out}</button>
      {genre ? <Heart on={pushed.has(genre)} onPush={() => void pushed.toggle(genre)} paper={CREAM} ink={INK} shade="#e5d3ba" testid="heart" /> : null}
      {mine && undo ? <div style={{ ...row, bottom: 'max(160px, calc(env(safe-area-inset-bottom) + 136px))' }}><MoonUndo key={undo} place={mine} onGone={() => setUndo(0)} look={tool} /></div> : null}
      <PlanetFollowers scene="room" />
      <Cloth closed={cover} reduced={calm} />
    </div>
  );
}
