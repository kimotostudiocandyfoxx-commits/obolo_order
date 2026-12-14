'use client';

import { ShowBack, ShowTitle, ShowTilt } from './stage/ShowBack';
import { ShowLoading } from './stage/ShowLoading';
import { storyPlay } from '@/lib/onboarding/storyPlay';
import { scaled } from '@/lib/player/spriteCache';
import { TIERS, adaptiveQuality } from '@/lib/player/adaptiveQuality';
import { takeArmedDeck, type ShowAuto } from '@/lib/player/showStart';
import type { HomeWork, PlanetSongView } from '@obolo/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { useShowBati } from '@/lib/bati/showBati';
import { SfxVolumeButton } from '@/components/player/controls/SfxVolumeButton';
import { audioCtx } from '@/lib/onboarding/audio';
import { buzz } from '@/lib/player/haptics';
import { hookOf, HOOK_S, knownHook } from '@/lib/player/mercuryHook';
import {
  BOAT_SIZE,
  CROSSFADE_S,
  DOCK_S,
  HOOK_FAR,
  ISLE_SIZE,
  LIGHTHOUSE,
  MERCURY_SHOW_MODES,
  SHOW_PIC,
  TITLE_S,
  crossAt,
  dockTimer,
  dragSteer,
  hookGain,
  keepOffIsles,
  layIsles,
  loadLater,
  nearestIsle,
  paradeStep,
  seaRadius,
  showSongs,
  stepBoat,
  toggleLater,
  type Boat,
  type MercuryShowMode,
  type ShowIsle,
  type ShowSong,
} from '@/lib/player/mercuryShow';
import { radio } from '@/lib/player/radio';
import { miniLookOf, sceneOf, type MiniLook, type SceneLook } from '@/lib/player/ship';
import { SongDeck } from '@/lib/player/songDeck';
import { TiltSteer, screenAngleNow } from '@/lib/player/tilt';
import { lookOfMe, type HomePerson } from '@/lib/planetTemplate/people';
import { getApi } from '@/lib/api';
import { holdMusic, playSample, playSfx } from '@/lib/planetTemplate/sfx';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import { loadDecoded } from './RaceView';
import { AnimeCutIn, Warp, useStageScale, warpFromEl, type WarpFrom } from './stage';
import { useSkyJump } from './stage/SkyJump';
import { ParadeFx, type BoatNow } from './mercuryParadeFx';
import { SHIP_HALF, SHIP_WL, SHIP_X, SceneGL, ShipFx, probeImage, sceneBox, type Probe, type SceneBox, type Spot } from './paradeScene';
import { VinylDisc } from './VinylDisc';
import { EmptyState } from './stage/EmptyState';
import { BrushUi, InkButton, InkIconButton, panelMask } from '@/components/brushui';
import { BRUSH_FACE } from '@/lib/brushui/tokens';

/**
 * Mercury's ショー (client 2026-12-07) — opened from 〔ショー〕 next to ▶ on the Mercury home and on your own island:
 *
 *  - 船のパレード (watch): a night harbour; the DJ boats (each member's own home mini) sail in one at a time, each song
 *    plays in full, the next boat comes in over an 8 s DJ cross (lib/player/songDeck); the anime cut-in shows who it
 *    is with the title popping in word by word. ←/→ (or swipe, ⏮ ⏭) to skip; a tap on the boat opens their island.
 *  - 島めぐり (play): your own boat on the sea map (drag towards your finger, arrows, or tilt — the shared TiltSteer);
 *    the islands are the members (three shared island bases, their mini moored at the pier, their name); near one, its
 *    hook (lib/player/mercuryHook) fades in by distance; docking (slow, by the pier) or a tap opens their island. The
 *    lighthouse sweeps, gulls circle, the currents drift you, and ♡ あとで聞く keeps songs for later on this device.
 *
 * Drawing: the parade is DOM moved by transforms from one frame loop (no React per frame); 島めぐり is one 2D canvas
 * with its pictures decoded first and the name tags / glows pre-rendered, a pixel budget, and no ctx.filter.
 */

export interface MercuryShowOwn {
  id: string;
  name: string;
  works: HomeWork[];
}

type Phase = 'pick' | 'parade' | 'hop';

const isDeviceOrientation = () => typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
const hoverMouse = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
const MERCURY = '#7fe3ff';

/** the song views, loaded once per work for the whole show */
function useSongs(load: (w: HomeWork) => Promise<PlanetSongView | null>) {
  const cache = useRef(new Map<string, Promise<PlanetSongView | null>>());
  return useCallback(
    (w: HomeWork) => {
      let p = cache.current.get(w.id);
      if (!p) {
        p = load(w).catch(() => null);
        cache.current.set(w.id, p);
      }
      return p;
    },
    [load],
  );
}

export function MercuryShow({
  people,
  own,
  load,
  onOpenPerson,
  onClose,
  auto,
}: {
  people: HomePerson[];
  own: MercuryShowOwn | null;
  load: (w: HomeWork) => Promise<PlanetSongView | null>;
  /** open a member's island (the show has closed itself first) */
  onOpenPerson: (id: string) => void;
  onClose: () => void;
  /** client 2026-12-08: started from the beach chair (watch) or the boat (play) — no picker */
  auto?: ShowAuto;
}) {
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<Phase>('pick');
  const [mode, setMode] = useState<MercuryShowMode>(auto === 'play' ? 'hop' : 'parade');
  const [tilt, setTilt] = useState(false);
  const [warp, setWarp] = useState<{ from: WarpFrom | null; picture: string; colour: string } | null>(null);
  const deck = useRef<SongDeck | null>(null);
  // client 2026-12-08 (上空ジャンプ): a magic circle opens under the boat and it flies on magic wings; landed on a continent,
  // its people's songs come first
  // carries on after landing in one go (the song playing goes on; the new continent's islands are around you)
  const jump = useSkyJump({ planet: 'mercury', active: mounted && phase === 'hop' && !warp, people, continues: true, tilt });
  const songs = useMemo(() => showSongs(jump.people), [jump.people]);
  const songOf = useSongs(load);
  const stageK = useStageScale();
  const ov = Math.min(1.6, stageK);

  useEffect(() => {
    setMounted(true);
    document.body.dataset.raceCover = '1';
    radio.stop();
    const release = holdMusic(0);
    return () => {
      delete document.body.dataset.raceCover;
      release();
      deck.current?.stop(0.4);
      deck.current = null;
    };
  }, []);

  const leave = useCallback(() => {
    playSample('tap');
    onClose();
  }, [onClose]);

  // a member's island: the shared warp dives in from their boat, then the show hands over to the island
  const openIsland = useCallback(
    (id: string, el: Element | null, look: MiniLook | null) => {
      if (warp) return;
      playSample('warp');
      buzz('land');
      deck.current?.stop(0.7);
      setWarp({ from: warpFromEl(el), picture: look?.src ?? '', colour: look?.colour ?? MERCURY });
      setTimeout(() => {
        onClose();
        onOpenPerson(id);
      }, 900);
    },
    [warp, onClose, onOpenPerson],
  );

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
    // inside the tap: both song lanes are unlocked here, so later songs may start by themselves (iPhone)
    deck.current ??= takeArmedDeck() ?? new SongDeck();
    deck.current.prime();
    playSample('confirm');
    setPhase(mode);
  };

  useEffect(() => {
    // audit 2026-12-07: Esc leaves the show from any screen, as ← does (not while a work is open over it: that closes first)
    // (the parade has its own keys, Esc among them)
    if (phase === 'parade') return;
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') leave();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [phase, leave]);

  // client 2026-12-08: Bati over the show (the songs are the members' own: the mood changes the look, not the song)
  useShowBati(mounted && !warp ? { group: 'mercury-show', planet: 'mercury', mode: phase, label: phase === 'pick' ? 'ショー' : (MERCURY_SHOW_MODES.find((m) => m.id === phase)?.label ?? ''), kind: phase === 'hop' ? 'play' : 'watch', close: leave, batiLift: phase === 'parade' ? 110 : 120 } : null);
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
  return createPortal(
    <BrushUi planet="mercury">
    <div className="fixed inset-0 z-[1002] overflow-hidden bg-[#030817] text-white select-none" style={{ fontFamily: MAGIC_ROUND, touchAction: 'none' }} data-testid="mercury-show" data-phase={phase}>
      {phase === 'parade' && deck.current && <ParadeView songs={songs} deck={deck.current} songOf={songOf} ov={ov} onOpen={openIsland} onLeave={leave} />}
      {phase === 'hop' && !jump.away && deck.current && <IslandHop key={jump.rideKey} paused={jump.busy} songs={songs} own={own} deck={deck.current} songOf={songOf} ov={ov} tilt={tilt} onOpen={openIsland} />}
      {jump.node}

      {/* top bar */}
      <div className="absolute left-0 right-0 flex items-center justify-between gap-2 px-3" style={{ top: 'calc(env(safe-area-inset-top) + 10px)', zIndex: 8 }}>
        <ShowBack onClick={leave} testId="show-back" />
        <ShowTitle>
          <span className="hidden sm:inline">水星のショー ・ </span>
          {phase === 'pick' ? 'ショー' : MERCURY_SHOW_MODES.find((m) => m.id === phase)?.label}
        </ShowTitle>
        <div className="flex items-center gap-2">
          {phase === 'hop' && isDeviceOrientation() && !hoverMouse() && (
            <ShowTilt on={tilt} onPress={() => void askTilt()} />
          )}
          <SfxVolumeButton />
        </div>
      </div>

      {phase === 'pick' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center overflow-y-auto px-5 py-16 text-center" style={{ zIndex: 6 }} data-testid="show-pick">
          <img src={SHOW_PIC.harbourWide} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-45" draggable={false} />
          <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 40%, rgba(3,8,23,.25) 0%, rgba(3,8,23,.88) 80%)' }} />
          <div style={{ zoom: ov }} className="relative flex w-full max-w-[560px] flex-col items-center gap-4">
            {/* stage 2 (水星): the brush title, no glow */}
            <div className="text-[clamp(26px,7vw,44px)] tracking-[0.12em]" style={{ fontFamily: BRUSH_FACE, color: 'var(--bu-text)', WebkitTextStroke: '0.03em currentColor', textShadow: '0 2px 0 rgba(3,8,23,.55)' }}>
              水星のショー
            </div>
            <div className="text-sm text-white/80">夜の海で、みんなの曲を楽しもう</div>
            <div className="grid w-full grid-cols-2 gap-2" role="radiogroup" aria-label="あそびかた">
              {MERCURY_SHOW_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={mode === m.id}
                  onClick={() => (playSample('tap'), setMode(m.id))}
                  className="bu-press relative flex min-h-[176px] flex-col overflow-hidden text-left"
                  style={{ ...panelMask(`show-mode-${m.id}`), background: mode === m.id ? 'var(--bu-ink-lift)' : 'var(--bu-ink)', outline: 'none', transform: mode === m.id ? 'translateY(-2px)' : undefined, transition: 'transform .2s, background .2s' }}
                  data-testid={`show-mode-${m.id}`}
                >
                  <div className="relative h-[72px] w-full overflow-hidden">
                    <img src={m.id === 'parade' ? SHOW_PIC.harbourWide : SHOW_PIC.sea} alt="" aria-hidden className="h-full w-full object-cover" draggable={false} style={{ objectPosition: '50% 80%' }} />
                    {m.id === 'hop' && <img src={SHOW_PIC.isle.c} alt="" aria-hidden className="absolute left-1/2 top-1/2 h-[120%] -translate-x-1/2 -translate-y-1/2" draggable={false} />}
                  </div>
                  <div className="p-3">
                    {/* the chosen one: a stroke of Mercury's light under its name (no glowing frame) */}
                    <div className="relative inline-block text-[17px]" style={{ fontFamily: BRUSH_FACE, color: 'var(--bu-text)' }}>
                      {mode === m.id && <span aria-hidden className="absolute -inset-x-2 bottom-0 h-[0.42em]" style={{ ...panelMask(`show-mode-u-${m.id}`), background: 'var(--bu-light)', opacity: 0.55 }} />}
                      <span className="relative">{m.label}</span>
                    </div>
                    <div className="text-[11px] font-bold text-white/60">{m.sub}</div>
                    <div className="mt-1 text-[12px] leading-snug text-white/75">{m.blurb}</div>
                  </div>
                </button>
              ))}
            </div>
            <InkButton size="lg" breathe onClick={start} disabled={!songs.length} className="mt-2 w-full max-w-[320px]" data-testid="show-go">
              スタート
            </InkButton>
            {!songs.length && <EmptyState planet="mercury" compact />}
            {mode === 'hop' && isDeviceOrientation() && !hoverMouse() && (
              <InkButton variant="secondary" size="sm" onClick={() => void askTilt()} data-testid="show-tilt-pick">
                {tilt ? 'かたむけ操作：オン' : 'かたむけて操作する'}
              </InkButton>
            )}
          </div>
        </div>
      )}

      {warp && <Warp dir="in" ms={900} from={warp.from} picture={warp.picture || null} glow={warp.colour} shape="record" anchor={0.62} testId="show-warp" />}
    </div>
    </BrushUi>,
    document.body,
  );
}

// ═══ 船のパレード ═══════════════════════════════════════════════════════════════════════════════════════════════

/** a member's ship scene, loaded once; `cors`: WebGL may paint it (else it is shown as a plain picture) */
interface ScenePic {
  img: HTMLImageElement | null;
  cors: boolean;
  probe: Probe | null;
}

function loadScene(src: string): Promise<ScenePic> {
  return new Promise((done) => {
    const i = new Image();
    i.crossOrigin = 'anonymous';
    i.onload = () => {
      const dec = typeof i.decode === 'function' ? i.decode() : Promise.resolve();
      void dec
        .catch(() => undefined)
        .then(() => done({ img: i.naturalWidth ? i : null, cors: !!i.naturalWidth, probe: i.naturalWidth ? probeImage(i) : null }));
    };
    // a picture from another host without CORS: shown, not painted
    i.onerror = () => void loadDecoded(src).then((img) => done({ img, cors: false, probe: null }));
    i.src = src.replace(/#.*$/, '');
  });
}

/** the scenes' moon when a picture can't be read (most of them hang it here) */
const SCENE_MOON = { x: 0.8, y: 0.09, r: 0.05 };
/** the ship's lights when a picture can't be read: the deck lanterns of most designs */
const SCENE_SPOTS: Spot[] = [
  { x: 0.5, y: 0.2, c: [255, 220, 160], top: true },
  { x: 0.36, y: 0.33, c: [255, 210, 150], top: true },
  { x: 0.64, y: 0.33, c: [255, 210, 150], top: true },
  { x: 0.28, y: 0.52, c: [255, 200, 140], top: false },
  { x: 0.72, y: 0.52, c: [255, 200, 140], top: false },
  { x: 0.5, y: 0.6, c: [255, 230, 190], top: false },
];

const hexRgb = (hex: string): [number, number, number] => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [127, 227, 255];
  const v = parseInt(m[1], 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
const easeOut = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const easeInOut = (x: number) => {
  const k = Math.min(1, Math.max(0, x));
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
};

/**
 * 船のパレード v2 (client 2026-12-08: 「船が幻想的じゃない…もっとでかい…GPTで生成した船…動きが少ない」): each member's
 * own big ship scene (sceneOf — the painted night sea with their ship, them DJing on deck) fills the screen and lives:
 * the ship rocks on the swell, the sea and its reflections ripple, the aurora sways and lifts with the music, the
 * lanterns flicker and flare on the beat (paradeScene SceneGL); glints, magic from the mast tips and bow spray on top
 * (ShipFx); the night's light around it (mercuryParadeFx: aurora breath, the moon's halo and road, motes, sky lanterns,
 * the light path, petals). The camera pushes in as a ship arrives and sways with the song; the next ship comes through a
 * wipe of mist and light while the old one sails off past us. After the cut-in, their record rises from the deck and
 * floats spinning above the ship (the song player's look). Wide screens: the scene stands in the middle, fading into the
 * harbour at its sides.
 */
function ParadeView({
  songs,
  deck,
  songOf,
  ov,
  onOpen,
  onLeave,
}: {
  songs: ShowSong[];
  deck: SongDeck;
  songOf: (w: HomeWork) => Promise<PlanetSongView | null>;
  ov: number;
  onOpen: (id: string, el: Element | null, look: MiniLook | null) => void;
  onLeave: () => void;
}) {
  const n = songs.length;
  const looks = useMemo(() => songs.map((s) => miniLookOf(s.person.id, s.work.author, s.work)), [songs]);
  const scenes = useMemo<SceneLook[]>(() => songs.map((s) => sceneOf(s.person.id, s.work.author, s.work)), [songs]);
  const colourOf = useCallback((i: number) => scenes[i]?.glow || looks[i]?.colour || '#7fe3ff', [scenes, looks]);
  const [card, setCard] = useState<{ k: number; idx: number; title: string; out: boolean } | null>(null);
  const [cur, setCur] = useState(0);
  const [lyric, setLyric] = useState('');
  const [dims, setDims] = useState({ W: 390, H: 844, wide: false });
  /** the record risen above the ship (after the cut-in) */
  const [disc, setDisc] = useState<{ k: number; idx: number; art: string | null } | null>(null);
  /** a scene WebGL can't paint (or no WebGL at all): shown as a picture under the painted one */
  const [flat, setFlat] = useState<{ k: number; src: string } | null>(null);
  const wordsRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const discRef = useRef<HTMLDivElement | null>(null);
  const flatRef = useRef<HTMLImageElement | null>(null);
  const st = useRef({
    cur: 0,
    crossing: false,
    token: 0,
    titleAt: 0,
    view: null as PlanetSongView | null,
    lyric: -1,
    sceneAt: -100,
    mixAt: -100,
    mixDur: 1.3,
    camK: 1,
    prevK: 1,
    started: false,
  });
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneCv = useRef<HTMLCanvasElement | null>(null);
  const glowCv = useRef<HTMLCanvasElement | null>(null);
  const backCv = useRef<HTMLCanvasElement | null>(null);
  const frontCv = useRef<HTMLCanvasElement | null>(null);
  const waitA = useRef<HTMLImageElement | null>(null);
  const waitB = useRef<HTMLImageElement | null>(null);
  const fxRef = useRef<ParadeFx | null>(null);
  const glRef = useRef<SceneGL | null>(null);
  const shipFx = useRef<ShipFx | null>(null);
  const boxRef = useRef<SceneBox>(sceneBox(390, 844, false));
  const wideRef = useRef(false);
  const probeRef = useRef<Probe | null>(null);
  const pics = useRef(new Map<number, Promise<ScenePic>>());
  const picOf = useCallback(
    (i: number) => {
      let p = pics.current.get(i);
      if (!p) {
        p = loadScene(scenes[i].src);
        pics.current.set(i, p);
      }
      return p;
    },
    [scenes],
  );

  /** the light's map of the current scene (its box, horizon and moon) */
  const fitFx = useCallback(() => {
    const fx = fxRef.current;
    if (!fx) return;
    const moon = probeRef.current?.moon ?? SCENE_MOON;
    fx.setScene({ pic: { w: 720, h: 1280, horizon: 0.53, moon }, posY: 0.5, box: boxRef.current, waitAt: wideRef.current ? [0.17, 0.83] : [0.06, 0.94] });
  }, []);

  useEffect(() => {
    const on = () => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const w = W > H * 1.05;
      setDims({ W, H, wide: w });
      wideRef.current = w;
      boxRef.current = sceneBox(W, H, w);
      const calm = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (sceneCv.current && !glRef.current) glRef.current = SceneGL.create(sceneCv.current);
      glRef.current?.resize(W, H);
      if (!shipFx.current) shipFx.current = new ShipFx(calm);
      const g = glowCv.current;
      const b = backCv.current;
      const f = frontCv.current;
      if (g && b && f) {
        if (!fxRef.current) {
          fxRef.current = new ParadeFx(g, b, f, calm);
          fxRef.current.setWaitingEls([waitA.current, waitB.current].filter((e): e is HTMLImageElement => !!e));
        }
        fitFx();
        fxRef.current.resize(b, f, W, H, w);
      }
    };
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [fitFx]);
  // (no loseContext on unmount: React dev mounts twice, and a lost context on the same canvas never comes back)
  useEffect(() => () => void (glRef.current = null), []);

  /** bring ship `idx` in: cross (the DJ mix near a song's end) or a quick change (a skip) */
  const bring = useCallback(
    async (idx: number, cross: boolean) => {
      const s = st.current;
      const my = ++s.token;
      s.cur = idx;
      s.crossing = cross;
      s.view = null;
      s.lyric = -1;
      setCur(idx);
      setLyric('');
      setDisc(null);
      setCard((c) => (c ? { ...c, out: true } : c));
      playSample(cross ? 'riser' : 'warp', 0.5);
      const pic = await picOf(idx);
      if (my !== s.token) return;
      const now = performance.now() / 1000;
      const gl = glRef.current;
      const painted = gl ? gl.push(pic.cors ? pic.img : null) : false;
      // a picture WebGL can't paint lies under the canvas (the old painted one fades off it)
      if (!painted) setFlat({ k: my, src: scenes[idx].src });
      else setTimeout(() => my === s.token && setFlat(null), (cross ? 2.8 : 1.5) * 1000);
      s.prevK = s.camK;
      s.mixAt = now;
      s.mixDur = cross ? 2.6 : 1.3;
      s.sceneAt = now;
      probeRef.current = pic.probe;
      fitFx();
      const colour = colourOf(idx);
      // (the light road and the lanterns once the new ship is mostly through the mist)
      fxRef.current?.arrive(now + s.mixDur * 0.6, colour);
      shipFx.current?.setScene(pic.probe?.spots.length ? pic.probe.spots : SCENE_SPOTS, hexRgb(colour), now);
      // the next two ships wait far out on the horizon: their own big ships (the scene pictures, cropped round the ship)
      void Promise.all([1, 2].filter((d) => d < n).map((d) => picOf(paradeStep(idx, d, n)).then((pc) => ({ img: pc.img, colour: colourOf(paradeStep(idx, d, n)) })))).then(
        (w) => my === s.token && fxRef.current?.setWaiting(w),
      );
      // the next scene and song are made ready while this one plays
      if (n > 1) void picOf(paradeStep(idx, 1, n));
      void songOf(songs[paradeStep(idx, 1, n)].work);
      const view = await songOf(songs[idx].work);
      if (my !== s.token) return;
      s.view = view;
      const url = view?.url || songs[idx].work.url;
      if (!url) return void setTimeout(() => my === s.token && void bring(paradeStep(idx, 1, n), false), 1200);
      if (deck.url) deck.cross(url, { fade: cross ? CROSSFADE_S : 1.4 });
      else deck.play(url, { fade: 0.6 });
      // the title card as the ship settles; then the record rises from the deck
      const wait = Math.max(0, s.mixDur * 0.7 - (performance.now() / 1000 - now));
      setTimeout(() => {
        if (my !== s.token) return;
        s.titleAt = performance.now() / 1000;
        playSample('pop', 0.6);
        setCard({ k: my, idx, title: view?.title || songs[idx].work.title || '', out: false });
        setTimeout(() => {
          if (my !== s.token) return;
          setCard((c) => (c && c.k === my ? { ...c, out: true } : c));
          setDisc({ k: my, idx, art: view?.art ?? null });
        }, TITLE_S * 1000);
      }, wait * 1000);
    },
    [deck, n, songOf, songs, picOf, scenes, colourOf, fitFx],
  );

  const skip = useCallback(
    (d: number) => {
      if (n < 2) return;
      playSample('tap');
      void bring(paradeStep(st.current.cur, d, n), false);
    },
    [bring, n],
  );

  // the first ship; a song that ends without a cross (its length unknown) brings the next one
  useEffect(() => {
    if (!n) return;
    // (once: the dev double-mount must not bring the first ship twice)
    if (!st.current.started) {
      st.current.started = true;
      void bring(0, false);
    }
    deck.onEnd = () => void bring(paradeStep(st.current.cur, 1, n), false);
    return () => {
      deck.onEnd = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the frame loop: the scene painted, the camera, the light, the title's words, the cross near a song's end
  useEffect(() => {
    let raf = 0;
    let lastT = performance.now() / 1000;
    // the shared adaptive quality (client 2026-12-08: 「旅の重くてカタカタする部分」): the scene's pixels and the ship's
    // effects step down while frames run slow, back up once they are easy
    const q = adaptiveQuality('mercury-parade', { maxPx: 2.0e6 });
    const calm = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const s = st.current;
      const now = performance.now() / 1000;
      const dt = Math.min(0.05, Math.max(0.001, now - lastT));
      lastT = now;
      const W = window.innerWidth;
      const H = window.innerHeight;
      const box = boxRef.current;
      const fx = fxRef.current;
      const beat = fx?.beat;
      const pulse = beat?.pulse ?? 0;
      const level = beat?.level ?? 0.35;
      const gl = glRef.current;
      if (!document.hidden && q.tick(now * 1000) && gl) {
        gl.resize(W, H, TIERS[q.tier]);
        if (shipFx.current) shipFx.current.lite = q.tier >= 2;
        fxRef.current?.setLite(q.tier >= 3);
      }
      // the swell under the ship: a long roll, a lift on the beat
      const bob = calm ? 0 : Math.sin(now * 1.25) * 0.0055 + Math.sin(now * 0.71 + 1) * 0.003 + pulse * 0.0035;
      const roll = calm ? 0 : Math.sin(now * 0.85) * 0.011 + Math.sin(now * 0.37 + 2) * 0.006;
      // the camera: pushes in as the ship arrives, breathes and sways with the song (chorus: more)
      const age = now - s.sceneAt;
      const k = calm ? 1.02 : 1 + 0.075 * easeOut(age / 7) + level * 0.035 + pulse * 0.005;
      s.camK = k;
      if (stageRef.current) {
        const cx = calm ? 0 : Math.sin(now * 0.19) * W * 0.012 * (0.4 + level);
        const cy = calm ? 0 : Math.sin(now * 0.13 + 1) * H * 0.006;
        // (no rotation of the whole stage: a turned layer of five full-screen pictures costs a phone too much; the ship rolls in the shader)
        stageRef.current.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) scale(${k.toFixed(4)})`;
      }
      // the change of ship: the new one through the mist while the old one sails off past us
      const mt = (now - s.mixAt) / s.mixDur;
      const mix = mt >= 1 ? 1 : calm ? Math.max(0, mt) : easeInOut(mt);
      const zB = (s.prevK / k) * (1 + (calm ? 0 : 0.24 * mix));
      gl?.draw({
        box,
        t: now,
        bob,
        roll,
        energy: level,
        pulse,
        mix,
        zB,
        panB: calm ? [0, 0] : [0.08 * mix, -0.015 * mix],
        feather: wideRef.current ? 0.16 : 0,
        calm,
      });
      if (flatRef.current) flatRef.current.style.transform = calm ? "" : `translate3d(0, ${(-bob * box.height * 0.6).toFixed(1)}px, 0)`;
      // a picture point on the rocking ship → the screen (the shader's map, inverted)
      const asp = box.width / box.height;
      const cosA = Math.cos(-roll);
      const sinA = Math.sin(-roll);
      const at = (fx2: number, fy2: number) => {
        const px = (fx2 - SHIP_X) * asp;
        const py = fy2 - bob - SHIP_WL;
        const rx = px * cosA - py * sinA;
        const ry = px * sinA + py * cosA;
        return { x: box.left + (rx / asp + SHIP_X) * box.width, y: box.top + (ry + SHIP_WL) * box.height };
      };
      const wl = at(SHIP_X, SHIP_WL);
      const boatNow: BoatNow = { x: wl.x, y: wl.y, w: SHIP_HALF * 2 * box.width, vx: 0 };
      fx?.frame(now, dt, deck.energy(), boatNow);
      const layer = fx?.backLayer;
      if (beat && layer) shipFx.current?.frame(layer.c, layer.dpr, now, dt, { pulse: beat.pulse, level: beat.level, hit: beat.hit }, at, box, Math.min(1, Math.max(0, (mix - 0.4) / 0.6)));
      // the record floats with the ship
      if (discRef.current) discRef.current.style.transform = `translate3d(0, ${(-bob * box.height - Math.sin(now * 0.9) * box.height * 0.004).toFixed(1)}px, 0)`;
      if (wordsRef.current) wordsRef.current.style.setProperty('--said', String(Math.min(1, (now - s.titleAt) / 1.8)));
      const d = deck.duration;
      const t = deck.time;
      if (barRef.current) barRef.current.style.transform = `scaleX(${d ? Math.min(1, t / d) : 0})`;
      // the words being sung
      const ly = s.view?.lyrics;
      if (ly?.length) {
        let kk = -1;
        for (let i = 0; i < ly.length && ly[i].t <= t + 0.1; i++) kk = i;
        if (kk !== s.lyric) {
          s.lyric = kk;
          setLyric(kk >= 0 ? ly[kk].text : '');
        }
      }
      const atX = crossAt(d ?? s.view?.seconds);
      if (n > 1 && atX != null && s.view && deck.url && t >= atX && now - s.sceneAt > 10) void bring(paradeStep(s.cur, 1, n), true);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      q.dispose();
    };
  }, [bring, deck, n]);

  // ←/→ skip, Esc leaves; a sideways swipe skips too
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') skip(1);
      else if (e.key === 'ArrowLeft') skip(-1);
      else if (e.key === 'Escape') onLeave();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [skip, onLeave]);

  // Bati: the ship sailing now (its song playing), ← → and its island (the show's group)
  useShowBati({
    group: 'mercury-show',
    planet: 'mercury',
    mode: 'parade',
    label: '船のパレード',
    kind: 'watch',
    get now() {
      const x = songs[st.current.cur];
      return x ? { title: (x.work.title || '').split('\n')[0], maker: x.person.name, makerId: x.person.id } : null;
    },
    next: () => skip(1),
    prev: () => skip(-1),
    open: () => {
      const x = songs[st.current.cur];
      if (x) onOpen(x.person.id, null, looks[st.current.cur] ?? null);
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
  const now = songs[cur];
  const look = looks[cur];
  const colour = colourOf(cur);
  const next = n > 1 ? songs[paradeStep(cur, 1, n)] : null;
  const box = sceneBox(dims.W, dims.H, dims.wide);
  const sc = scenes[cur];
  const discSc = disc ? scenes[disc.idx] : null;
  // (a phone turned sideways: a smaller record, clear of the title at the top)
  const discSize = discSc ? discSc.disc[2] * box.width * (dims.H < 520 ? 0.6 : 0.78) : 0;
  const deckTop = 0.385;
  // the words being sung: on the water below the bow (upright), else in the side beside the ship (wide) — never over
  // the ship or its DJ
  const sideW = box.left - 16;
  // (the words are drawn with `zoom: ov`, which scales their place too: the place is given in unzoomed px)
  const lyricAt: CSSProperties =
    dims.wide && sideW > 150
      ? { left: 8 / ov, width: sideW / ov, top: (dims.H * 0.5) / ov, textAlign: 'right' }
      : { left: 0, right: 0, textAlign: 'center', top: Math.min(box.top + (SHIP_WL + 0.08) * box.height, dims.H - 175) / ov };
  // a short wide screen (a phone turned sideways): the controls go in the right-hand side beside the ship
  const side = dims.wide && dims.H < 560 && sideW >= 200;
  const shipTop = 0.3;
  const shipH = SHIP_WL - 0.28;
  return (
    <div className="absolute inset-0" onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => (swipe.current = null)} data-testid="show-parade" data-now={now.person.id}>
      {/* wide screens: the scene's own sea, blurred and dim, on both sides (still: outside the moving camera; the
          harbour picture would bring a second moon) */}
      {dims.wide && (
        <img
          key={`side-${cur}`}
          src={sc.src}
          alt=""
          aria-hidden
          draggable={false}
          className="msFlat pointer-events-none absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: '50% 80%', filter: 'blur(14px) brightness(.68) saturate(1.2)', transform: 'scale(1.06)' }}
          data-testid="parade-side"
        />
      )}
      <div ref={stageRef} className="pointer-events-none absolute inset-0 will-change-transform" style={{ transformOrigin: '50% 62%' }}>
        {/* a scene WebGL can't paint, as a picture */}
        {flat && (
          <img
            key={flat.k}
            ref={flatRef}
            src={flat.src}
            alt=""
            aria-hidden
            draggable={false}
            className="msFlat pointer-events-none absolute will-change-transform"
            style={{
              left: box.left,
              top: box.top,
              width: box.width,
              height: box.height,
              transformOrigin: `50% ${SHIP_WL * 100}%`,
              ...(dims.wide ? { WebkitMaskImage: 'linear-gradient(90deg,transparent,#000 16%,#000 84%,transparent)', maskImage: 'linear-gradient(90deg,transparent,#000 16%,#000 84%,transparent)' } : {}),
            }}
            data-testid="parade-scene-flat"
          />
        )}
        <canvas ref={sceneCv} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden data-testid="parade-scene" />
        <canvas ref={glowCv} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />
        <canvas ref={backCv} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden data-testid="parade-fx" />
        {/* the next two ships, waiting far out (placed by the frame loop) */}
        {[waitA, waitB].map((r, i) => (
          <img
            key={i}
            ref={r}
            alt=""
            aria-hidden
            draggable={false}
            className="pointer-events-none absolute left-0 top-0 will-change-transform"
            style={{
              opacity: 0,
              aspectRatio: '1 / 1',
              objectFit: 'cover',
              objectPosition: '50% 52%',
              transformOrigin: '50% 86%',
              filter: 'brightness(.82) saturate(.9)',
              WebkitMaskImage: 'radial-gradient(ellipse 42% 48% at 50% 54%, #000 38%, transparent 72%)',
              maskImage: 'radial-gradient(ellipse 42% 48% at 50% 54%, #000 38%, transparent 72%)',
            }}
            data-testid="parade-waiting"
          />
        ))}
        {/* their record, risen from the deck after the cut-in, floating above the ship */}
        {disc && discSc && (
          <div
            key={disc.k}
            className="absolute"
            style={{ left: box.left + discSc.disc[0] * box.width - discSize / 2, top: box.top + (discSc.disc[1] + (dims.H < 520 ? 0.05 : 0.02)) * box.height - discSize / 2, width: discSize, height: discSize }}
            data-testid="parade-record"
          >
            <div ref={discRef} className="will-change-transform">
              <div className="msRise">
                <VinylDisc pic={disc.art} glow={discSc.glow} playing size={discSize} ship={discSc.ship} />
              </div>
            </div>
          </div>
        )}
        <canvas ref={frontCv} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />
      </div>

      {/* the ship: a tap opens their island; the deck (them DJing) is the cut-in's focus */}
      <button
        type="button"
        className="absolute"
        style={{ left: box.left + box.width * (SHIP_X - SHIP_HALF), width: box.width * SHIP_HALF * 2, top: box.top + box.height * shipTop, height: box.height * shipH, zIndex: 2 }}
        onClick={(e) => onOpen(now.person.id, e.currentTarget, look)}
        aria-label={`${now.person.name}の島へ`}
        data-testid="parade-boat-open"
        data-person={now.person.id}
        data-ship={sc.ship}
      >
        <span aria-hidden className="pointer-events-none absolute" style={{ left: '22%', right: '22%', top: `${((deckTop - shipTop) / shipH) * 100}%`, height: `${(0.22 / shipH) * 100}%` }} data-cut-focus="" />
      </button>

      {/* the words being sung */}
      {lyric && (
        <div className="pointer-events-none absolute px-4" style={{ ...lyricAt, zIndex: 4, zoom: ov }} data-testid="parade-lyric">
          {/* stage 2 (水星): the sung words on a stroke of night ink in the brush face (no glow) */}
          <span key={lyric} className="msLyric relative inline-block max-w-full px-5 py-1.5 text-[clamp(16px,4.4vw,26px)]" style={{ fontFamily: BRUSH_FACE, color: 'var(--bu-text)', WebkitTextStroke: '0.025em currentColor', letterSpacing: '0.06em' }}>
            <span aria-hidden className="absolute inset-0" style={{ ...panelMask(`lyric-${lyric.length % 5}`), background: 'var(--bu-ink)', opacity: 0.82 }} />
            <span aria-hidden className="absolute bottom-[10%] left-[8%] h-[3px] w-[38%]" style={{ ...panelMask('lyric-u'), background: colour, opacity: 0.8 }} />
            <span className="relative">{lyric}</span>
          </span>
        </div>
      )}

      {/* who it is: the shared anime cut-in, their title popping in */}
      {card && (
        <AnimeCutIn
          key={card.k}
          out={card.out}
          name={songs[card.idx].person.name}
          face={songs[card.idx].person.chibi ?? songs[card.idx].person.face ?? looks[card.idx].src}
          colour={colourOf(card.idx)}
          words={card.title}
          wordsKey={String(card.k)}
          wordsRef={wordsRef}
          zoom={ov}
          style={{ top: 'calc(env(safe-area-inset-top) + 74px)', left: 0, zIndex: 5 }}
          testId="parade-card"
        />
      )}

      {/* the controls — client 2026-12-08 (a phone turned sideways: they covered the lower hull): on a short wide screen they
          sit in the free side to the right of the ship, never over it */}
      <div
        className={side ? 'absolute bottom-0 flex flex-col items-center gap-2' : 'absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 px-3'}
        style={side ? { right: 8, width: Math.min(sideW, 360), paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)', zIndex: 6 } : { paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)', zIndex: 6 }}
        data-testid="parade-controls"
        data-side={side ? '1' : undefined}
      >
        {/* how far this ship's song is: a stroke of its colour painted along a faint brush line */}
        <div className="relative h-[5px] w-full max-w-[520px] overflow-hidden" style={{ ...panelMask('parade-bar'), background: 'rgba(255,255,255,.14)' }}>
          <div ref={barRef} className="h-full w-full origin-left" style={{ background: colour, transform: 'scaleX(0)' }} />
        </div>
        <div className="flex w-full max-w-[520px] items-center justify-between gap-2" style={{ zoom: Math.min(1.3, ov) }}>
          <InkIconButton label="まえの船" size={48} sound="swipe" onClick={() => skip(-1)} disabled={n < 2} style={n < 2 ? { opacity: 0.35 } : undefined} data-testid="parade-prev">
            <SkipGlyph back />
          </InkIconButton>
          <InkButton block size="md" onClick={(e) => onOpen(now.person.id, e.currentTarget, look)} className="min-w-0 flex-1" style={side ? { fontSize: 'calc(14px * var(--bu, 1))' } : undefined} data-testid="parade-island">
            <span className="truncate">{now.person.name}の島へ</span>
          </InkButton>
          <InkIconButton label="つぎの船" size={48} sound="swipe" onClick={() => skip(1)} disabled={n < 2} style={n < 2 ? { opacity: 0.35 } : undefined} data-testid="parade-next">
            <SkipGlyph />
          </InkIconButton>
        </div>
        {next && <div className="max-w-full truncate text-[12px] font-bold" style={{ color: 'var(--bu-text-dim)', textShadow: '0 1px 3px rgba(3,8,23,.8)' }} data-testid="parade-upnext">つぎの船：{next.person.name}</div>}
      </div>
      <style>{PARADE_CSS}</style>
    </div>
  );
}

/** ⏮ / ⏭ as two brush chevrons and a bar (the unicode signs read as a system font) */
function SkipGlyph({ back = false }: { back?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden style={{ transform: back ? 'scaleX(-1)' : undefined }}>
      <path d="M4.5 5.2c2.6 2.1 5 4.3 7.2 6.8-2.3 2.4-4.7 4.6-7.2 6.8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11 5.2c2.6 2.1 5 4.3 7.2 6.8-2.3 2.4-4.7 4.6-7.2 6.8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" opacity=".75" />
      <path d="M20.2 5.4c.2 4.4.2 8.8 0 13.2" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

const PARADE_CSS = `
.msFlat{animation:msFlatIn 1.2s ease-out both}
@keyframes msFlatIn{from{opacity:0}to{opacity:1}}
.msRise{animation:msRise 1.4s cubic-bezier(.2,1.1,.35,1) both}
@keyframes msRise{from{opacity:0;transform:translateY(55%) scale(.45)}60%{opacity:1}to{opacity:1;transform:none}}
.msLyric{animation:msLy .35s cubic-bezier(.2,1.3,.4,1) both}
@keyframes msLy{from{opacity:0;transform:translateY(10px) scale(.94)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){.msLyric,.msRise{animation:none}}
`;

// ═══ 島めぐり ═══════════════════════════════════════════════════════════════════════════════════════════════════

interface HopArt {
  sea: HTMLCanvasElement | null;
  isle: Record<'a' | 'b' | 'c', HTMLImageElement | null>;
  lighthouse: HTMLImageElement | null;
  minis: Map<string, HTMLImageElement | null>;
  mine: HTMLImageElement | null;
  /** your boat: the home's own sailboat (client 2026-12-08: the same vehicle as at home) with you sitting in it */
  boat: { c: HTMLCanvasElement; wl: number } | null;
  tags: Map<string, HTMLCanvasElement>;
  glows: Map<string, HTMLCanvasElement>;
}

/** the home's sailboat (seen from the side, bow to the RIGHT) and where its seat is (fractions of the picture) */
const HOP_BOAT = { src: '/planets/mercury-ship/hop-boat.webp', seat: { cx: 0.25, waistY: 0.74 }, waterline: 0.93 } as const;

/** your boat drawn once: you (your chibi, if there is one) on the cushion, the boat over your legs; its top padded for your head */
function hopBoatSprite(boat: HTMLImageElement, me: HTMLImageElement | null): { c: HTMLCanvasElement; wl: number } {
  const bw = boat.naturalWidth;
  const bh = boat.naturalHeight;
  const figH = bh * 0.42;
  const figW = me ? (figH * me.naturalWidth) / me.naturalHeight : 0;
  const top = me ? Math.max(0, Math.ceil(figH - HOP_BOAT.seat.waistY * bh + figH * 0.45)) : 0;
  const c = document.createElement('canvas');
  c.width = bw;
  c.height = bh + top;
  const g = c.getContext('2d')!;
  if (me) {
    // sitting: the lower ~45% of the figure goes down inside the hull
    const fy = top + HOP_BOAT.seat.waistY * bh - figH * 0.55;
    g.drawImage(me, HOP_BOAT.seat.cx * bw - figW / 2, fy, figW, figH);
  }
  g.drawImage(boat, 0, top, bw, bh);
  // where its waterline is (a fraction of the sprite's height)
  return { c, wl: (top + HOP_BOAT.waterline * bh) / c.height };
}

/** the sea picture mirrored 2×2, so it tiles with no seams */
function mirrorTile(img: HTMLImageElement): HTMLCanvasElement {
  const s = img.naturalWidth;
  const c = document.createElement('canvas');
  c.width = s * 2;
  c.height = s * 2;
  const x = c.getContext('2d')!;
  for (const [fx, fy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
    x.setTransform(fx, 0, 0, fy, fx < 0 ? s * 2 : 0, fy < 0 ? s * 2 : 0);
    x.drawImage(img, 0, 0);
  }
  return c;
}

/** a member's name on a pill in their colour, drawn once (at the screen's pixel ratio) */
function nameTag(name: string, colour: string, dpr: number, later: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const fs = 30 * dpr;
  const x = c.getContext('2d')!;
  const font = `900 ${fs}px ${MAGIC_ROUND}`;
  x.font = font;
  const text = (later ? '♥ ' : '') + (name.length > 12 ? name.slice(0, 11) + '…' : name);
  const w = Math.ceil(x.measureText(text).width + fs * 1.4);
  const h = Math.ceil(fs * 1.7);
  c.width = w + 8 * dpr;
  c.height = h + 8 * dpr;
  x.font = font;
  x.translate(4 * dpr, 4 * dpr);
  x.shadowColor = colour;
  x.shadowBlur = 10 * dpr;
  x.fillStyle = 'rgba(4,12,32,.78)';
  x.beginPath();
  x.roundRect(0, 0, w, h, h / 2);
  x.fill();
  x.shadowBlur = 0;
  x.lineWidth = 2.5 * dpr;
  x.strokeStyle = colour;
  x.stroke();
  x.fillStyle = '#fff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, w / 2, h / 2 + fs * 0.04);
  return c;
}

/** a soft round light in a colour (the island's glow on the water) */
function glowSprite(colour: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, tint(colour, 0.55));
  g.addColorStop(0.5, tint(colour, 0.2));
  g.addColorStop(1, tint(colour, 0));
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return c;
}

interface Gull {
  cx: number;
  cy: number;
  r: number;
  speed: number;
  phase: number;
}

function IslandHop({
  songs,
  own,
  deck,
  songOf,
  ov,
  tilt,
  onOpen,
  paused = false,
}: {
  /** the boat waits (a sky jump: the song plays on) */
  paused?: boolean;
  songs: ShowSong[];
  own: MercuryShowOwn | null;
  deck: SongDeck;
  songOf: (w: HomeWork) => Promise<PlanetSongView | null>;
  ov: number;
  tilt: boolean;
  onOpen: (id: string, el: Element | null, look: MiniLook | null) => void;
}) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const isles = useMemo(() => layIsles(songs.map((s) => s.person)), [songs]);
  const byId = useMemo(() => new Map(songs.map((s) => [s.person.id, s])), [songs]);
  const looks = useMemo(() => new Map(songs.map((s) => [s.person.id, miniLookOf(s.person.id, s.work.author, s.work)])), [songs]);
  const myLook = useMemo(() => miniLookOf(own?.id ?? 'me', own?.works[0]?.author, own?.works[0] ?? null), [own]);
  const radius = useMemo(() => seaRadius(isles), [isles]);
  const [ready, setReady] = useState(false);
  const [near, setNear] = useState<{ isle: ShowIsle; title: string } | null>(null);
  // Bati: the island the boat is near can be visited from him too
  useShowBati({
    group: 'mercury-show',
    planet: 'mercury',
    mode: 'hop',
    label: '島めぐり',
    kind: 'play',
    now: near ? { title: near.title, maker: near.isle.name, makerId: near.isle.id } : null,
    open: near ? () => onOpen(near.isle.id, null, null) : undefined,
  });
  const [later, setLater] = useState<string[]>([]);
  const [hint, setHint] = useState(true);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const art = useRef<HopArt>({ sea: null, isle: { a: null, b: null, c: null }, lighthouse: null, minis: new Map(), mine: null, boat: null, tags: new Map(), glows: new Map() });
  // your boat: the home's sailboat, you in it (your chibi comes from your profile; the boat alone until it does)
  useEffect(() => {
    let live = true;
    void (async () => {
      const boatImg = await loadDecoded(HOP_BOAT.src);
      if (!live || !boatImg) return;
      art.current.boat = hopBoatSprite(boatImg, null);
      const me = await getApi()
        .me()
        .catch(() => null);
      const chibi = me ? lookOfMe(me as Parameters<typeof lookOfMe>[0], 'mercury').chibi : null;
      const ci = chibi ? await loadDecoded(chibi) : null;
      if (live && ci) art.current.boat = hopBoatSprite(boatImg, ci);
    })();
    return () => {
      live = false;
    };
  }, []);
  const input = useRef({ drag: null as null | { x: number; y: number; sx: number; sy: number; t: number }, keys: { l: false, r: false, u: false, d: false }, tiltX: 0, tiltY: 0 });
  const boat = useRef<Boat>({ x: LIGHTHOUSE.x + 40, y: LIGHTHOUSE.y + 420, vx: 0, vy: 0, right: true });
  const view = useRef({ k: 1, W: 390, H: 844, dpr: 1 });
  const audio = useRef({ id: '' as string, pending: '' as string, hook: 0, url: '', dock: 0, opened: false, nearId: '' as string });
  const heardIsles = useRef(new Set<string>());
  const laterRef = useRef<string[]>([]);

  useEffect(() => {
    const l = loadLater();
    laterRef.current = l;
    setLater(l);
    const id = setTimeout(() => setHint(false), 5200);
    return () => clearTimeout(id);
  }, []);

  // the pictures, decoded before the first frame; the name tags and glows drawn once
  useEffect(() => {
    let live = true;
    void (async () => {
      const [sea, a, b, c, lh, mine, ...minis] = await Promise.all([
        loadDecoded(SHOW_PIC.sea),
        loadDecoded(SHOW_PIC.isle.a),
        loadDecoded(SHOW_PIC.isle.b),
        loadDecoded(SHOW_PIC.isle.c),
        loadDecoded(SHOW_PIC.lighthouse),
        loadDecoded(myLook.src),
        ...songs.map((s) => loadDecoded(looks.get(s.person.id)!.src)),
      ]);
      if (!live) return;
      const A = art.current;
      A.sea = sea ? mirrorTile(sea) : null;
      A.isle = { a, b, c };
      A.lighthouse = lh;
      A.mine = mine;
      songs.forEach((s, i) => A.minis.set(s.person.id, minis[i] ?? null));
      for (const s of songs) A.glows.set(s.person.id, glowSprite(looks.get(s.person.id)!.colour));
      setReady(true);
    })();
    return () => {
      live = false;
    };
  }, [songs, looks, myLook]);

  // name tags again when the ♥ changes (and on the first frame's pixel ratio)
  useEffect(() => {
    if (!ready) return;
    const dpr = view.current.dpr;
    for (const s of songs) art.current.tags.set(s.person.id, nameTag(s.person.name, looks.get(s.person.id)!.colour, dpr, later.includes(s.work.id)));
  }, [ready, later, songs, looks]);

  // tilt: the shared gravity steering, one per axis
  useEffect(() => {
    if (!tilt) return;
    const roll = new TiltSteer();
    const pitch = new TiltSteer('pitch');
    const on = (e: DeviceOrientationEvent) => {
      const t = performance.now() / 1000;
      const a = screenAngleNow();
      input.current.tiltX = roll.feed(t, e.beta, e.gamma, a);
      // pitch is up-positive; the sea's y grows downwards
      input.current.tiltY = -pitch.feed(t, e.beta, e.gamma, a);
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

  // the hook of the nearest island: cued once (its start found and kept), its loudness following the distance
  const cue = useCallback(
    async (isle: ShowIsle) => {
      const a = audio.current;
      if (a.pending === isle.id || a.id === isle.id) return;
      a.pending = isle.id;
      const s = byId.get(isle.id);
      const v = s ? await songOf(s.work) : null;
      if (a.pending !== isle.id) return;
      const url = v?.url || s?.work.url || '';
      if (!url) return void (a.pending = '');
      const at = v ? (knownHook(v) ?? (await hookOf(v, audioCtx()))) : 0;
      if (a.pending !== isle.id) return;
      a.pending = '';
      a.id = isle.id;
      a.url = url;
      a.hook = at;
      setNear((n) => (n && n.isle.id === isle.id ? { ...n, title: v?.title || s?.work.title || '' } : n));
      if (deck.url) deck.cross(url, { at, level: 0, fade: 1.2 });
      else deck.play(url, { at, level: 0, fade: 0.2 });
    },
    [byId, deck, songOf],
  );

  // the frame loop
  useEffect(() => {
    if (!ready) return;
    const cv = canvas.current;
    const ctx = cv?.getContext('2d', { alpha: false });
    if (!cv || !ctx) return;
    let raf = 0;
    let last = performance.now();
    const t0 = last;
    const wake: { x: number; y: number; t: number }[] = [];
    let wakeT = 0;
    const gulls: Gull[] = Array.from({ length: 6 }, (_, i) => ({ cx: LIGHTHOUSE.x + Math.cos(i * 2.1) * 500, cy: LIGHTHOUSE.y + Math.sin(i * 2.1) * 400, r: 160 + i * 40, speed: 0.25 + (i % 3) * 0.08, phase: i * 1.7 }));
    // the shared adaptive quality (client 2026-12-08: 「旅の重くてカタカタする部分」): canvas resolution tiers stepped by
    // measured frame time, never more than ~2.4 M pixels (an iPad Pro at full ratio would be 5.6 M)
    const q = adaptiveQuality('mercury-hop', { maxPx: 2.4e6 });
    const fit = () => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const dpr = q.dpr(W, H);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      // an island about 46 % of the shorter side, never tiny on a big screen
      view.current = { W, H, dpr, k: Math.max(0.42, Math.min(1.1, (Math.min(W, H) * 0.46) / ISLE_SIZE)) };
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
      if (!document.hidden && q.tick(nowMs)) fit();
      const t = (nowMs - t0) / 1000;
      const { W, H, dpr, k } = view.current;
      const inp = input.current;

      // steering: drag towards the finger, else keys, else tilt
      let ax = 0;
      let ay = 0;
      const b0 = boat.current;
      if (inp.drag) {
        const sx = W / 2 + 0;
        const sy = H * 0.56;
        const s = dragSteer(inp.drag.x - sx, inp.drag.y - sy, Math.min(W, H) * 0.3);
        ax = s.x;
        ay = s.y;
      } else if (inp.keys.l || inp.keys.r || inp.keys.u || inp.keys.d) {
        ax = (inp.keys.r ? 1 : 0) - (inp.keys.l ? 1 : 0);
        ay = (inp.keys.d ? 1 : 0) - (inp.keys.u ? 1 : 0);
      } else {
        ax = inp.tiltX;
        ay = inp.tiltY;
      }
      const b = keepOffIsles(stepBoat(b0, ax, ay, dt, t, radius), isles);
      boat.current = b;
      const speed = Math.hypot(b.vx, b.vy);
      wakeT += dt;
      if (speed > 40 && wakeT > 0.08) {
        wakeT = 0;
        wake.push({ x: b.x, y: b.y + BOAT_SIZE * 0.22, t });
        if (wake.length > 28) wake.shift();
      }

      // the camera: the boat a little below the middle
      const camX = b.x;
      const camY = b.y - (H * 0.06) / k;
      const toS = (wx: number, wy: number) => [(wx - camX) * k + W / 2, (wy - camY) * k + H / 2] as const;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // the sea: the mirrored tile, and a second fainter pass drifting the other way (the waves moving)
      const A = art.current;
      if (A.sea) {
        const tile = 900 * k;
        const seaPx = scaled(A.sea, (tile + 1) * dpr, (tile + 1) * dpr);
        const pass = (ox: number, oy: number, alpha: number) => {
          ctx.globalAlpha = alpha;
          const x0 = ((((-camX * k + ox) % tile) + tile) % tile) - tile;
          const y0 = ((((-camY * k + oy) % tile) + tile) % tile) - tile;
          for (let y = y0; y < H; y += tile) for (let x = x0; x < W; x += tile) ctx.drawImage(seaPx!, x, y, tile + 1, tile + 1);
        };
        pass(t * 6, t * 3, 1);
        pass(-t * 10 + 300, t * 7 + 200, 0.32);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = '#06183a';
        ctx.fillRect(0, 0, W, H);
      }
      // the sea's edge: darker beyond the islands
      const [ex, ey] = toS(0, 0);
      const er = radius * k;
      const edge = ctx.createRadialGradient(ex, ey, er * 0.82, ex, ey, er * 1.12);
      edge.addColorStop(0, 'rgba(2,6,20,0)');
      edge.addColorStop(1, 'rgba(2,6,20,.75)');
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, W, H);

      // the wake
      ctx.lineCap = 'round';
      for (const w of wake) {
        const age = t - w.t;
        if (age > 2.2) continue;
        const [x, y] = toS(w.x, w.y);
        const r = (18 + age * 34) * k;
        ctx.strokeStyle = `rgba(220,250,255,${(0.32 * (1 - age / 2.2)).toFixed(3)})`;
        ctx.lineWidth = 2.2 * k;
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // what stands on the sea, back to front: the islands (glow, island, moored boat), the lighthouse, your boat
      type Item = { y: number; draw: () => void };
      const items: Item[] = [];
      const margin = ISLE_SIZE * k;
      for (const s of isles) {
        const [x, y] = toS(s.x, s.y);
        if (x < -margin || x > W + margin || y < -margin || y > H + margin) continue;
        items.push({
          y: s.y + ISLE_SIZE * 0.1,
          draw: () => {
            const sz = ISLE_SIZE * k;
            const g = A.glows.get(s.id);
            const pulse = 1 + Math.sin(t * 1.4 + s.x) * 0.04;
            if (g) ctx.drawImage(scaled(g, sz * 1.5 * dpr, sz * 1.2 * dpr)!, x - sz * 0.75 * pulse, y - sz * 0.5 * pulse, sz * 1.5 * pulse, sz * 1.2 * pulse);
            const img = A.isle[s.base];
            if (img) ctx.drawImage(scaled(img, sz * dpr, sz * dpr)!, x - sz / 2, y - sz / 2 + Math.sin(t * 0.8 + s.y) * 2 * k, sz, sz);
            const m = A.minis.get(s.id);
            if (m) {
              const [dx, dy] = toS(s.dock.x, s.dock.y);
              const bs = BOAT_SIZE * 1.15 * k;
              const bob = Math.sin(t * 1.7 + s.x) * 3 * k;
              ctx.save();
              ctx.translate(dx, dy + bob);
              if (s.flip) ctx.scale(-1, 1);
              ctx.drawImage(scaled(m, bs * dpr, bs * dpr)!, -bs / 2, -bs * 0.7, bs, bs);
              ctx.restore();
            }
            const tag = A.tags.get(s.id);
            if (tag) {
              const tw = tag.width / dpr;
              const th = tag.height / dpr;
              const kk = Math.min(1, Math.max(0.7, k * 1.25));
              ctx.drawImage(tag, x - (tw * kk) / 2, y - sz * 0.56 - th * kk, tw * kk, th * kk);
            }
          },
        });
      }
      {
        const [x, y] = toS(LIGHTHOUSE.x, LIGHTHOUSE.y);
        const h = 560 * k;
        if (x > -h && x < W + h && y > -h * 1.2 && y < H + h) {
          items.push({
            y: LIGHTHOUSE.y,
            draw: () => {
              if (A.lighthouse) ctx.drawImage(scaled(A.lighthouse, h * 0.5625 * dpr, h * dpr)!, x - h * 0.28, y - h * 0.93, h * 0.5625, h);
            },
          });
        }
      }
      items.push({
        y: b.y,
        draw: () => {
          const [x, y] = toS(b.x, b.y);
          const bs = BOAT_SIZE * 1.25 * k;
          const bob = Math.sin(t * 2.1) * 3 * k;
          const roll = Math.max(-0.12, Math.min(0.12, b.vy / 3000)) + Math.sin(t * 1.3) * 0.02;
          ctx.fillStyle = tint(myLook.colour, 0.28);
          ctx.beginPath();
          ctx.ellipse(x, y + bs * 0.2, bs * 0.46, bs * 0.15, 0, 0, Math.PI * 2);
          ctx.fill();
          if (A.boat) {
            // the home's sailboat (its bow to the right: mirrored when sailing left), you in it, its waterline on the sea
            const bw = bs * 1.4;
            const bh = (bw * A.boat.c.height) / A.boat.c.width;
            const wl = bh * A.boat.wl;
            ctx.save();
            ctx.translate(x, y + bob);
            ctx.rotate(roll);
            if (!b.right) ctx.scale(-1, 1);
            ctx.drawImage(scaled(A.boat.c, bw * dpr, bh * dpr)!, -bw / 2, -wl + bs * 0.06, bw, bh);
            ctx.restore();
          } else if (A.mine) {
            ctx.save();
            ctx.translate(x, y + bob);
            ctx.rotate(roll);
            // the minis face left: mirrored when sailing right
            if (b.right) ctx.scale(-1, 1);
            ctx.drawImage(scaled(A.mine, bs * dpr, bs * dpr)!, -bs / 2, -bs * 0.72, bs, bs);
            ctx.restore();
          }
        },
      });
      items.sort((p, q) => p.y - q.y);
      for (const it of items) it.draw();

      // the lighthouse's beam: a sweeping wedge of light (added light), flattened like a view from above at an angle
      {
        const [lx, ly] = toS(LIGHTHOUSE.x, LIGHTHOUSE.y - 470);
        const a = t * 0.7;
        const L = Math.max(W, H) * 0.9;
        const spread = 0.17;
        const px = (ang: number) => [lx + Math.cos(ang) * L, ly + Math.sin(ang) * L * 0.55] as const;
        const [x1, y1] = px(a - spread);
        const [x2, y2] = px(a + spread);
        const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, L);
        g.addColorStop(0, 'rgba(255,246,200,.42)');
        g.addColorStop(0.5, 'rgba(255,240,190,.12)');
        g.addColorStop(1, 'rgba(255,240,190,0)');
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.closePath();
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }

      // gulls: little Vs circling, wings flapping
      ctx.strokeStyle = 'rgba(245,250,255,.92)';
      ctx.lineWidth = Math.max(1.5, 2.4 * k);
      for (const g of gulls) {
        const ang = t * g.speed + g.phase;
        const [x, y] = toS(g.cx + Math.cos(ang) * g.r, g.cy + Math.sin(ang) * g.r * 0.6 - 260);
        if (x < -40 || x > W + 40 || y < -40 || y > H + 40) continue;
        const span = 16 * k + 6;
        const flap = Math.sin(t * 7 + g.phase) * span * 0.45;
        ctx.beginPath();
        ctx.moveTo(x - span, y - flap);
        ctx.quadraticCurveTo(x - span * 0.4, y - span * 0.3, x, y);
        ctx.quadraticCurveTo(x + span * 0.4, y - span * 0.3, x + span, y - flap);
        ctx.stroke();
      }

      // the nearest island: its hook, louder the nearer; a pointer to it at the edge when it is off the screen
      const nr = nearestIsle(b.x, b.y, isles);
      const a = audio.current;
      if (nr) {
        const gain = hookGain(nr.dist);
        if (nr.dist < HOOK_FAR) void cue(nr.isle);
        if (a.id === nr.isle.id) {
          deck.level(gain * 0.95);
          // the hook goes round: back to its start (a short cross into itself) when its 15 s are over
          if (deck.time > a.hook + HOOK_S && a.url) deck.cross(a.url, { at: a.hook, level: gain * 0.95, fade: 1.5 });
        } else deck.level(0, 0.6);
        const id = gain > 0.12 ? nr.isle.id : '';
        if (id !== a.nearId) {
          a.nearId = id;
          setNear(id ? { isle: nr.isle, title: '' } : null);
          // review pass 3: the first Mercury's story counts each new island's song heard close (「曲を集めよう」); nobody
          // listens outside the story
          if (id && !heardIsles.current.has(id)) {
            heardIsles.current.add(id);
            storyPlay('pick');
          }
          // audit 2026-12-07: steering in and out of an island's reach is as often as you like — the code-made chime
          // there, not a 効果音ラボ recording (docs/sfx/SOURCES.md: no ポン出し)
          if (id) playSfx('chime', true);
        }
        const [ix, iy] = toS(nr.isle.x, nr.isle.y);
        if (ix < 0 || ix > W || iy < 0 || iy > H) {
          const ang = Math.atan2(iy - H / 2, ix - W / 2);
          const ex2 = Math.max(28, Math.min(W - 28, W / 2 + Math.cos(ang) * W));
          const ey2 = Math.max(90, Math.min(H - 120, H / 2 + Math.sin(ang) * H));
          ctx.save();
          ctx.translate(ex2, ey2);
          ctx.rotate(ang);
          ctx.fillStyle = tint(looks.get(nr.isle.id)?.colour ?? MERCURY, 0.9);
          ctx.beginPath();
          ctx.moveTo(14, 0);
          ctx.lineTo(-8, -10);
          ctx.lineTo(-8, 10);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        // docking: slow by their pier for a moment
        const dd = Math.hypot(nr.isle.dock.x - b.x, nr.isle.dock.y - b.y);
        a.dock = dockTimer(a.dock, dd, speed, dt);
        if (dockRef.current) {
          dockRef.current.style.transform = `scaleX(${Math.min(1, a.dock / DOCK_S)})`;
          dockRef.current.parentElement!.style.opacity = a.dock > 0.05 ? '1' : '0';
        }
        if (a.dock >= DOCK_S && !a.opened) {
          a.opened = true;
          onOpen(nr.isle.id, null, looks.get(nr.isle.id) ?? null);
        }
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
      q.dispose();
    };
  }, [ready, isles, radius, deck, cue, looks, myLook, onOpen]);

  // pointer: hold to sail towards the finger; a quick tap on an island opens it
  const onDown = (e: RPointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    input.current.drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() };
    setHint(false);
  };
  const onMove = (e: RPointerEvent) => {
    const d = input.current.drag;
    if (d) {
      d.x = e.clientX;
      d.y = e.clientY;
    }
  };
  const onUp = (e: RPointerEvent) => {
    const d = input.current.drag;
    input.current.drag = null;
    if (!d || performance.now() - d.t > 280 || Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 12) return;
    const { W, H, k } = view.current;
    const b = boat.current;
    const wx = (e.clientX - W / 2) / k + b.x;
    const wy = (e.clientY - H / 2) / k + b.y - (H * 0.06) / k;
    const hit = isles.find((s) => Math.hypot(s.x - wx, (s.y - wy) * 1.2) < ISLE_SIZE * 0.42);
    if (hit) onOpen(hit.id, null, looks.get(hit.id) ?? null);
  };

  const nearSong = near ? byId.get(near.isle.id) : null;
  const nearLook = near ? looks.get(near.isle.id) : null;
  const isLater = !!nearSong && later.includes(nearSong.work.id);
  return (
    <div className="absolute inset-0" data-testid="show-hop" data-isles={isles.length} data-near={near?.isle.id ?? ''}>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => (input.current.drag = null)} data-testid="hop-canvas" />
      {!ready && (
        <ShowLoading text="船を出す準備中…" testId="show-load" z={3} />
      )}
      {ready && hint && (
        <div className="pointer-events-none absolute left-0 right-0 text-center" style={{ top: 'calc(env(safe-area-inset-top) + 66px)', zIndex: 4, zoom: ov }}>
          {/* stage 2 (水星): the hint on a stroke of night ink, short */}
          <span className="relative inline-block px-5 py-1.5 text-[clamp(13px,3.6vw,17px)]" style={{ fontFamily: BRUSH_FACE, color: 'var(--bu-text)', WebkitTextStroke: '0.02em currentColor' }}>
            <span aria-hidden className="absolute inset-0" style={{ ...panelMask('hop-hint'), background: 'var(--bu-ink)', opacity: 0.85 }} />
            <span className="relative">{hoverMouse() ? '矢印キーで船を動かそう' : '指の方へ船が進むよ'}</span>
          </span>
        </div>
      )}
      {/* docking: a small bar fills while you rest by the pier */}
      <div className="pointer-events-none absolute left-1/2 h-[6px] w-[120px] -translate-x-1/2 overflow-hidden transition-opacity" style={{ ...panelMask('hop-dock'), background: 'rgba(255,255,255,.22)', top: '64%', opacity: 0, zIndex: 4 }} aria-hidden>
        <div ref={dockRef} className="h-full w-full origin-left" style={{ background: MERCURY, transform: 'scaleX(0)' }} />
      </div>
      {near && nearSong && nearLook && (
        <div key={near.isle.id} className="msCard absolute inset-x-0 flex justify-center px-3" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 14px)', zIndex: 5 }} data-testid="hop-near">
          {/* stage 2 (水星): the island's card is a stroke of night ink (no glowing frame), the island's colour as a brush mark */}
          <div className="relative flex w-full max-w-[460px] items-center gap-3 p-2.5 pl-3" style={{ zoom: Math.min(1.3, ov) }}>
            <span aria-hidden className="absolute inset-0" style={{ ...panelMask(`hop-card-${near.isle.id.length % 4}`), background: 'var(--bu-ink)', opacity: 0.9 }} />
            <span aria-hidden className="absolute bottom-[14%] left-[4%] top-[14%] w-[4px]" style={{ ...panelMask('hop-card-mark'), background: nearLook.colour }} />
            <img src={nearLook.src} alt="" className="relative h-12 w-12 shrink-0 object-contain" draggable={false} />
            <div className="relative min-w-0 flex-1">
              <div className="truncate text-[15px]" style={{ fontFamily: BRUSH_FACE, color: 'var(--bu-text)', WebkitTextStroke: '0.02em currentColor' }}>
                {nearSong.person.name}
              </div>
              <div className="truncate text-xs" style={{ color: 'var(--bu-text-dim)' }}>{near.title || nearSong.work.title || ''}</div>
            </div>
            <InkButton
              variant={isLater ? 'secondary' : 'quiet'}
              size="sm"
              sound={null}
              onClick={() => {
                playSample('pop');
                const next = toggleLater(laterRef.current, nearSong.work.id);
                laterRef.current = next;
                setLater(next);
              }}
              aria-pressed={isLater}
              className="relative shrink-0"
              data-testid="hop-later"
              data-on={isLater ? '1' : '0'}
            >
              {isLater ? '入れたよ' : 'あとで聞く'}
            </InkButton>
            <InkButton size="sm" onClick={(e) => onOpen(near.isle.id, e.currentTarget, nearLook)} className="relative shrink-0" data-testid="hop-open">
              島へ
            </InkButton>
          </div>
        </div>
      )}
      <style href="mercury-hop-card" precedence="default">{`.msCard{animation:msCard .3s cubic-bezier(.2,1.2,.4,1) both}@keyframes msCard{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){.msCard{animation:none}}`}</style>
    </div>
  );
}
