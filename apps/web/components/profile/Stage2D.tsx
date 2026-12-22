'use client';

import { useRef, useState } from 'react';
import { earArt } from '@/lib/profile/ears';
import type { StageProps } from '@/lib/profile/stage';
import { Figure } from './ui';
import { HoloMirror, MirrorCarousel } from './AnimalMirror';
import { TOKENS, type Look } from './theme';

/**
 * The default 2D STAGE (lib/profile/stage.ts): plain props in, a picture out. Mirror slot (photo), the big animal (animal), figures that rotate with depth (colour),
 * the finished figure (confirm / done). Shell / generating / failed are drawn as simple 2D placeholders (storyboard frames 4 and 7).
 */
/** the painted floating mirror (owner pick: design/concepts/moon/profile-art/cloud1.webp, a lavender cloud-puff, transparent 1024 px). The glass is an opaque pale fill: the live picture is laid over a round, soft-edged mask the size of the glass. */
export const MIRROR_ART: string | null = '/lab/profile/mirror-cloud1.webp';
/** where the glass is inside the art (fractions of the 1024 px image, measured): centre and diameter */
const GLASS = { cx: 0.4995, cy: 0.4897, d: 0.534 };

const Shell = ({ open, pulse }: { open: boolean; pulse?: boolean }) => (
  <svg width="220" height="150" viewBox="-110 -70 220 150" aria-hidden data-shell={open ? 'open' : 'closed'}>
    {open ? (
      <g><path d="M-90 10C-90 -50 90 -50 90 10C90 50 40 62 0 62C-40 62 -90 50 -90 10Z" fill="#f4b6c0" stroke="#1d1633" strokeWidth="5" strokeLinejoin="round" /><path d="M-88 14C-80 60 -30 78 0 78C30 78 80 60 88 14C70 34 -70 34 -88 14Z" fill="#f7d9c4" stroke="#1d1633" strokeWidth="5" strokeLinejoin="round" /></g>
    ) : (
      <g><path d="M-92 20C-92 -60 92 -60 92 20C92 62 40 78 0 78C-40 78 -92 62 -92 20Z" fill="#f7d9c4" stroke="#1d1633" strokeWidth="5" strokeLinejoin="round" /><path d="M-70 20L-52 -34M-40 22L-28 -46M0 22L0 -50M40 22L28 -46M70 20L52 -34" stroke="#1d1633" strokeOpacity=".35" strokeWidth="3.5" strokeLinecap="round" /><path d="M-88 22Q0 38 88 22" fill="none" stroke="#1d1633" strokeWidth="4" /></g>
    )}
    {pulse && <g fill="none" stroke="#fff6de" strokeLinecap="round" strokeWidth="3" strokeDasharray="8 10"><path d="M-100 20A110 80 0 0 1 100 20" strokeOpacity=".5"><animate attributeName="stroke-opacity" values=".15;.6;.15" dur="2.4s" repeatCount="indefinite" /></path></g>}
  </svg>
);

export function Stage2D(p: StageProps & { look?: Look; wide?: boolean }) {
  const t = TOKENS[p.look ?? 'night'];
  const wide = !!p.wide;
  const figH = wide ? 'min(46vh, 480px)' : 'min(44vh, 390px)';
  const spec = p.colour ? { color: p.colour, style: p.robe } : null;
  const acc = { glasses: p.glasses, ears: p.animal, lens: '#262a5c' } as const;

  // ---- photo: the mirror slot (tap = shutter) / the shell while generating / the retry
  if (p.step === 'photo') {
    if (p.photo.state === 'generating') return <div className="pf-fig" data-stage="generating"><Shell open={false} pulse /></div>;
    if (p.photo.state === 'failed') return <button type="button" className="pf-fig" data-stage="failed" onClick={p.onRetry} aria-label="もういちど" style={{ border: 0, background: 'none', cursor: 'pointer' }}><Shell open={false} /></button>;
    const S = wide ? 440 : 330;
    return (
      <div className="pf-fig" data-stage="photo">
        <button type="button" onClick={p.onShutter} aria-label="かがみ" data-mirror-slot style={{ position: 'relative', width: S, height: S, padding: 0, border: 0, background: 'none', cursor: 'pointer', animation: 'pfbob 4.2s ease-in-out infinite' }}>
          {MIRROR_ART ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={MIRROR_ART} alt="" draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
          ) : (
            <svg width={S} height={S} viewBox="0 0 100 100" aria-hidden style={{ position: 'absolute', inset: 0 }}>
              <circle cx="50" cy="50" r="46" fill="#d9b45a" stroke="#1d1633" strokeWidth="2.6" />
              <circle cx="50" cy="50" r="38" fill="#c9d6ee" stroke="#1d1633" strokeWidth="2" />
              <path d="M18 30Q26 14 44 10" fill="none" stroke="#fff6de" strokeWidth="2.4" strokeLinecap="round" opacity=".7" />
            </svg>
          )}
          <span data-glass style={{ position: 'absolute', left: `${(GLASS.cx - GLASS.d / 2) * 100}%`, top: `${(GLASS.cy - GLASS.d / 2) * 100}%`, width: `${GLASS.d * 100}%`, height: `${GLASS.d * 100}%`, borderRadius: '50%', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center',
            WebkitMaskImage: 'radial-gradient(circle, #000 80%, transparent 100%)', maskImage: 'radial-gradient(circle, #000 80%, transparent 100%)' }}>
            {p.photo.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.photo.url} alt="" data-photo-preview draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }} />
            ) : (
              <svg width="42%" viewBox="0 0 64 64" aria-hidden><circle cx="32" cy="24" r="11" fill="none" stroke="#8c84b4" strokeWidth="3.4" /><path d="M10 56c2-12 11-18 22-18s20 6 22 18" fill="none" stroke="#8c84b4" strokeWidth="3.4" strokeLinecap="round" /></svg>
            )}
          </span>
        </button>
      </div>
    );
  }

  // ---- animal: only the chosen animal, big (the figure does not exist yet)
  if (p.step === 'animal' && (p.animalStage ?? 'mirrors') === 'mirrors') {
    return (
      <div className="pf-fig" data-stage="animal" style={{ alignItems: 'center' }}>
        <MirrorCarousel animals={p.animals ?? []} value={p.animal} onPick={(id) => p.onPickAnimal?.(id)} photoUrl={p.photo.url} size={wide ? 440 : 330} />
      </div>
    );
  }
  if (p.step === 'animal' && p.animalStage === 'holo') {
    const S = wide ? 420 : 320;
    return (
      <div className="pf-fig" data-stage="animal" style={{ paddingTop: 36 }}>
        <HoloMirror animal={p.animal} photoUrl={p.photo.url} size={S} />
      </div>
    );
  }
  if (p.step === 'animal') {
    return (
      <div className="pf-fig" data-stage="animal">
        {p.animal && (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={p.animal} src={earArt(p.animal)} alt="" draggable={false} data-animal-big={p.animal} style={{ height: wide ? 'min(52vh, 520px)' : 'min(50vh, 440px)', maxWidth: '92%', objectFit: 'contain' }} />
        )}
      </div>
    );
  }

  // ---- colour: one figure big in front, the others behind; swipe = they rotate
  if (p.step === 'colour') return <ColourDepth p={p} figH={figH} wide={wide} acc={acc} t={t} />;

  // ---- confirm / done: the finished figure
  return <div className="pf-fig" data-stage={p.step}><Figure t={t} spec={spec} h={p.step === 'done' ? (wide ? 'min(48vh, 480px)' : 'min(48vh, 440px)') : 'min(44vh, 400px)'} acc={acc} /></div>;
}

function ColourDepth({ p, figH, wide, acc, t }: { p: StageProps; figH: string; wide: boolean; acc: { glasses: StageProps['glasses']; ears: StageProps['animal']; lens: string }; t: (typeof TOKENS)['night'] }) {
  const N = p.colours.length;
  const idx = Math.max(0, p.colours.findIndex((c) => c === p.colour));
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<number | null>(null);
  const W = wide ? 420 : 300; // the drag distance of one full turn
  const pr = drag == null ? 0 : Math.max(-1, Math.min(1, -drag / W)); // dragging left brings the NEXT colour forward
  return (
    <div data-depth data-stage="colour" role="group" aria-label="いろ" onPointerDown={(e) => { start.current = e.clientX; setDrag(0); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); }}
      onPointerMove={(e) => { if (start.current != null) setDrag(e.clientX - start.current); }}
      onPointerUp={() => { const dx = drag ?? 0; start.current = null; setDrag(null); if (dx < -40) p.onRotate(1); else if (dx > 40) p.onRotate(-1); }}
      onPointerCancel={() => { start.current = null; setDrag(null); }}
      style={{ position: 'relative', flex: 1, minHeight: 0, touchAction: 'pan-y', userSelect: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {[-2, -1, 0, 1, 2].map((o) => {
        const c = p.colours[(idx + o + N * 4) % N];
        const r = o + pr, ar = Math.min(Math.abs(r), 2);
        const x = Math.sign(r) * (Math.min(ar, 1) * 36 + Math.max(0, ar - 1) * 14);
        const sc = 1 - Math.min(ar, 1) * 0.28 - Math.max(0, ar - 1) * 0.1;
        const op = ar > 1.55 ? 0 : 1 - Math.min(ar, 1) * 0.5;
        return (
          <div key={o} aria-hidden={o !== 0} data-slot={o} data-colour-front={o === 0 ? c : undefined} onClick={() => { if (Math.abs(o) === 1) p.onRotate(o as -1 | 1); }}
            style={{ position: 'absolute', left: '50%', bottom: '4%', transform: `translateX(calc(-50% + ${x}%)) scale(${sc.toFixed(3)})`, transformOrigin: '50% 100%', opacity: op, zIndex: 10 - Math.round(ar * 4), filter: Math.abs(r) < 0.3 ? 'none' : `brightness(${(1 - Math.min(ar, 1) * 0.35).toFixed(2)})`,
              transition: drag == null ? 'transform .38s cubic-bezier(.3,.9,.3,1), opacity .3s, filter .3s' : 'none', pointerEvents: Math.abs(o) === 1 ? 'auto' : 'none' }}>
            <Figure t={t} spec={{ color: c, style: p.robe }} h={figH} acc={acc} shadow={o === 0} />
          </div>
        );
      })}
    </div>
  );
}
