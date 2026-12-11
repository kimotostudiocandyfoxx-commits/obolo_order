'use client';

import { HALF_RHYTHM_WINDOW, halfRhythmChart, type HalfGameMode, type HalfGameView, type HalfRhythmNote } from '@obolo/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/** one stage: the member's song (no url: a silent stage on its tempo) and how long it is played */
export interface HalfRhythmStage {
  url: string | null;
  bpm: number;
  seconds: number;
  title: string;
}

/** how long a note takes from the top (or the right edge) to the line */
const TRAVEL = 1.7;

const WORLD_BG: Record<HalfGameView['world'], string> = {
  forest: 'radial-gradient(ellipse at 50% 120%,#3f7d3a 0%,#173a22 45%,#081a10 100%)',
  sea: 'radial-gradient(ellipse at 50% -10%,#3fb6e8 0%,#0d4a7d 40%,#031529 100%)',
  sky: 'linear-gradient(180deg,#7cc4ff 0%,#3a7fd6 55%,#f6c48e 100%)',
  space: 'radial-gradient(ellipse at 30% 20%,#3b2a7a 0%,#141036 45%,#05040f 100%)',
};

function Star({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M12 1.8l2.9 6.6 7.2.7-5.4 4.8 1.6 7.1L12 17.3 5.7 21l1.6-7.1L1.9 9.1l7.2-.7z" fill={color} stroke="rgba(255,255,255,.85)" strokeWidth="1" />
    </svg>
  );
}

/**
 * 半月編 H5 (HALF-S008): the member's own songs as an easy rhythm game — OUR game (M-R496: never written by a model).
 * The notes come from each song's BPM (shared halfRhythmChart); the song's own clock leads (its currentTime), the page
 * clock only when it cannot play. A miss never stops it: every stage plays to its end, then 「クリア」.
 * collect: stars fall in three lanes, tap the lane as one reaches the line; tap: rings, the same; jump: things come from
 * the right along the ground, tap to jump as one reaches the runner.
 */
export function HalfRhythm({ stages, mode, view, muted, onDone }: { stages: HalfRhythmStage[]; mode: HalfGameMode; view: Pick<HalfGameView, 'world' | 'colors' | 'title'>; muted?: boolean; onDone: (score: { hits: number; notes: number }) => void }) {
  const [k, setK] = useState(0);
  const [phase, setPhase] = useState<'ready' | 'play' | 'clear'>('ready');
  const [now, setNow] = useState(0);
  const [flash, setFlash] = useState<{ lane: number; ok: boolean; at: number } | null>(null);
  const [jumpAt, setJumpAt] = useState(-9);
  const audio = useRef<HTMLAudioElement | null>(null);
  const t0 = useRef(0);
  const raf = useRef(0);
  const hit = useRef<Set<number>>(new Set());
  const total = useRef({ hits: 0, notes: 0 });
  const stage = stages[k];
  const notes = useMemo<HalfRhythmNote[]>(() => (stage ? halfRhythmChart({ bpm: stage.bpm, seconds: stage.seconds, mode, seed: k + 1 }) : []), [stage, mode, k]);

  const clock = useCallback(() => {
    const a = audio.current;
    if (a && !a.paused && a.currentTime > 0) return a.currentTime;
    return (performance.now() - t0.current) / 1000;
  }, []);

  const stop = useCallback(() => {
    cancelAnimationFrame(raf.current);
    const a = audio.current;
    if (a) {
      a.pause();
      a.src = '';
    }
    audio.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  const start = () => {
    if (!stage) return;
    hit.current = new Set();
    t0.current = performance.now();
    if (stage.url && !muted) {
      const a = new Audio(stage.url);
      a.crossOrigin = 'anonymous';
      a.volume = 0.9;
      audio.current = a;
      void a.play().catch(() => {
        audio.current = null; // the page clock leads (no sound) — the game still plays
      });
    }
    setPhase('play');
    const tick = () => {
      const c = clock();
      setNow(c);
      if (c >= stage.seconds) {
        stop();
        total.current.notes += notes.length;
        total.current.hits += hit.current.size;
        setPhase('clear');
        return;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };

  const next = () => {
    if (k + 1 < stages.length) {
      setK(k + 1);
      setPhase('ready');
      setNow(0);
    } else onDone(total.current);
  };

  const tap = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== 'play') return;
    const c = clock();
    const r = e.currentTarget.getBoundingClientRect();
    const lane = mode === 'jump' ? 1 : Math.max(0, Math.min(2, Math.floor(((e.clientX - r.left) / r.width) * 3)));
    if (mode === 'jump') setJumpAt(c);
    let best = -1;
    let gap = HALF_RHYTHM_WINDOW;
    notes.forEach((n, j) => {
      if (n.lane !== lane || hit.current.has(j)) return;
      const d = Math.abs(n.t - c);
      if (d <= gap) {
        gap = d;
        best = j;
      }
    });
    if (best >= 0) hit.current.add(best);
    setFlash({ lane, ok: best >= 0, at: c });
  };

  const laneX = (lane: number) => `${(lane * 2 + 1) * (100 / 6)}%`;
  const seen = notes.map((n, j) => ({ n, j })).filter(({ n, j }) => !hit.current.has(j) && n.t - now < TRAVEL && now - n.t < 0.35);
  const accent = view.colors.accent;
  const good = view.colors.good;
  const jumping = mode === 'jump' && now - jumpAt < 0.5;
  const jumpY = jumping ? Math.sin(((now - jumpAt) / 0.5) * Math.PI) * 90 : 0;

  return (
    <div className="fixed inset-0 z-[62] select-none overflow-hidden text-white" style={{ background: WORLD_BG[view.world] }} data-testid="half-rhythm" data-stage={k + 1} data-phase={phase}>
      <div className="absolute inset-x-0 top-[calc(14px+env(safe-area-inset-top))] flex items-center justify-between px-4 text-[12px] tracking-[.12em] text-white/80">
        <span>
          {k + 1}面　{stage?.title ?? ''}
        </span>
        <span>{phase === 'play' ? `${Math.max(0, Math.ceil((stage?.seconds ?? 0) - now))}秒` : ''}</span>
      </div>
      <div className="absolute inset-0" onPointerDown={tap}>
        {mode !== 'jump' &&
          [0, 1, 2].map((l) => (
            <div key={l} className="absolute top-0 h-full w-px bg-white/15" style={{ left: laneX(l) }}>
              <span
                className="absolute left-1/2 top-[78%] h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-colors duration-150"
                style={{ borderColor: flash && flash.lane === l && now - flash.at < 0.2 ? (flash.ok ? good : 'rgba(255,255,255,.35)') : 'rgba(255,255,255,.45)', boxShadow: flash && flash.lane === l && flash.ok && now - flash.at < 0.2 ? `0 0 24px ${good}` : 'none' }}
              />
            </div>
          ))}
        {mode !== 'jump' &&
          seen.map(({ n, j }) => {
            const y = 78 - ((n.t - now) / TRAVEL) * 78;
            return (
              <span key={j} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: laneX(n.lane), top: `${y}%` }}>
                {mode === 'collect' ? <Star size={40} color={accent} /> : <span className="block h-10 w-10 rounded-full border-4" style={{ borderColor: accent, boxShadow: `0 0 14px ${accent}` }} />}
              </span>
            );
          })}
        {mode === 'jump' && (
          <>
            <div className="absolute inset-x-0 top-[74%] h-[2px] bg-white/40" />
            <span className="absolute left-[18%] top-[74%] block h-12 w-9 -translate-x-1/2 -translate-y-full rounded-t-full" style={{ background: good, transform: `translate(-50%, calc(-100% - ${jumpY}px))`, boxShadow: `0 0 18px ${good}` }} />
            {seen.map(({ n, j }) => {
              const x = 18 + ((n.t - now) / TRAVEL) * 82;
              return <span key={j} className="absolute top-[74%] block h-8 w-8 -translate-x-1/2 -translate-y-full rotate-45 rounded-md" style={{ left: `${x}%`, background: accent }} />;
            })}
          </>
        )}
      </div>
      {phase !== 'play' && (
        <div className="absolute inset-0 grid place-items-center bg-black/35">
          <div className="text-center">
            <p className="text-[13px] tracking-[.2em] text-white/80">{phase === 'ready' ? `${k + 1}面` : 'クリア'}</p>
            <p className="mt-2 text-[22px] font-bold tracking-[.06em]" style={{ textShadow: `0 0 18px ${accent}` }}>
              {phase === 'ready' ? view.title : `${hit.current.size} / ${notes.length}`}
            </p>
            <button type="button" onClick={phase === 'ready' ? start : next} className="mt-6 rounded-full px-8 py-3 text-[15px] font-bold text-slate-900" style={{ background: good }} data-testid="half-rhythm-go">
              {phase === 'ready' ? 'スタート' : k + 1 < stages.length ? 'つぎの面へ' : 'おわる'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
