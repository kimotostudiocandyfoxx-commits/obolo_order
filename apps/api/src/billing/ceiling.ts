import { MANA_BALANCE_MAX } from '@obolo/shared';
import { eq } from 'drizzle-orm';
import { wallets } from '../db/schema';
import type { LedgerService, ManaEntryInput, Tx } from '../wallet/ledger.service';

/**
 * Client 2026-11-29: mana that is GIVEN (a monthly grant, a pass month) stops at MANA_BALANCE_MAX — only what still
 * fits is added; nothing when the wallet is full (no row, so a repeated key could add it later if room came back).
 */
export async function grantUpToCeiling(ledger: LedgerService, tx: Tx, e: ManaEntryInput): Promise<number> {
  const [w] = await tx.select({ bal: wallets.manaBalance }).from(wallets).where(eq(wallets.userId, e.userId)).for('update');
  const room = MANA_BALANCE_MAX - (w?.bal ?? 0);
  const delta = Math.min(e.delta, Math.max(0, room));
  if (delta <= 0) return 0;
  const row = await ledger.applyMana(tx, { ...e, delta });
  return row.delta;
}
