'use client';

import { useId } from 'react';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { PlateButton } from './ui';
import { FONT, type Tokens } from './theme';

/**
 * The photo consent card (owner-supplied after the legal check, 2026-12). Shown immediately BEFORE the photo / camera step: no camera request and no preview before
 * both boxes are ticked and the button pressed. The wording is the owner's, character for character; do not edit it here (a change of the TEXT = a new version string).
 * `PHOTO_CONSENT_VERSION` is what the core records with the two boxes (core-types FACE_PHOTO_CONSENT_VERSION; a core test pins the two to the same value).
 */
export { PHOTO_CONSENT_VERSION } from '@/lib/profile/flow';
export const PHOTO_CONSENT_TEXT = {
  title: '【カメラ撮影・アバター作成について】',
  body: '今から撮影する顔写真は、今回の2D・3Dアバター作成（1回限り）にだけ使い、作成が終わった瞬間に完全に削除されます。',
  note: '（写真データが保存されたり、AIの学習に使われたりすることはありません）',
  adult: '私は18歳以上であり、今回のアバター作成のために自分の顔を一時的に処理すること（作成後すぐに消去されること）に同意します。',
  own: '撮影するのは私自身の顔であり、他人の顔ではありません。',
} as const;
export const PHOTO_CONSENT_BUTTON = 'すすむ';
export type PhotoConsentState = { adult: boolean; own: boolean };

function Check({ t, checked, onChange, children, name }: { t: Tokens; checked: boolean; onChange: (v: boolean) => void; children: string; name: string }) {
  const id = useId();
  return (
    <label htmlFor={id} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', cursor: 'pointer', minHeight: 44, padding: '4px 0' }}>
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} data-photo-consent={name} style={{ width: 28, height: 28, flex: 'none', marginTop: 1, accentColor: '#ffb35c', cursor: 'pointer' }} />
      <span style={{ fontFamily: FONT, fontWeight: 500, fontSize: 15, lineHeight: 1.6, color: t.plateInk }}>{children}</span>
    </label>
  );
}

export function PhotoConsentCard({ t, value, onChange, onConfirm }: { t: Tokens; value: PhotoConsentState; onChange: (v: PhotoConsentState) => void; onConfirm: () => void }) {
  const both = value.adult && value.own;
  return (
    <div data-photo-consent-card style={{ display: 'flex', flexDirection: 'column', gap: 14, flex: 1, justifyContent: 'center', padding: '6px 0 10px' }}>
      <BrushPlate seed={61} fill={t.plate} line={t.plateLine} r={24} style={{ padding: '20px 18px' }}>
        <p style={{ margin: 0, fontFamily: FONT, fontWeight: 900, fontSize: 17, lineHeight: 1.5, color: t.plateInk }}>{PHOTO_CONSENT_TEXT.title}</p>
        <p style={{ margin: '10px 0 0', fontFamily: FONT, fontWeight: 500, fontSize: 15, lineHeight: 1.65, color: t.plateInk }}>{PHOTO_CONSENT_TEXT.body}</p>
        <p style={{ margin: '8px 0 12px', fontFamily: FONT, fontWeight: 500, fontSize: 15, lineHeight: 1.65, color: t.plateInk }}>{PHOTO_CONSENT_TEXT.note}</p>
        <Check t={t} name="adult" checked={value.adult} onChange={(v) => onChange({ ...value, adult: v })}>{PHOTO_CONSENT_TEXT.adult}</Check>
        <Check t={t} name="own" checked={value.own} onChange={(v) => onChange({ ...value, own: v })}>{PHOTO_CONSENT_TEXT.own}</Check>
      </BrushPlate>
      <PlateButton t={t} seed={62} disabled={!both} onClick={onConfirm} data-photo-consent-ok>{PHOTO_CONSENT_BUTTON}</PlateButton>
    </div>
  );
}
