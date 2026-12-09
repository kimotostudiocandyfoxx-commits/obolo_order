'use client';

import { useEffect, useMemo, useState } from 'react';
import type { JobView } from '@obolo/shared';
import { BowlFx, type BowlState } from '@/components/atelier/BowlFx';
import { CastClock, castPalette, clockPlace, type CastEntry } from '@/components/atelier/CastClock';
import { TEMPLE_PLATE } from '@/components/atelier/temple';
import { WaitActProps, waitActBody } from '@/components/atelier/WaitActs';
import { TalkScene, type TalkPerson } from '@/components/talk/TalkScene';
import { unwatch, watchJob, type Watched } from '@/lib/atelier/jobs';
import type { AtelierKind } from '@/lib/atelier/unlock';
import { previewStrength, waitPush, type WaitAct } from '@/lib/atelier/waitShow';
import { castLook } from '@/lib/talk/demoLooks';
import { BATI_COLOR, SELF_COLOR } from '@/lib/talk/looks';

/**
 * /lab/cast-clock — operator page (not linked from the app): the long-magic wait in {bati}'s temple talk as the app draws
 * it (TalkScene + BowlFx + CastClock + WaitActs, client 2026-12-09 v2), with no job running.
 * `?kind=art|song|video`, `?phase=start|mid|late|over|done`, `?act=cast|dance|dumbbell|brush|conduct|crank`, `?n=3`
 * (others orbiting as sigils), `?push=0` (no camera lean), `?seq=1` plays each kind through its acts, the shape on the
 * water and the done burst (for recording).
 */

type Phase = 'start' | 'mid' | 'late' | 'over' | 'done';
const KINDS: AtelierKind[] = ['art', 'song', 'video'];
const OWN: Record<string, WaitAct> = { art: 'brush', song: 'conduct', video: 'crank' };
/** how far into the job (of a 6-minute estimate) each phase is */
const AT: Record<Exclude<Phase, 'done'>, number> = { start: 0.04, mid: 0.55, late: 0.8, over: 1.08 };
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
  const q = new URLSearchParams(window.location.search);
  const seq = q.get('seq') === '1';
  const n = Math.max(1, Math.min(4, Number(q.get('n') ?? 1) || 1));
  const noPush = q.get('push') === '0';
  const [kind, setKind] = useState<AtelierKind>((q.get('kind') as AtelierKind) || 'song');
  const [phase, setPhase] = useState<Phase>((q.get('phase') as Phase) || 'mid');
  const [act, setAct] = useState<WaitAct>((q.get('act') as WaitAct) || 'cast');
  const [tick, setTick] = useState(0);

  // the sequence: each kind — start + cast (3 s), its own act (3.5 s), dumbbells (3 s), the shape on the water + dance
  // (3.5 s), もうすこし… (2 s), done (2.6 s)
  useEffect(() => {
    if (!seq) return;
    const steps: [AtelierKind, Phase, WaitAct, number][] = KINDS.flatMap((k) => [
      [k, 'start', 'cast', 3000],
      [k, 'mid', OWN[k], 3500],
      [k, 'mid', 'dumbbell', 3000],
      [k, 'late', 'dance', 3500],
      [k, 'over', 'cast', 2000],
      [k, 'done', 'cast', 2600],
    ] as [AtelierKind, Phase, WaitAct, number][]);
    let i = 0;
    let t: number;
    const next = () => {
      const [k, p, a, ms] = steps[i % steps.length];
      setKind(k);
      setPhase((old) => (old === p && p !== 'done' ? old : p));
      setAct(a);
      if (p === 'start' || p === 'done') setTick((x) => x + 1);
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
  useMemo(() => list.forEach((e, i) => register(e, fakeJob(e.jobId, phase === 'done' ? 'late' : i === 0 ? phase : 'start', TOTAL * (1 + i * 0.6)))), [list, phase]);

  const done = phase === 'done';
  const ending = done ? { key: `end-${tick}`, done: true, list } : null;
  const bowl: BowlState = done ? { rise: { key: `rise-${tick}`, kind } } : 'divine';
  const fill = done ? 1 : AT[phase];
  const reduced = false;
  const people: TalkPerson[] = [
    { id: 'bati', name: 'バティ', look: castLook('bati'), color: BATI_COLOR },
    { id: 'me', name: 'ユキ', look: castLook('user'), color: SELF_COLOR, self: true, views: { back: '/talk/user/back.webp' } },
  ];
  const w = window.innerWidth;
  const h = window.innerHeight;

  return (
    <main className="relative flex h-svh w-full flex-col overflow-hidden bg-[#070a22]" data-testid="cast-lab" data-phase={phase} data-kind={kind} data-act={act}>
      <TalkScene
        people={people}
        items={[]}
        framing="ots"
        log
        place={TEMPLE_PLATE.src}
        placeAspect={TEMPLE_PLATE.aspect}
        placeFx={(m) => <BowlFx state={bowl} at={m.at} scale={m.scale} reduced={reduced} tint={castPalette(kind)} kind={kind} preview={done ? 0 : previewStrength(fill)} />}
        stage={(m) => {
          const g = clockPlace(m);
          return { top: g.top, node: <CastClock key={`${kind}-${tick}-${done ? 'd' : 'c'}`} list={list} ending={ending} reduced={reduced} hidden={false} cx={g.cx} cy={g.cy} size={g.size} /> };
        }}
        waitAct={!done ? { who: 'bati', key: act, node: <WaitActProps act={act} color={BATI_COLOR} reduced={reduced} />, body: waitActBody(act, reduced) } : null}
        placePush={!done && !noPush ? { k: waitPush(w, h, reduced), u: TEMPLE_PLATE.bowl.u, v: TEMPLE_PLATE.bowl.v } : null}
        otsAt={0.21}
        otsStand={TEMPLE_PLATE.bati}
        bar={{ title: 'バティ' }}
      />
      {!seq && (
        <div className="absolute inset-x-0 bottom-3 z-[40] flex flex-wrap justify-center gap-1.5 px-3 text-[12px]">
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
          {(['cast', 'dance', 'dumbbell', 'brush', 'conduct', 'crank'] as WaitAct[]).map((a) => (
            <button key={a} onClick={() => setAct(a)} className={`rounded-full border px-2.5 py-1 ${a === act ? 'bg-sky-200 text-black' : 'border-white/40 text-white'}`}>
              {a}
            </button>
          ))}
        </div>
      )}
    </main>
  );
}
