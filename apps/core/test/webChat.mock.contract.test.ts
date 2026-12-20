import { describe, expect, it, beforeAll } from 'vitest';
import { runChatContract, type ChatContractSubject } from '../../../packages/core-types/contract/chatApi.contract';
import { createMockChatWorld } from '../../web/lib/core/chat/chatMock';

/** the chat contract against the web's dummy-data chat (what the lab uses with the core flag off) */
const ID = { ann: '11111111-1111-4111-8111-111111111111', bob: '22222222-2222-4222-8222-222222222222', cat: '33333333-3333-4333-8333-333333333333', dan: '44444444-4444-4444-8444-444444444444' } as const;
runChatContract({ describe, it, beforeAll, expect }, 'web dummy-data chat', async () => {
  let t = Date.parse('2026-12-20T12:00:00Z');
  const world = createMockChatWorld({ now: () => t });
  for (const [k, v] of Object.entries(ID)) world.addUser(v, k);
  world.makeFriends(ID.ann, ID.bob);
  world.makeFriends(ID.ann, ID.cat);
  world.makeFriends(ID.bob, ID.cat);
  const subject: ChatContractSubject = { as: (who) => world.as(ID[who]) as never, id: (who) => ID[who], tick: (ms) => void (t += ms) };
  return subject;
});
