'use client';

import { useLayoutEffect, useRef, type CSSProperties, type Ref } from 'react';
import { LyricBurst } from '../LyricBurst';
import { MAGIC_SERIF } from '../controls';

/**
 * The anime-style cut-in (client 2026-12-07: the race's hologram was too faint → 「アニメのカットインみたいな感じ」),
 * shared by the Saturn record race and Jupiter's ショータイム: a dark band in the member's colour slides across with
 * focus lines and a white flash and a little shake, the character's close-up inside it, their name in bold and their
 * words popping in on the beat (LyricBurst; the caller's frame loop writes `--said` on `wordsRef`); after ~0.8 s the
 * band narrows to a strip so the play behind stays visible; `out` slides it away. Pre-made CSS only (transforms move).
 */
export function AnimeCutIn({
  out,
  name,
  face,
  colour,
  words,
  wordsKey,
  wordsRef,
  zoom = 1,
  style,
  testId,
}: {
  out: boolean;
  name: string;
  /** the close-up: their chibi (else their figure); none: a soft disc */
  face: string | null;
  colour: string;
  words: string;
  /** a new key per phrase re-runs the pop-in */
  wordsKey: string;
  wordsRef?: Ref<HTMLDivElement>;
  zoom?: number;
  /** where it sits (top / left / height / zIndex) */
  style?: CSSProperties;
  testId?: string;
}) {
  // a long name shrinks to fit its room (down to 60%, never under 20 px) before it is ever cut with "…"
  const nameRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const el = nameRef.current;
      if (!el) return;
      el.style.fontSize = '';
      const room = el.clientWidth;
      const need = el.scrollWidth;
      if (room > 0 && need > room) {
        const px = parseFloat(getComputedStyle(el).fontSize) || 0;
        // never below ~20 px before the strip's scale, so a phone keeps the name ≥ 16 px when the band narrows
        if (px) el.style.fontSize = `${Math.max(px * 0.6, 20, (px * room) / need - 0.5)}px`;
      }
    };
    fit();
    // the serif arrives late on a first visit and is wider than its fallback: fit again once it is in
    let live = true;
    document.fonts?.ready.then(() => live && fit());
    return () => {
      live = false;
    };
  }, [name, zoom]);
  return (
    <>
      <style>{CUT_CSS}</style>
      <div className={out ? 'rcCut rcOut' : 'rcCut'} style={{ ...style, ['--c' as string]: colour } as CSSProperties} data-testid={testId} aria-live="polite">
        <div className="rcFlash" aria-hidden />
        <div className="rcBand" aria-hidden />
        <div className="rcBody" style={{ zoom }}>
          <div className="rcFace">{face ? <img src={face} alt="" draggable={false} /> : <div className="rcNoFace" />}</div>
          <div className="rcText">
            <div ref={nameRef} className="rcName" style={{ fontFamily: MAGIC_SERIF }}>{name}</div>
            <div ref={wordsRef} className="rcWords" style={{ ['--said' as string]: '0' } as CSSProperties}>
              <LyricBurst key={wordsKey} text={words} colour={colour} accent="#ffffff" />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

const CUT_CSS = `
.rcCut{position:absolute;right:0;height:clamp(150px,30vh,300px);pointer-events:none;animation:rcIn .32s cubic-bezier(.2,1.25,.35,1) both}
.rcCut.rcOut{animation:rcAway .36s cubic-bezier(.6,0,.8,.4) both}
@keyframes rcIn{from{transform:translateX(-112%)}to{transform:none}}
@keyframes rcAway{from{transform:none;opacity:1}to{transform:translateX(112%);opacity:.6}}
.rcBand{position:absolute;inset:0 -6%;transform:skewY(-6deg);transform-origin:50% 0;border-top:3px solid #fff;border-bottom:3px solid #fff;
 background:repeating-conic-gradient(from 0deg at 24% 50%,rgba(255,255,255,.2) 0deg 1.2deg,rgba(255,255,255,0) 1.2deg 6.5deg),
 linear-gradient(100deg,#07030d 0%,color-mix(in srgb,var(--c) 78%,#000) 42%,#140820 100%);
 box-shadow:0 0 0 6px color-mix(in srgb,var(--c) 55%,transparent),0 14px 40px rgba(0,0,0,.55);
 animation:rcShake .3s steps(6) both,rcStrip .42s .8s cubic-bezier(.4,0,.2,1) forwards}
@keyframes rcStrip{to{transform:skewY(-6deg) scaleY(.62)}}
@keyframes rcShake{0%{translate:0 0}25%{translate:-6px 3px}50%{translate:5px -3px}75%{translate:-3px 2px}100%{translate:0 0}}
.rcFlash{position:fixed;inset:0;background:#fff;opacity:0;animation:rcFlashA .28s ease-out both}
@keyframes rcFlashA{0%{opacity:.55}100%{opacity:0}}
.rcBody{position:absolute;inset:0;display:flex;align-items:center;gap:3%;padding:0 4%;transform-origin:0 0;animation:rcBodyStrip .42s .8s cubic-bezier(.4,0,.2,1) forwards}
@keyframes rcBodyStrip{to{transform:scale(.62)}}
.rcFace{position:relative;flex:0 0 auto;align-self:stretch;margin:-4% 0;width:min(40%,30vh);overflow:hidden;clip-path:polygon(8% 0,100% 0,92% 100%,0 100%);
 background:radial-gradient(closest-side,color-mix(in srgb,var(--c) 70%,#fff) 0%,color-mix(in srgb,var(--c) 40%,#000) 70%,#07030d 100%)}
.rcFace img{width:100%;height:100%;object-fit:cover;object-position:50% 0%;transform:scale(1.22);transform-origin:50% 0%;animation:rcZoom 3.2s ease-out both}
@keyframes rcZoom{from{transform:scale(1.12)}to{transform:scale(1.3)}}
.rcNoFace{width:100%;height:100%;border-radius:50%;background:#ffd7ef}
.rcText{min-width:0;flex:1 1 auto;display:flex;flex-direction:column;align-items:flex-start;gap:.2em}
.rcName{font-weight:900;color:#fff;font-size:clamp(26px,7vw,52px);line-height:1.05;letter-spacing:.04em;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis;
 -webkit-text-stroke:.08em color-mix(in srgb,var(--c) 85%,#000);paint-order:stroke fill;text-shadow:0 4px 0 rgba(0,0,0,.45)}
.rcWords{width:100%}
.rcWords .cyLyric{justify-content:flex-start;max-width:100%;font-size:max(18px,calc(clamp(20px,5.4vw,40px) * var(--fit,1)))}
/* client 2026-12-07 (phone: the name and title got tiny once the band narrowed): a narrow screen narrows less, so the
   name stays ≥ 16 px and the words ≥ 14 px on screen */
@media (max-width: 600px){.rcBand{animation:rcShake .3s steps(6) both,rcStripP .42s .8s cubic-bezier(.4,0,.2,1) forwards}.rcBody{animation:rcBodyStripP .42s .8s cubic-bezier(.4,0,.2,1) forwards}}
@keyframes rcStripP{to{transform:skewY(-6deg) scaleY(.78)}}
@keyframes rcBodyStripP{to{transform:scale(.8)}}
@media (max-width: 600px) and (prefers-reduced-motion: reduce){.rcBand{animation:rcStripP .01s .8s forwards}}
@media (prefers-reduced-motion: reduce){.rcFlash{display:none}.rcBand{animation:rcStrip .01s .8s forwards}.rcFace img{animation:none}}
`;
