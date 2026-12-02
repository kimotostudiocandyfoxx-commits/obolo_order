'use client';

import { useEffect, useRef, useState } from 'react';
import { audioCtx, masterBus } from '@/lib/onboarding/audio';
import { cutLook, endAt, endFade, holdAt, mvFrame, mvImage, skipTo, subtitleAt, type MvData } from '@/lib/onboarding/mv';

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
 */
export function MvPlayer({ mv, muted, onHold, onEnd, silent = false }: { mv: MvData; muted: boolean; onHold: () => void; onEnd: () => void; /** resumed after the MV: only the last picture, no song */ silent?: boolean }) {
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
    // the song did not come in time: the pictures go on without it
    const giveUp = setTimeout(() => {
      if (!buf && !cancelled) {
        cancelled = true;
        pageClock();
      }
    }, 9000);
    void (async () => {
      try {
        const data = await (await fetch(mv.src)).arrayBuffer();
        const decoded = await c.decodeAudioData(data);
        if (cancelled) return;
        clearTimeout(giveUp);
        buf = decoded;
        const g = c.createGain();
        g.gain.value = 0;
        g.connect(masterBus(c));
        gain.current = g;
        if (c.state === 'suspended') void c.resume().catch(() => undefined);
        play(0);
        seekRef.current = (to) => play(to);
        setStarted(true);
        raf = requestAnimationFrame(tick);
      } catch {
        if (!cancelled) {
          cancelled = true;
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
      {!holding && !(mv.end != null && t >= mv.end) && (
        <button
          onClick={() => seekRef.current(skipTo(mv))}
          className="absolute bottom-[calc(28px+env(safe-area-inset-bottom))] right-4 z-[2] rounded-full border border-white/30 bg-black/40 px-4 py-1.5 text-xs tracking-[0.3em] text-white/80 backdrop-blur"
          style={{ fontFamily: '"Shippori Mincho", serif' }}
        >
          スキップ
        </button>
      )}
    </div>
  );
}
