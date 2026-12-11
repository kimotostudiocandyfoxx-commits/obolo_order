'use client';

import { useEffect, useRef, useState } from 'react';
import { audioCtx, masterBus } from '@/lib/onboarding/audio';
import type { MvHands, MvPose } from '@obolo/shared';
import { cutLook, endAt, endFade, holdAt, mvFrame, mvImage, overlaysAt, rollCardAt, skipTo, subtitleAt, type MvData, type MvPoseSet } from '@/lib/onboarding/mv';

/** the song's level under the story's lines once the last picture holds (KIMORIN talks over the outro) */
const OUTRO_LEVEL = 0.35;

/**
 * A story MV as painted still cuts (M-R358; the `mv` step, lib/onboarding/mv): the song plays on the story's unlocked
 * audio context and the pictures follow the song's own clock (AudioContext.currentTime, never timers) — Ken Burns zoom
 * per cut, cross-fades, a white flash and a shake where the cut list marks them, the subtitles as film telops at the
 * bottom. Until the `hold` cut it covers the screen with a small 〔スキップ〕 (a tap elsewhere does nothing, so it is not
 * skipped by accident; the skip jumps to the hold, the outro still plays). From the hold it sinks behind the story's
 * lines (onHold: the story goes on) and the song plays out under them, a little lower; onEnd when it has ended. Unmounted
 * early (the day ends, a skip of the day), the song fades out quickly.
 *
 * No sound (no audio context, or the song did not load): the pictures run on the page clock alone.
 * M-R395 (client 2026-12-02): an MV with an `end` stops there — the picture goes to black and the song fades out together
 * (`fadeOut`), and once faded the MV is over (onHold and onEnd); 〔スキップ〕 jumps to the start of that fade.
 *
 * M-R398 (client 2026-12-02): an MV with a `video` (the finished Saturn MV) shows that video instead of the cuts — muted,
 * kept on the song's clock (`src` is its music alone) — and draws over it the user's and the inviter's cut-outs (`poses`;
 * none yet or failed: the video alone) and the subtitles and member cards in the MV's own look (MvVideoFrame).
 */
/**
 * client 2026-12-11 (iPad: the rocket's film had no sound): an MV's song, fetched and decoded once and kept — warmed up
 * steps ahead (StoryPlayer's look-ahead calls this), so the player has it at once instead of racing a 9 s give-up on a
 * slow first download. A failed load is forgotten, so the next try fetches again.
 */
const songs = new Map<string, Promise<AudioBuffer>>();
export function loadMvSong(src: string): Promise<AudioBuffer> | null {
  const c = audioCtx();
  if (!c) return null;
  let p = songs.get(src);
  if (!p) {
    p = fetch(src)
      .then((r) => {
        if (!r.ok) throw new Error(`mv song ${r.status}`);
        return r.arrayBuffer();
      })
      .then((data) => c.decodeAudioData(data));
    p.catch(() => songs.delete(src));
    songs.set(src, p);
  }
  return p;
}

export function MvPlayer({
  mv,
  muted,
  onHold,
  onEnd,
  silent = false,
  poses,
  hands,
}: {
  mv: MvData;
  muted: boolean;
  onHold: () => void;
  onEnd: () => void;
  /** resumed after the MV: only the last picture, no song */
  silent?: boolean;
  /** M-R398: the cut-outs of the user and of the inviter (a video MV's overlays) */
  poses?: { user?: MvPoseSet | null; inviter?: MvPoseSet | null };
  /** client 2026-12-03: where their hands are in those cut-outs (an overlay marked `hold` holds its pompoms there) */
  hands?: MvHandSets;
}) {
  const hold = holdAt(mv);
  const over = endAt(mv);
  const [t, setT] = useState(silent ? mv.duration : 0);
  const [started, setStarted] = useState(silent);
  const clock = useRef<() => number>(() => (silent ? mv.duration : 0));
  const seekRef = useRef<(to: number) => void>(() => undefined);
  const gain = useRef<GainNode | null>(null);
  const cb = useRef({ onHold, onEnd });
  cb.current = { onHold, onEnd };
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const told = useRef({ hold: silent, end: silent });

  useEffect(() => {
    for (const c of mv.cuts) new Image().src = mvImage(mv, c.image);
    if (silent) return;
    const c = audioCtx();
    let cancelled = false;
    let raf = 0;
    let node: AudioBufferSourceNode | null = null;
    let buf: AudioBuffer | null = null;
    let at = 0;
    // M-R395: an MV that stops at its `end` fades the song out with the picture (never down to the outro's level)
    const level = (time: number) => (mutedRef.current ? 0 : mv.end != null ? 1 - endFade(mv, time) : time >= hold ? OUTRO_LEVEL : 1);
    const tick = () => {
      const now = clock.current();
      setT(now);
      if (mv.end != null && gain.current && c && now >= mv.end && !told.current.end) gain.current.gain.setTargetAtTime(level(now), c.currentTime, 0.05);
      if (!told.current.hold && now >= hold) {
        told.current.hold = true;
        if (gain.current && c) gain.current.gain.setTargetAtTime(level(now), c.currentTime, 0.6);
        cb.current.onHold();
      }
      if (!told.current.end && now >= Math.min(over, buf ? buf.duration : mv.duration)) {
        told.current.end = true;
        cb.current.onEnd();
      }
      if (!told.current.end) raf = requestAnimationFrame(tick);
    };
    // the page clock, when there is no sound
    const pageClock = (from = 0) => {
      const t0 = performance.now() - from * 1000;
      clock.current = () => (performance.now() - t0) / 1000;
      seekRef.current = (to) => pageClock(to);
      setStarted(true);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
    };
    const play = (offset: number) => {
      if (!c || !buf || !gain.current) return;
      try {
        node?.stop();
      } catch {
        /* not started */
      }
      const n = c.createBufferSource();
      n.buffer = buf;
      n.connect(gain.current);
      n.onended = () => {
        // the song's own end (not a seek's stop): the clock reads past the end, the outro is over
        if (node === n && !told.current.end) clock.current = () => (buf?.duration ?? mv.duration) + 1;
      };
      at = c.currentTime - offset;
      n.start(0, Math.min(offset, buf.duration - 0.05));
      node = n;
      clock.current = () => c.currentTime - at;
      gain.current.gain.setTargetAtTime(level(offset), c.currentTime, 0.05);
    };
    if (!c) {
      pageClock();
      return () => cancelAnimationFrame(raf);
    }
    // the song did not come in time: the pictures go on by the page clock, and the song joins them there when it comes
    // (client 2026-12-11: before, a song later than 9 s was thrown away and the whole film played silent)
    let late = false;
    const giveUp = setTimeout(() => {
      if (!buf && !cancelled) {
        late = true;
        pageClock();
      }
    }, 9000);
    void (async () => {
      try {
        const decoded = await loadMvSong(mv.src)!;
        if (cancelled) return;
        clearTimeout(giveUp);
        buf = decoded;
        const g = c.createGain();
        g.gain.value = 0;
        g.connect(masterBus(c));
        gain.current = g;
        if (c.state !== 'running') void c.resume().catch(() => undefined);
        const from = late ? clock.current() : 0;
        if (from >= decoded.duration - 0.5) return;
        cancelAnimationFrame(raf);
        play(from);
        seekRef.current = (to) => play(to);
        setStarted(true);
        raf = requestAnimationFrame(tick);
      } catch {
        if (!cancelled && !late) {
          late = true;
          clearTimeout(giveUp);
          pageClock();
        }
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(giveUp);
      cancelAnimationFrame(raf);
      // gone before the song ended (the next picture, the day ends or is skipped): a fade, no click
      const g = gain.current;
      if (g && node) {
        // client 2026-11-30: the outro fades out under the next picture (about 2 s), not cut
        g.gain.setTargetAtTime(0, c.currentTime, 0.6);
        try {
          node.stop(c.currentTime + 3.5);
        } catch {
          /* already stopped */
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mv, silent]);

  useEffect(() => {
    const c = audioCtx();
    if (gain.current && c) gain.current.gain.setTargetAtTime(muted ? 0 : mv.end != null ? 1 - endFade(mv, clock.current()) : clock.current() >= hold ? OUTRO_LEVEL : 1, c.currentTime, 0.05);
  }, [muted, hold, mv]);

  // for the review screenshots and the story test page: jump the song to a second (window.__oboloMvSeek(19.2))
  useEffect(() => {
    const w = window as unknown as { __oboloMvSeek?: (to: number) => void };
    w.__oboloMvSeek = (to) => seekRef.current(to);
    return () => {
      delete w.__oboloMvSeek;
    };
  }, []);

  const holding = t >= hold;
  const skipButton = !holding && !(mv.end != null && t >= mv.end) && !(mv.skip != null && t >= mv.skip) && (
    <button
      onClick={() => seekRef.current(skipTo(mv))}
      className="absolute bottom-[calc(28px+env(safe-area-inset-bottom))] right-4 z-[2] rounded-full border border-white/30 bg-black/40 px-4 py-1.5 text-xs tracking-[0.3em] text-white/80 backdrop-blur"
      style={{ fontFamily: '"Shippori Mincho", serif' }}
    >
      スキップ
    </button>
  );
  if (mv.video) {
    return (
      <div
        className={`absolute inset-0 overflow-hidden bg-black ${holding ? 'pointer-events-none z-[3]' : 'z-[14]'}`}
        data-testid="mv-player"
        data-mv-video={mv.id}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {!silent && <MvVideoFrame mv={mv} t={t} started={started} poses={poses} hands={hands} />}
        {skipButton}
      </div>
    );
  }
  const f = mvFrame(mv, started ? t : 0);
  const sub = started && !holding ? subtitleAt(mv, t) : null;
  const layer = (k: number, alpha: number) => {
    const look = cutLook(mv, k, t);
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        key={k}
        src={mvImage(mv, mv.cuts[k].image)}
        alt=""
        draggable={false}
        className="absolute inset-0 h-full w-full object-cover"
        style={{ opacity: alpha, transform: `translate(${look.dx}%, ${look.dy}%) scale(${look.scale})`, transformOrigin: '50% 50%', willChange: 'transform, opacity' }}
      />
    );
  };
  return (
    <div
      className={`absolute inset-0 overflow-hidden bg-black ${holding ? 'pointer-events-none z-[3]' : 'z-[14]'}`}
      data-testid="mv-player"
      data-mv-cut={f.cut}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {started && f.under !== null && layer(f.under, 1)}
      {started && layer(f.cut, f.cut === 0 ? 1 : f.alpha)}
      <div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: started ? Math.max(f.black, endFade(mv, t)) : 1 }} aria-hidden />
      {f.flash > 0 && <div className="pointer-events-none absolute inset-0 bg-white" style={{ opacity: f.flash }} aria-hidden />}
      {sub && (
        <p
          className="pointer-events-none absolute inset-x-4 bottom-[calc(13vh+env(safe-area-inset-bottom))] text-center text-[clamp(17px,5vw,24px)] font-bold leading-snug tracking-[0.12em] text-white"
          style={{
            opacity: sub.opacity,
            fontFamily: '"Shippori Mincho", serif',
            // a thin soft shadow only (client 2026-11-29: the black outline was too heavy to read)
            textShadow: '0 1px 2px rgba(0,0,0,0.8), 0 0 6px rgba(0,0,0,0.45)',
          }}
        >
          {sub.text}
        </p>
      )}
      {skipButton}
    </div>
  );
}

/** M-R398: the frame of a video MV (720x1280) on the screen: covering a phone-shaped screen, contained in a wide one */
interface Box {
  W: number;
  H: number;
  w: number;
  h: number;
  left: number;
  top: number;
}
const FRAME_W = 720;

const FRAME_H = 1280;
const ROUNDED = '"M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", sans-serif';
const DELA = '"Dela Gothic One", "M PLUS Rounded 1c", sans-serif';

/**
 * M-R398: the finished MV video (muted, kept within a quarter second of the song's clock: seeked when it drifts, at most
 * once a second so a slow network is not made slower), the cut-outs over it where the spec places them (they move with
 * each cut's camera, lib/onboarding/mv overlayPlace), then the subtitles (M PLUS Rounded 1c ExtraBold, white with a
 * dark navy edge and a soft shadow, centred at 88.5% of the frame's height) and the Sushimon's member cards (Dela Gothic
 * One on a slanted navy bar sliding in from the left, the number on the card's colour). Positioned elements, not a
 * canvas: the cut-outs are plain <img>s, the type stays sharp at any size.
 */
/** client 2026-12-03: the pink pompom held in the hands in 「土星が大好き」 (design/saturn-talk-art-queue.json 'pompom', cut out) */
const MV_POMPOM = '/story/mv/pompom.webp';
/** a pompom's height, as a share of the figure's (about a head) */
const POMPOM_SIZE = 0.26;
export type MvHandSets = { user?: Partial<Record<MvPose, MvHands>> | null; inviter?: Partial<Record<MvPose, MvHands>> | null };

function MvVideoFrame({ mv, t, started, poses, hands }: { mv: MvData; t: number; started: boolean; poses?: { user?: MvPoseSet | null; inviter?: MvPoseSet | null }; hands?: MvHandSets }) {
  const wrap = useRef<HTMLDivElement | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const lastSeek = useRef(-10);
  const [box, setBox] = useState<Box | null>(null);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const fit = () => {
      const W = el.clientWidth;
      const H = el.clientHeight;
      if (!W || !H) return;
      // client 2026-12-11 (iPad: 「画面のサイズがiPadに対応しない」): a phone (taller than 3:5) is covered — only the frame's
      // sides go; anything squarer (an iPad upright or sideways, a computer) shows the whole frame, its edges fading into
      // the dark around it, so neither the top's sky nor the bottom's subtitles are cut off
      const s = W / H <= 0.6 ? Math.max(W / FRAME_W, H / FRAME_H) : Math.min(W / FRAME_W, H / FRAME_H);
      const w = FRAME_W * s;
      const h = FRAME_H * s;
      setBox({ W, H, w, h, left: (W - w) / 2, top: (H - h) / 2 });
    };
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);
  // the cut-outs into the cache before their cuts come
  useEffect(() => {
    for (const set of [poses?.user, poses?.inviter]) for (const src of Object.values(set ?? {})) if (src) new Image().src = src;
    new Image().src = MV_POMPOM;
  }, [poses]);
  // the video follows the song's clock
  useEffect(() => {
    const v = video.current;
    if (!v || !started) return;
    if (t >= mv.duration - 0.04) {
      v.pause();
      return;
    }
    const now = performance.now() / 1000;
    if (v.readyState >= 1 && Math.abs(v.currentTime - t) > 0.25 && now - lastSeek.current > 1) {
      lastSeek.current = now;
      try {
        v.currentTime = t;
      } catch {
        /* not seekable yet */
      }
    }
    if (v.paused && !v.ended) void v.play().catch(() => undefined);
  }, [t, started, mv.duration]);

  const sub = started ? subtitleAt(mv, t) : null;
  const card = started ? rollCardAt(mv, t) : null;
  const cutouts = started && poses ? overlaysAt(mv, t, poses) : [];
  // the part of the frame on screen (a phone crops the frame's sides)
  const visLeft = box ? Math.max(0, box.left) : 0;
  const visW = box ? Math.min(box.W, box.w) : 0;
  const subSize = sub && box ? Math.min(box.w * 0.062, ((visW - 32) * 0.96) / Math.max(1, ...sub.text.split('\n').map((l) => l.length))) : 0;
  return (
    <div ref={wrap} className="pointer-events-none absolute inset-0">
      <style>{'@keyframes mvPompom{from{rotate:-9deg;scale:1}to{rotate:9deg;scale:1.08}}'}</style>
      {box && (
        <div
          className="absolute"
          style={{
            left: box.left,
            top: box.top,
            width: box.w,
            height: box.h,
            // a contained frame (a squarer screen) melts into the dark at its sides instead of a hard edge
            ...(box.w < box.W - 2
              ? { WebkitMaskImage: 'linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent)', maskImage: 'linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent)' }
              : {}),
          }}
        >
          <video ref={video} src={mv.video} muted playsInline preload="auto" disablePictureInPicture className="absolute inset-0 h-full w-full object-fill" data-testid="mv-video" />
          {cutouts.map((c, k) => {
            const held = c.o.hold === 'pompom' ? hands?.[c.o.who]?.[c.o.pose] : undefined;
            return (
              // the cut-out in a box its own size, so a hand found at (x, y) of the picture is at (x, y) of the box
              <div
                key={`${c.o.t0}-${c.o.who}-${k}`}
                className="absolute"
                data-mv-overlay={`${c.o.who}-${c.o.pose}`}
                style={{ left: `${c.x * 100}%`, top: `${(c.bottom - c.height) * 100}%`, height: `${c.height * 100}%`, transform: 'translateX(-50%)' }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.src} alt="" draggable={false} className="block h-full w-auto max-w-none" />
                {held &&
                  (['l', 'r'] as const).map((side) =>
                    held[side] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={side}
                        src={MV_POMPOM}
                        alt=""
                        draggable={false}
                        className="absolute"
                        data-mv-pompom={side}
                        style={{ left: `${held[side]![0] * 100}%`, top: `${held[side]![1] * 100}%`, height: `${POMPOM_SIZE * 100}%`, width: 'auto', maxWidth: 'none', transform: 'translate(-50%,-50%)', animation: `mvPompom .42s ease-in-out ${side === 'l' ? 0 : 0.21}s infinite alternate` }}
                      />
                    ) : null,
                  )}
              </div>
            );
          })}
        </div>
      )}
      <div className="absolute inset-0 bg-black" style={{ opacity: started ? 0 : 1 }} aria-hidden />
      {box && sub && (
        <p
          className="absolute whitespace-pre text-center text-white"
          data-testid="mv-subtitle"
          style={{
            left: visLeft + 16,
            width: visW - 32,
            top: box.top + box.h * 0.885,
            transform: 'translateY(-50%)',
            opacity: sub.opacity,
            fontFamily: ROUNDED,
            fontWeight: 800,
            fontSize: subSize,
            lineHeight: 1.25,
            letterSpacing: '0.02em',
            // the edge outside the letters (paint-order): 10% of the size on each side
            WebkitTextStroke: `${(subSize * 0.2).toFixed(1)}px rgb(20,20,30)`,
            paintOrder: 'stroke fill',
            filter: 'drop-shadow(0 0 4px rgba(0,0,0,0.6))',
          }}
        >
          {sub.text}
        </p>
      )}
      {box && card && <RollCard box={box} visLeft={visLeft} visW={visW} {...card} />}
    </div>
  );
}

/** M-R398: one Sushimon's member card (spec roll_card_style) */
function RollCard({ box, visLeft, visW, card, slide, opacity }: { box: Box; visLeft: number; visW: number } & NonNullable<ReturnType<typeof rollCardAt>>) {
  const h = box.h * 0.075;
  const [r, g, b] = card.color;
  return (
    <div
      className="absolute flex items-stretch overflow-hidden"
      data-testid="mv-rollcard"
      style={{
        left: visLeft,
        top: box.top + box.h * 0.875,
        width: visW * 0.86,
        height: h,
        opacity,
        transform: `translateX(${(-(1 - slide) * 105).toFixed(2)}%)`,
        background: 'rgba(12,16,32,0.9)',
        clipPath: `polygon(0 0, 100% 0, calc(100% - ${h * 0.45}px) 100%, 0 100%)`,
      }}
    >
      <div className="flex shrink-0 items-center justify-center" style={{ width: h * 1.3, background: `rgb(${r},${g},${b})`, clipPath: `polygon(0 0, 100% 0, calc(100% - ${h * 0.3}px) 100%, 0 100%)` }}>
        <span style={{ fontFamily: DELA, fontSize: h * 0.5, color: 'rgb(12,16,32)', paddingRight: h * 0.15 }}>{card.num}</span>
      </div>
      <div className="flex min-w-0 flex-col justify-center" style={{ paddingLeft: h * 0.28 }}>
        <span className="truncate text-white" style={{ fontFamily: DELA, fontSize: h * 0.44, lineHeight: 1.05 }}>
          {card.name}
        </span>
        <span className="truncate" style={{ fontFamily: DELA, fontSize: h * 0.2, lineHeight: 1.2, letterSpacing: '0.18em', color: `rgb(${r},${g},${b})` }}>
          {card.en}
        </span>
      </div>
    </div>
  );
}
