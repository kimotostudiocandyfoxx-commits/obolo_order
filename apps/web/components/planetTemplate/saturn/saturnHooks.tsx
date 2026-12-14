'use client';

import { OpenerKeep } from '../OpenerKeep';
import { panelMask } from '@/components/brushui';
import { marsColourHex, type HomeWork } from '@obolo/shared';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  bubbleX,
  GROOVE,
  GROOVE_SPEED,
  grooveAt,
  grooveOrder,
  grooveRide,
  leadRider,
  nextRider,
  POP,
  rideAngle,
  rideEndMs,
  ridePopMs,
  VOICE_AFTER_POP_MS,
  wordsMs,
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
import { memberColourOfWork } from '@/lib/player/marsRoom';
import { RecordFloor, SaturnRecordPlace } from '@/components/player/SaturnRecord';
import { CONTROL_KEYFRAMES, TransportButtons } from '@/components/player/controls';
import { GlowPill, PillGlyph } from '@/components/player/controls/GlowPill';
import type { WarpFrom } from '@/components/player/stage';
import { EndCard, FullscreenChrome, SCREEN_KEYFRAMES, useChrome } from '@/components/player/stage';
import { GestureHint, useGestures } from '@/components/player/useGestures';


/** client 2026-12-06: Saturn's glow when a person's member colour is not known */
const SATURN_GLOW = '#ff9ad5';
const glowOf = (w: HomeWork | null | undefined) => {
  const c = memberColourOfWork(w);
  return c ? marsColourHex(c) : SATURN_GLOW;
};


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
function KororinPop({ o, deps }: { o: OpenWork; deps?: SaturnDeps }) {
  const [phase, setPhase] = useState<'pop' | 'talk' | 'away'>('pop');
  // client 2026-12-06 (Saturn as good as Mars): under the words, 〔レコードへ行く〕 (your own: 〔マイレコードへ行く〕, as the other planets' 〔アトリエへ行く〕) — into that person's マイレコード
  // (the record warp from where the kororin popped). While it is open nothing here closes by itself.
  const [visit, setVisit] = useState<WarpFrom | null | false>(false);
  const visiting = useRef(false);
  const close = useRef(o.close);
  close.current = () => {
    if (!visiting.current) o.close();
  };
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
      if (performance.now() < armed || over || visiting.current) return;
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
        <div ref={bub} className={m.bub} style={{ ...panelMask(`pop-${o.work.id}`), left: bubX ?? `clamp(24%, ${at.x}px, 76%)`, top: at.y - 118 }} data-testid="pop-words">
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
      {phase !== 'away' && visit === false && (
        <div
          data-pop-by
          className="absolute z-[60] flex flex-col items-center gap-3"
          style={{ left: '50%', transform: 'translateX(-50%)', bottom: 'calc(max(18px, env(safe-area-inset-bottom)) + 56px)', pointerEvents: 'auto' }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          data-testid="theater-acts"
        >
          <style>{CONTROL_KEYFRAMES}</style>
          <GlowPill
            label={o.person.rel === 'own' ? 'マイレコードへ行く' : 'レコードへ行く'}
            color={glowOf(o.work)}
            icon={<PillGlyph kind="record" />}
            onPress={() => {
              visiting.current = true;
              stopVoice(o.work);
              const s = Math.max(60, 58 * at.size);
              setVisit({ x: at.x - s / 2, y: at.y - s / 2, w: s, h: s });
            }}
            testId="place-go"
          />
          <OpenerKeep />
        </div>
      )}
      {visit !== false && (
        <SaturnRecordPlace
          person={{ id: o.person.id, name: o.person.name, figure: o.figure ?? o.person.figure ?? null, chibi: chibiOf(o.person) || null }}
          works={o.person.works ?? [o.work]}
          load={deps ? () => deps.past(o.person) : undefined}
          glow={glowOf(o.work)}
          mine={o.person.rel === 'own'}
          from={visit}
          onBack={() => {
            visiting.current = false;
            o.close();
          }}
        />
      )}
    </div>
  );
}

/** Saturn's opener: on the home the kororin pops where it is; elsewhere (not used by Saturn's own stages) the default */
export const saturnOpener: WorkOpener = (o) => (o.where === 'home' || !o.where ? <KororinPop key={o.work.id} o={o} /> : defaultOpener(o));
/** the opener with the person's past kororins at hand (their マイレコード shows them all) */
const saturnOpenerWith =
  (deps: SaturnDeps): WorkOpener =>
  (o) =>
    o.where === 'home' || !o.where ? <KororinPop key={o.work.id} o={o} deps={deps} /> : defaultOpener(o);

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
  // client 2026-12-06 (Saturn as good as Mars): the groove is fullscreen — a tap shows thin controls (← ⏮ ⏯ ⏭), left /
  // right skips to the next voice / hears the last one again, a swipe down stops; after everyone's line has been heard
  // once the end card comes (〔次の曲〕: round again, by itself after 5 s)
  const ctl = useRef({ paused: false, pausedAt: 0, shift: 0, jump: 0, replay: null as HomeWork | null, last: null as HomeWork | null, stopAll: false });
  const [paused, setPaused] = useState(false);
  const [card, setCard] = useState<{ who: string; chibi: string } | null>(null);
  const round = useRef(new Set<string>());
  const chrome = useChrome();
  useEffect(() => {
    const order = grooveOrder(people);
    const lines = new Set(order.map((x) => x.w.id)).size;
    rides.current = [];
    if (!order.length) {
      const id = setTimeout(() => end.current(true), grooveRide(0).startMs);
      return () => clearTimeout(id);
    }
    const t0 = performance.now();
    let raf = 0;
    let k = 0;
    let seq = 0;
    let cardAt = 0;
    // each kororin pops with the soap-bubble sound (popOrb's popSound)
    const snd = soundScope();
    const popped = new Set<number>();
    const voiced = new Set<number>();
    const voices: HTMLAudioElement[] = [];
    const c = ctl.current;
    const tick = (now: number) => {
      if (c.paused) {
        if (!c.pausedAt) c.pausedAt = now;
        raf = requestAnimationFrame(tick);
        return;
      }
      if (c.pausedAt) {
        c.shift += now - c.pausedAt;
        c.pausedAt = 0;
      }
      if (c.stopAll) {
        c.stopAll = false;
        voices.forEach((a) => a.pause());
      }
      let t = now - t0 - c.shift;
      // ⏭: the time jumps on to the next kororin's pop
      if (c.jump) {
        c.jump = 0;
        const next = rides.current.map(ridePopMs).filter((x) => x > t + 80);
        const to = next.length ? Math.min(...next) : grooveRide(k).startMs + ((grooveRide(k).from - GROOVE.pop) / GROOVE_SPEED) * 1000;
        if (to > t) {
          c.shift -= to - t - 60;
          t = to - 60;
        }
      }
      // ⏮: the last line again, riding in just before the pop
      if (c.replay) {
        const w = c.replay;
        c.replay = null;
        const p = order.find((x) => x.w.id === w.id)?.p ?? 0;
        const from = GROOVE.pop + 9;
        rides.current.push({ k: 100000 + seq++, from, startMs: t, p, w });
      }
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
          round.current.add(r.w.id);
          c.last = r.w;
          // the cypher's voices overlap a little: none stops another
          const a = startVoice(r.w, { alone: false });
          if (a) voices.push(a);
          if (round.current.size >= lines && !cardAt) cardAt = now + 3200;
        }
      // everyone heard once: the end card, the groove waiting under it
      if (cardAt && now >= cardAt) {
        cardAt = 0;
        c.paused = true;
        setPaused(true);
        const lp = c.last ? order.find((x) => x.w.id === c.last!.id)?.p : undefined;
        const who = lp != null ? people[lp] : people[0];
        setCard({ who: who?.name ?? '', chibi: who ? chibiOf(who) : '' });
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
  const toggle = () => {
    const c = ctl.current;
    c.paused = !c.paused;
    setPaused(c.paused);
    if (c.paused) for (const r of rides.current) stopVoice(r.w);
    chrome.show();
  };
  const next = () => {
    const c = ctl.current;
    for (const r of rides.current) stopVoice(r.w);
    c.stopAll = true;
    c.jump = 1;
    if (c.paused && !card) {
      c.paused = false;
      setPaused(false);
    }
  };
  const prev = () => {
    const c = ctl.current;
    if (!c.last) return;
    for (const r of rides.current) stopVoice(r.w);
    c.stopAll = true;
    c.replay = c.last;
    if (c.paused && !card) {
      c.paused = false;
      setPaused(false);
    }
  };
  const again = () => {
    round.current.clear();
    setCard(null);
    ctl.current.paused = false;
    setPaused(false);
  };
  const g = useGestures({ onTap: chrome.show, onClose: () => end.current(false), onNext: next, onPrev: prev, onCheer: () => undefined }, { off: !!card });
  return (
    <div ref={ref} className={`${m.groove} touch-manipulation`} {...g.bind} data-testid="groove" data-paused={paused ? '1' : undefined}>
      <style>{SCREEN_KEYFRAMES + CONTROL_KEYFRAMES}</style>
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
                style={{ maxWidth: `${(62 / (at.s || 1)).toFixed(2)}cqw`, transform: `translate(calc(-50% + ${(Math.min(Math.max(at.x, W * 0.31 + 8), W - W * 0.31 - 8) - at.x) / (at.s || 1)}px), -6px)` }}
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
      {chrome.shown && !card && (
        <FullscreenChrome title="コロリン・サイファー" maker={`${people.length}人のコロリン`} glow={SATURN_GLOW} blocked={false} onBack={() => end.current(false)} onPlay={toggle} testId="groove">
          <TransportButtons playing={!paused} color={SATURN_GLOW} onPrev={prev} onToggle={toggle} onNext={next} testIds={{ prev: 'groove-prev', toggle: 'groove-toggle', next: 'groove-next' }} />
        </FullscreenChrome>
      )}
      {card && (
        <div className="absolute inset-0 z-[80]" data-gesture-skip>
          <EndCard
            planet="saturn"
            icon={card.chibi || null}
            maker={card.who}
            title="今日のコロリン、全部聞いたね"
            jacket={null}
            glow={SATURN_GLOW}
            kicker="ALL HEARD"
            onAgain={again}
            onNext={again}
            onVisit={null}
            onBack={() => end.current(true)}
            testId="groove-end"
          />
        </div>
      )}
      {g.hearts}
      <GestureHint id="saturn-groove" text="タップで操作・左右で次の声・下にスワイプでもどる" />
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
    opener: saturnOpenerWith(deps),
    // client 2026-12-01: the voice starts inside the tap (with the pop's sound), fetched ahead while the kororin waits
    tapStart: (w) => void startVoice(w),
    warm: warmVoice,
    playStage: (o) => <Groove {...o} />,
    playStageFullscreen: true,
    // client 2026-12-06 (Saturn as good as Mars): the profile is their マイレコード — their room's record floor with their
    // kororins hopping on it (no screen, no frame), the same as when someone visits it
    profileMiddle: ({ person }) => (
      <RecordFloor
        key={person.id}
        person={{ id: person.id, name: person.name, figure: person.figure ?? null, chibi: chibiOf(person) || null }}
        works={person.works}
        load={() => deps.past(person)}
        glow={glowOf(person.works[0])}
      />
    ),
    profileFull: true,
  };
}
