import { DACHI_CARD_PENDING_MAX, DACHI_CARD_REFUSE_DAYS, DACHI_CARD_REQUESTS_PER_DAY, oboloCardOpen, oboloCardTokenOf } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { MemoryKv } from '../infra/kv';
import { askDecision, OboloCardService, type CardRequest } from './obolo-card.service';

type Row = { id: string; ownerId: string; requesterId: string; state: 'pending' | 'refused'; createdAt: Date; answeredAt: Date | null };

/** the service on an in-memory world: people, tokens, follows, blocks, requests */
function world() {
  const people = new Map<string, { journeyDay: number; dachiAt: Date | null; cardToken: string | null }>();
  const follows = new Set<string>();
  const blocks = new Set<string>();
  const rows: Row[] = [];
  const pushes: string[] = [];
  let n = 0;
  const comms = { block: async (a: string, b: string) => void blocks.add(`${a}>${b}`) };
  const push = { notify: async (to: string) => void pushes.push(to) };
  const s = new OboloCardService({} as never, new MemoryKv(), push as never, comms as never);
  const o = s as unknown as Record<string, unknown>;
  o.person = async (id: string) => {
    const p = people.get(id);
    return p ? { id, displayName: id.toUpperCase(), pic: null, icon: null, ...p } : null;
  };
  o.ownerOf = async (t: string) => [...people].find(([, p]) => p.cardToken === t)?.[0] ?? null;
  o.setToken = async (id: string, t: string) => void (people.get(id)!.cardToken = t);
  o.blocked = async (a: string, b: string) => blocks.has(`${a}>${b}`) || blocks.has(`${b}>${a}`);
  o.areDachi = async (a: string, b: string) => follows.has(`${a}>${b}`) && follows.has(`${b}>${a}`);
  o.request = async (owner: string, req: string): Promise<CardRequest | null> => rows.find((r) => r.ownerId === owner && r.requesterId === req) ?? null;
  o.pendingCount = async (owner: string) => rows.filter((r) => r.ownerId === owner && r.state === 'pending').length;
  o.putRequest = async (ownerId: string, requesterId: string) => {
    const r = rows.find((x) => x.ownerId === ownerId && x.requesterId === requesterId);
    if (r) Object.assign(r, { state: 'pending', createdAt: new Date(), answeredAt: null });
    else rows.push({ id: `00000000-0000-0000-0000-${String(++n).padStart(12, '0')}`, ownerId, requesterId, state: 'pending', createdAt: new Date(), answeredAt: null });
  };
  o.pendingFor = async (owner: string) => rows.filter((r) => r.ownerId === owner && r.state === 'pending');
  o.requestById = async (owner: string, id: string) => rows.find((r) => r.id === id && r.ownerId === owner) ?? null;
  o.refuseRow = async (id: string) => void Object.assign(rows.find((r) => r.id === id)!, { state: 'refused', answeredAt: new Date() });
  o.dropRow = async (id: string) => void rows.splice(rows.findIndex((r) => r.id === id), 1);
  o.makeDachi = async (a: string, b: string) => {
    follows.add(`${a}>${b}`).add(`${b}>${a}`);
    for (let i = rows.length - 1; i >= 0; i--) if ([a, b].includes(rows[i].ownerId) && [a, b].includes(rows[i].requesterId)) rows.splice(i, 1);
  };
  const add = (id: string, journeyDay = 4, dachiAt: Date | null = new Date()) => people.set(id, { journeyDay, dachiAt, cardToken: null });
  return { s, add, rows, follows, blocks, pushes, people };
}

describe('オボロカード (client 2026-11-29)', () => {
  it('one permanent card: the same token until 〔カードを作り直す〕, which closes the old one at once', async () => {
    const w = world();
    w.add('a');
    w.add('b');
    const t1 = (await w.s.mine('a')).token;
    expect((await w.s.mine('a')).token).toBe(t1);
    expect((await w.s.peek('b', t1)).state).toBe('open');
    const t2 = (await w.s.renew('a')).token;
    expect(t2).not.toBe(t1);
    await expect(w.s.peek('b', t1)).rejects.toThrow();
    expect((await w.s.peek('b', t2)).owner.id).toBe('a');
    expect((await w.s.peek('a', t2)).state).toBe('mine');
  });

  it('opens on day 3 once the inviter is a dachi (the ダチ talk open), and anyway from day 4', async () => {
    expect(oboloCardOpen({ journeyDay: 2, dachiAt: 'x' })).toBe(false);
    expect(oboloCardOpen({ journeyDay: 3, dachiAt: null })).toBe(false);
    expect(oboloCardOpen({ journeyDay: 3, dachiAt: 'x' })).toBe(true);
    expect(oboloCardOpen({ journeyDay: 12, dachiAt: null })).toBe(true);
    const w = world();
    w.add('a', 3, null);
    await expect(w.s.mine('a')).rejects.toThrow();
  });

  it('a request does nothing until the owner presses 〔ダチになる〕 too', async () => {
    const w = world();
    w.add('a');
    w.add('b');
    const { token } = await w.s.mine('a');
    expect((await w.s.ask('b', token)).state).toBe('sent');
    expect((await w.s.ask('b', token)).state).toBe('sent');
    expect(w.rows).toHaveLength(1);
    expect(w.follows.size).toBe(0);
    expect(w.pushes).toEqual(['a']);
    const asks = await w.s.asks('a');
    expect(asks.map((x) => x.who.displayName)).toEqual(['B']);
    // only the owner answers
    await expect(w.s.yes('b', asks[0].id)).rejects.toThrow();
    expect((await w.s.yes('a', asks[0].id)).id).toBe('b');
    expect(w.follows).toEqual(new Set(['a>b', 'b>a']));
    expect((await w.s.peek('b', token)).state).toBe('dachi');
    expect(await w.s.asks('a')).toEqual([]);
  });

  it('〔ことわる〕: not again for a while; a block closes the card for them', async () => {
    const w = world();
    w.add('a');
    w.add('b');
    w.add('c');
    const { token } = await w.s.mine('a');
    await w.s.ask('b', token);
    await w.s.no('a', (await w.s.asks('a'))[0].id);
    expect((await w.s.ask('b', token)).state).toBe('later');
    expect(w.rows[0].state).toBe('refused');
    // after DACHI_CARD_REFUSE_DAYS it can be asked again
    w.rows[0].answeredAt = new Date(Date.now() - (DACHI_CARD_REFUSE_DAYS + 1) * 86_400_000);
    expect((await w.s.ask('b', token)).state).toBe('sent');
    await w.s.ask('c', token);
    await w.s.block('a', (await w.s.asks('a')).find((x) => x.who.id === 'c')!.id);
    expect(w.blocks.has('a>c')).toBe(true);
    await expect(w.s.peek('c', token)).rejects.toThrow();
    await expect(w.s.ask('c', token)).rejects.toThrow();
  });

  it('limits: pending per owner, requests a day per person', async () => {
    expect(askDecision({ mine: false, dachi: false, blocked: false, existing: null, pending: DACHI_CARD_PENDING_MAX, now: Date.now() })).toBe('full');
    expect(askDecision({ mine: false, dachi: false, blocked: true, existing: null, pending: 0, now: Date.now() })).toBe('gone');
    const w = world();
    w.add('r');
    const tokens: string[] = [];
    for (let i = 0; i <= DACHI_CARD_REQUESTS_PER_DAY; i++) {
      w.add(`o${i}`);
      tokens.push((await w.s.mine(`o${i}`)).token);
    }
    for (let i = 0; i < DACHI_CARD_REQUESTS_PER_DAY; i++) await w.s.ask('r', tokens[i]);
    await expect(w.s.ask('r', tokens[DACHI_CARD_REQUESTS_PER_DAY])).rejects.toThrow();
  });

  it('the token back from what a camera read; nothing that is not well formed is looked up', async () => {
    expect(oboloCardTokenOf('https://obolo.example/dachi/AbCdEfGhIjKlMnOpQrStUvWx')).toBe('AbCdEfGhIjKlMnOpQrStUvWx');
    expect(oboloCardTokenOf('AbCdEfGhIjKlMnOpQrStUvWx')).toBe('AbCdEfGhIjKlMnOpQrStUvWx');
    expect(oboloCardTokenOf('https://example.com/other')).toBeNull();
    const w = world();
    w.add('b');
    await expect(w.s.peek('b', '../x')).rejects.toThrow();
  });
});
