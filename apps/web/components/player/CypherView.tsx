'use client';

import { ShowBack, ShowTitle } from './stage/ShowBack';
import { ShowLoading } from './stage/ShowLoading';
import { adaptiveQuality } from '@/lib/player/adaptiveQuality';
import type { ShowAuto } from '@/lib/player/showStart';
import { gachaColour, type HomeWork } from '@obolo/shared';
import { SfxVolumeButton } from '@/components/player/controls/SfxVolumeButton';
import { crowdBob, flashAt, kicksOf, shotFor, type Shot } from '@/lib/player/cypher/stage';
import { marsColourOfWork } from '@/lib/player/marsRoom';
import { useEffect, useMemo, useRef, useState, type CSSProperties, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { useShowBati } from '@/lib/bati/showBati';
import { CypherEngine, type CypherState } from '@/lib/player/cypher/engine';
import { CYPHER_MODES, withBeat, type CypherMode } from '@/lib/player/cypher/modes';
import { PRESET_LABEL } from '@/lib/player/cypher/dsp';
import { canRecordClip, clipName, nextStreak, orderByCheers, recordClip, saveClip, shareClip, CLIP_SECONDS } from '@/lib/player/cypher/clip';
import { holdMusic } from '@/lib/planetTemplate/sfx';
import { buzz } from '@/lib/player/haptics';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import { GestureHint, useGestures } from './useGestures';
import { useWideStage } from './stage/wide';
import { useStageScale } from './stage';
import { RaceView } from './RaceView';
import { useSkyJump } from './stage/SkyJump';
import { captionFor, LyricBurst } from './LyricBurst';
import { BrushUi, InkButton, useUiTokens } from '@/components/brushui';
import { InkLine } from '@/components/planetTemplate/InkGlyphs';
import { BRUSH_FACE } from '@/lib/brushui/tokens';
import { spriteUrl, type SpriteName } from '@/lib/brushui/sprites';
export { captionOf } from './LyricBurst';

/**
 * Saturn サイファーモード (client 2026-12-07: 「もっとワクワクするエンタメ的な感じ」). Press サイファー → pick the
 * groove (アゲアゲ / ヒップホップ / エモ / チル) → the beat starts, the kororins gather in a ring on the record and take
 * turns at the mic in the middle: each one's voice on the beat, through the mode's voice (lower for rap, up and
 * auto-tuned for emo, doubled for アゲアゲ, soft lo-fi for チル). The others bob on the beat. Tap a kororin to hand it the
 * mic; ←/→ (swipe or keys) pass it on; ↓ / Esc leaves. After everyone: one more round, another groove, or back.
 * The audio is lib/player/cypher (engine / plan / dsp / beats); the beats are placeholders until the client's own.
 */
export interface CypherPerson {
  id: string;
  name: string;
  /** their kororin ball */
  figure: string | null;
  /** what pops out on the mic */
  chibi?: string | null;
  works: HomeWork[];
}

type Phase = 'pick' | 'load' | 'play' | 'end';
// client 2026-12-07: バトル removed (「2人で順番にやっても会話が通じない…なしで」) — サイファー or レース
type Kind = 'ring' | 'race';

interface Confetto {
  id: number;
  x: number;
  hue: number;
  delay: number;
  spin: number;
  size: number;
}

const voiceOfPerson = (p: CypherPerson) => p.works.find((w) => w.url && !w.url.startsWith('tts:')) ?? null;
const wordsOf = (w: HomeWork | null) => (w?.text || w?.title || '').trim();

export function CypherView({ people, onClose, picture, auto }: { people: CypherPerson[]; onClose: () => void; /** the room / record picture behind */ picture?: string | null; /** client 2026-12-08: from the DJ sofa (watch: the cypher) or the record kart (play: the race) — no picker; back is home */ auto?: ShowAuto }) {
  const singers = useMemo(() => people.filter((p) => voiceOfPerson(p)).slice(0, 12), [people]);
  const [phase, setPhase] = useState<Phase>('pick');
  const [mode, setMode] = useState<CypherMode>(CYPHER_MODES[0]);
  const [st, setSt] = useState<CypherState | null>(null);
  // client 2026-12-07: 「レース」 next to the ring — the record race (RaceView) with the same beats and voices
  const [kind, setKind] = useState<Kind>(auto === 'play' ? 'race' : 'ring');
  const [race, setRace] = useState<CypherMode | null>(null);
  // client 2026-12-08 (上空ジャンプ): a ramp rises from the track and the kart leaps into the sky; landed on a plaza, the
  // race starts again there with its people first
  const jump = useSkyJump({ planet: 'saturn', active: !!race, people, continues: true });
  const raceSingers = useMemo(() => jump.people.filter((p) => voiceOfPerson(p)).slice(0, 12), [jump.people]);
  const engine = useRef<CypherEngine | null>(null);
  // cheers this round, per singer (the next round goes most-cheered first)
  const cheers = useRef<Record<number, number>>({});
  const order = useRef<number[] | null>(null);
  const streak = useRef<{ at: number; n: number } | null>(null);
  const [streakN, setStreakN] = useState(0);
  const [confetti, setConfetti] = useState<Confetto[]>([]);
  const confettiId = useRef(0);
  // the ring turns, faster as the round goes on (degrees, kept across frames; written to the screen as a CSS variable
  // each frame — client 2026-12-07: smooth, no React update per frame)
  const spinRef = useRef(0);
  // the stage direction (client 2026-12-07 picks 1 & 2): the camera's shot (changes on bar lines only), and the
  // elements whose CSS variables the frame loop writes (beat pulse, hops, the kick's flash, the crowd, words heard)
  const [shot, setShot] = useState<Shot>(() => shotFor({ bar: 0, active: -1, turnBar: 0, count: 0, cut: false, reduced: true }));
  const stageRef = useRef<HTMLDivElement | null>(null);
  const lightsRef = useRef<HTMLDivElement | null>(null);
  const crowdRef = useRef<HTMLDivElement | null>(null);
  const lyricRef = useRef<HTMLDivElement | null>(null);
  const reduced = useMemo(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  // each singer's own colour (their member colour) — the big words light up in it
  const accents = useMemo(() => singers.map((p) => gachaColour(marsColourOfWork(p.id, voiceOfPerson(p)))?.hex ?? null), [singers]);
  // the 15-second clip: recording (seconds left) / done (the file) / off
  const [rec, setRec] = useState<{ left: number } | null>(null);
  const [clip, setClip] = useState<{ blob: Blob; url: string } | null>(null);
  const recRun = useRef<{ stop: () => void } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgs = useRef(new Map<string, HTMLImageElement>());
  const recordable = useMemo(() => (typeof window !== 'undefined' ? canRecordClip() : false), []);
  // the mode's own background once a groove is picked (ラッパー: the hip-hop night on Saturn), else the room
  const back = phase !== 'pick' && mode.background ? mode.background : picture ?? null;
  const wide = useWideStage(back, 1001);
  // the ring sits on the painted record (object-cover maps the picture's height share to the screen)
  const painted = !!mode.background && back === mode.background;
  const [vp, setVp] = useState({ W: 390, H: 844 });
  useEffect(() => {
    const fit = () => setVp({ W: window.innerWidth, H: window.innerHeight });
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  // a wide screen (a phone on its side, a computer): the ring on the left, who is on the mic on the right
  const side = vp.W > vp.H * 1.25;
  // audit (R54, desktop): the overlays (who is on the mic, the call-out, the next card) grow with a big screen
  const ov = Math.min(1.6, useStageScale());
  // client 2026-12-07 (cypher 4): upright, the bottom is kept for the crowd and the big words, so the ring never sits
  // under them — on a short phone the ring gets a little smaller instead
  const crowdH = Math.max(56, Math.min(124, vp.H * 0.11));
  const wordsH = side ? 0 : crowdH + Math.min(150, vp.H * 0.17);
  const TOP = 74;
  const ringPx = side ? Math.max(200, Math.min(0.86 * Math.min(vp.W, vp.H), 640, (vp.H - TOP - crowdH * 0.85) / 1.04)) : Math.max(220, Math.min(0.86 * Math.min(vp.W, vp.H), 640, (vp.H - TOP - wordsH) / 1.06));
  const ringTop = (() => {
    const half = ringPx / 2;
    const lo = TOP + half * 1.03;
    const hi = side ? vp.H - crowdH * 0.85 - half * 1.02 : vp.H - wordsH - half * 1.03;
    if (!painted || mode.stageY == null) return `${Math.max(lo, Math.min(hi, side ? vp.H / 2 : (lo + hi) / 2))}px`;
    const ar = 864 / 1536;
    const W = Math.min(vp.W, vp.H * (16 / 9));
    // the picture's box is 116% × 112% of the stage, from −6% at the top (so a camera tilt never shows its edge)
    const boxW = W * 1.16;
    const boxH = vp.H * 1.12;
    const s = Math.max(boxW / ar, boxH); // the picture's drawn height
    const y = -vp.H * 0.06 + (boxH - s) / 2 + mode.stageY * s;
    return `${Math.max(lo, Math.min(hi, y))}px`;
  })();
  // how far the camera may zoom: on a wide or short screen a close-up would push the ring off the top, so less
  const zoomRoom = side ? 0.4 : Math.max(0.35, Math.min(1, (vp.H - TOP - wordsH - ringPx) / (ringPx * 0.25)));
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // the home's music steps aside while the cypher plays
  useEffect(() => (phase === 'play' || phase === 'load' ? holdMusic(0) : undefined), [phase]);
  useEffect(() => () => engine.current?.stop(), []);

  // follow the beat on the screen; the ring turns a little faster with every turn of the round.
  // client 2026-12-07 (smooth): everything that moves every frame is a CSS variable written straight to its element;
  // React only re-renders when something discrete changes (the beat number, who is on the mic, the phrase, the shot).
  useEffect(() => {
    if (phase !== 'play') return;
    const pattern = kicksOf(mode);
    const beatSec = 60 / mode.beat.bpm;
    const bpb = mode.beat.beatsPerBar;
    let raf = 0;
    let last = performance.now();
    let prev: CypherState | null = null;
    const turn = { active: -2, bar: 0 };
    const seed = Math.floor(Math.random() * 4);
    // client 2026-12-08 (「カタカタ」): this show is drawn by the page, not a canvas — the shared adaptive quality takes
    // the sweeping beams out first (tier 2), then the kick's big flash (tier 4), while frames run slow
    const q = adaptiveQuality('saturn-cypher', { startTier: 0 });
    const lite = () => {
      const el = lightsRef.current;
      if (!el) return;
      el.dataset.lite = q.tier >= 4 ? '2' : q.tier >= 2 ? '1' : '';
    };
    const loop = () => {
      const e = engine.current;
      const now = performance.now();
      if (!document.hidden && q.tick(now)) lite();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (e) {
        const s = e.state();
        const progress = s.turnsTotal ? s.turnsDone / s.turnsTotal : 0;
        spinRef.current = (spinRef.current + dt * (5 + 40 * progress)) % 360;
        const ph = Math.max(0, s.beatPhase);
        const pulse = Math.pow(1 - ph, 3);
        const hop = Math.sin(Math.PI * Math.min(1, ph * 1.6));
        const even = ((s.beat % 2) + 2) % 2 === 0;
        // client 2026-12-08 (「カタカタ」): the ring's motion written straight onto the few elements that move — CSS custom
        // properties on the stage made every element under it restyle each frame
        const stg = stageRef.current;
        if (stg) {
          const spin = spinRef.current;
          const hopE = even ? hop : 0;
          const hopO = even ? 0 : hop;
          for (const el of stg.querySelectorAll<HTMLElement>('[data-cy]')) {
            const k = el.dataset.cy;
            if (k === 'ring') el.style.transform = `rotate(${spin.toFixed(2)}deg)`;
            else if (k === 'k') el.style.transform = `translate(-50%, -50%) rotate(${(-spin).toFixed(2)}deg)`;
            else if (k === 'hop') {
              const h = el.dataset.hop;
              el.style.transform = h === 'on' ? `scale(${(1 + pulse * 0.06).toFixed(4)})` : `translateY(${(-(h === 'E' ? hopE : hopO) * 18).toFixed(2)}%)`;
            } else if (k === 'glow') el.style.opacity = (0.45 + pulse * 0.55).toFixed(3);
            else if (k === 'core') el.style.transform = `scale(${(1 + pulse * 0.08).toFixed(4)})`;
          }
        }
        const fl = flashAt({ beatInBar: ((s.beat % bpb) + bpb) % bpb, phase: ph, beatSec, pattern, reduced, cut: s.cut, count: s.count });
        const ls = lightsRef.current?.style;
        if (ls) {
          ls.setProperty('--flash', fl.toFixed(3));
          ls.setProperty('--flashOn', fl > 0.004 ? 'visible' : 'hidden');
        }
        const [ba, bb] = crowdBob(ph, reduced);
        const cs = crowdRef.current?.style;
        if (cs) {
          cs.setProperty('--bobA', ba.toFixed(3));
          cs.setProperty('--bobB', bb.toFixed(3));
        }
        lyricRef.current?.style.setProperty('--said', Math.max(0, Math.min(1, s.said)).toFixed(3));
        if (!prev || prev.beat !== s.beat || prev.active !== s.active || prev.next !== s.next || prev.count !== s.count || prev.cut !== s.cut || prev.phraseIdx !== s.phraseIdx || prev.done !== s.done || prev.turnsDone !== s.turnsDone) {
          prev = s;
          setSt(s);
        }
        // the camera: a hard cut to whoever takes the mic, then a new angle on each bar line
        if (s.active !== turn.active) {
          turn.active = s.active;
          turn.bar = s.bar;
        }
        const next = shotFor({ bar: s.bar, active: s.active, turnBar: turn.bar, count: s.count, cut: s.cut, reduced, seed });
        setShot((p) => (p.kind === next.kind && p.scale === next.scale && p.x === next.x && p.rot === next.rot ? p : next));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      q.dispose();
    };
  }, [phase, mode, reduced]);

  // the pictures the clip draws (same-origin cast art; a member's picture that refuses CORS is simply left out)
  useEffect(() => {
    if (!recordable) return;
    const want = [mode.background, picture, ...singers.flatMap((p) => [p.figure, p.chibi])].filter((x): x is string => !!x);
    for (const src of want) {
      if (imgs.current.has(src)) continue;
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.decoding = 'async';
      im.src = src;
      imgs.current.set(src, im);
    }
  }, [recordable, mode.background, picture, singers]);
  useEffect(() => () => {
    recRun.current?.stop();
    if (clip) URL.revokeObjectURL(clip.url);
  }, [clip]);

  const begin = (picked: CypherMode, o: { again?: boolean } = {}) => {
    // inside the tap: open the sound (iPhone)
    CypherEngine.unlock();
    // client 2026-12-07: a different beat of the mode's pool each run (the race picks its own from the race pool)
    const m = kind === 'race' && !o.again ? picked : withBeat(picked, `cypher-${picked.id}`);
    if (kind === 'race' && !o.again) {
      setMode(m);
      setRace(m);
      return;
    }
    engine.current?.stop();
    setMode(m);
    setPhase('load');
    setSt(null);
    setStreakN(0);
    streak.current = null;
    // the next round: the most cheered go first (client: 応援が多い人から順番に)
    const prev = order.current ?? singers.map((_, i) => i);
    const nextOrder = o.again ? orderByCheers(singers.length, cheers.current, prev) : singers.map((_, i) => i);
    order.current = nextOrder;
    cheers.current = {};
    const e = new CypherEngine(
      m,
      singers.map((p) => ({ id: p.id, name: p.name, url: voiceOfPerson(p)?.url ?? null })),
      {
        // the crowd cheers and claps when the round is over
        roundEnd: () => {
          engine.current?.applause();
          setPhase((p) => (p === 'play' ? 'end' : p));
        },
      },
    );
    engine.current = e;
    void e.prepare().then((ok) => {
      if (engine.current !== e) return;
      if (!ok) {
        setPhase('pick');
        return;
      }
      e.start(nextOrder);
      setPhase('play');
    });
  };

  // a cheer: the air horn and the crowd; a streak piles them up and throws confetti (client: もっとエンタメ)
  const cheer = () => {
    const e = engine.current;
    if (!e || phase !== 'play') return;
    const s = nextStreak(streak.current, performance.now());
    streak.current = s;
    setStreakN(s.n);
    e.cheer(s.n);
    const on = e.state().active;
    if (on >= 0) cheers.current[on] = (cheers.current[on] ?? 0) + 1;
    const n = Math.min(30, 6 + s.n * 4);
    const add: Confetto[] = Array.from({ length: n }, () => ({
      id: ++confettiId.current,
      x: Math.random() * 100,
      hue: Math.floor(Math.random() * 360),
      delay: Math.random() * 0.25,
      spin: (Math.random() * 2 - 1) * 720,
      size: 6 + Math.random() * 8,
    }));
    setConfetti((c) => [...c, ...add].slice(-140));
    const ids = new Set(add.map((x) => x.id));
    setTimeout(() => setConfetti((c) => c.filter((x) => !ids.has(x.id))), 2200);
    buzz('tap');
  };

  // the 15-second clip (drawn again on a canvas + the cypher's own mix; saved / shared on the phone, never uploaded)
  const startClip = () => {
    const e = engine.current;
    const cv = canvasRef.current;
    if (!e || !cv || rec) return;
    const run = recordClip({
      canvas: cv,
      audio: e.captureStream(),
      seconds: CLIP_SECONDS,
      onTick: (left) => setRec((r) => (r && Math.ceil(r.left) === Math.ceil(left) ? r : { left })),
      draw: (g2, w, h) => drawClip(g2, w, h, {
        mode,
        st: e.state(),
        singers,
        spin: spinRef.current,
        img: (src) => {
          const im = src ? imgs.current.get(src) : undefined;
          return im && im.complete && im.naturalWidth ? im : null;
        },
        caption: captionNow(e, e.state()),
        back: mode.background ?? picture ?? null,
      }),
    });
    recRun.current = run;
    setRec({ left: CLIP_SECONDS });
    void run.done.then((blob) => {
      recRun.current = null;
      setRec(null);
      if (blob) setClip({ blob, url: URL.createObjectURL(blob) });
    });
  };
  /** the caption now: the post's words shared out over the take's phrases by how long each sounds */
  const captionNow = (e: CypherEngine, s: CypherState) => captionFor(e, s, wordsOf(s.active >= 0 ? voiceOfPerson(singers[s.active]) : null));

  const leave = () => {
    engine.current?.stop();
    engine.current = null;
    onClose();
  };
  const pass = (d: 1 | -1) => {
    const e = engine.current;
    if (!e || phase !== 'play') return;
    const s = e.state();
    const cur = s.active >= 0 ? s.active : s.next >= 0 ? s.next : 0;
    e.jumpTo((cur + d + singers.length) % singers.length);
    buzz('tap');
  };
  const autoRan = useRef(false);
  useLayoutEffect(() => {
    if (!auto || !mounted || autoRan.current) return;
    autoRan.current = true;
    begin(mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, mounted]);
  const g = useGestures(
    {
      onClose: () => (phase === 'pick' || auto ? (recRun.current?.stop(), engine.current?.stop(), leave()) : phase === 'play' || phase === 'end' ? (recRun.current?.stop(), engine.current?.stop(), setPhase('pick')) : undefined),
      onNext: () => pass(1),
      onPrev: () => pass(-1),
      // a cheer: the air horn and the crowd, piling up on a streak (client: もっとエンタメ)
      onCheer: cheer,
    },
    {},
  );

  // client 2026-12-08: Bati over the cypher — the look, the sound, the mic passed on (← →)
  useShowBati(
    mounted && !race
      ? {
          group: 'saturn-show',
          planet: 'saturn',
          mode: phase === 'pick' ? 'pick' : 'cypher',
          label: phase === 'pick' ? 'ショー' : 'サイファー',
          kind: 'watch',
          get now() {
            const s = engine.current?.state();
            const p = s && s.active >= 0 ? singers[s.active] : null;
            return p ? { title: 'コロリン', maker: p.name, makerId: p.id } : null;
          },
          next: phase === 'play' ? () => pass(1) : undefined,
          prev: phase === 'play' ? () => pass(-1) : undefined,
          close: leave,
          batiLift: 120,
        }
      : null,
  );

  if (!mounted) return null;
  if (race)
    return (
      <>
        {!jump.away && <RaceView key={jump.rideKey} carry={jump.carry} people={raceSingers} mode={race} autoGo={auto === 'play' || jump.rideKey > 0} frozen={jump.busy} onClose={() => (auto ? leave() : setRace(null))} />}
        {jump.node}
      </>
    );
  const ring = singers.length;
  const active = st?.active ?? -1;
  const next = st?.next ?? -1;
  const onMic = active >= 0 ? singers[active] : null;
  const cap = engine.current && st ? captionNow(engine.current, st) : { text: '', said: 0 };
  // the camera turns about the ring's centre
  const ringX = side ? '31%' : '50%';
  const ringY = side ? '54%' : ringTop;
  const camera = phase === 'play' ? shot : shotFor({ bar: 0, active: -1, turnBar: 0, count: 0, cut: false, reduced: true });
  const barSec = (60 / mode.beat.bpm) * mode.beat.beatsPerBar;
  const cameraStyle: CSSProperties = {
    transformOrigin: `${ringX} ${ringY}`,
    transform: `translate(${camera.x * 100 * zoomRoom}%, ${camera.y * 100 * zoomRoom}%) rotate(${camera.rot * zoomRoom}deg) scale(${1 + (camera.scale - 1) * zoomRoom})`,
    transition: camera.cut ? 'none' : `transform ${Math.min(1.4, barSec * 0.45).toFixed(2)}s cubic-bezier(.22,.8,.2,1)`,
    willChange: 'transform',
  };

  return createPortal(
    <>
    {/* an ultrawide screen: the blurred sides UNDER the stage (it sat inside the stage, over the picker, and took its taps) */}
    {wide.back}
    <div
      className="fixed inset-0 z-[1001] overflow-hidden text-white touch-manipulation select-none"
      style={{ ...wide.style, background: `radial-gradient(120% 90% at 50% 40%, ${tint(mode.colour, 0.28)} 0%, #12081f 55%, #07030d 100%), #0b0612`, fontFamily: MAGIC_ROUND }}
      {...g.bind}
      onClick={(e) => e.stopPropagation()}
      data-testid="cypher"
      data-phase={phase}
      data-mode={mode.id}
    >
      <style>{CYPHER_CSS}</style>
      <BrushUi planet="saturn" className="absolute inset-0">
      {/* the camera (client 2026-12-07 pick 1: like a music video): the stage and the ring move together — a hard cut
          to whoever takes the mic, then a slow push / tilt / low angle on each bar line, now and then wide again */}
      <div
        className="pointer-events-none absolute inset-0"
        style={cameraStyle}
        data-testid="cypher-camera"
        data-shot={camera.kind}
      >
        {/* the picture is a little bigger than the screen so a tilt never shows its edge */}
        {back &&
          (back === mode.background ? (
            <img src={back} alt="" className="pointer-events-none absolute left-[-8%] top-[-6%] h-[112%] w-[116%] max-w-none object-cover opacity-90" draggable={false} data-testid="cypher-bg" />
          ) : (
            <img src={back} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 blur-[6px]" draggable={false} />
          ))}
        {back === mode.background && <div className="pointer-events-none absolute inset-[-8%]" style={{ background: 'radial-gradient(70% 55% at 50% 50%, rgba(8,4,16,.15), rgba(8,4,16,.6))' }} />}
        {/* the lights: two beams sweeping on the bar, and a soft flash on the kick (never a strobe) */}
        {(phase === 'play' || phase === 'end') && (
          <div ref={lightsRef} className="pointer-events-none absolute inset-[-8%]" aria-hidden data-testid="cypher-lights">
            <Beam side="L" colour={tint(mode.colour, 0.5)} dur={barSec * 2} />
            <Beam side="R" colour={tint('#ffffff', 0.34)} dur={barSec * 2} />
            {/* the kick's flash round the ring: only its opacity changes each frame (compositor-only, no blend mode);
                hidden between kicks so it costs nothing then */}
            <div className="cyFlash absolute -translate-x-1/2 -translate-y-1/2" style={{ left: ringX, top: ringY, width: 'min(118vmin, 900px)', height: 'min(118vmin, 900px)', background: tint(mode.colour, 0.5), ...blot('halo-1'), opacity: 'calc(var(--flash, 0) * .8)', visibility: 'var(--flashOn, hidden)' as CSSProperties['visibility'], willChange: 'opacity' }} />
          </div>
        )}
      </div>

      {/* top bar */}
      <div className="absolute left-0 right-0 flex items-center justify-between px-3" style={{ top: 'calc(env(safe-area-inset-top) + 10px)', zIndex: 5 }}>
        <ShowBack onClick={phase === 'pick' || auto ? () => (engine.current?.stop(), leave()) : () => (engine.current?.stop(), setPhase('pick'))} testId="cypher-back" />
        <ShowTitle>
          {phase !== 'pick' ? `サイファー ・ ${mode.label}` : '土星のサイファー'}
        </ShowTitle>
        <SfxVolumeButton />
      </div>

      {phase === 'pick' && (
        <div className={`absolute inset-0 flex flex-col items-center overflow-y-auto px-4 ${side ? 'justify-start gap-2 pb-3' : 'justify-center gap-4'}`} style={side ? { paddingTop: 'calc(env(safe-area-inset-top) + 64px)', zoom: ov } : { zoom: ov }} data-testid="cypher-pick">
          <div className="text-center">
            <InkLine big>どのビートで回す？</InkLine>
          </div>
          <div className="flex gap-1" role="tablist" data-testid="cypher-kind">
            {([['ring', 'サイファー', '見て楽しむ'], ['race', 'レース', '動かして遊ぶ']] as const).map(([k, label, sub]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={kind === k}
                onClick={() => setKind(k)}
                className="bu-press relative flex min-h-[52px] min-w-[112px] flex-col items-center justify-center px-5 leading-tight"
                style={{ fontFamily: BRUSH_FACE, fontSize: 'calc(16px * var(--bu, 1))', color: kind === k ? '#2a1430' : '#fff8ee' }}
                data-testid={`cypher-kind-${k}`}
              >
                <i aria-hidden className="pointer-events-none absolute inset-0" style={{ background: kind === k ? mode.colour : 'rgba(30,14,44,.82)', ...blot(kind === k ? 'slab-1' : 'dry-1') }} />
                <span className="relative">{label}</span>
                {/* audit 2: the same words as every other planet's picker */}
                <span className="relative opacity-80" style={{ fontSize: 'calc(11px * var(--bu, 1))' }}>{sub}</span>
              </button>
            ))}
          </div>
          <div className={`grid w-full gap-3 ${side ? 'max-w-[900px] grid-cols-4' : 'max-w-[560px] grid-cols-2'}`}>
            {CYPHER_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => begin(m)}
                className={`cyCard bu-press relative p-4 text-left ${side ? 'min-h-[96px]' : 'min-h-[112px]'}`}
                style={{ color: '#fff8ee' } as CSSProperties}
                data-testid={`cypher-mode-${m.id}`}
              >
                <i aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'rgba(28,12,40,.86)', ...blot('slab-3') }} />
                <i aria-hidden className="pointer-events-none absolute left-[8%] right-[30%] top-[10%] h-[34%]" style={{ background: m.colour, opacity: 0.85, ...blot('band-2') }} />
                <Eq colour={m.colour} />
                <div className="relative" style={{ fontFamily: BRUSH_FACE, fontSize: 'calc(clamp(17px,4.6vw,22px) * var(--bu, 1))', color: '#2a1430' }}>{m.label}</div>
                <div className="relative mt-2 leading-snug" style={{ fontSize: 'calc(clamp(11px,3vw,13px) * var(--bu, 1))', opacity: 0.88 }}>{m.blurb}</div>
                <div className="relative mt-1 opacity-60" style={{ fontSize: 'calc(11px * var(--bu, 1))' }}>テンポ {m.beat.bpm}</div>
              </button>
            ))}
          </div>
          <div className="text-center" style={{ fontSize: 'calc(12px * var(--bu, 1))', textShadow: '0 1px 3px rgba(10,4,20,.9)' }}>
            {kind === 'race' ? 'レコードのコースを走って、聴きたいコロリンを選ぶとマイクが回るよ' : `${ring}人のコロリンが順番にマイクを回すよ`}
          </div>
        </div>
      )}

      {phase === 'load' && (
        <ShowLoading text={`${mode.label}のビートを準備中…`} testId="cypher-load" z={1} />
      )}

      {(phase === 'play' || phase === 'end') && (
        <>
          {/* the record under the ring, turning on the beat — inside the same camera as the stage picture */}
          <div className="pointer-events-none absolute inset-0" style={cameraStyle}>
          <div ref={stageRef} className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2" style={{ left: ringX, top: ringY, width: `${ringPx}px`, height: `${ringPx}px` }}>
            {painted ? (
              // the painted record is the stage: only a beat glow over it
              // client 2026-12-14 (no glow): a painted ring of ink round the record, darker on the beat
              <div className="absolute inset-[2%]" style={{ background: tint(mode.colour, 0.6), ...blot('halo-0'), opacity: 0.45 }} data-cy="glow" />
            ) : (
              <div className="cyRecord absolute inset-0 rounded-full" style={{ animationDuration: `${(60 / mode.beat.bpm) * 8}s` }} />
            )}
            <div className="absolute inset-[30%]" style={{ background: tint(mode.colour, 0.42), ...blot('bloom-2'), transform: 'scale(1)' }} data-cy="core" />
            {/* the ring turns (faster as the round goes on); each kororin turns back so it stays upright */}
            <div className="absolute inset-0" style={{ transform: 'rotate(0deg)' }} data-testid="cypher-ring" data-cy="ring">
            {singers.map((p, i) => {
              const on = i === active;
              const ang = (i / Math.max(1, ring)) * Math.PI * 2 - Math.PI / 2;
              const r = 40;
              const x = on ? 50 : 50 + Math.cos(ang) * r;
              const y = on ? 50 : 50 + Math.sin(ang) * r;
              // every other kororin hops on each beat (the frame loop writes each one's transform directly)
              const size = on ? 34 : 15;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    engine.current?.jumpTo(i);
                    buzz('tap');
                  }}
                  className="absolute rounded-full"
                  style={{ left: `${x}%`, top: `${y}%`, width: `${size}%`, transform: 'translate(-50%, -50%)', transition: 'left .45s cubic-bezier(.2,.9,.3,1.2), top .45s cubic-bezier(.2,.9,.3,1.2), width .45s', zIndex: on ? 3 : 2 }}
                  aria-label={`${p.name}にマイクを渡す`}
                  data-testid={`cypher-kororin-${i}`}
                  data-on={on ? '1' : undefined}
                  data-cy="k"
                >
                  {/* client 2026-12-07 (smooth): no filter shadows on the moving pictures (they cost the most per frame) —
                      a soft painted shadow under each, and a plain glow disc behind whoever is up next */}
                  <i className="pointer-events-none absolute left-1/2 top-[86%] block h-[16%] w-[70%] -translate-x-1/2 rounded-[50%]" style={{ background: 'radial-gradient(closest-side, rgba(0,0,0,.42), transparent)' }} aria-hidden />
                  {!on && i === next && <i className="pointer-events-none absolute inset-[-14%] block" style={{ background: tint(mode.colour, 0.6), ...blot('bloom-0') }} aria-hidden />}
                  <div className="relative" style={{ willChange: 'transform' }} data-cy="hop" data-hop={on ? 'on' : i % 2 === 0 ? 'E' : 'O'}>
                    {on && p.chibi ? (
                      <img src={p.chibi} alt="" draggable={false} className="cyPop mx-auto w-full" />
                    ) : (
                      <img src={p.figure ?? p.chibi ?? ''} alt="" draggable={false} className="mx-auto w-full" />
                    )}
                  </div>
                  {/* client 2026-12-08 (クオリティの提案: 「いかチ…」と切れる): the name may be wider than its kororin and wrap to two lines */}
                  {!on && (
                    <div
                      className="pointer-events-none absolute left-1/2 top-full mt-0.5 w-[190%] -translate-x-1/2 text-center font-bold leading-tight text-white/90"
                      style={{ fontSize: 'calc(clamp(10px, 2.4vmin, 13px) * var(--bu, 1))', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere', textShadow: '0 0 2px rgba(10,4,20,.95), 0 1px 3px rgba(10,4,20,.9)' }}
                      data-testid={`cypher-name-${i}`}
                    >
                      {p.name}
                    </div>
                  )}
                </button>
              );
            })}
            </div>
          </div>
          </div>

          {/* client 2026-12-14 (土星らしい筆のエフェクト): on each bar line a few splats of ink land round the record in the
              mode's and the singer's colours and soak away — painted, never light (CSS only, at most 4 on screen) */}
          {phase === 'play' && st && st.beat >= 0 && (
            <InkSplats key={`splat-${Math.floor(st.beat / mode.beat.beatsPerBar)}`} bar={Math.floor(st.beat / mode.beat.beatsPerBar)} x={ringX} y={ringY} r={ringPx * 0.56} colours={[mode.colour, accents[active] ?? mode.colour]} />
          )}
          {/* the crowd at the foot of the stage, bobbing on the beat (two rows half a beat apart); hands up on a streak */}
          <div ref={crowdRef} className="pointer-events-none absolute inset-x-0 bottom-0" style={{ height: 'clamp(56px, 11vh, 124px)', zIndex: 3 }} aria-hidden data-testid="cypher-crowd">
            <Crowd row={0} colour={mode.colour} hands={streakN >= 3} />
            <Crowd row={1} colour={mode.colour} hands={streakN >= 3} />
          </div>

          {/* who is on the mic, and their words */}
          <div
            className="pointer-events-none absolute px-5 text-center"
            style={
              side
                ? { left: '58%', right: 0, top: '50%', transform: 'translateY(-50%)', zIndex: 4 }
                : { left: 0, right: 0, bottom: 'calc(env(safe-area-inset-bottom) + clamp(56px, 11vh, 124px) + 4px)', zIndex: 4 }
            }
            data-testid="cypher-mic"
          >
            {onMic ? (
              <>
                {/* client 2026-12-07 pick 2: the words pop onto the screen as they are heard, big, on the beat */}
                <div ref={lyricRef} className="mx-auto max-w-[620px]" style={{ ['--said' as string]: '0' } as CSSProperties}>
                  <LyricBurst key={`${active}-${st?.phraseIdx ?? 0}`} text={cap.text} colour={mode.colour} accent={accents[active] ?? mode.colour} brush />
                </div>
                <div className="mt-1" style={{ zoom: ov }}>
                  <InkLine style={{ fontSize: 'calc(13px * var(--bu, 1))', whiteSpace: 'nowrap' }}>
                    マイク ・ {onMic.name}
                    {mode.voices && engine.current && active >= 0 && <span className="ml-2 whitespace-nowrap opacity-80" style={{ fontSize: '0.85em' }} data-testid="cypher-voice">〔{PRESET_LABEL[engine.current.voices[active]]}〕</span>}
                  </InkLine>
                </div>
              </>
            ) : (
              phase === 'play' &&
              next >= 0 && (
                // audit (R54): the count-in's 「次は〇〇」 was a small grey line — a centred NEXT card
                <div key={`next-${next}`} className="bu-ink-in mx-auto inline-flex flex-col items-center" style={{ zoom: ov }} data-testid="cypher-next">
                  <InkLine big style={{ whiteSpace: 'nowrap' }}>
                    <span className="block opacity-80" style={{ fontSize: '0.62em', letterSpacing: '0.3em' }}>つぎは</span>
                    <span className="block" style={{ fontSize: `min(clamp(22px,6.4vw,34px), calc(${side ? '28vw' : '72vw'} / ${Math.max(4, Array.from(singers[next]?.name ?? '').length)} / ${ov.toFixed(3)}))` }}>{singers[next]?.name}</span>
                  </InkLine>
                </div>
              )
            )}
          </div>
          {/* the name call-out when someone takes the mic */}
          {onMic && (
            // (a full-width row centres it: a zoomed box at left 50% slid off the left edge on phones)
            <div key={`callout-${active}`} className="pointer-events-none absolute inset-x-0 flex justify-center px-3" style={{ top: side ? '14%' : 'calc(env(safe-area-inset-top) + 74px)', zIndex: 8 }} data-testid="cypher-callout">
              <div className="cyCallout2" style={{ zoom: ov, maxWidth: '100%' }}>
                <CalloutName colour={mode.colour} name={onMic.name} />
              </div>
            </div>
          )}
          {phase === 'play' && <GestureHint id="saturn-cypher" text="タップでマイク ・ 左右で次へ" compact top="calc(env(safe-area-inset-top) + 66px)" />}

          {/* the intro countdown into the drop */}
          {phase === 'play' && !!st?.count && (
            <div key={`count-${st.count}`} className="cyCount pointer-events-none absolute inset-0 flex items-center justify-center" style={{ zIndex: 6 }} data-testid="cypher-count">
              <CountBlot n={st.count} colour={mode.colour} />
            </div>
          )}
          {/* the beat cut before the last person */}
          {phase === 'play' && st?.cut && (
            <div className="cyCut pointer-events-none absolute inset-0 flex items-center justify-center" style={{ zIndex: 5, background: 'rgba(5,2,10,.55)' }} data-testid="cypher-cut">
              <div className="text-center">
                <InkLine big style={{ whiteSpace: 'nowrap' }}>
                  <span className="block opacity-80" style={{ fontSize: '0.62em', letterSpacing: '0.3em' }}>さいごのマイク</span>
                  <span className="block" style={{ fontSize: 'clamp(22px,6vw,36px)' }}>{next >= 0 ? singers[next]?.name : ''}</span>
                </InkLine>
              </div>
            </div>
          )}
          {/* a cheer streak */}
          {phase === 'play' && streakN >= 2 && (
            <div key={`streak-${streakN}`} className="cyStreak pointer-events-none absolute right-4 text-right" style={{ top: 'calc(env(safe-area-inset-top) + 64px)', zIndex: 6 }} data-testid="cypher-streak">
              <InkLine style={{ whiteSpace: 'nowrap' }}>
                おうえん <span style={{ fontSize: '1.5em' }}>×{streakN}</span>
              </InkLine>
            </div>
          )}
          {/* the 15-second clip */}
          {phase === 'play' && recordable && (
            <div className="absolute left-3" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 8px)', zIndex: 6 }}>
              <InkButton
                variant="secondary"
                size="sm"
                strokeKey="cypher-rec"
                onClick={(e) => {
                  e.stopPropagation();
                  if (rec) recRun.current?.stop();
                  else startClip();
                }}
                aria-label={rec ? '録画をとめる' : '15秒の動画をとる'}
                data-testid="cypher-rec"
                icon={<span className={rec ? 'cyRecDot inline-block h-2.5 w-2.5' : 'inline-block h-2.5 w-2.5'} style={{ background: '#e8526a', ...blot('bloom-1') }} />}
              >
                {rec ? `のこり${Math.ceil(rec.left)}秒` : '15秒とる'}
              </InkButton>
            </div>
          )}
        </>
      )}

      {/* confetti from cheers */}
      {confetti.length > 0 && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ zIndex: 7 }} aria-hidden>
          {confetti.map((c) => (
            <i key={c.id} className="cyConfetto absolute block" style={{ left: `${c.x}%`, top: '-4%', width: c.size * 1.3, height: c.size * 1.3, background: `hsl(${c.hue} 70% 72%)`, ...blot(`star-${c.id % 4}` as SpriteName), animationDelay: `${c.delay}s`, ['--spin' as string]: `${c.spin}deg` } as CSSProperties} />
          ))}
        </div>
      )}

      {/* the clip: share or save (made on the phone, never uploaded) */}
      {clip && (
        <div className="bu-ink-in absolute inset-0 flex flex-col items-center justify-center gap-3 px-6" style={{ zIndex: 9, background: 'rgba(12,6,22,.82)' }} data-testid="cypher-clip">
          <InkLine big>動画ができたよ</InkLine>
          <video src={clip.url} className="max-h-[52vh] w-auto max-w-full" style={{ borderRadius: 6 }} controls playsInline loop />
          <div className="flex w-full max-w-[320px] flex-col gap-2">
            <InkButton block breathe onClick={() => void shareClip(clip.blob, clipName(mode.id, clip.blob))} data-testid="cypher-clip-share">
              シェアする
            </InkButton>
            <InkButton block variant="secondary" onClick={() => saveClip(clip.blob, clipName(mode.id, clip.blob))}>
              保存する
            </InkButton>
            <InkButton
              block
              variant="quiet"
              sound="cancel"
              onClick={() => {
                URL.revokeObjectURL(clip.url);
                setClip(null);
              }}
            >
              とじる
            </InkButton>
          </div>
        </div>
      )}
      {/* the canvas the clip is drawn on (never shown) */}
      {recordable && <canvas ref={canvasRef} width={720} height={1280} className="pointer-events-none absolute -left-[9999px] top-0 h-px w-px opacity-0" aria-hidden />}

      {phase === 'end' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6" style={{ zIndex: 6, background: 'rgba(12,6,22,.5)' }} data-testid="cypher-end">
          <InkLine big>みんなマイクを回したよ</InkLine>
          <div className="text-center" style={{ fontSize: 'calc(13px * var(--bu, 1))', textShadow: '0 1px 3px rgba(10,4,20,.9)' }}>次は、おうえんが多かった人から</div>
          <div className="flex w-full max-w-[320px] flex-col gap-2">
            <InkButton block breathe onClick={() => begin(mode, { again: true })} data-testid="cypher-again">
              もう1周
            </InkButton>
            <InkButton block variant="secondary" onClick={() => (engine.current?.stop(), setPhase('pick'))} data-testid="cypher-modes">
              ほかのビートで
            </InkButton>
            <InkButton block variant="quiet" sound="cancel" onClick={leave}>
              もどる
            </InkButton>
          </div>
        </div>
      )}
      </BrushUi>
      {g.hearts}
    </div>
    </>,
    document.body,
  );
}

/**
 * One frame of the 15-second clip (720×1280): the cypher drawn again on a canvas — the background, the record and its
 * glow on the beat, the ring of kororins (the one on the mic big in the middle), the name and the caption lit as heard,
 * and a small SATURN CYPHER mark. Pictures that are not loaded (or refuse CORS) are drawn as soft discs.
 */
export function drawClip(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  o: {
    mode: CypherMode;
    st: CypherState;
    singers: CypherPerson[];
    spin: number;
    img: (src: string | null | undefined) => HTMLImageElement | null;
    caption: { text: string; said: number };
    back: string | null;
  },
): void {
  const { mode, st } = o;
  g.fillStyle = '#0b0612';
  g.fillRect(0, 0, w, h);
  const bg = o.img(o.back);
  if (bg) {
    const s = Math.max(w / bg.naturalWidth, h / bg.naturalHeight);
    const bw = bg.naturalWidth * s;
    const bh = bg.naturalHeight * s;
    g.globalAlpha = 0.85;
    g.drawImage(bg, (w - bw) / 2, (h - bh) / 2, bw, bh);
    g.globalAlpha = 1;
  }
  const vg = g.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, h * 0.7);
  vg.addColorStop(0, 'rgba(8,4,16,0.1)');
  vg.addColorStop(1, 'rgba(8,4,16,0.75)');
  g.fillStyle = vg;
  g.fillRect(0, 0, w, h);
  const pulse = Math.pow(1 - st.beatPhase, 3);
  const cx = w / 2;
  const cy = h * 0.46;
  const R = w * 0.4;
  // the record's glow on the beat
  g.save();
  g.shadowColor = mode.colour;
  g.shadowBlur = 20 + pulse * 40;
  g.strokeStyle = mode.colour;
  g.globalAlpha = 0.35 + pulse * 0.4;
  g.lineWidth = 4;
  g.beginPath();
  g.arc(cx, cy, R * 1.12, 0, Math.PI * 2);
  g.stroke();
  g.restore();
  const n = o.singers.length;
  const drawPic = (src: string | null | undefined, x: number, y: number, size: number, glow = false) => {
    const im = o.img(src);
    if (glow) {
      g.save();
      g.shadowColor = mode.colour;
      g.shadowBlur = 24;
    }
    if (im) {
      const s = size / Math.max(im.naturalWidth, im.naturalHeight);
      g.drawImage(im, x - (im.naturalWidth * s) / 2, y - (im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s);
    } else {
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.beginPath();
      g.arc(x, y, size * 0.4, 0, Math.PI * 2);
      g.fill();
    }
    if (glow) g.restore();
  };
  o.singers.forEach((p, i) => {
    if (i === st.active) return;
    const ang = (i / Math.max(1, n)) * Math.PI * 2 - Math.PI / 2 + (o.spin * Math.PI) / 180;
    const hop = st.beat % 2 === i % 2 ? Math.sin(Math.PI * Math.min(1, st.beatPhase * 1.6)) : 0;
    drawPic(p.figure ?? p.chibi, cx + Math.cos(ang) * R, cy + Math.sin(ang) * R - hop * 14, w * 0.14, i === st.next);
  });
  const on = st.active >= 0 ? o.singers[st.active] : null;
  if (on) drawPic(on.chibi ?? on.figure, cx, cy, w * 0.36 * (1 + pulse * 0.05), true);
  // the name and the caption, lit as heard
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  if (on) {
    g.font = `900 ${Math.round(w * 0.05)}px sans-serif`;
    g.fillStyle = mode.colour;
    g.shadowColor = mode.colour;
    g.shadowBlur = 12;
    g.fillText(`ON MIC ・ ${on.name}`, cx, h * 0.8);
    g.shadowBlur = 0;
    const chars = Array.from(o.caption.text);
    const said = Math.round(o.caption.said * chars.length);
    g.font = `700 ${Math.round(w * 0.046)}px serif`;
    const full = chars.join('');
    const fullW = g.measureText(full).width;
    const scale = fullW > w * 0.9 ? (w * 0.9) / fullW : 1;
    g.save();
    g.translate(cx, h * 0.86);
    g.scale(scale, scale);
    let x = -fullW / 2;
    chars.forEach((c, k) => {
      g.fillStyle = k < said ? '#ffffff' : 'rgba(255,255,255,0.45)';
      g.textAlign = 'left';
      g.fillText(c, x, 0);
      x += g.measureText(c).width;
    });
    g.restore();
  }
  if (st.count) {
    g.textAlign = 'center';
    g.font = `900 ${Math.round(w * 0.3)}px serif`;
    g.fillStyle = '#ffffff';
    g.shadowColor = mode.colour;
    g.shadowBlur = 30;
    g.fillText(String(st.count), cx, cy + w * 0.1);
    g.shadowBlur = 0;
  }
  g.textAlign = 'center';
  g.font = `700 ${Math.round(w * 0.028)}px serif`;
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.fillText(`SATURN CYPHER ・ ${mode.label}`, cx, h * 0.06);
}

/** a little equaliser on the mode card */
function Eq({ colour }: { colour: string }) {
  return (
    <div className="absolute right-3 top-3 flex h-6 items-end gap-[3px]" aria-hidden>
      {[0, 1, 2, 3].map((k) => (
        <i key={k} className="cyEq block w-[4px] rounded-sm" style={{ background: colour, animationDelay: `${k * 0.13}s` }} />
      ))}
    </div>
  );
}

/** one light beam from the top, a soft triangle drawn once (only its rotation moves: compositor-only) */
function Beam({ side, colour, dur }: { side: 'L' | 'R'; colour: string; dur: number }) {
  // client 2026-12-14 (光るグローはやめて筆に): the stage light is a long dry stroke of thin paint, not a gradient cone
  return <i className={`cyBeam cyBeam${side}`} style={{ animationDuration: `${dur.toFixed(2)}s`, background: colour, opacity: 0.5, ...blot('slab-2-v') }} aria-hidden />;
}

/** one row of the crowd: heads and shoulders as one drawn shape (cheap), a few hands up on a cheer streak */
function Crowd({ row, colour, hands }: { row: 0 | 1; colour: string; hands: boolean }) {
  const shape = useMemo(() => {
    const n = row === 0 ? 11 : 13;
    let d = '';
    let arms = '';
    for (let k = 0; k < n; k++) {
      const x = ((k + (row === 0 ? 0.5 : 0)) / n) * 400 + (((k * 37) % 11) - 5);
      const hy = row === 0 ? 16 + ((k * 13) % 7) : 24 + ((k * 17) % 6);
      const r = row === 0 ? 9 : 11;
      d += `M${x - r * 2.1},80 Q${x - r * 2},${hy + r * 1.6} ${x},${hy + r * 1.3} Q${x + r * 2},${hy + r * 1.6} ${x + r * 2.1},80 Z M${x + r},${hy} a${r},${r} 0 1,0 ${-2 * r},0 a${r},${r} 0 1,0 ${2 * r},0 Z `;
      if (k % 3 === row) arms += `M${x + r * 1.2},${hy + r * 2} L${x + r * 2.4},${hy - r * 1.4} L${x + r * 3.2},${hy - r * 1.2} L${x + r * 2},${hy + r * 2.2} Z `;
    }
    return { d, arms };
  }, [row]);
  return (
    <svg
      viewBox="0 0 400 80"
      preserveAspectRatio="none"
      className="absolute inset-x-0 bottom-0 h-full w-full"
      style={{ transform: `translateY(calc(var(${row === 0 ? '--bobA' : '--bobB'}, 0) * ${row === 0 ? -5 : -7}px))`, willChange: 'transform' }}
    >
      <path d={shape.d} fill={row === 0 ? '#1a0f2c' : '#07030d'} opacity={row === 0 ? 0.9 : 1} stroke={row === 0 ? tint(colour, 0.45) : 'none'} strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
      {hands && <path d={shape.arms} fill={row === 0 ? '#1a0f2c' : '#07030d'} />}
    </svg>
  );
}

const CYPHER_CSS = `
.cyCallout { animation: cyCall 1.4s cubic-bezier(.2,1.2,.3,1) both; }
.cyCallout2 { animation: cyCall2 1.4s cubic-bezier(.2,1.2,.3,1) both; }
@keyframes cyCall2 { 0% { opacity: 0; transform: scale(1.3); } 14% { opacity: 1; transform: scale(1); } 75% { opacity: 1; } 100% { opacity: 0; transform: translateY(-8px) scale(.96); } }
@keyframes cyCall { 0% { opacity: 0; transform: translate(-50%, 0) scale(1.6); } 14% { opacity: 1; transform: translate(-50%, 0) scale(1); } 75% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%, -8px) scale(.96); } }
.cyLine { animation: cyLineIn .22s ease-out both; }
@keyframes cyLineIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.cyRecord { background: repeating-radial-gradient(circle at 50% 50%, #151018 0 2px, #0c080f 2px 5px); animation: cyTurn linear infinite; }
.cyRecord::after { content: ''; position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(from 0deg, transparent 0 20%, rgba(255,255,255,.08) 25%, transparent 30% 70%, rgba(255,255,255,.06) 75%, transparent 80%); }
@keyframes cyTurn { to { transform: rotate(360deg); } }
.cyPop { animation: cyPopIn .35s cubic-bezier(.2,1.4,.4,1); }
@keyframes cyPopIn { from { transform: scale(.4); opacity: 0; } to { transform: scale(1); opacity: 1; } }
.cySpin { animation: cyTurn .9s linear infinite; }
.cyEq { height: 30%; animation: cyEqA .7s ease-in-out infinite alternate; }
@keyframes cyEqA { from { height: 20%; } to { height: 100%; } }
.cyCount { animation: cyCountIn .55s cubic-bezier(.2,1.3,.3,1) both; }
@keyframes cyCountIn { from { opacity: 0; transform: scale(1.8); } 35% { opacity: 1; transform: scale(1); } to { opacity: .8; transform: scale(.94); } }
.cyCut { animation: cyFade .25s ease-out both; }
@keyframes cyFade { from { opacity: 0; } to { opacity: 1; } }
.cyStreak { animation: cyStreakIn .35s cubic-bezier(.2,1.5,.3,1) both; }
@keyframes cyStreakIn { from { transform: scale(1.6); opacity: 0; } to { transform: none; opacity: 1; } }
.cyConfetto { animation: cyFall 1.9s cubic-bezier(.3,.6,.5,1) forwards; }
.cySplat { opacity: 0; animation: cySplatIn 1.1s cubic-bezier(.2,.9,.3,1) both; }
@keyframes cySplatIn { 0% { opacity: 0; transform: rotate(var(--r)) scale(.2); } 18% { opacity: .85; transform: rotate(var(--r)) scale(1.05); } 100% { opacity: 0; transform: rotate(var(--r)) scale(1.18); } }
.cyBlot { animation: cyBlotIn .32s cubic-bezier(.2,.9,.3,1) both; }
@keyframes cyBlotIn { from { transform: scale(.35) rotate(-14deg); opacity: 0; } to { transform: none; } }
@keyframes cyFall { from { transform: translateY(0) rotate(0); opacity: 1; } to { transform: translateY(110vh) rotate(540deg); opacity: .9; } }
.cyRecDot { animation: cyBlink 1s steps(2) infinite; }
@keyframes cyBlink { 50% { opacity: .2; } }
.cyCard { transition: transform .15s; }
.cyCard:active { transform: scale(.97); }
@media (hover: hover) { .cyCard:hover { transform: translateY(-2px); } }
.cyBeam { position: absolute; top: -10%; width: 18%; height: 120%; opacity: .75; will-change: transform; animation: cySweep ease-in-out infinite alternate; }
.cyBeamL { left: 6%; transform-origin: 50% 0%; }
.cyBeamR { right: 6%; transform-origin: 50% 0%; animation-direction: alternate-reverse; }
@keyframes cySweep { from { transform: rotate(-22deg); } to { transform: rotate(14deg); } }
[data-lite='1'] .cyBeam, [data-lite='2'] .cyBeam, [data-lite='2'] .cyFlash { display: none; }
@media (prefers-reduced-motion: reduce) { .cyRecord, .cyEq, .cyPop, .cyLine, .cyBeam { animation: none; } .cyTok { transform: none; } .cyCallout, .cyCallout2 { animation: cyCallFade 1.4s both; } .cySplat { display: none; } @keyframes cyCallFade { 0%, 80% { opacity: 1; } 100% { opacity: 0; } } }
`;

/** a brush shape of the kit (public/brushui) as a CSS mask: tinted by the element's own background (no glow, no filter) */
function blot(name: SpriteName): CSSProperties {
  const u = `url(${spriteUrl(name)})`;
  return { WebkitMaskImage: u, maskImage: u, WebkitMaskSize: '100% 100%', maskSize: '100% 100%', WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat' };
}

/** client 2026-12-14 (ネオンの文字をやめて筆に): the name of whoever takes the mic, brushed in on a stroke of the mode's colour */
function CalloutName({ colour, name }: { colour: string; name: string }) {
  const t = useUiTokens();
  return (
    <div className="bu-ink-in relative inline-block px-8 py-2" style={{ fontFamily: BRUSH_FACE }}>
      <i aria-hidden className="pointer-events-none absolute inset-x-0 top-[8%] bottom-[4%]" style={{ background: t.ink, opacity: 0.9, ...blot('band-2') }} />
      <i aria-hidden className="pointer-events-none absolute left-[4%] top-[-6%] h-[38%]" style={{ width: 'calc(9.6em + 18px)', fontSize: 'calc(12px * var(--bu, 1))', background: colour, ...blot('band-1') }} />
      <span className="relative block" style={{ fontSize: 'calc(12px * var(--bu, 1))', color: '#2a1430', letterSpacing: '0.3em', textAlign: 'left' }}>マイクチェック</span>
      <span className="relative block whitespace-nowrap" style={{ fontSize: `min(clamp(26px,8vw,44px), calc((100vw - 90px) / ${Math.max(4, Array.from(name).length)}))`, color: t.text, WebkitTextStroke: `0.03em ${t.text}` }}>{name}</span>
    </div>
  );
}

/** the count-in: a big brush numeral on a fresh blot of the mode's ink (it splats in on each count) */
function CountBlot({ n, colour }: { n: number; colour: string }) {
  const t = useUiTokens();
  return (
    <div className="relative flex items-center justify-center" style={{ width: 'clamp(150px, 44vmin, 340px)', height: 'clamp(150px, 44vmin, 340px)' }}>
      <i aria-hidden className="cyBlot absolute inset-0" style={{ background: t.ink, opacity: 0.82, ...blot(`bloom-${n % 4}` as SpriteName) }} />
      <i aria-hidden className="cyBlot absolute inset-[14%]" style={{ background: colour, opacity: 0.55, ...blot('glyph-1'), animationDelay: '40ms' }} />
      <span className="relative" style={{ fontFamily: BRUSH_FACE, fontSize: 'clamp(80px,26vmin,200px)', lineHeight: 1, color: t.text, WebkitTextStroke: `0.04em ${t.text}` }}>{n}</span>
    </div>
  );
}

/** a few ink splats round the ring for one bar (deterministic per bar: the same picture on every replay) */
function InkSplats({ bar, x, y, r, colours }: { bar: number; x: string; y: string; r: number; colours: string[] }) {
  const n = 4;
  return (
    <div className="pointer-events-none absolute inset-0" style={{ zIndex: 1 }} aria-hidden data-testid="cypher-splats">
      {Array.from({ length: n }, (_, k) => {
        const h = Math.abs(Math.sin((bar + 1) * 12.9898 + k * 78.233) * 43758.5453) % 1;
        const a = (k / n) * Math.PI * 2 + h * 1.4;
        const d = r * (0.9 + h * 0.35);
        const size = r * (0.16 + h * 0.14);
        return (
          <i
            key={k}
            className="cySplat absolute block"
            style={{
              left: `calc(${x} + ${(Math.cos(a) * d).toFixed(1)}px)`,
              top: `calc(${y} + ${(Math.sin(a) * d * 0.62).toFixed(1)}px)`,
              width: size,
              height: size,
              marginLeft: -size / 2,
              marginTop: -size / 2,
              background: colours[k % colours.length],
              ...blot(k % 2 ? (`star-${k % 4}` as SpriteName) : (`bloom-${(bar + k) % 4}` as SpriteName)),
              animationDelay: `${k * 60}ms`,
              ['--r' as string]: `${Math.round(h * 360)}deg`,
            } as CSSProperties}
          />
        );
      })}
    </div>
  );
}
