'use client';

import { talkRuns, talkSentences, type TalkBeat } from '@obolo/shared';
import { useMemo, type CSSProperties } from 'react';
import { MAGIC_ROUND, tint } from '@/components/player/controls';
import { lyricTokens } from '@/lib/player/cypher/stage';
import { lyricWaysCss, pickLyricWay } from '@/lib/talk/lyricWays';

/**
 * 演出つよめ in an ordinary talk (client 2026-12-09): no bubble — the words land like the Saturn cypher's lyrics
 * (components/player/LyricBurst.tsx): word by word as they are said (in time with the mini voice's blips — `shown`
 * is the characters out now). How each word comes in is picked from the registry in lib/talk/lyricWays.ts (its
 * sentence's face / entrance / shape and its marks: a shout slams in big, a whisper flows in small, a shaky one wobbles,
 * the rest pops — more ways are added there, not here). A group's line sits near its speaker with their colour on its
 * edge and their small name. Long words come in the phrase chunks the bubbles use (one chunk a call). The log
 * (星の帳 / the history) keeps plain readable words; prefers-reduced-motion never gets here (the calm bubble instead).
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
  /** a small tilt (deg) */
  rot: number;
}

/** pure: a marked line → its words, how each comes in (tests: ChatLyric.test.ts) */
export function chatLyricTokens(marked: string, beats: readonly TalkBeat[] = []): ChatLyricToken[] {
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
  let cur = 0;
  return toks.map((t, k) => {
    // where this word sits in the plain words (the tokens are trimmed pieces, in order)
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
    const way = pickLyricWay({ beat, loud, shout, big: t.big, index: k, count: toks.length, text: t.text });
    const size = way.size * (loud && way.size <= 1 ? 1.18 : 1) * (t.big && way.id === 'pop' ? 1.08 : 1);
    return { text: t.text, at, way: way.id, size, loud: loud || shout, rot: way.level ? 0 : ((k * 37) % 9) - 4 };
  });
}

/** a long line steps down in size so it keeps to about three lines */
const fitOf = (n: number) => (n <= 12 ? 1 : n <= 22 ? 0.84 : n <= 36 ? 0.7 : 0.6);

export function ChatLyric({ text, beats, shown, colour, name, align = 'center', faded = false, testId = 'chat-lyric' }: { text: string; beats: readonly TalkBeat[]; /** characters out now (undefined: all) */ shown?: number; colour: string; /** a group's line: the speaker's small name */ name?: string; align?: 'left' | 'right' | 'center'; /** an older line, quieter */ faded?: boolean; testId?: string }) {
  const toks = useMemo(() => chatLyricTokens(text, beats), [text, beats]);
  const plain = useMemo(() => talkRuns(text).map((r) => r.t).join(''), [text]);
  if (!toks.length) return null;
  const edge = align === 'left' ? { borderLeft: `3px solid ${tint(colour, 0.85)}`, paddingLeft: 10 } : align === 'right' ? { borderRight: `3px solid ${tint(colour, 0.85)}`, paddingRight: 10 } : {};
  return (
    <>
      <style href="chat-lyric" precedence="default">
        {CHAT_LYRIC_CSS + lyricWaysCss()}
      </style>
      <div
        className={`clBox ${faded ? 'clFaded' : ''}`}
        style={{ fontFamily: MAGIC_ROUND, ['--fit' as string]: String(fitOf([...plain].length)), textAlign: align, justifyContent: align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center', ...(name ? edge : {}) } as CSSProperties}
        data-testid={testId}
        data-pieces={toks.length}
        aria-label={plain}
      >
        {name && (
          <span className="clName" style={{ color: tint(colour, 1), width: '100%', textAlign: align === 'center' ? 'center' : align }}>
            {name}
          </span>
        )}
        {toks.map((t, i) => (
          <span
            key={i}
            aria-hidden
            data-way={t.way}
            className={`clTok ${shown == null || t.at < shown ? `cl-${t.way}` : 'clWait'}`}
            style={{ fontSize: `${t.size}em`, ['--r' as string]: `${t.rot}deg`, color: t.loud ? tint(colour, 1) : '#ffffff', textShadow: `0 0 16px ${tint(colour, 0.7)}, 0 3px 0 rgba(10,4,20,.55)` } as CSSProperties}
          >
            {t.text}
          </span>
        ))}
      </div>
    </>
  );
}

const CHAT_LYRIC_CSS = `
.clBox { display: flex; flex-wrap: wrap; align-items: baseline; line-height: 1.15; font-weight: 900; font-size: calc(clamp(26px, 7.4vw, 46px) * var(--fit, 1)); letter-spacing: .02em; max-width: 86vw; pointer-events: auto; }
.clFaded { opacity: .5; font-size: calc(clamp(15px, 4vw, 24px) * var(--fit, 1)); transition: opacity .4s, font-size .4s; }
.clName { display: block; font-size: 11.5px; font-weight: 800; letter-spacing: .12em; margin-bottom: 2px; -webkit-text-stroke: 0; text-shadow: 0 1px 4px rgba(0,0,0,.6); }
.clTok { display: inline-block; margin: -.3em -.06em; padding: .3em .16em; white-space: nowrap; -webkit-text-stroke: .09em rgba(10,4,20,.82); paint-order: stroke fill; transform: rotate(var(--r, 0deg)); }
.clWait { opacity: 0; }
@media (prefers-reduced-motion: reduce) { .clTok { animation: none !important; transform: none; } }
`;
