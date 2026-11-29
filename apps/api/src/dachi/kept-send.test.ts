import { keptSendable, SendDachiMessageBody, type DachiWorkCardView, type PlanetWorkKind } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { PlanetWorksService } from '../planets/planet-works.service';
import { DachiVoiceService } from './dachi-voice.service';

/**
 * M-R360 〔Bluenaから送る〕: a work someone else made, kept in your Bluena (〔Bluenaにしまう〕 on a planet), goes to a ダチ
 * as a card — built by the server from the work's store, only while you keep it, and only to a ダチ who may see it by its
 * scope (planet-scope works of others; dachi-scope ones when the ダチ is the maker's ダチ too; the maker); blocks excluded.
 */
const code = (e: unknown) => ((e as { getResponse?: () => { error?: { code?: string } } }).getResponse?.().error?.code ?? null);
const W1 = '11111111-1111-4111-8111-111111111111';
const W2 = '22222222-2222-4222-8222-222222222222';
type Scope = 'planet' | 'dachi' | 'mine';

/** the works' service with its stores replaced: who made what with which scope, who keeps what, who is whose ダチ */
function works(o: { works: Record<string, { owner: string; scope: Scope }>; saved: Record<string, string[]>; dachi?: [string, string][]; blocked?: [string, string][] }) {
  const savedRows = (u: string) => (o.saved[u] ?? []).map((id, i) => ({ kind: 'saturn_post' as PlanetWorkKind, id, savedAt: new Date(2026, 10, 29, 12, i).toISOString() }));
  const db = {
    read: {
      // keptCard's "do you keep it" lookup (bluena_saves): answered from the last ids it was asked about
      select: () => ({ from: () => ({ where: () => ({ limit: async () => (pending && (o.saved[pending.user] ?? []).includes(pending.id) ? [{ x: pending.id }] : []) }) }) }),
    },
  };
  let pending: { user: string; id: string } | null = null;
  const s = new PlanetWorksService(db as never, {} as never);
  const x = s as unknown as Record<string, unknown>;
  const pair = (l: [string, string][] | undefined, a: string, b: string) => !!l?.some(([p, q]) => (p === a && q === b) || (p === b && q === a));
  x.canSee = async (viewer: string, _k: PlanetWorkKind, id: string) => {
    const w = o.works[id];
    if (!w) return false;
    if (viewer === w.owner) return true;
    if (pair(o.blocked, viewer, w.owner)) return false;
    return w.scope === 'planet' || (w.scope === 'dachi' && pair(o.dachi, viewer, w.owner));
  };
  x.workCard = async (kind: PlanetWorkKind, id: string) =>
    o.works[id] ? { ownerId: o.works[id].owner, card: { kind: 'kororin', title: '', text: `うた ${id.slice(0, 2)}`, url: `https://cdn/${id}.mp3`, refId: id, by: o.works[id].owner, kept: { kind, id } } satisfies DachiWorkCardView } : null;
  x.saved = async (u: string) => savedRows(u);
  const keptCard = s.keptCard.bind(s);
  x.keptCard = async (sender: string, to: string, ref: { kind: PlanetWorkKind; id: string }) => {
    pending = { user: sender, id: ref.id };
    return keptCard(sender, to, ref);
  };
  return s;
}

describe('〔Bluenaから送る〕 (M-R360)', () => {
  it('the rule: kept, still seen by the sender, and seen by the ダチ', () => {
    expect(keptSendable({ saved: true, senderSees: true, recipientSees: true })).toBe(true);
    expect(keptSendable({ saved: false, senderSees: true, recipientSees: true })).toBe(false);
    expect(keptSendable({ saved: true, senderSees: false, recipientSees: true })).toBe(false);
    expect(keptSendable({ saved: true, senderSees: true, recipientSees: false })).toBe(false);
  });

  it('the body takes a kept work by kind and id only (no card, no maker from the client)', () => {
    expect(SendDachiMessageBody.safeParse({ kept: { kind: 'saturn_post', id: W1 } }).success).toBe(true);
    expect(SendDachiMessageBody.safeParse({ kept: { kind: 'nope', id: W1 } }).success).toBe(false);
    expect(SendDachiMessageBody.safeParse({ kept: { kind: 'saturn_post', id: 'x' } }).success).toBe(false);
    // a card sent as an own work never carries a maker's name or a kept work
    const own = SendDachiMessageBody.parse({ work: { kind: 'art', title: 't', by: 'someone', kept: { kind: 'book', id: W1 } } });
    expect('work' in own && (own.work as Record<string, unknown>).by).toBeUndefined();
    expect('work' in own && (own.work as Record<string, unknown>).kept).toBeUndefined();
  });

  it("a planet-scope work of someone else goes to any ダチ; a dachi-scope one only to the maker's ダチ (or the maker)", async () => {
    const s = works({ works: { [W1]: { owner: 'maker', scope: 'planet' }, [W2]: { owner: 'maker', scope: 'dachi' } }, saved: { me: [W1, W2] }, dachi: [['me', 'maker'], ['me', 'friend'], ['maker', 'pal']] });
    expect((await s.keptCard('me', 'friend', { kind: 'saturn_post', id: W1 })).kept).toEqual({ kind: 'saturn_post', id: W1 });
    await expect(s.keptCard('me', 'friend', { kind: 'saturn_post', id: W2 })).rejects.toSatisfy((e) => code(e) === 'NOT_FOUND');
    // the friend is also the maker's ダチ: they may see it
    const s2 = works({ works: { [W2]: { owner: 'maker', scope: 'dachi' } }, saved: { me: [W2] }, dachi: [['me', 'maker'], ['me', 'pal'], ['maker', 'pal']] });
    expect((await s2.keptCard('me', 'pal', { kind: 'saturn_post', id: W2 })).refId).toBe(W2);
    // the maker themself
    expect((await s2.keptCard('me', 'maker', { kind: 'saturn_post', id: W2 })).refId).toBe(W2);
  });

  it('not kept, a blocked maker, or a mine-scope work: refused; the picker shows what may go, dimmed what may not', async () => {
    const s = works({
      works: { [W1]: { owner: 'maker', scope: 'planet' }, [W2]: { owner: 'other', scope: 'planet' } },
      saved: { me: [W1, W2] },
      dachi: [['me', 'friend']],
      blocked: [['friend', 'other']],
    });
    await expect(s.keptCard('me', 'friend', { kind: 'saturn_post', id: W2 })).rejects.toSatisfy((e) => code(e) === 'NOT_FOUND');
    await expect(works({ works: { [W1]: { owner: 'maker', scope: 'planet' } }, saved: {} }).keptCard('me', 'friend', { kind: 'saturn_post', id: W1 })).rejects.toSatisfy((e) => code(e) === 'NOT_FOUND');
    await expect(works({ works: { [W1]: { owner: 'maker', scope: 'mine' } }, saved: { me: [W1] } }).keptCard('me', 'friend', { kind: 'saturn_post', id: W1 })).rejects.toSatisfy((e) => code(e) === 'NOT_FOUND');
    const rows = await s.sendable('me', 'friend');
    expect(rows.map((r) => [r.id, r.ok])).toEqual([
      [W1, true],
      [W2, false],
    ]);
  });

  it('the ダチ thread sends the card the server built (to a ダチ only; never to a character)', async () => {
    const card: DachiWorkCardView = { kind: 'kororin', title: '', text: 'やあ', refId: W1, by: 'maker', kept: { kind: 'saturn_post', id: W1 } };
    const asked: unknown[] = [];
    const planetWorks = { keptCard: async (...a: unknown[]) => (asked.push(a), card), sendable: async () => [] };
    const rows: Record<string, unknown>[] = [];
    const s = new DachiVoiceService({} as never, { list: async () => [] } as never, {} as never, { notify: async () => undefined } as never, undefined, undefined, undefined, undefined, planetWorks as never);
    const x = s as unknown as Record<string, unknown>;
    x.journey = async () => ({ displayName: 'me', dachiAt: new Date() });
    x.areDachi = async (a: string, b: string) => a === 'a1111111-1111-4111-8111-111111111111' && b === 'b2222222-2222-4222-8222-222222222222';
    x.insertMessage = async (r: Record<string, unknown>) => {
      const m = { ...r, id: `m${rows.length}`, createdAt: new Date() };
      rows.push(m);
      return m;
    };
    const v = await s.send('a1111111-1111-4111-8111-111111111111', 'b2222222-2222-4222-8222-222222222222', { kept: { kind: 'saturn_post', id: W1 } });
    expect(v.kind).toBe('work');
    expect(v.work).toMatchObject({ by: 'maker', kept: { kind: 'saturn_post', id: W1 } });
    expect(asked).toEqual([['a1111111-1111-4111-8111-111111111111', 'b2222222-2222-4222-8222-222222222222', { kind: 'saturn_post', id: W1 }]]);
    await expect(s.send('a1111111-1111-4111-8111-111111111111', 'kimorin', { kept: { kind: 'saturn_post', id: W1 } })).rejects.toSatisfy((e) => code(e) === 'NOT_FOUND');
    await expect(s.send('a1111111-1111-4111-8111-111111111111', 'c3333333-3333-4333-8333-333333333333', { kept: { kind: 'saturn_post', id: W1 } })).rejects.toSatisfy((e) => code(e) === 'NOT_DACHI');
  });
});
