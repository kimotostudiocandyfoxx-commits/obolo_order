'use client';

import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';

/**
 * Story plan WP1 (M-R454・M-R455, spell_cards_spec §1.4–5): the 錬成陣. The member draws one circle with a finger round a
 * faint guide; the circle drawn is the yes (no 〔使う〕〔やめる〕). Roughly one loop is enough — how well does not matter;
 * after two misses the guide turns by itself and draws it. The drawn ring lights up, the inside (star, runes) writes
 * itself in, rarely in gold. `fizzle` (M-FAST-S003, M-R475〜477): the circle is drawn but the magic does not answer — the
 * pattern flickers and goes out. No mana numbers here on the first trip (the caller decides; none are shown at all).
 *
 * `onDone('cast' | 'fizzle')` when it finishes; `onCancel` shows the small 〔やめる〕.
 * Accessibility: a small 「ここをタップしても描けるよ」 button draws it for whoever cannot draw (keyboard, switch access).
 */
export type RenseiResult = 'cast' | 'fizzle';

const R = 112; // the guide's radius (px, in a 300 × 300 box)
const C = 150;
/** how much of a loop counts (radians): a bit under one full turn */
const LOOP = Math.PI * 2 * 0.82;
/** the rare gold 錬成陣 (spec §1.5) */
const GOLD_ODDS = 1 / 12;

/** pure: does this stroke go round the centre (most of a loop, not too far from the guide)? (tested) */
export function loopOf(points: readonly { x: number; y: number }[], c = { x: C, y: C }, r = R): { turn: number; ok: boolean } {
  if (points.length < 8) return { turn: 0, ok: false };
  let turn = 0;
  let near = 0;
  let prev = Math.atan2(points[0].y - c.y, points[0].x - c.x);
  for (const p of points) {
    const d = Math.hypot(p.x - c.x, p.y - c.y);
    if (d > r * 0.35 && d < r * 1.75) near++;
    const a = Math.atan2(p.y - c.y, p.x - c.x);
    let da = a - prev;
    if (da > Math.PI) da -= Math.PI * 2;
    if (da < -Math.PI) da += Math.PI * 2;
    turn += da;
    prev = a;
  }
  return { turn, ok: Math.abs(turn) >= LOOP && near / points.length > 0.7 };
}

/** the inside that writes itself in: a different pattern each time (seeded) */
function pattern(seed: number) {
  const points = 5 + (seed % 3); // a 5-, 6- or 7-point star
  const rot = (seed % 360) * (Math.PI / 180);
  const star: string[] = [];
  const step = points === 6 ? 2 : 2;
  for (let k = 0; k <= points; k++) {
    const a = rot + ((k * step) % points) * ((Math.PI * 2) / points) - Math.PI / 2;
    star.push(`${k ? 'L' : 'M'}${(C + Math.cos(a) * R * 0.78).toFixed(1)} ${(C + Math.sin(a) * R * 0.78).toFixed(1)}`);
  }
  // a six-point star is two triangles
  const hex =
    points === 6
      ? [0, 1].map((t) => [0, 1, 2, 3].map((k) => { const a = rot + t * (Math.PI / 3) + k * ((Math.PI * 2) / 3) - Math.PI / 2; return `${k ? 'L' : 'M'}${(C + Math.cos(a) * R * 0.78).toFixed(1)} ${(C + Math.sin(a) * R * 0.78).toFixed(1)}`; }).join(' ')).join(' ')
      : null;
  const runes = Array.from({ length: 16 }, (_, k) => {
    const a = rot + (k / 16) * Math.PI * 2;
    const x = C + Math.cos(a) * R * 0.9;
    const y = C + Math.sin(a) * R * 0.9;
    const glyph = ['M-3 -4 L0 4 L3 -4', 'M-3 -4 L3 -4 M0 -4 L0 4', 'M-3 4 L0 -4 L3 4 M-2 1 L2 1', 'M-3 -4 L-3 4 L3 0 Z', 'M0 -4 L3 0 L0 4 L-3 0 Z'][(seed + k) % 5];
    return { x, y, a: (a * 180) / Math.PI + 90, glyph };
  });
  return { star: hex ?? star.join(' '), runes, inner: R * 0.42 };
}

/**
 * 半月編 (story P06 note 8, client 2026-12-11): `tone='silver'` — the 中級 circle's lines shine silver (never the rare gold).
 * `note`: small words under the circle (optional). Client 2026-12-11 (M-R502): the 中級 of the tutorial use mana as usual — no
 * 「お試し」 words; the spell card's 〔使う〕〔やめる〕 carry no numbers. The first trip shows no mana words (M-R455).
 */
export type RenseiTone = 'gold' | 'silver';
export function RenseiCircle({ onDone, onCancel, fizzle, seed: seedIn, tone = 'gold', note, auto = false }: { onDone: (r: RenseiResult) => void; onCancel?: () => void; fizzle?: boolean; seed?: number; tone?: RenseiTone; note?: string | null; /** M-R497 (D07V-S003): it draws itself (no finger, no 〔やめる〕) — the radio's 録音停止 */ auto?: boolean }) {
  const [seed] = useState(() => seedIn ?? Math.floor(Math.random() * 100000));
  const silver = tone === 'silver';
  const gold = useMemo(() => !fizzle && !silver && (seed % 1000) / 1000 < GOLD_ODDS, [seed, fizzle, silver]);
  const p = useMemo(() => pattern(seed), [seed]);
  const [stroke, setStroke] = useState<{ x: number; y: number }[]>([]);
  const [phase, setPhase] = useState<'draw' | 'assist' | 'lit' | 'fizzle' | 'done'>('draw');
  const [misses, setMisses] = useState(0);
  const box = useRef<SVGSVGElement | null>(null);
  const drawing = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const later = (ms: number, f: () => void) => timers.current.push(setTimeout(f, reduced ? Math.min(ms, 300) : ms));
  const light = () => {
    setPhase('lit');
    try {
      navigator.vibrate?.(14);
    } catch {
      /* no vibration */
    }
    if (fizzle) {
      later(1500, () => setPhase('fizzle'));
      later(2900, () => {
        setPhase('done');
        onDone('fizzle');
      });
    } else
      later(2300, () => {
        setPhase('done');
        onDone('cast');
      });
  };
  const assist = () => {
    if (phase !== 'draw') return;
    setStroke([]);
    setPhase('assist');
    later(1300, light);
  };

  // M-R497: drawn by itself at once (the radio's 録音停止)
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(assist, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);

  const at = (e: RPointerEvent<SVGSVGElement>) => {
    const r = box.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 300, y: ((e.clientY - r.top) / r.height) * 300 };
  };
  const down = (e: RPointerEvent<SVGSVGElement>) => {
    if (phase !== 'draw') return;
    drawing.current = true;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setStroke([at(e)]);
  };
  const move = (e: RPointerEvent<SVGSVGElement>) => {
    if (!drawing.current || phase !== 'draw') return;
    const q = at(e);
    setStroke((s) => {
      const next = [...s, q];
      // done as soon as the loop closes (no need to lift the finger)
      if (loopOf(next).ok) {
        drawing.current = false;
        queueMicrotask(light);
      }
      return next;
    });
  };
  const up = () => {
    if (!drawing.current) return;
    drawing.current = false;
    if (phase !== 'draw') return;
    const n = misses + 1;
    setMisses(n);
    setStroke([]);
    if (n >= 2) assist();
  };

  const path = stroke.map((q, k) => `${k ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(' ');
  const lit = phase === 'lit' || phase === 'fizzle' || phase === 'done';
  const metal = silver ? 'url(#rc-silver)' : gold ? 'url(#rc-gold-rich)' : 'url(#rc-gold)';
  const ring = 2 * Math.PI * R;
  const hint = phase === 'draw' ? (misses === 0 ? '指で、まるを描いて！' : 'もう一回！ぐるっと一周！') : phase === 'assist' ? '錬成陣が、ひとりでに……' : null;

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-[radial-gradient(ellipse_at_center,rgba(10,14,48,.35),rgba(2,4,18,.72))]" data-testid="rensei" data-phase={phase} data-gold={gold || undefined} data-tone={tone}>
      <style>{CSS}</style>
      <div className="relative w-[min(86vw,360px)]">
        <svg
          ref={box}
          viewBox="0 0 300 300"
          className="block w-full touch-none select-none"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          role="img"
          aria-label="錬成陣：指で、まるを描く"
        >
          <defs>
            <linearGradient id="rc-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fff1c4" />
              <stop offset=".4" stopColor="#e9c46f" />
              <stop offset=".75" stopColor="#a8742a" />
              <stop offset="1" stopColor="#f6dc93" />
            </linearGradient>
            <linearGradient id="rc-gold-rich" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fffbe8" />
              <stop offset=".3" stopColor="#ffd56a" />
              <stop offset=".6" stopColor="#fff2c4" />
              <stop offset="1" stopColor="#e0a22a" />
            </linearGradient>
            <linearGradient id="rc-silver" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset=".35" stopColor="#d6dceb" />
              <stop offset=".7" stopColor="#8e97ad" />
              <stop offset="1" stopColor="#eef2fb" />
            </linearGradient>
            <radialGradient id="rc-core" cx=".5" cy=".5" r=".5">
              <stop offset="0" stopColor={gold ? 'rgba(255,220,130,.55)' : silver ? 'rgba(210,222,255,.45)' : 'rgba(150,190,255,.38)'} />
              <stop offset="1" stopColor="rgba(0,0,0,0)" />
            </radialGradient>
            <filter id="rc-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="2.4" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {/* the faint guide (dashed, breathing) */}
          {!lit && <circle cx={C} cy={C} r={R} fill="none" stroke="rgba(240,215,150,.38)" strokeWidth="1.4" strokeDasharray="3 7" className="rc-guide" />}
          {/* the guide drawing itself (after two misses, or the button) */}
          {phase === 'assist' && <circle cx={C} cy={C} r={R} fill="none" stroke={metal} strokeWidth="3.2" strokeLinecap="round" filter="url(#rc-glow)" style={{ strokeDasharray: ring, strokeDashoffset: ring, animation: 'rc-draw 1.2s ease-in-out forwards', transformOrigin: 'center', transform: 'rotate(-90deg)' }} />}
          {/* the finger's line */}
          {phase === 'draw' && path && <path d={path} fill="none" stroke={metal} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" filter="url(#rc-glow)" />}
          {lit && (
            <g className={phase === 'fizzle' ? 'rc-fizzle' : 'rc-lit'} filter="url(#rc-glow)">
              <circle cx={C} cy={C} r={R * 1.04} fill="url(#rc-core)" stroke="none" className="rc-core" />
              <circle cx={C} cy={C} r={R} fill="none" stroke={metal} strokeWidth="3.4" />
              <circle cx={C} cy={C} r={R * 0.96} fill="none" stroke={metal} strokeWidth=".9" opacity=".8" />
              {/* the inside writes itself in */}
              <g className={reduced ? undefined : 'rc-spin'}>
                <path d={p.star} fill="none" stroke={metal} strokeWidth="1.5" strokeLinejoin="round" pathLength={1} className="rc-write" style={{ animationDelay: '.15s' }} />
                <circle cx={C} cy={C} r={p.inner} fill="none" stroke={metal} strokeWidth="1.1" pathLength={1} className="rc-write" style={{ animationDelay: '.55s' }} />
                {p.runes.map((q, k) => (
                  <path key={k} d={q.glyph} transform={`translate(${q.x.toFixed(1)} ${q.y.toFixed(1)}) rotate(${q.a.toFixed(0)})`} fill="none" stroke={metal} strokeWidth="1" strokeLinecap="round" className="rc-rune" style={{ animationDelay: `${0.7 + k * 0.05}s` }} />
                ))}
              </g>
            </g>
          )}
        </svg>
        {hint && (
          <p className="pointer-events-none absolute inset-x-0 -bottom-9 text-center text-[14px] tracking-[.12em] text-[#f3e2b0] [text-shadow:0_1px_4px_#000]" aria-live="polite">
            {hint}
          </p>
        )}
      </div>
      {note && (
        <p className="pointer-events-none absolute inset-x-0 top-[calc(50%+min(43vw,180px)+44px)] text-center text-[11px] tracking-[.1em] text-white/60 [text-shadow:0_1px_3px_#000]" data-testid="rensei-note">
          {note}
        </p>
      )}
      {phase === 'draw' && (
        <div className="absolute inset-x-0 bottom-[calc(28px+env(safe-area-inset-bottom))] flex flex-col items-center gap-2">
          <button type="button" onClick={assist} className="rounded-full px-3 py-1 text-[12px] tracking-[.08em] text-white/55 underline decoration-white/25 underline-offset-4" data-testid="rensei-assist">
            ここをタップしても描けるよ
          </button>
          {onCancel && (
            <button type="button" onClick={onCancel} className="rounded-full border border-[rgba(240,215,150,.35)] bg-[rgba(16,22,64,.46)] px-4 py-1.5 text-[13px] tracking-[.1em] text-[#f3e2b0] backdrop-blur-[8px]" data-testid="rensei-cancel">
              やめる
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const CSS = `
@keyframes rc-breathe{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes rc-draw{to{stroke-dashoffset:0}}
@keyframes rc-write{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes rc-in{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:none}}
@keyframes rc-turn{to{transform:rotate(360deg)}}
@keyframes rc-pulse{0%{opacity:.2}40%{opacity:1}100%{opacity:.75}}
@keyframes rc-out{0%,30%{opacity:1}35%{opacity:.25}40%{opacity:.9}48%{opacity:.15}55%{opacity:.6}100%{opacity:0}}
.rc-guide{animation:rc-breathe 2.4s ease-in-out infinite}
.rc-write{stroke-dasharray:1;stroke-dashoffset:1;animation:rc-write 1s ease-out forwards}
.rc-rune{opacity:0;transform-box:fill-box;transform-origin:center;animation:rc-in .4s ease-out forwards}
.rc-spin{transform-origin:150px 150px;animation:rc-turn 36s linear infinite}
.rc-core{animation:rc-pulse 1.4s ease-out forwards}
.rc-fizzle{animation:rc-out 1.4s ease-in forwards}
@media (prefers-reduced-motion: reduce){.rc-guide,.rc-spin{animation:none}.rc-write{animation-duration:.01s}.rc-rune{animation-duration:.01s}}
`;
