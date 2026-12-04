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
import { djOf, shipLookOf, shipsAround } from "@/lib/player/ship";
import { ShipArt, SHIP_KEYFRAMES } from "./ShipArt";

/**
 * Client 2026-12-04 (水星): the song player. Design 2 (the client's choice): the songs as big ships side by side — the
 * middle one big, the neighbours peeking at the sides (a tap or a swipe left / right moves to the next / previous song;
 * a song that ends brings the next). On each ship's big square sail the song's jacket, whole and square (M-R409); on the
 * middle ship's deck the maker DJs at a booth whose record spins while the song plays (rocking with the music, more on
 * the chorus) — a tap on the DJ or the maker's name opens their profile. Under the ships, the lyrics glow on the sea in
 * the jacket's colour (the line being sung big and lit, the chorus stronger; a line tapped plays from there), ⏮ ⏯ ⏭.
 * 〔もどる〕 or a swipe down closes it and the song goes on under the home's mini-bar (MercuryMiniBar, a tiny spinning
 * record). The ships and the DJs: lib/player/ship.ts.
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

/** a round record: the jacket in its middle, grooves with a sheen in the jacket's colour; it turns while the song plays */
export function SpinningRecord({ pic, color, playing, size }: { pic: string | null; color: string; playing: boolean; size: number | string }) {
  return (
    <div
      className="relative rounded-full"
      style={{
        width: size,
        height: size,
        animation: "mercRecordSpin 2.4s linear infinite",
        animationPlayState: playing ? "running" : "paused",
        background: `radial-gradient(circle, transparent 0 33%, rgba(255,255,255,.06) 33.5% 34%, transparent 34.5%), repeating-radial-gradient(circle, #101014 0 1.6%, #19191f 1.6% 2.4%), conic-gradient(from 30deg, transparent 0 12%, ${color}55 16%, transparent 22% 62%, ${color}44 66%, transparent 72%)`,
        backgroundBlendMode: "screen, normal, screen",
        boxShadow: `0 0 0 2px rgba(0,0,0,.6), 0 6px 18px rgba(0,0,0,.55), 0 0 22px ${color}40`,
      }}
      data-testid="mercury-record"
      data-spinning={playing ? "1" : "0"}
    >
      <div className="absolute inset-[32%] overflow-hidden rounded-full border-2 border-black/60" style={{ background: color }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {pic && <img src={pic} alt="" className="h-full w-full object-cover" draggable={false} />}
      </div>
      <div className="absolute left-1/2 top-1/2 h-[6%] w-[6%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/80" />
    </div>
  );
}

/** one ship in the fleet: the person's ship with the song's jacket; the middle one with its DJ and the turning record */
function Ship({ q, song, middle, playing, chorus, color, onTap }: { q: QueueSong; song: PlanetSongView | null; middle: boolean; playing: boolean; chorus: boolean; color: string; onTap?: () => void }) {
  const look = shipLookOf(q.maker.id, q.work.author);
  const pic = (middle ? song?.art : null) ?? q.work.thumbUrl ?? null;
  return (
    <div className="relative h-full w-full" onClick={onTap} data-testid={middle ? "mercury-ship" : "mercury-ship-side"}>
      {/* the sea glowing where the ship floats */}
      <div className="pointer-events-none absolute inset-x-[6%] bottom-[2%] h-[12%] rounded-[50%]" style={{ background: `radial-gradient(closest-side, ${look.colour}66, ${color}22 60%, transparent)`, filter: "blur(6px)" }} />
      <div className="absolute inset-0" style={{ animation: "mercBob 4.5s ease-in-out infinite" }}>
        <ShipArt
          look={look}
          jacket={pic}
          dj={djOf(q)}
          record={middle ? <SpinningRecord pic={pic} color={color} playing={playing} size="100%" /> : undefined}
          rocking={middle && playing ? (chorus ? "big" : "soft") : null}
          onDj={middle && radio.canOpenProfile() ? () => radio.profile(q.maker.id) : undefined}
          className="h-full w-full"
          testid={middle ? "mercury-ship-art" : undefined}
        />
      </div>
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
  const color = usePersonaColor(pic, q?.work.id ?? "mercury");
  const start = useRef<{ x: number; y: number } | null>(null);
  if (!mounted || !r.open || !q) return null;
  const title = r.song?.title || q.work.title || "";
  const lyrics = r.song?.lyrics ?? [];
  const duration = r.duration ?? r.song?.seconds ?? null;
  const cur = currentLine(lyrics, r.sec);
  const chorus = !!lyrics[cur]?.chorus;
  const ships = shipsAround(r.i, r.queue.length);
  // a swipe: left / right the next / previous ship, down closes to the mini-bar
  const onDown = (e: React.PointerEvent) => (start.current = { x: e.clientX, y: e.clientY });
  const onUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) return dx < 0 ? radio.next() : radio.prev();
    if (dy > 80 && dy > Math.abs(dx)) radio.hide();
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
      <div className="min-h-0 flex-1" onPointerDown={(e) => e.stopPropagation()}>
        <SyncedLyrics lines={lyrics} sec={r.sec} color={color} onSeek={radio.seek} compact={!land} />
      </div>
      <div className="px-6">
        <Buttons playing={r.playing} color={color} sec={r.sec} duration={duration} />
        {r.blocked && <div className="mt-1 text-center text-[11px] font-bold text-white/70">▶ をタップすると、音が出ます</div>}
      </div>
    </div>
  );
  // the ships: the middle one big, the neighbours smaller and dimmer at the sides (a tap on one plays its song)
  const shipW = land ? "min(40vw, 66vh)" : "min(86vw, 50vh)";
  const fleet = (
    <div className="relative w-full" style={{ height: `calc(${shipW} * 4 / 3)` }} data-testid="mercury-fleet">
      {ships.map(({ k, at }) => (
        <div
          key={r.queue[k].work.id + ":" + at}
          className="absolute left-1/2 top-0 transition-[transform,opacity,filter] duration-500 ease-out"
          style={{
            width: shipW,
            aspectRatio: "3 / 4",
            transform: `translateX(calc(-50% + ${at} * ${land ? 0.78 : 0.86} * ${shipW})) scale(${at ? 0.74 : 1})`,
            transformOrigin: "50% 60%",
            opacity: at ? 0.62 : 1,
            filter: at ? "brightness(.7) saturate(.85)" : "none",
            zIndex: at ? 1 : 2,
          }}
        >
          <Ship q={r.queue[k]} song={at ? null : r.song} middle={!at} playing={r.playing} chorus={chorus} color={color} onTap={at ? () => radio.goTo(k) : undefined} />
        </div>
      ))}
    </div>
  );
  return createPortal(
    <div
      className="fixed inset-0 z-[1000] select-none overflow-hidden text-white"
      style={{ background: "linear-gradient(rgba(4,8,24,.55), rgba(4,10,30,.35) 45%, rgba(3,6,18,.75)), url(/planets/bg-mercury.webp) center / cover no-repeat, #050b1f", touchAction: "none" }}
      data-testid="mercury-player"
      data-song={q.work.id}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={onDown}
      onPointerUp={onUp}
    >
      <style>{SHIP_KEYFRAMES}</style>
      {/* stars, and the sea's glow under the lyrics */}
      <div className="pointer-events-none absolute inset-0 opacity-70" style={{ backgroundImage: "radial-gradient(1px 1px at 12% 18%, #fff 50%, transparent), radial-gradient(1px 1px at 72% 9%, #fff 50%, transparent), radial-gradient(1.5px 1.5px at 38% 26%, #cfe8ff 50%, transparent), radial-gradient(1px 1px at 88% 31%, #fff 50%, transparent), radial-gradient(1px 1px at 22% 40%, #fff 50%, transparent), radial-gradient(1.5px 1.5px at 60% 14%, #ffe9fb 50%, transparent)" }} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[45%]" style={{ background: `radial-gradient(80% 60% at 50% 100%, ${color}30, transparent 70%)`, animation: "mercSea 6s ease-in-out infinite" }} />
      <div className="relative z-[1] flex h-full flex-col">
        <div className="flex items-center justify-between px-3 pt-[max(10px,env(safe-area-inset-top))]">
          <button type="button" aria-label="もどる" className="rounded-full bg-black/35 px-3 py-1.5 text-sm font-bold backdrop-blur active:scale-95" onClick={(e) => (e.stopPropagation(), radio.hide())} data-testid="mercury-back">
            ← もどる
          </button>
          <div className="text-[12px] font-black tracking-[0.3em] text-white/70">水星</div>
          <div className="w-[72px]" />
        </div>
        {land ? (
          <div className="flex min-h-0 flex-1 items-center gap-2">
            <div className="flex h-full w-[56%] items-center">{fleet}</div>
            <div className="flex h-full min-w-0 flex-1 flex-col pt-2">
              {info}
              {sea}
            </div>
          </div>
        ) : (
          <>
            <div className="mt-2">{fleet}</div>
            <div className="mt-2">{info}</div>
            {sea}
          </>
        )}
      </div>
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
        {/* a tiny record turning while the song plays */}
        <SpinningRecord pic={pic} color="#7fc8ff" playing={r.playing} size={44} />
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
