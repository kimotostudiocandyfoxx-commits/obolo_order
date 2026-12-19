import type { ShowItem } from '@/lib/showtime/types';
import { isForSale } from '@/lib/work/sale';

/**
 * The 激推しモード collect records and the Bluena inbox (未整理) they land in (design/spec/gekioshi.md). A local mock (localStorage) shaped like
 * the server's inbox row so the server can take the same fields: `runId` groups one run, `viaGekioshi` is ALWAYS true on these records so the
 * ranking / oshi-statistics code can ignore them (countsForOshi), `status` is the sorting result. A for-sale (8 yen) work is NEVER collected
 * or bought by the mode: it is `pending` until the sorting step buys it (explicit action) or drops it. Pure helpers + a tiny store (inbox.test.ts).
 */
export type GekiStatus = 'inbox' | 'pending' | 'kept' | 'bought' | 'dropped';
export type GekiRecord = {
  workId: string;
  runId: string;
  /** the collect record flag the ranking code must read: these never count toward oshi-tree collect statistics */
  viaGekioshi: true;
  friendId: number;
  who: number;
  authorName: string;
  title: string;
  image: string;
  price: number | null;
  collectedAt: number;
  status: GekiStatus;
};
export type GekiAction = 'keep' | 'drop' | 'buy';

const KEY = 'geki-inbox-v1';
export const INBOX_MAX = 300;

/** the status a fresh collect starts with: a for-sale work waits (pending), anything else is in the inbox */
export const initialStatus = (price: number | null | undefined): GekiStatus => (isForSale(price) ? 'pending' : 'inbox');

/** the sorting result of an action on a record (pure): a pending work can only be bought (explicit) or dropped, never kept for free */
export function applyAction(r: GekiRecord, a: GekiAction): GekiRecord {
  if (r.status === 'dropped' || r.status === 'bought') return r;
  if (a === 'drop') return { ...r, status: 'dropped' };
  if (a === 'buy') return isForSale(r.price) ? { ...r, status: 'bought' } : r;
  // keep: a pending (for-sale) work is not kept by a tap
  return r.status === 'pending' ? r : { ...r, status: 'kept' };
}
/** is this record in Bluena (counts in the pouch)? an inbox / kept / bought work; pending and dropped ones do not */
export const inBluena = (r: GekiRecord): boolean => r.status === 'inbox' || r.status === 'kept' || r.status === 'bought';
/** the oshi-tree collect statistics (the oshi 44 best) and any ranking must skip the mode's records */
export const countsForOshi = (r: { viaGekioshi?: boolean }): boolean => !r.viaGekioshi;
/** the works the sorting step shows for a run: undecided ones (inbox or pending), in collect order */
export const sortable = (list: readonly GekiRecord[], runId: string): GekiRecord[] =>
  list.filter((r) => r.runId === runId && (r.status === 'inbox' || r.status === 'pending')).sort((a, b) => a.collectedAt - b.collectedAt);
/** a record as a Showtime item (the card shows the work; for sale = the wrapped 8 form) */
export const toShowItem = (r: GekiRecord): ShowItem => ({ id: r.workId, authorId: `m${r.who}`, authorName: r.authorName, title: r.title, image: r.image, createdAt: r.collectedAt, kind: 'art', source: 'dachi', price: r.price });

let mem: GekiRecord[] | null = null;
export function loadInbox(): GekiRecord[] {
  if (mem) return mem;
  try {
    const a = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    mem = Array.isArray(a) ? (a as GekiRecord[]).filter((r) => r && typeof r.workId === 'string' && r.viaGekioshi === true) : [];
  } catch {
    mem = [];
  }
  return mem;
}
const save = (l: GekiRecord[]) => {
  mem = l.slice(-INBOX_MAX);
  try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* private window: this page's list still works */ }
};
/** record one collect (a work is recorded once per run) */
export function recordCollect(r: Omit<GekiRecord, 'viaGekioshi' | 'status'> & { status?: GekiStatus }): GekiRecord {
  const l = loadInbox();
  const have = l.find((x) => x.workId === r.workId && x.runId === r.runId);
  if (have) return have;
  const rec: GekiRecord = { ...r, viaGekioshi: true, status: r.status ?? initialStatus(r.price) };
  save([...l, rec]);
  return rec;
}
/** one sorting action on a work of a run; returns the updated record */
export function resolveWork(runId: string, workId: string, a: GekiAction): GekiRecord | null {
  const l = loadInbox();
  const i = l.findIndex((x) => x.runId === runId && x.workId === workId);
  if (i < 0) return null;
  const next = applyAction(l[i], a);
  if (next !== l[i]) save(l.map((x, k) => (k === i ? next : x)));
  return next;
}
export const runRecords = (runId: string) => loadInbox().filter((r) => r.runId === runId);
/** test helper */
export function resetInbox() { mem = []; try { localStorage.removeItem(KEY); } catch { /* none */ } }
