"use client";

import type { HomeWork } from "@obolo/shared";
import { marsColourHex, marsColourOf } from "@obolo/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { holdMusic } from "@/lib/planetTemplate/sfx";
import { lyricWindow } from "@/lib/player/bands";
import { DOUBLE_TAP_MS, DoubleTap, isSwipeDown, sideOf, TAP_SLOP } from "@/lib/player/gestures";
import { PinchTracker } from "@/lib/planetTemplate/pinch";
import { firstPoster, MARS_ROOM_NAMES, marsRoomLayoutOf, otherWork, POSTER_SIZE, POSTER_STEP, posterAfterDrag, posterAt, reportMarsPlayed, roomBox, roomOf, roomPicture, screenZoom } from "@/lib/player/marsRoom";
import { roomLabel } from "@/lib/player/rooms";
import { signalTheater, theaterOf } from "@/lib/player/theater";
import { CONTROL_KEYFRAMES, MAGIC_ROUND, MAGIC_SERIF, SeekBar, TransportButtons, tint } from "./controls";
import { RoomButtons } from "./RoomButtons";
import { GestureHint, useGestures } from "./useGestures";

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
}) {
  const [mounted, setMounted] = useState(false);
  const [size, setSize] = useState({ w: 390, h: 844 });
  useEffect(() => {
    setMounted(true);
    const f = () => setSize({ w: window.innerWidth, h: window.innerHeight });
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
  const startRef = useRef<{ x: number; y: number; arc: boolean } | null>(null);
  // the shared gestures (lib/player/gestures.ts): a double tap cheers, two fingers apart show the film alone (together:
  // the words and the controls back; with no film: back out of the room); a tap on the film pauses / plays on
  const cheers = useGestures({});
  const pinch = useRef(new PinchTracker());
  const pinched = useRef(false);
  const taps = useRef(new DoubleTap());
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [bare, setBare] = useState(false);
  useEffect(() => () => void (tapTimer.current && clearTimeout(tapTimer.current)), []);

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
  const vid = useRef<HTMLVideoElement>(null);
  const aud = useRef<HTMLAudioElement>(null);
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
    // the media say when they really play (a browser may hold back sound until a tap: ⏯ then starts it)
    setPlaying(!!src && !src.video && !src.audio);
  }, [src]);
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
    setNow(n);
    const k = films.findIndex((w) => w.id === n.work.id);
    if (k >= 0) setFocus(k);
  };
  const playOwn = (k: number) => {
    const w = films[(k + films.length) % films.length];
    if (w) playFilm({ work: w, makerId: personId, maker: name });
  };
  const stop = () => {
    vid.current?.pause();
    aud.current?.pause();
    setNow(null);
    setPlaying(false);
    setBare(false);
  };
  const next = () => {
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
    if (now) signalTheater(true, now.work.id);
    // the person's next film plays on (each once); after their last one the camera moves back out
    const k = films.findIndex((w) => w.id === now?.work.id);
    if (now?.makerId === personId && k >= 0 && k + 1 < films.length) playOwn(k + 1);
    else stop();
  }
  const media = {
    onPlay: () => setPlaying(true),
    onPause: () => setPlaying(false),
    onTimeUpdate: (e: React.SyntheticEvent<HTMLMediaElement>) => setSec(e.currentTarget.currentTime),
    onLoadedMetadata: (e: React.SyntheticEvent<HTMLMediaElement>) => Number.isFinite(e.currentTarget.duration) && setDuration(e.currentTarget.duration),
    onEnded: () => ended(),
    onError: () => ended(),
  };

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

  const controls = (
    <div className="flex w-full max-w-[340px] flex-col items-stretch gap-1" data-testid="theater-controls" onPointerDown={(e) => e.stopPropagation()}>
      <SeekBar sec={sec} duration={duration} color={GLOW} onSeek={held ? undefined : seek} playing={playing} testId="theater-progress" />
      <div className="mt-1 flex items-center justify-center gap-4">
        <TransportButtons playing={playing} color={GLOW} onPrev={prev} onToggle={toggle} onNext={next} testIds={{ toggle: "theater-toggle", next: "theater-next", prev: "theater-prev" }} />
      </div>
    </div>
  );

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] touch-none overflow-hidden bg-[#0b0618] text-white select-none"
      data-testid="theater-room"
      data-room={room}
      data-zoomed={now ? "1" : "0"}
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
        if (isSwipeDown(dx, dy, size.h)) return now ? stop() : onBack();
        const side = now ? sideOf(dx, dy) : null;
        if (side) return side === 1 ? next() : prev();
        if (Math.hypot(dx, dy) >= TAP_SLOP) return;
        // a tap: the second of two is a cheer; one alone on the film pauses / plays on (after waiting for a second tap)
        if (tapTimer.current) clearTimeout(tapTimer.current);
        tapTimer.current = null;
        if (taps.current.tap(performance.now(), e.clientX, e.clientY)) return cheers.cheer(e.clientX, e.clientY);
        const onFilm = !!now && e.clientX >= shown.left && e.clientX <= shown.left + shown.s && e.clientY >= shown.top && e.clientY <= shown.top + shown.s;
        if (onFilm)
          tapTimer.current = setTimeout(() => {
            tapTimer.current = null;
            toggle();
          }, DOUBLE_TAP_MS);
      }}
    >
      {land && <img src={roomPicture(room)} alt="" className="pointer-events-none absolute inset-0 h-full w-full max-w-none scale-110 object-cover opacity-45 blur-2xl" draggable={false} />}

      {/* the room: its picture, the rider and the posters move together with the camera */}
      <div className="absolute top-0 left-0 overflow-hidden" style={{ width: areaW, height: size.h, ...(land ? { WebkitMaskImage: "linear-gradient(90deg, #000 88%, transparent)", maskImage: "linear-gradient(90deg, #000 88%, transparent)" } : {}) }}>
        <div className="absolute top-0 left-0" style={{ width: size.w, height: size.h, transformOrigin: "0 0", transform: `translate3d(${z.x}px, ${z.y}px, 0) scale(${z.scale})`, transition: `transform ${move}`, willChange: "transform" }} data-testid="theater-stage">
          <img src={roomPicture(room)} alt="" className="pointer-events-none absolute max-w-none object-cover" style={{ left: box.left, top: box.top, width: box.width, height: box.height }} draggable={false} data-testid="theater-picture" />

          {/* their rider, hovering in the open air beside the screen (it bobs; their colour glows under the disc) */}
          {rider && (
            <div className="pointer-events-none absolute" style={{ left: riderLeft, top: py(lay.rider[1]) - riderW * 0.75, width: riderW, aspectRatio: "2 / 3", animation: "theaterHover 5.5s ease-in-out infinite", opacity: now ? 0 : 1, transition: "opacity .5s" }} data-testid="theater-rider">
              <i className="absolute inset-x-[16%] bottom-[2%] block h-[9%] rounded-[50%] blur-md" style={{ background: `${glowHex}73` }} />
              <img src={rider} alt="" className="relative block h-full w-full object-contain" style={{ filter: `drop-shadow(0 0 8px ${glowHex}66)` }} draggable={false} />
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
      {now && src && (
        <div
          key={now.work.id}
          className="absolute z-10 overflow-hidden bg-black"
          style={{ left: shown.left, top: shown.top, width: shown.s, height: shown.s, transition: `left ${move}, top ${move}, width ${move}, height ${move}`, boxShadow: `0 0 0 1px ${tint("#ffffff", 0.18)}, 0 0 34px ${tint(GLOW, 0.45)}`, animation: "theaterOn .6s ease-out both" }}
          data-testid="theater-screen"
        >
          {src.pic && <img src={src.pic} alt="" className="absolute inset-0 h-full w-full object-cover" style={{ opacity: ready && src.video ? 0 : 1, transition: "opacity .4s" }} draggable={false} data-testid="theater-jacket" />}
          {src.video && (
            <video
              ref={vid}
              src={src.video}
              poster={src.pic ?? undefined}
              autoPlay
              playsInline
              muted={src.loopVideo}
              loop={src.loopVideo}
              className="absolute inset-0 h-full w-full object-cover"
              onCanPlay={() => setReady(true)}
              {...(src.audio ? { onError: () => undefined } : media)}
            />
          )}
          {src.audio && <audio ref={aud} src={src.audio} autoPlay {...media} />}
        </div>
      )}

      {/* header: ← back; the theater's name (upright: centred; landscape: in the panel) */}
      <div className="absolute top-0 left-0 z-30 flex items-center gap-2 px-3 pt-[max(12px,env(safe-area-inset-top))]" style={{ right: land ? undefined : 0 }} onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" onClick={now ? stop : onBack} aria-label="もどる" className="rounded-full border border-white/15 bg-black/45 px-3 py-1.5 text-sm font-bold backdrop-blur-sm" data-testid="theater-back">
          ←
        </button>
        {!land && (
          <span className={`flex min-w-0 flex-1 flex-col items-center ${heart ? "" : "pr-10"}`}>
            <b className="max-w-full truncate text-lg tracking-wide" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, textShadow: `0 2px 10px #000, 0 0 18px ${tint(GLOW, 0.7)}` }} data-testid="theater-title">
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
          style={{ left: 0, width: land ? areaW : size.w, top: `calc(max(12px, env(safe-area-inset-top)) + ${land ? 44 : 58}px)`, opacity: now ? 0 : 1, pointerEvents: now ? "none" : undefined, scrollbarWidth: "none" }}
          onPointerDown={(e) => e.stopPropagation()}
          data-testid="theater-strip"
        >
          {strip.people.map((p) => (
            <button key={p.id} type="button" className={`flex w-[58px] shrink-0 flex-col items-center gap-0.5 ${p.rest ? "opacity-45" : ""}`} onClick={() => p.id !== personId && strip.onPick(p.id)} aria-current={p.id === personId} data-testid="theater-strip-person">
              <span className="block h-11 w-11 overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,.07)", border: p.id === personId ? `2px solid ${GLOW}` : "1px solid rgba(255,255,255,.22)", boxShadow: p.id === personId ? `0 0 12px ${tint(GLOW, 0.6)}` : undefined }}>
                {p.figure ? <img src={p.figure} alt="" className="h-full w-full object-contain" draggable={false} /> : null}
              </span>
              <span className="line-clamp-2 w-full text-center text-[10px] leading-[1.15] break-all text-white/90" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800, textShadow: "0 1px 3px #000" }}>
                {p.mine ? "じぶん" : p.name}
              </span>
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
          <RoomButtons personId={personId} name={name} mine={mine} exclude={["mars"]} className="flex flex-wrap justify-center gap-2" />
        </div>
      )}

      {/* upright: the film playing — its title, its maker when it is someone else's, the line, the controls */}
      {!land && now && !bare && (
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
      {!land && now && !bare && (
        <div className="absolute inset-x-0 bottom-0 z-20 flex justify-center px-6 pt-14 pb-[max(14px,env(safe-area-inset-bottom))]" style={{ background: "linear-gradient(transparent, rgba(10,4,24,.8) 45%)", animation: "theaterFade .5s .25s both" }}>
          {controls}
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
          <span>
            <b className="block truncate text-lg tracking-wide" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, textShadow: `0 0 14px ${tint(GLOW, 0.6)}` }} data-testid="theater-title">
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
      )}

      {films.length > 1 && !now && !land && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[max(14px,env(safe-area-inset-bottom))] text-center text-[11px] text-white/75" style={{ fontFamily: MAGIC_ROUND, fontWeight: 700, letterSpacing: "0.12em", textShadow: "0 1px 4px #000" }}>
          ← 左右にスワイプして作品をえらぶ →
        </div>
      )}
      {!films.length && !land && (
        <div className="absolute inset-x-0 text-center text-sm [text-shadow:0_1px_6px_#000]" style={{ top: py(lay.arc), fontFamily: MAGIC_SERIF, fontWeight: 700 }}>
          まだ作品がありません
        </div>
      )}

      {cheers.hearts}
      {now ? <GestureHint id="theater-film" text="下にスワイプで戻る・左右で次へ・ダブルタップで応援" bottom="30%" /> : films.length > 0 ? <GestureHint id="theater-room" text="作品をタップで上映・下にスワイプで閉じる" bottom="12%" /> : null}
      <style>{`
        @keyframes theaterHover { 0%,100% { transform: translate3d(0,0,0) rotate(-1.5deg) } 50% { transform: translate3d(-4%,-6%,0) rotate(1.5deg) } }
        @keyframes theaterFloat { 0%,100% { translate: 0 0 } 50% { translate: 0 -5px } }
        @keyframes theaterOn { from { opacity: 0; filter: brightness(2.2) } to { opacity: 1; filter: none } }
        @keyframes theaterFade { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
        ${CONTROL_KEYFRAMES}
      `}</style>
    </div>,
    document.body,
  );
}
