import { VOICE_FIX_AI_DAILY_CAP } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { MemoryKv } from '../infra/kv';
import { VOICE_FIX_CAP_WORDS, VOICE_FIX_KEY, VoiceFixService } from './voice-fix.service';

const code = (e: unknown) => (e as { getResponse?: () => { error?: { code?: string; message?: string } } }).getResponse?.().error ?? null;
const U = 'a0000000-0000-4000-8000-000000000001';

/** the service with the member's onboarding_json and the model replaced */
function world(answer: string | Error = '{"c":["コロリン","ころりん"]}') {
  const json = new Map<string, Record<string, string>>();
  const asked: { system: string; text: string }[] = [];
  const llm = {
    name: 'haiku',
    chat: async (req: { system: string; history: { text: string }[] }) => {
      asked.push({ system: req.system, text: req.history[0].text });
      if (answer instanceof Error) throw answer;
      return answer;
    },
  };
  const kv = new MemoryKv();
  const s = new VoiceFixService({} as never, kv, llm as never);
  const x = s as unknown as Record<string, unknown>;
  x.kept = async (u: string) => json.get(u) ?? {};
  x.keep = async (u: string, k: string, v: string) => void json.set(u, { ...(json.get(u) ?? {}), [k]: v });
  return { s, json, asked, kv };
}

describe('the mic mendings kept per member (client 2026-12-10)', () => {
  it('saves and merges with what is kept (the later choice wins)', async () => {
    const w = world();
    await w.s.save(U, [{ from: '転りん', to: 'コロリン', n: 1, at: 10 }]);
    const r = await w.s.save(U, [{ from: '転りん', to: 'コロちゃん', n: 1, at: 20 }, { from: '橋', to: '箸', n: 2, at: 5 }]);
    expect(r.pairs.find((p) => p.from === '転りん')?.to).toBe('コロちゃん');
    expect(r.pairs).toHaveLength(2);
    expect(JSON.parse(w.json.get(U)![VOICE_FIX_KEY])).toHaveLength(2);
    expect((await w.s.pairs(U)).pairs).toHaveLength(2);
  });
  it('a broken stored value reads as nothing kept', async () => {
    const w = world();
    w.json.set(U, { [VOICE_FIX_KEY]: '{oops' });
    expect(await w.s.pairs(U)).toEqual({ pairs: [] });
  });
});

describe('AI mending only when asked', () => {
  it('more candidates for a word: cleaned, no repeats, never the word itself', async () => {
    const w = world('{"c":["コロリン","転りん","コロリン","ころりん"]}');
    const r = await w.s.ai(U, { mode: 'word', text: '転りんに会う', word: '転りん' });
    expect(r).toEqual({ mode: 'word', candidates: ['コロリン', 'ころりん'], left: VOICE_FIX_AI_DAILY_CAP - 1 });
    expect(w.asked[0].text).toContain('単語: 転りん');
  });
  it('a sentence mended; a rewrite far from it is not taken', async () => {
    expect((await world('{"t":"コロリンに会う"}').s.ai(U, { mode: 'sentence', text: '転りんに会う' })).mode === 'sentence').toBe(true);
    const long = await world(`{"t":"${'あ'.repeat(80)}"}`).s.ai(U, { mode: 'sentence', text: '転りんに会う' });
    expect(long).toMatchObject({ text: '転りんに会う' });
  });
  it(`stops calmly past ${VOICE_FIX_AI_DAILY_CAP} a day`, async () => {
    const w = world();
    for (let i = 0; i < VOICE_FIX_AI_DAILY_CAP; i++) await w.s.countToday(U);
    const e = await w.s.countToday(U).catch((x: unknown) => x);
    expect(code(e)).toEqual({ code: 'VOICE_FIX_CAP', message: VOICE_FIX_CAP_WORDS });
    // another day starts again
    await expect(w.s.countToday(U, new Date(Date.now() + 36 * 3600_000))).resolves.toBe(VOICE_FIX_AI_DAILY_CAP - 1);
  });
  it('a failed model call is a calm 503, the words never in the error', async () => {
    const e = await world(new Error('boom 転りん')).s.ai(U, { mode: 'sentence', text: '転りんに会う' }).catch((x: unknown) => x);
    expect(code(e)?.code).toBe('AI_FAILED');
    expect(JSON.stringify(code(e))).not.toContain('転りん');
  });
});
