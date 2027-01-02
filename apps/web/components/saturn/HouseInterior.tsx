'use client';
// The inside of My Record's house (owner-approved concept saturnIN1; 2026-12-30 owner: a TRIKE RIDE). The member rides the Bati trike up ONE wide, gentle helix lane; their OWN past voices stand beside it as pearl orbs (their own face
// inside), newest at the bottom by the door. Dragging up anywhere rides forward/up, down rides back, letting go eases to a stop (heading rate capped like the record); passing an orb plays it at once (round face + the voice's text above
// the bike, nothing is collected); tapping a date plaque / an orb / the rail jumps there (<= 1.5 s). The outdoor scene rests while this is open. State is pure (lib/saturnplay/interiorLayout.ts); ?manual=1 hands the clock to window.__saturnIn.step.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { MEMBER_COLORS, type MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { avatarSpecOf } from '@/lib/avatar/spec';
import { avatarThumb } from '@/lib/avatar/thumb';
import { TRIKE_LEN, genreOf } from '@/lib/saturnplay/config';
import { IN, TURN, angleAt, bikePose, createRide, dateLabel, dragRide, jumpTo, jumpVeil, markers, nearestOrb, ordered, pickScan, railMarkers, releaseRide, stepCamAngle, stepRide, wantsExit, type OwnVoice } from '@/lib/saturnplay/interiorLayout';
import { PLACE_MAX, isFresh } from '@/lib/planet/plaza/rules';
import { FAKE_NOW, fakeOwnAudioUrl } from '@/lib/saturnplay/fakeFeed';
import type { SaturnSource } from '@/lib/saturnplay/types';
import { createInteriorWorld, type InteriorWorld } from './interiorWorld';
import { drawSilhouette } from './paint';
import { loadTrikeRider } from './trike';

export type HouseInteriorProps = { source: SaturnSource; avatar: { animal: ProfileAnimalId; colour: MemberColorId; look?: LookId | null }; manual?: boolean; reducedMotion?: boolean; onExit: () => void; maxDpr?: number; /** QA: skip the rider load */ noRider?: boolean };
const T = { out: 'でる', empty1: 'まだ こえが ないよ', empty2: 'こえを のこすと ここに ならびます', loading: 'あけています…' };
type Playing = { i: number; v: OwnVoice; elapsed: number; label: string } | null;
const pill = { background: 'rgba(255,250,236,0.95)', color: '#6a5384', border: '2px solid #e8d3a0' } as const;
export type InApi = { step(sec: number, hz?: number): void; state(): Record<string, unknown>; drag(dyPx: number): void; release(): void; jump(i: number): boolean; tap(i: number): void; stop(): void; exit(): void; stats(): Record<string, unknown>; flush(): Promise<void> };

export function HouseInterior(p: HouseInteriorProps) {
  const host = useRef<HTMLDivElement>(null); const faceRef = useRef<HTMLCanvasElement | null>(null); const bubble = useRef<HTMLDivElement>(null); const marksEl = useRef<HTMLDivElement>(null); const veilEl = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'empty' | 'error'>('loading'); const [playing, setPlaying] = useState<Playing>(null); const [rail, setRail] = useState<{ index: number; label: string }[]>([]);
  const iconCv = useRef<HTMLCanvasElement | null>(null); const act = useRef<{ jump(i: number): void; exit(): void } | null>(null);
  useEffect(() => {
    const el = host.current!; let disposed = false; let raf = 0; let voices: OwnVoice[] = []; let world: InteriorWorld | null = null; let audio: HTMLAudioElement | null = null;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!p.manual }); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, p.maxDpr ?? 2)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    const cvs = renderer.domElement; cvs.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; el.prepend(cvs);
    const reduced = !!p.reducedMotion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const ride = createRide(); const S = { thc: angleAt(IN.doorS), t: 0, lifts: new Map<number, number>(), playing: null as Playing, W: 390, Hh: 844, down: null as null | { x: number; y: number; lastY: number; moved: boolean; t0: number }, quit: false, picks: [] as number[], bank: 0, wheelT: 0 as number | ReturnType<typeof setTimeout> };
    const spec = avatarSpecOf({ animal: p.avatar.animal, colour: p.avatar.colour, look: p.avatar.look ?? ('normal' as LookId) }); const hex = MEMBER_COLORS[p.avatar.colour].hex;
    const icon = document.createElement('canvas'); icon.width = icon.height = 128; iconCv.current = icon; { const g = icon.getContext('2d')!; drawSilhouette(g, 0, 0, 128, hex); }
    const paintFace = () => { const f = faceRef.current; if (f && iconCv.current) { const g = f.getContext('2d')!; g.clearRect(0, 0, 128, 128); g.drawImage(iconCv.current, 0, 0); } };
    if (spec) void avatarThumb(spec, 128, { framing: 'head' }).then((bm) => { if (disposed) return; const g = icon.getContext('2d')!; g.clearRect(0, 0, 128, 128); g.save(); g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.clip(); g.fillStyle = hex + '55'; g.fillRect(0, 0, 128, 128); g.drawImage(bm, 0, 0, 128, 128); g.restore(); world?.setIcon(icon); paintFace(); }).catch(() => {});
    const tr = loadTrikeRider(p.avatar.animal, p.avatar.colour, p.avatar.look ?? null, !!p.noRider); tr.root.rotation.order = 'YXZ';
    const resize = () => { const r = el.getBoundingClientRect(); S.W = Math.max(1, r.width); S.Hh = Math.max(1, r.height); renderer.setSize(S.W, S.Hh, false); world?.resize(S.W, S.Hh); }; resize(); const ro = new ResizeObserver(resize); ro.observe(el);
    // date plaques: a small DOM pool positioned from the 3D lane edge; tapping one jumps there
    const pool: HTMLDivElement[] = []; for (let k = 0; k < 8; k++) { const d = document.createElement('div'); d.setAttribute('data-testid', 'date-mark'); d.setAttribute('data-in-ui', ''); d.style.cssText = 'position:absolute;left:0;top:0;display:none;padding:3px 11px;border-radius:999px;font-size:12px;font-weight:700;background:rgba(255,250,236,0.94);color:#7a5a36;border:2px solid #c9a24e;white-space:nowrap;pointer-events:auto;will-change:transform;touch-action:none'; d.addEventListener('click', () => jump(Number(d.dataset.i))); marksEl.current?.appendChild(d); pool.push(d); }
    let mks: { index: number; label: string }[] = [];
    const audioUrl = (v: OwnVoice) => (v.mediaUrl.startsWith('fake:') ? fakeOwnAudioUrl(v) : v.mediaUrl);
    const stop = () => { if (audio) { try { audio.pause(); } catch { /* */ } audio = null; } if (S.playing) { S.playing = null; setPlaying(null); } };
    const play = (i: number) => { const v = voices[i]; if (!v) return; stop(); S.playing = { i, v, elapsed: 0, label: dateLabel(v.postedAt) }; S.picks.push(i); setPlaying(S.playing); try { audio = new Audio(audioUrl(v)); void audio.play().catch(() => {}); } catch { /* the clock below still runs the bubble */ } };
    const jump = (i: number) => { if (jumpTo(ride, i, voices.length)) { stop(); return true; } return false; };
    let bike = bikePose(ride.s);
    const tick = (dt: number) => {
      S.t += dt; const n = voices.length; const prev = stepRide(ride, dt, n, reduced); const picks = pickScan(ride, prev, n); if (picks.length) play(picks[0]);
      const a0 = angleAt(prev), a1 = angleAt(ride.s); S.thc = ride.jump ? a1 : stepCamAngle(S.thc, a1, dt, reduced); const rate = dt > 0 ? (a1 - a0) / dt : 0; S.bank += ((reduced ? 0 : Math.max(-0.05, Math.min(0.05, -rate * 0.1))) - S.bank) * (1 - Math.exp(-6 * dt));
      for (const [i, l] of [...S.lifts]) { const target = S.playing?.i === i ? 1 : 0; const nl = l + (target - l) * (1 - Math.exp(-(reduced ? 40 : 9) * dt)); if (target === 0 && nl < 0.01) S.lifts.delete(i); else S.lifts.set(i, nl); }
      if (S.playing) { if (!S.lifts.has(S.playing.i)) S.lifts.set(S.playing.i, 0); S.playing.elapsed += dt; if (S.playing.elapsed >= S.playing.v.durationSec + 0.4) stop(); }
      bike = bikePose(ride.s); tr.root.position.set(bike.x, bike.y, bike.z); tr.root.rotation.y = bike.heading; tr.root.rotation.x = bike.pitch; tr.lean.rotation.z = S.bank; tr.update(dt, (ride.v * IN.laneR * TURN) / TRIKE_LEN);
      if (veilEl.current) veilEl.current.style.opacity = String(jumpVeil(ride.jump)); if (wantsExit(ride)) exit();
    };
    const placeUi = () => {
      if (!world) return; const W = S.W, Hh = S.Hh;
      const b = bubble.current; if (b && S.playing) { const q = world.projectPoint(bike.x, bike.y + 3.1, bike.z, W, Hh); const bw = b.offsetWidth || 300, bh = b.offsetHeight || 90; const x = Math.max(8, Math.min(W - bw - 8, q.x - bw / 2)), y = Math.max(8, Math.min(Hh - bh - 90, q.y - bh)); b.style.transform = `translate(${x}px,${y}px)`; b.style.opacity = q.ok ? '1' : '0'; const bar = b.querySelector('[data-testid="in-bar"]') as HTMLElement | null; if (bar) bar.style.width = `${Math.min(100, (S.playing.elapsed / Math.max(0.1, S.playing.v.durationSec)) * 100)}%`; }
      let used = 0; for (const m of mks) { if (m.index < ride.s - 1 || m.index > ride.s + 9 || used >= pool.length) continue; const q = world.projectEdge(m.index, W, Hh); const d = pool[used]; if (!q.ok || q.x < 20 || q.x > W - 70 || q.y < 60 || q.y > Hh - 90) continue; used++; d.style.display = 'block'; d.dataset.i = String(m.index); d.textContent = m.label; d.style.transform = `translate(${Math.round(q.x - 34)}px,${Math.round(q.y)}px)`; } for (let k = used; k < pool.length; k++) pool[k].style.display = 'none';
    };
    const draw = () => { if (!world) return; world.update(ride.s, S.thc, S.t, S.lifts, reduced); renderer.render(world.scene, world.camera); placeUi(); };
    let prevT = performance.now(); const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (now - prevT) / 1000)); prevT = now; tick(dt); draw(); };
    // input: drag anywhere = ride (finger up = forward / up the helix); let go = eased stop; a short still touch on an orb = jump there
    const onDown = (e: PointerEvent) => { if ((e.target as HTMLElement).closest('[data-in-ui]')) return; el.setPointerCapture?.(e.pointerId); S.down = { x: e.clientX, y: e.clientY, lastY: e.clientY, moved: false, t0: performance.now() }; };
    const onMove = (e: PointerEvent) => { const d = S.down; if (!d) return; if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 9) { d.moved = true; d.lastY = d.y; } if (d.moved) { dragRide(ride, e.clientY - d.lastY, voices.length); d.lastY = e.clientY; } };
    const onUp = (e: PointerEvent) => {
      const d = S.down; S.down = null; if (!d) return;
      if (d.moved) { releaseRide(ride, voices.length); return; }
      if (performance.now() - d.t0 < 600 && world) { const r = el.getBoundingClientRect(); const sc: { i: number; x: number; y: number }[] = []; const [lo, hi] = world.drawn(); for (let i = lo; i <= hi; i++) { const q = world.project(i, S.W, S.Hh, S.lifts.get(i) ?? 0); if (q.ok) sc.push({ i, x: q.x, y: q.y }); } const hit = nearestOrb(sc, e.clientX - r.left, e.clientY - r.top, 56); if (hit >= 0) jump(hit); else stop(); }
    };
    const onWheel = (e: WheelEvent) => { e.preventDefault(); dragRide(ride, -e.deltaY, voices.length); clearTimeout(S.wheelT as ReturnType<typeof setTimeout>); S.wheelT = setTimeout(() => releaseRide(ride, voices.length), 120); }; const noScroll = (e: TouchEvent) => e.preventDefault();
    el.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); el.addEventListener('wheel', onWheel, { passive: false }); el.addEventListener('touchmove', noScroll, { passive: false });
    const exit = () => { if (S.quit) return; S.quit = true; stop(); p.onExit(); }; act.current = { jump: (i) => void jump(i), exit };
    // data
    const nowMs = p.source.mode === 'fake' ? FAKE_NOW : Date.now();
    void p.source.ownVoices().then((v) => { if (disposed) return; voices = ordered(v.filter((x) => !isFresh(x.postedAt, nowMs))).slice(0, PLACE_MAX); /* younger than 88 h they still float outside */ mks = markers(voices); setRail(voices.length > IN.perTurn ? railMarkers(mks, 7) : []); world = createInteriorWorld(voices); world.resize(S.W, S.Hh); world.setIcon(icon); world.scene.add(tr.root); setStatus(voices.length ? 'ready' : 'empty'); tick(0); draw(); if (!p.manual) raf = requestAnimationFrame(loop); }).catch(() => { if (!disposed) setStatus('error'); });
    const w = window as unknown as { __saturnIn?: InApi };
    w.__saturnIn = {
      step(sec, hz = 60) { const k = Math.max(1, Math.round(sec * hz)); for (let i = 0; i < k; i++) tick(1 / hz); draw(); },
      state: () => ({ ready: !!world, n: voices.length, s: ride.s, v: ride.v, target: ride.target, intro: ride.intro, jumping: !!ride.jump, veil: jumpVeil(ride.jump), picks: [...S.picks], playing: S.playing ? { i: S.playing.i, id: S.playing.v.id, elapsed: S.playing.elapsed, text: S.playing.v.text } : null, drawn: world?.drawn() ?? null, lifts: [...S.lifts], first: voices[0]?.id ?? null, genres: voices.map((v) => v.genre), cam: world ? world.camera.position.toArray() : null, bike: { x: bike.x, y: bike.y, z: bike.z, heading: bike.heading }, bank: S.bank, reduced, bikeScreen: world ? world.projectPoint(bike.x, bike.y + 1, bike.z, S.W, S.Hh) : null }),
      drag(dy) { dragRide(ride, dy, voices.length); }, release() { releaseRide(ride, voices.length); }, jump: (i) => jump(i), tap: (i) => { jump(i); }, stop, exit,
      stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures }),
      flush: () => new Promise((r) => setTimeout(r, 40)),
    };
    return () => { disposed = true; cancelAnimationFrame(raf); clearTimeout(S.wheelT as ReturnType<typeof setTimeout>); stop(); ro.disconnect(); el.removeEventListener('pointerdown', onDown); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); el.removeEventListener('wheel', onWheel); el.removeEventListener('touchmove', noScroll); tr.dispose(); world?.dispose(); renderer.dispose(); cvs.remove(); if (w.__saturnIn) delete w.__saturnIn; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const g = playing ? genreOf(playing.v.genre) : null; const hex = MEMBER_COLORS[p.avatar.colour].hex;
  return (
    <div ref={host} data-ui data-testid="house-interior" className="absolute inset-0 overflow-hidden" style={{ touchAction: 'none', background: '#e9c690', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic",system-ui,sans-serif', userSelect: 'none', WebkitUserSelect: 'none', zIndex: 20 }}>
      <div ref={marksEl} className="absolute inset-0" style={{ pointerEvents: 'none' }} />
      <div ref={veilEl} className="pointer-events-none absolute inset-0" style={{ background: '#fff4e0', opacity: 0 }} aria-hidden />
      {status === 'loading' && <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[15px]" style={{ color: '#7a5a36' }}>{T.loading}</div>}
      {status === 'empty' && <div data-testid="in-empty" className="pointer-events-none absolute inset-x-0 flex flex-col items-center gap-1 text-center" style={{ top: '30%', color: '#7a5a36' }}><div className="rounded-2xl px-5 py-3" style={pill}><div className="text-[17px] font-bold">{T.empty1}</div><div className="mt-1 text-[13px] opacity-80">{T.empty2}</div></div></div>}
      {rail.length > 0 && <div data-testid="date-rail" className="pointer-events-none absolute flex flex-col-reverse justify-between" style={{ right: 6, top: '24%', bottom: '24%' }}>{rail.map((m) => <button key={m.index} data-in-ui data-testid="rail-item" data-i={m.index} className="pointer-events-auto rounded-full px-2 py-[2px] text-[11px] font-bold" style={{ background: 'rgba(255,250,236,0.9)', color: '#7a5a36', border: '2px solid #c9a24e' }} onClick={() => act.current?.jump(m.index)}>{m.label}</button>)}</div>}
      <div ref={bubble} data-testid="in-bubble" style={{ position: 'absolute', left: 0, top: 0, display: playing ? 'block' : 'none', pointerEvents: 'none', willChange: 'transform', maxWidth: 330 }}>
        {playing && (
          <div className="flex items-center gap-2">
            <div className="shrink-0 rounded-full p-[3px]" style={{ background: `radial-gradient(circle at 35% 30%, #fff, ${hex}66 75%)`, border: `3px solid ${g?.hex ?? '#e8d3a0'}`, width: 62, height: 62 }}><canvas ref={(c) => { faceRef.current = c; if (c && iconCv.current) c.getContext('2d')!.drawImage(iconCv.current, 0, 0); }} width={128} height={128} style={{ width: 50, height: 50, display: 'block' }} /></div>
            <div className="min-w-0 rounded-2xl px-3 py-2" style={{ background: 'rgba(255,250,236,0.95)', border: '2px solid #e8d3a0', color: '#6a5384', boxShadow: '0 4px 14px rgba(90,60,120,0.22)' }}>
              <div className="flex items-center gap-2 text-[12px]"><span className="shrink-0 rounded-full px-2" style={{ background: g?.hex ?? '#eee' }}>{g?.label}</span><span className="opacity-70">{playing.label}</span></div>
              <div className="mt-1 text-[14px] leading-snug" data-testid="in-text" style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{playing.v.text ?? g?.label ?? ''}</div>
              <div className="mt-1 h-[3px] overflow-hidden rounded-full" style={{ background: '#eadfc6' }}><div data-testid="in-bar" style={{ width: 0, height: '100%', background: '#c9a85a' }} /></div>
            </div>
          </div>)}
      </div>
      <div className="pointer-events-none absolute" style={{ left: 12, top: 'max(12px, env(safe-area-inset-top))' }}>{/* the way out: top left, as in every room of every planet */}
        <button data-in-ui data-testid="in-exit" className="pointer-events-auto select-none rounded-full px-6 py-2 text-[16px] font-bold tracking-wide active:scale-95 transition-transform" style={{ ...pill, minHeight: 44 }} onClick={() => act.current?.exit()}>{T.out}</button>
      </div>
    </div>
  );
}
