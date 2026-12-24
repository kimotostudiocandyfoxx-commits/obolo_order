import { CAST, ESTIMATE_PER_MEMBER, PILOT, profileBodyOf, rosterProblems, type CastMember } from './roster';
import { castStatus, findHero, findHeroByPrefix, accountFacts, type AccountFacts, handleOldAccounts, resetCast, seedCast, type CastDeps, type MemberReport, type OldAccountInfo } from './seed';
import { ProfilePutBody, checkDisplayName } from '@obolo/core-types';

export interface RunOpts {
  stage: 'dry' | 'pilot' | 'all';
  /** the owner's address: only ever handed to findHero (a hash lookup); never logged or returned */
  ownerEmail?: string;
  /** alternative to the address: the first 8 hex characters of the hero's user id (exactly one of the two) */
  heroPrefix?: string;
  pepper?: string;
  maxYen: number;
  only: string[];
  reset: boolean;
  deleteOld: string[];
  par: number;
}
export interface RunResult {
  ok: boolean;
  problems: string[];
  hero8: string | null;
  /** how the prefix matched and safe facts to confirm the account (no e-mail, no full id) */
  heroVia?: string;
  heroFacts?: AccountFacts;
  estimateYen: number;
  planned: string[];
  old: OldAccountInfo[];
  reset?: { purged: number; waiting: number };
  members: MemberReport[];
  status: Awaited<ReturnType<typeof castStatus>>;
}

/** the free local checks of the roster: schema of every profile body, names, the roster rules */
export function freeChecks(): string[] {
  const p = rosterProblems();
  for (const m of CAST) {
    const r = ProfilePutBody.safeParse(profileBodyOf(m));
    if (!r.success) p.push(`${m.slug}: profile body is invalid (${r.error.issues[0]?.path.join('.')})`);
    const n = checkDisplayName(m.name);
    if (!n.ok) p.push(`${m.slug}: name ${n.problem}`);
  }
  return p;
}

/**
 * The whole job. dry = free: checks, the plan, the estimate, a read-only look at the database (no write, no provider call, no key needed).
 * pilot = the first PILOT members, all = all of them; members already finished are skipped (a second run changes nothing and costs nothing).
 * reset = delete the cast first through the account-deletion path, then seed again (only when stage is not dry).
 */
export async function runCast(d: CastDeps, o: RunOpts): Promise<RunResult> {
  const problems = freeChecks();
  const chosen: CastMember[] = (o.only.length ? CAST.filter((m) => o.only.includes(m.slug)) : CAST).slice(0, o.stage === 'pilot' && !o.only.length ? PILOT : CAST.length);
  const res: RunResult = { ok: false, problems, hero8: null, estimateYen: +(chosen.length * ESTIMATE_PER_MEMBER).toFixed(2), planned: chosen.map((m) => `${m.slug}:${m.name}:${m.country}:${m.earsId}:${m.memberColor}:${m.robeStyle}`), old: [], members: [], status: [] };
  if (o.only.some((s) => !CAST.some((m) => m.slug === s))) problems.push('unknown slug in only');
  if (problems.length) return res;
  if (!!o.ownerEmail === !!o.heroPrefix) { problems.push('give exactly one of owner e-mail / hero user prefix'); return res; }
  const hero = o.heroPrefix ? await findHeroByPrefix(d.db, o.heroPrefix) : await findHero(d.db, o.pepper ?? '', o.ownerEmail!);
  if (!hero) { problems.push(o.heroPrefix ? 'the hero prefix must match exactly one active member (id start or log hash) (not a cast member)' : 'no active account found for the owner e-mail (log in once on the real site first)'); res.status = await castStatus(d, null); return res; }
  res.hero8 = hero.id.slice(0, 8);
  res.heroVia = o.heroPrefix ? (hero as { via?: string }).via : 'e-mail';
  res.heroFacts = await accountFacts(d.db, hero);
  if (o.deleteOld.length) res.old = await handleOldAccounts(d, hero, o.deleteOld, o.stage !== 'dry');
  if (o.stage === 'dry') {
    res.status = await castStatus(d, hero);
    res.ok = true;
    return res;
  }
  if (o.reset) res.reset = await resetCast(d, hero, o.only);
  res.members = await seedCast(d, hero, { members: chosen, maxYen: o.maxYen, par: o.par });
  res.status = await castStatus(d, hero);
  res.ok = res.members.every((m) => m.status === 'done');
  return res;
}
