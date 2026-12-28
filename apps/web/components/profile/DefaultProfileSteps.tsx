'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { MEMBER_COLORS, MEMBER_COLOR_IDS, type MemberColorId } from '@/lib/planet/memberColor';
import { PROFILE_ANIMAL_IDS, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { ANIMAL_JA, DEFAULT_COLOUR_OF, DEFAULT_LOOK, dpThumbUrl, dpToken, type DefaultSpec } from '@/lib/profile/defaultFigure';
import { prefetchBase, prefetchDefault, useDefaultFigureUrl } from '@/lib/profile/defaultFigureClient';
import { LOOK_IDS, LOOK_JA, type LookId } from '@/lib/profile/looksOverlay';
import { FONT, colourJa, type Tokens } from './theme';
import { PlateButton, TAP } from './ui';

/**
 * The three steps of the DEFAULT profile (Phase D, design/spec/moon-core/PROFILE-FLOW.md): animal (8 cards) > colour (8 swatches) > look (3 options), plus the confirm summary and the
 * welcome picture. One big preview stays in the same place on all of them and updates live; the choices sit under it (thumb reach on a phone). Plain, few words, no glow.
 */
const stageH = (wide: boolean) => (wide ? 'min(46vh, 480px)' : 'min(40vh, 340px)');

export const DpTitle = ({ t, children, sub }: { t: Tokens; children: ReactNode; sub?: ReactNode }) => (
  <div style={{ textAlign: 'left', padding: '6px 4px 10px' }}>
    <h1 className="pf-title" style={{ margin: 0, fontFamily: FONT, fontWeight: 900, fontSize: 28, lineHeight: 1.25, color: t.ink, letterSpacing: '.02em' }}>{children}</h1>
    {sub && <p style={{ margin: '6px 0 0', fontFamily: FONT, fontWeight: 500, fontSize: 15, lineHeight: 1.5, color: t.sub }}>{sub}</p>}
  </div>
);

/** the big picture of the profile being made: the ready thumb of the animal first (never another animal's picture), the composed picture fades in over it, a colour / look change keeps the last picture until the new one is ready */
export function DpPreview({ spec, h, label }: { spec: DefaultSpec | null; h: number | string; label?: string }) {
  const url = useDefaultFigureUrl(spec ? dpToken(spec) : null, { preview: true });
  const [last, setLast] = useState<{ animal: ProfileAnimalId; url: string } | null>(null);
  useEffect(() => { if (url && spec) setLast({ animal: spec.animal, url }); }, [url]); // eslint-disable-line react-hooks/exhaustive-deps -- `spec` is what `url` was made for
  const sameAnimal = last && spec && last.animal === spec.animal;
  const src = url ?? (sameAnimal ? last!.url : spec ? dpThumbUrl(spec.animal) : null);
  return (
    <div className="pf-fig" data-dp-preview={spec ? `${spec.animal}-${spec.colour}-${spec.look}` : ''} data-ready={url ? '1' : '0'}>
      <div style={{ position: 'relative', height: h, aspectRatio: '2 / 3', maxWidth: '100%' }}>
        {src && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={label ?? ''} draggable={false} data-dp-img style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', transition: 'opacity .18s', opacity: url || sameAnimal ? 1 : 0.92 }} />
        )}
      </div>
    </div>
  );
}

/** the face of an animal as a round chip (the ready thumb, cropped to the head). No `size` = fill the parent (a square). */
export function FaceChip({ src, size }: { src: string; size?: number }) {
  return (
    <span aria-hidden style={{ display: 'block', width: size ?? '100%', height: size ?? '100%', aspectRatio: '1 / 1', borderRadius: '50%', overflow: 'hidden', position: 'relative', flex: 'none' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" draggable={false} style={{ position: 'absolute', width: '162%', left: '-31%', top: 0, maxWidth: 'none' }} />
    </span>
  );
}

const ring = (t: Tokens, r: number | string = '50%', inset = -5): CSSProperties => ({ position: 'absolute', inset, borderRadius: r, border: `4px solid ${t.ring}`, outline: `2px solid ${t.ringLine}`, pointerEvents: 'none' });

/** step 1: choose one of 8 animals */
export function DpAnimalStep({ t, animal, colour, look, onPick, wide, photoEntry }: { t: Tokens; animal: ProfileAnimalId | null; colour: MemberColorId | null; look: LookId; onPick: (a: ProfileAnimalId) => void; wide: boolean; photoEntry?: { onClick: () => void } | null }) {
  const cur = animal ?? PROFILE_ANIMAL_IDS[0];
  useEffect(() => { if (!animal) onPick(PROFILE_ANIMAL_IDS[0]); }, [animal, onPick]);
  useEffect(() => { prefetchBase(cur); }, [cur]);
  const size = wide ? 92 : 74;
  return (
    <>
      <DpTitle t={t}>どうぶつを えらぼう</DpTitle>
      <DpPreview spec={{ animal: cur, colour: colour ?? DEFAULT_COLOUR_OF[cur], look }} h={stageH(wide)} label={ANIMAL_JA[cur]} />
      <div role="radiogroup" aria-label="どうぶつ" data-animals style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: wide ? 18 : 10, justifyItems: 'center', width: '100%', maxWidth: 520, margin: '0 auto', padding: `10px 4px ${photoEntry ? 8 : 24}px`, marginTop: 'auto' }}>
        {PROFILE_ANIMAL_IDS.map((a, i) => {
          const on = a === animal;
          return (
            <button key={a} type="button" role="radio" aria-checked={on} aria-label={ANIMAL_JA[a]} data-animal={a} data-on={on ? '1' : '0'} onClick={() => onPick(a)}
              style={{ position: 'relative', width: '100%', maxWidth: size, aspectRatio: '1 / 1', minWidth: TAP, padding: 0, border: 0, background: 'none', cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }}>
              {on && <span aria-hidden style={ring(t)} />}
              <BrushPlate seed={30 + i} fill={t.plate} line={t.plateLine} r={size / 2} style={{ width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden', display: 'block' }}>
                <FaceChip src={dpThumbUrl(a)} />
              </BrushPlate>
            </button>
          );
        })}
      </div>
      {photoEntry && (
        <div style={{ paddingTop: 4, paddingBottom: 14 }}>
          <PlateButton t={t} seed={96} primary={false} onClick={photoEntry.onClick} data-cta="photo-path" style={{ minHeight: 52, fontSize: 16 }}>しゃしんで つくる (有料)</PlateButton>
        </div>
      )}
    </>
  );
}

/** step 2: choose one of 8 colours (the preview updates; any colour for any animal) */
export function DpColourStep({ t, animal, colour, look, onPick, wide }: { t: Tokens; animal: ProfileAnimalId; colour: MemberColorId | null; look: LookId; onPick: (c: MemberColorId) => void; wide: boolean }) {
  const cur = colour ?? DEFAULT_COLOUR_OF[animal];
  const size = wide ? 76 : 62;
  return (
    <>
      <DpTitle t={t}>いろを えらぼう</DpTitle>
      <DpPreview spec={{ animal, colour: cur, look }} h={stageH(wide)} label={`${ANIMAL_JA[animal]} ${colourJa(cur)}`} />
      <p data-dp-caption style={{ margin: '2px 0 0', textAlign: 'center', fontFamily: FONT, fontWeight: 700, fontSize: 16, color: t.sub, minHeight: 24 }}>{colourJa(cur)}</p>
      <div role="radiogroup" aria-label="いろ" data-colours style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: wide ? 18 : 12, justifyItems: 'center', width: '100%', maxWidth: 520, margin: '0 auto', padding: '8px 4px 24px', marginTop: 'auto' }}>
        {MEMBER_COLOR_IDS.map((c) => {
          const on = c === cur;
          return (
            <button key={c} type="button" role="radio" aria-checked={on} aria-label={colourJa(c)} data-colour={c} data-on={on ? '1' : '0'} onClick={() => onPick(c)}
              style={{ position: 'relative', width: '100%', maxWidth: size, aspectRatio: '1 / 1', minWidth: TAP, padding: 0, border: 0, background: 'none', cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }}>
              {on && <span aria-hidden style={ring(t)} />}
              <span aria-hidden style={{ display: 'block', width: '100%', height: '100%', borderRadius: '50%', background: MEMBER_COLORS[c].hex, border: `3px solid ${t.plateLine}`, boxSizing: 'border-box' }} />
            </button>
          );
        })}
      </div>
    </>
  );
}

/** NOT part of the creation flow any more (owner 2026-12-28: creation = animal + colour only, the look defaults to ふつう). Kept for the later look edit (profile edit / fitting-room revisit, tab かお). */
export function DpLookStep({ t, animal, colour, look, onPick, wide }: { t: Tokens; animal: ProfileAnimalId; colour: MemberColorId; look: LookId; onPick: (l: LookId) => void; wide: boolean }) {
  // the other two looks are composed in the background (one at a time), so switching is instant
  useEffect(() => { for (const l of LOOK_IDS) if (l !== look) prefetchDefault({ animal, colour, look: l }); }, [animal, colour, look]);
  return (
    <>
      <DpTitle t={t}>かおを えらぼう</DpTitle>
      <DpPreview spec={{ animal, colour, look }} h={stageH(wide)} label={`${ANIMAL_JA[animal]} ${LOOK_JA[look]}`} />
      <div role="radiogroup" aria-label="かお" data-looks style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: wide ? 18 : 10, width: '100%', maxWidth: 520, margin: '0 auto', padding: '10px 2px 26px', marginTop: 'auto' }}>
        {LOOK_IDS.map((l, i) => (
          <LookCard key={l} t={t} seed={70 + i} spec={{ animal, colour, look: l }} on={l === look} onClick={() => onPick(l)} wide={wide} />
        ))}
      </div>
    </>
  );
}
function LookCard({ t, seed, spec, on, onClick, wide }: { t: Tokens; seed: number; spec: DefaultSpec; on: boolean; onClick: () => void; wide: boolean }) {
  const url = useDefaultFigureUrl(dpToken(spec));
  const size = wide ? 96 : 76;
  return (
    <button type="button" role="radio" aria-checked={on} aria-label={LOOK_JA[spec.look]} data-look={spec.look} data-on={on ? '1' : '0'} onClick={onClick}
      style={{ position: 'relative', minHeight: TAP, padding: 0, border: 0, background: 'none', cursor: 'pointer', WebkitTapHighlightColor: 'transparent', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <span style={{ position: 'relative', display: 'block', width: size, height: size }}>
        {on && <span aria-hidden style={ring(t)} />}
        <BrushPlate seed={seed} fill={t.plate} line={t.plateLine} r={size / 2} style={{ width: size, height: size, borderRadius: '50%', overflow: 'hidden', display: 'block' }}>
          <span style={{ display: 'block', width: '100%', height: '100%', opacity: url ? 1 : 0.5, transition: 'opacity .2s' }}><FaceChip src={url ?? dpThumbUrl(spec.animal)} /></span>
        </BrushPlate>
      </span>
      <span style={{ fontFamily: FONT, fontWeight: 900, fontSize: 17, color: t.ink, letterSpacing: '.02em' }}>{LOOK_JA[spec.look]}</span>
    </button>
  );
}

/** confirm: the picture, then a one-line summary (face, name, colour) */
export function DpConfirm({ t, name, spec, err, wide }: { t: Tokens; name: string; spec: DefaultSpec; err: string | null; wide: boolean }) {
  return (
    <>
      <DpTitle t={t}>これで いい？</DpTitle>
      <div className="pf-split">
        <DpPreview spec={spec} h={stageH(wide)} label={ANIMAL_JA[spec.animal]} />
        <div className="pf-ctl" data-summary style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', paddingTop: 8, paddingBottom: 22 }}>
          <BrushPlate seed={70} fill={t.plate} line={t.plateLine} r={24} style={{ minHeight: 72 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '10px 16px' }}>
              <span style={{ width: 48, height: 48, borderRadius: '50%', overflow: 'hidden', flex: 'none', background: '#f3e4c2', display: 'block' }}><FaceChip src={dpThumbUrl(spec.animal)} size={48} /></span>
              <span data-summary-name style={{ fontFamily: FONT, fontWeight: 900, fontSize: 22, color: t.plateInk, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
              <span aria-label={colourJa(spec.colour)} style={{ width: 34, height: 34, borderRadius: '50%', background: MEMBER_COLORS[spec.colour].hex, border: `3px solid ${t.plateLine}`, boxSizing: 'border-box', flex: 'none' }} />
            </div>
          </BrushPlate>
          <p data-summary-detail style={{ margin: '0 6px', fontFamily: FONT, fontWeight: 700, fontSize: 16, color: t.sub }}>{ANIMAL_JA[spec.animal]} ・ {colourJa(spec.colour)}</p>
          {err && <p role="alert" data-error style={{ margin: '0 4px', fontFamily: FONT, fontWeight: 700, fontSize: 15, color: t.ink }}>{err}</p>}
        </div>
      </div>
    </>
  );
}

/** after saving */
export function DpDone({ t, name, spec, wide }: { t: Tokens; name: string; spec: DefaultSpec; wide: boolean }) {
  return (
    <div data-done style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <DpTitle t={t}>{`ようこそ、${name}`}</DpTitle>
      <DpPreview spec={spec} h={wide ? 'min(52vh, 520px)' : 'min(52vh, 440px)'} label={ANIMAL_JA[spec.animal]} />
    </div>
  );
}

export const dpSpecOfDraft = (d: { animal?: ProfileAnimalId | null; colour: MemberColorId | null; look?: LookId }): DefaultSpec | null =>
  d.animal ? { animal: d.animal, colour: d.colour ?? DEFAULT_COLOUR_OF[d.animal], look: d.look ?? DEFAULT_LOOK } : null;
