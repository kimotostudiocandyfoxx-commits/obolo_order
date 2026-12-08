"use client";

import { FitText } from "./controls/FitText";
import { STRIP_FADE } from "@/lib/player/stripFade";
import type { HomeRel, HomeWork } from "@obolo/shared";
import { shipSceneOf } from "@obolo/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { useWideStage } from './stage/wide';
import { useStageScale } from './stage';
import { stageSize } from '@/lib/planetTemplate/viewport';
import { createPortal } from "react-dom";
import { getApi } from "@/lib/api";
import { RoomButtons } from "./RoomButtons";
import { GlowPill, PillGlyph } from "./controls/GlowPill";
import { firstFocus, focusAfterDrag, islandBackLabel, islandBox, islandLayoutOf, islandPicture, islandZoom, isSwipeDown, recordAt, RECORD_SIZE, RECORD_STEP, ISLAND_ENTER_MS, ISLAND_LEAVE_MS, type IslandFrom } from "@/lib/player/island";
import { GestureHint, useGestures } from "./useGestures";
import type { DiscCenter, DiscEffects } from "@/lib/player/vinyl";
import { CONTROL_KEYFRAMES, MAGIC_ROUND, MAGIC_SERIF, SeekBar, TransportButtons, tint } from "./controls";
import { MiniBoat, SHIP_KEYFRAMES } from "./ShipArt";
import { currentLine, songQueue } from "@/lib/player/mercury";
import { radio, useRadio } from "@/lib/player/radio";
import { roomLabel } from "@/lib/player/rooms";
import { miniLookOf } from "@/lib/player/ship";
import { MercuryPlayer } from "./MercuryPlayer";
import { VinylDisc } from "./VinylDisc";

/** a song is something with sound (not a picture) — the island's records */
export const isSong = (w: HomeWork) => !!w.url && !/\.(webp|png|jpe?g|gif)(\?|$)/i.test(w.url);

/**
 * The island's own few controls (⏮ ⏯ ⏭ and 〔船で聴く〕), kept apart so they can be swapped for the shared player
 * controls when those land (apps/web/components/player/controls/).
 */
function IslandControls({ playing, color, sec, duration, onPrev, onToggle, onNext, onShip }: { playing: boolean; color: string; sec: number; duration: number | null; onPrev: () => void; onToggle: () => void; onNext: () => void; onShip: () => void }) {
  return (
    <div className="flex w-full max-w-[340px] flex-col items-stretch gap-1" data-testid="island-controls" onPointerDown={(e) => e.stopPropagation()}>
      <SeekBar sec={sec} duration={duration} color={color} onSeek={radio.seek} playing={playing} testId="island-progress" />
      <div className="mt-1 flex items-center justify-center gap-4">
        <TransportButtons playing={playing} color={color} onPrev={onPrev} onToggle={onToggle} onNext={onNext} testIds={{ toggle: "island-toggle" }} />
      </div>
      <button
        type="button"
        className="mx-auto mt-2 rounded-full px-4 py-1.5 text-[12px] text-white"
        style={{ fontFamily: MAGIC_ROUND, fontWeight: 800, letterSpacing: "0.12em", background: "rgba(255,255,255,.08)", border: `1px solid ${tint(color, 0.6)}`, boxShadow: `0 0 12px ${tint(color, 0.35)}, inset 0 0 8px rgba(255,255,255,.08)`, backdropFilter: "blur(6px)" }}
        onClick={onShip}
        data-testid="island-ship"
      >
        船で聴く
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
export interface IslandStripPerson {
  id: string;
  name: string;
  figure: string | null;
  works: HomeWork[];
  mine?: boolean;
  rest?: boolean;
}

export function IslandRoom({
  personId,
  name,
  mine,
  works,
  onBack,
  discCenter = "spindle",
  discEffects = "themed",
  strip,
  heart,
  from = "home",
  onShow,
}: {
  personId: string;
  name: string;
  mine: boolean;
  works: readonly HomeWork[];
  onBack: () => void;
  /**
   * client 2026-12-06 (水星の島への行き方): opened from the home's name tag ('home': ← 〔水星の海へ〕) or from the ship
   * player ('player': ← 〔船にもどる〕 — the song goes on and the player comes back)
   */
  from?: IslandFrom;
  discCenter?: DiscCenter;
  discEffects?: DiscEffects;
  /** the people on the home in a row at the top (client 2026-12-05: Mercury's person page is the island; tap → their island) */
  strip?: { people: readonly IslandStripPerson[]; onPick: (id: string) => void };
  /** the ♡ (推す) of a resident, as the common profile had it */
  heart?: { on: boolean; toggle: () => void } | null;
  /** client 2026-12-07 (水星のショー): your own island offers 〔ショー〕 (the parade / island hop of everyone's songs) */
  onShow?: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [size, setSize] = useState({ w: 390, h: 844 });
  useEffect(() => {
    setMounted(true);
    // client 2026-12-06 (パソコンの横長も): an ultrawide screen lays the island out on its centred stage
    const f = () => { const st = stageSize(window.innerWidth, window.innerHeight); setSize({ w: st.W, h: st.H }); };
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  // leaving for the ship player (from === 'player') or for another island from the strip (client 2026-12-06), the song
  // goes on; otherwise leaving the island stops it
  const keepSong = useRef(false);
  // (checked a moment later: React's dev double mount must not stop the song that was going on when the island opened)
  const alive = useRef(0);
  useEffect(() => {
    const me = ++alive.current;
    return () => {
      setTimeout(() => alive.current === me && !keepSong.current && radio.stop(), 0);
    };
  }, []);
  // client 2026-12-06: the camera sails in on the island (~1 s) and back out to the sea before the page closes
  const [phase, setPhase] = useState<"in" | "idle" | "out">("in");
  useEffect(() => {
    const t = setTimeout(() => setPhase((p) => (p === "in" ? "idle" : p)), ISLAND_ENTER_MS);
    return () => clearTimeout(t);
  }, []);
  const leaving = useRef(false);
  const backRef = useRef(onBack);
  backRef.current = onBack;
  const leave = () => {
    if (leaving.current) return;
    leaving.current = true;
    if (from === "player") keepSong.current = true;
    setPhase("out");
    setTimeout(() => backRef.current(), ISLAND_LEAVE_MS);
  };
  const r = useRadio();
  const songs = useMemo(() => works.filter(isSong), [works]);
  const author = songs[0]?.author ?? works[0]?.author ?? null;
  const mini = miniLookOf(personId, author, songs[0] ?? works[0] ?? null);
  const ship = mini.ship;
  const lay = islandLayoutOf(ship);
  const glow = shipSceneOf(ship).glow;
  const rel: HomeRel = mine ? "own" : "stranger";
  const [focus, setFocus] = useState(() => firstFocus(works.filter(isSong).length));
  const [drag, setDrag] = useState(0);
  const start = useRef<{ x: number; y: number; pier: boolean } | null>(null);
  const box = islandBox(size.w, size.h);
  // this island's song playing (not some other queue)
  const ours = r.queue.length > 0 && songs.some((s) => s.id === r.queue[r.i]?.work.id);
  const q = ours ? r.queue[r.i] : null;
  const pic = q ? (r.song?.art ?? q.work.thumbUrl ?? null) : null;
  const lyrics = q ? (r.song?.lyrics ?? []) : [];
  const cur = currentLine(lyrics, r.sec);
  // client 2026-12-08 (R59): before the first sung line (the intro) the first line waits, dimmed — never an empty space
  const line = cur >= 0 ? lyrics[cur]?.text : (lyrics[0]?.text ?? "");
  const lineSoon = cur < 0 && !!lyrics[0];
  // client 2026-12-05: the song moved on to ANOTHER person's (⏭ / a song ending picks one at random) → the full ship
  // player opens with them (the island stays this person's); its ← brings the island back with the mini-bar song going on
  const wasOurs = useRef(false);
  const nowMaker = r.queue[r.i]?.maker.id ?? null;
  useEffect(() => {
    if (ours) wasOurs.current = true;
    else if (wasOurs.current && nowMaker && nowMaker !== personId) {
      wasOurs.current = false;
      radio.show();
    }
  }, [ours, nowMaker, personId]);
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
    // client 2026-12-05: ⏭ picks a random song of ANOTHER person on the home (the pool), this person's own when alone
    const others = (strip?.people ?? []).filter((p) => p.id !== personId).map((p) => ({ id: p.id, name: p.name, rel: (p.mine ? "own" : "stranger") as HomeRel, works: p.works }));
    radio.start(
      songQueue([{ id: personId, name, rel, works: order }, ...others], { work: w, maker: { id: personId, name, rel } }),
      (x) => getApi().planetSong(x.id),
    );
    // the island shows the record itself; the full ship player opens only with 〔船で聴く〕
    radio.hide();
  };

  // audit H2: the landscape panel grows with a big screen (1 on phones, up to 2× on a 1080p / 1440p screen)
  const panelK = useStageScale();
  // client 2026-12-06 (audit M6, マウスとキーボードでも): Esc does what a swipe down does, ← → what a sideways swipe does
  useGestures(
    {
      onClose: () => (q && from !== "player" ? radio.stop() : leave()),
      onNext: () => (ours ? radio.next() : setFocus((f) => Math.min(songs.length - 1, f + 1))),
      onPrev: () => (ours ? radio.prev() : setFocus((f) => Math.max(0, f - 1))),
    },
    { off: !mounted },
  );
  // client 2026-12-06 (パソコンの横長も): an ultrawide screen keeps the island a centred stage
  const wide = useWideStage(islandPicture(ship), 399);
  if (!mounted) return null;
  const land = size.w > size.h;
  const px = (fx: number) => box.left + fx * box.width;
  const py = (fy: number) => box.top + fy * box.height;
  // the area the island is shown in: the whole screen upright; the left part in landscape (the panel is on the right)
  const areaW = land ? box.width : size.w;
  const discD = lay.disc[2] * box.width;
  // client 2026-12-05: when a song plays the camera moves in on the risen record (transform only), and back out after
  const target = land ? { x: areaW / 2, y: size.h * 0.46, d: Math.min(areaW * 0.8, size.h * 0.62) } : { x: size.w / 2, y: size.h * 0.32, d: Math.min(size.w * 0.76, size.h * 0.38) };
  const zoom = islandZoom({ cx: px(lay.disc[0]), cy: py(lay.disc[1]), disc: discD, target, box, w: areaW, h: size.h });
  const z = q ? zoom : { scale: 1, x: 0, y: 0 };
  // the record drawn at its zoomed size and shrunk back inside the scaled layer, so it stays sharp when the camera is close
  const crisp = zoom.scale;
  const recBase = box.width;
  const recD = RECORD_SIZE * recBase;
  const pierTop = Math.min(...lay.pier.map((p) => p[1]));
  const boatW = lay.dock[2] * box.width;
  // where the record ends up on screen (for the title under it)
  const discBottom = z.y + z.scale * (py(lay.disc[1]) + discD / 2);
  const title = roomLabel("mercury", name, mine);

  return createPortal(
    <>
    {wide.back}
    <div
      className="fixed inset-0 z-[400] touch-none overflow-hidden bg-[#050b1c] text-white select-none"
      // audit M10: never a dark first moment — a night sea glow shows while the island's picture loads
      style={{ backgroundImage: `radial-gradient(ellipse at 50% 30%, ${tint(glow, 0.3)}, #0d1d44 55%, #050b1c)`, ...wide.style }}
      data-testid="island-room"
      data-zoomed={q ? "1" : "0"}
      data-phase={phase}
      data-from={from}
      onPointerDown={(e) => {
        e.stopPropagation();
        start.current = { x: e.clientX, y: e.clientY, pier: !q && e.clientY > py(pierTop) - recD * 1.2 && e.clientX < areaW };
      }}
      onPointerMove={(e) => {
        const s = start.current;
        if (s?.pier && Math.abs(e.clientX - s.x) > Math.abs(e.clientY - s.y)) setDrag((e.clientX - s.x) / (recBase * RECORD_STEP));
      }}
      onPointerUp={(e) => {
        const s = start.current;
        start.current = null;
        if (!s) return;
        const dx = e.clientX - s.x;
        const dy = e.clientY - s.y;
        if (s.pier && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) {
          setFocus((f) => focusAfterDrag(f, dx / (recBase * RECORD_STEP), songs.length));
          setDrag(0);
          return;
        }
        setDrag(0);
        if (isSwipeDown(dx, dy, size.h)) return q && from !== "player" ? radio.stop() : leave();
        // a sideways swipe while a song plays: the next / previous song
        if (ours && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? radio.next() : radio.prev());
      }}
    >
      {/* landscape: the island's own picture, blurred and darkened, behind the glass panel on the right */}
      {land && <img src={islandPicture(ship)} alt="" className="pointer-events-none absolute inset-0 h-full w-full max-w-none scale-110 object-cover opacity-45 blur-2xl" draggable={false} />}

      {/* the island: picture, boat, risen record and the records on the pier move together with the camera */}
      <div
        className="absolute top-0 left-0 overflow-hidden"
        style={{
          width: areaW,
          height: size.h,
          ...(land ? { WebkitMaskImage: "linear-gradient(90deg, #000 88%, transparent)", maskImage: "linear-gradient(90deg, #000 88%, transparent)" } : {}),
          // client 2026-12-06: arriving, the camera sails in from the sea on their boat at the dock; leaving, back out
          transformOrigin: `${px(lay.dock[0])}px ${py(lay.dock[1])}px`,
          animation: phase === "in" ? `islandArrive ${ISLAND_ENTER_MS}ms cubic-bezier(.42,0,.28,1) both` : phase === "out" ? `islandDepart ${ISLAND_LEAVE_MS}ms cubic-bezier(.55,0,.75,.4) both` : undefined,
        }}
        data-testid="island-area"
      >
        <div
          className="absolute top-0 left-0"
          style={{ width: size.w, height: size.h, transformOrigin: "0 0", transform: `translate3d(${z.x}px, ${z.y}px, 0) scale(${z.scale})`, transition: "transform .75s cubic-bezier(.22,.8,.18,1)", willChange: "transform" }}
          data-testid="island-stage"
        >
          <img
            src={islandPicture(ship)}
            alt=""
            className="pointer-events-none absolute max-w-none object-cover"
            style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
            draggable={false}
            fetchPriority="high"
            data-testid="island-picture"
          />

          {/* their boat, ON the water by the dock (the water spot measured per picture): its reflection, wake and glow
              on the sea; it bobs and drifts a little */}
          <div
            className="pointer-events-none absolute"
            style={{ left: px(lay.dock[0]) - boatW / 2, top: py(lay.dock[1]) - boatW * 0.92, width: boatW, animation: "islandDrift 11s ease-in-out infinite" }}
            data-testid="island-boat"
          >
            <div className="absolute inset-x-0 overflow-hidden" style={{ top: boatW * 0.9, height: boatW * 0.5, opacity: 0.38, filter: "blur(2.5px)", maskImage: "linear-gradient(#000, transparent)", WebkitMaskImage: "linear-gradient(#000, transparent)" }}>
              <img src={mini.src} alt="" className="block w-full" style={{ transform: "scaleY(-1)", marginTop: -boatW * 0.1, animation: "islandRipple 3.2s ease-in-out infinite" }} draggable={false} />
            </div>
            <MiniBoat look={mini} className="w-full" />
          </div>

          {/* the song playing: its record risen over the island's middle */}
          {q && (
            <div
              key={q.work.id}
              className="pointer-events-none absolute"
              style={{ left: px(lay.disc[0]) - discD / 2, top: py(lay.disc[1]) - discD / 2, width: discD, height: discD, animation: "islandRise .7s cubic-bezier(.2,1.1,.3,1) both" }}
              data-testid="island-disc"
            >
              <div style={{ width: discD * crisp, height: discD * crisp, transform: `scale(${1 / crisp})`, transformOrigin: "0 0" }}>
                <VinylDisc pic={pic} glow={glow} playing={r.playing} size={discD * crisp} chorus={!!lyrics[cur]?.chorus} ship={ship} center={discCenter} effects={discEffects} label={{ title: r.song?.title || q?.work.title || songs[focus]?.title || "", name, picture: mini.src }} />
              </div>
            </div>
          )}

          {/* the records on the pier (they step back while the camera is close on the playing one) */}
          {songs.map((w, k) => {
            const at = recordAt(k - focus + drag, lay.pier);
            if (at.opacity <= 0) return null;
            const d = recD * at.scale;
            const front = Math.round(k - focus) === 0;
            return (
              <button
                key={w.id}
                type="button"
                className={`absolute flex flex-col items-center ${q ? "pointer-events-none" : ""}`}
                style={{
                  // client 2026-12-05: every record (and its title) stays inside the visible area — landscape crops the pier
                  left: Math.min(Math.max(px(at.x) - d / 2, 4), areaW - d - 4),
                  top: Math.min(py(at.y) - d * 0.92, size.h - d - 34),
                  width: d,
                  opacity: at.opacity * (q ? 0 : 1),
                  zIndex: 10 - Math.round(Math.abs(k - focus)),
                  transition: drag ? "none" : "left .35s cubic-bezier(.2,.8,.2,1), top .35s cubic-bezier(.2,.8,.2,1), width .35s, opacity .45s",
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
                  className="relative block overflow-hidden rounded-full"
                  style={{
                    width: d,
                    height: d,
                    padding: d * 0.07,
                    background: "repeating-radial-gradient(circle, rgba(255,255,255,.04) 0 0.6px, transparent 0.8px 2px), radial-gradient(circle, #16161b, #08080b)",
                    boxShadow: `0 8px 16px rgba(0,0,0,.65), 0 0 ${front ? 16 : 10}px ${tint(glow, front ? 0.6 : 0.3)}, inset 0 0 0 1px rgba(255,255,255,.12)`,
                  }}
                >
                  <span className="block h-full w-full overflow-hidden rounded-full">
                    {w.thumbUrl ? <img src={w.thumbUrl} alt="" className="h-full w-full object-cover" draggable={false} /> : <i className="block h-full w-full bg-slate-700" />}
                  </span>
                </span>
                {/* its shadow on the boards */}
                <i className="pointer-events-none -mt-[6%] block h-[10%] w-[70%] rounded-[50%] bg-black/45 blur-[3px]" />
                {/* client 2026-12-06 (M9): the title no wider than the record's own room on the pier (it shrinks, then an ellipsis) — no overlap with the next */}
                <span className="mt-1 block" style={{ width: d * 1.18 }}>
                  <FitText
                    text={w.title ?? ""}
                    max={Math.max(12, Math.min(15, d * 0.17))}
                    min={9.5}
                    className="text-center leading-tight text-white"
                    style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, letterSpacing: "0.04em", textShadow: `0 1px 3px #000, 0 0 8px #000, 0 0 12px ${tint(glow, 0.55)}`, opacity: front ? 1 : 0.85 }}
                    testId="island-record-title"
                  />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* header: ← back; the island's name (upright: centred over the island; landscape: in the panel) */}
      <div className="island-ui absolute top-0 left-0 z-30 flex items-center gap-2 px-3 pt-[max(12px,env(safe-area-inset-top))]" style={{ right: land ? undefined : 0 }} onPointerDown={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={q && from !== "player" ? () => radio.stop() : leave}
          aria-label={islandBackLabel(from, !!q).replace("← ", "")}
          className="inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-full border border-white/20 bg-black/45 px-4 text-[13px] backdrop-blur-sm active:scale-95"
          style={{ fontFamily: MAGIC_ROUND, fontWeight: 800, letterSpacing: "0.06em", boxShadow: `0 0 10px ${tint(glow, 0.25)}` }}
          data-testid="island-back"
        >
          {islandBackLabel(from, !!q)}
        </button>
        <span className="flex-1" />
        {heart && (
          <button
            type="button"
            onClick={heart.toggle}
            aria-label={heart.on ? "推しをはずす" : "推す"}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[17px]"
            style={{ color: heart.on ? "#ff7fb4" : "#fff", background: "rgba(255,255,255,.08)", border: `1px solid ${tint(glow, 0.55)}`, boxShadow: `0 0 12px ${tint(glow, heart.on ? 0.5 : 0.25)}`, backdropFilter: "blur(6px)" }}
            data-testid="island-heart"
            data-on={heart.on ? "1" : "0"}
          >
            {heart.on ? "♥" : "♡"}
          </button>
        )}
      </div>

      {/* upright: the island's name on its own line under ← (the back now says where it goes, so it needs the room) */}
      {!land && (
        <b
          className="island-ui pointer-events-none absolute inset-x-0 z-30 truncate px-4 text-center text-lg tracking-wide"
          style={{ top: "calc(max(12px, env(safe-area-inset-top)) + 46px)", fontFamily: MAGIC_SERIF, fontWeight: 800, textShadow: `0 2px 10px #000, 0 0 18px ${tint(glow, 0.7)}` }}
          data-testid="island-title"
        >
          <img src="/planets/icon-mercury.webp" alt="" aria-hidden draggable={false} className="inline-block h-[1.1em] w-[1.1em] shrink-0 rounded-full align-[-0.15em]" style={{ boxShadow: `0 0 8px ${glow}` }} data-testid="where-chip" data-planet="mercury" />{" "}
          {title}
        </b>
      )}
      {/* client 2026-12-05: the people on the home in a row (as the profile had it) — a tap opens their island */}
      {strip && strip.people.length > 1 && (
        <span
          className="island-ui pointer-events-none absolute z-30 px-4 text-[10px] text-white/70 transition-opacity duration-500"
          style={{ left: 0, top: `calc(max(12px, env(safe-area-inset-top)) + ${land ? 46 : 80}px)`, opacity: q ? 0 : 1, fontFamily: MAGIC_ROUND, fontWeight: 800, letterSpacing: "0.22em", textShadow: "0 1px 3px #000" }}
          data-testid="island-strip-heading"
        >
          ほかの島へ
        </span>
      )}
      {strip && strip.people.length > 1 && (
        <div
          className="island-ui absolute z-30 flex gap-2 overflow-x-auto px-3 pb-1 transition-opacity duration-500"
          style={{ left: 0, width: land ? areaW : size.w, top: `calc(max(12px, env(safe-area-inset-top)) + ${land ? 60 : 94}px)`, opacity: q ? 0 : 1, pointerEvents: q ? "none" : undefined, scrollbarWidth: "none", ...STRIP_FADE }}
          onPointerDown={(e) => e.stopPropagation()}
          data-testid="island-strip"
        >
          {strip.people.map((p) => (
            <button key={p.id} type="button" className={`flex w-[74px] shrink-0 flex-col items-center gap-0.5 ${p.rest ? "opacity-45" : ""}`} onClick={() => { if (p.id === personId) return; keepSong.current = true; strip.onPick(p.id); }} aria-current={p.id === personId} data-testid="island-strip-person">
              <span className="block h-11 w-11 overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,.07)", border: p.id === personId ? `2px solid ${glow}` : "1px solid rgba(255,255,255,.22)", boxShadow: p.id === personId ? `0 0 12px ${tint(glow, 0.6)}` : undefined }}>
                {p.figure ? <img src={p.figure} alt="" className="h-full w-full object-contain" draggable={false} /> : null}
              </span>
              {/* client 2026-12-06 (H10): the name on one line, shrinking to fit (MIKIE⭐︎DRILL, クロコパトラ) — never cut mid-word */}
              <FitText text={p.mine ? "じぶん" : p.name} max={11.5} min={9} className="w-full text-center leading-[1.2] text-white/90" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800, textShadow: "0 1px 3px #000" }} />
            </button>
          ))}
        </div>
      )}

      {/* client 2026-12-05: the person's other rooms (シアター・ラジオ局・図書館・ゲームセンター, trip order, only the ones with works) */}
      {!land && (
        <div
          className="island-ui absolute inset-x-0 z-30 flex justify-center px-3 transition-opacity duration-500"
          style={{ top: `calc(max(12px, env(safe-area-inset-top)) + ${strip && strip.people.length > 1 ? 166 : 80}px)`, opacity: q ? 0 : 1, pointerEvents: q ? "none" : undefined }}
          onPointerDown={(e) => e.stopPropagation()}
          data-testid="island-rooms"
        >
          <div className="flex flex-wrap items-center justify-center gap-2">
            <RoomButtons personId={personId} name={name} mine={mine} exclude={["mercury"]} className="flex flex-wrap justify-center gap-2" />
            {mine && onShow && <ShowPill glow={glow} onShow={onShow} />}
          </div>
        </div>
      )}

      {/* upright: the song playing — its title and the line being sung under the record, the controls at the bottom */}
      {!land && q && (
        <div className="pointer-events-none absolute inset-x-0 z-20 flex flex-col items-center gap-1.5 px-6" style={{ top: discBottom + 14, animation: "islandFade .5s .3s both" }}>
          <b className="max-w-full truncate text-xl" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, letterSpacing: "0.06em", textShadow: `0 2px 8px #000, 0 0 16px ${tint(glow, 0.6)}` }} data-testid="island-now">
            {r.song?.title || q.work.title}
          </b>
          {line ? (
            <span className="max-w-full truncate text-[15px]" style={{ fontFamily: MAGIC_SERIF, fontWeight: 700, color: "#fff", opacity: lineSoon ? 0.55 : 1, transition: "opacity .4s", textShadow: `0 0 12px ${glow}, 0 1px 6px #000` }} data-testid="island-line">
              {line}
            </span>
          ) : null}
        </div>
      )}
      {!land && q && (
        <div className="absolute inset-x-0 bottom-0 z-20 flex justify-center px-6 pt-14 pb-[max(14px,env(safe-area-inset-bottom))]" style={{ background: "linear-gradient(transparent, rgba(4,8,24,.78) 45%)", animation: "islandFade .5s .25s both" }}>
          <IslandControls playing={r.playing} color={glow} sec={r.sec} duration={r.duration} onPrev={() => radio.prev()} onToggle={() => radio.toggle()} onNext={() => radio.next()} onShip={() => radio.show()} />
        </div>
      )}

      {/* landscape: a glass panel on the right — the island's name, then the song playing or how to pick one */}
      {land && (
        <div
          className="island-ui absolute z-20 flex flex-col justify-center gap-3 rounded-3xl px-6 py-5"
          style={{ left: areaW + 4, right: 16, top: 16, bottom: 16, background: "linear-gradient(160deg, rgba(255,255,255,.09), rgba(255,255,255,.03))", border: `1px solid ${tint(glow, 0.35)}`, boxShadow: `0 0 30px ${tint(glow, 0.18)}, inset 0 0 24px rgba(255,255,255,.04)`, backdropFilter: "blur(14px)" }}
          onPointerDown={(e) => e.stopPropagation()}
          data-testid="island-panel"
        >
<div className="flex flex-col gap-3" style={{ zoom: panelK }} data-testid="island-panel-zoom">
          <b className="truncate text-lg tracking-wide" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, textShadow: `0 0 14px ${tint(glow, 0.6)}` }} data-testid="island-title">
            <img src="/planets/icon-mercury.webp" alt="" aria-hidden draggable={false} className="inline-block h-[1.1em] w-[1.1em] shrink-0 rounded-full align-[-0.15em]" style={{ boxShadow: `0 0 8px ${glow}` }} data-testid="where-chip" data-planet="mercury" />{" "}
            {title}
          </b>
          {q ? (
            <>
              <b className="truncate text-2xl" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, letterSpacing: "0.06em", textShadow: `0 2px 8px #000, 0 0 16px ${tint(glow, 0.6)}` }} data-testid="island-now">
                {r.song?.title || q.work.title}
              </b>
              <span className="min-h-[1.4em] truncate text-[15px]" style={{ fontFamily: MAGIC_SERIF, fontWeight: 700, opacity: lineSoon ? 0.55 : 1, transition: "opacity .4s", textShadow: `0 0 12px ${glow}, 0 1px 6px #000` }} data-testid="island-line">
                {line || " "}
              </span>
              <IslandControls playing={r.playing} color={glow} sec={r.sec} duration={r.duration} onPrev={() => radio.prev()} onToggle={() => radio.toggle()} onNext={() => radio.next()} onShip={() => radio.show()} />
            </>
          ) : (
            <>
              {/* client 2026-12-05: the idle panel full and intentional — the owner on their boat, their newest song big, all records */}
              <div className="flex items-center gap-3" data-testid="island-panel-owner">
                <span className="relative block h-14 w-14 shrink-0 overflow-hidden rounded-full" style={{ background: `radial-gradient(circle at 50% 70%, ${tint(glow, 0.45)}, rgba(255,255,255,.04) 70%)`, border: `1px solid ${tint(glow, 0.5)}`, boxShadow: `0 0 14px ${tint(glow, 0.35)}` }}>
                  <img src={mini.src} alt="" className="absolute inset-0 h-full w-full object-contain p-0.5" draggable={false} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] text-white/85" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800, letterSpacing: "0.14em" }}>
                    {mine ? "あなたの島" : name}
                  </span>
                  <span className="block truncate text-[12px] text-white/60" style={{ fontFamily: MAGIC_ROUND, fontWeight: 700, letterSpacing: "0.1em" }}>
                    {songs.length ? `${songs.length}曲のレコード` : "まだ曲がありません"}
                  </span>
                </span>
              </div>
              <div onPointerDown={(e) => e.stopPropagation()} data-testid="island-rooms">
                <div className="flex flex-wrap items-center gap-2">
                  <RoomButtons personId={personId} name={name} mine={mine} exclude={["mercury"]} className="flex flex-wrap gap-2" />
                  {mine && onShow && <ShowPill glow={glow} onShow={onShow} />}
                </div>
              </div>
              {songs.length > 0 && (
                <button type="button" className="flex items-center gap-4 rounded-2xl p-2 text-left" style={{ background: "rgba(255,255,255,.05)", border: `1px solid ${tint(glow, 0.28)}` }} onClick={() => (setFocus(songs.length - 1), play(songs.length - 1))} data-testid="island-panel-latest">
                  <span className="block h-[88px] w-[88px] shrink-0 rounded-full p-[6px]" style={{ background: "repeating-radial-gradient(circle, rgba(255,255,255,.05) 0 0.6px, transparent 0.8px 2px), radial-gradient(circle, #16161b, #08080b)", boxShadow: `0 6px 16px rgba(0,0,0,.6), 0 0 16px ${tint(glow, 0.45)}, inset 0 0 0 1px rgba(255,255,255,.12)` }}>
                    <span className="block h-full w-full overflow-hidden rounded-full">{songs[songs.length - 1].thumbUrl ? <img src={songs[songs.length - 1].thumbUrl!} alt="" className="h-full w-full object-cover" draggable={false} /> : null}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] text-white/65" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800, letterSpacing: "0.2em" }}>いちばん新しい曲</span>
                    <b className="mt-0.5 block truncate text-[19px]" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, letterSpacing: "0.05em", textShadow: `0 0 14px ${tint(glow, 0.6)}` }}>{songs[songs.length - 1].title}</b>
                    <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px]" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800, letterSpacing: "0.12em", background: "rgba(255,255,255,.08)", border: `1px solid ${tint(glow, 0.6)}`, boxShadow: `0 0 10px ${tint(glow, 0.3)}` }}>▶ 聴く</span>
                  </span>
                </button>
              )}
              {/* landscape: all the records (the pier's far end is cropped in landscape) */}
              {songs.length > 1 && (
                <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pt-1 pb-1" data-testid="island-panel-records">
                  {songs.map((w, k) => (
                    <button key={w.id} type="button" className="flex w-[84px] shrink-0 flex-col items-center gap-1.5" onClick={() => (setFocus(k), play(k))} data-testid="island-panel-record">
                      <span className="block h-[66px] w-[66px] rounded-full p-[5px]" style={{ background: "repeating-radial-gradient(circle, rgba(255,255,255,.05) 0 0.6px, transparent 0.8px 2px), radial-gradient(circle, #16161b, #08080b)", boxShadow: `0 6px 14px rgba(0,0,0,.6), 0 0 12px ${tint(glow, 0.35)}, inset 0 0 0 1px rgba(255,255,255,.12)` }}>
                        <span className="block h-full w-full overflow-hidden rounded-full">{w.thumbUrl ? <img src={w.thumbUrl} alt="" className="h-full w-full object-cover" draggable={false} /> : null}</span>
                      </span>
                      <span className="w-full truncate text-center text-[12px]" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, textShadow: `0 0 8px ${tint(glow, 0.5)}` }}>
                        {w.title}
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

      {songs.length > 1 && !q && !land && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-[max(14px,env(safe-area-inset-bottom))] text-center text-[11px] text-white/75"
          style={{ fontFamily: MAGIC_ROUND, fontWeight: 700, letterSpacing: "0.12em", textShadow: "0 1px 4px #000" }}
        >
          ← 左右にスワイプして曲をえらぶ →
        </div>
      )}
      {!songs.length && !land && (
        <div className="absolute inset-x-0 text-center text-sm [text-shadow:0_1px_6px_#000]" style={{ top: py(pierTop + 0.05), fontFamily: MAGIC_SERIF, fontWeight: 700 }}>
          まだ曲がありません
        </div>
      )}

      <style>{`
        @keyframes islandDrift { 0%,100% { transform: translateX(-3%) } 50% { transform: translateX(4%) } }
        @keyframes islandRise { from { transform: translateY(35%) scale(.55); opacity: 0 } to { transform: none; opacity: 1 } }
        @keyframes islandRipple { 0%,100% { transform: scaleY(-1) skewX(0deg) } 50% { transform: scaleY(-1) skewX(2deg) translateX(1%) } }
        @keyframes islandFade { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
        @keyframes islandArrive { 0% { transform: scale(.42) translateY(20%); opacity: 0; filter: blur(6px) brightness(.6) } 25% { opacity: 1 } 70% { transform: scale(.9) translateY(4%); filter: blur(1px) brightness(.9) } 100% { transform: none; opacity: 1; filter: none } }
        @keyframes islandDepart { from { transform: none; opacity: 1; filter: none } to { transform: scale(.45) translateY(16%); opacity: 0; filter: blur(5px) brightness(.6) } }
        @keyframes islandUiIn { from { opacity: 0 } to { opacity: 1 } }
        [data-testid="island-room"][data-phase="in"] > .island-ui { animation: islandUiIn .45s ${Math.round(ISLAND_ENTER_MS * 0.55)}ms both }
        [data-testid="island-room"][data-phase="out"] > .island-ui { opacity: 0; transition: opacity .2s }
        [data-testid="island-room"][data-phase="out"] { pointer-events: none }
        @media (prefers-reduced-motion: reduce) {
          [data-testid="island-area"] { animation-duration: .01s !important }
          [data-testid="island-room"] > .island-ui { animation: none !important }
        }
        ${SHIP_KEYFRAMES}
        ${CONTROL_KEYFRAMES}
      `}</style>
      {/* client 2026-12-06: the first two visits, how to go back — over the island's sky, under the rows at the top */}
      <div className="island-ui pointer-events-none absolute top-0 left-0 z-40" style={{ width: areaW, height: size.h }}>
        <GestureHint id={from === "player" ? "mercury-island-back-ship" : "mercury-island-back"} text={from === "player" ? "← で船にもどれるよ" : "← で海にもどれるよ"} {...(land ? { top: "calc(max(12px, env(safe-area-inset-top)) + 64px)", left: `${areaW / 2}px` } : { top: `calc(max(12px, env(safe-area-inset-top)) + ${q ? 80 : strip && strip.people.length > 1 ? 222 : 130}px)` })} times={2} delayMs={ISLAND_ENTER_MS} />
      </div>
      {/* 〔船で聴く〕: the full ship player over the island (its ← brings the island back; the song goes on) */}
      <MercuryPlayer />
    </div>
    </>,
    document.body,
  );
}

/** 〔ショー〕 on your own island (client 2026-12-07): Mercury's show of everyone's songs */
function ShowPill({ glow, onShow }: { glow: string; onShow: () => void }) {
  return <GlowPill label="ショー" color={glow} compact icon={<PillGlyph kind="record" size={18} />} onPress={onShow} testId="island-show" />;
}
