'use client';

import type { CSSProperties } from 'react';
import type { AcStage } from '@/lib/acHome/stages';
import type { AcCover } from '@/lib/acHome/layout';
import { quadMatrix } from '@/lib/acHome/quad';

/**
 * Client 2026-12-13 (ホーム第3弾): parts of the painting that move in code, at the painting's full resolution (no video,
 * no blur, no jump):
 *  · Pluto — the big book's right page turns over now and then: the page is the painting's own pixels, lifted off along
 *    the spine in 3D (a projective map puts it exactly back in place, so the start is seamless), its back a sheet of paper;
 *    it settles on the left page and fades.
 *  · Neptune's soap bubbles and Uranus's far hot-air balloons — cut out of the painting (their gaps painted over in the
 *    stage's clean copy) and floating slowly: a rise and fall, a sideways drift, a sway, each on its own slow rhythm, the
 *    far ones slower and smaller in their motion.
 * One layer in the painting's own pixels (scaled like the cover), under the figures. Reduced motion: all still.
 */
export function AcStageBits({ stage, cover }: { stage: AcStage; cover: AcCover }) {
  const bits = stage.bits;
  if (!bits) return null;
  const { iw, ih } = stage;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute left-0 top-0"
      style={{ width: iw, height: ih, transform: `translate(${cover.x}px, ${cover.y}px) scale(${cover.s})`, transformOrigin: '0 0' }}
      data-testid="ac-stage-bits"
    >
      <style>{BITS_CSS}</style>
      {bits.floats?.map((f, i) => {
        const [x, y, w, h] = f.box;
        // depth 0 (near) … 1 (far): the far ones move less and more slowly
        const d = f.depth ?? 0.5;
        const k = 1 - d * 0.55;
        const bob = (f.kind === 'bubble' ? 12 : 22) * k;
        const drift = (f.kind === 'bubble' ? 9 : 34) * k;
        const sway = f.kind === 'bubble' ? 0 : 3.2 * k;
        const t = (n: number) => `${(n * (1 + d * 0.7)).toFixed(2)}s`;
        const seed = (i * 7.31) % 1;
        const v = (name: string, val: string | number) => ({ [name]: val }) as CSSProperties;
        return (
          <div key={i} className="absolute" style={{ left: x * iw, top: y * ih, width: w * iw, height: h * ih }}>
            <div className="ac-bit-drift absolute inset-0" style={{ ...v('--a', `${drift}px`), animationDuration: t(23 + seed * 9), animationDelay: `${-seed * 30}s` }}>
              <div className="ac-bit-bob absolute inset-0" style={{ ...v('--a', `${bob}px`), animationDuration: t(9.5 + seed * 4), animationDelay: `${-seed * 17}s` }}>
                <div
                  className={`absolute inset-0 ${f.kind === 'bubble' ? 'ac-bit-breathe' : 'ac-bit-sway'}`}
                  style={{ ...v('--a', `${sway}deg`), transformOrigin: f.kind === 'bubble' ? '50% 50%' : '50% 15%', animationDuration: t(f.kind === 'bubble' ? 6.5 + seed * 3 : 7 + seed * 3), animationDelay: `${-seed * 11}s` }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.src} alt="" draggable={false} className="absolute inset-0 h-full w-full" />
                </div>
              </div>
            </div>
          </div>
        );
      })}
      {bits.book && <AcBookTurn src={stage.src} quad={bits.book.quad} every={bits.book.every ?? 9} iw={iw} ih={ih} />}
    </div>
  );
}

/** the page: a Wp × Hp sheet whose left edge is the spine, mapped onto the right page's quad */
function AcBookTurn({ src, quad, every, iw, ih }: { src: string; quad: [number, number][]; every: number; iw: number; ih: number }) {
  const Wp = 400;
  const Hp = 400;
  const q = quad.map(([u, v]) => [u * iw, v * ih] as [number, number]);
  const m = quadMatrix(Wp, Hp, q);
  if (!m) return null;
  return (
    <div className="absolute left-0 top-0" style={{ width: Wp, height: Hp, transformOrigin: '0 0', transform: m.css }}>
      {/* the page's shadow on the page under it while it lifts */}
      <div className="ac-book-shade absolute inset-0" style={{ animationDuration: `${every}s`, background: 'linear-gradient(to right, rgba(60,40,90,.28), rgba(60,40,90,0) 70%)' }} />
      <div className="ac-book-page absolute inset-0" style={{ animationDuration: `${every}s`, transformOrigin: '0 50%', transformStyle: 'preserve-3d' }}>
        <div className="absolute inset-0 overflow-hidden" style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}>
          {/* the painting, mapped back by the inverse: at rest the page is the painting itself, pixel for pixel */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" draggable={false} className="absolute left-0 top-0 max-w-none" style={{ width: iw, height: ih, transformOrigin: '0 0', transform: m.inverseCss }} />
          <div className="ac-book-light absolute inset-0" style={{ animationDuration: `${every}s` }} />
        </div>
        <div
          className="absolute inset-0"
          style={{
            transform: 'rotateY(180deg)',
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            background: 'radial-gradient(ellipse at 70% 40%, #fff4d8 0%, #fbe3b4 45%, #efc98e 100%)',
            boxShadow: 'inset -18px 0 30px rgba(170,110,60,.35)',
          }}
        >
          <div className="absolute inset-0 opacity-40" style={{ backgroundImage: 'url(/brush/canvas.webp)', backgroundSize: '220px', mixBlendMode: 'multiply' }} />
        </div>
      </div>
    </div>
  );
}

const BITS_CSS = `
@keyframes ac-bit-drift { 0%,100% { transform: translateX(calc(var(--a) * -1)); } 50% { transform: translateX(var(--a)); } }
@keyframes ac-bit-bob { 0%,100% { transform: translateY(calc(var(--a) * .6)); } 50% { transform: translateY(calc(var(--a) * -1)); } }
@keyframes ac-bit-sway { 0%,100% { transform: rotate(calc(var(--a) * -1)); } 50% { transform: rotate(var(--a)); } }
@keyframes ac-bit-breathe { 0%,100% { transform: scale(.975, 1.02); } 50% { transform: scale(1.025, .98); } }
.ac-bit-drift, .ac-bit-bob, .ac-bit-sway, .ac-bit-breathe { animation-timing-function: ease-in-out; animation-iteration-count: infinite; will-change: transform; }
.ac-bit-drift { animation-name: ac-bit-drift; } .ac-bit-bob { animation-name: ac-bit-bob; }
.ac-bit-sway { animation-name: ac-bit-sway; } .ac-bit-breathe { animation-name: ac-bit-breathe; }
/* the page: still, then lifting off along the spine and over to the left page, settling, gone (then back in place unseen) */
@keyframes ac-book-page {
  0%, 14% { transform: perspective(900px) rotateY(0deg); opacity: 1; }
  44% { transform: perspective(900px) rotateY(-100deg); opacity: 1; }
  62% { transform: perspective(900px) rotateY(-178deg); opacity: 1; }
  76% { transform: perspective(900px) rotateY(-180deg); opacity: 0; }
  99.9% { transform: perspective(900px) rotateY(-180deg); opacity: 0; }
  100% { transform: perspective(900px) rotateY(0deg); opacity: 0; }
}
@keyframes ac-book-light { 0%, 14% { background: rgba(255,250,235,0); } 34% { background: rgba(255,250,235,.25); } 44% { background: rgba(80,60,110,.3); } 62%, 100% { background: rgba(80,60,110,0); } }
@keyframes ac-book-shade { 0%, 14% { opacity: 0; } 34% { opacity: 1; } 62%, 100% { opacity: 0; } }
.ac-book-page { animation: ac-book-page 9s cubic-bezier(.45,.05,.4,1) infinite; will-change: transform, opacity; }
.ac-book-light { animation: ac-book-light 9s ease-in-out infinite; }
.ac-book-shade { animation: ac-book-shade 9s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .ac-bit-drift, .ac-bit-bob, .ac-bit-sway, .ac-bit-breathe, .ac-book-page, .ac-book-light, .ac-book-shade { animation: none; } }
`;
