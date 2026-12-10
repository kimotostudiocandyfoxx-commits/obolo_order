'use client';

import { talkRuns, talkSentences, type TalkBeat } from '@obolo/shared';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { tint } from '@/components/player/controls';
import { lyricTokens } from '@/lib/player/cypher/stage';
import { activeQualities } from '@/lib/player/adaptiveQuality';
import type { Cut } from '@/lib/talk/director';
import { gradeFor, particleSpread, particlesFor } from '@/lib/talk/cine';
import { GLOW_REACH, forcedLyricWay, hashOf, lineStyleFor, lyricSkinOf, lyricWayOf, lyricWaysCss, pickLineStyle, seeded, type LineStyle, type LyricOrnament } from '@/lib/talk/lyricWays';

/**
 * 演出つよめ in an ordinary talk (client 2026-12-09): no bubble — the words land like the Saturn cypher's lyrics,
 * word by word as they are said (in time with the mini voice's blips — `shown` is the characters out now).
 *
 * Each line gets a look from lib/talk/lyricWays.ts (its family from its mood, faces and marks → a skin — gold leaf,
 * chrome, neon, ice, fire, candy, ink, rune, hanko, marker, handwriting — an entrance for its plain words and a
 * stronger one for its hit words, ornaments around it, an SFX word at ギャグつよめ, and what the line does when a hit
 * lands: a shake, a flash, a glow pulse). A group's line sits near its speaker with their colour on its edge and their
 * small name. The log keeps plain readable words; prefers-reduced-motion never gets here (the calm bubble instead); a
 * phone that can't keep up (or a heavy show already thinning) gets the light version: no per-character entrances,
 * no lasting motions or glints, no ornaments beyond one.
 */
export interface ChatLyricToken {
  text: string;
  /** where it starts among the plain characters */
  at: number;
  /** the way it comes in (a lyricWays id) */
  way: string;
  /** size (1 = the line's size) */
  size: number;
  /** marked loud (shout / big / bold): in the speaker's colour */
  loud: boolean;
  /** a hit word: the line's strong entrance, the line reacts when it lands */
  hit: boolean;
  /** a small tilt (deg) */
  rot: number;
}

/** pure: a marked line → its words, how each comes in (tests: ChatLyric.test.ts) */
export function chatLyricTokens(marked: string, beats: readonly TalkBeat[] = [], style?: LineStyle): ChatLyricToken[] {
  const runs = talkRuns(marked);
  const plain = runs.map((r) => r.t).join('');
  const chars = [...plain];
  const loudAt = new Set<number>();
  const shoutAt = new Set<number>();
  let off = 0;
  for (const r of runs) {
    const n = [...r.t].length;
    if (r.c === 'b' || r.c === 'big' || r.c === 'shout') for (let i = 0; i < n; i++) loudAt.add(off + i);
    if (r.c === 'shout') for (let i = 0; i < n; i++) shoutAt.add(off + i);
    off += n;
  }
  const st = style ?? pickLineStyle({ text: plain, beats, shout: shoutAt.size > 0, rand: seeded(hashOf(plain)) });
  // each character's sentence
  const sentOf: number[] = new Array(chars.length).fill(0);
  let from = 0;
  talkSentences(plain).forEach((s, k) => {
    const i = plain.indexOf(s, from);
    if (i < 0) return;
    const a = [...plain.slice(0, i)].length;
    for (let j = a; j < a + [...s].length && j < chars.length; j++) sentOf[j] = k;
    from = i + s.length;
  });
  for (let j = 1; j < chars.length; j++) sentOf[j] = Math.max(sentOf[j], sentOf[j - 1]);
  const toks = lyricTokens(plain);
  const marked1 = loudAt.size > 0;
  let cur = 0;
  let hits = 0;
  const maxHits = Math.max(1, Math.floor(toks.length / 3));
  return toks.map((t, k) => {
    const first = [...t.text][0] ?? '';
    let at = cur;
    while (at < chars.length && chars[at] !== first) at++;
    if (at >= chars.length) at = cur;
    const len = [...t.text].length;
    cur = Math.min(chars.length, at + len);
    const beat = beats[Math.min(sentOf[at] ?? 0, Math.max(0, beats.length - 1))];
    let loud = false;
    let shout = false;
    for (let j = at; j < at + len; j++) (loud ||= loudAt.has(j)), (shout ||= shoutAt.has(j));
    const ctx = { beat, loud, shout, big: t.big, index: k, count: toks.length, text: t.text };
    // the line's own sentence may be calmer than the line (a sad second sentence): it whispers
    const sentBlue = beat?.face === 'sad' || beat?.shape === 'whisper' || beat?.in === 'slow';
    // a hit: a marked word (or, with no marks, a big one), at most one in three
    const wantsHit = marked1 ? loud || shout : t.big && !sentBlue;
    const hit = wantsHit && (shout || hits < maxHits);
    if (hit) hits++;
    const forced = forcedLyricWay(ctx);
    const way = forced?.id ?? (sentBlue && st.family !== 'blue' ? 'flow' : hit ? st.hit : k > 3 && k % 3 === 2 ? st.base[1] : st.base[0]);
    const w = lyricWayOf(way) ?? lyricWayOf('pop')!;
    const base = st.family === 'blue' || sentBlue ? Math.min(w.size, 0.82) : hit ? w.size : (st.size === 1 ? 1 : st.size) * (w.size > 1.12 ? 1.06 : w.size);
    const size = base * (loud && base <= 1.05 ? 1.18 : 1) * (t.big && way === 'pop' ? 1.08 : 1);
    return { text: t.text, at, way, size: Math.round(size * 100) / 100, loud: loud || shout, hit, rot: w.level || st.level ? 0 : ((k * 37) % 9) - 4 };
  });
}

/** a long line steps down in size so it keeps to about three lines */
const fitOf = (n: number) => (n <= 6 ? 1.45 : n <= 9 ? 1.25 : n <= 13 ? 1.08 : n <= 22 ? 0.9 : n <= 36 ? 0.74 : 0.62);

/** the light version: a phone that can't keep up, or a heavy show already thinning its effects (measured once) */
let liteKnown: boolean | null = null;
/** force the light version (the lab; a future setting) */
export function setLyricLite(v: boolean | null) {
  liteKnown = v;
}
/** the same measure for the talk's stage (client 2026-12-09: the figures' moon light is left out on a slow phone) */
export function useTalkLite(): boolean {
  return useLite();
}
function useLite(): boolean {
  const [lite, setLite] = useState(liteKnown ?? false);
  useEffect(() => {
    if (liteKnown != null) return setLite(liteKnown);
    if (activeQualities().some((q) => q.tier >= 3)) return setLite((liteKnown = true));
    let n = 0;
    let t0 = 0;
    let raf = 0;
    const tick = (t: number) => {
      if (!t0) t0 = t;
      n++;
      if (t - t0 > 900) return setLite((liteKnown = (t - t0) / n > 24));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return lite;
}

export function ChatLyric({
  text,
  beats,
  shown,
  colour,
  name,
  align = 'center',
  faded = false,
  speaker,
  lineKey,
  gag = true,
  forceStyle,
  cut,
  testId = 'chat-lyric',
}: {
  text: string;
  beats: readonly TalkBeat[];
  /** characters out now (undefined: all) */ shown?: number;
  colour: string;
  /** a group's line: the speaker's small name */ name?: string;
  align?: 'left' | 'right' | 'center';
  /** an older line, quieter */ faded?: boolean;
  /** who says it (their flavour of skins) */ speaker?: string;
  /** the line's id (its look is kept; the next lines avoid repeating it) */ lineKey?: string;
  /** ギャグ at つよめ: the SFX word and the comic ornaments */ gag?: boolean;
  /** a fixed look (the lab's catalogue) */ forceStyle?: LineStyle;
  /** client 2026-12-09: the 演出ディレクター's cut for this line — its typeface, the words' physics, a lit extrusion on the peak words, a reflection in water, the punch word */
  cut?: Pick<Cut, 'font' | 'physics' | 'extrude' | 'reflect' | 'punch' | 'letter'> & Partial<Pick<Cut, 'family' | 'mood' | 'tone' | 'peak' | 'level'>>;
  testId?: string;
}) {
  const plain = useMemo(() => talkRuns(text).map((r) => r.t).join(''), [text]);
  const shoutLine = useMemo(() => talkRuns(text).some((r) => r.c === 'shout'), [text]);
  const style = useMemo(() => forceStyle ?? (lineKey ? lineStyleFor(lineKey, { text: plain, beats, shout: shoutLine, speaker, gag }) : pickLineStyle({ text: plain, beats, shout: shoutLine, speaker, gag, rand: seeded(hashOf(plain + (speaker ?? ''))) })), [forceStyle, lineKey, plain, beats, shoutLine, speaker, gag]);
  const toks = useMemo(() => {
    const t = chatLyricTokens(text, beats, style);
    // the director's punch word is a hit too (it gets the line's strong entrance and the extrusion)
    const p = cut?.punch;
    return p ? t.map((x) => (!x.hit && (x.text.includes(p) || (p.includes(x.text) && [...x.text].length >= 2)) ? { ...x, hit: true } : x)) : t;
  }, [text, beats, style, cut?.punch]);
  const lite = useLite();
  if (!toks.length) return null;
  const skin = lyricSkinOf(style.skin);
  const C = tint(colour, 1);
  const paint = (v: string | undefined, fallback: string) => (v == null ? fallback : v.replace(/\bC\b/g, tint(colour, 0.85)));
  const strokeC = skin.stroke === 'C' ? tint(colour, 0.95) : (skin.stroke ?? 'rgba(10,4,20,.82)');
  const glow = paint(skin.glow, `0 0 16px ${tint(colour, 0.7)}, 0 3px 0 rgba(10,4,20,.55)`);
  const inkOf = (loud: boolean) => (skin.ink === 'C' ? C : skin.overlay ? skin.ink! : loud && (style.skin === 'plain' || style.skin === 'hand' || style.skin === 'ink') ? C : (skin.ink ?? '#ffffff'));
  const out = (t: ChatLyricToken) => shown == null || t.at < shown;
  const visibleHits = toks.filter((t) => t.hit && out(t)).length;
  const allHits = toks.filter((t) => t.hit).length;
  // the SFX word lands at the line's peak, on its last hit word (or its last word), so it always sits by the words
  const peakAt = (() => {
    for (let k = toks.length - 1; k >= 0; k--) if (toks[k].hit) return k;
    return toks.length - 1;
  })();
  const done = shown == null || toks.every(out);
  const sfxOn = !!style.sfx && !cut?.letter && gag && !faded && (done || (allHits > 0 && visibleHits === allHits));
  const live = !faded && shown != null && !done;
  const fx = !faded && visibleHits > 0 && style.hitFx !== 'none' && !lite ? `clFx-${style.hitFx}${visibleHits % 2 ? 'A' : 'B'}` : '';
  const orn = !faded && (visibleHits > 0 || done) && style.ornament && (gag || !GAG_ORNAMENTS.has(style.ornament)) ? style.ornament : null;
  // client 2026-12-09 (映像の質をもう一段上げる): the words shed fine light as they land (by the cut's grade), the hit
  // words bloom with a glowing trail, and a long line gets its leading and tracking eased
  const cine = cut?.level ? gradeFor({ family: cut.family ?? style.family, mood: cut.mood, tone: cut.tone, peak: cut.peak, level: cut.level }) : null;
  const partN = !faded && !lite && cine && cut?.level !== 'calm' && (done || visibleHits > 0) ? (cut?.peak ? 14 : 8) : 0;
  const parts = partN ? particleSpread(partN, hashOf(lineKey ?? plain)) : [];
  const partLook = cine ? particlesFor(cine.id) : null;
  const bloom = !faded && !lite && !!cine && cut?.level === 'strong';
  const longLine = [...plain].length > 13;
  const edge = align === 'left' ? { borderLeft: `3px solid ${tint(colour, 0.85)}`, paddingLeft: 10 } : align === 'right' ? { borderRight: `3px solid ${tint(colour, 0.85)}`, paddingRight: 10 } : {};
  return (
    <>
      <style href="chat-lyric" precedence="default">
        {CHAT_LYRIC_CSS + lyricWaysCss()}
      </style>
      <div
        className={`clBox clAlign-${align} cs-${style.skin} clFam-${style.family} ${faded ? 'clFaded' : ''} ${lite ? 'clLite' : ''} ${fx} ${cut && cut.physics !== 'none' && !faded && !lite ? `clPhys-${cut.physics}` : ''} ${cut?.reflect && !faded ? 'clReflect' : ''} ${bloom ? 'clBloom' : ''} ${longLine ? 'clLong' : ''}`}
        style={{ fontFamily: cut?.font ?? skin.font, ['--fit' as string]: String(fitOf([...plain].length)), ['--mood' as string]: FAMILY_ACCENT[style.family] ?? tint(colour, 0.9), textAlign: align, justifyContent: align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center', ...(name ? edge : {}) } as CSSProperties}
        data-testid={testId}
        data-pieces={toks.length}
        data-skin={style.skin}
        data-family={style.family}
        data-live={live ? '1' : undefined}
        aria-label={plain}
      >
        {name && (
          <span className="clName" style={{ color: C, width: '100%', textAlign: align === 'center' ? 'center' : align }}>
            {name}
          </span>
        )}
        {!faded && <span aria-hidden className="clFloor" />}
        {partLook && parts.length > 0 && (
          <span aria-hidden className={`clParts clPart-${partLook.kind}`} data-testid="lyric-particles" style={{ ['--pc' as string]: partLook.colour } as CSSProperties}>
            {parts.map((q, i) => (
              <span key={i} className="clPart" style={{ left: `${q.x}%`, ['--dx' as string]: `${q.dx}px`, ['--dy' as string]: `${q.dy}px`, ['--ps' as string]: String(q.s), animationDelay: `${q.d}ms` } as CSSProperties} />
            ))}
          </span>
        )}
        {orn && <Ornament kind={orn} lite={lite} align={align} />}
        {sfxOn && <Sfx word={style.sfx!} colour={SFX_COLOUR[style.family] ?? C} peak={peakAt} align={align} />}
        {toks.map((t, i) => {
          const w = lyricWayOf(t.way);
          const chars = [...t.text];
          const perChar = !!w?.perChar && !lite && chars.length <= 6;
          const cls = !out(t) ? 'clWait' : w?.perChar && !perChar ? 'cl-pop' : `cl-${t.way}`;
          const hold = t.hit && style.hold && !faded && !lite ? `clHold-${style.hold}` : '';
          return (
            <span
              key={i}
              aria-hidden
              data-way={t.way}
              className={`clTok ${cls} ${t.hit ? 'clHit' : ''} ${hold} ${t.hit && cut?.extrude && !faded && !lite ? 'clExtrude' : ''}`}
              style={{ fontSize: `${t.size}em`, ['--r' as string]: `${t.rot}deg`, ['--pi' as string]: String(i), color: inkOf(t.loud), WebkitTextStrokeColor: strokeC, textShadow: glow } as CSSProperties}
            >
              <span className="clW">
                {perChar
                  ? chars.map((ch, ci) => (
                      <span key={ci} className="clG clC" data-t={ch} style={{ ['--ci' as string]: String(ci), ['--cstep' as string]: `${Math.min(45, Math.round(150 / Math.max(1, chars.length - 1)))}ms` } as CSSProperties}>
                        {ch}
                      </span>
                    ))
                  : <span className="clG" data-t={t.text}>{t.text}</span>}
              </span>
            </span>
          );
        })}
      </div>
    </>
  );
}

/**
 * The SFX word, over the line at its peak word: placed above the box (never on the words), its x measured from the
 * peak word once it is in (a line that wraps keeps it by the right word, not at the far edge of a wide box).
 */
function Sfx({ word, colour, peak, align }: { word: string; colour: string; peak: number; align: 'left' | 'right' | 'center' }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [x, setX] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const boxEl = el?.parentElement;
    if (!el || !boxEl) return;
    const toks = boxEl.querySelectorAll<HTMLElement>(':scope > .clTok');
    const t = toks[peak];
    if (!t) return;
    // layout boxes (offset*), not the screen rects: the word may still be mid-entrance (scaled 3×)
    const at = align === 'right' ? t.offsetLeft : t.offsetLeft + t.offsetWidth;
    setX(Math.max(0, Math.min(boxEl.clientWidth, at)));
  }, [peak, align, word]);
  return (
    <span ref={ref} className={`clSfx clSfx-${align === 'right' ? 'right' : 'left'}`} aria-hidden style={{ color: colour, WebkitTextStroke: '.1em rgba(10,4,20,.9)', left: x == null ? undefined : `${x}px`, visibility: x == null ? 'hidden' : 'visible' } as CSSProperties} data-testid="chat-lyric-sfx">
      {word}
    </span>
  );
}

/** a family that overrides the speaker's colour for its swipes / seals / ornaments (anger is red, whoever is angry) */
const FAMILY_ACCENT: Record<string, string> = { angry: '#e0384a' };

/** the SFX word's colour by the line's family (bright, on the dark outline) */
const SFX_COLOUR: Record<string, string> = { bright: '#ffd36b', electric: '#8ff0ff', comic: '#ff9cc0', punch: '#ff7a3d', angry: '#ff5466', mystic: '#d6e0ff', blue: '#a9bcff', tender: '#ffc6dc', chill: '#ffffff' };

/** the ornaments that are gags (shown only at ギャグ つよめ / ふつう) */
const GAG_ORNAMENTS = new Set<LyricOrnament>(['sweat', 'vein', 'gloom', 'notes']);

const star4 = 'M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0Z';
const heart = 'M12 21 C5 15 1 11 1 7 C1 3.5 4 1 7 1 C9.2 1 11 2.3 12 4 C13 2.3 14.8 1 17 1 C20 1 23 3.5 23 7 C23 11 19 15 12 21Z';
const drop = 'M12 1 C15 7 19 11 19 15.5 C19 19.6 15.9 23 12 23 C8.1 23 5 19.6 5 15.5 C5 11 9 7 12 1Z';
const vein = 'M9 2 L11 9 L4 8 L4 11 L11 12 L9 20 L12 20 L13 13 L20 14 L20 11 L13 10 L15 2Z';
const note = 'M9 18 A3.2 3.2 0 1 1 9 17.9 L9 4 L19 2 L19 15 A3.2 3.2 0 1 1 19 14.9 L19 6 L11 7.6 L11 18Z';

/** the decorations around a line (SVG / CSS only; absolutely placed, never clipping the words) */
function Ornament({ kind, lite, align }: { kind: LyricOrnament; lite: boolean; align: 'left' | 'right' | 'center' }): ReactNode {
  const side = align === 'right' ? { left: '-.2em' } : { right: '-.2em' };
  const svg = (d: string, s: CSSProperties, cls: string, fill = 'var(--mood)') => (
    <svg viewBox="0 0 24 24" className={`clOrn ${cls}`} style={s} aria-hidden>
      <path d={d} fill={fill} stroke="rgba(10,4,20,.75)" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
  switch (kind) {
    case 'speed':
      return <span className="clSpeed" aria-hidden data-orn="speed" />;
    case 'burst':
      return <span className="clBurst" aria-hidden data-orn="burst" />;
    case 'impact':
      return (
        <span aria-hidden data-orn="impact">
          {svg('M2 12 L9 10 L7 3 L12 9 L17 2 L15 10 L22 11 L15 14 L18 21 L12 15 L6 22 L8 14Z', { top: '-.35em', ...side, width: '1.35em', height: '1.35em' }, 'clOrnPop', '#fff3c4')}
        </span>
      );
    case 'sparkle':
      return (
        <span aria-hidden data-orn="sparkle">
          {svg(star4, { top: '-.3em', left: '6%', width: '0.83em', height: '0.83em' }, 'clTwinkle', '#fff6d6')}
          {!lite && svg(star4, { bottom: '-.1em', right: '4%', width: '0.63em', height: '0.63em', animationDelay: '.35s' }, 'clTwinkle', '#fff6d6')}
          {!lite && svg(star4, { top: '10%', right: '-.25em', width: '0.45em', height: '0.45em', animationDelay: '.7s' }, 'clTwinkle', '#fff6d6')}
        </span>
      );
    case 'stars':
      return (
        <span aria-hidden data-orn="stars">
          {svg(star4, { top: '-.45em', right: '18%', width: '0.57em', height: '0.57em' }, 'clFall', '#e8eeff')}
          {!lite && svg(star4, { top: '-.6em', left: '22%', width: '0.42em', height: '0.42em', animationDelay: '.5s' }, 'clFall', '#e8eeff')}
        </span>
      );
    case 'hearts':
      return (
        <span aria-hidden data-orn="hearts">
          {svg(heart, { bottom: '.1em', ...side, width: '0.75em', height: '0.75em' }, 'clRiseUp', 'var(--mood)')}
          {!lite && svg(heart, { bottom: '.3em', left: '8%', width: '0.51em', height: '0.51em', animationDelay: '.6s' }, 'clRiseUp', '#ffd0e2')}
        </span>
      );
    case 'sweat':
      return <span aria-hidden data-orn="sweat">{svg(drop, { top: '-.25em', ...side, width: '0.75em', height: '0.75em' }, 'clSweat', '#bfe8ff')}</span>;
    case 'vein':
      return <span aria-hidden data-orn="vein">{svg(vein, { top: '-.3em', ...side, width: '0.93em', height: '0.93em' }, 'clVein', '#ff4a5a')}</span>;
    case 'notes':
      return (
        <span aria-hidden data-orn="notes">
          {svg(note, { top: '-.4em', ...side, width: '0.72em', height: '0.72em' }, 'clBob', 'var(--mood)')}
          {!lite && svg(note, { top: '-.2em', left: '4%', width: '0.54em', height: '0.54em', animationDelay: '.4s' }, 'clBob', '#fff')}
        </span>
      );
    case 'gloom':
      return <span className="clGloom" aria-hidden data-orn="gloom" />;
  }
}

/** each word's paint box: its light's reach (GLOW_REACH, lib/talk/lyricWays.ts) past its padding box */
const GLOW_ROOM = { top: `calc(-${GLOW_REACH.upEm}em - 12px)`, side: `-${GLOW_REACH.px}px`, bottom: `-${GLOW_REACH.px}px` };

const CHAT_LYRIC_CSS = `
.clBox { position: relative; isolation: isolate; width: fit-content; margin: 0 auto; display: flex; flex-wrap: wrap; align-items: baseline; line-height: 1.15; font-weight: 900; font-synthesis-weight: none; -webkit-font-synthesis: none; font-size: calc(clamp(26px, 7.4vw, 46px) * var(--fit, 1)); letter-spacing: .02em; font-feature-settings: "palt" 1; max-width: 86vw; pointer-events: auto; }
/* (font-synthesis: the director's display faces ship one weight — 900 made the browser smear a fake bold over them, closing the counters of 最 / 高 into blobs under the glow) */
.clFaded { opacity: .5; font-size: calc(clamp(15px, 4vw, 24px) * var(--fit, 1)); transition: opacity .4s, font-size .4s; }
/* round 4 (映像の質): the lines already said recede behind the focal plane — a touch of lens blur, so the stack reads as depth, not clutter */
.clFaded:not(.clLite) { filter: blur(.6px); }
.clName { display: block; font-family: 'M PLUS Rounded 1c', sans-serif; font-size: 11.5px; font-weight: 800; letter-spacing: .12em; margin-bottom: 2px; -webkit-text-stroke: 0; text-shadow: 0 1px 4px rgba(0,0,0,.6); }
.clTok { position: relative; display: inline-block; margin: -.3em -.06em; padding: .3em .16em; white-space: nowrap; -webkit-text-stroke-width: .09em; paint-order: stroke fill; transform: rotate(var(--r, 0deg)); transform-origin: 50% 82%; }
/* (82%: the letters' baseline — an entrance that scales up from 3× grows up and out from where the word stands, not below it into the edge of a scroll box such as the talk log) */
/* client 2026-12-10 (glows cut off by straight lines): a text-shadow paints outside its box, and whatever bounds a word's
   paint by its boxes cuts it there — the entrance's filter (WebKit crops a filter to the layer's boxes), a composited
   transform layer, a scroll box (the talk log). So each word carries an empty box as big as its light (GLOW_ROOM, the
   largest skin glow, the star's upward smear, the 3D extrusion — lyricGlow.test.ts holds them to it): its light is
   inside its own boxes everywhere, on every engine. Layout is untouched (absolute). */
.clTok::after { content: ''; position: absolute; inset: ${GLOW_ROOM.top} ${GLOW_ROOM.side} ${GLOW_ROOM.bottom}; pointer-events: none; }
.clW { display: inline-block; }
.clG { position: relative; display: inline-block; }
.clWait { opacity: 0; }
.clFx-shakeA { animation: clBoxShakeA .34s linear both; } .clFx-shakeB { animation: clBoxShakeB .34s linear both; }
@keyframes clBoxShakeA { 0%, 100% { transform: none; } 15% { transform: translate(-6px, 3px); } 30% { transform: translate(5px, -4px); } 45% { transform: translate(-4px, -2px); } 60% { transform: translate(3px, 3px); } 80% { transform: translate(-1px, 1px); } }
@keyframes clBoxShakeB { 0%, 100% { transform: none; } 15% { transform: translate(6px, -3px); } 30% { transform: translate(-5px, 4px); } 45% { transform: translate(4px, 2px); } 60% { transform: translate(-3px, -3px); } 80% { transform: translate(1px, -1px); } }
.clFx-flashA { animation: clBoxFlashA .3s ease-out both; } .clFx-flashB { animation: clBoxFlashB .3s ease-out both; }
@keyframes clBoxFlashA { 0% { filter: brightness(2.4); } 100% { filter: none; } } @keyframes clBoxFlashB { 0% { filter: brightness(2.4); } 100% { filter: none; } }
.clFx-pulseA { animation: clBoxPulseA .5s ease-out both; } .clFx-pulseB { animation: clBoxPulseB .5s ease-out both; }
@keyframes clBoxPulseA { 0%, 100% { transform: none; } 40% { transform: scale(1.035); } } @keyframes clBoxPulseB { 0%, 100% { transform: none; } 40% { transform: scale(1.035); } }
.clSfx { position: absolute; top: -1.02em; z-index: 3; font-family: 'Dela Gothic One', sans-serif; font-size: .64em; font-weight: 400; letter-spacing: .04em; paint-order: stroke fill; text-shadow: 0 2px 0 rgba(10,4,20,.6), 0 0 12px var(--mood); white-space: nowrap; pointer-events: none; animation: clSfxIn .36s cubic-bezier(.2,1.6,.4,1) both; }
.clSfx-left { transform: translateX(-62%) rotate(-9deg); } .clSfx-right { transform: translateX(-38%) rotate(8deg); }
.clSfx::after { content: ''; position: absolute; inset: -18px; pointer-events: none; } /* its 12px glow inside its own boxes (see .clTok::after) */
.clAlign-left { margin: 0 auto 0 0; } .clAlign-right { margin: 0 0 0 auto; }
@keyframes clSfxIn { from { opacity: 0; scale: 2.2; } 60% { opacity: 1; scale: .9; } to { opacity: 1; scale: 1; } }
.clOrn { position: absolute; z-index: 2; overflow: visible; pointer-events: none; filter: drop-shadow(0 1px 2px rgba(0,0,0,.45)); }
.clLite .clOrn { filter: none; }
.clOrnPop { animation: clOrnPop .32s cubic-bezier(.2,1.8,.4,1) both; }
@keyframes clOrnPop { from { opacity: 0; transform: scale(.2) rotate(-40deg); } to { opacity: 1; transform: none; } }
.clTwinkle { animation: clTwinkle 1.4s ease-in-out both 2; }
@keyframes clTwinkle { 0% { opacity: 0; transform: scale(.2) rotate(0); } 30% { opacity: 1; transform: scale(1.1) rotate(45deg); } 60% { transform: scale(.85) rotate(70deg); } 100% { opacity: .9; transform: scale(1) rotate(90deg); } }
.clFall { animation: clFall 1.6s ease-in both 2; }
@keyframes clFall { 0% { opacity: 0; transform: translate(.6em, -.8em) scale(.4); } 25% { opacity: 1; } 100% { opacity: 0; transform: translate(-.6em, .9em) scale(1); } }
.clRiseUp { animation: clRiseUp 1.8s ease-out both 2; }
@keyframes clRiseUp { 0% { opacity: 0; transform: translateY(.3em) scale(.5); } 30% { opacity: 1; transform: scale(1); } 100% { opacity: 0; transform: translateY(-1.3em) scale(.9) rotate(12deg); } }
.clSweat { animation: clSweat 1.2s ease-in both 2; }
@keyframes clSweat { 0% { opacity: 0; transform: translateY(-.2em) scale(.6); } 25% { opacity: 1; transform: none; } 100% { opacity: 0; transform: translateY(.5em); } }
.clVein { animation: clOrnPop .3s cubic-bezier(.2,1.8,.4,1) both, clVein .5s .3s ease-in-out 4; }
@keyframes clVein { 0%, 100% { transform: none; } 50% { transform: scale(1.22); } }
.clBob { animation: clOrnPop .3s ease-out both, clBob 1s .3s ease-in-out 3; }
@keyframes clBob { 0%, 100% { transform: none; } 50% { transform: translateY(-.18em) rotate(-10deg); } }
.clSpeed { position: absolute; inset: -55% -28%; z-index: -1; pointer-events: none; background: repeating-conic-gradient(from 3deg at 50% 50%, transparent 0 6deg, rgba(255,255,255,.28) 6deg 7deg, transparent 7deg 13deg); -webkit-mask-image: radial-gradient(closest-side, transparent 42%, #000 72%, transparent 100%); mask-image: radial-gradient(closest-side, transparent 42%, #000 72%, transparent 100%); animation: clSpeed .9s ease-out both; }
@keyframes clSpeed { 0% { opacity: 0; transform: scale(1.5) rotate(-6deg); } 25% { opacity: 1; } 100% { opacity: .0; transform: scale(1) rotate(0); } }
.clBurst { position: absolute; inset: -30% -10%; z-index: -1; pointer-events: none; background: radial-gradient(ellipse at 50% 50%, color-mix(in srgb, var(--mood) 55%, transparent) 0 30%, transparent 62%), repeating-conic-gradient(from 0deg at 50% 50%, color-mix(in srgb, var(--mood) 40%, transparent) 0 9deg, transparent 9deg 22deg); -webkit-mask-image: radial-gradient(closest-side, #000 50%, transparent 100%); mask-image: radial-gradient(closest-side, #000 50%, transparent 100%); animation: clBurst .55s cubic-bezier(.2,1.4,.4,1) both; }
@keyframes clBurst { from { opacity: 0; transform: scale(.3) rotate(-20deg); } 60% { opacity: .9; } to { opacity: .55; transform: none; } }
.clGloom { position: absolute; left: 14%; right: 14%; top: -.7em; height: .8em; z-index: -1; pointer-events: none; background: repeating-linear-gradient(90deg, rgba(150,170,255,0) 0 .55em, rgba(150,170,255,.22) .55em .59em); -webkit-mask-image: radial-gradient(closest-side, #000 35%, transparent 100%); mask-image: radial-gradient(closest-side, #000 35%, transparent 100%); animation: clGloom 1.2s ease-out both; }
@keyframes clGloom { from { opacity: 0; transform: translateY(-.4em); } to { opacity: 1; transform: none; } }
.clLite .clTok { -webkit-text-stroke-width: .08em; }
/* client 2026-12-09 (演出ディレクター): the words' physics after they land, a soft floor shadow, a reflection in water, a lit extrusion on peak words */
.clPhys-bounce .clTok:not(.clWait):not([class*="clHold-"]) .clW { animation: clPhysBounce .62s calc(var(--pi, 0) * 45ms + .16s) cubic-bezier(.3,1.8,.5,1) both; }
.clPhys-squash .clTok:not(.clWait):not([class*="clHold-"]) .clW { animation: clPhysSquash .5s calc(var(--pi, 0) * 40ms + .12s) ease-out both; transform-origin: 50% 100%; }
.clPhys-wobble .clTok:not(.clWait):not([class*="clHold-"]) .clW { animation: clPhysWobble .9s calc(var(--pi, 0) * 50ms + .2s) ease-in-out both; }
@keyframes clPhysBounce { 0% { transform: translateY(0); } 30% { transform: translateY(-.22em) scale(1.04, .97); } 55% { transform: translateY(0) scale(.96, 1.05); } 75% { transform: translateY(-.06em); } 100% { transform: none; } }
@keyframes clPhysSquash { 0% { transform: scale(1.18, .78); } 40% { transform: scale(.94, 1.08); } 70% { transform: scale(1.03, .98); } 100% { transform: none; } }
@keyframes clPhysWobble { 0%, 100% { transform: none; } 20% { transform: rotate(-5deg) skewX(4deg); } 45% { transform: rotate(4deg) skewX(-3deg); } 70% { transform: rotate(-2deg); } }
.clFloor { position: absolute; left: 12%; right: 12%; bottom: -.55em; height: .38em; z-index: -2; border-radius: 50%; background: radial-gradient(closest-side, rgba(2,4,20,.45), rgba(2,4,20,0)); filter: blur(3px); pointer-events: none; }
.clReflect { -webkit-box-reflect: below -.2em linear-gradient(transparent 52%, rgba(255,255,255,.2)); }
/* the reflection paints below the box but is no box: give it one, so a scroll box (the talk log) keeps room for it */
.clReflect::after { content: ''; position: absolute; left: 0; right: 0; top: 100%; height: 1.15em; pointer-events: none; }
.clExtrude .clG { text-shadow: 0 1px 0 color-mix(in srgb, var(--mood) 70%, #000), 0 2px 0 color-mix(in srgb, var(--mood) 60%, #000), 0 3px 0 color-mix(in srgb, var(--mood) 50%, #000), 0 4px 0 color-mix(in srgb, var(--mood) 40%, #000), 0 5px 0 color-mix(in srgb, var(--mood) 30%, #000), 0 7px 10px rgba(0,0,0,.55), 0 -1px 0 rgba(255,255,255,.55) !important; }
@media (prefers-reduced-motion: reduce) { .clTok, .clTok *, .clBox, .clOrn, .clSfx { animation: none !important; transform: none; } }

/* client 2026-12-09 (映像の質をもう一段上げる): fine particles as the words land, bloom + a glowing trail on the hit words, eased leading for long lines */
.clParts { position: absolute; left: 0; right: 0; bottom: .1em; height: 0; z-index: 1; pointer-events: none; }
.clPart { position: absolute; bottom: 0; width: 6px; height: 6px; border-radius: 50%; background: var(--pc); box-shadow: 0 0 6px 1px var(--pc); opacity: 0; animation: clPart 2s cubic-bezier(.2,.7,.3,1) both; }
.clPart-sparkle .clPart { width: 6px; height: 6px; border-radius: 0; clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%); }
.clPart-petal .clPart { width: 7px; height: 5px; border-radius: 70% 0 70% 0; box-shadow: none; animation-duration: 2.4s; }
.clPart-drop .clPart { width: 3px; height: 8px; border-radius: 3px; animation-name: clPartFall; }
.clPart-ember .clPart { width: 4px; height: 4px; background: radial-gradient(circle, #fff3c8, var(--pc)); }
.clPart-ink .clPart { width: 9px; height: 2px; border-radius: 2px; box-shadow: none; }
@keyframes clPart { 0% { opacity: 0; transform: translate(0, 0) scale(var(--ps)); } 15% { opacity: 1; } 100% { opacity: 0; transform: translate(var(--dx), var(--dy)) scale(calc(var(--ps) * .4)) rotate(140deg); } }
@keyframes clPartFall { 0% { opacity: 0; transform: translate(0, -1.2em); } 20% { opacity: .9; } 100% { opacity: 0; transform: translate(calc(var(--dx) * .2), .6em); } }
/* the bloom: a glow copy of the word under it that flares and settles (client 2026-12-10: it was a filter on the word —
   brightness(1.9) blew the letters to white blobs, and the filter's box cut the word's own glow into a rectangle) */
.clBloom .clHit .clG::before { content: attr(data-t); position: absolute; left: 0; top: 0; z-index: -1; color: transparent; -webkit-text-stroke: 0; text-shadow: 0 0 6px var(--mood), 0 0 14px var(--mood), 0 0 22px color-mix(in srgb, var(--mood) 60%, transparent); pointer-events: none; animation: clTrail 1.1s ease-out both; }
@keyframes clTrail { 0% { opacity: 1; } 55% { opacity: .62; } 100% { opacity: .38; } }
.clLong { line-height: 1.24; letter-spacing: .012em; }
.clLong .clTok { margin-top: -.24em; margin-bottom: -.24em; }
@media (prefers-reduced-motion: reduce) { .clParts { display: none; } .clBloom .clHit .clG::before { animation: none; opacity: .38; } }
`;
