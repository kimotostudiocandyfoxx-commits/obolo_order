import type { DachiView, HomePlanet, HomeWork, PlanetPersonView } from '@obolo/shared';
import { isRealInviterName } from '@obolo/shared';

/**
 * Inside the story, {neo}'s own place shows the inviter's REAL work of that planet (story session 2026-11-28) — the
 * inviter is a real member and a ダチ from day 3 (D04-S005c). Their newest work flown to this planet is read with what
 * the app already has: the ダチ list (their id, by the name on the invitation) and GET /planet-home/<planet>/person/<id>
 * (a ダチ's works, newest first, without the 88 hours). Nothing found — nobody invited, not a ダチ yet, two ダチ of that
 * name, no work on this planet, the request failing — is null: the story then leaves the inviter's spot empty.
 */
export interface InviterApi {
  dachi(): Promise<DachiView[]>;
  planetPerson(planet: HomePlanet, id: string): Promise<PlanetPersonView>;
}

export const invitedBy = (name: string | null | undefined): string | null => {
  const n = (name ?? '').trim();
  return isRealInviterName(n) ? n : null;
};

export async function inviterWorkOn(api: InviterApi, planet: HomePlanet, inviter: string | null | undefined): Promise<HomeWork | null> {
  const name = invitedBy(inviter);
  if (!name) return null;
  try {
    const same = (await api.dachi()).filter((d) => d.displayName === name);
    if (same.length !== 1) return null;
    const v = await api.planetPerson(planet, same[0].id);
    const w = v.works.find((x) => !x.demo);
    return w ? { ...w, rel: 'dachi' } : null;
  } catch {
    return null;
  }
}

/** at most this many of the other real ダチ come to {neo}'s place in the story (with the inviter: the 8 seats) */
export const STORY_DACHI_MAX = 7;

/**
 * オボロカード (client 2026-11-29): the ダチ made with a card come to the following days' homes like the inviter does —
 * real friends first. Each other real ダチ's newest real work on this planet (none there: they are left out), after
 * the inviter's; at most STORY_DACHI_MAX. The planets' own homes (the API) already take every ダチ (mutual follows).
 */
export async function dachiWorksOn(api: InviterApi, planet: HomePlanet, inviter: string | null | undefined): Promise<{ inviter: HomeWork | null; others: HomeWork[] }> {
  const name = invitedBy(inviter);
  let list: DachiView[] = [];
  try {
    list = await api.dachi();
  } catch {
    return { inviter: null, others: [] };
  }
  const same = name ? list.filter((d) => d.displayName === name) : [];
  const inviterId = same.length === 1 ? same[0].id : null;
  const newest = async (id: string) => {
    try {
      const w = (await api.planetPerson(planet, id)).works.find((x) => !x.demo);
      return w ? ({ ...w, rel: 'dachi' } as HomeWork) : null;
    } catch {
      return null;
    }
  };
  const others = list.filter((d) => d.id !== inviterId && !(name && d.displayName === name)).slice(0, STORY_DACHI_MAX * 2);
  const [inv, ...rest] = await Promise.all([inviterId ? newest(inviterId) : Promise.resolve(null), ...others.map((d) => newest(d.id))]);
  return { inviter: inv, others: rest.filter((w): w is HomeWork => !!w).slice(0, STORY_DACHI_MAX) };
}
