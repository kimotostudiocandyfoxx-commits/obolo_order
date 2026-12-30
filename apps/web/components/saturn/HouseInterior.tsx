'use client';
// The inside of My Record's house (owner-approved concept saturnIN1): a tall round honey-wood room with ONE long spiral lane; the member's OWN past voices stand on it as pearl orbs (their own face inside), newest at the
// bottom by the door. Drag up anywhere to climb to older posts (momentum, no shake); tap an orb: it lifts and plays, a round face + the voice's text show above it (nothing is collected, they are the member's own voices).
// The outdoor scene is paused while this is open. State is pure (lib/saturnplay/interiorLayout.ts), the scene is interiorWorld.ts; ?manual=1 hands the clock to window.__saturnIn.step.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { MEMBER_COLORS, type MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { avatarSpecOf } from '@/lib/avatar/spec';
import { avatarThumb } from '@/lib/avatar/thumb';
import { genreOf } from '@/lib/saturnplay/config';
import { IN, clampScroll, createScroll, dateLabel, dragScroll, easeTo, markers, maxScroll, nearestOrb, ordered, stepScroll, type OwnVoice } from '@/lib/saturnplay/interiorLayout';
import { fakeOwnAudioUrl } from '@/lib/saturnplay/fakeFeed';
import type { SaturnSource } from '@/lib/saturnplay/types';
import { createInteriorWorld, type InteriorWorld } from './interiorWorld';
import { drawSilhouette } from './paint';

export type HouseInteriorProps = { source: SaturnSource; avatar: { animal: ProfileAnimalId; colour: MemberColorId; look?: LookId | null }; manual?: boolean; reducedMotion?: boolean; onExit: () => void; maxDpr?: number };
const T = { out: 'でる', empty1: 'まだ こえが ないよ', empty2: 'こえを のこすと ここに ならびます', loading: 'あけています…' };
type Playing = { i: number; v: OwnVoice; elapsed: number; label: string } | null;
const pill = { background: 'rgba(255,250,236,0.95)', color: '#6a5384', border: '2px solid #e8d3a0' } as const;
export type InApi = { step(sec: number, hz?: number): void; state(): Record<string, unknown>; drag(dyPx: number): void; scrollTo(f: number): void; tap(i: number): void; stop(): void; exit(): void; stats(): Record<string, unknown>; flush(): Promise<void> };

export function HouseInterior(p: HouseInteriorProps) {
  const host = useRef<HTMLDivElement>(null); const faceRef = useRef<HTMLCanvasElement>(null); const bubble = useRef<HTMLDivElement>(null); const marksEl = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'empty' | 'error'>('loading'); const [playing, setPlaying] = useState<Playing>(null); const [count, setCount] = useState(0);
  const iconCv = useRef<HTMLCanvasElement | null>(null); const act = useRef<{ stop(): void; exit(): void } | null>(null);
  useEffect(() => {
    const el = host.current!; let disposed = false; let raf = 0; let voices: OwnVoice[] = []; let world: InteriorWorld | null = null; let audio: HTMLAudioElement | null = null;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!p.manual }); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, p.maxDpr ?? 2)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    const cvs = renderer.domElement; cvs.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; el.prepend(cvs);
    const reduced = !!p.reducedMotion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const S = { sc: createScroll(), view: 0, t: 0, lifts: new Map<number, number>(), playing: null as Playing, W: 390, Hh: 844, down: null as null | { x: number; y: number; lastY: number; lastT: number; moved: boolean; t0: number }, quit: false };
    const spec = avatarSpecOf({ animal: p.avatar.animal, colour: p.avatar.colour, look: p.avatar.look ?? ('normal' as LookId) }); const hex = MEMBER_COLORS[p.avatar.colour].hex;
    const hexSoft = hex + '55'; const icon = document.createElement('canvas'); icon.width = icon.height = 128; iconCv.current = icon; { const g = icon.getContext('2d')!; drawSilhouette(g, 0, 0, 128, hex); }
    const paintFace = () => { const f = faceRef.current; if (f) { const g = f.getContext('2d')!; g.clearRect(0, 0, 128, 128); g.drawImage(icon, 0, 0); } };
    void avatarThumb(spec, 128, { framing: 'head' }).then((bm) => { if (disposed) return; const g = icon.getContext('2d')!; g.clearRect(0, 0, 128, 128); g.save(); g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.clip(); g.fillStyle = hexSoft; g.fillRect(0, 0, 128, 128); g.drawImage(bm, 0, 0, 128, 128); g.restore(); world?.setIcon(icon); paintFace(); }).catch(() => {});
    const resize = () => { const r = el.getBoundingClientRect(); S.W = Math.max(1, r.width); S.Hh = Math.max(1, r.height); renderer.setSize(S.W, S.Hh, false); world?.resize(S.W, S.Hh); }; resize(); const ro = new ResizeObserver(resize); ro.observe(el);
    // marker pills (date plaques) are a small DOM pool positioned from the 3D lane edge
    const pool: HTMLDivElement[] = []; const mk = () => { for (let k = 0; k < 6; k++) { const d = document.createElement('div'); d.setAttribute('data-testid', 'date-mark'); d.style.cssText = 'position:absolute;left:0;top:0;display:none;padding:2px 10px;border-radius:999px;font-size:12px;font-weight:700;background:rgba(255,250,236,0.92);color:#7a5a36;border:2px solid #c9a24e;white-space:nowrap;pointer-events:none;will-change:transform'; marksEl.current?.appendChild(d); pool.push(d); } }; mk();
    let mks: { index: number; label: string }[] = [];
    const audioUrl = (v: OwnVoice) => (v.mediaUrl.startsWith('fake:') ? fakeOwnAudioUrl(v) : v.mediaUrl);
    const stop = () => { if (audio) { try { audio.pause(); } catch { /* */ } audio = null; } if (S.playing) { S.playing = null; setPlaying(null); } };
    const play = (i: number) => {
      const v = voices[i]; if (!v) return; if (S.playing?.i === i) { stop(); return; } stop();
      const lab = `${dateLabel(v.postedAt)}`; S.playing = { i, v, elapsed: 0, label: lab }; setPlaying(S.playing);
      try { audio = new Audio(audioUrl(v)); void audio.play().catch(() => {}); } catch { /* the clock below still runs the bubble */ }
    };
    const tick = (dt: number) => {
      S.t += dt; stepScroll(S.sc, dt, voices.length, reduced); S.view += (S.sc.f - S.view) * (1 - Math.exp(-(reduced ? 40 : 11) * dt));
      for (const [i, l] of [...S.lifts]) { const target = S.playing?.i === i ? 1 : 0; const nl = l + (target - l) * (1 - Math.exp(-(reduced ? 40 : 9) * dt)); if (target === 0 && nl < 0.01) S.lifts.delete(i); else S.lifts.set(i, nl); }
      if (S.playing) { if (!S.lifts.has(S.playing.i)) S.lifts.set(S.playing.i, 0); S.playing.elapsed += dt; if (S.playing.elapsed >= S.playing.v.durationSec + 0.4) stop(); }
    };
    const placeUi = () => {
      if (!world) return; const W = S.W, Hh = S.Hh;
      const b = bubble.current; if (b) { const pl = S.playing; if (pl) { const q = world.project(pl.i, W, Hh, S.lifts.get(pl.i) ?? 0, 1.0); const bw = b.offsetWidth || 300, bh = b.offsetHeight || 90; const x = Math.max(8, Math.min(W - bw - 8, q.x - bw / 2)), y = Math.max(8 + 0, Math.min(Hh - bh - 80, q.y - bh)); b.style.transform = `translate(${x}px,${y}px)`; b.style.opacity = q.ok ? '1' : '0'; const bar = b.querySelector('[data-testid="in-bar"]') as HTMLElement | null; if (bar) bar.style.width = `${Math.min(100, (pl.elapsed / Math.max(0.1, pl.v.durationSec)) * 100)}%`; } }
      const [lo, hi] = world.drawn(); let used = 0; for (const m of mks) { if (m.index < lo - 1 || m.index > hi + 1 || used >= pool.length) continue; const q = world.projectEdge(m.index, W, Hh); const d = pool[used++]; if (!q.ok || q.x < -20 || q.x > W + 20 || q.y < 60 || q.y > Hh - 70) { d.style.display = 'none'; continue; } d.style.display = 'block'; d.textContent = m.label; d.style.transform = `translate(${Math.round(q.x - 34)}px,${Math.round(q.y)}px)`; } for (let k = used; k < pool.length; k++) pool[k].style.display = 'none';
    };
    const draw = () => { if (!world) return; world.update(S.view, S.t, S.lifts, reduced); renderer.render(world.scene, world.camera); placeUi(); };
    let prev = performance.now(); const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000)); prev = now; tick(dt); draw(); };
    // input: drag anywhere = climb (finger up = older); a short still touch = tap an orb
    const onDown = (e: PointerEvent) => { if ((e.target as HTMLElement).closest('[data-in-ui]')) return; el.setPointerCapture?.(e.pointerId); S.down = { x: e.clientX, y: e.clientY, lastY: e.clientY, lastT: performance.now(), moved: false, t0: performance.now() }; S.sc.v = 0; };
    const onMove = (e: PointerEvent) => { const d = S.down; if (!d) return; const now = performance.now(); if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 9) d.moved = true; if (d.moved) { dragScroll(S.sc, e.clientY - d.lastY, voices.length, Math.max(0.008, (now - d.lastT) / 1000)); S.view = S.sc.f * 0.35 + S.view * 0.65; } d.lastY = e.clientY; d.lastT = now; };
    const onUp = (e: PointerEvent) => {
      const d = S.down; S.down = null; if (!d) return; const now = performance.now();
      if (!d.moved && now - d.t0 < 600 && world) { const r = el.getBoundingClientRect(); const [lo, hi] = world.drawn(); const sc: { i: number; x: number; y: number }[] = []; for (let i = lo; i <= hi; i++) { const q = world.project(i, S.W, S.Hh, S.lifts.get(i) ?? 0); if (q.ok) sc.push({ i, x: q.x, y: q.y }); } const hit = nearestOrb(sc, e.clientX - r.left, e.clientY - r.top, 52); if (hit >= 0) play(hit); else stop(); return; }
      if (now - d.lastT > 90) S.sc.v = 0; // released after a pause: no fling
    };
    const onWheel = (e: WheelEvent) => { e.preventDefault(); dragScroll(S.sc, -e.deltaY, voices.length, 0.05); S.sc.v = 0; }; const noScroll = (e: TouchEvent) => e.preventDefault();
    el.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); el.addEventListener('wheel', onWheel, { passive: false }); el.addEventListener('touchmove', noScroll, { passive: false });
    const exit = () => { if (S.quit) return; S.quit = true; stop(); p.onExit(); }; act.current = { stop, exit };
    // data
    void p.source.ownVoices().then((v) => { if (disposed) return; voices = ordered(v); mks = markers(voices); setCount(voices.length); world = createInteriorWorld(voices); world.resize(S.W, S.Hh); world.setIcon(icon); setStatus(voices.length ? 'ready' : 'empty'); draw(); if (!p.manual) raf = requestAnimationFrame(loop); }).catch(() => { if (!disposed) setStatus('error'); });
    const w = window as unknown as { __saturnIn?: InApi };
    w.__saturnIn = {
      step(sec, hz = 60) { const k = Math.max(1, Math.round(sec * hz)); for (let i = 0; i < k; i++) tick(1 / hz); draw(); },
      state: () => ({ ready: !!world, n: voices.length, f: S.sc.f, view: S.view, v: S.sc.v, max: maxScroll(voices.length), playing: S.playing ? { i: S.playing.i, id: S.playing.v.id, elapsed: S.playing.elapsed, text: S.playing.v.text } : null, drawn: world?.drawn() ?? null, lifts: [...S.lifts], first: voices[0]?.id ?? null, genres: voices.map((v) => v.genre), cam: world ? world.camera.position.toArray() : null, reduced }),
      drag(dy) { dragScroll(S.sc, dy, voices.length, 0.05); S.sc.v = 0; }, scrollTo(f) { S.sc.f = clampScroll(f, voices.length); S.sc.v = 0; S.view = S.sc.f; }, tap: (i) => play(i), stop, exit,
      stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures }),
      flush: () => new Promise((r) => setTimeout(r, 40)),
    };
    void easeTo;
    return () => { disposed = true; cancelAnimationFrame(raf); stop(); ro.disconnect(); el.removeEventListener('pointerdown', onDown); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); el.removeEventListener('wheel', onWheel); el.removeEventListener('touchmove', noScroll); world?.dispose(); renderer.dispose(); cvs.remove(); if (w.__saturnIn) delete w.__saturnIn; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const g = playing ? genreOf(playing.v.genre) : null; const hex = MEMBER_COLORS[p.avatar.colour].hex;
  return (
    <div ref={host} data-ui data-testid="house-interior" className="absolute inset-0 overflow-hidden" style={{ touchAction: 'none', background: '#e9c690', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic",system-ui,sans-serif', userSelect: 'none', WebkitUserSelect: 'none', zIndex: 20 }}>
      <div ref={marksEl} className="pointer-events-none absolute inset-0" />
      {status === 'loading' && <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[15px]" style={{ color: '#7a5a36' }}>{T.loading}</div>}
      {status === 'empty' && <div data-testid="in-empty" className="pointer-events-none absolute inset-x-0 flex flex-col items-center gap-1 text-center" style={{ top: '38%', color: '#7a5a36' }}><div className="rounded-2xl px-5 py-3" style={pill}><div className="text-[17px] font-bold">{T.empty1}</div><div className="mt-1 text-[13px] opacity-80">{T.empty2}</div></div></div>}
      <div ref={bubble} data-testid="in-bubble" style={{ position: 'absolute', left: 0, top: 0, display: playing ? 'block' : 'none', pointerEvents: 'none', willChange: 'transform', maxWidth: 330 }}>
        {playing && (
          <div className="flex items-center gap-2">
            <div className="shrink-0 rounded-full p-[3px]" style={{ background: `radial-gradient(circle at 35% 30%, #fff, ${hex}66 75%)`, border: `3px solid ${g?.hex ?? '#e8d3a0'}`, width: 62, height: 62 }}><canvas ref={(c) => { if (c) { (faceRef as { current: HTMLCanvasElement | null }).current = c; if (iconCv.current) c.getContext('2d')!.drawImage(iconCv.current, 0, 0); } }} width={128} height={128} data-in-face style={{ width: 50, height: 50, display: 'block' }} /></div>
            <div className="min-w-0 rounded-2xl px-3 py-2" style={{ background: 'rgba(255,250,236,0.95)', border: '2px solid #e8d3a0', color: '#6a5384', boxShadow: '0 4px 14px rgba(90,60,120,0.22)' }}>
              <div className="flex items-center gap-2 text-[12px]"><span className="shrink-0 rounded-full px-2" style={{ background: g?.hex ?? '#eee' }}>{g?.label}</span><span className="opacity-70">{playing.label}</span></div>
              <div className="mt-1 text-[14px] leading-snug" data-testid="in-text" style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{playing.v.text ?? g?.label ?? ''}</div>
              <div className="mt-1 h-[3px] overflow-hidden rounded-full" style={{ background: '#eadfc6' }}><div data-testid="in-bar" style={{ width: 0, height: '100%', background: '#c9a85a' }} /></div>
            </div>
          </div>)}
      </div>
      <div className="pointer-events-none absolute inset-x-0 flex justify-center" style={{ bottom: 'max(26px, env(safe-area-inset-bottom))' }}>
        <button data-in-ui data-testid="in-exit" className="pointer-events-auto select-none rounded-full px-8 py-3 text-[17px] font-bold tracking-wide shadow-[0_6px_18px_rgba(90,60,120,0.25)] active:scale-95 transition-transform" style={pill} onClick={() => act.current?.exit()}>{T.out}</button>
      </div>
      <span data-testid="in-count" hidden>{count}</span><span hidden>{IN.fov}</span>
    </div>
  );
}
