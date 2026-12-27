import { randomUUID } from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import {
  FACE_PHOTO_CONSENT_VERSION,
  ProfilePutBody,
  canonicalHumanSpec,
  TIER_RULES,
  ageTierOf,
  birthProblem,
  checkDisplayName,
  permissionsOf,
  type AgeTier,
  type AvatarDto,
  type ProfileDto,
  type ProfileFlags,
  type PublicProfileDto,
} from '@obolo/core-types';
import type { UserRow } from '../auth/users';
import type { CoreConfig } from '../config';
import type { Db } from '../db/db';
import { faceConsents, users } from '../db/schema';
import { CoreError } from '../errors';
import { figureOfRow } from '../figure/service';
import { head3dOfRow } from '../head3d/service';

export interface ProfileDeps {
  db: Db;
  cfg: Pick<CoreConfig, 'PROFILE_WRITE_ENABLED' | 'FACE_PHOTO_ENABLED' | 'LEGAL_GATE_L1_L12_PASSED' | 'CORE_ENV' | 'MEDIA_PUBLIC_BASE'> & Partial<Pick<CoreConfig, 'FACE_FIGURE_ENABLED'>>;
  clock: () => Date;
}

/** face features need BOTH the feature flag and the legal gate (lawyer list L1-L12); either one false = nothing face works */
export const profileFlags = (cfg: ProfileDeps['cfg']): ProfileFlags => ({ facePhoto: cfg.FACE_PHOTO_ENABLED && cfg.LEGAL_GATE_L1_L12_PASSED, faceFigure: cfg.FACE_FIGURE_ENABLED === true });

export const tierOfUser = (u: Pick<UserRow, 'birthYear' | 'birthMonth'>, now: Date): AgeTier | null => ageTierOf(u.birthYear, u.birthMonth, now);

/** SUPERSEDED: junior high has no face any more, so what is worn on the planets is simply the avatar (the field stays for older clients) */
const planetAvatarOf = (u: UserRow): AvatarDto | null => avatarOf(u);
function avatarOf(u: UserRow): AvatarDto | null {
  if (u.avatarKind === 'face') return { kind: 'face', id: null };
  if (u.avatarKind === 'human' && u.avatarHuman) return { kind: 'human', id: null };
  if ((u.avatarKind === 'mask' || u.avatarKind === 'animal' || u.avatarKind === 'fullmask') && u.avatarId) return { kind: u.avatarKind, id: u.avatarId };
  return null;
}

/** the look of an animal avatar (omitted = none stored = ふつう; never present for any other avatar kind, so every older response stays byte-for-byte the same) */
const lookField = (u: UserRow): { avatarLook?: ProfileDto['avatarLook']; humanSpec?: ProfileDto['humanSpec'] } => ({
  ...((u.avatarKind === 'animal' || u.avatarKind === 'human') && u.avatarLook ? { avatarLook: u.avatarLook as ProfileDto['avatarLook'] } : {}),
  // the parts of a human (migration 0022); omitted for every other kind, so every older response stays byte-for-byte the same
  ...(u.avatarKind === 'human' && u.avatarHuman ? { humanSpec: u.avatarHuman } : {}),
});

export async function profileDto(d: ProfileDeps, u: UserRow): Promise<ProfileDto> {
  const now = d.clock();
  const [c] = await d.db.select().from(faceConsents).where(eq(faceConsents.userId, u.id)).orderBy(desc(faceConsents.acceptedAt), desc(faceConsents.createdAt)).limit(1);
  const tier = tierOfUser(u, now);
  const guardian = u.guardianConsentAt != null;
  return {
    complete: u.profileCompletedAt != null,
    writable: d.cfg.PROFILE_WRITE_ENABLED,
    displayName: u.displayName,
    memberColor: (u.memberColor as ProfileDto['memberColor']) ?? null,
    robeStyle: (u.robeStyle as ProfileDto['robeStyle']) ?? null,
    avatar: avatarOf(u),
    planetAvatar: planetAvatarOf(u),
    glassesId: (u.glassesId as ProfileDto['glassesId']) ?? null,
    glassesWear: (u.glassesWear as ProfileDto['glassesWear']) ?? null,
    earsId: (u.earsId as ProfileDto['earsId']) ?? null,
    ...lookField(u),
    birthSet: u.birthYear != null && u.birthMonth != null,
    ageTier: tier,
    guardianConsent: guardian,
    faceConsent: c ? { version: c.consentVersion, acceptedAt: c.acceptedAt.toISOString(), guardianConsent: c.guardianConsent, guardianPermissionChecked: c.guardianPermission, photoConsent: { version: c.photoConsentVersion, adultConfirmed: c.adultConfirmed, ownFaceConfirmed: c.ownFaceConfirmed, current: c.photoConsentVersion === FACE_PHOTO_CONSENT_VERSION && c.adultConfirmed && c.ownFaceConfirmed } } : null,
    guardianPermissionChecked: c?.guardianPermission ?? false,
    permissions: permissionsOf(tier, profileFlags(d.cfg), guardian, c?.guardianPermission ?? false),
    ...figureOfRow(u, d.cfg.MEDIA_PUBLIC_BASE),
    head3d: head3dOfRow(u, d.cfg.MEDIA_PUBLIC_BASE),
  };
}

/** what a friend may see: name, colour, robe style, avatar. Nothing else, ever. */
export const publicProfileOf = (u: UserRow, mediaBase = ''): PublicProfileDto => ({
  id: u.id,
  displayName: u.displayName,
  memberColor: (u.memberColor as PublicProfileDto['memberColor']) ?? null,
  robeStyle: (u.robeStyle as PublicProfileDto['robeStyle']) ?? null,
  avatar: avatarOf(u),
  planetAvatar: planetAvatarOf(u),
  glassesId: (u.glassesId as PublicProfileDto['glassesId']) ?? null,
  glassesWear: (u.glassesWear as PublicProfileDto['glassesWear']) ?? null,
  earsId: (u.earsId as PublicProfileDto['earsId']) ?? null,
  ...lookField(u),
  ...figureOfRow(u, mediaBase),
  head3d: head3dOfRow(u, mediaBase),
});

/** key-order independent JSON (a jsonb column returns its keys in its own order) */
const stable = (v: unknown): string => (Array.isArray(v) ? `[${v.map(stable).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}` : JSON.stringify(v));
const bad = (field: string, reason: string) => new CoreError('BAD_REQUEST', `Invalid ${field}`, undefined, { field, reason });

function parseBody(raw: unknown) {
  const r = ProfilePutBody.safeParse(raw);
  if (r.success) return r.data;
  const i = r.error.issues[0];
  const field = String(i?.path[0] ?? 'body');
  throw bad(field, i?.code === 'unrecognized_keys' ? 'unknown_field' : 'invalid');
}

/**
 * Creates or changes the caller's profile. Idempotent: the same body twice gives the same state (no second consent row, no second write).
 * The row is locked for the whole decision, so two parallel requests cannot both pass the birth lock.
 */
export async function putProfile(d: ProfileDeps, viewerId: string, raw: unknown): Promise<ProfileDto> {
  if (!d.cfg.PROFILE_WRITE_ENABLED) throw new CoreError('FEATURE_DISABLED', 'Profile editing is not open yet');
  const body = parseBody(raw);
  const nm = checkDisplayName(body.displayName);
  if (!nm.ok) throw bad('displayName', nm.problem);
  const now = d.clock();
  const flags = profileFlags(d.cfg);

  const row = await d.db.transaction(async (tx) => {
    const [cur] = await tx.select().from(users).where(eq(users.id, viewerId)).for('update').limit(1);
    if (!cur) throw new CoreError('UNAUTHENTICATED', 'Login required');

    // birth: set once, then locked (it decides the tier, so the member cannot edit it)
    let year = cur.birthYear;
    let month = cur.birthMonth;
    if (body.birth) {
      const sameYear = cur.birthYear != null && cur.birthYear === body.birth.year;
      if (cur.birthMonth != null) {
        if (!(sameYear && cur.birthMonth === body.birth.month)) throw new CoreError('STATE_CONFLICT', 'Birth cannot be changed', undefined, { field: 'birth', reason: 'birth_locked' });
      } else {
        if (cur.birthYear != null && !sameYear) throw new CoreError('STATE_CONFLICT', 'Birth cannot be changed', undefined, { field: 'birth', reason: 'birth_locked' });
        const p = birthProblem(body.birth, now);
        if (p) throw bad('birth', p);
        year = body.birth.year;
        month = body.birth.month;
      }
    }
    if (year == null || month == null) throw bad('birth', 'birth_required');
    const tier = ageTierOf(year, month, now)!;

    // avatar and consent
    const a = body.avatar;
    const rule = TIER_RULES[tier];
    // the kind must be one this tier may pick (face is checked in detail below)
    if (a.kind !== 'face' && !rule.avatarKinds.includes(a.kind)) throw new CoreError('AGE_RESTRICTED', 'This age group chooses from other avatars', undefined, { field: 'avatar', reason: 'tier_not_allowed' });
    // SUPERSEDED: junior high has no face any more, so a planet avatar never exists
    if (body.planetAvatar) throw bad('planetAvatar', 'not_allowed');
    if (a.kind === 'face') {
      if (!rule.avatarKinds.includes('face')) throw new CoreError('AGE_RESTRICTED', 'This age group chooses a mask or an animal', undefined, { field: 'avatar', reason: 'tier_not_allowed' });
      if (!flags.facePhoto) throw new CoreError('FEATURE_DISABLED', 'Face avatars are not open yet', undefined, { field: 'avatar', reason: 'face_disabled' });
      if (!body.faceConsent) throw bad('faceConsent', 'consent_required');
      if (rule.faceNeedsGuardianPermission && body.faceConsent.guardianPermissionChecked !== true)
        throw new CoreError('AGE_RESTRICTED', 'A guardian must allow the face', undefined, { field: 'faceConsent', reason: 'guardian_permission_required' });
      // every face wears glasses and animal ears; under 18 the glasses stay on the eyes (the face is hidden)
      // the photo consent card (both boxes, the current text): optional here (the photo route is what requires it), but if sent it must be complete and current
      const pc = body.faceConsent.photoConsent;
      if (pc) {
        if (pc.version !== FACE_PHOTO_CONSENT_VERSION) throw bad('faceConsent', 'consent_version_unknown');
        if (!pc.adultConfirmed || !pc.ownFaceConfirmed) throw bad('faceConsent', 'consent_incomplete');
        if (tier !== 'adult') throw new CoreError('AGE_RESTRICTED', 'Not open for this age group yet', undefined, { field: 'faceConsent', reason: 'adult_only' });
      }
      if (!body.glassesId) throw bad('glassesId', 'required');
      if (!body.glassesWear) throw bad('glassesWear', 'required');
      if (body.glassesWear === 'forehead' && !rule.foreheadGlassesAllowed) throw new CoreError('AGE_RESTRICTED', 'Under 18 the glasses stay on the eyes', undefined, { field: 'glassesWear', reason: 'eyes_required' });
      if (!body.earsId) throw bad('earsId', 'required');
    } else {
      if (body.faceConsent) throw bad('faceConsent', 'consent_not_allowed');
      if (body.glassesId) throw bad('glassesId', 'not_allowed');
      if (body.glassesWear) throw bad('glassesWear', 'not_allowed');
      if (body.earsId) throw bad('earsId', 'not_allowed');
    }
    // the look belongs to an animal avatar only (the colour is memberColor, the animal is the avatar id)
    if (body.avatarLook && a.kind !== 'animal' && a.kind !== 'human') throw bad('avatarLook', 'not_allowed');
    // the human maker: the parts are required with the kind and refused without it. Every tier may pick it (no photo is involved). The ears are the spec's; a separate earsId is not accepted.
    if (a.kind === 'human') {
      if (!body.humanSpec) throw bad('humanSpec', 'required');
      if (body.earsId) throw bad('earsId', 'not_allowed');
    } else if (body.humanSpec) throw bad('humanSpec', 'not_allowed');
    const human = a.kind === 'human' && body.humanSpec ? canonicalHumanSpec(body.humanSpec) : null;

    const next = {
      displayName: nm.name,
      birthYear: year,
      birthMonth: month,
      memberColor: body.memberColor,
      robeStyle: body.robeStyle,
      avatarKind: a.kind,
      avatarId: a.kind === 'face' || a.kind === 'human' ? null : a.id,
      glassesId: a.kind === 'face' ? body.glassesId ?? null : null,
      glassesWear: a.kind === 'face' ? body.glassesWear ?? null : null,
      earsId: a.kind === 'face' ? body.earsId ?? null : human ? human.ears : null,
      avatarLook: a.kind === 'animal' || a.kind === 'human' ? body.avatarLook ?? null : null,
      avatarHuman: human,
    };
    const unchanged = (Object.keys(next) as (keyof typeof next)[]).every((k) => (k === 'avatarHuman' ? stable(cur[k] ?? null) === stable(next[k]) : cur[k] === next[k])) && cur.profileCompletedAt != null;
    let out = cur;
    if (!unchanged) {
      [out] = await tx.update(users).set({ ...next, profileCompletedAt: cur.profileCompletedAt ?? now, updatedAt: now }).where(eq(users.id, viewerId)).returning();
    }
    if (a.kind === 'face' && body.faceConsent) {
      const [last] = await tx.select().from(faceConsents).where(eq(faceConsents.userId, viewerId)).orderBy(desc(faceConsents.acceptedAt), desc(faceConsents.createdAt)).limit(1);
      const guardian = cur.guardianConsentAt != null;
      const perm = body.faceConsent.guardianPermissionChecked === true;
      const pc = body.faceConsent.photoConsent;
      // an omitted photoConsent keeps what the last record says (a later PUT never withdraws or invents a photo consent)
      const pv = pc ? pc.version : last?.photoConsentVersion ?? null;
      const pa = pc ? pc.adultConfirmed : last?.adultConfirmed ?? false;
      const po = pc ? pc.ownFaceConfirmed : last?.ownFaceConfirmed ?? false;
      if (!last || last.consentVersion !== body.faceConsent.version || last.guardianConsent !== guardian || last.guardianPermission !== perm || last.photoConsentVersion !== pv || last.adultConfirmed !== pa || last.ownFaceConfirmed !== po) {
        await tx.insert(faceConsents).values({ id: randomUUID(), userId: viewerId, consentVersion: body.faceConsent.version, acceptedAt: now, guardianConsent: guardian, guardianPermission: perm, photoConsentVersion: pv, adultConfirmed: pa, ownFaceConfirmed: po, test: cur.test });
      }
    }
    return out;
  });
  return profileDto(d, row);
}

/** the Moon-only rule: an elementary-school member (by the stored birth year-month) may not use the planets; no birth known = not restricted here */
export function assertPlanetsAllowed(u: Pick<UserRow, 'birthYear' | 'birthMonth'>, now: Date): void {
  const t = tierOfUser(u, now);
  if (t && !TIER_RULES[t].planets) throw new CoreError('AGE_RESTRICTED', 'The planets open from junior high school age');
}
