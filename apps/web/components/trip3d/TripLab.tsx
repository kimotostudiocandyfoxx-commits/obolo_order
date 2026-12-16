'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { capture, nearestTarget, progress, startTrip, tripSummary, type TripInput, type TripState } from '@/lib/trip3d/engine';
import { HOLD_MS, isTap, landscapeSide, steerFromFinger, stickVector } from '@/lib/trip3d/controls';
import { JUPITER, type TripSkin } from '@/lib/trip3d/skins';
import { playSe, preloadSe } from '@/lib/brushui/sound';
import { BRUSH_FACE } from '@/lib/brushui/tokens';
const BF = { fontFamily: BRUSH_FACE } as const;
import type { TripView } from './TripCanvas';

/**
 * /lab/trip-jupiter — the shared trip engine on Jupiter (client 2026-12-16; design/spec/trip-engine.md).
 * You fly as yourself with butterfly wings, forward into the screen. Hold = move & steer toward the finger, release = stop,
 * tap a butterfly = Bluena flies out and draws its work in. Landscape: left stick, right collect button.
 * At the end you simply return home with a short "collected N things" summary (client 2026-12-16: no sorting on the trip;
 * rating 1–3 stars and deleting from Bluena happen later on the Moon — st.collected already has that shape).
 * Lab switches: ?robe=teal|cobalt|… ?q=lo ?lens=fisheye,curve (0..1) ?calm=1 ?mini=1..8 ?debug=1 (fps) ?short=1 (a short trip for checks).
 */
const TripCanvas = dynamic(() => import('./TripCanvas').then((m) => m.TripCanvas), { ssr: false });

// the prototype carries the cast's arts as "works" (production: real Jupiter works)
const CASTS = ['croco', 'ebi', 'freezy', 'hatg', 'kaiser', 'longg', 'monban', 'onimonk', 'sapon', 'shari', 'bossg', 'kimorin'];
const WORKS = CASTS.map((c) => `/planets/cast/${c}/art.webp`);

type Touch = { id: number; x0: number; y0: number; x: number; y: number; t0: number; side: 'stick' | 'button' | 'any'; hold: boolean };

export function TripLab({ skin = JUPITER }: { skin?: TripSkin }) {
  const q = useMemo(() => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams()), []);
  const robe = q.get('robe') ?? 'crimson';
  const quality = q.get('q') === 'lo' ? 'lo' : 'hi';
  const debug = q.get('debug') === '1';
  const mini = Math.min(8, Math.max(1, Number(q.get('mini')) || 2));
  const [calm, setCalm] = useState(() => {
    try { return q.get('calm') === '1' || (q.get('calm') !== '0' && localStorage.getItem('trip-calm') === '1'); } catch { return q.get('calm') === '1'; }
  });
  const toggleCalm = () => setCalm((c) => { try { localStorage.setItem('trip-calm', c ? '0' : '1'); } catch { /* private window */ } return !c; });
  const motion = useMemo(() => {
    const m = q.get('short') === '1' ? { ...skin.motion, length: 120 } : skin.motion;
    // calm (motion-sickness care): slower, gentler steering
    return calm ? { ...m, speed: m.speed * 0.7, steer: m.steer * 0.75 } : m;
  }, [q, skin, calm]);
  const sk = useMemo(() => {
    const l = (q.get('lens') ?? '').split(',').map(Number);
    const lens = l.length === 2 && l.every((v) => Number.isFinite(v)) ? { fisheye: Math.max(0, Math.min(1, l[0])), curve: Math.max(0, Math.min(1, l[1])) } : skin.lens;
    return { ...skin, motion, lens };
  }, [skin, motion, q]);
  const [run, setRun] = useState(0);
  const st = useMemo<TripState>(() => startTrip(motion, WORKS.length, 7 + run), [motion, run]);
  const inp = useRef<TripInput>({ hold: false, dx: 0, dy: 0 });
  const view = useRef<TripView | null>(null);
  const touches = useRef(new Map<number, Touch>());
  const [land, setLand] = useState(false);
  const [hud, setHud] = useState({ count: 0, prog: 0, fps: 0, ended: false, canGrab: false });
  const [stick, setStick] = useState<{ ox: number; oy: number; kx: number; ky: number } | null>(null);
  const [hint, setHint] = useState(true);
  const [phase, setPhase] = useState<'fly' | 'done'>('fly');

  useEffect(() => {
    preloadSe(['tap', 'reward', 'swipe', 'confirm', 'cancel', 'appear']);
    const on = () => setLand(window.innerWidth > window.innerHeight * 1.15);
    on();
    window.addEventListener('resize', on);
    // the recorder and tests drive the same input the fingers do
    (window as unknown as { __trip?: unknown }).__trip = { st, inp, grab: () => grab(), view };
    return () => window.removeEventListener('resize', on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st]);

  // HUD at 8 Hz is plenty (the 3D runs on its own loop)
  const lastCount = useRef(0);
  useEffect(() => {
    const id = window.setInterval(() => {
      const c = st.collected.length;
      if (c > lastCount.current) playSe('reward');
      lastCount.current = c;
      setHud({ count: c, prog: progress(st, motion), fps: view.current?.fps() ?? 0, ended: st.ended, canGrab: !!nearestTarget(st, motion) });
      if (st.ended && phase === 'fly' && st.bl.phase === 'idle') {
        inp.current = { hold: false, dx: 0, dy: 0 };
        setPhase('done');
        playSe('appear');
      }
    }, 125);
    return () => window.clearInterval(id);
  }, [st, motion, phase]);
  useEffect(() => {
    const id = window.setTimeout(() => setHint(false), 6000);
    return () => window.clearTimeout(id);
  }, [run]);

  const grab = useCallback(() => {
    const t = nearestTarget(st, motion);
    if (t && capture(st, t.id, motion)) playSe('tap');
  }, [st, motion]);

  const reach = () => Math.min(window.innerWidth, window.innerHeight) * 0.42;
  const updateInput = () => {
    let hold = false;
    let dx = 0;
    let dy = 0;
    for (const t of touches.current.values()) {
      if (!t.hold) continue;
      if (t.side === 'stick') {
        const v = stickVector(t.x0, t.y0, t.x, t.y, 56);
        hold = true;
        dx = v.dx;
        dy = v.dy;
        setStick({ ox: t.x0, oy: t.y0, kx: v.knobX, ky: v.knobY });
      } else if (t.side === 'any') {
        const a = view.current?.anchor() ?? { x: window.innerWidth / 2, y: window.innerHeight * 0.6 };
        const v = steerFromFinger(t.x, t.y, a.x, a.y, reach());
        hold = true;
        dx = v.dx;
        dy = v.dy;
      }
    }
    inp.current = { hold, dx, dy };
  };

  const down = (e: React.PointerEvent) => {
    if (phase !== 'fly') return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const side = land ? landscapeSide(e.clientX, window.innerWidth) : 'any';
    const t: Touch = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), side, hold: side === 'stick' };
    touches.current.set(e.pointerId, t);
    if (side === 'button') grab();
    setHint(false);
    window.setTimeout(() => {
      const cur = touches.current.get(e.pointerId);
      if (cur && cur.side === 'any' && !cur.hold) (cur.hold = true), updateInput();
    }, HOLD_MS);
    updateInput();
  };
  const move = (e: React.PointerEvent) => {
    const t = touches.current.get(e.pointerId);
    if (!t) return;
    t.x = e.clientX;
    t.y = e.clientY;
    if (!t.hold && Math.hypot(t.x - t.x0, t.y - t.y0) > 14 && t.side === 'any') t.hold = true;
    updateInput();
  };
  const up = (e: React.PointerEvent) => {
    const t = touches.current.get(e.pointerId);
    touches.current.delete(e.pointerId);
    if (t && t.side !== 'button' && isTap(performance.now() - t.t0, Math.hypot(t.x - t.x0, t.y - t.y0))) {
      const id = view.current?.pick(t.x, t.y);
      if (id != null && capture(st, id, motion)) playSe('tap');
    }
    if (t?.side === 'stick') setStick(null);
    updateInput();
  };

  const works = WORKS;
  return (
    <main className="fixed inset-0 overflow-hidden select-none" style={{ background: skin.sky, touchAction: 'none' }}>
      <div className="absolute inset-0" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-testid="trip-stage">
        <TripCanvas key={run} skin={sk} st={st} inp={inp} works={works} robe={robe} quality={quality} mini={mini} calm={calm} paused={phase === 'done'} onView={(v) => (view.current = v)} />
      </div>

      {/* top: the trip's title and a slim progress brush; Bluena's count */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between px-4" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}>
        <div>
          <div className="text-lg text-[#3b2a12] drop-shadow-[0_1px_0_#fff6]" style={BF}>{skin.title}</div>
          <div className="mt-1 h-1.5 w-36 overflow-hidden rounded-full bg-[#3b2a1222]">
            <div className="h-full rounded-full bg-[#6b8a3a]" style={{ width: `${Math.round(hud.prog * 100)}%` }} />
          </div>
        </div>
        <div className="flex items-center gap-1.5 rounded-full bg-[#fff8e6cc] px-3 py-1 text-sm font-bold text-[#3b2a12]" data-testid="trip-count">
          <img src="/ui/bluena/orb-closed.webp" alt="" className="h-5 w-5" />
          ブルーナ {hud.count}
        </div>
      </div>

      {hint && phase === 'fly' ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-28 text-center text-base text-[#3b2a12]" style={BF} data-testid="trip-hint">
          {land ? '左でうごく・右でしまう' : '長押しで進む・蝶をタップでしまう'}
        </div>
      ) : null}

      {land && phase === 'fly' ? (
        <>
          {stick ? (
            <div className="pointer-events-none absolute" style={{ left: stick.ox - 56, top: stick.oy - 56, width: 112, height: 112, borderRadius: 999, border: '3px solid #3b2a12cc', background: '#fff8e688' }} data-testid="trip-stick">
              <div className="absolute h-12 w-12 rounded-full border-[3px] border-[#3b2a12] bg-[#fff8e6]" style={{ left: stick.kx - stick.ox + 56 - 24, top: stick.ky - stick.oy + 56 - 24 }} />
            </div>
          ) : (
            <div className="pointer-events-none absolute bottom-8 left-10 flex h-28 w-28 items-center justify-center rounded-full border-[3px] border-[#3b2a12aa] bg-[#fff8e666]" data-testid="trip-stick-idle">
              <div className="h-12 w-12 rounded-full border-[3px] border-[#3b2a12aa] bg-[#fff8e6aa]" />
            </div>
          )}
          <div className={`pointer-events-none absolute bottom-8 right-10 flex h-28 w-28 items-center justify-center rounded-full border-[3px] ${hud.canGrab ? 'border-[#3b2a12] bg-[#fff8e6f2]' : 'border-[#3b2a1266] bg-[#fff8e688]'}`} data-testid="trip-grab">
            <img src="/ui/bluena/orb-open.webp" alt="しまう" className={`h-16 w-16 ${hud.canGrab ? '' : 'opacity-60'}`} />
          </div>
        </>
      ) : null}
      {phase === 'fly' ? (
        <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={toggleCalm} className="absolute right-3 top-14 rounded-full border border-[#3b2a1255] bg-[#fff8e6cc] px-3 py-1 text-xs text-[#3b2a12]" data-testid="trip-calm" aria-pressed={calm}>
          {calm ? 'ゆったり：入' : 'ゆったり'}
        </button>
      ) : null}

      {debug ? <div className="pointer-events-none absolute left-2 top-24 rounded bg-black/50 px-2 py-0.5 font-mono text-xs text-white" data-testid="trip-fps">{hud.fps} fps</div> : null}

      {phase === 'done' ? <Done count={tripSummary(st).count} works={tripSummary(st).works.map((w) => works[w])} onAgain={() => (setRun((r) => r + 1), setPhase('fly'), (lastCount.current = 0), setHint(true))} /> : null}
    </main>
  );
}

/** the end of the trip: a short "collected N things" summary, then home (the Moon sorts them later) */
function Done({ count, works, onAgain }: { count: number; works: string[]; onAgain: () => void }) {
  const shown = works.slice(0, 8);
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#2a1f10d9] px-6 text-[#fff6dd]" data-testid="trip-done">
      <div className="text-2xl" style={BF}>旅のおわり</div>
      <div className="flex items-center gap-2 text-lg" style={BF}>
        <img src="/ui/bluena/orb-closed.webp" alt="" className="h-9 w-9" />
        ブルーナに {count}こ しまったよ
      </div>
      {shown.length ? (
        <div className="flex max-w-xs flex-wrap justify-center gap-2">
          {shown.map((src, i) => <img key={i} src={src} alt="" className="h-14 w-14 rounded-lg border-2 border-[#fff6dd] object-cover" />)}
        </div>
      ) : null}
      <div className="mt-2 flex gap-3">
        <a href="/" className="rounded-full bg-[#fff6dd] px-6 py-3 font-bold text-[#3b2a12]" data-testid="trip-home">ホームへもどる</a>
        <button type="button" className="rounded-full border border-[#fff6dd88] px-5 py-3" onClick={onAgain} data-testid="trip-again">もう一度</button>
      </div>
    </div>
  );
}
