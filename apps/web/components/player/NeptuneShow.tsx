'use client';

import { ShowBack, ShowTitle, ShowTilt } from './stage/ShowBack';
import { ShowLoading } from './stage/ShowLoading';
import { storyPlay } from '@/lib/onboarding/storyPlay';
import { adaptiveQuality } from '@/lib/player/adaptiveQuality';
import type { ShowAuto } from '@/lib/player/showStart';
import type { GameView, HomeWork } from '@obolo/shared';
import { marsColourHex } from '@obolo/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import type { ProfilePerson } from '@/components/planetTemplate/Profile';
import { SfxVolumeButton } from '@/components/player/controls/SfxVolumeButton';
import { audioCtx, masterBus, unlockAudio } from '@/lib/onboarding/audio';
import { NEPTUNE_AQUA_BEATS, NEPTUNE_DIVE_BEATS } from '@/lib/player/beatPool';
import { pickBeat, type BeatMood } from '@/lib/player/beatMood';
import { showBus } from '@/lib/player/showBus';
import { showLook, useShowBati, useShowHeld } from '@/lib/bati/showBati';
import type { CypherBeat } from '@/lib/player/cypher/modes';
import { buzz } from '@/lib/player/haptics';
import { memberColourOfWork } from '@/lib/player/marsRoom';
import { borrow, primeMedia, release } from '@/lib/player/mediaPool';
import { cardColours, coverOf, coverTemplate } from '@/lib/player/neptuneArcade';
import {
  AQUA,
  CABINET_BOX,
  DIVE,
  NEPTUNE_SHOW_MODES,
  NEPTUNE_SHOW_PIC,
  SUB_BOX,
  SCREEN_UP,
  ZONE_LABEL,
  aquaLayout,
  aquaZoom,
  cabinetSpots,
  darkAt,
  depthMeters,
  diveWorldW,
  dockPoint,
  dockStep,
  hash01,
  nearestSpot,
  showCabinets,
  sonarHits,
  steerToward,
  stepOf,
  stepSub,
  swimPose,
  waterAt,
  wrapDx,
  zoneAt,
  type Cabinet,
  type CabinetBox,
  type NeptuneShowMode,
  type Sub,
  type SubBox,
  type SwimPhase,
  type Zone,
} from '@/lib/player/neptuneShow';
import { popWords } from '@/lib/player/venusShow';
import { castOfWork, castTapVoice } from '@/lib/planetTemplate/castWorks';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { holdMusic, playSample, playSfx } from '@/lib/planetTemplate/sfx';
import { sfxGain } from '@/lib/sfxVolume';
import { TiltSteer, screenAngleNow } from '@/lib/player/tilt';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import { GameDemo } from './GameDemo';
import { FitText } from './controls/FitText';
import { CoverCard } from './NeptuneArcade';
import { Place, placeGame } from './Place';
import { loadDecoded } from './RaceView';
import { AnimeCutIn, useStageScale } from './stage';
import { LoadProgress } from './stage/LoadProgress';
import { useSkyJump } from './stage/SkyJump';
import { EmptyState } from './stage/EmptyState';
import { BrushUi, InkButton, InkIconButton } from '@/components/brushui';
import { InkLine } from '@/components/planetTemplate/InkGlyphs';
import { NEPTUNE_INK, drawMark, inkHash, loadNeptuneInk, type NeptuneInkArt } from './NeptuneInk';
import { carried, isHandoff, keepMarked, saveOnHandoff } from '@/lib/player/skyJump';

/**
 * Neptune's ショー (client 2026-12-07) — opened from 〔ショー〕 on the Neptune home and in マイゲームセンター:
 *
 *  - 深海の水族館 (watch): you glide through a glass aquarium tunnel in the deep sea. Arcade cabinets swim by outside the
 *    glass like big glowing fish (jellyfish, a manta, a far whale and little fish around them); the one in front slows,
 *    stops and its screen plays the game's own attract demo (the game playing by itself — GameDemo, silent), its maker's
 *    bubble figure floating beside it and the anime cut-in with its title. Hands-free, ←/→ (or a swipe) skip; a tap on
 *    the cabinet or 〔あそぶ〕 opens the game to play in its maker's game center, over the whole screen — back from it, the
 *    aquarium goes on.
 *  - 潜水艦ダイブ (play): you pilot a little submarine (your own Neptune bubble figure in its round window) off the sunlit
 *    reef and down through the twilight to the abyss, where cabinets glow on the seabed and on rock ledges. Slow, buoyant
 *    two-axis steering (hold where you want to go / arrows / a tilt), the light of its lamp cutting the dark, a sonar ping
 *    (a tap / space) that shows where the cabinets are; near one, its demo wakes up; stay by it to dock and the game opens.
 *    Back from it, the dive goes on.
 *
 * Drawing: the aquarium is one canvas (the water, the life, the far cabinets — each pre-made once with its cover in its
 * screen) under the cabinet in front, which is DOM so the game's demo can run inside its screen; the dive is one canvas
 * (a low-resolution darkness layer with the lamp's cone cut out of it, scaled up soft). One rAF loop each, no per-frame
 * React, pictures decoded first, no ctx.filter, a pixel budget that drops when frames run slow.
 */

type Phase = 'pick' | NeptuneShowMode;

const NEPTUNE = '#5ff0ff';
const INK = '#04162e';
const isDeviceOrientation = () => typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
const hoverMouse = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

const colourOf = (w: HomeWork | null | undefined) => {
  const c = memberColourOfWork(w ?? null);
  return c ? marsColourHex(c) : NEPTUNE;
};
/** a maker's face in the show: their Neptune bubble figure, else their chibi, else their face */
const figureOf = (p: HomePerson) => p.figure ?? p.chibi ?? p.face ?? null;
const titleOf = (c: Cabinet) => c.work.title || 'ゲーム';

/** the measured boxes (neptune-show/boxes.json), else the fallbacks */
type Boxes = { cabinets: CabinetBox[]; sub: SubBox };
let boxesP: Promise<Boxes> | null = null;
function loadBoxes(): Promise<Boxes> {
  boxesP ??= fetch(`${NEPTUNE_SHOW_PIC.sub.replace(/sub\.webp$/, 'boxes.json')}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((j: Partial<Boxes> | null) => ({ cabinets: j?.cabinets?.length ? j.cabinets : [...CABINET_BOX], sub: j?.sub ?? SUB_BOX }))
    .catch(() => ({ cabinets: [...CABINET_BOX], sub: SUB_BOX }));
  return boxesP;
}

// the games behind the cabinets, loaded once each
const games = new Map<string, Promise<GameView | null>>();
function gameOf(w: HomeWork): Promise<GameView | null> {
  let p = games.get(w.id);
  if (!p) {
    p = placeGame(w).catch(() => null);
    games.set(w.id, p);
  }
  return p;
}
function useGame(w: HomeWork | null): GameView | null {
  const [g, setG] = useState<GameView | null>(null);
  useEffect(() => {
    let live = true;
    setG(null);
    if (w) void gameOf(w).then((x) => live && setG(x));
    return () => {
      live = false;
    };
  }, [w]);
  return g;
}

// ═══ sound ═════════════════════════════════════════════════════════════════════════════════════════════════════════

/** one of the Neptune beats (borrowed tracks until its own come), looping, under water: a low-pass that closes with depth */
class SeaBeat {
  private src: AudioBufferSourceNode | null = null;
  private out: GainNode | null = null;
  private lp: BiquadFilterNode | null = null;
  beat: CypherBeat;
  level = 0.6;
  private started = false;
  private base = 1;
  private deep = -1;
  constructor(private readonly pool: readonly CypherBeat[]) {
    // client 2026-12-08: the mood Bati was asked for (アゲ / チル) picks the track
    this.beat = pickBeat(pool, showLook().mood);
  }
  /** バティに「アゲて」「チルにして」: the beat fades over to a track of that mood (its depth kept) */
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
    if (!c || !this.beat.src) return false;
    try {
      const r = await fetch(this.beat.src);
      if (!r.ok) return false;
      const buf = await c.decodeAudioData(await r.arrayBuffer());
      if (!this.started) return false;
      const out = c.createGain();
      this.level = Math.pow(10, this.beat.gainDb / 20) * 0.7 * base;
      out.gain.value = 0;
      out.gain.setTargetAtTime(this.level, c.currentTime, 0.3);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = this.deep >= 0 ? 9000 * Math.pow(700 / 9000, this.deep) : 9000;
      lp.Q.value = 0.5;
      lp.connect(out);
      out.connect(showBus(c));
      const s = c.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      if (this.beat.loop) {
        s.loopStart = this.beat.loop.from;
        s.loopEnd = Math.min(this.beat.loop.to, buf.duration);
      }
      s.connect(lp);
      s.start(c.currentTime + 0.08);
      this.src = s;
      this.out = out;
      this.lp = lp;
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
  /** how muffled: 0 clear … 1 deep (the cutoff falls from 9 kHz to ~700 Hz) */
  depth(f: number) {
    this.deep = Math.max(0, Math.min(1, f));
    const c = audioCtx();
    if (!c || !this.lp) return;
    const hz = 9000 * Math.pow(700 / 9000, Math.max(0, Math.min(1, f)));
    this.lp.frequency.setTargetAtTime(hz, c.currentTime, 0.4);
  }
  stop() {
    this.started = false;
    try {
      this.src?.stop();
    } catch {
      /* already */
    }
    this.src?.disconnect();
    this.lp?.disconnect();
    this.out?.disconnect();
    this.src = null;
    this.out = null;
    this.lp = null;
  }
}

/** a cast member's game says its own name (castTapVoice) as its cabinet arrives; the beat dips under it */
class NameVoice {
  private a: HTMLAudioElement;
  constructor() {
    this.a = borrow('audio') as HTMLAudioElement;
    this.a.loop = false;
  }
  say(w: HomeWork): boolean {
    const c = castOfWork(w);
    const url = c ? castTapVoice(c.cast, 'neptune') : null;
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

/** the sonar's ping, made in code (a soft sine with an echo), at the effects' volume */
function ping(level = 1) {
  const c = audioCtx();
  const g0 = sfxGain();
  if (!c || g0 <= 0) return;
  try {
    const t = c.currentTime;
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(1480, t);
    o.frequency.exponentialRampToValueAtTime(1180, t + 0.5);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.32 * level * Math.min(1.4, g0 / 0.35), t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    const d = c.createDelay(1);
    d.delayTime.value = 0.32;
    const fb = c.createGain();
    fb.gain.value = 0.36;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    o.connect(g);
    g.connect(masterBus(c));
    g.connect(d);
    d.connect(lp);
    lp.connect(fb);
    fb.connect(d);
    lp.connect(masterBus(c));
    o.start(t);
    o.stop(t + 1);
    setTimeout(() => {
      [o, g, d, fb, lp].forEach((n) => n.disconnect());
    }, 2600);
  } catch {
    /* no sound */
  }
}

/** a few bubbles, made in code (quick rising blips) */
function blub(level = 1) {
  const c = audioCtx();
  const g0 = sfxGain();
  if (!c || g0 <= 0) return;
  try {
    const t = c.currentTime;
    for (let i = 0; i < 3; i++) {
      const at = t + i * 0.07 + Math.random() * 0.03;
      const o = c.createOscillator();
      o.type = 'sine';
      const f = 380 + Math.random() * 260;
      o.frequency.setValueAtTime(f, at);
      o.frequency.exponentialRampToValueAtTime(f * 2.2, at + 0.06);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.12 * level * Math.min(1.4, g0 / 0.35), at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
      o.connect(g);
      g.connect(masterBus(c));
      o.start(at);
      o.stop(at + 0.1);
      o.onended = () => {
        o.disconnect();
        g.disconnect();
      };
    }
  } catch {
    /* no sound */
  }
}

// ═══ the show ══════════════════════════════════════════════════════════════════════════════════════════════════════

export function NeptuneShow({ people, own, onClose, auto }: { people: HomePerson[]; own: ProfilePerson | null; onOpenPerson?: (id: string) => void; onClose: () => void; /** client 2026-12-08: started from a thing on the home — watch (the seat) or play (the vehicle); no picker */ auto?: ShowAuto }) {
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<Phase>('pick');
  const [mode, setMode] = useState<NeptuneShowMode>(auto === 'play' ? 'dive' : 'aquarium');
  const [tilt, setTilt] = useState(false);
  const [playing, setPlaying] = useState<Cabinet | null>(null);
  const [gen, setGen] = useState(0);
  const voice = useRef<NameVoice | null>(null);
  const beat = useRef<SeaBeat | null>(null);
  const everyone = useMemo(() => {
    const list: HomePerson[] = [...people];
    // your own games too (the show opened from マイゲームセンター), after everyone else's
    if (own && own.works.length && !people.some((p) => p.id === own.id)) list.push({ id: own.id, name: own.name, rel: 'own', figure: own.figure, sprite: '', face: null, chibi: own.chibi ?? null, works: own.works });
    return list;
  }, [people, own]);
  // client 2026-12-08 (上空ジャンプ): the sub breaches and a whale's spout blasts it high; landed on a game dome, its games first
  // the dive carries on after landing: the beat keeps playing, your depth and the ★ of the games played are kept
  const jump = useSkyJump({ planet: 'neptune', active: mounted && phase === 'dive' && !playing, people: everyone, continues: true, tilt });
  const cabinets = useMemo(() => showCabinets(jump.people), [jump.people]);
  const ownColour = colourOf(own?.works[0]);
  const ownFigure = own?.figure ?? own?.chibi ?? null;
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
    voice.current ??= new NameVoice();
    beat.current?.stop();
    beat.current = new SeaBeat(mode === 'dive' ? NEPTUNE_DIVE_BEATS : NEPTUNE_AQUA_BEATS);
    playSample('confirm');
    setPhase(mode);
  };

  // the game over the whole screen in its maker's game center; back from it, the show goes on where it was
  const openGame = useCallback((c: Cabinet) => {
    playSample('warp');
    buzz('land');
    voice.current?.hush();
    beat.current?.to(0, 0.2);
    setPlaying(c);
  }, []);
  const closeGame = useCallback(() => {
    beat.current?.to(1, 0.6);
    setGen((g) => g + 1);
    setPlaying(null);
  }, []);

  useEffect(() => {
    // audit 2026-12-07: Esc leaves the show from any screen, as ← does (not while a work is open over it: that closes first)
    if (playing) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && leave();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [playing, leave]);

  // client 2026-12-08: Bati over the show — what it can do here; the show waits while the member talks to him
  const held = useShowHeld();
  const label = phase === 'pick' ? 'ショー' : (NEPTUNE_SHOW_MODES.find((m) => m.id === phase)?.label ?? '');
  useShowBati(mounted && !playing ? { group: 'neptune-show', planet: 'neptune', mode: phase, label, kind: phase === 'dive' ? 'play' : 'watch', close: leave, beat: (m) => void beat.current?.swap(m), batiLift: phase === 'dive' ? 150 : 'clamp(156px, 40vh, 400px)' } : null);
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
  const paused = !!playing;
  return (
    <>
      {createPortal(
        <div
          className="fixed inset-0 z-[1002] overflow-hidden text-white select-none"
          style={{ fontFamily: MAGIC_ROUND, touchAction: 'none', visibility: paused ? 'hidden' : undefined, background: '#03142e' }}
          data-testid="neptune-show"
          data-phase={phase}
        >
          <BrushUi planet="neptune" className="contents">
          {phase === 'aquarium' && voice.current && beat.current && <Aquarium cabinets={cabinets} voice={voice.current} beat={beat.current} gen={gen} paused={paused || held} ov={ov} onPlay={openGame} />}
          {phase === 'dive' && !jump.away && voice.current && beat.current && <Dive key={jump.rideKey} carry={jump.carry} cabinets={cabinets} voice={voice.current} beat={beat.current} gen={gen} paused={paused || held || jump.busy} colour={ownColour} figure={ownFigure} ov={ov} tilt={tilt} onPlay={openGame} />}

          {/* top bar */}
          <div className="absolute left-0 right-0 flex items-center justify-between gap-2 px-3" style={{ top: 'calc(env(safe-area-inset-top) + 10px)', zIndex: 8 }}>
            <ShowBack onClick={leave} testId="show-back" />
            <ShowTitle>
              <span className="hidden sm:inline">海王星のショー ・ </span>
              {phase === 'pick' ? 'ショー' : NEPTUNE_SHOW_MODES.find((m) => m.id === phase)?.label}
            </ShowTitle>
            <div className="flex items-center gap-2">
              {phase === 'dive' && isDeviceOrientation() && !hoverMouse() && (
                <ShowTilt on={tilt} onPress={() => void askTilt()} />
              )}
              <SfxVolumeButton />
            </div>
          </div>

          {phase === 'pick' && (
            <div className="absolute inset-0 flex flex-col items-center overflow-y-auto px-5 pb-6 pt-[calc(env(safe-area-inset-top)+64px)] text-center" style={{ zIndex: 6 }} data-testid="show-pick">
              <img src={NEPTUNE_SHOW_PIC.deepWide} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-80" draggable={false} />
              <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 40%, rgba(3,20,46,.1) 0%, rgba(3,14,36,.86) 82%)' }} />
              <div style={{ zoom: ov }} className="relative my-auto flex w-full max-w-[560px] flex-col items-center gap-3 sm:gap-4">
                <div className="text-[clamp(24px,6.4vw,42px)] font-black tracking-[0.16em] [@media(max-height:480px)]:text-[22px]" style={{ fontFamily: MAGIC_SERIF, color: '#d8fbff', textShadow: '0 2px 6px rgba(3,14,36,.7)' }}>
                  海王星のショー
                </div>
                <div className="text-sm text-white/85 [@media(max-height:480px)]:hidden">深い海で、みんなのゲームに出会おう</div>
                <div className="grid w-full grid-cols-2 gap-2" role="radiogroup" aria-label="あそびかた">
                  {NEPTUNE_SHOW_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={mode === m.id}
                      onClick={() => (playSample('tap'), setMode(m.id))}
                      className="flex flex-col overflow-hidden rounded-2xl border text-left"
                      style={{ borderColor: mode === m.id ? ownColour : 'rgba(255,255,255,.22)', borderWidth: mode === m.id ? 2 : 1, background: mode === m.id ? tint(ownColour, 0.2) : 'rgba(3,20,46,.5)' }}
                      data-testid={`show-mode-${m.id}`}
                    >
                      <div className="relative aspect-[16/9] max-h-[clamp(64px,22vh,150px)] w-full overflow-hidden [@media(max-height:480px)]:max-h-[60px]">
                        <img src={m.id === 'aquarium' ? NEPTUNE_SHOW_PIC.cardAquarium : NEPTUNE_SHOW_PIC.cardDive} alt="" aria-hidden className="h-full w-full object-cover" draggable={false} />
                      </div>
                      <div className="p-2.5 sm:p-3">
                        <div className="text-base font-black leading-tight" style={{ color: mode === m.id ? '#d8fbff' : '#fff' }}>
                          {m.label}
                        </div>
                        <div className="text-[11px] font-bold text-white/65">{m.sub}</div>
                        <div className="mt-1 text-[12px] leading-snug text-white/80 [@media(max-height:480px)]:line-clamp-2">{m.blurb}</div>
                      </div>
                    </button>
                  ))}
                </div>
                <InkButton variant="primary" size="lg" onClick={start} disabled={!cabinets.length} className="mt-2 w-full max-w-[320px] [@media(max-height:480px)]:mt-0" data-testid="show-go">
                  スタート
                </InkButton>
                {!cabinets.length && <EmptyState planet="neptune" compact />}
                {mode === 'dive' && isDeviceOrientation() && !hoverMouse() && (
                  <InkButton variant="quiet" size="sm" onClick={() => void askTilt()} data-testid="show-tilt-pick">
                    {tilt ? 'かたむけ操作：オン' : 'かたむけて操作する'}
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
      {playing && <Place planet="neptune" work={playing.work} maker={playing.person.name} more={playing.person.works} figure={figureOf(playing.person)} trip={false} accent={colourOf(playing.work)} playNow onBack={closeGame} />}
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

/** a picture made once at exactly the size it is drawn (w × h CSS px at dpr): drawn 1:1 every frame, never resampled */
function scaled(src: CanvasImageSource & { width: number; height: number }, w: number, h: number, dpr: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * dpr));
  c.height = Math.max(1, Math.round(h * dpr));
  const x = c.getContext('2d')!;
  x.imageSmoothingQuality = 'high';
  x.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

/** a soft round light in a colour */
function glowSprite(colour: string, size = 128, core = 0.75): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d')!;
  const h = size / 2;
  const g = x.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0, tint(colour, core));
  g.addColorStop(0.45, tint(colour, core / 3));
  g.addColorStop(1, tint(colour, 0));
  x.fillStyle = g;
  x.fillRect(0, 0, size, size);
  return c;
}

/** a picture drawn into a box like CSS object-fit: cover */
function drawCover(x: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, l: number, t: number, w: number, h: number) {
  const iw = (img as HTMLImageElement).naturalWidth || img.width;
  const ih = (img as HTMLImageElement).naturalHeight || img.height;
  const k = Math.max(w / iw, h / ih);
  const sw = w / k;
  const sh = h / k;
  x.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, l, t, w, h);
}

/** a game's cover drawn into a screen box: its own picture, or the drawn card (its colours, the maker's figure, its title) */
function paintCover(x: CanvasRenderingContext2D, c: Cabinet, cover: HTMLImageElement | null, fig: HTMLImageElement | null, l: number, t: number, w: number, h: number) {
  const card = coverOf(c.work).kind === 'card';
  if (cover && !card) return drawCover(x, cover, l, t, w, h);
  if (cover) {
    // the genre's cover template, darkened at the top for the title
    drawCover(x, cover, l, t, w, h);
    const sh = x.createLinearGradient(0, t, 0, t + h * 0.46);
    sh.addColorStop(0, 'rgba(4,10,40,.6)');
    sh.addColorStop(1, 'rgba(4,10,40,0)');
    x.fillStyle = sh;
    x.fillRect(l, t, w, h * 0.46);
  } else {
    const col = cardColours(c.work.id);
    const g = x.createRadialGradient(l + w * 0.3, t + h * 0.2, 0, l + w * 0.3, t + h * 0.2, Math.max(w, h));
    g.addColorStop(0, col.a);
    g.addColorStop(0.72, col.b);
    g.addColorStop(1, col.b);
    x.fillStyle = g;
    x.fillRect(l, t, w, h);
  }
  if (fig) {
    const fh = h * 0.52;
    const fw = fh * (fig.naturalWidth / fig.naturalHeight);
    x.drawImage(fig, l + (w - fw) / 2, t + h * 0.94 - fh, fw, fh);
  }
  x.fillStyle = '#fff';
  x.textAlign = 'center';
  x.textBaseline = 'top';
  const fs = Math.max(10, w * 0.12);
  x.font = `800 ${fs}px ${MAGIC_SERIF}`;
  const s = titleOf(c);
  const lines = s.length > 7 ? [s.slice(0, 7), s.slice(7, 14) + (s.length > 14 ? '…' : '')] : [s];
  x.lineJoin = 'round';
  x.lineWidth = Math.max(2, fs * 0.16);
  x.strokeStyle = 'rgba(6,12,48,.85)';
  lines.forEach((ln, i) => {
    x.strokeText(ln, l + w / 2, t + h * 0.1 + i * fs * 1.15, w * 0.9);
    x.fillText(ln, l + w / 2, t + h * 0.1 + i * fs * 1.15, w * 0.9);
  });
}

/** a whole cabinet drawn once: the cover in its screen, then the cabinet picture over it (its screen is see-through) */
function cabinetSprite(c: Cabinet, frame: HTMLImageElement | null, box: CabinetBox, cover: HTMLImageElement | null, fig: HTMLImageElement | null, H = 360): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  const aspect = frame ? frame.naturalWidth / frame.naturalHeight : box.aspect;
  cv.height = H;
  cv.width = Math.round(H * aspect);
  const x = cv.getContext('2d')!;
  const [sl, st, sw, sh] = box.screen;
  const l = sl * cv.width;
  const t = st * cv.height;
  const w = sw * cv.width;
  const h = sh * cv.height;
  x.fillStyle = '#061232';
  x.fillRect(l - 2, t - 2, w + 4, h + 4);
  paintCover(x, c, cover, fig, l, t, w, h);
  // a soft glass sheen over the screen
  const sheen = x.createLinearGradient(l, t, l + w, t + h);
  sheen.addColorStop(0, 'rgba(255,255,255,.18)');
  sheen.addColorStop(0.4, 'rgba(255,255,255,0)');
  x.fillStyle = sheen;
  x.fillRect(l, t, w, h);
  if (frame) x.drawImage(frame, 0, 0, cv.width, cv.height);
  else {
    x.strokeStyle = NEPTUNE;
    x.lineWidth = 6;
    x.strokeRect(l - 6, t - 6, w + 12, h + 12);
  }
  return cv;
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

/** the cut-in's words: written only when they move (a few frames a second on a slow phone) */
function saySaid(el: HTMLDivElement | null, v: number) {
  if (!el) return;
  const q = Math.round(Math.min(1, Math.max(0, v)) * 60) / 60;
  if (el.dataset.said === String(q)) return;
  el.dataset.said = String(q);
  el.style.setProperty('--said', String(q));
}

/** the adaptive pixel budget: now the shared adaptive quality (client 2026-12-08: 「旅の重くてカタカタする部分」) */
function useBudget(key: string) {
  const [q] = useState(() => adaptiveQuality(key, { maxPx: 2.4e6 }));
  useEffect(() => () => q.dispose(), [q]);
  return q;
}

const SHOW_CSS = `
@keyframes nsDrift { from { transform: translate3d(-4%,0.6%,0) } to { transform: translate3d(4%,-0.6%,0) } }
@keyframes nsRay { from { transform: translate3d(-3%,0,0) skewX(-3deg); opacity: .55 } to { transform: translate3d(3%,0,0) skewX(3deg); opacity: .9 } }
@keyframes nsCard { from { opacity: 0; transform: translateY(10px) scale(.97) } to { opacity: 1; transform: none } }
@keyframes nsBob { 0%,100% { transform: translateY(0) rotate(-2deg) } 50% { transform: translateY(-7%) rotate(2deg) } }
@keyframes nsBlink { 0%,100% { opacity: 1 } 50% { opacity: .35 } }
@keyframes nsHint { 0% { opacity: 0 } 12% { opacity: 1 } 88% { opacity: 1 } 100% { opacity: 0 } }
@keyframes nsDocked { 0% { transform: translate(-50%,-50%) scale(.6); opacity: 0 } 25% { transform: translate(-50%,-50%) scale(1.08); opacity: 1 } 100% { transform: translate(-50%,-50%) scale(1); opacity: 1 } }
/* audit 2: reduce motion — the slow drifting and bobbing stop (the show itself still moves) */
@media (prefers-reduced-motion: reduce) { [style*="nsDrift"],[style*="nsRay"],[style*="nsBob"] { animation: none !important } }
`;

/** a game's demo inside a screen box: rendered at a fixed size and scaled down, so a small screen shows the whole game */
function DemoScreen({ game, w, h, testId }: { game: GameView; w: number; h: number; testId?: string }) {
  const vw = 320;
  const vh = Math.round((vw * h) / Math.max(1, w));
  const k = w / vw;
  return (
    <div className="pointer-events-none absolute left-0 top-0 overflow-hidden" style={{ width: w, height: h }}>
      {/* audit 2: the game at a fixed size, scaled by its wrapper (a <style> per cabinet restyled the whole page) */}
      <div className="absolute left-0 top-0 origin-top-left" style={{ width: vw, height: vh, transform: `scale(${k})` }}>
        <GameDemo game={game} className="absolute inset-0 h-full w-full" testId={testId} key={game.id} />
      </div>
    </div>
  );
}

// ═══ 深海の水族館 ════════════════════════════════════════════════════════════════════════════════════════════════════

type AquaArt = {
  deep: HTMLImageElement | null;
  deepWide: HTMLImageElement | null;
  jellies: (HTMLCanvasElement | null)[];
  fish: HTMLCanvasElement | null;
  manta: HTMLCanvasElement | null;
  whale: HTMLCanvasElement | null;
  far: HTMLCanvasElement[];
  frames: (HTMLImageElement | null)[];
  covers: (HTMLImageElement | null)[];
  figs: (HTMLImageElement | null)[];
  glow: HTMLCanvasElement | null;
  mote: HTMLCanvasElement | null;
  ink: NeptuneInkArt | null;
};

type Slot = { i: number; k: number; phase: SwimPhase; t0: number } | null;

function Aquarium({ cabinets, voice, beat, gen, paused, ov, onPlay }: { cabinets: Cabinet[]; voice: NameVoice; beat: SeaBeat; gen: number; paused: boolean; ov: number; onPlay: (c: Cabinet) => void }) {
  const n = cabinets.length;
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const wordsRef = useRef<HTMLDivElement | null>(null);
  const slotEls = useRef<(HTMLDivElement | null)[]>([null, null]);
  const figEls = useRef<(HTMLDivElement | null)[]>([null, null]);
  const vp = useViewport();
  const [ready, setReady] = useState(false);
  const [boxes, setBoxes] = useState<Boxes>({ cabinets: [...CABINET_BOX], sub: SUB_BOX });
  // the two cabinets that may be in front at once: the one arriving / staying, and the one swimming away
  const [slots, setSlots] = useState<[Slot, Slot]>([null, null]);
  const [cur, setCur] = useState(0);
  const [settled, setSettled] = useState(false);
  const [cut, setCut] = useState<{ k: number; i: number; out: boolean } | null>(null);
  const [hint, setHint] = useState(true);
  const art = useRef<AquaArt>({ deep: null, deepWide: null, jellies: [], fish: null, manta: null, whale: null, far: [], frames: [], covers: [], figs: [], glow: null, mote: null, ink: null });
  const st = useRef({ cur: 0, slots: [null, null] as [Slot, Slot], W: 390, H: 844, dpr: 1, settledFor: -1, saidAt: 0, ducked: null as boolean | null, cutOut: false });
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const budget = useBudget('neptune-aquarium');

  useEffect(() => {
    void beat.start(0.85);
    beat.depth(0.35);
    const id = setTimeout(() => setHint(false), 6000);
    return () => {
      clearTimeout(id);
      beat.to(0, 0.3);
      setTimeout(() => beat.stop(), 700);
    };
  }, [beat]);

  // the pictures, decoded before the first frame; the far cabinets drawn once each with their covers in their screens
  useEffect(() => {
    let live = true;
    void (async () => {
      const P = NEPTUNE_SHOW_PIC;
      const bx = await loadBoxes();
      const [deep, deepWide, fish, manta, whale, ...rest] = await Promise.all([
        loadDecoded(P.deep),
        loadDecoded(P.deepWide),
        loadDecoded(P.fish),
        loadDecoded(P.manta),
        loadDecoded(P.whale),
        ...P.jellies.map((u) => loadDecoded(u)),
        ...P.cabinets.map((u) => loadDecoded(u)),
        ...cabinets.map((c) => {
          const cv = coverOf(c.work);
          // client 2026-12-08: a game with no cover is painted on its genre's cover template (the title drawn over it)
          return loadDecoded(cv.kind === 'art' ? cv.src : coverTemplate(c.work)).catch(() => null);
        }),
        ...cabinets.map((c) => {
          const f = figureOf(c.person);
          return f ? loadDecoded(f) : Promise.resolve(null);
        }),
      ]);
      if (!live) return;
      const A = art.current;
      const nj = P.jellies.length;
      const nc = P.cabinets.length;
      A.deep = deep;
      A.deepWide = deepWide;
      A.fish = shrink(fish, 700);
      A.manta = shrink(manta, 700);
      A.whale = shrink(whale, 900);
      A.jellies = rest.slice(0, nj).map((u) => shrink(u, 300));
      A.frames = rest.slice(nj, nj + nc);
      A.covers = rest.slice(nj + nc, nj + nc + n);
      A.figs = rest.slice(nj + nc + n, nj + nc + 2 * n);
      A.far = cabinets.map((c, i) => cabinetSprite(c, A.frames[c.art] ?? null, bx.cabinets[c.art] ?? CABINET_BOX[0], A.covers[i], A.figs[i], 300));
      A.glow = glowSprite(NEPTUNE);
      A.mote = glowSprite('#cffcff', 32, 0.9);
      A.ink = await loadNeptuneInk();
      if (!live) return;
      setBoxes(bx);
      setReady(true);
    })();
    return () => {
      live = false;
    };
  }, [cabinets, n]);

  // the first cabinet swims in once everything is ready
  useEffect(() => {
    if (!ready || !n) return;
    const now = performance.now() / 1000;
    const first: [Slot, Slot] = [{ i: 0, k: 1, phase: 'enter', t0: now }, null];
    st.current.slots = first;
    st.current.cur = 0;
    setSlots(first);
    setCur(0);
  }, [ready, n]);

  // back from a game: the same cabinet stays in front, its demo again
  useEffect(() => {
    st.current.ducked = null;
  }, [gen]);

  /** the cabinet in front leaves, the next (d = ±1) comes in */
  const advance = useCallback(
    (d: number) => {
      const s = st.current;
      const now = performance.now() / 1000;
      const a = s.slots[s.cur];
      const nextIdx = a ? stepOf(a.i, d, n) : 0;
      const other = 1 - s.cur;
      const out: [Slot, Slot] = [null, null];
      out[s.cur] = a ? { ...a, phase: 'leave', t0: now } : null;
      // the next one starts a moment after this one turned to go: the two never cross in the middle
      out[other] = { i: nextIdx, k: (a?.k ?? 0) + 1, phase: 'enter', t0: now + (a ? AQUA.gap : 0) };
      s.slots = out;
      s.cur = other;
      s.settledFor = -1;
      setSlots(out);
      setCur(other);
      setSettled(false);
      setCut((c) => (c ? { ...c, out: true } : c));
      voice.hush();
      blub(0.6);
      playSample('warp', 0.35);
    },
    [n, voice],
  );

  // keys: ← → skip, enter plays
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      if (e.key === 'ArrowRight') advance(1);
      else if (e.key === 'ArrowLeft') advance(-1);
      else if (e.key === 'Enter') {
        const a = st.current.slots[st.current.cur];
        if (a) onPlay(cabinets[a.i]);
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [advance, onPlay, cabinets]);

  // Bati: the cabinet in front, ← → and play (the show's group)
  const frontCab = () => {
    const a = st.current.slots[st.current.cur];
    return a ? cabinets[a.i] : null;
  };
  useShowBati({
    group: 'neptune-show',
    planet: 'neptune',
    mode: 'aquarium',
    label: '深海の水族館',
    kind: 'watch',
    get now() {
      const c = frontCab();
      return c ? { title: c.work.title ?? '', maker: c.person.name, makerId: c.person.id } : null;
    },
    next: () => advance(1),
    prev: () => advance(-1),
    open: () => {
      const c = frontCab();
      if (c) onPlay(c);
    },
  });

  // the frame loop: the sea on the canvas; the cabinets in front moved by their transforms
  useEffect(() => {
    if (!ready || !n) return;
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    let raf = 0;
    let last = performance.now();
    const t0 = last;
    const A = art.current;
    const S ={ whale: null as HTMLCanvasElement | null, manta: null as HTMLCanvasElement | null, fish: null as HTMLCanvasElement | null, far: [] as (HTMLCanvasElement | null)[], jellies: [] as (HTMLCanvasElement | null)[] };
    const motes = Array.from({ length: 30 }, (_, i) => ({ x: hash01(i * 3), y: hash01(i * 3 + 1), z: 0.3 + hash01(i * 3 + 2) * 0.7 }));
    const prescale = (W: number, H: number, dpr: number) => {
      // every moving picture made once at the size it is drawn (audit: scaling the big ones down every frame was most of
      // a slow phone's frame)
      const m = Math.min(W, H);
      const wh = Math.max(W, H) * 0.7;
      S.whale = A.whale ? scaled(A.whale, wh, wh * (A.whale.height / A.whale.width), dpr) : null;
      S.manta = A.manta ? scaled(A.manta, m * 0.55, m * 0.55 * (A.manta.height / A.manta.width), dpr) : null;
      S.fish = A.fish ? scaled(A.fish, m * 0.6, m * 0.6 * (A.fish.height / A.fish.width), dpr) : null;
      S.far = Array.from({ length: Math.min(A.far.length, 6) }, (_, i) => {
        const sp = A.far[(i * 3 + 1) % A.far.length];
        const h = m * (0.16 + 0.05 * hash01(i + 3));
        return sp ? scaled(sp, h * (sp.width / sp.height), h, dpr) : null;
      });
      S.jellies = Array.from({ length: 5 }, (_, i) => {
        const img = A.jellies[i % 2];
        const size = m * (0.12 + 0.07 * hash01(i + 21));
        return img ? scaled(img, size, size * (img.height / img.width), dpr) : null;
      });
    };
    const fit = () => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const dpr = budget.dpr(W, H);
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
      last = nowMs;
      if (!document.hidden && budget.tick(nowMs)) fit();
      const t = (nowMs - t0) / 1000;
      const now = nowMs / 1000;
      const s = st.current;
      const { W, H, dpr } = s;

      // the cabinets in front: their phase, their pose
      const a = s.slots[s.cur];
      if (a) {
        const age = now - a.t0;
        if (a.phase === 'enter' && age >= AQUA.enter) {
          a.phase = 'stay';
          a.t0 = now;
          s.settledFor = a.k;
          s.saidAt = now + 0.25;
          setSettled(true);
          setCut({ k: a.k, i: a.i, out: false });
          playSample('pickup', 0.55);
          buzz('tap');
          voice.say(cabinets[a.i].work);
          s.cutOut = false;
        } else if (a.phase === 'stay' && age >= AQUA.stay && n > 1) advance(1);
        // the cut-in slides away after a moment: the game's demo is the show
        else if (a.phase === 'stay' && !s.cutOut && age >= AQUA.cut) {
          s.cutOut = true;
          setCut((c) => (c ? { ...c, out: true } : c));
        }
      }
      const leaving = s.slots[1 - s.cur];
      if (leaving && leaving.phase === 'leave' && now - leaving.t0 > AQUA.leave + 0.1) {
        s.slots = [...s.slots] as [Slot, Slot];
        s.slots[1 - s.cur] = null;
        setSlots(s.slots);
      }
      for (let j = 0; j < 2; j++) {
        const sl = s.slots[j];
        const el = slotEls.current[j];
        const fe = figEls.current[j];
        if (!sl || !el) continue;
        const dur = sl.phase === 'enter' ? AQUA.enter : sl.phase === 'leave' ? AQUA.leave : AQUA.stay;
        const bx = boxes.cabinets[cabinets[sl.i].art] ?? CABINET_BOX[0];
        const L = aquaLayout(W, H, bx);
        const age = now - sl.t0;
        const p = swimPose(sl.phase, Math.min(1, age / dur), t + sl.k * 1.7, L.at);
        const z = aquaZoom(sl.phase, age, L.zoom);
        // placed by its screen's middle (the camera leans in to the screen, so it stays put while the cabinet grows)
        const ox = (bx.screen[0] + bx.screen[2] / 2) * L.w;
        const oy = (bx.screen[1] + bx.screen[3] / 2) * L.h;
        const cx = p.x * W;
        const cy = L.cy * H + p.y * H;
        el.style.transform = `translate3d(${(cx - ox).toFixed(1)}px, ${(cy - oy).toFixed(1)}px, 0) rotate(${p.rot.toFixed(4)}rad) scale(${(p.s * z).toFixed(4)})`;
        if (fe) {
          // the maker's bubble beside the screen's top corner (the left one when the right would leave the screen)
          const size = Math.min(W, H) * (W > H * 1.1 ? 0.2 : 0.24);
          const half = (bx.screen[2] * L.w * p.s * z) / 2;
          let fx = cx + half + size * 0.42;
          if (fx + size * 0.5 > W - 6) fx = cx - half - size * 0.42;
          fx = Math.max(size * 0.5 + 6, Math.min(W - size * 0.5 - 6, fx));
          const fy = cy - (bx.screen[3] * L.h * p.s * z) / 2 - size * 0.05;
          fe.style.transform = `translate3d(${fx.toFixed(1)}px, ${(fy + Math.sin(t * 1.6 + j) * 6).toFixed(1)}px, 0)`;
        }
      }
      saySaid(wordsRef.current, (now - s.saidAt) / 3.2);
      const duck = voice.sounding;
      if (duck !== s.ducked) {
        s.ducked = duck;
        beat.to(duck ? 0.3 : 1, duck ? 0.12 : 0.5);
      }

      // ── the sea ──
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      // the deep water itself is a picture under the canvas (drifting by CSS: no full-screen drawing every frame)
      ctx.clearRect(0, 0, W, H);
      // (the light shafts are DOM, swaying by CSS: <Rays />)
      // the far whale, once a minute, very slow
      if (S.whale) {
        const per = 64;
        const ph = (t % per) / per;
        const w = S.whale.width / dpr;
        const h = S.whale.height / dpr;
        ctx.globalAlpha = 0.28 * Math.sin(ph * Math.PI);
        ctx.drawImage(S.whale, Math.round((-w + ph * (W + w * 2) - w * 0.2) * dpr) / dpr, Math.round((H * 0.12 + Math.sin(t * 0.2) * 10) * dpr) / dpr, w, h);
      }
      // the far cabinets, schooling past behind (small and dim, blue in the water)
      const nf = Math.min(A.far.length, 6);
      for (let i = 0; i < nf; i++) {
        const sp = S.far[i];
        if (!sp) continue;
        const per = 26 + i * 5;
        const ph = ((t + i * 9.3) % per) / per;
        const dir = i % 2 ? 1 : -1;
        const h = sp.height / dpr;
        const w = sp.width / dpr;
        const x = dir > 0 ? -w + ph * (W + w * 2) : W + w - ph * (W + w * 2);
        const y = H * (0.18 + 0.5 * hash01(i * 5 + 2)) + Math.sin(t * 0.8 + i) * 12;
        if (x < -w || x > W + w) continue;
        ctx.globalAlpha = 0.32;
        ctx.drawImage(sp, Math.round((x - w / 2) * dpr) / dpr, Math.round((y - h / 2) * dpr) / dpr, w, h);
      }
      // the current: long dry strokes of pale paint drifting through the water (Neptune's own ink, never additive)
      if (A.ink?.currents.length) {
        const cs = A.ink.currents;
        for (let i = 0; i < 3; i++) {
          const c = cs[i % cs.length];
          const per = 26 + i * 9;
          const ph = ((t + i * 8.3) % per) / per;
          const size = Math.max(W, H) * (0.55 + 0.2 * inkHash(i + 3));
          const x = -size / 2 + ph * (W + size);
          const y = H * (0.3 + 0.45 * inkHash(i + 17)) + Math.sin(t * 0.4 + i * 2) * H * 0.03;
          drawMark(ctx, c, x, y, size, -0.08 + 0.16 * inkHash(i + 5) + Math.sin(t * 0.3 + i) * 0.03, 0.13 * Math.sin(ph * Math.PI));
        }
      }
      // the manta gliding through
      if (S.manta) {
        const per = 34;
        const ph = ((t + 11) % per) / per;
        const w = S.manta.width / dpr;
        const h = S.manta.height / dpr;
        const x = -w + ph * (W + w * 2);
        // its wings beating: the picture squashed a little (drawn at its own width, so only one axis resamples)
        const k = 0.92 + 0.08 * Math.sin(t * 2.2);
        ctx.globalAlpha = 0.75;
        if (x > -w && x < W + w) ctx.drawImage(S.manta, Math.round((x - w / 2) * dpr) / dpr, H * 0.7 - ph * H * 0.25 + Math.sin(t * 0.9) * 14 - (h * k) / 2, w, h * k);
      }
      // a school of little fish
      if (S.fish) {
        const per = 19;
        const ph = ((t + 4) % per) / per;
        const w = S.fish.width / dpr;
        const h = S.fish.height / dpr;
        const x = -w + ph * (W + w * 2);
        ctx.globalAlpha = 0.85;
        if (x > -w && x < W) ctx.drawImage(S.fish, Math.round(x * dpr) / dpr, Math.round((H * 0.24 + Math.sin(t * 1.1) * 18) * dpr) / dpr, w, h);
      }
      // jellyfish drifting up, pulsing
      for (let i = 0; i < 5; i++) {
        const img = S.jellies[i];
        if (!img) continue;
        const per = 30 + i * 4;
        const ph = ((t + i * 7.7) % per) / per;
        const w = img.width / dpr;
        const h = img.height / dpr;
        const x = W * (0.06 + 0.88 * hash01(i * 11 + 4)) + Math.sin(t * 0.5 + i) * 16;
        const y = H * 1.15 - ph * H * 1.4;
        if (y > H || y + h < 0) continue;
        // its bell pulsing: taller and narrower in turn (only its height resamples)
        const pulse = 1 + 0.06 * Math.sin(t * 2.4 + i);
        ctx.globalAlpha = 0.8 * Math.min(1, Math.sin(ph * Math.PI) * 2);
        ctx.drawImage(img, Math.round((x - w / 2) * dpr) / dpr, y, w, h * (2 - pulse));
      }
      // the cabinet in front: a pool of watery ink in its colour behind it (painted, not lit)
      if (A.ink && a) {
        const L = aquaLayout(W, H, boxes.cabinets[cabinets[a.i].art] ?? CABINET_BOX[0]);
        const col = colourOf(cabinets[a.i].work);
        const k = settledGlow(a, now);
        const r = Math.min(W, H) * 0.42;
        for (let j = 0; j < 3; j++) {
          const b = A.ink.blot(j === 1 ? NEPTUNE_INK.teal : col, j);
          if (b) drawMark(ctx, b, L.at * W + (j - 1) * r * 0.42, L.cy * H + (j === 1 ? -r * 0.18 : r * 0.08), r * (j === 1 ? 1.5 : 1.1), j * 2.1 + Math.sin(t * 0.25 + j) * 0.05, 0.22 * k);
        }
      }
      // bubbles rising: little brush rings of pearl and aqua paint (the far ones only flecks)
      if (A.ink) {
        const bs = A.ink.bubbles;
        const fl = A.ink.flecks;
        for (let i = 0; i < motes.length; i++) {
          const m = motes[i];
          const y = (((m.y - t * 0.02 * m.z) % 1) + 1) % 1;
          const x = m.x + Math.sin(t * 0.6 + m.y * 9) * 0.01;
          if (m.z > 0.55 && bs.length) drawMark(ctx, bs[i % bs.length], x * W, y * H, 5 + m.z * 12, i * 1.7, 0.55 * m.z);
          else if (fl.length) drawMark(ctx, fl[i % fl.length], x * W, y * H, 3 + m.z * 5, i * 0.9, 0.4 * m.z);
        }
      }
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
    };
  }, [ready, n, cabinets, boxes, advance, voice, beat]);

  // a swipe skips, a tap on the cabinet plays it
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null);
  const onDown = (e: RPointerEvent) => {
    swipe.current = { x: e.clientX, y: e.clientY, t: performance.now() };
    setHint(false);
  };
  const onUp = (e: RPointerEvent) => {
    const s0 = swipe.current;
    swipe.current = null;
    if (!s0) return;
    const dx = e.clientX - s0.x;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - s0.y) * 1.3 && performance.now() - s0.t < 700) advance(dx < 0 ? 1 : -1);
  };

  const front = slots[cur];
  const fc = front ? cabinets[front.i] : null;
  const fg = useGame(fc?.work ?? null);
  const cutC = cut ? cabinets[cut.i] : null;
  const fCol = fc ? colourOf(fc.work) : NEPTUNE;
  const wide = vp.w > vp.h * 1.1;
  return (
    <div className="absolute inset-0" data-testid="show-aquarium" data-cabinets={n} data-front={front?.i ?? -1} data-settled={settled ? 1 : 0} onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => (swipe.current = null)}>
      <style>{SHOW_CSS}</style>
      {/* the deep water, drifting slowly past as you glide along the tunnel */}
      {/* the deep water, its light shafts and the glass's sheen: ONE picture drawn once, drifting slowly by CSS (audit 2:
          three full-screen layers here were most of an iPad's / desktop's frame) */}
      <AquaBack src={wide ? NEPTUNE_SHOW_PIC.deepWide : NEPTUNE_SHOW_PIC.deep} w={vp.w} h={vp.h} />
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" data-testid="aqua-canvas" />
      {/* the cabinets in front (DOM: the game's demo runs inside the screen) */}
      {slots.map((sl, j) => {
        if (!sl) return null;
        const c = cabinets[sl.i];
        const bx = boxes.cabinets[c.art] ?? CABINET_BOX[0];
        const L = aquaLayout(vp.w, vp.h, bx);
        const live = j === cur && settled && sl.phase === 'stay';
        return (
          <FrontCabinet
            key={`cab${sl.k}`}
            ref={(el) => {
              slotEls.current[j] = el;
            }}
            c={c}
            box={bx}
            w={L.w}
            h={L.h}
            frame={NEPTUNE_SHOW_PIC.cabinets[c.art]}
            game={live && fg && fc === c ? fg : null}
            onTap={() => onPlay(c)}
          />
        );
      })}
      {/* the maker's bubble figure, floating beside their cabinet */}
      {slots.map((sl, j) => {
        if (!sl) return null;
        const c = cabinets[sl.i];
        const f = figureOf(c.person);
        if (!f) return null;
        const size = Math.min(vp.w, vp.h) * (wide ? 0.2 : 0.24);
        return (
          <div
            key={`f${sl.k}`}
            ref={(el) => {
              figEls.current[j] = el;
            }}
            className="pointer-events-none absolute left-0 top-0"
            style={{ width: size, height: size, marginLeft: -size / 2, marginTop: -size * 0.2, zIndex: 6, opacity: sl.phase === 'leave' ? 0 : 1, transition: 'opacity .6s ease' }}
          >
            <img src={f} alt="" draggable={false} className="h-full w-full object-contain" style={{ animation: 'nsBob 3.2s ease-in-out infinite' }} />
          </div>
        );
      })}
      {/* the glass tunnel around you */}
      <img src={wide ? NEPTUNE_SHOW_PIC.tunnelH : NEPTUNE_SHOW_PIC.tunnelV} alt="" aria-hidden draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-cover" style={{ zIndex: 2 }} />
      {!ready && (
        <ShowLoading text="水族館をひらく準備中…" testId="show-load" z={9} />
      )}
      {ready && hint && (
        <div className={`pointer-events-none absolute px-4 ${wide ? 'left-0' : 'left-0 right-0 text-center'}`} style={{ bottom: wide ? 'calc(env(safe-area-inset-bottom) + 18px)' : 'calc(env(safe-area-inset-bottom) + 150px)', zIndex: 8, animation: 'nsHint 6s ease both' }}>
          <InkLine testId="aqua-hint">{hoverMouse() ? '← → で次へ ・ 筐体をクリックであそぶ' : 'スワイプで次へ ・ 筐体をタップであそぶ'}</InkLine>
        </div>
      )}
      {cut && cutC && (
        <AnimeCutIn
          key={`cut${cut.k}`}
          out={cut.out}
          name={cutC.person.name}
          face={figureOf(cutC.person)}
          colour={colourOf(cutC.work)}
          words={popWords(fg && fc === cutC ? fg.howTo : cutC.work.text, titleOf(cutC), 4).join('　') || titleOf(cutC)}
          wordsKey={String(cut.k)}
          wordsRef={wordsRef}
          zoom={ov}
          style={{ top: 'calc(env(safe-area-inset-top) + 64px)', left: 0, zIndex: 7 }}
          testId="aqua-cut"
        />
      )}
      {/* the game in front: its title and maker, 〔あそぶ〕, the skip arrows */}
      {fc && (
        <div
          key={`panel${front?.k}`}
          className={`absolute flex flex-col gap-2 ${wide ? 'items-start' : 'items-center'}`}
          style={
            wide
              ? { right: 'max(20px, 3vw)', bottom: 'calc(env(safe-area-inset-bottom) + 16px)', width: 'min(36vw, 420px)', zIndex: 8, zoom: Math.min(1.3, ov), ['--bu' as string]: 1 }
              : { left: 0, right: 0, bottom: 'calc(env(safe-area-inset-bottom) + 14px)', padding: '0 14px', zIndex: 8, zoom: Math.min(1.25, ov), ['--bu' as string]: 1 }
          }
          data-testid="aqua-panel"
        >
          <div className={`flex w-full max-w-[460px] items-center gap-3 rounded-2xl px-3 py-2 ${wide ? '' : 'mx-auto'}`} style={{ background: 'rgba(3,18,44,.84)', borderLeft: `4px solid ${fCol}`, animation: 'nsCard .35s ease-out both' }}>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-black tracking-widest text-white/80" data-testid="aqua-state">
                <i className="block h-2 w-2 rounded-full" style={{ background: settled ? '#5ff0a0' : '#ffd25f' }} />
                {settled ? 'デモ中' : 'あそべるよ'}
              </div>
              <div className="truncate text-[16px] font-black" style={{ fontFamily: MAGIC_SERIF, color: '#fff' }} data-testid="aqua-title">
                {titleOf(fc)}
              </div>
              <div className="truncate text-[12px] font-bold" style={{ color: fCol }}>
                {fc.person.name}のゲーム
              </div>
            </div>
            <InkButton variant="primary" size="md" onPointerDown={(e) => e.stopPropagation()} onClick={() => onPlay(fc)} className="shrink-0" data-testid="aqua-play">
              あそぶ
            </InkButton>
          </div>
          {n > 1 && (
            <div className={`flex w-full max-w-[460px] items-center justify-between gap-2 ${wide ? '' : 'mx-auto'}`}>
              <span onPointerDown={(e) => e.stopPropagation()}>
                <InkIconButton label="前のゲーム" size={44} sound="swipe" onClick={() => advance(-1)} data-testid="aqua-prev">
                  <span className="text-xl font-black">‹</span>
                </InkIconButton>
              </span>
              <div className="flex min-w-0 flex-1 flex-wrap justify-center gap-1.5">
                {cabinets.map((c, i) => (
                  <i key={`${i}-${c.work.id}`} className="block h-1.5 rounded-full" style={{ width: i === front?.i ? 18 : 6, background: i === front?.i ? fCol : 'rgba(255,255,255,.35)', transition: 'width .3s' }} />
                ))}
              </div>
              <span onPointerDown={(e) => e.stopPropagation()}>
                <InkIconButton label="次のゲーム" size={44} sound="swipe" onClick={() => advance(1)} data-testid="aqua-next">
                  <span className="text-xl font-black">›</span>
                </InkIconButton>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** the light shafts, drawn once as one picture (an SVG: five soft slanted shafts) */
const RAYS_SVG = (() => {
  const shafts = Array.from({ length: 5 }, (_, i) => {
    const x = 6 + i * 21;
    const w = 9 + 5 * hash01(i + 9);
    const o = (0.32 + 0.4 * hash01(i + 30)).toFixed(2);
    return `<polygon points="${x + w * 0.34},0 ${x + w * 0.66},0 ${x + w + 4},100 ${x - 4},100" fill="url(#g)" opacity="${o}"/>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bef9ff" stop-opacity=".55"/><stop offset=".6" stop-color="#78dcff" stop-opacity=".12"/><stop offset="1" stop-color="#78dcff" stop-opacity="0"/></linearGradient></defs>${shafts}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
})();

/** the aquarium's back: the deep water (cover-fit, 6% larger all round so the drift never shows an edge), the light shafts
 *  and the glass's faint sheen, drawn once into one canvas at ≤1 px per CSS px (soft water needs no more) */
function AquaBack({ src, w, h }: { src: string; w: number; h: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let gone = false;
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    const paint = () => {
      const c = ref.current;
      if (gone || !c) return;
      const W = Math.round(w * 1.12);
      const H = Math.round(h * 1.12);
      c.width = W;
      c.height = H;
      const x = c.getContext('2d', { alpha: false })!;
      x.fillStyle = '#03142e';
      x.fillRect(0, 0, W, H);
      if (img.naturalWidth) drawCover(x, img, 0, 0, W, H);
      // five soft slanted shafts from above (the same shapes as <Rays />)
      for (let i = 0; i < 5; i++) {
        const sx = (-0.02 + (0.06 + i * 0.21) * 1.04) * W;
        const sw = (0.09 + 0.05 * hash01(i + 9)) * W;
        const g = x.createLinearGradient(0, 0, 0, H * 0.96);
        g.addColorStop(0, 'rgba(190,249,255,.55)');
        g.addColorStop(0.6, 'rgba(120,220,255,.12)');
        g.addColorStop(1, 'rgba(120,220,255,0)');
        x.globalAlpha = 0.75 * (0.32 + 0.4 * hash01(i + 30));
        x.fillStyle = g;
        x.beginPath();
        x.moveTo(sx + sw * 0.34, 0);
        x.lineTo(sx + sw * 0.66, 0);
        x.lineTo(sx + sw + 0.04 * W, H * 0.96);
        x.lineTo(sx - 0.04 * W, H * 0.96);
        x.closePath();
        x.fill();
      }
      x.globalAlpha = 1;
      const s = x.createLinearGradient(0, 0, W, H * 0.47);
      s.addColorStop(0, 'rgba(200,250,255,.07)');
      s.addColorStop(0.3, 'rgba(200,250,255,0)');
      s.addColorStop(0.55, 'rgba(200,250,255,.05)');
      s.addColorStop(0.7, 'rgba(200,250,255,0)');
      x.fillStyle = s;
      x.fillRect(0, 0, W, H);
    };
    paint();
    img.decode().then(paint, paint);
    return () => {
      gone = true;
    };
  }, [src, w, h]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-[-6%] h-[112%] w-[112%]" style={{ animation: 'nsDrift 46s ease-in-out infinite alternate' }} data-testid="aqua-back" />;
}

/** light shafts falling from far above: one layer, swaying and breathing by CSS (no drawing every frame) */
function Rays() {
  return <div aria-hidden className="pointer-events-none absolute inset-x-[-8%] top-[-4%] h-[96%]" style={{ backgroundImage: RAYS_SVG, backgroundSize: '100% 100%', animation: 'nsRay 13s ease-in-out infinite alternate', willChange: 'transform, opacity' }} />;
}

/** how bright the light under the cabinet in front is (it brightens as the cabinet arrives, pulses while its demo plays) */
function settledGlow(a: NonNullable<Slot>, now: number): number {
  const age = now - a.t0;
  if (a.phase === 'enter') return 0.45 * Math.min(1, age / AQUA.enter);
  return 0.45 + 0.08 * Math.sin(now * 2.2);
}

/** a cabinet in front: the cover in its screen (the demo over it once it is there), the cabinet picture over all */
const FrontCabinet = ({
  ref,
  c,
  box,
  w,
  h,
  frame,
  game,
  onTap,
}: {
  ref: (el: HTMLDivElement | null) => void;
  c: Cabinet;
  box: CabinetBox;
  w: number;
  h: number;
  frame: string;
  game: GameView | null;
  onTap: () => void;
}) => {
  const [sl, st, sw, sh] = box.screen;
  const cover = coverOf(c.work);
  const scr: CSSProperties = { left: sl * w, top: st * h, width: sw * w, height: sh * h };
  return (
    <div ref={ref} className="absolute left-0 top-0" style={{ width: w, height: h, zIndex: 5, willChange: 'transform', transformOrigin: `${(sl + sw / 2) * w}px ${(st + sh / 2) * h}px` }} data-testid="aqua-cabinet" data-work={c.work.id}>
      <button type="button" className="absolute overflow-hidden bg-[#061232]" style={scr} onPointerDown={(e) => e.stopPropagation()} onClick={onTap} aria-label={`${titleOf(c)}であそぶ`} data-cut-focus="" data-testid="aqua-screen">
        {cover.kind === 'art' ? <img src={cover.src} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" /> : <CoverCard id={c.work.id} title={c.work.title ?? ''} figure={cover.figure} size={sw * w} glow={colourOf(c.work)} template={coverTemplate(c.work)} />}
        {game && <DemoScreen game={game} w={sw * w} h={sh * h} testId="aqua-demo" />}
        {/* client 2026-12-08 (クオリティの提案4): while the demo plays, an arcade attract look — the title on a glowing
            marquee at the top and a frame of light in the maker's colour, so a few moving dots still read as a game */}
        {game && (
          <>
            {/* a screen too small for a readable title (the cabinet far, a small phone) leaves it to the cut-in and the card */}
            {sw * w >= 140 && <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 block px-[5%] py-[2.5%] text-center text-white" style={{ background: `linear-gradient(180deg, ${tint(colourOf(c.work), 0.6)}, rgba(4,10,40,0))` }}>
              {/* the whole title, fitted to the marquee (never cut with …) */}
              <FitText text={titleOf(c)} max={Math.max(11, sw * w * 0.085)} min={10} className="block w-full text-center text-white" style={{ fontFamily: MAGIC_SERIF, fontWeight: 900, textShadow: '0 1px 3px rgba(0,0,0,.85)' }} testId="aqua-demo-title" />
            </span>}
            <i aria-hidden className="pointer-events-none absolute inset-0" style={{ boxShadow: `inset 0 0 0 2px ${tint(colourOf(c.work), 0.9)}` }} />
          </>
        )}
        <i aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(135deg, rgba(255,255,255,.16), rgba(255,255,255,0) 40%), repeating-linear-gradient(0deg, rgba(0,0,0,.08) 0 1px, transparent 1px 3px)' }} />
      </button>
      <img src={frame} alt="" aria-hidden draggable={false} className="pointer-events-none absolute inset-0 h-full w-full" />
    </div>
  );
};

// ═══ 潜水艦ダイブ ════════════════════════════════════════════════════════════════════════════════════════════════════

type DiveArt = {
  cabs: HTMLCanvasElement[];
  sub: HTMLCanvasElement | null;
  seabed: HTMLCanvasElement | null;
  reef: HTMLCanvasElement | null;
  rocks: (HTMLCanvasElement | null)[];
  kelp: HTMLCanvasElement | null;
  angler: HTMLCanvasElement | null;
  whale: HTMLCanvasElement | null;
  jellies: (HTMLCanvasElement | null)[];
  fish: HTMLCanvasElement | null;
  glow: HTMLCanvasElement | null;
  warm: HTMLCanvasElement | null;
  mote: HTMLCanvasElement | null;
  cone: HTMLCanvasElement | null;
  hole: HTMLCanvasElement | null;
  ink: NeptuneInkArt | null;
};

/** the reef shelf you start over: this wide (either side of x = 0), its top this deep */
const SHELF = { half: 46, top: 40 };

/** the submarine drawn once: your figure behind its round window, the submarine over it */
function subSprite(sub: HTMLImageElement | null, box: SubBox, fig: HTMLImageElement | null, colour: string): HTMLCanvasElement {
  const H = 300;
  const aspect = sub ? sub.naturalWidth / sub.naturalHeight : box.aspect;
  const c = document.createElement('canvas');
  c.height = H;
  c.width = Math.round(H * aspect);
  const x = c.getContext('2d')!;
  const [wx, wy, wr] = box.window;
  const cx = wx * c.width;
  const cy = wy * c.height;
  const r = wr * c.width;
  // inside the window: the cabin's light in your colour, your figure
  x.save();
  x.beginPath();
  x.arc(cx, cy, r * 1.04, 0, Math.PI * 2);
  x.clip();
  const g = x.createRadialGradient(cx, cy - r * 0.3, 0, cx, cy, r * 1.1);
  g.addColorStop(0, '#dffcff');
  g.addColorStop(0.55, tint(colour, 0.9));
  g.addColorStop(1, '#0a2850');
  x.fillStyle = g;
  x.fillRect(cx - r * 1.1, cy - r * 1.1, r * 2.2, r * 2.2);
  if (fig) {
    const fh = r * 2.2;
    const fw = fh * (fig.naturalWidth / fig.naturalHeight);
    x.drawImage(fig, cx - fw / 2, cy - fh * 0.48, fw, fh);
  }
  // the glass: a soft shine
  const sh = x.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  sh.addColorStop(0, 'rgba(255,255,255,.4)');
  sh.addColorStop(0.35, 'rgba(255,255,255,0)');
  sh.addColorStop(1, 'rgba(120,220,255,.12)');
  x.fillStyle = sh;
  x.fillRect(cx - r, cy - r, r * 2, r * 2);
  x.restore();
  if (sub) x.drawImage(sub, 0, 0, c.width, c.height);
  else {
    x.fillStyle = '#ffd25f';
    x.beginPath();
    x.ellipse(c.width / 2, c.height / 2, c.width * 0.45, c.height * 0.35, 0, 0, Math.PI * 2);
    x.fill();
  }
  return c;
}

/** the lamp's cone of light (pointing right), drawn once */
function coneSprite(alpha: number, colour = '255,250,220'): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(0, 128, 0, 0, 128, 512);
  g.addColorStop(0, `rgba(${colour},${alpha})`);
  g.addColorStop(0.55, `rgba(${colour},${alpha * 0.45})`);
  g.addColorStop(1, `rgba(${colour},0)`);
  x.fillStyle = g;
  x.beginPath();
  x.moveTo(0, 116);
  x.lineTo(512, 0);
  x.lineTo(512, 256);
  x.lineTo(0, 140);
  x.closePath();
  x.fill();
  return c;
}

type Ring = { x: number; y: number; t0: number };
type Blip = { i: number; t0: number };
type Bub = { x: number; y: number; vy: number; life: number; r: number };

function Dive({
  carry,
  cabinets,
  voice,
  beat,
  gen,
  paused,
  colour,
  figure,
  ov,
  tilt,
  onPlay,
}: {
  /** kept across a sky jump (client 2026-12-08): your depth and the games already played (their ★) */
  carry?: { current: Record<string, unknown> };
  cabinets: Cabinet[];
  voice: NameVoice;
  beat: SeaBeat;
  gen: number;
  paused: boolean;
  colour: string;
  figure: string | null;
  ov: number;
  tilt: boolean;
  onPlay: (c: Cabinet) => void;
}) {
  const n = cabinets.length;
  // what the dive had before a sky jump: where you were (depth, facing) and the games played (by work id)
  const kept = useMemo(() => carried<{ y: number; face: number; played: string[] } | null>(carry?.current, 'neptuneDive', null), [carry]);
  const keptPlayed = useMemo(() => (kept ? keepMarked(kept.played, cabinets.map((c) => c.work.id)) : []), [kept, cabinets]);
  const worldW = diveWorldW(n);
  const spots = useMemo(() => cabinetSpots(n, worldW), [n, worldW]);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const meterRef = useRef<HTMLDivElement | null>(null);
  const darkRef = useRef<HTMLCanvasElement | null>(null);
  const raysRef = useRef<HTMLDivElement | null>(null);
  const fxRef = useRef<HTMLCanvasElement | null>(null);
  const meterNum = useRef<HTMLSpanElement | null>(null);
  const meterZone = useRef<HTMLSpanElement | null>(null);
  const ringRef = useRef<SVGCircleElement | null>(null);
  const wordsRef = useRef<HTMLDivElement | null>(null);
  const vp = useViewport();
  const [ready, setReady] = useState(false);
  const [hint, setHint] = useState<0 | 1 | 2>(1);
  const [near, setNear] = useState<number>(-1);
  const [docking, setDocking] = useState(false);
  const [cut, setCut] = useState<{ k: number; i: number; out: boolean } | null>(null);
  const [zone, setZone] = useState<Zone>('sunlit');
  const [played, setPlayed] = useState<number[]>(keptPlayed);
  const art = useRef<DiveArt>({ cabs: [], sub: null, seabed: null, reef: null, rocks: [], kelp: null, angler: null, whale: null, jellies: [], fish: null, glow: null, warm: null, mote: null, cone: null, hole: null, ink: null });
  const input = useRef({ hold: null as null | { x: number; y: number; t: number; moved: boolean }, keys: { l: false, r: false, u: false, d: false }, tx: 0, ty: 0, sonar: false });
  const st = useRef({
    sub: { x: 0, y: kept?.y ?? 14, vx: 0, vy: kept ? 0 : 2, face: kept?.face ?? 1 } as Sub,
    camX: 0,
    camY: kept?.y ?? 14,
    W: 390,
    H: 844,
    dpr: 1,
    near: -1,
    dock: 0,
    cool: 0,
    rings: [] as Ring[],
    blips: [] as Blip[],
    bubs: [] as Bub[],
    zone: 'sunlit' as Zone,
    met: new Set<number>(),
    saidAt: 0,
    cutAt: -1e9,
    lastPing: -1e9,
    ducked: null as boolean | null,
    played: new Set<number>(keptPlayed),
    docked: -1,
    meter: -1,
  });
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const budget = useBudget('neptune-dive');

  useEffect(() => {
    void beat.start(1);
    saveOnHandoff(carry?.current, 'neptuneDive', () => {
      const s = st.current;
      if (carry) carry.current.neptuneDive = { y: s.sub.y, face: s.sub.face, played: [...s.played].map((i) => cabinets[i]?.work.id).filter(Boolean) };
    });
    return () => {
      // a sky jump's landing hands the dive over to its next mount: the beat plays on (and where you were is saved)
      if (carry) {
        const s = st.current;
        carry.current.neptuneDive = { y: s.sub.y, face: s.sub.face, played: [...s.played].map((i) => cabinets[i]?.work.id).filter(Boolean) };
        if (isHandoff(carry.current)) return;
      }
      beat.to(0, 0.3);
      setTimeout(() => beat.stop(), 700);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat]);

  // back from a game: a little push up and away, no docking again for a moment, the cabinet marked played
  useEffect(() => {
    const s = st.current;
    if (s.docked >= 0) {
      s.played.add(s.docked);
      setPlayed([...s.played]);
      s.sub = { ...s.sub, vy: -7, vx: s.sub.face * 3 };
      s.cool = 2.5;
      s.dock = 0;
      s.docked = -1;
      setDocking(false);
    }
    s.ducked = null;
  }, [gen]);

  // the pictures, decoded before the first frame; the cabinets and the submarine drawn once
  useEffect(() => {
    let live = true;
    void (async () => {
      const P = NEPTUNE_SHOW_PIC;
      const bx = await loadBoxes();
      const [sub, seabed, reef, kelp, angler, whale, fish, me, ...rest] = await Promise.all([
        loadDecoded(P.sub),
        loadDecoded(P.seabed),
        loadDecoded(P.reef),
        loadDecoded(P.kelp),
        loadDecoded(P.angler),
        loadDecoded(P.whale),
        loadDecoded(P.fish),
        figure ? loadDecoded(figure) : Promise.resolve(null),
        ...P.rocks.map((u) => loadDecoded(u)),
        ...P.jellies.map((u) => loadDecoded(u)),
        ...P.cabinets.map((u) => loadDecoded(u)),
        ...cabinets.map((c) => {
          const cv = coverOf(c.work);
          return cv.kind === 'art' ? loadDecoded(cv.src) : Promise.resolve(null);
        }),
        ...cabinets.map((c) => {
          const f = figureOf(c.person);
          return f ? loadDecoded(f) : Promise.resolve(null);
        }),
      ]);
      if (!live) return;
      const A = art.current;
      const nr = P.rocks.length;
      const nj = P.jellies.length;
      const nc = P.cabinets.length;
      A.rocks = rest.slice(0, nr).map((u) => shrink(u, 640));
      A.jellies = rest.slice(nr, nr + nj).map((u) => shrink(u, 240));
      const frames = rest.slice(nr + nj, nr + nj + nc);
      const covers = rest.slice(nr + nj + nc, nr + nj + nc + n);
      const figs = rest.slice(nr + nj + nc + n, nr + nj + nc + 2 * n);
      A.cabs = cabinets.map((c, i) => cabinetSprite(c, frames[c.art] ?? null, bx.cabinets[c.art] ?? CABINET_BOX[0], covers[i], figs[i], 360));
      A.sub = subSprite(sub, bx.sub, me, colour);
      A.seabed = shrink(seabed, 1536);
      A.reef = shrink(reef, 1536);
      A.kelp = shrink(kelp, 420);
      A.angler = shrink(angler, 260);
      A.whale = shrink(whale, 900);
      A.fish = shrink(fish, 600);
      A.glow = glowSprite(NEPTUNE);
      A.warm = glowSprite('#fff4c8', 128, 0.9);
      A.mote = glowSprite('#d8fbff', 32, 0.9);
      A.cone = coneSprite(0.32);
      A.hole = coneSprite(1, '0,0,0');
      A.ink = await loadNeptuneInk();
      if (!live) return;
      setReady(true);
    })();
    return () => {
      live = false;
    };
  }, [cabinets, n, figure, colour]);

  // tilt: the shared gravity steering, both axes
  useEffect(() => {
    if (!tilt) return;
    const roll = new TiltSteer();
    const pitch = new TiltSteer('pitch');
    const on = (e: DeviceOrientationEvent) => {
      const t = performance.now() / 1000;
      const a = screenAngleNow();
      input.current.tx = roll.feed(t, e.beta, e.gamma, a);
      // tipping the top away dives (forward is down)
      input.current.ty = -pitch.feed(t, e.beta, e.gamma, a);
    };
    window.addEventListener('deviceorientation', on);
    return () => {
      window.removeEventListener('deviceorientation', on);
      input.current.tx = 0;
      input.current.ty = 0;
    };
  }, [tilt]);

  // keys: arrows / WASD steer, space pings
  useEffect(() => {
    const k = input.current.keys;
    const set = (e: KeyboardEvent, v: boolean) => {
      if (pausedRef.current) return;
      if (e.key === 'ArrowLeft' || e.key === 'a') k.l = v;
      else if (e.key === 'ArrowRight' || e.key === 'd') k.r = v;
      else if (e.key === 'ArrowUp' || e.key === 'w') k.u = v;
      else if (e.key === 'ArrowDown' || e.key === 's') k.d = v;
      else if (e.key === ' ' && v) input.current.sonar = true;
      else if (e.key === 'Enter' && v) {
        const i = st.current.near;
        if (i >= 0) dockNow(i);
      } else return;
      e.preventDefault();
      if (v) setHint(0);
    };
    const dn = (e: KeyboardEvent) => set(e, true);
    const up = (e: KeyboardEvent) => set(e, false);
    window.addEventListener('keydown', dn);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', dn);
      window.removeEventListener('keyup', up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** docked (or 〔あそぶ〕): the game opens */
  const dockNow = useCallback(
    (i: number) => {
      const s = st.current;
      if (s.docked >= 0) return;
      s.docked = i;
      playSample('power', 0.6);
      blub(1);
      setDocking(true);
      setTimeout(() => onPlay(cabinets[i]), 650);
    },
    [cabinets, onPlay],
  );

  // Bati: the cabinet the sub is near (its demo awake) can be played from him too
  useShowBati({
    group: 'neptune-show',
    planet: 'neptune',
    mode: 'dive',
    label: '潜水艦ダイブ',
    kind: 'play',
    get now() {
      const c = st.current.near >= 0 ? cabinets[st.current.near] : null;
      return c ? { title: c.work.title ?? '', maker: c.person.name, makerId: c.person.id } : null;
    },
    open: () => {
      if (st.current.near >= 0) dockNow(st.current.near);
    },
    batiLift: 150,
  });

  // the frame loop
  useEffect(() => {
    if (!ready) return;
    const cv = canvas.current;
    const ctx = cv?.getContext('2d', { alpha: false });
    if (!cv || !ctx) return;
    // the darkness and the sonar: their own layers over the sea (the darkness small, scaled up soft by the compositor)
    const dark = darkRef.current;
    const fxc = fxRef.current;
    if (!dark || !fxc) return;
    const dx = dark.getContext('2d')!;
    const fx = fxc.getContext('2d')!;
    let fxDirty = true;
    let darkOn = false;
    let raysAt = -1;
    let raf = 0;
    let last = performance.now();
    const t0 = last;
    const A = art.current;
    const D = { whale: null as HTMLCanvasElement | null, fish: null as HTMLCanvasElement | null, jellies: [] as (HTMLCanvasElement | null)[], reef: null as HTMLCanvasElement | null, rockA: null as HTMLCanvasElement | null, rockB: null as HTMLCanvasElement | null, kelp: [] as (HTMLCanvasElement | null)[], seabed: null as HTMLCanvasElement | null, cabs: [] as (HTMLCanvasElement | null)[], sub: null as HTMLCanvasElement | null, angler: null as HTMLCanvasElement | null };
    const px = (v: number) => Math.round(v * st.current.dpr) / st.current.dpr;
    const motes = Array.from({ length: 44 }, (_, i) => ({ x: hash01(i * 3 + 100), y: hash01(i * 3 + 101), z: 0.3 + hash01(i * 3 + 102) * 0.7 }));
    const fit = () => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const dpr = budget.dpr(W, H);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      dark.width = Math.ceil(W / 4);
      dark.height = Math.ceil(H / 4);
      fxc.width = Math.round(W * dpr);
      fxc.height = Math.round(H * dpr);
      fxDirty = true;
      Object.assign(st.current, { W, H, dpr });
      // every picture made once at the size it is drawn (never scaled down every frame on a slow phone)
      const ppm = Math.max(W, H) / DIVE.view;
      const m = Math.min(W, H);
      const at = (c: HTMLCanvasElement | null, w: number) => (c ? scaled(c, w, w * (c.height / c.width), dpr) : null);
      const atH = (c: HTMLCanvasElement | null, h: number) => (c ? scaled(c, h * (c.width / c.height), h, dpr) : null);
      D.whale = at(A.whale, Math.max(W, H) * 0.65);
      D.fish = at(A.fish, m * 0.55);
      D.jellies = Array.from({ length: 6 }, (_, i) => at(A.jellies[i % 2], (4 + hash01(i + 40) * 4) * ppm));
      D.reef = at(A.reef, SHELF.half * 2 * ppm);
      D.rockA = at(A.rocks[0], 22 * ppm);
      D.rockB = at(A.rocks[1], 26 * ppm);
      D.kelp = [atH(A.kelp, 16 * ppm), atH(A.kelp, 22 * ppm)];
      D.seabed = at(A.seabed, 60 * ppm);
      D.cabs = A.cabs.map((c) => atH(c, DIVE.cabH * ppm));
      D.sub = at(A.sub, DIVE.subL * ppm);
      D.angler = at(A.angler, 5 * ppm);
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
      last = nowMs;
      if (!document.hidden && budget.tick(nowMs)) fit();
      const t = (nowMs - t0) / 1000;
      const s = st.current;
      const { W, H, dpr } = s;
      const inp = input.current;
      const ppm = Math.max(W, H) / DIVE.view;

      // ── steering: the finger held (towards it), else the keys, else the tilt ──
      let ax = 0;
      let ay = 0;
      const subSX = W / 2 + (wrapDx(s.camX, s.sub.x, worldW) * ppm);
      const subSY = H / 2 + (s.sub.y - s.camY) * ppm;
      if (inp.hold) {
        const v = steerToward(inp.hold.x - subSX, inp.hold.y - subSY, Math.min(W, H) * 0.32);
        ax = v.ax;
        ay = v.ay;
      } else if (inp.keys.l || inp.keys.r || inp.keys.u || inp.keys.d) {
        ax = (inp.keys.r ? 1 : 0) - (inp.keys.l ? 1 : 0);
        ay = (inp.keys.d ? 1 : 0) - (inp.keys.u ? 1 : 0);
      } else {
        ax = inp.tx;
        ay = inp.ty;
      }
      if (s.docked >= 0) {
        ax = 0;
        ay = 0;
      }
      let sub = stepSub(s.sub, ax, ay, dt, t);
      // the reef shelf: the submarine stays above it while over it
      const overShelf = Math.abs(wrapDx(0, sub.x, worldW)) < SHELF.half;
      if (overShelf && sub.y > SHELF.top - 3) sub = { ...sub, y: SHELF.top - 3, vy: Math.min(0, sub.vy) };
      // a cabinet's body: not through it
      s.sub = sub;
      s.cool = Math.max(0, s.cool - dt);
      // propeller bubbles
      if (Math.hypot(ax, ay) > 0.1 && Math.random() < dt * 22) s.bubs.push({ x: sub.x - sub.face * 4.2, y: sub.y + 0.6 + (Math.random() - 0.5), vy: -2 - Math.random() * 2, life: 0, r: 0.25 + Math.random() * 0.35 });
      // the camera: follows, a little ahead of where it is heading; never far above the surface
      const lead = sub.vx * 0.5;
      // near a cabinet the camera frames both (the submarine and the cabinet's screen), not the submarine alone
      const ns = s.near >= 0 ? spots[s.near] : null;
      const focusX = ns ? sub.x + wrapDx(sub.x, ns.x, worldW) * 0.5 : sub.x + lead;
      const focusY = ns ? (sub.y + ns.y - SCREEN_UP) / 2 : sub.y + sub.vy * 0.35;
      s.camX += wrapDx(s.camX, focusX, worldW) * Math.min(1, dt * 2.4);
      s.camX = ((s.camX % worldW) + worldW) % worldW;
      const viewH = H / ppm;
      const camYTo = Math.max(-viewH * 0.06, Math.min(DIVE.floor + 6 - viewH / 2, focusY));
      s.camY += (camYTo - s.camY) * Math.min(1, dt * 2.4);

      // ── depth: the meter, the zone, the beat muffled deeper ──
      const m = depthMeters(sub.y);
      if (m !== s.meter) {
        s.meter = m;
        if (meterNum.current) meterNum.current.textContent = String(m);
        if (meterRef.current) meterRef.current.style.setProperty('--d', String(Math.min(1, sub.y / DIVE.floor)));
      }
      const z = zoneAt(sub.y);
      if (z !== s.zone) {
        s.zone = z;
        setZone(z);
        if (meterZone.current) meterZone.current.textContent = ZONE_LABEL[z];
        // audit 2026-12-07: the pilot can bob across a zone's edge as often as they like — the code-made chime there, not
        // a 効果音ラボ recording (docs/sfx/SOURCES.md: no ポン出し)
        playSfx('chime', true);
        if (z !== 'sunlit') setHint((h) => (h === 1 ? 0 : h));
      }
      if ((nowMs | 0) % 6 === 0) beat.depth(Math.min(1, sub.y / DIVE.floor));

      // ── the cabinets: the nearest wakes, docking fills while close and slow ──
      let nearI = -1;
      let nearD = 1e9;
      spots.forEach((sp, i) => {
        const d = Math.hypot(wrapDx(sub.x, sp.x, worldW), sp.y - 5 - sub.y);
        if (d < nearD) {
          nearD = d;
          nearI = i;
        }
      });
      const awake = nearD < DIVE.wakeR ? nearI : -1;
      if (awake !== s.near) {
        s.near = awake;
        setNear(awake);
        if (awake >= 0) {
          // audit 2026-12-07: steered near as often as you like — the code-made chime, not a 効果音ラボ recording
          playSfx('chime', true);
          buzz('tap');
          if (!s.met.has(awake)) {
            s.met.add(awake);
            s.saidAt = t + 0.25;
            setCut({ k: t, i: awake, out: false });
            s.cutAt = t;
            voice.say(cabinets[awake].work);
            storyPlay('pick'); // first visit (Neptune): the story counts the games met on the dive (nobody listens outside it)
          }
          setHint((h) => (h ? 2 : 0));
        } else setCut((c) => (c ? { ...c, out: true } : c));
      }
      if (s.cutAt > 0 && t - s.cutAt > 3.2) {
        s.cutAt = -1e9;
        setCut((c) => (c ? { ...c, out: true } : c));
      }
      if (awake >= 0 && s.cool <= 0 && s.docked < 0) {
        s.dock = dockStep(s.dock, dockPoint(sub, spots[awake], worldW).d, Math.hypot(sub.vx, sub.vy), dt);
        if (s.dock >= 1) dockNow(awake);
      } else if (s.docked < 0) s.dock = Math.max(0, s.dock - dt * 1.6);
      if (ringRef.current) ringRef.current.style.strokeDashoffset = String((1 - s.dock) * 100);
      saySaid(wordsRef.current, (t - s.saidAt) / 3.2);
      const duck = voice.sounding;
      if (duck !== s.ducked) {
        s.ducked = duck;
        beat.to(duck ? 0.3 : 1, duck ? 0.12 : 0.5);
      }

      // ── the sonar ──
      if (inp.sonar) {
        inp.sonar = false;
        if (t - s.lastPing > 0.8) {
          s.lastPing = t;
          s.rings.push({ x: sub.x, y: sub.y, t0: t });
          ping(1);
          for (const h of sonarHits(sub, spots, worldW)) s.blips.push({ i: h.i, t0: t + h.d / (DIVE.sonarR / DIVE.sonarS) });
          setHint((h) => (h === 1 ? 1 : h));
        }
      }

      // ── drawing ──
      const toX = (wx: number) => W / 2 + wrapDx(s.camX, wx, worldW) * ppm;
      const toY = (wy: number) => H / 2 + (wy - s.camY) * ppm;
      const topY = s.camY - viewH / 2;
      const botY = s.camY + viewH / 2;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      // the water: its colour at the top and the bottom of the view
      const wg = ctx.createLinearGradient(0, 0, 0, H);
      wg.addColorStop(0, waterAt(Math.max(0, topY)));
      wg.addColorStop(1, waterAt(Math.max(0, botY)));
      ctx.fillStyle = wg;
      ctx.fillRect(0, 0, W, H);
      // above the surface: a bright sky band and the wavy surface
      const sy = toY(0);
      if (sy > -20) {
        const sk = ctx.createLinearGradient(0, sy - H * 0.3, 0, sy);
        sk.addColorStop(0, '#bff4ff');
        sk.addColorStop(1, '#7fe0f4');
        ctx.fillStyle = sk;
        ctx.fillRect(0, 0, W, Math.max(0, sy));
        ctx.fillStyle = 'rgba(230,255,255,.55)';
        ctx.beginPath();
        ctx.moveTo(0, sy);
        for (let x = 0; x <= W; x += 16) ctx.lineTo(x, sy + Math.sin(x * 0.02 + t * 2) * 3 + Math.sin(x * 0.047 - t * 1.3) * 2);
        ctx.lineTo(W, sy + 8);
        ctx.lineTo(0, sy + 8);
        ctx.closePath();
        ctx.fill();
      }
      // light shafts in the upper water
      const sun = Math.max(0, 1 - Math.max(0, topY + viewH * 0.3) / (DIVE.floor * 0.5));
      // (they are a DOM layer swaying by CSS over the sea, as bright as the sun reaching this deep)
      const sunQ = Math.round(sun * 20) / 20;
      if (sunQ !== raysAt && raysRef.current) {
        raysAt = sunQ;
        raysRef.current.style.opacity = String(sunQ * 0.8);
      }
      // the far whale in the twilight (slow parallax)
      if (D.whale) {
        const wy = 95;
        const y = H / 2 + (wy - s.camY) * ppm * 0.6;
        const w = D.whale.width / dpr;
        const h = D.whale.height / dpr;
        if (y > -h && y < H + h) {
          const span = W + w * 2;
          const x = ((((t * 9 - s.camX * ppm * 0.25) % span) + span) % span) - w;
          ctx.globalAlpha = 0.22;
          ctx.drawImage(D.whale, px(x), px(y - h / 2), w, h);
        }
      }
      // a school of fish near the surface (parallax 0.7)
      if (D.fish) {
        const y = H / 2 + (22 - s.camY) * ppm * 0.8;
        const w = D.fish.width / dpr;
        const h = D.fish.height / dpr;
        if (y > -h && y < H + h) {
          const span = W + w * 2;
          const x = ((((t * 40 - s.camX * ppm * 0.7) % span) + span) % span) - w;
          ctx.globalAlpha = 0.8;
          if (x < W) ctx.drawImage(D.fish, px(x), px(y - h / 2), w, h);
        }
      }
      // jellies in the twilight (parallax 0.85)
      for (let i = 0; i < 6; i++) {
        const img = D.jellies[i];
        if (!img) continue;
        const jx = hash01(i * 17 + 3) * worldW;
        const jy = 70 + hash01(i * 17 + 4) * 90 + Math.sin(t * 0.4 + i) * 4;
        const x = W / 2 + wrapDx(s.camX * 0.85, jx, worldW) * ppm;
        const y = H / 2 + (jy - s.camY) * ppm;
        const w = img.width / dpr;
        const h = img.height / dpr;
        if (x < -w || x > W + w || y < -h * 2 || y > H + h) continue;
        const pulse = 1 + 0.06 * Math.sin(t * 2.4 + i);
        ctx.globalAlpha = 0.85;
        ctx.drawImage(img, px(x - w / 2), y - w / 2, w, h * (2 - pulse));
      }
      ctx.globalAlpha = 1;
      // the reef shelf you start over: its strip along its top, kelp swaying
      if (D.reef) {
        const ry = toY(SHELF.top);
        const stripW = D.reef.width / dpr;
        const h = D.reef.height / dpr;
        const x0 = toX(-SHELF.half);
        if (x0 < W && x0 + stripW > 0 && ry - h < H && ry + H > 0) {
          // the shelf's body under its strip
          ctx.fillStyle = '#123d63';
          ctx.fillRect(x0, ry - 2, stripW, Math.max(0, H - ry + 2));
          ctx.drawImage(D.reef, px(x0), px(ry - h * 0.72), stripW, h);
          if (D.rockB) {
            const rw = D.rockB.width / dpr;
            const rh = D.rockB.height / dpr;
            ctx.drawImage(D.rockB, px(x0 - rw * 0.6), px(ry - rh * 0.35), rw, rh);
            ctx.save();
            ctx.translate(px(x0 + stripW + rw * 0.6), px(ry - rh * 0.35));
            ctx.scale(-1, 1);
            ctx.drawImage(D.rockB, 0, 0, rw, rh);
            ctx.restore();
          }
          for (let k = 0; k < 4; k++) {
            const kelp = D.kelp[k % 2];
            if (!kelp) continue;
            const kx = toX(-SHELF.half * 0.8 + k * SHELF.half * 0.5);
            const kw = kelp.width / dpr;
            const kh = kelp.height / dpr;
            ctx.save();
            ctx.translate(kx, ry - h * 0.2);
            ctx.rotate(Math.sin(t * 0.8 + k) * 0.05);
            ctx.drawImage(kelp, -kw / 2, -kh, kw, kh);
            ctx.restore();
          }
        }
      }
      // the seabed: its strip tiled along the floor
      if (D.seabed) {
        const fy = toY(DIVE.floor);
        const tw = D.seabed.width / dpr;
        const th = D.seabed.height / dpr;
        if (fy - th < H) {
          ctx.fillStyle = '#070b22';
          ctx.fillRect(0, fy, W, Math.max(0, H - fy));
          const off = ((((s.camX * ppm) % tw) + tw) % tw);
          for (let x = -off - tw; x < W + tw; x += tw) if (x + tw > 0 && x < W) ctx.drawImage(D.seabed, px(x), px(fy - th * 0.66), tw, th);
        }
      }
      // the cabinets (and the rock ledges some stand on)
      const cabH = DIVE.cabH * ppm;
      spots.forEach((sp, i) => {
        const img = D.cabs[i];
        if (!img) return;
        const x = toX(sp.x);
        const y = toY(sp.y);
        const w = img.width / dpr;
        if (x < -w * 2 || x > W + w * 2 || y < -cabH * 2 || y > H + cabH * 3) return;
        if (sp.ledge && D.rockA) {
          const rw = D.rockA.width / dpr;
          const rh = D.rockA.height / dpr;
          ctx.drawImage(D.rockA, px(x - rw / 2), px(y - rh * 0.12), rw, rh);
        }
        const awakeHere = i === s.near;
        if (A.ink) {
          // its colour painted round it on the seabed's water (ink blots, not light)
          const col = colourOf(cabinets[i].work);
          const r = cabH * (awakeHere ? 1.15 : 0.85);
          for (let j = 0; j < 2; j++) {
            const b = A.ink.blot(j ? NEPTUNE_INK.teal : col, i + j);
            if (b) drawMark(ctx, b, x + (j ? r * 0.2 : -r * 0.1), y - cabH * 0.55, r * (j ? 1.6 : 1.9), i * 1.3 + j * 2.4, ((awakeHere ? 0.42 : 0.24) + 0.05 * Math.sin(t * 2 + i)) * (j ? 0.6 : 1));
          }
          ctx.globalAlpha = 1;
        }
        ctx.drawImage(img, px(x - w / 2), px(y - cabH + Math.sin(t * 1.1 + i) * (sp.ledge ? 0 : 1)), w, img.height / dpr);
        if (s.played.has(i)) {
          ctx.fillStyle = '#ffe58a';
          ctx.font = `900 ${Math.round(cabH * 0.16)}px ${MAGIC_ROUND}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText('★', x, y - cabH - 2);
        }
      });
      // an anglerfish wandering the abyss
      if (D.angler) {
        const ax0 = ((t * 2.2) % worldW) + worldW * 0.3;
        const ay0 = DIVE.floor - 30 + Math.sin(t * 0.5) * 8;
        const x = toX(ax0);
        const y = toY(ay0);
        const w = D.angler.width / dpr;
        if (x > -w && x < W + w && y > -w && y < H + w) ctx.drawImage(D.angler, px(x - w / 2), px(y - w / 2), w, D.angler.height / dpr);
      }
      // the current: long pale strokes of paint drifting through the sunlit water (fading as it gets dark)
      if (A.ink?.currents.length) {
        const lightK = 1 - darkAt(Math.max(0, s.camY));
        if (lightK > 0.05) {
          const cs = A.ink.currents;
          for (let k = 0; k < 4; k++) {
            const per = 22 + k * 7;
            const ph = (((t + k * 6.1) % per) + per) % per / per;
            const size = Math.max(W, H) * (0.5 + 0.25 * inkHash(k + 40));
            const par = 0.25 + 0.15 * k;
            const x = ((((ph * (W + size) - s.camX * ppm * par) % (W + size)) + (W + size)) % (W + size)) - size / 2;
            const y = H * (0.12 + 0.22 * k) + Math.sin(t * 0.35 + k * 1.7) * H * 0.02 - (s.camY * ppm * par * 0.15) % H;
            drawMark(ctx, cs[k % cs.length], x, y, size, -0.06 + 0.12 * inkHash(k + 9), 0.16 * lightK * Math.sin(ph * Math.PI));
          }
          ctx.globalAlpha = 1;
        }
      }
      // bubbles from the propeller
      if (A.ink?.bubbles.length) {
        const bs = A.ink.bubbles;
        for (let k = 0; k < s.bubs.length; k++) {
          const b = s.bubs[k];
          b.life += dt;
          b.y += b.vy * dt;
          b.x += Math.sin(b.life * 6 + b.r * 10) * dt * 0.6;
          const r = b.r * ppm * (1 + b.life * 0.3);
          drawMark(ctx, bs[Math.floor(b.r * 97) % bs.length], toX(b.x), toY(b.y), r * 2.4, b.r * 31, Math.max(0, 0.75 - b.life * 0.37));
        }
        s.bubs = s.bubs.filter((b) => b.life < 2 && b.y > 0);
        ctx.globalAlpha = 1;
      }
      // the submarine: tipping with its climb and dive, turning to face where it goes
      const sx = toX(sub.x);
      const syS = toY(sub.y);
      const subW = DIVE.subL * ppm;
      const lampA = Math.max(-0.5, Math.min(0.5, sub.vy * 0.05));
      if (D.sub) {
        const sw = D.sub.width / dpr;
        const subH = D.sub.height / dpr;
        ctx.save();
        ctx.translate(sx, syS);
        ctx.rotate(lampA * sub.face);
        ctx.scale(sub.face, 1);
        ctx.drawImage(D.sub, -sw / 2, -subH / 2, sw, subH);
        ctx.restore();
      }
      // the lamp's light in the water
      const darkness = darkAt(Math.max(0, s.camY));
      if (A.cone && darkness > 0.05) {
        // the lamp's beam: a pale wash over the water (source-over — light painted, not added)
        ctx.globalAlpha = Math.min(0.85, darkness);
        ctx.save();
        ctx.translate(sx + sub.face * subW * 0.46, syS + subW * 0.04);
        ctx.rotate(lampA * sub.face);
        ctx.scale(sub.face, 1);
        ctx.drawImage(A.cone, 0, -subW * 0.9, subW * 3.6, subW * 1.8);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
      // marine snow in the deep: paint flecks
      if (A.ink?.flecks.length && darkness > 0.1) {
        const fl = A.ink.flecks;
        for (let k = 0; k < motes.length; k++) {
          const mo = motes[k];
          const x = ((((mo.x - s.camX * 0.004 * mo.z) % 1) + 1) % 1) * W;
          const y = ((((mo.y - s.camY * 0.006 * mo.z + t * 0.01 * mo.z) % 1) + 1) % 1) * H;
          drawMark(ctx, fl[k % fl.length], x, y, 2.5 + mo.z * 5, k * 0.7, 0.55 * mo.z * darkness);
        }
        ctx.globalAlpha = 1;
      }
      // the darkness: a small layer with the lamp, the submarine's glow and the cabinets' light cut out, scaled up soft
      if ((darkness > 0.04) !== darkOn) {
        darkOn = darkness > 0.04;
        dark.style.opacity = darkOn ? '1' : '0';
      }
      if (darkOn) {
        const k = dark.width / W;
        dx.globalCompositeOperation = 'source-over';
        dx.clearRect(0, 0, dark.width, dark.height);
        // deeper at the bottom of the view than its top
        const dg = dx.createLinearGradient(0, 0, 0, dark.height);
        dg.addColorStop(0, `rgba(2,6,22,${darkAt(Math.max(0, topY))})`);
        dg.addColorStop(1, `rgba(2,6,22,${darkAt(Math.max(0, botY))})`);
        dx.fillStyle = dg;
        dx.fillRect(0, 0, dark.width, dark.height);
        dx.globalCompositeOperation = 'destination-out';
        if (A.warm) {
          const r = subW * 1.1 * k;
          dx.globalAlpha = 0.85;
          dx.drawImage(A.warm, sx * k - r, syS * k - r, r * 2, r * 2);
        }
        if (A.hole) {
          dx.globalAlpha = 0.9;
          dx.save();
          dx.translate((sx + sub.face * subW * 0.46) * k, (syS + subW * 0.04) * k);
          dx.rotate(lampA * sub.face);
          dx.scale(sub.face, 1);
          dx.drawImage(A.hole, 0, -subW * 0.9 * k, subW * 3.6 * k, subW * 1.8 * k);
          dx.restore();
        }
        if (A.warm) {
          spots.forEach((sp, i) => {
            const x = toX(sp.x) * k;
            const y = (toY(sp.y) - cabH * 0.55) * k;
            const r = cabH * (i === s.near ? 1.25 : 0.95) * k;
            if (x < -r || x > dark.width + r || y < -r || y > dark.height + r) return;
            dx.globalAlpha = 0.95;
            dx.drawImage(A.warm!, x - r, y - r, r * 2, r * 2);
          });
          // the jellies glow through the dark a little
          for (let i = 0; i < 6; i++) {
            const jx = hash01(i * 17 + 3) * worldW;
            const jy = 70 + hash01(i * 17 + 4) * 90;
            const x = (W / 2 + wrapDx(s.camX * 0.85, jx, worldW) * ppm) * k;
            const y = (H / 2 + (jy - s.camY) * ppm) * k;
            const r = 5 * ppm * k;
            dx.globalAlpha = 0.6;
            dx.drawImage(A.warm!, x - r, y - r, r * 2, r * 2);
          }
        }
        dx.globalAlpha = 1;
      }
      // the sonar's rings, the cabinets it found and the arrow to the next: on their own layer over the dark (sound sees
      // through it); cleared only when something was on it
      fx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (fxDirty) fx.clearRect(0, 0, W, H);
      fxDirty = false;
      // the sonar's rings and the cabinets it found (over the dark: sound sees through it)
      if (s.rings.length) {
        fxDirty = true;
        const rs = A.ink?.rings ?? [];
        for (let k = 0; k < s.rings.length; k++) {
          const r = s.rings[k];
          const age = t - r.t0;
          const rad = (age / DIVE.sonarS) * DIVE.sonarR * ppm;
          const a = Math.max(0, 0.8 * (1 - age / DIVE.sonarS));
          // the ping: a ring brushed round (and a fainter one inside), turning a little as it spreads
          if (rs.length) {
            drawMark(fx, rs[k % rs.length], toX(r.x), toY(r.y), rad * 2.25, r.t0 * 3 + age * 0.6, a);
            drawMark(fx, rs[(k + 1) % rs.length], toX(r.x), toY(r.y), rad * 1.85, r.t0 * 5 - age * 0.4, a * 0.45);
          }
        }
        s.rings = s.rings.filter((r) => t - r.t0 < DIVE.sonarS);
        fx.globalAlpha = 1;
      }
      if (s.blips.length && A.ink) {
        fxDirty = true;
        for (const b of s.blips) {
          const age = t - b.t0;
          if (age < 0) continue;
          const sp = spots[b.i];
          const x = toX(sp.x);
          const y = toY(sp.y) - cabH * 0.55;
          const a = Math.max(0, 1 - age / 2.6);
          const r = cabH * (0.5 + age * 0.5);
          // a found cabinet: a splash of its colour and a brushed ring round it
          const bl = A.ink.blot(colourOf(cabinets[b.i].work), b.i);
          if (bl) drawMark(fx, bl, x, y, r * 1.6, b.i * 1.9, a * 0.7);
          if (A.ink.rings.length) drawMark(fx, A.ink.rings[b.i % A.ink.rings.length], x, y, r * 2.1, b.t0 * 2 + age, a * 0.9);
          // off the screen: a marker at its edge, pointing to it
          if (x < 0 || x > W || y < 0 || y > H) edgeMark(fx, x, y, W, H, a, colourOf(cabinets[b.i].work));
        }
        s.blips = s.blips.filter((b) => t - b.t0 < 2.6);
        fx.globalAlpha = 1;
      }
      // the nearest cabinet not played yet, when it is off the screen: a soft arrow at the edge (where to go)
      {
        const nx = nearestSpot(sub, spots, worldW);
        const unplayed = spots.map((_, i) => i).filter((i) => !s.played.has(i));
        let target = nx;
        if (unplayed.length && nx && s.played.has(nx.i)) {
          let best: { i: number; dx: number; dy: number; d: number } | null = null;
          for (const i of unplayed) {
            const ddx = wrapDx(sub.x, spots[i].x, worldW);
            const ddy = spots[i].y - SCREEN_UP - sub.y;
            const d = Math.hypot(ddx, ddy);
            if (!best || d < best.d) best = { i, dx: ddx, dy: ddy, d };
          }
          target = best;
        }
        if (target) {
          const x = sx + target.dx * ppm;
          const y = syS + target.dy * ppm;
          if (x < 0 || x > W || y < 0 || y > H) {
            fxDirty = true;
            edgeMark(fx, x, y, W, H, 0.55 + 0.2 * Math.sin(t * 3), colourOf(cabinets[target.i].work));
            fx.globalAlpha = 1;
          }
        }
      }
      if ((frameCount++ & 7) === 0) {
        cv.dataset.sub = `${sub.x.toFixed(1)},${sub.y.toFixed(1)},${s.near},${s.dock.toFixed(2)}`;
        // where the nearest cabinet not played yet is (the local preview's play-throughs steer by it)
        const tg = nearestSpot(sub, spots, worldW, -1);
        const dp = tg ? dockPoint(sub, spots[tg.i], worldW) : null;
        cv.dataset.target = dp ? `${dp.dx.toFixed(1)},${dp.dy.toFixed(1)}` : '';
      }
    };
    let frameCount = 0;
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
    };
  }, [ready, spots, worldW, cabinets, voice, beat, dockNow]);

  const onDown = (e: RPointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    input.current.hold = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
    setHint((h) => (h === 1 ? 0 : h));
  };
  const onMove = (e: RPointerEvent) => {
    const d = input.current.hold;
    if (d) {
      if (Math.abs(e.clientX - d.x) > 14 || Math.abs(e.clientY - d.y) > 14) d.moved = true;
      d.x = e.clientX;
      d.y = e.clientY;
    }
  };
  const onUp = () => {
    const d = input.current.hold;
    // a quick tap (not a steer) is a sonar ping
    if (d && !d.moved && performance.now() - d.t < 220) input.current.sonar = true;
    input.current.hold = null;
  };

  const nc = near >= 0 ? cabinets[near] : null;
  const ng = useGame(nc?.work ?? null);
  const nCol = nc ? colourOf(nc.work) : colour;
  const cutC = cut ? cabinets[cut.i] : null;
  const wide = vp.w > vp.h * 1.1;
  const demoW = Math.round(Math.min(wide ? 170 : 128, vp.w * 0.32, vp.h * 0.26));
  const demoH = Math.round((demoW * 4) / 3);
  return (
    <div className="absolute inset-0" data-testid="show-dive" data-cabinets={n} data-near={near} data-zone={zone} data-played={played.length}>
      <style>{SHOW_CSS}</style>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => (input.current.hold = null)} data-testid="dive-canvas" />
      <div ref={raysRef} aria-hidden className="pointer-events-none absolute inset-0" style={{ opacity: 0.8 }}>
        <Rays />
      </div>
      <canvas ref={darkRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" style={{ opacity: 0 }} data-testid="dive-dark" />
      <canvas ref={fxRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" data-testid="dive-fx" />
      {!ready && (
        <ShowLoading text="潜水艦を出す準備中…" testId="show-load" z={9} />
      )}
      {/* the depth meter: a slim gauge on the right, the zone's name */}
      {ready && (
        <div ref={meterRef} className="pointer-events-none absolute flex flex-col items-center gap-1" style={{ right: 'max(10px, env(safe-area-inset-right))', top: 'calc(env(safe-area-inset-top) + 70px)', zIndex: 5, zoom: Math.min(1.3, ov), ['--d' as string]: 0 }} data-testid="dive-meter">
          <div className="rounded-full bg-black/45 px-2 py-0.5 text-center text-[11px] font-black leading-tight">
            <span ref={meterNum} data-testid="dive-depth">
              0
            </span>
            <span className="text-white/70"> m</span>
          </div>
          <div className="relative h-[clamp(90px,24vh,190px)] w-2.5 overflow-hidden rounded-full" style={{ background: 'linear-gradient(#7fe0f4, #1676aa 30%, #0a2e68 60%, #040818)', boxShadow: '0 0 0 1px rgba(255,255,255,.3)' }}>
            <i className="absolute left-1/2 block h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white" style={{ top: 'calc(var(--d) * 100%)', background: colour }} />
          </div>
          <span ref={meterZone} className="rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-black tracking-widest text-white/85" data-testid="dive-zone">
            {ZONE_LABEL[zone]}
          </span>
        </div>
      )}
      {ready && hint > 0 && !nc && (
        <div className="pointer-events-none absolute left-0 right-0 px-4 text-center" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 84px)', zIndex: 6 }} data-testid="dive-hint">
          <InkLine>{hint === 1 ? (hoverMouse() ? '矢印キーで潜る ・ スペースでソナー' : '押さえた方へ潜る ・ タップでソナー') : '筐体のそばで止まるとドッキング'}</InkLine>
        </div>
      )}
      {/* the sonar button (a tap on the sea pings too) */}
      {ready && (
        <div className="absolute flex flex-col items-center" style={{ left: 'max(12px, env(safe-area-inset-left))', bottom: 'calc(env(safe-area-inset-bottom) + 12px)', zIndex: 6 }} onPointerDown={(e) => e.stopPropagation()}>
          {/* on the bright shallows the ink blot alone was faint: a soft pool of night under it so the button always reads */}
          <span aria-hidden className="pointer-events-none absolute left-1/2 top-[calc(30px*var(--bu,1))] h-[calc(76px*var(--bu,1))] w-[calc(76px*var(--bu,1))] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: 'radial-gradient(circle, rgba(3,20,46,.62) 0 46%, rgba(3,20,46,0) 70%)' }} />
          <InkIconButton
            label="ソナー"
            size={60}
            sound="appear"
            onClick={() => {
              input.current.sonar = true;
            }}
            data-testid="dive-sonar"
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <circle cx="12" cy="12" r="2.2" fill="currentColor" />
              <path d="M7.6 8.2a6 6 0 0 0 0 7.6M16.4 8.2a6 6 0 0 1 0 7.6" opacity=".8" />
              <path d="M4.6 5.4a10 10 0 0 0 0 13.2M19.4 5.4a10 10 0 0 1 0 13.2" opacity=".5" />
            </svg>
          </InkIconButton>
          <span className="pointer-events-none relative mt-0.5 text-[calc(12px*var(--bu,1))] font-black text-white" style={{ textShadow: '0 1px 3px rgba(3,14,36,.9)' }}>
            ソナー
          </span>
        </div>
      )}
      {cut && cutC && (
        <AnimeCutIn
          key={`cut${cut.k}`}
          out={cut.out}
          name={cutC.person.name}
          face={figureOf(cutC.person)}
          colour={colourOf(cutC.work)}
          words={titleOf(cutC)}
          wordsKey={String(cut.k)}
          wordsRef={wordsRef}
          zoom={ov}
          style={{ top: 'calc(env(safe-area-inset-top) + 64px)', left: 0, zIndex: 6 }}
          testId="dive-cut"
        />
      )}
      {/* a cabinet near: its demo awake, its title, the docking ring, 〔あそぶ〕 */}
      {nc && (
        <div
          key={nc.work.id}
          className="absolute inset-x-0 mx-auto flex items-end gap-3"
          style={{ bottom: 'calc(env(safe-area-inset-bottom) + 14px)', width: `min(${(94 / Math.min(1.25, ov)).toFixed(1)}vw, 480px)`, zIndex: 7, zoom: Math.min(1.25, ov), ['--bu' as string]: 1, animation: 'nsCard .35s ease-out both' }}
          data-testid="dive-near"
        >
          <div className="relative shrink-0 overflow-hidden rounded-xl" style={{ width: demoW, height: demoH, border: `2px solid ${tint(nCol, 0.8)}`, boxShadow: '0 6px 14px rgba(0,0,0,.45)', background: '#061232' }}>
            {(() => {
              const cv = coverOf(nc.work);
              return cv.kind === 'art' ? <img src={cv.src} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" /> : <CoverCard id={nc.work.id} title={nc.work.title ?? ''} figure={cv.figure} size={demoW} glow={nCol} />;
            })()}
            {ng && <DemoScreen game={ng} w={demoW} h={demoH} testId="dive-demo" />}
          </div>
          <div className="min-w-0 flex-1 rounded-2xl px-3 py-2" style={{ background: 'rgba(3,18,44,.86)', borderLeft: `4px solid ${nCol}` }}>
            <div className="flex items-center gap-1.5 text-[11px] font-black tracking-widest text-white/80" data-testid="dive-state">
              <i className="block h-2 w-2 rounded-full bg-[#5ff0a0]" />
              {played.includes(near) ? 'もう一回あそべる' : 'デモ中'}
            </div>
            <div className="truncate text-[16px] font-black" style={{ fontFamily: MAGIC_SERIF }} data-testid="dive-title">
              {titleOf(nc)}
            </div>
            <div className="truncate text-[12px] font-bold" style={{ color: nCol }}>
              {nc.person.name}のゲーム
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="relative h-11 w-11 shrink-0">
                <svg viewBox="0 0 40 40" className="h-full w-full -rotate-90" aria-hidden>
                  <circle cx="20" cy="20" r="16" fill="none" stroke="rgba(255,255,255,.2)" strokeWidth="4" />
                  <circle ref={ringRef} cx="20" cy="20" r="16" fill="none" stroke={nCol} strokeWidth="4" strokeLinecap="round" pathLength={100} strokeDasharray="100" strokeDashoffset="100" />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center text-[10px] font-black">{docking ? 'よし' : 'とまる'}</span>
              </div>
              <InkButton variant="primary" size="sm" block onPointerDown={(e) => e.stopPropagation()} onClick={() => near >= 0 && dockNow(near)} className="flex-1" data-testid="dive-play">
                あそぶ
              </InkButton>
            </div>
          </div>
        </div>
      )}
      {docking && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 text-[clamp(28px,8vw,52px)] font-black" style={{ zIndex: 8, color: '#d8fbff', WebkitTextStroke: '0.08em rgba(3,20,46,.85)', paintOrder: 'stroke fill', textShadow: '0 3px 0 rgba(3,20,46,.6)', animation: 'nsDocked .6s ease-out both' }} data-testid="dive-docked">
          ドッキング！
        </div>
      )}
    </div>
  );
}

/** a marker at the screen's edge pointing to something off it */
function edgeMark(ctx: CanvasRenderingContext2D, x: number, y: number, W: number, H: number, a: number, colour: string) {
  const m = 28;
  const cx = W / 2;
  const cy = H / 2;
  const ang = Math.atan2(y - cy, x - cx);
  const ex = Math.max(m, Math.min(W - m, x));
  const ey = Math.max(m + 60, Math.min(H - m - 70, y));
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(ang);
  ctx.globalAlpha = a;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-8, -10);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-8, 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
