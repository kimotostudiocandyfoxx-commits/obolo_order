import { describe, expect, it } from 'vitest';
import { callOfJson, ClaudeAssistBrain, LlmAssistBrain, type AssistBrain } from '@obolo/ai';
import { BatiAssistBody } from '@obolo/shared';
import { AssistService, assistBrainOf } from './assist.service';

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

  it('client 2026-12-07: Gemini (the ordinary chain) is the model — Claude only when asked for by name, with its key', () => {
    const llm = { name: 'gemini', chat: async () => '' } as never;
    expect(assistBrainOf({ ANTHROPIC_API_KEY: 'k', ANTHROPIC_MODEL: undefined, BATI_ASSIST_MODEL: 'gemini' }, llm)).toBeInstanceOf(LlmAssistBrain);
    // client 2026-12-08: without BATI_ASSIST_MODEL the ears follow Bati's model (Haiku), here on the Anthropic key
    expect(assistBrainOf({ ANTHROPIC_API_KEY: 'k', ANTHROPIC_MODEL: undefined }, llm)).toBeInstanceOf(ClaudeAssistBrain);
    expect(assistBrainOf({ ANTHROPIC_API_KEY: undefined, ANTHROPIC_MODEL: undefined, LOOK_RUNWARE_KEY: 'rw' }, llm)).toBeInstanceOf(ClaudeAssistBrain);
    expect(assistBrainOf({ ANTHROPIC_API_KEY: undefined, ANTHROPIC_MODEL: undefined, LOOK_RUNWARE_KEY: 'rw', BATI_BRAIN: 'gemini' }, llm)).toBeInstanceOf(LlmAssistBrain);
    expect(assistBrainOf({ ANTHROPIC_API_KEY: undefined, ANTHROPIC_MODEL: undefined, LOOK_RUNWARE_KEY: 'rw', BATI_ASSIST_MODEL: 'gemini' }, llm)).toBeInstanceOf(LlmAssistBrain);
    expect(assistBrainOf({ ANTHROPIC_API_KEY: undefined, ANTHROPIC_MODEL: undefined }, llm)).toBeInstanceOf(LlmAssistBrain);
    expect(assistBrainOf({ ANTHROPIC_API_KEY: 'k', ANTHROPIC_MODEL: undefined, BATI_ASSIST_MODEL: 'claude' }, llm)).toBeInstanceOf(ClaudeAssistBrain);
    expect(assistBrainOf({ ANTHROPIC_API_KEY: undefined, ANTHROPIC_MODEL: undefined, BATI_ASSIST_MODEL: 'claude' }, llm)).toBeInstanceOf(LlmAssistBrain);
  });

  it('client 2026-12-07: someone named who is not on the screen is found among the member\'s dachi and 推し', async () => {
    const sqls: string[] = [];
    const db = {
      read: {
        select: () => ({ from: () => ({ where: async () => [{ id: 'u1', email: 'member@example.com', displayName: 'ミナト' }] }) }),
        execute: async (q: { queryChunks?: unknown[] }) => (sqls.push(JSON.stringify(q.queryChunks ?? '')), { rows: [{ id: 'u-hana', name: 'はな', reading: 'ハナ', dachi: true }] }),
      },
    } as never;
    const s = new AssistService(cfg, kvOf(), db, brainOf({ name: 'go', input: { planet: 'pluto', place: 'person', person: 'はな' } }));
    expect((await s.assist('u1', body('はなの図書館'))).act).toEqual({ kind: 'go', planet: 'pluto', place: 'person', person: { id: 'u-hana', name: 'はな' } });
    // blocked either way, hidden, and the young rules are in the query
    expect(sqls.join(' ')).toMatch(/user_blocks/);
    expect(sqls.join(' ')).toMatch(/person_hides/);
    // a pick without a person never looks
    sqls.length = 0;
    await new AssistService(cfg, kvOf(), db, brainOf({ name: 'travel', input: {} })).assist('u1', body('どっか連れてって'));
    expect(sqls).toHaveLength(0);
  });

  it('client 2026-12-07: the three eval misses are our own rules now (no model call)', async () => {
    const calls: string[] = [];
    const s = new AssistService(cfg, kvOf(), dbOf(), brainOf(null, calls));
    expect((await s.assist('u1', body('ホーム'))).act.kind).toBe('ask');
    expect((await s.assist('u1', body('グッズ買いたい'))).act).toEqual({ kind: 'help', topic: 'goods_buy' });
    const whose = (await s.assist('u1', body('えっと…あの…水星の…島…'))).act;
    expect(whose.kind === 'ask' && whose.choices.map((c) => c.label)).toEqual(['じぶんの島', 'MIKIE⭐︎DRILLの島', 'ほかの人の島（名前で言ってね）']);
    expect(calls).toHaveLength(0);
  });
});

describe('AssistService in a talk (client 2026-12-10: バティはチャットでも)', () => {
  const can = ['volume', 'gag', 'drama', 'cancel', 'say', 'translate', 'send_work', 'react', 'bgm', 'keyboard', 'open_chat'];
  const talkBody = (text: string, said: { mine?: string; theirs?: string } = {}) =>
    BatiAssistBody.parse({ text, here: { planet: 'moon', show: { kind: 'chat', label: 'ゆうととの会話', can, said } }, people: [] });
  const llmOf = (out: string, seen: string[] = []) => ({ name: 'gemini', chat: async (r: { history: { text: string }[] }) => (seen.push(r.history[0].text), out) }) as never;

  it('words are asked first: 送る / やめる', async () => {
    const r = await new AssistService(cfg, kvOf(), dbOf(), null).assist('u1', talkBody('おつかれって送って'));
    expect(r.say).toBe('「おつかれ」\nこれで送る？');
    expect(r.act).toEqual({ kind: 'ask', choices: [{ label: '送る', act: { kind: 'show', cmd: { do: 'say', text: 'おつかれ', ok: true } } }, { label: 'やめる', act: { kind: 'show', cmd: { do: 'cancel' } } }] });
  });

  it('「今言ったの英語にして送って」: the last line translated, asked first, counted once', async () => {
    const seen: string[] = [];
    const s = new AssistService(cfg, kvOf(), dbOf(), null, llmOf('See you tomorrow!', seen));
    const r = await s.assist('u1', talkBody('今言ったの英語にして送って', { mine: 'また明日ね' }));
    expect(seen).toEqual(['また明日ね']);
    expect(r.say).toBe('「See you tomorrow!」\nこれで送る？');
    expect(r.act.kind === 'ask' && r.act.choices[0].act).toEqual({ kind: 'show', cmd: { do: 'say', text: 'See you tomorrow!', ok: true } });
    expect(r.usedToday).toBe(1);
  });

  it("「これどういう意味？」: the other's line into Japanese, shown only", async () => {
    const s = new AssistService(cfg, kvOf(), dbOf(), null, llmOf('ありがとう！'));
    const r = await s.assist('u1', talkBody('これどういう意味？', { theirs: 'Thank you!' }));
    expect(r.act).toEqual({ kind: 'show', cmd: { do: 'translate', lang: 'ja', from: 'theirs', send: false, out: 'ありがとう！' } });
    expect(r.say).toBe('「ありがとう！」って意味だよ。');
  });

  it('nothing to translate, or no translator: a calm line', async () => {
    expect((await new AssistService(cfg, kvOf(), dbOf(), null, llmOf('x')).assist('u1', talkBody('これどういう意味？'))).say).toBe('まだ訳せる言葉が届いてないみたい。');
    expect((await new AssistService(cfg, kvOf(), dbOf(), null).assist('u1', talkBody('今の英語にして送って', { mine: 'やあ' }))).say).toBe('ごめん、うまく訳せなかった。もう一回言ってみて！');
  });

  it('the rest run on the phone as they are', async () => {
    const s = new AssistService(cfg, kvOf(), dbOf(), null);
    expect((await s.assist('u1', talkBody('BGM流して'))).act).toEqual({ kind: 'show', cmd: { do: 'bgm', on: true } });
    expect((await s.assist('u1', talkBody('あの曲送っといて'))).act).toEqual({ kind: 'show', cmd: { do: 'send_work', work: 'song' } });
    expect((await s.assist('u1', talkBody('今すぐ水星に行きたい'))).act).toMatchObject({ kind: 'go', planet: 'mercury' });
  });
});
