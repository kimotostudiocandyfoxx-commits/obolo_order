'use client';
// The inside of マイバルーン and of every 推しのバルーン (PLANET-RECIPE-V2, "What is the same as Jupiter, and what should differ"): Uranus's own way. The works stand on a turning table in a painted round room: drag = spin the table, tap a work = it comes close with title and maker, turns
// round once, and a finger turns it to every side; tap it again = Bluena keeps it; tap beside it = it goes back. でる top left; in a 推しのバルーン the one 推す heart top right. ?manual=1 = window.__uranusIn.step (QA).
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { INSIDE_OUT, INSIDE_WORDS } from '@/lib/planet/insideUi';
import { GENRES, NAMES, PAST_CAP, genreOf, siteById } from '@/lib/uranusBalloon/config';
import { curated, type CraftSource, type CraftWork } from '@/lib/uranusBalloon/works';
import { uranusKnobs, uranusTier } from '@/lib/uranusBalloon/tier';
import { CLOTH_MS, Cloth } from './Cloth';
import { MY_LOOK, cabinOf, createRoom } from './room';
import { openSound } from './sound';

const INK = '#6b5a4c', CREAM = 'rgba(255,251,243,0.95)';
const T = { again: 'もういちど タップで ブルーナへ', kept: 'ブルーナに入れた', mine: 'まだ作品がないよ。作ると ここに ならぶよ', none: 'まだ飾られた作品がないよ' };
type Shown = { work: CraftWork; kept: boolean };
export function UranusInterior(p: { site: string; source: CraftSource; manual?: boolean; reducedMotion?: boolean; onExit: () => void }) {
  const genre = siteById(p.site)?.genre ?? null, word = genreOf(genre)?.word;
  const host = useRef<HTMLDivElement>(null); const [works, setWorks] = useState<CraftWork[] | null>(null); const [front, setFront] = useState(0); const [shown, setShown] = useState<Shown | null>(null); const shownRef = useRef(shown); shownRef.current = shown; const [cover, setCover] = useState(true); const [heart, setHeart] = useState(false); const [calm] = useState(() => !!p.reducedMotion || (typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches));
  const api = useRef<{ out(): void; beat(on: boolean): void } | null>(null);
  const put = (s: Shown | null) => { shownRef.current = s; setShown(s); };
  useEffect(() => { if (genre) void p.source.pushed(genre).then(setHeart).catch(() => undefined); }, [genre]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = host.current!; let dead = false, raf = 0, all: CraftWork[] = [], at = -1, leaving = false; const reduced = calm;
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!p.manual }); r.setPixelRatio(Math.min(window.devicePixelRatio || 1, uranusKnobs(uranusTier()).dpr)); const cv = r.domElement; el.prepend(cv); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
    const g = genreOf(genre), room = createRoom(g ? cabinOf(g, GENRES.indexOf(g)) : MY_LOOK), snd = openSound(!!p.manual);
    void (genre ? p.source.shelf(genre, 400).then((w) => curated(w, p.source.now?.() ?? Date.now())) : p.source.ownPast()).then((w) => { if (dead) return; all = w.slice(0, PAST_CAP); setWorks(all); room.setWorks(all); }).catch(() => { if (!dead) setWorks([]); });
    const size = () => { const b = el.getBoundingClientRect(); r.setSize(Math.max(1, b.width), Math.max(1, b.height), false); room.camera.aspect = Math.max(1, b.width) / Math.max(1, b.height); room.camera.updateProjectionMatrix(); }; size(); const ro = new ResizeObserver(size); ro.observe(el); const lift = window.setTimeout(() => setCover(false), 60);
    const tick = (dt: number) => { room.update(dt, reduced); const f = room.front(); if (f !== at) { if (at >= 0) snd.cue('table'); at = f; setFront(f); } }; const draw = () => r.render(room.scene, room.camera); let prev = performance.now(); const loop = (n: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (n - prev) / 1000)); prev = n; tick(dt); draw(); }; if (p.manual) { tick(1 / 60); draw(); } else raf = requestAnimationFrame(loop);
    const taste = (i: number) => { const w = all[i]; if (!w) return; room.to(i); snd.cue('look'); put({ work: w, kept: false }); void room.show.show(w); };
    const back = () => { snd.cue('close'); put(null); void room.show.show(null); };
    const again = () => { const s = shownRef.current; if (!s || s.kept) return; put({ ...s, kept: true }); void p.source.keep(s.work.id); snd.cue('keep'); };
    const out = () => { if (leaving) return; leaving = true; snd.cue('out'); setCover(true); window.setTimeout(() => { if (!dead) p.onExit(); }, reduced ? 220 : CLOTH_MS); };
    api.current = { out, beat: (on) => snd.cue(on ? 'keep' : 'close') };
    let d: { x: number; y: number; sx: number; sy: number; moved: boolean } | null = null;
    const pd = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('[data-ui]')) { d = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false }; if (shownRef.current) room.show.skip(); } };
    const pm = (e: PointerEvent) => { if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) d.moved = true; if (d.moved) { if (shownRef.current) room.show.drag(dx, dy); else room.turn(-dx / Math.max(150, el.clientWidth * 0.38)); } d.x = e.clientX; d.y = e.clientY; };
    const pu = (e: PointerEvent) => { if (!d) return; const moved = d.moved; d = null; const b = el.getBoundingClientRect(), nx = ((e.clientX - b.left) / b.width) * 2 - 1, ny = -((e.clientY - b.top) / b.height) * 2 + 1; if (shownRef.current) { if (!moved) { if (room.onShow(nx, ny)) again(); else back(); } return; } if (moved) { room.settle(); return; } const i = room.pick(nx, ny); if (i !== null) taste(i); };
    const pc = () => { if (d && !shownRef.current) room.settle(); d = null; }, no = (e: TouchEvent) => { e.preventDefault(); }, wh = (e: WheelEvent) => { if (shownRef.current) { e.preventDefault(); room.show.zoom(e.deltaY > 0 ? 0.93 : 1.07); } };
    el.addEventListener('pointerdown', pd); window.addEventListener('pointermove', pm); window.addEventListener('pointerup', pu); window.addEventListener('pointercancel', pc); el.addEventListener('touchmove', no, { passive: false }); el.addEventListener('wheel', wh, { passive: false });
    const W = window as unknown as { __uranusIn?: unknown }, q = { step(s: number, hz = 60) { for (let i = 0; i < Math.max(1, Math.round(s * hz)); i++) tick(1 / hz); draw(); }, turn(n: number) { room.to(room.front() + n); }, spin(d: number) { room.turn(d); }, settle: () => room.settle(), taste, back, again, drag: (x: number, y: number) => room.show.drag(x, y), state: () => ({ ready: all.length > 0 && room.ready(), site: p.site, front: room.front(), total: all.length, kept: shownRef.current?.kept ?? false, show: room.show.state(), cues: snd.log }), stats: () => ({ calls: r.info.render.calls, tris: r.info.render.triangles }) }; W.__uranusIn = q;
    return () => { dead = true; window.clearTimeout(lift); snd.stop(); cancelAnimationFrame(raf); ro.disconnect(); el.removeEventListener('pointerdown', pd); window.removeEventListener('pointermove', pm); window.removeEventListener('pointerup', pu); window.removeEventListener('pointercancel', pc); el.removeEventListener('touchmove', no); el.removeEventListener('wheel', wh); room.dispose(); r.dispose(); cv.remove(); if (W.__uranusIn === q) delete W.__uranusIn; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const corner: React.CSSProperties = { position: 'absolute', top: 'max(12px, env(safe-area-inset-top))', height: 46, minWidth: 46, boxSizing: 'border-box', border: '2px solid #e5d3ba', background: CREAM, color: INK, borderRadius: 999, fontWeight: 700, fontSize: 15, boxShadow: '0 6px 18px rgba(110,80,40,0.16)' }, plate: React.CSSProperties = { background: CREAM, color: INK, borderRadius: 18, padding: '8px 20px', textAlign: 'center' };
  const w = shown?.work ?? works?.[front], row: React.CSSProperties = { position: 'absolute', left: 16, right: 16, display: 'flex', justifyContent: 'center', pointerEvents: 'none' };
  return (
    <div ref={host} data-testid="uranus-inside" data-site={p.site} style={{ position: 'fixed', inset: 0, overflow: 'hidden', touchAction: 'none', background: '#e6cfae', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic","IPAGothic",system-ui,sans-serif', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <div style={{ ...row, left: 96, right: 96, top: 'max(20px, calc(env(safe-area-inset-top) + 8px))' }}><div style={{ ...plate, borderRadius: 999, padding: '5px 16px', fontWeight: 700, whiteSpace: 'nowrap' }}>{word ?? NAMES.mine}</div></div>
      {works && !works.length ? <div style={{ ...row, bottom: '30%' }}><div style={plate}>{genre ? T.none : T.mine}</div></div> : w ? <div style={{ ...row, bottom: 'max(40px, calc(env(safe-area-inset-bottom) + 24px))' }}><div data-testid="title" style={plate}><div style={{ fontWeight: 800 }}>{w.title}</div><div style={{ fontSize: 13, opacity: 0.85, marginTop: 2 }}>{w.author.displayName}</div>{shown ? <div style={{ fontSize: 12, opacity: 0.8, marginTop: 3 }}>{shown.kept ? T.kept : T.again}</div> : null}</div></div> : null}
      <button data-ui data-testid="out" style={{ ...corner, ...INSIDE_OUT }} onClick={() => api.current?.out()}>{INSIDE_WORDS.out}</button>
      {genre ? <button data-ui data-testid="heart" data-on={heart ? '1' : '0'} aria-label={heart ? '推すのをやめる' : '推す'} aria-pressed={heart} style={{ ...corner, right: 12, width: 48, height: 48, padding: 0, display: 'grid', placeItems: 'center', borderColor: heart ? '#e08a74' : '#e5d3ba' }} onClick={() => { const on = !heart; setHeart(on); api.current?.beat(on); void p.source.push(genre, on); }}>
        <svg width="27" height="27" viewBox="0 0 24 24" aria-hidden><path d="M12 20.6C5.2 15.6 3 12.2 3 9.2 3 6.6 5 4.8 7.4 4.8c1.9 0 3.5 1 4.6 2.7 1.1-1.7 2.7-2.7 4.6-2.7C19 4.8 21 6.6 21 9.2c0 3-2.2 6.4-9 11.4z" fill={heart ? '#f08a9b' : '#fffaf0'} stroke={heart ? '#c4576f' : INK} strokeWidth="1.6" strokeLinejoin="round" /></svg>
      </button> : null}
      <Cloth closed={cover} reduced={calm} />
    </div>
  );
}
