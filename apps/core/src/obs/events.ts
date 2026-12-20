import { uuidv7 } from '../ids';
import type { Db } from '../db/db';
import { events } from '../db/schema';

export interface EventInput {
  actorId: string | null;
  type: string;
  ref?: string | null;
  data?: Record<string, unknown>;
  test: boolean;
}
/** business events for audit (CORE-DESIGN §10): lock and plaza edits in M1. Never holds names, e-mails or tokens. */
export async function recordEvent(db: Db, e: EventInput): Promise<void> {
  await db.insert(events).values({ id: uuidv7(), actorId: e.actorId, type: e.type, ref: e.ref ?? null, data: e.data ?? {}, test: e.test });
}
