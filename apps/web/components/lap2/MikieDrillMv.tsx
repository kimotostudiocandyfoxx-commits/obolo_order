'use client';

import { useRef } from 'react';
import { MIKIE_DRILL_MV } from '@/lib/onboarding/lap2/mars';
import { SongShow } from './SongShow';

/**
 * 『MIKIE⭐︎ドリル（feat. KIMORIN⭐︎）』 (M-R351): the MV when it is made (MIKIE_DRILL_MV.video), else the song over
 * MIKIE⭐︎'s poster with its lines (SongShow). Fills the nearest positioned box; 〔スキップ〕 at the corner either way.
 */
export function MikieDrillMv({ muted, onDone, skip = true }: { muted: boolean; onDone: () => void; /** M-R401: no 〔スキップ〕 on the first viewing (day 6, the town screens) */ skip?: boolean }) {
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };
  const mv = MIKIE_DRILL_MV;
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
