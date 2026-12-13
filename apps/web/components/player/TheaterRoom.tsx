"use client";

import { FitText } from "./controls/FitText";
import { STRIP_FADE } from "@/lib/player/stripFade";
import type { HomeWork } from "@obolo/shared";
import { marsColourHex, marsColourOf, TRIP_WATCHED_SHARE } from "@obolo/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { holdMusic } from "@/lib/planetTemplate/sfx";
import { lyricWindow } from "@/lib/player/bands";
import { DOUBLE_TAP_MS, DoubleTap, isSwipeDown, sideOf, TAP_SLOP } from "@/lib/player/gestures";
import { PinchTracker } from "@/lib/planetTemplate/pinch";
import { firstPoster, MARS_ROOM_NAMES, marsRiderPicture, marsRoomLayoutOf, otherWork, POSTER_SIZE, POSTER_STEP, posterAfterDrag, posterAt, reportMarsPlayed, roomBox, roomOf, roomPicture, screenZoom } from "@/lib/player/marsRoom";
import { roomLabel } from "@/lib/player/rooms";
import { signalTheater, theaterOf } from "@/lib/player/theater";
import { CONTROL_KEYFRAMES, MAGIC_ROUND, MAGIC_SERIF, SeekBar, TransportButtons, tint } from "./controls";
import { GlowPill, PillGlyph } from "./controls/GlowPill";
import { RoomButtons } from "./RoomButtons";
import { BlurFill, EndCard, FullscreenChrome, FullscreenLine, IdleScreen, Leader, LEADER_MS, PlaceholderPoster, PooledMedia, Preload, SCREEN_KEYFRAMES, useChrome, useFullscreen, usePlaceAmbience, useStageScale } from "./stage";
import { GestureHint, useGestures } from "./useGestures";
import { installMediaPrimer } from "@/lib/player/mediaPool";
import { stageSize } from "@/lib/planetTemplate/viewport";
import { useWideStage } from "./stage/wide";
import { BuyButton, usePouch } from "../pouch/Pouch";
import { POUCH_TRAILER_SECONDS, POUCH_WORDS } from "@obolo/shared";

// client 2026-12-06 (iPhone の音): the first tap on the page unlocks the theater's kept media elements for sound
installMediaPrimer();

/** client 2026-12-06: how the film shows — the leader on the room's screen, then the film over the whole screen, then out */
type Stage = "leader" | "full" | "out";
/** the film's layer going back onto the room's screen (← / swipe down) before the lights come back */
const OUT_MS = 420;
/** a theater with fewer films than this shows empty frames for the next ones (their own theater) */
const FEW_FILMS = 3;

/** the theater's light: the Mars pink of the old theater */
const GLOW = "#ff7ad9";

/** someone whose works the theater can play (⏭ picks a random work of another one) */
export interface TheaterPoolPerson {
  id: string;
  name: string;
  works: readonly HomeWork[];
}
export interface TheaterStripPerson extends TheaterPoolPerson {
  figure: string | null;
  mine?: boolean;
  rest?: boolean;
}

/** what is playing on the screen: the work, whose it is */
interface Now {
  work: HomeWork;
  makerId: string;
  maker: string;
}

/**
 * 〔マイシアター〕/〔〇〇のシアター〕 (client 2026-12-05, 火星の作り直し phase 2 — Mercury's island for Mars): the person's
 * flying theater room (one of the painted rooms, fixed per person), their rider (client 2026-12-06: them on their glowing disc; the room in their colour) hovering beside the big square screen,
 * their films as square framed posters floating on an arc in front of it (swipe left/right). A poster tapped: the camera
 * moves in on the screen and the film plays there, square (its poster while it loads), with the shared glass controls —
 * ⏮ ⏯ ⏭ (⏭: a random film of ANOTHER person; theirs plays on in this room), the seek bar, the line being sung. ← or a
 * swipe down: the film stops and the camera moves back out; again: the page closes. The home's music is turned down while
 * the room is open and silent while a film plays.
 */
export function TheaterRoom({
  personId,
  name,
  mine,
  works,
  rider,
  colour: colourIn,
  start = null,
  pool = [],
  onBack,
  strip,
  heart,
  onVisit,
  arrive = false,
  leaving = false,
  onShow,
  filmOnly = false,
  queue,
  onWatched,
}: {
  personId: string;
  name: string;
  mine: boolean;
  works: readonly HomeWork[];
  /** their rider (them on their glowing disc when painted, else the empty disc) */
  rider: string | null;
  /** their member colour (the room's colour, the disc's glow); none: the stable one of their id */
  colour?: string | null;
  /** a film to play at once (the rider tapped on the home → 〔シアターで観る〕) */
  start?: HomeWork | null;
  /** the people ⏭ may pick from (the home's) */
  pool?: readonly TheaterPoolPerson[];
  onBack: () => void;
  /** the people on the home in a row at the top (the person page): a tap opens their theater */
  strip?: { people: readonly TheaterStripPerson[]; onPick: (id: string) => void };
  heart?: { on: boolean; toggle: () => void } | null;
  /** the end card's 〔この人のシアターへ〕 (none: the strip's pick, else no button) */
  onVisit?: (id: string) => void;
  /** came in through the warp: the room comes out of the light */
  arrive?: boolean;
  /** the warp back is drawn over it: the room fades away */
  leaving?: boolean;
  /** client 2026-12-07 (火星のショー): 〔ショー〕 in your own theater opens the planet's show */
  onShow?: () => void;
  /**
   * audit 2026-12-07 (every show alike): opened from the show for one film — closing the film (← / swipe down) goes
   * straight back to the show, as a book / game / goods / radio opened from the other planets' shows does
   */
  filmOnly?: boolean;
  /**
   * client 2026-12-13 (旅 〔まとめて観る〕): these works back to back, in order — ⏭ / ⏮ and the end card follow the queue
   * (no one else's after the last); `start` is its first
   */
  queue?: readonly HomeWork[];
  /** a film played to TRIP_WATCHED_SHARE of its length (or to its end): once per film */
  onWatched?: (w: HomeWork) => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [size, setSize] = useState({ w: 390, h: 844 });
  useEffect(() => {
    setMounted(true);
    // client 2026-12-06 (パソコンの横長も): an ultrawide screen lays the room out on its centred stage
    const f = () => { const st = stageSize(window.innerWidth, window.innerHeight); setSize({ w: st.W, h: st.H }); };
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  const colour = colourIn ?? marsColourOf({ id: personId });
  const room = roomOf(personId, colour);
  const glowHex = marsColourHex(colour);
  const lay = marsRoomLayoutOf(room);
  const films = useMemo(() => {
    const out: HomeWork[] = start ? [start] : [];
    for (const w of works) if (!out.some((x) => x.id === w.id)) out.push(w);
    return out;
  }, [start, works]);
  const [focus, setFocus] = useState(() => (start ? 0 : firstPoster(works.length)));
  const [drag, setDrag] = useState(0);
  const [now, setNow] = useState<Now | null>(() => (start ? { work: start, makerId: personId, maker: name } : null));
  const [stage, setStage] = useState<Stage | null>(() => (start ? "leader" : null));
  /** the film just ended and what plays after it (the end card) */
  const [end, setEnd] = useState<{ cur: Now; next: Now | null } | null>(null);
  /** the thin controls over the fullscreen film (a tap shows them a moment) */
  const chromeUi = useChrome();
  const chrome = chromeUi.shown;
  /** the browser held the film back until a tap (no sound without one): a big ▶ asks for it */
  const [blocked, setBlocked] = useState(false);
  const outTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<{ x: number; y: number; arc: boolean } | null>(null);
  // the shared gestures (lib/player/gestures.ts): a double tap cheers, two fingers apart show the film alone (together:
  // the words and the controls back; with no film: back out of the room); a tap on the film pauses / plays on
  // client 2026-12-06 (マウスとキーボードでも): ← → / Space / Esc do what the swipes and the tap do
  const cheers = useGestures({
    // client 2026-12-06 (audit M6): on the idle screen too — ← → choose the film in front, Space starts it
    onNext: now ? () => next() : films.length > 1 ? () => setFocus((f) => (f + 1) % films.length) : undefined,
    onPrev: now ? () => prev() : films.length > 1 ? () => setFocus((f) => (f - 1 + films.length) % films.length) : undefined,
    onToggle: now ? () => toggle() : films.length ? () => playOwn(focus) : undefined,
    onClose: () => (now ? stop() : onBack()),
  });
  // audit H2: the landscape panel grows with a big screen (1 on phones, up to 2× on a 1080p / 1440p screen)
  const panelK = useStageScale();
  const pinch = useRef(new PinchTracker());
  const pinched = useRef(false);
  const taps = useRef(new DoubleTap());
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [bare, setBare] = useState(false);
  useEffect(
    () => () => {
      for (const t of [tapTimer.current, outTimer.current]) if (t) clearTimeout(t);
    },
    [],
  );

  // the story's home waits while the theater is open; the music goes down while open, silent while a film plays
  const played = useRef(new Set<string>());
  useEffect(() => {
    signalTheater(true);
    const release = holdMusic(0.3);
    const seen = played.current;
    return () => {
      release();
      signalTheater(false);
      reportMarsPlayed([...seen]);
    };
  }, []);
  useEffect(() => {
    if (!now) return;
    played.current.add(now.makerId);
    return holdMusic(0);
  }, [now]);

  // the film on the screen and its clock
  const src = useMemo(() => (now ? theaterOf(now.work, now.maker) : null), [now]);
  const vid = useRef<HTMLMediaElement | null>(null);
  const aud = useRef<HTMLMediaElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [sec, setSec] = useState(0);
  const [duration, setDuration] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const clock = () => (src?.audio ? aud.current : vid.current);
  // a film with neither picture nor sound that plays (a poster held for its seconds): its own clock
  const held = !!src && !src.video && !src.audio;
  useEffect(() => {
    setSec(0);
    setDuration(src?.seconds ?? null);
    setReady(false);
    // the media say when they really play (a browser may hold back sound until a tap: the big ▶ then starts it)
    setPlaying(false);
  }, [src]);

  // client 2026-12-06 (没入感): the leader counts down on the room's screen, then the film fills the whole screen
  useEffect(() => {
    if (stage !== "leader") return;
    const t = setTimeout(() => setStage("full"), LEADER_MS);
    return () => clearTimeout(t);
  }, [stage, now]);
  // the film starts once it is over the whole screen (it loaded behind the leader)
  useEffect(() => {
    if (stage !== "full" || !src) return;
    if (held) return setPlaying(true);
    const c = src.audio ? aud.current : vid.current;
    if (!c) return;
    try {
      c.currentTime = 0;
    } catch {
      // not loaded yet: it starts at 0 anyway
    }
    c.play().then(
      () => setBlocked(false),
      () => setBlocked(true),
    );
    if (src.audio && vid.current) void vid.current.play().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, src]);
  // the real fullscreen where the browser has it (desktop, Android, iPad); an iPhone keeps the layer over the page.
  // The browser's own way out (Esc, the iPad's gesture): back to the theater (the shared stage, ./stage)
  useFullscreen(rootRef, stage === "full", () => stopRef.current());

  // the theater's air (a murmur; the buzzer as each film's leader starts), gone while a film plays
  const nowSeq = useRef({ now, n: 0 });
  if (nowSeq.current.now !== now) nowSeq.current = { now, n: nowSeq.current.n + 1 };
  usePlaceAmbience("theater", !leaving && (stage === null || stage === "leader"), stage === "leader" ? String(nowSeq.current.n) : null);
  useEffect(() => {
    if (!held || !playing) return;
    const t0 = performance.now() - sec * 1000;
    const id = setInterval(() => {
      const s = (performance.now() - t0) / 1000;
      setSec(s);
      if (src?.seconds && s >= src.seconds) ended();
    }, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [held, playing, src]);

  const playFilm = (n: Now) => {
    if (outTimer.current) clearTimeout(outTimer.current);
    outTimer.current = null;
    setEnd(null);
    setBlocked(false);
    // already over the whole screen (⏭, the next on the end card): straight on; else the leader first
    setStage((s) => (s === "full" ? "full" : "leader"));
    setNow({ ...n });
    const k = films.findIndex((w) => w.id === n.work.id);
    if (k >= 0) setFocus(k);
  };
  const playOwn = (k: number) => {
    const w = films[(k + films.length) % films.length];
    if (w) playFilm({ work: w, makerId: personId, maker: name });
  };
  /** ← / swipe down: the film goes back onto the room's screen, the lights come back, the camera moves out */
  const stop = () => {
    vid.current?.pause();
    aud.current?.pause();
    setEnd(null);
    chromeUi.hide();
    setBlocked(false);
    if (filmOnly) return onBack();
    if (!now || stage === "out") return;
    setStage("out");
    if (outTimer.current) clearTimeout(outTimer.current);
    outTimer.current = setTimeout(() => {
      outTimer.current = null;
      setNow(null);
      setStage(null);
      setPlaying(false);
      setBare(false);
    }, OUT_MS);
  };
  const stopRef = useRef(stop);
  stopRef.current = stop;
  const showChrome = chromeUi.show;
  const qNow = (w: HomeWork): Now => ({ work: w, makerId: w.author.id, maker: w.author.name });
  const qAt = (cur: Now | null) => (queue && cur ? queue.findIndex((w) => w.id === cur.work.id) : -1);
  /** what plays after `cur`: the queue's next (a queue: nothing after its last); else the person's next film, else someone else's (a random one), else none */
  const nextOf = (cur: Now): Now | null => {
    if (queue) {
      const k = qAt(cur);
      return k >= 0 && k + 1 < queue.length ? qNow(queue[k + 1]) : null;
    }
    const k = films.findIndex((w) => w.id === cur.work.id);
    if (cur.makerId === personId && k >= 0 && k + 1 < films.length) return { work: films[k + 1], makerId: personId, maker: name };
    const o = otherWork(pool, personId);
    if (o) return { work: o.work, makerId: o.id, maker: o.name };
    if (cur.makerId !== personId && films[0]) return { work: films[0], makerId: personId, maker: name };
    return null;
  };
  const visit = onVisit ?? (strip ? strip.onPick : null);
  // client 2026-12-13: watched once played to TRIP_WATCHED_SHARE (the trip's slot frees up)
  const watchedIds = useRef(new Set<string>());
  const markWatched = (w: HomeWork) => {
    if (!onWatched || watchedIds.current.has(w.id)) return;
    watchedIds.current.add(w.id);
    onWatched(w);
  };
  // client 2026-12-13 (ポーチ, behind its switch): a work for sale not bought plays its 予告 (POUCH_TRAILER_SECONDS), then
  // stops on 〔8円で観る〕 — never a surprise: the gold 8 showed before it was taken
  const pouch = usePouch();
  const [boughtNow, setBoughtNow] = useState<ReadonlySet<string>>(new Set());
  const locked = !!now && !!pouch.view?.on && (now.work.price ?? 0) > 0 && !now.work.owned && !boughtNow.has(now.work.id);
  const gate = locked && sec >= POUCH_TRAILER_SECONDS;
  useEffect(() => {
    if (!gate) return;
    const c = src?.audio ? aud.current : vid.current;
    c?.pause();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gate]);
  useEffect(() => {
    if (locked) return; // a trailer is not "watched"
    if (now && duration && duration > 0 && sec >= duration * TRIP_WATCHED_SHARE) markWatched(now.work);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sec, duration, now]);
  const next = () => {
    if (queue) {
      const n = now ? nextOf(now) : null;
      if (n) playFilm(n);
      return;
    }
    const o = otherWork(pool, personId);
    if (o) playFilm({ work: o.work, makerId: o.id, maker: o.name });
    else playOwn(films.findIndex((w) => w.id === now?.work.id) + 1);
  };
  const prev = () => {
    const c = clock();
    if (c && c.currentTime > 3) {
      c.currentTime = 0;
      return;
    }
    if (queue) {
      const k = qAt(now);
      if (k > 0) playFilm(qNow(queue[k - 1]));
      return;
    }
    if (now?.makerId !== personId) return playOwn(focus);
    playOwn(films.findIndex((w) => w.id === now?.work.id) - 1);
  };
  const toggle = () => {
    const c = clock();
    if (held) return setPlaying((p) => !p);
    if (!c) return;
    if (c.paused) {
      void c.play().catch(() => setPlaying(false));
      if (src?.audio && vid.current) void vid.current.play().catch(() => undefined);
    } else {
      c.pause();
      vid.current?.pause();
    }
  };
  const seek = (s: number) => {
    const c = clock();
    if (c) c.currentTime = s;
    setSec(s);
  };
  function ended() {
    if (!now) return;
    markWatched(now.work);
    signalTheater(true, now.work.id);
    // client 2026-12-06: the end card (もう一度 / 次の作品 / この人のシアターへ / もどる; the next by itself after 5 s)
    setPlaying(false);
    chromeUi.hide();
    setEnd({ cur: now, next: nextOf(now) });
  }
  const media = {
    onPlay: () => setPlaying(true),
    onPause: () => setPlaying(false),
    onTimeUpdate: (e: { currentTarget: HTMLMediaElement }) => setSec(e.currentTarget.currentTime),
    onLoadedMetadata: (e: { currentTarget: HTMLMediaElement }) => Number.isFinite(e.currentTarget.duration) && setDuration(e.currentTarget.duration),
    onEnded: () => ended(),
    onError: () => ended(),
  };

  // client 2026-12-06 (パソコンの横長も): an ultrawide screen keeps the room a centred stage
  const wide = useWideStage(roomPicture(room));
  if (!mounted) return null;
  const land = size.w > size.h;
  const box = roomBox(size.w, size.h);
  const areaW = land ? box.width : size.w;
  const px = (fx: number) => box.left + fx * box.width;
  const py = (fy: number) => box.top + fy * box.height;
  const scr = { cx: px(lay.screen[0]), cy: py(lay.screen[1]), s: lay.screen[2] * box.width };
  const target = land ? { x: areaW / 2, y: size.h * 0.46, s: Math.min(areaW * 0.86, size.h * 0.72) } : { x: size.w / 2, y: size.h * 0.34, s: Math.min(size.w * 0.92, size.h * 0.46) };
  const zoom = screenZoom({ ...scr, target, box, w: areaW, h: size.h });
  const z = now ? zoom : { scale: 1, x: 0, y: 0 };
  // the screen where it is now on the page (the film is drawn there at its full size, so it stays sharp)
  const shown = { left: z.x + z.scale * (scr.cx - scr.s / 2), top: z.y + z.scale * (scr.cy - scr.s / 2), s: z.scale * scr.s };
  const ease = "cubic-bezier(.22,.8,.18,1)";
  const move = `.75s ${ease}`;
  const posterD = POSTER_SIZE * box.width;
  const riderW = lay.rider[2] * box.width;
  // all of the rider on the page (a tall phone crops the room's sides; landscape fades its right edge) — it hovers
  // under the screen's bottom edge, so moving it in never puts it on the screen (marsRoomLayoutOf)
  const riderLeft = Math.min(px(lay.rider[0]) - riderW / 2, (land ? areaW * 0.93 : size.w - 6) - riderW);
  const title = roomLabel("mars", name, mine);
  const roomName = MARS_ROOM_NAMES[room] ?? "";
  const lyrics = src?.lyrics ?? [];
  // the line being sung (timed words), or the words going by with the time (untimed)
  const line = lyricWindow(lyrics, sec, 1, duration).lines[0] ?? "";
  const nowTitle = src?.title || now?.work.title || "";
  // the film that comes next (the person's next one while theirs plays; the one in front while none plays): it loads early
  const upWork = queue ? (now ? nextOf(now)?.work : queue[0]) : now ? (now.makerId === personId ? films[films.findIndex((w) => w.id === now.work.id) + 1] : undefined) : films[focus];
  const upcoming = upWork && upWork.id !== now?.work.id ? (theaterOf(upWork, upWork.author?.name ?? name).video ?? null) : null;

  const controls = (
    <div className="flex w-full max-w-[340px] flex-col items-stretch gap-1" data-testid="theater-controls" onPointerDown={(e) => e.stopPropagation()}>
      <SeekBar sec={sec} duration={duration} color={GLOW} onSeek={held ? undefined : seek} playing={playing} testId="theater-progress" />
      <div className="mt-1 flex items-center justify-center gap-4">
        <TransportButtons playing={playing} color={GLOW} onPrev={prev} onToggle={toggle} onNext={next} testIds={{ toggle: "theater-toggle", next: "theater-next", prev: "theater-prev" }} />
      </div>
    </div>
  );

  return createPortal(
    <>
    {wide.back}
    <div
      ref={rootRef}
      className="fixed inset-0 z-[1000] touch-none overflow-hidden bg-[#0b0618] text-white select-none"
      // audit M10: never a dark first moment — the room's own light (its colour) shows while its picture loads
      style={{ backgroundImage: `radial-gradient(ellipse at 50% 35%, ${tint(GLOW, 0.35)}, #1a0c2e 55%, #0b0618)`, ...wide.style, animation: arrive && !leaving ? "theaterArrive .65s cubic-bezier(.2,.8,.2,1) both" : undefined, opacity: leaving ? 0 : 1, transform: leaving ? "scale(.94)" : undefined, transition: "opacity .35s, transform .35s" }}
      data-testid="theater-room"
      data-room={room}
      data-zoomed={now ? "1" : "0"}
      data-stage={stage ?? "room"}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => {
        e.stopPropagation();
        pinch.current.down(e.pointerId, e.clientX, e.clientY);
        if (pinch.current.count >= 2) {
          pinched.current = true;
          startRef.current = null;
          setDrag(0);
          return;
        }
        pinched.current = false;
        startRef.current = { x: e.clientX, y: e.clientY, arc: !now && e.clientY > py(lay.arc) - posterD * 1.3 && e.clientX < areaW };
      }}
      onPointerMove={(e) => {
        if (pinch.current.count >= 2) {
          const k = pinch.current.move(e.pointerId, e.clientX, e.clientY);
          if (k === "out" && now) setBare(true);
          if (k === "in") {
            if (!now) onBack();
            else if (bare) setBare(false);
            else stop();
          }
          return;
        }
        const s = startRef.current;
        if (s?.arc && Math.abs(e.clientX - s.x) > Math.abs(e.clientY - s.y)) setDrag((e.clientX - s.x) / (box.width * POSTER_STEP));
      }}
      onPointerCancel={(e) => {
        pinch.current.up(e.pointerId);
        startRef.current = null;
        setDrag(0);
      }}
      onPointerUp={(e) => {
        pinch.current.up(e.pointerId);
        const s = startRef.current;
        startRef.current = null;
        if (!s || pinched.current) return;
        const dx = e.clientX - s.x;
        const dy = e.clientY - s.y;
        if (s.arc && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) {
          setFocus((f) => posterAfterDrag(f, dx / (box.width * POSTER_STEP), films.length));
          setDrag(0);
          return;
        }
        setDrag(0);
        if (end) return;
        if (isSwipeDown(dx, dy, size.h)) return now ? stop() : onBack();
        const side = now && stage === "full" ? sideOf(dx, dy) : null;
        if (side) return side === 1 ? next() : prev();
        if (Math.hypot(dx, dy) >= TAP_SLOP) return;
        // a tap: the second of two is a cheer; one alone on the film pauses / plays on and shows the thin controls
        // (after waiting for a second tap); on the leader it starts the film at once
        if (tapTimer.current) clearTimeout(tapTimer.current);
        tapTimer.current = null;
        if (taps.current.tap(performance.now(), e.clientX, e.clientY)) return cheers.cheer(e.clientX, e.clientY);
        if (stage === "leader") return setStage("full");
        if (stage === "full")
          tapTimer.current = setTimeout(() => {
            tapTimer.current = null;
            toggle();
            showChrome();
          }, DOUBLE_TAP_MS);
      }}
    >
      {land && <img src={roomPicture(room)} alt="" className="pointer-events-none absolute inset-0 h-full w-full max-w-none scale-110 object-cover opacity-45 blur-2xl" draggable={false} />}

      {/* the room: its picture, the rider and the posters move together with the camera */}
      <div className="absolute top-0 left-0 overflow-hidden" style={{ width: areaW, height: size.h, ...(land ? { WebkitMaskImage: "linear-gradient(90deg, #000 88%, transparent)", maskImage: "linear-gradient(90deg, #000 88%, transparent)" } : {}) }}>
        <div className="absolute top-0 left-0" style={{ width: size.w, height: size.h, transformOrigin: "0 0", transform: `translate3d(${z.x}px, ${z.y}px, 0) scale(${z.scale})`, transition: `transform ${move}`, willChange: "transform" }} data-testid="theater-stage">
          <img src={roomPicture(room)} alt="" className="pointer-events-none absolute max-w-none object-cover" style={{ left: box.left, top: box.top, width: box.width, height: box.height }} draggable={false} fetchPriority="high" decoding="async" data-testid="theater-picture" />

          {/* their rider, hovering in the open air beside the screen (it bobs; their colour glows under the disc) */}
          {rider && (
            <div className="pointer-events-none absolute" style={{ left: riderLeft, top: py(lay.rider[1]) - riderW * 0.75, width: riderW, aspectRatio: "2 / 3", animation: "theaterHover 5.5s ease-in-out infinite", opacity: now ? 0 : 1, transition: "opacity .5s" }} data-testid="theater-rider">
              <i className="absolute inset-x-[16%] bottom-[2%] block h-[9%] rounded-[50%] blur-md" style={{ background: `${glowHex}73` }} />
              <img src={rider} alt="" className="relative block h-full w-full object-contain" style={{ filter: `drop-shadow(0 0 8px ${glowHex}66)` }} draggable={false} />
            </div>
          )}

          {/* their own theater with few films: empty frames on the arc where the next ones will hang */}
          {mine &&
            films.length < FEW_FILMS &&
            // on both sides of the films, so the arc stays balanced (one film: an empty frame left and right of it)
            Array.from({ length: FEW_FILMS - films.length }, (_, i) => (i % 2 === 0 ? films.length + i / 2 : -1 - (i - 1) / 2)).map((k) => {
              const at = posterAt(k - focus + drag, lay.arc);
              if (at.opacity <= 0) return null;
              const d = posterD * at.scale;
              return (
                <span
                  key={`empty-${k}`}
                  className="pointer-events-none absolute"
                  style={{ left: Math.min(Math.max(px(at.x) - d / 2, 4), areaW - d - 4), top: Math.min(py(at.y) - d / 2, size.h - d - 34), width: d, opacity: at.opacity * (now ? 0 : 0.92), zIndex: at.z, transition: drag ? "none" : "left .35s, top .35s, width .35s, opacity .45s", animation: `theaterFloat ${5 + (k % 3) * 0.6}s ease-in-out ${-(k % 4) * 1.1}s infinite` }}
                >
                  <PlaceholderPoster d={d} glow={glowHex} />
                </span>
              );
            })}

          {/* the dark that falls over the room as a film begins (the screen stays lit) */}
          <i className="pointer-events-none absolute inset-0 block bg-[#05020c]" style={{ opacity: now && stage !== "out" ? 0.72 : 0, transition: "opacity .6s ease" }} data-testid="theater-dim" />

          {/* the big screen itself while no film is over the page: the film in front glowing, or the leader counting down */}
          {stage !== "full" && (
            <div className="pointer-events-none absolute overflow-hidden" style={{ left: scr.cx - scr.s / 2 + scr.s * 0.012, top: scr.cy - scr.s / 2 + scr.s * 0.012, width: scr.s * 0.976, height: scr.s * 0.976, borderRadius: scr.s * 0.008 }} data-testid="theater-screen-idle">
              {stage === "leader" ? <Leader key={now?.work.id} size={scr.s} glow={glowHex} /> : <IdleScreen size={scr.s} jacket={films[focus]?.thumbUrl ?? null} title={films[focus]?.title || films[focus]?.text || ""} glow={glowHex} />}
            </div>
          )}

          {/* the films as square framed posters on the arc (they step back while the camera is close on the screen) */}
          {films.map((w, k) => {
            const at = posterAt(k - focus + drag, lay.arc);
            if (at.opacity <= 0) return null;
            const d = posterD * at.scale;
            const front = Math.round(k - focus) === 0;
            return (
              <button
                key={w.id}
                type="button"
                className={`absolute flex flex-col items-center ${now ? "pointer-events-none" : ""}`}
                style={{
                  left: Math.min(Math.max(px(at.x) - d / 2, 4), areaW - d - 4),
                  top: Math.min(py(at.y) - d / 2, size.h - d - 34),
                  width: d,
                  opacity: at.opacity * (now ? 0 : 1),
                  zIndex: at.z,
                  transition: drag ? "none" : "left .35s cubic-bezier(.2,.8,.2,1), top .35s cubic-bezier(.2,.8,.2,1), width .35s, opacity .45s",
                  animation: `theaterFloat ${4.6 + (k % 3) * 0.7}s ease-in-out ${-(k % 5) * 0.9}s infinite`,
                }}
                onPointerUp={(e) => {
                  const s = startRef.current;
                  if (s && Math.abs(e.clientX - s.x) > 12) return;
                  e.stopPropagation();
                  startRef.current = null;
                  setDrag(0);
                  setFocus(k);
                  playOwn(k);
                }}
                data-testid="theater-poster"
              >
                <span
                  className="relative block overflow-hidden"
                  style={{
                    width: d,
                    height: d,
                    padding: Math.max(3, d * 0.045),
                    borderRadius: d * 0.06,
                    background: `linear-gradient(145deg, ${tint("#ffe7a8", 0.95)}, ${tint(GLOW, 0.85)} 45%, ${tint("#8fd8ff", 0.9)})`,
                    boxShadow: `0 10px 18px rgba(0,0,0,.6), 0 0 ${front ? 22 : 12}px ${tint(GLOW, front ? 0.75 : 0.4)}`,
                  }}
                >
                  <span className="block h-full w-full overflow-hidden bg-[#140a26]" style={{ borderRadius: d * 0.035 }}>
                    {w.thumbUrl ? <img src={w.thumbUrl} alt="" className="h-full w-full object-cover" draggable={false} /> : <i className="block h-full w-full" style={{ background: `radial-gradient(circle at 30% 25%, ${tint(GLOW, 0.6)}, #1a0c33 70%)` }} />}
                  </span>
                </span>
                <span
                  className="mt-1 block max-w-[170%] truncate text-center leading-tight"
                  style={{ fontSize: Math.max(12, Math.min(15, d * 0.14)), fontFamily: MAGIC_SERIF, fontWeight: 800, letterSpacing: "0.04em", textShadow: `0 1px 3px #000, 0 0 8px #000, 0 0 12px ${tint(GLOW, 0.55)}`, opacity: front ? 1 : 0, transition: "opacity .3s" }}
                  data-testid="theater-poster-title"
                >
                  {w.title || w.text}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* the film on the square screen (drawn on the page at the screen's place, moving with the camera) */}
      {/* client 2026-12-06 (没入感): the film — loading unseen on the room's screen behind the leader, then over the whole
          screen with nothing else on it (← / swipe down: back onto the room's screen, the lights come back) */}
      {now && src && (
        <div
          key={now.work.id}
          className="absolute overflow-hidden bg-black"
          style={{
            ...(stage === "full" ? { left: 0, top: 0, width: size.w, height: size.h } : { left: shown.left, top: shown.top, width: shown.s, height: shown.s }),
            zIndex: stage === "full" ? 60 : 10,
            opacity: stage === "full" ? 1 : 0,
            transition: `left .55s ${ease}, top .55s ${ease}, width .55s ${ease}, height .55s ${ease}, opacity ${stage === "out" ? ".42s" : ".25s"}`,
            boxShadow: stage === "full" ? undefined : `0 0 0 1px ${tint("#ffffff", 0.18)}, 0 0 34px ${tint(GLOW, 0.45)}`,
          }}
          data-testid="theater-screen"
          data-full={stage === "full" ? "1" : "0"}
        >
          {/* around a square film on a tall or wide screen: its own picture, blurred, instead of black bars */}
          <BlurFill src={src.pic} />
          {src.pic && <img src={src.pic} alt="" className="absolute inset-0 h-full w-full object-contain" style={{ opacity: ready && src.video ? 0 : 1, transition: "opacity .4s" }} draggable={false} data-testid="theater-jacket" />}
          {src.video && (
            <PooledMedia
              kind="video"
              mediaRef={vid}
              src={src.video}
              poster={src.pic ?? undefined}
              muted={src.loopVideo}
              loop={src.loopVideo}
              className="absolute inset-0 h-full w-full object-contain"
              onCanPlay={() => setReady(true)}
              {...(src.audio ? { onError: () => undefined } : media)}
            />
          )}
          {src.audio && <PooledMedia kind="audio" mediaRef={aud} src={src.audio} {...media} />}
        </div>
      )}

      {/* over the fullscreen film: the thin controls a tap shows (and while paused), the big ▶ when the browser held the
          sound back, the end card */}
      {now && stage === "full" && !end && (chrome || blocked || (!playing && !held && ready)) && (
        <FullscreenChrome
          title={nowTitle}
          maker={now.maker}
          glow={glowHex}
          blocked={blocked}
          upNext={
            queue
              ? queue.map((w) => ({ key: w.id, pic: theaterOf(w, w.author.name).pic ?? w.thumbUrl ?? null, title: w.title ?? "", current: w.id === now.work.id, onPick: () => playFilm(qNow(w)) }))
              : films.map((w) => ({ key: w.id, pic: theaterOf(w, name).pic ?? w.thumbUrl ?? null, title: w.title ?? "", current: w.id === now.work.id, onPick: () => playFilm({ work: w, makerId: personId, maker: name }) }))
          }
          onBack={stop}
          onPlay={() => {
            // inside the tap itself, so the browser lets the sound play
            const c = clock();
            if (!c) return;
            void c.play().then(() => setBlocked(false), () => undefined);
            if (src?.audio && vid.current) void vid.current.play().catch(() => undefined);
          }}
          playLabel="上映する"
        >
          {controls}
        </FullscreenChrome>
      )}
      {/* the line being sung, under the fullscreen film like a subtitle (always, the controls or not) */}
      {now && stage === "full" && !end ? <FullscreenLine line={line} glow={glowHex} raised={chrome || blocked || !playing} /> : null}
      {now && stage === "full" && end && (
        <EndCard
          key={end.cur.work.id + (end.next?.work.id ?? "")}
          icon={end.cur.makerId === personId ? rider : marsRiderPicture(end.cur.makerId, end.cur.work)}
          maker={end.cur.maker}
          title={src?.title || end.cur.work.title || ""}
          jacket={src?.pic ?? end.cur.work.thumbUrl ?? null}
          glow={glowHex}
          onAgain={() => playFilm(end.cur)}
          onNext={end.next ? () => playFilm(end.next!) : null}
          nextPic={end.next ? (theaterOf(end.next.work, end.next.maker).pic ?? end.next.work.thumbUrl ?? null) : null}
          onVisit={visit && end.cur.makerId !== personId ? () => (stop(), visit(end.cur.makerId)) : null}
          onBack={stop}
        />
      )}
      {/* the next film loads quietly while this one plays (or while its poster is in front) */}
      <Preload src={upcoming} kind="video" />

      {/* header: ← back; the theater's name (upright: centred; landscape: in the panel) */}
      <div className="absolute top-0 left-0 z-30 flex items-center gap-2 px-3 pt-[max(12px,env(safe-area-inset-top))]" style={{ right: land ? undefined : 0 }} onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" onClick={now ? stop : onBack} aria-label="もどる" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-white/15 bg-black/45 px-3.5 text-sm font-bold backdrop-blur-sm" data-testid="theater-back">
          ←
        </button>
        {!land && (
          <span className={`flex min-w-0 flex-1 flex-col items-center ${heart ? "" : "pr-10"}`}>
            <b className="max-w-full truncate text-lg tracking-wide" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, textShadow: `0 2px 10px #000, 0 0 18px ${tint(GLOW, 0.7)}` }} data-testid="theater-title">
              {/* client 2026-12-07 (idea 6): where am I — the planet's icon before whose theater this is */}
              <img src="/planets/icon-mars.webp" alt="" aria-hidden draggable={false} className="inline-block h-[1.1em] w-[1.1em] shrink-0 rounded-full align-[-0.15em]" style={{ boxShadow: `0 0 8px ${GLOW}` }} data-testid="where-chip" data-planet="mars" />{" "}
              {title}
            </b>
            {roomName && (
              <span className="text-[11px] text-white/75" style={{ fontFamily: MAGIC_ROUND, fontWeight: 700, letterSpacing: "0.14em", textShadow: "0 1px 4px #000" }} data-testid="theater-room-name">
                {roomName}
              </span>
            )}
          </span>
        )}
        {heart && (
          <button
            type="button"
            onClick={heart.toggle}
            aria-label={heart.on ? "推しをはずす" : "推す"}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[17px]"
            style={{ color: heart.on ? "#ff7fb4" : "#fff", background: "rgba(255,255,255,.08)", border: `1px solid ${tint(GLOW, 0.55)}`, boxShadow: `0 0 12px ${tint(GLOW, heart.on ? 0.5 : 0.25)}`, backdropFilter: "blur(6px)" }}
            data-testid="theater-heart"
            data-on={heart.on ? "1" : "0"}
          >
            {heart.on ? "♥" : "♡"}
          </button>
        )}
      </div>

      {/* the people on the home in a row (the person page) — a tap opens their theater */}
      {strip && strip.people.length > 1 && (
        <div
          className="absolute z-30 flex gap-2 overflow-x-auto px-3 pb-1 transition-opacity duration-500"
          style={{ left: 0, width: land ? areaW : size.w, top: `calc(max(12px, env(safe-area-inset-top)) + ${land ? 44 : 58}px)`, opacity: now ? 0 : 1, pointerEvents: now ? "none" : undefined, scrollbarWidth: "none", ...STRIP_FADE }}
          onPointerDown={(e) => e.stopPropagation()}
          data-testid="theater-strip"
        >
          {strip.people.map((p) => (
            <button key={p.id} type="button" className={`flex w-[74px] shrink-0 flex-col items-center gap-0.5 ${p.rest ? "opacity-45" : ""}`} onClick={() => p.id !== personId && strip.onPick(p.id)} aria-current={p.id === personId} data-testid="theater-strip-person">
              <span className="block h-11 w-11 overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,.07)", border: p.id === personId ? `2px solid ${GLOW}` : "1px solid rgba(255,255,255,.22)", boxShadow: p.id === personId ? `0 0 12px ${tint(GLOW, 0.6)}` : undefined }}>
                {p.figure ? <img src={p.figure} alt="" className="h-full w-full object-contain" draggable={false} /> : null}
              </span>
              {/* client 2026-12-06 (H10): the name on one line, shrinking to fit (MIKIE⭐︎DRILL, クロコパトラ) — never cut mid-word */}
              <FitText text={p.mine ? "じぶん" : p.name} max={11.5} min={9} className="w-full text-center leading-[1.2] text-white/90" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800, textShadow: "0 1px 3px #000" }} />
            </button>
          ))}
        </div>
      )}

      {/* the person's other rooms (アイランド・ラジオ局・図書館・ゲームセンター, only the ones with works) */}
      {!land && (
        <div
          className="absolute inset-x-0 z-30 flex justify-center px-3 transition-opacity duration-500"
          style={{ top: `calc(max(12px, env(safe-area-inset-top)) + ${strip && strip.people.length > 1 ? 130 : 62}px)`, opacity: now ? 0 : 1, pointerEvents: now ? "none" : undefined }}
          onPointerDown={(e) => e.stopPropagation()}
          data-testid="theater-rooms"
        >
          <div className="flex flex-wrap items-center justify-center gap-2">
            <RoomButtons personId={personId} name={name} mine={mine} exclude={["mars"]} className="flex flex-wrap justify-center gap-2" />
            {mine && onShow && <GlowPill label="ショー" color={glowHex} compact icon={<PillGlyph kind="record" size={18} />} onPress={onShow} testId="theater-show" />}
          </div>
        </div>
      )}

      {/* upright: the film playing — its title, its maker when it is someone else's, the line, the controls */}
      {!land && now && !bare && stage === "leader" && (
        <div className="pointer-events-none absolute inset-x-0 z-20 flex flex-col items-center gap-1 px-6" style={{ top: target.y + target.s / 2 + 14, animation: "theaterFade .5s .3s both" }}>
          <b className="max-w-full truncate text-xl" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, letterSpacing: "0.06em", textShadow: `0 2px 8px #000, 0 0 16px ${tint(GLOW, 0.6)}` }} data-testid="theater-now">
            {nowTitle}
          </b>
          {now.makerId !== personId && (
            <span className="text-[12px] text-white/80" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800, letterSpacing: "0.12em" }} data-testid="theater-now-maker">
              {now.maker}
            </span>
          )}
          {line ? (
            <span className="max-w-full truncate text-[15px]" style={{ fontFamily: MAGIC_SERIF, fontWeight: 700, textShadow: `0 0 12px ${GLOW}, 0 1px 6px #000` }} data-testid="theater-line">
              {line}
            </span>
          ) : null}
        </div>
      )}

      {/* landscape: a glass panel on the right — the theater's name, then the film playing or the films to pick */}
      {land && (
        <div
          className="absolute z-20 flex flex-col justify-center gap-3 rounded-3xl px-6 py-5"
          style={{ left: areaW + 4, right: 16, top: 16, bottom: 16, background: "linear-gradient(160deg, rgba(255,255,255,.09), rgba(255,255,255,.03))", border: `1px solid ${tint(GLOW, 0.35)}`, boxShadow: `0 0 30px ${tint(GLOW, 0.18)}, inset 0 0 24px rgba(255,255,255,.04)`, backdropFilter: "blur(14px)" }}
          onPointerDown={(e) => e.stopPropagation()}
          data-testid="theater-panel"
        >
<div className="flex flex-col gap-3" style={{ zoom: panelK }} data-testid="theater-panel-zoom">
          <span>
            <b className="block truncate text-lg tracking-wide" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, textShadow: `0 0 14px ${tint(GLOW, 0.6)}` }} data-testid="theater-title">
              {/* client 2026-12-07 (idea 6): where am I — the planet's icon before whose theater this is */}
              <img src="/planets/icon-mars.webp" alt="" aria-hidden draggable={false} className="inline-block h-[1.1em] w-[1.1em] shrink-0 rounded-full align-[-0.15em]" style={{ boxShadow: `0 0 8px ${GLOW}` }} data-testid="where-chip" data-planet="mars" />{" "}
              {title}
            </b>
            {roomName && <span className="text-[11px] text-white/70" style={{ fontFamily: MAGIC_ROUND, fontWeight: 700, letterSpacing: "0.14em" }}>{roomName}</span>}
          </span>
          {now ? (
            <>
              <b className="truncate text-2xl" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, letterSpacing: "0.06em", textShadow: `0 2px 8px #000, 0 0 16px ${tint(GLOW, 0.6)}` }} data-testid="theater-now">
                {nowTitle}
              </b>
              {now.makerId !== personId && <span className="text-[12px] text-white/80" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800 }}>{now.maker}</span>}
              <span className="min-h-[1.4em] truncate text-[15px]" style={{ fontFamily: MAGIC_SERIF, fontWeight: 700, textShadow: `0 0 12px ${GLOW}, 0 1px 6px #000` }} data-testid="theater-line">
                {line || " "}
              </span>
              {controls}
            </>
          ) : (
            <>
              <div onPointerDown={(e) => e.stopPropagation()} data-testid="theater-rooms">
                <RoomButtons personId={personId} name={name} mine={mine} exclude={["mars"]} className="flex flex-wrap gap-2" />
              </div>
              <span className="text-[12px] text-white/65" style={{ fontFamily: MAGIC_ROUND, fontWeight: 700, letterSpacing: "0.1em" }}>
                {films.length ? `${films.length}本の作品` : "まだ作品がありません"}
              </span>
              {films.length > 0 && (
                <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pt-1 pb-1" data-testid="theater-panel-posters">
                  {films.map((w, k) => (
                    <button key={w.id} type="button" className="flex w-[92px] shrink-0 flex-col items-center gap-1.5" onClick={() => (setFocus(k), playOwn(k))} data-testid="theater-panel-poster">
                      <span className="block h-[80px] w-[80px] rounded-lg p-[4px]" style={{ background: `linear-gradient(145deg, #ffe7a8, ${GLOW} 45%, #8fd8ff)`, boxShadow: `0 6px 14px rgba(0,0,0,.6), 0 0 12px ${tint(GLOW, 0.35)}` }}>
                        <span className="block h-full w-full overflow-hidden rounded-md bg-[#140a26]">{w.thumbUrl ? <img src={w.thumbUrl} alt="" className="h-full w-full object-cover" draggable={false} /> : null}</span>
                      </span>
                      <span className="w-full truncate text-center text-[12px]" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, textShadow: `0 0 8px ${tint(GLOW, 0.5)}` }}>
                        {w.title || w.text}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
</div>
      )}

      {films.length > 1 && !now && !land && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[max(14px,env(safe-area-inset-bottom))] text-center text-[11px] text-white/75" style={{ fontFamily: MAGIC_ROUND, fontWeight: 700, letterSpacing: "0.12em", textShadow: "0 1px 4px #000" }}>
          ← 左右にスワイプして作品をえらぶ →
        </div>
      )}
      {!films.length && !land && !mine && (
        <div className="absolute inset-x-0 text-center text-sm [text-shadow:0_1px_6px_#000]" style={{ top: py(lay.arc), fontFamily: MAGIC_SERIF, fontWeight: 700 }}>
          まだ作品がありません
        </div>
      )}

      {gate && now && (
        <div className="absolute inset-0 flex items-center justify-center px-6" style={{ zIndex: 60, background: "radial-gradient(ellipse at 50% 45%, rgba(13,20,48,.55), rgba(4,4,14,.88))" }} onPointerDown={(e) => e.stopPropagation()} data-testid="theater-trailer-end">
          <div className="w-full max-w-[340px] text-center">
            <div className="text-[12px] tracking-[0.5em]" style={{ fontFamily: MAGIC_SERIF, color: "#f2c66d" }}>
              予告ここまで
            </div>
            <div className="mt-2 truncate text-[18px] font-bold" style={{ fontFamily: MAGIC_SERIF }}>
              {now.work.title || now.work.text || "（タイトルなし）"}
            </div>
            <div className="mb-4 text-[12px] text-white/60">{now.work.author.name}</div>
            {now.work.noBuy || pouch.view?.market === "none" ? (
              // client 2026-12-13: under 13 no market — the 予告 only, never a buy button
              <div className="text-[13px] text-white/75" style={{ fontFamily: MAGIC_SERIF }} data-testid="theater-trailer-only">
                {POUCH_WORDS.trailerOnly}
              </div>
            ) : (
              <BuyButton
                kind={now.work.kind}
                workId={now.work.id}
                price={now.work.price}
                className="w-full"
                onOwned={() => {
                  setBoughtNow((o) => new Set([...o, now.work.id]));
                  const c = src?.audio ? aud.current : vid.current;
                  void c?.play().catch(() => undefined);
                }}
              />
            )}
            <button type="button" onClick={() => next()} className="mt-3 text-[13px] text-white/60">
              次の作品へ
            </button>
          </div>
        </div>
      )}
      {cheers.hearts}
      {now ? <GestureHint id="theater-film" text="下にスワイプで戻る・左右で次へ・ダブルタップで応援" bottom="30%" /> : films.length > 0 ? <GestureHint id="theater-room" text="作品をタップで上映・下にスワイプで閉じる" bottom="12%" /> : null}
      <style>{`
        @keyframes theaterHover { 0%,100% { transform: translate3d(0,0,0) rotate(-1.5deg) } 50% { transform: translate3d(-4%,-6%,0) rotate(1.5deg) } }
        @keyframes theaterFloat { 0%,100% { translate: 0 0 } 50% { translate: 0 -5px } }
        @keyframes theaterOn { from { opacity: 0; filter: brightness(2.2) } to { opacity: 1; filter: none } }
        ${CONTROL_KEYFRAMES}
        ${SCREEN_KEYFRAMES}
      `}</style>
    </div>
    </>,
    document.body,
  );
}
