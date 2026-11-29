import { describe, expect, it, vi } from 'vitest';
import type { NameLines } from '@obolo/shared';
import { DAILY, LineVoiceService } from './line-voice.service';

const OB = { spec: { voice: 'Gacrux' }, brief: '' };
const NL: NameLines = {
  model: 'tts',
  tempo: 1.3,
  lines: {
    a: { who: 'OBOLON', text: '{name}、、、か。', ...OB },
    b: { who: 'OBOLON', text: '{name}。、、、星が、灯ってきたな。', ...OB },
    c: { who: 'OBOLON', text: '{name}は、宇宙に、行ってみたいと思うか？', ...OB },
    // the same line under its key with a stage direction and without
    d: { who: 'KIMORIN', text: 'あなた、{name}、という名前なのですね。', spec: { voice: 'K' }, brief: '' },
    d2: { who: 'KIMORIN', text: 'あなた、{name}、という名前なのですね。', spec: { voice: 'K' }, brief: '' },
    e: { who: 'MONBAN', text: 'そうだ、{inviter}から、{name}宛てに、これを預かっている。受け取れ', spec: { voice: 'M' }, brief: '' },
    f: { who: 'バティ', text: '{name}の声、おぼえたよ！', spec: { voice: 'L' }, brief: '' },
    g: { who: 'OBOLON', text: '{bati}は、、、{name}の声を、覚える。', ...OB },
    h: { who: 'OBOLON', text: '{neo}、待ってた。', ...OB },
  },
};

function setup(o: { made?: string[]; invitedByName?: string | null; count?: number } = {}) {
  const kvData = new Map<string, string>();
  if (o.count) kvData.set(`lv-day:u1:${Math.floor(Date.now() / 86_400_000)}`, String(o.count));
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
  const queue = { register: vi.fn(), enqueue: vi.fn(async () => {}), getHandler: vi.fn(), close: vi.fn() };
  const user = { displayName: 'ミルク', nameReading: null, invitedBy: null, invitedByName: o.invitedByName ?? null };
  // a select of the made voices (hash) or of the users row (name, inviter)
  const db = {
    write: {
      select: (fields: Record<string, unknown>) => ({
        from: () => ({ where: async () => ('hash' in fields ? (o.made ?? []).map((hash) => ({ hash })) : [user]) }),
      }),
    },
  };
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(NL))));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const svc = new LineVoiceService({ GEMINI_API_KEY: 'x', NAME_LINES_URL: 'http://lines' } as any, kv, queue as any, db as any, {} as any);
  const texts = () => queue.enqueue.mock.calls.map((c) => (c as unknown as [string, { text: string }])[1].text);
  return { svc, queue, texts };
}

describe('M-R357: right after the name is given, all of the member’s {name} lines are queued', () => {
  it('every {name} line the account’s names fill, OBOLON’s in story order, once each — not {bati}’s, nor the line made at once', async () => {
    const { svc, texts } = setup({ invitedByName: 'ハル' });
    expect(await svc.queueAllNameLines('u1', 'http://api')).toBe(4);
    expect(texts()).toEqual([
      'ミルクは、宇宙に、行ってみたいと思うか？',
      'ミルク。、、、星が、灯ってきたな。',
      'あなた、ミルク、という名前なのですね。',
      'そうだ、ハルから、ミルク宛てに、これを預かっている。受け取れ',
    ]);
  });

  it('a line whose other names are not known yet waits for its day ({inviter} unknown here)', async () => {
    const { svc, texts } = setup();
    expect(await svc.queueAllNameLines('u1', 'o')).toBe(3);
    expect(texts().some((t) => t.includes('預かっている'))).toBe(false);
  });

  it('asked again (the profile saved with the same name), nothing is queued twice; the day’s limit holds', async () => {
    const a = setup();
    await a.svc.queueAllNameLines('u1', 'o');
    expect(await a.svc.queueAllNameLines('u1', 'o')).toBe(0);
    const b = setup({ count: DAILY });
    expect(await b.svc.queueAllNameLines('u1', 'o')).toBe(0);
    expect(b.queue.enqueue).not.toHaveBeenCalled();
  });

  it('lines already made for this name are skipped', async () => {
    const first = setup();
    await first.svc.queueAllNameLines('u1', 'o');
    const hashes = first.queue.enqueue.mock.calls.map((c) => (c as unknown as [string, { hash: string }])[1].hash);
    const { svc, queue } = setup({ made: hashes.slice(0, 2) });
    expect(await svc.queueAllNameLines('u1', 'o')).toBe(1);
    expect(queue.enqueue).toHaveBeenCalledTimes(1);
  });
});
