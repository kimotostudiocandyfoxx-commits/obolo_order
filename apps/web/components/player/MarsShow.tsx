'use client';

import type { HomeWork } from '@obolo/shared';
import { marsColourHex } from '@obolo/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import type { ProfilePerson } from '@/components/planetTemplate/Profile';
import { SfxVolumeButton } from '@/components/player/controls/SfxVolumeButton';
import { audioCtx, masterBus, unlockAudio } from '@/lib/onboarding/audio';
import { MARS_BEATS } from '@/lib/player/beatPool';
import type { CypherBeat } from '@/lib/player/cypher/modes';
import { buzz } from '@/lib/player/haptics';
import { DIGEST_S, digestOf, fallbackDigest, knownDigest } from '@/lib/player/marsDigest';
import { marsColourOfWork, marsRiderPicture } from '@/lib/player/marsRoom';
import {
  BOARD_W,
  CHASE,
  MARS_SHOW_MODES,
  MARS_SCREENS,
  MARS_SHOW_PIC,
  barsFor,
  boardAhead,
  boardsIn,
  dragAxes,
  parkLot,
  project,
  showFilms,
  spansIn,
  stepFlyer,
  stepOf,
  throughBoard,
  towersIn,
  trafficOf,
  trafficZ,
  xScale,
  type Flyer,
  type MarsShowMode,
  type ShowFilm,
} from '@/lib/player/marsShow';
import { borrow, primeMedia, release } from '@/lib/player/mediaPool';
import { lightPicture } from '@/lib/player/ship';
import { theaterOf, type TheaterSource } from '@/lib/player/theater';
import { TiltSteer, screenAngleNow } from '@/lib/player/tilt';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { holdMusic, playSample } from '@/lib/planetTemplate/sfx';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import { loadDecoded } from './RaceView';
import { AnimeCutIn, useStageScale } from './stage';
import { TheaterRoom } from './TheaterRoom';

/**
 * Mars's ショー (client 2026-12-07) — opened from 〔ショー〕 by マイシアター on the Mars home and inside your own theater:
 *
 *  - UFOチェイス (play): your own rider on their light disc flies down a neon megacity canyon — drag (the disc follows the
 *    finger), arrows, or tilt (the shared TiltSteer on both axes). Towers on both sides, sky bridges and holo arches
 *    overhead, disc traffic you overtake; giant billboards play everyone's digests (lib/player/marsDigest: the nearest one
 *    live, the rest their poster). Flying through a billboard brings the anime cut-in, its digest big with its sound and
 *    its title, and 〔シアターで観る〕 opens the whole film in the theater — back from it, the chase goes on.
 *  - 空のドライブインシアター (watch): a giant screen floating in the night sky over a deck of parked discs (everyone's
 *    riders, yours front and centre). The digests one after another on the bars of the beat, a neon marquee, the maker's
 *    cut-in. ←/→ (or swipe) skips; a tap on the screen opens the film in the theater; a tap on a disc plays theirs.
 *
 * Drawing: the chase is one 2D canvas — every picture decoded before the first frame, the towers shrunk once, the posters
 * and glows pre-rendered, a pixel budget that drops when frames run slow, no ctx.filter and no per-frame React; the
 * drive-in is DOM moved by CSS. The films are heavy, so only their digests ever play here (one video element, borrowed
 * from the shared media pool so its sound may start after the tap on iPhone).
 */

type Phase = 'pick' | MarsShowMode;

const MARS = '#d98bff';
const isDeviceOrientation = () => typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
const hoverMouse = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

const FRAME_KEYS = ['board-a', 'board-b', 'board-c'] as const;

// ═══ the digest on a screen ════════════════════════════════════════════════════════════════════════════════════════

/** one digest at a time: the film from its digest's start, going round DIGEST_S (or its song over its loop picture) */
class DigestScreen {
  private v: HTMLVideoElement;
  private audio: HTMLAudioElement | null = null;
  film: ShowFilm | null = null;
  src: TheaterSource | null = null;
  at = 0;
  private token = 0;
  private wantSound = false;
  constructor() {
    this.v = DigestScreen.take();
  }
  private static take(): HTMLVideoElement {
    const v = borrow('video') as HTMLVideoElement;
    v.muted = true;
    v.loop = false;
    v.className = 'absolute inset-0 h-full w-full object-cover';
    v.setAttribute('data-testid', 'mars-digest-video');
    return v;
  }
  get video(): HTMLVideoElement {
    return this.v;
  }
  /** the media that carries the sound (the song when the picture is a silent loop) */
  private get voice(): HTMLMediaElement {
    return this.audio && this.src?.loopVideo ? this.audio : this.video;
  }
  show(f: ShowFilm, sound: boolean) {
    const my = ++this.token;
    const src = theaterOf(f.work, f.person.name);
    this.film = f;
    this.src = src;
    this.wantSound = sound;
    const seconds = src.seconds ?? f.work.seconds ?? null;
    this.at = knownDigest(f.work.id) ?? fallbackDigest(seconds);
    const v = this.video;
    try {
      v.pause();
      if (src.video) {
        v.loop = src.loopVideo;
        v.src = src.loopVideo ? src.video : `${src.video}#t=${this.at.toFixed(2)}`;
        v.addEventListener(
          'loadedmetadata',
          () => {
            if (my !== this.token) return;
            // the length known only now: the ~30 % start for it
            if (knownDigest(f.work.id) == null && !seconds && Number.isFinite(v.duration)) this.at = fallbackDigest(v.duration);
            if (!src.loopVideo) v.currentTime = this.at;
          },
          { once: true },
        );
        void v.play().catch(() => undefined);
      } else v.removeAttribute('src');
      if (src.loopVideo || !src.video) {
        if (src.audio) {
          this.audio ??= borrow('audio') as HTMLAudioElement;
          const a = this.audio;
          a.src = `${src.audio}#t=${this.at.toFixed(2)}`;
          a.addEventListener('loadedmetadata', () => my === this.token && (a.currentTime = this.at), { once: true });
          void a.play().catch(() => undefined);
        }
      } else this.audio?.pause();
    } catch {
      /* a film that will not load: its poster stays */
    }
    this.sound(sound);
    if (knownDigest(f.work.id) == null) {
      void digestOf({ id: f.work.id, url: src.audio ?? src.video, seconds }, audioCtx()).then((at) => {
        if (my !== this.token || Math.abs(at - this.at) < 0.5) return;
        this.at = at;
        try {
          this.voice.currentTime = at;
        } catch {
          /* not seekable yet: loadedmetadata does it */
        }
      });
    }
  }
  sound(on: boolean) {
    this.wantSound = on;
    this.video.muted = !on || !!(this.src?.loopVideo && this.audio);
    if (this.audio) this.audio.muted = !on;
    if (on) void this.voice.play().catch(() => undefined);
  }
  /** keep it inside its DIGEST_S */
  tick() {
    const m = this.voice;
    if (!this.film || m.readyState < 1) return;
    if (m.currentTime > this.at + DIGEST_S || m.currentTime < this.at - 1) {
      try {
        m.currentTime = this.at;
      } catch {
        /* not yet */
      }
    }
    if (m.paused && m.readyState >= 2) void m.play().catch(() => undefined);
  }
  /** a frame to draw (null while it has none) */
  get frame(): HTMLVideoElement | null {
    return this.src?.video && this.video.readyState >= 2 && this.video.videoWidth > 0 ? this.video : null;
  }
  pause() {
    this.video.pause();
    this.audio?.pause();
  }
  /** the theater is open: the kept media go back to the pool (the theater's film borrows them, sound unlocked) */
  suspend() {
    this.token++;
    release('video', this.v);
    if (this.audio) release('audio', this.audio);
    this.audio = null;
  }
  /** back from the theater: the media borrowed again (the caller puts the video back on its screen and shows a film) */
  revive() {
    this.v = DigestScreen.take();
    this.film = null;
  }
  stop() {
    this.token++;
    release('video', this.v);
    if (this.audio) release('audio', this.audio);
    this.audio = null;
  }
}

// ═══ the beat ══════════════════════════════════════════════════════════════════════════════════════════════════════

/** one of the Mars beats (borrowed ACE tracks until its own come), looping, dipping under a digest's sound */
class MarsBeat {
  private src: AudioBufferSourceNode | null = null;
  private out: GainNode | null = null;
  readonly beat: CypherBeat;
  t0 = 0;
  level = 0.8;
  constructor() {
    this.beat = MARS_BEATS[Math.floor(Math.random() * MARS_BEATS.length)];
  }
  async start(): Promise<boolean> {
    const c = unlockAudio();
    if (!c || !this.beat.src) return false;
    try {
      const r = await fetch(this.beat.src);
      if (!r.ok) return false;
      const buf = await c.decodeAudioData(await r.arrayBuffer());
      this.stop();
      const out = c.createGain();
      this.level = Math.pow(10, this.beat.gainDb / 20) * 0.75;
      out.gain.value = 0;
      out.gain.setTargetAtTime(this.level, c.currentTime, 0.2);
      out.connect(masterBus(c));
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
  /** its loudness: 1 full, a share under a digest */
  to(share: number, tau = 0.25) {
    const c = audioCtx();
    if (!c || !this.out) return;
    this.out.gain.cancelScheduledValues(c.currentTime);
    this.out.gain.setTargetAtTime(this.level * share, c.currentTime, tau);
  }
  get bar(): number {
    return (60 / this.beat.bpm) * 4;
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
  }
}

// ═══ the show ══════════════════════════════════════════════════════════════════════════════════════════════════════

const riderOf = (f: { person: { id: string }; work: HomeWork | null }) => marsRiderPicture(f.person.id, f.work);
const colourOf = (personId: string, w: HomeWork | null) => marsColourHex(marsColourOfWork(personId, w));

export function MarsShow({ people, own, onOpenPerson, onClose }: { people: HomePerson[]; own: ProfilePerson | null; onOpenPerson?: (id: string) => void; onClose: () => void }) {
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<Phase>('pick');
  const [mode, setMode] = useState<MarsShowMode>('chase');
  const [tilt, setTilt] = useState(false);
  const [theater, setTheater] = useState<ShowFilm | null>(null);
  /** a new number each time the digest screen comes back from the theater */
  const [gen, setGen] = useState(0);
  const screen = useRef<DigestScreen | null>(null);
  const beat = useRef<MarsBeat | null>(null);
  const films = useMemo(() => {
    const list = showFilms(people);
    // your own films too (the show opened inside your theater), after everyone else's
    if (own && !list.some((f) => f.person.id === own.id)) {
      const me: HomePerson = { id: own.id, name: own.name, rel: 'own', figure: own.figure, sprite: '', face: null, chibi: own.chibi ?? null, works: own.works };
      list.push(...showFilms([me], 2, 2));
    }
    return list;
  }, [people, own]);
  const ownColour = colourOf(own?.id ?? 'me', own?.works[0] ?? null);
  const ownRider = marsRiderPicture(own?.id ?? 'me', own?.works[0] ?? null);
  const stageK = useStageScale();
  const ov = Math.min(1.6, stageK);

  useEffect(() => {
    setMounted(true);
    document.body.dataset.raceCover = '1';
    const release = holdMusic(0);
    return () => {
      delete document.body.dataset.raceCover;
      release();
      screen.current?.stop();
      screen.current = null;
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
      /* refused: drag and keys still work */
    }
  };

  const start = () => {
    // inside the tap: the kept media elements and the audio clock are unlocked here, so the digests may sound later
    primeMedia();
    unlockAudio();
    screen.current ??= new DigestScreen();
    beat.current ??= new MarsBeat();
    playSample('confirm');
    setPhase(mode);
  };

  // the whole film in the theater; back from it, the show goes on where it was
  const openTheater = useCallback((f: ShowFilm) => {
    playSample('warp');
    buzz('land');
    screen.current?.suspend();
    beat.current?.to(0, 0.2);
    setTheater(f);
  }, []);
  const closeTheater = useCallback(() => {
    screen.current?.revive();
    beat.current?.to(1, 0.6);
    setGen((g) => g + 1);
    setTheater(null);
  }, []);

  useEffect(() => {
    if (phase !== 'pick') return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && leave();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [phase, leave]);

  if (!mounted) return null;
  const paused = !!theater;
  return (
    <>
      {createPortal(
        <div
          className="fixed inset-0 z-[1002] overflow-hidden bg-[#08030f] text-white select-none"
          style={{ fontFamily: MAGIC_ROUND, touchAction: 'none', visibility: paused ? 'hidden' : undefined }}
          data-testid="mars-show"
          data-phase={phase}
        >
          {phase === 'chase' && screen.current && beat.current && (
            <UfoChase films={films} screen={screen.current} gen={gen} paused={paused} beat={beat.current} rider={ownRider} colour={ownColour} ov={ov} tilt={tilt} onTheater={openTheater} />
          )}
          {phase === 'drive' && screen.current && beat.current && (
            <DriveIn films={films} people={people} ownId={own?.id ?? null} ownRider={ownRider} screen={screen.current} gen={gen} paused={paused} beat={beat.current} ov={ov} onTheater={openTheater} onLeave={leave} />
          )}

          {/* top bar */}
          <div className="absolute left-0 right-0 flex items-center justify-between gap-2 px-3" style={{ top: 'calc(env(safe-area-inset-top) + 10px)', zIndex: 8 }}>
            <button type="button" onClick={leave} aria-label="もどる" className="min-h-[44px] min-w-[44px] rounded-full border border-white/20 bg-black/45 px-4 text-sm font-bold" data-testid="show-back">
              ←
            </button>
            <div className="min-w-0 truncate whitespace-nowrap rounded-full border px-3 py-1 text-xs font-bold tracking-widest" style={{ borderColor: tint(MARS, 0.6), background: 'rgba(14,4,26,.55)', fontFamily: MAGIC_SERIF }}>
              <span className="hidden sm:inline">火星のショー ・ </span>
              {phase === 'pick' ? 'ショー' : MARS_SHOW_MODES.find((m) => m.id === phase)?.label}
            </div>
            <div className="flex items-center gap-2">
              {phase === 'chase' && isDeviceOrientation() && !hoverMouse() && (
                <button type="button" onClick={() => void askTilt()} className="min-h-[44px] rounded-full border border-white/20 bg-black/45 px-3 text-xs font-bold" aria-pressed={tilt} data-testid="show-tilt">
                  {tilt ? 'かたむけ：オン' : 'かたむけ'}
                </button>
              )}
              <SfxVolumeButton />
            </div>
          </div>

          {phase === 'pick' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center overflow-y-auto px-5 py-16 text-center" style={{ zIndex: 6 }} data-testid="show-pick">
              <img src={MARS_SHOW_PIC.skyWide} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-50" draggable={false} />
              <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 40%, rgba(8,3,15,.2) 0%, rgba(8,3,15,.9) 80%)' }} />
              <div style={{ zoom: ov }} className="relative flex w-full max-w-[560px] flex-col items-center gap-4">
                <div className="text-[clamp(24px,6.4vw,42px)] font-black tracking-[0.16em]" style={{ fontFamily: MAGIC_SERIF, color: MARS, textShadow: `0 0 18px ${tint(MARS, 0.6)}` }}>
                  火星のショー
                </div>
                <div className="text-sm text-white/80">未来都市の夜に、みんなの映像を楽しもう</div>
                <div className="grid w-full grid-cols-2 gap-2" role="radiogroup" aria-label="あそびかた">
                  {MARS_SHOW_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={mode === m.id}
                      onClick={() => (playSample('tap'), setMode(m.id))}
                      className="flex min-h-[176px] flex-col overflow-hidden rounded-2xl border text-left"
                      style={{ borderColor: mode === m.id ? ownColour : 'rgba(255,255,255,.18)', background: mode === m.id ? tint(ownColour, 0.16) : 'rgba(255,255,255,.05)', boxShadow: mode === m.id ? `0 0 18px ${tint(ownColour, 0.35)}` : undefined }}
                      data-testid={`show-mode-${m.id}`}
                    >
                      <div className="relative h-[78px] w-full overflow-hidden">
                        <img src={m.id === 'chase' ? MARS_SHOW_PIC.skyWide : MARS_SHOW_PIC.driveWide} alt="" aria-hidden className="h-full w-full object-cover" draggable={false} style={{ objectPosition: m.id === 'chase' ? '50% 50%' : '50% 75%' }} />
                        {m.id === 'chase' ? (
                          <img src={lightPicture(ownRider, true)} alt="" aria-hidden className="absolute bottom-[-8%] left-1/2 h-[96%] -translate-x-1/2" draggable={false} />
                        ) : (
                          <img src={MARS_SHOW_PIC.screen} alt="" aria-hidden className="absolute left-1/2 top-[6%] h-[64%] -translate-x-1/2" draggable={false} />
                        )}
                      </div>
                      <div className="p-3">
                        <div className="text-base font-black leading-tight" style={{ color: mode === m.id ? ownColour : '#fff' }}>
                          {m.label}
                        </div>
                        <div className="text-[11px] font-bold text-white/60">{m.sub}</div>
                        <div className="mt-1 text-[12px] leading-snug text-white/75">{m.blurb}</div>
                      </div>
                    </button>
                  ))}
                </div>
                <button type="button" onClick={start} disabled={!films.length} className="mt-2 min-h-[52px] w-full max-w-[320px] rounded-full text-lg font-black disabled:opacity-40" style={{ background: ownColour, color: '#12051f', boxShadow: `0 0 22px ${tint(ownColour, 0.5)}` }} data-testid="show-go">
                  スタート
                </button>
                {!films.length && <div className="text-xs text-white/60">まだ映像がないみたい</div>}
                {mode === 'chase' && isDeviceOrientation() && !hoverMouse() && (
                  <button type="button" onClick={() => void askTilt()} className="min-h-[44px] rounded-full border border-white/25 px-4 text-sm font-bold text-white/85" data-testid="show-tilt-pick">
                    {tilt ? 'かたむけ操作：オン' : 'スマホをかたむけて操作する'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>,
        document.body,
      )}
      {theater && (
        <TheaterRoom
          key={theater.work.id}
          personId={theater.person.id}
          name={theater.person.name}
          mine={theater.person.id === own?.id}
          works={theater.person.works}
          rider={riderOf(theater)}
          colour={marsColourOfWork(theater.person.id, theater.work)}
          start={theater.work}
          pool={people}
          onBack={closeTheater}
          onVisit={
            onOpenPerson
              ? (id) => {
                  onClose();
                  onOpenPerson(id);
                }
              : undefined
          }
        />
      )}
    </>
  );
}

// ═══ UFOチェイス ═══════════════════════════════════════════════════════════════════════════════════════════════════

interface ChaseArt {
  sky: HTMLImageElement | null;
  skyWide: HTMLImageElement | null;
  far: HTMLCanvasElement | null;
  mid: HTMLCanvasElement | null;
  haze: HTMLImageElement | null;
  towers: (HTMLCanvasElement | null)[];
  arch: HTMLCanvasElement | null;
  ring: HTMLCanvasElement | null;
  bridge: HTMLCanvasElement | null;
  frames: (HTMLCanvasElement | null)[];
  discs: (HTMLCanvasElement | null)[];
  rider: HTMLImageElement | null;
  glow: HTMLCanvasElement | null;
  posters: HTMLCanvasElement[];
}

/** a picture drawn once at most `max` px on its longer side (big sprites drawn small every frame cost the GPU) */
function shrink(img: HTMLImageElement | null, max: number): HTMLCanvasElement | null {
  if (!img) return null;
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

/** the lower `share` of a cut-out fading away (a tower's foot, a skyline's bottom: no hard edge on the city below) */
function fadeFoot(c: HTMLCanvasElement | null, share: number): HTMLCanvasElement | null {
  if (!c) return c;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, c.height * (1 - share), 0, c.height);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,1)');
  x.globalCompositeOperation = 'destination-out';
  x.fillStyle = g;
  x.fillRect(0, c.height * (1 - share), c.width, c.height * share);
  x.globalCompositeOperation = 'source-over';
  return c;
}

/** a strip mirrored side by side, so it repeats with no seam */
function mirrorStrip(img: HTMLImageElement | null, maxH: number): HTMLCanvasElement | null {
  if (!img) return null;
  const k = Math.min(1, maxH / img.naturalHeight);
  const w = Math.round(img.naturalWidth * k);
  const h = Math.round(img.naturalHeight * k);
  const c = document.createElement('canvas');
  c.width = w * 2;
  c.height = h;
  const x = c.getContext('2d')!;
  x.drawImage(img, 0, 0, w, h);
  x.setTransform(-1, 0, 0, 1, w * 2, 0);
  x.drawImage(img, 0, 0, w, h);
  return c;
}

/** a soft round light in a colour */
function glowSprite(colour: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, tint(colour, 0.7));
  g.addColorStop(0.45, tint(colour, 0.25));
  g.addColorStop(1, tint(colour, 0));
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return c;
}

/** a film's poster for a billboard: its picture (else its maker's colour), its title and maker, drawn once */
function posterOf(f: ShowFilm, pic: HTMLImageElement | null, colour: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 216;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 384, 216);
  g.addColorStop(0, tint(colour, 0.55));
  g.addColorStop(1, '#12051f');
  x.fillStyle = g;
  x.fillRect(0, 0, 384, 216);
  if (pic && pic.naturalWidth) {
    const k = Math.max(384 / pic.naturalWidth, 216 / pic.naturalHeight);
    x.drawImage(pic, (384 - pic.naturalWidth * k) / 2, (216 - pic.naturalHeight * k) / 2, pic.naturalWidth * k, pic.naturalHeight * k);
  }
  const s = x.createLinearGradient(0, 120, 0, 216);
  s.addColorStop(0, 'rgba(10,2,20,0)');
  s.addColorStop(1, 'rgba(10,2,20,.85)');
  x.fillStyle = s;
  x.fillRect(0, 120, 384, 96);
  x.font = `900 22px ${MAGIC_ROUND}`;
  x.fillStyle = '#fff';
  x.textBaseline = 'alphabetic';
  const title = (f.work.title || f.work.text || '').split('\n')[0];
  x.fillText(title.length > 16 ? title.slice(0, 15) + '…' : title, 14, 186);
  x.font = `800 15px ${MAGIC_ROUND}`;
  x.fillStyle = colour;
  x.fillText(f.person.name.length > 18 ? f.person.name.slice(0, 17) + '…' : f.person.name, 14, 206);
  return c;
}

interface Burst {
  k: number;
  film: number;
  out: boolean;
}

function UfoChase({
  films,
  screen,
  gen,
  paused,
  beat,
  rider,
  colour,
  ov,
  tilt,
  onTheater,
}: {
  films: ShowFilm[];
  screen: DigestScreen;
  gen: number;
  paused: boolean;
  beat: MarsBeat;
  rider: string;
  colour: string;
  ov: number;
  tilt: boolean;
  onTheater: (f: ShowFilm) => void;
}) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const vidBox = useRef<HTMLDivElement | null>(null);
  const wordsRef = useRef<HTMLDivElement | null>(null);
  const [ready, setReady] = useState(false);
  const [hint, setHint] = useState(true);
  const [burst, setBurst] = useState<Burst | null>(null);
  const [passed, setPassed] = useState(0);
  const art = useRef<ChaseArt>({ sky: null, skyWide: null, far: null, mid: null, haze: null, towers: [], arch: null, ring: null, bridge: null, frames: [], discs: [], rider: null, glow: null, posters: [] });
  const input = useRef({ drag: null as null | { x: number; y: number }, keys: { l: false, r: false, u: false, d: false }, tiltX: 0, tiltY: 0 });
  const st = useRef({ f: { x: 0, y: -0.1, vx: 0, vy: 0, z: 0 } as Flyer, live: -1, burstAt: -1e9, burstFilm: -1, saidAt: 0, W: 390, H: 844, dpr: 1, discX: 0, discY: 0 });
  const n = films.length;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  // the video lives in the page (Safari draws only a video that is in it): tiny and hidden, or the big digest; back
  // from the theater it is a new one, and the billboard ahead shows its digest again
  useEffect(() => {
    const box = vidBox.current;
    if (!box) return;
    const v = screen.video;
    box.appendChild(v);
    st.current.live = -1;
    st.current.burstAt = -1e9;
    setBurst(null);
    return () => {
      if (v.parentElement === box) box.removeChild(v);
    };
  }, [screen, gen]);

  useEffect(() => {
    void beat.start();
    const id = setTimeout(() => setHint(false), 5200);
    return () => {
      clearTimeout(id);
      beat.to(0, 0.3);
      setTimeout(() => beat.stop(), 700);
    };
  }, [beat]);

  // the pictures, decoded before the first frame; the towers shrunk, the posters and the glow drawn once
  useEffect(() => {
    let live = true;
    void (async () => {
      const P = MARS_SHOW_PIC;
      const [sky, skyWide, far, mid, haze, arch, ring, bridge, me, ...rest] = await Promise.all([
        loadDecoded(P.sky),
        loadDecoded(P.skyWide),
        loadDecoded(P.skylineFar),
        loadDecoded(P.skylineMid),
        loadDecoded(P.haze),
        loadDecoded(P.arch),
        loadDecoded(P.ring),
        loadDecoded(P.bridge),
        loadDecoded(rider),
        ...P.towers.map((t) => loadDecoded(t)),
        ...P.boards.map((t) => loadDecoded(t)),
        ...P.discs.map((t) => loadDecoded(t)),
        ...films.map((f) => {
          const pic = theaterOf(f.work, f.person.name).pic ?? f.work.thumbUrl;
          return pic ? loadDecoded(pic) : Promise.resolve(null);
        }),
      ]);
      if (!live) return;
      const A = art.current;
      const nt = P.towers.length;
      const nb = P.boards.length;
      const nd = P.discs.length;
      A.sky = sky;
      A.skyWide = skyWide;
      A.far = fadeFoot(mirrorStrip(far, 480), 0.35);
      A.mid = fadeFoot(mirrorStrip(mid, 560), 0.4);
      A.haze = haze;
      A.arch = shrink(arch, 1200);
      A.ring = shrink(ring, 1200);
      A.bridge = shrink(bridge, 1200);
      A.rider = me;
      A.towers = rest.slice(0, nt).map((t) => fadeFoot(shrink(t, 900), 0.22));
      A.frames = rest.slice(nt, nt + nb).map((t) => shrink(t, 900));
      A.discs = rest.slice(nt + nb, nt + nb + nd).map((t) => shrink(t, 360));
      A.posters = films.map((f, i) => posterOf(f, rest[nt + nb + nd + i] ?? null, colourOf(f.person.id, f.work)));
      A.glow = glowSprite(colour);
      setReady(true);
    })();
    return () => {
      live = false;
    };
  }, [films, rider, colour]);

  // tilt: the shared gravity steering, one per axis
  useEffect(() => {
    if (!tilt) return;
    const roll = new TiltSteer();
    const pitch = new TiltSteer('pitch');
    const on = (e: DeviceOrientationEvent) => {
      const t = performance.now() / 1000;
      const a = screenAngleNow();
      input.current.tiltX = roll.feed(t, e.beta, e.gamma, a);
      input.current.tiltY = pitch.feed(t, e.beta, e.gamma, a);
    };
    window.addEventListener('deviceorientation', on);
    return () => {
      window.removeEventListener('deviceorientation', on);
      input.current.tiltX = 0;
      input.current.tiltY = 0;
    };
  }, [tilt]);

  // keys
  useEffect(() => {
    const k = input.current.keys;
    const set = (e: KeyboardEvent, v: boolean) => {
      if (e.key === 'ArrowLeft') k.l = v;
      else if (e.key === 'ArrowRight') k.r = v;
      else if (e.key === 'ArrowUp') k.u = v;
      else if (e.key === 'ArrowDown') k.d = v;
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

  /** through a billboard: the cut-in, the digest big with its sound, the beat dipping under it */
  const fire = useCallback(
    (film: number) => {
      const s = st.current;
      s.burstAt = performance.now() / 1000;
      s.burstFilm = film;
      s.saidAt = s.burstAt + 0.35;
      playSample('power', 0.7);
      buzz('cheer');
      if (s.live !== film) {
        s.live = film;
        screen.show(films[film], true);
      } else screen.sound(true);
      beat.to(0.18, 0.15);
      setPassed((p) => p + 1);
      setBurst({ k: s.burstAt, film, out: false });
    },
    [beat, films, screen],
  );
  const endBurst = useCallback(() => {
    st.current.burstAt = -1e9;
    screen.sound(false);
    beat.to(1, 0.5);
    setBurst((b) => (b ? { ...b, out: true } : b));
    setTimeout(() => setBurst((b) => (b && b.out ? null : b)), 500);
  }, [beat, screen]);

  // the frame loop
  useEffect(() => {
    if (!ready) return;
    const cv = canvas.current;
    const ctx = cv?.getContext('2d', { alpha: false });
    if (!cv || !ctx) return;
    let raf = 0;
    let last = performance.now();
    const t0 = last;
    let budget = 2.4e6;
    let slow = 0;
    let checkAt = t0 + 1500;
    let frames = 0;
    const traffic = trafficOf(7);
    const fit = () => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(budget / (W * H)));
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      Object.assign(st.current, { W, H, dpr });
    };
    fit();
    window.addEventListener('resize', fit);
    const A = art.current;

    const frame = (nowMs: number) => {
      raf = requestAnimationFrame(frame);
      if (pausedRef.current) {
        last = nowMs;
        return;
      }
      const dt = Math.min(0.05, (nowMs - last) / 1000);
      // the pixel budget comes down when frames run slow (an older iPad), never below ~1 M pixels
      frames++;
      if (dt > 0.021) slow++;
      if (nowMs > checkAt) {
        if (slow > frames * 0.25 && budget > 1.1e6) {
          budget *= 0.75;
          fit();
        }
        slow = 0;
        frames = 0;
        checkAt = nowMs + 1500;
      }
      last = nowMs;
      const t = (nowMs - t0) / 1000;
      const s = st.current;
      const { W, H, dpr } = s;
      const inp = input.current;
      const now = nowMs / 1000;
      let bursting = now - s.burstAt < DIGEST_S;

      // steering: the finger pulls the disc, else keys, else tilt
      let ax = 0;
      let ay = 0;
      if (inp.drag) {
        const d = dragAxes(inp.drag.x - s.discX, inp.drag.y - s.discY, Math.min(W, H) * 0.22);
        ax = d.x;
        ay = d.y;
      } else if (inp.keys.l || inp.keys.r || inp.keys.u || inp.keys.d) {
        ax = (inp.keys.r ? 1 : 0) - (inp.keys.l ? 1 : 0);
        ay = (inp.keys.u ? 1 : 0) - (inp.keys.d ? 1 : 0);
      } else {
        ax = inp.tiltX;
        ay = inp.tiltY;
      }
      const prevZ = s.f.z;
      // a little slower while a digest plays big (the city still moving behind it)
      const f = stepFlyer(s.f, ax, ay, dt, bursting ? CHASE.speed * 0.45 : CHASE.speed);
      s.f = f;
      const cam = { x: f.x * 0.5, y: f.y * 0.5 + 0.3 };
      const xk = xScale(W, H);
      const camZ = f.z - CHASE.camBack;

      // the billboard ahead plays its digest live (muted until you fly through it)
      if (n) {
        const ahead = boardAhead(f.z, n, 46);
        if (ahead && ahead.film !== s.live && !bursting) {
          s.live = ahead.film;
          screen.show(films[ahead.film], false);
        }
        for (const b of boardsIn(prevZ - 0.01, f.z + 0.01, n))
          if (throughBoard(prevZ, f, b)) {
            fire(b.film);
            bursting = true;
          }
        // where you are and the billboard ahead, a few times a second (for the play-throughs and tests to aim by)
        if (frames % 8 === 0) {
          cv.dataset.me = `${f.x.toFixed(2)},${f.y.toFixed(2)},${f.z.toFixed(1)}`;
          cv.dataset.board = ahead ? `${ahead.x.toFixed(2)},${ahead.y.toFixed(2)},${ahead.z}` : '';
        }
      }
      if (!bursting && s.burstAt > 0) endBurst();
      screen.tick();
      if (wordsRef.current) wordsRef.current.style.setProperty('--said', String(Math.min(1, Math.max(0, (now - s.saidAt) / 1.8))));

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      // the sky down the canyon (a touch of parallax with the camera)
      const sky = W > H * 1.05 ? (A.skyWide ?? A.sky) : (A.sky ?? A.skyWide);
      if (sky) {
        const k = Math.max(W / sky.naturalWidth, H / sky.naturalHeight) * 1.1;
        const sw = sky.naturalWidth * k;
        const sh = sky.naturalHeight * k;
        ctx.drawImage(sky, (W - sw) / 2 - cam.x * W * 0.03, (H - sh) / 2 + cam.y * H * 0.025, sw, sh);
      } else {
        ctx.fillStyle = '#12051f';
        ctx.fillRect(0, 0, W, H);
      }
      const horizon = H * 0.46 + cam.y * H * 0.06;
      // the far skylines at the canyon's end, two layers moving at their own pace with the camera
      const strip = (c: HTMLCanvasElement | null, h: number, px: number, alpha: number) => {
        if (!c) return;
        const k = h / c.height;
        const w = c.width * k;
        let x0 = (-cam.x * px) % w;
        if (x0 > 0) x0 -= w;
        ctx.globalAlpha = alpha;
        for (let x = x0; x < W; x += w) ctx.drawImage(c, x, horizon - h * 0.82, w + 1, h);
        ctx.globalAlpha = 1;
      };
      strip(A.far, Math.min(W, H) * 0.42, W * 0.05, 0.75);
      strip(A.mid, Math.min(W, H) * 0.5, W * 0.1, 0.9);

      // the canyon floor: neon lanes far below rushing towards you
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (const lx of [-1.6, -0.55, 0.55, 1.6]) {
        for (let i = 0; i < 14; i++) {
          const z1 = Math.ceil(camZ / 3) * 3 + i * 3 - (camZ % 3);
          const za = Math.floor(camZ / 3) * 3 + i * 3 + 0.4;
          const a = project(lx, -2.4, za - camZ, cam, W, H);
          const b = project(lx, -2.4, za + 1.6 - camZ, cam, W, H);
          if (!a || !b || z1 < 0) continue;
          const fade = Math.max(0, 1 - (za - camZ) / 42);
          ctx.strokeStyle = `rgba(150,110,255,${(0.55 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(1, a.s * 0.02);
          ctx.beginPath();
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(b.sx, b.sy);
          ctx.stroke();
        }
      }
      ctx.globalCompositeOperation = 'source-over';

      // what is in the canyon, far to near
      type Item = { dz: number; draw: () => void };
      const items: Item[] = [];
      const z0 = camZ + 0.6;
      const z1 = camZ + CHASE.far;
      const fadeOf = (dz: number) => Math.min(1, Math.max(0, (CHASE.far - dz) / 14));
      for (const tw of towersIn(z0, z1)) {
        const img = A.towers[tw.pic];
        if (!img) continue;
        const dz = tw.z - camZ;
        items.push({
          dz,
          draw: () => {
            const p = project(tw.side * (1.15 + tw.out * 0.5), -2.6, dz, cam, W, H);
            if (!p) return;
            const h = tw.h * p.s * 0.75;
            const w = h * (img.width / img.height);
            if (w < 2) return;
            const x = tw.side < 0 ? p.sx - w : p.sx;
            ctx.globalAlpha = fadeOf(dz);
            if (tw.flip) {
              ctx.save();
              ctx.translate(x + w, p.sy - h);
              ctx.scale(-1, 1);
              ctx.drawImage(img, 0, 0, w, h);
              ctx.restore();
            } else ctx.drawImage(img, x, p.sy - h, w, h);
          },
        });
      }
      for (const sp of spansIn(z0, z1)) {
        const img = sp.kind === 'arch' ? A.arch : sp.kind === 'ring' ? A.ring : A.bridge;
        if (!img) continue;
        const dz = sp.z - camZ;
        items.push({
          dz,
          draw: () => {
            const span = sp.kind === 'arch' ? 5.4 : sp.kind === 'ring' ? 4.2 : 6;
            const p = project(0, sp.kind === 'arch' ? -2.2 : sp.kind === 'ring' ? 0 : sp.y, dz, cam, W, H);
            if (!p) return;
            const w = span * p.s * xk;
            const h = w * (img.height / img.width);
            ctx.globalAlpha = fadeOf(dz) * (dz < 2.2 ? Math.max(0, (dz - 0.6) / 1.6) : 1);
            if (sp.kind === 'arch') ctx.drawImage(img, p.sx - w / 2, p.sy - h, w, h);
            else if (sp.kind === 'ring') ctx.drawImage(img, p.sx - w / 2, p.sy - h / 2, w, h);
            else ctx.drawImage(img, p.sx - w / 2, p.sy - h * 0.3, w, h);
          },
        });
      }
      for (const b of n ? boardsIn(z0, z1, n) : []) {
        const fr = A.frames[b.frame];
        const dz = b.z - camZ;
        const box = MARS_SCREENS[FRAME_KEYS[b.frame]];
        items.push({
          dz,
          draw: () => {
            const p = project(b.x, b.y, dz, cam, W, H);
            if (!p) return;
            const sw = BOARD_W * p.s * xk;
            // the frame sized by its screen's width; the digest fills that screen (each frame's screen has its own shape)
            const fw = sw / box[2];
            const fh = fr ? fw * (fr.height / fr.width) : sw * (9 / 16);
            const sh = fr ? fh * box[3] : sw * (9 / 16);
            const fade = fadeOf(dz) * (dz < 2.4 ? Math.max(0, (dz - 0.7) / 1.7) : 1);
            ctx.globalAlpha = fade;
            // the light it throws (added light, pre-made)
            if (A.glow) {
              ctx.globalCompositeOperation = 'lighter';
              ctx.globalAlpha = fade * 0.35;
              ctx.drawImage(A.glow, p.sx - sw, p.sy - sh * 1.1, sw * 2, sh * 2.2);
              ctx.globalCompositeOperation = 'source-over';
              ctx.globalAlpha = fade;
            }
            const live = b.film === s.live ? screen.frame : null;
            if (live) {
              const k = Math.max(sw / live.videoWidth, sh / live.videoHeight);
              const vw = live.videoWidth * k;
              const vh = live.videoHeight * k;
              ctx.save();
              ctx.beginPath();
              ctx.rect(p.sx - sw / 2, p.sy - sh / 2, sw, sh);
              ctx.clip();
              ctx.drawImage(live, p.sx - vw / 2, p.sy - vh / 2, vw, vh);
              ctx.restore();
            } else {
              const po = A.posters[b.film];
              if (po) {
                // the poster cover-fitted into the screen
                const k = Math.max(sw / po.width, sh / po.height);
                const cw = Math.min(po.width, sw / k);
                const ch = Math.min(po.height, sh / k);
                ctx.drawImage(po, (po.width - cw) / 2, (po.height - ch) / 2, cw, ch, p.sx - sw / 2, p.sy - sh / 2, sw, sh);
              }
            }
            if (fr) {
              ctx.drawImage(fr, p.sx - sw / 2 - box[0] * fw, p.sy - sh / 2 - box[1] * fh, fw, fh);
            }
          },
        });
      }
      for (const c of traffic) {
        const img = A.discs[c.pic];
        if (!img) continue;
        const z = trafficZ(c, t, f.z);
        const dz = z - camZ;
        if (dz < 0.8 || dz > CHASE.far) continue;
        items.push({
          dz,
          draw: () => {
            const p = project(c.x + Math.sin(t * 0.6 + c.z0) * 0.25, c.y + Math.sin(t * 1.3 + c.z0) * 0.08, dz, cam, W, H);
            if (!p) return;
            const w = (c.pic === 2 ? 1.1 : 0.75) * p.s * xk;
            const h = w * (img.height / img.width);
            ctx.globalAlpha = fadeOf(dz) * Math.min(1, (dz - 0.8) / 1.2);
            ctx.drawImage(img, p.sx - w / 2, p.sy - h / 2, w, h);
          },
        });
      }
      items.sort((p, q) => q.dz - p.dz);
      for (const it of items) it.draw();
      ctx.globalAlpha = 1;

      // the neon haze drifting over the city (added light)
      if (A.haze) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.22;
        const k = Math.max(W / A.haze.naturalWidth, H / A.haze.naturalHeight) * 1.25;
        const hw = A.haze.naturalWidth * k;
        const hh = A.haze.naturalHeight * k;
        ctx.drawImage(A.haze, (W - hw) / 2 + Math.sin(t * 0.13) * W * 0.06 - cam.x * 30, (H - hh) / 2 + Math.cos(t * 0.11) * H * 0.04, hw, hh);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }

      // speed lines out of the vanishing point
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 14; i++) {
        const ang = i * 2.399 + 0.3;
        const ph = (t * (bursting ? 0.5 : 1.4) + i * 0.37) % 1;
        const r0 = Math.min(W, H) * (0.18 + ph * 0.9);
        const r1 = r0 + Math.min(W, H) * (0.05 + ph * 0.18);
        const vx = W / 2 - cam.x * W * 0.1;
        ctx.strokeStyle = `rgba(${i % 2 ? '255,150,230' : '150,220,255'},${(0.28 * ph).toFixed(3)})`;
        ctx.lineWidth = 1 + ph * 2;
        ctx.beginPath();
        ctx.moveTo(vx + Math.cos(ang) * r0, horizon + Math.sin(ang) * r0 * 0.7);
        ctx.lineTo(vx + Math.cos(ang) * r1, horizon + Math.sin(ang) * r1 * 0.7);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';

      // your disc: your rider, a little behind the camera's aim, leaning into the turn
      {
        const p = project(f.x, f.y, CHASE.camBack, cam, W, H)!;
        const h = Math.min(H * 0.34, W * 0.56);
        const w = h * (2 / 3);
        // low on the screen (the billboards ahead stay clear), following your height a little
        const y = Math.min(H - h * 0.04, H * 0.84 + (p.sy - H * 0.5) * 0.45);
        s.discX = p.sx;
        s.discY = y - h * 0.5;
        if (A.glow) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.6 + Math.sin(t * 6) * 0.08;
          ctx.drawImage(A.glow, p.sx - w * 0.85, y - h * 0.2, w * 1.7, h * 0.36);
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
        }
        if (A.rider) {
          ctx.save();
          ctx.translate(p.sx, y + Math.sin(t * 2.2) * h * 0.012);
          ctx.rotate(Math.max(-0.22, Math.min(0.22, f.vx * 0.09)));
          ctx.drawImage(A.rider, -w / 2, -h, w, h);
          ctx.restore();
        }
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
    };
  }, [ready, n, films, screen, fire, endBurst]);

  const onDown = (e: RPointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    input.current.drag = { x: e.clientX, y: e.clientY };
    setHint(false);
  };
  const onMove = (e: RPointerEvent) => {
    const d = input.current.drag;
    if (d) {
      d.x = e.clientX;
      d.y = e.clientY;
    }
  };

  const bf = burst ? films[burst.film] : null;
  const bColour = bf ? colourOf(bf.person.id, bf.work) : colour;
  return (
    <div className="absolute inset-0" data-testid="show-chase" data-films={n} data-passed={passed}>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => (input.current.drag = null)} onPointerCancel={() => (input.current.drag = null)} data-testid="chase-canvas" />
      {/* the digest's video: tiny and hidden while it plays on a billboard, big when you flew through it */}
      <div
        className="pointer-events-none absolute overflow-hidden rounded-2xl transition-all duration-500"
        style={
          burst && !burst.out
            ? { left: '50%', top: '50%', width: 'min(92vw, 128vh)', aspectRatio: '16 / 9', maxHeight: '58vh', transform: 'translate(-50%,-56%)', opacity: 1, zIndex: 5, border: `2px solid ${tint(bColour, 0.9)}`, boxShadow: `0 0 34px ${tint(bColour, 0.55)}`, background: '#000' }
            : { left: 0, bottom: 0, width: 4, height: 4, opacity: 0.01, zIndex: 0 }
        }
        data-testid="chase-digest"
        data-on={burst && !burst.out ? '1' : '0'}
      >
        {/* its poster under the video, until the film's first frame is there */}
        {bf && burst && !burst.out && <img src={theaterOf(bf.work, bf.person.name).pic ?? bf.work.thumbUrl ?? ''} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />}
        <div ref={vidBox} className="absolute inset-0" />
      </div>
      {!ready && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3" style={{ zIndex: 3 }} data-testid="show-load">
          <div className="h-14 w-14 animate-spin rounded-full border-4" style={{ borderColor: tint(colour, 0.25), borderTopColor: colour }} />
          <div className="text-sm text-white/80">円盤を出す準備中…</div>
        </div>
      )}
      {ready && hint && (
        <div className="pointer-events-none absolute left-0 right-0 text-center" style={{ top: 'calc(env(safe-area-inset-top) + 66px)', zIndex: 4, zoom: ov }}>
          <span className="inline-block rounded-full bg-black/55 px-4 py-1.5 text-[clamp(12px,3.4vw,16px)]">
            {hoverMouse() ? '← ↑ → ↓ で円盤を動かして、看板をくぐろう' : '指の方へ円盤が飛ぶよ。看板をくぐると映像が大きく流れる'}
          </span>
        </div>
      )}
      {burst && bf && (
        <AnimeCutIn
          key={burst.k}
          out={burst.out}
          name={bf.person.name}
          face={bf.person.chibi ?? riderOf(bf)}
          colour={bColour}
          words={(bf.work.title || bf.work.text || '').split('\n')[0]}
          wordsKey={String(burst.k)}
          wordsRef={wordsRef}
          zoom={ov}
          style={{ top: 'calc(env(safe-area-inset-top) + 64px)', left: 0, zIndex: 6 }}
          testId="chase-card"
        />
      )}
      {burst && bf && !burst.out && (
        <div className="absolute inset-x-0 flex justify-center gap-2 px-3" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 16px)', zIndex: 7, zoom: Math.min(1.3, ov) }}>
          <button type="button" onClick={() => onTheater(bf)} className="min-h-[48px] rounded-full px-5 text-sm font-black" style={{ background: bColour, color: '#12051f', boxShadow: `0 0 18px ${tint(bColour, 0.5)}` }} data-testid="chase-theater">
            シアターで観る
          </button>
          <button type="button" onClick={endBurst} className="min-h-[48px] rounded-full border border-white/25 bg-black/50 px-4 text-sm font-bold" data-testid="chase-resume">
            飛びつづける
          </button>
        </div>
      )}
    </div>
  );
}

// ═══ 空のドライブインシアター ══════════════════════════════════════════════════════════════════════════════════════

function DriveIn({
  films,
  people,
  ownId,
  ownRider,
  screen,
  gen,
  paused,
  beat,
  ov,
  onTheater,
  onLeave,
}: {
  films: ShowFilm[];
  people: HomePerson[];
  ownId: string | null;
  ownRider: string;
  screen: DigestScreen;
  gen: number;
  paused: boolean;
  beat: MarsBeat;
  ov: number;
  onTheater: (f: ShowFilm) => void;
  onLeave: () => void;
}) {
  const n = films.length;
  const [cur, setCur] = useState(0);
  const [card, setCard] = useState<{ k: number; idx: number; out: boolean } | null>(null);
  const [wide, setWide] = useState(false);
  const vidBox = useRef<HTMLDivElement | null>(null);
  const wordsRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const st = useRef({ cur: 0, next: 0, turn: DIGEST_S, start: 0, saidAt: 0, beatOn: false });
  const lot = useMemo(() => parkLot([...new Set(people.map((p) => p.id))], ownId), [people, ownId]);
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);

  useEffect(() => {
    const on = () => setWide(window.innerWidth > window.innerHeight * 1.05);
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  useEffect(() => {
    const box = vidBox.current;
    if (!box) return;
    const v = screen.video;
    box.appendChild(v);
    return () => {
      if (v.parentElement === box) box.removeChild(v);
    };
  }, [screen, gen]);

  const clock = () => (st.current.beatOn ? (audioCtx()?.currentTime ?? performance.now() / 1000) : performance.now() / 1000);

  /** film `idx` on the screen, on the next bar line of the beat (a skip: at once) */
  const show = useCallback(
    (idx: number) => {
      const s = st.current;
      s.cur = idx;
      setCur(idx);
      const now = clock();
      s.start = now;
      s.next = now + s.turn;
      s.saidAt = performance.now() / 1000 + 0.4;
      screen.show(films[idx], true);
      beat.to(0.14, 0.2);
      playSample('riser', 0.35);
      setCard({ k: performance.now(), idx, out: false });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [beat, films, screen],
  );
  const skip = useCallback(
    (d: number) => {
      if (n < 2) return;
      playSample('tap');
      show(stepOf(st.current.cur, d, n));
    },
    [n, show],
  );
  // back from the theater: the same film's digest again, its turn from the start
  useEffect(() => {
    if (gen > 0 && n) show(st.current.cur);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gen]);

  useEffect(() => {
    if (!n) return;
    let live = true;
    void beat.start().then((ok) => {
      if (!live) return;
      const s = st.current;
      s.beatOn = ok;
      // each digest's turn: whole bars of the beat, near DIGEST_S; the first one on the first bar line
      s.turn = ok ? barsFor(beat.beat.bpm, DIGEST_S) * beat.bar : DIGEST_S;
      show(0);
      if (ok) {
        const c = audioCtx()!;
        const bar = beat.bar;
        const k = Math.max(0, Math.ceil((c.currentTime - beat.t0) / bar));
        s.next = beat.t0 + k * bar + s.turn;
      }
    });
    return () => {
      live = false;
      beat.to(0, 0.3);
      setTimeout(() => beat.stop(), 700);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the loop: the turn changes on its bar line, the marquee's words pop in, the progress bar
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (pausedRef.current) return;
      const s = st.current;
      screen.tick();
      const now = clock();
      if (barRef.current) barRef.current.style.transform = `scaleX(${Math.min(1, Math.max(0, (now - s.start) / (s.next - s.start || 1)))})`;
      if (wordsRef.current) wordsRef.current.style.setProperty('--said', String(Math.min(1, Math.max(0, (performance.now() / 1000 - s.saidAt) / 1.8))));
      if (n > 0 && s.next > 0 && now >= s.next) {
        if (n > 1) show(stepOf(s.cur, 1, n));
        else s.next = now + s.turn;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, show, screen]);

  useEffect(() => {
    if (!card || card.out) return;
    const id = setTimeout(() => setCard((c) => (c && c.k === card.k ? { ...c, out: true } : c)), 4200);
    return () => clearTimeout(id);
  }, [card]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') skip(1);
      else if (e.key === 'ArrowLeft') skip(-1);
      else if (e.key === 'Escape') onLeave();
      else if (e.key === 'Enter' && films[st.current.cur]) onTheater(films[st.current.cur]);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [skip, onLeave, onTheater, films]);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onDown = (e: RPointerEvent) => (swipe.current = { x: e.clientX, y: e.clientY });
  const onUp = (e: RPointerEvent) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(e.clientY - s.y) * 1.4) skip(dx < 0 ? 1 : -1);
  };

  if (!n) return null;
  const f = films[cur];
  const fc = colourOf(f.person.id, f.work);
  const title = (f.work.title || f.work.text || '').split('\n')[0];
  const box = MARS_SCREENS['screen-frame'];
  // the floating screen: as big as the sky above the deck allows
  const frameW = wide ? 'min(66vw, 96vh)' : 'min(96vw, 64vh)';
  const pic = theaterOf(f.work, f.person.name).pic ?? f.work.thumbUrl ?? null;
  return (
    <div className="absolute inset-0" onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => (swipe.current = null)} data-testid="show-drive" data-now={f.work.id}>
      <img src={wide ? MARS_SHOW_PIC.driveWide : MARS_SHOW_PIC.drive} alt="" aria-hidden draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-cover" style={{ objectPosition: '50% 70%' }} />
      <img src={MARS_SHOW_PIC.beams} alt="" aria-hidden draggable={false} className="mdBeams pointer-events-none absolute inset-x-0 bottom-0 h-[85%] w-full object-cover" style={{ mixBlendMode: 'screen' }} />
      {/* the screen's light on the deck, in the maker's colour */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 transition-[background] duration-1000" style={{ height: '55%', background: `radial-gradient(ellipse 60% 55% at 50% 15%, ${tint(fc, 0.3)} 0%, transparent 70%)` }} aria-hidden />

      {/* the floating screen */}
      <div className="mdFloat absolute left-1/2" style={{ top: wide ? '8%' : '13%', width: frameW, transform: 'translateX(-50%)', zIndex: 4 }}>
        <div className="relative w-full" style={{ aspectRatio: '1536 / 864' }}>
          <button
            type="button"
            className="absolute overflow-hidden bg-black"
            style={{ left: `${box[0] * 100}%`, top: `${box[1] * 100}%`, width: `${box[2] * 100}%`, height: `${box[3] * 100}%` }}
            onClick={() => onTheater(f)}
            aria-label={`${title || f.person.name}をシアターで観る`}
            data-testid="drive-screen"
          >
            {pic && <img src={pic} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />}
            <div ref={vidBox} className="absolute inset-0" />
            <div className="pointer-events-none absolute inset-0" style={{ boxShadow: `inset 0 0 40px ${tint(fc, 0.45)}` }} />
          </button>
          <img src={MARS_SHOW_PIC.screen} alt="" aria-hidden draggable={false} className="pointer-events-none absolute inset-0 h-full w-full" />
        </div>
        {/* the marquee */}
        <div className="mx-auto mt-1 flex w-[86%] items-center gap-2 overflow-hidden rounded-full border px-3 py-1" style={{ borderColor: tint(fc, 0.8), background: 'rgba(14,4,26,.72)', boxShadow: `0 0 16px ${tint(fc, 0.45)}`, zoom: Math.min(1.3, ov) }} data-testid="drive-marquee">
          <span className="shrink-0 text-[10px] font-black tracking-[0.2em]" style={{ color: fc }}>
            NOW
          </span>
          <div className="relative min-w-0 flex-1 overflow-hidden whitespace-nowrap">
            <span key={f.work.id} className="mdMarquee inline-block text-sm font-black" style={{ textShadow: `0 0 10px ${tint(fc, 0.9)}` }}>
              {title || '　'} ・ {f.person.name}
            </span>
          </div>
        </div>
      </div>

      {/* the parked discs: everyone's riders, yours front and centre */}
      <div className="pointer-events-none absolute inset-0">
        {[...lot].reverse().map((p) => {
          const person = byId.get(p.id);
          const src = p.mine ? ownRider : marsRiderPicture(p.id, person?.works[0] ?? null);
          const size = `calc(${p.size} * min(100vw, 75vh))`;
          const playing = f.person.id === p.id;
          const hex = colourOf(p.id, person?.works[0] ?? null);
          return (
            <button
              key={p.id}
              type="button"
              className="mdPark pointer-events-auto absolute"
              style={{ left: `calc(${p.x * 100}% - ${size} / 2)`, top: `calc(${(0.47 + 0.41 * p.y) * 100}% - ${size} * 1.5)`, width: size, aspectRatio: '2 / 3', animationDelay: `${-(p.x * 7 + p.y * 3) % 5}s`, zIndex: p.mine ? 6 : 3 }}
              onClick={() => {
                const i = films.findIndex((x) => x.person.id === p.id);
                if (i >= 0) show(i);
              }}
              aria-label={person?.name ?? 'あなた'}
              data-testid="drive-disc"
              data-mine={p.mine ? '1' : undefined}
            >
              <i className="absolute inset-x-[12%] bottom-[2%] block h-[10%] rounded-[50%]" style={{ background: `radial-gradient(closest-side, ${tint(hex, playing ? 0.95 : 0.5)}, transparent)` }} />
              <img src={lightPicture(src, !p.mine)} alt="" draggable={false} className="relative block h-full w-full object-contain" style={{ opacity: playing || p.mine ? 1 : 0.88 }} />
            </button>
          );
        })}
      </div>
      <img src={MARS_SHOW_PIC.deckFront} alt="" aria-hidden draggable={false} className="pointer-events-none absolute inset-x-0 bottom-0 w-full object-cover object-top" style={{ zIndex: 5, maxHeight: '17vh' }} />

      {card && (
        <AnimeCutIn
          key={card.k}
          out={card.out}
          name={films[card.idx].person.name}
          face={films[card.idx].person.chibi ?? riderOf(films[card.idx])}
          colour={colourOf(films[card.idx].person.id, films[card.idx].work)}
          words={(films[card.idx].work.title || films[card.idx].work.text || '').split('\n')[0]}
          wordsKey={String(card.k)}
          wordsRef={wordsRef}
          zoom={ov}
          style={{ bottom: 'calc(env(safe-area-inset-bottom) + 86px)', left: 0, zIndex: 7 }}
          testId="drive-card"
        />
      )}

      {/* the controls */}
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 px-3" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)', zIndex: 8 }}>
        <div className="h-[3px] w-full max-w-[520px] overflow-hidden rounded-full bg-white/15">
          <div ref={barRef} className="h-full w-full origin-left" style={{ background: fc, transform: 'scaleX(0)' }} />
        </div>
        <div className="flex w-full max-w-[520px] items-center justify-between gap-2" style={{ zoom: Math.min(1.3, ov) }}>
          <button type="button" onClick={() => skip(-1)} disabled={n < 2} aria-label="まえの映像" className="min-h-[48px] min-w-[48px] rounded-full border border-white/20 bg-black/45 text-lg disabled:opacity-30" data-testid="drive-prev">
            ⏮
          </button>
          <button type="button" onClick={() => onTheater(f)} className="min-h-[48px] min-w-0 flex-1 truncate rounded-full px-4 text-sm font-black" style={{ background: tint(fc, 0.9), color: '#12051f' }} data-testid="drive-theater">
            シアターで観る
          </button>
          <button type="button" onClick={() => skip(1)} disabled={n < 2} aria-label="つぎの映像" className="min-h-[48px] min-w-[48px] rounded-full border border-white/20 bg-black/45 text-lg disabled:opacity-30" data-testid="drive-next">
            ⏭
          </button>
        </div>
      </div>
      <style>{DRIVE_CSS}</style>
    </div>
  );
}

const DRIVE_CSS = `
.mdFloat{animation:mdFloat 7s ease-in-out infinite}
@keyframes mdFloat{0%,100%{margin-top:0}50%{margin-top:-10px}}
.mdBeams{animation:mdBeams 6s ease-in-out infinite alternate;opacity:.55}
@keyframes mdBeams{from{opacity:.35}to{opacity:.7}}
.mdPark{animation:mdPark 5s ease-in-out infinite}
@keyframes mdPark{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
.mdMarquee{animation:mdMarquee 9s linear infinite;padding-left:100%}
@keyframes mdMarquee{from{transform:translateX(0)}to{transform:translateX(-100%)}}
@media (prefers-reduced-motion: reduce){.mdFloat,.mdBeams,.mdPark,.mdMarquee{animation:none}.mdMarquee{padding-left:0}}
`;
