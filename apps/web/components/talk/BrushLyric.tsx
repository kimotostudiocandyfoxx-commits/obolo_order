'use client';

/**
 * client 2026-12-13 — the chat's 筆 (brush) style: a spoken line written big in a brush font, laid out like the アニメ
 * style's lyric words (kanji largest, katakana next, hiragana smallest), but:
 *  - it breaks only between phrases (文節, BudouX — lib/story/phrases): never inside a word, never between okurigana and
 *    its kanji, never a particle away from its word, never a line starting with 、。！？ (they belong to the phrase before)
 *  - 2-line lines are balanced (text-wrap: balance) so they look composed, not one long line and a stub
 *  - each phrase lands with an ink fade, and one painted brush stroke (the brush library's own stroke sprite, tinted in the
 *    speaker's colour) is drawn on under the words from left to right with a soft, feathered head — part of the line
 *    itself, so it moves with the words when the camera reframes
 */
import { useMemo, type CSSProperties } from 'react';
import { talkRuns } from '@obolo/shared';
import { tint } from '@/components/player/controls';
import { brushPhrases, brushGlyphs } from '@/lib/talk/brushType';

/** the brush font for the big lines (Google Fonts, OFL); the rest of the chat keeps its readable face */
export const BRUSH_DISPLAY = "'Yuji Syuku', 'Shippori Mincho B1', 'Shippori Mincho', serif";
export const BRUSH_FONT_HREF = 'https://fonts.googleapis.com/css2?family=Yuji+Syuku&display=swap';

export function BrushLyric({
  text,
  colour,
  name,
  align = 'center',
  faded = false,
  newest = false,
  testId,
}: {
  text: string;
  colour: string;
  name?: string;
  align?: 'left' | 'center' | 'right';
  faded?: boolean;
  /** the line just said: it lands with the ink effects */
  newest?: boolean;
  testId?: string;
}) {
  const plain = useMemo(() => talkRuns(text).map((r) => r.t).join(''), [text]);
  const phrases = useMemo(() => brushPhrases(plain), [plain]);
  const n = [...plain].length;
  const fit = n <= 6 ? 1.4 : n <= 10 ? 1.2 : n <= 16 ? 1.04 : n <= 26 ? 0.88 : n <= 40 ? 0.74 : 0.64;
  return (
    <>
      <link rel="stylesheet" href={BRUSH_FONT_HREF} precedence="default" />
      <style href="brush-lyric" precedence="default">
        {BRUSH_LYRIC_CSS}
      </style>
      <div
        className={`blBox ${faded ? 'blFaded' : ''}`}
        style={{ ['--fit' as string]: String(fit), ['--c' as string]: tint(colour, 0.9), textAlign: align } as CSSProperties}
        data-testid={testId}
        data-brush="1"
        aria-label={plain}
      >
        {name && (
          <span className="blName" style={{ color: tint(colour, 1) }}>
            {name}
          </span>
        )}
        <span className="blText">
          {!faded && <span aria-hidden className={`blInk ${newest ? 'blInkIn' : ''}`} />}
          {phrases.map((p, i) => (
            <span key={i} className="blP" style={{ ['--i' as string]: String(i) } as CSSProperties}>
              {brushGlyphs(p).map((g, k) => (
                <span key={k} style={{ fontSize: `${g.scale}em` }}>
                  {g.text}
                </span>
              ))}
            </span>
          ))}
        </span>
      </div>
    </>
  );
}

const BRUSH_LYRIC_CSS = `
.blBox { position: relative; width: fit-content; max-width: 86vw; margin: 0 auto; pointer-events: auto; font-family: ${BRUSH_DISPLAY}; font-weight: 400; color: #fffaf0; line-height: 1.18; letter-spacing: .03em; font-size: calc(clamp(26px, 7.6vw, 48px) * var(--fit, 1)); font-feature-settings: "palt" 1; text-shadow: 0 0 2px rgba(20,10,30,.9), 0 2px 6px rgba(10,6,24,.75), 0 0 18px color-mix(in srgb, var(--c) 55%, transparent); }
.blText { position: relative; z-index: 0; display: block; text-wrap: balance; word-break: keep-all; overflow-wrap: normal; line-break: strict; }
.blP { display: inline-block; white-space: nowrap; animation: blIn .5s cubic-bezier(.2,.8,.2,1) both; animation-delay: calc(var(--i) * 90ms); }
.blFaded { opacity: .55; font-size: calc(clamp(15px, 4.2vw, 24px) * var(--fit, 1)); transition: opacity .4s, font-size .4s; }
.blFaded .blP { animation: none; }
.blName { display: block; font-family: 'M PLUS Rounded 1c', sans-serif; font-size: 11.5px; font-weight: 800; letter-spacing: .12em; margin-bottom: 2px; text-shadow: 0 1px 4px rgba(0,0,0,.6); }
/* the stroke: brush-1.webp's bold-long-1 (x0 y0 400×53 on a 2048×132 sheet), uniform scale, tinted by its colour */
.blInk { position: absolute; z-index: -1; left: 6%; width: 88%; bottom: -.12em; aspect-ratio: 400 / 53; background: var(--c); opacity: .55; pointer-events: none;
  -webkit-mask-image: url(/brush/brush-1.webp), linear-gradient(90deg, #000 0 45%, transparent 55% 100%); mask-image: url(/brush/brush-1.webp), linear-gradient(90deg, #000 0 45%, transparent 55% 100%);
  -webkit-mask-size: 512% auto, 220% 100%; mask-size: 512% auto, 220% 100%; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
  -webkit-mask-position: 0 0, 0 0; mask-position: 0 0, 0 0; -webkit-mask-composite: source-in; mask-composite: intersect; }
.blInkIn { animation: blInkDraw .7s cubic-bezier(.3,.7,.2,1) .25s both; }
@keyframes blInkDraw { from { -webkit-mask-position: 0 0, 100% 0; mask-position: 0 0, 100% 0; } to { -webkit-mask-position: 0 0, 0 0; mask-position: 0 0, 0 0; } }
@keyframes blIn { from { opacity: 0; filter: blur(3px); transform: translateY(.12em) scale(.96); } to { opacity: 1; filter: none; transform: none; } }
@media (prefers-reduced-motion: reduce) { .blP, .blInkIn { animation: none; } }
`;
