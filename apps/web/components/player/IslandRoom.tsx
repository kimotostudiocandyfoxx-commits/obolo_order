"use client";

import type { HomeRel, HomeWork } from "@obolo/shared";
import { shipSceneOf } from "@obolo/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getApi } from "@/lib/api";
import { focusAfterDrag, islandBox, islandLayoutOf, islandPicture, isSwipeDown, recordAt, RECORD_SIZE } from "@/lib/player/island";
import { currentLine, songQueue } from "@/lib/player/mercury";
import { radio, useRadio } from "@/lib/player/radio";
import { roomLabel } from "@/lib/player/rooms";
import { miniLookOf } from "@/lib/player/ship";
import { FloatingRecord, MercuryPlayer } from "./MercuryPlayer";

/** a song is something with sound (not a picture) — the island's records */
export const isSong = (w: HomeWork) => !!w.url && !/\.(webp|png|jpe?g|gif)(\?|$)/i.test(w.url);

/**
 * The island's own few controls (⏮ ⏯ ⏭ and 〔船で聴く〕), kept apart so they can be swapped for the shared player
 * controls when those land (apps/web/components/player/controls/).
 */
function IslandControls({ playing, onPrev, onToggle, onNext, onShip }: { playing: boolean; onPrev: () => void; onToggle: () => void; onNext: () => void; onShip: () => void }) {
  const btn = "flex h-11 w-11 items-center justify-center rounded-full bg-black/35 text-lg text-white backdrop-blur-sm active:scale-95";
  return (
    <div className="flex items-center gap-3" data-testid="island-controls" onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" className={btn} onClick={onPrev} aria-label="前の曲">
        ⏮
      </button>
      <button type="button" className={`${btn} h-14 w-14 bg-white/90 text-2xl text-slate-900`} onClick={onToggle} aria-label={playing ? "一時停止" : "再生"} data-testid="island-toggle">
        {playing ? "❚❚" : "▶"}
      </button>
      <button type="button" className={btn} onClick={onNext} aria-label="次の曲">
        ⏭
      </button>
      <button type="button" className="ml-1 rounded-full border border-white/40 bg-black/35 px-3 py-2 text-xs font-black text-white backdrop-blur-sm" onClick={onShip} data-testid="island-ship">
        ⛵ 船で聴く
      </button>
    </div>
  );
}

/**
 * 〔マイアイランド〕/〔〇〇のアイランド〕 (M-R412 追記3; client 2026-12-05, way (b)): the person's island, painted once for
 * their player ship; their mini boat moored at the dock; their songs as round records on the pier (swipe left/right).
 * A record tapped: a big record rises over the island's middle and spins while it plays (the ship's light colour glows
 * behind it; upright on pause), with ⏮ ⏯ ⏭ across their songs, the line being sung, and 〔船で聴く〕 for the full ship
 * player. ← back or a swipe down: the page closes and the song stops.
 */
export function IslandRoom({ personId, name, mine, works, onBack }: { personId: string; name: string; mine: boolean; works: readonly HomeWork[]; onBack: () => void }) {
  const [mounted, setMounted] = useState(false);
  const [size, setSize] = useState({ w: 390, h: 844 });
  useEffect(() => {
    setMounted(true);
    const f = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  useEffect(() => () => radio.stop(), []);
  const r = useRadio();
  const songs = useMemo(() => works.filter(isSong), [works]);
  const author = songs[0]?.author ?? works[0]?.author ?? null;
  const mini = miniLookOf(personId, author, songs[0] ?? works[0] ?? null);
  const ship = mini.ship;
  const lay = islandLayoutOf(ship);
  const glow = shipSceneOf(ship).glow;
  const rel: HomeRel = mine ? "own" : "stranger";
  const [focus, setFocus] = useState(0);
  const [drag, setDrag] = useState(0);
  const start = useRef<{ x: number; y: number; pier: boolean } | null>(null);
  const box = islandBox(size.w, size.h);
  // this island's song playing (not some other queue)
  const ours = r.queue.length > 0 && songs.some((s) => s.id === r.queue[r.i]?.work.id);
  const q = ours ? r.queue[r.i] : null;
  const pic = q ? (r.song?.art ?? q.work.thumbUrl ?? null) : null;
  const lyrics = q ? (r.song?.lyrics ?? []) : [];
  const cur = currentLine(lyrics, r.sec);
  const line = cur >= 0 ? lyrics[cur]?.text : "";
  // the record in front follows the song playing
  useEffect(() => {
    if (!q) return;
    const k = songs.findIndex((s) => s.id === q.work.id);
    if (k >= 0) setFocus(k);
  }, [q?.work.id, songs]);

  const play = (k: number) => {
    const w = songs[k];
    if (!w) return;
    const order = [...songs.slice(k), ...songs.slice(0, k)];
    radio.start(
      songQueue([{ id: personId, name, rel, works: order }], { work: w, maker: { id: personId, name, rel } }),
      (x) => getApi().planetSong(x.id),
    );
    // the island shows the record itself; the full ship player opens only with 〔船で聴く〕
    radio.hide();
  };

  if (!mounted) return null;
  const px = (fx: number) => box.left + fx * box.width;
  const py = (fy: number) => box.top + fy * box.height;
  const land = size.w > size.h;
  const discD = lay.disc[2] * box.width;
  // landscape: the records spread over the whole screen's width (the island keeps its own 9:16 box in the middle)
  const recBase = land ? size.h * 0.8 : box.width;
  const recD = RECORD_SIZE * recBase;
  const rx = (fx: number) => size.w / 2 + (fx - 0.5) * recBase;
  const ry = (fy: number) => (land ? size.h * (0.8 + (fy - lay.pier[0])) : py(fy));
  const boatW = lay.dock[2] * box.width;

  return createPortal(
    <div
      className="fixed inset-0 z-[400] touch-none overflow-hidden bg-[#050b1c] text-white select-none"
      data-testid="island-room"
      onPointerDown={(e) => {
        e.stopPropagation();
        start.current = { x: e.clientX, y: e.clientY, pier: e.clientY > ry(lay.pier[0] - 0.12) };
      }}
      onPointerMove={(e) => {
        const s = start.current;
        if (s?.pier && Math.abs(e.clientX - s.x) > Math.abs(e.clientY - s.y)) setDrag((e.clientX - s.x) / recBase);
      }}
      onPointerUp={(e) => {
        const s = start.current;
        start.current = null;
        if (!s) return;
        const dx = e.clientX - s.x;
        const dy = e.clientY - s.y;
        if (s.pier && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) {
          setFocus((f) => focusAfterDrag(f, dx / recBase, songs.length));
          setDrag(0);
          return;
        }
        setDrag(0);
        if (isSwipeDown(dx, dy, size.h)) return onBack();
        // a sideways swipe over the island while a song plays: the next / previous song
        if (ours && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? radio.next() : radio.prev());
      }}
    >
      {/* in landscape the island keeps its full height; the sides are its own picture, blurred */}
      {size.w > size.h && <img src={islandPicture(ship)} alt="" className="pointer-events-none absolute inset-0 h-full w-full max-w-none scale-110 object-cover opacity-60 blur-xl" draggable={false} />}
      <img
        src={islandPicture(ship)}
        alt=""
        className="pointer-events-none absolute max-w-none object-cover"
        style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
        draggable={false}
        data-testid="island-picture"
      />

      {/* their boat, moored at the dock: it bobs, and drifts a little along the dock */}
      <div
        className="pointer-events-none absolute"
        style={{ left: px(lay.dock[0]) - boatW / 2, top: py(lay.dock[1]) - boatW * 0.86, width: boatW, animation: "islandDrift 9s ease-in-out infinite" }}
        data-testid="island-boat"
      >
        <div className="absolute left-[8%] right-[8%] -bottom-[4%] h-[18%] rounded-[50%]" style={{ background: `radial-gradient(closest-side, ${glow}66, transparent)`, filter: "blur(6px)" }} />
        <img src={mini.src} alt="" className="relative w-full" style={{ animation: "islandBob 3.2s ease-in-out infinite" }} draggable={false} />
      </div>

      {/* the song playing: its record risen over the island's middle */}
      {q && (
        <div
          key={q.work.id}
          className="pointer-events-none absolute flex flex-col items-center"
          style={{ left: px(lay.disc[0]) - discD / 2, top: py(lay.disc[1]) - discD / 2, width: discD, animation: "islandRise .7s cubic-bezier(.2,1.1,.3,1) both" }}
          data-testid="island-disc"
        >
          <FloatingRecord pic={pic} glow={glow} playing={r.playing} size={discD} chorus={!!lyrics[cur]?.chorus} />
        </div>
      )}

      {/* header */}
      <div className="absolute inset-x-0 top-0 flex items-center gap-2 px-3 pt-[max(12px,env(safe-area-inset-top))]" onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" onClick={onBack} aria-label="もどる" className="rounded-full bg-black/45 px-3 py-1.5 text-sm font-bold backdrop-blur-sm" data-testid="island-back">
          ←
        </button>
        <b className="flex-1 truncate text-center text-lg font-black tracking-wide [text-shadow:0_2px_10px_#000,0_0_18px_rgba(120,190,255,.6)]" data-testid="island-title">
          {roomLabel("mercury", name, mine)}
        </b>
        <span className="w-10" />
      </div>

      {/* the song playing: title, the line being sung, the controls */}
      {q && (
        <div
          className={land ? "absolute flex flex-col items-start gap-1 px-2" : "absolute inset-x-0 flex flex-col items-center gap-2 px-4"}
          style={land ? { left: box.left + box.width + 12, right: 12, top: size.h * 0.2 } : { top: py(lay.disc[1]) + discD / 2 + 6 }}
        >
          <b className="max-w-full truncate text-base font-black [text-shadow:0_2px_8px_#000]" data-testid="island-now">
            {r.song?.title || q.work.title}
          </b>
          {line ? (
            <span className="max-w-full truncate text-sm font-bold [text-shadow:0_1px_6px_#000]" style={{ color: "#fff", textShadow: `0 0 12px ${glow}, 0 1px 6px #000` }} data-testid="island-line">
              {line}
            </span>
          ) : null}
        </div>
      )}
      {q && (
        <div
          className={land ? "absolute flex justify-start" : "absolute inset-x-0 bottom-0 flex justify-center pb-[max(14px,env(safe-area-inset-bottom))]"}
          style={land ? { left: box.left + box.width + 12, top: size.h * 0.2 + 64 } : undefined}
        >
          <IslandControls playing={r.playing} onPrev={() => radio.prev()} onToggle={() => radio.toggle()} onNext={() => radio.next()} onShip={() => radio.show()} />
        </div>
      )}

      {/* the records on the pier */}
      {songs.map((w, k) => {
        const at = recordAt(k - focus + drag, lay.pier);
        if (at.opacity <= 0) return null;
        const d = recD * at.scale;
        const playingThis = q?.work.id === w.id;
        return (
          <button
            key={w.id}
            type="button"
            className="absolute flex flex-col items-center"
            style={{
              left: rx(at.x) - d / 2,
              top: ry(at.y) - d / 2,
              width: d,
              opacity: at.opacity,
              zIndex: 10 - Math.round(Math.abs(k - focus)),
              transition: drag ? "none" : "left .35s cubic-bezier(.2,.8,.2,1), top .35s cubic-bezier(.2,.8,.2,1), width .35s, opacity .35s",
            }}
            onPointerUp={(e) => {
              const s = start.current;
              if (s && Math.abs(e.clientX - s.x) > 12) return;
              e.stopPropagation();
              start.current = null;
              setDrag(0);
              setFocus(k);
              play(k);
            }}
            data-testid="island-record"
          >
            <span
              className="block overflow-hidden rounded-full"
              style={{ width: d, height: d, boxShadow: playingThis ? `0 0 18px 4px ${glow}, 0 6px 14px rgba(0,0,0,.6)` : "0 6px 14px rgba(0,0,0,.6), 0 0 10px rgba(140,200,255,.35)" }}
            >
              {w.thumbUrl ? <img src={w.thumbUrl} alt="" className="h-full w-full object-cover" draggable={false} /> : <i className="block h-full w-full bg-slate-700" />}
            </span>
            <span className="mt-1 w-[150%] truncate text-center text-[11px] font-black leading-tight [text-shadow:0_1px_4px_#000,0_0_8px_#000]">{w.title}</span>
          </button>
        );
      })}
      {songs.length > 1 && !q && (
        <div className="pointer-events-none absolute inset-x-0 text-center text-[11px] font-bold text-white/70 [text-shadow:0_1px_4px_#000]" style={{ top: Math.min(size.h - 28, ry(lay.pier[0] + 0.1)) }}>
          ← 左右にスワイプして曲をえらぶ →
        </div>
      )}
      {!songs.length && (
        <div className="absolute inset-x-0 text-center text-sm font-bold [text-shadow:0_1px_6px_#000]" style={{ top: ry(lay.pier[0]) }}>
          まだ曲がありません
        </div>
      )}

      <style>{`
        @keyframes islandBob { 0%,100% { transform: translateY(0) rotate(-1deg) } 50% { transform: translateY(-4%) rotate(1.2deg) } }
        @keyframes islandDrift { 0%,100% { transform: translateX(-3%) } 50% { transform: translateX(4%) } }
        @keyframes islandRise { from { transform: translateY(35%) scale(.55); opacity: 0 } to { transform: none; opacity: 1 } }
      `}</style>
      {/* 〔船で聴く〕: the full ship player over the island (its ← brings the island back; the song goes on) */}
      <MercuryPlayer />
    </div>,
    document.body,
  );
}
