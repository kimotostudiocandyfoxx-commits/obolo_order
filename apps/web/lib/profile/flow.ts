import { isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';
import { DEFAULT_ROBE_STYLE, isRobeStyle, type RobeStyle } from '@/lib/memberColor/robeRecolour';
import { isAnimalId, type AnimalId } from './animals';
import { FACE_PHOTO_ENABLED } from './flags';
import { rulesOf, tierFromBirth, type AgeTier } from './tier';

/**
 * The profile creation flow as a pure state machine (no DOM, no storage): name -> birth -> face -> colour -> robe -> confirm.
 * The picture of a face photo is NEVER in this state (the screen holds it in memory); the draft only knows `taken`.
 */
export const STEPS = ['name', 'birth', 'face', 'colour', 'robe', 'confirm'] as const;
export type Step = (typeof STEPS)[number];

export type FaceChoice = { kind: 'animal'; id: AnimalId } | { kind: 'photo'; taken: boolean; consent: boolean };
export type Draft = {
  step: Step;
  name: string;
  birthYear: number | null;
  birthMonth: number | null;
  face: FaceChoice | null;
  colour: MemberColorId | null;
  robe: RobeStyle;
};
export const initialDraft = (): Draft => ({ step: 'name', name: '', birthYear: null, birthMonth: null, face: null, colour: null, robe: DEFAULT_ROBE_STYLE });

export type Action =
  | { t: 'name'; v: string }
  | { t: 'birth'; year: number | null; month: number | null }
  | { t: 'animal'; id: AnimalId }
  | { t: 'photoMode' }
  | { t: 'photoTaken'; taken: boolean }
  | { t: 'photoConsent'; v: boolean }
  | { t: 'colour'; id: MemberColorId }
  | { t: 'robe'; v: RobeStyle }
  | { t: 'next'; now?: Date }
  | { t: 'back' }
  | { t: 'reset' };

export const NAME_MAX = 12;
// mirrored from packages/core-types checkDisplayName (NFKC, no control / invisible chars, spaces collapsed; no < > " \, no contact-looking text, no reserved names)
const RESERVED = new Set(['obolo', 'オボロ', 'bati', 'バティ', 'bluena', 'ブルーナ', 'admin', 'administrator', 'moderator', 'support', 'system', 'staff', 'official', 'moon', '運営', '公式', '管理者', '事務局', 'サポート'].map((x) => fold(x)));
function fold(x: string) { return x.normalize('NFKC').toLowerCase().replace(/\s+/g, ''); }
export function normalizeName(raw: string): string {
  return raw.normalize('NFKC').replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/gu, (c) => (/\s/.test(c) ? ' ' : '')).replace(/\s+/g, ' ').trim();
}
export function graphemes(s: string): number {
  const Seg = (Intl as unknown as { Segmenter?: new (l: string, o: { granularity: 'grapheme' }) => { segment(x: string): Iterable<unknown> } }).Segmenter;
  return Seg ? Array.from(new Seg('ja', { granularity: 'grapheme' }).segment(s)).length : Array.from(s).length;
}
export type NameProblem = 'name_empty' | 'name_too_long' | 'name_bad_chars' | 'name_reserved' | 'name_looks_like_contact';
export type NameCheck = { ok: true; name: string } | { ok: false; reason: NameProblem };
export function checkName(raw: string): NameCheck {
  const name = normalizeName(raw);
  if (!name) return { ok: false, reason: 'name_empty' };
  if (/[<>"\\]/.test(name)) return { ok: false, reason: 'name_bad_chars' };
  if (/@|:\/\/|https?:|www\./i.test(name) || /\d{3}[- ]?\d{3,4}[- ]?\d{3,4}/.test(name)) return { ok: false, reason: 'name_looks_like_contact' };
  if (graphemes(name) > NAME_MAX) return { ok: false, reason: 'name_too_long' };
  if (RESERVED.has(fold(name))) return { ok: false, reason: 'name_reserved' };
  return { ok: true, name };
}

export const tierOf = (d: Pick<Draft, 'birthYear' | 'birthMonth'>, now?: Date): AgeTier | null => {
  const c = tierFromBirth(d.birthYear, d.birthMonth, now);
  return c.ok ? c.tier : null;
};
/** may this draft use a face photo? (needs a tier that allows it; unknown birth = no) */
export const photoAllowed = (d: Pick<Draft, 'birthYear' | 'birthMonth'>, now?: Date): boolean => { const t = tierOf(d, now); return !!t && rulesOf(t).facePhoto; };

export function faceOk(d: Draft, now?: Date): boolean {
  const f = d.face;
  if (!f) return false;
  if (f.kind === 'animal') return isAnimalId(f.id);
  return photoAllowed(d, now) && f.taken && f.consent;
}

export function canAdvance(d: Draft, now?: Date): boolean {
  switch (d.step) {
    case 'name': return checkName(d.name).ok;
    case 'birth': return tierFromBirth(d.birthYear, d.birthMonth, now).ok;
    case 'face': return faceOk(d, now);
    case 'colour': return isMemberColorId(d.colour);
    case 'robe': return isRobeStyle(d.robe);
    case 'confirm': return isComplete(d, now);
  }
}
export function isComplete(d: Draft, now?: Date): boolean {
  return checkName(d.name).ok && tierFromBirth(d.birthYear, d.birthMonth, now).ok && faceOk(d, now) && isMemberColorId(d.colour) && isRobeStyle(d.robe);
}

const idx = (s: Step) => STEPS.indexOf(s);

export function reduce(d: Draft, a: Action): Draft {
  switch (a.t) {
    case 'name': return { ...d, name: Array.from(a.v).slice(0, NAME_MAX + 6).join('') };
    case 'birth': {
      const n = { ...d, birthYear: a.year, birthMonth: a.month };
      // an age that does not allow a photo drops a photo choice (and its consent) so it can never be submitted
      if (n.face?.kind === 'photo' && !photoAllowed(n)) n.face = null;
      return n;
    }
    case 'animal': return { ...d, face: { kind: 'animal', id: a.id } };
    case 'photoMode': return photoAllowed(d) ? { ...d, face: d.face?.kind === 'photo' ? d.face : { kind: 'photo', taken: false, consent: false } } : d;
    case 'photoTaken': return d.face?.kind === 'photo' ? { ...d, face: { ...d.face, taken: a.taken } } : d;
    case 'photoConsent': return d.face?.kind === 'photo' ? { ...d, face: { ...d.face, consent: a.v } } : d;
    case 'colour': return { ...d, colour: a.id };
    case 'robe': return { ...d, robe: a.v };
    case 'next': return canAdvance(d, a.now) && idx(d.step) < STEPS.length - 1 ? { ...d, step: STEPS[idx(d.step) + 1] } : d;
    case 'back': return idx(d.step) > 0 ? { ...d, step: STEPS[idx(d.step) - 1] } : d;
    case 'reset': return initialDraft();
  }
}

/** what goes to the adapter = the body of PUT /v1/me/profile (PROFILE-CONTRACT.md). No picture, no day of birth. */
export type ProfileInput = {
  displayName: string;
  birth: { year: number; month: number };
  memberColor: MemberColorId;
  robeStyle: RobeStyle;
  avatar: { kind: 'animal'; id: AnimalId } | { kind: 'mask'; id: string } | { kind: 'face' };
  /** only with avatar.kind 'face': the version of the consent copy that was ticked */
  faceConsent?: { version: string };
};
export const FACE_CONSENT_VERSION = '1';
export function toInput(d: Draft, now?: Date): ProfileInput | null {
  if (!isComplete(d, now)) return null;
  const n = checkName(d.name);
  if (!n.ok || d.birthYear == null || d.birthMonth == null || !d.face || !d.colour) return null;
  // the photo bytes are never part of the body (the contract's face-photo route is a stub that refuses); "face" only records the choice + the consent version
  void FACE_PHOTO_ENABLED;
  const base = { displayName: n.name, birth: { year: d.birthYear, month: d.birthMonth }, memberColor: d.colour, robeStyle: d.robe };
  return d.face.kind === 'animal' ? { ...base, avatar: { kind: 'animal', id: d.face.id } } : { ...base, avatar: { kind: 'face' }, faceConsent: { version: FACE_CONSENT_VERSION } };
}
