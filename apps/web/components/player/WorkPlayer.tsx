'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { bandLayout, lyricWindow, type LyricLine, type Rect } from '@/lib/player/bands';

/**
 * M-R409 (client 2026-12-04): THE player for a work — the same on every planet (Mars's theater first; Mercury's songs,
 * the works a dachi sends on the Moon and the rest come onto it later). The work's picture stays square and is never
 * cropped (a film that is not square is fitted inside it); upright, a band above (title, maker) and below (lyrics, the
 * Obolo mark); sideways, the same bands left and right (lib/player/bands.ts). The bands' ground is the work's own
 * picture blurred (or its colour). It starts playing by itself (the tap that opened it is the browser's gesture for
 * sound): there is no ▶ to press first. While it plays the app's buttons are hidden; a tap brings them (〔もどる〕,
 * 〔絵だけ〕 — the square alone, no bands — or 〔帯つき〕, and the planet's own controls) and they hide again after a
 * while. The words never go over the picture. Saving it as a 9:16 / 16:9 / square film is the next step (not here yet).
 *
 * The controls are the planet's (`controls`): Mars (the default) only pause / play again and 〔もう一度〕 once it has
 * ended; Mercury will bring its own set later (previous / next, a swipe left / right between songs, going on to the
 * next by itself) — it gets the same handle (PlayerControls) and draws what it needs.
 */
export interface PlayerControls {
  playing: boolean;
  /** it has played to its end */
  ended: boolean;
  /** the browser held the sound back (no gesture): it waits for a tap on the planet's control */
  blocked: boolean;
  sec: number;
  duration: number | null;
  /** pause / go on */
  toggle: () => void;
  /** from the start again */
  replay: () => void;
}
export interface WorkPlayerProps {
  /** a film; with `loopVideo` a silent loop under `audio` */
  video?: string | null;
  loopVideo?: boolean;
  /** a song (or the film's sound, kept apart) */
  audio?: string | null;
  /** the work's picture (shown when there is no film, and blurred behind the bands) */
  pic?: string | null;
  title: string;
  maker?: string | null;
  lyrics?: readonly LyricLine[];
  /** how long it is, when known */
  seconds?: number | null;
  /** the bands' colour when there is no picture to blur */
  tint?: string;
  /** over the buttons when they show (e.g. 「〇〇のシアター」) */
  heading?: string | null;
  onBack?: () => void;
  /** it has played to its end */
  onEnded?: () => void;
  /** the planet's own controls, shown with the buttons on a tap (default: Mars's pause / play again / 〔もう一度〕) */
  controls?: (c: PlayerControls) => ReactNode;
  className?: string;
  style?: CSSProperties;
  /**
   * the sound is kept outside the player (Mercury: the song goes on under the home's mini-bar when the player is closed):
   * the player draws no <audio> of its own and reads the clock from here
   */
  clock?: PlayerControls & { seek?: (sec: number) => void };
  /** what band B shows instead of the plain lyric lines (Mercury: its scrolling lyrics and its buttons) */
  bandB?: (o: { rect: Rect; orient: 'portrait' | 'landscape'; sec: number }) => ReactNode;
  /** a swipe left (1: next) or right (-1: previous) over the player */
  onSwipe?: (dir: 1 | -1) => void;
  /** the place's own picture behind the bands instead of the work blurred (Venus's radio booth, client 2026-12-04) */
  ground?: string | null;
}

/** the buttons hide again this long after a tap */
const UI_HIDE_MS = 3200;

const box = (r: Rect): CSSProperties => ({ position: 'absolute', left: r.x, top: r.y, width: r.w, height: r.h });

export function WorkPlayer({ video, loopVideo = false, audio: ownAudio, pic, title, maker, lyrics = [], seconds, tint = '#1b1030', heading, onBack, onEnded, controls = marsControls, className = '', style, clock: outer, bandB, onSwipe, ground }: WorkPlayerProps) {
  // with the sound kept outside, the player plays no song of its own (a film still loops under it)
  const audio = outer ? null : ownAudio;
  const root = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 390, h: 844 });
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const fit = () => setSize({ w: el.clientWidth || 390, h: el.clientHeight || 844 });
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [bands, setBands] = useState(true);
  const lay = bandLayout(size.w, size.h, bands);

  // the clock: the song when there is one, else the film
  const vid = useRef<HTMLVideoElement>(null);
  const aud = useRef<HTMLAudioElement>(null);
  const clock = () => (audio ? aud.current : vid.current);
  const [playingIn, setPlaying] = useState(false);
  const [blockedIn, setBlocked] = useState(false);
  const [secIn, setSec] = useState(0);
  const [endedIn, setEnded] = useState(false);
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;
  const playing = outer ? outer.playing : playingIn;
  const blocked = outer ? outer.blocked : blockedIn;
  const sec = outer ? outer.sec : secIn;
  const ended = outer ? outer.ended : endedIn;
  useEffect(() => {
    const els = [vid.current, aud.current].filter(Boolean) as HTMLMediaElement[];
    if (!els.length) return;
    let live = true;
    Promise.all(els.map((e) => e.play()))
      .then(() => live && setPlaying(true))
      .catch(() => live && setBlocked(true)); // the browser wants a tap first
    return () => {
      live = false;
      els.forEach((e) => e.pause());
    };
  }, [video, audio]);
  // a work with no sound and no film (a placeholder picture): it plays for its seconds, then it has ended
  useEffect(() => {
    if (outer || video || ownAudio || !seconds) return;
    setPlaying(true);
    const t = setTimeout(() => {
      setPlaying(false);
      setEnded(true);
      onEndedRef.current?.();
    }, seconds * 1000);
    return () => clearTimeout(t);
  }, [outer, video, ownAudio, seconds]);
  const toggleIn = () => {
    const els = [vid.current, aud.current].filter(Boolean) as HTMLMediaElement[];
    if (!els.length) return;
    if (playing) {
      els.forEach((e) => e.pause());
      setPlaying(false);
    } else {
      void Promise.all(els.map((e) => e.play()))
        .then(() => {
          setPlaying(true);
          setBlocked(false);
          setEnded(false);
        })
        .catch(() => setBlocked(true));
    }
  };
  const replayIn = () => {
    const els = [vid.current, aud.current].filter(Boolean) as HTMLMediaElement[];
    els.forEach((e) => {
      e.currentTime = 0;
    });
    setSec(0);
    setEnded(false);
    void Promise.all(els.map((e) => e.play()))
      .then(() => {
        setPlaying(true);
        setBlocked(false);
      })
      .catch(() => setBlocked(true));
  };

  const toggle = outer ? outer.toggle : toggleIn;
  const replay = outer ? outer.replay : replayIn;
  // a swipe sideways (not a tap): previous / next
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);

  // the buttons: hidden while it plays, a tap shows them for a while
  const [ui, setUi] = useState(false);
  useEffect(() => {
    if (!ui || !playing) return;
    const t = setTimeout(() => setUi(false), UI_HIDE_MS);
    return () => clearTimeout(t);
  }, [ui, playing]);
  // no ▶ waiting to be pressed: only a tap shows them (or the browser holding the sound back, or the end)
  const showUi = ui || blocked || ended;

  const words = lyricWindow(lyrics, sec, lay.orient === 'portrait' ? 2 : 4, seconds ?? clock()?.duration ?? null);
  const end = () => {
    setPlaying(false);
    setEnded(true);
    onEnded?.();
  };
  const sq = lay.square;
  const titleSize = Math.max(16, Math.min(28, (lay.a ? Math.min(lay.a.w, 600) : 390) / 14));

  return (
    <div
      ref={root}
      className={`relative h-full w-full overflow-hidden select-none ${className}`}
      style={{ background: tint, ...style }}
      onClick={() => {
        if (swiped.current) {
          swiped.current = false;
          return;
        }
        setUi((u) => !u);
      }}
      onPointerDown={(e) => {
        swipe.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        const st = swipe.current;
        swipe.current = null;
        if (!st || !onSwipe) return;
        const dx = e.clientX - st.x;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(e.clientY - st.y) * 1.5) {
          swiped.current = true;
          onSwipe(dx < 0 ? 1 : -1);
        }
      }}
      data-testid="work-player"
      data-orient={lay.orient}
      data-bands={bands ? '1' : '0'}
      data-playing={playing ? '1' : '0'}
    >
      {/* the bands' ground: the work blurred */}
      {ground && bands ? (
        <div aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundImage: `url(${ground})`, backgroundSize: 'cover', backgroundPosition: 'center', filter: 'brightness(0.8)' }} data-testid="player-ground" />
      ) : (
        pic && bands && <div aria-hidden className="pointer-events-none absolute inset-[-10%]" style={{ backgroundImage: `url(${pic})`, backgroundSize: 'cover', backgroundPosition: 'center', filter: 'blur(28px) brightness(0.5) saturate(1.3)' }} />
      )}
      {!bands && <div aria-hidden className="pointer-events-none absolute inset-0 bg-black" />}

      {/* the square: never cropped */}
      <div style={{ ...box(sq), background: '#000', overflow: 'hidden', boxShadow: bands ? '0 10px 40px rgba(0,0,0,.55)' : undefined }} data-testid="player-square">
        {/* a picture or film that is not square: fitted whole, its own blur behind it (never cropped) */}
        {pic && <div aria-hidden className="pointer-events-none absolute inset-[-8%]" style={{ backgroundImage: `url(${pic})`, backgroundSize: 'cover', backgroundPosition: 'center', filter: 'blur(18px) brightness(0.55)' }} />}
        {video ? (
          <video ref={vid} src={video} poster={pic ?? undefined} playsInline muted={loopVideo} loop={loopVideo} onEnded={loopVideo ? undefined : end} onTimeUpdate={audio ? undefined : (e) => setSec(e.currentTarget.currentTime)} className="relative h-full w-full object-contain" />
        ) : pic ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pic} alt="" draggable={false} className="relative h-full w-full object-contain" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-5xl">🎬</div>
        )}
      </div>
      {audio && <audio ref={aud} src={audio} onEnded={end} onTimeUpdate={(e) => setSec(e.currentTarget.currentTime)} />}

      {/* band A: the title and who made it */}
      {lay.a && (
        <div style={box(lay.a)} className="pointer-events-none flex flex-col items-center justify-center gap-1 px-5 text-center text-white" data-testid="band-a">
          <div className="line-clamp-2 font-black leading-tight [text-shadow:0_2px_8px_rgba(0,0,0,.7)]" style={{ fontSize: titleSize }}>
            {title}
          </div>
          {maker && <div className="text-[13px] font-bold opacity-80 [text-shadow:0_1px_4px_rgba(0,0,0,.8)]">{maker}</div>}
        </div>
      )}

      {/* band B: the lyrics (never over the picture) and the Obolo mark */}
      {lay.b && (
        <div style={box(lay.b)} className={`${bandB ? '' : 'pointer-events-none '}flex flex-col items-center justify-center px-5 text-center text-white`} data-testid="band-b">
          {bandB ? (
            bandB({ rect: lay.b, orient: lay.orient, sec })
          ) : (
            <div className="flex flex-col gap-1.5" data-testid="band-lyrics">
              {words.lines.map((l, i) => (
                <div key={`${sec > 0 ? Math.floor(sec) : 0}-${i}-${l}`} className={`font-bold leading-snug [text-shadow:0_1px_6px_rgba(0,0,0,.8)] ${i === 0 ? 'text-[17px] opacity-100' : 'text-[14px] opacity-60'}`}>
                  {l}
                </div>
              ))}
            </div>
          )}
          <div className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-1 text-[11px] font-black tracking-widest opacity-70" data-testid="obolo-mark">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="" className="h-4 w-4" draggable={false} />
            Obolo
          </div>
        </div>
      )}

      {/* the buttons: shown on a tap, hidden while it plays */}
      <div className={`absolute inset-0 transition-opacity duration-300 ${showUi ? 'opacity-100' : 'pointer-events-none opacity-0'}`} data-testid="player-ui" data-shown={showUi ? '1' : '0'}>
        <div className="pt-safe absolute inset-x-0 top-0 flex items-center justify-between gap-2 bg-gradient-to-b from-black/70 to-transparent px-3 pb-6 pt-3">
          {onBack ? (
            <button
              type="button"
              className="rounded-full border border-white/40 bg-black/50 px-4 py-1.5 text-sm font-black text-white"
              onClick={(e) => {
                e.stopPropagation();
                onBack();
              }}
              data-testid="player-back"
            >
              ← もどる
            </button>
          ) : (
            <span />
          )}
          {heading && <div className="min-w-0 flex-1 truncate text-center text-sm font-black text-white/90">{heading}</div>}
          <button
            type="button"
            className="rounded-full border border-white/40 bg-black/50 px-4 py-1.5 text-sm font-black text-white"
            onClick={(e) => {
              e.stopPropagation();
              setBands((b) => !b);
            }}
            data-testid="player-bands"
          >
            {bands ? '絵だけ' : '帯つき'}
          </button>
        </div>
        {(video || audio || outer) && controls({ playing, ended, blocked, sec, duration: seconds ?? clock()?.duration ?? null, toggle, replay })}
      </div>
    </div>
  );
}

/** Mars (and the default): pause / play again in the middle, 〔もう一度〕 once it has ended — no other buttons */
export function marsControls(c: PlayerControls): ReactNode {
  const btn = 'absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/50 bg-black/55 text-white';
  if (c.ended)
    return (
      <button
        type="button"
        className={`${btn} px-6 py-3 text-base font-black`}
        onClick={(e) => {
          e.stopPropagation();
          c.replay();
        }}
        data-testid="player-replay"
      >
        ↻ もう一度
      </button>
    );
  return (
    <>
      <button
        type="button"
        aria-label={c.playing ? '止める' : '続ける'}
        className={`${btn} h-16 w-16 text-2xl`}
        onClick={(e) => {
          e.stopPropagation();
          c.toggle();
        }}
        data-testid="player-toggle"
      >
        {c.playing ? '❚❚' : '▶'}
      </button>
      {c.blocked && <div className="absolute inset-x-0 top-[62%] text-center text-xs font-bold text-white/80">タップすると、音が出ます</div>}
    </>
  );
}
