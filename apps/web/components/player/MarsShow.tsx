'use client';

import { storyPlay } from '@/lib/onboarding/storyPlay';
import { scaled as sized } from '@/lib/player/spriteCache';
import { adaptiveQuality } from '@/lib/player/adaptiveQuality';
import type { ShowAuto } from '@/lib/player/showStart';
import type { HomeWork } from '@obolo/shared';
import { marsColourHex } from '@obolo/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import type { ProfilePerson } from '@/components/planetTemplate/Profile';
import { SfxVolumeButton } from '@/components/player/controls/SfxVolumeButton';
import { getApi } from '@/lib/api';
import { audioCtx, masterBus, unlockAudio } from '@/lib/onboarding/audio';
import { MARS_BEATS, RIDE_MARS_BEATS } from '@/lib/player/beatPool';
import { pickBeat, type BeatMood } from '@/lib/player/beatMood';
import { showBus } from '@/lib/player/showBus';
import { showLook, useShowBati, useShowHeld } from '@/lib/bati/showBati';
import type { CypherBeat } from '@/lib/player/cypher/modes';
import { buzz } from '@/lib/player/haptics';
import { DIGEST_S, digestOf, fallbackDigest, knownDigest } from '@/lib/player/marsDigest';
import { emptyDiscPicture, MARS_CAST_COLOURS, MARS_RIDER_DIR, marsColourOfWork, marsRiderPicture } from '@/lib/player/marsRoom';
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
  stageLot,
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
import { isSilhouette, ownBack } from '@/lib/talk/ownBack';
import { holdMusic, playSample } from '@/lib/planetTemplate/sfx';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import { loadDecoded } from './RaceView';
import { Motes, beatPulse } from './stage/Motes';
import { useSkyJump } from './stage/SkyJump';
import { carried, isHandoff, saveOnHandoff } from '@/lib/player/skyJump';
import { AnimeCutIn, useStageScale } from './stage';
import { TheaterRoom } from './TheaterRoom';
import { EmptyState } from './stage/EmptyState';
import { FILM_GOLD, FilmCredit, FilmCurtain, FilmIcon, FilmLight, FilmStage, FilmTitle, filmCue, filmGlass, filmPill, lessMotion, LoopSky } from './MarsFilm';
import { depthOf, FILM_TRAFFIC, heroPace, HERO_SCALE, isMarsFilm, MARS_FILM_LOOP, MARS_FILM_PIC, MARS_FILM_SCREEN, MARS_FILM_SIZE, MARS_FILM_SPOTS, MARS_LOOP_GRADE, MARS_LOOP_LEVELS, MARS_UFO3D, mixGrade, trafficTurn, ufo3dOn, UFO3D_FIT, UFO3D_TINTS, type LoopGrade } from '@/lib/player/marsFilm';
import { loadUfoSprite, type UfoSprite } from './ufo3dSprite';
import { PlanetTrip } from './trip/PlanetTrip';
import { isStoredWork, TRIP_PLANETS } from '@/lib/player/trip';

/**
 * Mars's ショー (client 2026-12-07) — opened from 〔ショー〕 by マイシアター on the Mars home and inside your own theater:
 *
 *  - UFOチェイス (play): you (your own back view on your light disc, seen from behind) fly down a neon megacity canyon — drag (the disc follows the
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
/** the drive-in's floating screen: its own design (not a billboard's) and its picture's shape */
const SKY_SCREEN = 'sky-screen';
const SKY_SCREEN_ASPECT = 1536 / 864;
const SKY_SCREEN_RATIO = '1536 / 864';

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
  /** the sound's volume now and where it is fading to (0 … 1) */
  private vol = 0;
  private volTo = 0;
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
  /** the song carries the sound (a silent loop over it, or a song with only its picture) */
  private get songVoice(): boolean {
    return !!this.audio && !!this.src && (this.src.loopVideo || !this.src.video);
  }
  /** the media that carries the sound */
  private get voice(): HTMLMediaElement {
    return this.songVoice ? this.audio! : this.video;
  }
  show(f: ShowFilm, sound: boolean) {
    const my = ++this.token;
    const src = theaterOf(f.work, f.person.name);
    this.film = f;
    this.src = src;
    this.wantSound = sound;
    // a new film starts from silence and fades in (no click between two digests)
    this.vol = 0;
    const seconds = src.seconds ?? f.work.seconds ?? null;
    this.at = knownDigest(f.work.id) ?? fallbackDigest(seconds);
    const v = this.video;
    try {
      v.pause();
      // the last film's frame never lingers over this one's poster: the picture fades in once it plays
      v.style.transition = 'opacity .35s ease';
      v.style.opacity = '0';
      v.addEventListener('playing', () => my === this.token && (v.style.opacity = '1'), { once: true });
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
      } else {
        v.removeAttribute('src');
        v.load();
      }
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
  /**
   * its sound on (fading in) or off (fading out, then muted). The fade is the element's volume, moved in tick(): where a
   * browser keeps volume to the device (iPhone), the sound simply starts and stops.
   */
  sound(on: boolean) {
    this.wantSound = on;
    this.volTo = on ? 1 : 0;
    if (on) {
      this.video.muted = this.songVoice;
      if (this.audio) this.audio.muted = false;
      this.setVolume(this.vol);
      void this.voice.play().catch(() => undefined);
    } else if (this.vol === 0) {
      this.video.muted = true;
      if (this.audio) this.audio.muted = true;
    }
  }
  private setVolume(v: number) {
    try {
      this.voice.volume = Math.max(0, Math.min(1, v));
    } catch {
      /* fine */
    }
  }
  /** its sound is heard now (on, playing and not faded out): the beat dips under it */
  get sounding(): boolean {
    const m = this.voice;
    return this.wantSound && !!this.film && !m.paused && m.readyState >= 3 && !m.muted;
  }
  /** keep it inside its DIGEST_S; move its volume towards where it is going */
  tick(dt = 1 / 60) {
    if (this.vol !== this.volTo) {
      // in: ~0.4 s, out: ~0.3 s
      this.vol = this.volTo > this.vol ? Math.min(this.volTo, this.vol + dt * 2.5) : Math.max(this.volTo, this.vol - dt * 3.3);
      this.setVolume(this.vol);
      if (this.vol === 0 && !this.wantSound) {
        this.video.muted = true;
        if (this.audio) this.audio.muted = true;
      }
    }
    const m = this.voice;
    if (!this.film || m.readyState < 1) return;
    if (m.currentTime > this.at + DIGEST_S || m.currentTime < this.at - 1) {
      try {
        m.currentTime = this.at;
      } catch {
        /* not yet */
      }
    }
    if (m.paused && m.readyState >= 2 && document.visibilityState !== 'hidden') void m.play().catch(() => undefined);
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
  beat: CypherBeat;
  t0 = 0;
  level = 0.8;
  private on = false;
  /** client 2026-12-08: the UFO chase runs on its trial ride BGMs (fast four-on-the-floor); the drive-in keeps its pool */
  private pool: readonly CypherBeat[];
  constructor(chase = false) {
    this.pool = chase && RIDE_MARS_BEATS.length ? RIDE_MARS_BEATS : MARS_BEATS;
    // client 2026-12-08: the mood Bati was asked for (アゲ / チル) picks the track
    this.beat = pickBeat(this.pool, showLook().mood);
  }
  /** バティに「アゲて」「チルにして」: the beat fades over to a track of that mood (the turns follow its bars) */
  async swap(mood: BeatMood) {
    const next = pickBeat(this.pool, mood, this.beat.src ?? null);
    if (!next || next.src === this.beat.src) return;
    const was = this.on;
    this.to(0, 0.12);
    await new Promise((r) => setTimeout(r, 380));
    this.beat = next;
    this.stop();
    if (was) await this.start();
  }
  async start(): Promise<boolean> {
    // already playing (a sky jump's landing mounts the chase again): only fade back up, never from the top
    if (this.on && this.src) {
      this.to(1, 0.4);
      return true;
    }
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
      this.on = true;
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
    this.on = false;
  }
}

// ═══ the show ══════════════════════════════════════════════════════════════════════════════════════════════════════

const riderOf = (f: { person: { id: string }; work: HomeWork | null }) => marsRiderPicture(f.person.id, f.work);
const isEmptyDisc = (src: string) => src.startsWith(`${MARS_RIDER_DIR}/disc-`);
/** a resident's rider of a colour (a stand-in where a disc would otherwise stand empty) */
const castRiderOf = (colour: string) => `${MARS_RIDER_DIR}/cast-${Object.keys(MARS_CAST_COLOURS).find((k) => MARS_CAST_COLOURS[k] === colour) ?? 'mikie'}.webp`;

/**
 * a rider facing us on the show (client 2026-12-07: an empty disc read as "nobody here"): their painted rider, else a
 * resident's rider of their colour stands in on the disc (the chase shows YOU from behind — your own back, never this)
 */
const shownRider = (src: string, colour: string) => (isEmptyDisc(src) ? castRiderOf(colour) : src);
const colourOf = (personId: string, w: HomeWork | null) => marsColourHex(marsColourOfWork(personId, w));

export function MarsShow({ people, own, onOpenPerson, onClose, auto }: { people: HomePerson[]; own: ProfilePerson | null; onOpenPerson?: (id: string) => void; onClose: () => void; /** client 2026-12-08: started from a thing on the home — watch (the seat) or play (the vehicle); no picker */ auto?: ShowAuto }) {
  const [mounted, setMounted] = useState(false);
  // 火星の「映画みたい」ためし (lib/player/marsFilm): the same show drawn as a film, behind its switch
  const [film, setFilm] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [phase, setPhase] = useState<Phase>('pick');
  const [mode, setMode] = useState<MarsShowMode>(auto === 'play' ? 'chase' : 'drive');
  const [tilt, setTilt] = useState(false);
  const [theater, setTheater] = useState<ShowFilm | null>(null);
  /** client 2026-12-13: the trip's 〔まとめて観る〕 — the kept films back to back (null: one film) */
  const [theaterQueue, setTheaterQueue] = useState<HomeWork[] | null>(null);
  /** films watched this visit (played to TRIP_WATCHED_SHARE): the trip's slots they took are free again */
  const [watched, setWatched] = useState<ReadonlySet<string>>(() => new Set());
  const onWatched = useCallback((w: HomeWork) => {
    setWatched((s) => new Set(s).add(w.id));
    if (isStoredWork(w.id)) void getApi().watchedPlanetWork(w.kind, w.id).catch(() => undefined);
  }, []);
  /** a new number each time the digest screen comes back from the theater */
  const [gen, setGen] = useState(0);
  const screen = useRef<DigestScreen | null>(null);
  const beat = useRef<MarsBeat | null>(null);
  // client 2026-12-08 (上空ジャンプ): the UFO shoots up a light pillar; landed on a theater district, its films come first
  const jump = useSkyJump({ planet: 'mars', active: mounted && phase === 'chase' && !theater, people, continues: true, tilt, quiet: film });
  const films = useMemo(() => {
    const list = showFilms(jump.people);
    // the local preview only: ?showFilm=<url> puts a member's film first (a digest seen playing from its point)
    const test = process.env.NODE_ENV !== 'production' && typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('showFilm') : null;
    if (test && people[0]) {
      const p0 = people.find((p) => !p.works.some((w) => w.id.startsWith('cast'))) ?? people[0];
      const w: HomeWork = { id: 'dev-show-film', kind: 'film' as HomeWork['kind'], author: { id: 'dev', name: 'テストさん' }, rel: 'dachi' as HomeWork['rel'], text: 'テストフィルム', title: 'テストフィルム', url: test, thumbUrl: null, seconds: null, flownAt: new Date().toISOString() };
      list.unshift({ person: { ...p0, id: 'dev', name: 'テストさん', chibi: null }, work: w });
    }
    // your own films too (the show opened inside your theater), after everyone else's
    if (own && !list.some((f) => f.person.id === own.id)) {
      const me: HomePerson = { id: own.id, name: own.name, rel: 'own', figure: own.figure, sprite: '', face: null, chibi: own.chibi ?? null, works: own.works };
      list.push(...showFilms([me], 2, 2));
    }
    return list;
  }, [people, own, jump.people]);
  const ownColour = colourOf(own?.id ?? 'me', own?.works[0] ?? null);
  const ownColourId = marsColourOfWork(own?.id ?? 'me', own?.works[0] ?? null);
  const ownRider = shownRider(marsRiderPicture(own?.id ?? 'me', own?.works[0] ?? null), ownColourId);
  const ownDisc = emptyDiscPicture(ownColourId);
  const stageK = useStageScale();
  const ov = Math.min(1.6, stageK);

  useEffect(() => {
    setFilm(isMarsFilm());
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

  const leaving$ = useRef(false);
  const leave = useCallback(() => {
    if (!film) {
      playSample('tap');
      onClose();
      return;
    }
    // the film's cut out: a light wipe, the bars closing, a breath of air — then back to the home
    if (leaving$.current) return;
    leaving$.current = true;
    filmCue('leave');
    setLeaving(true);
    setTimeout(onClose, lessMotion() ? 220 : 680);
  }, [onClose, film]);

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
    beat.current ??= new MarsBeat(mode === 'chase');
    if (isMarsFilm()) filmCue('enter');
    else playSample('confirm');
    setPhase(mode);
  };

  // the whole film in the theater; back from it, the show goes on where it was
  const openTheater = useCallback((f: ShowFilm, queue?: HomeWork[]) => {
    setTheaterQueue(queue && queue.length > 1 ? queue : null);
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
    // audit 2026-12-07: Esc leaves the show from any screen, as ← does (not while a work is open over it: that closes first)
    // (the drive-in has its own keys, Esc among them)
    if (phase === 'drive' || theater) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && leave();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [phase, theater, leave]);

  // client 2026-12-08: Bati over the show — what it can do here; the show waits while the member talks to him
  const held = useShowHeld();
  const label = phase === 'pick' ? 'ショー' : phase === 'drive' ? '空のドライブインシアター' : film ? '火星の旅' : 'UFOチェイス';
  useShowBati(mounted && !theater ? { group: 'mars-show', planet: 'mars', mode: phase, label, kind: phase === 'chase' ? 'play' : 'watch', close: leave, beat: (m) => void beat.current?.swap(m), batiLift: phase === 'drive' ? '46vh' : 96 } : null);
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
  const paused = !!theater;
  return (
    <>
      {createPortal(
        <div
          className="fixed inset-0 z-[1002] overflow-hidden bg-[#08030f] text-white select-none"
          style={{ fontFamily: MAGIC_ROUND, touchAction: 'none', visibility: paused ? 'hidden' : undefined, ...(film ? { overflow: 'clip' } : {}) }}
          data-testid="mars-show"
          data-phase={phase}
        >
          {/* client 2026-12-13: in the film mode the ride is the 旅 (three lanes, ムーフォー, 今日の収穫) — the template every planet reuses */}
          {phase === 'chase' && film && !jump.away && (
            <PlanetTrip key={jump.rideKey} cfg={TRIP_PLANETS.mars!} people={jump.people} ownIcon={ownRider} ownColour={ownColour} paused={paused || held || jump.busy} onTheater={openTheater} watched={watched} onLeave={leave} onOpenPerson={onOpenPerson ? (id) => (onClose(), onOpenPerson(id)) : undefined} duck={(on) => beat.current?.to(on ? 0.25 : 1, on ? 0.15 : 0.5)} />
          )}
          {phase === 'chase' && !film && !jump.away && screen.current && beat.current && (
            <UfoChase key={jump.rideKey} film={film} carry={jump.carry} films={films} screen={screen.current} gen={gen} paused={paused || held || jump.busy} beat={beat.current} disc={ownDisc} colour={ownColour} ov={ov} tilt={tilt} onTheater={openTheater} />
          )}
          {phase === 'drive' && screen.current && beat.current && (
            <DriveIn film={film} films={films} people={people} ownId={own?.id ?? null} ownRider={ownRider} screen={screen.current} gen={gen} paused={paused || held} beat={beat.current} ov={ov} onTheater={openTheater} onLeave={leave} />
          )}

          {film && phase !== 'pick' && <FilmCurtain key={phase} title={phase === 'drive' ? '空のドライブインシアター' : '火星の旅'} sub={phase === 'drive' ? 'みんなの映像が、夜空に映る' : 'ムーフォーが、まだ見ぬ映像を運んでくる'} leaving={leaving} />}

          {/* top bar */}
          {film && phase !== 'pick' ? (
            <div className="absolute left-0 right-0 flex items-center justify-between gap-2 px-3" style={{ top: 'calc(env(safe-area-inset-top) + min(3.2vh, 26px) + 8px)', zIndex: 8 }}>
              <button type="button" onClick={leave} aria-label="もどる" className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full outline-none focus-visible:ring-1 focus-visible:ring-white/50" style={filmGlass} data-testid="show-back">
                <FilmIcon name="back" />
              </button>
              {phase === 'chase' ? <FilmTitle text="火星の旅" /> : <span className="sr-only">空のドライブインシアター</span>}
              <div className="flex items-center gap-2">
                {/* the 旅 is steered by swipe and taps: no tilt */}
                <SfxVolumeButton />
              </div>
            </div>
          ) : (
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
          )}

          {phase === 'pick' && (
            <div className="absolute inset-0 flex flex-col items-center overflow-y-auto px-5 pb-6 pt-[calc(env(safe-area-inset-top)+64px)] text-center" style={{ zIndex: 6 }} data-testid="show-pick">
              <img src={MARS_SHOW_PIC.skyWide} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-50" draggable={false} />
              <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 40%, rgba(8,3,15,.2) 0%, rgba(8,3,15,.9) 80%)' }} />
              <div style={{ zoom: ov }} className="relative my-auto flex w-full max-w-[560px] flex-col items-center gap-3 sm:gap-4">
                <div className="text-[clamp(24px,6.4vw,42px)] font-black tracking-[0.16em] [@media(max-height:480px)]:text-[22px]" style={{ fontFamily: MAGIC_SERIF, color: MARS, textShadow: `0 0 18px ${tint(MARS, 0.6)}` }}>
                  火星のショー
                </div>
                <div className="text-sm text-white/80 [@media(max-height:480px)]:hidden">未来都市の夜に、みんなの映像を楽しもう</div>
                <div className="grid w-full grid-cols-2 gap-2" role="radiogroup" aria-label="あそびかた">
                  {MARS_SHOW_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={mode === m.id}
                      onClick={() => (playSample('tap'), setMode(m.id))}
                      className="flex flex-col overflow-hidden rounded-2xl border text-left"
                      style={{ borderColor: mode === m.id ? ownColour : 'rgba(255,255,255,.18)', background: mode === m.id ? tint(ownColour, 0.16) : 'rgba(255,255,255,.05)', boxShadow: mode === m.id ? `0 0 18px ${tint(ownColour, 0.35)}` : undefined }}
                      data-testid={`show-mode-${m.id}`}
                    >
                      <div className="relative aspect-[16/9] max-h-[clamp(64px,22vh,150px)] w-full overflow-hidden [@media(max-height:480px)]:max-h-[60px]">
                        <img src={m.id === 'chase' ? MARS_SHOW_PIC.cardChase : MARS_SHOW_PIC.cardDrive} alt="" aria-hidden className="h-full w-full object-cover" draggable={false} />
                      </div>
                      <div className="p-2.5 sm:p-3">
                        <div className="text-base font-black leading-tight" style={{ color: mode === m.id ? ownColour : '#fff' }}>
                          {m.label}
                        </div>
                        <div className="text-[11px] font-bold text-white/60">{m.sub}</div>
                        <div className="mt-1 text-[12px] leading-snug text-white/75 [@media(max-height:480px)]:line-clamp-2">{m.blurb}</div>
                      </div>
                    </button>
                  ))}
                </div>
                <button type="button" onClick={start} disabled={!films.length} className="mt-2 min-h-[52px] w-full max-w-[320px] rounded-full text-lg font-black disabled:opacity-40 [@media(max-height:480px)]:mt-0 [@media(max-height:480px)]:min-h-[46px]" style={{ background: ownColour, color: '#12051f', boxShadow: `0 0 22px ${tint(ownColour, 0.5)}` }} data-testid="show-go">
                  スタート
                </button>
                {!films.length && <EmptyState planet="mars" compact />}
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
      {jump.node}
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
          filmOnly
          queue={theaterQueue ?? undefined}
          onWatched={onWatched}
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
  /** the film look's key art (portrait / wide), in place of the sky and the skylines */
  key: HTMLImageElement | null;
  keyWide: HTMLImageElement | null;
  far: HTMLCanvasElement | null;
  mid: HTMLCanvasElement | null;
  haze: HTMLImageElement | null;
  towers: (HTMLCanvasElement | null)[];
  arch: HTMLCanvasElement | null;
  ring: HTMLCanvasElement | null;
  bridge: HTMLCanvasElement | null;
  frames: (HTMLCanvasElement | null)[];
  discs: (HTMLCanvasElement | null)[];
  rider: HTMLCanvasElement | null;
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

/** a cut-out graded once into the film's warm dusk (where the canvas filter is not there, as it is) */
function graded(c: HTMLCanvasElement | null): HTMLCanvasElement | null {
  if (!c) return c;
  const o = document.createElement('canvas');
  o.width = c.width;
  o.height = c.height;
  const x = o.getContext('2d')!;
  if (!('filter' in x)) return c;
  x.filter = 'sepia(0.72) saturate(0.95) hue-rotate(-10deg) brightness(0.96) contrast(1.03) blur(0.4px)';
  x.drawImage(c, 0, 0);
  return o;
}

/**
 * the film look (client 2026-12-12: 「出てくるアイコンがちょっと安く見えちゃう」): a cut-out lit as if it flew IN a height's
 * loop — the sun is low ahead, so it is shaded a little in that height's colour and gets a bright rim along its upper
 * edges. Drawn once per height (no canvas filter: Safari has none), so a frame only copies it.
 */
function litFor(c: HTMLCanvasElement | null, g: LoopGrade): HTMLCanvasElement | null {
  if (!c) return c;
  const W = c.width;
  const H = c.height;
  const o = document.createElement('canvas');
  o.width = W;
  o.height = H;
  const x = o.getContext('2d')!;
  x.drawImage(c, 0, 0);
  // the shade: multiplied in at shadeK, then the cut-out's own shape back
  x.globalCompositeOperation = 'multiply';
  x.globalAlpha = g.shadeK;
  x.fillStyle = g.shade;
  x.fillRect(0, 0, W, H);
  x.globalAlpha = 1;
  x.globalCompositeOperation = 'destination-in';
  x.drawImage(c, 0, 0);
  // the rim: what is left of the shape once it is moved down a little = its upper edges, in the rim's colour, soft
  const r = document.createElement('canvas');
  r.width = Math.max(1, Math.round(W / 2));
  r.height = Math.max(1, Math.round(H / 2));
  const rx = r.getContext('2d')!;
  const d = Math.max(1.5, r.height * 0.03);
  rx.drawImage(c, 0, 0, r.width, r.height);
  rx.globalCompositeOperation = 'destination-out';
  rx.drawImage(c, 0, d, r.width, r.height);
  rx.globalCompositeOperation = 'source-in';
  rx.fillStyle = g.rim;
  rx.fillRect(0, 0, r.width, r.height);
  x.globalCompositeOperation = 'lighter';
  x.globalAlpha = 0.85;
  x.drawImage(r, 0, 0, W, H);
  return o;
}

/** a soft copy (depth of field for far things): drawn small and scaled back up, once */
function softOf(c: HTMLCanvasElement | null): HTMLCanvasElement | null {
  if (!c) return c;
  const s = document.createElement('canvas');
  s.width = Math.max(1, Math.round(c.width / 6));
  s.height = Math.max(1, Math.round(c.height / 6));
  const sx = s.getContext('2d')!;
  sx.imageSmoothingQuality = 'high';
  sx.drawImage(c, 0, 0, s.width, s.height);
  const o = document.createElement('canvas');
  o.width = c.width;
  o.height = c.height;
  const x = o.getContext('2d')!;
  x.imageSmoothingQuality = 'high';
  x.drawImage(s, 0, 0, o.width, o.height);
  return o;
}

/** faint scanlines for the holographic signs (white lines on clear, tiled down a tall strip) */
function scanSprite(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 600;
  const x = c.getContext('2d')!;
  x.fillStyle = 'rgba(255,255,255,.16)';
  for (let y = 0; y < c.height; y += 4) x.fillRect(0, y, 4, 1);
  return c;
}

/** the film look's art per height (the order of MARS_LOOP_LEVELS): lit traffic (sharp and soft), your racer, the glow */
interface FilmLit {
  discs: { sharp: HTMLCanvasElement | null; soft: HTMLCanvasElement | null }[][];
  rider: (HTMLCanvasElement | null)[];
  glow: HTMLCanvasElement[];
  scan: HTMLCanvasElement | null;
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

/**
 * your racer seen from BEHIND (client 2026-12-07: it faced the camera → it flies away from us now): your own back view
 * (the race's — lib/talk/ownBack: the painted back, else your look as a dark figure) standing on your empty glowing
 * disc, the disc's near rim drawn again over the feet so they stand IN it. No back at all: the disc alone (its engine
 * glow does the rest). Drawn once at 512 × 768, the rider pictures' box.
 */
function backRider(disc: HTMLImageElement | null, back: HTMLImageElement | null, dark: boolean): HTMLCanvasElement {
  const W = 512;
  const H = 768;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  if (disc) x.drawImage(disc, 0, 0, W, H);
  if (back && back.naturalWidth) {
    const bx = alphaBox(back);
    const k = Math.min((H * 0.72) / Math.max(1, bx.b - bx.t), (W * 0.94) / Math.max(1, bx.r - bx.l));
    const dw = back.naturalWidth * k;
    const dh = back.naturalHeight * k;
    const dx = W / 2 - ((bx.l + bx.r) / 2) * k;
    const dy = H * 0.9 - bx.b * k;
    if (dark) {
      // a look not yet painted from behind: its own shape as a dark figure with a faint violet sheen
      const f = document.createElement('canvas');
      f.width = W;
      f.height = H;
      const fx = f.getContext('2d')!;
      fx.drawImage(back, dx, dy, dw, dh);
      fx.globalCompositeOperation = 'source-atop';
      const g = fx.createLinearGradient(0, dy, 0, dy + dh);
      g.addColorStop(0, '#2a1840');
      g.addColorStop(1, '#0b0612');
      fx.fillStyle = g;
      fx.fillRect(0, 0, W, H);
      x.drawImage(f, 0, 0);
    } else x.drawImage(back, dx, dy, dw, dh);
    if (disc) {
      // the near half of the ring over the feet
      x.save();
      x.beginPath();
      x.rect(0, H * 0.905, W, H);
      x.clip();
      x.globalAlpha = 0.8;
      x.drawImage(disc, 0, 0, W, H);
      x.restore();
    }
  }
  return c;
}

/**
 * quality pass 2026-12-08 (proposal #1: the ride's vehicle is the home's UFO, not a bare pad): you sitting IN the home's
 * crimson UFO, seen from behind — the saucer, your back in its open cockpit (waist on the cockpit's near rim), the
 * saucer's near rim drawn again over your hips (clipped round the cockpit's opening), and a faint glass dome over you.
 * The picture's cockpit opening (fractions of the saucer picture): centre (0.5, 0.215), radii 0.29 × 0.18.
 */
const UFO_COCKPIT = { cx: 0.5, cy: 0.215, rx: 0.29, ry: 0.18, waist: 0.36, shoulder: 0.19 };
function ufoRider(ufo: HTMLImageElement, back: HTMLImageElement | null, dark: boolean): HTMLCanvasElement {
  const W = 900;
  const uw = W * 0.96;
  const uh = (uw * ufo.naturalHeight) / ufo.naturalWidth;
  const H = Math.round(uh * 1.95);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  const ux = (W - uw) / 2;
  const uy = H - uh;
  x.drawImage(ufo, ux, uy, uw, uh);
  const ccx = ux + uw * UFO_COCKPIT.cx;
  const ccy = uy + uh * UFO_COCKPIT.cy;
  const rx = uw * UFO_COCKPIT.rx;
  const ry = uh * UFO_COCKPIT.ry;
  let headY = ccy - uh * 0.5;
  if (back && back.naturalWidth) {
    const bx = alphaBox(back);
    const bw = Math.max(1, bx.r - bx.l);
    // shoulders about the cockpit's seat; a tall look never towers out of the dome
    let k = (uw * UFO_COCKPIT.shoulder * 1.25) / bw;
    const waistY = uy + uh * UFO_COCKPIT.waist;
    const fullH = (bx.b - bx.t) * k;
    // the waist at ~55% down the figure (a back view's hips); keep head-to-waist under 0.95 of the saucer's height
    const upper = fullH * 0.55;
    if (upper > uh * 0.95) k *= (uh * 0.95) / upper;
    const dw = back.naturalWidth * k;
    const dh = back.naturalHeight * k;
    const dx = ccx - ((bx.l + bx.r) / 2) * k;
    const dy = waistY - (bx.t + (bx.b - bx.t) * 0.55) * k;
    headY = dy + bx.t * k;
    // the rider, lit by the cockpit's neon from below
    const f = document.createElement('canvas');
    f.width = W;
    f.height = H;
    const fx = f.getContext('2d')!;
    fx.drawImage(back, dx, dy, dw, dh);
    fx.globalCompositeOperation = 'source-atop';
    if (dark) {
      const g = fx.createLinearGradient(0, dy, 0, dy + dh);
      g.addColorStop(0, '#2a1840');
      g.addColorStop(1, '#0b0612');
      fx.fillStyle = g;
      fx.fillRect(0, 0, W, H);
    }
    const lit = fx.createLinearGradient(0, waistY - uh * 0.25, 0, waistY);
    lit.addColorStop(0, 'rgba(255,90,200,0)');
    lit.addColorStop(1, 'rgba(255,90,200,.28)');
    fx.fillStyle = lit;
    fx.fillRect(0, 0, W, H);
    x.drawImage(f, 0, 0);
    // the saucer's near rim over the hips: the picture again, below the cockpit's centre line and outside its opening
    x.save();
    x.beginPath();
    x.rect(0, ccy, W, H - ccy);
    x.ellipse(ccx, ccy, rx * 0.92, ry * 0.92, 0, 0, Math.PI * 2);
    x.clip('evenodd');
    x.drawImage(ufo, ux, uy, uw, uh);
    x.restore();
  }
  // the glass dome: a faint pink-white bubble over the cockpit, a highlight on its upper left
  const top = Math.min(headY - uh * 0.06, ccy - ry * 1.6);
  const dry = ccy - top;
  x.save();
  x.beginPath();
  x.ellipse(ccx, ccy, rx, dry, 0, Math.PI, Math.PI * 2);
  x.closePath();
  const gl = x.createLinearGradient(0, top, 0, ccy);
  gl.addColorStop(0, 'rgba(255,225,250,.16)');
  gl.addColorStop(1, 'rgba(255,140,220,.05)');
  x.fillStyle = gl;
  x.fill();
  x.lineWidth = Math.max(2, uw * 0.004);
  x.strokeStyle = 'rgba(255,150,225,.55)';
  x.stroke();
  x.beginPath();
  x.ellipse(ccx, ccy, rx * 0.82, dry * 0.86, 0, Math.PI * 1.12, Math.PI * 1.42);
  x.lineWidth = Math.max(3, uw * 0.012);
  x.strokeStyle = 'rgba(255,255,255,.45)';
  x.lineCap = 'round';
  x.stroke();
  x.restore();
  return c;
}

/** the local preview only (no one signed in): a cast back stands in so the racer can be seen — never in production */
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

/**
 * client 2026-12-08 (iPad: 「動くサムネによりコースが隠れてしまう」): the digest you flew through plays as a picture in the
 * top right corner, over the sky — the course (the horizon at 46 % and your disc near the bottom) stays in view. The
 * cut-in sits beside it on the left, in the same strip of sky.
 */
const PIP_TOP = 'calc(env(safe-area-inset-top) + 60px)';
/** the film look: under its letterbox too */
const FILM_PIP_TOP = 'calc(env(safe-area-inset-top) + min(3.2vh, 26px) + 60px)';
/** upright: under half the width; sideways: a third of the width, and never more than ~38 % of the height */
const PIP_W = 'min(46vw, 340px, 38vh * 16 / 9)';
const PIP_W_WIDE = 'min(32vw, 420px, 34vh * 16 / 9)';

/**
 * The film look's billboard (client 2026-12-12): a floating holographic sign instead of a neon frame — the film in it a
 * little see-through, shaded by the height's light; a thin luminous frame with corner marks in the rim's colour; faint
 * scanlines drifting; a sheen sweeping across now and then; its light pooled below it like a reflection; a soft glow
 * behind. Drawn centred at (0, 0) of the caller's transform. As it passes the camera (dz under ~3.4) it smears outwards
 * (a quick ghost and light streaks), so it leaves with speed instead of just vanishing.
 */
function heroSign(
  ctx: CanvasRenderingContext2D,
  content: (x: number, y: number, w: number, h: number) => void,
  w: number,
  h: number,
  a: number,
  t: number,
  g: LoopGrade,
  glow: HTMLCanvasElement | null,
  scan: HTMLCanvasElement | null,
  dz: number,
  still: boolean,
): void {
  const x0 = -w / 2;
  const y0 = -h / 2;
  // the light it throws: behind it, and pooled under it (its reflection on the haze)
  if (glow) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = a * 0.34;
    ctx.drawImage(glow, -w, -h * 1.1, w * 2, h * 2.2);
    ctx.globalAlpha = a * 0.22;
    ctx.drawImage(glow, -w * 0.7, h * 0.48, w * 1.4, h * 0.34);
    ctx.globalCompositeOperation = 'source-over';
  }
  // the film, a little see-through
  ctx.globalAlpha = a * 0.88;
  content(x0, y0, w, h);
  // passing the camera: a ghost of it, larger, going out
  const pass = still ? 0 : Math.max(0, Math.min(1, (3.4 - dz) / 2.2));
  if (pass > 0) {
    ctx.globalAlpha = a * 0.22 * pass;
    const k = 1 + 0.12 * pass;
    content(x0 * k, y0 * k, w * k, h * k);
  }
  // the height's shade over it (it is IN that light)
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = a * g.shadeK * 0.7;
  ctx.fillStyle = g.shade;
  ctx.fillRect(x0, y0, w, h);
  // scanlines and the sheen, added light inside the sign
  ctx.globalCompositeOperation = 'lighter';
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();
  if (scan) {
    const drift = still ? 0 : ((t * 14) % 4) * (h / 600);
    ctx.globalAlpha = a * 0.45;
    ctx.drawImage(scan, x0, y0 - drift, w, h + drift);
  }
  const ph = still ? 0.35 : ((t * 0.16) % 1.5) - 0.25;
  const sx = x0 + ph * w * 1.3;
  const sg = ctx.createLinearGradient(sx - w * 0.22, y0, sx + w * 0.22, y0 + h);
  sg.addColorStop(0, 'rgba(255,255,255,0)');
  sg.addColorStop(0.5, 'rgba(255,255,255,.2)');
  sg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.globalAlpha = a;
  ctx.fillStyle = sg;
  ctx.fillRect(x0, y0, w, h);
  ctx.restore();
  // the frame: a soft wide line under a thin bright one, and corner marks
  ctx.strokeStyle = g.rim;
  ctx.globalAlpha = a * 0.22;
  ctx.lineWidth = Math.max(3, w * 0.014);
  ctx.strokeRect(x0, y0, w, h);
  ctx.globalAlpha = a * 0.9;
  ctx.lineWidth = Math.max(1, w * 0.0032);
  ctx.strokeRect(x0, y0, w, h);
  const c = Math.min(w, h) * 0.14;
  ctx.lineWidth = Math.max(1.5, w * 0.008);
  ctx.beginPath();
  for (const [px, py, dx, dy] of [
    [x0, y0, 1, 1],
    [x0 + w, y0, -1, 1],
    [x0, y0 + h, 1, -1],
    [x0 + w, y0 + h, -1, -1],
  ] as const) {
    ctx.moveTo(px + dx * c, py);
    ctx.lineTo(px, py);
    ctx.lineTo(px, py + dy * c);
  }
  ctx.stroke();
  // leaving: light streaks out of its corners, away from the middle
  if (pass > 0) {
    ctx.globalAlpha = a * 0.5 * pass;
    ctx.lineWidth = Math.max(1, w * 0.004);
    ctx.beginPath();
    for (const [px, py] of [
      [x0, y0],
      [x0 + w, y0],
      [x0, y0 + h],
      [x0 + w, y0 + h],
    ] as const) {
      ctx.moveTo(px, py);
      ctx.lineTo(px * (1 + 0.5 * pass), py * (1 + 0.5 * pass));
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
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
  disc,
  colour,
  ov,
  tilt,
  onTheater,
  carry,
  film = false,
}: {
  /** 火星の「映画みたい」ためし: the world is the height loops (LoopSky, ↑ ↓) under a clear canvas, with the film's light over it */
  film?: boolean;
  films: ShowFilm[];
  screen: DigestScreen;
  gen: number;
  paused: boolean;
  beat: MarsBeat;
  /** your empty glowing disc (your back view stands on it) */
  disc: string;
  colour: string;
  ov: number;
  tilt: boolean;
  onTheater: (f: ShowFilm) => void;
  /** client 2026-12-08 (着地したら旅の続き): kept across a sky jump's landing (where you were; the beat plays on) */
  carry?: { current: Record<string, unknown> };
}) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const vidBox = useRef<HTMLDivElement | null>(null);
  const wordsRef = useRef<HTMLDivElement | null>(null);
  const [ready, setReady] = useState(false);
  const [hint, setHint] = useState(true);
  const [burst, setBurst] = useState<Burst | null>(null);
  const [passed, setPassed] = useState(0);
  // the film look: the height asked for (↑ ↓) and the one on screen (LoopSky climbs one height at a time)
  const [height, setHeight] = useState(0);
  const [heightAt, setHeightAt] = useState(0);
  const art = useRef<ChaseArt>({ sky: null, skyWide: null, key: null, keyWide: null, far: null, mid: null, haze: null, towers: [], arch: null, ring: null, bridge: null, frames: [], discs: [], rider: null, glow: null, posters: [] });
  // the film look: the overlays lit per height, and which height's light is on (eased from the last one over ~0.7 s)
  const lit = useRef<FilmLit | null>(null);
  const light = useRef({ from: 0, to: 0, at: -1e9 });
  useEffect(() => {
    const l = light.current;
    if (heightAt === l.to) return;
    light.current = { from: l.to, to: heightAt, at: performance.now() / 1000 };
  }, [heightAt]);
  // the film look's traffic as the 3D model (client 2026-12-13): loaded only in film mode, never with reduced motion; a
  // failure (no WebGL, the model will not load) leaves the lit pictures
  const ufo3d = useRef<UfoSprite | null>(null);
  const soft3d = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!film || lessMotion() || !ufo3dOn(window.location.search)) return;
    let live = true;
    let made: UfoSprite | null = null;
    loadUfoSprite(MARS_UFO3D.traffic)
      .then((u) => {
        made = u;
        if (live) ufo3d.current = u;
        else u.dispose();
      })
      .catch(() => {
        /* the pictures stay */
      });
    return () => {
      live = false;
      ufo3d.current = null;
      made?.dispose();
    };
  }, [film]);
  const input = useRef({ drag: null as null | { x: number; y: number }, keys: { l: false, r: false, u: false, d: false }, tiltX: 0, tiltY: 0 });
  // landed from a sky jump: back where you were across and up (the canyon starts again with that place's films first)
  const kept0 = carried<{ x: number; y: number } | null>(carry?.current, 'marsChase', null);
  const st = useRef({ f: { x: kept0?.x ?? 0, y: kept0?.y ?? -0.1, vx: 0, vy: 0, z: 0 } as Flyer, live: -1, burstAt: -1e9, burstFilm: -1, saidAt: 0, W: 390, H: 844, dpr: 1, discX: 0, discY: 0, ducked: null as boolean | null, hero: null as null | { x: number; y: number; w: number; h: number; film: number; dz: number }, heroN: -1, heroAt: 0 });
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
    st.current.ducked = null;
    setBurst(null);
    return () => {
      if (v.parentElement === box) box.removeChild(v);
    };
  }, [screen, gen]);

  useEffect(() => {
    void beat.start();
    saveOnHandoff(carry?.current, 'marsChase', () => {
      if (carry) carry.current.marsChase = { x: st.current.f.x, y: st.current.f.y };
    });
    const id = setTimeout(() => setHint(false), 5200);
    return () => {
      clearTimeout(id);
      // a sky jump's landing hands the chase over to its next mount: the beat plays on, where you were is saved
      if (carry) {
        carry.current.marsChase = { x: st.current.f.x, y: st.current.f.y };
        if (isHandoff(carry.current)) return;
      }
      beat.to(0, 0.3);
      setTimeout(() => beat.stop(), 700);
    };
  }, [beat]);

  // the pictures, decoded before the first frame; the towers shrunk, the posters and the glow drawn once
  useEffect(() => {
    let live = true;
    void (async () => {
      const P = MARS_SHOW_PIC;
      const [key, keyWide, sky, skyWide, far, mid, haze, arch, ring, bridge, ufo, me, ...rest] = await Promise.all([
        // the film look: the world is the height loops (LoopSky) under a clear canvas — no key art, sky, skylines or
        // cut-out arches, rings and bridges
        Promise.resolve(null),
        Promise.resolve(null),
        film ? Promise.resolve(null) : loadDecoded(P.sky),
        film ? Promise.resolve(null) : loadDecoded(P.skyWide),
        film ? Promise.resolve(null) : loadDecoded(P.skylineFar),
        film ? Promise.resolve(null) : loadDecoded(P.skylineMid),
        film ? Promise.resolve(null) : loadDecoded(P.haze),
        film ? Promise.resolve(null) : loadDecoded(P.arch),
        film ? Promise.resolve(null) : loadDecoded(P.ring),
        film ? Promise.resolve(null) : loadDecoded(P.bridge),
        loadDecoded(P.ufoBack),
        myBack().then(async (b) => ({ b, img: b ? await loadDecoded(b) : null, disc: await loadDecoded(disc) })),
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
      A.key = key;
      A.keyWide = keyWide;
      A.far = fadeFoot(mirrorStrip(far, 480), 0.35);
      A.mid = fadeFoot(mirrorStrip(mid, 560), 0.4);
      A.haze = haze;
      // the film look: the canyon's pieces graded once into the key art's warm dusk (no neon pink against the gold)
      const g = film ? graded : (c: HTMLCanvasElement | null) => c;
      A.arch = g(shrink(arch, 1200));
      A.ring = g(shrink(ring, 1200));
      A.bridge = g(shrink(bridge, 1200));
      A.rider = ufo ? ufoRider(ufo, me.img, isSilhouette(me.b)) : backRider(me.disc, me.img, isSilhouette(me.b));
      A.towers = rest.slice(0, nt).map((t) => g(fadeFoot(shrink(t, 900), 0.22)));
      A.frames = rest.slice(nt, nt + nb).map((t) => shrink(t, 900));
      A.discs = rest.slice(nt + nb, nt + nb + nd).map((t) => shrink(t, 360));
      A.posters = films.map((f, i) => posterOf(f, rest[nt + nb + nd + i] ?? null, colourOf(f.person.id, f.work)));
      A.glow = glowSprite(colour);
      if (film) {
        lit.current = {
          discs: MARS_LOOP_LEVELS.map((l) => A.discs.map((d) => {
            const sharp = litFor(d, MARS_LOOP_GRADE[l.id]);
            return { sharp, soft: softOf(sharp) };
          })),
          // your racer is the biggest thing on screen: shaded a little more into the height's light than the rest
          rider: MARS_LOOP_LEVELS.map((l) => litFor(A.rider, { ...MARS_LOOP_GRADE[l.id], shadeK: Math.min(0.6, MARS_LOOP_GRADE[l.id].shadeK * 1.6) })),
          glow: MARS_LOOP_LEVELS.map((l) => glowSprite(MARS_LOOP_GRADE[l.id].glow)),
          scan: scanSprite(),
        };
      }
      setReady(true);
    })();
    return () => {
      live = false;
    };
  }, [films, disc, colour, film]);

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
      if (film) filmCue('climax');
      else playSample('power', 0.7);
      buzz('cheer');
      if (s.live !== film) {
        s.live = film;
        screen.show(films[film], true);
      } else screen.sound(true);
      setPassed((p) => p + 1);
      storyPlay('pick'); // review pass 3 (M-R492): the first Mars's story counts the films caught (nobody listens outside it)
      setBurst({ k: s.burstAt, film, out: false });
    },
    [beat, films, screen],
  );
  const endBurst = useCallback(() => {
    st.current.burstAt = -1e9;
    screen.sound(false);
    setBurst((b) => (b ? { ...b, out: true } : b));
    setTimeout(() => setBurst((b) => (b && b.out ? null : b)), 500);
  }, [beat, screen]);

  // the frame loop
  useEffect(() => {
    if (!ready) return;
    const cv = canvas.current;
    // the film look: a see-through canvas over the height loops
    const ctx = cv?.getContext('2d', { alpha: film });
    if (!cv || !ctx) return;
    let raf = 0;
    let last = performance.now();
    const t0 = last;
    // the shared adaptive quality (client 2026-12-08: 「旅の重くてカタカタする部分」)
    const q = adaptiveQuality('mars-ufo', { maxPx: 2.4e6 });
    let frames = 0;
    const traffic = trafficOf(film ? FILM_TRAFFIC : 7);
    const still = lessMotion();
    const fit = () => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const dpr = q.dpr(W, H);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      Object.assign(st.current, { W, H, dpr });
      prescale(W, H, dpr);
    };
    const A = art.current;
    // the full-screen layers drawn once per screen size at the canvas's own pixels, so each frame only copies them
    // (audit 2026-12-07: scaling the sky and blending the haze over the whole screen every frame was most of a frame's
    // cost on a slow device): the sky with the neon haze in it, and the two skylines at the height they are drawn
    const pre = { bg: null as HTMLCanvasElement | null, bgW: 0, bgH: 0, far: null as HTMLCanvasElement | null, mid: null as HTMLCanvasElement | null };
    const scaled = (c: HTMLCanvasElement | null, h: number, dpr: number) => {
      if (!c) return null;
      const o = document.createElement('canvas');
      o.height = Math.max(1, Math.round(h * dpr));
      o.width = Math.max(1, Math.round((c.width * o.height) / c.height));
      o.getContext('2d')!.drawImage(c, 0, 0, o.width, o.height);
      return o;
    };
    function prescale(W: number, H: number, dpr: number) {
      const keyArt = W > H * 1.05 ? (A.keyWide ?? A.key) : (A.key ?? A.keyWide);
      const sky = keyArt ?? (W > H * 1.05 ? (A.skyWide ?? A.sky) : (A.sky ?? A.skyWide));
      if (sky) {
        const k = Math.max(W / sky.naturalWidth, H / sky.naturalHeight) * 1.1;
        const sw = sky.naturalWidth * k;
        const sh = sky.naturalHeight * k;
        const o = document.createElement('canvas');
        o.width = Math.round(sw * dpr);
        o.height = Math.round(sh * dpr);
        const x = o.getContext('2d', { alpha: false })!;
        x.drawImage(sky, 0, 0, o.width, o.height);
        if (A.haze && !keyArt) {
          x.globalCompositeOperation = 'lighter';
          x.globalAlpha = 0.22;
          const hk = Math.max(o.width / A.haze.naturalWidth, o.height / A.haze.naturalHeight);
          x.drawImage(A.haze, (o.width - A.haze.naturalWidth * hk) / 2, (o.height - A.haze.naturalHeight * hk) / 2, A.haze.naturalWidth * hk, A.haze.naturalHeight * hk);
        }
        Object.assign(pre, { bg: o, bgW: sw, bgH: sh });
      }
      // the film's key art already holds the canyon to its end: no cut-out skylines over it
      pre.far = keyArt ? null : scaled(A.far, Math.min(W, H) * 0.42, dpr);
      pre.mid = keyArt ? null : scaled(A.mid, Math.min(W, H) * 0.5, dpr);
    }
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
      // the film look: the hero billboard's fly-by eases the pace while it is close (you can tap it there)
      const heroAhead = film && n ? boardAhead(s.f.z, n, 12) : null;
      const pace = heroAhead ? heroPace(heroAhead.z - s.f.z) : 1;
      // a little slower while a digest plays big (the city still moving behind it)
      const f = stepFlyer(s.f, ax, ay, dt, bursting ? CHASE.speed * 0.45 : CHASE.speed * pace);
      s.f = f;
      // under an arch, a ring or a bridge: a whoosh (quiet, the beat stays on top)
      if (!film && spansIn(prevZ, f.z).length) playSample('warp', bursting ? 0.12 : 0.28);
      const cam = { x: f.x * 0.5, y: f.y * 0.5 + 0.3 };
      const xk = xScale(W, H);
      const camZ = f.z - CHASE.camBack;
      // the film look: this height's light (and the last one's, fading, for ~0.7 s after a climb or a dive)
      const L = lit.current;
      const lt = light.current;
      const lk = Math.min(1, Math.max(0, (now - lt.at) / 0.7));
      // (the old light underneath at full, the new one over it coming in: no see-through dip in the middle)
      const lights: [number, number][] = lk >= 1 || lt.from === lt.to ? [[lt.to, 1]] : [[lt.from, 1], [lt.to, lk]];
      const G = MARS_LOOP_GRADE[MARS_LOOP_LEVELS[lt.to].id];

      // the billboard ahead plays its digest live (muted until you fly through it)
      if (n) {
        const ahead = boardAhead(f.z, n, 46);
        if (ahead && ahead.film !== s.live && !bursting) {
          s.live = ahead.film;
          screen.show(films[ahead.film], false);
        }
        for (const b of boardsIn(prevZ - 0.01, f.z + 0.01, n))
          if (throughBoard(prevZ, f, b, film ? HERO_SCALE : 1)) {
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
      screen.tick(dt);
      // the beat dips only while a digest's sound is really heard (it may still be loading), and comes back after
      const duck = screen.sounding;
      if (duck !== s.ducked) {
        s.ducked = duck;
        beat.to(duck ? 0.2 : 1, duck ? 0.12 : 0.45);
      }
      if (wordsRef.current) wordsRef.current.style.setProperty('--said', String(Math.min(1, Math.max(0, (now - s.saidAt) / 1.8))));

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      // the sky down the canyon (a touch of parallax with the camera)
      if (film) ctx.clearRect(0, 0, W, H);
      else if (pre.bg) {
        // whole device pixels: a plain copy, no resampling
        const bx = Math.round(((W - pre.bgW) / 2 - cam.x * W * 0.03) * dpr) / dpr;
        const by = Math.round(((H - pre.bgH) / 2 + cam.y * H * 0.025) * dpr) / dpr;
        ctx.drawImage(pre.bg, bx, by, pre.bgW, pre.bgH);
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
        const y0 = Math.round((horizon - h * 0.82) * dpr) / dpr;
        for (let x = x0; x < W; x += w) ctx.drawImage(c, Math.round(x * dpr) / dpr, y0, w, h);
        ctx.globalAlpha = 1;
      };
      strip(pre.far, Math.min(W, H) * 0.42, W * 0.05, 0.75);
      strip(pre.mid, Math.min(W, H) * 0.5, W * 0.1, 0.9);

      // the canyon floor: neon lanes far below rushing towards you
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (const lx of film ? [] : [-1.6, -0.55, 0.55, 1.6]) {
        for (let i = 0; i < 14; i++) {
          const z1 = Math.ceil(camZ / 3) * 3 + i * 3 - (camZ % 3);
          const za = Math.floor(camZ / 3) * 3 + i * 3 + 0.4;
          const a = project(lx, -2.4, za - camZ, cam, W, H);
          const b = project(lx, -2.4, za + 1.6 - camZ, cam, W, H);
          if (!a || !b || z1 < 0) continue;
          const fade = Math.max(0, 1 - (za - camZ) / 42);
          ctx.strokeStyle = film ? `rgba(255,214,160,${(0.3 * fade).toFixed(3)})` : `rgba(150,110,255,${(0.55 * fade).toFixed(3)})`;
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
      for (const tw of film ? [] : towersIn(z0, z1)) {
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
            } else ctx.drawImage(sized(img, w * dpr, h * dpr)!, x, p.sy - h, w, h);
          },
        });
      }
      for (const sp of film ? [] : spansIn(z0, z1)) {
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
            if (sp.kind === 'arch') ctx.drawImage(sized(img, w * dpr, h * dpr)!, p.sx - w / 2, p.sy - h, w, h);
            else if (sp.kind === 'ring') ctx.drawImage(sized(img, w * dpr, h * dpr)!, p.sx - w / 2, p.sy - h / 2, w, h);
            else ctx.drawImage(sized(img, w * dpr, h * dpr)!, p.sx - w / 2, p.sy - h * 0.3, w, h);
          },
        });
      }
      // the film look: ONE billboard at a time, a floating holographic sign lit by the height's light (heroSign)
      s.hero = null;
      const hb = film && n ? boardsIn(z0, z1, n)[0] : undefined;
      if (hb) {
        if (hb.n !== s.heroN) {
          s.heroN = hb.n;
          s.heroAt = now;
        }
        const dz = hb.z - camZ;
        items.push({
          dz,
          draw: () => {
            const p = project(hb.x, hb.y, dz, cam, W, H);
            if (!p) return;
            const sw = BOARD_W * p.s * xk * HERO_SCALE;
            const sh = sw * (9 / 16);
            // in from nothing when it becomes the one (no pop), out as it passes the camera
            const fade = fadeOf(dz) * (dz < 2.4 ? Math.max(0, (dz - 0.7) / 1.7) : 1) * Math.min(1, (now - s.heroAt) / 0.9);
            if (fade <= 0.01) return;
            const bob = still ? 0 : Math.sin(t * 1.3 + hb.n) * sh * 0.03;
            const cx = p.sx;
            const cy = p.sy + bob;
            if (dz < 14) s.hero = { x: cx - sw / 2, y: cy - sh / 2, w: sw, h: sh, film: hb.film, dz };
            const live = hb.film === s.live ? screen.frame : null;
            const po = A.posters[hb.film];
            const content = (x0: number, y0: number, w: number, h: number) => {
              if (live) {
                const k = Math.max(w / live.videoWidth, h / live.videoHeight);
                ctx.save();
                ctx.beginPath();
                ctx.rect(x0, y0, w, h);
                ctx.clip();
                ctx.drawImage(live, x0 + w / 2 - (live.videoWidth * k) / 2, y0 + h / 2 - (live.videoHeight * k) / 2, live.videoWidth * k, live.videoHeight * k);
                ctx.restore();
              } else if (po) {
                const k = Math.max(w / po.width, h / po.height);
                const cw = Math.min(po.width, w / k);
                const ch = Math.min(po.height, h / k);
                ctx.drawImage(po, (po.width - cw) / 2, (po.height - ch) / 2, cw, ch, x0, y0, w, h);
              }
            };
            ctx.save();
            ctx.translate(cx, cy);
            // it turns a little to face the camera's axis (a flat card sliding past reads pasted on)
            ctx.transform(1, ((cx - W / 2) / W) * -0.1, 0, 1, 0, 0);
            heroSign(ctx, content, sw, sh, fade, t + hb.n * 1.7, G, L?.glow[lt.to] ?? A.glow, L?.scan ?? null, dz, still);
            ctx.restore();
          },
        });
      }
      for (const b of n && !film ? boardsIn(z0, z1, n) : []) {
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
            const a = fadeOf(dz) * Math.min(1, (dz - 0.8) / 1.2);
            if (film && L) {
              // lit by the height, soft when far (depth of field), a faint smear back towards the vanishing point
              const d = depthOf(dz);
              const w = (c.pic === 2 ? 1.1 : 0.75) * p.s * xk * d.size;
              const h = w * (img.height / img.width);
              const vx = W / 2 - cam.x * W * 0.1;
              const vy = H * 0.46;
              // far and tiny (under ~28 px), the lit picture reads the same and costs nothing
              const u3 = w * UFO3D_FIT >= 28 ? ufo3d.current : null;
              if (u3) {
                // the 3D model in its own turn and the height's light, drawn where the picture went (same size)
                const turn = trafficTurn((p.sx - vx) / W, (p.sy - vy) / H, t * 0.6 + c.z0);
                const g3 = lights.length > 1 ? mixGrade(MARS_LOOP_GRADE[MARS_LOOP_LEVELS[lt.from].id], MARS_LOOP_GRADE[MARS_LOOP_LEVELS[lt.to].id], lk) : G;
                const pic = u3.draw({ ...turn, grade: g3, tint: UFO3D_TINTS[c.pic % UFO3D_TINTS.length], far: Math.min(1, dz / CHASE.far) });
                const w3 = w * UFO3D_FIT;
                const h3 = w3 / u3.aspect;
                if (!still && dz < 26) {
                  ctx.globalAlpha = a * 0.28;
                  ctx.drawImage(pic, p.sx - (p.sx - vx) * 0.07 - w3 * 0.53, p.sy - (p.sy - vy) * 0.07 - h3 * 0.53, w3 * 1.06, h3 * 1.06);
                }
                if (d.soft < 1) {
                  ctx.globalAlpha = a * (1 - d.soft);
                  ctx.drawImage(pic, p.sx - w3 / 2, p.sy - h3 / 2, w3, h3);
                }
                if (d.soft > 0) {
                  // soft: the same picture through a small canvas (a cheap blur)
                  const sc = (soft3d.current ??= Object.assign(document.createElement('canvas'), { width: 80, height: 50 }));
                  const sx = sc.getContext('2d');
                  if (sx) {
                    sx.clearRect(0, 0, sc.width, sc.height);
                    sx.drawImage(pic, 0, 0, sc.width, sc.height);
                    ctx.globalAlpha = a * d.soft;
                    ctx.drawImage(sc, p.sx - w3 / 2, p.sy - h3 / 2, w3, h3);
                  }
                }
                return;
              }
              for (const [li, lw] of lights) {
                const pic = L.discs[li][c.pic];
                if (!pic?.sharp) continue;
                if (!still && dz < 26) {
                  ctx.globalAlpha = a * lw * 0.28;
                  ctx.drawImage(pic.soft ?? pic.sharp, p.sx - (p.sx - vx) * 0.07 - w * 0.53, p.sy - (p.sy - vy) * 0.07 - h * 0.53, w * 1.06, h * 1.06);
                }
                if (d.soft < 1) {
                  ctx.globalAlpha = a * lw * (1 - d.soft);
                  ctx.drawImage(sized(pic.sharp, w * dpr, h * dpr)!, p.sx - w / 2, p.sy - h / 2, w, h);
                }
                if (d.soft > 0 && pic.soft) {
                  ctx.globalAlpha = a * lw * d.soft;
                  ctx.drawImage(pic.soft, p.sx - w / 2, p.sy - h / 2, w, h);
                }
              }
              return;
            }
            const w = (c.pic === 2 ? 1.1 : 0.75) * p.s * xk;
            const h = w * (img.height / img.width);
            ctx.globalAlpha = a;
            ctx.drawImage(sized(img, w * dpr, h * dpr)!, p.sx - w / 2, p.sy - h / 2, w, h);
          },
        });
      }
      items.sort((p, q) => q.dz - p.dz);
      for (const it of items) it.draw();
      ctx.globalAlpha = 1;


      // speed lines out of the vanishing point
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 14; i++) {
        const ang = i * 2.399 + 0.3;
        const ph = (t * (bursting ? 0.5 : 1.4) + i * 0.37) % 1;
        const r0 = Math.min(W, H) * (0.18 + ph * 0.9);
        const r1 = r0 + Math.min(W, H) * (0.05 + ph * 0.18);
        const vx = W / 2 - cam.x * W * 0.1;
        ctx.strokeStyle = `rgba(${film ? G.streak : i % 2 ? '255,150,230' : '150,220,255'},${((film ? 0.2 : 0.28) * ph).toFixed(3)})`;
        ctx.lineWidth = 1 + ph * 2;
        ctx.beginPath();
        ctx.moveTo(vx + Math.cos(ang) * r0, horizon + Math.sin(ang) * r0 * 0.7);
        ctx.lineTo(vx + Math.cos(ang) * r1, horizon + Math.sin(ang) * r1 * 0.7);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';

      // your racer seen from behind (your back on your disc), a little below the camera's aim, banking into the turn;
      // its engine glow and two light trails stream back towards us
      {
        const p = project(f.x, f.y, CHASE.camBack, cam, W, H)!;
        // the sprite's own shape (the UFO with you in it is wide; the old disc-and-rider was 2:3)
        const asp = A.rider ? A.rider.width / A.rider.height : 2 / 3;
        let h = Math.min(H * 0.32, W * 0.52);
        let w = h * asp;
        if (asp > 1) {
          w = Math.min(W * 0.66, H * 0.5);
          h = w / asp;
        }
        // low on the screen (the billboards ahead stay clear), following your height a little
        const y = Math.min(H - h * 0.06, H * 0.84 + (p.sy - H * 0.5) * 0.45);
        const bank = Math.max(-0.22, Math.min(0.22, f.vx * 0.09));
        const bob = Math.sin(t * 2.2) * h * 0.012;
        s.discX = p.sx;
        s.discY = y - h * 0.5;
        ctx.globalCompositeOperation = 'lighter';
        if (A.glow) {
          ctx.globalAlpha = 0.6 + Math.sin(t * 6) * 0.08;
          ctx.drawImage(A.glow, p.sx - w * 0.85, y - h * 0.2 + bob, w * 1.7, h * 0.36);
          // the engine under the disc, brighter when you climb or dive
          ctx.globalAlpha = 0.55 + Math.min(0.35, Math.abs(f.vy) * 0.25) + Math.sin(t * 23) * 0.05;
          ctx.drawImage(A.glow, p.sx - w * 0.32, y - h * 0.07 + bob, w * 0.64, h * 0.2);
        }
        // the trails: from under the disc's left and right edges, down the screen (towards the camera), flickering
        const trail = h * (0.16 + (bursting ? 0.04 : 0.1) + Math.sin(t * 17) * 0.02);
        for (const side of [-1, 1]) {
          const tx = p.sx + side * w * 0.36 * Math.cos(bank) - bank * h * 0.05;
          const ty = y - h * 0.035 + bob + side * bank * w * 0.36;
          const g = ctx.createLinearGradient(tx, ty, tx, ty + trail);
          g.addColorStop(0, tint(colour, 0.75));
          g.addColorStop(1, tint(colour, 0));
          ctx.globalAlpha = 1;
          ctx.strokeStyle = g;
          ctx.lineWidth = Math.max(2, w * 0.035);
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(tx - side * w * 0.04 - f.vx * w * 0.05, ty + trail);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        if (A.rider) {
          ctx.save();
          ctx.translate(p.sx, y + bob);
          ctx.rotate(bank);
          // a touch shorter while climbing (seen a little more from below), taller while diving
          ctx.scale(1, 1 - Math.max(-0.05, Math.min(0.05, f.vy * 0.03)));
          // the film look: your racer lit by the height it flies in (its rim and shade), eased between two heights
          if (film && L) {
            for (const [li, lw] of lights) {
              const r = L.rider[li];
              if (!r) continue;
              ctx.globalAlpha = lw;
              ctx.drawImage(sized(r, w * dpr, h * dpr)!, -w / 2, -h, w, h);
            }
            // its lower part sinks into the height's mist (added light over its belly: it flies IN the air, not on it)
            const mist = L.glow[lt.to];
            if (mist) {
              ctx.globalCompositeOperation = 'lighter';
              ctx.globalAlpha = 0.3;
              ctx.drawImage(mist, -w * 0.75, -h * 0.42, w * 1.5, h * 0.62);
              ctx.globalCompositeOperation = 'source-over';
            }
            ctx.globalAlpha = 1;
          } else ctx.drawImage(sized(A.rider, w * dpr, h * dpr)!, -w / 2, -h, w, h);
          ctx.restore();
        }
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
      q.dispose();
    };
  }, [ready, n, films, screen, fire, endBurst, beat, film]);

  const onDown = (e: RPointerEvent) => {
    // the film look: a tap on the hero sign while it is close plays it, as flying through it does
    const hs = st.current.hero;
    if (film && hs && performance.now() / 1000 - st.current.burstAt >= DIGEST_S) {
      const r = (e.currentTarget as Element).getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const m = Math.max(8, hs.w * 0.06);
      if (x >= hs.x - m && x <= hs.x + hs.w + m && y >= hs.y - m && y <= hs.y + hs.h + m) {
        st.current.hero = null;
        fire(hs.film);
        setHint(false);
        return;
      }
    }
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
  // Bati: the film flown through (its digest playing) can be opened in the theater from him too
  useShowBati({
    group: 'mars-show',
    planet: 'mars',
    mode: 'chase',
    label: 'UFOチェイス',
    kind: 'play',
    now: bf && !burst?.out ? { title: (bf.work.title || '').split('\n')[0], maker: bf.person.name, makerId: bf.person.id } : null,
    open: bf && !burst?.out ? () => onTheater(bf) : undefined,
  });
  const bColour = bf ? colourOf(bf.person.id, bf.work) : colour;
  const wideScreen = typeof window !== 'undefined' && window.innerWidth > window.innerHeight;
  const pipW = wideScreen ? PIP_W_WIDE : PIP_W;
  return (
    <div className="absolute inset-0" data-testid="show-chase" data-films={n} data-passed={passed}>
      {film && <LoopSky want={height} onAt={setHeightAt} />}
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => (input.current.drag = null)} onPointerCancel={() => (input.current.drag = null)} data-testid="chase-canvas" />
      {film && (
        <>
          {/* the film's light over the canyon: the sun's rays down its end, the bloom, the vignette, the grain; speed
              streaks at the edges of the frame */}
          <FilmLight colour={bf && burst && !burst.out ? bColour : '#ffb27a'} from={[50, 44]} />
          <div className="mfStreaks pointer-events-none absolute inset-0" aria-hidden />
          {/* the height: ↑ climbs to the next loop, ↓ dives back (one height at a time); on the left, the sky jump has the right */}
          <div className="absolute flex flex-col items-center gap-2" style={{ left: 'calc(env(safe-area-inset-left) + 10px)', top: '50%', transform: 'translateY(-50%)', zIndex: 6, zoom: ov }} data-testid="chase-height">
            <button
              type="button"
              aria-label="上へ"
              disabled={height >= MARS_LOOP_LEVELS.length - 1}
              onClick={(e) => {
                e.currentTarget.blur();
                setHeight((h) => Math.min(MARS_LOOP_LEVELS.length - 1, h + 1));
                filmCue('enter');
              }}
              className="flex h-12 w-12 items-center justify-center rounded-full outline-none transition-opacity focus-visible:ring-1 focus-visible:ring-white/50 disabled:opacity-30"
              style={filmGlass}
              data-testid="chase-up"
            >
              <FilmIcon name="up" size={22} />
            </button>
            <span className="text-[11px] tracking-[0.2em]" style={{ color: '#f3e6cc', fontFamily: MAGIC_SERIF, textShadow: '0 1px 6px rgba(0,0,0,.7)', writingMode: 'vertical-rl' }} data-testid="chase-height-name">
              {MARS_LOOP_LEVELS[heightAt].ja}
            </span>
            <button
              type="button"
              aria-label="下へ"
              disabled={height <= 0}
              onClick={(e) => {
                e.currentTarget.blur();
                setHeight((h) => Math.max(0, h - 1));
                filmCue('leave');
              }}
              className="flex h-12 w-12 items-center justify-center rounded-full outline-none transition-opacity focus-visible:ring-1 focus-visible:ring-white/50 disabled:opacity-30"
              style={filmGlass}
              data-testid="chase-down"
            >
              <FilmIcon name="down" size={22} />
            </button>
          </div>
          <style>{`.mfStreaks{background:repeating-linear-gradient(90deg,transparent 0 46px,rgba(255,236,210,.05) 46px 47px);mask-image:radial-gradient(ellipse 60% 55% at 50% 46%,transparent 55%,#000 100%);-webkit-mask-image:radial-gradient(ellipse 60% 55% at 50% 46%,transparent 55%,#000 100%);animation:mfStreak .35s linear infinite;opacity:.8}@keyframes mfStreak{from{background-position:0 0}to{background-position:47px 0}}@media (prefers-reduced-motion: reduce){.mfStreaks{animation:none;opacity:.4}}`}</style>
        </>
      )}
      {/* the digest's video: tiny and hidden while it plays on a billboard, big when you flew through it */}
      <div
        className="pointer-events-none absolute overflow-hidden rounded-2xl transition-all duration-500"
        style={
          burst && !burst.out
            ? film
              ? { right: 'calc(env(safe-area-inset-right) + 10px)', top: FILM_PIP_TOP, width: pipW, aspectRatio: '16 / 9', opacity: 1, zIndex: 5, border: `1px solid ${tint(FILM_GOLD, 0.8)}`, borderRadius: 6, boxShadow: `0 0 0 4px rgba(0,0,0,.25), 0 0 40px ${tint(bColour, 0.45)}`, background: '#000' }
              : { right: 'calc(env(safe-area-inset-right) + 10px)', top: PIP_TOP, width: pipW, aspectRatio: '16 / 9', opacity: 1, zIndex: 5, border: `2px solid ${tint(bColour, 0.9)}`, boxShadow: `0 0 24px ${tint(bColour, 0.55)}`, background: '#000' }
            : { left: 0, bottom: 0, width: 4, height: 4, opacity: 0.01, zIndex: 0 }
        }
        data-cut-focus=""
        data-testid="chase-digest"
        data-on={burst && !burst.out ? '1' : '0'}
      >
        {/* its poster under the video, until the film's first frame is there */}
        {bf && burst && !burst.out && (theaterOf(bf.work, bf.person.name).pic ?? bf.work.thumbUrl) && <img src={(theaterOf(bf.work, bf.person.name).pic ?? bf.work.thumbUrl)!} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />}
        <div ref={vidBox} className="absolute inset-0" />
      </div>
      {!ready && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3" style={{ zIndex: 3 }} data-testid="show-load">
          <div className="h-14 w-14 animate-spin rounded-full border-4" style={{ borderColor: tint(colour, 0.25), borderTopColor: colour }} />
          <div className="text-sm text-white/80">円盤を出す準備中…</div>
        </div>
      )}
      {ready && hint && (
        <div className="pointer-events-none absolute left-0 right-0 text-center" style={{ top: film ? 'calc(env(safe-area-inset-top) + min(3.2vh, 26px) + 70px)' : 'calc(env(safe-area-inset-top) + 66px)', zIndex: 4, zoom: ov }}>
          <span className="inline-block rounded-full px-4 py-1.5 text-[clamp(12px,3.4vw,16px)]" style={film ? { ...filmPill, fontFamily: MAGIC_SERIF, letterSpacing: '0.08em' } : { background: 'rgba(0,0,0,.55)' }}>
            {hoverMouse() ? '← ↑ → ↓ で円盤を動かして、看板をくぐろう' : '指の方へ円盤が飛ぶよ。看板をくぐると映像が大きく流れる'}
          </span>
        </div>
      )}
      {burst && bf && film && (
        <FilmCredit key={burst.k} title={(bf.work.title || bf.work.text || '').split('\n')[0]} name={bf.person.name} colour={bColour} out={burst.out} testId="chase-card" style={{ position: 'absolute', right: 'calc(env(safe-area-inset-right) + 10px)', width: pipW, top: `calc(${FILM_PIP_TOP} + ${pipW} * 9 / 16 + 12px)`, zIndex: 6 }} />
      )}
      {burst && bf && !film && (
        <AnimeCutIn
          key={burst.k}
          out={burst.out}
          name={bf.person.name}
          face={bf.person.chibi ?? shownRider(riderOf(bf), marsColourOfWork(bf.person.id, bf.work))}
          colour={bColour}
          words={(bf.work.title || bf.work.text || '').split('\n')[0]}
          wordsKey={String(burst.k)}
          wordsRef={wordsRef}
          zoom={ov}
          // a little lower than the picture: the close-up's head rises above the band and would sit on ←
          style={{ top: 'calc(env(safe-area-inset-top) + 84px)', left: 0, right: `calc(env(safe-area-inset-right) + 22px + ${pipW})`, height: wideScreen ? 'clamp(84px, 22vh, 150px)' : 'clamp(96px, 15vh, 170px)', zIndex: 6 }}
          testId="chase-card"
        />
      )}
      {burst && bf && !burst.out && (
        <div className="absolute inset-x-0 flex justify-center gap-2 px-3" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 16px)', zIndex: 7, zoom: Math.min(1.3, ov) }}>
          <button type="button" onClick={() => onTheater(bf)} className={film ? 'flex min-h-[48px] items-center gap-2 rounded-full px-5 text-[13px] tracking-[0.2em]' : 'min-h-[48px] rounded-full px-5 text-sm font-black'} style={film ? { ...filmPill, fontFamily: MAGIC_SERIF, borderColor: tint(FILM_GOLD, 0.7) } : { background: bColour, color: '#12051f', boxShadow: `0 0 18px ${tint(bColour, 0.5)}` }} data-testid="chase-theater">
            {film && <FilmIcon name="play" size={14} />}
            シアターで観る
          </button>
          <button type="button" onClick={endBurst} className={film ? 'min-h-[48px] rounded-full px-4 text-[13px] tracking-[0.2em]' : 'min-h-[48px] rounded-full border border-white/25 bg-black/50 px-4 text-sm font-bold'} style={film ? { ...filmPill, fontFamily: MAGIC_SERIF } : undefined} data-testid="chase-resume">
            飛びつづける
          </button>
        </div>
      )}
    </div>
  );
}

// ═══ 空のドライブインシアター ══════════════════════════════════════════════════════════════════════════════════════

function DriveIn({
  film = false,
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
  /** 火星の「映画みたい」ためし: one painted scene with the screen in it, a credit, glass-and-gold controls */
  film?: boolean;
}) {
  const n = films.length;
  const [cur, setCur] = useState(0);
  const [card, setCard] = useState<{ k: number; idx: number; out: boolean } | null>(null);
  const [wide, setWide] = useState(false);
  const vidBox = useRef<HTMLDivElement | null>(null);
  const wordsRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const st = useRef({ cur: 0, next: 0, turn: DIGEST_S, start: 0, saidAt: 0, beatOn: false, fading: false, ducked: null as boolean | null, last: 0 });
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  // client 2026-12-08 (雰囲気を上げる): dust in the projector's light, the beams and the deck light on the beat, sparks
  // from the rider whose film is on (stage/Motes; driven by this view's one loop)
  const rootRef = useRef<HTMLDivElement | null>(null);
  const motesCv = useRef<HTMLCanvasElement | null>(null);
  const motes = useRef<Motes | null>(null);
  const beamsRef = useRef<HTMLImageElement | null>(null);
  const deckRef = useRef<HTMLDivElement | null>(null);
  const coneRef = useRef<HTMLDivElement | null>(null);
  const fx = useRef({ bar: -1, colour: '' });
  useEffect(() => {
    const cv = motesCv.current;
    if (!cv) return;
    motes.current = new Motes(cv, { count: 40, colours: ['#ffd9a8', '#ff9fd0', '#b9a8ff'], area: [0.05, 0.08, 0.95, 0.9], rise: 7, size: [1, 2.6] });
    const on = () => motes.current?.resize(window.innerWidth, window.innerHeight);
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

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
      s.fading = false;
      screen.show(films[idx], true);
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
    st.current.ducked = null;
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
      const pn = performance.now() / 1000;
      const dtF = Math.min(0.05, pn - (s.last || pn));
      screen.tick(dtF);
      s.last = pn;
      const now = clock();
      // the atmosphere: the beat's pulse (its clock when it plays, a calm 90 bpm otherwise)
      {
        const c = audioCtx();
        const pulse = s.beatOn && c ? beatPulse(c.currentTime, beat.t0, beat.beat.bpm) : beatPulse(pn, 0, 90, 4) * 0.5;
        const flick = 0.85 + Math.sin(pn * 23) * 0.06 + Math.sin(pn * 7.3) * 0.09;
        if (beamsRef.current) beamsRef.current.style.opacity = (0.42 + pulse * 0.33).toFixed(3);
        if (deckRef.current) deckRef.current.style.opacity = (0.7 + pulse * 0.3).toFixed(3);
        if (coneRef.current) coneRef.current.style.opacity = ((0.55 + pulse * 0.25) * flick).toFixed(3);
        if (rootRef.current) rootRef.current.style.setProperty('--mp', pulse.toFixed(3));
        const m = motes.current;
        if (m) {
          const f = films[s.cur];
          const hex = f ? colourOf(f.person.id, f.work) : '';
          if (hex && hex !== fx.current.colour) {
            fx.current.colour = hex;
            m.setColours(['#ffd9a8', hex, '#b9a8ff']);
          }
          // sparks from the rider whose film is on, on each bar's first beat
          if (s.beatOn && c) {
            const bar = Math.floor((c.currentTime - beat.t0) / beat.bar);
            if (bar !== fx.current.bar) {
              fx.current.bar = bar;
              // the featured rider always stands front and centre (stageLot)
              if (f) m.burst(0.5 * window.innerWidth, 0.88 * window.innerHeight - 20, 7, pn, 50);
            }
          }
          m.frame(pn, dtF || 0.016, pulse);
        }
      }
      // the digest fades out just before its turn ends (the beat swells into the change), the next one fades in
      if (n > 1 && s.next > 0 && !s.fading && now >= s.next - 0.32) {
        s.fading = true;
        screen.sound(false);
      }
      // the beat stays under a digest while its sound is heard (both heard: the film on top), full in between
      const duck = screen.sounding;
      if (duck !== s.ducked) {
        s.ducked = duck;
        beat.to(duck ? 0.32 : 1, duck ? 0.15 : 0.3);
      }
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
    // audit 2026-12-07: not while the theater is open over the drive-in (Esc there closed the whole show, not the film)
    if (paused) return;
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
  }, [skip, onLeave, onTheater, films, paused]);
  // Bati: the film on the screen, ← → and the theater (the show's group)
  useShowBati({
    group: 'mars-show',
    planet: 'mars',
    mode: 'drive',
    label: '空のドライブインシアター',
    kind: 'watch',
    get now() {
      const f = films[st.current.cur];
      return f ? { title: (f.work.title || '').split('\n')[0], maker: f.person.name, makerId: f.person.id } : null;
    },
    next: () => skip(1),
    prev: () => skip(-1),
    open: () => {
      const f = films[st.current.cur];
      if (f) onTheater(f);
    },
  });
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
  // client 2026-12-08 (R59 on iPad): few riders — the maker whose film is on front and centre, big; four at most around
  const order = useMemo(() => films.map((x) => x.person.id), [films]);
  // the film look: fewer — the maker whose film is on and two more (the screen is the one hero)
  const lot = useMemo(() => stageLot(order, f?.person.id ?? order[0] ?? '', ownId, film ? 3 : 5), [order, f?.person.id, ownId, film]);
  const fc = colourOf(f.person.id, f.work);
  const title = (f.work.title || f.work.text || '').split('\n')[0];
  const box = MARS_SCREENS[SKY_SCREEN];
  // the floating screen: as big as the sky above the deck allows
  const frameW = wide ? 'min(66vw, 96vh)' : 'min(96vw, 64vh)';
  const screenTop = wide ? '8vh' : '13vh';
  const pic = theaterOf(f.work, f.person.name).pic ?? f.work.thumbUrl ?? null;
  const riders = (dim: (p: (typeof lot)[number], playing: boolean) => string | undefined) =>
    [...lot].reverse().map((p) => {
      const person = byId.get(p.id);
      const src = p.mine ? ownRider : shownRider(marsRiderPicture(p.id, person?.works[0] ?? null), marsColourOfWork(p.id, person?.works[0] ?? null));
      const size = `calc(${p.size} * min(100vw, 75vh))`;
      const playing = f.person.id === p.id;
      const hex = colourOf(p.id, person?.works[0] ?? null);
      return (
        <button
          key={p.id}
          type="button"
          className="mdPark pointer-events-auto absolute"
          style={{ left: `calc(${p.x * 100}% - ${size} / 2)`, top: `calc(${(0.47 + 0.41 * p.y) * 100}% - ${size} * 1.5)`, width: size, aspectRatio: '2 / 3', animation: `mdIn .6s ease-out both, mdPark 5s ease-in-out ${-(p.x * 7 + p.y * 3) % 5}s infinite`, zIndex: playing ? 6 : p.y > 0.6 ? 4 : 3, transition: 'left .7s cubic-bezier(.3,.9,.3,1), top .7s cubic-bezier(.3,.9,.3,1), width .7s cubic-bezier(.3,.9,.3,1), filter .7s', filter: dim(p, playing) }}
          onClick={() => {
            const i = films.findIndex((x) => x.person.id === p.id);
            if (i >= 0) show(i);
          }}
          aria-label={person?.name ?? 'あなた'}
          data-cut-focus=""
          data-testid="drive-disc"
          data-mine={p.mine ? '1' : undefined}
        >
          <i className="absolute inset-x-[12%] bottom-[2%] block h-[10%] rounded-[50%]" style={{ background: `radial-gradient(closest-side, ${tint(hex, playing ? 0.95 : 0.5)}, transparent)`, transform: playing ? 'scale(calc(1 + var(--mp, 0) * 0.35))' : undefined }} />
          <img src={lightPicture(src, !p.mine)} alt="" draggable={false} className="relative block h-full w-full object-contain" style={{ opacity: 1, transform: playing ? 'translateY(calc(var(--mp, 0) * -7px)) scale(calc(1 + var(--mp, 0) * 0.03))' : undefined, transformOrigin: '50% 90%' }} />
        </button>
      );
    });
  if (film) {
    const fbox = wide ? MARS_FILM_SCREEN.driveWide : MARS_FILM_SCREEN.drive;
    const loop = wide ? MARS_FILM_LOOP.driveWide : MARS_FILM_LOOP.drive;
    const spots = wide ? MARS_FILM_SPOTS.driveWide : MARS_FILM_SPOTS.drive;
    // a narrow phone sees only the middle of the picture (cover): a rider whose seat is cut off by the edge stays out
    const sz = wide ? MARS_FILM_SIZE.driveWide : MARS_FILM_SIZE.drive;
    const seen = typeof window === 'undefined' ? 1 : Math.min(1, window.innerWidth / window.innerHeight / (sz[0] / sz[1]));
    const inView = (k: number) => {
      const [x, , h] = spots[k];
      const half = (h * (2 / 3) * (sz[1] / sz[0])) / 2;
      return x - half * 0.6 >= (1 - seen) / 2 && x + half * 0.6 <= 1 - (1 - seen) / 2;
    };
    return (
      <div ref={rootRef} className="absolute inset-0" onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => (swipe.current = null)} data-testid="show-drive" data-now={f.work.id} data-film="1">
        <FilmStage src={wide ? MARS_FILM_PIC.driveWide : MARS_FILM_PIC.drive} loop={loop} mask={wide ? null : MARS_FILM_LOOP.driveMask} size={wide ? MARS_FILM_SIZE.driveWide : MARS_FILM_SIZE.drive} pos={[0.5, 0.42]} testId="film-stage">
          {/* the painted screen, its film on it: the video sits exactly on the picture's screen */}
          <button
            type="button"
            className="absolute overflow-hidden bg-black"
            style={{ left: `${fbox[0] * 100}%`, top: `${fbox[1] * 100}%`, width: `${fbox[2] * 100}%`, height: `${fbox[3] * 100}%`, boxShadow: `0 0 60px ${tint(fc, 0.35)}, 0 0 140px ${tint(fc, 0.18)}` }}
            onClick={() => onTheater(f)}
            aria-label={`${title || f.person.name}をシアターで観る`}
            data-cut-focus=""
            data-testid="drive-screen"
          >
            {pic && <img src={pic} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />}
            <div ref={vidBox} className="absolute inset-0" />
            {/* the projector's light on the cloth: a soft hot spot and the edges falling off */}
            <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse 70% 80% at 50% 55%, rgba(255,240,215,.10), transparent 70%)', boxShadow: 'inset 0 0 30px rgba(0,0,0,.55)', mixBlendMode: 'screen' }} />
          </button>
          {/* the riders on the painted hover seats (the maker whose film is on front and centre), moving with the scene */}
          {lot.slice(0, spots.length).map((p, k) => {
            // both sides or neither (a balanced frame: on a narrow phone the maker stands alone, the one hero)
            if (k > 0 && !(inView(1) && inView(2))) return null;
            const person = byId.get(p.id);
            const src = p.mine ? ownRider : shownRider(marsRiderPicture(p.id, person?.works[0] ?? null), marsColourOfWork(p.id, person?.works[0] ?? null));
            const playing = f.person.id === p.id;
            const hex = colourOf(p.id, person?.works[0] ?? null);
            const [x, y, h] = spots[k];
            return (
              <div key={p.id} className="absolute" style={{ left: `${x * 100}%`, top: `${y * 100}%`, height: `${h * 100}%`, aspectRatio: '2 / 3', transform: 'translate(-50%, -100%)', zIndex: playing ? 3 : 2 }}>
                <button
                  type="button"
                  className="mdPark relative block h-full w-full"
                  style={{ animation: `mdIn .6s ease-out both, mdPark 5s ease-in-out ${-k * 1.7}s infinite`, filter: playing ? `drop-shadow(0 0 14px ${tint(fc, 0.5)})` : 'brightness(.66) saturate(.85)' }}
                  onClick={() => {
                    const i = films.findIndex((x) => x.person.id === p.id);
                    if (i >= 0) show(i);
                  }}
                  aria-label={person?.name ?? 'あなた'}
                  data-cut-focus=""
                  data-testid="drive-disc"
                  data-mine={p.mine ? '1' : undefined}
                >
                  <i className="absolute inset-x-[8%] bottom-[-3%] block h-[9%] rounded-[50%]" style={{ background: `radial-gradient(closest-side, ${tint(playing ? hex : FILM_GOLD, playing ? 0.75 : 0.35)}, transparent)`, transform: playing ? 'scale(calc(1 + var(--mp, 0) * 0.3))' : undefined }} />
                  <img src={lightPicture(src, !p.mine)} alt="" draggable={false} className="relative block h-full w-full object-contain object-bottom" style={{ transform: playing ? 'translateY(calc(var(--mp, 0) * -6px))' : undefined, transformOrigin: '50% 90%' }} />
                </button>
              </div>
            );
          })}
          {/* the credit under the screen, in place of the marquee */}
          <div className="pointer-events-none absolute inset-x-0" style={{ top: `calc(${(fbox[1] + fbox[3]) * 100}% + 1.6vh)` }}>
            <FilmCredit key={f.work.id} title={title} name={f.person.name} colour={fc} testId="drive-marquee" />
          </div>
        </FilmStage>
        <FilmLight colour={fc} from={[50, wide ? 30 : 26]} pulseVar />
        <canvas ref={motesCv} className="pointer-events-none absolute inset-0 h-full w-full" style={{ mixBlendMode: 'screen' }} aria-hidden data-testid="drive-motes" />
        {/* the controls: a gold hairline for the film's turn, glass, drawn icons */}
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 px-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + max(3.2vh, 26px) + 8px)', zIndex: 8 }}>
          <div className="relative h-px w-full max-w-[480px]" style={{ background: 'rgba(233,201,138,.22)' }}>
            <div ref={barRef} className="absolute inset-0 origin-left" style={{ background: `linear-gradient(to right, ${tint(FILM_GOLD, 0.4)}, ${FILM_GOLD})`, transform: 'scaleX(0)', boxShadow: `0 0 8px ${tint(FILM_GOLD, 0.7)}` }} />
          </div>
          <div className="flex w-full max-w-[480px] items-center justify-between gap-3" style={{ zoom: Math.min(1.25, ov) }}>
            <button type="button" onClick={() => skip(-1)} disabled={n < 2} aria-label="まえの映像" className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full disabled:opacity-30" style={filmGlass} data-testid="drive-prev">
              <FilmIcon name="prev" />
            </button>
            <button type="button" onClick={() => onTheater(f)} className="flex min-h-[48px] min-w-0 flex-1 items-center justify-center gap-2 truncate rounded-full px-4 text-[13px] tracking-[0.24em]" style={{ ...filmPill, borderColor: tint(FILM_GOLD, 0.7), fontFamily: MAGIC_SERIF }} data-testid="drive-theater">
              <FilmIcon name="play" size={14} />
              シアターで観る
            </button>
            <button type="button" onClick={() => skip(1)} disabled={n < 2} aria-label="つぎの映像" className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full disabled:opacity-30" style={filmGlass} data-testid="drive-next">
              <FilmIcon name="next" />
            </button>
          </div>
        </div>
        <style>{DRIVE_CSS}</style>
      </div>
    );
  }
  return (
    <div ref={rootRef} className="absolute inset-0" onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => (swipe.current = null)} data-testid="show-drive" data-now={f.work.id}>
      <img src={wide ? MARS_SHOW_PIC.driveWide : MARS_SHOW_PIC.drive} alt="" aria-hidden draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-cover" style={{ objectPosition: '50% 70%' }} />
      <img ref={beamsRef} src={MARS_SHOW_PIC.beams} alt="" aria-hidden draggable={false} className="mdBeams pointer-events-none absolute inset-x-0 bottom-0 h-[85%] w-full object-cover" />
      {/* the screen's light on the deck, in the maker's colour */}
      <div ref={deckRef} className="pointer-events-none absolute inset-x-0 bottom-0 transition-[background] duration-1000" style={{ height: '55%', background: `radial-gradient(ellipse 60% 55% at 50% 15%, ${tint(fc, 0.3)} 0%, transparent 70%)` }} aria-hidden />
      {/* the projector's light: a cone from the deck up to the floating screen, flickering like film */}
      <div
        ref={coneRef}
        className="pointer-events-none absolute inset-0"
        style={{
          background: `linear-gradient(to top, ${tint(fc, 0.28)} 0%, rgba(255,240,220,.12) 45%, rgba(255,240,220,.05) 80%, transparent 100%)`,
          clipPath: wide ? 'polygon(48% 96%, 52% 96%, 80% 30%, 20% 30%)' : 'polygon(47% 96%, 53% 96%, 96% 36%, 4% 36%)',
          opacity: 0.6,
        }}
        aria-hidden
      />
      <canvas ref={motesCv} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden data-testid="drive-motes" />

      {/* the floating screen */}
      <div className="mdFloat absolute left-1/2" style={{ top: screenTop, width: frameW, transform: 'translateX(-50%)', zIndex: 4 }}>
        <div className="relative w-full" style={{ aspectRatio: SKY_SCREEN_RATIO }}>
          <button
            type="button"
            className="absolute overflow-hidden bg-black"
            style={{ left: `${box[0] * 100}%`, top: `${box[1] * 100}%`, width: `${box[2] * 100}%`, height: `${box[3] * 100}%` }}
            onClick={() => onTheater(f)}
            aria-label={`${title || f.person.name}をシアターで観る`}
            data-cut-focus=""
            data-testid="drive-screen"
          >
            {pic && <img src={pic} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />}
            <div ref={vidBox} className="absolute inset-0" />
            <div className="pointer-events-none absolute inset-0" style={{ boxShadow: `inset 0 0 40px ${tint(fc, 0.45)}` }} />
          </button>
          <img src={MARS_SHOW_PIC.screen} alt="" aria-hidden draggable={false} className="pointer-events-none absolute inset-0 h-full w-full" />
        </div>
        {/* the marquee */}
        <div className="mx-auto mt-1 flex w-[86%] items-center gap-2 overflow-hidden rounded-full border px-3 py-1 transition-opacity duration-300" style={{ borderColor: tint(fc, 0.8), background: 'rgba(14,4,26,.72)', boxShadow: `0 0 16px ${tint(fc, 0.45)}`, zoom: Math.min(1.3, ov), opacity: card && !card.out ? 0 : 1 }} data-testid="drive-marquee">
          <span className="shrink-0 text-[10px] font-black tracking-[0.2em]" style={{ color: fc }}>
            NOW
          </span>
          {/* quality pass 2026-12-08: the title stands still and whole (the scrolling ticker cut it mid-word and ran
              empty half the time) — a long title ends in …, the maker's name always shows; a neon glow breathes on it */}
          <div key={f.work.id} className="mdMarquee flex min-w-0 flex-1 items-baseline justify-center gap-1.5 whitespace-nowrap text-sm font-black" style={{ ['--mdg' as string]: tint(fc, 0.9) } as React.CSSProperties}>
            <span className="min-w-0 truncate">{title || '　'}</span>
            <span className="shrink-0 text-[0.82em] opacity-85" style={{ color: fc }}>・ {f.person.name}</span>
          </div>
        </div>
      </div>

      {/* the riders (client 2026-12-08): the featured maker front and centre, big; a few others smaller and further back */}
      <div className="pointer-events-none absolute inset-0">
        {riders((p, playing) => (playing ? undefined : `brightness(${p.y > 0.6 ? 0.92 : 0.78})`))}
      </div>
      <img src={MARS_SHOW_PIC.deckFront} alt="" aria-hidden draggable={false} className="pointer-events-none absolute inset-x-0 bottom-0 w-full object-cover object-top" style={{ zIndex: 5, maxHeight: '17vh' }} />

      {card && (
        <AnimeCutIn
          key={card.k}
          out={card.out}
          name={films[card.idx].person.name}
          face={films[card.idx].person.chibi ?? shownRider(riderOf(films[card.idx]), marsColourOfWork(films[card.idx].person.id, films[card.idx].work))}
          colour={colourOf(films[card.idx].person.id, films[card.idx].work)}
          words={(films[card.idx].work.title || films[card.idx].work.text || '').split('\n')[0]}
          wordsKey={String(card.k)}
          wordsRef={wordsRef}
          zoom={ov * 0.78}
          // client 2026-12-08 (it hid the riders): a wide screen has sky beside the screen — the band sits there, left of
          // it; upright, under the screen, and the shared rule moves it into the sky above or the gap over the riders
          style={
            wide
              ? { top: `max(calc(${screenTop} + 2vh), calc(env(safe-area-inset-top) + 58px))`, left: 0, right: `calc(50% + ${frameW} / 2 + 1vw)`, height: `clamp(96px, calc(${frameW} * ${(1 / SKY_SCREEN_ASPECT).toFixed(4)} * 0.7), 220px)`, zIndex: 7 }
              : { top: `calc(${screenTop} + ${frameW} * ${(1 / SKY_SCREEN_ASPECT).toFixed(4)} - 2vh)`, left: `calc(50% - ${frameW} / 2)`, right: `calc(50% - ${frameW} / 2)`, height: 'clamp(104px, 19vh, 180px)', zIndex: 7 }
          }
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
.mdFloat{animation:mdFloat 7s ease-in-out infinite;will-change:translate}
@keyframes mdFloat{0%,100%{translate:0 0}50%{translate:0 -10px}}
.mdBeams{opacity:.55}
.mdPark{animation:mdPark 5s ease-in-out infinite}
@keyframes mdPark{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
@keyframes mdIn{from{opacity:0}to{opacity:1}}
.mdMarquee{animation:mdMarqueeIn .45s ease-out both,mdGlow 2.4s ease-in-out .45s infinite}
@keyframes mdMarqueeIn{from{opacity:0;letter-spacing:.3em}to{opacity:1;letter-spacing:0}}
@keyframes mdGlow{0%,100%{text-shadow:0 0 8px var(--mdg)}50%{text-shadow:0 0 16px var(--mdg),0 0 2px #fff}}
@media (prefers-reduced-motion: reduce){.mdFloat,.mdPark,.mdMarquee{animation:none!important}}
`;
