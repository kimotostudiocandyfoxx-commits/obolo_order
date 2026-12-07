import { describe, expect, it } from 'vitest';
import { callOfJson, LlmAssistBrain, type AssistBrain } from '@obolo/ai';
import { BatiAssistBody } from '@obolo/shared';
import { AssistService } from './assist.service';

const kvOf = () => {
  const m = new Map<string, number>();
  return { incr: async (k: string) => (m.set(k, (m.get(k) ?? 0) + 1), m.get(k)!), m } as never;
};
const dbOf = (email = 'member@example.com') =>
  ({ read: { select: () => ({ from: () => ({ where: async () => [{ id: 'u1', email, displayName: 'ミナト' }] }) }) } }) as never;
const cfg = { ANTHROPIC_API_KEY: undefined, TESTER_EMAILS: 'tester@example.com' } as never;
const brainOf = (call: { name: string; input: unknown } | null, calls: string[] = []): AssistBrain => ({
  pick: async (o) => (calls.push(o.text), { call, ms: 5 }),
});
const body = (text: string, extra: Record<string, unknown> = {}) =>
  BatiAssistBody.parse({ text, here: { planet: 'mars' }, people: [{ id: 'c-mikie', name: 'MIKIE⭐︎DRILL', rel: 'dachi' }], ...extra });

describe('AssistService (phase 1)', () => {
  it('our own rules answer without the model and without counting', async () => {
    const calls: string[] = [];
    const kv = kvOf();
    const s = new AssistService(cfg, kv, dbOf(), brainOf(null, calls));
    const r = await s.assist('u1', body('水星行きたい'));
    expect(r).toMatchObject({ act: { kind: 'go', planet: 'mercury', place: 'home' }, by: 'rule', quick: 'go', say: '水星に行くね！' });
    expect(calls).toHaveLength(0);
    expect((kv as unknown as { m: Map<string, number> }).m.size).toBe(0);
  });

  it("the model's pick is resolved against the people on screen; the line is ours", async () => {
    const s = new AssistService(cfg, kvOf(), dbOf(), brainOf({ name: 'go', input: { planet: 'mercury', place: 'person', person: '三木家ドリル' } }));
    const r = await s.assist('u1', body('水星の三木家ドリルの島'));
    expect(r.act).toEqual({ kind: 'go', planet: 'mercury', place: 'person', person: { id: 'c-mikie', name: 'MIKIE⭐︎DRILL' } });
    expect(r.say).toBe('MIKIE⭐︎DRILLの島に行くね！');
    expect(r.by).toBe('model');
  });

  it('a pick off the list never runs', async () => {
    const s = new AssistService(cfg, kvOf(), dbOf(), brainOf({ name: 'buy_mana', input: { amount: 999 } }));
    expect((await s.assist('u1', body('マナ買って'))).act).toEqual({ kind: 'cannot' });
  });

  it('a member stops at the daily limit; a tester does not', async () => {
    const kv = kvOf();
    const s = new AssistService(cfg, kv, dbOf(), brainOf({ name: 'travel', input: {} }));
    let last;
    for (let i = 0; i < 51; i++) last = await s.assist('u1', body('どっか連れてって'));
    expect(last).toMatchObject({ by: 'rest', quick: 'tired', dailyCap: 50 });
    const t = new AssistService(cfg, kvOf(), dbOf('tester@example.com'), brainOf({ name: 'travel', input: {} }));
    for (let i = 0; i < 51; i++) last = await t.assist('u1', body('どっか連れてって'));
    expect(last).toMatchObject({ by: 'model', act: { kind: 'travel' }, dailyCap: null });
  });

  it('no key: a calm "soon"; a model failure: ask again', async () => {
    expect((await new AssistService(cfg, kvOf(), dbOf(), null).assist('u1', body('どっか連れてって'))).act).toEqual({ kind: 'cannot', later: true });
    const bad: AssistBrain = { pick: async () => { throw new Error('down'); } };
    expect((await new AssistService(cfg, kvOf(), dbOf(), bad).assist('u1', body('どっか連れてって'))).act).toEqual({ kind: 'ask', choices: [] });
  });

  it('without the Claude key: the ordinary chain answers as JSON, checked the same way', async () => {
    expect(callOfJson('```json\n{"name":"go","input":{"planet":"mercury"}}\n```')).toEqual({ name: 'go', input: { planet: 'mercury' } });
    expect(callOfJson('no json')).toBeNull();
    const llm = { name: 'gemini', chat: async () => '{"name":"open_profile","input":{"person":"三木家ドリル"}}' } as never;
    const s = new AssistService(cfg, kvOf(), dbOf(), new LlmAssistBrain(llm));
    expect((await s.assist('u1', body('三木家ドリルのプロフ'))).act).toEqual({ kind: 'profile', person: { id: 'c-mikie', name: 'MIKIE⭐︎DRILL' } });
  });
});
