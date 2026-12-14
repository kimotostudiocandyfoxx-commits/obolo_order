'use client';

import type { HomeWork } from '@obolo/shared';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useWideStage } from './stage/wide';
import { createPortal } from 'react-dom';
import { planetRoomBox, personRoom } from '@/lib/player/planetRooms';
import { signalTheater } from '@/lib/player/theater';
import { STAGE, WARP_AGAIN_MS, WARP_FIRST_MS, WARP_LEAVE_MS } from '@/lib/player/stage';
import { onVoiceEnd, startVoice, stopVoice, voiceOf, warmVoice } from '@/lib/planetTemplate/kororinVoice';
import type { FloorState } from '@/lib/planetTemplate/motion';
import {
  beatHop,
  depthScale,
  floorStart,
  floorStep,
  nudge,
  POP,
  pushApart,
  RADIUS_BASE,
  roomFloorOf,
  shadowOf,
  springStep,
  throwOf,
  toGround,
  toScreen,
  wordsMs,
  zOf,
  type Floor,
} from '@/lib/planetTemplate/saturn';
import { holdMusic, soundScope } from '@/lib/planetTemplate/sfx';
import { buzz } from '@/lib/player/haptics';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import { SCREEN_KEYFRAMES, usePlaceAmbience, Warp, type WarpFrom } from './stage';
import { GestureHint, useGestures } from './useGestures';
import { CypherView } from './CypherView';
import { PillGlyph } from './controls/GlowPill';
import { InkLine } from '@/components/planetTemplate/InkGlyphs';
import { ShowBack } from './stage/ShowBack';
import { BrushUi, InkButton, panelMask } from '@/components/brushui';
import { BRUSH_FACE } from '@/lib/brushui/tokens';
import { spriteUrl } from '@/lib/brushui/sprites';

/**
 * Client 2026-12-06 (Saturn as good as Mars): a person's マイレコード. No screen, no frame (the client's rule) — their room
 * (one of Saturn's record-world types in their member colour, lib/player/planetRooms) with its record floor, and their
 * kororins hopping on it with depth (the home's floor physics: far small, near big, a shadow under each, pushing each
 * other apart). Tap one: it pops, their chibi comes out and says its words in their voice, and the others hop to the
 * beat while it talks. Drag one to throw it about. The newest wears NEW.
 */
export interface RecordPerson {
  id: string;
  name: string;
  /** their kororin's ball picture */
  figure: string | null;
  /** their chibi (what jumps out of a popped kororin) */
  chibi?: string | null;
}

/** at most this many kororins on the floor (the newest) */
export const RECORD_MAX = 12;
/** while a kororin talks, the others hop on this beat */
const TALK_BEAT_MS = 460;

/** the room shown while a person's own is not painted yet */
const FALLBACK_ROOM = '/planets/rooms/saturn/a-sky.webp';
const wordsOf = (w: HomeWork | undefined) => (w?.text || w?.title || '').trim();

interface Ball {
  j: number;
  w: HomeWork;
  st: FloorState;
  t: number;
  drag: boolean;
  x: number;
  y: number;
  s: number;
}

/** the element's size, kept up to date */
function useBox<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [box, setBox] = useState({ W: 390, H: 844 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => setBox({ W: el.clientWidth || 390, H: el.clientHeight || 844 });
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, ...box };
}

/** where a ball is drawn (its centre, its scale) from its floor state */
function placeBall(b: Ball, f: Floor) {
  const P = toScreen(f, b.st.gx, b.st.gz, b.st.h);
  const k = (b.st.R / RADIUS_BASE) * (f.k ?? 1);
  b.x = P.x;
  b.y = P.y - b.st.R * P.s * 0.7 * (f.k ?? 1);
  b.s = P.s * k;
}

/**
 * The record floor with the person's kororins (the profile's whole middle, and the place's room). `works` newest first;
 * `load` (optional) fetches their past kororins (Saturn's GET /planet-home/saturn/person/:id) and replaces them.
 */
export function RecordFloor({ person, works: given, load, glow, onBusy, paused = false }: { person: RecordPerson; works: readonly HomeWork[]; load?: () => Promise<HomeWork[]>; glow: string; onBusy?: (talking: boolean) => void; /** covered by the cypher / record race: the floor stops moving (client 2026-12-07: レースがカタカタ) */ paused?: boolean }) {
  const { ref, W, H } = useBox<HTMLDivElement>();
  const [works, setWorks] = useState<readonly HomeWork[]>(given);
  useEffect(() => {
    if (!load) return;
    let live = true;
    load()
      .then((w) => live && w.length && setWorks(w))
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // the person shown
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [person.id]);
  const shown = works.slice(0, RECORD_MAX);
  useEffect(() => shown.slice(0, 8).forEach(warmVoice), [shown]);
  const room = personRoom('saturn', person.id, shown[0] ?? null);
  const box = planetRoomBox('saturn', W, H, room.floor);
  const base = roomFloorOf(box, room.floor ?? 0.58, W, H);
  // many kororins: each a little smaller, so the floor never looks packed
  const floor = { ...base, k: (base.k ?? 1) * Math.min(1.05, Math.max(0.78, 1.12 - shown.length * 0.025)) };
  const fRef = useRef(floor);
  fRef.current = floor;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const balls = useRef<Ball[]>([]);
  const els = useRef(new Map<number, HTMLDivElement>());
  const shades = useRef(new Map<number, HTMLDivElement>());
  const [gen, setGen] = useState(0);
  const [popped, setPopped] = useState<{ j: number; n: number } | null>(null);
  const poppedRef = useRef<number | null>(null);
  poppedRef.current = popped?.j ?? null;
  const talkRef = useRef(false);
  const hoverAt = useRef(new Map<number, number>());

  useEffect(() => {
    if (H < 100) return;
    balls.current = shown.map((w, j) => {
      const st = floorStart(j, H);
      // the oldest fall in first, the newest last (a little bigger)
      st.h = H * 0.55 + (shown.length - j) * 38;
      if (j === 0) st.R += 4;
      return { j, w, st, t: 0, drag: false, x: 0, y: 0, s: 1 };
    });
    setGen((g) => g + 1);
    let last = performance.now();
    let raf = 0;
    let beatAt = 0;
    let beat = 0;
    const step = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      if (pausedRef.current) {
        raf = requestAnimationFrame(step);
        return;
      }
      const f = fRef.current;
      const live = balls.current;
      // while one talks, the others hop on the beat
      if (talkRef.current && now - beatAt > TALK_BEAT_MS) {
        beatAt = now;
        beat++;
        for (const b of live) if (!b.drag && b.j !== poppedRef.current) beatHop(b.st, b.j, b.t, beat);
      }
      for (const b of live) {
        if (b.drag) continue;
        b.t += dt;
        floorStep(b.st, b.j, b.t, dt, f);
      }
      for (let k = 0; k < 2; k++)
        for (let i = 0; i < live.length; i++)
          for (let q = i + 1; q < live.length; q++) pushApart(live[i].st, live[q].st, f, live[i].drag, live[q].drag);
      for (const b of live) {
        springStep(b.st, dt);
        if (!b.drag) placeBall(b, f);
        const el = els.current.get(b.j);
        if (el) {
          const sq = Math.max(-0.16, Math.min(0.16, b.st.ws));
          el.style.transform = `translate3d(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px,0) translate(-50%,-50%) scale(${(b.s * (1 + sq)).toFixed(3)},${(b.s * (1 - sq)).toFixed(3)})`;
          el.style.zIndex = String(b.drag ? 95 : zOf(b.st.gz));
        }
        const sh = shades.current.get(b.j);
        if (sh) {
          const o = shadowOf(f, b.st);
          sh.style.transform = `translate3d(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px,0)`;
          sh.style.width = `${o.w.toFixed(1)}px`;
          sh.style.height = `${(o.w * 0.24).toFixed(1)}px`;
          sh.style.opacity = String(b.j === poppedRef.current ? 0 : o.o);
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // a new set of kororins (or a new screen height) starts the floor again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown.length, shown[0]?.id, H > 100]);

  const busy = useRef(onBusy);
  busy.current = onBusy;
  useEffect(() => {
    if (!popped) return;
    const b = balls.current.find((x) => x.j === popped.j);
    const w = b?.w;
    const t0 = performance.now();
    const ts: ReturnType<typeof setTimeout>[] = [];
    talkRef.current = true;
    busy.current?.(true);
    const end = () =>
      ts.push(
        setTimeout(() => {
          talkRef.current = false;
          busy.current?.(false);
          // it falls back onto the record where it was
          if (b) {
            b.st.h = 160;
            b.st.vh = 0;
          }
          setPopped(null);
        }, Math.max(0, POP.minTalkMs - (performance.now() - t0)) + POP.awayAfterMs),
      );
    const voice = voiceOf(w) ?? startVoice(w);
    const off = voice ? onVoiceEnd(voice, end) : null;
    if (!voice) ts.push(setTimeout(end, wordsMs(wordsOf(w))));
    return () => {
      ts.forEach(clearTimeout);
      off?.();
      stopVoice(w);
      talkRef.current = false;
    };
  }, [popped]);

  // a tap: the pop's sound and the voice start inside the gesture (client 2026-12-01: no wait)
  const pop = (j: number) => {
    const b = balls.current.find((x) => x.j === j);
    if (!b) return;
    if (poppedRef.current != null) stopVoice(balls.current.find((x) => x.j === poppedRef.current)?.w);
    soundScope().cue('saturn', 'profileWork');
    buzz('tap');
    startVoice(b.w);
    setPopped((p) => ({ j, n: (p?.n ?? 0) + 1 }));
  };
  const down = useRef<{ j: number; id: number; x: number; y: number; lx: number; ly: number; lt: number; vx: number; vy: number; m: number } | null>(null);
  const handlers = (j: number) => ({
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.stopPropagation();
      const b = balls.current.find((x) => x.j === j);
      if (!b) return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // a synthetic event has no capture
      }
      down.current = { j, id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, lt: performance.now(), vx: 0, vy: 0, m: 0 };
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const d = down.current;
      const b = balls.current.find((x) => x.j === j);
      if (!d || d.j !== j || d.id !== e.pointerId || !b) return;
      d.m = Math.max(d.m, Math.hypot(e.clientX - d.x, e.clientY - d.y));
      if (d.m < 8) return;
      const r = ref.current?.getBoundingClientRect();
      const f = fRef.current;
      b.drag = true;
      const x = e.clientX - (r?.left ?? 0);
      const y = e.clientY - (r?.top ?? 0);
      const g = toGround(f, x, y + b.st.R * 0.3);
      b.st.gx = g.gx;
      b.st.gz = g.gz;
      b.st.h = 0;
      b.st.vh = 0;
      b.x = x;
      b.y = y;
      b.s = depthScale(g.gz) * (b.st.R / RADIUS_BASE) * (f.k ?? 1);
      const dt = Math.max(8, performance.now() - d.lt) / 1000;
      d.vx = (e.clientX - d.lx) / dt;
      d.vy = (e.clientY - d.ly) / dt;
      d.lx = e.clientX;
      d.ly = e.clientY;
      d.lt = performance.now();
    },
    onPointerUp: () => {
      const d = down.current;
      const b = balls.current.find((x) => x.j === j);
      down.current = null;
      if (!d || !b) return;
      if (b.drag) {
        b.drag = false;
        const t = throwOf(fRef.current, d.vx, d.vy);
        b.st.vgx = t.vgx;
        b.st.vgz = t.vgz;
        b.st.vh = t.vh;
        b.st.wv += 4.5;
      } else if (d.m < 8) pop(j);
    },
    onPointerCancel: () => {
      const b = balls.current.find((x) => x.j === j);
      down.current = null;
      if (b) b.drag = false;
    },
  });

  const pb = popped ? balls.current.find((x) => x.j === popped.j) : undefined;
  const pw = pb?.w;
  const chibi = person.chibi ?? person.figure ?? '';
  const ballPx = RADIUS_BASE * 2;
  // the chibi stands where the kororin was (kept on the screen), its words above it
  const at = pb ? { x: Math.min(Math.max(pb.x, 72), W - 72), y: pb.y } : null;
  const chibiH = Math.min(240, H * (W > H ? 0.42 : 0.27));
  return (
    <div
      ref={ref}
      className="absolute inset-0 overflow-hidden touch-none select-none"
      style={{ background: 'linear-gradient(180deg,#f6c9e8 0%,#c9b6ff 45%,#8f7ad8 100%)' }}
      data-testid="record-floor"
      data-room={`saturn-${room.room}`}
      // client 2026-12-07 (idea 2): the kororins notice you — a tap on the floor makes the ones near it hop away from the
      // finger (a light buzz on a phone); the mouse passing close makes them hop a little (once a moment each)
      onPointerDown={(e) => {
        const r = ref.current?.getBoundingClientRect();
        if (!r) return;
        let any = false;
        for (const b of balls.current) if (!b.drag && nudge(b.st, b.x - (e.clientX - r.left), b.y - (e.clientY - r.top), Math.max(90, W * 0.22))) any = true;
        if (any) buzz('bounce');
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' || down.current) return;
        const r = ref.current?.getBoundingClientRect();
        if (!r) return;
        const now = performance.now();
        for (const b of balls.current) {
          if (b.drag || now - (hoverAt.current.get(b.j) ?? 0) < 900) continue;
          if (nudge(b.st, b.x - (e.clientX - r.left), b.y - (e.clientY - r.top), Math.max(46, b.st.R * b.s * 1.6), true)) hoverAt.current.set(b.j, now);
        }
      }}
    >
      <style>{RECORD_CSS}</style>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={room.src}
        alt=""
        draggable={false}
        className="absolute max-w-none"
        style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
        // a room not painted yet (or not loaded): Saturn's first room, never a dark screen
        onError={(e) => {
          if (!e.currentTarget.src.endsWith(FALLBACK_ROOM)) e.currentTarget.src = FALLBACK_ROOM;
        }}
        data-testid="record-room"
      />
      {/* the floor's glow in their colour (never a screen or a frame: only light on the record) */}
      <i
        aria-hidden
        className="absolute block rounded-[50%]"
        // stage 2 (2026-12-14, no glow): a thin wash of their colour laid on the record like paint, no screen blend
        style={{ left: floor.cx - floor.rx, top: floor.cy - floor.ry, width: floor.rx * 2, height: floor.ry * 2, background: tint(glow, 0.16), WebkitMaskImage: `url(${spriteUrl('halo-1')})`, maskImage: `url(${spriteUrl('halo-1')})`, WebkitMaskSize: '100% 100%', maskSize: '100% 100%', animation: 'recordGlow 3.2s ease-in-out infinite' }}
      />
      {gen > 0 &&
        balls.current.map((b) => (
          <div
            key={`sh-${person.id}-${b.j}`}
            ref={(el) => {
              if (el) shades.current.set(b.j, el);
              else shades.current.delete(b.j);
            }}
            aria-hidden
            className="pointer-events-none absolute left-0 top-0 rounded-[50%]"
            style={{ background: 'radial-gradient(closest-side, rgba(20,8,40,.55), transparent)', zIndex: 4 }}
          />
        ))}
      {gen > 0 &&
        balls.current.map((b) => {
          const isNew = b.j === 0 && shown.length > 1;
          const hidden = popped?.j === b.j;
          const style: CSSProperties = { width: ballPx, height: ballPx, opacity: hidden ? 0 : 1, pointerEvents: hidden ? 'none' : 'auto' };
          return (
            <div
              key={`${person.id}-${b.j}`}
              ref={(el) => {
                if (el) els.current.set(b.j, el);
                else els.current.delete(b.j);
              }}
              className="absolute left-0 top-0 cursor-pointer"
              style={style}
              role="button"
              tabIndex={0}
              aria-label={wordsOf(b.w) || 'コロリン'}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && pop(b.j)}
              data-testid={isNew ? 'record-new' : 'record-ball'}
              {...handlers(b.j)}
            >
              {/* the reach of a tap is wider than the ball (44 px and up even far back) */}
              <i aria-hidden className="absolute -inset-3 block" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {person.figure && <img src={person.figure} alt="" draggable={false} className="pointer-events-none h-full w-full object-contain drop-shadow-[0_3px_4px_rgba(0,0,0,.35)]" />}
              {isNew && (
                <span className="pointer-events-none absolute left-1/2 -top-3 -translate-x-1/2 whitespace-nowrap px-2 text-[10px]" style={{ fontFamily: BRUSH_FACE, color: '#2a1430', background: glow, ...panelMask('new-kororin') }}>
                  あたらしい
                </span>
              )}
            </div>
          );
        })}
      {popped && at && (
        <div key={popped.n} className="pointer-events-none absolute inset-0 z-[120]" data-testid="record-pop">
          {Array.from({ length: 12 }, (_, k) => {
            const a = (k / 12) * Math.PI * 2;
            return <i key={k} aria-hidden className="absolute block h-3 w-3" style={{ left: at.x, top: at.y, background: tint(glow, 0.9), WebkitMaskImage: `url(${spriteUrl(`star-${k % 4}` as 'star-0')})`, maskImage: `url(${spriteUrl(`star-${k % 4}` as 'star-0')})`, WebkitMaskSize: '100% 100%', maskSize: '100% 100%', ['--dx' as string]: `${Math.cos(a) * 46}px`, ['--dy' as string]: `${Math.sin(a) * 46}px`, animation: 'recordDrop .55s ease-out both' }} />;
          })}
          {/* the chibi sings: it bobs on the beat while its words are said */}
          <div className="absolute" style={{ left: at.x, top: at.y, height: chibiH, transform: 'translate(-50%, -78%)', animation: `recordSing ${TALK_BEAT_MS}ms ease-in-out infinite alternate` }} data-testid="record-chibi">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {chibi && <img src={chibi} alt="" draggable={false} className="h-full w-auto drop-shadow-[0_6px_10px_rgba(0,0,0,.4)]" />}
          </div>
          <div
            className="absolute max-w-[72vw] px-4 py-2.5 text-center leading-snug"
            style={{ left: Math.min(Math.max(at.x, W * 0.36), W * 0.64), top: Math.max(84, at.y - chibiH * 0.78 - 12), transform: 'translate(-50%, -100%)', background: 'rgba(28,12,40,.9)', color: '#fff8ee', ...panelMask(`rec-${popped.n}`), fontFamily: BRUSH_FACE, fontSize: 'calc(15px * var(--bu, 1))', WebkitTextStroke: '0.025em #fff8ee', animation: 'recordBub .25s ease-out both' }}
            data-testid="record-words"
          >
            {wordsOf(pw) ? `「${wordsOf(pw)}」` : '♪'}
          </div>
        </div>
      )}
      {!shown.length && (
        <div className="absolute inset-x-0 text-center" style={{ top: '38%' }} data-testid="record-none">
          <InkLine>まだ、ここにはコロリンがないよ</InkLine>
        </div>
      )}
    </div>
  );
}

const RECORD_CSS = `
@keyframes recordGlow{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes recordDrop{from{transform:translate(-50%,-50%);opacity:1}to{transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy)));opacity:0}}
@keyframes recordSing{from{transform:translate(-50%,-78%) scale(1,1)}to{transform:translate(-50%,-84%) scale(1.03,.97)}}
@keyframes recordBub{from{opacity:0;transform:translate(-50%,-90%) scale(.9)}to{opacity:1;transform:translate(-50%,-100%) scale(1)}}
`;

/** 「〇〇のマイレコード」 / one's own 「マイレコード」 */
export const recordName = (name: string, mine: boolean) => (mine ? 'マイレコード' : `${name}のマイレコード`);

/**
 * The place: in through the shared warp (the record shape) from the kororin tapped, the person's マイレコード full screen,
 * ← (or a swipe down) back out of it. While it is open the story's home waits and the music steps aside; the record's
 * own air plays (it hushes while a kororin talks).
 */
export function SaturnRecordPlace({
  person,
  works,
  load,
  glow,
  mine = false,
  from = null,
  trip = true,
  onBack,
}: {
  person: RecordPerson;
  works: readonly HomeWork[];
  load?: () => Promise<HomeWork[]>;
  glow: string;
  mine?: boolean;
  from?: WarpFrom | null;
  trip?: boolean;
  onBack: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [ms] = useState(() => {
    try {
      return window.localStorage.getItem('obolo.placeTrip.saturn') ? WARP_AGAIN_MS : WARP_FIRST_MS;
    } catch {
      return WARP_FIRST_MS;
    }
  });
  const [phase, setPhase] = useState<'trip' | 'in' | 'leave'>(trip ? 'trip' : 'in');
  useEffect(() => {
    if (phase !== 'trip') return;
    const t = setTimeout(() => setPhase('in'), ms);
    return () => clearTimeout(t);
  }, [phase, ms]);
  useEffect(() => {
    if (phase !== 'in') return;
    try {
      window.localStorage.setItem('obolo.placeTrip.saturn', '1');
    } catch {
      // no storage: this visit only
    }
  }, [phase]);
  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => {
    if (phase !== 'leave') return;
    const t = setTimeout(() => back.current(), WARP_LEAVE_MS);
    return () => clearTimeout(t);
  }, [phase]);
  const leave = () => (trip ? setPhase('leave') : onBack());
  useEffect(() => {
    signalTheater(true);
    const release = holdMusic(0.35);
    return () => {
      release();
      signalTheater(false);
    };
  }, []);
  const [talking, setTalking] = useState(false);
  // client 2026-12-07 (サイファーモード): this person's kororins pass the mic round on a beat
  const [cypher, setCypher] = useState(false);
  usePlaceAmbience(STAGE.saturn.ambience, phase === 'in' && !talking && !cypher);
  const g = useGestures({ onClose: leave, onCheer: () => undefined }, { off: phase !== 'in' || cypher });
  const name = recordName(person.name, mine);
  // client 2026-12-06 (パソコンの横長も): an ultrawide screen keeps マイレコード a centred stage
  const wide = useWideStage(personRoom('saturn', person.id, works[0] ?? null).src);
  if (!mounted) return null;
  return createPortal(
    <>
    {wide.back}
    <div className="fixed inset-0 z-[1000] overflow-hidden bg-[#140a26] text-white touch-manipulation" style={wide.style} {...g.bind} onClick={(e) => e.stopPropagation()} data-testid="record-place" data-phase={phase}>
      <BrushUi planet="saturn" className="absolute inset-0">
      <style>{SCREEN_KEYFRAMES}</style>
      {phase === 'trip' ? (
        <Warp dir="in" ms={ms} from={from} picture={person.figure} glow={glow} shape="record" anchor={0.55} phase="trip" onSkip={() => setPhase('in')} testId="saturn" />
      ) : (
        <>
          <RecordFloor person={person} works={works} load={load} glow={glow} onBusy={setTalking} paused={cypher} />
          {phase === 'leave' && <Warp dir="out" ms={WARP_LEAVE_MS} from={from} picture={person.figure} glow={glow} shape="record" anchor={0.55} phase="leave" testId="saturn" />}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[130] flex items-center gap-3 px-3 pt-[max(12px,env(safe-area-inset-top))] pb-6" style={{ background: 'linear-gradient(rgba(20,6,40,.55), transparent)' }}>
            {/* stage 2 (2026-12-14, C1): the kit's ← and buttons, the name on a stroke of night ink (no glass, no glow) */}
            <span className="pointer-events-auto">
              <ShowBack onClick={leave} testId="record-back" />
            </span>
            <span className="min-w-0" data-testid="record-name">
              <InkLine style={{ whiteSpace: 'nowrap', maxWidth: '52vw', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                <img src="/planets/icon-saturn.webp" alt="" aria-hidden draggable={false} className="inline-block h-[1.1em] w-[1.1em] shrink-0 rounded-full align-[-0.15em]" data-testid="where-chip" data-planet="saturn" />{' '}
                {name}
              </InkLine>
            </span>
            <div className="flex-1" />
            {works.length > 0 && (
              <span className="pointer-events-auto">
                <InkButton variant="primary" size="sm" strokeKey="record-cypher" icon={<PillGlyph kind="record" size={18} />} onClick={() => setCypher(true)} aria-label="サイファー／レース" data-testid="record-cypher">
                  サイファー
                </InkButton>
              </span>
            )}
          </div>
          {cypher && (
            <CypherView
              picture={personRoom('saturn', person.id, works[0] ?? null).src}
              people={works.slice(0, 12).map((w) => ({ id: `${person.id}:${w.id}`, name: person.name, figure: person.figure, chibi: person.chibi ?? null, works: [w] }))}
              onClose={() => setCypher(false)}
            />
          )}
          {g.hearts}
          <GestureHint id="saturn-record" text="タップで声 ・ ドラッグで投げる" compact top="calc(env(safe-area-inset-top) + 66px)" />
        </>
      )}
      </BrushUi>
    </div>
    </>,
    document.body,
  );
}
