import { isMemberColorId, type MemberColorId } from '@/lib/planet/memberColor';
import { DEFAULT_ROBE_STYLE, isRobeStyle, type RobeStyle } from '@/lib/memberColor/robeRecolour';
import { isAnimalId, type AnimalId } from './animals';
import { isEarId, type EarId } from './ears';
import { isGlassesId, type GlassesId } from './glasses';
import { isMaskId, type MaskId } from './masks';
import { FACE_PHOTO_ENABLED } from './flags';
import { rulesOf, tierFromBirth, type AgeTier } from './tier';

/**
 * The profile creation flow as a pure state machine (no DOM, no storage): name > birth > face > [planet mask, junior-high faces] > colour + robe (one screen) > [glasses, faces only] > confirm.
 * The picture of a face photo is NEVER in this state (the screen holds it in memory); the draft only knows `taken`.
 */
export type Step = 'name' | 'birth' | 'face' | 'colour' | 'glasses' | 'ears' | 'confirm';

export type FaceChoice = { kind: 'animal'; id: AnimalId } | { kind: 'mask'; id: MaskId } | { kind: 'photo'; taken: boolean; consent: boolean };
export type Draft = {
  step: Step;
  name: string;
  birthYear: number | null;
  birthMonth: number | null;
  /** "おうちの人に ゆるしを もらっています" (self-declared; under 18 it opens the face) */
  guardian: boolean;
  face: FaceChoice | null;
  colour: MemberColorId | null;
  robe: RobeStyle;
  /** 結社のしるし: everyone with a face wears ONE face-covering item: a pair of glasses OR a mask (mutually exclusive) */
  glasses: GlassesId | null;
  /** the mask worn as the しるし (a face-covering accessory on the photo-derived face; NOT the under-18 fullmask avatar) */
  maskId: MaskId | null;
  /** 'forehead' (pushed up, the face shows) is for 18+ only; under 18 they are always on the eyes */
  glassesWear: 'eyes' | 'forehead';
  /** the animal whose ears are put on (required for every face) */
  ears: EarId | null;
};
export const initialDraft = (): Draft => ({ step: 'name', name: '', birthYear: null, birthMonth: null, guardian: false, face: null, colour: null, robe: DEFAULT_ROBE_STYLE, glasses: null, maskId: null, glassesWear: 'eyes', ears: null });

export type Action =
  | { t: 'name'; v: string }
  | { t: 'birth'; year: number | null; month: number | null }
  | { t: 'guardian'; v: boolean }
  | { t: 'animal'; id: AnimalId }
  | { t: 'mask'; id: MaskId }
  | { t: 'photoMode' }
  | { t: 'photoTaken'; taken: boolean }
  | { t: 'photoConsent'; v: boolean }
  | { t: 'colour'; id: MemberColorId }
  | { t: 'robe'; v: RobeStyle }
  | { t: 'glasses'; v: GlassesId }
  | { t: 'shirushiMask'; id: MaskId }
  | { t: 'wear'; v: 'eyes' | 'forehead' }
  | { t: 'ears'; id: EarId }
  | { t: 'next'; now?: Date; /** false = a figure is needed and is not ready (pending / failed / not started): the colour step cannot be left. Default true (no figure involved). */ figureOk?: boolean }
  | { t: 'toFace' } /* the failure screen's retry when the picture is gone: start again at the photo (the only way back once a generation has started) */
  | { t: 'back'; /** the figure generation has started: the photo and the animal are baked into it, so the member cannot go back to them (colour and robe stay free) */ locked?: boolean }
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
/** may this draft use a face photo? adults yes; high school only with the guardian check mark; junior high / elementary / unknown birth no */
export const photoAllowed = (d: Pick<Draft, 'birthYear' | 'birthMonth' | 'guardian'>, now?: Date): boolean => {
  const t = tierOf(d, now); if (!t) return false;
  const r = rulesOf(t);
  return r.facePhoto && (!r.faceNeedsGuardianPermission || d.guardian);
};
export const tierNeedsGuardianBox = (d: Pick<Draft, 'birthYear' | 'birthMonth'>, now?: Date): boolean => { const t = tierOf(d, now); return !!t && rulesOf(t).faceNeedsGuardianPermission; };
/** which kinds of avatar this age may choose from, in the order the screen offers them */
export function avatarKinds(d: Pick<Draft, 'birthYear' | 'birthMonth' | 'guardian'>, showPhoto: boolean, now?: Date): ('photo' | 'animal' | 'mask')[] {
  const t = tierOf(d, now); if (!t) return ['animal', 'mask'];
  const photo = showPhoto && photoAllowed(d, now) ? (['photo'] as const) : [];
  if (t === 'adult' && photo.length) return ['photo']; // adults: the photo first, nothing to tempt them past it (the しるし step covers the face)
  if (t === 'junior_high') return [...photo, 'mask']; // junior high: never an animal; unchecked = full-face masks only
  return [...photo, 'animal', 'mask'];
}
const isFace = (d: Draft) => d.face?.kind === 'photo';
/** glasses + ears apply to a member who has a face (mask / animal characters skip) */
export const needsGlasses = (d: Draft): boolean => isFace(d);
export const needsEars = needsGlasses;
/** under 18 the glasses stay on the eyes (the face stays hidden); 18+ may push them up on the forehead */
export const foreheadAllowed = (d: Pick<Draft, 'birthYear' | 'birthMonth'>, now?: Date): boolean => tierOf(d, now) === 'adult';
/** a face adds the animal (ears) step before the colour; the しるし (glasses / mask) step is HIDDEN: a standard round pair is the default (masks and other glasses become goods later), the step code stays for later */
export const stepsFor = (d: Draft, now?: Date): Step[] => ['name', 'birth', 'face', ...(needsEars(d) ? (['ears'] as const) : []), 'colour', 'confirm'];
/** steps whose choice is baked into the generated picture: after the generation starts they cannot be revisited (no redo design; the only retry is the failure retry) */
export const FROZEN_AFTER_GENERATION: readonly Step[] = ['name', 'birth', 'face', 'ears'];
export function canGoBack(d: Draft, generationStarted: boolean, now?: Date): boolean {
  const st = stepsFor(d, now); const i = st.indexOf(d.step);
  if (i <= 0) return false;
  return !(generationStarted && FROZEN_AFTER_GENERATION.includes(st[i - 1]));
}
export const DEFAULT_GLASSES: GlassesId = 'round';

export function faceOk(d: Draft, now?: Date): boolean {
  const f = d.face;
  if (!f) return false;
  const t = tierOf(d, now);
  if (f.kind === 'mask') return isMaskId(f.id);
  if (f.kind === 'animal') return isAnimalId(f.id) && t !== 'junior_high';
  return photoAllowed(d, now) && f.taken && f.consent;
}
export const glassesOk = (d: Draft): boolean => !needsGlasses(d) || (isGlassesId(d.glasses) !== isMaskId(d.maskId)); // exactly one of the two
export const earsOk = (d: Draft): boolean => !needsEars(d) || isEarId(d.ears);
export function canAdvance(d: Draft, now?: Date): boolean {
  switch (d.step) {
    case 'name': return checkName(d.name).ok;
    case 'birth': return tierFromBirth(d.birthYear, d.birthMonth, now).ok;
    case 'face': return faceOk(d, now);
    case 'colour': return isMemberColorId(d.colour) && isRobeStyle(d.robe);
    case 'glasses': return glassesOk(d) && (d.glassesWear === 'eyes' || foreheadAllowed(d, now));
    case 'ears': return earsOk(d);
    case 'confirm': return isComplete(d, now);
  }
}
export function isComplete(d: Draft, now?: Date): boolean {
  return checkName(d.name).ok && tierFromBirth(d.birthYear, d.birthMonth, now).ok && faceOk(d, now) && isMemberColorId(d.colour) && isRobeStyle(d.robe)
    && glassesOk(d) && earsOk(d) && (d.glassesWear === 'eyes' || foreheadAllowed(d, now));
}

export function reduce(d: Draft, a: Action): Draft {
  switch (a.t) {
    case 'name': return { ...d, name: Array.from(a.v).slice(0, NAME_MAX + 6).join('') };
    case 'birth': {
      const n = { ...d, birthYear: a.year, birthMonth: a.month };
      if (!tierNeedsGuardianBox(n)) n.guardian = false;
      // an age that does not allow the chosen face drops it and everything hanging on it, so it can never be submitted
      if (n.face?.kind === 'photo' && !photoAllowed(n)) n.face = null;
      if (n.face && !faceOk({ ...n, face: n.face })) n.face = null;
      if (!needsGlasses(n)) { n.glasses = null; n.maskId = null; n.ears = null; n.glassesWear = 'eyes'; }
      if (!foreheadAllowed(n)) n.glassesWear = 'eyes';
      return n;
    }
    case 'guardian': {
      const n = { ...d, guardian: a.v && tierNeedsGuardianBox(d) };
      if (!n.guardian && n.face?.kind === 'photo') { n.face = null; n.glasses = null; n.maskId = null; n.ears = null; n.glassesWear = 'eyes'; }
      return n;
    }
    case 'animal': return tierOf(d) === 'junior_high' ? d : { ...d, face: { kind: 'animal', id: a.id }, glasses: null, maskId: null, ears: null, glassesWear: 'eyes' };
    case 'mask': return { ...d, face: { kind: 'mask', id: a.id }, glasses: null, maskId: null, ears: null, glassesWear: 'eyes' };
    case 'photoMode': return photoAllowed(d) ? (d.face?.kind === 'photo' ? d : { ...d, face: { kind: 'photo', taken: false, consent: tierOf(d) === 'adult' }, glasses: d.glasses ?? DEFAULT_GLASSES }) : d;
    case 'photoTaken': return d.face?.kind === 'photo' ? { ...d, face: { ...d.face, taken: a.taken } } : d;
    case 'photoConsent': return d.face?.kind === 'photo' ? { ...d, face: { ...d.face, consent: a.v } } : d;
    case 'colour': return { ...d, colour: a.id };
    case 'robe': return { ...d, robe: a.v };
    case 'glasses': return needsGlasses(d) ? { ...d, glasses: a.v, maskId: null } : d;
    case 'shirushiMask': return needsGlasses(d) ? { ...d, maskId: a.id, glasses: null, glassesWear: 'eyes' } : d;
    case 'wear': return needsGlasses(d) && (a.v === 'eyes' || foreheadAllowed(d)) ? { ...d, glassesWear: a.v } : d;
    case 'ears': return needsEars(d) ? { ...d, ears: a.id } : d;
    case 'next': { const st = stepsFor(d, a.now); const i = st.indexOf(d.step); if (a.figureOk === false && (d.step === 'colour' || d.step === 'confirm')) return d; return canAdvance(d, a.now) && i >= 0 && i < st.length - 1 ? { ...d, step: st[i + 1] } : d; }
    case 'back': { const st = stepsFor(d); const i = st.indexOf(d.step); return canGoBack(d, !!a.locked) ? { ...d, step: st[i - 1] } : d; }
    case 'toFace': return d.face?.kind === 'photo' ? { ...d, step: 'face', face: { ...d.face, taken: false } } : d;
    case 'reset': return initialDraft();
  }
}

/** what goes to the adapter = the body of PUT /v1/me/profile (PROFILE-CONTRACT.md + the proposed fields marked NEW). No picture, no day of birth. */
export type ProfileInput = {
  displayName: string;
  birth: { year: number; month: number };
  memberColor: MemberColorId;
  robeStyle: RobeStyle;
  /** NEW kind 'fullmask' (junior high: the only choice) */
  avatar: { kind: 'animal'; id: AnimalId } | { kind: 'fullmask'; id: MaskId } | { kind: 'face' };
  faceConsent?: { version: string; guardianPermissionChecked: boolean; /** the photo consent card (both boxes ticked; core: FACE_PHOTO_CONSENT_VERSION) */ photoConsent?: { version: string; adultConfirmed: boolean; ownFaceConfirmed: boolean } };
  /** 結社のしるし, exactly one of the two with a face: sunglasses ... */
  glassesId?: GlassesId | null;
  /** ... or a mask worn over the photo-derived face (PROPOSED; mutually exclusive with glassesId) */
  maskId?: MaskId | null;
  /** NEW: 'eyes' | 'forehead' (forehead = 18+ only) */
  glassesWear?: 'eyes' | 'forehead';
  /** NEW: the animal whose ears are worn (required with a face) */
  earsId?: EarId | null;
};
export const FACE_CONSENT_VERSION = '1';
/** the photo consent text version (components/profile/PhotoConsent.tsx PHOTO_CONSENT_TEXT; core-types FACE_PHOTO_CONSENT_VERSION) */
export const PHOTO_CONSENT_VERSION = 'face-2026-12-v2';
/** `photoConsent`: true only after BOTH boxes of the consent card were ticked and confirmed; it is then sent with the face consent (the core records it before any photo is accepted) */
export function toInput(d: Draft, now?: Date, photoConsent = false): ProfileInput | null {
  if (!isComplete(d, now)) return null;
  const n = checkName(d.name);
  if (!n.ok || d.birthYear == null || d.birthMonth == null || !d.face || !d.colour) return null;
  void FACE_PHOTO_ENABLED; // the photo bytes are never part of the body (the contract's face-photo route is a stub that refuses)
  const base = { displayName: n.name, birth: { year: d.birthYear, month: d.birthMonth }, memberColor: d.colour, robeStyle: d.robe };
  if (d.face.kind === 'animal') return { ...base, avatar: { kind: 'animal', id: d.face.id } };
  if (d.face.kind === 'mask') return { ...base, avatar: { kind: 'fullmask', id: d.face.id } };
  return { ...base, avatar: { kind: 'face' }, faceConsent: { version: FACE_CONSENT_VERSION, guardianPermissionChecked: tierNeedsGuardianBox(d, now) ? d.guardian : false, ...(photoConsent ? { photoConsent: { version: PHOTO_CONSENT_VERSION, adultConfirmed: true, ownFaceConfirmed: true } } : {}) }, glassesId: d.glasses, maskId: d.maskId, glassesWear: d.glasses ? d.glassesWear : 'eyes', earsId: d.ears };
}
