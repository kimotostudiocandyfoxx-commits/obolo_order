import { HttpStatus } from '@nestjs/common';
import { addTalkReaction, isTalkReaction, TALK_REACTIONS_PER_MINUTE, type TalkReaction } from '@obolo/shared';
import { randomUUID } from 'node:crypto';
import { apiError } from '../common/errors';
import type { KvStore } from '../infra/kv';

/**
 * client 2026-12-09 — the quick reactions of a talk (拍手, 爆笑, びっくり, すき): light and short-lived, so they live in the
 * KV store (the last TALK_REACTIONS_KEPT per talk for a day), never as messages. Who may react is checked by the caller
 * (a dachi of the other one / a member of the group); one member at most TALK_REACTIONS_PER_MINUTE a minute.
 */
const DAY = 86_400;

/** the talk's key: a talk of two is the same for both (the two ids sorted); a group or a story character as it is */
export function reactionKey(kind: 'pair' | 'group' | 'character', me: string, id: string): string {
  if (kind === 'pair') return `talk-react:p:${[me, id].sort().join(':')}`;
  if (kind === 'character') return `talk-react:c:${me}:${id}`;
  return `talk-react:g:${id}`;
}

export async function listReactions(kv: KvStore, key: string, since = 0): Promise<TalkReaction[]> {
  try {
    const all = JSON.parse((await kv.get(key)) ?? '[]') as TalkReaction[];
    return Array.isArray(all) ? all.filter((r) => r && r.at > since) : [];
  } catch {
    return [];
  }
}

export async function addReaction(kv: KvStore, key: string, me: string, body: unknown, now = Date.now()): Promise<TalkReaction> {
  const b = (body ?? {}) as { r?: unknown; on?: unknown };
  if (!isTalkReaction(b.r)) throw apiError(HttpStatus.BAD_REQUEST, 'BAD_REACTION', 'Unknown reaction');
  const n = await kv.incr(`talk-react-rate:${me}:${Math.floor(now / 60_000)}`, 120);
  if (n > TALK_REACTIONS_PER_MINUTE) throw apiError(HttpStatus.TOO_MANY_REQUESTS, 'RATE_LIMITED', 'Too many reactions');
  const on = typeof b.on === 'string' && b.on.length <= 64 ? b.on : undefined;
  const r: TalkReaction = { id: randomUUID(), who: me, r: b.r, at: now, ...(on ? { on } : {}) };
  const list = await listReactions(kv, key);
  await kv.set(key, JSON.stringify(addTalkReaction(list, r)), DAY);
  return r;
}
