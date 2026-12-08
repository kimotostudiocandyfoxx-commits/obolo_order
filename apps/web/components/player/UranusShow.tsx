'use client';

import type { HomeWork } from '@obolo/shared';
import { marsColourHex } from '@obolo/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import type { ProfilePerson } from '@/components/planetTemplate/Profile';
import { SfxVolumeButton } from '@/components/player/controls/SfxVolumeButton';
import { audioCtx, masterBus, unlockAudio } from '@/lib/onboarding/audio';
import { URANUS_GACHA_BEATS, URANUS_RUNWAY_BEATS, URANUS_WALK_BEATS } from '@/lib/player/beatPool';
import { pickBeat, type BeatMood } from '@/lib/player/beatMood';
import { showBus } from '@/lib/player/showBus';
import { showLook, useShowBati, useShowHeld } from '@/lib/bati/showBati';
import { barSeconds, downbeatOf, type CypherBeat } from '@/lib/player/cypher/modes';
import { galleryPic } from '@/lib/player/galleryPlace';
import { buzz } from '@/lib/player/haptics';
import { memberColourOfWork } from '@/lib/player/marsRoom';
import { borrow, primeMedia, release } from '@/lib/player/mediaPool';
import {
  KNOB,
  RUNWAY,
  URANUS_BOXES,
  URANUS_MODE_LABEL,
  URANUS_SHOW_MODES,
  URANUS_SHOW_PIC,
  capsuleColours,
  coverMap,
  deckOrder,
  dropCapsule,
  flashesIn,
  machineLayout,
  modelPose,
  newKnob,
  poseStay,
  runwayAnchorY,
  runwayPhaseAt,
  showGoods,
  spinScaleX,
  stepBob,
  stepCapsule,
  stepKnob,
  stepOf,
  sweep,
  uranusStartMode,
  walkAt,
  type Capsule,
  type Knob,
  type RunwayBox,
  type ShowGoods,
  type UranusBoxes,
  type UranusShowMode,
} from '@/lib/player/uranusShow';
import { castOfWork, castTapVoice } from '@/lib/planetTemplate/castWorks';
import { goodsPriceText } from '@/lib/planetTemplate/goodsShow';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { holdMusic, playSample } from '@/lib/planetTemplate/sfx';
import { sfxGain } from '@/lib/sfxVolume';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import { FitText } from './controls/FitText';
import { GalleryItem } from './GalleryPlace';
import { Place } from './Place';
import { loadDecoded } from './RaceView';
import { AnimeCutIn, useStageScale } from './stage';
import { LoadProgress } from './stage/LoadProgress';
import { useSkyJump } from './stage/SkyJump';
import { EmptyState } from './stage/EmptyState';

/** 風船さんぽ (client 2026-12-08): its own module, loaded when it is chosen (it borrows this one's sounds and sprites) */
const UranusWalk = dynamic(() => import('./UranusWalk').then((m) => m.UranusWalk), { ssr: false });
const isDeviceOrientation = () => typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;

/**
 * Uranus's ショー (client 2026-12-07) — opened from 〔ショー〕 on the Uranus home and in マイショップ:
 *
 *  - ランウェイ (watch): a glamorous evening fashion show in the pastel candy world. Each maker's figure (them with their
 *    balloons) steps out of the light at the end of the catwalk and walks towards you on the beat, stops at the front and
 *    poses — a hop, a twirl — camera flashes burst from the audience and the crowd cheers, while the big screen behind
 *    switches from the live close-up to their goods turning, with its title; the cut-in names it. Then they step off to the
 *    side and the next one comes out. Hands-free; ←/→ (or a swipe) skip; a tap on the screen or 〔みる〕 opens the goods
 *    over the whole screen in its maker's shop — back from it, the show goes on.
 *  - ガチャ (play): a big capsule machine in the shop's gacha corner. Turn its knob — drag round it, hold it, or the arrow
 *    keys —: it clicks round against its ratchet with a little weight, the last bit stiff, and with a clunk a capsule drops
 *    out, bounces and rolls to you. Tap it (or wait) and it pops open: someone's goods and their figure. 〔みる〕 opens it,
 *    〔もう1回〕 turns again. No one comes twice before everyone has come; the opened capsules line up on the shelf.
 *
 * Drawing: the backdrops are pictures; the runway's lights, flashes and confetti, and the gacha's capsule and sparkles are
 * one canvas each; the figures, the big screen and the goods are DOM (crisp, the goods on their own mock-up). One rAF loop
 * each, no per-frame React (moving things are written straight to the DOM), pictures decoded first, no ctx.filter, a pixel
 * budget that drops when frames run slow. Sounds: the borrowed beats, the crowd (Pixabay, docs/sfx/LICENSES.md), Kenney's
 * pop and tap, and the rest made in code (the shutter, the ratchet, the clunk, the capsule's tocks, the shimmer).
 */

type Phase = 'pick' | UranusShowMode;

export const URANUS = '#ff9ad5';
export const INK = '#2a1236';
export const isFine = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

export const colourOf = (w: HomeWork | null | undefined) => {
  const c = memberColourOfWork(w ?? null);
  return c ? marsColourHex(c) : URANUS;
};
/** a maker's face in the show: their Uranus figure (them with balloons), else their chibi, else their face */
export const figureOf = (p: HomePerson) => p.figure ?? p.chibi ?? p.face ?? null;

/** what the show needs of a goods, worked out once */
export interface Digest {
  title: string;
  pic: string | null;
  price: string | null;
  /** a resident's goods says its own name (castTapVoice) */
  nameVoice: string | null;
  colour: string;
  figure: string | null;
}
export function digestOf(g: ShowGoods): Digest {
  const cast = castOfWork(g.work);
  return {
    title: g.work.title || g.work.text || 'グッズ',
    pic: galleryPic('uranus', g.work),
    price: goodsPriceText(g.work),
    nameVoice: cast ? castTapVoice(cast.cast, 'uranus') : null,
    colour: colourOf(g.work),
    figure: figureOf(g.person),
  };
}

/** the measured boxes (uranus-show/boxes.json), else the fallbacks */
let boxesP: Promise<UranusBoxes> | null = null;
function loadBoxes(): Promise<UranusBoxes> {
  boxesP ??= fetch(`${URANUS_SHOW_PIC.knob.replace(/knob\.webp$/, 'boxes.json')}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((j: Partial<UranusBoxes> | null) => ({
      runway: { ...URANUS_BOXES.runway, ...(j?.runway ?? {}) },
      runwayWide: { ...URANUS_BOXES.runwayWide, ...(j?.runwayWide ?? {}) },
      machine: { ...URANUS_BOXES.machine, ...(j?.machine ?? {}) },
    }))
    .catch(() => URANUS_BOXES);
  return boxesP;
}

// ═══ sound ═════════════════════════════════════════════════════════════════════════════════════════════════════════

/** one of the Uranus beats (borrowed tracks until its own come), looping; it knows where its beats fall */
export class ShowBeat {
  private src: AudioBufferSourceNode | null = null;
  private out: GainNode | null = null;
  beat: CypherBeat;
  level = 0.6;
  private started = false;
  /** the audio clock's time the track started at (null: not playing) */
  t0: number | null = null;
  constructor(private readonly pool: readonly CypherBeat[]) {
    // client 2026-12-08: the mood Bati was asked for (アゲ / チル) picks the track
    this.beat = pickBeat(pool, showLook().mood);
  }
  /** バティに「アゲて」「チルにして」: the beat fades over to a track of that mood (the steps follow its tempo) */
  async swap(mood: BeatMood) {
    const next = pickBeat(this.pool, mood, this.beat.src ?? null);
    if (!next || next.src === this.beat.src) return;
    const was = this.started;
    this.to(0, 0.12);
    await new Promise((r) => setTimeout(r, 380));
    this.stop();
    this.beat = next;
    if (was) await this.start();
  }
  async start(): Promise<boolean> {
    if (this.started) {
      this.to(1, 0.4);
      return true;
    }
    this.started = true;
    const c = unlockAudio();
    if (!c || !this.beat?.src) return false;
    try {
      const r = await fetch(this.beat.src);
      if (!r.ok) return false;
      const buf = await c.decodeAudioData(await r.arrayBuffer());
      if (!this.started) return false;
      const out = c.createGain();
      this.level = Math.pow(10, this.beat.gainDb / 20) * 0.6;
      out.gain.value = 0;
      out.gain.setTargetAtTime(this.level, c.currentTime, 0.4);
      out.connect(showBus(c));
      const s = c.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      if (this.beat.loop) {
        s.loopStart = this.beat.loop.from;
        s.loopEnd = Math.min(this.beat.loop.to, buf.duration);
      }
      s.connect(out);
      const at = c.currentTime + 0.08;
      s.start(at);
      this.t0 = at;
      this.src = s;
      this.out = out;
      return true;
    } catch {
      return false;
    }
  }
  /** whole beats since the track's first downbeat (the loop's length is whole bars, so it stays in step); a clock of its own until it plays */
  beatsAt(nowS: number): number {
    const spb = 60 / (this.beat?.bpm || 128);
    const c = audioCtx();
    if (this.t0 === null || !c) return nowS / spb;
    const t = c.currentTime - this.t0;
    const lp = this.beat.loop;
    const pos = lp && t > lp.to ? lp.from + ((t - lp.from) % (lp.to - lp.from)) : t;
    return (pos - (downbeatOf(this.beat) - barSeconds(this.beat))) / spb;
  }
  to(share: number, tau = 0.25) {
    const c = audioCtx();
    if (!c || !this.out) return;
    this.out.gain.cancelScheduledValues(c.currentTime);
    this.out.gain.setTargetAtTime(this.level * share, c.currentTime, tau);
  }
  stop() {
    this.started = false;
    this.t0 = null;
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

/** a resident's goods saying its own name; the beat dips under it */
export class GoodsVoice {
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

/** the effects' level for a code-made sound (the 小 / 中 / オフ setting) */
export const fxK = () => Math.min(1.4, sfxGain() / 0.35);

/** a short burst of filtered noise (a click, a shutter blade, a thud's body) */
export function noiseHit(c: AudioContext, t: number, dur: number, type: BiquadFilterType, freq: number, level: number, q = 0.7) {
  const n = Math.max(1, Math.round(c.sampleRate * dur));
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const s = c.createBufferSource();
  s.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.value = level;
  s.connect(f);
  f.connect(g);
  g.connect(masterBus(c));
  s.start(t);
  s.onended = () => {
    s.disconnect();
    f.disconnect();
    g.disconnect();
  };
}

/** a short sine (a tick, a tock, a bell partial), from f0 gliding to f1 */
export function tone(c: AudioContext, t: number, f0: number, f1: number, dur: number, level: number, type: OscillatorType = 'sine') {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(masterBus(c));
  o.start(t);
  o.stop(t + dur + 0.03);
  o.onended = () => {
    o.disconnect();
    g.disconnect();
  };
}

/** made in code: a camera's shutter — two quick blade clicks and the mirror's soft slap */
function shutter(level = 1, delay = 0) {
  const c = audioCtx();
  const k = fxK();
  if (!c || k <= 0) return;
  try {
    const t = c.currentTime + delay;
    noiseHit(c, t, 0.012, 'highpass', 3800, 0.22 * level * k);
    noiseHit(c, t + 0.05, 0.03, 'bandpass', 1900, 0.18 * level * k, 1.2);
    noiseHit(c, t + 0.085, 0.012, 'highpass', 4200, 0.16 * level * k);
  } catch {
    /* no sound */
  }
}

/** made in code: one click of the knob's ratchet (a crisp tick with a little plastic body) */
function ratchet(level = 1) {
  const c = audioCtx();
  const k = fxK();
  if (!c || k <= 0) return;
  try {
    const t = c.currentTime;
    noiseHit(c, t, 0.008, 'highpass', 3200, 0.26 * level * k);
    tone(c, t, 2600 + Math.random() * 300, 1900, 0.03, 0.06 * level * k, 'triangle');
    tone(c, t, 520, 380, 0.05, 0.05 * level * k);
  } catch {
    /* no sound */
  }
}

/** made in code: the capsule falling free inside the machine — ガコン (a hollow low thud and a rattle) */
function clunk() {
  const c = audioCtx();
  const k = fxK();
  if (!c || k <= 0) return;
  try {
    const t = c.currentTime;
    tone(c, t, 180, 62, 0.32, 0.32 * k);
    noiseHit(c, t, 0.09, 'lowpass', 900, 0.32 * k);
    for (let i = 0; i < 3; i++) tone(c, t + 0.07 + i * 0.045, 900 - i * 120, 700 - i * 100, 0.04, 0.05 * k, 'triangle');
  } catch {
    /* no sound */
  }
}

/** made in code: the plastic capsule bouncing on the floor (lower and softer each time) */
function tock(strength: number) {
  const c = audioCtx();
  const k = fxK();
  if (!c || k <= 0) return;
  try {
    const t = c.currentTime;
    const f = 760 + strength * 520;
    tone(c, t, f, f * 0.7, 0.06, 0.14 * strength * k, 'triangle');
    noiseHit(c, t, 0.01, 'bandpass', 2400, 0.1 * strength * k, 2);
  } catch {
    /* no sound */
  }
}

/** made in code: a glittering shimmer as a capsule opens (a quick rising run of bell tones) — longer when the shelf is full */
export function shimmer(long = false) {
  const c = audioCtx();
  const k = fxK();
  if (!c || k <= 0) return;
  try {
    const t = c.currentTime;
    const notes = long ? [1047, 1319, 1568, 2093, 2637, 3136, 4186] : [1319, 1568, 2093, 2637];
    notes.forEach((f, i) => {
      tone(c, t + i * 0.055, f, f, 0.9, 0.07 * k);
      tone(c, t + i * 0.055, f * 2, f * 2, 0.4, 0.025 * k);
    });
  } catch {
    /* no sound */
  }
}

/** the crowd (recorded: Pixabay, docs/sfx/LICENSES.md), at the effects' volume */
const crowdBufs = new Map<string, AudioBuffer | null>();
export function crowd(url: string, level = 0.4) {
  const c = audioCtx();
  const k = fxK();
  if (!c || k <= 0) return;
  const play = (b: AudioBuffer) => {
    try {
      const s = c.createBufferSource();
      s.buffer = b;
      const g = c.createGain();
      g.gain.value = level * k * 0.8;
      s.connect(g);
      g.connect(masterBus(c));
      s.start();
      s.onended = () => {
        s.disconnect();
        g.disconnect();
      };
    } catch {
      /* no sound */
    }
  };
  const b = crowdBufs.get(url);
  if (b) return play(b);
  if (crowdBufs.has(url)) return;
  crowdBufs.set(url, null);
  void fetch(url)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
    .then((a) => c.decodeAudioData(a))
    .then((buf) => {
      crowdBufs.set(url, buf);
    })
    .catch(() => undefined);
}
export const APPLAUSE = '/sfx/cypher/crowd-applause.mp3';
export const CHEER = '/sfx/cypher/crowd-cheer.mp3';
/** fetch the crowd once, early (inside the start tap) */
const primeCrowd = () => {
  crowd(APPLAUSE, 0);
  crowd(CHEER, 0);
};

// ═══ the show ══════════════════════════════════════════════════════════════════════════════════════════════════════

export function UranusShow({
  people,
  own,
  start: startAt,
  per = 1,
  onClose,
}: {
  people: HomePerson[];
  own: ProfilePerson | null;
  onOpenPerson?: (id: string) => void;
  /**
   * client 2026-12-08: straight into a mode, no picker (the home's objects: 'watch' the seat → ランウェイ, 'play' the
   * balloons → 風船さんぽ; a shop's gacha corner: 'gacha'); ← then leaves the show
   */
  start?: 'watch' | 'play' | UranusShowMode;
  /** how many goods each person brings (a shop's gacha: all of that maker's) */
  per?: number;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<Phase>('pick');
  const [mode, setMode] = useState<UranusShowMode>(startAt ? uranusStartMode(startAt) : 'runway');
  const [tilt, setTilt] = useState(false);
  const [viewing, setViewing] = useState<ShowGoods | null>(null);
  const [gen, setGen] = useState(0);
  const voice = useRef<GoodsVoice | null>(null);
  const beat = useRef<ShowBeat | null>(null);
  const everyone = useMemo(() => {
    const list: HomePerson[] = [...people];
    // your own goods too (the show opened from マイショップ), after everyone else's
    if (own && own.works.length && !people.some((p) => p.id === own.id)) list.push({ id: own.id, name: own.name, rel: 'own', figure: own.figure, sprite: '', face: null, chibi: own.chibi ?? null, works: own.works });
    return list;
  }, [people, own]);
  // client 2026-12-08 (上空ジャンプ): your balloons grow and lift you; landed on a shop street, its goods come first
  // the walk carries on after landing: the beat keeps playing and your balloons stay in your hand
  const jump = useSkyJump({ planet: 'uranus', active: mounted && phase === 'walk' && !viewing, people: everyone, continues: true, tilt });
  const goods = useMemo(() => showGoods(jump.people, per, 14), [jump.people, per]);
  const digests = useMemo(() => goods.map(digestOf), [goods]);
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

  const start = (m: UranusShowMode = mode) => {
    // inside the tap: the kept media elements and the audio clock are unlocked here, so the voices may sound later
    primeMedia();
    unlockAudio();
    primeCrowd();
    voice.current ??= new GoodsVoice();
    beat.current?.stop();
    beat.current = new ShowBeat(m === 'gacha' ? URANUS_GACHA_BEATS : m === 'walk' ? URANUS_WALK_BEATS : URANUS_RUNWAY_BEATS);
    playSample('pop');
    setPhase(m);
  };
  // opened straight into a mode (the tap on the home's object / the shop's gacha just happened): no picker
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!mounted || !startAt || autoStarted.current) return;
    autoStarted.current = true;
    start(uranusStartMode(startAt));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, startAt]);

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
  const tiltOffer = isDeviceOrientation() && !isFine();

  // the goods over the whole screen in its maker's shop; back from it, the show goes on where it was
  const openGoods = useCallback((g: ShowGoods) => {
    playSample('pop', 0.7);
    buzz('land');
    voice.current?.hush();
    beat.current?.to(0, 0.2);
    setViewing(g);
  }, []);
  const closeGoods = useCallback(() => {
    beat.current?.to(1, 0.6);
    setGen((n) => n + 1);
    setViewing(null);
  }, []);

  // Esc leaves the show (not while a goods is open over it: that one closes first)
  useEffect(() => {
    if (viewing) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && leave();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [viewing, leave]);

  // client 2026-12-08: Bati over the show — what it can do here; the show waits while the member talks to him
  const held = useShowHeld();
  const label = phase === 'pick' ? 'ショー' : URANUS_MODE_LABEL[phase];
  useShowBati(mounted && !viewing ? { group: 'uranus-show', planet: 'uranus', mode: phase, label, kind: phase === 'runway' || phase === 'pick' ? 'watch' : 'play', close: leave, beat: (m) => void beat.current?.swap(m), batiLift: 120 } : null);

  if (!mounted) return null;
  const paused = !!viewing;
  return (
    <>
      {createPortal(
        <div
          className="fixed inset-0 z-[1002] overflow-hidden text-white select-none"
          style={{ fontFamily: MAGIC_ROUND, touchAction: 'none', visibility: paused ? 'hidden' : undefined, background: '#2a1640' }}
          data-testid="uranus-show"
          data-phase={phase}
          onPointerDownCapture={() => {
            // opened straight into a mode, the voices' media are unlocked on the first touch inside
            primeMedia();
            unlockAudio();
          }}
        >
          {phase === 'runway' && voice.current && beat.current && <Runway goods={goods} digests={digests} voice={voice.current} beat={beat.current} gen={gen} paused={paused || held} ov={ov} onOpen={openGoods} />}
          {phase === 'walk' && !jump.away && voice.current && beat.current && <UranusWalk key={jump.rideKey} carry={jump.carry} goods={goods} digests={digests} voice={voice.current} beat={beat.current} gen={gen} paused={paused || held || jump.busy} ov={ov} tilt={tilt} ownColour={ownColour} ownFigure={own?.figure ?? null} onOpen={openGoods} />}
          {phase === 'gacha' && voice.current && beat.current && <Gacha goods={goods} digests={digests} voice={voice.current} beat={beat.current} paused={paused || held} ov={ov} onOpen={openGoods} />}

          {/* top bar */}
          <div className="absolute left-0 right-0 flex items-center justify-between gap-2 px-3" style={{ top: 'calc(env(safe-area-inset-top) + 10px)', zIndex: 8 }}>
            <button type="button" onClick={leave} aria-label="もどる" className="min-h-[44px] min-w-[44px] rounded-full border border-white/30 bg-black/30 px-4 text-sm font-bold" data-testid="show-back">
              ←
            </button>
            <div className={`min-w-0 truncate whitespace-nowrap rounded-full border px-3 py-1 text-xs font-bold tracking-widest ${phase === 'runway' ? '[@media(max-height:520px)]:invisible' : ''}`} style={{ borderColor: tint(URANUS, 0.7), background: 'rgba(40,18,60,.5)', fontFamily: MAGIC_SERIF }}>
              <span className="hidden sm:inline">天王星のショー ・ </span>
              {phase === 'pick' ? 'ショー' : URANUS_MODE_LABEL[phase]}
            </div>
            <div className="flex items-center gap-2">
              {phase === 'walk' && tiltOffer && (
                <button type="button" onClick={() => void askTilt()} className="min-h-[44px] rounded-full border border-white/30 bg-black/30 px-3 text-xs font-bold" aria-pressed={tilt} data-testid="show-tilt">
                  {tilt ? 'かたむけ：オン' : 'かたむけ'}
                </button>
              )}
              <SfxVolumeButton />
            </div>
          </div>

          {phase === 'pick' && !startAt && (
            <div className="absolute inset-0 flex flex-col items-center overflow-y-auto px-5 pb-6 pt-[calc(env(safe-area-inset-top)+64px)] text-center" style={{ zIndex: 6 }} data-testid="show-pick">
              <img src={URANUS_SHOW_PIC.roomWide} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-80" draggable={false} />
              <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 40%, rgba(40,18,60,.15) 0%, rgba(34,14,52,.86) 82%)' }} />
              <div style={{ zoom: ov }} className="relative my-auto flex w-full max-w-[560px] flex-col items-center gap-3 sm:gap-4">
                <div className="text-[clamp(24px,6.4vw,42px)] font-black tracking-[0.16em] [@media(max-height:480px)]:text-[22px]" style={{ fontFamily: MAGIC_SERIF, color: '#fff2fb', textShadow: `0 0 18px ${tint(URANUS, 0.8)}, 0 2px 6px rgba(40,10,60,.6)` }}>
                  天王星のショー
                </div>
                <div className="text-sm text-white/85 [@media(max-height:480px)]:hidden">みんなのグッズと、キラキラ出会おう</div>
                <div className="grid w-full grid-cols-2 gap-2" role="radiogroup" aria-label="あそびかた">
                  {URANUS_SHOW_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={mode === m.id}
                      onClick={() => (playSample('tap'), setMode(m.id))}
                      className="flex flex-col overflow-hidden rounded-2xl border text-left"
                      style={{ borderColor: mode === m.id ? ownColour : 'rgba(255,255,255,.25)', background: mode === m.id ? tint(ownColour, 0.22) : 'rgba(40,18,60,.5)', boxShadow: mode === m.id ? `0 0 18px ${tint(ownColour, 0.45)}` : undefined }}
                      data-testid={`show-mode-${m.id}`}
                    >
                      <div className="relative aspect-[16/9] max-h-[clamp(64px,22vh,150px)] w-full overflow-hidden [@media(max-height:480px)]:max-h-[60px]">
                        <img src={m.id === 'runway' ? URANUS_SHOW_PIC.cardRunway : m.id === 'walk' ? URANUS_SHOW_PIC.cardWalk : URANUS_SHOW_PIC.cardGacha} alt="" aria-hidden className="h-full w-full object-cover" draggable={false} />
                      </div>
                      <div className="p-2.5 sm:p-3">
                        <div className="text-base font-black leading-tight">{m.label}</div>
                        <div className="text-[11px] font-bold text-white/65">{m.sub}</div>
                        <div className="mt-1 text-[12px] leading-snug text-white/80 [@media(max-height:480px)]:line-clamp-2">{m.blurb}</div>
                      </div>
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => start()} disabled={!goods.length} className="mt-2 min-h-[52px] w-full max-w-[320px] rounded-full text-lg font-black disabled:opacity-40 [@media(max-height:480px)]:mt-0 [@media(max-height:480px)]:min-h-[46px]" style={{ background: ownColour, color: INK, boxShadow: `0 0 22px ${tint(ownColour, 0.6)}` }} data-testid="show-go">
                  スタート
                </button>
                {!goods.length && <EmptyState planet="uranus" compact />}
                {mode === 'walk' && tiltOffer && (
                  <button type="button" onClick={() => void askTilt()} className="min-h-[44px] rounded-full border border-white/30 px-4 text-sm font-bold text-white/90" data-testid="show-tilt-pick">
                    {tilt ? 'かたむけ操作：オン' : 'スマホをかたむけて操作する'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>,
        document.body,
      )}
      {jump.node}
      {viewing && <Place planet="uranus" work={viewing.work} maker={viewing.person.name} more={viewing.person.works} figure={figureOf(viewing.person)} trip={false} accent={colourOf(viewing.work)} viewNow onBack={closeGoods} />}
    </>
  );
}

// ═══ shared bits ═══════════════════════════════════════════════════════════════════════════════════════════════════

/** a picture drawn once at most `max` px on its longer side */
export function shrink(img: HTMLImageElement | null, max: number): HTMLCanvasElement | null {
  if (!img) return null;
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

/** a soft round light in a colour */
export function glowSprite(colour: string, size = 128, core = 0.7): HTMLCanvasElement {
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

/** a spotlight's beam: a long soft cone, bright at its top (drawn rotated about its top) */
function beamSprite(colour: string): HTMLCanvasElement {
  const W = 128;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  x.beginPath();
  x.moveTo(W / 2 - 6, 0);
  x.lineTo(W / 2 + 6, 0);
  x.lineTo(W, H);
  x.lineTo(0, H);
  x.closePath();
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, tint(colour, 0.55));
  g.addColorStop(0.6, tint(colour, 0.18));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fill();
  // softer edges: the middle a little brighter
  const m = x.createLinearGradient(0, 0, W, 0);
  m.addColorStop(0, 'rgba(0,0,0,0)');
  m.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  m.addColorStop(1, 'rgba(0,0,0,0)');
  x.globalCompositeOperation = 'source-atop';
  x.fillStyle = m;
  x.fillRect(0, 0, W, H);
  return c;
}

/** the window's size (re-read on resize and rotation) */
export function useViewport() {
  const [v, setV] = useState({ w: 390, h: 844 });
  useEffect(() => {
    const on = () => setV({ w: window.innerWidth, h: window.innerHeight });
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return v;
}

const CONFETTI = ['#ff9ad5', '#9be7ff', '#fff3a8', '#c9b6ff', '#a8ffd8', '#ffffff'];
export type Bit = { x: number; y: number; vx: number; vy: number; r: number; rot: number; vr: number; life: number; max: number; c: string; kind: 0 | 1 };

/** confetti and sparkles shared by both modes: drawn, moved, dropped when spent */
export function drawBits(ctx: CanvasRenderingContext2D, bits: Bit[], dt: number, star: HTMLCanvasElement | null, glow: HTMLCanvasElement | null) {
  for (const b of bits) {
    b.life += dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vy += (b.kind === 0 ? 260 : 60) * dt;
    b.vx *= Math.exp(-1.2 * dt);
    b.rot += b.vr * dt;
    const a = Math.max(0, 1 - b.life / b.max);
    if (b.kind === 0) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = Math.min(1, a * 1.6);
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      ctx.scale(1, Math.cos(b.rot * 2.3));
      ctx.fillStyle = b.c;
      ctx.fillRect(-b.r, -b.r * 0.55, b.r * 2, b.r * 1.1);
      ctx.restore();
    } else {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a;
      const spr = star ?? glow;
      if (spr) ctx.drawImage(spr, b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  for (let i = bits.length - 1; i >= 0; i--) if (bits[i].life >= bits[i].max) bits.splice(i, 1);
}

/** a burst of confetti (kind 0) and sparkles (kind 1) from a point */
export function burst(bits: Bit[], x: number, y: number, n: number, power: number, sparkles: number, size = 1) {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
    const v = power * (0.45 + Math.random() * 0.75);
    bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: (3 + Math.random() * 3.5) * size, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, life: 0, max: 1.6 + Math.random() * 1.2, c: CONFETTI[i % CONFETTI.length], kind: 0 });
  }
  for (let i = 0; i < sparkles; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = power * (0.15 + Math.random() * 0.5);
    bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, r: (8 + Math.random() * 16) * size, rot: 0, vr: 0, life: 0, max: 0.7 + Math.random() * 0.7, c: '#fff', kind: 1 });
  }
}

/** the frame-time watcher: drops the canvas's pixel budget when frames run slow, lets it grow back when they are easy */
export function pixelBudget(start = 1.8e6) {
  let budget = start;
  let cap = start;
  let easy = 0;
  let slow = 0;
  let frames = 0;
  let checkAt = performance.now() + 1500;
  return {
    get budget() {
      return budget;
    },
    /** count a frame; true when the canvas should be resized */
    tick(nowMs: number, dt: number, px: number): boolean {
      frames++;
      if (dt > 0.021) slow++;
      if (nowMs < checkAt) return false;
      let refit = false;
      if (slow > frames * 0.25 && px > 0.4e6) {
        cap = Math.min(cap, px);
        budget = px * 0.72;
        easy = 0;
        refit = true;
      } else if (slow < frames * 0.04 && ++easy >= 3 && px < cap * 0.8) {
        budget = Math.min(cap * 0.85, px * 1.2);
        easy = 0;
        refit = true;
      }
      slow = 0;
      frames = 0;
      checkAt = nowMs + 1500;
      return refit;
    },
  };
}

const SHOW_CSS = `
@keyframes usCard { from { opacity: 0; transform: translateY(12px) scale(.97) } to { opacity: 1; transform: none } }
@keyframes usHint { 0%,100% { opacity: .6 } 50% { opacity: 1 } }
@keyframes usLive { 0%,100% { opacity: 1 } 50% { opacity: .35 } }
@keyframes usScreenIn { from { opacity: 0; transform: scale(1.06) } to { opacity: 1; transform: none } }
@keyframes usPan { 0%,100% { transform: translateY(2%) scale(1.04) } 50% { transform: translateY(-2%) scale(1.08) } }
@keyframes usFlash { 0% { opacity: .6 } 100% { opacity: 0 } }
@keyframes usRays { from { transform: translate(-50%,-50%) rotate(0deg) } to { transform: translate(-50%,-50%) rotate(360deg) } }
@keyframes usRise { 0% { opacity: 0; transform: translateY(26px) scale(.6) } 60% { opacity: 1; transform: translateY(-6px) scale(1.04) } 100% { opacity: 1; transform: none } }
@keyframes usPeek { 0% { opacity: 0; transform: translateX(-30%) rotate(-12deg) } 100% { opacity: 1; transform: none } }
@keyframes usBob { 0%,100% { transform: translateY(0) rotate(-3deg) } 50% { transform: translateY(-5%) rotate(3deg) } }
@keyframes usSpinHint { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }
@keyframes usShelfIn { from { opacity: 0; transform: translateY(-14px) scale(.4) } to { opacity: 1; transform: none } }
/* audit 2: reduce motion — the slow drifting and bobbing stop (the show itself still moves) */
@media (prefers-reduced-motion: reduce) { [style*="usPan"],[style*="usBob"],[style*="usRays"] { animation: none !important } [style*="usFlash"] { display: none !important } }
`;

/** a little capsule drawn in CSS (the shelf), in its maker's colours */
function MiniCapsule({ colour, size = 26 }: { colour: string; size?: number }) {
  const c = capsuleColours(colour);
  return (
    <span className="relative block shrink-0 overflow-hidden rounded-full" style={{ width: size, height: size, boxShadow: '0 2px 5px rgba(60,20,80,.35), inset 0 0 0 1px rgba(255,255,255,.7)' }}>
      <span className="absolute inset-x-0 top-0 block h-1/2" style={{ background: `linear-gradient(160deg, #fff, ${c.top})`, opacity: 0.92 }} />
      <span className="absolute inset-x-0 bottom-0 block h-1/2" style={{ background: `linear-gradient(180deg, ${c.band}, ${c.bottom})` }} />
      <span className="absolute left-[18%] top-[14%] block h-[22%] w-[30%] rounded-full bg-white/80" />
    </span>
  );
}

// ═══ ランウェイ ═════════════════════════════════════════════════════════════════════════════════════════════════════

/**
 * where the model walks on this screen: their feet from the entrance to the front stop (kept clear of the card — beside
 * them on a phone on its side, under them otherwise) and `k` how much smaller than painted they are drawn so that at the
 * front their head stays under the big screen (the goods there is never hidden by them)
 */
function runwayFrame(W: number, H: number, box: RunwayBox, m: { x: number; y: number; w: number; h: number }, ov: number) {
  const short = W > H * 1.05 && H < 520;
  const fromY = m.y + box.from[1] * m.h;
  const frontMax = short ? H - 16 : H - (W > H * 1.05 ? 120 : 150) * Math.min(1.3, ov);
  const toY = Math.min(m.y + box.to[1] * m.h, frontMax);
  const screenBottom = m.y + (box.screen[1] + box.screen[3]) * m.h;
  const k = Math.min(1, Math.max(0.45, (toY - screenBottom - 10) / (box.nearH * m.h)));
  return { fromY, toY, k, short };
}

/** audit 2: the viewer asked for less motion (no camera-flash bursts, no white flash as they stop) */
let calmQuery: MediaQueryList | null = null;
export function calmMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  calmQuery ??= window.matchMedia('(prefers-reduced-motion: reduce)');
  return calmQuery.matches;
}

/** the spotlights' canvas is drawn at this share of the screen (they are soft light: nothing to see in their pixels) */
const BEAM_RES = 0.2;

type RunArt = { beam: HTMLCanvasElement[]; glow: HTMLCanvasElement | null; white: HTMLCanvasElement | null; star: HTMLCanvasElement | null };

function Runway({ goods, digests, voice, beat, gen, paused, ov, onOpen }: { goods: ShowGoods[]; digests: Digest[]; voice: GoodsVoice; beat: ShowBeat; gen: number; paused: boolean; ov: number; onOpen: (g: ShowGoods) => void }) {
  const n = goods.length;
  const vp = useViewport();
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const beamCv = useRef<HTMLCanvasElement | null>(null);
  const modelEl = useRef<HTMLDivElement | null>(null);
  const shadowEl = useRef<HTMLDivElement | null>(null);
  const [ready, setReady] = useState(false);
  const [boxes, setBoxes] = useState<UranusBoxes>(URANUS_BOXES);
  const [cur, setCur] = useState(0);
  const [turn, setTurn] = useState(0);
  const [stage, setStage] = useState<'walk' | 'pose' | 'leave'>('walk');
  const [cut, setCut] = useState<{ k: number; out: boolean } | null>(null);
  const [hint, setHint] = useState(true);
  const art = useRef<RunArt>({ beam: [], glow: null, white: null, star: null });
  const st = useRef({ t0: performance.now() / 1000, i: 0, said: false, stage: 'walk' as 'walk' | 'pose' | 'leave', cutOut: false, ducked: null as boolean | null, lastPoseT: 0, bits: [] as Bit[], side: 1 as 1 | -1, cheered: false, cutAt: 0 });
  const wordsRef = useRef<HTMLDivElement | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const wide = vp.w > vp.h * 1.05;
  const R: RunwayBox = wide ? boxes.runwayWide : boxes.runway;
  const d = digests[cur] ?? null;
  const g = goods[cur] ?? null;

  useEffect(() => {
    void beat.start();
    const id = setTimeout(() => setHint(false), 8000);
    return () => {
      clearTimeout(id);
      beat.to(0, 0.3);
      setTimeout(() => beat.stop(), 700);
    };
  }, [beat]);

  // the lights' sprites and the boxes, before the first frame; the figures decoded so none pops in half-drawn
  useEffect(() => {
    let live = true;
    void (async () => {
      const P = URANUS_SHOW_PIC;
      const [bx, star] = await Promise.all([loadBoxes(), loadDecoded(P.star), loadDecoded(P.runway), loadDecoded(P.runwayWide), ...digests.slice(0, 3).map((x) => (x.figure ? loadDecoded(x.figure) : Promise.resolve(null))), ...goods.slice(0, 2).map((x) => { const pic = galleryPic('uranus', x.work); return pic ? loadDecoded(pic) : Promise.resolve(null); })]);
      if (!live) return;
      const A = art.current;
      A.beam = ['#ffd6f2', '#c9f2ff', '#fff2c4'].map(beamSprite);
      A.glow = glowSprite('#ffe9f8');
      A.white = glowSprite('#ffffff', 128, 0.9);
      A.star = shrink(star, 256);
      setBoxes(bx);
      setReady(true);
    })();
    return () => {
      live = false;
    };
  }, [digests, goods]);

  /** a model's turn starts now (they step out of the light at the end of the catwalk) */
  const go = useCallback(
    (i: number) => {
      const s = st.current;
      s.i = i;
      s.t0 = performance.now() / 1000;
      s.said = false;
      s.stage = 'walk';
      s.cutOut = false;
      s.cheered = false;
      s.lastPoseT = 0;
      s.cutAt = 0;
      s.side = s.side === 1 ? -1 : 1;
      voice.hush();
      setCur(i);
      setTurn((k) => k + 1);
      setStage('walk');
      setCut(null);
      // the next one's figure decoded ahead
      const nx = digests[stepOf(i, 1, digests.length)];
      if (nx?.figure) void loadDecoded(nx.figure);
      // audit 2: their goods' picture decoded while they walk (decoding it as they stopped was the pose's hitch)
      for (const j of [i, stepOf(i, 1, goods.length)]) {
        const pic = goods[j] ? galleryPic('uranus', goods[j].work) : null;
        if (pic) void loadDecoded(pic);
      }
    },
    [voice, digests, goods],
  );
  const skip = useCallback(
    (dir: 1 | -1) => {
      if (!n) return;
      playSample('tap', 0.6);
      setHint(false);
      go(stepOf(st.current.i, dir, n));
    },
    [go, n],
  );

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      if (e.key === 'ArrowRight') skip(1);
      else if (e.key === 'ArrowLeft') skip(-1);
      else if (e.key === 'Enter' && goods[st.current.i]) onOpen(goods[st.current.i]);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [skip, onOpen, goods]);

  // Bati: the goods on the big screen, ← → and opening it (the show's group)
  useShowBati({
    group: 'uranus-show',
    planet: 'uranus',
    mode: 'runway',
    label: 'ランウェイ',
    kind: 'watch',
    get now() {
      const g = goods[st.current.i];
      return g ? { title: (g.work.title || '').split('\n')[0], maker: g.person.name, makerId: g.person.id } : null;
    },
    next: () => skip(1),
    prev: () => skip(-1),
    open: () => {
      const g = goods[st.current.i];
      if (g) onOpen(g);
    },
  });

  // back from the goods: the show goes on with the next one
  useEffect(() => {
    if (gen > 0 && n) go(stepOf(st.current.i, 1, n));
  }, [gen, go, n]);

  // the frame loop: the lights, the flashes and the confetti on the canvas; the model is moved here
  useEffect(() => {
    if (!ready || !n) return;
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    let raf = 0;
    let last = performance.now();
    const pb = pixelBudget(1.6e6);
    const A = art.current;
    const s = st.current;
    const view = { W: 390, H: 844, dpr: 1 };
    const fit = () => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(pb.budget / (W * H)));
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      Object.assign(view, { W, H, dpr });
    };
    fit();
    window.addEventListener('resize', fit);
    let frames = 0;

    const frame = (nowMs: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (nowMs - last) / 1000);
      last = nowMs;
      if (pausedRef.current) {
        s.t0 += dt;
        return;
      }
      frames++;
      if (pb.tick(nowMs, dt, cv.width * cv.height)) fit();
      const now = nowMs / 1000;
      const { W, H, dpr } = view;
      const isWide = W > H * 1.05;
      const box = isWide ? boxes.runwayWide : boxes.runway;
      const m = coverMap(W, H, box.aspect, 0.5, runwayAnchorY(W, H));
      const dg = digests[s.i];
      const stay = poseStay(!!dg.nameVoice);
      const tt = now - s.t0;
      const { phase, p } = runwayPhaseAt(tt, stay);
      const pose = modelPose(phase, p, stay, s.side);

      // the moments: the stop (flashes, the crowd, the screen switches, the cut-in), the twirl's cheer, the next one
      if (phase === 'pose' && s.stage === 'walk') {
        s.stage = 'pose';
        setStage('pose');
        setCut({ k: s.t0, out: false });
        s.cutAt = now;
        crowd(APPLAUSE, 0.42);
        for (let j = 0; j < 4; j++) shutter(0.7 + Math.random() * 0.5, 0.05 + j * 0.13 + Math.random() * 0.05);
        buzz('cheer');
      }
      // audit 2: the cut-in's words pop in letter by letter (nothing wrote their progress: only 「 ever showed)
      if (wordsRef.current && s.cutAt > 0) {
        const q = (Math.round(Math.min(1, Math.max(0, (now - s.cutAt) / 1.8)) * 40) / 40).toString();
        if (wordsRef.current.dataset.said !== q) {
          wordsRef.current.dataset.said = q;
          wordsRef.current.style.setProperty('--said', q);
        }
      }
      if (phase === 'pose' && !s.said && p * stay > 0.5) {
        s.said = true;
        voice.say(dg.nameVoice);
      }
      if (phase === 'pose' && !s.cheered && p * stay > 1.65) {
        s.cheered = true;
        const F = runwayFrame(W, H, box, m, ov);
        burst(s.bits, W / 2, F.toY - box.nearH * m.h * F.k * 0.6, 46, 520, 10);
      }
      if (phase === 'pose' && !s.cutOut && p * stay > RUNWAY.cut) {
        s.cutOut = true;
        setCut((c) => (c ? { ...c, out: true } : c));
      }
      if (phase === 'leave' && s.stage === 'pose') {
        s.stage = 'leave';
        setStage('leave');
      }
      if (tt >= RUNWAY.walk + stay + RUNWAY.leave - RUNWAY.overlap) {
        go(stepOf(s.i, 1, n));
        return;
      }
      const duck = voice.sounding;
      if (duck !== s.ducked) {
        s.ducked = duck;
        beat.to(duck ? 0.25 : 1, duck ? 0.12 : 0.5);
      }

      // the model: the feet on the catwalk in perspective, a step on every beat, the twirl, stepping off to the side
      const at = walkAt(pose.u, box.from, box.to, box.farH, box.nearH);
      const L = runwayFrame(W, H, box, m, ov);
      const q = (at.y - box.from[1]) / Math.max(1e-6, box.to[1] - box.from[1]);
      const fy = L.fromY + (L.toY - L.fromY) * q;
      const fx = m.x + at.x * m.w + pose.side * W * 0.62;
      const nearPx = box.nearH * m.h;
      const hPx = at.h * m.h * L.k;
      const scale = hPx / nearPx;
      const bt = beat.beatsAt(now);
      const bob = stepBob(bt);
      const lift = pose.walking ? bob.lift * 0.035 * hPx : pose.hop * 0.18 * hPx;
      const sway = pose.walking ? bob.sway * 0.06 : 0;
      const breath = !pose.walking ? Math.sin(now * 2.2) * 0.012 : 0;
      const sx = spinScaleX(pose.spin);
      const me = modelEl.current;
      if (me) {
        me.style.transform = `translate3d(${fx.toFixed(1)}px, ${(fy - lift).toFixed(1)}px, 0) translate(-50%, -100%) scale(${(scale * (1 + breath)).toFixed(4)}) rotate(${sway.toFixed(3)}rad) scaleX(${(Math.abs(sx) < 0.04 ? 0.04 : sx).toFixed(3)})`;
        me.style.opacity = String(pose.fade);
      }
      const sh = shadowEl.current;
      if (sh) {
        sh.style.transform = `translate3d(${fx.toFixed(1)}px, ${fy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${(scale * (1 - (lift / Math.max(1, hPx)) * 1.5)).toFixed(4)})`;
        sh.style.opacity = String(pose.fade * 0.8);
      }

      // the canvas: crossing spotlights on the beat, the light on the model, the flashes, the confetti
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      // the crossing spotlights: soft, so drawn small on their own canvas and stretched (audit 2026-12-07: four big
      // additive beams at full size took the phone at 4x CPU slowdown from ~58 to ~11 fps)
      const bc = beamCv.current;
      const bx = bc?.getContext('2d');
      if (bc && bx) {
        const q = BEAM_RES;
        const bw = Math.max(1, Math.round(W * q));
        const bh = Math.max(1, Math.round(H * q));
        if (bc.width !== bw || bc.height !== bh) {
          bc.width = bw;
          bc.height = bh;
        }
        bx.setTransform(q, 0, 0, q, 0, 0);
        bx.clearRect(0, 0, W, H);
        bx.globalCompositeOperation = 'lighter';
        const beamLen = H * 1.15;
        for (let k = 0; k < 4; k++) {
          const spr = A.beam[k % A.beam.length];
          if (!spr) continue;
          const ox = W * (k < 2 ? 0.08 + k * 0.14 : 0.92 - (k - 2) * 0.14);
          const swing = Math.sin(bt * Math.PI * 0.25 + k * 1.7) * 0.42 + (k < 2 ? -0.35 : 0.35);
          bx.save();
          bx.translate(ox, -20);
          bx.rotate(swing);
          bx.globalAlpha = 0.55 + 0.25 * Math.max(0, Math.cos(bt * Math.PI * 2));
          bx.drawImage(spr, -beamLen * 0.16, 0, beamLen * 0.32, beamLen);
          bx.restore();
        }
      }
      ctx.globalCompositeOperation = 'lighter';
      // the follow spot on the model
      if (A.glow && pose.fade > 0) {
        const r = hPx * 1.3;
        ctx.globalAlpha = 0.5 * pose.fade;
        ctx.drawImage(A.glow, fx - r / 2, fy - hPx * 0.95, r, r * 1.05);
      }
      // the flashes from the seats while they pose
      if (phase === 'pose' && A.white && !calmMotion()) {
        const t1 = p * stay;
        for (const [ax, ay] of flashesIn(s.lastPoseT, t1, s.i * 13 + Math.round(s.t0))) {
          s.bits.push({ x: ax * W, y: H * (0.45 + ay * 0.45), vx: 0, vy: 0, r: 26 + Math.random() * 26, rot: 0, vr: 0, life: 0, max: 0.22 + Math.random() * 0.12, c: '#fff', kind: 1 });
          if (Math.random() < 0.5) shutter(0.35 + Math.random() * 0.3);
        }
        s.lastPoseT = t1;
      }
      drawBits(ctx, s.bits, dt, A.star, A.glow);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      if (frames % 10 === 0) cv.dataset.phase = phase;
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
    };
  }, [ready, n, digests, boxes, voice, beat, go, ov]);

  // swipes skip
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onDown = (e: RPointerEvent) => {
    swipe.current = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: RPointerEvent) => {
    const sw = swipe.current;
    swipe.current = null;
    if (!sw) return;
    const dx = e.clientX - sw.x;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - sw.y) * 1.3) skip(dx < 0 ? 1 : -1);
  };

  const m = coverMap(vp.w, vp.h, R.aspect, 0.5, runwayAnchorY(vp.w, vp.h));
  const scr = { left: m.x + R.screen[0] * m.w, top: m.y + R.screen[1] * m.h, width: R.screen[2] * m.w, height: R.screen[3] * m.h };
  const nearPx = R.nearH * m.h;
  const posing = stage !== 'walk';
  const frame = runwayFrame(vp.w, vp.h, R, m, ov);
  const cardStyle: CSSProperties = frame.short
    ? { right: 'max(12px, env(safe-area-inset-right))', bottom: 'calc(env(safe-area-inset-bottom) + 12px)', width: 'min(40vw, 300px)' }
    : { left: '50%', bottom: 'calc(env(safe-area-inset-bottom) + 14px)', transform: 'translateX(-50%)', width: 'min(92vw, 440px)' };
  return (
    <div className="absolute inset-0" data-testid="show-runway" data-goods={n} data-at={cur} data-stage={stage} onPointerDown={onDown} onPointerUp={onUp}>
      <style>{SHOW_CSS}</style>
      <img src={wide ? URANUS_SHOW_PIC.runwayWide : URANUS_SHOW_PIC.runway} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover" style={{ objectPosition: `50% ${runwayAnchorY(vp.w, vp.h) * 100}%` }} draggable={false} />
      <canvas ref={beamCv} className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: 1 }} data-testid="runway-beams" />
      {!ready && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3" style={{ zIndex: 3 }} data-testid="show-load">
          <div className="h-14 w-14 animate-spin rounded-full border-4" style={{ borderColor: tint(URANUS, 0.25), borderTopColor: URANUS }} />
          <div className="text-sm text-white/90">ショーの準備中…</div>
          <LoadProgress colour={URANUS} />
        </div>
      )}
      {ready && g && d && (
        <>
          {/* audit 2: the pose's words set once, off screen, while they walk — the title's letters (the web font's Japanese
              parts load per letter) and their shaping were most of the hitch as they stopped */}
          {!posing && (
            <span aria-hidden className="pointer-events-none absolute whitespace-nowrap font-black" style={{ left: -9999, top: 0, fontFamily: MAGIC_SERIF }}>
              {`${d.title}「」${g.person.name}${digests[stepOf(cur, 1, digests.length)]?.title ?? ''}`}
            </span>
          )}
          {/* the big screen: the live close-up while they walk, their goods turning once they pose */}
          <button
            type="button"
            onClick={(e) => (e.stopPropagation(), onOpen(g))}
            aria-label={`${d.title}をみる`}
            className="absolute overflow-hidden"
            style={{ ...scr, zIndex: 1, background: 'radial-gradient(circle at 50% 40%, #fff1fb, #ffd3ee 55%, #d9c2ff)', borderRadius: Math.max(4, scr.width * 0.03) }}
            data-cut-focus=""
            data-testid="runway-screen"
          >
            {!posing ? (
              <span key={`live-${turn}`} className="absolute inset-0 block" style={{ animation: 'usScreenIn .4s ease-out both', background: `radial-gradient(circle at 50% 70%, ${tint(d.colour, 0.55)}, transparent 70%)` }}>
                {d.figure && <img src={d.figure} alt="" className="absolute inset-x-0 bottom-[-12%] mx-auto h-[118%] w-auto max-w-none object-contain" style={{ animation: 'usPan 3s ease-in-out infinite' }} draggable={false} />}
                <span className="absolute left-[5%] top-[5%] flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-black tracking-widest" style={{ fontSize: Math.max(9, scr.width * 0.06) }}>
                  <i className="block h-[0.6em] w-[0.6em] rounded-full bg-[#ff4d7a]" style={{ animation: 'usLive 1s steps(1) infinite' }} />
                  LIVE
                </span>
                <span className="absolute inset-x-0 bottom-0 block truncate bg-black/40 px-2 py-0.5 text-center font-black" style={{ fontSize: Math.max(10, scr.width * 0.075) }}>
                  {g.person.name}
                </span>
              </span>
            ) : (
              <span key={`goods-${turn}`} className="absolute inset-0 block" style={{ animation: 'usScreenIn .35s ease-out both' }} data-testid="runway-goods">
                <span className="absolute inset-[4%] bottom-[20%] block">
                  <GalleryItem planet="uranus" work={g.work} w={scr.width * 0.92} h={scr.height * 0.76} turning />
                </span>
                <span className="absolute inset-x-0 bottom-0 flex h-[19%] items-center justify-center gap-2 bg-[rgba(60,20,80,.6)] px-2 text-center" style={{ fontFamily: MAGIC_SERIF }}>
                  <FitText text={d.title} max={Math.max(11, Math.min(scr.width * 0.085, scr.height * 0.11))} min={9} className="block min-w-0 flex-1 font-black" testId="runway-title" />
                  {d.price && <span className="shrink-0 font-black text-amber-200" style={{ fontSize: Math.max(9, Math.min(scr.width * 0.06, scr.height * 0.08)) }}>{d.price}</span>}
                </span>
                <span className="pointer-events-none absolute inset-0 block bg-white" style={{ animation: 'usFlash .5s ease-out both' }} />
              </span>
            )}
            <span aria-hidden className="pointer-events-none absolute inset-0 block" style={{ background: 'linear-gradient(160deg, rgba(255,255,255,.22), transparent 40%)' }} />
          </button>

          {/* the model's shadow on the catwalk and the model (their figure with balloons) */}
          <div ref={shadowEl} aria-hidden className="pointer-events-none absolute left-0 top-0 rounded-[50%]" style={{ width: nearPx * 0.55, height: nearPx * 0.09, zIndex: 2, background: 'radial-gradient(ellipse, rgba(60,20,80,.45), transparent 70%)', transform: 'translate3d(-999px,-999px,0)', willChange: 'transform' }} />
          <div ref={modelEl} key={turn} className="pointer-events-none absolute left-0 top-0" style={{ height: nearPx, width: nearPx * 0.8, zIndex: 2, transformOrigin: '50% 100%', transform: 'translate3d(-999px,-999px,0)', willChange: 'transform', opacity: 0 }} data-testid="runway-model">
            {/* the cut-in keeps off the person, not their balloons (audit 2: on a phone held upright the band now fits in
                the gap between the big screen and them, over the balloons, instead of leaving early) */}
            <span aria-hidden className="pointer-events-none absolute inset-x-[18%] bottom-0 top-[40%] block" data-cut-focus="" />
            {d.figure ? (
              <img src={d.figure} alt="" className="absolute inset-0 h-full w-full object-contain object-bottom" draggable={false} />
            ) : (
              <span className="absolute bottom-0 left-1/2 block h-1/2 w-1/2 -translate-x-1/2 rounded-full" style={{ background: `radial-gradient(circle at 35% 30%, #fff, ${d.colour})` }} />
            )}
          </div>

          {/* the big flash as they stop: the whole room goes white for a blink (a layer, not a canvas fill) */}
          {posing && stage === 'pose' && <div key={`flash-${turn}`} aria-hidden className="pointer-events-none absolute inset-0" style={{ zIndex: 5, background: '#fff6fd', animation: 'usFlash .32s ease-out both', opacity: 0.55 }} />}
          {/* the card while they pose: whose goods, 〔みる〕, the skips */}
          {posing && (
            <div className="absolute" style={{ ...cardStyle, zIndex: 4 }} data-testid="runway-card">
              <div className="flex flex-col items-center gap-2 text-center" style={{ animation: 'usCard .45s ease-out both' }}>
                <div className="max-w-full truncate rounded-full px-3 py-1 text-[12px] font-black tracking-widest" style={{ zoom: Math.min(1.3, ov), background: 'rgba(40,18,60,.62)', border: `1px solid ${tint(d.colour, 0.75)}` }}>
                  {g.person.name} のグッズ
                </div>
                <div className="flex items-center gap-2" style={{ zoom: Math.min(1.3, ov) }}>
                  <button type="button" onClick={(e) => (e.stopPropagation(), skip(-1))} aria-label="前のグッズ" className="min-h-[46px] min-w-[46px] rounded-full border border-white/35 bg-black/35 text-lg font-black" data-testid="runway-prev">
                    ‹
                  </button>
                  <button type="button" onClick={(e) => (e.stopPropagation(), onOpen(g))} className="min-h-[48px] rounded-full px-6 text-[15px] font-black" style={{ background: d.colour, color: INK, boxShadow: `0 0 18px ${tint(d.colour, 0.6)}` }} data-testid="runway-open">
                    みる
                  </button>
                  <button type="button" onClick={(e) => (e.stopPropagation(), skip(1))} aria-label="次のグッズ" className="min-h-[46px] min-w-[46px] rounded-full border border-white/35 bg-black/35 text-lg font-black" data-testid="runway-next">
                    ›
                  </button>
                </div>
              </div>
            </div>
          )}
          {/* a phone on its side has no room for the cut-in (it would cover the screen and the model): the screen and the card say it */}
          {cut && !frame.short && (
            <AnimeCutIn
              key={cut.k}
              out={cut.out}
              name={g.person.name}
              face={d.figure}
              colour={d.colour}
              words={`「${d.title}」`}
              wordsKey={String(cut.k)}
              wordsRef={wordsRef}
              zoom={Math.min(ov, Math.max(0.6, vp.h / 680))}
              style={{ top: 'calc(env(safe-area-inset-top) + 60px)', left: 0, zIndex: 6 }}
              testId="runway-cut"
            />
          )}
          {hint && !posing && (
            <div className="pointer-events-none absolute left-0 right-0 px-4 text-center" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 14px)', zIndex: 5, zoom: ov }}>
              <span className="inline-block rounded-full bg-black/45 px-4 py-1.5 text-[clamp(12px,3.4vw,15px)]" style={{ animation: 'usHint 2.4s ease-in-out infinite' }}>
                {isFine() ? '画面をクリックでグッズを見る ・ ← → でほかの人' : '画面をタップでグッズを見る ・ 左右にスワイプでほかの人'}
              </span>
            </div>
          )}
        </>
      )}
      <canvas ref={canvas} className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: 3 }} data-testid="runway-canvas" />
      {ready && !n && <div className="absolute inset-0 flex items-center justify-center px-4"><EmptyState planet="uranus" /></div>}
    </div>
  );
}

// ═══ ガチャ ═════════════════════════════════════════════════════════════════════════════════════════════════════════

type GachaStage = 'turn' | 'roll' | 'wait' | 'pop' | 'reveal';

/** a capsule drawn in code: a pale see-through top and its maker's colour below, a band round its middle; `open` 0 … 1 lifts the top off */
function drawCapsule(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, rot: number, col: ReturnType<typeof capsuleColours>, open: number, shake: number) {
  x.save();
  x.translate(cx, cy);
  x.rotate(rot + shake);
  // the shadow on the floor is drawn by the caller; the bottom half
  const gb = x.createLinearGradient(0, -r * 0.1, 0, r);
  gb.addColorStop(0, col.band);
  gb.addColorStop(0.5, col.bottom);
  gb.addColorStop(1, tint(col.bottom, 0.85));
  x.fillStyle = gb;
  x.beginPath();
  x.arc(0, 0, r, 0, Math.PI);
  x.closePath();
  x.fill();
  // the light inside as it opens
  if (open > 0) {
    const gl = x.createRadialGradient(0, -r * 0.1, 0, 0, -r * 0.1, r * (1 + open * 1.2));
    gl.addColorStop(0, `rgba(255,255,240,${0.95 * open})`);
    gl.addColorStop(1, 'rgba(255,255,240,0)');
    x.fillStyle = gl;
    x.beginPath();
    x.arc(0, -r * 0.1, r * (1 + open * 1.2), 0, Math.PI * 2);
    x.fill();
  }
  // the top half (lifting off and tipping back as it opens)
  x.save();
  x.translate(r * 0.5 * open, -r * 1.6 * open);
  x.rotate(-1.1 * open);
  x.globalAlpha = 1 - Math.max(0, open - 0.6) * 2.5;
  const gt = x.createLinearGradient(-r, -r, r, 0);
  gt.addColorStop(0, '#ffffff');
  gt.addColorStop(1, col.top);
  x.fillStyle = gt;
  x.beginPath();
  x.arc(0, 0, r, Math.PI, Math.PI * 2);
  x.closePath();
  x.fill();
  // its rim and shine
  x.fillStyle = 'rgba(255,255,255,.9)';
  x.beginPath();
  x.ellipse(-r * 0.38, -r * 0.55, r * 0.26, r * 0.14, -0.6, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = col.band;
  x.fillRect(-r, -r * 0.09, r * 2, r * 0.09);
  x.restore();
  // the outline
  x.globalAlpha = 1;
  x.strokeStyle = 'rgba(255,255,255,.85)';
  x.lineWidth = Math.max(1, r * 0.05);
  x.beginPath();
  x.arc(0, 0, r, 0, Math.PI);
  x.stroke();
  x.restore();
}

function Gacha({ goods, digests, voice, beat, paused, ov, onOpen }: { goods: ShowGoods[]; digests: Digest[]; voice: GoodsVoice; beat: ShowBeat; paused: boolean; ov: number; onOpen: (g: ShowGoods) => void }) {
  const n = goods.length;
  const vp = useViewport();
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const machineEl = useRef<HTMLDivElement | null>(null);
  const knobEl = useRef<HTMLImageElement | null>(null);
  const [ready, setReady] = useState(false);
  const [boxes, setBoxes] = useState<UranusBoxes>(URANUS_BOXES);
  const [stage, setStage] = useState<GachaStage>('turn');
  const [got, setGot] = useState<number | null>(null);
  const [shelf, setShelf] = useState<number[]>([]);
  const [complete, setComplete] = useState(false);
  const [turned, setTurned] = useState(false);
  const art = useRef<{ glow: HTMLCanvasElement | null; star: HTMLCanvasElement | null }>({ glow: null, star: null });
  const st = useRef({
    knob: newKnob() as Knob,
    drive: null as null | number | { to: number },
    cap: null as Capsule | null,
    stage: 'turn' as GachaStage,
    deck: [] as number[],
    round: 0,
    last: null as number | null,
    pick: -1,
    seen: new Set<number>(),
    stillAt: 0,
    popAt: 0,
    shake: 0,
    bits: [] as Bit[],
    machineKick: 0,
    burst: false,
    ducked: null as boolean | null,
  });
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const M = machineLayout(vp.w, vp.h, boxes.machine.aspect);
  const kb = boxes.machine.knob;
  const knob = { cx: M.x + (kb[0] + kb[2] / 2) * M.w, cy: M.y + (kb[1] + kb[3] / 2) * M.h, r: (Math.max(kb[2] * M.w, kb[3] * M.h) / 2) };
  const knobRef = useRef(knob);
  knobRef.current = knob;
  const eb = boxes.machine.exit;

  useEffect(() => {
    void beat.start();
    return () => {
      beat.to(0, 0.3);
      setTimeout(() => beat.stop(), 700);
    };
  }, [beat]);

  useEffect(() => {
    let live = true;
    void (async () => {
      const P = URANUS_SHOW_PIC;
      const [bx, star] = await Promise.all([loadBoxes(), loadDecoded(P.star), loadDecoded(P.machine), loadDecoded(P.knob), loadDecoded(vp.w > vp.h * 1.05 ? P.roomWide : P.room)]);
      if (!live) return;
      art.current = { glow: glowSprite('#fff3fb'), star: shrink(star, 256) };
      setBoxes(bx);
      setReady(true);
    })();
    return () => {
      live = false;
    };
    // the room picture's orientation is only a first guess for the preload
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** who comes next: everyone once in a shuffled order before anyone twice */
  const nextPick = useCallback(() => {
    const s = st.current;
    if (!s.deck.length) {
      s.deck = deckOrder(n, s.round++, s.last);
    }
    const i = s.deck.shift()!;
    s.last = i;
    return i;
  }, [n]);

  const setSt = useCallback((g: GachaStage) => {
    st.current.stage = g;
    setStage(g);
  }, []);

  /** the capsule pops open: the light, the shimmer, the goods rising out */
  const pop = useCallback(() => {
    const s = st.current;
    if (s.stage !== 'wait' && s.stage !== 'roll') return;
    s.popAt = performance.now() / 1000;
    s.burst = false;
    setSt('pop');
    playSample('pop', 0.9);
    buzz('cheer');
  }, [setSt]);

  /** 〔もう1回〕: the capsule goes up on the shelf and the knob is free again */
  const again = useCallback(() => {
    const s = st.current;
    if (s.stage !== 'reveal') return;
    playSample('tap', 0.7);
    s.cap = null;
    s.drive = null;
    setGot(null);
    setComplete(false);
    setSt('turn');
  }, [setSt]);

  // keys: → / ↓ / space hold the knob round; Enter opens a capsule waiting / turns again from the goods
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      const s = st.current;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') {
        if (s.stage === 'turn') s.drive = KNOB.hold;
        else if (s.stage === 'wait' && e.key === ' ') pop();
        else if (s.stage === 'reveal' && e.key === ' ') again();
      } else if (e.key === 'Enter') {
        if (s.stage === 'wait') pop();
        else if (s.stage === 'reveal') again();
        else if (s.stage === 'turn') s.drive = KNOB.hold;
      } else return;
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      if (['ArrowRight', 'ArrowDown', ' ', 'Enter'].includes(e.key)) st.current.drive = null;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [pop, again]);

  // the finger: round the knob drags it; held still on the knob or the machine, it is turned for you
  const drag = useRef<{ id: number; x: number; y: number; to: number; moved: number; holdT: ReturnType<typeof setTimeout> | null } | null>(null);
  const onDown = (e: RPointerEvent) => {
    const s = st.current;
    if (s.stage === 'wait' || s.stage === 'roll') {
      // a tap near the capsule opens it
      const c = s.cap;
      if (c && Math.hypot(e.clientX - c.x, e.clientY - capY.current) < capR.current * 2.4) pop();
      return;
    }
    if (s.stage !== 'turn') return;
    const k = knobRef.current;
    const me = machineEl.current?.getBoundingClientRect();
    const onKnob = Math.hypot(e.clientX - k.cx, e.clientY - k.cy) < k.r * 3.2;
    const onMachine = !!me && e.clientX > me.left && e.clientX < me.right && e.clientY > me.top && e.clientY < me.bottom;
    if (!onKnob && !onMachine) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const d = { id: e.pointerId, x: e.clientX, y: e.clientY, to: s.knob.a, moved: 0, holdT: null as ReturnType<typeof setTimeout> | null };
    d.holdT = setTimeout(() => {
      if (drag.current === d && d.moved < 0.12) s.drive = KNOB.hold;
    }, 200);
    drag.current = d;
    setTurned(true);
  };
  const onMove = (e: RPointerEvent) => {
    const d = drag.current;
    const s = st.current;
    if (!d || d.id !== e.pointerId || s.stage !== 'turn') return;
    const k = knobRef.current;
    const sw = sweep(k.cx, k.cy, d.x, d.y, e.clientX, e.clientY);
    d.x = e.clientX;
    d.y = e.clientY;
    if (sw > 0) {
      d.moved += sw;
      d.to = Math.max(d.to, s.knob.a) + sw;
      if (d.moved >= 0.12) s.drive = { to: d.to };
      // the finger stopping but still down: after a moment the knob goes on round by itself
      if (d.holdT) clearTimeout(d.holdT);
      d.holdT = setTimeout(() => {
        if (drag.current === d && st.current.stage === 'turn') st.current.drive = KNOB.hold;
      }, 380);
    }
  };
  const onUp = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (d.holdT) clearTimeout(d.holdT);
    drag.current = null;
    st.current.drive = null;
  };
  const capY = useRef(0);
  const capR = useRef(30);

  // the frame loop: the knob, the machine's jolt, the capsule falling and rolling and opening, the sparkles
  useEffect(() => {
    if (!ready || !n) return;
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    let raf = 0;
    let last = performance.now();
    const pb = pixelBudget(1.4e6);
    const A = art.current;
    const s = st.current;
    const view = { W: 390, H: 844, dpr: 1 };
    const fit = () => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(pb.budget / (W * H)));
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      Object.assign(view, { W, H, dpr });
    };
    fit();
    window.addEventListener('resize', fit);
    const frame = (nowMs: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (nowMs - last) / 1000);
      last = nowMs;
      if (pausedRef.current) return;
      if (pb.tick(nowMs, dt, cv.width * cv.height)) fit();
      const now = nowMs / 1000;
      const { W, H, dpr } = view;
      const L = machineLayout(W, H, boxes.machine.aspect);
      const ex = L.x + (eb[0] + eb[2] / 2) * L.w;
      const exitY = L.y + (eb[1] + eb[3] * 0.7) * L.h;
      const r = Math.max(22, Math.min(L.w * 0.19, 72));
      capR.current = r;

      // the knob
      if (s.stage === 'turn') {
        const { knob: k2, clicks, dropped } = stepKnob(s.knob, s.drive, dt);
        s.knob = k2;
        if (clicks) {
          ratchet(0.8 + Math.random() * 0.3);
          s.machineKick = Math.min(1, s.machineKick + 0.35);
          buzz('tap');
        }
        if (dropped) {
          // ガコン: the capsule falls free inside and comes out of the exit
          clunk();
          buzz('land');
          s.machineKick = 1.6;
          s.pick = nextPick();
          s.cap = dropCapsule(ex, L.h * 0.02, Math.random() < 0.5 ? -1 : 1);
          s.drive = null;
          if (drag.current) drag.current = null;
          setSt('roll');
        }
      } else {
        // let go: it settles where it is
        const { knob: k2 } = stepKnob(s.knob, null, dt);
        s.knob = k2;
      }
      const ke = knobEl.current;
      if (ke) ke.style.transform = `translate(-50%, -50%) rotate(${s.knob.a.toFixed(4)}rad)`;
      const me = machineEl.current;
      if (me) {
        s.machineKick = Math.max(0, s.machineKick - dt * 5);
        const j = s.machineKick;
        me.style.transform = `translate3d(0, ${(-j * 3).toFixed(2)}px, 0) rotate(${(Math.sin(now * 60) * j * 0.004).toFixed(4)}rad) scale(${(1 + j * 0.006).toFixed(4)}, ${(1 - j * 0.008).toFixed(4)})`;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      // the capsule
      const c = s.cap;
      if (c) {
        const front = L.wide ? Math.min(H - r * 1.4, exitY + L.h * 0.12) : Math.min(H - r - 90 * Math.min(1.3, ov), exitY + L.h * 0.3);
        const floorY = exitY + (front - exitY) * c.fwd;
        const sc = 0.62 + 0.38 * c.fwd;
        if (s.stage === 'roll') {
          const { cap: c2, bounced } = stepCapsule(c, dt, L.wide ? L.x + L.w / 2 : W / 2, r * sc);
          s.cap = c2;
          if (bounced > 0.08) tock(bounced);
          if (c2.still) {
            s.stillAt = now;
            setSt('wait');
          }
        } else if (s.stage === 'wait' && now - s.stillAt > 2.6) pop();
        const cc = s.cap!;
        const cy = floorY - cc.y - r * sc;
        capY.current = cy;
        let open = 0;
        let shake = 0;
        if (s.stage === 'wait') shake = Math.sin(now * 26) * 0.07 * Math.max(0, Math.sin((now - s.stillAt) * 2.4));
        if (s.stage === 'pop') {
          const t = now - s.popAt;
          shake = t < 0.35 ? Math.sin(t * 70) * 0.16 * (1 - t / 0.35) : 0;
          open = Math.max(0, Math.min(1, (t - 0.3) / 0.45));
          if (t > 0.3 && !s.burst) {
            // the burst as it opens (once)
            s.burst = true;
            burst(s.bits, cc.x, cy, 50, 560, 18, Math.min(1.4, r / 40));
            s.bits.push({ x: cc.x, y: cy, vx: 0, vy: 0, r: r * 5, rot: 0, vr: 0, life: 0, max: 0.9, c: '#fff', kind: 1 });
            const first = !s.seen.has(s.pick);
            s.seen.add(s.pick);
            const all = s.seen.size >= n;
            shimmer(all);
            if (all) {
              crowd(CHEER, 0.35);
              s.seen = new Set();
            }
            voice.say(digests[s.pick]?.nameVoice ?? null);
            setGot(s.pick);
            if (first) setShelf((sh) => [...sh, s.pick]);
            setComplete(all);
          }
          if (t > 0.95) setSt('reveal');
        }
        // the shadow on the floor (smaller and lighter while it is up in the air)
        const air = Math.min(1, cc.y / (r * 3));
        ctx.globalAlpha = 0.35 * (1 - air * 0.7);
        ctx.fillStyle = 'rgba(70,20,90,1)';
        ctx.beginPath();
        ctx.ellipse(cc.x, floorY - 2, r * sc * (1 - air * 0.4), r * sc * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        if (s.stage !== 'reveal') drawCapsule(ctx, cc.x, cy, r * sc, cc.rot, capsuleColours(digests[s.pick]?.colour ?? URANUS), open, shake);
      }
      // the beat dips under a resident's voice
      const duck = voice.sounding;
      if (duck !== s.ducked) {
        s.ducked = duck;
        beat.to(duck ? 0.3 : 1, duck ? 0.12 : 0.5);
      }
      drawBits(ctx, s.bits, dt, A.star, A.glow);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
    };
  }, [ready, n, boxes, eb, digests, voice, beat, nextPick, pop, setSt, ov]);

  // the knob's round plate a little bigger than its socket (the plate is ~82% of the picture, the bar reaches past it)
  const kSize = knob.r * 2 * 1.38;
  const gd = got !== null ? digests[got] : null;
  const gg = got !== null ? goods[got] : null;
  // Bati: the goods just out of its capsule can be opened from him too
  useShowBati({
    group: 'uranus-show',
    planet: 'uranus',
    mode: 'gacha',
    label: 'ガチャ',
    kind: 'play',
    now: gg ? { title: (gg.work.title || '').split('\n')[0], maker: gg.person.name, makerId: gg.person.id } : null,
    open: gg ? () => onOpen(gg) : undefined,
  });
  const revealBox = M.wide ? Math.min(vp.h * 0.42, vp.w * 0.3) : Math.min(vp.w * 0.62, vp.h * 0.32);
  const wideCard = M.wide;
  return (
    <div className="absolute inset-0" data-testid="show-gacha" data-goods={n} data-stage={stage} data-shelf={shelf.length} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <style>{SHOW_CSS}</style>
      <img src={vp.w > vp.h * 1.05 ? URANUS_SHOW_PIC.roomWide : URANUS_SHOW_PIC.room} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover" draggable={false} />
      {!ready && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3" style={{ zIndex: 3 }} data-testid="show-load">
          <div className="h-14 w-14 animate-spin rounded-full border-4" style={{ borderColor: tint(URANUS, 0.25), borderTopColor: URANUS }} />
          <div className="text-sm text-white/90">ガチャの準備中…</div>
          <LoadProgress colour={URANUS} />
        </div>
      )}
      {ready && (
        <>
          {/* the machine: the dark socket and chute behind it (its key-coloured parts are see-through), the knob on it */}
          <div ref={machineEl} className="absolute" style={{ left: M.x, top: M.y, width: M.w, height: M.h, zIndex: 2, transformOrigin: '50% 100%', willChange: 'transform' }} data-testid="gacha-machine">
            <i aria-hidden className="absolute block rounded-full" style={{ left: `${kb[0] * 100}%`, top: `${kb[1] * 100}%`, width: `${kb[2] * 100}%`, height: `${kb[3] * 100}%`, background: 'radial-gradient(circle at 50% 40%, #6b3a72, #2a1236 75%)' }} />
            <i aria-hidden className="absolute block rounded-[18%]" style={{ left: `${eb[0] * 100}%`, top: `${eb[1] * 100}%`, width: `${eb[2] * 100}%`, height: `${eb[3] * 100}%`, background: 'linear-gradient(180deg, #1c0b26, #4a2556)' }} />
            <img src={URANUS_SHOW_PIC.machine} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" draggable={false} />
            <img ref={knobEl} src={URANUS_SHOW_PIC.knob} alt="ハンドル" className="absolute" style={{ left: `${(kb[0] + kb[2] / 2) * 100}%`, top: `${(kb[1] + kb[3] / 2) * 100}%`, width: kSize, height: kSize, transform: 'translate(-50%, -50%)', filter: 'drop-shadow(0 4px 6px rgba(60,20,80,.45))', cursor: 'grab' }} draggable={false} data-testid="gacha-knob" />
          </div>
          {/* the first turn's hint: a curling arrow round the knob */}
          {stage === 'turn' && !turned && (
            <div className="pointer-events-none absolute" style={{ left: knob.cx, top: knob.cy, zIndex: 4 }}>
              <svg width={kSize * 1.7} height={kSize * 1.7} viewBox="0 0 100 100" className="absolute" style={{ left: -kSize * 0.85, top: -kSize * 0.85, animation: 'usSpinHint 2.4s linear infinite' }} aria-hidden>
                {/* a dark edge under the white so it reads on the pastel machine */}
                <path d="M50 8 A42 42 0 1 1 13 30" fill="none" stroke="#5a2a78" strokeWidth="9" strokeLinecap="round" strokeDasharray="10 9" opacity=".55" />
                <path d="M6 22 L13 33 L22 24" fill="none" stroke="#5a2a78" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" opacity=".55" />
                <path d="M50 8 A42 42 0 1 1 13 30" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeDasharray="10 9" />
                <path d="M6 22 L13 33 L22 24" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="absolute left-1/2 whitespace-nowrap rounded-full bg-[rgba(60,20,80,.7)] px-4 py-1.5 font-black" style={{ top: kSize * 0.95, transform: 'translateX(-50%)', zoom: ov, fontSize: 14, animation: 'usHint 2s ease-in-out infinite', border: `1px solid ${tint(URANUS, 0.8)}` }}>
                ぐるっと回してね
              </span>
            </div>
          )}
          {stage === 'wait' && (
            <div className="pointer-events-none absolute left-0 right-0 text-center" style={{ top: capY.current + capR.current * 1.4, zIndex: 4, zoom: ov }}>
              <span className="inline-block rounded-full bg-[rgba(60,20,80,.7)] px-4 py-1.5 text-[14px] font-black" style={{ animation: 'usHint 1.4s ease-in-out infinite' }}>
                タップしてあける
              </span>
            </div>
          )}
        </>
      )}
      <canvas ref={canvas} className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: 3 }} data-testid="gacha-canvas" />

      {/* the shelf: the capsules opened so far, in their makers' colours (a tap shows that goods again) */}
      {shelf.length > 0 && (
        <div className="absolute left-1/2 flex max-w-[94vw] -translate-x-1/2 items-end gap-1.5 overflow-x-auto rounded-2xl px-3 pb-1.5 pt-2" style={{ top: 'calc(env(safe-area-inset-top) + 62px)', zIndex: 5, zoom: Math.min(1.3, ov), background: 'linear-gradient(180deg, rgba(255,255,255,.28), rgba(255,255,255,.1))', border: '1px solid rgba(255,255,255,.55)', boxShadow: '0 6px 16px rgba(60,20,80,.25)', backdropFilter: 'blur(6px)' }} data-testid="gacha-shelf">
          {shelf.map((i) => (
            <button key={i} type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => goods[i] && onOpen(goods[i])} aria-label={`${goods[i]?.person.name}のグッズ`} style={{ animation: 'usShelfIn .5s cubic-bezier(.2,.9,.3,1.3) both' }}>
              <MiniCapsule colour={digests[i]?.colour ?? URANUS} size={24} />
            </button>
          ))}
        </div>
      )}

      {/* the goods out of the capsule: the light, the goods turning, its maker peeking, 〔みる〕 〔もう1回〕 */}
      {stage === 'reveal' && gd && gg && (
        <div className="absolute inset-0" style={{ zIndex: 6 }} onPointerDown={(e) => e.stopPropagation()} data-testid="gacha-reveal">
          <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 45%, rgba(255,240,250,.25), rgba(40,14,58,.78) 75%)', animation: 'usCard .3s ease-out both' }} />
          <div className={`absolute inset-0 flex ${wideCard ? 'flex-row items-center justify-center gap-[4vw]' : 'flex-col items-center justify-center gap-3'} px-4`} style={{ paddingTop: 'calc(env(safe-area-inset-top) + 96px)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }}>
            <div className="relative shrink-0" style={{ width: revealBox, height: revealBox }}>
              <i aria-hidden className="absolute left-1/2 top-1/2 block rounded-full" style={{ width: revealBox * 1.9, height: revealBox * 1.9, background: `repeating-conic-gradient(from 0deg, ${tint(gd.colour, 0.42)} 0 10deg, transparent 10deg 24deg)`, maskImage: 'radial-gradient(circle, #000 25%, transparent 68%)', WebkitMaskImage: 'radial-gradient(circle, #000 25%, transparent 68%)', animation: 'usRays 14s linear infinite' }} />
              <span className="absolute inset-0 block rounded-full" style={{ background: 'radial-gradient(circle, rgba(255,255,255,.95), rgba(255,236,250,.75) 55%, rgba(255,236,250,0) 72%)' }} />
              <span className="absolute inset-[8%] block" style={{ animation: 'usRise .6s cubic-bezier(.2,.9,.3,1.2) both' }} data-testid="gacha-goods">
                <GalleryItem planet="uranus" work={gg.work} w={revealBox * 0.84} h={revealBox * 0.84} turning />
              </span>
              {gd.figure && (
                <img src={gd.figure} alt="" className="pointer-events-none absolute object-contain" style={{ height: revealBox * 0.62, right: -revealBox * 0.26, bottom: -revealBox * 0.06, animation: 'usPeek .55s .2s cubic-bezier(.2,.9,.3,1.2) both' }} draggable={false} />
              )}
            </div>
            <div className="flex max-w-[min(92vw,420px)] flex-col items-center gap-2 text-center" style={{ zoom: Math.min(1.3, ov), animation: 'usCard .45s .25s ease-out both' }}>
              {complete && (
                <div className="rounded-full px-4 py-1 text-[13px] font-black" style={{ background: 'linear-gradient(90deg,#ffd6f2,#fff3a8,#c9f2ff)', color: INK }} data-testid="gacha-complete">
                  ぜんぶそろった！
                </div>
              )}
              <div className="max-w-full truncate text-[clamp(18px,5vw,26px)] font-black leading-tight" style={{ fontFamily: MAGIC_SERIF, textShadow: `0 0 14px ${tint(gd.colour, 0.8)}, 0 1px 4px rgba(40,10,60,.7)` }} data-testid="gacha-title">
                {gd.title}
              </div>
              <div className="text-[13px] font-bold text-white/90">
                {gg.person.name}
                {gd.price ? ` ・ ${gd.price}` : ''}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <button type="button" onClick={() => onOpen(gg)} className="min-h-[48px] rounded-full px-6 text-[15px] font-black" style={{ background: gd.colour, color: INK, boxShadow: `0 0 18px ${tint(gd.colour, 0.6)}` }} data-testid="gacha-open">
                  みる
                </button>
                <button type="button" onClick={again} className="min-h-[48px] rounded-full border border-white/50 bg-white/15 px-5 text-[15px] font-black" data-testid="gacha-again">
                  もう1回
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {ready && !n && <div className="absolute inset-0 flex items-center justify-center px-4"><EmptyState planet="uranus" /></div>}
    </div>
  );
}
