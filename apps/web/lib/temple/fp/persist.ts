import { DEFAULT_AVATAR, STEPS, isStepId, resumeStep, withDefaults, initialState, type Avatar, type StartState } from './flow';
import { isProfileAnimalId } from '@/lib/profile/defaultProfile';
import { isLookId } from '@/lib/profile/looksOverlay';
import { isRobeId } from '@/lib/profile/robePattern';
import { isMemberColorId } from '@/lib/planet/memberColor';
import { checkName } from '@/lib/profile/flow';

/**
 * What the start flow keeps across a reload (localStorage, key below) and the adapter it saves through. The prototype's adapter is a MOCK (the same shape as the profile adapter's PUT: name + birth at the reception,
 * the avatar at 「きる」); the real one wraps `createCoreAdapter().put` (TEMPLE-START.md, "adapters"). The birth is NEVER kept on this side after it was saved: only `received`.
 */
export const KEY = 'obolo.templestart.v1';
export type Saved = { v: 1; step: StartState['step']; name: string; received: boolean; avatar: Avatar | null; dressed: boolean };
export const toSaved = (s: StartState): Saved => ({ v: 1, step: s.step, name: s.name, received: s.received, avatar: s.avatar, dressed: s.dressed });
export const isAvatar = (a: unknown): a is Avatar => !!a && typeof a === 'object' && isProfileAnimalId((a as Avatar).animal) && isMemberColorId((a as Avatar).colour) && isLookId((a as Avatar).look) && ((a as Avatar).robe === undefined || isRobeId((a as Avatar).robe));
/** a stored value that cannot be trusted (old, edited, from another build) is ignored: the story begins at the gate */
export function parseSaved(raw: string | null): Saved | null {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw) as Partial<Saved>;
    if (j.v !== 1 || !isStepId(j.step) || typeof j.name !== 'string' || typeof j.received !== 'boolean' || typeof j.dressed !== 'boolean') return null;
    const avatar = j.avatar == null ? null : isAvatar(j.avatar) ? j.avatar : undefined;
    if (avatar === undefined) return null;
    if (j.received && !checkName(j.name).ok) return null;
    if (j.dressed && !avatar) return null;
    return { v: 1, step: j.step, name: j.name, received: j.received, avatar, dressed: j.dressed };
  } catch { return null; }
}
export function load(store: Pick<Storage, 'getItem'> | null | undefined): StartState {
  let raw: string | null = null;
  try { raw = store?.getItem(KEY) ?? null; } catch { raw = null; }
  const s = parseSaved(raw);
  if (!s) return initialState();
  const base: StartState = { ...initialState(), name: s.name, received: s.received, avatar: s.avatar, dressed: s.dressed };
  return withDefaults({ ...base, step: resumeStep(base) });
}
export function save(store: Pick<Storage, 'setItem'> | null | undefined, s: StartState): void { try { store?.setItem(KEY, JSON.stringify(toSaved(s))); } catch { /* a store that throws: the flow still works, it just starts over after a reload */ } }
export function clear(store: Pick<Storage, 'removeItem'> | null | undefined): void { try { store?.removeItem(KEY); } catch { /* nothing to do */ } }
export { STEPS, DEFAULT_AVATAR };

export type SaveResult = { ok: true } | { ok: false; code: 'NETWORK' | 'NAME' | 'BIRTH' | 'OTHER' };
export type StartApi = {
  saveReception: (name: string, birthYear: number, birthMonth: number) => Promise<SaveResult>;
  saveAvatar: (a: Avatar) => Promise<SaveResult>;
};
/** the lab's mock: `fail` makes the named call fail once (error / retry), `delayMs` = a slow net */
export function mockApi(o: { fail?: 'reception' | 'avatar' | null; delayMs?: number } = {}): StartApi {
  const failLeft = { reception: o.fail === 'reception' ? 1 : 0, avatar: o.fail === 'avatar' ? 1 : 0 };
  const wait = () => new Promise<void>((r) => setTimeout(r, o.delayMs ?? 350));
  return {
    async saveReception(name, y, m) { await wait(); if (failLeft.reception > 0) { failLeft.reception--; return { ok: false, code: 'NETWORK' }; } return checkName(name).ok ? (y > 1900 && m >= 1 && m <= 12 ? { ok: true } : { ok: false, code: 'BIRTH' }) : { ok: false, code: 'NAME' }; },
    async saveAvatar(a) { await wait(); if (failLeft.avatar > 0) { failLeft.avatar--; return { ok: false, code: 'NETWORK' }; } return isAvatar(a) ? { ok: true } : { ok: false, code: 'OTHER' }; },
  };
}
