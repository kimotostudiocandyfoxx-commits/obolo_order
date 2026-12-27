import type { MemberColorId } from '@/lib/planet/memberColor';
import type { RobeStyle } from '@/lib/memberColor/robeRecolour';
import { isMemberColorId } from '@/lib/planet/memberColor';
import { isRobeStyle } from '@/lib/memberColor/robeRecolour';
import { coreActive } from '@/lib/core/flag';
import { checkName, type NameProblem, type ProfileInput } from './flow';
import { ANIMAL_IDS } from './animals';
import { isGlassesId } from './glasses';
import { isEarId } from './ears';
import { isMaskId } from './masks';
import { PROFILE_ANIMAL_IDS } from './defaultProfile';
import { isLookId, type LookId } from './looksOverlay';
import { rulesOf, tierFromBirth, type AgeTier } from './tier';
import { checkHumanSpec, type HumanSpec } from './human/spec';

/**
 * The profile adapter: the ONE file the screens talk to. It speaks the shapes of design/spec/moon-core/PROFILE-CONTRACT.md
 * (GET /v1/me/profile -> ProfileDto, PUT /v1/me/profile with ProfileInput), backed today by a localStorage MOCK that applies the contract's rules
 * (same name / birth / tier tables as packages/core-types, mirrored in tier.ts and flow.ts). Swapping to the core = a new adapter with the same two calls.
 * Like the server, it never returns the birth year / month, and "face" is refused (FEATURE_DISABLED) unless the mock is told the face flags are on.
 */
export type Avatar = { kind: 'mask' | 'animal' | 'fullmask'; id: string } | { kind: 'face'; id: null } | { kind: 'human'; id: null };
export type Permissions = { planets: boolean; avatarKinds: ('face' | 'mask' | 'animal' | 'fullmask' | 'human')[]; facePhoto: boolean; faceNeedsGuardianPermission: boolean; faceMoonOnly: boolean; purchases: 'blocked' | 'needs_guardian_consent' | 'allowed' };
export type Profile = {
  complete: boolean;
  writable: boolean;
  displayName: string;
  memberColor: MemberColorId | null;
  robeStyle: RobeStyle | null;
  avatar: Avatar | null;
  planetAvatar: Avatar | null;
  glassesId: string | null;
  /** NEW: a mask worn as the しるし (exclusive with glassesId) */
  maskId: string | null;
  /** NEW: 'eyes' | 'forehead' */
  glassesWear: 'eyes' | 'forehead' | null;
  /** NEW: the ears animal */
  earsId: string | null;
  /** NEW (Phase D): the look of a default animal profile ('soft' | 'normal' | 'bold'); null = none stored (ふつう) */
  avatarLook: LookId | null;
  /** NEW (human maker): the parts of a human avatar; absent for every other kind and on an older core */
  humanSpec?: HumanSpec | null;
  guardianPermissionChecked: boolean;
  birthSet: boolean;
  ageTier: AgeTier | null;
  guardianConsent: boolean;
  faceConsent: { version: string; acceptedAt: string; guardianConsent: boolean; guardianPermissionChecked: boolean } | null;
  permissions: Permissions;
  /** the member's finished face figure (stage 2B); absent / null until generated */
  figureUrl?: string | null;
  figureThumbUrl?: string | null;
  figureVersion?: number | null;
};
export type ErrorCode = 'BAD_REQUEST' | 'AGE_RESTRICTED' | 'FEATURE_DISABLED' | 'STATE_CONFLICT' | 'NETWORK' | 'UNAUTHENTICATED' | 'RATE_LIMITED';
/** field + stable reason, as `details` of the server's error (the screen words them itself) */
export type ProfileError = { code: ErrorCode; field?: string; reason?: string };
export type Res<T> = { ok: true; value: T } | { ok: false; error: ProfileError };

export interface ProfileAdapter {
  /** GET /v1/me/profile */
  get(): Promise<Res<Profile>>;
  /** PUT /v1/me/profile (idempotent: send the whole profile) */
  put(body: ProfileInput): Promise<Res<Profile>>;
}

export type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const KEY = 'obolo.profile.mock.v4';
type Stored = { displayName: string; birth: { year: number; month: number }; memberColor: MemberColorId; robeStyle: RobeStyle; avatar: Avatar; planetAvatar: Avatar | null; glassesId: string | null; maskId: string | null; glassesWear: 'eyes' | 'forehead' | null; earsId: string | null; avatarLook?: LookId | null; humanSpec?: HumanSpec | null; faceConsent: Profile['faceConsent'] };

export function createMockAdapter(opts: { storage?: KV | null; now?: () => Date; delayMs?: number; failNext?: () => boolean; facePhoto?: boolean; writable?: boolean } = {}): ProfileAdapter {
  const mem = new Map<string, string>();
  const fallback: KV = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) };
  const store = (): KV => { if (opts.storage) return opts.storage; try { if (typeof localStorage !== 'undefined') return localStorage; } catch { /* private mode */ } return fallback; };
  const now = () => (opts.now ?? (() => new Date()))();
  const wait = () => (opts.delayMs ? new Promise<void>((r) => setTimeout(r, opts.delayMs)) : Promise.resolve());
  const read = (): Stored | null => { try { const s = store().getItem(KEY); return s ? (JSON.parse(s) as Stored) : null; } catch { return null; } };
  const write = (p: Stored) => { try { store().setItem(KEY, JSON.stringify(p)); } catch { /* full */ } };
  const writable = opts.writable !== false;
  const face = !!opts.facePhoto;

  const view = (s: Stored | null): Profile => {
    const tier = s ? tierOf(s.birth, now()) : null;
    const r = tier ? rulesOf(tier) : null;
    const faceOk = !!r && r.facePhoto && face;
    return {
      complete: !!s, writable, displayName: s?.displayName ?? '', memberColor: s?.memberColor ?? null, robeStyle: s?.robeStyle ?? null, avatar: s?.avatar ?? null,
      planetAvatar: s ? (s.planetAvatar ?? s.avatar) : null, glassesId: s?.glassesId ?? null, maskId: s?.maskId ?? null, glassesWear: s?.glassesWear ?? null, earsId: s?.earsId ?? null, avatarLook: s?.avatarLook ?? null, ...(s?.humanSpec ? { humanSpec: s.humanSpec } : {}), guardianPermissionChecked: !!s?.faceConsent?.guardianPermissionChecked,
      birthSet: !!s, ageTier: tier, guardianConsent: false, faceConsent: s?.faceConsent ?? null,
      permissions: !r ? { planets: false, avatarKinds: ['mask', 'animal'], facePhoto: false, faceNeedsGuardianPermission: false, faceMoonOnly: false, purchases: 'blocked' }
        : { planets: r.planets, avatarKinds: faceOk ? ['face', 'mask', 'animal', 'human'] : ['mask', 'animal', 'human'], facePhoto: faceOk, faceNeedsGuardianPermission: r.faceNeedsGuardianPermission, faceMoonOnly: r.faceMoonOnly, purchases: r.purchaseNeedsGuardian ? 'needs_guardian_consent' : 'allowed' },
    };
  };
  const tierOf = (b: { year: number; month: number }, n: Date): AgeTier | null => { const c = tierFromBirth(b.year, b.month, n); return c.ok ? c.tier : null; };
  const bad = (field: string, reason: string): Res<Profile> => ({ ok: false, error: { code: 'BAD_REQUEST', field, reason } });

  return {
    async get() { await wait(); if (opts.failNext?.()) return { ok: false, error: { code: 'NETWORK' } }; return { ok: true, value: view(read()) }; },
    async put(i) {
      await wait();
      if (opts.failNext?.()) return { ok: false, error: { code: 'NETWORK' } };
      if (!writable) return { ok: false, error: { code: 'FEATURE_DISABLED' } };
      const n = checkName(i.displayName); if (!n.ok) return bad('displayName', n.reason satisfies NameProblem);
      const old = read();
      const bc = tierFromBirth(i.birth?.year, i.birth?.month, now());
      if (!bc.ok) return bad('birth', bc.reason === 'missing' ? 'birth_required' : bc.reason === 'month' ? 'invalid' : bc.reason);
      if (old && (old.birth.year !== i.birth.year || old.birth.month !== i.birth.month)) return { ok: false, error: { code: 'STATE_CONFLICT', field: 'birth', reason: 'birth_locked' } };
      if (!isMemberColorId(i.memberColor)) return bad('memberColor', 'invalid');
      if (!isRobeStyle(i.robeStyle)) return bad('robeStyle', 'invalid');
      let avatar: Avatar; let consent: Profile['faceConsent'] = null; let glasses: string | null = null; let maskW: string | null = null; let wear: 'eyes' | 'forehead' | null = null; let ears: string | null = null;
      const extras = i.glassesId != null || i.maskId != null || i.glassesWear != null || i.earsId != null;
      let look: LookId | null = null;
      if (i.avatarLook != null && i.avatar.kind !== 'animal' && i.avatar.kind !== 'human') return bad('avatarLook', 'not_allowed');
      let human: HumanSpec | null = null;
      if (i.humanSpec != null && i.avatar.kind !== 'human') return bad('humanSpec', 'not_allowed');
      if (i.avatar.kind === 'animal') {
        if (!(ANIMAL_IDS as readonly string[]).includes(i.avatar.id) && !(PROFILE_ANIMAL_IDS as readonly string[]).includes(i.avatar.id)) return bad('avatar', 'invalid');
        if (i.avatarLook != null) { if (!isLookId(i.avatarLook)) return bad('avatarLook', 'invalid'); look = i.avatarLook; }
        if (bc.tier === 'junior_high') return { ok: false, error: { code: 'AGE_RESTRICTED', field: 'avatar', reason: 'fullmask_only' } };
        if (i.faceConsent) return bad('faceConsent', 'consent_not_allowed');
        if (extras) return bad('glassesId', 'not_allowed');
        avatar = { kind: 'animal', id: i.avatar.id };
      } else if (i.avatar.kind === 'human') {
        // every tier may make a human (no photo, no animal avatar needed); the ears are the spec's
        human = checkHumanSpec(i.humanSpec); if (!human) return bad('humanSpec', i.humanSpec == null ? 'required' : 'invalid');
        if (i.avatarLook != null) { if (!isLookId(i.avatarLook)) return bad('avatarLook', 'invalid'); look = i.avatarLook; }
        if (i.faceConsent) return bad('faceConsent', 'consent_not_allowed');
        if (extras) return bad('glassesId', 'not_allowed');
        avatar = { kind: 'human', id: null }; ears = human.ears;
      } else if (i.avatar.kind === 'fullmask') {
        if (!isMaskId(i.avatar.id)) return bad('avatar', 'invalid');
        if (i.faceConsent) return bad('faceConsent', 'consent_not_allowed');
        if (extras) return bad('glassesId', 'not_allowed');
        avatar = { kind: 'fullmask', id: i.avatar.id };
      } else if (i.avatar.kind === 'face') {
        const r = rulesOf(bc.tier);
        if (!r.facePhoto) return { ok: false, error: { code: 'AGE_RESTRICTED', field: 'avatar', reason: 'tier_not_allowed' } };
        if (!face) return { ok: false, error: { code: 'FEATURE_DISABLED', field: 'avatar', reason: 'face_disabled' } };
        if (!i.faceConsent) return bad('faceConsent', 'consent_required');
        if (r.faceNeedsGuardianPermission && !i.faceConsent.guardianPermissionChecked) return { ok: false, error: { code: 'AGE_RESTRICTED', field: 'faceConsent', reason: 'guardian_permission_required' } };
        if (i.glassesId != null && i.maskId != null) return bad('maskId', 'exclusive');
        if (i.glassesId == null && i.maskId == null) return bad('glassesId', 'required');
        if (i.glassesId != null) { if (!isGlassesId(i.glassesId)) return bad('glassesId', 'invalid'); glasses = i.glassesId; }
        else { if (!isMaskId(i.maskId)) return bad('maskId', 'invalid'); maskW = i.maskId as string; }
        wear = i.glassesWear ?? 'eyes';
        if (wear !== 'eyes' && wear !== 'forehead') return bad('glassesWear', 'invalid');
        if (wear === 'forehead' && bc.tier !== 'adult') return bad('glassesWear', 'not_allowed');
        if (i.earsId == null) return bad('earsId', 'required');
        if (!isEarId(i.earsId)) return bad('earsId', 'invalid');
        ears = i.earsId;
        avatar = { kind: 'face', id: null };
        consent = { version: i.faceConsent.version, acceptedAt: now().toISOString(), guardianConsent: false, guardianPermissionChecked: !!i.faceConsent.guardianPermissionChecked };
      } else return bad('avatar', 'invalid');
      write({ displayName: n.name, birth: { year: i.birth.year, month: i.birth.month }, memberColor: i.memberColor, robeStyle: i.robeStyle, avatar, planetAvatar: null, glassesId: glasses, maskId: maskW, glassesWear: wear, earsId: ears, avatarLook: look, humanSpec: human, faceConsent: consent });
      return { ok: true, value: view(read()) };
    },
  };
}
export const clearMockProfile = (storage?: KV) => { try { (storage ?? localStorage).removeItem(KEY); } catch { /* */ } };

let current: ProfileAdapter | null = null;
let coreOne: ProfileAdapter | null = null;
/**
 * the adapter the app uses: the localStorage MOCK by default; the core-backed one only when the core flag is on (NEXT_PUBLIC_CORE_URL + ?core=1, lib/core/flag.ts), like every other core adapter.
 * `setProfileAdapter` (tests, the lab) wins over both. The core adapter is loaded lazily, so a flag-off page never downloads it.
 */
export const profileAdapter = (): ProfileAdapter => {
  if (current) return current;
  if (coreActive()) return (coreOne ??= lazyCore());
  return (mock ??= createMockAdapter());
};
let mock: ProfileAdapter | null = null;
const lazyCore = (): ProfileAdapter => {
  let a: Promise<ProfileAdapter> | null = null;
  const load = () => (a ??= import('./coreAdapter').then((m) => m.createCoreAdapter()));
  return { get: async () => (await load()).get(), put: async (b) => (await load()).put(b) };
};
export const setProfileAdapter = (a: ProfileAdapter | null) => { current = a; };
