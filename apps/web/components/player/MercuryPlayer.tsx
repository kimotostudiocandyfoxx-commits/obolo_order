"use client";

import type { PlanetSongView, SongLyricLine } from "@obolo/shared";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { currentLine, scrollFor, type QueueSong } from "@/lib/player/mercury";
import { radio, useRadio } from "@/lib/player/radio";
import { usePersonaColor } from "@/lib/talk/personaColor";
import { coverBox, sceneOfSong, type SceneLook } from "@/lib/player/ship";
import { TRACK_SETTLE_MS, TRACK_SPACING, dragOutcome, easeOut, rubber, slideAt, trackSlots } from "@/lib/player/shipTrack";
import { DISC_SETTLE_MS, settleAt, spinOn } from "@/lib/player/disc";
import { SHIP_KEYFRAMES } from "./ShipArt";

/**
 * Client 2026-12-05 (水星, decided: sail-less, painted with the sea, the jacket as a round record): the song player. The
 * maker's own ship scene (a sail-less ship sitting in the night sea, the maker DJing at its booth — one painting per look,
 * lib/player/ship.ts) is the whole background; the song's jacket floats in the sky above the ship as a round record —
 * cut to a circle, no hole, no ring, no border — spinning while the song plays, a soft neon glow of the ship's light
 * colour behind it. The neighbouring songs' scenes peek at the screen edges (dimmer, a bit smaller; a tap or a swipe
 * left / right moves to the next / previous song; a song that ends brings the next). A tap on the DJ or the maker's
 * name opens their profile. Over the calm water at the bottom: the title, the lyrics in the record's glow colour (the
 * line being sung big and lit, the chorus stronger; a line tapped plays from there), ⏮ ⏯ ⏭. 〔もどる〕 or a swipe down
 * closes it and the song goes on under the home's mini-bar (MercuryMiniBar, a tiny spinning record).
 */

const fmt = (s: number | null) =>
  s == null || !Number.isFinite(s)
    ? "-:--"
    : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** the lyrics in time, scrolled so the line being sung sits a little above the middle */
export function SyncedLyrics({
  lines,
  sec,
  color,
  onSeek,
  compact = false,
}: {
  lines: readonly SongLyricLine[];
  sec: number;
  color: string;
  onSeek: (t: number) => void;
  compact?: boolean;
}) {
  const area = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const cur = currentLine(lines, sec);
  const [y, setY] = useState(0);
  useLayoutEffect(() => {
    const a = area.current;
    if (!a) return;
    const els = items.current.slice(0, lines.length);
    setY(
      scrollFor(
        els.map((e) => e?.offsetTop ?? 0),
        els.map((e) => e?.offsetHeight ?? 0),
        cur,
        a.clientHeight,
      ),
    );
  }, [cur, lines]);
  if (!lines.length)
    return (
      <div
        className="flex h-full items-center justify-center text-sm font-bold text-white/45"
        data-testid="mercury-lyrics"
      >
        （歌詞のない曲）
      </div>
    );
  const base = compact ? 15 : 17;
  return (
    <div
      ref={area}
      className="relative h-full w-full overflow-hidden"
      style={{
        maskImage:
          "linear-gradient(transparent, #000 18%, #000 78%, transparent)",
        WebkitMaskImage:
          "linear-gradient(transparent, #000 18%, #000 78%, transparent)",
      }}
      data-testid="mercury-lyrics"
    >
      <div
        className="flex flex-col items-center gap-2 transition-transform duration-500 ease-out"
        style={{ transform: `translateY(${-y}px)` }}
      >
        {lines.map((l, i) => {
          const on = i === cur;
          const near = Math.abs(i - cur) === 1;
          const size = base * (l.chorus ? 1.22 : 1) * (on ? 1.18 : 1);
          const st: CSSProperties = {
            fontSize: size,
            opacity: on ? 1 : near ? 0.5 : 0.28,
            color: on ? "#fff" : "rgba(255,255,255,.9)",
            textShadow: on
              ? l.chorus
                ? `0 0 10px ${color}, 0 0 26px ${color}, 0 0 46px ${color}`
                : `0 0 10px ${color}, 0 0 22px ${color}`
              : "0 1px 4px rgba(0,0,0,.7)",
            transform: on ? "scale(1)" : "scale(.96)",
          };
          return (
            <button
              key={i}
              ref={(e) => {
                items.current[i] = e;
              }}
              type="button"
              className="max-w-full px-2 text-center font-black leading-snug transition-all duration-300"
              style={st}
              // no focus on a tap: a focused line would scroll the hidden-overflow boxes (and the whole player) to itself
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                onSeek(l.t);
              }}
              data-testid="lyric-line"
              data-on={on ? "1" : "0"}
              data-chorus={l.chorus ? "1" : "0"}
            >
              {l.text}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** ⏮ ⏯ ⏭ and the time */
function Buttons({
  playing,
  color,
  sec,
  duration,
}: {
  playing: boolean;
  color: string;
  sec: number;
  duration: number | null;
}) {
  const b =
    "flex items-center justify-center rounded-full text-white active:scale-95";
  const stop = (f: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    f();
  };
  const pct = duration ? Math.min(100, (sec / duration) * 100) : 0;
  return (
    <div className="w-full" data-testid="mercury-buttons">
      <div className="mx-auto h-1 w-full max-w-[320px] overflow-hidden rounded-full bg-white/20">
        <div
          className="h-full rounded-full"
          style={{ width: `${pct}%`, background: color }}
        />
      </div>
      <div className="mx-auto mt-1 flex max-w-[320px] justify-between text-[10px] font-bold text-white/60">
        <span>{fmt(sec)}</span>
        <span>{fmt(duration)}</span>
      </div>
      <div className="mt-1 flex items-center justify-center gap-7">
        <button
          type="button"
          aria-label="前の曲"
          className={`${b} h-11 w-11 text-xl`}
          onClick={stop(radio.prev)}
          data-testid="mercury-prev"
        >
          ⏮
        </button>
        <button
          type="button"
          aria-label={playing ? "止める" : "流す"}
          className={`${b} h-14 w-14 bg-white text-2xl !text-black`}
          onClick={stop(radio.toggle)}
          data-testid="mercury-toggle"
        >
          {playing ? "❚❚" : "▶"}
        </button>
        <button
          type="button"
          aria-label="次の曲"
          className={`${b} h-11 w-11 text-xl`}
          onClick={stop(radio.next)}
          data-testid="mercury-next"
        >
          ⏭
        </button>
      </div>
    </div>
  );
}

/**
 * the floating record (disc ①): the jacket cut to a circle — no centre hole, no dotted ring, no dark border — spinning
 * while the song plays, a soft neon glow of `glow` behind it fading out
 */
export function FloatingRecord({ pic, glow, playing, size, chorus = false }: { pic: string | null; glow: string; playing: boolean; size: number | string; chorus?: boolean }) {
  // client 2026-12-05: spins while playing; on pause it eases back upright (never stops upside down), then spins on
  const disc = useRef<HTMLDivElement>(null);
  const angle = useRef(0);
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const from = angle.current;
    const t0 = last;
    const tick = (now: number) => {
      if (playing) {
        angle.current = spinOn(angle.current, now - last);
      } else {
        const t = (now - t0) / DISC_SETTLE_MS;
        angle.current = settleAt(from, t);
        if (t >= 1) angle.current = 0;
      }
      last = now;
      if (disc.current) disc.current.style.transform = `rotate(${angle.current}deg)`;
      if (playing || angle.current !== 0) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  return (
    <div className="relative" style={{ width: size, height: size }} data-testid="mercury-record" data-spinning={playing ? "1" : "0"}>
      {/* the neon glow behind it (the ship's light colour), breathing with the music */}
      <div
        className="pointer-events-none absolute rounded-full"
        style={{
          inset: "-34%",
          background: `radial-gradient(closest-side, ${glow}cc 30%, ${glow}66 52%, ${glow}22 72%, transparent)`,
          filter: "blur(10px)",
          animation: playing ? `mercGlow ${chorus ? 1.1 : 2.4}s ease-in-out infinite` : undefined,
          opacity: playing ? 1 : 0.75,
        }}
      />
      <div
        ref={disc}
        className="absolute inset-0 overflow-hidden rounded-full"
        data-testid="mercury-record-disc"
        style={{
          background: glow,
          boxShadow: `0 0 18px ${glow}aa`,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {pic && <img src={pic} alt="" className="h-full w-full object-cover" draggable={false} />}
      </div>
    </div>
  );
}

/**
 * one song's scene on the track: the maker's scene drawn to cover the screen (w×h px), the record floating in its sky; on
 * the middle one a tap on the deck opens their profile. Its parts carry refs so the track can move them each frame.
 */
function Scene({ look, pic, playing, chorus, w, h, mid, onPerson, parts }: { look: SceneLook; pic: string | null; playing: boolean; chorus: boolean; w: number; h: number; mid: boolean; onPerson?: () => void; parts: (el: { image: HTMLDivElement | null; record: HTMLDivElement | null; shade: HTMLDivElement | null }) => void }) {
  const box = coverBox(w, h);
  const [cx, cy, d] = look.disc;
  const size = d * box.width;
  const image = useRef<HTMLDivElement | null>(null);
  const record = useRef<HTMLDivElement | null>(null);
  const shade = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => parts({ image: image.current, record: record.current, shade: shade.current }));
  return (
    <>
      {/* the picture (a little wider than the screen so its slower slide never shows an edge) */}
      <div ref={image} className="absolute will-change-transform" style={{ left: box.left - w * 0.15, top: box.top, width: box.width + w * 0.3, height: box.height }}>
        <div className="absolute inset-0" style={{ animation: mid && playing ? `mercSway ${chorus ? 3 : 7}s ease-in-out infinite` : undefined }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={look.src} alt="" className="absolute h-full object-cover" style={{ left: w * 0.15, width: box.width }} draggable={false} data-testid={mid ? "mercury-scene" : undefined} decoding="async" />
        </div>
      </div>
      <div ref={record} className="absolute will-change-transform" style={{ left: box.left + cx * box.width - size / 2, top: box.top + cy * box.height - size / 2 }}>
        <div style={{ animation: "mercFloat 6s ease-in-out infinite" }}>
          <FloatingRecord pic={pic} glow={look.glow} playing={mid && playing} size={size} chorus={chorus} />
        </div>
      </div>
      {/* the deck (where they DJ): a tap opens their profile */}
      {mid && onPerson && (
        <button
          type="button"
          className="absolute"
          style={{ left: box.left + box.width * 0.25, width: box.width * 0.5, top: box.top + Math.min(0.62, cy + (d / 2) * (9 / 16) + 0.04) * box.height, height: box.height * 0.18 }}
          onClick={(e) => (e.stopPropagation(), onPerson())}
          aria-label="プロフィール"
          data-testid="mercury-dj"
        />
      )}
      {/* a neighbour is shaded (opacity only, so the move stays smooth) */}
      <div ref={shade} className="pointer-events-none absolute inset-0 bg-[#02050f]" style={{ opacity: mid ? 0 : 0.5 }} />
    </>
  );
}

type TrackApi = { drag: (dx: number) => void; settle: (dir: -1 | 0 | 1, done?: () => void) => void; from: (dir: -1 | 1) => void };

/**
 * the songs' scenes side by side (client 2026-12-05): full height, the middle one over the screen, its neighbours peeking
 * at the edges; `api` lets the player drag and settle it — every frame writes transforms / opacity straight to the
 * elements (no re-render while the finger moves)
 */
function ShipTrack({ queue, i, pic, playing, chorus, w, h, onPerson, api }: { queue: readonly QueueSong[]; i: number; pic: string | null; playing: boolean; chorus: boolean; w: number; h: number; onPerson?: () => void; api: React.MutableRefObject<TrackApi | null> }) {
  const s = w * TRACK_SPACING;
  const slots = trackSlots(i, queue.length);
  const els = useRef(new Map<number, { slide: HTMLDivElement | null; image: HTMLDivElement | null; record: HTMLDivElement | null; shade: HTMLDivElement | null }>());
  const dx = useRef(0);
  const anim = useRef(0);
  // a finger on the track: a re-render (the song's clock ticks) must not snap it back
  const held = useRef(false);
  const paint = () => {
    for (const { at } of slots) {
      const e = els.current.get(at);
      if (!e?.slide) continue;
      const v = slideAt(at, dx.current, s);
      e.slide.style.transform = `translate3d(${v.x}px,0,0)`;
      e.slide.style.zIndex = String(v.z);
      if (e.image) e.image.style.transform = `translate3d(${v.image}px,0,0)`;
      if (e.record) {
        e.record.style.transform = `translate3d(${v.record}px,0,0) scale(${v.recordScale})`;
        e.record.style.opacity = String(v.recordAlpha);
      }
      if (e.shade) e.shade.style.opacity = String(v.shade);
    }
  };
  const tween = (to: number, done?: () => void) => {
    cancelAnimationFrame(anim.current);
    const from = dx.current;
    const t0 = performance.now();
    const step = (now: number) => {
      const t = (now - t0) / TRACK_SETTLE_MS;
      dx.current = from + (to - from) * easeOut(t);
      paint();
      if (t < 1) anim.current = requestAnimationFrame(step);
      else {
        anim.current = 0;
        done?.();
      }
    };
    anim.current = requestAnimationFrame(step);
  };
  api.current = {
    drag(x) {
      cancelAnimationFrame(anim.current);
      anim.current = 0;
      held.current = true;
      const has = (at: number) => slots.some((q) => q.at === at);
      dx.current = (x < 0 && !has(1)) || (x > 0 && !has(-1)) ? rubber(x, w) : x;
      paint();
    },
    settle(dir, done) {
      held.current = false;
      tween(-dir * s, done);
    },
    // a song changed from outside (⏮ ⏭, the song's end, a tap on a side): it slides in from where it was
    from(dir) {
      dx.current = dir * s;
      paint();
      tween(0);
    },
  };
  // every render (a new song in the middle): the track at rest — unless a slide-in is running
  useLayoutEffect(() => {
    if (!anim.current && !held.current) dx.current = 0;
    paint();
  });
  useEffect(() => () => cancelAnimationFrame(anim.current), []);
  // every scene fades out at its own left / right edge (and nothing shows past them), so the neighbours peek at the sides
  // — full height, no top / bottom edges: nothing to draw a band
  const mask = "linear-gradient(to right, transparent 0, #000 7%, #000 93%, transparent 100%)";
  return (
    <div className="absolute inset-0 isolate overflow-hidden bg-[#050b1f]" data-testid="mercury-track">
      {slots.map(({ k, at }) => {
        const q = queue[k];
        const look = sceneOfSong(q);
        const mid = at === 0;
        return (
          <div
            key={q.work.id}
            ref={(el) => {
              const cur = els.current.get(at) ?? { slide: null, image: null, record: null, shade: null };
              els.current.set(at, { ...cur, slide: el });
            }}
            className="absolute inset-0 will-change-transform"
            style={{ transform: `translate3d(${at * s}px,0,0)`, zIndex: mid ? 100 : 50, maskImage: mask, WebkitMaskImage: mask, maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat" } as CSSProperties}
            data-testid={mid ? "mercury-ship" : "mercury-ship-side"}
            data-ship={look.ship}
            data-painted={look.painted ? "1" : "0"}
            data-at={at}
          >
            <Scene
              look={look}
              pic={mid ? pic : (q.work.thumbUrl ?? null)}
              playing={playing}
              chorus={chorus}
              w={w}
              h={h}
              mid={mid}
              onPerson={onPerson}
              parts={(p) => {
                const cur = els.current.get(at) ?? { slide: null, image: null, record: null, shade: null };
                els.current.set(at, { ...cur, ...p });
              }}
            />
          </div>
        );
      })}
    </div>
  );
}

/** the full player (over the whole page while open): the ships side by side, the lyrics glowing on the sea under them */
export function MercuryPlayer() {
  const r = useRadio();
  const [mounted, setMounted] = useState(false);
  const [land, setLand] = useState(false);
  useEffect(() => {
    setMounted(true);
    const f = () => setLand(window.innerWidth > window.innerHeight);
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  const q = r.queue[r.i];
  const pic = r.song?.art ?? q?.work.thumbUrl ?? null;
  const jacketColor = usePersonaColor(pic, q?.work.id ?? "mercury");
  const start = useRef<{ x: number; y: number; t: number; lyrics?: boolean; axis?: "x" | "y"; lx: number; lt: number; vx: number } | null>(null);
  const track = useRef<TrackApi | null>(null);
  // the song the track moved to itself (its slide is already done): no slide-in for that change
  const moved = useRef<number | null>(null);
  const lastI = useRef(r.i);
  const [size, setSize] = useState({ w: 390, h: 844 });
  useEffect(() => {
    const f = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  // a song changed from outside (⏮ ⏭, its end, a tap at a side): the next / previous scene slides in
  useLayoutEffect(() => {
    const prev = lastI.current;
    lastI.current = r.i;
    if (prev === r.i) return;
    if (moved.current === r.i) {
      moved.current = null;
      return;
    }
    const n = r.queue.length;
    if (n < 2) return;
    if (r.i === (prev + 1) % n) track.current?.from(1);
    else if (r.i === (prev - 1 + n) % n) track.current?.from(-1);
  }, [r.i, r.queue.length]);
  if (!mounted || !r.open || !q) return null;
  const title = r.song?.title || q.work.title || "";
  const lyrics = r.song?.lyrics ?? [];
  const duration = r.duration ?? r.song?.seconds ?? null;
  const cur = currentLine(lyrics, r.sec);
  // the lyrics glow in the record's glow (the ship's light), the jacket's colour when the scene has none
  const color = sceneOfSong(q).glow || jacketColor;
  const chorus = !!lyrics[cur]?.chorus;
  const n = r.queue.length;
  const trackW = land ? Math.min(size.w * 0.5, size.h * (9 / 16)) : size.w;
  // the track moves on to the next (+1) / previous (−1) song, then the song changes (its scene is already in place)
  const goStep = (dir: -1 | 1) => {
    if (n < 2) return;
    const k = (r.i + dir + n) % n;
    track.current?.settle(dir, () => {
      moved.current = k;
      radio.goTo(k);
    });
  };
  const canStep = (dir: -1 | 1) => n >= 3 || (n === 2 && dir === 1);
  // a swipe: the scenes follow the finger left / right and ease on to the next / previous ship; down closes to the mini-bar
  const begin = (e: React.PointerEvent, lyrics = false) => {
    const t = performance.now();
    start.current = { x: e.clientX, y: e.clientY, t, lyrics, lx: e.clientX, lt: t, vx: 0 };
  };
  const onDown = (e: React.PointerEvent) => {
    if (!start.current) begin(e);
  };
  const onMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (!s.axis && Math.hypot(dx, dy) > 8) {
      s.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (s.axis === "x") (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    }
    if (s.axis !== "x") return;
    const now = performance.now();
    if (now > s.lt) s.vx = 0.7 * ((e.clientX - s.lx) / (now - s.lt)) + 0.3 * s.vx;
    s.lx = e.clientX;
    s.lt = now;
    track.current?.drag(dx);
  };
  const onUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (s.axis === "x") {
      const dir = dragOutcome(dx, s.vx, trackW, canStep(1), canStep(-1));
      if (dir) return goStep(dir);
      return track.current?.settle(0);
    }
    // a tap at a screen edge (where a neighbour peeks): that ship
    if (!s.axis && !land && n >= 2) {
      if (e.clientX > size.w * 0.94 && canStep(1)) return goStep(1);
      if (e.clientX < size.w * 0.06 && canStep(-1)) return goStep(-1);
    }
    // over the lyrics a vertical move scrolls them: only a sideways swipe changes the song there
    if (!s.lyrics && s.axis === "y" && dy > 80) radio.hide();
  };
  const canProfile = radio.canOpenProfile();
  const info = (
    <div className="px-5 text-center">
      <div className="truncate text-[22px] font-black text-white [text-shadow:0_2px_10px_rgba(0,0,0,.6)]" data-testid="mercury-title">
        {title}
      </div>
      <button
        type="button"
        className="mt-0.5 max-w-full truncate text-[13px] font-bold text-white/75 underline-offset-2 active:opacity-70"
        style={{ textDecoration: canProfile ? "underline" : "none" }}
        onClick={(e) => (e.stopPropagation(), canProfile && radio.profile(q.maker.id))}
        data-testid="mercury-maker"
      >
        {q.maker.name}
      </button>
    </div>
  );
  const sea = (
    <div className="flex min-h-0 flex-1 flex-col gap-2 pb-[max(14px,env(safe-area-inset-bottom))]">
      <div
        className="min-h-0 flex-1"
        onPointerDown={(e) => {
          e.stopPropagation();
          begin(e, true);
        }}
      >
        <SyncedLyrics lines={lyrics} sec={r.sec} color={color} onSeek={radio.seek} compact={!land} />
      </div>
      <div className="px-6">
        <Buttons playing={r.playing} color={color} sec={r.sec} duration={duration} />
        {r.blocked && <div className="mt-1 text-center text-[11px] font-bold text-white/70">▶ をタップすると、音が出ます</div>}
      </div>
    </div>
  );
  // the scene: the middle song's maker's scene over the whole screen (portrait) or the left panel (landscape)
  return createPortal(
    <div
      className="fixed inset-0 z-[1000] select-none overflow-hidden bg-[#050b1f] text-white"
      style={{ touchAction: "none" }}
      data-testid="mercury-player"
      data-song={q.work.id}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <style>{SHIP_KEYFRAMES}</style>
      {land ? (
        <div className="relative flex h-full">
          {/* the scene as a tall panel on the left, the song on the right */}
          <div className="relative h-full shrink-0 overflow-hidden" style={{ width: Math.min(size.w * 0.5, size.h * (9 / 16)) }}>
            <ShipTrack queue={r.queue} i={r.i} pic={pic} playing={r.playing} chorus={chorus} w={trackW} h={size.h} onPerson={canProfile ? () => radio.profile(q.maker.id) : undefined} api={track} />
          </div>
          <div className="relative flex min-w-0 flex-1 flex-col" style={{ background: `radial-gradient(90% 70% at 0% 60%, ${color}26, transparent 70%), #060c22` }}>
            <div className="flex items-center justify-between px-3 pt-[max(10px,env(safe-area-inset-top))]">
              <button type="button" aria-label="もどる" className="rounded-full bg-black/35 px-3 py-1.5 text-sm font-bold backdrop-blur active:scale-95" onClick={(e) => (e.stopPropagation(), radio.hide())} data-testid="mercury-back">
                ← もどる
              </button>
              <div className="text-[12px] font-black tracking-[0.3em] text-white/70">水星</div>
              <div className="w-[72px]" />
            </div>
            <div className="pt-2">{info}</div>
            {sea}
          </div>
        </div>
      ) : (
        <>
          <ShipTrack queue={r.queue} i={r.i} pic={pic} playing={r.playing} chorus={chorus} w={size.w} h={size.h} onPerson={canProfile ? () => radio.profile(q.maker.id) : undefined} api={track} />
          {/* the calm water under the song: darker so the words read */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[40%]" style={{ background: "linear-gradient(transparent, rgba(3,6,20,.6) 30%, rgba(3,6,20,.85))" }} />
          <div className="pointer-events-none relative z-[2] flex h-full flex-col">
            <div className="pointer-events-auto flex items-center justify-between px-3 pt-[max(10px,env(safe-area-inset-top))]">
              <button type="button" aria-label="もどる" className="rounded-full bg-black/35 px-3 py-1.5 text-sm font-bold backdrop-blur active:scale-95" onClick={(e) => (e.stopPropagation(), radio.hide())} data-testid="mercury-back">
                ← もどる
              </button>
              <div className="text-[12px] font-black tracking-[0.3em] text-white/80 [text-shadow:0_1px_6px_rgba(0,0,0,.6)]">水星</div>
              <div className="w-[72px]" />
            </div>
            <div className="min-h-0 flex-1" />
            <div className="pointer-events-auto flex h-[35%] min-h-0 flex-col">
              {info}
              {sea}
            </div>
          </div>
        </>
      )}
    </div>,
    document.body,
  );
}


/** under the home while the player is closed: the song, ⏯ ⏭; a tap opens the player again */
export function MercuryMiniBar() {
  const r = useRadio();
  const q = r.queue[r.i];
  if (r.open || !q) return null;
  const pic = r.song?.art ?? q.work.thumbUrl ?? null;
  const pct = r.duration ? Math.min(100, (r.sec / r.duration) * 100) : 0;
  return (
    <div
      className="absolute inset-x-2 bottom-2 z-[60] overflow-hidden rounded-2xl border border-white/15 bg-[#0b1830]/90 text-white shadow-[0_8px_30px_rgba(0,0,0,.5)] backdrop-blur"
      onClick={(e) => {
        e.stopPropagation();
        radio.show();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      data-testid="mercury-minibar"
    >
      <div className="flex items-center gap-3 p-2">
        <style>{SHIP_KEYFRAMES}</style>
        {/* a tiny record turning while the song plays, in its ship's glow */}
        <div className="px-1.5">
          <FloatingRecord pic={pic} glow={sceneOfSong(q).glow} playing={r.playing} size={36} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-black">
            {r.song?.title || q.work.title}
          </div>
          <div className="truncate text-[11px] font-bold text-white/60">
            {q.maker.name}
          </div>
        </div>
        <button
          type="button"
          aria-label={r.playing ? "止める" : "流す"}
          className="h-10 w-10 text-xl"
          onClick={(e) => {
            e.stopPropagation();
            radio.toggle();
          }}
          data-testid="minibar-toggle"
        >
          {r.playing ? "❚❚" : "▶"}
        </button>
        <button
          type="button"
          aria-label="次の曲"
          className="h-10 w-10 text-xl"
          onClick={(e) => {
            e.stopPropagation();
            radio.next();
          }}
          data-testid="minibar-next"
        >
          ⏭
        </button>
      </div>
      <div className="h-0.5 bg-white/10">
        <div className="h-full bg-white/70" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Mercury's layer on its home: the player and the mini-bar; leaving Mercury stops the song */
export function MercuryRadioLayer() {
  useEffect(() => () => radio.stop(), []);
  return (
    <>
      <MercuryMiniBar />
      <MercuryPlayer />
    </>
  );
}
