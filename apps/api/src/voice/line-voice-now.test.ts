import { describe, expect, it, vi } from 'vitest';
import type { NameLines } from '@obolo/shared';
import { lineVoices, users } from '../db/schema';
import { LineVoiceService } from './line-voice.service';

/** a test fixture: any line with {name} works (the story's own line is 「{name}、、、か。」) */
const NL: NameLines = {
  model: 'gemini-2.5-pro-preview-tts',
  tempo: 1.3,
  lines: {
    kname1: { who: 'OBOLON', text: '{name}、よく来たな。', spec: { voice: 'Gacrux', pitch: 0.7 }, brief: 'calm' },
    kneo01: { who: 'OBOLON', text: '{neo}、待ってた。', spec: { voice: 'Gacrux' }, brief: '' },
  },
};

function setup(o: { made?: { hash: string; url: string }[]; me?: { displayName: string; nameReading: string | null }; fail?: boolean } = {}) {
  const kvData = new Map<string, string>();
  const kv = {
    get: async (k: string) => kvData.get(k) ?? null,
    set: async (k: string, v: string) => void kvData.set(k, v),
    del: async (k: string) => void kvData.delete(k),
    incr: async (k: string) => {
      const n = Number(kvData.get(k) ?? 0) + 1;
      kvData.set(k, String(n));
      return n;
    },
    close: async () => {},
  };
  const inserted: { hash: string; url: string }[] = [];
  const db = {
    write: {
      select: () => ({
        from: (t: unknown) => ({ where: async () => (t === users ? (o.me ? [{ ...o.me, invitedBy: null, invitedByName: null }] : []) : t === lineVoices ? [...(o.made ?? []), ...inserted] : []) }),
      }),
      insert: () => ({ values: (v: { hash: string; url: string }) => ({ onConflictDoNothing: async () => void inserted.push(v) }) }),
    },
  };
  const queue = { register: vi.fn(), enqueue: vi.fn(async () => {}) };
  const media = { storeAudio: vi.fn(async () => ({ url: 'https://cdn/now.mp3', id: 'm1' })) };
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(NL))));
  const svc = new LineVoiceService({ GEMINI_API_KEY: 'x', NAME_LINES_URL: 'http://lines' } as never, kv as never, queue as never, db as never, media as never);
  const gemini = vi.fn(async (_p: { text: string; model: string }) => {
    if (o.fail) throw new Error('busy');
    return Buffer.from('mp3');
  });
  (svc as unknown as { gemini: typeof gemini }).gemini = gemini;
  return { svc, gemini, media, queue, inserted, kvData };
}

describe('M-R350: OBOLON says the name right after it is given (POST /voice/lines/now)', () => {
  it('voices the {name} line at once with the quicker model, keeps it under the background hash, returns the time', async () => {
    const w = setup({ me: { displayName: 'タロウ', nameReading: null } });
    const r = await w.svc.now('u1', { names: { name: 'タロウ' }, key: 'kname1' }, 'o');
    expect(r.url).toBe('https://cdn/now.mp3');
    expect(typeof r.ms).toBe('number');
    expect(w.gemini).toHaveBeenCalledTimes(1);
    expect(w.gemini.mock.calls[0][0]).toMatchObject({ who: 'OBOLON', text: 'タロウ、よく来たな。', model: 'gemini-2.5-flash-preview-tts' });
    // the background ask finds it (same hash) and queues nothing
    expect(await w.svc.get('u1', { names: { name: 'タロウ' }, keys: ['kname1'] }, 'o')).toEqual({ voices: { kname1: 'https://cdn/now.mp3' }, pending: 0 });
    expect(w.queue.enqueue).not.toHaveBeenCalled();
  });

  it('a name with kanji is read by its reading (the line as heard), and the stored line answers the next ask', async () => {
    const w = setup({ me: { displayName: '太郎', nameReading: 'タロウ' } });
    await w.svc.now('u1', { names: { name: '太郎' }, key: 'kname1' }, 'o');
    expect(w.gemini.mock.calls[0][0].text).toBe('タロウ、よく来たな。');
    await w.svc.now('u1', { names: { name: '太郎' }, key: 'kname1' }, 'o');
    expect(w.gemini).toHaveBeenCalledTimes(1);
  });

  it('only a line with {name}; a failure answers null and lets the background make it', async () => {
    const a = setup({ me: { displayName: 'タロウ', nameReading: null } });
    expect((await a.svc.now('u1', { names: { neo: 'ミルク' }, key: 'kneo01' }, 'o')).url).toBeNull();
    expect((await a.svc.now('u1', { names: {}, key: 'kname1' }, 'o')).url).toBeNull();
    const b = setup({ me: { displayName: 'タロウ', nameReading: null }, fail: true });
    expect((await b.svc.now('u1', { names: { name: 'タロウ' }, key: 'kname1' }, 'o')).url).toBeNull();
    expect((await b.svc.get('u1', { names: { name: 'タロウ' }, keys: ['kname1'] }, 'o')).pending).toBe(1);
    expect(b.queue.enqueue).toHaveBeenCalledTimes(1);
  });

  it('counts toward the day’s limit (DAILY)', async () => {
    const w = setup({ me: { displayName: 'タロウ', nameReading: null } });
    w.kvData.set(`lv-day:u1:${Math.floor(Date.now() / 86_400_000)}`, '300');
    expect((await w.svc.now('u1', { names: { name: 'タロウ' }, key: 'kname1' }, 'o')).url).toBeNull();
    expect(w.gemini).not.toHaveBeenCalled();
  });

  it('{bati}’s chat voice reads the member’s kanji name by its reading', async () => {
    const w = setup({ me: { displayName: '太郎', nameReading: 'タロウ' } });
    expect(await w.svc.readAloud('u1', '太郎、今日もがんばったね！')).toBe('タロウ、今日もがんばったね！');
  });
});
