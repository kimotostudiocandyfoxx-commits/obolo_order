'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { JobView } from '@obolo/shared';
import { BowlFx, type BowlState } from '@/components/atelier/BowlFx';
import { CastClock, castPalette, clockPlace, type CastEntry } from '@/components/atelier/CastClock';
import { TEMPLE_PLATE } from '@/components/atelier/temple';
import { unwatch, watchJob, type Watched } from '@/lib/atelier/jobs';
import type { AtelierKind } from '@/lib/atelier/unlock';

/**
 * /lab/cast-clock — operator page (not linked from the app): the R18 long-magic wait as it is in {bati}'s temple talk —
 * the bowl's light and the arcane clock over it (components/atelier/CastClock.tsx + BowlFx.tsx), with no job running.
 * `?kind=art|song|video`, `?phase=start|mid|late|over|done`, `?n=3` (others orbiting as sigils), `?seq=1` plays
 * start → counting → もうすこし… → the done burst for each kind in turn (for recording).
 */

type Phase = 'start' | 'mid' | 'late' | 'over' | 'done';
const KINDS: AtelierKind[] = ['art', 'song', 'video'];
/** how far into the job (of a 6-minute estimate) each phase is */
const AT: Record<Exclude<Phase, 'done'>, number> = { start: 0.04, mid: 0.5, late: 0.93, over: 1.08 };
const TOTAL = 6 * 60_000;

function fakeJob(id: string, phase: Exclude<Phase, 'done'>, total = TOTAL): JobView {
  const now = Date.now();
  const start = now - AT[phase] * total;
  return { id, kind: 'demo', status: 'running', stage: null, result: null, errorCode: null, error: null, createdAt: new Date(start).toISOString(), startedAt: new Date(start).toISOString(), etaAt: new Date(start + total).toISOString(), late: phase === 'over' } as JobView;
}
function register(e: CastEntry, job: JobView) {
  watchJob({ jobId: e.jobId, what: 'art', card: { id: e.id } as Watched['card'], toast: false, words: '', since: Date.now() } as Watched, job);
  // only the view is wanted (the app's job host must not poll a lab job)
  unwatch(e.jobId);
}

/** after mounting only (it reads the address and the clock: nothing to render on the server) */
export default function CastClockLabPage() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready ? <CastClockLab /> : <main className="h-svh bg-[#070a22]" />;
}

function CastClockLab() {
  const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const seq = q.get('seq') === '1';
  const n = Math.max(1, Math.min(4, Number(q.get('n') ?? 1) || 1));
  const [kind, setKind] = useState<AtelierKind>((q.get('kind') as AtelierKind) || 'song');
  const [phase, setPhase] = useState<Phase>((q.get('phase') as Phase) || 'mid');
  const [tick, setTick] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 390, h: 844 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const on = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    on();
    const ro = new ResizeObserver(on);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // the sequence: each kind — start (2.5 s), counting (3 s), もうすこし… (2.5 s), done (2 s)
  useEffect(() => {
    if (!seq) return;
    const steps: [AtelierKind, Phase, number][] = KINDS.flatMap((k) => [[k, 'start', 2500], [k, 'mid', 3000], [k, 'over', 2500], [k, 'done', 2000]] as [AtelierKind, Phase, number][]);
    let i = 0;
    let t: number;
    const next = () => {
      const [k, p, ms] = steps[i % steps.length];
      setKind(k);
      setPhase(p);
      setTick((x) => x + 1);
      i++;
      t = window.setTimeout(next, ms);
    };
    next();
    return () => window.clearTimeout(t);
  }, [seq]);

  const list: CastEntry[] = useMemo(() => {
    const all: AtelierKind[] = [kind, ...KINDS.filter((k) => k !== kind), 'voice' as AtelierKind];
    return all.slice(0, n).map((k, i) => ({ id: `lab-${k}-${tick}-${i}`, kind: k, jobId: `lab-job-${k}-${tick}-${i}`, long: true }));
  }, [kind, n, tick]);
  // the views before the clock reads them
  useMemo(() => list.forEach((e, i) => register(e, fakeJob(e.jobId, phase === 'done' ? 'late' : i === 0 ? phase : 'start', TOTAL * (1 + i * 0.6)))), [list, phase]);

  // the plate as TalkScene draws it: object-cover, center 30%
  const { w, h } = size;
  const pw = Math.max(w, h * TEMPLE_PLATE.aspect);
  const ph = pw / TEMPLE_PLATE.aspect;
  const ox = (w - pw) / 2;
  const oy = (h - ph) * 0.3;
  const at = (u: number, v: number) => ({ x: ox + u * pw, y: oy + v * ph });
  const m = { w, h, top: 0, at, scale: pw };
  const g = clockPlace(m);
  const done = phase === 'done';
  const ending = done ? { key: `end-${tick}`, done: true, list } : null;
  const bowl: BowlState = done ? { rise: { key: `rise-${tick}`, kind } } : 'divine';

  return (
    <main ref={box} className="relative h-svh w-full overflow-hidden bg-[#070a22]" data-testid="cast-lab" data-phase={phase} data-kind={kind}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={TEMPLE_PLATE.src} alt="" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: 'center 30%' }} />
      <div className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(to bottom,rgba(7,11,36,.55) 0%,rgba(7,11,36,0) 22%,rgba(7,11,36,0) 62%,rgba(7,11,36,.7) 100%)' }} />
      <div className="absolute inset-0">
        <BowlFx state={bowl} at={at} scale={pw} reduced={false} tint={castPalette(kind)} />
      </div>
      <div className="absolute inset-0">
        <CastClock key={`${kind}-${tick}-${done ? 'd' : 'c'}`} list={list} ending={ending} reduced={false} hidden={false} cx={g.cx} cy={g.cy} size={g.size} />
      </div>
      {!seq && (
        <div className="absolute inset-x-0 bottom-3 flex flex-wrap justify-center gap-1.5 px-3 text-[12px]">
          {KINDS.map((k) => (
            <button key={k} onClick={() => (setKind(k), setTick((x) => x + 1))} className={`rounded-full border px-2.5 py-1 ${k === kind ? 'bg-white/80 text-black' : 'border-white/40 text-white'}`}>
              {k}
            </button>
          ))}
          {(['start', 'mid', 'late', 'over', 'done'] as Phase[]).map((p) => (
            <button key={p} onClick={() => (setPhase(p), setTick((x) => x + 1))} className={`rounded-full border px-2.5 py-1 ${p === phase ? 'bg-amber-200 text-black' : 'border-white/40 text-white'}`}>
              {p}
            </button>
          ))}
        </div>
      )}
    </main>
  );
}
