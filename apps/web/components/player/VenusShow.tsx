'use client';

import { ShowBack, ShowTitle, ShowTilt } from './stage/ShowBack';
import { ShowLoading } from './stage/ShowLoading';
import { storyPlay } from '@/lib/onboarding/storyPlay';
import { adaptiveQuality } from '@/lib/player/adaptiveQuality';
import type { ShowAuto } from '@/lib/player/showStart';
import type { HomeWork } from '@obolo/shared';
import { marsColourHex } from '@obolo/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject, type PointerEvent as RPointerEvent, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import type { ProfilePerson } from '@/components/planetTemplate/Profile';
import { SfxVolumeButton } from '@/components/player/controls/SfxVolumeButton';
import { getApi } from '@/lib/api';
import { audioCtx, masterBus, unlockAudio } from '@/lib/onboarding/audio';
import { RIDE_VENUS_BEATS, VENUS_BEATS } from '@/lib/player/beatPool';
import { pickBeat, type BeatMood } from '@/lib/player/beatMood';
import { showBus } from '@/lib/player/showBus';
import { showLook, useShowBati, useShowHeld } from '@/lib/bati/showBati';
import type { CypherBeat } from '@/lib/player/cypher/modes';
import { buzz } from '@/lib/player/haptics';
import { memberColourOfWork } from '@/lib/player/marsRoom';
import { borrow, primeMedia, release } from '@/lib/player/mediaPool';
import { radioOf } from '@/lib/player/places';
import { TiltSteer, screenAngleNow } from '@/lib/player/tilt';
import { VENUS_DIGEST_S, fallbackVenusDigest, knownVenusDigest, venusDigestOf } from '@/lib/player/venusDigest';
import {
  DIAL,
  FM_HI,
  FM_LO,
  RADIO_BOX,
  SURF,
  TRICK_ON_BEAT,
  VENUS_SHOW_MODES,
  VENUS_SHOW_PIC,
  angleOf,
  caught,
  dragSteer,
  freqAtAngle,
  nearestStation,
  onBeat,
  pointerAngle,
  popWords,
  puffsIn,
  ribbonAhead,
  ribbonsIn,
  showStations,
  signalOf,
  stepOf,
  stepSurfer,
  surfProject,
  surfXScale,
  sweepAt,
  type Station,
  type Surfer,
  type VenusShowMode,
} from '@/lib/player/venusShow';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { holdMusic, playSample, playSfx } from '@/lib/planetTemplate/sfx';
import { sfxGain } from '@/lib/sfxVolume';
import { isSilhouette, ownBack } from '@/lib/talk/ownBack';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import { Place } from './Place';
import { loadDecoded } from './RaceView';
import { Motes, beatPulse } from './stage/Motes';
import { AnimeCutIn, useStageScale } from './stage';
import { LoadProgress } from './stage/LoadProgress';
import { useSkyJump } from './stage/SkyJump';
import { EmptyState } from './stage/EmptyState';
import { carried, isHandoff, saveOnHandoff } from '@/lib/player/skyJump';
import { BrushUi, InkButton, InkIconButton, panelMask, playSe } from '@/components/brushui';
import { phraseWrap } from '@/lib/player/plutoShow';
import { InkLine } from '@/components/planetTemplate/InkGlyphs';
import { BRUSH_FACE } from '@/lib/brushui/tokens';
import { InkTrail, VENUS_INK, flecks, loadVenusInk, paintLine, strokesIn } from './VenusInk';

/**
 * Venus's ショー (client 2026-12-07) — opened from 〔ショー〕 on the Venus home and in マイラジオ局:
 *
 *  - ダイヤルを回す (watch): a gorgeous retro radio floats over the sunset clouds. Its big glowing dial turns by itself:
 *    the needle sweeps from station to station through code-made static and a tuning whistle, and each station is one
 *    maker's ~10 s digest (lib/player/venusDigest) — their Venus figure on the radio's screen over their show's picture,
 *    a station card (FM 00.0 · 〇〇のラジオ局) and the anime cut-in with its words popping in. The dial can be dragged
 *    round to tune by hand (it snaps to the nearest station when let go); a tap on the screen or 〔ここで止める〕 opens
 *    the whole show in its maker's radio station, ON AIR — back from it, the dial goes on.
 *  - 雲のサーフィン (play): you (your own back view on a cloud board, seen from behind) surf a rolling sunset cloud sea.
 *    Glowing sound-wave ribbons roll in, each carrying a station in a bubble (its maker's figure inside); ride through the
 *    bubble to catch it — its digest with the cut-in, 〔ON AIR で聴く〕 for the whole show. Steering CARVES: the drag's
 *    place across the screen, ← → or a tilt (the shared TiltSteer, roll only) set where the board leans, and it turns
 *    there smoothly like a surfer (Venus's own feel — the other planets fly on two axes). A tap (space / ↑) is a trick:
 *    on the beat it is a full spin with sparkles.
 *
 * Drawing: the dial is DOM (the pictures decoded first; the needle, the static and the readout written by one rAF loop,
 * no per-frame React); the surf is one 2D canvas like the Mars chase (pre-scaled sky, pre-made bubbles, glows and the
 * surfer, a pixel budget that drops when frames run slow, no ctx.filter). One audio element plays the digests (borrowed
 * from the shared media pool so its sound may start after the tap on iPhone); the beat dips under a digest.
 */

type Phase = 'pick' | VenusShowMode;

const VENUS = '#ffb35c';
/** the cloud strips' own shapes (public/planets/venus-show/cloud-*.webp) */
const CLOUD_MID_ASPECT = 1536 / 309;
const CLOUD_FRONT_ASPECT = 1536 / 425;
const INK = '#2a0f22';
const isDeviceOrientation = () => typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
const hoverMouse = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

const colourOf = (w: HomeWork | null | undefined) => {
  const c = memberColourOfWork(w ?? null);
  return c ? marsColourHex(c) : VENUS;
};
/** a maker's face on the show: their Venus figure, else their chibi, else their face */
const figureOf = (p: HomePerson) => p.figure ?? p.chibi ?? p.face ?? null;
const titleOf = (s: Station) => radioOf(s.work).title.split('\n')[0] || 'ラジオ';
const picOf = (s: Station) => radioOf(s.work).pic ?? s.work.thumbUrl ?? null;
const fm = (f: number) => f.toFixed(1);

// ═══ the digest's voice ════════════════════════════════════════════════════════════════════════════════════════════

/** one digest at a time: the show's sound from its digest's start, going round VENUS_DIGEST_S */
class DigestVoice {
  private a: HTMLAudioElement;
  station: Station | null = null;
  at = 0;
  private token = 0;
  private want = false;
  private vol = 0;
  private volTo = 0;
  /** the share it is heard at (the dial's signal: static takes the rest) */
  mix = 1;
  constructor() {
    this.a = DigestVoice.take();
  }
  private static take(): HTMLAudioElement {
    const a = borrow('audio') as HTMLAudioElement;
    a.loop = false;
    a.muted = true;
    // the local preview's play-throughs read the digest's sound here (never in production)
    if (process.env.NODE_ENV !== 'production') (window as unknown as { __venusDigest?: HTMLAudioElement }).__venusDigest = a;
    return a;
  }
  /** this show has a sound to play (else its picture stays up silent) */
  get hasSound(): boolean {
    return !!(this.station && radioOf(this.station.work).audio);
  }
  show(s: Station, sound: boolean) {
    const my = ++this.token;
    this.station = s;
    this.vol = 0;
    const src = radioOf(s.work).audio;
    const seconds = s.work.seconds ?? null;
    this.at = knownVenusDigest(s.work.id) ?? fallbackVenusDigest(seconds);
    const a = this.a;
    try {
      a.pause();
      if (src) {
        a.src = `${src}#t=${this.at.toFixed(2)}`;
        a.addEventListener(
          'loadedmetadata',
          () => {
            if (my !== this.token) return;
            if (knownVenusDigest(s.work.id) == null && !seconds && Number.isFinite(a.duration)) this.at = fallbackVenusDigest(a.duration);
            a.currentTime = this.at;
          },
          { once: true },
        );
        void a.play().catch(() => undefined);
      } else {
        a.removeAttribute('src');
        a.load();
      }
    } catch {
      /* a show that will not load: its picture stays */
    }
    this.sound(sound);
    if (src && knownVenusDigest(s.work.id) == null) {
      void venusDigestOf({ id: s.work.id, url: src, seconds }, audioCtx()).then((at) => {
        if (my !== this.token || Math.abs(at - this.at) < 0.5) return;
        this.at = at;
        try {
          a.currentTime = at;
        } catch {
          /* not seekable yet: loadedmetadata does it */
        }
      });
    }
  }
  /** its sound on (fading in) or off (fading out, then muted) */
  sound(on: boolean) {
    this.want = on;
    this.volTo = on ? 1 : 0;
    if (on) {
      this.a.muted = false;
      this.setVolume();
      if (this.a.src) void this.a.play().catch(() => undefined);
    } else if (this.vol === 0) this.a.muted = true;
  }
  private setVolume() {
    try {
      this.a.volume = Math.max(0, Math.min(1, this.vol * this.mix));
    } catch {
      /* fine */
    }
  }
  /** heard now (on, playing, not faded out): the beat dips under it */
  get sounding(): boolean {
    return this.want && !!this.station && this.hasSound && !this.a.paused && this.a.readyState >= 3 && !this.a.muted && this.mix > 0.3;
  }
  tick(dt = 1 / 60) {
    if (this.vol !== this.volTo) {
      this.vol = this.volTo > this.vol ? Math.min(this.volTo, this.vol + dt * 2.5) : Math.max(this.volTo, this.vol - dt * 3.3);
      if (this.vol === 0 && !this.want) this.a.muted = true;
    }
    this.setVolume();
    const a = this.a;
    if (!this.station || !this.hasSound || a.readyState < 1) return;
    if (a.currentTime > this.at + VENUS_DIGEST_S || a.currentTime < this.at - 1) {
      try {
        a.currentTime = this.at;
      } catch {
        /* not yet */
      }
    }
    if (a.paused && a.readyState >= 2 && document.visibilityState !== 'hidden') void a.play().catch(() => undefined);
  }
  /** the radio station is open: the element goes back to the pool (its ON AIR borrows it, sound unlocked) */
  suspend() {
    this.token++;
    this.station = null;
    release('audio', this.a);
  }
  revive() {
    this.a = DigestVoice.take();
    this.station = null;
  }
  stop() {
    this.token++;
    release('audio', this.a);
  }
}

// ═══ the static between stations (code-made) ═══════════════════════════════════════════════════════════════════════

/** a radio's hiss and crackle with a faint tuning whistle, louder the further the needle is from a station */
class Static {
  private out: GainNode | null = null;
  private hiss: AudioBufferSourceNode | null = null;
  private whistle: OscillatorNode | null = null;
  private wGain: GainNode | null = null;
  start() {
    const c = audioCtx();
    if (!c || this.out) return;
    try {
      const len = c.sampleRate * 2;
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      // hiss with crackle: white noise, a soft pink tilt, and sparse pops
      let p = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        p = p * 0.86 + w * 0.14;
        d[i] = p * 1.6 + w * 0.25 + (Math.random() < 0.0009 ? (Math.random() * 2 - 1) * 0.9 : 0);
      }
      const out = c.createGain();
      out.gain.value = 0;
      out.connect(masterBus(c));
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2200;
      bp.Q.value = 0.45;
      bp.connect(out);
      const s = c.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      s.connect(bp);
      s.start();
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = 900;
      const wg = c.createGain();
      wg.gain.value = 0;
      o.connect(wg);
      wg.connect(out);
      o.start();
      this.out = out;
      this.hiss = s;
      this.whistle = o;
      this.wGain = wg;
    } catch {
      /* no static: the dial still turns */
    }
  }
  /** how loud (0 … 1) and the whistle's pitch (a station near: low; far: high) */
  set(level: number, off: number) {
    const c = audioCtx();
    if (!c || !this.out) return;
    const k = Math.min(1.4, sfxGain() / 0.35);
    this.out.gain.setTargetAtTime(Math.max(0, level) * 0.16 * k, c.currentTime, 0.04);
    this.whistle?.frequency.setTargetAtTime(380 + Math.min(1, off) * 1400, c.currentTime, 0.05);
    this.wGain?.gain.setTargetAtTime(level > 0.05 ? 0.05 * Math.min(1, off * 3) : 0, c.currentTime, 0.05);
  }
  stop() {
    try {
      this.hiss?.stop();
      this.whistle?.stop();
    } catch {
      /* already */
    }
    this.out?.disconnect();
    this.out = null;
    this.hiss = null;
    this.whistle = null;
    this.wGain = null;
  }
}

// ═══ the beat ══════════════════════════════════════════════════════════════════════════════════════════════════════

/** one of the Venus beats (borrowed tracks until its own come), looping, dipping under a digest */
class VenusBeat {
  private src: AudioBufferSourceNode | null = null;
  private out: GainNode | null = null;
  beat: CypherBeat;
  t0 = 0;
  level = 0.6;
  private started = false;
  private base = 1;
  /** client 2026-12-08: the cloud surf runs on its trial ride BGMs (fast four-on-the-floor); the dial keeps its pool */
  private pool: readonly CypherBeat[];
  constructor(surf = false) {
    this.pool = surf && RIDE_VENUS_BEATS.length ? RIDE_VENUS_BEATS : VENUS_BEATS;
    // client 2026-12-08: the mood Bati was asked for (アゲ / チル) picks the track
    this.beat = pickBeat(this.pool, showLook().mood);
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
  /** `base`: its loudness in this mode (the dial's lounge bed is softer than the surf) */
  async start(base = 1): Promise<boolean> {
    this.base = base;
    if (this.started) {
      this.level = Math.pow(10, this.beat.gainDb / 20) * 0.7 * base;
      this.to(1, 0.4);
      return true;
    }
    this.started = true;
    const c = unlockAudio();
    if (!c || !this.beat.src) return false;
    try {
      const r = await fetch(this.beat.src);
      if (!r.ok) return false;
      const buf = await c.decodeAudioData(await r.arrayBuffer());
      const out = c.createGain();
      this.level = Math.pow(10, this.beat.gainDb / 20) * 0.7 * base;
      out.gain.value = 0;
      out.gain.setTargetAtTime(this.level, c.currentTime, 0.3);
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
      this.src = s;
      this.out = out;
      this.t0 = at + (this.beat.downbeat ?? 0);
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
  /** how close now is to one of its beats (1 on it); 0 before it plays */
  near(): number {
    const c = audioCtx();
    return c && this.src ? onBeat(c.currentTime, this.t0, this.beat.bpm) : 0;
  }
  stop() {
    try {
      this.src?.stop();
    } catch {
      /* already */
    }
    this.src?.disconnect();
    this.out?.disconnect();
    this.src = null;
    this.out = null;
    this.started = false;
  }
}

// ═══ the show ══════════════════════════════════════════════════════════════════════════════════════════════════════

export function VenusShow({ people, own, onClose, auto }: { people: HomePerson[]; own: ProfilePerson | null; onOpenPerson?: (id: string) => void; onClose: () => void; /** client 2026-12-08: started from a thing on the home — watch (the seat) or play (the vehicle); no picker */ auto?: ShowAuto }) {
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<Phase>('pick');
  const [mode, setMode] = useState<VenusShowMode>(auto === 'play' ? 'surf' : 'dial');
  const [tilt, setTilt] = useState(false);
  const [onAir, setOnAir] = useState<Station | null>(null);
  const [gen, setGen] = useState(0);
  const voice = useRef<DigestVoice | null>(null);
  const beat = useRef<VenusBeat | null>(null);
  const noise = useRef<Static | null>(null);
  const everyone = useMemo(() => {
    const list: HomePerson[] = [...people];
    // your own shows too (the show opened from マイラジオ局), after everyone else's
    if (own && own.works.length && !people.some((p) => p.id === own.id)) list.push({ id: own.id, name: own.name, rel: 'own', figure: own.figure, sprite: '', face: null, chibi: own.chibi ?? null, works: own.works });
    return list;
  }, [people, own]);
  // client 2026-12-08 (上空ジャンプ): a huge wave launches the board into the sky; landed on a station, its shows come first
  const jump = useSkyJump({ planet: 'venus', active: mounted && phase === 'surf' && !onAir, people: everyone, continues: true, tilt });
  const stations = useMemo(() => showStations(jump.people), [jump.people]);
  const ownColour = colourOf(own?.works[0]);
  const stageK = useStageScale();
  const ov = Math.min(1.6, stageK);

  useEffect(() => {
    setMounted(true);
    document.body.dataset.raceCover = '1';
    const release = holdMusic(0);
    return () => {
      delete document.body.dataset.raceCover;
      release();
      voice.current?.stop();
      voice.current = null;
      beat.current?.stop();
      beat.current = null;
      noise.current?.stop();
      noise.current = null;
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
      /* refused: drag and keys still work */
    }
  };

  const start = () => {
    // inside the tap: the kept media elements and the audio clock are unlocked here, so the digests may sound later
    primeMedia();
    unlockAudio();
    voice.current ??= new DigestVoice();
    beat.current ??= new VenusBeat(mode === 'surf');
    noise.current ??= new Static();
    playSample('confirm');
    setPhase(mode);
  };

  // the whole show in its maker's radio station, ON AIR; back from it, the show goes on where it was
  const openOnAir = useCallback((s: Station) => {
    playSample('warp');
    buzz('land');
    voice.current?.suspend();
    beat.current?.to(0, 0.2);
    noise.current?.set(0, 0);
    setOnAir(s);
  }, []);
  const closeOnAir = useCallback(() => {
    voice.current?.revive();
    beat.current?.to(1, 0.6);
    setGen((g) => g + 1);
    setOnAir(null);
  }, []);

  useEffect(() => {
    // audit 2026-12-07: Esc leaves the show from any screen, as ← does (not while a work is open over it: that closes first)
    if (onAir) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && leave();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onAir, leave]);

  // client 2026-12-08: Bati over the show — what it can do here; the show waits while the member talks to him
  const held = useShowHeld();
  const label = phase === 'pick' ? 'ショー' : phase === 'dial' ? 'ダイヤルを回す' : '雲のサーフィン';
  useShowBati(mounted && !onAir ? { group: 'venus-show', planet: 'venus', mode: phase, label, kind: phase === 'surf' ? 'play' : 'watch', close: leave, beat: (m) => void beat.current?.swap(m), batiLift: 120 } : null);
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
  const paused = !!onAir;
  return (
    <>
      {createPortal(
        <div
          className="fixed inset-0 z-[1002] overflow-hidden text-white select-none"
          style={{ fontFamily: MAGIC_ROUND, touchAction: 'none', visibility: paused ? 'hidden' : undefined, background: '#3a1630' }}
          data-testid="venus-show"
          data-phase={phase}
        >
          <BrushUi planet="venus" className="contents">
          {phase === 'dial' && voice.current && beat.current && noise.current && (
            <DialRadio stations={stations} voice={voice.current} beat={beat.current} noise={noise.current} gen={gen} paused={paused || held} ov={ov} onAir={openOnAir} />
          )}
          {phase === 'surf' && !jump.away && voice.current && beat.current && (
            <CloudSurf key={jump.rideKey} carry={jump.carry} stations={stations} voice={voice.current} beat={beat.current} gen={gen} paused={paused || held || jump.busy} colour={ownColour} ov={ov} tilt={tilt} onAir={openOnAir} />
          )}

          {/* top bar */}
          <div className="absolute left-0 right-0 flex items-center justify-between gap-2 px-3" style={{ top: 'calc(env(safe-area-inset-top) + 10px)', zIndex: 8 }}>
            <ShowBack onClick={leave} testId="show-back" />
            <ShowTitle>
              <span className="hidden sm:inline">金星のショー ・ </span>
              {phase === 'pick' ? 'ショー' : VENUS_SHOW_MODES.find((m) => m.id === phase)?.label}
            </ShowTitle>
            <div className="flex items-center gap-2">
              {phase === 'surf' && isDeviceOrientation() && !hoverMouse() && (
                <ShowTilt on={tilt} onPress={() => void askTilt()} />
              )}
              <SfxVolumeButton />
            </div>
          </div>

          {phase === 'pick' && (
            <div className="absolute inset-0 flex flex-col items-center overflow-y-auto px-5 pb-6 pt-[calc(env(safe-area-inset-top)+64px)] text-center" style={{ zIndex: 6 }} data-testid="show-pick">
              <img src={VENUS_SHOW_PIC.dialSkyWide} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-70" draggable={false} />
              <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 40%, rgba(58,22,48,.15) 0%, rgba(42,15,34,.86) 82%)' }} />
              <div style={{ zoom: ov }} className="relative my-auto flex w-full max-w-[560px] flex-col items-center gap-3 sm:gap-4">
                <div className="text-[clamp(24px,6.4vw,42px)] font-black tracking-[0.16em] [@media(max-height:480px)]:text-[22px]" style={{ fontFamily: BRUSH_FACE, fontWeight: 400, color: '#ffe2b8', WebkitTextStroke: '0.03em #ffe2b8', textShadow: '0 2px 6px rgba(42,15,34,.7)' }}>
                  金星のショー
                </div>
                <div className="text-sm text-white/85 [@media(max-height:480px)]:hidden">夕焼けの雲の上で、みんなのラジオを楽しもう</div>
                <div className="grid w-full grid-cols-2 gap-2" role="radiogroup" aria-label="あそびかた">
                  {VENUS_SHOW_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={mode === m.id}
                      onClick={() => (playSe('tap'), setMode(m.id))}
                      className="bu-press flex flex-col overflow-hidden rounded-2xl border text-left"
                      style={{ borderColor: mode === m.id ? ownColour : 'rgba(255,255,255,.22)', background: mode === m.id ? tint(ownColour, 0.2) : 'rgba(42,15,34,.62)' }}
                      data-testid={`show-mode-${m.id}`}
                    >
                      <div className="relative aspect-[16/9] max-h-[clamp(64px,22vh,150px)] w-full overflow-hidden [@media(max-height:480px)]:max-h-[60px]">
                        <img src={m.id === 'dial' ? VENUS_SHOW_PIC.cardDial : VENUS_SHOW_PIC.cardSurf} alt="" aria-hidden className="h-full w-full object-cover" draggable={false} />
                      </div>
                      <div className="p-2.5 sm:p-3">
                        <div className="text-base font-black leading-tight" style={{ color: mode === m.id ? '#ffe2b8' : '#fff' }}>
                          {m.label}
                        </div>
                        <div className="text-[11px] font-bold text-white/65">{m.sub}</div>
                        <div className="mt-1 text-[12px] leading-snug text-white/80 [@media(max-height:480px)]:line-clamp-2">{m.blurb}</div>
                      </div>
                    </button>
                  ))}
                </div>
                <InkButton breathe size="lg" onClick={start} disabled={!stations.length} className="mt-2" data-testid="show-go">
                  スタート
                </InkButton>
                {!stations.length && <EmptyState planet="venus" compact />}
                {mode === 'surf' && isDeviceOrientation() && !hoverMouse() && (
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
      {onAir && (
        <Place planet="venus" work={onAir.work} maker={onAir.person.name} more={onAir.person.works} figure={figureOf(onAir.person)} trip={false} accent={colourOf(onAir.work)} onAirNow onBack={closeOnAir} />
      )}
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
function glowSprite(colour: string, size = 128): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d')!;
  const h = size / 2;
  const g = x.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0, tint(colour, 0.75));
  g.addColorStop(0.45, tint(colour, 0.25));
  g.addColorStop(1, tint(colour, 0));
  x.fillStyle = g;
  x.fillRect(0, 0, size, size);
  return c;
}

/** where a cut-out is drawn (its alpha's box, in its own pixels); the whole picture when it cannot be read */
function alphaBox(img: HTMLImageElement): { l: number; t: number; r: number; b: number } {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const all = { l: 0, t: 0, r: iw, b: ih };
  try {
    const k = 128 / Math.max(iw, ih);
    const w = Math.max(4, Math.round(iw * k));
    const h = Math.max(4, Math.round(ih * k));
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

/** the local preview only (no one signed in): a cast back stands in so the surfer can be seen — never in production */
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

const SHOW_CSS = `
@keyframes vsBob { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-1.2%) } }
@keyframes vsDrift { from { transform: translateX(0) } to { transform: translateX(var(--pair)) } }
@keyframes vsRing { 0% { transform: translate(-50%,-50%) scale(.8); opacity: .0 } 15% { opacity: .75 } 100% { transform: translate(-50%,-50%) scale(1.75); opacity: 0 } }
@keyframes vsCard { from { opacity: 0; transform: translateY(10px) scale(.97) } to { opacity: 1; transform: none } }
@keyframes vsFig { from { opacity: 0; transform: translateY(8%) scale(.92) } to { opacity: 1; transform: none } }
@keyframes vsSpark { 0% { transform: translateY(0) scale(.4); opacity: 0 } 20% { opacity: 1 } 100% { transform: translateY(-140px) scale(1); opacity: 0 } }
@keyframes vsNice { 0% { transform: translate(-50%,0) scale(.5); opacity: 0 } 18% { transform: translate(-50%,-10px) scale(1.12); opacity: 1 } 70% { opacity: 1 } 100% { transform: translate(-50%,-34px) scale(1); opacity: 0 } }
@keyframes vsOnAir { 0%,100% { opacity: 1 } 50% { opacity: .45 } }
/* audit 2: reduce motion — the slow drifting and bobbing stop (the show itself still moves) */
@media (prefers-reduced-motion: reduce) { [style*="vsBob"],[style*="vsDrift"],[style*="vsRing"] { animation: none !important } }
`;

/**
 * a cloud strip drifting sideways for ever: the picture at its own shape, at `h` px tall, tiled (each next copy mirrored,
 * so it joins with no seam) as many times as the screen needs, moved one mirrored pair by CSS — no per-frame work, and
 * never cropped (audit 2026-12-07: a cropped top showed as a hard line across a wide screen)
 */
function CloudStrip({ src, aspect, h, w, style, seconds, flip = false }: { src: string; aspect: number; h: number; w: number; style: CSSProperties; seconds: number; flip?: boolean }) {
  const tile = Math.max(1, h * aspect);
  const pairs = Math.ceil(w / (tile * 2)) + 1;
  return (
    <div aria-hidden className="pointer-events-none absolute left-0 overflow-hidden" style={{ width: '100%', height: h, ...style }}>
      <div className="flex h-full" style={{ width: tile * pairs * 2, animation: `vsDrift ${seconds}s linear infinite`, willChange: 'transform', ['--pair' as string]: `${-tile * 2}px` } as CSSProperties}>
        {Array.from({ length: pairs * 2 }, (_, i) => (
          <img key={i} src={src} alt="" className="block h-full shrink-0" style={{ width: tile, transform: (i % 2 === 1) !== flip ? 'scaleX(-1)' : undefined }} draggable={false} />
        ))}
      </div>
    </div>
  );
}

/**
 * the pop-in words' progress (`--said`, read by LyricBurst's CSS) — written only when it moved by a step, and not at all
 * once every word is in (each write restyles every word: audit 2026-12-07, a few frames a second on a slow phone)
 */
function saySaid(el: HTMLDivElement | null, v: number) {
  if (!el) return;
  const q = Math.round(Math.min(1, Math.max(0, v)) * 60) / 60;
  if (el.dataset.said === String(q)) return;
  el.dataset.said = String(q);
  el.style.setProperty('--said', String(q));
}

// ═══ ダイヤルを回す ════════════════════════════════════════════════════════════════════════════════════════════════

/** the dial's face drawn once per size: warm glowing glass, the band's ticks and numbers, the stations' marks */
function drawDialFace(c: HTMLCanvasElement, px: number, stations: readonly Station[]) {
  c.width = c.height = Math.max(8, Math.round(px));
  const x = c.getContext('2d')!;
  const R = c.width / 2;
  x.clearRect(0, 0, c.width, c.height);
  const g = x.createRadialGradient(R, R * 0.9, R * 0.1, R, R, R);
  g.addColorStop(0, '#fff6dc');
  g.addColorStop(0.55, '#ffd9a0');
  g.addColorStop(1, '#e9965f');
  x.fillStyle = g;
  x.beginPath();
  x.arc(R, R, R, 0, Math.PI * 2);
  x.fill();
  // the band's arc
  const at = (a: number, r: number) => [R + Math.sin(a) * r, R - Math.cos(a) * r] as const;
  x.lineCap = 'round';
  x.strokeStyle = 'rgba(120,40,40,.35)';
  x.lineWidth = R * 0.03;
  x.beginPath();
  x.arc(R, R, R * 0.8, angleOf(FM_LO) - Math.PI / 2, angleOf(FM_HI) - Math.PI / 2);
  x.stroke();
  for (let f = FM_LO; f <= FM_HI; f++) {
    const a = angleOf(f);
    const major = f % 4 === 0;
    const [x0, y0] = at(a, R * (major ? 0.66 : 0.72));
    const [x1, y1] = at(a, R * 0.8);
    x.strokeStyle = major ? 'rgba(90,24,30,.85)' : 'rgba(90,24,30,.45)';
    x.lineWidth = major ? R * 0.022 : R * 0.012;
    x.beginPath();
    x.moveTo(x0, y0);
    x.lineTo(x1, y1);
    x.stroke();
    if (major) {
      const [tx, ty] = at(a, R * 0.52);
      x.fillStyle = '#5a1820';
      x.font = `900 ${Math.round(R * 0.13)}px ${MAGIC_ROUND}`;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(String(f), tx, ty);
    }
  }
  // each station: a little jewel of its maker's colour on the arc
  for (const s of stations) {
    const [sx, sy] = at(angleOf(s.freq), R * 0.88);
    const col = colourOf(s.work);
    const gg = x.createRadialGradient(sx, sy, 0, sx, sy, R * 0.07);
    gg.addColorStop(0, '#ffffff');
    gg.addColorStop(0.4, col);
    gg.addColorStop(1, tint(col, 0));
    x.fillStyle = gg;
    x.beginPath();
    x.arc(sx, sy, R * 0.07, 0, Math.PI * 2);
    x.fill();
  }
  x.fillStyle = 'rgba(90,24,30,.7)';
  x.font = `800 ${Math.round(R * 0.1)}px ${MAGIC_ROUND}`;
  x.textAlign = 'center';
  x.fillText('FM', R, R * 1.42);
  x.font = `700 ${Math.round(R * 0.075)}px ${MAGIC_ROUND}`;
  x.fillText('MHz', R, R * 1.6);
}

function DialRadio({
  stations,
  voice,
  beat,
  noise,
  gen,
  paused,
  ov,
  onAir,
}: {
  stations: Station[];
  voice: DigestVoice;
  beat: VenusBeat;
  noise: Static;
  gen: number;
  paused: boolean;
  ov: number;
  onAir: (s: Station) => void;
}) {
  const n = stations.length;
  const { w: W, h: H } = useViewport();
  const [ready, setReady] = useState(false);
  const [box, setBox] = useState(RADIO_BOX);
  /** the station tuned now (−1 between stations) and a new key each time one is tuned */
  const [tuned, setTuned] = useState<{ i: number; k: number }>({ i: -1, k: 0 });
  const [hint, setHint] = useState(true);
  const face = useRef<HTMLCanvasElement | null>(null);
  const needle = useRef<HTMLDivElement | null>(null);
  const readout = useRef<HTMLSpanElement | null>(null);
  const fuzz = useRef<HTMLCanvasElement | null>(null);
  const wordsRef = useRef<HTMLDivElement | null>(null);
  const dialEl = useRef<HTMLDivElement | null>(null);
  const freqs = useMemo(() => stations.map((s) => s.freq), [stations]);
  // the first sweep is slow (the hint is read while the needle travels in through the static)
  const st = useRef({ freq: FM_LO + 0.6, phase: 'sweep' as 'sweep' | 'tuned' | 'drag', from: FM_LO + 0.6, to: freqs[0] ?? 88, t0: 0, cur: 0, span: (DIAL.sweep * 1.8) as number, grab: 0, grabFreq: 0, ducked: null as boolean | null, saidAt: 0, last: -1 });
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  // client 2026-12-08 (雰囲気を上げる): sparkles drifting over the clouds, notes floating up from the radio on the beat
  // while a station plays, the radio's glow breathing with it (stage/Motes; driven by the dial's one loop)
  const motesCv = useRef<HTMLCanvasElement | null>(null);
  const motes = useRef<Motes | null>(null);
  // stage 2 polish (client 2026-12-14, グローなし): the radio's sound is painted — petals of rose, peach and cream paint and
  // gilt flecks curling up from the speaker on the beat (VenusInk), a ring of paint thrown out when a station comes in
  const inkCv = useRef<HTMLCanvasElement | null>(null);
  const ink = useRef<InkTrail>(new InkTrail(null, 160));
  const inkDirty = useRef(false);
  const geo = useRef({ x: 0, y: 0, w: 0, beat: -1, colour: '' });
  useEffect(() => {
    let live = true;
    void loadVenusInk(VENUS_INK.rose).then((a) => live && ink.current.setArt(a));
    const cv = inkCv.current;
    const fit = () => {
      if (!cv) return;
      const d = Math.min(1.5, window.devicePixelRatio || 1);
      cv.width = Math.round(window.innerWidth * d);
      cv.height = Math.round(window.innerHeight * d);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => {
      live = false;
      window.removeEventListener('resize', fit);
    };
  }, []);
  useEffect(() => {
    const cv = motesCv.current;
    if (!cv) return;
    motes.current = new Motes(cv, { count: 30, colours: ['#fff6e2', '#ffd27a', '#ffe9b0'], area: [0, 0.05, 1, 0.95], rise: 5, size: [1.2, 2.8], emit: 'notes', blend: 'source-over' });
    const on = () => motes.current?.resize(window.innerWidth, window.innerHeight);
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

  // the pictures, decoded before the first frame (Safari draws an undecoded picture as nothing); the radio's measured box
  useEffect(() => {
    let live = true;
    void (async () => {
      const P = VENUS_SHOW_PIC;
      const [b] = await Promise.all([
        fetch(`${P.radio.replace(/\.webp$/, '.json')}`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        loadDecoded(P.dialSky),
        loadDecoded(P.dialSkyWide),
        loadDecoded(P.radio),
        loadDecoded(P.cloudFront),
        loadDecoded(P.cloudMid),
        ...stations.flatMap((s) => [picOf(s), figureOf(s.person)].filter((u): u is string => !!u).map((u) => loadDecoded(u))),
      ]);
      if (!live) return;
      if (b && Array.isArray(b.screen) && Array.isArray(b.dial)) setBox({ screen: b.screen, dial: b.dial, aspect: b.aspect ?? RADIO_BOX.aspect });
      setReady(true);
    })();
    return () => {
      live = false;
    };
  }, [stations]);

  useEffect(() => {
    void beat.start(0.55);
    noise.start();
    const id = setTimeout(() => setHint(false), 6500);
    return () => {
      clearTimeout(id);
      beat.to(0, 0.3);
      noise.set(0, 0);
      setTimeout(() => beat.stop(), 700);
    };
  }, [beat, noise]);

  // back from ON AIR: the station plays again from its digest
  useEffect(() => {
    st.current.last = -1;
    st.current.ducked = null;
  }, [gen]);

  // where the radio is drawn: as big as the screen allows, the cut-in's strip above it, the card below (or beside)
  const wide = W > H * 1.05;
  // sideways the cut-in and the card sit to the right of the radio, so the radio takes the whole height
  const top = wide ? 62 : 64 + Math.min(300, Math.max(150, H * 0.3)) * 0.68 * Math.min(1.3, ov);
  // (sideways the radio's feet sink into the front clouds, never its dial: they cover the lowest ~8 %)
  const bottom = wide ? Math.max(14, H * 0.04) : Math.max(150, H * 0.2);
  const rh = Math.max(180, Math.min(H - top - bottom, ((wide ? W * 0.44 : W * 0.86) / box.aspect), 900));
  const rw = rh * box.aspect;
  const rx = wide ? Math.max(16, W * 0.27 - rw / 2) : (W - rw) / 2;
  const ry = wide ? Math.max(top, (H - rh) / 2 + 8) : top + Math.max(0, (H - top - bottom - rh) / 2);
  const dR = box.dial[2] * rw;
  const dcx = box.dial[0] * rw;
  const dcy = box.dial[1] * rh;

  useEffect(() => {
    if (face.current) drawDialFace(face.current, dR * 2 * Math.min(2, window.devicePixelRatio || 1), stations);
  }, [dR, stations, ready]);
  geo.current.x = rx + rw / 2;
  geo.current.y = ry + rh * 0.55;
  geo.current.w = rw;

  // the dial's loop: the needle, the readout, the static and the signal (no React per frame)
  useEffect(() => {
    if (!ready || !n) return;
    let raf = 0;
    let last = performance.now();
    const s = st.current;
    s.t0 = last / 1000;
    const fz = fuzz.current;
    const fx = fz?.getContext('2d') ?? null;
    const img = fx ? fx.createImageData(fz!.width, fz!.height) : null;
    let frame = 0;
    const tick = (nowMs: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (nowMs - last) / 1000);
      if (pausedRef.current) {
        // ON AIR is open: the dial's clock waits (its sweep or its rest picks up where it was)
        s.t0 += (nowMs - last) / 1000;
        last = nowMs;
        return;
      }
      last = nowMs;
      const now = nowMs / 1000;
      frame++;
      if (s.phase === 'sweep') {
        const k = (now - s.t0) / s.span;
        s.freq = sweepAt(s.from, s.to, k);
        if (k >= 1) {
          s.freq = s.to;
          s.phase = 'tuned';
          s.t0 = now;
        }
      } else if (s.phase === 'tuned' && now - s.t0 > DIAL.dwell) {
        // on to the next station
        s.from = s.freq;
        s.cur = stepOf(s.cur, 1, n);
        s.to = freqs[s.cur];
        s.span = Math.abs(s.to - s.from) > 16 ? DIAL.sweep * 1.5 : DIAL.sweep;
        s.phase = 'sweep';
        s.t0 = now;
        playSample('tap', 0.4);
      }
      const near = nearestStation(s.freq, freqs);
      const sig = near >= 0 ? signalOf(s.freq, freqs[near]) : 0;
      const tunedNow = s.phase === 'tuned' && sig > 0.95 ? near : -1;
      // the station under the needle plays (its sound as clear as the signal; static takes the rest)
      if (sig > 0.02 && voice.station !== stations[near]) voice.show(stations[near], true);
      voice.mix = sig;
      voice.tick(dt);
      noise.set(sig >= 0.999 ? 0 : (1 - sig) * (s.phase === 'tuned' ? 0.5 : 1), near >= 0 ? Math.abs(s.freq - freqs[near]) : 1);
      if (tunedNow !== s.last) {
        s.last = tunedNow;
        if (tunedNow >= 0) {
          s.saidAt = now + 0.35;
          buzz('tap');
          // the station comes in: a ring of paint and gilt thrown out of the speaker
          if (geo.current.w > 0) ink.current.burst(geo.current.x, geo.current.y, geo.current.w * 0.16, 18);
        }
        setTuned((t) => ({ i: tunedNow, k: tunedNow >= 0 ? t.k + 1 : t.k }));
      }
      const duck = voice.sounding;
      if (duck !== s.ducked) {
        s.ducked = duck;
        beat.to(duck ? 0.22 : 1, duck ? 0.15 : 0.5);
      }
      saySaid(wordsRef.current, (now - s.saidAt) / 3.2);
      if (needle.current) needle.current.style.transform = `translate(-50%, -100%) rotate(${angleOf(s.freq)}rad)`;
      if (readout.current && frame % 3 === 0) readout.current.textContent = fm(s.freq);
      {
        const c = audioCtx();
        const pulse = c && beat.t0 > 0 ? beatPulse(c.currentTime, beat.t0, beat.beat.bpm, 4) : beatPulse(now, 0, 84, 4) * 0.5;
        const m = motes.current;
        if (m) {
          const st0 = stations[tunedNow >= 0 ? tunedNow : s.cur];
          const hex = st0 ? colourOf(st0.work) : '';
          if (hex && hex !== geo.current.colour) {
            geo.current.colour = hex;
            m.setColours(['#fff1d6', hex, '#ffe39a']);
          }
          // a note or two from the radio's speaker on every other beat while a station is clear
          if (tunedNow >= 0) {
            const bt = c && beat.t0 > 0 ? Math.floor(((c.currentTime - beat.t0) * beat.beat.bpm) / 60) : Math.floor((now * 84) / 60);
            if (bt !== geo.current.beat) {
              geo.current.beat = bt;
              // from the speaker's sides, drifting out (the space above the radio is the cut-in's)
              const side = bt % 4 === 0 ? -1 : 1;
              if (bt % 2 === 0) m.burst(geo.current.x + side * geo.current.w * 0.36, geo.current.y, 1 + (bt % 8 === 0 ? 1 : 0), now, 20, side * 55);
              // painted petals curling up from both sides of the speaker, more on the bar's first beat
              const pw = geo.current.w * 0.12;
              for (let k = 0; k < (bt % 4 === 0 ? 3 : 1); k++)
                for (const sd of [-1, 1]) ink.current.drift(geo.current.x + sd * geo.current.w * (0.3 + Math.random() * 0.12), geo.current.y + (Math.random() - 0.5) * pw, pw * (1.1 + sig * 0.4));
            }
          }
          m.frame(now, dt, pulse * (0.4 + sig * 0.6));
        }
        const icv = inkCv.current;
        if (icv && (ink.current.count || inkDirty.current)) {
          const ix = icv.getContext('2d');
          if (ix) {
            const d = icv.width / Math.max(1, window.innerWidth);
            ix.setTransform(1, 0, 0, 1, 0, 0);
            ix.clearRect(0, 0, icv.width, icv.height);
            ix.setTransform(d, 0, 0, d, 0, 0);
            ink.current.draw(ix, Math.min(dt, 0.05));
            inkDirty.current = ink.current.count > 0;
          }
        }
      }
      // the screen's snow: as strong as the static, a fresh grain every other frame
      if (fz && fx && img) {
        const a = 1 - sig;
        fz.style.opacity = String(Math.min(0.92, a * 1.1));
        // clear: the snow layer is not composited at all
        fz.style.display = a > 0.02 ? '' : 'none';
        if (a > 0.02 && frame % 2 === 0) {
          const d = img.data;
          for (let i = 0; i < d.length; i += 4) {
            const v = (Math.random() * 255) | 0;
            d[i] = v;
            d[i + 1] = (v * 0.86) | 0;
            d[i + 2] = (v * 0.8) | 0;
            d[i + 3] = 255;
          }
          fx.putImageData(img, 0, 0);
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ready, n, freqs, stations, voice, beat, noise]);

  // tune by hand: drag round the dial (relative to where it was grabbed); let go and it settles on the nearest station
  const onDialDown = (e: RPointerEvent) => {
    const el = dialEl.current;
    if (!el) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const r = el.getBoundingClientRect();
    const s = st.current;
    s.phase = 'drag';
    s.grab = pointerAngle(e.clientX, e.clientY, r.left + r.width / 2, r.top + r.height / 2);
    s.grabFreq = s.freq;
    setHint(false);
  };
  const onDialMove = (e: RPointerEvent) => {
    const s = st.current;
    const el = dialEl.current;
    if (s.phase !== 'drag' || !el) return;
    const r = el.getBoundingClientRect();
    let d = pointerAngle(e.clientX, e.clientY, r.left + r.width / 2, r.top + r.height / 2) - s.grab;
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    s.freq = Math.max(FM_LO, Math.min(FM_HI, freqAtAngle(angleOf(s.grabFreq) + d * 0.8)));
  };
  const onDialUp = () => {
    const s = st.current;
    if (s.phase !== 'drag') return;
    const near = nearestStation(s.freq, freqs);
    s.cur = Math.max(0, near);
    s.from = s.freq;
    s.to = freqs[s.cur] ?? s.freq;
    s.span = Math.max(0.25, Math.min(0.8, Math.abs(s.to - s.from) * 0.4));
    s.phase = 'sweep';
    s.t0 = performance.now() / 1000;
  };
  const skip = (d: number) => {
    const s = st.current;
    if (!n) return;
    playSample('tap', 0.6);
    s.from = s.freq;
    s.cur = stepOf(s.phase === 'tuned' || s.last >= 0 ? s.cur : nearestStation(s.freq, freqs), d, n);
    s.to = freqs[s.cur];
    s.span = DIAL.sweep * 0.8;
    s.phase = 'sweep';
    s.t0 = performance.now() / 1000;
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') skip(1);
      else if (e.key === 'ArrowLeft') skip(-1);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, freqs]);

  const cur = tuned.i >= 0 ? stations[tuned.i] : null;
  // the card shows the station the needle is heading for while it sweeps
  const shown = cur ?? stations[st.current.cur] ?? null;
  const col = shown ? colourOf(shown.work) : VENUS;
  const pic = shown ? picOf(shown) : null;
  // Bati: the station the dial is on, ← → and ON AIR (the show's group)
  useShowBati({
    group: 'venus-show',
    planet: 'venus',
    mode: 'dial',
    label: 'ダイヤルを回す',
    kind: 'watch',
    get now() {
      const x = tuned.i >= 0 ? stations[tuned.i] : (stations[st.current.cur] ?? null);
      return x ? { title: (x.work.title || '').split('\n')[0], maker: x.person.name, makerId: x.person.id } : null;
    },
    next: () => skip(1),
    prev: () => skip(-1),
    open: () => {
      const x = tuned.i >= 0 ? stations[tuned.i] : (stations[st.current.cur] ?? null);
      if (x) onAir(x);
    },
  });
  const fig = shown ? figureOf(shown.person) : null;
  const sky = wide ? VENUS_SHOW_PIC.dialSkyWide : VENUS_SHOW_PIC.dialSky;
  const [sx, sy, sw, sh] = box.screen;
  // stage 2 polish: the card and its buttons leave Bati's corner (bottom right, ~78 px × --bu) free on every size
  const cardStyle: CSSProperties = wide
    ? { left: rx + rw + Math.max(16, W * 0.03), right: BATI_ROOM, bottom: 'calc(env(safe-area-inset-bottom) + 14px)' }
    : { left: 16, right: BATI_ROOM, bottom: 'calc(env(safe-area-inset-bottom) + 14px)' };
  return (
    <div className="absolute inset-0" data-testid="show-dial" data-stations={n} data-tuned={tuned.i}>
      <style>{SHOW_CSS}</style>
      <img src={sky} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" draggable={false} />
      <CloudStrip src={VENUS_SHOW_PIC.cloudMid} aspect={CLOUD_MID_ASPECT} h={H * (wide ? 0.24 : 0.16)} w={W} style={{ bottom: wide ? '22%' : '26%', opacity: 0.95 }} seconds={140} />
      <canvas ref={motesCv} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: 3 }} data-testid="dial-motes" />
      <canvas ref={inkCv} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: 3 }} data-testid="dial-ink" />
      {!ready && (
        <ShowLoading text="ラジオを出す準備中…" testId="show-load" z={3} />
      )}
      {ready && (
        <div className="absolute" style={{ left: rx, top: ry, width: rw, height: rh, animation: 'vsBob 5s ease-in-out infinite', willChange: 'transform', zIndex: 2 }} data-testid="dial-radio">
          {/* the screen (behind the radio's see-through screen): the show's picture, the maker's figure, the snow */}
          <button type="button" className="absolute overflow-hidden" style={{ left: `${sx * 100}%`, top: `${sy * 100}%`, width: `${sw * 100}%`, height: `${sh * 100}%`, background: `linear-gradient(180deg, ${tint(col, 0.5)}, #3a1630)` }} onClick={() => shown && onAir(shown)} aria-label="この番組を聴く" data-cut-focus="" data-testid="dial-screen">
            {pic && <img src={pic} alt="" className="absolute inset-0 h-full w-full object-cover" style={{ opacity: 0.55 }} draggable={false} />}
            <div className="absolute inset-0" style={{ background: `radial-gradient(circle at 50% 70%, ${tint(col, 0.35)}, transparent 70%), linear-gradient(180deg, rgba(58,22,48,.1), rgba(58,22,48,.55))` }} />
            {fig && cur && <img key={tuned.k} src={fig} alt="" className="absolute bottom-0 left-1/2 h-[92%] w-auto max-w-none -translate-x-1/2 object-contain" style={{ animation: 'vsFig .5s ease-out both' }} draggable={false} data-testid="dial-figure" />}
            <canvas ref={fuzz} width={96} height={64} className="absolute inset-0 h-full w-full" style={{ imageRendering: 'pixelated', opacity: 1, mixBlendMode: 'normal' }} />
            <div className="absolute inset-0" style={{ background: 'repeating-linear-gradient(180deg, rgba(255,255,255,.05) 0 1px, transparent 1px 3px), linear-gradient(160deg, rgba(255,255,255,.22), transparent 40%)' }} />
            {cur && (
              <span className="absolute left-[8%] top-[10%] inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[clamp(10px,2.8vw,14px)] tracking-widest text-white" style={{ background: 'rgba(42,15,34,.6)', fontFamily: BRUSH_FACE }}>
                <i className="block h-2 w-2 rounded-full bg-[#ff3b5c]" style={{ animation: 'vsOnAir 1.4s ease-in-out infinite' }} />
                放送中
              </span>
            )}
          </button>
          {/* the dial's face (behind the radio's see-through window) */}
          <canvas ref={face} aria-hidden className="pointer-events-none absolute" style={{ left: dcx - dR, top: dcy - dR, width: dR * 2, height: dR * 2, borderRadius: '50%' }} />
          <img src={VENUS_SHOW_PIC.radio} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" draggable={false} />
          {/* the needle and its cap, turned by the loop */}
          <div ref={needle} aria-hidden className="pointer-events-none absolute" style={{ left: dcx, top: dcy, width: Math.max(3, dR * 0.05), height: dR * 0.84, transformOrigin: '50% 100%', transform: 'translate(-50%, -100%)', background: 'linear-gradient(180deg, #e0404f, #8c1424)', borderRadius: 4, boxShadow: '0 1px 2px rgba(42,15,34,.55)' }} />
          <i aria-hidden className="pointer-events-none absolute block rounded-full" style={{ left: dcx - dR * 0.11, top: dcy - dR * 0.11, width: dR * 0.22, height: dR * 0.22, background: 'radial-gradient(circle at 35% 30%, #fff4c8, #d4a64a 55%, #7a5418)', boxShadow: '0 2px 6px rgba(0,0,0,.4)' }} />
          {/* the dial is a handle: drag it round */}
          <div ref={dialEl} className="absolute cursor-grab rounded-full" style={{ left: dcx - dR * 1.2, top: dcy - dR * 1.2, width: dR * 2.4, height: dR * 2.4, touchAction: 'none' }} onPointerDown={onDialDown} onPointerMove={onDialMove} onPointerUp={onDialUp} onPointerCancel={onDialUp} aria-label="ダイヤル（まわして選局）" role="slider" aria-valuemin={FM_LO} aria-valuemax={FM_HI} aria-valuenow={shown?.freq ?? FM_LO} data-testid="dial-knob" />
        </div>
      )}
      <CloudStrip src={VENUS_SHOW_PIC.cloudFront} aspect={CLOUD_FRONT_ASPECT} h={H * (wide ? 0.13 : 0.19)} w={W} style={{ bottom: 0, zIndex: 3 }} seconds={90} flip />
      {ready && hint && !cur && (
        <div className="pointer-events-none absolute left-0 right-0 px-4 text-center" style={{ top: 'calc(env(safe-area-inset-top) + 70px)', zIndex: 5 }}>
          <InkLine style={{ fontSize: 'calc(13px * var(--bu, 1))', whiteSpace: 'nowrap' }} testId="dial-hint">
            ダイヤルはひとりでに回るよ ・ まわしてもOK
          </InkLine>
        </div>
      )}
      {cur && (
        <AnimeCutIn
          key={tuned.k}
          out={false}
          name={cur.person.name}
          face={figureOf(cur.person)}
          colour={col}
          words={popWords(cur.work.text, titleOf(cur)).join('　')}
          wordsKey={String(tuned.k)}
          wordsRef={wordsRef}
          zoom={ov}
          style={{ top: 'calc(env(safe-area-inset-top) + 64px)', left: wide ? rx + rw + 8 : 0, zIndex: 6 }}
          testId="dial-card"
        />
      )}
      {/* the station card and its buttons */}
      {ready && shown && (
        <div className="absolute flex flex-col items-center gap-2" style={{ ...cardStyle, zIndex: 7 }}>
          <StationInk key={`${st.current.cur}-${tuned.k}`} station={shown} colour={col} testId="dial-station" readout={readout} />
          <div className="flex items-center gap-2">
            <InkIconButton label="まえの局" onClick={() => skip(-1)} data-testid="dial-prev">
              <Arrow dir={-1} />
            </InkIconButton>
            <InkButton breathe strokeKey="venus-listen" onClick={() => onAir(shown)} data-testid="dial-stop">
              この局を聴く
            </InkButton>
            <InkIconButton label="つぎの局" onClick={() => skip(1)} data-testid="dial-next">
              <Arrow dir={1} />
            </InkIconButton>
          </div>
        </div>
      )}
    </div>
  );
}

/** a brush arrow (‹ ›) for the stations' ink buttons */
function Arrow({ dir }: { dir: 1 | -1 }) {
  return (
    <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ transform: dir < 0 ? 'scaleX(-1)' : undefined }}>
      <path d="M8.6 4.8c2.6 2.4 5 4.7 7.2 7.3-2.3 2.4-4.7 4.6-7 7.1" />
    </svg>
  );
}

/**
 * A station on a stroke of night ink (stage 2 polish, client 2026-12-14): FM in the brush face, whose station, the show's
 * title; never glass, never a glow. The title wraps by phrase over at most two lines instead of being cut off.
 */
function StationInk({ station, colour, testId, readout, pic }: { station: Station; colour: string; testId: string; readout?: RefObject<HTMLSpanElement | null>; pic?: string | null }) {
  return (
    <div className="bu-ink-in relative flex w-full max-w-[calc(460px*var(--bu,1))] items-center gap-3 px-4 py-2.5" data-testid={testId}>
      <span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: '#2a0f22', opacity: 0.86, ...panelMask(`venus-station-${station.person.id}`) }} />
      {pic !== undefined && (
        <span className="relative h-[calc(52px*var(--bu,1))] w-[calc(52px*var(--bu,1))] shrink-0 overflow-hidden rounded-[10px]" style={{ background: tint(colour, 0.4) }}>
          {pic && <img src={pic} alt="" className="h-full w-full object-cover" draggable={false} />}
        </span>
      )}
      {pic === undefined && (
      <span className="relative shrink-0 text-center" style={{ minWidth: 'calc(58px * var(--bu, 1))', fontFamily: BRUSH_FACE }}>
        <span className="block tracking-[0.2em] text-white/75" style={{ fontSize: 'calc(11px * var(--bu, 1))' }}>
          FM
        </span>
        <span className="block leading-none" style={{ fontSize: 'calc(22px * var(--bu, 1))', color: '#ffe2b8', WebkitTextStroke: '0.02em #ffe2b8' }}>
          <span ref={readout}>{fm(station.freq)}</span>
        </span>
      </span>
      )}
      <span className="relative min-w-0 flex-1 text-left">
        {pic !== undefined && (
          <span className="block tracking-[0.12em] text-white/80" style={{ fontFamily: BRUSH_FACE, fontSize: 'calc(11.5px * var(--bu, 1))' }}>
            FM {fm(station.freq)}
          </span>
        )}
        <span className="block truncate" style={{ fontFamily: BRUSH_FACE, fontSize: `calc(${nameFont(`${station.person.name}のラジオ局`, pic !== undefined ? 200 : 210)}px * var(--bu, 1))`, color: lift(colour), WebkitTextStroke: `0.02em ${lift(colour)}` }}>
          {station.person.name}のラジオ局
        </span>
        <span className="block font-bold text-white/90" style={{ fontSize: 'calc(12.5px * var(--bu, 1))', lineHeight: 1.35, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', wordBreak: 'keep-all', overflowWrap: 'break-word' }}>
          {phraseWrap(titleOf(station))}
        </span>
      </span>
    </div>
  );
}

/** the station name's size (px at --bu 1): 16, smaller for a long name so it fits the card's `room` px on one line */
function nameFont(text: string, room: number): number {
  const ems = [...text].reduce((a, c) => a + (/[\x20-\x7e]/.test(c) ? 0.62 : 1), 0);
  return Math.max(11, Math.min(16, Math.floor((room / ems) * 10) / 10));
}

/** a maker's colour lifted toward cream until it reads on night ink (dark colours would vanish) */
function lift(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#ffe2b8';
  const n = parseInt(m[1], 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum < 0.55) {
    const k = Math.min(0.75, (0.62 - lum) / 0.62 + 0.25);
    r = Math.round(r + (255 - r) * k);
    g = Math.round(g + (242 - g) * k);
    b = Math.round(b + (226 - b) * k);
  }
  return `rgb(${r}, ${g}, ${b})`;
}

// ═══ 雲のサーフィン ════════════════════════════════════════════════════════════════════════════════════════════════

interface SurfArt {
  sky: HTMLImageElement | null;
  skyWide: HTMLImageElement | null;
  puffs: (HTMLCanvasElement | null)[];
  waves: (HTMLCanvasElement | null)[];
  isles: (HTMLCanvasElement | null)[];
  beacons: (HTMLCanvasElement | null)[];
  surfer: HTMLCanvasElement | null;
  bubbles: HTMLCanvasElement[];
  glow: HTMLCanvasElement | null;
  gold: HTMLCanvasElement | null;
}

/**
 * you on your cloud board seen from BEHIND: your own back view (lib/talk/ownBack: the painted back, else your look as a
 * dark figure) standing on the board, the board's near edge drawn again over the feet. No back: the board alone.
 */
function surferOf(board: HTMLImageElement | null, back: HTMLImageElement | null, dark: boolean): HTMLCanvasElement {
  const W = 512;
  const H = 720;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  let feet = H * 0.82;
  if (board) {
    const bb = alphaBox(board);
    const k = (W * 0.98) / Math.max(1, bb.r - bb.l);
    const bw = board.naturalWidth * k;
    const bh = board.naturalHeight * k;
    const dx = W / 2 - ((bb.l + bb.r) / 2) * k;
    const dy = H - bb.b * k;
    x.drawImage(board, dx, dy, bw, bh);
    feet = dy + ((bb.t + bb.b) / 2) * k + (bb.b - bb.t) * k * 0.12;
  }
  if (back && back.naturalWidth) {
    const bx = alphaBox(back);
    const k = Math.min((feet * 0.94) / Math.max(1, bx.b - bx.t), (W * 0.8) / Math.max(1, bx.r - bx.l));
    const dw = back.naturalWidth * k;
    const dh = back.naturalHeight * k;
    const dx = W / 2 - ((bx.l + bx.r) / 2) * k;
    const dy = feet - bx.b * k;
    if (dark) {
      const f = document.createElement('canvas');
      f.width = W;
      f.height = H;
      const fx = f.getContext('2d')!;
      fx.drawImage(back, dx, dy, dw, dh);
      fx.globalCompositeOperation = 'source-atop';
      const g = fx.createLinearGradient(0, dy, 0, dy + dh);
      g.addColorStop(0, '#5a2a4a');
      g.addColorStop(1, '#2a0f22');
      fx.fillStyle = g;
      fx.fillRect(0, 0, W, H);
      x.drawImage(f, 0, 0);
    } else x.drawImage(back, dx, dy, dw, dh);
    if (board) {
      // the board's near half over the feet
      x.save();
      x.beginPath();
      x.rect(0, feet + (H - feet) * 0.35, W, H);
      x.clip();
      x.globalAlpha = 0.85;
      const bb = alphaBox(board);
      const k = (W * 0.98) / Math.max(1, bb.r - bb.l);
      x.drawImage(board, W / 2 - ((bb.l + bb.r) / 2) * k, H - bb.b * k, board.naturalWidth * k, board.naturalHeight * k);
      x.restore();
    }
  }
  return c;
}

/**
 * quality pass 2026-12-08 (proposal #1: the ride's vehicle is the home's): you standing on the home's own sunset
 * surfboard, seen from behind — the board lying flat, its nose away from us (the picture: tail at the bottom, nose at the
 * top); your feet on its back third, the board's tail drawn again over your heels. Same 512 × 720 box as surferOf.
 */
function surferBack(board: HTMLImageElement, back: HTMLImageElement | null, dark: boolean): HTMLCanvasElement {
  const W = 512;
  const H = 720;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  const bb = alphaBox(board);
  const k = Math.min((W * 0.96) / Math.max(1, bb.r - bb.l), (H * 0.8) / Math.max(1, bb.b - bb.t));
  const bw = board.naturalWidth * k;
  const bh = board.naturalHeight * k;
  const dx = W / 2 - ((bb.l + bb.r) / 2) * k;
  const dy = H - bb.b * k;
  x.drawImage(board, dx, dy, bw, bh);
  const top = dy + bb.t * k;
  const feet = top + (bb.b - bb.t) * k * 0.56;
  if (back && back.naturalWidth) {
    const bx = alphaBox(back);
    const kk = Math.min((feet * 0.92) / Math.max(1, bx.b - bx.t), (W * 0.62) / Math.max(1, bx.r - bx.l));
    const dw = back.naturalWidth * kk;
    const dh = back.naturalHeight * kk;
    const ddx = W / 2 - ((bx.l + bx.r) / 2) * kk;
    const ddy = feet - bx.b * kk;
    // a soft contact shadow on the board
    x.fillStyle = 'rgba(90,30,60,.28)';
    x.beginPath();
    x.ellipse(W / 2, feet, (bx.r - bx.l) * kk * 0.36, (bx.r - bx.l) * kk * 0.08, 0, 0, Math.PI * 2);
    x.fill();
    if (dark) {
      const f = document.createElement('canvas');
      f.width = W;
      f.height = H;
      const fx = f.getContext('2d')!;
      fx.drawImage(back, ddx, ddy, dw, dh);
      fx.globalCompositeOperation = 'source-atop';
      const g = fx.createLinearGradient(0, ddy, 0, ddy + dh);
      g.addColorStop(0, '#5a2a4a');
      g.addColorStop(1, '#2a0f22');
      fx.fillStyle = g;
      fx.fillRect(0, 0, W, H);
      x.drawImage(f, 0, 0);
    } else x.drawImage(back, ddx, ddy, dw, dh);
    // the tail of the board over the heels
    x.save();
    x.beginPath();
    x.rect(0, feet + (H - feet) * 0.18, W, H);
    x.clip();
    x.globalAlpha = 0.9;
    x.drawImage(board, dx, dy, bw, bh);
    x.restore();
  }
  return c;
}

/** a station's bubble: glass with its maker's figure inside, a ring of their colour, FM on a ribbon under it — drawn once */
function bubbleOf(s: Station, fig: HTMLImageElement | null): HTMLCanvasElement {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S + 56;
  const x = c.getContext('2d')!;
  const col = colourOf(s.work);
  const R = S / 2 - 10;
  const cx = S / 2;
  const cy = S / 2;
  // (stage 2 polish: no glowing halo round the bubble — its rim is painted below)
  const inner = x.createRadialGradient(cx, cy * 0.8, R * 0.1, cx, cy, R);
  inner.addColorStop(0, 'rgba(255,248,230,.55)');
  inner.addColorStop(1, tint(col, 0.35));
  x.fillStyle = inner;
  x.beginPath();
  x.arc(cx, cy, R, 0, Math.PI * 2);
  x.fill();
  if (fig && fig.naturalWidth) {
    x.save();
    x.beginPath();
    x.arc(cx, cy, R - 4, 0, Math.PI * 2);
    x.clip();
    const b = alphaBox(fig);
    const k = Math.min((R * 1.8) / Math.max(1, b.b - b.t), (R * 1.7) / Math.max(1, b.r - b.l));
    x.drawImage(fig, cx - ((b.l + b.r) / 2) * k, cy + R * 0.92 - b.b * k, fig.naturalWidth * k, fig.naturalHeight * k);
    x.restore();
  }
  // the glass: a rim of the colour painted in brush dabs (a flat ring when the atlas is not there) and a white glint
  const rim = strokesIn(col);
  if (rim.length) {
    const ring: { x: number; y: number }[] = [];
    for (let k = 0; k <= 24; k++) ring.push({ x: cx + Math.cos((k / 24) * Math.PI * 2) * (R - 4), y: cy + Math.sin((k / 24) * Math.PI * 2) * (R - 4) });
    paintLine(x, ring, rim, 9, 0.95, s.freq * 10);
  } else {
    x.lineWidth = 7;
    x.strokeStyle = col;
    x.beginPath();
    x.arc(cx, cy, R - 3, 0, Math.PI * 2);
    x.stroke();
  }
  x.lineWidth = 3;
  x.strokeStyle = 'rgba(255,255,255,.85)';
  x.beginPath();
  x.arc(cx, cy, R - 12, Math.PI * 1.08, Math.PI * 1.42);
  x.stroke();
  // FM 00.0 under it, on a stroke of night ink (it was a pill)
  const band = strokesIn('#2a0f22', 200);
  if (band.length) {
    const b0 = band[0];
    const bw = 170;
    const bh = Math.min(52, bw * (b0.height / b0.width) * 1.6);
    x.globalAlpha = 0.9;
    x.drawImage(b0, cx - bw / 2, S + 24 - bh / 2, bw, bh);
    x.globalAlpha = 1;
  } else {
    x.fillStyle = 'rgba(42,15,34,.78)';
    x.beginPath();
    x.roundRect(cx - 66, S + 4, 132, 40, 20);
    x.fill();
  }
  x.fillStyle = '#ffe2b8';
  x.font = `24px ${BRUSH_FACE}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(`FM ${fm(s.freq)}`, cx, S + 25);
  return c;
}

/** room kept at the right for Bati's corner (its figure and keys sit bottom right on every planet screen) */
const BATI_ROOM = 'max(16px, calc(78px * var(--bu, 1)), env(safe-area-inset-right))';
/** the big digest panel in the surf: below the cut-in once it narrowed (stage 2 polish: lower — the cut-in's figure sat
 *  on the card on the bigger phones) */
const PANEL_TOP = 'calc(env(safe-area-inset-top) + 64px + clamp(150px, 30vh, 300px) * 0.98)';

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  col: string;
  size: number;
}

function CloudSurf({
  stations,
  voice,
  beat,
  gen,
  paused,
  colour,
  ov,
  tilt,
  onAir,
  carry,
}: {
  stations: Station[];
  voice: DigestVoice;
  beat: VenusBeat;
  gen: number;
  paused: boolean;
  colour: string;
  ov: number;
  tilt: boolean;
  onAir: (s: Station) => void;
  /** client 2026-12-08 (着地したら旅の続き): kept across a sky jump's landing (where you were; the beat plays on) */
  carry?: { current: Record<string, unknown> };
}) {
  const n = stations.length;
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const wordsRef = useRef<HTMLDivElement | null>(null);
  const [ready, setReady] = useState(false);
  const [hint, setHint] = useState(true);
  const [burst, setBurst] = useState<{ k: number; i: number; out: boolean } | null>(null);
  const [nice, setNice] = useState<{ k: number; text: string } | null>(null);
  const [caughtN, setCaughtN] = useState(0);
  const art = useRef<SurfArt>({ sky: null, skyWide: null, puffs: [], waves: [], isles: [], surfer: null, bubbles: [], glow: null, gold: null, beacons: [] });
  const input = useRef({ drag: null as null | { x: number; y: number; t: number; moved: boolean }, keys: { l: false, r: false }, tilt: 0, trick: false });
  // landed from a sky jump: back where you were across, still carving (the sea starts again with that station first)
  const kept0 = carried<{ x: number; h: number } | null>(carry?.current, 'venusSurf', null);
  const st = useRef({ s: { x: kept0?.x ?? 0, h: kept0?.h ?? 0, z: 0 } as Surfer, live: -1, burstAt: -1e9, saidAt: 0, W: 390, H: 844, dpr: 1, ducked: null as boolean | null, jumpAt: -1e9, jumpNice: false, sparks: [] as Spark[] });
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    st.current.live = -1;
    st.current.burstAt = -1e9;
    st.current.ducked = null;
    setBurst(null);
  }, [gen]);

  useEffect(() => {
    void beat.start(1);
    saveOnHandoff(carry?.current, 'venusSurf', () => {
      if (carry) carry.current.venusSurf = { x: st.current.s.x, h: st.current.s.h };
    });
    const id = setTimeout(() => setHint(false), 6500);
    return () => {
      clearTimeout(id);
      // a sky jump's landing hands the surf over to its next mount: the beat plays on, where you were is saved
      if (carry) {
        carry.current.venusSurf = { x: st.current.s.x, h: st.current.s.h };
        if (isHandoff(carry.current)) return;
      }
      beat.to(0, 0.3);
      setTimeout(() => beat.stop(), 700);
    };
  }, [beat]);

  // the pictures, decoded before the first frame; the puffs and waves shrunk, the bubbles and the surfer drawn once
  useEffect(() => {
    let live = true;
    void (async () => {
      const P = VENUS_SHOW_PIC;
      const [sky, skyWide, boardNew, boardOld, beaconA, beaconB, me, , ...rest] = await Promise.all([
        loadDecoded(P.surfSky),
        loadDecoded(P.surfSkyWide),
        loadDecoded(P.board),
        loadDecoded(P.boardOld),
        loadDecoded(P.beacons[0]),
        loadDecoded(P.beacons[1]),
        myBack().then(async (b) => ({ b, img: b ? await loadDecoded(b) : null })),
        // the brush atlas for the sea's painted waves, glints and spray (no glow sprites: stage 2 polish)
        loadVenusInk(colour).then(() => null),
        ...P.puffs.map((u) => loadDecoded(u)),
        ...P.waves.map((u) => loadDecoded(u)),
        ...P.isles.map((u) => loadDecoded(u)),
        ...stations.map((s) => {
          const f = figureOf(s.person);
          return f ? loadDecoded(f) : Promise.resolve(null);
        }),
      ]);
      if (!live) return;
      const A = art.current;
      const np = P.puffs.length;
      const nw = P.waves.length;
      const ni = P.isles.length;
      A.sky = sky;
      A.skyWide = skyWide;
      A.puffs = rest.slice(0, np).map((u) => shrink(u, 640));
      A.waves = rest.slice(np, np + nw).map((u) => shrink(u, 1100));
      A.isles = rest.slice(np + nw, np + nw + ni).map((u) => shrink(u, 360));
      A.bubbles = stations.map((s, i) => bubbleOf(s, rest[np + nw + ni + i] ?? null));
      A.surfer = boardNew ? surferBack(boardNew, me.img, isSilhouette(me.b)) : surferOf(boardOld, me.img, isSilhouette(me.b));
      A.beacons = [beaconA, beaconB].map((u) => shrink(u, 560));
      A.glow = glowSprite(colour);
      A.gold = glowSprite('#ffe3a0');
      setReady(true);
    })();
    return () => {
      live = false;
    };
  }, [stations, colour]);

  // tilt: the shared gravity steering, roll only (a surfer leans; there is no up and down)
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

  // keys: ← → carve, space / ↑ a trick
  useEffect(() => {
    const k = input.current.keys;
    const set = (e: KeyboardEvent, v: boolean) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') k.l = v;
      else if (e.key === 'ArrowRight' || e.key === 'd') k.r = v;
      else if ((e.key === ' ' || e.key === 'ArrowUp') && v) input.current.trick = true;
      else return;
      e.preventDefault();
    };
    const dn = (e: KeyboardEvent) => set(e, true);
    const up = (e: KeyboardEvent) => set(e, false);
    window.addEventListener('keydown', dn);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', dn);
      window.removeEventListener('keyup', up);
    };
  }, []);

  /** through a bubble: the cut-in, the digest with its sound, the beat dipping under it, sparkles */
  const fire = useCallback(
    (i: number) => {
      const s = st.current;
      s.burstAt = performance.now() / 1000;
      s.saidAt = s.burstAt + 0.35;
      playSample('pickup', 0.8);
      buzz('cheer');
      if (s.live !== i) {
        s.live = i;
        voice.show(stations[i], true);
      } else voice.sound(true);
      setCaughtN((c) => c + 1);
      storyPlay('pick'); // review pass 3: the first Venus's story counts the stations caught (nobody listens outside it)
      setBurst({ k: s.burstAt, i, out: false });
      const col = colourOf(stations[i].work);
      for (let j = 0; j < 26; j++) {
        const a = (j / 26) * Math.PI * 2;
        s.sparks.push({ x: s.W / 2, y: s.H * 0.62, vx: Math.cos(a) * (120 + Math.random() * 160), vy: Math.sin(a) * (90 + Math.random() * 120) - 120, life: 0, max: 0.9 + Math.random() * 0.5, col: j % 3 ? col : '#fff2c8', size: 6 + Math.random() * 10 });
      }
    },
    [stations, voice],
  );
  const endBurst = useCallback(() => {
    st.current.burstAt = -1e9;
    voice.sound(false);
    setBurst((b) => (b ? { ...b, out: true } : b));
    setTimeout(() => setBurst((b) => (b && b.out ? null : b)), 500);
  }, [voice]);

  // the frame loop
  useEffect(() => {
    if (!ready) return;
    const cv = canvas.current;
    const ctx = cv?.getContext('2d', { alpha: false });
    if (!cv || !ctx) return;
    let raf = 0;
    let last = performance.now();
    const t0 = last;
    // stage 2 polish: the painted strokes (VenusInk, loaded with the pictures), tinted once per colour
    const strokeCache = new Map<string, HTMLCanvasElement[]>();
    const strokesOf = (c: string) => {
      let v = strokeCache.get(c);
      if (!v || !v.length) strokeCache.set(c, (v = strokesIn(c)));
      return v;
    };
    const fl = flecks();
    let sprayArt: HTMLCanvasElement[] | null = null;
    const sprayOf = () => sprayArt ?? (sprayArt = [...strokesIn(VENUS_INK.cream, 48), ...strokesIn(VENUS_INK.rose, 48), ...strokesIn(VENUS_INK.peach, 48)]);
    // the shared adaptive quality (client 2026-12-08: 「旅の重くてカタカタする部分」)
    const q = adaptiveQuality('venus-surf', { maxPx: 2.4e6 });
    let frames = 0;
    const A = art.current;
    const pre = { bg: null as HTMLCanvasElement | null, bgW: 0, bgH: 0 };
    function prescale(W: number, H: number, dpr: number) {
      const sky = W > H * 1.05 ? (A.skyWide ?? A.sky) : (A.sky ?? A.skyWide);
      if (!sky) return;
      // the sky drawn so its horizon sits on the world's horizon (the painted sea's horizon is ~41 % down)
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
      Object.assign(st.current, { W, H, dpr });
      prescale(W, H, dpr);
    };
    fit();
    window.addEventListener('resize', fit);

    const frame = (nowMs: number) => {
      raf = requestAnimationFrame(frame);
      if (pausedRef.current) {
        last = nowMs;
        return;
      }
      const dt = Math.min(0.05, (nowMs - last) / 1000);
      frames++;
      if (!document.hidden && q.tick(nowMs)) fit();
      last = nowMs;
      const t = (nowMs - t0) / 1000;
      const s = st.current;
      const { W, H, dpr } = s;
      const inp = input.current;
      const now = nowMs / 1000;
      let bursting = now - s.burstAt < VENUS_DIGEST_S;

      // the carve: drag (where the finger is across), else keys, else tilt
      let steer = 0;
      if (inp.drag) steer = dragSteer(inp.drag.x, W);
      else if (inp.keys.l || inp.keys.r) steer = (inp.keys.r ? 1 : 0) - (inp.keys.l ? 1 : 0);
      else steer = inp.tilt;
      const prevZ = s.s.z;
      const sf = stepSurfer(s.s, steer, dt, bursting ? SURF.speed * 0.6 : SURF.speed);
      s.s = sf;
      // a trick: a hop, a full spin when it lands on the beat
      if (inp.trick) {
        inp.trick = false;
        if (now - s.jumpAt > 0.7) {
          s.jumpAt = now;
          s.jumpNice = beat.near() >= TRICK_ON_BEAT;
          // audit 2026-12-07: a trick is a tap the rider makes as often as they like — never a 効果音ラボ recording there
          // (docs/sfx/SOURCES.md: no ポン出し); the code-made chime on the beat, Kenney's pop off it
          if (s.jumpNice) playSfx('chime', true);
          else playSample('pop', 0.45);
          if (s.jumpNice) {
            buzz('bounce');
            // quality pass 2026-12-08 (no judgement words): a trick on the beat is a burst of light, not 「ナイス！」
            setNice({ k: now, text: '✦' });
            for (let j = 0; j < 16; j++) s.sparks.push({ x: W / 2 + (Math.random() - 0.5) * 80, y: H * 0.8, vx: (Math.random() - 0.5) * 220, vy: -160 - Math.random() * 200, life: 0, max: 0.8 + Math.random() * 0.4, col: j % 2 ? '#fff2c8' : colour, size: 5 + Math.random() * 8 });
          }
        }
      }
      const camX = sf.x * 0.55;
      const camZ = sf.z - SURF.camBack;
      const xk = surfXScale(W, H);

      if (n) {
        const ahead = ribbonAhead(sf.z, n, 40);
        if (ahead && ahead.station !== s.live && !bursting) {
          s.live = ahead.station;
          voice.show(stations[ahead.station], false);
        }
        for (const r of ribbonsIn(prevZ - 0.01, sf.z + 0.01, n))
          if (caught(prevZ, sf, r)) {
            fire(r.station);
            bursting = true;
          }
        if (frames % 8 === 0) {
          cv.dataset.me = `${sf.x.toFixed(2)},${sf.z.toFixed(1)}`;
          cv.dataset.ribbon = ahead ? `${ahead.x.toFixed(2)},${ahead.z}` : '';
        }
      }
      if (!bursting && s.burstAt > 0) endBurst();
      voice.mix = 1;
      voice.tick(dt);
      const duck = voice.sounding;
      if (duck !== s.ducked) {
        s.ducked = duck;
        beat.to(duck ? 0.2 : 1, duck ? 0.12 : 0.45);
      }
      saySaid(wordsRef.current, (now - s.saidAt) / 3.2);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      const horizon = H * SURF.horizon;
      // the sky and its sea: its horizon on ours, sliding a little against your carve
      if (pre.bg) {
        const bx = Math.round(((W - pre.bgW) / 2 - camX * W * 0.03) * dpr) / dpr;
        const by = Math.round((horizon - pre.bgH * 0.41) * dpr) / dpr;
        ctx.drawImage(pre.bg, bx, Math.min(0, by), pre.bgW, pre.bgH);
      } else {
        ctx.fillStyle = '#e8a07a';
        ctx.fillRect(0, 0, W, H);
      }
      // far floating islands drifting past on the horizon
      for (let i = 0; i < A.isles.length; i++) {
        const img = A.isles[i];
        if (!img) continue;
        const span = W * 2.4;
        const base = (i * 0.37 + 0.12) * span;
        let ix = (base - camX * W * 0.06 - t * (6 + i * 3)) % span;
        if (ix < -W * 0.3) ix += span;
        const h = Math.min(W, H) * (0.12 + i * 0.03);
        const w = h * (img.width / img.height);
        ctx.globalAlpha = 0.92;
        ctx.drawImage(img, ix - w / 2, horizon - h * 0.82 + Math.sin(t * 0.5 + i) * 3, w, h);
      }
      ctx.globalAlpha = 1;

      // the cloud sea's light: flecks of gilt and cream paint on the swells rushing towards you (stage 2 polish: painted,
      // each fleck at its own shape — never a stretched glow added on top)
      if (fl.length) {
        const g = 2.4;
        for (let i = Math.floor(camZ / g); i * g < camZ + 30; i++) {
          const dz = i * g - camZ;
          if (dz < 0.6) continue;
          for (let j = 0; j < 3; j++) {
            const hx = (hash(i * 3 + j) - 0.5) * 7;
            const p = surfProject(hx, 0, dz, camX, W, H);
            if (!p) continue;
            const img = fl[(i * 3 + j) % fl.length];
            const w = Math.max(3, 0.32 * p.s * xk);
            const h = w * (img.height / img.width);
            const fade = Math.min(1, (30 - dz) / 10) * Math.min(1, (dz - 0.6) / 2);
            ctx.globalAlpha = 0.6 * fade * (0.7 + 0.3 * Math.sin(t * 3 + i + j));
            ctx.drawImage(img, p.sx - w / 2, p.sy - h / 2, w, h);
          }
        }
      }
      ctx.globalAlpha = 1;

      // what is on the sea, far to near
      type Item = { dz: number; draw: () => void };
      const items: Item[] = [];
      const z0 = camZ + 0.5;
      const z1 = camZ + SURF.far;
      const fadeOf = (dz: number) => Math.min(1, Math.max(0, (SURF.far - dz) / 12));
      for (const pf of puffsIn(z0, z1, A.puffs.length || 3)) {
        const img = A.puffs[pf.pic];
        if (!img) continue;
        const dz = pf.z - camZ;
        items.push({
          dz,
          draw: () => {
            const p = surfProject(pf.side * (1.2 + pf.out * 0.75), -0.25, dz, camX, W, H);
            if (!p) return;
            const w = pf.size * 1.12 * p.s * xk;
            const h = w * (img.height / img.width);
            // off the screen or a speck: not drawn (the near ones are huge — most of a frame's fill on a slow phone)
            if (w < 5 || p.sx + w / 2 < 0 || p.sx - w / 2 > W) return;
            ctx.globalAlpha = fadeOf(dz) * Math.min(1, (dz - 0.5) / 1.5);
            ctx.drawImage(img, p.sx - w / 2, p.sy - h * 0.8, w, h);
          },
        });
      }
      // a big cloud wave curling on one side every so often
      for (let i = Math.max(1, Math.floor(z0 / 47)); i * 47 < z1; i++) {
        const img = A.waves[i % 2];
        const z = i * 47 + 9;
        if (!img || z < z0) continue;
        const dz = z - camZ;
        const side = i % 2 ? -1 : 1;
        items.push({
          dz,
          draw: () => {
            const p = surfProject(side * 3.1, -0.2, dz, camX, W, H);
            if (!p) return;
            const w = 4.2 * p.s * xk;
            const h = w * (img.height / img.width);
            if (p.sx + w / 2 < 0 || p.sx - w / 2 > W) return;
            ctx.globalAlpha = fadeOf(dz) * Math.min(1, (dz - 0.5) / 2);
            ctx.drawImage(img, p.sx - w / 2, p.sy - h * 0.85, w, h);
          },
        });
      }
      // quality pass 2026-12-08 (proposal #9: nothing to steer toward): each station stands on a beacon — a glowing radio
      // tower or a balloon speaker with a beam of its maker's colour up into the sky — seen from far beyond the ribbons
      if (A.beacons.length)
        for (const r of n ? ribbonsIn(z0, z1 + SURF.beaconBeyond, n) : []) {
          const img = A.beacons[r.n % A.beacons.length];
          if (!img) continue;
          const dz = r.z - camZ;
          const col = colourOf(stations[r.station].work);
          items.push({
            dz,
            draw: () => {
              // beside the station's bubble (alternating sides), a little taller than it, tied to it by a glowing line
              const off = (r.n % 2 ? 1 : -1) * 0.78;
              const p = surfProject(r.x + off, -0.55, dz, camX, W, H);
              const pb = surfProject(r.x, 0.62, dz, camX, W, H);
              if (!p) return;
              const h = 3.1 * p.s * xk;
              const w = h * (img.width / img.height);
              if (p.sx + w < 0 || p.sx - w > W || h > H * 2) return;
              const far = dz > SURF.far ? Math.max(0, 1 - (dz - SURF.far) / SURF.beaconBeyond) : 1;
              const fade = far * (dz < 1.6 ? Math.max(0, dz / 1.6) : 1);
              const top = p.sy - h;
              // stage 2 polish: no beam of light — a pennant of its maker's paint flutters from the beacon's top instead
              const pen = strokesOf(col);
              if (pen.length) {
                const pw = Math.max(6, w * 0.55);
                const ph = pw * 0.42;
                ctx.globalAlpha = 0.92 * fade;
                ctx.save();
                ctx.translate(p.sx + pw * 0.42, top + ph * 0.2);
                ctx.rotate(Math.sin(t * 2.6 + r.n) * 0.12);
                ctx.drawImage(pen[r.n % pen.length], -pw / 2, -ph / 2, pw, ph);
                ctx.restore();
              }
              // the line from the beacon's top third to the bubble (the station hangs from it): a brush line of its paint
              if (pb && dz < SURF.far && pen.length) {
                const ax = p.sx;
                const ay = top + h * 0.3;
                const mx = (p.sx + pb.sx) / 2;
                const my = (ay + pb.sy) / 2 + h * 0.06;
                const line: { x: number; y: number }[] = [];
                for (let k = 0; k <= 6; k++) {
                  const u = k / 6;
                  line.push({ x: (1 - u) * (1 - u) * ax + 2 * (1 - u) * u * mx + u * u * pb.sx, y: (1 - u) * (1 - u) * ay + 2 * (1 - u) * u * my + u * u * pb.sy });
                }
                paintLine(ctx, line, pen, Math.max(1.5, p.s * 0.03), 0.6 * fade, r.n + 3);
              }
              ctx.globalAlpha = Math.max(0.35, fade);
              ctx.drawImage(img, p.sx - w / 2, top + Math.sin(t * 1.3 + r.n) * h * 0.01, w, h);
              ctx.globalAlpha = 1;
            },
          });
        }
      for (const r of n ? ribbonsIn(z0, z1, n) : []) {
        const dz = r.z - camZ;
        const col = colourOf(stations[r.station].work);
        items.push({
          dz,
          draw: () => {
            const fade = fadeOf(dz) * (dz < 1.2 ? Math.max(0, dz / 1.2) : 1);
            // the sound wave: a glowing line rolling across the whole sea, two strokes (its colour, a white core)
            const pts: { x: number; y: number }[] = [];
            for (let k = -10; k <= 10; k++) {
              const wx = k * 0.42;
              const wy = 0.22 + Math.sin(wx * 2.4 + t * 3.2 + r.n) * 0.1 * (1 + 0.6 * Math.sin(t * 1.7 + k * 0.4));
              const p = surfProject(wx, wy, dz, camX, W, H);
              if (p) pts.push({ x: p.sx, y: p.sy });
            }
            if (pts.length < 2) return;
            const p0 = surfProject(0, 0.22, dz, camX, W, H);
            const lw = Math.max(1.5, (p0?.s ?? 10) * 0.05);
            // stage 2 polish: the sound wave is painted — a line of brush dabs in its maker's colour with a thinner cream
            // stroke riding on it (it was two glowing lines added on top)
            if (lw < 2.2) {
              // far away a wave is a hair: one plain stroke of its paint (dabs would be sub-pixel)
              ctx.globalAlpha = 0.7 * fade;
              ctx.strokeStyle = col;
              ctx.lineWidth = lw * 1.6;
              ctx.beginPath();
              ctx.moveTo(pts[0].x, pts[0].y);
              for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
              ctx.stroke();
            } else {
              const clip = { w: W, h: H };
              paintLine(ctx, pts, strokesOf(col), lw * 2.2, 0.85 * fade, r.n + 1, clip);
              // the cream crest only on the near waves
              if (lw > 4) paintLine(ctx, pts, strokesOf(VENUS_INK.cream), lw * 0.8, 0.7 * fade, r.n + 2, clip);
            }
            // the bubble carrying the station, bobbing on the wave
            const bub = A.bubbles[r.station];
            const p = surfProject(r.x, 0.62 + Math.sin(t * 2 + r.n) * 0.05, dz, camX, W, H);
            if (bub && p) {
              const w = 1.25 * p.s * xk;
              const h = w * (bub.height / bub.width);
              ctx.globalAlpha = fade;
              ctx.drawImage(bub, p.sx - w / 2, p.sy - w / 2, w, h);
            }
          },
        });
      }
      items.sort((p, q) => q.dz - p.dz);
      for (const it of items) it.draw();
      ctx.globalAlpha = 1;

      // you: your back on your cloud board, low on the screen, leaning into the carve; a trail of cloud behind
      {
        const p = surfProject(sf.x, 0, SURF.camBack, camX, W, H)!;
        const h = Math.min(H * 0.27, W * 0.46);
        const w = h * (512 / 720);
        const jk = Math.min(1, (now - s.jumpAt) / 0.62);
        const air = jk < 1 ? Math.sin(jk * Math.PI) : 0;
        const y = Math.min(H - h * 0.04, H * 0.97) - air * h * 0.28 + Math.sin(t * 2.4) * h * 0.012;
        const lean = Math.max(-0.35, Math.min(0.35, sf.h * 0.42));
        // stage 2 polish: under the board a soft plum shadow of paint (it was a glow); off the tail, cream and rose paint
        // thrown out of the turn (it was a glowing spray) — each dab at its own shape
        const shade = strokesOf('#5a1f45');
        if (shade.length) {
          const sw = w * 1.15;
          const sh = sw * (shade[0].height / shade[0].width);
          ctx.globalAlpha = 0.32;
          ctx.drawImage(shade[0], p.sx - sw / 2, y - sh * 0.45, sw, sh);
        }
        const spray = sprayOf();
        if (spray.length)
          for (let k = 0; k < 9; k++) {
            const ph = (t * 2.2 + k / 9) % 1;
            const img = spray[k % spray.length];
            const r0 = w * (0.1 + ph * 0.22);
            const rh = r0 * (img.height / img.width);
            ctx.globalAlpha = (1 - ph) * 0.7;
            ctx.save();
            ctx.translate(p.sx - lean * w * 0.9 * ph + (k % 2 ? 1 : -1) * w * 0.14 * ph, y - h * 0.03 + ph * h * 0.12);
            ctx.rotate(k * 1.7 + ph);
            ctx.drawImage(img, -r0 / 2, -rh / 2, r0, rh);
            ctx.restore();
          }
        ctx.globalAlpha = 1;
        if (A.surfer) {
          ctx.save();
          ctx.translate(p.sx, y);
          ctx.rotate(lean);
          // the spin of a trick on the beat (seen as the figure turning about its upright)
          if (jk < 1 && s.jumpNice) ctx.scale(Math.cos(jk * Math.PI * 2), 1);
          ctx.drawImage(A.surfer, -w / 2, -h, w, h);
          ctx.restore();
        }
      }

      // sparkles (tricks and catches)
      // (stage 2 polish: gilt and paint flecks, drawn plainly — they were additive glows)
      if (s.sparks.length && fl.length) {
        for (let i = 0; i < s.sparks.length; i++) {
          const sp = s.sparks[i];
          sp.life += dt;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.vy += 220 * dt;
          const a = Math.max(0, 1 - sp.life / sp.max);
          const img = sp.col === '#fff2c8' ? fl[i % fl.length] : (strokesOf(sp.col)[i % 4] ?? fl[i % fl.length]);
          const w = sp.size * 2.2;
          const h = w * (img.height / img.width);
          ctx.globalAlpha = a;
          ctx.save();
          ctx.translate(sp.x, sp.y);
          ctx.rotate(i * 2.1);
          ctx.drawImage(img, -w / 2, -h / 2, w, h);
          ctx.restore();
        }
        s.sparks = s.sparks.filter((sp) => sp.life < sp.max);
        ctx.globalAlpha = 1;
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
      q.dispose();
    };
  }, [ready, n, stations, voice, fire, endBurst, beat, colour]);

  const onDown = (e: RPointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    input.current.drag = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
    setHint(false);
  };
  const onMove = (e: RPointerEvent) => {
    const d = input.current.drag;
    if (d) {
      if (Math.abs(e.clientX - d.x) > 14 || Math.abs(e.clientY - d.y) > 14) d.moved = true;
      d.x = e.clientX;
      d.y = e.clientY;
    }
  };
  const onUp = () => {
    const d = input.current.drag;
    // a quick tap (not a carve) is a trick
    if (d && !d.moved && performance.now() - d.t < 240) input.current.trick = true;
    input.current.drag = null;
  };

  const bs = burst ? stations[burst.i] : null;
  // Bati: the station surfed through (its digest playing) can go ON AIR from him too
  useShowBati({
    group: 'venus-show',
    planet: 'venus',
    mode: 'surf',
    label: '雲のサーフィン',
    kind: 'play',
    now: bs && !burst?.out ? { title: (bs.work.title || '').split('\n')[0], maker: bs.person.name, makerId: bs.person.id } : null,
    open: bs && !burst?.out ? () => onAir(bs) : undefined,
  });
  const bCol = bs ? colourOf(bs.work) : colour;
  return (
    <div className="absolute inset-0" data-testid="show-surf" data-stations={n} data-caught={caughtN}>
      <style>{SHOW_CSS}</style>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => (input.current.drag = null)} data-testid="surf-canvas" />
      {!ready && (
        <ShowLoading text="雲のボードを出す準備中…" testId="show-load" z={3} />
      )}
      {ready && hint && (
        <div className="pointer-events-none absolute left-0 right-0 px-4 text-center" style={{ top: 'calc(env(safe-area-inset-top) + 70px)', zIndex: 4 }}>
          <InkLine style={{ fontSize: 'calc(13px * var(--bu, 1))', whiteSpace: 'nowrap' }} testId="surf-hint">
            {hoverMouse() ? '← → でカーブ ・ 玉をくぐろう' : '指の方へカーブ ・ 玉をくぐろう'}
          </InkLine>
        </div>
      )}
      {nice && (
        <div key={nice.k} className="pointer-events-none absolute left-1/2 text-[clamp(26px,7vw,44px)] font-black" style={{ bottom: '36%', zIndex: 5, color: '#fff2c8', fontFamily: BRUSH_FACE, fontWeight: 400, WebkitTextStroke: '0.1em #2a0f22', paintOrder: 'stroke fill', textShadow: '0 3px 0 rgba(42,15,34,.55)', animation: 'vsNice 1s ease-out both' }} onAnimationEnd={() => setNice(null)} data-testid="surf-nice">
          {nice.text}
        </div>
      )}
      {burst && bs && (
        <AnimeCutIn
          key={burst.k}
          out={burst.out}
          name={bs.person.name}
          face={figureOf(bs.person)}
          colour={bCol}
          words={popWords(bs.work.text, titleOf(bs)).join('　')}
          wordsKey={String(burst.k)}
          wordsRef={wordsRef}
          zoom={ov}
          style={{ top: 'calc(env(safe-area-inset-top) + 64px)', left: 0, zIndex: 6 }}
          testId="surf-card"
        />
      )}
      {/* the station caught: its picture, FM, title on a stroke of night ink (the board keeps surfing under it) */}
      {burst && bs && !burst.out && (
        <div className="pointer-events-none absolute flex justify-center" style={{ top: PANEL_TOP, left: 12, right: BATI_ROOM, zIndex: 5 }}>
          <StationInk station={bs} colour={bCol} testId="surf-station" pic={picOf(bs) ?? null} />
        </div>
      )}
      {burst && bs && !burst.out && (
        <div className="absolute flex justify-center gap-2" style={{ left: 12, right: BATI_ROOM, bottom: 'calc(env(safe-area-inset-bottom) + 16px)', zIndex: 7 }}>
          <InkButton breathe strokeKey="venus-listen" onClick={() => onAir(bs)} data-testid="surf-onair">
            この局を聴く
          </InkButton>
          <InkButton variant="secondary" sound="cancel" onClick={endBurst} data-testid="surf-resume">
            すべりつづける
          </InkButton>
        </div>
      )}
    </div>
  );
}

/** a stable 0..1 from an integer (the glints on the sea) */
function hash(i: number): number {
  let x = (i | 0) ^ 0x2545f491;
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d);
  x = Math.imul(x ^ (x >>> 12), 0x297a2d39);
  x ^= x >>> 15;
  return (x >>> 0) / 4294967296;
}
