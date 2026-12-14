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
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { talkRuns } from '@obolo/shared';
import { tint } from '@/components/player/controls';
import { brushPhrases, brushGlyphs } from '@/lib/talk/brushType';

/** the brush font for the big lines (Google Fonts, OFL); the rest of the chat keeps its readable face */
export const BRUSH_DISPLAY = "'Yuji Syuku', 'Shippori Mincho B1', 'Shippori Mincho', serif";
export const BRUSH_FONT_HREF = 'https://fonts.googleapis.com/css2?family=Yuji+Syuku&display=swap';

/** the stroke sprites under a line (the brush library's atlas, read at run time so a repack never misplaces them);
 *  each speaker gets their own one of them — the same font for everyone, a personal hand in the stroke */
const STROKES = ['bold-bold-long-0', 'bold-bold-long-1', 'bold-bold-long-2', 'bold-bold-long-3'];
export type StrokeCss = { img: string; size: string; pos: string; aspect: string };
let strokeCss: Promise<StrokeCss[]> | null = null;
export function loadStrokes(): Promise<StrokeCss[]> {
  strokeCss ??= fetch('/brush/atlas.json')
    .then((r) => r.json())
    .then((m: { sheets: { src: string; w: number; h: number }[]; frames: Record<string, { s: number; x: number; y: number; w: number; h: number }> }) =>
      STROKES.map((k) => m.frames[k])
        .filter(Boolean)
        .map((f) => {
          const sh = m.sheets[f.s];
          const px = sh.w === f.w ? 0 : (f.x / (sh.w - f.w)) * 100;
          const py = sh.h === f.h ? 0 : (f.y / (sh.h - f.h)) * 100;
          return { img: `url(/brush/${sh.src})`, size: `${((sh.w / f.w) * 100).toFixed(3)}% auto`, pos: `${px.toFixed(3)}% ${py.toFixed(3)}%`, aspect: `${f.w} / ${f.h}` };
        }),
    )
    .catch(() => []);
  return strokeCss;
}
/** a small stable hash of a speaker (their colour and name) → which stroke, which tilt */
export function hand(key: string): number {
  let h = 2166136261;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}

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
  // client 2026-12-13 (round 2): a line said with force (！) is sealed with the speaker's 落款 and a few ink drops
  const loud = /[！!]$/.test(plain.trim());
  const h = hand(`${colour}|${name ?? ''}`);
  const [strokes, setStrokes] = useState<StrokeCss[]>([]);
  useEffect(() => {
    let alive = true;
    void loadStrokes().then((x) => alive && setStrokes(x));
    return () => {
      alive = false;
    };
  }, []);
  const st = strokes.length ? strokes[Math.floor(h * strokes.length) % strokes.length] : null;
  // client 2026-12-13 (「カタカタ」): the line shrinks to its faded size at once (its layout settles in one go) and is
  // then scaled from the size it had back down to it — a transform the compositor glides, never a font-size reflow
  const box = useRef<HTMLDivElement>(null);
  const prev = useRef<DOMRect | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const now = el.getBoundingClientRect();
    const was = prev.current;
    prev.current = now;
    if (!was || !now.width || !now.height || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const k = was.height / now.height;
    if (Math.abs(k - 1) < 0.02) return;
    el.style.transition = 'none';
    el.style.transform = `scale(${k.toFixed(4)})`;
    void el.offsetWidth;
    el.style.transition = 'transform .45s cubic-bezier(.2,.8,.2,1), opacity .45s ease';
    el.style.transform = '';
  }, [faded]);
  // client 2026-12-13 (readability): one faint brush stroke behind EACH line of words (a backdrop, uniform scale — never
  // stretched), so the words read on any background; the count comes from the laid-out text
  // (round 4: each band follows its own line's ink — where the words actually are on that line, not the whole box)
  const textRef = useRef<HTMLSpanElement>(null);
  const [lineBox, setLineBox] = useState<{ x: number; w: number; y: number; h: number }[]>([]);
  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;
    const base = el.getBoundingClientRect();
    if (!base.width) return;
    const rows: { l: number; r: number; t: number; b: number }[] = [];
    for (const ph of Array.from(el.querySelectorAll<HTMLElement>('.blP'))) {
      for (const r of Array.from(ph.getClientRects())) {
        const row = rows.find((q) => Math.abs((q.t + q.b) / 2 - (r.top + r.bottom) / 2) < r.height * 0.4);
        if (row) {
          row.l = Math.min(row.l, r.left);
          row.r = Math.max(row.r, r.right);
          row.t = Math.min(row.t, r.top);
          row.b = Math.max(row.b, r.bottom);
        } else rows.push({ l: r.left, r: r.right, t: r.top, b: r.bottom });
      }
    }
    rows.sort((a, b) => a.t - b.t);
    // in the box's own units (a transform on an ancestor scales both alike)
    const k = el.offsetWidth / base.width;
    const next = rows.slice(0, 4).map((q) => ({ x: (q.l - base.left) * k, w: (q.r - q.l) * k, y: (q.t - base.top) * k, h: (q.b - q.t) * k }));
    const same = next.length === lineBox.length && next.every((q, i) => Math.abs(q.x - lineBox[i].x) < 1 && Math.abs(q.w - lineBox[i].w) < 1 && Math.abs(q.y - lineBox[i].y) < 1);
    if (!same) setLineBox(next);
  });
  const lines = lineBox.length;
  const origin = align === 'left' ? '0% 100%' : align === 'right' ? '100% 100%' : '50% 100%';
  const seal = (name ?? '').trim().slice(0, 1) || '印';
  return (
    <>
      <link rel="stylesheet" href={BRUSH_FONT_HREF} precedence="default" />
      <style href="brush-lyric" precedence="default">
        {BRUSH_LYRIC_CSS}
      </style>
      <div
        ref={box}
        className={`blBox ${faded ? 'blFaded' : ''}`}
        style={
          {
            ['--fit' as string]: String(fit),
            ['--c' as string]: tint(colour, 0.9),
            ['--tilt' as string]: `${((h - 0.5) * 3).toFixed(2)}deg`,
            ...(st ? { ['--sImg' as string]: st.img, ['--sSize' as string]: st.size, ['--sPos' as string]: st.pos, ['--sAsp' as string]: st.aspect } : {}),
            textAlign: align,
            transformOrigin: origin,
          } as CSSProperties
        }
        data-testid={testId}
        data-brush="1"
        data-ink={colour}
        data-align={align}
        aria-label={plain}
      >
        {name && (
          <span className="blName" style={{ color: tint(colour, 1) }}>
            {name}
          </span>
        )}
        <span ref={textRef} className="blText">
          {st &&
            Array.from({ length: lines }, (_, li) => {
              const s2 = strokes[(Math.floor(h * strokes.length) + li) % strokes.length] ?? st;
              return (
                <span
                  key={li}
                  aria-hidden
                  className={`blInkWrap ${newest && !faded ? 'blInkIn' : ''}`}
                  style={
                    {
                      ['--li' as string]: String(li),
                      // wide enough for its words, and for a stroke as tall as the line (the sprite keeps its own aspect)
                      left: `${(lineBox[li].x + lineBox[li].w / 2 - Math.max(lineBox[li].w * 1.16, lineBox[li].h * 3.4) / 2).toFixed(1)}px`,
                      width: `${Math.max(lineBox[li].w * 1.16, lineBox[li].h * 3.4).toFixed(1)}px`,
                      top: `${(lineBox[li].y + lineBox[li].h * 0.56).toFixed(1)}px`,
                      ['--sImg' as string]: s2.img,
                      ['--sSize' as string]: s2.size,
                      ['--sPos' as string]: s2.pos,
                      ['--sAsp' as string]: s2.aspect,
                      ['--tilt' as string]: `${((hand(`${colour}${li}`) - 0.5) * 2.4).toFixed(2)}deg`,
                    } as CSSProperties
                  }
                >
                  <span className="blInk" />
                </span>
              );
            })}
          {/* client 2026-12-13 (「もっと太く、でも中に黒い筋はなし」): the dark halo lives on its own copy of the words
              under the light ones — the light letters carry no shadow, so a neighbour's shadow can never streak across a
              thickened stroke; the copy wraps exactly like them (same box, same rules) */}
          <span aria-hidden className="blHalo">
            {phrases.map((p, i) => (
              <span key={i} className="blP" style={{ ['--i' as string]: String(i) } as CSSProperties}>
                {brushGlyphs(p).map((g, k) => (
                  <span key={k} className={`blK blK-${g.kind}`} style={{ fontSize: `${g.scale}em` }}>
                    {g.text}
                  </span>
                ))}
              </span>
            ))}
            {/* the seal's room too (invisible), so the copy wraps and balances exactly like the light words */}
            {loud && !faded && <span className="blSeal" style={{ visibility: 'hidden' }} />}
          </span>
          {phrases.map((p, i) => (
            <span key={i} className="blP" style={{ ['--i' as string]: String(i) } as CSSProperties}>
              {brushGlyphs(p).map((g, k) => (
                <span key={k} className={`blK blK-${g.kind}`} style={{ fontSize: `${g.scale}em` }}>
                  {g.text}
                </span>
              ))}
            </span>
          ))}
          {loud && !faded && (
            <span aria-hidden className={`blSeal ${newest ? 'blSealIn' : ''}`} style={{ ['--d' as string]: `${phrases.length * 90 + 380}ms` } as CSSProperties}>
              {seal}
            </span>
          )}
          {loud && !faded && newest && (
            <span aria-hidden className="blDrops">
              {[0, 1, 2, 3, 4].map((k) => (
                <i key={k} style={{ ['--k' as string]: String(k), ['--r' as string]: ((hand(`${plain}${k}`) - 0.5) * 2).toFixed(3) } as CSSProperties} />
              ))}
            </span>
          )}
        </span>
      </div>
    </>
  );
}

const BRUSH_LYRIC_CSS = `
.blBox { position: relative; width: fit-content; max-width: 86vw; margin: 0 auto; pointer-events: auto; font-family: ${BRUSH_DISPLAY}; font-weight: 400; color: #fffaf0; line-height: 1.18; letter-spacing: .03em; font-size: calc(clamp(26px, 7.6vw, 48px) * var(--fit, 1)); font-feature-settings: "palt" 1; backface-visibility: hidden; }
/* client 2026-12-13 (「もう少し太く」): the brush font thickened by a stroke of its own ink (scaled to the size, painted
   under the fill), so it keeps its brush edges and reads on strong pictures */
/* client 2026-12-13 (「太くしたら潰れて読みにくい」): the thickening is set per kind of character, in each run's own em —
   measured on the font (counter area of dense kanji 曜魔議響驚輝鬱護, hiragana loops あぬめゆね, open katakana): a single
   width either left kana thin or filled the kanji. Kanji and the hiragana loops take a light stroke (their counters
   close fast), the open katakana and ！ take more — bolder overall, and no closed-up kanji (design/style-ac/chatbrush/weight.md) */
.blBox { --bwHan: .045em; --bwHira: .045em; --bwKata: .075em; --bwBang: .065em; --bwPunct: .04em; --bwOther: .05em; }
.blText { -webkit-text-stroke: 0 #fffaf0; paint-order: stroke fill; text-shadow: none; }
.blText .blK { -webkit-text-stroke: var(--bwOther) #fffaf0; paint-order: stroke fill; }
.blText .blK-han { -webkit-text-stroke-width: var(--bwHan); }
.blText .blK-hira { -webkit-text-stroke-width: var(--bwHira); }
.blText .blK-kata { -webkit-text-stroke-width: var(--bwKata); }
.blText .blK-bang { -webkit-text-stroke-width: var(--bwBang); }
.blText .blK-punct { -webkit-text-stroke-width: var(--bwPunct); }
.blHalo .blK { -webkit-text-stroke: calc(var(--bwOther) + .08em) rgba(12,6,22,.88); paint-order: stroke fill; }
.blHalo .blK-han { -webkit-text-stroke-width: calc(var(--bwHan) + .08em); }
.blHalo .blK-hira { -webkit-text-stroke-width: calc(var(--bwHira) + .08em); }
.blHalo .blK-kata { -webkit-text-stroke-width: calc(var(--bwKata) + .08em); }
.blHalo .blK-bang { -webkit-text-stroke-width: calc(var(--bwBang) + .08em); }
.blHalo .blK-punct { -webkit-text-stroke-width: calc(var(--bwPunct) + .08em); }
/* the halo copy: dark ink a little wider than the letters, softly blurred — dark on dark, so no seam can show */
.blHalo { position: absolute; inset: 0; z-index: -1; display: block; pointer-events: none; color: rgba(12,6,22,.92); -webkit-text-stroke: 0 rgba(12,6,22,.88); paint-order: stroke fill;
  text-shadow: 0 0 6px rgba(12,6,22,.85), 0 2px 12px rgba(10,6,24,.7), 0 0 22px color-mix(in srgb, var(--c) 55%, transparent); text-wrap: balance; word-break: keep-all; overflow-wrap: normal; line-break: strict; }
.blText { position: relative; z-index: 0; display: block; text-wrap: balance; word-break: keep-all; overflow-wrap: normal; line-break: strict; }
/* each phrase lands like ink: it rises a touch and gathers (opacity and transform only — the compositor's, never a filter) */
.blP { display: inline-block; white-space: nowrap; animation: blIn .55s cubic-bezier(.2,.8,.2,1) both; animation-delay: calc(var(--i) * 90ms); }
.blFaded { opacity: .55; font-size: calc(clamp(15px, 4.2vw, 24px) * var(--fit, 1)); }
.blFaded .blP { animation: none; }
.blName { display: block; font-family: 'M PLUS Rounded 1c', sans-serif; font-size: 11.5px; font-weight: 800; letter-spacing: .12em; margin-bottom: 2px; text-shadow: 0 1px 4px rgba(0,0,0,.6); }
/* the stroke under the words: the speaker's own stroke sprite from the atlas (uniform scale, tinted), revealed by a pair of
   counter-moving boxes (the outer slides in with a feathered edge, the inner slides back so the stroke stays put) */
/* the backdrop: one faint brush stroke per line of words, laid across the line (uniform scale — its own aspect), dark ink
   mixed with the speaker's colour, so white words keep their contrast on the busiest picture; it is there for reading,
   so it stays while the line is read (faded lines keep a lighter one) */
.blInkWrap { position: absolute; z-index: -1; translate: 0 -50%; aspect-ratio: var(--sAsp, 400 / 59); overflow: hidden; pointer-events: none; rotate: var(--tilt, 0deg);
  -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 9%, #000 86%, transparent 100%), linear-gradient(180deg, transparent 0, #000 20%, #000 80%, transparent 100%);
  mask-image: linear-gradient(90deg, transparent 0, #000 9%, #000 86%, transparent 100%), linear-gradient(180deg, transparent 0, #000 20%, #000 80%, transparent 100%);
  -webkit-mask-composite: source-in; mask-composite: intersect; }
.blInk { position: absolute; inset: 0; background: color-mix(in srgb, var(--c) 30%, #120a24); opacity: .72;
  -webkit-mask-image: var(--sImg); mask-image: var(--sImg); -webkit-mask-size: var(--sSize); mask-size: var(--sSize);
  -webkit-mask-position: var(--sPos); mask-position: var(--sPos); -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat; }
.blFaded .blInk { opacity: .5; }
.blInkIn { animation: blWipe .55s cubic-bezier(.3,.7,.2,1) calc(var(--li) * 110ms) both; }
.blInkIn .blInk { animation: blWipeBack .55s cubic-bezier(.3,.7,.2,1) calc(var(--li) * 110ms) both; }
@keyframes blWipe { from { transform: translate3d(-100%,0,0); } to { transform: translate3d(0,0,0); } }
@keyframes blWipeBack { from { transform: translate3d(100%,0,0); } to { transform: translate3d(0,0,0); } }
@keyframes blIn { from { opacity: 0; transform: translate3d(0,.16em,0) scale(.94); } 60% { opacity: 1; } to { opacity: 1; transform: translate3d(0,0,0) scale(1); } }
/* the 落款: the speaker's seal, stamped after a line said with force */
.blSeal { display: inline-block; vertical-align: .55em; margin-left: .18em; width: 1.05em; height: 1.05em; line-height: 1.05em; font-size: .42em; text-align: center; color: color-mix(in srgb, var(--c) 22%, #1a0c06); background: var(--c); border-radius: .14em; -webkit-text-stroke: 0; rotate: -7deg; text-shadow: none; box-shadow: inset 0 0 0 .07em rgba(255,246,234,.55), 0 0 10px color-mix(in srgb, var(--c) 60%, transparent); opacity: .92; }
.blSealIn { animation: blStamp .42s cubic-bezier(.3,1.6,.4,1) var(--d, 600ms) both; }
@keyframes blStamp { from { opacity: 0; transform: scale(2.1); } 60% { opacity: .95; } to { opacity: .92; transform: scale(1); } }
/* a few ink drops flicked off the end of a forceful line */
.blDrops { position: absolute; right: -.2em; top: 20%; width: 0; height: 0; pointer-events: none; }
.blDrops i { position: absolute; width: calc(.07em + var(--k) * .012em); height: calc(.07em + var(--k) * .012em); border-radius: 50%; background: var(--c); opacity: 0;
  animation: blDrop .7s cubic-bezier(.2,.7,.3,1) calc(.35s + var(--k) * 40ms) both; }
@keyframes blDrop { from { opacity: .9; transform: translate3d(0,0,0) scale(.6); } to { opacity: 0; transform: translate3d(calc(.5em + var(--k) * .18em), calc(var(--r) * .8em + .35em), 0) scale(1); } }
@media (prefers-reduced-motion: reduce) { .blP, .blInkIn, .blInkIn .blInk, .blSealIn { animation: none; } .blDrops { display: none; } }
`;
