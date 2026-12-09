'use client';

import { MicAura } from '@/components/mic/MicAura';
import { ListenAura } from './ListenAura';
import { activeQualities } from '@/lib/player/adaptiveQuality';
import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * The ダチ talk's one big mic, in the Moon temple's own language (client 2026-12-09: 「マイクのデザインをもうちょっとこの UI
 * にあったような神秘的なちょっといい感じにしてほしい」): a moonstone orb with a crescent glint, held in a thin gold ring
 * engraved with constellation dots and four small marks (the familiars' moon and sun, a star, a rune) that turns very
 * slowly. While it listens the ring warms and its dots light up with the voice (the level, eased like MicAura). SVG and
 * CSS only — no paintings.
 *
 * Restraint: the turning stops with prefers-reduced-motion, and when a heavy show on the page has thinned its effects
 * (lib/player/adaptiveQuality fx < 1) the ring stands still and the glow is plain. The button itself never moves or
 * resizes (the tap guard counts on a mic that stays put): only the light around it changes.
 */

export const MOON_MIC = 120;
const BOX = 156;
const DOTS = 28;

/** where the constellation dots sit on the ring (a few left out, the way stars are not evenly spaced) */
export function ringDots(n = DOTS, r = 70, c = BOX / 2): { x: number; y: number; big: boolean }[] {
  const out: { x: number; y: number; big: boolean }[] = [];
  for (let i = 0; i < n; i++) {
    // the quarters carry the marks: no dots there
    if (i % 7 === 0) continue;
    const a = (i / n) * Math.PI * 2 - Math.PI / 2 + (i % 3 === 0 ? 0.04 : i % 3 === 1 ? -0.03 : 0);
    // rounded: the server's and the browser's number printing must match (hydration)
    out.push({ x: Math.round((c + Math.cos(a) * r) * 100) / 100, y: Math.round((c + Math.sin(a) * r) * 100) / 100, big: i % 5 === 2 });
  }
  return out;
}

/** the four marks at the quarters: moon (top), star (right), sun (bottom), rune (left) */
function Marks({ c, r }: { c: number; r: number }) {
  const at = (deg: number) => {
    const a = (deg * Math.PI) / 180 - Math.PI / 2;
    return { x: Math.round((c + Math.cos(a) * r) * 100) / 100, y: Math.round((c + Math.sin(a) * r) * 100) / 100 };
  };
  const m = at(0);
  const s = at(90);
  const u = at(180);
  const n = at(270);
  return (
    <g fill="none" stroke="currentColor" strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round">
      {/* a crescent */}
      <path d={`M ${m.x + 2.6} ${m.y - 4.2} A 4.6 4.6 0 1 0 ${m.x + 2.6} ${m.y + 4.2} A 3.5 3.5 0 1 1 ${m.x + 2.6} ${m.y - 4.2} Z`} fill="currentColor" stroke="none" />
      {/* a four-point star */}
      <path d={`M ${s.x} ${s.y - 4.6} Q ${s.x + 0.8} ${s.y - 0.8} ${s.x + 4.6} ${s.y} Q ${s.x + 0.8} ${s.y + 0.8} ${s.x} ${s.y + 4.6} Q ${s.x - 0.8} ${s.y + 0.8} ${s.x - 4.6} ${s.y} Q ${s.x - 0.8} ${s.y - 0.8} ${s.x} ${s.y - 4.6} Z`} fill="currentColor" stroke="none" />
      {/* a sun: a ring with short rays */}
      <circle cx={u.x} cy={u.y} r={2.1} />
      {[0, 60, 120, 180, 240, 300].map((d) => {
        const a = (d * Math.PI) / 180;
        const f = (n: number) => Math.round(n * 100) / 100;
        return <line key={d} x1={f(u.x + Math.cos(a) * 3.4)} y1={f(u.y + Math.sin(a) * 3.4)} x2={f(u.x + Math.cos(a) * 4.9)} y2={f(u.y + Math.sin(a) * 4.9)} />;
      })}
      {/* a rune: a stave with two branches */}
      <path d={`M ${n.x} ${n.y - 4.4} V ${n.y + 4.4} M ${n.x} ${n.y - 1.2} L ${n.x + 3} ${n.y - 4} M ${n.x} ${n.y + 1.2} L ${n.x - 3} ${n.y - 1.6}`} />
    </g>
  );
}

/** the eased voice level for the dots (fast attack, slow release) — one rAF loop only while listening */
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
  // a heavy show thinned its effects: the ring stands still (checked when the mic is shown and at each start)
  const [thin, setThin] = useState(false);
  useEffect(() => setThin(activeQualities().some((q) => q.fx < 1)), [active]);
  const v = useEased(level ?? 0, active);
  const dots = ringDots();
  const c = BOX / 2;
  return (
    <span className="moon-mic relative grid place-items-center" style={{ width: BOX, height: BOX }} data-thin={thin ? '1' : undefined}>
      <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ width: MOON_MIC, height: MOON_MIC }}>
        <MicAura level={level} active={active} testId="mic-ring" />
      </span>
      {/* client 2026-12-09: listening is unmistakable — the veil, the light rising with the voice, 「きいてるよ…」 */}
      <ListenAura active={active} level={v} thin={thin} size={MOON_MIC} />
      {/* the engraved ring: gold hairlines, constellation dots, the four marks — slowly turning */}
      <svg
        aria-hidden
        viewBox={`0 0 ${BOX} ${BOX}`}
        width={BOX}
        height={BOX}
        className="moon-mic-ring pointer-events-none absolute inset-0"
        style={{ color: active ? '#ffe2a6' : '#e8cd8c', transition: 'color .4s ease, filter .4s ease', filter: thin ? undefined : active ? `drop-shadow(0 0 ${(4 + v * 8).toFixed(1)}px rgba(255,205,130,${(0.45 + v * 0.45).toFixed(2)}))` : 'drop-shadow(0 0 3px rgba(232,205,140,.35))' }}
        data-testid="moon-mic-ring"
        data-level={v.toFixed(2)}
      >
        <circle cx={c} cy={c} r={75} fill="none" stroke="currentColor" strokeOpacity={active ? 0.6 : 0.42} strokeWidth={0.8} strokeDasharray="0.8 3.2" />
        <circle cx={c} cy={c} r={70} fill="none" stroke="currentColor" strokeOpacity={active ? 0.35 : 0.22} strokeWidth={0.6} />
        <circle cx={c} cy={c} r={65} fill="none" stroke="currentColor" strokeOpacity={active ? 0.85 : 0.7} strokeWidth={1.3} />
        <g className={thin ? undefined : 'moon-mic-turn'} style={{ transformOrigin: `${c}px ${c}px` }}>
          {dots.map((d, i) => (
            <circle key={i} cx={d.x} cy={d.y} r={d.big ? 1.9 : 1.2} fill="currentColor" opacity={active ? Math.min(1, 0.45 + v * 0.9 * (0.55 + ((i * 37) % 10) / 22)) : d.big ? 0.9 : 0.6} />
          ))}
          <g opacity={active ? 0.8 + v * 0.2 : 0.95}>
            <Marks c={c} r={70} />
          </g>
        </g>
      </svg>
      <button
        data-testid={testId}
        type="button"
        disabled={disabled || busy}
        aria-label={label}
        aria-pressed={active}
        onClick={onClick}
        className="relative grid place-items-center overflow-hidden rounded-full text-[#141a4a] transition-[filter,opacity] duration-300 active:brightness-95 disabled:opacity-35"
        style={{
          width: MOON_MIC,
          height: MOON_MIC,
          // moonstone: pearl at the light, a blue depth, a warmer pearl while it listens
          background: active
            ? 'radial-gradient(circle at 34% 26%,#fffdf6 0%,#fdf0d8 26%,#e9c79a 60%,#6e4f86 100%)'
            : 'radial-gradient(circle at 34% 26%,#ffffff 0%,#e6e9ff 24%,#a8b3ef 58%,#3d4793 100%)',
          boxShadow: active
            ? 'inset 0 -10px 22px rgba(60,30,80,.4),inset 0 2px 6px rgba(255,255,255,.6),0 0 0 1.5px rgba(255,226,166,.95),0 10px 30px rgba(0,0,0,.45),0 0 54px rgba(255,190,120,.55)'
            : 'inset 0 -12px 24px rgba(20,26,80,.45),inset 0 2px 6px rgba(255,255,255,.7),0 0 0 1.5px rgba(232,205,140,.9),0 10px 30px rgba(0,0,0,.45),0 0 40px rgba(150,170,255,.4)',
        }}
      >
        {/* the crescent glint on the stone's upper left */}
        <span aria-hidden className="pointer-events-none absolute left-[15%] top-[11%] h-[38%] w-[38%] rounded-full" style={{ background: 'radial-gradient(circle at 30% 30%,rgba(255,255,255,.85),rgba(255,255,255,0) 62%)', maskImage: 'radial-gradient(circle at 70% 70%,transparent 46%,#000 48%)', WebkitMaskImage: 'radial-gradient(circle at 70% 70%,transparent 46%,#000 48%)' }} />
        {/* a faint inner circle, as if carved */}
        <span aria-hidden className="pointer-events-none absolute inset-[9px] rounded-full border border-white/25" />
        <span className="relative">{busy ? <span className="block h-8 w-8 animate-spin rounded-full border-[3px] border-[#141a4a]/25 border-t-[#141a4a]" /> : children}</span>
      </button>
      <style>{`
        @keyframes moon-mic-turn { to { transform: rotate(360deg); } }
        .moon-mic-turn { animation: moon-mic-turn 90s linear infinite; }
        .moon-mic[data-thin] .moon-mic-turn { animation: none; }
        @media (prefers-reduced-motion: reduce) { .moon-mic-turn { animation: none; } }
      `}</style>
    </span>
  );
}

/** "this ends it": a gold-rimmed rounded square on the stone, glowing softly */
export function StopGlyph() {
  return <span className="block h-[30px] w-[30px] rounded-[9px] border-[1.5px] border-[#ffe2a6] bg-[radial-gradient(circle_at_40%_35%,#3a2a5a,#141a4a)] shadow-[0_0_12px_rgba(255,205,130,.7),inset_0_1px_2px_rgba(255,255,255,.25)]" />;
}

/** the gold-line language of the small buttons beside the mic (✕, ⌨) */
export const MOON_SMALL =
  'grid h-12 w-12 shrink-0 place-items-center rounded-full border border-[rgba(232,205,140,.45)] bg-[radial-gradient(circle_at_35%_30%,rgba(40,48,110,.9),rgba(10,14,48,.92))] text-[#f1dfae] shadow-[0_6px_18px_rgba(0,0,0,.4),inset_0_1px_0_rgba(255,236,190,.15)] backdrop-blur-md transition active:scale-95 disabled:opacity-40';
