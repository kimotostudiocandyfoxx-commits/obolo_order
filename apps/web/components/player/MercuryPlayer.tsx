"use client";

import type { SongLyricLine } from "@obolo/shared";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { currentLine, scrollFor } from "@/lib/player/mercury";
import { radio, useRadio } from "@/lib/player/radio";
import { usePersonaColor } from "@/lib/talk/personaColor";
import { WorkPlayer, type PlayerControls } from "./WorkPlayer";

/**
 * Client 2026-12-04 (水星): the song player — like a music app's, on the M-R409 player (the jacket square never cropped,
 * the bands). Band A: the title and its maker. Band B: the lyrics in time (the line being sung big and lit in the jacket's
 * colour, the ones around it faint, scrolling with the song; a line tapped plays from there; the chorus bigger with a
 * stronger glow), and ⏮ ⏯ ⏭ under them. A swipe left / right: the next / previous song; a song that ends brings the next.
 * 〔もどる〕 closes it and the song goes on under the home's mini-bar (MercuryMiniBar). With the bands off (〔絵だけ〕) the
 * buttons come on a tap like any work's.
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

/** with the bands off (〔絵だけ〕): the same three buttons over the square on a tap */
const pictureOnlyControls = (c: PlayerControls) => (
  <div className="absolute inset-x-0 bottom-8 flex items-center justify-center gap-8 text-white">
    <button
      type="button"
      aria-label="前の曲"
      className="h-12 w-12 rounded-full bg-black/55 text-xl"
      onClick={(e) => (e.stopPropagation(), radio.prev())}
    >
      ⏮
    </button>
    <button
      type="button"
      aria-label={c.playing ? "止める" : "流す"}
      className="h-16 w-16 rounded-full bg-black/55 text-2xl"
      onClick={(e) => (e.stopPropagation(), c.toggle())}
    >
      {c.playing ? "❚❚" : "▶"}
    </button>
    <button
      type="button"
      aria-label="次の曲"
      className="h-12 w-12 rounded-full bg-black/55 text-xl"
      onClick={(e) => (e.stopPropagation(), radio.next())}
    >
      ⏭
    </button>
  </div>
);

/** the full player (over the whole page while open) */
export function MercuryPlayer() {
  const r = useRadio();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const q = r.queue[r.i];
  const pic = r.song?.art ?? q?.work.thumbUrl ?? null;
  const color = usePersonaColor(pic, q?.work.id ?? "mercury");
  if (!mounted || !r.open || !q) return null;
  const title = r.song?.title || q.work.title || "";
  const lyrics = r.song?.lyrics ?? [];
  const clock = {
    playing: r.playing,
    ended: false,
    blocked: r.blocked,
    sec: r.sec,
    duration: r.duration ?? r.song?.seconds ?? null,
    toggle: radio.toggle,
    replay: radio.replay,
    seek: radio.seek,
  };
  return createPortal(
    <div
      className="fixed inset-0 z-[1000] bg-black"
      data-testid="mercury-player"
      data-song={q.work.id}
      onClick={(e) => e.stopPropagation()}
    >
      <WorkPlayer
        key={q.work.id}
        pic={pic}
        title={title}
        maker={q.maker.name}
        seconds={clock.duration}
        tint="#0b1830"
        heading="水星"
        onBack={radio.hide}
        clock={clock}
        onSwipe={(d) => (d > 0 ? radio.next() : radio.prev())}
        controls={pictureOnlyControls}
        bandB={({ orient }) => (
          <div
            className="flex h-full w-full flex-col items-center gap-2 py-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-h-0 w-full flex-1">
              <SyncedLyrics
                lines={lyrics}
                sec={r.sec}
                color={color}
                onSeek={radio.seek}
                compact={orient === "portrait"}
              />
            </div>
            <Buttons
              playing={r.playing}
              color={color}
              sec={r.sec}
              duration={clock.duration}
            />
            {r.blocked && (
              <div className="text-[11px] font-bold text-white/70">
                ▶ をタップすると、音が出ます
              </div>
            )}
          </div>
        )}
      />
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
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {pic ? (
          <img
            src={pic}
            alt=""
            className="h-11 w-11 rounded-lg object-cover"
            draggable={false}
          />
        ) : (
          <div className="h-11 w-11 rounded-lg bg-white/10" />
        )}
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
