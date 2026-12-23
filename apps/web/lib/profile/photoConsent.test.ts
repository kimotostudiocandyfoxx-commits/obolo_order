import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PHOTO_CONSENT_TEXT, PHOTO_CONSENT_BUTTON, PhotoConsentCard } from '@/components/profile/PhotoConsent';
import { TOKENS } from '@/components/profile/theme';
import { PHOTO_CONSENT_VERSION, initialDraft, toInput, reduce, type Draft } from './flow';

// the owner's text, character for character (do not "fix" it here: a change of the text is a new version string)
const OWNER = [
  '【カメラ撮影・アバター作成について】',
  '今から撮影する顔写真は、今回の2D・3Dアバター作成（1回限り）にだけ使い、作成が終わった瞬間に完全に削除されます。',
  '（写真データが保存されたり、AIの学習に使われたりすることはありません）',
  '私は18歳以上であり、今回のアバター作成のために自分の顔を一時的に処理すること（作成後すぐに消去されること）に同意します。',
  '撮影するのは私自身の顔であり、他人の顔ではありません。',
];

describe('photo consent card', () => {
  it('shows exactly the owner-supplied text, two real checkboxes (unchecked) and a disabled button until both are ticked', () => {
    const html = renderToStaticMarkup(createElement(PhotoConsentCard, { t: TOKENS.night, value: { adult: false, own: false }, onChange: () => undefined, onConfirm: () => undefined }));
    expect(Object.values(PHOTO_CONSENT_TEXT)).toEqual(OWNER);
    for (const line of OWNER) expect(html).toContain(line);
    expect(html.match(/type="checkbox"/g)).toHaveLength(2);
    expect(html).not.toMatch(/checked=""/);
    expect(html).toMatch(/<button[^>]*disabled[^>]*data-photo-consent-ok/);
    expect(html).toContain(PHOTO_CONSENT_BUTTON);
    expect(html).not.toContain('type="file"'); // no camera input before consent
    const stripped = html.replace(/<[^>]+>/g, '|').split('|').map((x) => x.trim()).filter(Boolean);
    expect(stripped).toEqual([...OWNER, PHOTO_CONSENT_BUTTON]); // no other copy at all
  });
  it('the button is enabled only with BOTH boxes ticked', () => {
    const on = (adult: boolean, own: boolean) => renderToStaticMarkup(createElement(PhotoConsentCard, { t: TOKENS.night, value: { adult, own }, onChange: () => undefined, onConfirm: () => undefined }));
    expect(on(true, false)).toMatch(/<button[^>]*disabled/);
    expect(on(false, true)).toMatch(/<button[^>]*disabled/);
    expect(on(true, true)).not.toMatch(/<button[^>]*disabled/);
  });
  it('the profile body carries the consent (version + both boxes) only when it was given', () => {
    let d: Draft = { ...initialDraft(), name: 'テスト', birthYear: 1995, birthMonth: 5, colour: 'mint', ears: 'dog' } as Draft;
    d = reduce(d, { t: 'photoMode' });
    d = reduce(d, { t: 'photoTaken', taken: true });
    const now = new Date('2026-12-20T12:00:00Z');
    const withIt = toInput(d, now, true);
    const without = toInput(d, now);
    expect(withIt?.faceConsent?.photoConsent).toEqual({ version: PHOTO_CONSENT_VERSION, adultConfirmed: true, ownFaceConfirmed: true });
    expect(without?.faceConsent?.photoConsent).toBeUndefined();
  });
});
