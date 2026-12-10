'use client';

import { MicAura } from '@/components/mic/MicAura';
import { ListenAura } from './ListenAura';
import { activeQualities } from '@/lib/player/adaptiveQuality';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

/**
 * The ダチ talk's one big mic: the 魔方陣 (client 2026-12-10 chose concept 4 — 「４番がいい感じ！」). A magic circle in
 * thin gold: an outer band of drawn runes between two hairlines (turning very slowly), and on the button a six-point
 * star that is dotted while it waits and drawn solid while it listens, with the centre lighting gold like a spell
 * being cast (the light swells with the voice, eased like MicAura). On the star sits a large engraved gold mic
 * (SigilMicGlyph) — client: 「六芒星より少し小さいぐらいの大きさまで大きく…マイクのマークは少し目立つ感じで」 — and the
 * stop mark is a matching engraved seal (StopGlyph). SVG and CSS only — no paintings; the runes are drawn strokes, not
 * a font (phones without a runic font would show boxes).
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

export function MoonMic({ level, active, disabled, busy, onClick, label, testId, children }: { level: number | null; active: boolean; disabled?: boolean; busy?: boolean; onClick: () => void; label: string; testId: string; children: ReactNode }) {
  // a heavy show thinned its effects: the circle stands still (checked when the mic is shown and at each start)
  const [thin, setThin] = useState(false);
  useEffect(() => setThin(activeQualities().some((q) => q.fx < 1)), [active]);
  const v = useEased(level ?? 0, active);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const runes = runeRing();
  const c = BOX / 2;
  const m = MOON_MIC / 2;
  const [triA, triB] = hexagram(53, m);
  const gold = active ? '#ffe6a8' : '#e8cd8c';
  // the centre light: a faint gold breath while waiting, a lit core that swells with the voice while listening
  const coreR = active ? 46 + v * 10 : 44;
  return (
    <span className="moon-mic relative grid place-items-center" style={{ width: BOX, height: BOX }} data-thin={thin ? '1' : undefined} data-sigil="1">
      <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ width: MOON_MIC, height: MOON_MIC }}>
        <MicAura level={level} active={active} testId="mic-ring" />
      </span>
      {/* client 2026-12-09: listening is unmistakable — the veil, the light rising with the voice, 「きいてるよ…」 */}
      <ListenAura active={active} level={v} thin={thin} size={MOON_MIC} />
      {/* the rune band: two gold hairlines with drawn runes and four small stars between them, slowly turning */}
      <svg
        aria-hidden
        viewBox={`0 0 ${BOX} ${BOX}`}
        width={BOX}
        height={BOX}
        className="moon-mic-ring pointer-events-none absolute inset-0"
        style={{ color: gold, transition: 'color .4s ease, filter .4s ease', filter: thin ? undefined : active ? `drop-shadow(0 0 ${(4 + v * 8).toFixed(1)}px rgba(255,205,130,${(0.45 + v * 0.45).toFixed(2)}))` : 'drop-shadow(0 0 3px rgba(232,205,140,.35))' }}
        data-testid="moon-mic-ring"
        data-level={v.toFixed(2)}
      >
        <circle cx={c} cy={c} r={76.5} fill="none" stroke="currentColor" strokeOpacity={active ? 0.85 : 0.7} strokeWidth={1.3} />
        <circle cx={c} cy={c} r={61.5} fill="none" stroke="currentColor" strokeOpacity={active ? 0.7 : 0.5} strokeWidth={0.9} />
        <g className={thin ? undefined : 'moon-mic-turn'} style={{ transformOrigin: `${c}px ${c}px` }}>
          <g fill="none" stroke="currentColor" strokeWidth={1.05} strokeLinecap="round" strokeLinejoin="round">
            {runes.map((u, i) => (
              <path key={i} d={u.d} transform={`translate(${u.x} ${u.y}) rotate(${u.deg})`} opacity={active ? Math.min(1, 0.55 + v * 0.8 * (0.5 + ((i * 37) % 10) / 20)) : 0.85} />
            ))}
          </g>
          {[0, 90, 180, 270].map((deg) => {
            const a = ((deg - 90) * Math.PI) / 180;
            return <path key={deg} d={star4(c + Math.cos(a) * 68.5, c + Math.sin(a) * 68.5, 4.6)} fill="currentColor" />;
          })}
        </g>
      </svg>
      <button
        data-testid={testId}
        type="button"
        disabled={disabled || busy}
        aria-label={label}
        aria-pressed={active}
        onClick={onClick}
        className="relative grid place-items-center overflow-hidden rounded-full text-[#f3d98f] transition-[filter,opacity] duration-300 active:brightness-110 disabled:opacity-35"
        style={{
          width: MOON_MIC,
          height: MOON_MIC,
          // night-blue stone the circle is drawn on
          background: 'radial-gradient(circle at 50% 42%,#1d2672 0%,#121a58 46%,#0a1038 78%,#070b2a 100%)',
          boxShadow: active
            ? 'inset 0 0 18px rgba(255,200,120,.35),0 0 0 1.5px rgba(255,230,168,.95),0 10px 30px rgba(0,0,0,.45),0 0 54px rgba(255,190,120,.55)'
            : 'inset 0 -10px 22px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,236,190,.18),0 0 0 1.5px rgba(232,205,140,.9),0 10px 30px rgba(0,0,0,.45),0 0 36px rgba(150,170,255,.3)',
        }}
      >
        <svg aria-hidden viewBox={`0 0 ${MOON_MIC} ${MOON_MIC}`} width={MOON_MIC} height={MOON_MIC} className="pointer-events-none absolute inset-0" data-testid="moon-mic-sigil" data-state={active ? 'cast' : 'wait'}>
          <defs>
            <radialGradient id={`core${id}`}>
              {active ? (
                <>
                  <stop offset="0%" stopColor="#fff6dc" />
                  <stop offset="42%" stopColor="#ffdc94" />
                  <stop offset="70%" stopColor="#f2b866" stopOpacity={0.55} />
                  <stop offset="100%" stopColor="#f2b866" stopOpacity={0} />
                </>
              ) : (
                <>
                  <stop offset="0%" stopColor="#ffd98f" stopOpacity={0.26} />
                  <stop offset="55%" stopColor="#ffd98f" stopOpacity={0.08} />
                  <stop offset="100%" stopColor="#ffd98f" stopOpacity={0} />
                </>
              )}
            </radialGradient>
          </defs>
          <circle cx={m} cy={m} r={coreR} fill={`url(#core${id})`} style={{ transition: thin ? undefined : 'r .12s ease-out' }} data-testid="moon-mic-core" />
          <circle cx={m} cy={m} r={55.5} fill="none" stroke={gold} strokeOpacity={0.45} strokeWidth={0.7} />
          <g className={thin ? undefined : 'moon-mic-star'} style={{ transformOrigin: `${m}px ${m}px` }}>
            <g style={{ transformOrigin: `${m}px ${m}px`, transform: active && !thin ? `scale(${(1 + v * 0.05).toFixed(3)})` : undefined, transition: 'transform .12s ease-out' }}>
              {[triA, triB].map((p) => (
                <polygon key={p} points={p} fill="none" stroke={gold} strokeOpacity={active ? 0.95 : 0.7} strokeWidth={1.3} strokeLinejoin="round" strokeDasharray={active ? undefined : '4 3'} data-testid="moon-mic-hex" />
              ))}
              {[0, 60, 120, 180, 240, 300].map((deg) => {
                const a = ((deg - 90) * Math.PI) / 180;
                return <circle key={deg} cx={r2(m + Math.cos(a) * 53)} cy={r2(m + Math.sin(a) * 53)} r={1.7} fill={gold} />;
              })}
            </g>
          </g>
        </svg>
        <span className="relative">{busy ? <span className="block h-9 w-9 animate-spin rounded-full border-[3px] border-[#f3d98f]/25 border-t-[#f3d98f]" /> : children}</span>
      </button>
      <style>{`
        @keyframes moon-mic-turn { to { transform: rotate(360deg); } }
        @keyframes moon-mic-star { to { transform: rotate(-360deg); } }
        .moon-mic-turn { animation: moon-mic-turn 120s linear infinite; }
        .moon-mic-star { animation: moon-mic-star 72s linear infinite; }
        .moon-mic[data-thin] .moon-mic-turn, .moon-mic[data-thin] .moon-mic-star { animation: none; }
        @media (prefers-reduced-motion: reduce) { .moon-mic-turn, .moon-mic-star { animation: none; } }
      `}</style>
    </span>
  );
}

/**
 * The big mic's mark, in the circle's own engraved gold: a capsule with a carved inner line, a grille and a small star,
 * held in a yoke with ball finials, a knotted stem and a curled foot, two tiny stars beside it. Drawn nearly as large
 * as the six-point star (client: 「六芒星より少し小さいぐらいの大きさまで大きく」).
 */
export function SigilMicGlyph() {
  const g = '#f6dc96';
  return (
    <svg aria-hidden viewBox="0 0 64 74" width={66} height={76} fill="none" stroke={g} strokeLinecap="round" strokeLinejoin="round" style={{ filter: 'drop-shadow(0 0 4px rgba(255,210,130,.55)) drop-shadow(0 1px 1px rgba(0,0,0,.5))' }} data-icon="sigil-mic">
      {/* capsule */}
      <rect x="20" y="3" width="24" height="40" rx="12" fill="#121a56" strokeWidth="2.2" />
      <rect x="23.6" y="6.6" width="16.8" height="32.8" rx="8.4" strokeWidth="0.8" strokeOpacity="0.7" />
      {/* grille */}
      <path d="M26 13.5H38M25 18H39M25 22.5H39" strokeWidth="1.1" strokeOpacity="0.85" />
      {/* the belt and its star */}
      <path d="M23.6 27H40.4" strokeWidth="1.4" />
      <path d={star4(32, 34, 3.6)} fill={g} stroke="none" />
      {/* yoke with finials */}
      <path d="M11 25V29A21 21 0 0 0 53 29V25" strokeWidth="2.2" />
      <circle cx="11" cy="23.4" r="2" fill={g} stroke="none" />
      <circle cx="53" cy="23.4" r="2" fill={g} stroke="none" />
      <path d="M15 37Q17 44 23 47M49 37Q47 44 41 47" strokeWidth="0.8" strokeOpacity="0.6" />
      {/* stem with a diamond knot */}
      <path d="M32 50V54M32 60V64" strokeWidth="2" />
      <path d="M32 53.6L34.6 57L32 60.4L29.4 57Z" fill={g} stroke="none" />
      {/* the foot, curled at both ends */}
      <path d="M20 68.5H44M23 68.5Q32 63.5 41 68.5" strokeWidth="2" />
      <path d="M20 68.5Q15.5 68.5 15.5 65Q15.5 62.6 18 62.6M44 68.5Q48.5 68.5 48.5 65Q48.5 62.6 46 62.6" strokeWidth="1.2" />
      {/* two small stars beside it */}
      <path d={star4(6, 9, 3.2)} fill={g} stroke="none" opacity="0.9" />
      <path d={star4(58.5, 13, 2.4)} fill={g} stroke="none" opacity="0.8" />
      <circle cx="5" cy="17" r="0.9" fill={g} stroke="none" opacity="0.7" />
      <circle cx="59" cy="5.5" r="0.9" fill={g} stroke="none" opacity="0.7" />
    </svg>
  );
}

/** "this ends it": an engraved seal to match the mic — a dark plate in a gold rim, a carved inner line, studs at the sides and a small six-point star */
export function StopGlyph() {
  const g = '#ffe6a8';
  const [a, b] = hexagram(8, 29);
  return (
    <svg aria-hidden viewBox="0 0 58 58" width={64} height={64} fill="none" stroke={g} strokeLinecap="round" strokeLinejoin="round" style={{ filter: 'drop-shadow(0 0 6px rgba(255,205,130,.75)) drop-shadow(0 1px 2px rgba(40,20,0,.6))' }} data-icon="sigil-stop">
      <defs>
        <radialGradient id="sigil-stop-plate" cx="40%" cy="35%" r="75%">
          <stop offset="0%" stopColor="#3b2b60" />
          <stop offset="100%" stopColor="#111748" />
        </radialGradient>
      </defs>
      <rect x="6" y="6" width="46" height="46" rx="11" fill="url(#sigil-stop-plate)" strokeWidth="2.2" />
      <rect x="11" y="11" width="36" height="36" rx="7" strokeWidth="0.85" strokeOpacity="0.75" strokeDasharray="3 2.2" />
      {/* studs at the sides */}
      {[
        [29, 6],
        [52, 29],
        [29, 52],
        [6, 29],
      ].map(([x, y]) => (
        <path key={`${x}-${y}`} d={`M${x} ${y - 3}L${x + 3} ${y}L${x} ${y + 3}L${x - 3} ${y}Z`} fill={g} stroke="none" />
      ))}
      {/* corner flourishes */}
      <path d="M15 19Q15 15 19 15M39 15Q43 15 43 19M43 39Q43 43 39 43M19 43Q15 43 15 39" strokeWidth="1" strokeOpacity="0.8" />
      <polygon points={a} strokeWidth="1.2" />
      <polygon points={b} strokeWidth="1.2" />
      <circle cx="29" cy="29" r="2" fill={g} stroke="none" />
    </svg>
  );
}

/** the gold-line language of the small buttons beside the mic (✕, ⌨) */
export const MOON_SMALL =
  'grid h-12 w-12 shrink-0 place-items-center rounded-full border border-[rgba(232,205,140,.45)] bg-[radial-gradient(circle_at_35%_30%,rgba(40,48,110,.9),rgba(10,14,48,.92))] text-[#f1dfae] shadow-[0_6px_18px_rgba(0,0,0,.4),inset_0_1px_0_rgba(255,236,190,.15)] backdrop-blur-md transition active:scale-95 disabled:opacity-40';
