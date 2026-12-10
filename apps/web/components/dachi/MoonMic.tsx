'use client';

import { MicAura } from '@/components/mic/MicAura';
import { ListenAura } from './ListenAura';
import { activeQualities } from '@/lib/player/adaptiveQuality';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

/**
 * The ダチ talk's one big mic: the 魔方陣 (client 2026-12-10 chose concept 4 — 「４番がいい感じ！」), made rich the same day
 * (「所々が少しだけ安く見える、もう少し高級な神秘的な感じに」): a medallion of metallic gold on lapis. A thick engraved
 * rim and a fine inner band carry drawn runes (turning very slowly; a glint of light runs round the rim now and then,
 * and while listening the runes light up with the voice). The button is a night-sky stone — faint nebula, tiny stars,
 * a glass-dome highlight — with a six-point star in engraved lines and diamonds at its points; it draws itself in at
 * each tap. While listening, fine rays turn in the stone, a soft warm core and a thin ring breathe with the voice. On it
 * sits a large engraved gold mic (SigilMicGlyph — 「六芒星より少し小さいぐらいの大きさまで大きく」) and the stop mark is a
 * diamond seal of the same geometry (StopGlyph). SVG and CSS only — no paintings; the runes are drawn strokes, not a
 * font (phones without a runic font would show boxes).
 *
 * Restraint: the turning stops with prefers-reduced-motion, and when a heavy show on the page has thinned its effects
 * (lib/player/adaptiveQuality fx < 1) the circle stands still and the glow is plain. The button itself never moves or
 * resizes (the tap guard counts on a mic that stays put): only the light and the lines on it change.
 */

export const MOON_MIC = 120;
const BOX = 156;
const RUNES = 20;

const r2 = (n: number) => Math.round(n * 100) / 100;

/** small drawn runes, each in a box about 6 × 9 centred on 0,0 (staves with branches — none spells anything) */
const RUNE_PATHS = [
  'M-1.5 -4.5V4.5M-1.5 -4.5L2 -1.5M-1.5 -1L2 2',
  'M0 -4.5V4.5M0 -2L2.5 -4.5M0 -2L-2.5 -4.5',
  'M-2 -4.5V4.5M-2 -3L2 -0.5L-2 2',
  'M-2 -4.5V4.5M2 -4.5V4.5M-2 -4.5L2 0',
  'M0 -4.5V4.5M-2.5 -1.5L2.5 1.5',
  'M-2 4.5V-4.5L2 -1L2 4.5',
  'M-2.5 -4.5L2.5 4.5M2.5 -4.5L-2.5 4.5',
  'M0 -4.5L2.5 0L0 4.5L-2.5 0Z',
  'M0 -4.5V4.5M-2.5 -4.5L0 -1.5L2.5 -4.5',
  'M-2 -4.5V4.5M-2 -4.5H2M-2 0H1.5',
];

/** where the runes sit around the band: four groups of five, the quarters left for the small stars */
export function runeRing(n = RUNES, r = 68.5, c = BOX / 2): { x: number; y: number; deg: number; d: string }[] {
  const out: { x: number; y: number; deg: number; d: string }[] = [];
  const per = n / 4;
  for (let q = 0; q < 4; q++) {
    for (let k = 0; k < per; k++) {
      // each quarter spans 90°; the runes fill 14°…76° of it, leaving the quarter point for its star
      const deg = q * 90 + 14 + (k * 62) / (per - 1);
      const a = ((deg - 90) * Math.PI) / 180;
      out.push({ x: r2(c + Math.cos(a) * r), y: r2(c + Math.sin(a) * r), deg: r2(deg), d: RUNE_PATHS[(q * per + k * 3) % RUNE_PATHS.length] });
    }
  }
  return out;
}

/** the six-point star's two triangles (points as an SVG "x,y x,y x,y" list), vertex radius r around c */
export function hexagram(r: number, c: number): [string, string] {
  const tri = (start: number) =>
    [0, 1, 2]
      .map((i) => {
        const a = ((start + i * 120 - 90) * Math.PI) / 180;
        return `${r2(c + Math.cos(a) * r)},${r2(c + Math.sin(a) * r)}`;
      })
      .join(' ');
  return [tri(0), tri(60)];
}

/** a four-point star path at x,y */
const star4 = (x: number, y: number, s: number) =>
  `M ${r2(x)} ${r2(y - s)} Q ${r2(x + s * 0.18)} ${r2(y - s * 0.18)} ${r2(x + s)} ${r2(y)} Q ${r2(x + s * 0.18)} ${r2(y + s * 0.18)} ${r2(x)} ${r2(y + s)} Q ${r2(x - s * 0.18)} ${r2(y + s * 0.18)} ${r2(x - s)} ${r2(y)} Q ${r2(x - s * 0.18)} ${r2(y - s * 0.18)} ${r2(x)} ${r2(y - s)} Z`;

/** the eased voice level (fast attack, slow release) — one rAF loop only while listening */
function useEased(level: number, active: boolean): number {
  const [v, setV] = useState(0);
  const want = useRef(0);
  want.current = active ? Math.max(0, Math.min(1, level)) : 0;
  useEffect(() => {
    if (!active) return setV(0);
    let cur = 0;
    let raf = 0;
    let shown = -1;
    const frame = () => {
      const t = want.current;
      cur += (t - cur) * (t > cur ? 0.45 : 0.08);
      const q = Math.round(cur * 20) / 20;
      if (q !== shown) setV((shown = q));
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [active]);
  return v;
}

/** a few tiny stars in the medallion's night sky (fixed places, so it never flickers between renders) */
const SKY = Array.from({ length: 16 }, (_, i) => {
  const a = i * 2.39996; // golden angle: an even scatter
  const rr = 14 + ((i * 53) % 37);
  return { x: r2(60 + Math.cos(a) * rr), y: r2(60 + Math.sin(a) * rr), r: 0.35 + ((i * 7) % 5) * 0.12, o: 0.45 + ((i * 3) % 5) * 0.1, tw: i % 3 === 0 };
});

/** metallic gold for strokes: deep amber → pale champagne → amber again, laid across the whole drawing so each line catches its own light */
function GoldGrad({ id, size }: { id: string; size: number }) {
  return (
    <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={size} y2={size}>
      <stop offset="0%" stopColor="#8a5a1c" />
      <stop offset="22%" stopColor="#d7a447" />
      <stop offset="44%" stopColor="#fff1c6" />
      <stop offset="58%" stopColor="#e6ba60" />
      <stop offset="80%" stopColor="#a06a22" />
      <stop offset="100%" stopColor="#f3d68e" />
    </linearGradient>
  );
}

/** the page is hidden: stop the slow turning (the browser throttles it anyway; this makes it stop) */
function useHidden(): boolean {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const on = () => setHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return hidden;
}

export function MoonMic({ level, active, disabled, busy, onClick, label, testId, children }: { level: number | null; active: boolean; disabled?: boolean; busy?: boolean; onClick: () => void; label: string; testId: string; children: ReactNode }) {
  // a heavy show thinned its effects: the circle stands still (checked when the mic is shown and at each start)
  const [thin, setThin] = useState(false);
  useEffect(() => setThin(activeQualities().some((q) => q.fx < 1)), [active]);
  const hidden = useHidden();
  const v = useEased(level ?? 0, active);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const runes = runeRing();
  const c = BOX / 2;
  const m = MOON_MIC / 2;
  const [triA, triB] = hexagram(52, m);
  const ring = `rg${id}`;
  const disc = `dg${id}`;
  // the runes light with the voice: the louder, the more of them glow (spread round the band, not one side)
  const lit = active ? Math.round(v * RUNES) : 0;
  // the glint arc at the top of the rim (it is the group that turns)
  const ga = (d: number) => [r2(c + Math.cos(((d - 90) * Math.PI) / 180) * 76.4), r2(c + Math.sin(((d - 90) * Math.PI) / 180) * 76.4)];
  const [g1x, g1y] = ga(-16);
  const [g2x, g2y] = ga(16);
  const tap = () => {
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(10);
    } catch {
      /* some browsers refuse; the tap still counts */
    }
    onClick();
  };
  return (
    <span className="moon-mic relative grid place-items-center" style={{ width: BOX, height: BOX }} data-thin={thin ? '1' : undefined} data-paused={hidden ? '1' : undefined} data-sigil="1">
      <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ width: MOON_MIC, height: MOON_MIC }}>
        <MicAura level={level} active={active} testId="mic-ring" />
      </span>
      {/* client 2026-12-09: listening is unmistakable — the veil, the light rising with the voice, 「きいてるよ…」 */}
      <ListenAura active={active} level={v} thin={thin} size={MOON_MIC} />
      {/* the rune band: a thick engraved gold rim and a finer inner band, drawn runes and four small stars between them,
          slowly turning; a glint of light runs round the rim now and then */}
      <svg
        aria-hidden
        viewBox={`0 0 ${BOX} ${BOX}`}
        width={BOX}
        height={BOX}
        className="moon-mic-ring pointer-events-none absolute inset-0"
        style={{ transition: 'filter .4s ease', filter: thin ? undefined : active ? `drop-shadow(0 0 ${(3 + v * 6).toFixed(1)}px rgba(255,205,130,${(0.3 + v * 0.4).toFixed(2)}))` : 'drop-shadow(0 0 2px rgba(232,205,140,.22))' }}
        data-testid="moon-mic-ring"
        data-level={v.toFixed(2)}
      >
        <defs>
          <GoldGrad id={ring} size={BOX} />
          <linearGradient id={`gl${id}`} gradientUnits="userSpaceOnUse" x1={g1x} y1={0} x2={g2x} y2={0}>
            <stop offset="0%" stopColor="#fffbe8" stopOpacity={0} />
            <stop offset="50%" stopColor="#fffbe8" stopOpacity={0.95} />
            <stop offset="100%" stopColor="#fffbe8" stopOpacity={0} />
          </linearGradient>
        </defs>
        {/* the band is inlaid: a translucent night between the two rims, so the runes read on a pale ground too */}
        <circle cx={c} cy={c} r={68.9} fill="none" stroke="rgba(8,12,42,.42)" strokeWidth={15} />
        <g fill="none" style={{ opacity: active ? 1 : 0.9, transition: 'opacity .4s ease' }}>
          <circle cx={c} cy={c} r={76.4} stroke={`url(#${ring})`} strokeWidth={2.6} />
          <circle cx={c} cy={c} r={76.4} stroke="#2a1704" strokeOpacity={0.55} strokeWidth={0.45} />
          <circle cx={c} cy={c} r={73.9} stroke={`url(#${ring})`} strokeOpacity={0.75} strokeWidth={0.5} />
          <circle cx={c} cy={c} r={63.5} stroke={`url(#${ring})`} strokeOpacity={0.7} strokeWidth={0.5} />
          <circle cx={c} cy={c} r={61.4} stroke={`url(#${ring})`} strokeWidth={1.5} />
          <circle cx={c} cy={c} r={61.4} stroke="#2a1704" strokeOpacity={0.45} strokeWidth={0.3} />
        </g>
        {!thin && (
          <g className="moon-mic-glint" style={{ transformOrigin: `${c}px ${c}px` }}>
            <path d={`M ${g1x} ${g1y} A 76.4 76.4 0 0 1 ${g2x} ${g2y}`} fill="none" stroke={`url(#gl${id})`} strokeWidth={2.4} strokeLinecap="round" />
          </g>
        )}
        <g className={thin ? undefined : 'moon-mic-turn'} style={{ transformOrigin: `${c}px ${c}px` }}>
          <g fill="none" stroke={`url(#${ring})`} strokeWidth={1.15} strokeLinecap="round" strokeLinejoin="round">
            {runes.map((u, i) => {
              const on = (i * 7) % RUNES < lit;
              return <path key={i} d={u.d} transform={`translate(${u.x} ${u.y}) rotate(${u.deg})`} opacity={active ? (on ? 1 : 0.5) : 0.82} style={{ transition: 'opacity .25s ease' }} />;
            })}
          </g>
          {active && !thin && (
            <g fill="none" stroke="#fff3cf" strokeWidth={0.6} strokeLinecap="round" strokeLinejoin="round" style={{ mixBlendMode: 'screen' }}>
              {runes.map((u, i) => ((i * 7) % RUNES < lit ? <path key={i} d={u.d} transform={`translate(${u.x} ${u.y}) rotate(${u.deg})`} opacity={0.8} /> : null))}
            </g>
          )}
          {[0, 90, 180, 270].map((deg) => {
            const a = ((deg - 90) * Math.PI) / 180;
            return <path key={deg} d={star4(c + Math.cos(a) * 68.5, c + Math.sin(a) * 68.5, 4.6)} fill={`url(#${ring})`} stroke="#2a1704" strokeOpacity={0.4} strokeWidth={0.3} />;
          })}
        </g>
      </svg>
      <button
        data-testid={testId}
        type="button"
        disabled={disabled || busy}
        aria-label={label}
        aria-pressed={active}
        onClick={tap}
        className="relative grid place-items-center overflow-hidden rounded-full text-[#f3d98f] transition-[filter,opacity,box-shadow] duration-300 active:brightness-110 disabled:opacity-35"
        style={{
          width: MOON_MIC,
          height: MOON_MIC,
          // a lapis night: deep blue with a faint violet and teal nebula in it
          background:
            'radial-gradient(ellipse 62% 40% at 28% 72%,rgba(150,92,210,.30),rgba(150,92,210,0) 70%),radial-gradient(ellipse 54% 36% at 74% 28%,rgba(70,150,230,.24),rgba(70,150,230,0) 72%),radial-gradient(circle at 50% 38%,#24318a 0%,#152068 40%,#0b1242 74%,#060a26 100%)',
          boxShadow: active
            ? 'inset 0 0 22px rgba(255,205,140,.2),inset 0 -12px 24px rgba(0,0,0,.42),0 10px 30px rgba(0,0,0,.5),0 0 40px rgba(255,200,130,.26)'
            : 'inset 0 -12px 24px rgba(0,0,0,.45),inset 0 8px 18px rgba(120,150,255,.12),0 10px 30px rgba(0,0,0,.5),0 0 30px rgba(120,140,255,.2)',
        }}
      >
        <svg aria-hidden viewBox={`0 0 ${MOON_MIC} ${MOON_MIC}`} width={MOON_MIC} height={MOON_MIC} className="pointer-events-none absolute inset-0" data-testid="moon-mic-sigil" data-state={active ? 'cast' : 'wait'}>
          <defs>
            <GoldGrad id={disc} size={MOON_MIC} />
            <radialGradient id={`core${id}`}>
              {active ? (
                <>
                  <stop offset="0%" stopColor="#fff3d6" stopOpacity={0.5} />
                  <stop offset="40%" stopColor="#ffd58a" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="#ffd58a" stopOpacity={0} />
                </>
              ) : (
                <>
                  <stop offset="0%" stopColor="#ffd98f" stopOpacity={0.14} />
                  <stop offset="100%" stopColor="#ffd98f" stopOpacity={0} />
                </>
              )}
            </radialGradient>
            <radialGradient id={`ray${id}`} gradientUnits="userSpaceOnUse" cx={m} cy={m} r={56}>
              <stop offset="0%" stopColor="#fff1c8" stopOpacity={0.75} />
              <stop offset="55%" stopColor="#ffd890" stopOpacity={0.22} />
              <stop offset="100%" stopColor="#ffd890" stopOpacity={0} />
            </radialGradient>
          </defs>
          {/* the stars in the stone */}
          {SKY.map((s, i) => (
            <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#eef2ff" opacity={s.o} className={s.tw && !thin ? 'moon-mic-tw' : undefined} style={s.tw ? { animationDelay: `${(i * 0.7) % 4}s` } : undefined} />
          ))}
          {/* listening: fine rays of light turning slowly, a soft warm core and a thin ring that breathes with the voice */}
          {active && !thin && (
            <g className="moon-mic-rays" style={{ transformOrigin: `${m}px ${m}px`, opacity: 0.3 + v * 0.6, transition: 'opacity .15s linear' }} data-testid="moon-mic-rays">
              {Array.from({ length: 12 }, (_, k) => {
                const a = (k * 30 * Math.PI) / 180;
                const w = (k % 2 ? 1.1 : 1.8) * (Math.PI / 180);
                const R = k % 2 ? 46 : 56;
                return <path key={k} d={`M ${m} ${m} L ${r2(m + Math.cos(a - w) * R)} ${r2(m + Math.sin(a - w) * R)} L ${r2(m + Math.cos(a + w) * R)} ${r2(m + Math.sin(a + w) * R)} Z`} fill={`url(#ray${id})`} />;
              })}
            </g>
          )}
          <circle cx={m} cy={m} r={active ? 34 + v * 12 : 36} fill={`url(#core${id})`} style={{ transition: thin ? undefined : 'r .12s ease-out' }} data-testid="moon-mic-core" />
          {active && <circle cx={m} cy={m} r={r2(30 + v * 16)} fill="none" stroke="#ffe9b8" strokeOpacity={r2(0.6 - v * 0.3)} strokeWidth={0.8} style={{ transition: 'r .12s ease-out' }} data-testid="moon-mic-pulse" />}
          {/* the engraved rim of the stone */}
          <circle cx={m} cy={m} r={58.6} fill="none" stroke={`url(#${disc})`} strokeWidth={2.4} />
          <circle cx={m} cy={m} r={58.6} fill="none" stroke="#2a1704" strokeOpacity={0.5} strokeWidth={0.4} />
          <circle cx={m} cy={m} r={56} fill="none" stroke={`url(#${disc})`} strokeOpacity={0.6} strokeWidth={0.5} />
          {/* the six-point star in engraved lines, diamonds at its points; it draws itself in at each tap */}
          <g className={thin ? undefined : 'moon-mic-star'} style={{ transformOrigin: `${m}px ${m}px` }}>
            <g key={active ? 'cast' : 'wait'} className={thin ? undefined : 'moon-mic-draw'} style={{ transformOrigin: `${m}px ${m}px`, transform: active && !thin ? `scale(${(1 + v * 0.04).toFixed(3)})` : undefined, transition: 'transform .12s ease-out', opacity: active ? 1 : 0.66 }}>
              <circle cx={m} cy={m} r={30.2} fill="none" stroke={`url(#${disc})`} strokeOpacity={0.5} strokeWidth={0.5} pathLength={1} />
              {[triA, triB].map((p) => (
                <g key={p}>
                  <polygon points={p} fill="none" stroke="#120a02" strokeOpacity={0.45} strokeWidth={2.1} strokeLinejoin="round" transform="translate(0 .6)" pathLength={1} />
                  <polygon points={p} fill="none" stroke={`url(#${disc})`} strokeWidth={1.2} strokeLinejoin="round" pathLength={1} data-testid="moon-mic-hex" />
                  <polygon points={p} fill="none" stroke="#fff6d8" strokeOpacity={0.3} strokeWidth={0.35} strokeLinejoin="round" pathLength={1} />
                </g>
              ))}
              {[0, 60, 120, 180, 240, 300].map((deg) => {
                const a = ((deg - 90) * Math.PI) / 180;
                const x = m + Math.cos(a) * 52;
                const y = m + Math.sin(a) * 52;
                return <path key={deg} d={`M${r2(x)} ${r2(y - 2.6)}L${r2(x + 1.8)} ${r2(y)}L${r2(x)} ${r2(y + 2.6)}L${r2(x - 1.8)} ${r2(y)}Z`} fill={`url(#${disc})`} stroke="#2a1704" strokeOpacity={0.5} strokeWidth={0.3} />;
              })}
            </g>
          </g>
        </svg>
        <span className="relative">{busy ? <span className="block h-9 w-9 animate-spin rounded-full border-[3px] border-[#f3d98f]/25 border-t-[#f3d98f]" /> : children}</span>
        {/* the glass dome over the stone: a soft light on its top */}
        <svg aria-hidden viewBox={`0 0 ${MOON_MIC} ${MOON_MIC}`} width={MOON_MIC} height={MOON_MIC} className="pointer-events-none absolute inset-0">
          <defs>
            <linearGradient id={`dome${id}`} x1={0} y1={0} x2={0} y2={1}>
              <stop offset="0%" stopColor="#ffffff" stopOpacity={0.2} />
              <stop offset="100%" stopColor="#ffffff" stopOpacity={0} />
            </linearGradient>
          </defs>
          <ellipse cx={m} cy={27} rx={41} ry={20} fill={`url(#dome${id})`} />
        </svg>
      </button>
      <style>{`
        @keyframes moon-mic-turn { to { transform: rotate(360deg); } }
        @keyframes moon-mic-star { to { transform: rotate(-360deg); } }
        @keyframes moon-mic-glint { 0% { transform: rotate(0deg); opacity: 0 } 6% { opacity: .95 } 40% { opacity: .95 } 50% { transform: rotate(360deg); opacity: 0 } 100% { transform: rotate(360deg); opacity: 0 } }
        @keyframes moon-mic-tw { 0%,100% { opacity: .25 } 50% { opacity: 1 } }
        @keyframes moon-mic-draw { from { stroke-dashoffset: 1 } to { stroke-dashoffset: 0 } }
        @keyframes moon-glyph-in { from { opacity: 0; transform: scale(.9) } to { opacity: 1; transform: none } }
        @keyframes moon-seal-in { 0% { opacity: 0; transform: rotate(-45deg) scale(.55) } 70% { opacity: 1; transform: rotate(4deg) scale(1.04) } 100% { opacity: 1; transform: none } }
        .moon-mic-turn { animation: moon-mic-turn 84s linear infinite; }
        .moon-mic-star { animation: moon-mic-star 66s linear infinite; }
        .moon-mic-rays { animation: moon-mic-turn 40s linear infinite; }
        .moon-mic-glint { animation: moon-mic-glint 11s ease-in-out 1.5s infinite; opacity: 0; }
        .moon-mic-tw { animation: moon-mic-tw 3.6s ease-in-out infinite; }
        .moon-mic-draw polygon, .moon-mic-draw circle { stroke-dasharray: 1; animation: moon-mic-draw .45s cubic-bezier(.4,0,.2,1) both; }
        .moon-glyph-in { animation: moon-glyph-in .35s ease-out both; }
        .moon-seal-in { animation: moon-seal-in .42s cubic-bezier(.2,.9,.3,1.1) both; }
        .moon-mic[data-paused] *, .moon-mic[data-paused] { animation-play-state: paused !important; }
        .moon-mic[data-thin] .moon-mic-turn, .moon-mic[data-thin] .moon-mic-star { animation: none; }
        @media (prefers-reduced-motion: reduce) {
          .moon-mic-turn, .moon-mic-star, .moon-mic-rays, .moon-mic-tw, .moon-mic-draw polygon, .moon-mic-draw circle, .moon-glyph-in, .moon-seal-in { animation: none; }
          .moon-mic-glint { display: none; }
        }
      `}</style>
    </span>
  );
}

/**
 * The big mic's mark, in the circle's own engraved gold: a capsule with a carved inner line, a grille and a small star,
 * held in a yoke with ball finials, a knotted stem and a curled foot, two tiny stars beside it. Drawn nearly as large
 * as the six-point star (client: 「六芒星より少し小さいぐらいの大きさまで大きく」). Metallic gold with a dark engraved
 * line in the heavy strokes and a glint down the capsule.
 */
export function SigilMicGlyph() {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const g = `url(#mg${id})`;
  const ink = '#2a1704';
  return (
    <svg aria-hidden viewBox="0 0 64 74" width={66} height={76} fill="none" stroke={g} strokeLinecap="round" strokeLinejoin="round" className="moon-glyph-in" style={{ filter: 'drop-shadow(0 0 3px rgba(255,210,140,.35)) drop-shadow(0 1.5px 1px rgba(0,0,0,.55))' }} data-icon="sigil-mic">
      <defs>
        <linearGradient id={`mg${id}`} gradientUnits="userSpaceOnUse" x1={8} y1={0} x2={56} y2={74}>
          <stop offset="0%" stopColor="#fff4cf" />
          <stop offset="30%" stopColor="#f1cf80" />
          <stop offset="55%" stopColor="#c8923a" />
          <stop offset="75%" stopColor="#f6dc98" />
          <stop offset="100%" stopColor="#9a6522" />
        </linearGradient>
        <linearGradient id={`mc${id}`} x1={0} y1={0} x2={1} y2={1}>
          <stop offset="0%" stopColor="#24318a" />
          <stop offset="100%" stopColor="#0a1040" />
        </linearGradient>
      </defs>
      {/* capsule */}
      <rect x="20" y="3" width="24" height="40" rx="12" fill={`url(#mc${id})`} strokeWidth="2.4" />
      <rect x="20" y="3" width="24" height="40" rx="12" stroke={ink} strokeOpacity="0.5" strokeWidth="0.45" />
      <rect x="23.6" y="6.6" width="16.8" height="32.8" rx="8.4" strokeWidth="0.8" strokeOpacity="0.75" />
      {/* a glint down the capsule's left side */}
      <path d="M24.8 11.5V24" stroke="#fff8e2" strokeOpacity="0.5" strokeWidth="0.9" />
      {/* grille */}
      <path d="M26 13.5H38M25 18H39M25 22.5H39" strokeWidth="1.15" strokeOpacity="0.9" />
      {/* the belt and its star */}
      <path d="M23.6 27H40.4" strokeWidth="1.4" />
      <path d={star4(32, 34, 3.8)} fill={g} stroke={ink} strokeOpacity="0.4" strokeWidth="0.3" />
      {/* yoke with finials */}
      <path d="M11 25V29A21 21 0 0 0 53 29V25" strokeWidth="2.4" />
      <path d="M11 25V29A21 21 0 0 0 53 29V25" stroke={ink} strokeOpacity="0.45" strokeWidth="0.45" />
      <circle cx="11" cy="23.4" r="2.1" fill={g} stroke={ink} strokeOpacity="0.4" strokeWidth="0.3" />
      <circle cx="53" cy="23.4" r="2.1" fill={g} stroke={ink} strokeOpacity="0.4" strokeWidth="0.3" />
      <path d="M15 37Q17 44 23 47M49 37Q47 44 41 47" strokeWidth="0.8" strokeOpacity="0.65" />
      {/* stem with a diamond knot */}
      <path d="M32 50V54M32 60V64" strokeWidth="2.1" />
      <path d="M32 53.4L34.8 57L32 60.6L29.2 57Z" fill={g} stroke={ink} strokeOpacity="0.4" strokeWidth="0.3" />
      {/* the foot, curled at both ends */}
      <path d="M20 68.5H44M23 68.5Q32 63.5 41 68.5" strokeWidth="2.1" />
      <path d="M20 68.5Q15.5 68.5 15.5 65Q15.5 62.6 18 62.6M44 68.5Q48.5 68.5 48.5 65Q48.5 62.6 46 62.6" strokeWidth="1.2" />
      {/* two small stars beside it */}
      <path d={star4(6, 9, 3.2)} fill={g} stroke="none" opacity="0.9" />
      <path d={star4(58.5, 13, 2.4)} fill={g} stroke="none" opacity="0.8" />
      <circle cx="5" cy="17" r="0.9" fill="#f6dc96" stroke="none" opacity="0.7" />
      <circle cx="59" cy="5.5" r="0.9" fill="#f6dc96" stroke="none" opacity="0.7" />
    </svg>
  );
}

/**
 * "this ends it": a diamond seal in the same engraved gold — the six-point star's own geometry (a square on its point,
 * a ring and a small star inside), not an app's rounded square. It turns closed into place when listening starts.
 */
export function StopGlyph() {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const g = `url(#sg${id})`;
  const ink = '#2a1704';
  const [a, b] = hexagram(8.4, 29);
  return (
    <svg aria-hidden viewBox="0 0 58 58" width={64} height={64} fill="none" stroke={g} strokeLinecap="round" strokeLinejoin="round" className="moon-seal-in" style={{ filter: 'drop-shadow(0 0 5px rgba(255,205,130,.45)) drop-shadow(0 1.5px 2px rgba(20,10,0,.6))' }} data-icon="sigil-stop">
      <defs>
        <linearGradient id={`sg${id}`} gradientUnits="userSpaceOnUse" x1={4} y1={4} x2={54} y2={54}>
          <stop offset="0%" stopColor="#fff4cf" />
          <stop offset="35%" stopColor="#e9c06a" />
          <stop offset="60%" stopColor="#b47e2e" />
          <stop offset="82%" stopColor="#f6dc98" />
          <stop offset="100%" stopColor="#9a6522" />
        </linearGradient>
        <radialGradient id={`sp${id}`} cx="42%" cy="34%" r="75%">
          <stop offset="0%" stopColor="#2c3a92" />
          <stop offset="100%" stopColor="#0a1040" />
        </radialGradient>
      </defs>
      <polygon points="29,3.5 54.5,29 29,54.5 3.5,29" fill={`url(#sp${id})`} strokeWidth="2.4" />
      <polygon points="29,3.5 54.5,29 29,54.5 3.5,29" stroke={ink} strokeOpacity="0.5" strokeWidth="0.45" />
      <polygon points="29,9.5 48.5,29 29,48.5 9.5,29" strokeWidth="0.7" strokeOpacity="0.8" />
      <circle cx="29" cy="29" r="12.6" strokeWidth="1" />
      <polygon points={a} strokeWidth="1.15" />
      <polygon points={b} strokeWidth="1.15" />
      <circle cx="29" cy="29" r="1.9" fill="#fff1c6" stroke="none" />
      {[
        [16.25, 16.25],
        [41.75, 16.25],
        [41.75, 41.75],
        [16.25, 41.75],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.25" fill={g} stroke="none" />
      ))}
      {/* a glint along the upper-left edge */}
      <path d="M10 26L26 10" stroke="#fff8e2" strokeOpacity="0.45" strokeWidth="0.8" />
    </svg>
  );
}

/** the live words while listening: no box with a hard edge — a soft pool of night that fades into the scene, a fine gold
 * line beneath, and each newly heard piece of words arriving in a little gold light */
export function MoonLive({ text, listening, testId = 'tapvoice-live', labelTestId = 'listen-label' }: { text: string; listening: string; testId?: string; labelTestId?: string }) {
  const prev = useRef('');
  let keep = 0;
  const p = prev.current;
  while (keep < p.length && keep < text.length && p[keep] === text[keep]) keep++;
  useEffect(() => {
    prev.current = text;
  }, [text]);
  return (
    <div className="relative mb-3 min-h-[92px] px-6 py-5" data-testid={testId} aria-live="polite">
      <span
        aria-hidden
        className="pointer-events-none absolute -inset-x-6 -inset-y-4 backdrop-blur-[6px]"
        style={{
          background: 'radial-gradient(ellipse 66% 58% at 50% 50%,rgba(9,13,46,.72) 0%,rgba(9,13,46,.5) 55%,rgba(9,13,46,0) 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 64% 56% at 50% 50%,#000 45%,transparent 100%)',
          maskImage: 'radial-gradient(ellipse 64% 56% at 50% 50%,#000 45%,transparent 100%)',
        }}
      />
      <span aria-hidden className="pointer-events-none absolute bottom-1 left-1/2 h-px w-3/5 -translate-x-1/2" style={{ background: 'linear-gradient(90deg,rgba(240,205,130,0),rgba(240,205,130,.55),rgba(240,205,130,0))' }} />
      {text ? (
        <p className="relative text-[19px] font-bold leading-relaxed text-[#fbf6e9] [text-shadow:0_1px_8px_rgba(0,0,0,.6)]">
          {text.slice(0, keep)}
          {keep < text.length && (
            <span key={text} className="moon-live-new">
              {text.slice(keep)}
            </span>
          )}
          <span aria-hidden className="ml-0.5 inline-block h-[1.05em] w-[2px] translate-y-[3px] animate-pulse bg-[#f1d58f]" />
        </p>
      ) : (
        <p className="relative animate-pulse pt-1 text-center text-[16px] font-bold tracking-[0.14em] text-[#ffeacb] [text-shadow:0_0_10px_rgba(255,205,130,.45)]" data-testid={labelTestId}>
          {listening}
        </p>
      )}
      <style>{`
        @keyframes moon-live-new { from { color: #ffe0a0; text-shadow: 0 0 12px rgba(255,210,130,.95), 0 1px 8px rgba(0,0,0,.6); opacity: .35 } to { color: #fbf6e9; opacity: 1 } }
        .moon-live-new { animation: moon-live-new .6s ease-out both; }
        @media (prefers-reduced-motion: reduce) { .moon-live-new { animation: none; } }
      `}</style>
    </div>
  );
}

/** the gold-line language of the small buttons beside the mic (✕, ⌨) */
export const MOON_SMALL =
  'grid h-12 w-12 shrink-0 place-items-center rounded-full border border-[rgba(232,205,140,.45)] bg-[radial-gradient(circle_at_35%_30%,rgba(40,48,110,.9),rgba(10,14,48,.92))] text-[#f1dfae] shadow-[0_6px_18px_rgba(0,0,0,.4),inset_0_1px_0_rgba(255,236,190,.15)] backdrop-blur-md transition active:scale-95 disabled:opacity-40';
