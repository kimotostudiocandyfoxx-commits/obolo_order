'use client';

import type { HomeWork } from '@obolo/shared';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import {
  bubbleX,
  grooveAt,
  grooveOrder,
  grooveRide,
  leadRider,
  nextRider,
  pileStart,
  pileStep,
  POP,
  rideAngle,
  rideEndMs,
  ridePopMs,
  VOICE_AFTER_POP_MS,
  wordsMs,
  type PileBall,
  type Ride,
} from '@/lib/planetTemplate/saturn';
import { onVoiceEnd, startVoice, stopVoice, voiceOf, warmVoice } from '@/lib/planetTemplate/kororinVoice';
import { soundScope } from '@/lib/planetTemplate/sfx';
import type { TemplateHooks } from '../PlanetTemplateHome';
import type { PlayStageProps } from '../PlayView';
import type { ProfilePerson } from '../Profile';
import { defaultOpener, type OpenWork, type WorkOpener } from '../WorkView';
import m from './Saturn.module.css';
import { Shades } from './Shades';

/** the pictures of the profile's 2D stage (the prototype's sat6-floor / sat6-spk) */
const STAGE_FLOOR = '/planets/saturn/floor.webp';
const STAGE_SPEAKER = '/planets/saturn/speaker.webp';

/** what Saturn's hooks need: a person's past kororins for their profile (GET /planet-home/saturn/person/:id, or the sample) */
export interface SaturnDeps {
  past: (p: ProfilePerson) => Promise<HomeWork[]>;
  /** the profile room's picture (the blurred club behind the stage) */
  room: string;
}

/** a voice plays once, now (a voice in the text-to-speech queue, "tts:", has no sound of its own): buffered ahead by warmVoice */
const playVoice = (w: HomeWork | undefined): HTMLAudioElement | null => startVoice(w);
const wordsOf = (w: HomeWork | undefined) => (w?.text || w?.title || '').trim();
const chibiOf = (p: { chibi?: string | null; figure: string | null }) => p.chibi ?? p.figure ?? '';

/** the splash of a pop: 14 drops flying out (the prototype's .drop) */
function Drops({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <>
      {Array.from({ length: 14 }, (_, k) => {
        const a = (k / 14) * Math.PI * 2;
        const d = r * (1.2 + ((k * 37) % 10) / 12.5);
        return <i key={k} className={m.drop} style={{ left: x, top: y, ['--dx' as string]: `${Math.cos(a) * d}px`, ['--dy' as string]: `${Math.sin(a) * d}px` }} />;
      })}
    </>
  );
}

/**
 * 04 §1 a kororin tapped on the home: it pops where it is (the pop's sound and the voice already started inside the tap,
 * client 2026-12-01), the chibi is out at once and stands still while it says its words in the maker's voice (the words
 * above, 「by 名前」 small below — that opens their profile). The words stay until the voice has ended; then the chibi
 * fades where it is and the next in the queue falls in. The home stays as it is (no zoom, no dim).
 */
function KororinPop({ o }: { o: OpenWork }) {
  const [phase, setPhase] = useState<'pop' | 'talk' | 'away'>('pop');
  const close = useRef(o.close);
  close.current = o.close;
  const words = wordsOf(o.work);
  useEffect(() => {
    const t0 = performance.now();
    const ts: ReturnType<typeof setTimeout>[] = [setTimeout(() => setPhase('talk'), POP.bubbleMs)];
    let over = false;
    // the voice is over (or there is none): the words stay at least minTalkMs from the tap, then the chibi fades
    const end = () => {
      if (over) return;
      over = true;
      const wait = Math.max(0, POP.minTalkMs - (performance.now() - t0), POP.bubbleMs - (performance.now() - t0));
      ts.push(setTimeout(() => setPhase('away'), wait + POP.awayAfterMs));
      ts.push(setTimeout(() => close.current(), wait + POP.doneAfterMs));
    };
    // the tap started it (kororinVoice.startVoice); opened some other way: started here
    const voice = voiceOf(o.work) ?? playVoice(o.work);
    const off = voice ? onVoiceEnd(voice, end) : null;
    if (!voice) ts.push(setTimeout(end, wordsMs(words) - POP.minTalkMs));
    // client 2026-12-02: one more tap (anywhere but 「by 名前」) ends it at once, even mid-words — the voice stops, the
    // chibi fades (the tap that opened it is let go first)
    const armed = performance.now() + 350;
    const cut = (e: PointerEvent) => {
      if (performance.now() < armed || over) return;
      if ((e.target as Element | null)?.closest?.('[data-pop-by]')) return;
      over = true;
      stopVoice(o.work);
      ts.forEach(clearTimeout);
      setPhase('away');
      ts.push(setTimeout(() => close.current(), POP.doneAfterMs - POP.awayAfterMs));
    };
    window.addEventListener('pointerdown', cut, true);
    return () => {
      window.removeEventListener('pointerdown', cut, true);
      ts.forEach(clearTimeout);
      off?.();
      stopVoice(o.work);
    };
    // the work popped (its words come with it)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o.work]);
  const at = o.from ?? { x: 195, y: 520, size: 1 };
  // the words above the one speaking (the prototype: its middle kept within 24%–76% of the screen); a wide bubble is
  // then pushed in just enough to stay whole on the screen
  const bub = useRef<HTMLDivElement>(null);
  const [bubX, setBubX] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = bub.current;
    const W = el?.parentElement?.clientWidth;
    if (!el || !W) return;
    setBubX(bubbleX(at.x, el.offsetWidth, W));
  }, [phase, at.x, words]);
  return (
    <div className={m.popLayer} data-testid="work-view" data-phase={phase}>
      {o.figure && (
        <div className={m.popBall} style={{ transform: `translate3d(${at.x}px,${at.y}px,0) scale(${at.size})` }}>
          <img src={o.figure} alt="" draggable={false} />
        </div>
      )}
      <Drops x={at.x} y={at.y} r={29 * at.size} />
      {/* client 2026-12-01: the chibi that jumps out stays still (no bounce, no wave, no flying off) */}
      <div className={`${m.chibi} ${phase === 'away' ? m.away : ''}`} style={{ left: `clamp(64px, ${at.x}px, calc(100% - 64px))`, top: at.y }} data-testid="pop-chibi">
        <img src={chibiOf(o.person)} alt="" draggable={false} />
      </div>
      {phase === 'talk' && (
        <div ref={bub} className={m.bub} style={{ left: bubX ?? `clamp(24%, ${at.x}px, 76%)`, top: at.y - 118 }} data-testid="pop-words">
          {words ? `「${words}」` : '♪'}
          <button
            type="button"
            data-pop-by
            className={m.by}
            onClick={(e) => {
              e.stopPropagation();
              o.openProfile(o.person.id);
            }}
          >
            by {o.person.name}
          </button>
        </div>
      )}
    </div>
  );
}

/** Saturn's opener: on the home the kororin pops where it is; elsewhere (not used by Saturn's own stages) the default */
export const saturnOpener: WorkOpener = (o) => (o.where === 'home' || !o.where ? <KororinPop key={o.work.id} o={o} /> : defaultOpener(o));

/** the size of an element (px), kept up to date */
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

/**
 * 04 §2 ▶ the groove: on the close-up of the record the kororins ride its groove from the back (top, small) round the
 * left arc to the front (bottom, big), three or four at once; each pops on the left arc, the chibi talks (the words over
 * it, its voice) and keeps riding off. The first three start partway along, so the first talks at about 2.3 s; then
 * one every 2.6 s.
 * Client 2026-12-01: the cypher keeps flowing — each new ride takes the next line not heard yet (on the floor or here;
 * everyone's first line, then everyone's second …), never one already heard while an unheard one is left; when all are
 * heard it goes round again. Nobody with a line at all → it ends.
 */
type GrooveRide = Ride & { p: number; w: HomeWork };
function Groove({ cfg, people, heard, lead, onEnd, openProfile }: PlayStageProps) {
  const { ref, W, H } = useBox<HTMLDivElement>();
  const [ms, setMs] = useState(0);
  const rides = useRef<GrooveRide[]>([]);
  const end = useRef(onEnd);
  end.current = onEnd;
  // what was heard: the home's own record (shared with the floor), else this groove's
  const own = useRef(new Map<string, number>());
  const heardRef = useRef(heard ?? own.current);
  heardRef.current = heard ?? own.current;
  useEffect(() => {
    const order = grooveOrder(people);
    rides.current = [];
    if (!order.length) {
      const id = setTimeout(() => end.current(true), grooveRide(0).startMs);
      return () => clearTimeout(id);
    }
    const t0 = performance.now();
    let raf = 0;
    let k = 0;
    // each kororin pops with the soap-bubble sound (popOrb's popSound)
    const snd = soundScope();
    const popped = new Set<number>();
    const voiced = new Set<number>();
    const voices: HTMLAudioElement[] = [];
    const tick = (now: number) => {
      const t = now - t0;
      // the rides that are due come in, each with the next line not heard yet (its voice fetched ahead)
      for (let r = grooveRide(k); t >= r.startMs; r = grooveRide(k)) {
        const riding = new Set(rides.current.filter((x) => !voiced.has(x.k)).map((x) => x.w.id));
        // M-R386: the inviter rides first (their next line), whatever was heard on the floor
        const li = k === 0 && lead ? leadRider(order, people, lead, heardRef.current) : -1;
        const i = li >= 0 ? li : nextRider(order, heardRef.current, riding);
        k++;
        if (i == null) continue;
        rides.current.push({ ...r, p: order[i].p, w: order[i].w });
        warmVoice(order[i].w);
      }
      // the ones ridden off leave the record
      rides.current = rides.current.filter((r) => t < rideEndMs(r));
      for (const r of rides.current)
        if (!popped.has(r.k) && t >= ridePopMs(r)) {
          popped.add(r.k);
          snd.cue('saturn', 'groovePop');
        }
      for (const r of rides.current)
        if (!voiced.has(r.k) && t >= ridePopMs(r) + VOICE_AFTER_POP_MS) {
          voiced.add(r.k);
          heardRef.current.set(r.w.id, Date.now());
          // the cypher's voices overlap a little: none stops another
          const a = startVoice(r.w, { alone: false });
          if (a) voices.push(a);
        }
      setMs(t);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      snd.stop();
      voices.forEach((a) => a.pause());
    };
    // the people of this play (the lead comes with them)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people]);
  return (
    <div ref={ref} className={m.groove} data-testid="groove">
      {rides.current.map((r) => {
        const a = rideAngle(r, ms);
        const p = people[r.p];
        if (a == null || !p) return null;
        const at = grooveAt(a, W, H);
        const popAt = ridePopMs(r);
        const popped = ms >= popAt;
        const fig = p.figure ?? cfg.standIn?.(p.id) ?? p.sprite;
        const words = wordsOf(r.w);
        return (
          <div key={r.k} className={`${m.orb} ${popped ? m.popped : ''}`} style={{ transform: `translate3d(${at.x}px,${at.y}px,0) translate(-50%,-50%) scale(${at.s})`, zIndex: popped ? 50 + (r.k % 40) : 2 }} data-testid="orb">
            {popped ? <img className={m.orbChibi} src={chibiOf(p)} alt="" draggable={false} /> : <img className={m.orbBall} src={fig} alt="" draggable={false} />} {/* client 2026-12-02: no spin in the cypher (the sunglasses stayed put while the ball turned under them) */}
            {/* M-R369 (client 2026-11-30): in the cypher every kororin wears round sunglasses — they drop on with a snap */}
            {!popped && <Shades kind="round" className={m.orbShades} />}
            {!popped && lead === p.id && <span className={m.orbLead}>{p.name}</span>}
            {popped && ms - popAt < 700 && <Drops x={60} y={60} r={50} />}
            {popped && ms >= popAt + VOICE_AFTER_POP_MS && (
              <div
                className={m.bubo}
                data-testid="orb-words"
                // client 2026-12-01: never off the screen's edge — the bubble slides in toward the middle (it is at most
                // 62% of the width; the orb's own scale is undone for the shift)
                style={{ transform: `translate(calc(-50% + ${(Math.min(Math.max(at.x, W * 0.31 + 8), W - W * 0.31 - 8) - at.x) / (at.s || 1)}px), -6px)` }}
              >
                {words ? `「${words}」` : '♪'}
                <button
                  type="button"
                  className={m.by}
                  onClick={(e) => {
                    e.stopPropagation();
                    openProfile(p.id);
                  }}
                >
                  by {p.name}
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * 04 §3 the profile: a 2D stage without depth — the stone ground seen from the side, a speaker at each side, the club
 * blurred behind. The person's past kororins fall from above and pile up (the newest is NEW). Tap one: it pops and
 * the chibi says its words in their voice. Drag one: throw it about.
 */
function Pile({ person, deps }: { person: ProfilePerson; deps: SaturnDeps }) {
  const { ref, W, H } = useBox<HTMLDivElement>();
  const [works, setWorks] = useState<HomeWork[]>(person.works);
  useEffect(() => {
    let live = true;
    deps
      .past(person)
      .then((w) => live && w.length && setWorks(w))
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // the person shown (not each new copy of them the home hands down)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [person.id, deps]);
  // their voices fetched ahead, so a tap sounds at once
  useEffect(() => works.slice(0, 12).forEach(warmVoice), [works]);
  // ball j (oldest first, falls first) ↔ works newest first
  const n = works.length;
  const workOf = (j: number) => works[n - 1 - j];
  const balls = useRef<PileBall[]>([]);
  const els = useRef(new Map<number, HTMLDivElement>());
  const [gen, setGen] = useState(0);
  useEffect(() => {
    if (H < 100) return;
    balls.current = pileStart(n, W, H);
    setGen((g) => g + 1);
    let last = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      pileStep(balls.current, dt, W, H);
      for (const b of balls.current) {
        const el = els.current.get(b.j);
        if (el) el.style.transform = `translate3d(${(b.x - b.r).toFixed(1)}px,${(b.y - b.r).toFixed(1)}px,0)`;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [n, W, H]);

  const [popped, setPopped] = useState<{ j: number; n: number } | null>(null);
  useEffect(() => {
    if (!popped) return;
    // pastPop: the pop's sound and the voice started with the tap (pop()); the words stay until the voice has ended
    const w = workOf(popped.j);
    const t0 = performance.now();
    const ts: ReturnType<typeof setTimeout>[] = [];
    const end = () => ts.push(setTimeout(() => setPopped(null), Math.max(0, POP.minTalkMs - (performance.now() - t0)) + POP.awayAfterMs));
    const voice = voiceOf(w) ?? playVoice(w);
    const off = voice ? onVoiceEnd(voice, end) : null;
    if (!voice) ts.push(setTimeout(end, wordsMs(wordsOf(w))));
    return () => {
      ts.forEach(clearTimeout);
      off?.();
      stopVoice(w);
    };
    // the popped one only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [popped]);

  // a tap: the pop's sound and the voice start here, inside the gesture (client 2026-12-01: no wait)
  const pop = (j: number) => {
    soundScope().cue('saturn', 'profileWork');
    startVoice(workOf(j));
    setPopped((p) => ({ j, n: (p?.n ?? 0) + 1 }));
  };
  const down = useRef<{ j: number; id: number; x: number; y: number; lx: number; ly: number; lt: number; m: number } | null>(null);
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
      down.current = { j, id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, lt: performance.now(), m: 0 };
      b.drag = true;
      b.vx = 0;
      b.vy = 0;
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const d = down.current;
      const b = balls.current.find((x) => x.j === j);
      if (!d || d.j !== j || d.id !== e.pointerId || !b) return;
      const dx = e.clientX - d.lx;
      const dy = e.clientY - d.ly;
      const dt = Math.max(8, performance.now() - d.lt) / 1000;
      b.x += dx;
      b.y += dy;
      b.vx = (dx / dt) * 0.6;
      b.vy = (dy / dt) * 0.6;
      d.lx = e.clientX;
      d.ly = e.clientY;
      d.lt = performance.now();
      d.m = Math.max(d.m, Math.hypot(e.clientX - d.x, e.clientY - d.y));
    },
    onPointerUp: () => {
      const d = down.current;
      const b = balls.current.find((x) => x.j === j);
      down.current = null;
      if (!d || !b) return;
      b.drag = false;
      if (d.m < 6 && !popped) pop(j);
    },
    onPointerCancel: () => {
      const b = balls.current.find((x) => x.j === j);
      down.current = null;
      if (b) b.drag = false;
    },
  });

  const ball = person.figure ?? '';
  const floorStyle: CSSProperties = { backgroundImage: `url(${STAGE_FLOOR})`, backgroundSize: `auto ${Math.round(H * 0.3 + 18)}px` };
  const pw = popped ? workOf(popped.j) : undefined;
  return (
    <div ref={ref} className={m.stage} data-testid="saturn-stage">
      <div className={m.club} style={{ backgroundImage: `url(${deps.room})` }} />
      <div className={m.ground} style={floorStyle} />
      <img className={`${m.speaker} ${m.left}`} src={STAGE_SPEAKER} alt="" draggable={false} />
      <img className={`${m.speaker} ${m.right}`} src={STAGE_SPEAKER} alt="" draggable={false} />
      {gen > 0 &&
        balls.current.map((b) => (
          <div
            key={`${person.id}-${b.j}`}
            ref={(el) => {
              if (el) els.current.set(b.j, el);
              else els.current.delete(b.j);
            }}
            className={`${m.pb} ${b.isNew ? m.isNew : ''}`}
            style={{ width: b.r * 2, height: b.r * 2, opacity: popped?.j === b.j ? 0 : 1, pointerEvents: popped?.j === b.j ? 'none' : undefined, transform: `translate3d(${b.x - b.r}px,${b.y - b.r}px,0)` }}
            role="button"
            tabIndex={0}
            aria-label={wordsOf(workOf(b.j)) || 'コロリン'}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && !popped && pop(b.j)}
            data-testid={b.isNew ? 'pile-new' : 'pile-ball'}
            {...handlers(b.j)}
          >
            <img src={ball} alt="" draggable={false} />
          </div>
        ))}
      {popped && (
        <div key={popped.n} className={m.pPop} data-testid="pile-pop">
          <div className={m.pChibi}>
            <img src={chibiOf(person)} alt="" draggable={false} />
          </div>
          <div className={m.pBub}>{wordsOf(pw) ? `「${wordsOf(pw)}」` : '♪'}</div>
        </div>
      )}
      {!n && <div className={m.none}>まだ、ここにはコロリンがないよ</div>}
    </div>
  );
}

/**
 * 土星's hooks for the common template (handoff 04): the pop (§1), the groove on ▶ (§2) and the 2D stage on the profile
 * (§3). The numbers (the floor motion, your own kororin with the others, the tonearm, the fall onto the record, the
 * first voice at ~2.3 s) are lib/planetTemplate/config.ts and saturn.ts.
 */
export function saturnHooks(deps: SaturnDeps): TemplateHooks {
  return {
    opener: saturnOpener,
    // client 2026-12-01: the voice starts inside the tap (with the pop's sound), fetched ahead while the kororin waits
    tapStart: (w) => void startVoice(w),
    warm: warmVoice,
    playStage: (o) => <Groove {...o} />,
    profileMiddle: ({ person }) => <Pile key={person.id} person={person} deps={deps} />,
    profileFull: true,
  };
}
