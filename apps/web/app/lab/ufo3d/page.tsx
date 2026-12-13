'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Ufo3d, type UfoPose } from '@/components/player/Ufo3d';
import { MARS_LOOP_GRADE, MARS_LOOP_LEVELS, MARS_LOOP_RATE } from '@/lib/player/marsFilm';

/**
 * client 2026-12-12 — 火星のUFOを本物の3Dに (test): the same painted loop twice, side by side — left the UFOs as they are
 * now (flat pictures), right the 3D models (Hunyuan 3D 3.1 via Runware, drawn by components/player/Ufo3d). A traffic UFO
 * flies by (comes from far, swings past, turns its side to you), your own UFO rides at the bottom (seen from behind,
 * steering). /lab/ufo3d?level=low|mid|high, &one=3d|flat for one full panel, &tint=#rrggbb for the member's colour.
 */
const DIR = '/planets/mars-film/ufo3d';
const FLAT_TRAFFIC = '/planets/mars-show/disc-a.webp';
const FLAT_OWN = '/planets/mars-show/ufo-back.webp';

const ease = (x: number) => x * x * (3 - 2 * x);
/** a fly-by every 4.5 s: far near the horizon, then closer while swinging left and turning its side to you */
function trafficPose(t: number): UfoPose {
  const u = (t % 4.5) / 4.5;
  const e = ease(u);
  return {
    x: 0.62 - 0.55 * e + 0.05 * Math.sin(u * 6.28),
    y: 0.4 + 0.2 * e,
    s: 0.06 + 0.62 * u * u,
    yaw: -0.5 + 1.9 * e,
    bank: 0.15 - 0.55 * Math.sin(u * 3.14),
    pitch: 0.3 - 0.15 * e,
    far: 1 - u,
  };
}
/** your own UFO at the bottom, steering gently left and right (seen from behind) */
function ownPose(t: number): UfoPose {
  const w = Math.sin(t * 0.8);
  return { x: 0.5 + 0.1 * w, y: 0.8, s: 0.7, yaw: 0.12 * w, bank: -0.22 * Math.cos(t * 0.8), pitch: 0.42, far: 0 };
}

function LoopBg({ level }: { level: number }) {
  const v = useRef<HTMLVideoElement>(null);
  const L = MARS_LOOP_LEVELS[level];
  useEffect(() => {
    if (v.current) v.current.playbackRate = MARS_LOOP_RATE;
  }, [level]);
  return <video ref={v} key={L.id} src={L.loop} poster={L.poster} autoPlay muted loop playsInline className="absolute inset-0 h-full w-full object-cover" />;
}

function FlatUfo({ src, pose, wRatio }: { src: string; pose: (t: number) => UfoPose; wRatio: number }) {
  const el = useRef<HTMLImageElement>(null);
  useEffect(() => {
    let raf = 0;
    const f = () => {
      raf = requestAnimationFrame(f);
      const p = pose(performance.now() / 1000);
      const img = el.current;
      if (!img) return;
      // what the flat picture can do: move, grow, tilt (no turning)
      img.style.left = `${p.x * 100}%`;
      img.style.top = `${p.y * 100}%`;
      img.style.width = `${p.s * 100 * wRatio}%`;
      img.style.transform = `translate(-50%,-50%) rotate(${(-p.bank * 180) / Math.PI}deg)`;
      img.style.opacity = String(1 - (p.far ?? 0) * 0.35);
    };
    f();
    return () => cancelAnimationFrame(raf);
  }, [pose, wRatio]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={el} src={src} alt="" className="pointer-events-none absolute" />;
}

function Panel({ mode, level, tint }: { mode: '3d' | 'flat'; level: number; tint?: string }) {
  const grade = MARS_LOOP_GRADE[MARS_LOOP_LEVELS[level].id];
  const [failed, setFailed] = useState(false);
  const flat = mode === 'flat' || failed;
  return (
    <div className="relative h-full min-w-0 flex-1 overflow-hidden">
      <LoopBg level={level} />
      {flat ? (
        <>
          <FlatUfo src={FLAT_TRAFFIC} pose={trafficPose} wRatio={1} />
          <FlatUfo src={FLAT_OWN} pose={ownPose} wRatio={1} />
        </>
      ) : (
        <>
          <Ufo3d src={`${DIR}/traffic-ufo.glb`} grade={grade} path={trafficPose} onFail={() => setFailed(true)} />
          <Ufo3d src={`${DIR}/own-ufo.glb`} grade={grade} tint={tint} path={ownPose} onFail={() => setFailed(true)} />
        </>
      )}
      <div className="pointer-events-none absolute left-2 top-2 rounded bg-black/50 px-2 py-1 text-xs text-white">{flat ? 'いまの絵（平ら）' : '3D'}</div>
    </div>
  );
}

function Lab() {
  const q = useSearchParams();
  const [level, setLevel] = useState(Math.max(0, MARS_LOOP_LEVELS.findIndex((l) => l.id === (q.get('level') ?? 'low'))));
  const one = q.get('one');
  const tint = q.get('tint') ?? undefined;
  return (
    <div className="fixed inset-0 flex flex-col bg-black">
      <div className="flex min-h-0 flex-1 gap-[2px]">
        {one !== '3d' && <Panel mode="flat" level={level} />}
        {one !== 'flat' && <Panel mode="3d" level={level} tint={tint} />}
      </div>
      <div className="flex justify-center gap-2 p-2">
        {MARS_LOOP_LEVELS.map((l, i) => (
          <button key={l.id} type="button" onClick={() => setLevel(i)} className={`rounded px-3 py-1 text-sm ${i === level ? 'bg-white text-black' : 'bg-white/15 text-white'}`}>
            {l.ja}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Lab />
    </Suspense>
  );
}
