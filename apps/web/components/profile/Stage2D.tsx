'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { earArt } from '@/lib/profile/ears';
import type { StageProps } from '@/lib/profile/stage';
import { Figure } from './ui';
import { Glass, HoloMirror, MirrorCarousel } from './AnimalMirror';
import { ShellStage } from './ShellStage';
import { useCamera } from './useCamera';
import { TOKENS, type Look } from './theme';

/**
 * The default 2D STAGE (lib/profile/stage.ts): plain props in, a picture out. Mirror slot (photo), the big animal (animal), figures that rotate with depth (colour),
 * the finished figure (confirm / done). Shell / generating / failed are drawn as simple 2D placeholders (storyboard frames 4 and 7).
 */
/** the painted floating mirror (owner pick: design/concepts/moon/profile-art/cloud1.webp, a lavender cloud-puff, transparent 1024 px). The glass is an opaque pale fill: the live picture is laid over a round, soft-edged mask the size of the glass. */
export const MIRROR_ART: string | null = '/lab/profile/mirror-cloud1.webp';
/** where the glass is inside the art (fractions of the 1024 px image, measured): centre and diameter */
const GLASS = { cx: 0.4995, cy: 0.4897, d: 0.534 };

/** the photo step's mirror: the LIVE front camera shows in the glass (mirrored) until the shutter; a tap shoots (pasha: one white frame + a squash), a denied / missing camera falls back to the file input */
const PHOTO_CSS = `
@keyframes pfflash{0%{opacity:0}18%{opacity:.92}100%{opacity:0}}
@keyframes pfsquash{0%{transform:scale(1,1)}25%{transform:scale(1.09,.88)}60%{transform:scale(.96,1.05)}100%{transform:scale(1,1)}}
@keyframes pfpicin{from{opacity:0}to{opacity:1}}
.pf-flash{position:fixed;inset:0;z-index:60;background:#fffdf5;pointer-events:none;opacity:0;animation:pfflash .3s ease-out both}
.pf-squash{animation:pfsquash .5s ease-out both!important}
.pf-picin{animation:pfpicin .5s ease-out both}
@media (prefers-reduced-motion:reduce){.pf-flash{display:none}.pf-squash{animation:none!important}}
`;
function PhotoMirror({ p, S }: { p: StageProps; S: number }) {
  const url = p.photo.url;
  const cam = useCamera(!url && !!p.onCapture);
  const [pasha, setPasha] = useState(0);
  const prevUrl = useRef(url);
  useEffect(() => { if (!prevUrl.current && url) { setPasha((n) => n + 1); const h = window.setTimeout(() => setPasha(0), 700); prevUrl.current = url; return () => window.clearTimeout(h); } prevUrl.current = url; }, [url]);
  const busy = useRef(false);
  const tap = async () => {
    if (url) { (p.onRetake ?? p.onShutter)(); return; }
    if (cam.status === 'live' && p.onCapture) {
      if (busy.current) return; busy.current = true;
      try { const f = await cam.shoot(); if (f) { cam.stop(); p.onCapture(f); } else p.onShutter(); } finally { busy.current = false; }
      return;
    }
    p.onShutter();
  };
  const tapRef = useRef(tap); tapRef.current = tap;
  const tick = useRef(p.shutterTick ?? 0);
  useEffect(() => { if ((p.shutterTick ?? 0) !== tick.current) { tick.current = p.shutterTick ?? 0; void tapRef.current(); } }, [p.shutterTick]);
  return (
    <div className="pf-fig" data-stage="photo" data-cam={cam.status} data-pasha={pasha ? '1' : '0'}>
      <style>{PHOTO_CSS}</style>
      {pasha > 0 && <div key={pasha} className="pf-flash" aria-hidden data-flash />}
      <button type="button" onClick={() => void tap()} aria-label="かがみ" data-mirror-slot style={{ position: 'relative', width: S, height: S, padding: 0, border: 0, background: 'none', cursor: 'pointer', animation: 'pfbob 4.2s ease-in-out infinite' }}>
        <span key={pasha} className={pasha ? 'pf-squash' : undefined} style={{ position: 'absolute', inset: 0, display: 'block' }}>
          {MIRROR_ART ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={MIRROR_ART} alt="" draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
          ) : (
            <svg width={S} height={S} viewBox="0 0 100 100" aria-hidden style={{ position: 'absolute', inset: 0 }}>
              <circle cx="50" cy="50" r="46" fill="#d9b45a" stroke="#1d1633" strokeWidth="2.6" />
              <circle cx="50" cy="50" r="38" fill="#c9d6ee" stroke="#1d1633" strokeWidth="2" />
            </svg>
          )}
          <Glass glass={GLASS} photoUrl={url}>
            {!url && cam.status !== 'off' && (
              // eslint-disable-next-line jsx-a11y/media-has-caption
              <video ref={cam.attach} playsInline muted autoPlay data-cam-video style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)', opacity: cam.status === 'live' ? 1 : 0, transition: 'opacity .3s' }} />
            )}
          </Glass>
        </span>
      </button>
    </div>
  );
}

export function Stage2D(p: StageProps & { look?: Look; wide?: boolean }) {
  const t = TOKENS[p.look ?? 'night'];
  const wide = !!p.wide;
  const figH = wide ? 'min(46vh, 480px)' : 'min(44vh, 390px)';
  const spec = p.colour ? { color: p.colour, style: p.robe } : null;
  const acc = { glasses: p.glasses, ears: p.animal, lens: '#262a5c' } as const;

  // ---- photo: the mirror slot (live camera / tap = shutter)
  if (p.step === 'photo') return <PhotoMirror p={p} S={wide ? 440 : 330} />;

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
  const waiting = p.photo.state === 'generating' || p.photo.state === 'failed' || p.photo.state === 'ready';
  const shelled = (inner: ReactNode) => (
    <div className="pf-fig" data-stage={p.step} data-photo-state={p.photo.state} style={{ position: 'relative' }}>
      <ShellStage state={p.photo.state as 'generating' | 'ready' | 'failed'} startedAt={p.photo.startedAt} ears={p.animal} photoUrl={p.photo.url} colour={p.colour} wide={wide} failKind={p.failKind} onRetry={p.onRetry}>{inner}</ShellStage>
    </div>
  );
  if (p.step === 'colour') return waiting ? shelled(<ColourDepth p={p} figH={figH} wide={wide} acc={acc} t={t} />) : <ColourDepth p={p} figH={figH} wide={wide} acc={acc} t={t} />;

  // ---- confirm / done: the finished figure (confirm waits for the generation: shell / retry first)
  if (p.step === 'confirm' && waiting) return shelled(<div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', paddingBottom: '3%' }}><Figure t={t} spec={spec} h={figH} acc={acc} shadow={false} /></div>);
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
