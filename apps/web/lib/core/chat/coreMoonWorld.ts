import { coreActive, coreDevUser } from '../flag';
import { coreSession } from '../session';
import { buildCoreWorld, coreChatApi, coreMeId, type RealChatWorld } from './coreWorld';
import type { ChatApi } from './types';

/**
 * The plaza's world when the core is on and the visitor is signed in (stage 5A): the chat API is the core's (the ring, the threads), my id is the core id, and the flat
 * duo chat that opens from the plaza is the real one (`chat`, the same world /lab/moon-chat?with=<id> builds). Same shape as the demo world (lib/moon/moonMock.ts MoonWorld),
 * so the plaza reads it through the same seam. Nothing here runs without ?core=1.
 */
export type CoreMoonWorld = { api: ChatApi; friendApi: (id: string) => ChatApi; nameOf: (id: string) => string; ids: string[]; groupIds: string[]; meId: string; chat: RealChatWorld };

/** core on AND a signed-in member (a core login, or the test environment's dev viewer): the plaza shows the real ring */
export const coreSignedIn = (): boolean => coreActive() && (!!coreSession.token() || !!coreDevUser());

export function buildCoreMoonWorld(meId: string, api: ChatApi = coreChatApi()): CoreMoonWorld {
  return { api, friendApi: () => api, nameOf: () => '', ids: [], groupIds: [], meId, chat: buildCoreWorld(meId, api) };
}

export { coreMeId };
