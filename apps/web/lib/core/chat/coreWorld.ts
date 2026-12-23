import { CORE_URL, coreDevUser } from '../flag';
import { coreSession } from '../session';
import { createChatClient } from './chatClient';
import type { ChatApi } from './types';

/** the id of the signed-in member: the core login's user id, else the test viewer of `?coreUser=` (a dev login) */
export const coreMeId = (): string | null => coreSession.get()?.userId ?? (coreSession.token() ? null : coreDevUser());

/** the chat client for the signed-in member (core token first; the test viewer's dev header only without a token) */
export function coreChatApi(o: { baseUrl?: string; fetchImpl?: typeof fetch } = {}): ChatApi {
  return createChatClient({
    baseUrl: o.baseUrl ?? CORE_URL,
    ...(o.fetchImpl ? { fetchImpl: o.fetchImpl } : {}),
    token: () => coreSession.token(),
    devUser: () => (coreSession.token() ? null : coreDevUser()),
    // a retry of the same line must send the same key: the view passes it; this default only covers callers that do not
  });
}

/**
 * What the moon chat view needs from a world. `real` says: these are real people through the core (no dummy friend answers, my id is `meId`).
 * The lab's dummy world has no `real`. `friendApi` is never used for a real world (nothing speaks for the friend), it only keeps the shape.
 */
export type RealChatWorld = { api: ChatApi; friendApi: (id: string) => ChatApi; nameOf: (id: string) => string; ids: string[]; real: { meId: string } };
export function buildCoreWorld(meId: string, api: ChatApi = coreChatApi(), names: Record<string, string> = {}): RealChatWorld {
  return { api, friendApi: () => api, nameOf: (id) => names[id] ?? '', ids: [], real: { meId } };
}
