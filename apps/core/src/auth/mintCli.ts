import { loadAdminConfig } from '../config';
import { connect, type Db } from '../db/db';
import { mintInvites } from './invites';

/**
 * ADMIN ONLY (no public endpoint exists). The same command runs three ways:
 *   locally:        pnpm --filter @obolo/core mint-invites -- --count 10 [--mana 88] [--days 30] [--note "first 300"]   (needs DATABASE_URL, CORE_ENV, AUTH_PEPPER)
 *   as a Cloud Run job (obolo-core-admin, no secret on any device)
 * It prints the codes ONCE, one per line; only their HMAC is stored, so a lost code cannot be shown again (mint another). Hand each code to ONE
 * person over a channel you trust. Codes in the job's log are single-use and expire (use --days).
 */
export interface MintArgs { count: number; days?: number; note?: string; /** mana per invite, in whole mana or tenths (88 or 88.5); default 88 */ mana?: number }

export function parseMintArgs(argv: string[]): MintArgs {
  const get = (name: string): string | undefined => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const count = Number(get('count') ?? 1);
  if (!Number.isInteger(count) || count < 1 || count > 500) throw new Error('--count must be a whole number from 1 to 500');
  const d = get('days');
  const days = d === undefined ? undefined : Number(d);
  if (days !== undefined && (!Number.isInteger(days) || days < 1 || days > 365)) throw new Error('--days must be a whole number from 1 to 365');
  const note = get('note');
  if (note !== undefined && note.length > 200) throw new Error('--note is at most 200 characters');
  const m = get('mana');
  const mana = m === undefined ? undefined : Number(m);
  if (mana !== undefined && (!Number.isFinite(mana) || mana < 0 || mana > 10_000 || Math.round(mana * 10) !== mana * 10)) throw new Error('--mana must be 0 to 10000 in steps of 0.1 (0 = a plain invite with no gift)');
  return { count, ...(mana !== undefined ? { mana } : {}), ...(days !== undefined ? { days } : {}), ...(note !== undefined ? { note } : {}) };
}

export async function runMint(db: Db, o: { pepper: string; test: boolean; now: Date }, args: MintArgs): Promise<string[]> {
  return mintInvites(db, { pepper: o.pepper, count: args.count, now: o.now, expiresInDays: args.days, note: args.note, test: o.test, manaTenths: Math.round((args.mana ?? 88) * 10), funding: 'operator', mintedBy: 'cli' });
}

export async function mintMain(argv: string[] = process.argv.slice(2), env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const cfg = loadAdminConfig(env);
  if (!cfg.AUTH_PEPPER) throw new Error('AUTH_PEPPER is required (the invites are stored as HMAC with it)');
  const args = parseMintArgs(argv);
  const h = connect(cfg.DATABASE_URL, 1);
  try {
    for (const c of await runMint(h.db, { pepper: cfg.AUTH_PEPPER, test: cfg.CORE_ENV === 'test', now: new Date() }, args)) console.log(c);
  } finally {
    await h.close();
  }
}

if (require.main === module) {
  mintMain().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
