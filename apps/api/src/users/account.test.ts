import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { AuthGuard } from '../auth/auth.guard';
import { DeleteAccountBody } from './account.controller';
import { AccountService, DELETE_PLAN, deletedKey, scrubbedUser } from './account.service';

function kvOf() {
  const m = new Map<string, string>();
  return {
    m,
    kv: {
      get: async (k: string) => m.get(k) ?? null,
      set: async (k: string, v: string) => void m.set(k, v),
      incr: async () => 1,
      del: async (k: string) => void m.delete(k),
    } as never,
  };
}

function serviceOf(opts: { cancel?: () => Promise<{ cancelled: boolean }>; exists?: boolean } = {}) {
  const order: string[] = [];
  const { m, kv } = kvOf();
  const db = {
    write: {
      select: () => ({ from: () => ({ where: async () => (opts.exists === false ? [] : [{ id: 'u1', deletedAt: null }]) }) }),
    },
  };
  const billing = { cancelForDeletion: opts.cancel ?? (async () => (order.push('cancel'), { cancelled: true })) };
  const media = { removeAllOf: async () => (order.push('files'), 7) };
  const s = new AccountService(db as never, kv, { SESSION_TTL_DAYS: 30 } as never, billing as never, media as never);
  Object.assign(s, { removeRows: async () => (order.push('rows'), 42) });
  return { s, order, m };
}

describe('アカウントをけす (client 2026-12-09)', () => {
  it('cancels the subscription first, then rows, files, and refuses old sessions', async () => {
    const { s, order, m } = serviceOf();
    const r = await s.deleteAccount('u1');
    expect(order).toEqual(['cancel', 'rows', 'files']);
    expect(r).toEqual({ deleted: true, rows: 42, files: 7, subscriptionCancelled: true });
    expect(m.get(deletedKey('u1'))).toBe('1');
  });

  it('a Stripe failure stops before anything is deleted', async () => {
    const { s, order } = serviceOf({ cancel: async () => Promise.reject(new Error('stripe down')) });
    await expect(s.deleteAccount('u1')).rejects.toThrow('stripe down');
    expect(order).toEqual([]);
  });

  it('an already deleted / missing account is not found', async () => {
    const { s } = serviceOf({ exists: false });
    await expect(s.deleteAccount('u1')).rejects.toMatchObject({ response: { error: { code: 'NOT_FOUND' } } });
  });

  it('the plan covers the talks, rooms, messages both ways and the social links both sides', () => {
    const names = DELETE_PLAN.map((p) => p.name);
    for (const t of ['bati_talk_messages', 'bati_rooms', 'dachi_messages', 'dm_messages', 'follows', 'user_blocks', 'dachi_group_members', 'push_subscriptions'])
      expect(names).toContain(t);
    expect(DELETE_PLAN.find((p) => p.name === 'dachi_messages')!.cols).toHaveLength(3);
    expect(DELETE_PLAN.find((p) => p.name === 'follows')!.cols).toHaveLength(2);
    // money records stay (kept by law, anonymised through the emptied member row)
    for (const t of ['mana_ledger', 'payments', 'earnings_ledger', 'wallets']) expect(names).not.toContain(t);
  });

  it('the kept member row says nothing about who they were', () => {
    const u = scrubbedUser('0f8c2a1e-1111-2222-3333-444455556666', new Date('2026-12-10'));
    expect(u.email).toMatch(/@deleted\.obolo\.invalid$/);
    expect(u.displayName).toBe('（退会したメンバー）');
    expect(u.birthdate).toBeNull();
    expect(u.lookJson).toBeNull();
    expect(u.voiceSelfUrl).toBeNull();
    expect(u.onboardingJson).toEqual({});
    expect(u.deletedAt).toBeInstanceOf(Date);
  });

  it('the second step needs the word', () => {
    expect(DeleteAccountBody.safeParse({ confirm: 'けす' }).success).toBe(true);
    expect(DeleteAccountBody.safeParse({ confirm: 'yes' }).success).toBe(false);
    expect(DeleteAccountBody.safeParse({}).success).toBe(false);
  });

  it("the guard refuses a deleted member's old session", async () => {
    const { m, kv } = kvOf();
    m.set('sess:' + 'a'.repeat(40), 'u1');
    m.set(deletedKey('u1'), '1');
    const ctx = { switchToHttp: () => ({ getRequest: () => ({ headers: { authorization: 'Bearer ' + 'a'.repeat(40) }, method: 'GET', path: '/me' }) }) };
    await expect(new AuthGuard(kv).canActivate(ctx as never)).rejects.toMatchObject({ response: { error: { code: 'ACCOUNT_DELETED' } } });
  });
});
