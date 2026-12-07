'use client';

import { gachaColour, type HomeWork } from '@obolo/shared';
import { SfxVolumeButton } from '@/components/player/controls/SfxVolumeButton';
import { crowdBob, flashAt, kicksOf, lyricTokens, shotFor, type Shot } from '@/lib/player/cypher/stage';
import { marsColourOfWork } from '@/lib/player/marsRoom';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { CypherEngine, type CypherState } from '@/lib/player/cypher/engine';
import { CYPHER_MODES, type CypherMode } from '@/lib/player/cypher/modes';
import { PRESET_LABEL } from '@/lib/player/cypher/dsp';
import { splitWords } from '@/lib/player/cypher/plan';
import { canRecordClip, clipName, nextStreak, orderByCheers, recordClip, saveClip, shareClip, CLIP_SECONDS } from '@/lib/player/cypher/clip';
import { holdMusic } from '@/lib/planetTemplate/sfx';
import { buzz } from '@/lib/player/haptics';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import { GestureHint, useGestures } from './useGestures';
import { useWideStage } from './stage/wide';
import { RaceView } from './RaceView';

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

type Phase = 'pick' | 'duel' | 'load' | 'play' | 'end';
type Kind = 'ring' | 'race' | 'battle';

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

export function CypherView({ people, onClose, picture }: { people: CypherPerson[]; onClose: () => void; /** the room / record picture behind */ picture?: string | null }) {
  const singers = useMemo(() => people.filter((p) => voiceOfPerson(p)).slice(0, 12), [people]);
  const [phase, setPhase] = useState<Phase>('pick');
  const [mode, setMode] = useState<CypherMode>(CYPHER_MODES[0]);
  const [st, setSt] = useState<CypherState | null>(null);
  // client 2026-12-07: 「レース」 next to the ring — the record race (RaceView) with the same beats and voices
  const [kind, setKind] = useState<Kind>('ring');
  const [race, setRace] = useState<CypherMode | null>(null);
  const engine = useRef<CypherEngine | null>(null);
  // battle mode: the two picked kororins (indices into singers)
  const [duel, setDuel] = useState<number[]>([]);
  const [battle, setBattle] = useState<[number, number] | null>(null);
  // cheers this round, per singer (the next round goes most-cheered first; a battle's winner)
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
    const loop = () => {
      const e = engine.current;
      const now = performance.now();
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
        const sg = stageRef.current?.style;
        if (sg) {
          sg.setProperty('--spin', spinRef.current.toFixed(2));
          sg.setProperty('--pulse', pulse.toFixed(3));
          sg.setProperty('--hopE', (even ? hop : 0).toFixed(3));
          sg.setProperty('--hopO', (even ? 0 : hop).toFixed(3));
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
    return () => cancelAnimationFrame(raf);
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

  const begin = (m: CypherMode, o: { again?: boolean; pair?: [number, number] } = {}) => {
    // inside the tap: open the sound (iPhone)
    CypherEngine.unlock();
    if (kind === 'race' && !o.again) {
      setMode(m);
      setRace(m);
      return;
    }
    // battle: pick the two first (the mode is kept for after the pick)
    const pair = o.pair ?? (kind === 'battle' ? battle : null);
    if (kind === 'battle' && !pair) {
      setMode(m);
      setDuel([]);
      setPhase('duel');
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
    const nextOrder = o.again && !pair ? orderByCheers(singers.length, cheers.current, prev) : singers.map((_, i) => i);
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
        battle: pair ?? undefined,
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
  const captionNow = (e: CypherEngine, s: CypherState): { text: string; said: number } => {
    if (s.active < 0) return { text: '', said: 0 };
    const words = wordsOf(voiceOfPerson(singers[s.active]));
    const voiced = e.voicedOf(s.active);
    if (!voiced?.length) return { text: captionOf(words, s.phrase, s.phrases || 1), said: s.said };
    return { text: splitWords(words, voiced)[s.phraseIdx] ?? '', said: s.said };
  };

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
  const g = useGestures(
    {
      onClose: () => (phase === 'pick' ? leave() : phase === 'duel' ? setPhase('pick') : phase === 'play' || phase === 'end' ? (recRun.current?.stop(), engine.current?.stop(), setPhase('pick')) : undefined),
      onNext: () => pass(1),
      onPrev: () => pass(-1),
      // a cheer: the air horn and the crowd, piling up on a streak (client: もっとエンタメ)
      onCheer: cheer,
    },
    {},
  );

  if (!mounted) return null;
  if (race) return <RaceView people={singers} mode={race} onClose={() => setRace(null)} />;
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
  const winner = (() => {
    if (!battle) return null;
    const [a, b] = battle;
    const ca = cheers.current[a] ?? 0;
    const cb = cheers.current[b] ?? 0;
    return ca === cb ? null : ca > cb ? a : b;
  })();

  return createPortal(
    <div
      className="fixed inset-0 z-[1001] overflow-hidden text-white touch-manipulation select-none"
      style={{ ...wide.style, background: `radial-gradient(120% 90% at 50% 40%, ${tint(mode.colour, 0.28)} 0%, #12081f 55%, #07030d 100%), #0b0612`, fontFamily: MAGIC_ROUND }}
      {...g.bind}
      onClick={(e) => e.stopPropagation()}
      data-testid="cypher"
      data-phase={phase}
      data-mode={mode.id}
    >
      {wide.back}
      <style>{CYPHER_CSS}</style>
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
            <div className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: ringX, top: ringY, width: 'min(118vmin, 900px)', height: 'min(118vmin, 900px)', background: `radial-gradient(closest-side, ${tint(mode.colour, 0.85)}, transparent)`, opacity: 'var(--flash, 0)', visibility: 'var(--flashOn, hidden)' as CSSProperties['visibility'], willChange: 'opacity' }} />
          </div>
        )}
      </div>

      {/* top bar */}
      <div className="absolute left-0 right-0 flex items-center justify-between px-3" style={{ top: 'calc(env(safe-area-inset-top) + 10px)', zIndex: 5 }}>
        <button type="button" onClick={phase === 'pick' ? leave : () => (engine.current?.stop(), setPhase('pick'))} aria-label="もどる" className="min-h-[44px] min-w-[44px] rounded-full border border-white/20 bg-black/40 px-4 text-sm font-bold backdrop-blur" data-testid="cypher-back">
          ←
        </button>
        <div className="rounded-full border px-3 py-1 text-xs font-bold tracking-widest" style={{ borderColor: tint(mode.colour, 0.7), background: tint(mode.colour, 0.18), fontFamily: MAGIC_SERIF }}>
          SATURN CYPHER{phase !== 'pick' ? ` ・ ${mode.label}` : ''}
        </div>
        <SfxVolumeButton />
      </div>

      {phase === 'pick' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-4" data-testid="cypher-pick">
          <div className="text-center" style={{ fontFamily: MAGIC_SERIF }}>
            <div className="text-[clamp(22px,6vw,40px)] font-bold tracking-[0.2em]">サイファーモード</div>
            <div className="mt-1 text-[clamp(12px,3.4vw,16px)] text-white/75">どのビートで回す？</div>
          </div>
          <div className="flex rounded-full border border-white/25 bg-black/35 p-1" role="tablist" data-testid="cypher-kind">
            {([['ring', 'サイファー'], ['battle', 'バトル'], ['race', 'レース']] as const).filter(([k]) => k !== 'battle' || ring >= 2).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={kind === k}
                onClick={() => {
                  setKind(k);
                  setBattle(null);
                }}
                className="min-h-[40px] min-w-[96px] rounded-full px-4 text-sm font-black tracking-wider transition-colors"
                style={kind === k ? { background: mode.colour, color: '#1a0c24' } : { color: 'rgba(255,255,255,.8)' }}
                data-testid={`cypher-kind-${k}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="grid w-full max-w-[560px] grid-cols-2 gap-3">
            {CYPHER_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => begin(m)}
                className="cyCard relative min-h-[112px] overflow-hidden rounded-2xl border p-3 text-left"
                style={{ borderColor: tint(m.colour, 0.75), background: `linear-gradient(150deg, ${tint(m.colour, 0.38)}, ${tint(m.colour, 0.08)})`, boxShadow: `0 0 22px ${tint(m.colour, 0.35)}` } as CSSProperties}
                data-testid={`cypher-mode-${m.id}`}
              >
                <Eq colour={m.colour} />
                <div className="text-[clamp(17px,4.6vw,24px)] font-black tracking-wider">{m.label}</div>
                <div className="mt-1 text-[clamp(11px,3vw,13px)] leading-snug text-white/80">{m.blurb}</div>
                <div className="mt-2 text-[11px] font-bold tracking-widest text-white/60">{m.beat.bpm} BPM</div>
              </button>
            ))}
          </div>
          <div className="text-[12px] text-white/60">
            {kind === 'race' ? 'レコードのコースを走って、コロリンにぶつかるとマイクが回るよ' : kind === 'battle' ? 'ふたりを選んで、交互にラップで勝負。応援が多いほうの勝ち！' : `${ring}人のコロリンが順番にマイクを回すよ`}
          </div>
        </div>
      )}

      {phase === 'duel' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-4" data-testid="cypher-duel">
          <div className="text-center" style={{ fontFamily: MAGIC_SERIF }}>
            <div className="text-[clamp(22px,6vw,38px)] font-bold tracking-[0.2em]" style={{ color: mode.colour }}>
              BATTLE
            </div>
            <div className="mt-1 text-[clamp(12px,3.4vw,16px)] text-white/80">勝負するふたりを選んでね（{duel.length}/2）</div>
          </div>
          <div className="grid w-full max-w-[560px] grid-cols-3 gap-3 sm:grid-cols-4">
            {singers.map((p, i) => {
              const k = duel.indexOf(i);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setDuel((d) => (d.includes(i) ? d.filter((x) => x !== i) : d.length >= 2 ? [d[1], i] : [...d, i]))}
                  className="relative flex min-h-[96px] flex-col items-center justify-center rounded-2xl border p-2"
                  style={{ borderColor: k >= 0 ? mode.colour : 'rgba(255,255,255,.2)', background: k >= 0 ? tint(mode.colour, 0.25) : 'rgba(0,0,0,.3)', boxShadow: k >= 0 ? `0 0 18px ${tint(mode.colour, 0.5)}` : undefined }}
                  aria-pressed={k >= 0}
                  data-testid={`cypher-duel-${i}`}
                >
                  {k >= 0 && <span className="absolute left-2 top-1.5 text-[11px] font-black" style={{ color: mode.colour }}>{k === 0 ? 'A' : 'B'}</span>}
                  <img src={p.figure ?? p.chibi ?? ''} alt="" draggable={false} className="h-[52px] w-[52px] object-contain" />
                  <div className="mt-1 w-full truncate text-center text-[12px] font-bold">{p.name}</div>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={duel.length !== 2}
            onClick={() => {
              const pair = [duel[0], duel[1]] as [number, number];
              setBattle(pair);
              begin(mode, { pair });
            }}
            className="min-h-[48px] w-full max-w-[320px] rounded-full font-black tracking-wider disabled:opacity-40"
            style={{ background: mode.colour, color: '#1a0c24' }}
            data-testid="cypher-duel-go"
          >
            {duel.length === 2 ? `${singers[duel[0]]?.name} vs ${singers[duel[1]]?.name}` : 'バトル開始'}
          </button>
        </div>
      )}

      {phase === 'load' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3" data-testid="cypher-load">
          <div className="cySpin h-14 w-14 rounded-full border-4" style={{ borderColor: tint(mode.colour, 0.25), borderTopColor: mode.colour }} />
          <div className="text-sm text-white/80">{mode.label}のビートを準備中…</div>
        </div>
      )}

      {(phase === 'play' || phase === 'end') && (
        <>
          {/* the record under the ring, turning on the beat — inside the same camera as the stage picture */}
          <div className="pointer-events-none absolute inset-0" style={cameraStyle}>
          <div ref={stageRef} className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2" style={{ left: ringX, top: ringY, width: `${ringPx}px`, height: `${ringPx}px` }}>
            {painted ? (
              // the painted record is the stage: only a beat glow over it
              <div className="absolute inset-[6%] rounded-full" style={{ boxShadow: `0 0 48px ${tint(mode.colour, 0.45)}, inset 0 0 36px ${tint(mode.colour, 0.35)}`, opacity: 'calc(.45 + var(--pulse, 0) * .55)' }} />
            ) : (
              <div className="cyRecord absolute inset-0 rounded-full" style={{ animationDuration: `${(60 / mode.beat.bpm) * 8}s`, boxShadow: `0 0 50px ${tint(mode.colour, 0.5)}` }} />
            )}
            <div className="absolute inset-[34%] rounded-full" style={{ background: `radial-gradient(circle, ${tint(mode.colour, 0.55)} 0%, ${tint(mode.colour, 0.12)} 60%, transparent 70%)`, transform: 'scale(calc(1 + var(--pulse, 0) * .08))' }} />
            {/* the ring turns (faster as the round goes on); each kororin turns back so it stays upright */}
            <div className="absolute inset-0" style={{ transform: battle ? undefined : 'rotate(calc(var(--spin, 0) * 1deg))' }} data-testid="cypher-ring">
            {singers.map((p, i) => {
              if (battle && !battle.includes(i)) return null;
              const on = i === active;
              // battle: the two face each other left and right; else everyone round the ring
              const ang = battle ? (battle.indexOf(i) === 0 ? Math.PI : 0) : (i / Math.max(1, ring)) * Math.PI * 2 - Math.PI / 2;
              const r = 40;
              const x = on ? 50 : 50 + Math.cos(ang) * r;
              const y = on ? 50 : 50 + Math.sin(ang) * r;
              // every other kororin hops on each beat (the frame loop writes --hopE / --hopO)
              const hopVar = i % 2 === 0 ? 'var(--hopE, 0)' : 'var(--hopO, 0)';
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
                  style={{ left: `${x}%`, top: `${y}%`, width: `${size}%`, transform: battle ? 'translate(-50%, -50%)' : 'translate(-50%, -50%) rotate(calc(var(--spin, 0) * -1deg))', transition: 'left .45s cubic-bezier(.2,.9,.3,1.2), top .45s cubic-bezier(.2,.9,.3,1.2), width .45s', zIndex: on ? 3 : 2 }}
                  aria-label={`${p.name}にマイクを渡す`}
                  data-testid={`cypher-kororin-${i}`}
                  data-on={on ? '1' : undefined}
                >
                  {/* client 2026-12-07 (smooth): no filter shadows on the moving pictures (they cost the most per frame) —
                      a soft painted shadow under each, and a plain glow disc behind whoever is up next */}
                  <i className="pointer-events-none absolute left-1/2 top-[86%] block h-[16%] w-[70%] -translate-x-1/2 rounded-[50%]" style={{ background: 'radial-gradient(closest-side, rgba(0,0,0,.42), transparent)' }} aria-hidden />
                  {!on && i === next && <i className="pointer-events-none absolute inset-[-10%] block rounded-full" style={{ background: `radial-gradient(closest-side, ${tint(mode.colour, 0.55)}, transparent 75%)` }} aria-hidden />}
                  <div className="relative" style={{ transform: on ? 'scale(calc(1 + var(--pulse, 0) * .06))' : `translateY(calc(${hopVar} * -18%))`, willChange: 'transform' }}>
                    {on && p.chibi ? (
                      <img src={p.chibi} alt="" draggable={false} className="cyPop mx-auto w-full" />
                    ) : (
                      <img src={p.figure ?? p.chibi ?? ''} alt="" draggable={false} className="mx-auto w-full" />
                    )}
                  </div>
                  {!on && <div className="mt-0.5 truncate text-center text-[clamp(9px,2.4vmin,12px)] font-bold text-white/85">{p.name}</div>}
                </button>
              );
            })}
            </div>
          </div>
          </div>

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
                  <LyricBurst key={`${active}-${st?.phraseIdx ?? 0}`} text={cap.text} colour={mode.colour} accent={accents[active] ?? mode.colour} />
                </div>
                <div className="mt-1 text-[clamp(12px,3.2vw,16px)] font-black tracking-wider" style={{ color: mode.colour, textShadow: `0 0 12px ${tint(mode.colour, 0.8)}, 0 2px 6px rgba(0,0,0,.7)` }}>
                  ON MIC ・ {onMic.name}
                  {mode.voices && engine.current && active >= 0 && <span className="ml-2 inline-block whitespace-nowrap rounded-full border px-2 py-0.5 align-middle text-[0.7em] font-bold" style={{ borderColor: tint(mode.colour, 0.7) }} data-testid="cypher-voice">{PRESET_LABEL[engine.current.voices[active]]}</span>}
                </div>
              </>
            ) : (
              phase === 'play' && <div className="text-[clamp(12px,3.4vw,16px)] text-white/70">{next >= 0 ? `次は ${singers[next]?.name}` : ''}</div>
            )}
          </div>
          {/* the name call-out when someone takes the mic */}
          {onMic && (
            <div key={`callout-${active}`} className="cyCallout pointer-events-none absolute left-1/2 -translate-x-1/2 text-center" style={{ top: side ? '14%' : 'calc(env(safe-area-inset-top) + 74px)', zIndex: 5 }} data-testid="cypher-callout">
              <div className="text-[11px] font-bold tracking-[0.4em] text-white/80">MIC CHECK</div>
              <div className="whitespace-nowrap text-[clamp(26px,8vw,48px)] font-black tracking-wider" style={{ color: '#fff', textShadow: `0 0 18px ${mode.colour}, 0 4px 0 ${tint(mode.colour, 0.9)}`, fontFamily: MAGIC_SERIF }}>
                {onMic.name}
              </div>
            </div>
          )}
          {phase === 'play' && <GestureHint id="saturn-cypher" text="コロリンをタップでマイクを渡す・左右で次の人へ・ダブルタップで応援・下にスワイプでもどる" compact top="calc(env(safe-area-inset-top) + 66px)" />}

          {/* the intro countdown into the drop */}
          {phase === 'play' && !!st?.count && (
            <div key={`count-${st.count}`} className="cyCount pointer-events-none absolute inset-0 flex items-center justify-center" style={{ zIndex: 6 }} data-testid="cypher-count">
              <div className="text-[clamp(80px,26vmin,220px)] font-black" style={{ color: '#fff', textShadow: `0 0 30px ${mode.colour}, 0 8px 0 ${tint(mode.colour, 0.85)}`, fontFamily: MAGIC_SERIF }}>
                {st.count}
              </div>
            </div>
          )}
          {/* the beat cut before the last person */}
          {phase === 'play' && st?.cut && (
            <div className="cyCut pointer-events-none absolute inset-0 flex items-center justify-center" style={{ zIndex: 5, background: 'rgba(5,2,10,.55)' }} data-testid="cypher-cut">
              <div className="text-center">
                <div className="text-[12px] font-bold tracking-[0.5em] text-white/70">LAST MIC</div>
                <div className="mt-1 text-[clamp(22px,6vw,40px)] font-black tracking-wider" style={{ color: mode.colour, fontFamily: MAGIC_SERIF }}>
                  {next >= 0 ? singers[next]?.name : ''}
                </div>
              </div>
            </div>
          )}
          {/* a cheer streak */}
          {phase === 'play' && streakN >= 2 && (
            <div key={`streak-${streakN}`} className="cyStreak pointer-events-none absolute right-4 text-right" style={{ top: 'calc(env(safe-area-inset-top) + 64px)', zIndex: 6 }} data-testid="cypher-streak">
              <div className="text-[11px] font-bold tracking-[0.3em] text-white/75">CHEER</div>
              <div className="text-[clamp(26px,7vw,40px)] font-black leading-none" style={{ color: mode.colour, textShadow: `0 0 14px ${tint(mode.colour, 0.8)}` }}>
                ×{streakN}
              </div>
            </div>
          )}
          {/* the 15-second clip */}
          {phase === 'play' && recordable && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (rec) recRun.current?.stop();
                else startClip();
              }}
              className="absolute left-3 flex min-h-[44px] items-center gap-2 rounded-full border border-white/25 bg-black/45 px-3 text-[12px] font-black tracking-wider backdrop-blur"
              style={{ bottom: 'calc(env(safe-area-inset-bottom) + 8px)', zIndex: 6 }}
              aria-label={rec ? '録画をとめる' : '15秒の動画をとる'}
              data-testid="cypher-rec"
            >
              <span className={rec ? 'cyRecDot h-3 w-3 rounded-full' : 'h-3 w-3 rounded-full'} style={{ background: '#ff3b5c' }} />
              {rec ? `${Math.ceil(rec.left)}s` : 'REC 15s'}
            </button>
          )}
        </>
      )}

      {/* confetti from cheers */}
      {confetti.length > 0 && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ zIndex: 7 }} aria-hidden>
          {confetti.map((c) => (
            <i key={c.id} className="cyConfetto absolute block" style={{ left: `${c.x}%`, top: '-4%', width: c.size, height: c.size * 0.45, background: `hsl(${c.hue} 95% 62%)`, animationDelay: `${c.delay}s`, ['--spin' as string]: `${c.spin}deg` } as CSSProperties} />
          ))}
        </div>
      )}

      {/* the clip: share or save (made on the phone, never uploaded) */}
      {clip && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70 px-6 backdrop-blur" style={{ zIndex: 9 }} data-testid="cypher-clip">
          <div className="text-[clamp(18px,5vw,28px)] font-black tracking-[0.18em]" style={{ color: mode.colour, fontFamily: MAGIC_SERIF }}>
            CLIP READY
          </div>
          <video src={clip.url} className="max-h-[52vh] w-auto max-w-full rounded-2xl border border-white/20" controls playsInline loop />
          <button
            type="button"
            onClick={() => void shareClip(clip.blob, clipName(mode.id, clip.blob))}
            className="min-h-[48px] w-full max-w-[320px] rounded-full font-black"
            style={{ background: mode.colour, color: '#1a0c24' }}
            data-testid="cypher-clip-share"
          >
            シェアする
          </button>
          <button type="button" onClick={() => saveClip(clip.blob, clipName(mode.id, clip.blob))} className="min-h-[46px] w-full max-w-[320px] rounded-full border border-white/40 bg-white/10 font-bold">
            保存する
          </button>
          <button
            type="button"
            onClick={() => {
              URL.revokeObjectURL(clip.url);
              setClip(null);
            }}
            className="min-h-[44px] w-full max-w-[320px] rounded-full font-bold text-white/75"
          >
            とじる
          </button>
        </div>
      )}
      {/* the canvas the clip is drawn on (never shown) */}
      {recordable && <canvas ref={canvasRef} width={720} height={1280} className="pointer-events-none absolute -left-[9999px] top-0 h-px w-px opacity-0" aria-hidden />}

      {phase === 'end' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/55 px-6 backdrop-blur-sm" style={{ zIndex: 6 }} data-testid="cypher-end">
          <div className="text-[clamp(20px,5.6vw,34px)] font-black tracking-[0.18em]" style={{ fontFamily: MAGIC_SERIF, color: mode.colour }}>
            {battle ? (winner != null ? 'WINNER' : 'DRAW') : "ALL MIC'D UP"}
          </div>
          {battle ? (
            <div className="text-center" data-testid="cypher-winner">
              {winner != null ? (
                <>
                  {singers[winner]?.chibi && <img src={singers[winner].chibi!} alt="" draggable={false} className="cyPop mx-auto h-[120px] w-auto" />}
                  <div className="mt-1 text-[clamp(18px,5vw,28px)] font-black">{singers[winner]?.name}</div>
                </>
              ) : (
                <div className="text-sm text-white/80">応援が同じ数！いい勝負だった</div>
              )}
              <div className="mt-1 text-[12px] text-white/65">
                応援 {singers[battle[0]]?.name} {cheers.current[battle[0]] ?? 0} ・ {singers[battle[1]]?.name} {cheers.current[battle[1]] ?? 0}
              </div>
            </div>
          ) : (
            <div className="text-sm text-white/80">みんなマイクを回したよ。次は応援が多かった人から</div>
          )}
          <button type="button" onClick={() => begin(mode, { again: true, pair: battle ?? undefined })} className="min-h-[48px] w-full max-w-[320px] rounded-full font-bold" style={{ background: mode.colour, color: '#1a0c24' }} data-testid="cypher-again">
            {battle ? 'もう1回バトル' : 'もう1周'}
          </button>
          <button type="button" onClick={() => (engine.current?.stop(), setPhase('pick'))} className="min-h-[46px] w-full max-w-[320px] rounded-full border border-white/40 bg-white/10 font-bold" data-testid="cypher-modes">
            ほかのビートで
          </button>
          <button type="button" onClick={leave} className="min-h-[44px] w-full max-w-[320px] rounded-full font-bold text-white/75">
            もどる
          </button>
        </div>
      )}
      {g.hearts}
    </div>,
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
  const id = `cyBeamG${side}`;
  return (
    <svg className={`cyBeam cyBeam${side}`} viewBox="0 0 100 100" preserveAspectRatio="none" style={{ animationDuration: `${dur.toFixed(2)}s` }} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={colour} />
          <stop offset="0.6" stopColor={colour} stopOpacity="0.3" />
          <stop offset="1" stopColor={colour} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points="46,0 54,0 100,100 0,100" fill={`url(#${id})`} />
    </svg>
  );
}

/**
 * The words being rapped now, popping in one piece at a time as they are heard (client 2026-12-07 pick 2): big rounded
 * type with a dark outline, each piece scaling/tilting into place; the big pieces in the singer's own colour. Which
 * pieces are in is pure CSS from the `--said` variable the frame loop writes on the parent (no React update per frame).
 */
function LyricBurst({ text, colour, accent }: { text: string; colour: string; accent: string }) {
  const toks = useMemo(() => lyricTokens(text), [text]);
  if (!toks.length) return null;
  return (
    <div className="cyLyric" style={{ ['--n' as string]: String(toks.length), fontFamily: MAGIC_ROUND } as CSSProperties} data-testid="cypher-caption" data-pieces={toks.length}>
      {toks.map((t, i) => (
        <span
          key={i}
          className={t.big ? 'cyTok cyBig' : 'cyTok'}
          style={{ ['--i' as string]: String(i), ['--r' as string]: String(t.rot), color: t.big ? accent : '#ffffff', textShadow: `0 0 18px ${tint(t.big ? accent : colour, 0.75)}, 0 4px 0 rgba(10,4,20,.55)` } as CSSProperties}
        >
          {t.text}
        </span>
      ))}
    </div>
  );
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

/** the part of a post being rapped now: the words cut into as many pieces as the voice has phrases */
export function captionOf(words: string, phrase: number, phrases: number): string {
  const w = words.trim();
  if (!w || phrases <= 1) return w;
  // cut at the natural breaks first (。！？、 and spaces), then share them out over the phrases by length
  const bits = w.split(/(?<=[。！？!?、,\s])/).filter((x) => x.trim());
  if (bits.length < phrases) {
    const per = Math.ceil(w.length / phrases);
    return w.slice(phrase * per, (phrase + 1) * per) || w.slice(-per);
  }
  const total = w.length;
  const out: string[] = Array.from({ length: phrases }, () => '');
  let acc = 0;
  for (const b of bits) {
    const k = Math.min(phrases - 1, Math.floor((acc / total) * phrases));
    out[k] += b;
    acc += b.length;
  }
  return (out[Math.min(phrase, phrases - 1)] || w).trim();
}

const CYPHER_CSS = `
.cyCallout { animation: cyCall 1.4s cubic-bezier(.2,1.2,.3,1) both; }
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
.cyConfetto { animation: cyFall 1.9s cubic-bezier(.3,.6,.5,1) forwards; border-radius: 2px; }
@keyframes cyFall { from { transform: translateY(0) rotate(0); opacity: 1; } to { transform: translateY(110vh) rotate(var(--spin)); opacity: .9; } }
.cyRecDot { animation: cyBlink 1s steps(2) infinite; }
@keyframes cyBlink { 50% { opacity: .2; } }
.cyCard { transition: transform .15s; }
.cyCard:active { transform: scale(.97); }
@media (hover: hover) { .cyCard:hover { transform: translateY(-2px); } }
.cyLyric { display: flex; flex-wrap: wrap; justify-content: center; align-items: baseline; line-height: 1.12; font-weight: 900; font-size: clamp(26px, 7.2vw, 54px); letter-spacing: .02em; max-height: 3.5em; overflow: hidden; animation: cyFade .18s ease-out both; }
.cyTok {
  display: inline-block; margin: 0 .1em; white-space: nowrap; -webkit-text-stroke: .1em rgba(10,4,20,.82); paint-order: stroke fill;
  --p: clamp(0, calc((var(--said, 0) * var(--n, 1) - var(--i, 0)) * 2.4 + .3), 1);
  opacity: var(--p);
  transform: translateY(calc((1 - var(--p)) * .42em)) rotate(calc(var(--r, 0) * var(--p) * 1deg)) scale(calc(.82 + var(--p) * .18 + (1 - var(--p)) * var(--p) * .9));
  will-change: transform, opacity;
}
.cyBig { font-size: 1.24em; }
.cyBeam { position: absolute; top: -10%; width: 18%; height: 120%; opacity: .75; will-change: transform; animation: cySweep ease-in-out infinite alternate; }
.cyBeamL { left: 6%; transform-origin: 50% 0%; }
.cyBeamR { right: 6%; transform-origin: 50% 0%; animation-direction: alternate-reverse; }
@keyframes cySweep { from { transform: rotate(-22deg); } to { transform: rotate(14deg); } }
@media (prefers-reduced-motion: reduce) { .cyRecord, .cyEq, .cyPop, .cyLine, .cyBeam { animation: none; } .cyTok { transform: none; } .cyCallout { animation: cyCallFade 1.4s both; } @keyframes cyCallFade { 0%, 80% { opacity: 1; } 100% { opacity: 0; } } }
`;
