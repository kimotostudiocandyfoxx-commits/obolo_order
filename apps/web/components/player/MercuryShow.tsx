'use client';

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
  SAIL_IN_S,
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
  paradeBoatAt,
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
import { miniLookOf, type MiniLook } from '@/lib/player/ship';
import { SongDeck } from '@/lib/player/songDeck';
import { TiltSteer, screenAngleNow } from '@/lib/player/tilt';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { holdMusic, playSample, playSfx } from '@/lib/planetTemplate/sfx';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import { loadDecoded } from './RaceView';
import { AnimeCutIn, Warp, useStageScale, warpFromEl, type WarpFrom } from './stage';
import { useSkyJump } from './stage/SkyJump';
import { ParadeFx, type BoatNow } from './mercuryParadeFx';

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
  const jump = useSkyJump({ planet: 'mercury', active: mounted && phase === 'hop' && !warp, people });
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
    <div className="fixed inset-0 z-[1002] overflow-hidden bg-[#030817] text-white select-none" style={{ fontFamily: MAGIC_ROUND, touchAction: 'none' }} data-testid="mercury-show" data-phase={phase}>
      {phase === 'parade' && deck.current && <ParadeView songs={songs} deck={deck.current} songOf={songOf} ov={ov} onOpen={openIsland} onLeave={leave} />}
      {phase === 'hop' && !jump.away && deck.current && <IslandHop key={jump.rideKey} paused={jump.busy} songs={songs} own={own} deck={deck.current} songOf={songOf} ov={ov} tilt={tilt} onOpen={openIsland} />}
      {jump.node}

      {/* top bar */}
      <div className="absolute left-0 right-0 flex items-center justify-between gap-2 px-3" style={{ top: 'calc(env(safe-area-inset-top) + 10px)', zIndex: 8 }}>
        <button type="button" onClick={leave} aria-label="もどる" className="min-h-[44px] min-w-[44px] rounded-full border border-white/20 bg-black/45 px-4 text-sm font-bold" data-testid="show-back">
          ←
        </button>
        <div className="min-w-0 truncate whitespace-nowrap rounded-full border px-3 py-1 text-xs font-bold tracking-widest" style={{ borderColor: tint(MERCURY, 0.6), background: 'rgba(3,10,30,.55)', fontFamily: MAGIC_SERIF }}>
          <span className="hidden sm:inline">水星のショー ・ </span>
          {phase === 'pick' ? 'ショー' : MERCURY_SHOW_MODES.find((m) => m.id === phase)?.label}
        </div>
        <div className="flex items-center gap-2">
          {phase === 'hop' && isDeviceOrientation() && !hoverMouse() && (
            <button type="button" onClick={() => void askTilt()} className="min-h-[44px] rounded-full border border-white/20 bg-black/45 px-3 text-xs font-bold" aria-pressed={tilt} data-testid="show-tilt">
              {tilt ? 'かたむけ：オン' : 'かたむけ'}
            </button>
          )}
          <SfxVolumeButton />
        </div>
      </div>

      {phase === 'pick' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center overflow-y-auto px-5 py-16 text-center" style={{ zIndex: 6 }} data-testid="show-pick">
          <img src={SHOW_PIC.harbourWide} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-45" draggable={false} />
          <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 40%, rgba(3,8,23,.25) 0%, rgba(3,8,23,.88) 80%)' }} />
          <div style={{ zoom: ov }} className="relative flex w-full max-w-[560px] flex-col items-center gap-4">
            <div className="text-[clamp(24px,6.4vw,42px)] font-black tracking-[0.16em]" style={{ fontFamily: MAGIC_SERIF, color: MERCURY, textShadow: `0 0 18px ${tint(MERCURY, 0.6)}` }}>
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
                  className="flex min-h-[176px] flex-col overflow-hidden rounded-2xl border text-left"
                  style={{ borderColor: mode === m.id ? MERCURY : 'rgba(255,255,255,.18)', background: mode === m.id ? tint(MERCURY, 0.18) : 'rgba(255,255,255,.05)', boxShadow: mode === m.id ? `0 0 18px ${tint(MERCURY, 0.35)}` : undefined }}
                  data-testid={`show-mode-${m.id}`}
                >
                  <div className="relative h-[72px] w-full overflow-hidden">
                    <img src={m.id === 'parade' ? SHOW_PIC.harbourWide : SHOW_PIC.sea} alt="" aria-hidden className="h-full w-full object-cover" draggable={false} style={{ objectPosition: '50% 80%' }} />
                    {m.id === 'hop' && <img src={SHOW_PIC.isle.c} alt="" aria-hidden className="absolute left-1/2 top-1/2 h-[120%] -translate-x-1/2 -translate-y-1/2" draggable={false} />}
                  </div>
                  <div className="p-3">
                    <div className="text-base font-black" style={{ color: mode === m.id ? MERCURY : '#fff' }}>
                      {m.label}
                    </div>
                    <div className="text-[11px] font-bold text-white/60">{m.sub}</div>
                    <div className="mt-1 text-[12px] leading-snug text-white/75">{m.blurb}</div>
                  </div>
                </button>
              ))}
            </div>
            <button type="button" onClick={start} disabled={!songs.length} className="mt-2 min-h-[52px] w-full max-w-[320px] rounded-full text-lg font-black disabled:opacity-40" style={{ background: MERCURY, color: '#04223a', boxShadow: `0 0 22px ${tint(MERCURY, 0.5)}` }} data-testid="show-go">
              スタート
            </button>
            {!songs.length && <div className="text-xs text-white/60">まだ曲がないみたい</div>}
            {mode === 'hop' && isDeviceOrientation() && !hoverMouse() && (
              <button type="button" onClick={() => void askTilt()} className="min-h-[44px] rounded-full border border-white/25 px-4 text-sm font-bold text-white/85" data-testid="show-tilt-pick">
                {tilt ? 'かたむけ操作：オン' : 'スマホをかたむけて操作する'}
              </button>
            )}
          </div>
        </div>
      )}

      {warp && <Warp dir="in" ms={900} from={warp.from} picture={warp.picture || null} glow={warp.colour} shape="record" anchor={0.62} testId="show-warp" />}
    </div>,
    document.body,
  );
}

// ═══ 船のパレード ═══════════════════════════════════════════════════════════════════════════════════════════════

interface Sailing {
  idx: number;
  look: MiniLook;
  /** performance.now() seconds when it started sailing in */
  at: number;
  /** when it started leaving (null: staying) */
  out: number | null;
}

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
  const [boats, setBoats] = useState<Sailing[]>([]);
  const [card, setCard] = useState<{ k: number; idx: number; title: string; out: boolean } | null>(null);
  const [cur, setCur] = useState(0);
  const [lyric, setLyric] = useState('');
  const [wide, setWide] = useState(false);
  const boatEls = useRef(new Map<number, HTMLDivElement>());
  const wordsRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const st = useRef({ boats: [] as Sailing[], cur: 0, crossing: false, token: 0, titleAt: 0, view: null as PlanetSongView | null, lyric: -1 });
  // client 2026-12-08 (幻想的に): the night sea's light and life around the boats (mercuryParadeFx), one camera
  const stageRef = useRef<HTMLDivElement | null>(null);
  const glowCv = useRef<HTMLCanvasElement | null>(null);
  const backCv = useRef<HTMLCanvasElement | null>(null);
  const frontCv = useRef<HTMLCanvasElement | null>(null);
  const waitA = useRef<HTMLImageElement | null>(null);
  const waitB = useRef<HTMLImageElement | null>(null);
  const fxRef = useRef<ParadeFx | null>(null);
  const boatH = useRef(new Map<number, number>());
  const lastX = useRef(new Map<number, number>());
  const pics = useRef(new Map<number, Promise<HTMLImageElement | null>>());
  const picOf = useCallback(
    (i: number) => {
      let p = pics.current.get(i);
      if (!p) {
        p = loadDecoded(looks[i].src);
        pics.current.set(i, p);
      }
      return p;
    },
    [looks],
  );

  useEffect(() => {
    const on = () => {
      const w = window.innerWidth > window.innerHeight * 1.05;
      setWide(w);
      const g = glowCv.current;
      const b = backCv.current;
      const f = frontCv.current;
      if (!g || !b || !f) return;
      const calm = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (!fxRef.current) {
        fxRef.current = new ParadeFx(g, b, f, calm);
        fxRef.current.setWaitingEls([waitA.current, waitB.current].filter((e): e is HTMLImageElement => !!e));
      }
      fxRef.current.resize(b, f, window.innerWidth, window.innerHeight, w);
    };
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

  /** bring boat `idx` in: cross (the DJ mix near a song's end) or a quick change (a skip) */
  const bring = useCallback(
    async (idx: number, cross: boolean) => {
      const s = st.current;
      const my = ++s.token;
      const now = performance.now() / 1000;
      const kept = s.boats.filter((b) => b.out == null || now - b.out < SAIL_IN_S + 0.5).map((b) => (b.out == null ? { ...b, out: now } : b));
      const boat: Sailing = { idx, look: looks[idx], at: now, out: null };
      s.boats = [...kept.slice(-1), boat];
      s.cur = idx;
      s.crossing = cross;
      s.view = null;
      s.lyric = -1;
      setBoats(s.boats);
      setCur(idx);
      setLyric('');
      fxRef.current?.arrive(now, looks[idx].colour);
      // the next two boats wait far out on the horizon
      void Promise.all([1, 2].filter((d) => d < n).map((d) => picOf(paradeStep(idx, d, n)).then((img) => ({ img, colour: looks[paradeStep(idx, d, n)].colour })))).then(
        (w) => my === s.token && fxRef.current?.setWaiting(w),
      );
      setCard((c) => (c ? { ...c, out: true } : c));
      playSample(cross ? 'riser' : 'warp', 0.5);
      // the next song is cued while this one plays, so its sound is ready when the boat comes
      void songOf(songs[paradeStep(idx, 1, n)].work);
      const view = await songOf(songs[idx].work);
      if (my !== s.token) return;
      s.view = view;
      const url = view?.url || songs[idx].work.url;
      if (!url) return void setTimeout(() => my === s.token && void bring(paradeStep(idx, 1, n), false), 1200);
      if (deck.url) deck.cross(url, { fade: cross ? CROSSFADE_S : 1.4 });
      else deck.play(url, { fade: 0.6 });
      // the title card when the boat is nearly in
      const wait = Math.max(0, SAIL_IN_S * 0.55 - (performance.now() / 1000 - now));
      setTimeout(() => {
        if (my !== s.token) return;
        s.titleAt = performance.now() / 1000;
        playSample('pop', 0.6);
        setCard({ k: my, idx, title: view?.title || songs[idx].work.title || '', out: false });
        setTimeout(() => my === s.token && setCard((c) => (c && c.k === my ? { ...c, out: true } : c)), TITLE_S * 1000);
      }, wait * 1000);
    },
    [deck, looks, n, songOf, songs, picOf],
  );

  const skip = useCallback(
    (d: number) => {
      if (n < 2) return;
      playSample('tap');
      void bring(paradeStep(st.current.cur, d, n), false);
    },
    [bring, n],
  );

  // the first boat; a song that ends without a cross (its length unknown) brings the next one
  useEffect(() => {
    if (!n) return;
    // (once: the dev double-mount must not bring the first boat twice)
    if (!st.current.boats.length) void bring(0, false);
    deck.onEnd = () => void bring(paradeStep(st.current.cur, 1, n), false);
    return () => {
      deck.onEnd = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the frame loop: boats sail (transforms), the title's words pop in, the cross starts near a song's end
  useEffect(() => {
    let raf = 0;
    let lastT = performance.now() / 1000;
    const calm = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const s = st.current;
      const now = performance.now() / 1000;
      const dt = Math.min(0.05, Math.max(0.001, now - lastT));
      lastT = now;
      const W = window.innerWidth;
      const H = window.innerHeight;
      const fx = fxRef.current;
      const pulse = fx?.beat.pulse ?? 0;
      let boatNow: BoatNow | null = null;
      for (const b of s.boats) {
        const el = boatEls.current.get(b.at);
        if (!el) continue;
        const p = paradeBoatAt(now - b.at, b.out == null ? null : now - b.out);
        // in from the right (the boats' bows point left), out to the left
        const x = (1 - p) * W * 0.78;
        // the swell: two waves under the hull, a dip on the beat, a lean forward while it sails
        const sail = Math.min(1, Math.abs(x - (lastX.current.get(b.at) ?? x)) / (dt * 220));
        lastX.current.set(b.at, x);
        const bob = calm ? 0 : Math.sin(now * 1.6 + b.idx) * 5 + Math.sin(now * 0.9 + b.idx * 3) * 4 + pulse * 3;
        const roll = calm ? 0 : Math.sin(now * 1.1 + b.idx * 2) * 2.1 + Math.sin(now * 0.47 + b.idx) * 1.2 - sail * 2.4;
        const sc = 1 + pulse * 0.012;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${bob.toFixed(1)}px, 0) rotate(${roll.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
        el.style.opacity = p > 1.75 ? String(Math.max(0, (2 - p) * 4)) : '1';
        if (b.out == null) {
          let h = boatH.current.get(b.at);
          if (!h) {
            h = el.offsetHeight;
            if (h) boatH.current.set(b.at, h);
          }
          const w = el.offsetWidth || W * 0.5;
          const bottom = H * (W > H * 1.05 ? 0.06 : 0.13);
          boatNow = { x: W / 2 + x, y: H - bottom - (h ?? w) * 0.1 + bob, w, vx: -sail * 220 };
        }
      }
      // the camera: a slow drift and breath, leaning a little towards the boat
      if (stageRef.current && !calm) {
        const cx = -(boatNow ? boatNow.x - W / 2 : 0) * 0.05 + Math.sin(now * 0.07) * W * 0.008;
        const cy = Math.sin(now * 0.05 + 1) * H * 0.006;
        const k = 1.045 + Math.sin(now * 0.11) * 0.008 + pulse * 0.004;
        stageRef.current.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) scale(${k.toFixed(4)})`;
      }
      fx?.frame(now, dt, deck.energy(), boatNow);
      if (wordsRef.current) wordsRef.current.style.setProperty('--said', String(Math.min(1, (now - s.titleAt) / 1.8)));
      const d = deck.duration;
      const t = deck.time;
      if (barRef.current) barRef.current.style.transform = `scaleX(${d ? Math.min(1, t / d) : 0})`;
      // the words being sung, under the boat
      const ly = s.view?.lyrics;
      if (ly?.length) {
        let k = -1;
        for (let i = 0; i < ly.length && ly[i].t <= t + 0.1; i++) k = i;
        if (k !== s.lyric) {
          s.lyric = k;
          setLyric(k >= 0 ? ly[k].text : '');
        }
      }
      const at = crossAt(d ?? s.view?.seconds);
      if (n > 1 && at != null && s.view && deck.url && t >= at && performance.now() / 1000 - (s.boats[s.boats.length - 1]?.at ?? 0) > 10) void bring(paradeStep(s.cur, 1, n), true);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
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

  // Bati: the boat sailing now (its song playing), ← → and its island (the show's group)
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
  const next = n > 1 ? songs[paradeStep(cur, 1, n)] : null;
  const boatW = wide ? 'min(40vw, 58vh)' : 'min(74vw, 44vh)';
  return (
    <div className="absolute inset-0" onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => (swipe.current = null)} data-testid="show-parade" data-now={now.person.id}>
      <div ref={stageRef} className="pointer-events-none absolute inset-0 will-change-transform" style={{ transformOrigin: '50% 60%' }}>
      <img src={wide ? SHOW_PIC.harbourWide : SHOW_PIC.harbour} alt="" aria-hidden draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-cover" style={{ objectPosition: '50% 70%' }} />
      {/* the moving light on the water: two soft glints that drift (transform-only, pre-made CSS) */}
      <div className="msGlint pointer-events-none absolute inset-x-0" style={{ top: wide ? '52%' : '44%', height: '30%' }} aria-hidden />

      <canvas ref={glowCv} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />
      <canvas ref={backCv} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden data-testid="parade-fx" />
      {/* the next two boats, waiting far out (placed by the frame loop) */}
      {[waitA, waitB].map((r, i) => (
        <img key={i} ref={r} alt="" aria-hidden draggable={false} className="pointer-events-none absolute left-0 top-0 will-change-transform" style={{ opacity: 0, transformOrigin: '50% 80%', filter: 'brightness(.72) saturate(.85)' }} data-testid="parade-waiting" />
      ))}

      {/* the boats */}
      <div className="pointer-events-none absolute inset-x-0" style={{ bottom: wide ? '6%' : '13%' }}>
        {boats.map((b) => (
          <div
            key={b.at}
            ref={(el) => {
              if (el) boatEls.current.set(b.at, el);
              else boatEls.current.delete(b.at);
            }}
            className="absolute bottom-0 will-change-transform"
            style={{ left: `calc(50% - ${boatW} / 2)`, width: boatW, transform: 'translate3d(80vw,0,0)' }}
            data-testid="parade-boat"
            data-person={songs[b.idx].person.id}
          >
            <button
              type="button"
              className="pointer-events-auto relative block w-full"
              onClick={(e) => b.out == null && onOpen(songs[b.idx].person.id, e.currentTarget, b.look)}
              aria-label={`${songs[b.idx].person.name}の島へ`}
              data-testid="parade-boat-open"
            >
              <div className="absolute left-[8%] right-[8%] bottom-[2%] h-[22%] rounded-[50%]" style={{ background: `radial-gradient(closest-side, ${tint(b.look.colour, 0.55)}, transparent)` }} aria-hidden />
              <img src={b.look.src} alt="" draggable={false} className="relative block w-full" style={{ filter: 'drop-shadow(0 10px 18px rgba(0,0,0,.45))' }} />
              {/* its reflection on the water */}
              <img src={b.look.src} alt="" aria-hidden draggable={false} className="msReflect absolute left-0 top-full block w-full" />
            </button>
          </div>
        ))}
      </div>
      <canvas ref={frontCv} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />
      </div>

      {/* the words being sung */}
      {lyric && (
        <div className="pointer-events-none absolute inset-x-0 px-4 text-center" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 92px)', zIndex: 4, zoom: ov }} data-testid="parade-lyric">
          <span key={lyric} className="msLyric inline-block max-w-[92vw] rounded-2xl px-4 py-1.5 text-[clamp(15px,4.2vw,24px)] font-black" style={{ background: 'rgba(3,10,30,.5)', textShadow: `0 0 14px ${tint(look.colour, 0.8)}, 0 2px 0 rgba(0,0,0,.5)` }}>
            {lyric}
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
          colour={looks[card.idx].colour}
          words={card.title}
          wordsKey={String(card.k)}
          wordsRef={wordsRef}
          zoom={ov}
          style={{ top: 'calc(env(safe-area-inset-top) + 74px)', left: 0, zIndex: 5 }}
          testId="parade-card"
        />
      )}

      {/* the controls */}
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 px-3" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)', zIndex: 6 }}>
        <div className="h-[3px] w-full max-w-[520px] overflow-hidden rounded-full bg-white/15">
          <div ref={barRef} className="h-full w-full origin-left" style={{ background: look.colour, transform: 'scaleX(0)' }} />
        </div>
        <div className="flex w-full max-w-[520px] items-center justify-between gap-2" style={{ zoom: Math.min(1.3, ov) }}>
          <button type="button" onClick={() => skip(-1)} disabled={n < 2} aria-label="まえの船" className="min-h-[48px] min-w-[48px] rounded-full border border-white/20 bg-black/45 text-lg disabled:opacity-30" data-testid="parade-prev">
            ⏮
          </button>
          <button type="button" onClick={(e) => onOpen(now.person.id, e.currentTarget, look)} className="min-h-[48px] min-w-0 flex-1 truncate rounded-full px-4 text-sm font-black" style={{ background: tint(look.colour, 0.85), color: '#06142a' }} data-testid="parade-island">
            {now.person.name}の島へ
          </button>
          <button type="button" onClick={() => skip(1)} disabled={n < 2} aria-label="つぎの船" className="min-h-[48px] min-w-[48px] rounded-full border border-white/20 bg-black/45 text-lg disabled:opacity-30" data-testid="parade-next">
            ⏭
          </button>
        </div>
        {next && <div className="max-w-full truncate text-[11px] font-bold text-white/60" data-testid="parade-upnext">つぎの船：{next.person.name}</div>}
      </div>
      <style>{PARADE_CSS}</style>
    </div>
  );
}

const PARADE_CSS = `
.msReflect{transform:scaleY(-1);transform-origin:50% 0;opacity:.3;-webkit-mask-image:linear-gradient(to bottom,rgba(0,0,0,.9),transparent 45%);mask-image:linear-gradient(to bottom,rgba(0,0,0,.9),transparent 45%);animation:msRipple 2.6s ease-in-out infinite alternate}
@keyframes msRipple{0%{transform:scaleY(-1) skewX(0deg) scaleX(1)}50%{transform:scaleY(-1.04) skewX(2.2deg) scaleX(1.02)}100%{transform:scaleY(-.97) skewX(-1.8deg) scaleX(.99)}}
.msGlint{background:radial-gradient(ellipse 18% 10% at 30% 50%,rgba(190,255,250,.16),transparent 70%),radial-gradient(ellipse 14% 8% at 70% 30%,rgba(210,190,255,.14),transparent 70%);animation:msGlint 9s ease-in-out infinite alternate}
@keyframes msGlint{from{transform:translateX(-8%)}to{transform:translateX(8%)}}
.msLyric{animation:msLy .35s cubic-bezier(.2,1.3,.4,1) both}
@keyframes msLy{from{opacity:0;transform:translateY(10px) scale(.94)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){.msGlint,.msLyric,.msReflect{animation:none}}
`;

// ═══ 島めぐり ═══════════════════════════════════════════════════════════════════════════════════════════════════

interface HopArt {
  sea: HTMLCanvasElement | null;
  isle: Record<'a' | 'b' | 'c', HTMLImageElement | null>;
  lighthouse: HTMLImageElement | null;
  minis: Map<string, HTMLImageElement | null>;
  mine: HTMLImageElement | null;
  tags: Map<string, HTMLCanvasElement>;
  glows: Map<string, HTMLCanvasElement>;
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
  const art = useRef<HopArt>({ sea: null, isle: { a: null, b: null, c: null }, lighthouse: null, minis: new Map(), mine: null, tags: new Map(), glows: new Map() });
  const input = useRef({ drag: null as null | { x: number; y: number; sx: number; sy: number; t: number }, keys: { l: false, r: false, u: false, d: false }, tiltX: 0, tiltY: 0 });
  const boat = useRef<Boat>({ x: LIGHTHOUSE.x + 40, y: LIGHTHOUSE.y + 420, vx: 0, vy: 0, right: true });
  const view = useRef({ k: 1, W: 390, H: 844, dpr: 1 });
  const audio = useRef({ id: '' as string, pending: '' as string, hook: 0, url: '', dock: 0, opened: false, nearId: '' as string });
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
    const fit = () => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      // the pixel budget: never more than ~2.4 M pixels a frame (an iPad Pro at full ratio would be 5.6 M)
      const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2.4e6 / (W * H)));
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
        const pass = (ox: number, oy: number, alpha: number) => {
          ctx.globalAlpha = alpha;
          const x0 = ((((-camX * k + ox) % tile) + tile) % tile) - tile;
          const y0 = ((((-camY * k + oy) % tile) + tile) % tile) - tile;
          for (let y = y0; y < H; y += tile) for (let x = x0; x < W; x += tile) ctx.drawImage(A.sea!, x, y, tile + 1, tile + 1);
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
            if (g) ctx.drawImage(g, x - sz * 0.75 * pulse, y - sz * 0.5 * pulse, sz * 1.5 * pulse, sz * 1.2 * pulse);
            const img = A.isle[s.base];
            if (img) ctx.drawImage(img, x - sz / 2, y - sz / 2 + Math.sin(t * 0.8 + s.y) * 2 * k, sz, sz);
            const m = A.minis.get(s.id);
            if (m) {
              const [dx, dy] = toS(s.dock.x, s.dock.y);
              const bs = BOAT_SIZE * 1.15 * k;
              const bob = Math.sin(t * 1.7 + s.x) * 3 * k;
              ctx.save();
              ctx.translate(dx, dy + bob);
              if (s.flip) ctx.scale(-1, 1);
              ctx.drawImage(m, -bs / 2, -bs * 0.7, bs, bs);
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
              if (A.lighthouse) ctx.drawImage(A.lighthouse, x - h * 0.28, y - h * 0.93, h * 0.5625, h);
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
          if (A.mine) {
            ctx.save();
            ctx.translate(x, y + bob);
            ctx.rotate(roll);
            // the minis face left: mirrored when sailing right
            if (b.right) ctx.scale(-1, 1);
            ctx.drawImage(A.mine, -bs / 2, -bs * 0.72, bs, bs);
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
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3" style={{ zIndex: 3 }} data-testid="show-load">
          <div className="h-14 w-14 animate-spin rounded-full border-4" style={{ borderColor: tint(MERCURY, 0.25), borderTopColor: MERCURY }} />
          <div className="text-sm text-white/80">船を出す準備中…</div>
        </div>
      )}
      {ready && hint && (
        <div className="pointer-events-none absolute left-0 right-0 text-center" style={{ top: 'calc(env(safe-area-inset-top) + 66px)', zIndex: 4, zoom: ov }}>
          <span className="inline-block rounded-full bg-black/55 px-4 py-1.5 text-[clamp(12px,3.4vw,16px)]">
            {hoverMouse() ? '← ↑ → ↓ で船を動かして、島をめぐろう' : '指の方へ船が進むよ。島に近づくとサビが聞こえる'}
          </span>
        </div>
      )}
      {/* docking: a small bar fills while you rest by the pier */}
      <div className="pointer-events-none absolute left-1/2 h-[6px] w-[120px] -translate-x-1/2 overflow-hidden rounded-full bg-white/20 transition-opacity" style={{ top: '64%', opacity: 0, zIndex: 4 }} aria-hidden>
        <div ref={dockRef} className="h-full w-full origin-left" style={{ background: MERCURY, transform: 'scaleX(0)' }} />
      </div>
      {near && nearSong && nearLook && (
        <div key={near.isle.id} className="msCard absolute inset-x-0 flex justify-center px-3" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 14px)', zIndex: 5 }} data-testid="hop-near">
          <div className="flex w-full max-w-[460px] items-center gap-3 rounded-2xl border p-2.5" style={{ zoom: Math.min(1.3, ov), borderColor: tint(nearLook.colour, 0.7), background: 'rgba(4,12,32,.8)', boxShadow: `0 0 20px ${tint(nearLook.colour, 0.35)}` }}>
            <img src={nearLook.src} alt="" className="h-12 w-12 shrink-0 object-contain" draggable={false} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-black" style={{ color: nearLook.colour }}>
                {nearSong.person.name}
              </div>
              <div className="truncate text-xs text-white/75">♪ {near.title || nearSong.work.title || ''}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                playSample('pop');
                const next = toggleLater(laterRef.current, nearSong.work.id);
                laterRef.current = next;
                setLater(next);
              }}
              aria-pressed={isLater}
              className="min-h-[44px] shrink-0 rounded-full border px-3 text-xs font-bold"
              style={{ borderColor: isLater ? '#ff7fb4' : 'rgba(255,255,255,.3)', color: isLater ? '#ff7fb4' : '#fff' }}
              data-testid="hop-later"
              data-on={isLater ? '1' : '0'}
            >
              {isLater ? '♥ あとで聞く' : '♡ あとで聞く'}
            </button>
            <button type="button" onClick={(e) => onOpen(near.isle.id, e.currentTarget, nearLook)} className="min-h-[44px] shrink-0 rounded-full px-3 text-xs font-black" style={{ background: nearLook.colour, color: '#06142a' }} data-testid="hop-open">
              島へ
            </button>
          </div>
        </div>
      )}
      <style href="mercury-hop-card" precedence="default">{`.msCard{animation:msCard .3s cubic-bezier(.2,1.2,.4,1) both}@keyframes msCard{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){.msCard{animation:none}}`}</style>
    </div>
  );
}
