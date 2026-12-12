'use client';

import { DISPLAY, LATIN } from './RuneText';

/**
 * client 2026-12-12 (chat style lab) — the special-move cut-in for the AC personas, replacing the anime band: like the
 * finishing-move art of a top-tier fantasy RPG. A swirl in the persona's main colour, speed lines, a burst of light,
 * the camera zooming onto the L3 pose, a gold name banner with the move's shout, and runes floating up.
 *
 * Time-driven (no CSS keyframes): `p` is the progress 0→1 of the whole cut-in (≈1.6 s), so the lab can render any
 * frame exactly (its recording) and live play just advances `p`. Reduced motion: a still frame at the peak.
 */
const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => 1 - (1 - clamp(x)) ** 3;

export function RpgCutIn({ p, pose, name, shout, hue, still = false }: { p: number; pose: string; name: string; shout: string; hue: number; still?: boolean }) {
  const t = still ? 0.55 : clamp(p);
  const inA = ease(t / 0.18);
  const outA = 1 - ease((t - 0.86) / 0.14);
  const alpha = Math.min(inA, outA);
  if (alpha <= 0) return null;
  const zoom = 1.12 - 0.24 * ease(t / 0.35) + 0.05 * t;
  const swirl = t * 220;
  const burst = clamp(1 - Math.abs(t - 0.22) / 0.16);
  const banner = ease((t - 0.25) / 0.2);
  const c1 = `hsl(${hue} 85% 55%)`;
  const c2 = `hsl(${(hue + 40) % 360} 90% 70%)`;
  const dark = `hsl(${hue} 70% 12%)`;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-40 overflow-hidden" style={{ opacity: alpha }}>
      {/* the swirling sky of the persona's colour */}
      <div
        className="absolute"
        style={{
          inset: '-50%',
          background: `conic-gradient(from ${swirl}deg, ${dark}, ${c1}, ${dark}, ${c2}, ${dark}, ${c1}, ${dark})`,
          filter: 'blur(18px) saturate(1.2)',
        }}
      />
      {/* speed lines rushing to the centre */}
      <div
        className="absolute"
        style={{
          inset: '-30%',
          background: `repeating-conic-gradient(from ${swirl * 0.4}deg at 50% 46%, rgba(255,255,255,0.0) 0deg 4deg, rgba(255,250,230,0.55) 4.4deg 5deg, rgba(255,255,255,0) 5.4deg 9deg)`,
          maskImage: 'radial-gradient(circle at 50% 46%, transparent 18%, black 46%)',
          WebkitMaskImage: 'radial-gradient(circle at 50% 46%, transparent 18%, black 46%)',
          transform: `scale(${1 + 0.15 * t})`,
        }}
      />
      {/* the pose, the camera rushing in */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={pose}
        alt=""
        className="absolute left-1/2 top-[44%] h-[80%] max-w-none select-none"
        style={{ transform: `translate(-50%, -50%) scale(${zoom})`, filter: `drop-shadow(0 0 18px ${c2}) drop-shadow(0 0 2px #fff)` }}
      />
      {/* the burst of light */}
      <div className="absolute inset-0" style={{ background: `radial-gradient(circle at 50% 46%, rgba(255,255,255,${0.95 * burst}), ${c2.replace('hsl(', 'hsla(').replace(')', ` / ${0.6 * burst})`)} 30%, transparent 62%)` }} />
      {/* runes floating up */}
      {Array.from({ length: 14 }, (_, i) => {
        const x = (i * 37) % 100;
        const y = 100 - ((t * 120 + i * 23) % 120);
        return (
          <span key={i} className="absolute" style={{ fontFamily: LATIN, left: `${x}%`, top: `${y}%`, color: c2, opacity: 0.75, fontSize: 18 + (i % 4) * 6, textShadow: `0 0 10px ${c1}`, transform: `rotate(${i * 25 + t * 90}deg)` }}>
            {RUNES[(i * 5) % RUNES.length]}
          </span>
        );
      })}
      {/* the gold name banner */}
      <div className="absolute inset-x-0 bottom-[11%] flex flex-col items-center" style={{ transform: `translateX(${(1 - banner) * -110}%) skewX(-12deg)` }}>
        <div
          className="px-8 py-2 text-center"
          style={{
            background: 'linear-gradient(90deg, transparent, rgba(20,12,0,0.85) 12%, rgba(20,12,0,0.85) 88%, transparent)',
            borderTop: '2px solid #f5d27a',
            borderBottom: '2px solid #f5d27a',
            boxShadow: '0 0 24px rgba(245,210,122,0.6)',
          }}
        >
          <div className="text-[10px] font-bold tracking-[0.5em] text-[#f5d27a]/80" style={{ fontFamily: LATIN }}>
            ULTIMATE ARTS
          </div>
          <div className="text-[30px] font-black tracking-[0.2em]" style={{ fontFamily: DISPLAY, background: 'linear-gradient(#fff6d8, #f5d27a 55%, #b8862b)', WebkitBackgroundClip: 'text', color: 'transparent', filter: 'drop-shadow(0 2px 0 rgba(0,0,0,0.6))' }}>
            {shout}
          </div>
          <div className="text-[12px] font-bold tracking-[0.35em] text-[#f5d27a]" style={{ fontFamily: DISPLAY }}>{name}</div>
        </div>
      </div>
    </div>
  );
}
