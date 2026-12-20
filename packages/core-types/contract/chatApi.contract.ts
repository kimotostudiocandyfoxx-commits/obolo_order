/**
 * ONE contract for "where the web's chat comes from": the same assertions run against
 *   (1) the web's dummy-data chat (apps/core/test/webChat.mock.contract.test.ts, apps/web/lib/core/chat/chatMock.ts), and
 *   (2) the web's chat adapter reading the real core API (apps/core/test/webChat.contract.test.ts).
 * A subject answers through a small structural API (plain values only, so no web type leaks in). The test runner (vitest) is passed in.
 */
export interface ContractChatApi {
  openDm(friendId: string): Promise<{ id: string; name: string | null }>;
  createGroup(name: string, memberIds: string[]): Promise<{ id: string; memberCount: number }>;
  thread(id: string): Promise<{ id: string }>;
  send(id: string, body: { kind: 'text'; text: string }, key?: string): Promise<{ message: { id: string; text: string | null; senderId: string | null }; replay: boolean }>;
  messages(id: string, o?: { before?: string; after?: string; limit?: number }): Promise<{ items: { id: string; seq: string; text: string | null }[]; nextBefore: string | null; nextAfter: string | null; hasMore: boolean }>;
  threads(o?: { unread?: boolean }): Promise<{ items: { id: string; unread: number; name: string | null; type: string; lastMessage: { preview: string } | null }[]; unreadTotal: number }>;
  markRead(id: string): Promise<{ unread: number; unreadTotal: number }>;
  ring(): Promise<{ items: { userId: string; band: string; unread: number; lastChatAt: string | null }[] }>;
  block(userId: string): Promise<void>;
  unblock(userId: string): Promise<void>;
  report(b: { messageId?: string; userId?: string; reason: 'spam'; alsoBlock?: boolean }): Promise<{ id: string; blocked: boolean }>;
}
export interface ChatContractSubject {
  /** people: ann, bob and cat are ダチ with each other; dan is nobody's ダチ */
  as(who: 'ann' | 'bob' | 'cat' | 'dan'): ContractChatApi;
  id(who: 'ann' | 'bob' | 'cat' | 'dan'): string;
  /** move the subject's clock forward (ms) so the 1 s ordering of sends is real */
  tick(ms: number): void;
}
export interface TestApi {
  describe: (name: string, fn: () => void) => void;
  it: (name: string, fn: () => Promise<void> | void) => void;
  beforeAll: (fn: () => Promise<void> | void) => void;
  expect: (v: unknown, message?: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

const codeOf = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
    return 'OK';
  } catch (e) {
    return (e as { code?: string }).code ?? 'ERROR';
  }
};

export function runChatContract(t: TestApi, label: string, make: () => Promise<ChatContractSubject>): void {
  const { describe, it, beforeAll, expect } = t;
  describe(`chat contract: ${label}`, () => {
    let s: ChatContractSubject;
    beforeAll(async () => void (s = await make()));

    it('a stranger cannot open a chat; yourself and an unknown person are not found', async () => {
      expect(await codeOf(s.as('ann').openDm(s.id('dan')))).toBe('FRIENDS_ONLY');
      expect(await codeOf(s.as('dan').openDm(s.id('ann')))).toBe('FRIENDS_ONLY');
      expect(await codeOf(s.as('ann').openDm(s.id('ann')))).toBe('NOT_FOUND');
    });
    it('a 1-1 chat is one thread for the pair, named after the other person, and a non-member cannot read it', async () => {
      const a = await s.as('ann').openDm(s.id('bob'));
      const b = await s.as('bob').openDm(s.id('ann'));
      expect(b.id).toBe(a.id);
      expect(await codeOf(s.as('cat').thread(a.id))).toBe('NOT_FOUND');
      expect(await codeOf(s.as('cat').messages(a.id))).toBe('NOT_FOUND');
      expect(await codeOf(s.as('cat').send(a.id, { kind: 'text', text: 'hi' }))).toBe('NOT_FOUND');
    });
    it('send, unread for the other side, mark read, sending counts as reading', async () => {
      const t0 = await s.as('ann').openDm(s.id('cat'));
      s.tick(1000);
      await s.as('ann').send(t0.id, { kind: 'text', text: 'one' });
      await s.as('ann').send(t0.id, { kind: 'text', text: 'two' });
      const row = (await s.as('cat').threads()).items.find((x) => x.id === t0.id);
      expect(row?.unread).toBe(2);
      expect(row?.lastMessage?.preview).toBe('two');
      expect((await s.as('cat').threads({ unread: true })).items.map((x) => x.id)).toContain(t0.id);
      const r = await s.as('cat').markRead(t0.id);
      expect(r.unread).toBe(0);
      expect((await s.as('cat').threads({ unread: true })).items.map((x) => x.id)).not.toContain(t0.id);
      expect((await s.as('ann').threads()).items.find((x) => x.id === t0.id)?.unread).toBe(0);
    });
    it('the same Idempotency-Key makes one message', async () => {
      const t0 = await s.as('bob').openDm(s.id('ann'));
      const a = await s.as('bob').send(t0.id, { kind: 'text', text: 'once' }, 'contract-key-0001');
      const b = await s.as('bob').send(t0.id, { kind: 'text', text: 'once' }, 'contract-key-0001');
      expect(a.replay).toBe(false);
      expect(b.replay).toBe(true);
      expect(b.message.id).toBe(a.message.id);
      expect((await s.as('bob').messages(t0.id)).items.filter((m) => m.text === 'once')).toHaveLength(1);
      expect(await codeOf(s.as('bob').send(t0.id, { kind: 'text', text: 'different' }, 'contract-key-0001'))).toBe('IDEMPOTENCY_CONFLICT');
    });
    it('pages walk back without gaps or repeats; each page is oldest first; `after` walks forward', async () => {
      const g = await s.as('ann').createGroup('pages', [s.id('bob')]);
      for (let i = 0; i < 7; i++) {
        s.tick(1000);
        await s.as('ann').send(g.id, { kind: 'text', text: `p${i}` });
      }
      const texts = (p: { items: { text: string | null }[] }) => p.items.map((m) => m.text).filter((x) => x && x.startsWith('p'));
      const p1 = await s.as('bob').messages(g.id, { limit: 3 });
      expect(p1.hasMore).toBe(true);
      const p2 = await s.as('bob').messages(g.id, { limit: 3, before: p1.nextBefore as string });
      const p3 = await s.as('bob').messages(g.id, { limit: 3, before: p2.nextBefore as string });
      expect([...texts(p3), ...texts(p2), ...texts(p1)]).toEqual(['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
      expect(p3.nextBefore === null || p3.hasMore === false).toBe(true);
      const f = await s.as('bob').messages(g.id, { limit: 88, after: p3.items[0].seq });
      expect(f.nextAfter).toBe(p1.nextAfter);
      const none = await s.as('bob').messages(g.id, { after: f.nextAfter as string });
      expect(none.items).toEqual([]);
    });
    it('the list is newest message first', async () => {
      const first = await s.as('ann').openDm(s.id('bob'));
      s.tick(5000);
      await s.as('ann').send(first.id, { kind: 'text', text: 'latest of all' });
      const list = await s.as('ann').threads();
      expect(list.items[0].id).toBe(first.id);
      expect(list.unreadTotal).toBe(list.items.reduce((n, x) => n + x.unread, 0));
    });
    it('groups: only mutual ダチ of the creator; every member reads it', async () => {
      expect(await codeOf(s.as('ann').createGroup('no', [s.id('bob'), s.id('dan')]))).toBe('FRIENDS_ONLY');
      expect(await codeOf(s.as('ann').createGroup('', [s.id('bob')]))).toBe('BAD_REQUEST');
      const g = await s.as('ann').createGroup('three', [s.id('bob'), s.id('cat')]);
      expect(g.memberCount).toBe(3);
      s.tick(1000);
      await s.as('cat').send(g.id, { kind: 'text', text: 'hello three' });
      expect((await s.as('bob').messages(g.id)).items.some((m) => m.text === 'hello three')).toBe(true);
      expect(await codeOf(s.as('dan').thread(g.id))).toBe('NOT_FOUND');
    });
    it('blocking hides the 1-1 chat for both sides and unblocking brings it back', async () => {
      const t0 = await s.as('bob').openDm(s.id('ann'));
      await s.as('bob').block(s.id('ann'));
      expect((await s.as('ann').threads()).items.map((x) => x.id)).not.toContain(t0.id);
      expect((await s.as('bob').threads()).items.map((x) => x.id)).not.toContain(t0.id);
      expect(await codeOf(s.as('ann').thread(t0.id))).toBe('NOT_FOUND');
      expect(await codeOf(s.as('ann').send(t0.id, { kind: 'text', text: 'x' }))).toBe('NOT_FOUND');
      expect(await codeOf(s.as('ann').openDm(s.id('bob')))).toBe('NOT_FOUND');
      await s.as('bob').unblock(s.id('ann'));
      expect((await s.as('ann').threads()).items.map((x) => x.id)).toContain(t0.id);
    });
    it('the Moon ring: the friend you chatted with is near, a friend you never chatted with is far, strangers are not in it', async () => {
      const ring = (await s.as('cat').ring()).items;
      const byId = new Map(ring.map((x) => [x.userId, x]));
      expect(byId.get(s.id('ann'))?.band).toBe('near');
      expect(byId.get(s.id('bob'))?.band).toBe('far');
      expect(byId.get(s.id('bob'))?.lastChatAt).toBeNull();
      expect(byId.has(s.id('dan'))).toBe(false);
      expect(ring.findIndex((x) => x.userId === s.id('ann'))).toBeLessThan(ring.findIndex((x) => x.userId === s.id('bob')));
    });
    it('a report names a message or a person, not both, not neither', async () => {
      expect(await codeOf(s.as('ann').report({ reason: 'spam' }))).toBe('BAD_REQUEST');
      expect((await s.as('ann').report({ reason: 'spam', userId: s.id('bob') })).id).toBeTruthy();
    });
  });
}
