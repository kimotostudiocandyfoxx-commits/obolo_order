'use client';

import { BODY, DISPLAY, emphasisMask } from './RuneText';

/**
 * client 2026-12-13 (chat style lab v2) — more impact for the two new chat styles:
 *  - ImpactText: L1 stays calm and readable; L2 / L3 characters SLAM in (big → size with an overshoot, a flash), the
 *    emphasis words gilded (divine) or inked huge (manga)
 *  - Onomatopoeia: ゴゴゴ / ドドド floating by the speaker — elegant gold mincho (divine) or heavy outlined katakana (manga)
 *  - MangaBubble, MangaBackdrop, MangaCutIn: the battle-manga look made in code (screentone, speed lines, ink panels)
 * All time-driven (`ms` / `p`), so the lab can render any frame for its recording. `still` = reduced motion.
 */
export const MANGA_FONT_HREF = 'https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Zen+Kaku+Gothic+New:wght@900&display=swap';
export const MANGA_HEAD = "'Dela Gothic One', 'Zen Kaku Gothic New', 'Hiragino Kaku Gothic ProN', sans-serif";
export const MANGA_BODY = "'Zen Kaku Gothic New', 'Hiragino Kaku Gothic ProN', sans-serif";

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => 1 - (1 - clamp(x)) ** 3;
/** a back-out ease: overshoots past 1 then settles (the slam) */
const backOut = (x: number) => {
  const t = clamp(x) - 1;
  return 1 + t * t * (2.8 * t + 1.8);
};

export function ImpactText({ text, ms, msPerChar, level, hue, style, still = false }: { text: string; ms: number; msPerChar: number; level: 1 | 2 | 3; hue: number; style: 'divine' | 'manga'; still?: boolean }) {
  const ch = [...text];
  const mask = emphasisMask(text);
  const big = level >= 2;
  const glow = `hsl(${hue} 90% 72%)`;
  return (
    <span style={{ fontFamily: style === 'manga' ? MANGA_BODY : BODY, letterSpacing: style === 'manga' ? '0' : '0.02em' }}>
      {ch.map((c, i) => {
        const age = still ? 9999 : ms - i * msPerChar;
        if (age < 0) return <span key={i} style={{ opacity: 0 }}>{c}</span>;
        const emph = mask[i] || (level === 3 && style === 'manga');
        const dur = big ? 170 : 360;
        const k = clamp(age / dur);
        // L1: a soft bloom; L2/L3: the slam (from 2.4× with an overshoot)
        const s = big ? (k < 1 ? 2.4 - 1.4 * backOut(k) : 1) : 1 + (1 - k) * 0.1;
        const size = emph && big ? (level === 3 ? '1.45em' : '1.25em') : undefined;
        const base: React.CSSProperties = { display: 'inline-block', transform: `scale(${s}) translateY(${big ? 0 : (1 - k) * 4}px)`, opacity: big ? Math.min(1, k * 3) : Math.min(1, 0.25 + k * 1.2), fontSize: size };
        if (style === 'manga') {
          return (
            <span
              key={i}
              style={{
                ...base,
                fontFamily: emph ? MANGA_HEAD : MANGA_BODY,
                fontWeight: 900,
                color: emph ? '#111' : '#141414',
                WebkitTextStroke: emph && big ? '1px #111' : undefined,
                textShadow: emph && big ? '3px 3px 0 #fff, -2px -2px 0 #fff, 2px -2px 0 #fff, -2px 2px 0 #fff' : undefined,
                rotate: emph && big ? `${((i % 3) - 1) * 4}deg` : undefined,
              }}
            >
              {c}
            </span>
          );
        }
        const flash = big ? clamp(1 - age / 260) : 0;
        return (
          <span
            key={i}
            style={{
              ...base,
              fontFamily: emph ? DISPLAY : undefined,
              fontWeight: emph ? 800 : 700,
              ...(emph
                ? { backgroundImage: 'linear-gradient(180deg,#fffbe8 0%,#f7d77d 55%,#c8902e 100%)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', filter: `drop-shadow(0 0 ${4 + flash * 22}px ${glow}) drop-shadow(0 1px 1px rgba(0,0,0,.6))` }
                : { color: '#fbf8ff', textShadow: `0 0 ${3 + flash * 18}px ${glow}, 0 1px 2px rgba(0,0,0,0.6)` }),
            }}
          >
            {c}
          </span>
        );
      })}
    </span>
  );
}

/** ゴゴゴ / ドドド by the speaker: `age` seconds since it started; `side` −1 left / 1 right */
export function Onomatopoeia({ word, age, style, hue, side = 1, top = '30%', still = false }: { word: string; age: number; style: 'divine' | 'manga'; hue: number; side?: 1 | -1; top?: string; still?: boolean }) {
  const a = still ? 1 : clamp(age / 0.25) * clamp((2.6 - age) / 0.5);
  if (a <= 0) return null;
  const chars = [...word];
  return (
    <div aria-hidden className="pointer-events-none absolute z-20 flex flex-col items-center" style={{ top, [side === 1 ? 'right' : 'left']: '5%', opacity: a } as React.CSSProperties}>
      {chars.map((c, i) => {
        const wob = still ? 0 : Math.sin(age * 18 + i * 2) * (style === 'manga' ? 3 : 1.2);
        const drift = still ? 0 : -age * 10 * (i + 1) * 0.3;
        return style === 'manga' ? (
          <span
            key={i}
            style={{
              fontFamily: MANGA_HEAD,
              fontSize: 64 - i * 5,
              lineHeight: 0.95,
              color: '#1a1325',
              WebkitTextStroke: '2px #fff',
              textShadow: '4px 4px 0 #fff, 0 0 14px rgba(0,0,0,.35)',
              transform: `translate(${wob}px, ${drift}px) rotate(${side * (8 + i * 5)}deg) skewX(-8deg)`,
            }}
          >
            {c}
          </span>
        ) : (
          <span
            key={i}
            style={{
              fontFamily: DISPLAY,
              fontWeight: 800,
              fontSize: 66 - i * 5,
              lineHeight: 1,
              WebkitTextStroke: '1.5px rgba(40,20,0,.55)',
              backgroundImage: `linear-gradient(180deg,#fff6d6,#f2c66a 60%,hsl(${hue} 70% 55%))`,
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
              filter: `drop-shadow(0 0 14px hsl(${hue} 90% 70% / .95)) drop-shadow(0 2px 3px rgba(0,0,0,.7))`,
              transform: `translate(${wob}px, ${drift}px) rotate(${side * (6 + i * 4)}deg)`,
            }}
          >
            {c}
          </span>
        );
      })}
    </div>
  );
}

/** the manga speech balloon: white, thick ink outline, spiky on L2/L3 */
export function MangaBubble({ name, level, children }: { name: string; level: 1 | 2 | 3; children: React.ReactNode }) {
  const spiky = level >= 2;
  return (
    <div className="relative">
      <div
        className="relative px-5 pb-4 pt-5"
        style={{
          background: '#fff',
          border: '4px solid #111',
          borderRadius: spiky ? 6 : '46% 54% 50% 50% / 44% 46% 54% 56%',
          clipPath: spiky ? 'polygon(0% 8%,6% 0%,14% 7%,22% 0%,30% 6%,40% 0%,50% 6%,60% 0%,70% 6%,80% 0%,88% 7%,95% 0%,100% 9%,96% 26%,100% 45%,95% 62%,100% 82%,94% 92%,100% 100%,86% 95%,74% 100%,62% 94%,50% 100%,38% 94%,26% 100%,14% 95%,4% 100%,6% 86%,0% 68%,5% 50%,0% 32%,4% 18%)' : undefined,
          boxShadow: '6px 6px 0 rgba(0,0,0,.85)',
        }}
      >
        <div className={level >= 2 ? 'text-[22px] leading-[1.45]' : 'text-[18px] leading-[1.6]'}>{children}</div>
      </div>
      <div className="absolute -top-4 left-4 bg-[#111] px-3 py-[2px] text-[13px] tracking-[0.2em] text-white" style={{ fontFamily: MANGA_HEAD, transform: 'skewX(-12deg)' }}>
        {name}
      </div>
    </div>
  );
}

/** the battle-manga backdrop over the place: paper tone, screentone, speed lines toward the speaker on L2/L3 */
export function MangaBackdrop({ level, t, still = false }: { level: 1 | 2 | 3; t: number; still?: boolean }) {
  const spin = still ? 0 : t * (level === 3 ? 40 : 12);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {/* the place, inked: high contrast, desaturated, a warm paper tone */}
      <div className="absolute inset-0" style={{ background: 'rgba(245,238,222,0.32)', mixBlendMode: 'screen' }} />
      {/* screentone dots */}
      <div className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(rgba(0,0,0,.55) 1.1px, transparent 1.4px)', backgroundSize: '6px 6px', opacity: 0.35, mixBlendMode: 'multiply' }} />
      {level >= 2 && (
        <div
          className="absolute"
          style={{
            inset: '-30%',
            background: `repeating-conic-gradient(from ${spin}deg at 50% 62%, rgba(0,0,0,${level === 3 ? 0.85 : 0.55}) 0deg 1.4deg, transparent 1.4deg ${level === 3 ? 4 : 6}deg)`,
            maskImage: 'radial-gradient(circle at 50% 62%, transparent 26%, #000 58%)',
            WebkitMaskImage: 'radial-gradient(circle at 50% 62%, transparent 26%, #000 58%)',
          }}
        />
      )}
      {/* the ink frame of the panel */}
      <div className="absolute inset-[10px] border-[5px] border-black" style={{ boxShadow: '0 0 0 9999px rgba(250,246,236,1)' }} />
    </div>
  );
}

/**
 * the battle-manga special move (≈1.7 s, p 0→1): a diagonal ink panel slams in, black/white speed burst, the L3 pose
 * huge with an ink outline, a white flash, the move's name in heavy brush katakana, ドンッ.
 */
export function MangaCutIn({ p, pose, name, shout, hue, still = false }: { p: number; pose: string; name: string; shout: string; hue: number; still?: boolean }) {
  const t = still ? 0.55 : clamp(p);
  const alpha = Math.min(ease(t / 0.1), 1 - ease((t - 0.9) / 0.1));
  if (alpha <= 0) return null;
  const slide = 1 - ease(t / 0.18);
  const zoom = 1.25 - 0.2 * ease(t / 0.4);
  const flash = clamp(1 - Math.abs(t - 0.2) / 0.07);
  const shake = still ? 0 : Math.sin(t * 90) * 6 * clamp(1 - Math.abs(t - 0.22) / 0.15);
  const banner = ease((t - 0.3) / 0.15);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-40 overflow-hidden" style={{ opacity: alpha, transform: `translate(${shake}px, ${-shake * 0.6}px)` }}>
      <div className="absolute inset-0 bg-white" />
      {/* the diagonal panel in the persona's colour, with speed lines */}
      <div
        className="absolute"
        style={{
          inset: '-10%',
          clipPath: 'polygon(0 18%, 100% 4%, 100% 86%, 0 100%)',
          transform: `translateX(${slide * -110}%)`,
          background: `repeating-linear-gradient(100deg, #000 0 3px, transparent 3px 14px), linear-gradient(100deg, hsl(${hue} 80% 45%), hsl(${(hue + 30) % 360} 90% 60%))`,
        }}
      />
      <div
        className="absolute"
        style={{ inset: '-40%', background: 'repeating-conic-gradient(from 0deg at 50% 50%, rgba(0,0,0,.9) 0 1.2deg, transparent 1.2deg 5deg)', maskImage: 'radial-gradient(circle, transparent 30%, #000 60%)', WebkitMaskImage: 'radial-gradient(circle, transparent 30%, #000 60%)' }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={pose} alt="" className="absolute bottom-0 left-1/2 h-[96%] max-w-none select-none" style={{ transform: `translateX(-50%) scale(${zoom})`, transformOrigin: '50% 30%', filter: 'drop-shadow(0 0 0 #000) drop-shadow(3px 0 0 #000) drop-shadow(-3px 0 0 #000) drop-shadow(0 3px 0 #000) drop-shadow(0 -3px 0 #000) contrast(1.15)' }} />
      <div className="absolute inset-0 bg-white" style={{ opacity: flash * 0.5 }} />
      {/* the move's name */}
      <div className="absolute inset-x-0 top-[9%] flex flex-col items-center" style={{ opacity: banner, transform: `scale(${1.6 - 0.6 * banner}) rotate(-6deg)` }}>
        <div className="bg-black px-3 py-1 text-[15px] tracking-[0.3em] text-white" style={{ fontFamily: MANGA_HEAD }}>
          {name}
        </div>
        <div className="mt-2 text-center leading-[1.05]" style={{ fontFamily: MANGA_HEAD, fontSize: 44, color: '#fff', WebkitTextStroke: '3px #111', textShadow: '5px 5px 0 #111' }}>
          {shout}
        </div>
      </div>
      <div className="absolute bottom-[12%] right-[6%]" style={{ fontFamily: MANGA_HEAD, fontSize: 72, color: '#111', WebkitTextStroke: '3px #fff', transform: `rotate(12deg) scale(${0.6 + 0.4 * banner})`, opacity: banner }}>
        ドンッ
      </div>
    </div>
  );
}

/** a long line steps down in size so it keeps to about three lines (the old chat's rule, a little bigger) */
const fitOf = (n: number) => (n <= 6 ? 1.5 : n <= 9 ? 1.3 : n <= 13 ? 1.12 : n <= 18 ? 0.98 : n <= 26 ? 0.86 : 0.74);

/**
 * client 2026-12-13 (chat style lab v3): NO bubble — the line lands big and loud over the scene like the old chat's
 * lyric words (ChatLyric), in the lower middle over the speaker; it may cover the characters.
 *  - divine: luminous gold/silver mincho display type, a dark outline for readability, glow + bloom; emphasis gilded
 *  - manga: heavy brush-like gothic, thick black outline with a white rim, impact lettering, tilted hit words
 * L1 is already large and readable; L2 / L3 bigger, each character slams in, the line shakes when a hit word lands.
 * A long line wraps over up to three lines (the size steps down with the length). `still` = reduced motion.
 */
/** the characters of a lyric line, each with its slam and colour (shared by BigLyric and FramedLyric) */
function lyricParts({ text, ms, msPerChar, level, hue, style, still }: { text: string; ms: number; msPerChar: number; level: 1 | 2 | 3; hue: number; style: 'divine' | 'manga'; still: boolean }) {
  const ch = [...text];
  const mask = emphasisMask(text);
  const big = level >= 2;
  const manga = style === 'manga';
  const lvScale = level === 3 ? (manga ? 1.18 : 1.28) : level === 2 ? 1.14 : 1;
  const fit = fitOf(ch.length) * lvScale;
  // the line shakes for a moment as each hit (emphasis) character lands
  let shakeK = 0;
  if (big && !still) {
    ch.forEach((_, i) => {
      if (!mask[i] && level !== 3) return;
      const a = ms - i * msPerChar;
      if (a >= 0 && a < 220) shakeK = Math.max(shakeK, 1 - a / 220);
    });
  }
  const sx = still ? 0 : Math.sin(ms * 0.09) * 7 * shakeK;
  const sy = still ? 0 : Math.cos(ms * 0.07) * 5 * shakeK;
  const glow = `hsl(${hue} 90% 72%)`;
  const spans = ch.map((c, i) => {
    const age = still ? 9999 : ms - i * msPerChar;
    if (age < 0) return <span key={i} style={{ opacity: 0 }}>{c}</span>;
    const emph = mask[i] || (level === 3 && !manga);
    const dur = big ? 180 : 150;
    const k = clamp(age / dur);
    // L1: a quick pop (from 1.35×); L2/L3: the slam (from 2.6× with an overshoot)
    const sc = still ? 1 : big ? (k < 1 ? 2.6 - 1.6 * backOut(k) : 1) : k < 1 ? 1.35 - 0.35 * ease(k) : 1;
    const size = emph && big ? (level === 3 ? (manga ? '1.22em' : '1.18em') : '1.32em') : undefined;
    const tilt = manga && emph && big ? ((i % 3) - 1) * 6 : 0;
    const flash = big && !still ? clamp(1 - age / 260) : 0;
    const base: React.CSSProperties = {
      display: 'inline-block',
      transform: `scale(${sc}) rotate(${tilt}deg)`,
      opacity: still ? 1 : Math.min(1, k * 2.4),
      fontSize: size,
      paintOrder: 'stroke fill',
    } as React.CSSProperties;
    if (manga) {
      const hit = emph && big;
      return (
        <span
          key={i}
          style={{
            ...base,
            fontFamily: MANGA_BODY,
            fontWeight: 900,
            color: hit ? `hsl(${hue} 95% 60%)` : '#ffffff',
            WebkitTextStroke: hit ? '0.07em #0d0a12' : '0.075em #0d0a12',
            // a hard ink drop shadow: impact lettering
            textShadow: hit ? '0.07em 0.07em 0 #0d0a12, 0 0 0.25em rgba(255,255,255,.55)' : '0.06em 0.06em 0 #0d0a12',
          }}
        >
          {c}
        </span>
      );
    }
    return (
      <span
        key={i}
        style={{
          ...base,
          color: emph ? '#ffd76a' : '#fdfaff',
          WebkitTextStroke: '0.085em rgba(20,8,0,.95)',
          textShadow: `0 0 ${0.18 + flash * 0.6}em ${emph ? 'rgba(255,214,110,.95)' : glow}, 0 0 ${0.45 + flash * 0.9}em ${emph ? 'rgba(255,180,60,.6)' : `hsl(${hue} 90% 65% / .55)`}, 0 0.06em 0.05em rgba(0,0,0,.8)`,
        } as React.CSSProperties}
      >
        {c}
      </span>
    );
  });
  const lineStyle = {
    fontFamily: manga ? MANGA_HEAD : DISPLAY,
    fontWeight: 800,
    lineHeight: 1.18,
    letterSpacing: manga ? '0' : '.02em',
    lineBreak: 'strict',
    wordBreak: 'normal',
    overflowWrap: 'anywhere',
    fontFeatureSettings: '"palt" 1',
  } as React.CSSProperties;
  const nameStyle = {
    fontFamily: manga ? MANGA_HEAD : DISPLAY,
    fontWeight: 800,
    fontSize: 15,
    letterSpacing: '.18em',
    color: manga ? '#fff' : `hsl(${hue} 85% 78%)`,
    WebkitTextStroke: manga ? '3px #0d0a12' : '2.5px rgba(10,4,20,.85)',
    paintOrder: 'stroke fill',
    textShadow: manga ? '3px 3px 0 #0d0a12' : `0 0 10px hsl(${hue} 90% 60% / .9)`,
    transform: manga ? 'skewX(-10deg)' : undefined,
  } as React.CSSProperties;
  return { spans, sx, sy, fit, lineStyle, nameStyle };
}

/**
 * client 2026-12-13 (chat style lab v3): NO bubble — the line lands big and loud over the scene like the old chat's
 * lyric words (ChatLyric), in the lower middle over the speaker; it may cover the characters.
 *  - divine: luminous gold/silver mincho display type, a dark outline for readability, glow + bloom; emphasis gilded
 *  - manga: heavy brush-like gothic, thick black outline with a white rim, impact lettering, tilted hit words
 * L1 is already large and readable; L2 / L3 bigger, each character slams in, the line shakes when a hit word lands.
 * A long line wraps over up to three lines (the size steps down with the length). `still` = reduced motion.
 */
export function BigLyric({ text, name, ms, msPerChar, level, hue, style, still = false }: { text: string; name: string; ms: number; msPerChar: number; level: 1 | 2 | 3; hue: number; style: 'divine' | 'manga'; still?: boolean }) {
  const { spans, sx, sy, fit, lineStyle, nameStyle } = lyricParts({ text, ms, msPerChar, level, hue, style, still });
  return (
    <div style={{ transform: `translate(${sx}px, ${sy}px)` }}>
      <div className="mb-1 text-center" style={nameStyle}>
        {name}
      </div>
      <div className="text-center" style={{ ...lineStyle, fontSize: `calc(clamp(30px, 8.6vw, 54px) * ${fit})` }}>
        {spans}
      </div>
    </div>
  );
}

/** the font size (px) a line is set at for a screen `w` wide (FramedLyric's line breaking) */
export const lyricPx = (w: number, n: number, level: 1 | 2 | 3, style: 'divine' | 'manga') => Math.min(54, Math.max(30, w * 0.086)) * fitOf(n) * (level === 3 ? (style === 'manga' ? 1.18 : 1.28) : level === 2 ? 1.14 : 1);

/** a line broken into display lines of at most `max` characters, at a natural break (、。！？ space) when one is near */
export function splitLyric(text: string, max: number): [number, number][] {
  const ch = [...text];
  const out: [number, number][] = [];
  let i = 0;
  const brk = /[、。，,！!？?…\s」』）)]/;
  while (i < ch.length) {
    let end = Math.min(ch.length, i + Math.max(2, max));
    if (end < ch.length) {
      let found = false;
      for (let j = end; j > i + Math.max(2, Math.floor(max * 0.55)); j--)
        if (brk.test(ch[j - 1])) {
          end = j;
          found = true;
          break;
        }
      // none near the end: a break just past it (a line a little long reads better than a word cut in two)
      if (!found)
        for (let j = end + 1; j <= Math.min(ch.length, end + 3); j++)
          if (brk.test(ch[j - 1])) {
            end = j;
            break;
          }
      // never start a line with a closing mark or a small kana
      while (end < ch.length && /[、。！？!?」』）)ーっゃゅょァィゥェォャュョ…]/.test(ch[end]) && end - i < max + 4) end++;
    }
    // a piece of only marks and spaces (a lone 「？」) stays on the line before it
    if (out.length && /^[、。，,！!？?…\s」』）)]+$/.test(ch.slice(i, end).join(''))) out[out.length - 1][1] = end;
    else out.push([i, end]);
    i = end;
  }
  return out;
}

/**
 * client 2026-12-13 (production): the line FRAMES the speaker — its first display line just above their head, the
 * second a little below the bust, any more going on down from there; it may cover the figure. `box`: where the
 * speaker stands on the screen (px within the layer): their head's top, their bust's bottom, their centre, the
 * layer's width, and the lowest the words may go (the dock's top).
 */
export function FramedLyric({ text, name, ms, msPerChar, level, hue, style, still = false, box }: { text: string; name: string; ms: number; msPerChar: number; level: 1 | 2 | 3; hue: number; style: 'divine' | 'manga'; still?: boolean; box: { headTop: number; bust: number; cx: number; w: number; floor: number; ceil: number } }) {
  const { spans, sx, sy, fit, lineStyle, nameStyle } = lyricParts({ text, ms, msPerChar, level, hue, style, still });
  const n = [...text].length;
  const px = lyricPx(box.w, n, level, style);
  const lineH = px * 1.18 * (level >= 2 ? 1.18 : 1);
  // the stressed characters are drawn larger and the type is spaced: ~1.3 em a character keeps a line on one line
  const max = Math.max(4, Math.floor((box.w * 0.92) / (px * 1.3)));
  const lines0 = splitLyric(text, max);
  // a line that ran a little long (kept whole at a natural break): the type shrinks to fit the width
  const longest = Math.max(...lines0.map(([a, b]) => b - a));
  const pxFit = Math.min(px, (box.w * 0.94) / (Math.max(1, longest) * 1.3));
  const lines = lines0;
  const nameH = 24;
  // the first line above the head (with the name over it); no room there: every line goes below the bust
  const roomAbove = box.headTop - box.ceil;
  const above = roomAbove >= lineH + nameH;
  const firstBottom = box.headTop - 4;
  const belowTop = Math.min(box.bust, box.floor - lineH * (lines.length - (above ? 1 : 0)));
  const half = Math.min(box.w * 0.48, Math.max(box.w * 0.5, 160));
  const left = Math.max(0, Math.min(box.w - half * 2, box.cx - half));
  const fs = `${pxFit.toFixed(1)}px`;
  void fit;
  return (
    <div className="pointer-events-none absolute inset-0" style={{ transform: `translate(${sx}px, ${sy}px)` }} data-testid="framed-lyric" data-lines={lines.length} data-above={above ? '1' : '0'}>
      {above ? (
        <div className="absolute text-center" style={{ left, width: half * 2, bottom: `calc(100% - ${firstBottom}px)` }}>
          <div className="mb-0.5" style={nameStyle}>
            {name}
          </div>
          <div style={{ ...lineStyle, fontSize: fs, whiteSpace: 'nowrap' }}>{spans.slice(lines[0][0], lines[0][1])}</div>
        </div>
      ) : null}
      <div className="absolute text-center" style={{ left, width: half * 2, top: above ? belowTop : Math.max(box.ceil, belowTop - nameH) }}>
        {!above && (
          <div className="mb-0.5" style={nameStyle}>
            {name}
          </div>
        )}
        {lines.slice(above ? 1 : 0).map(([a, b]) => (
          <div key={a} style={{ ...lineStyle, fontSize: fs, whiteSpace: 'nowrap' }}>
            {spans.slice(a, b)}
          </div>
        ))}
      </div>
    </div>
  );
}
