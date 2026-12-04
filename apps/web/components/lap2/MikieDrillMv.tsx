'use client';

import { useEffect, useRef } from 'react';
import { MIKIE_DRILL_MV, MISAKO_MV, MISAKO_SABI_SECONDS } from '@/lib/onboarding/lap2/mars';
import { SongShow } from './SongShow';

type MvSpec = { video: string | null; poster: string; src: string; title: string; lines: { who: string; text: string }[] };

/**
 * 『MIKIE⭐︎ドリル（feat. KIMORIN⭐︎）』 (M-R351): the MV when it is made (MIKIE_DRILL_MV.video), else the song over
 * MIKIE⭐︎'s poster with its lines (SongShow). Fills the nearest positioned box; 〔スキップ〕 at the corner either way.
 * M-R407: `id` 'misako' plays MISAKO⭐︎'s MV instead (Mars's climax from M-R407 on; MisakoMv).
 */
export function MikieDrillMv({ muted, onDone, skip = true, id = 'mikie-drill', sabi = false }: { muted: boolean; onDone: () => void; /** M-R401: no 〔スキップ〕 on the first viewing (day 6, the town screens) */ skip?: boolean; /** M-R407: 'misako' — MISAKO⭐︎'s MV */ id?: 'mikie-drill' | 'misako'; /** M-R411: the chorus only (MISAKO_SABI_SECONDS) */ sabi?: boolean }) {
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };
  if (id === 'misako') return <MisakoMv muted={muted} finish={finish} skip={skip} sabi={sabi} />;
  return <Mv mv={MIKIE_DRILL_MV} muted={muted} skip={skip} finish={finish} />;
}

function Mv({ mv, muted, skip, finish }: { mv: MvSpec; muted: boolean; skip: boolean; finish: () => void }) {
  if (!mv.video) return <SongShow src={mv.src} title={mv.title} poster={mv.poster} lines={mv.lines} muted={muted} onDone={finish} skip={skip} />;
  return (
    <div className="absolute inset-0 z-[14] flex flex-col items-center justify-center bg-black" data-testid="mikie-mv">
      <video src={mv.video} poster={mv.poster} autoPlay playsInline muted={muted} onEnded={finish} onError={finish} className="max-h-full w-full max-w-lg object-contain" />
      {skip && (
        <button onClick={finish} className="absolute bottom-[calc(24px+env(safe-area-inset-bottom))] right-4 z-[2] rounded-full border border-white/30 px-4 py-1.5 text-xs tracking-widest text-white/70">
          スキップ
        </button>
      )}
    </div>
  );
}

/**
 * M-R407: MISAKO⭐︎'s MV (MISAKO_MV) — the video when it is made, else her song over her poster; until either exists, her
 * poster for a few seconds (a placeholder: no sound), then on by itself
 */
function MisakoMv({ muted, finish, skip, sabi }: { muted: boolean; finish: () => void; skip: boolean; sabi: boolean }) {
  const finishRef = useRef(finish);
  finishRef.current = finish;
  const mv = MISAKO_MV;
  const placeholder = !mv.video && !mv.src;
  // M-R411 (D07-S002): the chorus only — MISAKO_SABI_SECONDS, then on by itself (the placeholder: its poster as long)
  const hold = sabi ? MISAKO_SABI_SECONDS : placeholder ? mv.holdSeconds : 0;
  useEffect(() => {
    if (!hold) return;
    const t = setTimeout(() => finishRef.current(), hold * 1000);
    return () => clearTimeout(t);
  }, [hold]);
  if (!placeholder && sabi && mv.video)
    return (
      <div className="absolute inset-0 z-[14] flex flex-col items-center justify-center bg-black" data-testid="misako-sabi">
        <video
          src={mv.video}
          poster={mv.poster}
          autoPlay
          playsInline
          muted={muted}
          onLoadedMetadata={(e) => {
            if (mv.sabiAt != null) e.currentTarget.currentTime = mv.sabiAt;
          }}
          onEnded={finish}
          onError={finish}
          className="max-h-full w-full max-w-lg object-contain"
        />
      </div>
    );
  if (!placeholder) return <Mv mv={{ ...mv, src: mv.src ?? '' }} muted={muted} skip={skip} finish={finish} />;
  return (
    <div className="absolute inset-0 z-[14] flex flex-col items-center justify-center bg-black" data-testid="misako-mv">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={mv.poster} alt="" className="max-h-full w-full max-w-lg animate-[fadeIn_0.8s_ease-out] object-contain" />
      {skip && (
        <button onClick={finish} className="absolute bottom-[calc(24px+env(safe-area-inset-bottom))] right-4 z-[2] rounded-full border border-white/30 px-4 py-1.5 text-xs tracking-widest text-white/70">
          スキップ
        </button>
      )}
    </div>
  );
}
