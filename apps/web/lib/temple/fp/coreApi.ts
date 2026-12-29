import type { ProfileAdapter, ProfileError, Res, Profile } from '@/lib/profile/adapter';
import type { ProfileInput } from '@/lib/profile/flow';
import { checkName, normalizeName } from '@/lib/profile/flow';
import { tierFromBirth } from '@/lib/profile/tier';
import { DEFAULT_AVATAR, type Avatar } from './flow';
import type { SaveResult, StartApi } from './persist';

/**
 * The REAL start-flow adapter (TEMPLE-START.md section 6, CONSISTENCY-PLAN G16): the two saves of the temple start over the core's profile PUT.
 *   1. `saveReception(name, birthYear, birthMonth)` at MONBAN's 「これで いい」 -> PUT /v1/me/profile with the name + birth. The core needs a whole profile, so the body carries the DEFAULT avatar
 *      (cat, sakura, ふつう, classic robe): the member is a complete member from here on and can never be left without a look. Same for every age (no age-dependent flow); the tier the core computes from the
 *      birth is what chat limits etc. use.
 *   2. `saveAvatar(avatar)` at 「きる」 (and at every later 「きがえる」) -> PUT /v1/me/profile with the stored name, NO birth (the core keeps the locked birth; an omitted birth is allowed once one is stored),
 *      avatar { kind: 'animal', id }, memberColor = colour, avatarLook, avatarRobe (migration 0022).
 * Rules: the name / birth are checked here first with the profile screens' own checks (no request for something the core will refuse); a call that is already running is shared (a second tap never sends a
 * second PUT); a call that already succeeded with the same values is not sent again (the retry after a lost answer is safe: the PUT is idempotent anyway); a failed call can be repeated at once.
 * The birth is never kept after the call. `onAuthLost` is told when the core says the session is gone (the host sends the member back to the sign-in).
 */
export type CoreStartApiOptions = { adapter: ProfileAdapter; onAuthLost?: () => void; now?: () => Date };
export type CoreStartApi = StartApi & { /** the display name the core holds (set by saveReception or read from the profile); for tests / hosts */ nameKnown: () => string | null };

/** the core's / adapter's answer -> the flow's result (NAME / BIRTH show the profile screens' own words; everything else is the calm "try again" line) */
export function resultOf(r: Res<Profile>, onAuthLost?: () => void): SaveResult {
  if (r.ok) return { ok: true };
  const e: ProfileError = r.error;
  if (e.code === 'NETWORK' || e.code === 'RATE_LIMITED') return { ok: false, code: 'NETWORK' };
  if (e.code === 'UNAUTHENTICATED') { onAuthLost?.(); return { ok: false, code: 'OTHER' }; }
  if (e.field === 'displayName') return { ok: false, code: 'NAME' };
  if (e.field === 'birth') return { ok: false, code: 'BIRTH' };
  return { ok: false, code: 'OTHER' };
}

/** the PUT body of the avatar save (no birth: see above). `classic` robe = not sent (absent = classic) */
export function avatarBody(name: string, a: Avatar): Omit<ProfileInput, 'birth'> {
  return { displayName: name, memberColor: a.colour, robeStyle: 'full', avatar: { kind: 'animal', id: a.animal }, avatarLook: a.look, ...(a.robe && a.robe !== 'classic' ? { avatarRobe: a.robe } : {}) };
}

export function createCoreStartApi(o: CoreStartApiOptions): CoreStartApi {
  const now = o.now ?? (() => new Date());
  let name: string | null = null;
  const inflight = new Map<string, Promise<SaveResult>>();
  const inflightKey = new Map<string, string>();
  const done = new Map<string, true>();
  /** one call per key at a time; a repeat of a finished call answers ok without a request */
  const once = (kind: 'reception' | 'avatar', key: string, run: () => Promise<SaveResult>): Promise<SaveResult> => {
    const k = `${kind}:${key}`;
    if (done.has(k)) return Promise.resolve({ ok: true });
    const running = inflight.get(kind);
    if (running && inflightKey.get(kind) === k) return running;
    if (running) return running.then(() => once(kind, key, run)); // a different value while one is on its way: after it, never in parallel
    inflightKey.set(kind, k);
    const p = run().then((r) => { if (r.ok) { for (const d of [...done.keys()]) if (d.startsWith(kind + ':')) done.delete(d); done.set(k, true); } return r; }).finally(() => { inflight.delete(kind); inflightKey.delete(kind); });
    inflight.set(kind, p);
    return p;
  };

  return {
    nameKnown: () => name,
    saveReception(rawName, year, month) {
      const n = checkName(rawName);
      if (!n.ok) return Promise.resolve({ ok: false, code: 'NAME' });
      if (!tierFromBirth(year, month, now()).ok) return Promise.resolve({ ok: false, code: 'BIRTH' });
      return once('reception', `${n.name}|${year}|${month}`, async () => {
        const body: ProfileInput = { displayName: n.name, birth: { year, month }, memberColor: DEFAULT_AVATAR.colour, robeStyle: 'full', avatar: { kind: 'animal', id: DEFAULT_AVATAR.animal }, avatarLook: DEFAULT_AVATAR.look };
        const r = resultOf(await o.adapter.put(body), o.onAuthLost);
        if (r.ok) name = n.name;
        return r;
      });
    },
    async saveAvatar(a) {
      // the name: kept from the reception, else (a reload, a later 「きがえる」) the core's own
      if (!name) {
        const g = await o.adapter.get();
        if (!g.ok) return resultOf(g, o.onAuthLost);
        if (!g.value.complete || !g.value.displayName) return { ok: false, code: 'OTHER' }; // no reception was saved: the flow must not skip it
        name = normalizeName(g.value.displayName);
      }
      const nm = name;
      return once('avatar', `${a.animal}|${a.colour}|${a.look}|${a.robe ?? 'classic'}`, async () => resultOf(await o.adapter.put(avatarBody(nm, a) as ProfileInput), o.onAuthLost));
    },
  };
}
