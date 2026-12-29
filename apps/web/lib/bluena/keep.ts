import { bluenaIsCore, bluenaStore, type BRes, type Kept } from './store';
import { isServerId } from './shelfSync';

/**
 * "Keep" in a Jupiter / Mercury room (a visitor taps a friend's card): with the core on, the work goes into the member's real Bluena (POST /v1/me/collects {workId}).
 * The local inbox the rooms always wrote to (lib/interior/store.ts keepToInbox) stays: it drives the pouch count. Without the core, or for an id that is not a core work id
 * (the rooms' mock works), nothing is requested. Never throws; the room does not wait for it (client 2026-12-18: keeping is instant, no undo).
 */
export async function keepWorkToBluena(workId: string): Promise<BRes<Kept> | null> {
  if (!bluenaIsCore() || !isServerId(workId)) return null;
  try { const r = await bluenaStore().collectWork(workId); if (r.ok && r.value.state === 'saved' && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('bluenaChanged')); return r; } catch { return { ok: false, error: { code: 'NETWORK', status: 0 } }; }
}
