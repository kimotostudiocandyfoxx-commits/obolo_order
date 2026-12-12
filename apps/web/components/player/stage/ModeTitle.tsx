'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { MAGIC_ROUND, MAGIC_SERIF } from '../controls';
import { lookOf } from './showPlanet';
import { MODE_TITLE_MS, modeLogoSrc, modeTitleOf, type ModeKind } from '@/lib/player/modeTitles';

/**
 * Client 2026-12-08 (クオリティの提案6): the mode's title logo, big for ~2 s as a show starts in one of its modes. The
 * painted plate (no letters) with the Japanese title drawn over it; above the show (in the fullscreen element when one is
 * up, else the page), never catching a tap. Reduced motion: a plain fade.
 */
export function ModeTitle({ planet, mode, onDone }: { planet: string; mode: ModeKind; onDone?: () => void }) {
  const t = modeTitleOf(planet, mode);
  const look = lookOf(planet);
  const [plate, setPlate] = useState<'wait' | 'ok' | 'none'>('wait');
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!t) return;
    const img = new Image();
    img.src = modeLogoSrc(t);
    let live = true;
    img
      .decode()
      .then(() => live && setPlate('ok'))
      .catch(() => live && setPlate('none'));
    return () => void (live = false);
  }, [t]);
  useEffect(() => {
    const k = setTimeout(() => (setGone(true), onDone?.()), MODE_TITLE_MS);
    return () => clearTimeout(k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // the show may go fullscreen a moment after it opens: follow it into its fullscreen element (else it would be hidden)
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const at = () => setHost((document.fullscreenElement as HTMLElement | null) ?? document.body);
    at();
    document.addEventListener('fullscreenchange', at);
    document.addEventListener('webkitfullscreenchange', at);
    return () => {
      document.removeEventListener('fullscreenchange', at);
      document.removeEventListener('webkitfullscreenchange', at);
    };
  }, []);
  if (!t || gone || !host) return null;
  const edge = look?.edge ?? '#fff';
  const accent = look?.accent ?? '#ffd36b';
  // the plate's banner is about half its width: the title fits on one line there, shrinking for a long one
  const boxW = Math.min(window.innerWidth * 0.92, 720);
  const fs = Math.round(Math.max(16, Math.min(boxW * 0.085, (boxW * 0.5) / Math.max(1, t.title.length))));
  // pastel plates (Saturn, Venus, Uranus) carry a dark title; the night ones a white one
  const light = planet === 'saturn' || planet === 'venus' || planet === 'uranus';
  return createPortal(
    <div data-testid="mode-title" data-mode={t.id} aria-live="polite" className="mtWrap" style={{ ['--ed' as string]: edge, ['--ac' as string]: accent } as CSSProperties}>
      <style>{MT_CSS}</style>
      {/* client 2026-12-12 (AC world): the seat's / vehicle's light opens into a magic circle as the show begins */}
      <svg className="mtCircle" viewBox="-100 -100 200 200" aria-hidden>
        <circle r="92" className="mtC1" />
        <circle r="78" className="mtC2" />
        <circle r="58" className="mtC3" />
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} className="mtRune" transform={`rotate(${i * 30}) translate(0 -85)`} d="M0 -5 L3 0 L0 5 L-3 0 Z" />
        ))}
        <path className="mtStar" d="M0 -58 L50 29 L-50 29 Z M0 58 L-50 -29 L50 -29 Z" />
      </svg>
      <div className="mtCol">
        <span className="mtSub" style={{ fontFamily: MAGIC_ROUND }}>
          {t.sub}
        </span>
        <div className="mtBox">
          {plate === 'ok' ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="mtPlate" src={modeLogoSrc(t)} alt="" draggable={false} />
          ) : (
            <div className="mtPlate mtPlateCode" aria-hidden />
          )}
          <span className={`mtTitle${light ? ' mtInk' : ''}`} style={{ fontFamily: MAGIC_SERIF, fontSize: fs }}>
            {t.title}
          </span>
        </div>
      </div>
    </div>,
    host,
  );
}

const MT_CSS = `
.mtWrap{position:fixed;inset:0;z-index:1020;display:flex;align-items:center;justify-content:center;pointer-events:none;
 animation:mtWrapA ${MODE_TITLE_MS}ms ease both}
@keyframes mtWrapA{0%{opacity:0}10%{opacity:1}82%{opacity:1}100%{opacity:0}}
.mtWrap::before{content:"";position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(0,0,0,.42),rgba(0,0,0,0) 62%)}
.mtCol{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;
 animation:mtIn .55s cubic-bezier(.2,1.3,.35,1) both,mtOut .4s ${MODE_TITLE_MS - 420}ms ease-in both}
.mtBox{position:relative;width:min(92vw,720px);aspect-ratio:2.2/1;display:flex;align-items:center;justify-content:center}
@keyframes mtIn{from{transform:scale(.6) rotate(-3deg);opacity:0}to{transform:none;opacity:1}}
@keyframes mtOut{to{transform:scale(1.08);opacity:0}}
.mtPlate{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 10px 30px rgba(0,0,0,.5))}
.mtPlateCode{inset:24% 8%;width:auto;height:auto;border-radius:999px;border:3px solid var(--ed);
 background:linear-gradient(180deg,rgba(255,255,255,.18),rgba(0,0,0,.35)),color-mix(in srgb,var(--ac) 40%,#120a24);
 box-shadow:0 0 0 6px color-mix(in srgb,var(--ac) 45%,transparent),0 0 40px color-mix(in srgb,var(--ac) 60%,transparent)}
.mtSub{font-weight:800;letter-spacing:.3em;color:#fff;font-size:clamp(11px,2.6vw,18px);text-shadow:0 0 8px var(--ac),0 2px 4px rgba(0,0,0,.8)}
.mtTitle{position:relative;max-width:58%;font-weight:900;color:#fff;line-height:1.08;letter-spacing:.04em;white-space:nowrap;text-align:center;
 -webkit-text-stroke:.07em color-mix(in srgb,var(--ac) 45%,#1a0b2a);paint-order:stroke fill;
 text-shadow:0 0 18px var(--ac),0 4px 0 rgba(0,0,0,.35)}
.mtTitle.mtInk{color:#3a1748;-webkit-text-stroke:.08em #fff;text-shadow:0 0 14px #fff,0 3px 0 rgba(255,255,255,.5)}
.mtShine{position:absolute;inset:0;overflow:hidden;border-radius:12px}
.mtShine::after{content:"";position:absolute;top:-20%;bottom:-20%;width:18%;left:-30%;transform:skewX(-20deg);
 background:linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent);animation:mtShineA 1.1s .45s ease-out both}
@keyframes mtShineA{to{left:120%}}
.mtCircle{position:absolute;left:50%;top:50%;width:min(130vw,1100px);height:min(130vw,1100px);transform:translate(-50%,-50%);
 fill:none;stroke:var(--ac);opacity:0;filter:drop-shadow(0 0 6px var(--ac)) drop-shadow(0 0 18px var(--ac));
 animation:mtCircleA ${MODE_TITLE_MS}ms cubic-bezier(.2,.9,.3,1) both}
.mtCircle .mtC1{stroke-width:.8;stroke-dasharray:2 3}
.mtCircle .mtC2{stroke-width:1.4}
.mtCircle .mtC3{stroke-width:.6;stroke-dasharray:6 2}
.mtCircle .mtRune{fill:var(--ac);stroke:none}
.mtCircle .mtStar{stroke-width:.7;opacity:.8}
@keyframes mtCircleA{0%{opacity:0;transform:translate(-50%,-50%) scale(.12) rotate(-40deg)}
 18%{opacity:.95}70%{opacity:.6;transform:translate(-50%,-50%) scale(1) rotate(18deg)}
 100%{opacity:0;transform:translate(-50%,-50%) scale(1.15) rotate(30deg)}}
@media (prefers-reduced-motion: reduce){.mtCol{animation:none}.mtShine::after{animation:none;display:none}.mtCircle{display:none}}
`;
