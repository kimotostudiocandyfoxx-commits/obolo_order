'use client';

import { ShowBack, ShowTitle, ShowTilt } from './stage/ShowBack';
import { ShowLoading } from './stage/ShowLoading';
import { storyPlay } from '@/lib/onboarding/storyPlay';
import { adaptiveQuality } from '@/lib/player/adaptiveQuality';
import type { ShowAuto } from '@/lib/player/showStart';
import type { HomeWork } from '@obolo/shared';
import { marsColourHex } from '@obolo/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import type { ProfilePerson } from '@/components/planetTemplate/Profile';
import { SfxVolumeButton } from '@/components/player/controls/SfxVolumeButton';
import { getApi } from '@/lib/api';
import { audioCtx, masterBus, unlockAudio } from '@/lib/onboarding/audio';
import { PLUTO_METEOR_BEATS, PLUTO_SLED_BEATS } from '@/lib/player/beatPool';
import { pickBeat, type BeatMood } from '@/lib/player/beatMood';
import { showBus } from '@/lib/player/showBus';
import { showLook, useShowBati, useShowHeld } from '@/lib/bati/showBati';
import type { CypherBeat } from '@/lib/player/cypher/modes';
import { buzz } from '@/lib/player/haptics';
import { memberColourOfWork } from '@/lib/player/marsRoom';
import { borrow, primeMedia, release } from '@/lib/player/mediaPool';
import { bookOf } from '@/lib/player/places';
import { coverOfBook } from '@/lib/player/plutoLibrary';
import {
  METEOR,
  PLUTO_BOXES,
  PLUTO_SHOW_MODES,
  PLUTO_SHOW_PIC,
  SLED,
  closedHeight,
  dragSteer,
  excerptOf,
  farStar,
  hash01,
  meteorLayout,
  pageRoom,
  meteorPhaseAt,
  meteorPose,
  passedNear,
  postAhead,
  postLean,
  postsIn,
  readStay,
  showBooks,
  sledLean,
  sledProject,
  sledXScale,
  stepOf,
  stepSled,
  treesIn,
  typedAt,
  phraseWrap,
  phraseFitFont,
  wrappedAt,
  type FracBox,
  type PlutoBoxes,
  type PlutoShowMode,
  type ShowBook,
  type Sled,
} from '@/lib/player/plutoShow';
import { castOfWork, castTapVoice } from '@/lib/planetTemplate/castWorks';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { holdMusic, playSample } from '@/lib/planetTemplate/sfx';
import { sfxGain } from '@/lib/sfxVolume';
import { isSilhouette, ownBack } from '@/lib/talk/ownBack';
import { TiltSteer, screenAngleNow } from '@/lib/player/tilt';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import { Place } from './Place';
import { loadDecoded } from './RaceView';
import { AnimeCutIn, useStageScale } from './stage';
import { LoadProgress } from './stage/LoadProgress';
import { useSkyJump } from './stage/SkyJump';
import { EmptyState } from './stage/EmptyState';
import { BrushUi, InkButton, InkIconButton, InkPanel, playSe } from '@/components/brushui';
import { InkLine } from '@/components/planetTemplate/InkGlyphs';
import { BRUSH_FACE } from '@/lib/brushui/tokens';
import { InkTrail, loadPlutoInk } from './PlutoInk';
import { carried, isHandoff, saveOnHandoff } from '@/lib/player/skyJump';

/**
 * Pluto's ショー (client 2026-12-07) — opened from 〔ショー〕 on the Pluto home and in マイ図書館:
 *
 *  - 本の流れ星 (watch): a quiet starry snowy night over Pluto. Books cross the sky as shooting stars with glowing tails;
 *    one falls in, slows in the middle, opens in the air — loose pages flutter off — and its first lines are written out on
 *    its pages (a cast book read aloud by its maker), its maker's figure sitting on the book, the cut-in with its title.
 *    Hands-free, ←/→ (or a swipe) skip; a tap on the book or 〔よむ〕 opens the whole book in its maker's library —
 *    back from it, the night goes on.
 *  - 雪原のそり (play): you ride a little wooden sled (your own back view in it) down a gentle snowfield under the aurora.
 *    Steer left / right (hold where you want to go / arrows / a tilt); books stand in the snow on glowing lantern posts,
 *    their makers beside them; pass close to one and the sled slows, its first lines float up; 〔よむ〕 opens the book.
 *    Back from it, the ride goes on. Calm on purpose: no score, no timer, the snow hissing under the runners.
 *
 * Drawing: the night is CSS layers (the sky, its twinkle) under one canvas (the snow, the far shooting stars, the falling
 * book's tail) under the book, which is DOM so its words are crisp and readable; the ride is one canvas. One rAF loop each,
 * no per-frame React (the book's place and its typed words are written straight to the DOM), pictures decoded first, no
 * ctx.filter, a pixel budget that drops when frames run slow.
 */

type Phase = 'pick' | PlutoShowMode;

const PLUTO = '#c3c8ff';
const INK = '#120d2c';
const PAPER = 'linear-gradient(180deg,#fbf3df,#f1e3c2)';
const PAPER_INK = '#3a2a14';
const GOLD = '#e9cf8a';
/** client 2026-12-08 (クオリティの提案5): the open book's painted paper (a fibrous ivory sheet) over the plain cream, and its gold corners */
const BOOK_PIC = { paper: '/planets/pluto-book/paper.webp', corner: '/planets/pluto-book/corner.webp' };
const PAPER_BG = `url(${BOOK_PIC.paper}) center / cover, ${PAPER}`;
/** the four gold corners of a page (the painted one is the top-left; the others are mirrored) */
function PageCorners({ size }: { size: number }) {
  return (
    <>
      {(['tl', 'tr', 'bl', 'br'] as const).map((k) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={k}
          src={BOOK_PIC.corner}
          alt=""
          aria-hidden
          draggable={false}
          className="pointer-events-none absolute"
          style={{ width: size, height: size, top: k[0] === 't' ? 2 : undefined, bottom: k[0] === 'b' ? 2 : undefined, left: k[1] === 'l' ? 2 : undefined, right: k[1] === 'r' ? 2 : undefined, transform: `scale(${k[1] === 'r' ? -1 : 1}, ${k[0] === 'b' ? -1 : 1})`, opacity: 0.92 }}
          onError={(e) => ((e.currentTarget as HTMLImageElement).style.display = 'none')}
        />
      ))}
    </>
  );
}
const isDeviceOrientation = () => typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
const hoverMouse = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

const colourOf = (w: HomeWork | null | undefined) => {
  const c = memberColourOfWork(w ?? null);
  return c ? marsColourHex(c) : PLUTO;
};
/** a maker's face in the show: their Pluto figure, else their chibi, else their face */
const figureOf = (p: HomePerson) => p.figure ?? p.chibi ?? p.face ?? null;

/** what the show needs of a book, worked out once: its title, cover, first lines, its cast voices */
interface Digest {
  title: string;
  /** its pages' words (the excerpt is cut to the room it is shown in) */
  pages: { text: string }[];
  cover: string | null;
  excerpt: string;
  /** a cast book says its own name (castTapVoice) as it arrives */
  nameVoice: string | null;
  /** a cast book's first page read aloud by its maker */
  readVoice: string | null;
  colour: string;
  figure: string | null;
}
function digestOf(b: ShowBook): Digest {
  const src = bookOf(b.work);
  const cast = castOfWork(b.work);
  const first = src.pages.find((p) => p.text);
  return {
    title: src.title || b.work.title || '本',
    pages: src.pages.map((p) => ({ text: p.text })),
    cover: coverOfBook(src.pages, b.work.thumbUrl),
    excerpt: excerptOf(src.pages),
    nameVoice: cast ? castTapVoice(cast.cast, 'pluto') : null,
    readVoice: first?.voice ?? null,
    colour: colourOf(b.work),
    figure: figureOf(b.person),
  };
}

/** the measured boxes (pluto-show/boxes.json), else the fallbacks */
let boxesP: Promise<PlutoBoxes> | null = null;
function loadBoxes(): Promise<PlutoBoxes> {
  boxesP ??= fetch(`${PLUTO_SHOW_PIC.post.replace(/post\.webp$/, 'boxes.json')}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((j: Partial<PlutoBoxes> | null) => ({ ...PLUTO_BOXES, ...(j ?? {}) }))
    .catch(() => PLUTO_BOXES);
  return boxesP;
}

// ═══ sound ═════════════════════════════════════════════════════════════════════════════════════════════════════════

/** one of the Pluto beats (borrowed tracks until its own come), looping */
class NightBeat {
  private src: AudioBufferSourceNode | null = null;
  private out: GainNode | null = null;
  beat: CypherBeat;
  level = 0.6;
  private started = false;
  private base = 1;
  constructor(private readonly pool: readonly CypherBeat[]) {
    // client 2026-12-08: the mood Bati was asked for (アゲ / チル) picks the track
    this.beat = pickBeat(pool, showLook().mood);
  }
  /** バティに「アゲて」「チルにして」: the beat fades over to a track of that mood */
  async swap(mood: BeatMood) {
    const next = pickBeat(this.pool, mood, this.beat.src ?? null);
    if (!next || next.src === this.beat.src) return;
    const was = this.started;
    this.to(0, 0.12);
    await new Promise((r) => setTimeout(r, 380));
    this.stop();
    this.beat = next;
    if (was) await this.start(this.base);
  }
  async start(base = 1): Promise<boolean> {
    if (this.started) {
      this.to(1, 0.4);
      return true;
    }
    this.started = true;
    this.base = base;
    const c = unlockAudio();
    if (!c || !this.beat?.src) return false;
    try {
      const r = await fetch(this.beat.src);
      if (!r.ok) return false;
      const buf = await c.decodeAudioData(await r.arrayBuffer());
      if (!this.started) return false;
      const out = c.createGain();
      this.level = Math.pow(10, this.beat.gainDb / 20) * 0.62 * base;
      out.gain.value = 0;
      out.gain.setTargetAtTime(this.level, c.currentTime, 0.5);
      out.connect(showBus(c));
      const s = c.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      if (this.beat.loop) {
        s.loopStart = this.beat.loop.from;
        s.loopEnd = Math.min(this.beat.loop.to, buf.duration);
      }
      s.connect(out);
      s.start(c.currentTime + 0.08);
      this.src = s;
      this.out = out;
      return true;
    } catch {
      return false;
    }
  }
  to(share: number, tau = 0.25) {
    const c = audioCtx();
    if (!c || !this.out) return;
    this.out.gain.cancelScheduledValues(c.currentTime);
    this.out.gain.setTargetAtTime(this.level * share, c.currentTime, tau);
  }
  stop() {
    this.started = false;
    try {
      this.src?.stop();
    } catch {
      /* already */
    }
    this.src?.disconnect();
    this.out?.disconnect();
    this.src = null;
    this.out = null;
  }
}

/** a cast book's voices: its name as it arrives, its first page read aloud; the beat dips under them */
class BookVoice {
  private a: HTMLAudioElement;
  constructor() {
    this.a = borrow('audio') as HTMLAudioElement;
    this.a.loop = false;
  }
  say(url: string | null): boolean {
    if (!url) return false;
    try {
      this.a.pause();
      this.a.src = url;
      this.a.muted = false;
      this.a.volume = 1;
      void this.a.play().catch(() => undefined);
      return true;
    } catch {
      return false;
    }
  }
  get sounding(): boolean {
    return !this.a.paused && !this.a.ended && this.a.readyState >= 2;
  }
  hush() {
    try {
      this.a.pause();
    } catch {
      /* fine */
    }
  }
  stop() {
    this.hush();
    release('audio', this.a);
  }
}

/** a soft bell: a book's words coming up (made in code: two sine partials with a slow fade) */
function bell(level = 1) {
  const c = audioCtx();
  const g0 = sfxGain();
  if (!c || g0 <= 0) return;
  try {
    const t = c.currentTime;
    for (const [f, a, d] of [
      [1568, 0.16, 1.6],
      [2349, 0.08, 1.1],
      [3136, 0.04, 0.7],
    ] as const) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(a * level * Math.min(1.4, g0 / 0.35), t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g);
      g.connect(masterBus(c));
      o.start(t);
      o.stop(t + d + 0.05);
      o.onended = () => {
        o.disconnect();
        g.disconnect();
      };
    }
  } catch {
    /* no sound */
  }
}

/**
 * the runners on the snow, made in code (no recording): a soft filtered hiss that follows the sled's speed, and a crunch
 * (a brief brighter, grainier burst) when it turns hard — at the effects' volume
 */
class SnowHiss {
  private src: AudioBufferSourceNode | null = null;
  private g: GainNode | null = null;
  private bp: BiquadFilterNode | null = null;
  private crunchG: GainNode | null = null;
  start() {
    const c = audioCtx();
    if (!c || this.src) return;
    try {
      const n = c.sampleRate * 2;
      const buf = c.createBuffer(1, n, c.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < n; i++) {
        // brown-ish noise with sparse grains (the snow's crunch)
        last = last * 0.92 + (Math.random() * 2 - 1) * 0.3;
        d[i] = last + (Math.random() < 0.004 ? (Math.random() * 2 - 1) * 0.9 : 0);
      }
      const s = c.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      bp.Q.value = 0.6;
      const g = c.createGain();
      g.gain.value = 0;
      const cg = c.createGain();
      cg.gain.value = 0;
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2600;
      s.connect(bp);
      bp.connect(g);
      g.connect(masterBus(c));
      s.connect(hp);
      hp.connect(cg);
      cg.connect(masterBus(c));
      s.start();
      this.src = s;
      this.g = g;
      this.bp = bp;
      this.crunchG = cg;
    } catch {
      /* no sound */
    }
  }
  /** speed 0 … 1, turn 0 … 1 */
  set(speed: number, turn: number) {
    const c = audioCtx();
    if (!c || !this.g || !this.bp || !this.crunchG) return;
    const v = sfxGain();
    const k = Math.min(1.4, v / 0.35);
    this.g.gain.setTargetAtTime(0.11 * speed * k, c.currentTime, 0.2);
    this.bp.frequency.setTargetAtTime(1200 + 1400 * speed, c.currentTime, 0.3);
    this.crunchG.gain.setTargetAtTime(0.09 * Math.min(1, turn * 1.6) * speed * k, c.currentTime, 0.08);
  }
  stop() {
    try {
      this.src?.stop();
    } catch {
      /* already */
    }
    [this.src, this.bp, this.g, this.crunchG].forEach((n) => n?.disconnect());
    this.src = null;
    this.g = null;
    this.bp = null;
    this.crunchG = null;
  }
}

// ═══ the show ══════════════════════════════════════════════════════════════════════════════════════════════════════

export function PlutoShow({ people, own, onClose, auto }: { people: HomePerson[]; own: ProfilePerson | null; onOpenPerson?: (id: string) => void; onClose: () => void; /** client 2026-12-08: started from a thing on the home — watch (the seat) or play (the vehicle); no picker */ auto?: ShowAuto }) {
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<Phase>('pick');
  const [mode, setMode] = useState<PlutoShowMode>(auto === 'play' ? 'sled' : 'meteor');
  const [tilt, setTilt] = useState(false);
  const [reading, setReading] = useState<ShowBook | null>(null);
  const [gen, setGen] = useState(0);
  const voice = useRef<BookVoice | null>(null);
  const beat = useRef<NightBeat | null>(null);
  const everyone = useMemo(() => {
    const list: HomePerson[] = [...people];
    // your own books too (the show opened from マイ図書館), after everyone else's
    if (own && own.works.length && !people.some((p) => p.id === own.id)) list.push({ id: own.id, name: own.name, rel: 'own', figure: own.figure, sprite: '', face: null, chibi: own.chibi ?? null, works: own.works });
    return list;
  }, [people, own]);
  // client 2026-12-08 (上空ジャンプ): the sled jumps off a ski jump into the aurora; landed on a library, its books come first
  const jump = useSkyJump({ planet: 'pluto', active: mounted && phase === 'sled' && !reading, people: everyone, continues: true, tilt });
  const books = useMemo(() => showBooks(jump.people), [jump.people]);
  const digests = useMemo(() => books.map(digestOf), [books]);
  const ownColour = colourOf(own?.works[0]);
  const stageK = useStageScale();
  const ov = Math.min(1.6, stageK);

  useEffect(() => {
    setMounted(true);
    document.body.dataset.raceCover = '1';
    const releaseMusic = holdMusic(0);
    return () => {
      delete document.body.dataset.raceCover;
      releaseMusic();
      voice.current?.stop();
      voice.current = null;
      beat.current?.stop();
      beat.current = null;
    };
  }, []);

  const leave = useCallback(() => {
    playSample('tap');
    onClose();
  }, [onClose]);

  const askTilt = async () => {
    if (tilt) return setTilt(false);
    const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
    try {
      if (DOE?.requestPermission && (await DOE.requestPermission()) !== 'granted') return;
      setTilt(true);
    } catch {
      /* refused: the finger and the keys still work */
    }
  };

  const start = () => {
    // inside the tap: the kept media elements and the audio clock are unlocked here, so the voices may sound later
    primeMedia();
    unlockAudio();
    voice.current ??= new BookVoice();
    beat.current?.stop();
    beat.current = new NightBeat(mode === 'sled' ? PLUTO_SLED_BEATS : PLUTO_METEOR_BEATS);
    playSample('confirm');
    setPhase(mode);
  };

  // the whole book over the whole screen in its maker's library; back from it, the show goes on where it was
  const openBook = useCallback((b: ShowBook) => {
    playSample('warp');
    buzz('land');
    voice.current?.hush();
    beat.current?.to(0, 0.2);
    setReading(b);
  }, []);
  const closeBook = useCallback(() => {
    beat.current?.to(1, 0.6);
    setGen((g) => g + 1);
    setReading(null);
  }, []);

  useEffect(() => {
    // audit 2026-12-07: Esc leaves the show from any screen, as ← does (not while a work is open over it: that closes first)
    if (reading) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && leave();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [reading, leave]);

  // client 2026-12-08: Bati over the show — what it can do here; the show waits while the member talks to him
  const held = useShowHeld();
  const label = phase === 'pick' ? 'ショー' : phase === 'meteor' ? '本の流れ星' : '雪原のそり';
  useShowBati(mounted && !reading ? { group: 'pluto-show', planet: 'pluto', mode: phase, label, kind: phase === 'sled' ? 'play' : 'watch', close: leave, beat: (m) => void beat.current?.swap(m), batiLift: phase === 'sled' ? 130 : 'clamp(14px, calc(100vh - 500px), 110px)' } : null);
  // client 2026-12-08 (ホームの設計): from the seat / the vehicle the chosen mode starts at once (the tap that started it
  // already unlocked the media: armShowStart); before the first paint, so the picker never shows
  const autoRan = useRef(false);
  useLayoutEffect(() => {
    if (!auto || !mounted || autoRan.current) return;
    autoRan.current = true;
    start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, mounted]);

  if (!mounted) return null;
  const paused = !!reading;
  return (
    <>
      {createPortal(
        <div
          className="fixed inset-0 z-[1002] overflow-hidden text-white select-none"
          style={{ fontFamily: MAGIC_ROUND, touchAction: 'none', visibility: paused ? 'hidden' : undefined, background: '#0b0a26' }}
          data-testid="pluto-show"
          data-phase={phase}
        >
          <BrushUi planet="pluto" className="contents">
          {phase === 'meteor' && voice.current && beat.current && <Meteor books={books} digests={digests} voice={voice.current} beat={beat.current} gen={gen} paused={paused || held} ov={ov} onRead={openBook} />}
          {phase === 'sled' && !jump.away && voice.current && beat.current && <SnowSled key={jump.rideKey} carry={jump.carry} books={books} digests={digests} voice={voice.current} beat={beat.current} gen={gen} paused={paused || held || jump.busy} colour={ownColour} ov={ov} tilt={tilt} onRead={openBook} />}

          {/* top bar */}
          <div className="absolute left-0 right-0 flex items-center justify-between gap-2 px-3" style={{ top: 'calc(env(safe-area-inset-top) + 10px)', zIndex: 8 }}>
            <ShowBack onClick={leave} testId="show-back" />
            <ShowTitle>
              <span className="hidden sm:inline">冥王星のショー ・ </span>
              {phase === 'pick' ? 'ショー' : PLUTO_SHOW_MODES.find((m) => m.id === phase)?.label}
            </ShowTitle>
            <div className="flex items-center gap-2">
              {phase === 'sled' && isDeviceOrientation() && !hoverMouse() && (
                <ShowTilt on={tilt} onPress={() => void askTilt()} />
              )}
              <SfxVolumeButton />
            </div>
          </div>

          {phase === 'pick' && (
            <div className="absolute inset-0 flex flex-col items-center overflow-y-auto px-5 pb-6 pt-[calc(env(safe-area-inset-top)+64px)] text-center" style={{ zIndex: 6 }} data-testid="show-pick">
              <img src={PLUTO_SHOW_PIC.skyWide} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-80" draggable={false} />
              <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 40%, rgba(14,10,40,.1) 0%, rgba(10,8,32,.86) 82%)' }} />
              <div style={{ zoom: ov }} className="relative my-auto flex w-full max-w-[560px] flex-col items-center gap-3 sm:gap-4">
                <div className="text-[clamp(24px,6.4vw,42px)] font-black tracking-[0.16em] [@media(max-height:480px)]:text-[22px]" style={{ fontFamily: BRUSH_FACE, fontWeight: 400, color: '#eef0ff', WebkitTextStroke: '0.03em #eef0ff', textShadow: '0 2px 6px rgba(10,8,32,.7)' }}>
                  冥王星のショー
                </div>
                <div className="text-sm text-white/85 [@media(max-height:480px)]:hidden">雪の夜に、みんなの本と出会おう</div>
                <div className="grid w-full grid-cols-2 gap-2" role="radiogroup" aria-label="あそびかた">
                  {PLUTO_SHOW_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={mode === m.id}
                      onClick={() => (playSe('tap'), setMode(m.id))}
                      className="flex flex-col overflow-hidden rounded-2xl border text-left"
                      style={{ borderColor: mode === m.id ? ownColour : 'rgba(255,255,255,.22)', background: mode === m.id ? tint(ownColour, 0.2) : 'rgba(14,10,40,.62)' }}
                      data-testid={`show-mode-${m.id}`}
                    >
                      <div className="relative aspect-[16/9] max-h-[clamp(64px,22vh,150px)] w-full overflow-hidden [@media(max-height:480px)]:max-h-[60px]">
                        <img src={m.id === 'meteor' ? PLUTO_SHOW_PIC.cardMeteor : PLUTO_SHOW_PIC.cardSled} alt="" aria-hidden className="h-full w-full object-cover" draggable={false} />
                      </div>
                      <div className="p-2.5 sm:p-3">
                        <div className="text-base font-black leading-tight" style={{ color: mode === m.id ? '#eef0ff' : '#fff' }}>
                          {m.label}
                        </div>
                        <div className="text-[11px] font-bold text-white/65">{m.sub}</div>
                        <div className="mt-1 text-[12px] leading-snug text-white/80 [@media(max-height:480px)]:line-clamp-2">{m.blurb}</div>
                      </div>
                    </button>
                  ))}
                </div>
                <InkButton breathe size="lg" onClick={start} disabled={!books.length} className="mt-2" data-testid="show-go">
                  スタート
                </InkButton>
                {!books.length && <EmptyState planet="pluto" compact />}
                {mode === 'sled' && isDeviceOrientation() && !hoverMouse() && (
                  <InkButton variant="quiet" onClick={() => void askTilt()} data-testid="show-tilt-pick">
                    {tilt ? 'かたむけ操作：オン' : 'スマホをかたむけて操作する'}
                  </InkButton>
                )}
              </div>
            </div>
          )}
          </BrushUi>
        </div>,
        document.body,
      )}
      {jump.node}
      {reading && <Place planet="pluto" work={reading.work} maker={reading.person.name} more={reading.person.works} figure={figureOf(reading.person)} trip={false} accent={colourOf(reading.work)} readNow onBack={closeBook} />}
    </>
  );
}

// ═══ shared bits ═══════════════════════════════════════════════════════════════════════════════════════════════════

/** a picture drawn once at most `max` px on its longer side */
function shrink(img: HTMLImageElement | null, max: number): HTMLCanvasElement | null {
  if (!img) return null;
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

/** a soft round light in a colour */
function glowSprite(colour: string, size = 128, core = 0.7): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, colour);
  g.addColorStop(core * 0.35, tint(colour, 0.55));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, size, size);
  return c;
}

/** a picture drawn into a box like CSS object-fit: cover */
function drawCover(x: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, l: number, t: number, w: number, h: number) {
  const k = Math.max(w / img.width, h / img.height);
  const sw = w / k;
  const sh = h / k;
  x.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, l, t, w, h);
}

/** a book's cover drawn into a box: its own picture, else a drawn cover (deep night, a gold frame, its title, its colour) */
function paintCover(x: CanvasRenderingContext2D, d: Digest, cover: HTMLImageElement | null, l: number, t: number, w: number, h: number) {
  if (cover) return drawCover(x, cover, l, t, w, h);
  const g = x.createLinearGradient(l, t, l, t + h);
  g.addColorStop(0, '#2a2470');
  g.addColorStop(1, '#120d3a');
  x.fillStyle = g;
  x.fillRect(l, t, w, h);
  x.strokeStyle = GOLD;
  x.lineWidth = Math.max(1, w * 0.03);
  x.strokeRect(l + w * 0.08, t + h * 0.06, w * 0.84, h * 0.88);
  x.fillStyle = d.colour;
  x.globalAlpha = 0.35;
  x.beginPath();
  x.arc(l + w / 2, t + h * 0.36, w * 0.2, 0, Math.PI * 2);
  x.fill();
  x.globalAlpha = 1;
  x.fillStyle = '#fff4d6';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const fs = Math.max(8, Math.min(w * 0.16, (w * 0.8) / Math.max(1, Math.min(8, d.title.length))));
  x.font = `800 ${fs}px ${MAGIC_SERIF}`;
  const t1 = d.title.length > 8 ? d.title.slice(0, 8) : d.title;
  const t2 = d.title.length > 8 ? d.title.slice(8, 15) + (d.title.length > 15 ? '…' : '') : '';
  x.fillText(t1, l + w / 2, t + h * (t2 ? 0.62 : 0.68));
  if (t2) x.fillText(t2, l + w / 2, t + h * 0.62 + fs * 1.25);
}

/** a picture made at the box's size with the cover under the frame (the frame's magenta part is see-through) */
function framedSprite(frame: HTMLImageElement | null, box: FracBox, aspect: number, d: Digest, cover: HTMLImageElement | null, H = 280): HTMLCanvasElement {
  const W = Math.round(H * aspect);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  const [bl, bt, bw, bh] = box;
  paintCover(x, d, cover, bl * W - 1, bt * H - 1, bw * W + 2, bh * H + 2);
  if (frame) x.drawImage(frame, 0, 0, W, H);
  return c;
}

/** the window's size (re-read on resize and rotation) */
function useViewport() {
  const [v, setV] = useState({ w: 390, h: 844 });
  useEffect(() => {
    const on = () => setV({ w: window.innerWidth, h: window.innerHeight });
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return v;
}

/** the local preview only (no one signed in): a cast back stands in so the rider can be seen — never in production */
const PREVIEW_BACK = process.env.NODE_ENV !== 'production' ? '/onboarding/mikie-back.webp' : null;

/** your own back view (never anyone else's), asked of /me; none: null */
async function myBack(): Promise<string | null> {
  try {
    const me = await Promise.race([getApi().me(), new Promise<null>((r) => setTimeout(() => r(null), 2500))]);
    return ownBack(me) ?? PREVIEW_BACK;
  } catch {
    return PREVIEW_BACK;
  }
}

/** where the drawn part of a picture is (alpha above a little), as pixel edges */
function alphaBox(img: HTMLImageElement): { l: number; t: number; r: number; b: number } {
  const all = { l: 0, t: 0, r: img.naturalWidth, b: img.naturalHeight };
  try {
    const k = Math.min(1, 160 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k));
    const h = Math.max(1, Math.round(img.naturalHeight * k));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true })!;
    x.drawImage(img, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data;
    let l = w;
    let r = -1;
    let t = h;
    let b = -1;
    for (let y = 0; y < h; y++)
      for (let xx = 0; xx < w; xx++)
        if (d[(y * w + xx) * 4 + 3] > 60) {
          if (xx < l) l = xx;
          if (xx > r) r = xx;
          if (y < t) t = y;
          if (y > b) b = y;
        }
    return r < 0 ? all : { l: l / k, t: t / k, r: (r + 1) / k, b: (b + 1) / k };
  } catch {
    return all;
  }
}

const SHOW_CSS = `
@keyframes psCard { from { opacity: 0; transform: translateY(12px) scale(.97) } to { opacity: 1; transform: none } }
@keyframes psFig { 0%,100% { transform: translateY(0) rotate(-2deg) } 50% { transform: translateY(-4%) rotate(2deg) } }
@keyframes psLeaf { 0% { transform: translate3d(0,0,0) rotate(0deg); opacity: 0 } 12% { opacity: 1 } 100% { transform: translate3d(var(--dx), var(--dy), 0) rotate(var(--rot)); opacity: 0 } }
@keyframes psFloat { from { opacity: 0; transform: translate(-50%, 18px) scale(.96) } to { opacity: 1; transform: translate(-50%, 0) } }
@keyframes psHint { 0%,100% { opacity: .55 } 50% { opacity: 1 } }
@keyframes psCaret { 0%,49% { opacity: 1 } 50%,100% { opacity: 0 } }
/* client 2026-12-08: the right page turns over onto its place as the book opens */
.psTurn { animation: psTurnA .9s cubic-bezier(.3,.7,.3,1) both }
@keyframes psTurnA { 0% { transform: perspective(900px) rotateY(-150deg); filter: brightness(.7) } 60% { filter: brightness(1.08) } 100% { transform: none; filter: none } }
/* audit 2: reduce motion — the slow drifting and bobbing stop (the show itself still moves) */
@media (prefers-reduced-motion: reduce) { [style*="psLeaf"],[style*="psFloat"],.psTurn { animation: none !important } }
`;

/**
 * the twinkling stars over the sky picture: drawn on the night's canvas, each breathing at its own pace (audit 2026-12-07:
 * two CSS layers of radial gradients over the whole screen took half the frame time on a desktop)
 */
const STARS = Array.from({ length: 46 }, (_, i) => ({ x: hash01(i * 3 + 1), y: hash01(i * 5 + 2) * 0.62, r: 1.2 + hash01(i * 7 + 3) * 2.2, sp: 1.2 + hash01(i * 11) * 2.2, ph: hash01(i * 13) * 6.28 }));

/** the words of an open book: the typed part and the rest kept (see-through) so the lines never jump as they are written */
const wrapCache = new Map<string, string>();
function setTyped(el: HTMLElement | null, text: string, n: number) {
  if (!el) return;
  if (el.dataset.n === String(n) && el.dataset.t === text) return;
  el.dataset.n = String(n);
  el.dataset.t = text;
  const a = el.firstElementChild as HTMLElement | null;
  const b = a?.nextElementSibling as HTMLElement | null;
  const c = b?.nextElementSibling as HTMLElement | null;
  // stage 2 polish: break chances only between phrases (never 「、」 at a line's start)
  const w = wrapCache.get(text) ?? phraseWrap(text);
  if (wrapCache.size > 200) wrapCache.clear();
  wrapCache.set(text, w);
  const at = wrappedAt(w, n);
  if (a) a.textContent = w.slice(0, at);
  if (c) c.textContent = w.slice(at);
  if (b) b.style.display = n < text.length ? '' : 'none';
}

/** a font size that fits `chars` characters in a page box (a little air), within readable bounds */
function pageFont(w: number, h: number, chars: number, lo = 11, hi = 21): number {
  // Japanese wraps anywhere, but a line break wastes the rest of its line: count each as half a line more
  const fs = Math.sqrt((w * h) / (Math.max(12, chars) * 2.5));
  return Math.max(lo, Math.min(hi, Math.floor(fs)));
}

// ═══ 本の流れ星 ═════════════════════════════════════════════════════════════════════════════════════════════════════

type MeteorArt = {
  closed: HTMLImageElement | null;
  open: HTMLImageElement | null;
  star: HTMLCanvasElement | null;
  /** each book's closed sprite (its cover in the frame), for the far books crossing the sky */
  far: HTMLCanvasElement[];
  glow: HTMLCanvasElement | null;
  flake: HTMLCanvasElement | null;
};

type Flake = { x: number; y: number; r: number; v: number; ph: number; z: number };

function Meteor({ books, digests, voice, beat, gen, paused, ov, onRead }: { books: ShowBook[]; digests: Digest[]; voice: BookVoice; beat: NightBeat; gen: number; paused: boolean; ov: number; onRead: (b: ShowBook) => void }) {
  const n = books.length;
  const vp = useViewport();
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const bookEl = useRef<HTMLDivElement | null>(null);
  const openEl = useRef<HTMLDivElement | null>(null);
  const closedEl = useRef<HTMLDivElement | null>(null);
  const wordsEl = useRef<HTMLDivElement | null>(null);
  const wordsRef = useRef<HTMLDivElement | null>(null);
  const figEl = useRef<HTMLImageElement | null>(null);
  const [ready, setReady] = useState(false);
  const [boxes, setBoxes] = useState<PlutoBoxes>(PLUTO_BOXES);
  const [cur, setCur] = useState(0);
  const [turn, setTurn] = useState(0);
  const [stage, setStage] = useState<'fly' | 'open' | 'gone'>('fly');
  const [cut, setCut] = useState<{ k: number; out: boolean } | null>(null);
  const [hint, setHint] = useState(true);
  const art = useRef<MeteorArt>({ closed: null, open: null, star: null, far: [], glow: null, flake: null });
  // stage 2 polish: the falling book's trail is Pluto's ink (components/player/PlutoInk), not a glowing streak
  const trail = useRef(new InkTrail());
  const st = useRef({ t0: performance.now() / 1000, i: 0, said: -1, read: -1, ducked: null as boolean | null, stage: 'fly' as 'fly' | 'open' | 'gone', cutOut: false, cutAt: 0, pausedAt: 0, flakes: [] as Flake[] });
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const d = digests[cur] ?? null;
  const L = meteorLayout(vp.w, vp.h, boxes.open);
  // each book's first lines, as many as its page holds at a readable size
  const room = pageRoom(L.pageW, L.pageH);
  const ex = useMemo(() => digests.map((g) => excerptOf(g.pages, room)), [digests, room]);
  const exRef = useRef(ex);
  exRef.current = ex;
  const words = ex[cur] ?? '';
  const read = readStay(words.length);

  useEffect(() => {
    void beat.start(1);
    const id = setTimeout(() => setHint(false), 7000);
    return () => {
      clearTimeout(id);
      beat.to(0, 0.3);
      setTimeout(() => beat.stop(), 700);
    };
  }, [beat]);

  // the pictures, decoded before the first frame; each book's small closed sprite made once
  useEffect(() => {
    let live = true;
    void (async () => {
      const P = PLUTO_SHOW_PIC;
      const [bx, closed, open, star, ...covers] = await Promise.all([loadBoxes(), loadDecoded(P.bookClosed), loadDecoded(P.bookOpen), loadDecoded(P.star), ...digests.map((g) => (g.cover ? loadDecoded(g.cover) : Promise.resolve(null)))]);
      if (!live) return;
      const A = art.current;
      A.closed = closed;
      A.open = open;
      A.star = shrink(star, 256);
      A.far = digests.map((g, i) => framedSprite(closed, bx.closed.cover, bx.closed.aspect, g, covers[i] ?? null, 150));
      A.glow = glowSprite('#ffe6a8');
      A.flake = glowSprite('#ffffff', 32, 0.9);
      trail.current.setArt(await loadPlutoInk());
      if (!live) return;
      setBoxes(bx);
      setReady(true);
    })();
    return () => {
      live = false;
    };
  }, [digests]);

  /** a book's turn starts now (it falls in as a shooting star) */
  const go = useCallback(
    (i: number) => {
      const s = st.current;
      s.i = i;
      s.t0 = performance.now() / 1000;
      s.said = -1;
      s.read = -1;
      s.stage = 'fly';
      s.cutOut = false;
      s.cutAt = 0;
      voice.hush();
      setCur(i);
      setTurn((k) => k + 1);
      setStage('fly');
      setCut(null);
    },
    [voice],
  );
  const skip = useCallback(
    (dir: 1 | -1) => {
      if (!n) return;
      playSample('pop', 0.5);
      setHint(false);
      go(stepOf(st.current.i, dir, n));
    },
    [go, n],
  );

  // keys: ← → skip, Enter reads the book in front
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      if (e.key === 'ArrowRight') skip(1);
      else if (e.key === 'ArrowLeft') skip(-1);
      else if (e.key === 'Enter' && books[st.current.i]) onRead(books[st.current.i]);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [skip, onRead, books]);

  // Bati: the book open in the air, ← → and reading it (the show's group)
  useShowBati({
    group: 'pluto-show',
    planet: 'pluto',
    mode: 'meteor',
    label: '本の流れ星',
    kind: 'watch',
    get now() {
      const b = books[st.current.i];
      return b ? { title: (b.work.title || '').split('\n')[0], maker: b.person.name, makerId: b.person.id } : null;
    },
    next: () => skip(1),
    prev: () => skip(-1),
    open: () => {
      const b = books[st.current.i];
      if (b) onRead(b);
    },
  });

  // back from the book: the night goes on with the next one
  useEffect(() => {
    if (gen > 0 && n) go(stepOf(st.current.i, 1, n));
  }, [gen, go, n]);

  // the frame loop: the snow, the far shooting stars, the falling book's tail on the canvas; the book itself is moved here
  useEffect(() => {
    if (!ready || !n) return;
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    let raf = 0;
    let last = performance.now();
    // the shared adaptive quality (client 2026-12-08: 「旅の重くてカタカタする部分」)
    const q = adaptiveQuality('pluto-stars', { maxPx: 1.6e6 });
    let frames = 0;
    const A = art.current;
    const s = st.current;
    const view = { W: 390, H: 844, dpr: 1 };
    const fit = () => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const dpr = q.dpr(W, H);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      Object.assign(view, { W, H, dpr });
      if (!s.flakes.length) s.flakes = Array.from({ length: 70 }, (_, i) => ({ x: hash01(i * 3) * W, y: hash01(i * 5 + 1) * H, r: 0.8 + hash01(i * 7) * 2.4, v: 14 + hash01(i * 11) * 30, ph: hash01(i) * 6.28, z: hash01(i * 13) }));
    };
    fit();
    window.addEventListener('resize', fit);

    const frame = (nowMs: number) => {
      raf = requestAnimationFrame(frame);
      const dtRaw = Math.min(0.05, (nowMs - last) / 1000);
      last = nowMs;
      if (pausedRef.current) {
        // frozen while the book is open in the library: its clock does not run
        s.t0 += dtRaw;
        return;
      }
      const dt = dtRaw;
      frames++;
      if (!document.hidden && q.tick(nowMs)) fit();
      const now = nowMs / 1000;
      const { W, H, dpr } = view;
      const g = digests[s.i];
      const text = exRef.current[s.i] ?? '';
      const rd = readStay(text.length);
      const tt = now - s.t0;
      const { phase, p } = meteorPhaseAt(tt, rd);
      const lay = meteorLayout(W, H, boxes.open);
      const pose = meteorPose(phase, p, now, lay.at);

      // the turn's moments: its name said as it slows, its first page read as it opens, the next book once it is gone
      if (phase !== 'fly' && s.said < 0) {
        s.said = now;
        voice.say(g.nameVoice);
        playSample('chime', 0.4);
      }
      if ((phase === 'read' || phase === 'close' || phase === 'leave') && s.stage === 'fly') {
        s.stage = 'open';
        setStage('open');
        setCut({ k: s.t0, out: false });
        s.cutAt = now;
        bell(0.8);
        buzz('cheer');
        trail.current.burst(pose.x * W, pose.y * H, L.h * 0.5 * pose.s);
      }
      if (phase === 'read' && s.read < 0 && p * rd > 0.6 && !voice.sounding) {
        s.read = now;
        voice.say(g.readVoice);
      }
      // audit 2: the cut-in's words pop in letter by letter (nothing wrote their progress: only 「 ever showed)
      if (wordsRef.current && s.cutAt > 0) {
        const q = (Math.round(Math.min(1, Math.max(0, (now - s.cutAt) / 1.8)) * 40) / 40).toString();
        if (wordsRef.current.dataset.said !== q) {
          wordsRef.current.dataset.said = q;
          wordsRef.current.style.setProperty('--said', q);
        }
      }
      if (s.stage === 'open' && !s.cutOut && tt > METEOR.fly + METEOR.open + METEOR.cut) {
        s.cutOut = true;
        setCut((c) => (c ? { ...c, out: true } : c));
      }
      if (phase === 'done') {
        go(stepOf(s.i, 1, n));
        return;
      }
      const duck = voice.sounding;
      if (duck !== s.ducked) {
        s.ducked = duck;
        beat.to(duck ? 0.22 : 1, duck ? 0.12 : 0.5);
      }

      // the book: moved and opened by writing its transform (no React)
      const be = bookEl.current;
      if (be) {
        be.style.transform = `translate3d(${(pose.x * W).toFixed(1)}px, ${(pose.y * H).toFixed(1)}px, 0) translate(-50%, -50%) rotate(${pose.rot.toFixed(3)}rad) scale(${pose.s.toFixed(3)})`;
        be.style.opacity = phase === 'leave' ? String(Math.max(0, 1 - p * 1.1)) : '1';
      }
      const oe = openEl.current;
      if (oe) {
        const o = pose.open;
        oe.style.opacity = String(Math.min(1, Math.max(0, o * 1.8 - 0.35)));
        oe.style.transform = `scaleX(${(0.45 + 0.55 * o).toFixed(3)})`;
      }
      const ce = closedEl.current;
      if (ce) {
        const o = pose.open;
        // the cover swings open about its spine (the book's middle once open)
        ce.style.opacity = String(Math.min(1, Math.max(0, 1 - (o - 0.35) * 2.2)));
        ce.style.transform = `translateX(${(o * 50).toFixed(1)}%) perspective(900px) rotateY(${(-o * 165).toFixed(1)}deg)`;
      }
      const fe = figEl.current;
      if (fe) fe.style.opacity = String(Math.min(1, Math.max(0, pose.open * 1.6 - 0.5)));
      if (phase === 'read' || phase === 'close') setTyped(wordsEl.current, text, typedAt(text, p * rd - 0.4));
      else if (phase === 'open') setTyped(wordsEl.current, text, 0);

      // the canvas: snow, far stars (some of them books), the falling book's tail and its star, the sparkles
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
      if (A.flake)
        for (const sr of STARS) {
          ctx.globalAlpha = 0.35 + 0.6 * (0.5 + 0.5 * Math.sin(now * sr.sp + sr.ph));
          ctx.drawImage(A.flake, sr.x * W - sr.r * 2, sr.y * H - sr.r * 2, sr.r * 4, sr.r * 4);
        }
      for (let k = 0; k < 4; k++) {
        const fs = farStar(k, now + k * 0.9, 3.6 + k * 0.7);
        if (!fs) continue;
        const x = fs.x * W;
        const y = fs.y * H;
        const len = fs.len * Math.max(W, H);
        const gr = ctx.createLinearGradient(x, y, x + len * 0.86, y - len * 0.5);
        gr.addColorStop(0, `rgba(255,236,190,${0.85 * fs.a})`);
        gr.addColorStop(1, 'rgba(255,236,190,0)');
        ctx.strokeStyle = gr;
        ctx.lineWidth = fs.book ? 3 : 1.6;
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + len * 0.86, y - len * 0.5);
        ctx.stroke();
        if (fs.book && A.far.length) {
          const spr = A.far[(k * 5 + Math.floor(now / 3.6)) % A.far.length];
          const h = Math.min(W, H) * 0.075;
          const w = h * (spr.width / spr.height);
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = fs.a;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(-0.4);
          ctx.drawImage(spr, -w / 2, -h / 2, w, h);
          ctx.restore();
          ctx.globalCompositeOperation = 'source-over';
        } else if (A.glow) {
          ctx.globalAlpha = fs.a;
          ctx.drawImage(A.glow, x - 8, y - 8, 16, 16);
        }
      }
      // the falling book's tail: a long soft streak behind it, its colour in the middle, and the star at its head
      if (pose.tail > 0.01) {
        const bx = pose.x * W;
        const by = pose.y * H;
        // it falls from the upper right and leaves to the lower left: the tail always trails up and to the right of it
        const vx = phase === 'leave' ? (lay.at[0] + 0.4) * W : (1.25 - lay.at[0]) * W;
        const vy = phase === 'leave' ? -(1.15 - lay.at[1]) * 0.85 * H : -(lay.at[1] + 0.22) * H;
        const len = Math.max(W, H) * 0.55 * pose.tail;
        const wdt = L.h * 0.5 * pose.s;
        // Pluto's ink shaken off the book as it falls (dabs laid along its path, gilt flecks dropping)
        trail.current.emit(bx, by, vx, vy, len, wdt * 0.55, pose.tail, L.h * 0.3 * pose.s);
      }
      // the open book's words lifting off its pages as flecks of pale ink and gilt (Pluto's own ink, never a glow)
      if (pose.open > 0.6 && (phase === 'read' || phase === 'open') && frames % 3 === 0) {
        // from the pages' top edge (the book's own picture runs well past its pages)
        const o = boxes.open;
        const x0 = pose.x * W + (o.left[0] - 0.5) * L.w * pose.s;
        const x1 = pose.x * W + (o.right[0] + o.right[2] - 0.5) * L.w * pose.s;
        const top = pose.y * H + (Math.min(o.left[1], o.right[1]) - 0.5) * L.h * pose.s;
        trail.current.drift(x0 + Math.random() * (x1 - x0), top - Math.random() * 8, (x1 - x0) * 0.5);
      }
      trail.current.draw(ctx, dt, 1);
      // the snow, near flakes bigger and faster
      if (A.flake) {
        for (const f of s.flakes) {
          f.y += f.v * (0.6 + f.z) * dt;
          f.x += Math.sin(now * 0.7 + f.ph) * 10 * dt - 6 * dt;
          if (f.y > H + 6) {
            f.y = -6;
            f.x = Math.random() * W;
          }
          if (f.x < -6) f.x = W + 6;
          const r = f.r * (0.7 + f.z) * 2.2;
          ctx.globalAlpha = 0.45 + f.z * 0.45;
          ctx.drawImage(A.flake, f.x - r, f.y - r, r * 2, r * 2);
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      if (frames % 10 === 0) {
        cv.dataset.phase = phase;
        cv.dataset.ink = String(trail.current.count);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
      q.dispose();
    };
  }, [ready, n, digests, boxes, voice, beat, go, L.h, L.w]);

  // swipes skip; a tap on the book reads it
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null);
  const onDown = (e: RPointerEvent) => {
    swipe.current = { x: e.clientX, y: e.clientY, t: performance.now() };
  };
  const onUp = (e: RPointerEvent) => {
    const sw = swipe.current;
    swipe.current = null;
    if (!sw) return;
    const dx = e.clientX - sw.x;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - sw.y) * 1.3) skip(dx < 0 ? 1 : -1);
  };

  const b = books[cur] ?? null;
  const ob = boxes.open;
  const cb = boxes.closed;
  const ch = closedHeight(L.h);
  const cw = ch * cb.aspect;
  const pages = (k: 'left' | 'right') => {
    const [l, t, w, h] = ob[k];
    return { left: `${l * 100}%`, top: `${t * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` } as CSSProperties;
  };
  const pw = ob.right[2] * L.w;
  const ph = ob.right[3] * L.h;
  // stage 2 polish: and never so big that a phrase must be cut (the page's padding is 6% a side of the BOOK's width —
  // CSS resolves a % padding against the containing block — so the words have pw − 12% of the book)
  const fs = Math.min(pageFont(pw * 0.86, ph * 0.84, words.length + (words.match(/\n/g)?.length ?? 0) * Math.max(4, Math.round((pw * 0.86) / 30))), phraseFitFont(words, (pw - L.w * 0.12) * 0.96));
  // the card: under the book upright, beside it on a wide screen
  // the pages' right and bottom edges on the screen (the book's frame may run past the screen's edge)
  const pagesRight = L.at[0] * vp.w + (ob.right[0] + ob.right[2] - 0.5) * L.w;
  const pagesBottom = L.at[1] * vp.h + (ob.right[1] + ob.right[3] - 0.5) * L.h;
  // stage 2 polish: beside / under the book's painted FRAME (it runs past the pages), never over it
  const frameRight = Math.max(pagesRight, L.at[0] * vp.w + L.w * 0.5);
  const frameBottom = Math.max(pagesBottom, L.at[1] * vp.h + L.h * 0.5);
  const cardStyle: CSSProperties = L.wide
    ? { left: frameRight + 14, top: L.at[1] * vp.h, transform: 'translateY(-50%)', width: Math.max(160, Math.min(320, vp.w - frameRight - 26)) }
    : frameBottom + 10 + 150 * (vp.w >= 700 ? 1.5 : 1) <= vp.h
      ? { left: '50%', top: frameBottom + 10, transform: 'translateX(-50%)', width: 'min(92vw, 420px)' }
      : { left: '50%', bottom: 'calc(env(safe-area-inset-bottom) + 10px)', transform: 'translateX(-50%)', width: 'min(92vw, 420px)' };
  return (
    <div className="absolute inset-0" data-testid="show-meteor" data-books={n} data-at={cur} data-stage={stage} onPointerDown={onDown} onPointerUp={onUp}>
      <style>{SHOW_CSS}</style>
      <img src={vp.w > vp.h * 1.05 ? PLUTO_SHOW_PIC.skyWide : PLUTO_SHOW_PIC.sky} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover" draggable={false} />
      <canvas ref={canvas} className="pointer-events-none absolute inset-0 h-full w-full" data-testid="meteor-canvas" />
      {!ready && (
        <ShowLoading text="星空を広げる準備中…" testId="show-load" z={3} />
      )}
      {ready && b && d && (
        <>
          {/* the book: closed while it falls, open in the air with its first lines; its maker sitting on it */}
          <div
            ref={bookEl}
            key={turn}
            role="button"
            tabIndex={0}
            aria-label={`${d.title}をよむ`}
            onClick={() => onRead(b)}
            className="absolute left-0 top-0 cursor-pointer"
            style={{ width: L.w, height: L.h, zIndex: 3, willChange: 'transform', transform: 'translate3d(-999px,-999px,0)' }}
            data-cut-focus=""
            data-testid="meteor-book"
          >
            <div ref={openEl} className="absolute inset-0" style={{ opacity: 0, transformOrigin: '50% 50%' }}>
              <img src={PLUTO_SHOW_PIC.bookOpen} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" draggable={false} />
              {/* the left page — client 2026-12-08 (クオリティの提案5): page 1's picture big, the title never cut (it shrinks to
                  two lines), the maker; painted paper and gold corners */}
              <div className="absolute flex flex-col items-center justify-center overflow-hidden text-center" style={{ ...pages("left"), padding: `${Math.round(ph * 0.07)}px ${Math.round(pw * 0.07)}px`, gap: Math.round(ph * 0.03), background: PAPER_BG, color: PAPER_INK, borderRadius: 4, boxShadow: 'inset -10px 0 18px -10px rgba(90,60,20,.45)' }} data-testid="meteor-left">
                <PageCorners size={L.pageW * 0.15} />
                <div className="relative w-full shrink-0 overflow-hidden rounded-[3px]" style={{ height: Math.round(ph * 0.52), width: Math.round(pw * 0.84), maxWidth: "100%", minHeight: 40, boxShadow: '0 2px 8px rgba(60,40,10,.35), 0 0 0 2px rgba(233,207,138,.9)', background: d.cover ? undefined : 'linear-gradient(#2a2470,#120d3a)' }}>
                  {d.cover ? (
                    <img src={d.cover} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
                  ) : (
                    <span className="absolute inset-[8%] flex items-center justify-center border text-center leading-tight" style={{ borderColor: GOLD, color: '#fff4d6', fontFamily: MAGIC_SERIF, fontWeight: 800, fontSize: Math.max(9, fs * 0.8) }}>
                      {d.title}
                    </span>
                  )}
                </div>
                <div className="w-full shrink-0 leading-tight" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, fontSize: Math.max(9, Math.min(fs * 0.9, (L.pageW * 0.86 * 2) / Math.max(6, d.title.length + 1), phraseFitFont(d.title, Math.min(pw, L.pageW) * 0.8, 9))), display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", letterSpacing: '0.02em', wordBreak: 'keep-all', overflowWrap: 'break-word' }} data-testid="meteor-title">
                  {phraseWrap(d.title)}
                </div>
                <div className="truncate w-full" style={{ fontSize: Math.max(10, Math.min(13, fs * 0.72)), fontWeight: 800, color: tint(d.colour === PLUTO ? '#6a5acd' : d.colour, 1) }}>
                  {b.person.name}
                </div>
              </div>
              {/* the right page: its first lines, written out */}
              <div className={`absolute flex flex-col overflow-hidden px-[6%] py-[5%]${stage === 'open' ? ' psTurn' : ''}`} style={{ ...pages('right'), background: PAPER_BG, borderRadius: 4, justifyContent: 'safe center', boxShadow: 'inset 10px 0 18px -10px rgba(90,60,20,.45)', transformOrigin: '0% 50%' }} data-testid="meteor-right">
                <PageCorners size={L.pageW * 0.15} />
                <div ref={wordsEl} className="whitespace-pre-wrap" style={{ fontFamily: MAGIC_SERIF, fontWeight: 600, fontSize: fs, lineHeight: 1.75, color: PAPER_INK, wordBreak: 'keep-all', overflowWrap: 'break-word' }} data-testid="meteor-words">
                  <span />
                  <i className="not-italic" style={{ color: d.colour === PLUTO ? '#6a5acd' : d.colour, animation: 'psCaret 1s steps(1) infinite' }}>
                    ▍
                  </i>
                  <span style={{ color: 'transparent' }}>{phraseWrap(words)}</span>
                </div>
                {!words && (
                  <div className="text-center" style={{ fontFamily: MAGIC_SERIF, fontWeight: 700, fontSize: fs, color: `${PAPER_INK}aa` }}>
                    ページをひらいてね
                  </div>
                )}
              </div>
              {/* loose pages fluttering off as it opens */}
              {stage === 'open' &&
                [0, 1, 2, 3].map((k) => (
                  <i
                    key={k}
                    aria-hidden
                    className="pointer-events-none absolute block rounded-[2px]"
                    style={{
                      left: `${30 + k * 12}%`,
                      top: '20%',
                      width: L.w * 0.09,
                      height: L.w * 0.12,
                      background: PAPER,
                      boxShadow: '0 0 10px rgba(255,236,190,.8)',
                      ['--dx' as string]: `${(k - 1.5) * L.w * 0.32}px`,
                      ['--dy' as string]: `${-L.h * (0.6 + (k % 2) * 0.3)}px`,
                      ['--rot' as string]: `${(k % 2 ? 1 : -1) * (180 + k * 40)}deg`,
                      animation: `psLeaf ${1.8 + k * 0.3}s ${k * 0.12}s ease-out both`,
                    } as CSSProperties}
                  />
                ))}
            </div>
            {/* the closed book: its cover in the frame */}
            <div ref={closedEl} className="absolute" style={{ width: cw, height: ch, left: L.w / 2 - cw / 2, top: (L.h - ch) / 2, transformOrigin: '0% 50%' }}>
              <div className="absolute overflow-hidden" style={{ left: `${cb.cover[0] * 100}%`, top: `${cb.cover[1] * 100}%`, width: `${cb.cover[2] * 100}%`, height: `${cb.cover[3] * 100}%`, background: 'linear-gradient(#2a2470,#120d3a)' }}>
                {d.cover ? (
                  <img src={d.cover} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
                ) : (
                  <span className="absolute inset-[8%] flex items-center justify-center border text-center leading-tight" style={{ borderColor: GOLD, color: '#fff4d6', fontFamily: MAGIC_SERIF, fontWeight: 800, fontSize: Math.max(10, cw * 0.1) }}>
                    {d.title}
                  </span>
                )}
              </div>
              <img src={PLUTO_SHOW_PIC.bookClosed} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" draggable={false} />
            </div>
            {/* its maker, sitting on the top edge of the open book */}
            {d.figure && (
              <img
                ref={figEl}
                src={d.figure}
                alt=""
                aria-hidden
                className="pointer-events-none absolute object-contain"
                style={{ left: `${(ob.right[0] + ob.right[2] * 0.72) * 100}%`, bottom: `${100 - ob.right[1] * 100 - 3}%`, height: L.pageH * 0.78, maxWidth: L.pageW * 0.62, translate: '-50% 0', opacity: 0, transformOrigin: '50% 100%', animation: 'psFig 3.2s ease-in-out infinite' }}
                draggable={false}
                data-cut-focus=""
                data-testid="meteor-figure"
              />
            )}
          </div>

          {/* the card: whose book, 〔よむ〕, the skips */}
          {stage === 'open' && (
            <div className="absolute" style={{ ...cardStyle, zIndex: 4 }} data-testid="meteor-card">
            <div className="flex flex-col items-center gap-2 text-center" style={{ animation: 'psCard .45s ease-out both' }}>
              <InkLine style={{ fontSize: 'calc(13px * var(--bu, 1))', whiteSpace: 'nowrap' }} testId="meteor-whose">
                {b.person.name} の本
              </InkLine>
              {/* the kit already grows with the screen (--bu): no zoom on top of it (iPad cut 〔›〕 off) */}
              <div className="flex items-center gap-2">
                <InkIconButton label="前の本" onClick={(e) => (e.stopPropagation(), skip(-1))} data-testid="meteor-prev">
                  <TurnGlyph back />
                </InkIconButton>
                <InkButton breathe strokeKey="pluto-read" onClick={(e) => (e.stopPropagation(), onRead(b))} data-testid="meteor-read">
                  よむ
                </InkButton>
                <InkIconButton label="次の本" onClick={(e) => (e.stopPropagation(), skip(1))} data-testid="meteor-next">
                  <TurnGlyph />
                </InkIconButton>
              </div>
            </div>
            </div>
          )}
          {cut && (
            <AnimeCutIn
              key={cut.k}
              out={cut.out}
              name={b.person.name}
              face={d.figure}
              colour={d.colour}
              words={`「${d.title}」`}
              wordsKey={String(cut.k)}
              wordsRef={wordsRef}
              zoom={ov}
              style={{ top: 'calc(env(safe-area-inset-top) + 64px)', left: 0, zIndex: 6 }}
              testId="meteor-cut"
            />
          )}
          {hint && (
            <div className="pointer-events-none absolute left-0 right-0 px-4 text-center" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 14px)', zIndex: 5 }}>
              <span className="inline-block" style={{ animation: 'psHint 2.4s ease-in-out infinite' }}>
                <InkLine style={{ fontSize: 'calc(13px * var(--bu, 1))', whiteSpace: 'nowrap' }} testId="meteor-hint">
                  {hoverMouse() ? '本をクリックでよむ ・ ← → でほかの本' : '本をタップでよむ ・ 左右でほかの本'}
                </InkLine>
              </span>
            </div>
          )}
        </>
      )}
      {ready && !n && <div className="absolute inset-0 flex items-center justify-center px-4"><EmptyState planet="pluto" /></div>}
      <span hidden data-testid="meteor-read-s">{read.toFixed(1)}</span>
    </div>
  );
}

// ═══ 雪原のそり ═════════════════════════════════════════════════════════════════════════════════════════════════════

type SledArt = {
  sky: HTMLImageElement | null;
  skyWide: HTMLImageElement | null;
  trees: (HTMLCanvasElement | null)[];
  posts: HTMLCanvasElement[];
  rider: HTMLCanvasElement | null;
  glow: HTMLCanvasElement | null;
  warm: HTMLCanvasElement | null;
  flake: HTMLCanvasElement | null;
};

/**
 * you in your sled seen from BEHIND: your own back view (lib/talk/ownBack: the painted back, else your look as a dark
 * figure) sitting in it — its lower part hidden behind the sled's backrest, the sled drawn over it. No back: the sled alone.
 */
function riderOf(sled: HTMLImageElement | null, back: HTMLImageElement | null, dark: boolean, backTop: number): HTMLCanvasElement {
  const W = 560;
  const H = 720;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  let sx = 0;
  let sy = H * 0.5;
  let sw = W;
  let sh = H * 0.5;
  if (sled) {
    const bb = alphaBox(sled);
    const k = (W * 0.96) / Math.max(1, bb.r - bb.l);
    sw = sled.naturalWidth * k;
    sh = sled.naturalHeight * k;
    sx = W / 2 - ((bb.l + bb.r) / 2) * k;
    sy = H - bb.b * k;
  }
  // the seat: the backrest's top line on the sled picture; the sled whole behind the rider first
  const seatY = sy + sh * backTop;
  if (sled) x.drawImage(sled, sx, sy, sw, sh);
  if (back && back.naturalWidth) {
    const bx = alphaBox(back);
    // the back view's hips sit a little under the backrest's top: about the upper 62% of it shows
    const fh = Math.min(sh * 0.95, (seatY / 0.66) * 0.98);
    const k = fh / Math.max(1, bx.b - bx.t);
    const dw = back.naturalWidth * k;
    const dh = back.naturalHeight * k;
    const dx = W / 2 - ((bx.l + bx.r) / 2) * k;
    const top = seatY - fh * 0.64;
    const dy = top - bx.t * k;
    if (dark) {
      const f = document.createElement('canvas');
      f.width = W;
      f.height = H;
      const fx = f.getContext('2d')!;
      fx.drawImage(back, dx, dy, dw, dh);
      fx.globalCompositeOperation = 'source-atop';
      const g = fx.createLinearGradient(0, dy, 0, dy + dh);
      g.addColorStop(0, '#3a3270');
      g.addColorStop(1, '#16123a');
      fx.fillStyle = g;
      fx.fillRect(0, 0, W, H);
      x.drawImage(f, 0, 0);
    } else x.drawImage(back, dx, dy, dw, dh);
  }
  if (sled) {
    // only the backrest (below its top edge) in front of the rider: the seat and the runners' tips stay behind them
    x.save();
    x.beginPath();
    x.rect(0, seatY, W, H - seatY);
    x.clip();
    x.drawImage(sled, sx, sy, sw, sh);
    x.restore();
  }
  return c;
}

/**
 * client 2026-12-11: the maker no longer stands beside the post (two things side by side — which one do I ride to?). Their
 * face sits in a gold-rimmed medallion on the post's own pillar, under the book: one object, one target, the post's line.
 */
const REDUCED_MOTION = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const MEDALLION = { x: 0.5, y: 0.6, r: 0.17 } as const;
function postWithMaker(post: HTMLCanvasElement, fig: HTMLImageElement | null): HTMLCanvasElement {
  if (!fig || !fig.naturalWidth) return post;
  const W = post.width;
  const H = post.height;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  x.drawImage(post, 0, 0);
  const cx = MEDALLION.x * W;
  const cy = MEDALLION.y * H;
  const r = MEDALLION.r * W;
  // a soft shadow under the medallion, on the wood
  x.save();
  x.shadowColor = 'rgba(10,6,30,.6)';
  x.shadowBlur = r * 0.35;
  x.shadowOffsetY = r * 0.08;
  x.beginPath();
  x.arc(cx, cy, r, 0, Math.PI * 2);
  x.fillStyle = '#16123f';
  x.fill();
  x.restore();
  // the face, cut from the top of the figure (head and shoulders)
  const nw = fig.naturalWidth;
  const nh = fig.naturalHeight;
  const side = Math.min(nw, nh) * 0.62;
  x.save();
  x.beginPath();
  x.arc(cx, cy, r * 0.86, 0, Math.PI * 2);
  x.clip();
  const bg = x.createRadialGradient(cx, cy - r * 0.3, r * 0.1, cx, cy, r);
  bg.addColorStop(0, '#3c4aa8');
  bg.addColorStop(1, '#141048');
  x.fillStyle = bg;
  x.fillRect(cx - r, cy - r, r * 2, r * 2);
  x.drawImage(fig, (nw - side) / 2, nh * 0.02, side, side, cx - r * 0.86, cy - r * 0.86, r * 1.72, r * 1.72);
  x.restore();
  // the gold rim (deep amber to champagne) and a fine engraved line inside it
  const g = x.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  g.addColorStop(0, '#fff1c4');
  g.addColorStop(0.35, '#e9c46f');
  g.addColorStop(0.7, '#a8742a');
  g.addColorStop(1, '#f6dc93');
  x.lineWidth = r * 0.16;
  x.strokeStyle = g;
  x.beginPath();
  x.arc(cx, cy, r * 0.93, 0, Math.PI * 2);
  x.stroke();
  x.lineWidth = Math.max(1, r * 0.03);
  x.strokeStyle = 'rgba(60,36,8,.7)';
  x.beginPath();
  x.arc(cx, cy, r * 0.85, 0, Math.PI * 2);
  x.stroke();
  // a little snow cap on the rim, so it belongs to the snowy post
  x.fillStyle = 'rgba(244,246,255,.92)';
  x.beginPath();
  x.ellipse(cx - r * 0.15, cy - r * 0.95, r * 0.5, r * 0.13, -0.08, 0, Math.PI * 2);
  x.fill();
  return c;
}

function SnowSled({
  books,
  digests,
  voice,
  beat,
  gen,
  paused,
  colour,
  ov,
  tilt,
  onRead,
  carry,
}: {
  books: ShowBook[];
  digests: Digest[];
  voice: BookVoice;
  beat: NightBeat;
  gen: number;
  paused: boolean;
  colour: string;
  ov: number;
  tilt: boolean;
  onRead: (b: ShowBook) => void;
  /** client 2026-12-08 (着地したら旅の続き): kept across a sky jump's landing (where you were; the beat plays on) */
  carry?: { current: Record<string, unknown> };
}) {
  const n = books.length;
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const wordsEl = useRef<HTMLDivElement | null>(null);
  const [ready, setReady] = useState(false);
  const [hint, setHint] = useState(true);
  const [up, setUp] = useState<{ k: number; i: number; out: boolean } | null>(null);
  // landed from a sky jump: back where you were across, the books you had met still counted
  const kept0 = carried<{ x: number; h: number; met: number } | null>(carry?.current, 'plutoSled', null);
  const [met, setMet] = useState(kept0?.met ?? 0);
  const metRef = useRef(met);
  metRef.current = met;
  const art = useRef<SledArt>({ sky: null, skyWide: null, trees: [], posts: [], rider: null, glow: null, warm: null, flake: null });
  // stage 2 polish: Pluto's ink — a book met in the snow throws up ink and gilt; the runners write a little ink in the spray
  const ink = useRef(new InkTrail(null, 110));
  const input = useRef({ drag: null as null | { x: number; y: number; t: number }, keys: { l: false, r: false, brake: false }, tilt: 0 });
  const st = useRef({ s: { x: kept0?.x ?? 0, h: kept0?.h ?? 0, z: 0 } as Sled, upAt: -1e9, upI: -1, upLen: 0, readAt: -1, ducked: null as boolean | null, lastH: 0, flakes: [] as Flake[], puffs: [] as { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number }[] });
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const hiss = useRef<SnowHiss | null>(null);

  useEffect(() => {
    void beat.start(0.9);
    saveOnHandoff(carry?.current, 'plutoSled', () => {
      if (carry) carry.current.plutoSled = { x: st.current.s.x, h: st.current.s.h, met: metRef.current };
    });
    hiss.current = new SnowHiss();
    hiss.current.start();
    const id = setTimeout(() => setHint(false), 7000);
    return () => {
      clearTimeout(id);
      // a sky jump's landing hands the sled over to its next mount: the beat plays on, where you were is saved
      if (carry) {
        carry.current.plutoSled = { x: st.current.s.x, h: st.current.s.h, met: metRef.current };
        if (isHandoff(carry.current)) {
          hiss.current?.stop();
          hiss.current = null;
          return;
        }
      }
      beat.to(0, 0.3);
      setTimeout(() => beat.stop(), 700);
      hiss.current?.stop();
      hiss.current = null;
    };
  }, [beat]);

  // the pictures, decoded before the first frame; the posts (each with its book's cover) and the rider drawn once
  useEffect(() => {
    let live = true;
    void (async () => {
      const P = PLUTO_SHOW_PIC;
      const [bx, sky, skyWide, sled, post, me, ...rest] = await Promise.all([
        loadBoxes(),
        loadDecoded(P.aurora),
        loadDecoded(P.auroraWide),
        loadDecoded(P.sled),
        loadDecoded(P.post),
        myBack().then(async (b) => ({ b, img: b ? await loadDecoded(b) : null })),
        ...P.pines.map((u) => loadDecoded(u)),
        loadDecoded(P.drift),
        loadDecoded(P.snowman),
        ...digests.map((g) => (g.cover ? loadDecoded(g.cover) : Promise.resolve(null))),
        ...digests.map((g) => (g.figure ? loadDecoded(g.figure) : Promise.resolve(null))),
      ]);
      if (!live) return;
      const A = art.current;
      const nt = P.pines.length + 2;
      A.sky = sky;
      A.skyWide = skyWide;
      A.trees = rest.slice(0, nt).map((u) => shrink(u, 520));
      const covers = rest.slice(nt, nt + digests.length);
      const figs = rest.slice(nt + digests.length);
      A.posts = digests.map((g, i) => postWithMaker(framedSprite(post, bx.post.cover, bx.post.aspect, g, covers[i] ?? null, 420), figs[i] ?? null));
      A.rider = riderOf(sled, me.img, isSilhouette(me.b), bx.sled.backTop);
      A.glow = glowSprite(colour);
      A.warm = glowSprite('#ffd38a');
      A.flake = glowSprite('#ffffff', 32, 0.9);
      ink.current.setArt(await loadPlutoInk(colour));
      if (!live) return;
      setReady(true);
    })();
    return () => {
      live = false;
    };
  }, [digests, colour]);

  // tilt: the shared gravity steering, roll only
  useEffect(() => {
    if (!tilt) return;
    const roll = new TiltSteer();
    const on = (e: DeviceOrientationEvent) => {
      input.current.tilt = roll.feed(performance.now() / 1000, e.beta, e.gamma, screenAngleNow());
    };
    window.addEventListener('deviceorientation', on);
    return () => {
      window.removeEventListener('deviceorientation', on);
      input.current.tilt = 0;
    };
  }, [tilt]);

  /** a book's words float up (the sled slows): its name said, its first page read */
  const rise = useCallback(
    (i: number) => {
      const s = st.current;
      const now = performance.now() / 1000;
      s.upAt = now;
      s.upI = i;
      s.readAt = -1;
      s.upLen = readStay(digests[i].excerpt.length) + 1.5;
      bell(0.9);
      buzz('cheer');
      voice.say(digests[i].nameVoice);
      setMet((m) => m + 1);
      storyPlay('pick'); // first visit (Pluto): the story counts the books met on the sled (nobody listens outside it)
      setUp({ k: now, i, out: false });
      setHint(false);
    },
    [digests, voice],
  );
  const sink = useCallback(() => {
    const s = st.current;
    s.upAt = -1e9;
    s.upI = -1;
    voice.hush();
    setUp((u) => (u ? { ...u, out: true } : u));
    setTimeout(() => setUp((u) => (u && u.out ? null : u)), 450);
  }, [voice]);

  // keys: ← → steer, ↓ brake, Enter reads the book whose words are up
  useEffect(() => {
    const k = input.current.keys;
    const set = (e: KeyboardEvent, v: boolean) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') k.l = v;
      else if (e.key === 'ArrowRight' || e.key === 'd') k.r = v;
      else if (e.key === 'ArrowDown' || e.key === 's') k.brake = v;
      else if (e.key === 'Enter' && v) {
        const i = st.current.upI;
        if (i >= 0 && !pausedRef.current) onRead(books[i]);
      } else return;
      e.preventDefault();
    };
    const dn = (e: KeyboardEvent) => set(e, true);
    const upk = (e: KeyboardEvent) => set(e, false);
    window.addEventListener('keydown', dn);
    window.addEventListener('keyup', upk);
    return () => {
      window.removeEventListener('keydown', dn);
      window.removeEventListener('keyup', upk);
    };
  }, [books, onRead]);

  // Bati: the book whose words are up can be read from him too
  useShowBati({
    group: 'pluto-show',
    planet: 'pluto',
    mode: 'sled',
    label: '雪原のそり',
    kind: 'play',
    get now() {
      const b = st.current.upI >= 0 ? books[st.current.upI] : null;
      return b ? { title: (b.work.title || '').split('\n')[0], maker: b.person.name, makerId: b.person.id } : null;
    },
    open: () => {
      const i = st.current.upI;
      if (i >= 0) onRead(books[i]);
    },
    batiLift: 130,
  });

  // back from the book: its words go and the ride goes on
  useEffect(() => {
    if (gen > 0) sink();
  }, [gen, sink]);

  // the frame loop
  useEffect(() => {
    if (!ready) return;
    const cv = canvas.current;
    const ctx = cv?.getContext('2d', { alpha: false });
    if (!cv || !ctx) return;
    let raf = 0;
    let last = performance.now();
    const t0 = last;
    // the shared adaptive quality (client 2026-12-08: 「旅の重くてカタカタする部分」)
    const q = adaptiveQuality('pluto-sled', { maxPx: 2.2e6 });
    let frames = 0;
    let speedK = 0;
    const A = art.current;
    const s = st.current;
    const pre = { bg: null as HTMLCanvasElement | null, bgW: 0, bgH: 0 };
    const view = { W: 390, H: 844, dpr: 1 };
    function prescale(W: number, H: number, dpr: number) {
      const sky = W > H * 1.05 ? (A.skyWide ?? A.sky) : (A.sky ?? A.skyWide);
      if (!sky) return;
      const k = Math.max((W * 1.08) / sky.naturalWidth, H / sky.naturalHeight);
      const sw = sky.naturalWidth * k;
      const sh = sky.naturalHeight * k;
      const o = document.createElement('canvas');
      o.width = Math.round(sw * dpr);
      o.height = Math.round(sh * dpr);
      o.getContext('2d', { alpha: false })!.drawImage(sky, 0, 0, o.width, o.height);
      Object.assign(pre, { bg: o, bgW: sw, bgH: sh });
    }
    const fit = () => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const dpr = q.dpr(W, H);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      Object.assign(view, { W, H, dpr });
      prescale(W, H, dpr);
      if (!s.flakes.length) s.flakes = Array.from({ length: 80 }, (_, i) => ({ x: hash01(i * 3) * W, y: hash01(i * 5 + 1) * H, r: 0.8 + hash01(i * 7) * 2.4, v: 18 + hash01(i * 11) * 36, ph: hash01(i) * 6.28, z: hash01(i * 13) }));
    };
    fit();
    window.addEventListener('resize', fit);

    const frame = (nowMs: number) => {
      raf = requestAnimationFrame(frame);
      if (pausedRef.current) {
        last = nowMs;
        hiss.current?.set(0, 0);
        return;
      }
      const dt = Math.min(0.05, (nowMs - last) / 1000);
      frames++;
      if (!document.hidden && q.tick(nowMs)) fit();
      last = nowMs;
      const t = (nowMs - t0) / 1000;
      const now = nowMs / 1000;
      const { W, H, dpr } = view;
      const inp = input.current;
      const upNow = s.upI >= 0;

      // steering: drag (where the finger is across), else keys, else tilt
      let steer = 0;
      if (inp.drag) steer = dragSteer(inp.drag.x, W);
      else if (inp.keys.l || inp.keys.r) steer = (inp.keys.r ? 1 : 0) - (inp.keys.l ? 1 : 0);
      else steer = inp.tilt;
      // the speed: eases up from a stop, slows while a book's words are up (or the brake is held)
      const want = upNow || inp.keys.brake ? SLED.slow : 1;
      speedK += (want - speedK) * (1 - Math.exp(-(want < speedK ? 2.6 : 0.7) * dt));
      const prevZ = s.s.z;
      const sl = stepSled(s.s, steer, dt, SLED.speed * speedK);
      const turnRate = Math.abs(sl.h - s.lastH) / Math.max(0.001, dt);
      s.lastH = sl.h;
      s.s = sl;
      hiss.current?.set(Math.min(1, speedK), Math.min(1, turnRate * 0.6));
      const camX = sl.x * 0.55;
      const camZ = sl.z - SLED.camBack;
      const xk = sledXScale(W, H);

      if (n) {
        for (const p of postsIn(prevZ - 0.01, sl.z + 0.01, n))
          if (passedNear(prevZ, sl, p)) {
            rise(p.book);
            const at = sledProject(p.x, 0.4, Math.max(0.6, p.z - camZ), camX, W, H);
            if (at) ink.current.burst(at.sx, at.sy, Math.min(W, H) * 0.16, 18);
          }
        if (upNow && s.readAt < 0 && now - s.upAt > 1.4 && !voice.sounding) {
          s.readAt = now;
          voice.say(digests[s.upI].readVoice);
        }
        if (upNow) setTyped(wordsEl.current, digests[s.upI].excerpt, typedAt(digests[s.upI].excerpt, now - s.upAt - 0.6, 15));
        if (upNow && now - s.upAt > s.upLen && !voice.sounding) sink();
        if (frames % 8 === 0) {
          const ahead = postAhead(sl.z, n, 40);
          cv.dataset.me = `${sl.x.toFixed(2)},${sl.z.toFixed(1)}`;
          cv.dataset.post = ahead ? `${ahead.x.toFixed(2)},${ahead.z}` : '';
        }
      }
      const duck = voice.sounding;
      if (duck !== s.ducked) {
        s.ducked = duck;
        beat.to(duck ? 0.22 : 1, duck ? 0.12 : 0.5);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      const horizon = H * SLED.horizon;
      // the sky and its snowfield: its horizon on ours, sliding a little against your turn
      if (pre.bg) {
        const bx = Math.round(((W - pre.bgW) / 2 - camX * W * 0.03) * dpr) / dpr;
        const by = Math.round((horizon - pre.bgH * 0.5) * dpr) / dpr;
        ctx.drawImage(pre.bg, bx, Math.min(0, by), pre.bgW, pre.bgH);
      } else {
        ctx.fillStyle = '#2a2560';
        ctx.fillRect(0, 0, W, H);
      }
      // the snow's sparkle rushing towards you
      if (A.flake) {
        ctx.globalCompositeOperation = 'source-over';
        const g = 1.6;
        for (let i = Math.floor(camZ / g); i * g < camZ + 26; i++) {
          const dz = i * g - camZ;
          if (dz < 0.5) continue;
          for (let j = 0; j < 3; j++) {
            const hx = (hash01(i * 3 + j + 900) - 0.5) * 6;
            const p = sledProject(hx, 0, dz, camX, W, H);
            if (!p) continue;
            const tw = 0.5 + 0.5 * Math.sin(t * 6 + i * 1.7 + j);
            const r = Math.max(1, 0.05 * p.s) * (0.6 + tw);
            ctx.globalAlpha = 0.65 * Math.min(1, (26 - dz) / 8) * tw;
            ctx.drawImage(A.flake, p.sx - r, p.sy - r * 0.6, r * 2, r * 1.2);
          }
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }

      // what stands in the snow, far to near
      type Item = { dz: number; draw: () => void };
      const items: Item[] = [];
      const z0 = camZ + 0.5;
      const z1 = camZ + SLED.far;
      const fadeOf = (dz: number) => Math.min(1, Math.max(0, (SLED.far - dz) / 10));
      for (const tr of treesIn(z0, z1)) {
        const img = A.trees[tr.pic];
        if (!img) continue;
        const dz = tr.z - camZ;
        items.push({
          dz,
          draw: () => {
            const p = sledProject(tr.side * (1.25 + tr.out * 0.7), 0, dz, camX, W, H);
            if (!p) return;
            const h = tr.size * p.s * 0.9;
            const w = h * (img.width / img.height);
            if (h < 4 || p.sx + w / 2 < 0 || p.sx - w / 2 > W) return;
            ctx.globalAlpha = fadeOf(dz) * Math.min(1, (dz - 0.5) / 1.4);
            ctx.drawImage(img, p.sx - w / 2, p.sy - h * 0.94, w, h);
          },
        });
      }
      // client 2026-12-11: the post to ride to next breathes a gold ring (its medallion and the snow at its foot)
      const target = n && !upNow ? postAhead(sl.z, n, 40) : null;
      const calmMotion = REDUCED_MOTION();
      for (const po of n ? postsIn(z0, z1, n) : []) {
        const spr = A.posts[po.book];
        const dz = po.z - camZ;
        items.push({
          dz,
          draw: () => {
            const p = sledProject(po.x, 0, dz, camX, W, H);
            if (!p || !spr) return;
            const fade = fadeOf(dz) * (dz < 1 ? Math.max(0, dz) : 1);
            // audit 2026-12-07: a far post was a speck until close — far ones are drawn up to ~1.8× (a gentle cheat on the
            // perspective; near ones stay true), so the next book is seen coming from a way off
            const h = 1.25 * p.s * (1 + 0.8 * Math.min(1, Math.max(0, (dz - 3) / 18)));
            const w = h * (spr.width / spr.height);
            if (p.sx + w * 2 < 0 || p.sx - w * 2 > W) return;
            // its warm lantern light on the snow and around it
            if (A.warm) {
              ctx.globalCompositeOperation = 'source-over';
              ctx.globalAlpha = fade * (0.42 + 0.08 * Math.sin(t * 3 + po.n));
              ctx.drawImage(A.warm, p.sx - w * 1.6, p.sy - h * 0.9, w * 3.2, h * 1.3);
              ctx.globalCompositeOperation = 'source-over';
            }
            ctx.globalAlpha = fade;
            ctx.drawImage(spr, p.sx - w / 2, p.sy - h * 0.97, w, h);
            if (target && target.n === po.n && dz > 0.5) {
              const beat = calmMotion ? 0.6 : 0.5 + 0.5 * Math.sin(t * 3.2);
              const mx = p.sx - w / 2 + MEDALLION.x * w;
              const my = p.sy - h * 0.97 + MEDALLION.y * h;
              const mr = MEDALLION.r * w;
              ctx.globalAlpha = fade * (0.35 + 0.45 * beat);
              ctx.strokeStyle = '#f6dc93';
              ctx.lineWidth = Math.max(1.2, mr * 0.12);
              ctx.beginPath();
              ctx.arc(mx, my, mr * (1.08 + 0.12 * beat), 0, Math.PI * 2);
              ctx.stroke();
              ctx.globalAlpha = fade * (0.25 + 0.3 * beat);
              ctx.lineWidth = Math.max(1, w * 0.03);
              ctx.beginPath();
              ctx.ellipse(p.sx, p.sy - h * 0.02, w * (0.55 + 0.08 * beat), w * (0.14 + 0.02 * beat), 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.globalAlpha = fade;
            }
          },
        });
      }
      items.sort((p, q) => q.dz - p.dz);
      for (const it of items) it.draw();
      ctx.globalAlpha = 1;

      // the next post, when it is off your line: a soft glow at the bottom edge on its side
      if (n && !upNow) {
        const nx = postAhead(sl.z, n, 30);
        if (nx && A.warm) {
          const lean = postLean(sl, nx);
          if (Math.abs(lean) > 0.35) {
            const a = Math.min(1, (30 - (nx.z - sl.z)) / 12) * (Math.abs(lean) - 0.35) * 1.6;
            const x = lean > 0 ? W - 4 : 4;
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = Math.max(0, Math.min(0.75, a)) * (0.7 + 0.3 * Math.sin(t * 4));
            ctx.drawImage(A.warm, x - 70, H * 0.62 - 70, 140, 140);
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = Math.max(0, Math.min(0.9, a));
            ctx.fillStyle = '#fff1d0';
            ctx.beginPath();
            const ax = lean > 0 ? W - 14 : 14;
            const d = lean > 0 ? 1 : -1;
            ctx.moveTo(ax, H * 0.62);
            ctx.lineTo(ax - d * 14, H * 0.62 - 11);
            ctx.lineTo(ax - d * 14, H * 0.62 + 11);
            ctx.closePath();
            ctx.fill();
          }
        }
      }

      // you: your back in your sled, low on the screen, leaning into the turn; snow thrown off the runners
      {
        const p = sledProject(sl.x, 0, SLED.camBack, camX, W, H)!;
        const h = Math.min(H * 0.3, W * 0.5);
        const w = h * (560 / 720);
        const y = Math.min(H - h * 0.02, H * 0.985) + Math.sin(t * 3.1) * h * 0.006;
        const lean = sledLean(sl.h);
        // snow spray off the runners, thrown out of the turn
        if (A.flake && speedK > 0.15 && frames % 2 === 0) {
          for (let k = 0; k < 2; k++)
            s.puffs.push({ x: p.sx + (k ? 1 : -1) * w * 0.32, y: y - h * 0.04, vx: -lean * 260 * (0.5 + Math.random()) + (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 60 * speedK, life: 0, max: 0.5 + Math.random() * 0.4, r: 3 + Math.random() * 5 });
          // carving a turn writes a little ink into the spray, thrown out of the turn
          if (Math.abs(lean) > 0.08) ink.current.emit(p.sx + (lean > 0 ? -1 : 1) * w * 0.3, y - h * 0.05, lean > 0 ? -1 : 1, -0.4, w * 0.6, w * 0.2, Math.min(1, Math.abs(lean) * 3) * 0.6);
        }
        if (A.flake && s.puffs.length) {
          ctx.globalCompositeOperation = 'source-over';
          for (const pf of s.puffs) {
            pf.life += dt;
            pf.x += pf.vx * dt;
            pf.y += pf.vy * dt;
            pf.vy += 160 * dt;
            const a = Math.max(0, 1 - pf.life / pf.max);
            const r = pf.r * (1 + pf.life * 2);
            ctx.globalAlpha = a * 0.7;
            ctx.drawImage(A.flake, pf.x - r, pf.y - r, r * 2, r * 2);
          }
          s.puffs = s.puffs.filter((pf) => pf.life < pf.max);
          ctx.globalCompositeOperation = 'source-over';
        }
        // stage 2 polish: the sled sits on a soft night-ink shadow in the snow (no glowing ring under it)
        ctx.globalAlpha = 0.32;
        ctx.fillStyle = '#2e2a5e';
        ctx.beginPath();
        ctx.ellipse(p.sx, y, w * 0.62, h * 0.07, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        if (A.rider) {
          ctx.save();
          ctx.translate(p.sx, y);
          ctx.rotate(lean);
          ctx.drawImage(A.rider, -w / 2, -h, w, h);
          ctx.restore();
        }
      }

      ink.current.draw(ctx, dt, 1);
      // the falling snow, near flakes bigger and faster, drifting against the turn
      if (A.flake) {
        ctx.globalCompositeOperation = 'source-over';
        for (const f of s.flakes) {
          f.y += f.v * (0.6 + f.z) * dt * (0.7 + speedK * 0.5);
          f.x += (Math.sin(now * 0.7 + f.ph) * 10 - sl.h * 90 * f.z) * dt;
          if (f.y > H + 6) {
            f.y = -6;
            f.x = Math.random() * W;
          }
          if (f.x < -6) f.x = W + 6;
          else if (f.x > W + 6) f.x = -6;
          const r = f.r * (0.7 + f.z) * 2.2;
          ctx.globalAlpha = 0.4 + f.z * 0.45;
          ctx.drawImage(A.flake, f.x - r, f.y - r, r * 2, r * 2);
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
      q.dispose();
    };
  }, [ready, n, digests, voice, rise, sink, beat]);

  const onDown = (e: RPointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    input.current.drag = { x: e.clientX, y: e.clientY, t: performance.now() };
    setHint(false);
  };
  const onMove = (e: RPointerEvent) => {
    const d = input.current.drag;
    if (d) {
      d.x = e.clientX;
      d.y = e.clientY;
    }
  };
  const onUp = () => {
    input.current.drag = null;
  };

  // a short wide screen (a phone sideways): the words beside the ride, not over it
  const vpS = useViewport();
  const sideCard = vpS.w > vpS.h * 1.25 && vpS.h < 620;
  const narrowCard = !sideCard && vpS.w < 600;
  const ub = up ? books[up.i] : null;
  const ud = up ? digests[up.i] : null;
  return (
    <div className="absolute inset-0" data-testid="show-sled" data-books={n} data-met={met}>
      <style>{SHOW_CSS}</style>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} data-testid="sled-canvas" />
      {!ready && (
        <ShowLoading text="そりを出す準備中…" testId="show-load" z={3} />
      )}
      {ready && hint && (
        <div className="pointer-events-none absolute left-0 right-0 px-4 text-center" style={{ top: 'calc(env(safe-area-inset-top) + 66px)', zIndex: 4 }}>
          <InkLine style={{ fontSize: 'calc(13px * var(--bu, 1))', whiteSpace: 'nowrap' }} testId="sled-hint">
            {hoverMouse() ? '← → で曲がる ・ ランタンの本のそばへ' : '指の方へ曲がる ・ ランタンの本のそばへ'}
          </InkLine>
        </div>
      )}
      {/* a book's words floating up out of the snow: its cover, whose, its title, its first lines; the sled glides slowly under it */}
      {up && ub && ud && (
        <div
          key={up.k}
          className={`absolute ${sideCard ? 'w-[min(46vw,420px)]' : narrowCard ? '' : 'left-1/2 w-[min(92vw,460px)]'}`}
          // stage 2 polish: on a phone the card leaves the right edge to 〔上空へ〕 (it sat under the card on an iPhone SE)
          style={{ ...(sideCard ? { right: 'calc(env(safe-area-inset-right) + 12px)', top: 'calc(env(safe-area-inset-top) + 60px)', maxHeight: 'calc(100% - 72px)', overflowY: 'auto' } : narrowCard ? { left: 'calc(env(safe-area-inset-left) + 10px)', right: 'calc(env(safe-area-inset-right) + 78px)', top: 'calc(env(safe-area-inset-top) + 62px)' } : { top: 'calc(env(safe-area-inset-top) + 66px)' }), zIndex: 5, animation: up.out ? undefined : sideCard || narrowCard ? 'psCard .5s ease-out both' : 'psFloat .5s ease-out both', opacity: up.out ? 0 : 1, transform: sideCard || narrowCard ? undefined : 'translateX(-50%)', transition: 'opacity .4s' }}
          data-testid="sled-card"
        >
          <InkPanel>
          <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <div className="relative shrink-0 overflow-hidden rounded-[4px]" style={{ height: 'calc(68px * var(--bu, 1))', width: 'calc(51px * var(--bu, 1))', background: 'linear-gradient(#2a2470,#120d3a)', border: `1.5px solid ${GOLD}` }}>
              {ud.cover ? (
                <img src={ud.cover} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
              ) : (
                <span className="absolute inset-1 flex items-center justify-center text-center text-[9px] font-black leading-tight text-amber-100" style={{ fontFamily: MAGIC_SERIF }}>
                  {ud.title}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-black tracking-widest" style={{ fontSize: 'calc(12px * var(--bu, 1))', color: tint(ud.colour, 1) }}>
                {ub.person.name} の本
              </div>
              <div className="line-clamp-2 font-black leading-snug" style={{ fontSize: 'calc(16px * var(--bu, 1))', fontFamily: MAGIC_SERIF, wordBreak: 'keep-all', overflowWrap: 'break-word' }} data-testid="sled-title">
                {phraseWrap(ud.title)}
              </div>
            </div>
          </div>
          {ud.excerpt && (
            <div className="rounded-xl px-3 py-2" style={{ background: PAPER }}>
              <div ref={wordsEl} className="whitespace-pre-wrap" style={{ fontSize: 'calc(15px * var(--bu, 1))', fontFamily: MAGIC_SERIF, fontWeight: 600, lineHeight: 1.75, color: PAPER_INK, wordBreak: 'keep-all', overflowWrap: 'break-word' }} data-testid="sled-words">
                <span />
                <i className="not-italic" style={{ color: '#6a5acd', animation: 'psCaret 1s steps(1) infinite' }}>
                  ▍
                </i>
                <span style={{ color: 'transparent' }}>{phraseWrap(ud.excerpt)}</span>
              </div>
            </div>
          )}
          <div className="flex justify-center gap-2 pt-1">
            <InkButton breathe strokeKey="pluto-read" onClick={() => onRead(ub)} data-testid="sled-read">
              よむ
            </InkButton>
            <InkButton variant="secondary" sound="cancel" onClick={sink} data-testid="sled-resume">
              すべりつづける
            </InkButton>
          </div>
          </div>
          </InkPanel>
        </div>
      )}
    </div>
  );
}

/** a brush-drawn page-turn mark (‹ ›) for the ink icon buttons */
function TurnGlyph({ back = false }: { back?: boolean }) {
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ transform: back ? 'scaleX(-1)' : undefined }}>
      <path d="M9.2 5.4c2.6 2.2 4.9 4.4 6.6 6.8-1.9 2.3-4.1 4.4-6.8 6.4" />
    </svg>
  );
}
