'use client';

import type { HomeWork } from '@obolo/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { markWarpSeen, signalTheater, theaterOf, warpMs } from '@/lib/player/theater';
import { WorkPlayer } from './WorkPlayer';

/** how long 「〇〇のシアター」 stays when the theater opens */
const SIGN_MS = 1600;

/**
 * Client 2026-12-04 (the Mars home): 〔シアターで観る〕 → the UFO shoots off at great speed (streaks, the UFO shrinking
 * away up the screen; ~0.7 s the first time, ~0.3 s after, a tap skips it) → the maker's theater, full screen:
 * 「〇〇のシアター」 and the work playing with its sound in the M-R409 player. 〔もどる〕 goes back to the home.
 * Drawn over the whole page (a portal), so no planet's layer can clip it.
 */
export function Theater({ work, maker, ufo, onBack }: { work: HomeWork; maker: string; /** the UFO's picture as it flies off */ ufo?: string | null; onBack: () => void }) {
  const [ms] = useState(() => warpMs());
  const [phase, setPhase] = useState<'warp' | 'play'>('warp');
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const land = useRef(() => setPhase('play'));
  useEffect(() => {
    if (phase !== 'warp') return;
    const t = setTimeout(() => land.current(), ms);
    return () => clearTimeout(t);
  }, [phase, ms]);
  useEffect(() => {
    if (phase === 'play') markWarpSeen();
  }, [phase]);
  // the story's home waits while the theater is open
  useEffect(() => {
    signalTheater(true);
    return () => signalTheater(false);
  }, []);
  const [sign, setSign] = useState(true);
  useEffect(() => {
    if (phase !== 'play') return;
    const t = setTimeout(() => setSign(false), SIGN_MS);
    return () => clearTimeout(t);
  }, [phase]);
  const src = useMemo(() => theaterOf(work, maker), [work, maker]);
  const name = `${maker}のシアター`;
  if (!mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-[1000] bg-black" data-testid="theater" data-phase={phase} onClick={(e) => e.stopPropagation()}>
      <style>{`
@keyframes warpUfo{0%{transform:translate(-50%,-50%) scale(1);opacity:1;filter:blur(0)}60%{opacity:1}100%{transform:translate(-50%,-260%) scale(.08);opacity:0;filter:blur(3px)}}
@keyframes warpLines{from{transform:scale(.2);opacity:0}30%{opacity:1}to{transform:scale(2.6);opacity:0}}
@keyframes warpFlash{0%,70%{opacity:0}85%{opacity:.9}100%{opacity:0}}
@keyframes signIn{from{opacity:0;letter-spacing:.6em}to{opacity:1;letter-spacing:.2em}}
`}</style>
      {phase === 'warp' ? (
        <div className="absolute inset-0 overflow-hidden" onClick={() => land.current()} data-testid="theater-warp" data-ms={ms}>
          <div
            aria-hidden
            className="absolute inset-[-50%]"
            style={{
              background: 'repeating-conic-gradient(from 0deg, rgba(255,95,210,.0) 0deg 5deg, rgba(255,160,235,.85) 5deg 5.6deg, rgba(120,200,255,0) 5.6deg 11deg, rgba(150,220,255,.7) 11deg 11.4deg)',
              WebkitMaskImage: 'radial-gradient(circle, transparent 0 8%, #000 30%, #000 100%)',
              maskImage: 'radial-gradient(circle, transparent 0 8%, #000 30%, #000 100%)',
              animation: `warpLines ${ms}ms cubic-bezier(.5,0,1,1) both`,
            }}
          />
          {ufo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={ufo} alt="" draggable={false} className="absolute left-1/2 top-1/2 w-40" style={{ animation: `warpUfo ${ms}ms cubic-bezier(.6,0,.9,.4) both`, filter: 'drop-shadow(0 0 18px #ff5fd2)' }} />
          )}
          <div aria-hidden className="absolute inset-0 bg-white" style={{ animation: `warpFlash ${ms}ms linear both` }} />
        </div>
      ) : (
        <>
          <WorkPlayer video={src.video} loopVideo={src.loopVideo} audio={src.audio} pic={src.pic} title={src.title} maker={src.maker} lyrics={src.lyrics} seconds={src.seconds} heading={name} onBack={onBack} />
          {sign && (
            <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 bg-black/55 py-4 text-center text-[22px] font-black text-white [text-shadow:0_0_16px_rgba(255,95,210,.9),0_2px_6px_#000]" style={{ animation: 'signIn .6s ease-out both' }} data-testid="theater-sign">
              {name}
            </div>
          )}
        </>
      )}
    </div>,
    document.body,
  );
}
