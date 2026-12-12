'use client';

/**
 * client 2026-12-10 ("ダチやグループの月の背景が少し安く見える → 高級で神秘的に"): the life in the chat's Moon picture —
 * stars that twinkle in its sky, a rare shooting star, and the old gold magic circle on the ground breathing softly.
 * Drawn in the place picture's own coordinates (TalkScene placeFx: `at(u, v)`), so it sits on the painted sky and ground
 * and drifts with them; behind the people, so nothing tints a face. Opacity and transforms only; still (no motion) for
 * prefers-reduced-motion and 演出ひかえめ; paused while the page is hidden.
 */
import { useEffect, useState } from 'react';

type At = (u: number, v: number) => { x: number; y: number };

/**
 * client 2026-12-12: the crystal temple plates (the ダチ talk's chapel: the Earth low in the middle arch; the plaza: the
 * Earth upper right) — the twinkling stars keep clear of both Earths
 */
export const MOON_EARTHS = [
  { u0: 0.18, u1: 0.72, v0: 0.32, v1: 0.62 },
  { u0: 0.48, u1: 1, v0: 0, v1: 0.34 },
] as const;
const inEarth = (u: number, v: number) => MOON_EARTHS.some((e) => u > e.u0 && u < e.u1 && v > e.v0 && v < e.v1);
/** the stars' spots on the picture (u, v of its width / height): the sky only, clear of the Earth */
export const MOON_STARS: { u: number; v: number; r: number; d: number; t: number }[] = (() => {
  const out: { u: number; v: number; r: number; d: number; t: number }[] = [];
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  while (out.length < 18) {
    const u = 0.03 + rnd() * 0.94;
    const v = 0.02 + rnd() * 0.52;
    if (inEarth(u, v)) continue; // the Earth
    out.push({ u, v, r: 0.8 + rnd() * 1.4, d: 2.6 + rnd() * 3.6, t: -rnd() * 6 });
  }
  return out;
})();

/** the ground's glow: where the painted magic circle lies (0..1 of the picture), per picture */
export const MOON_GLOW = { moonChat: { u: 0.5, v: 0.775, w: 1.0, h: 0.13 }, moonPlaza: { u: 0.5, v: 0.75, w: 0.95, h: 0.12 } } as const;

const CSS = `
@keyframes msTwinkle{0%,100%{opacity:.22;transform:scale(.7)}50%{opacity:1;transform:scale(1)}}
@keyframes msShoot{0%,93%{opacity:0;transform:translate3d(0,0,0) rotate(-24deg)}94%{opacity:1}100%{opacity:0;transform:translate3d(-340%,150%,0) rotate(-24deg)}}
@keyframes msBreathe{0%,100%{opacity:.08}50%{opacity:.24}}
.msFx *{animation-play-state:var(--ms-play,running)}
@media (prefers-reduced-motion: reduce){.msFx *{animation:none!important}}
`;

export function MoonSkyFx({ at, scale, kind = 'moonChat', still = false }: { at: At; scale: number; kind?: keyof typeof MOON_GLOW; still?: boolean }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const on = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  const k = scale / 1152; // the picture's px → screen px
  const g = MOON_GLOW[kind];
  const c = at(g.u, g.v);
  const shoot = at(0.86, 0.06);
  return (
    <div className="msFx pointer-events-none absolute inset-0" aria-hidden style={{ ['--ms-play' as string]: hidden ? 'paused' : 'running' }}>
      <style>{CSS}</style>
      {MOON_STARS.map((p, i) => {
        const q = at(p.u, p.v);
        const r = Math.max(1.6, p.r * k * 3.4);
        const glint = i % 4 === 0; // every fourth: a four-point sparkle
        return (
          <span
            key={i}
            className="absolute rounded-full"
            style={{
              left: q.x - r,
              top: q.y - r,
              width: r * 2,
              height: r * 2,
              background: 'radial-gradient(circle,#fff 0%,rgba(225,232,255,.85) 35%,rgba(200,210,255,0) 70%)',
              opacity: still ? 0.7 : undefined,
              animation: still ? undefined : `msTwinkle ${p.d.toFixed(2)}s ease-in-out ${p.t.toFixed(2)}s infinite`,
            }}
          >
            {glint && (
              <>
                <i className="absolute left-1/2 top-1/2 block" style={{ width: r * 7, height: 1, marginLeft: -r * 3.5, background: 'linear-gradient(90deg,transparent,rgba(255,255,255,.9),transparent)' }} />
                <i className="absolute left-1/2 top-1/2 block" style={{ width: 1, height: r * 7, marginTop: -r * 3.5, background: 'linear-gradient(transparent,rgba(255,255,255,.9),transparent)' }} />
              </>
            )}
          </span>
        );
      })}
      {!still && (
        <span
          className="absolute"
          style={{
            left: shoot.x,
            top: shoot.y,
            width: 120 * Math.max(0.6, k * 1.4),
            height: 1.6,
            borderRadius: 2,
            background: 'linear-gradient(90deg,rgba(255,255,255,0),rgba(255,248,230,.95) 80%,#fff)',
            boxShadow: '0 0 6px rgba(255,236,190,.7)',
            transformOrigin: '100% 50%',
            animation: 'msShoot 17s linear 6s infinite',
            opacity: 0,
          }}
        />
      )}
      {/* the magic circle in the crystal floor, breathing moonlight (client 2026-12-12: the crystal temple's cool light) */}
      <span
        className="absolute rounded-[50%]"
        style={{
          left: c.x - (g.w * scale) / 2,
          top: c.y - (g.h * scale * (16 / 9)) / 2,
          width: g.w * scale,
          height: g.h * scale * (16 / 9),
          background: 'radial-gradient(ellipse at center,rgba(210,214,255,.5) 0%,rgba(176,170,255,.2) 40%,rgba(160,150,255,0) 70%)',
          mixBlendMode: 'screen',
          opacity: still ? 0.12 : undefined,
          animation: still ? undefined : 'msBreathe 7.5s ease-in-out infinite',
        }}
      />
    </div>
  );
}
