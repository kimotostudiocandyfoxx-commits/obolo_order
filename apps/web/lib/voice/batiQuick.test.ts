import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BATI_QUICK_LINES } from './batiQuickLines';

/**
 * client 2026-12-07: {bati}'s quick line plays the moment the reply shows, the reply's own voice right after it. The
 * clips here are stand-ins with real timings (fake timers): a clip "plays" for its length, then ends.
 */
const played: { url: string; at: number }[] = [];
const LEN: Record<string, number> = {};
vi.mock('./webVoice', () => ({
  loadClip: vi.fn(async (url: string) => ({ duration: (LEN[url] ?? 500) / 1000 })),
  playClip: vi.fn(async (url: string) => {
    played.push({ url, at: Date.now() });
    let end: () => void = () => undefined;
    const done = new Promise<void>((r) => (end = r));
    const t = setTimeout(end, LEN[url] ?? 500);
    return { stop: () => (clearTimeout(t), end()), done, duration: (LEN[url] ?? 500) / 1000, level: () => 0 };
  }),
}));

const manifest = { voices: { moon: { lines: Object.fromEntries(BATI_QUICK_LINES.map((l) => [l.id, { text: l.text, ms: 400 }])) } } };

async function fresh() {
  vi.resetModules();
  return import('./batiQuick');
}

beforeEach(() => {
  played.length = 0;
  vi.useFakeTimers();
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => manifest })));
  vi.stubGlobal('performance', { now: () => Date.now() });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('which quick line fits', () => {
  it('reads the mood of what was said and the reply', async () => {
    const q = await fresh();
    expect(q.quickIntentOf({ said: 'なんか疲れた…', reply: '今日はゆっくりしよ' })).toBe('comfort');
    expect(q.quickIntentOf({ said: '火星行ける？', reply: 'ごめん、まだ行けないんだ' })).toBe('sorry');
    expect(q.quickIntentOf({ said: '曲できた！', reply: 'すごい！天才じゃん！' })).toBe('happy');
    expect(q.quickIntentOf({ said: 'ガリみの島に行きたい', reply: '水星へ行くよ' })).toBe('go');
    expect(q.quickIntentOf({ said: 'アゲアゲの曲聴きたい', reply: '集めたよ' })).toBe('find');
    expect(q.quickIntentOf({ said: 'ブラックホールってなに？', reply: '光も出られない場所なんだ' })).toBe('answer');
  });
  it('never repeats one of the last few, and a reply starting with 「うん」 does not get 「うん！」 before it', async () => {
    const q = await fresh();
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) seen.add(q.pickQuick({ intent: 'ack' })!.id);
    expect(seen.size).toBe(3);
    for (let i = 0; i < 20; i++) expect(q.pickQuick({ reply: 'うん、いいよ！それでいこう', said: 'これにして' })!.intent).not.toBe('ack');
  });
  it('the reply is voiced in two parts: the first sentence alone (sooner), then the rest', async () => {
    const q = await fresh();
    expect(q.voiceParts('うん、わかった！月はね、地球のまわりを回ってるよ。')).toEqual(['うん、わかった！', '月はね、地球のまわりを回ってるよ。']);
    expect(q.voiceParts('みじかい。')).toEqual(['みじかい。']);
    const [first] = q.voiceParts('ブラックホールっていうのは、重さがぎゅーっと集まって、光も出てこられない場所のことなんだって！すごいよね。');
    expect([...first].length).toBeLessThanOrEqual(40);
  });
});

describe('the quick line, then the reply right after it', () => {
  it('first sound at once (not after the reply voice is made); the reply plays when the quick line ends — no overlap', async () => {
    const q = await fresh();
    await q.preloadQuick('moon');
    // the reply's voice takes 1.8 s to make (Fish + upload, the old wait); the quick line is 0.5 s
    const reply = new Promise<string | null>((r) => setTimeout(() => r('https://cdn/reply-1.mp3'), 1800));
    LEN['https://cdn/reply-1.mp3'] = 2000;
    const t0 = Date.now();
    const p = q.speakChain({ egg: 'moon', said: 'これにして', reply: 'いいね、それにしよう！', parts: [reply], alive: () => true });
    await vi.advanceTimersByTimeAsync(10_000);
    const { firstSoundMs } = await p;
    expect(firstSoundMs).not.toBeNull();
    expect(firstSoundMs!).toBeLessThan(50);
    // quick, (filler while the reply is still coming), reply — each after the one before ended
    expect(played[0].url).toMatch(/\/bati\/quick\/moon\//);
    expect(played.at(-1)!.url).toBe('https://cdn/reply-1.mp3');
    for (let i = 1; i < played.length; i++) expect(played[i].at - played[i - 1].at).toBeGreaterThanOrEqual(400);
    // the reply starts as soon as it is ready and the clip before it has ended
    expect(played.at(-1)!.at - t0).toBeLessThan(1800 + 600);
  });
  it('a reply voice ready in time follows the quick line with no filler', async () => {
    const q = await fresh();
    await q.preloadQuick('moon');
    const p = q.speakChain({ egg: 'moon', said: 'やっほー', reply: 'やっほー！', parts: [Promise.resolve('https://cdn/r.mp3')], alive: () => true });
    await vi.advanceTimersByTimeAsync(5000);
    await p;
    expect(played.map((x) => x.url.includes('/filler-'))).not.toContain(true);
    expect(played).toHaveLength(2);
  });
  it('stops cleanly when the talk moves on (a new question, the mic, the screen closed)', async () => {
    const q = await fresh();
    await q.preloadQuick('moon');
    let alive = true;
    const reply = new Promise<string | null>((r) => setTimeout(() => r('https://cdn/late.mp3'), 1500));
    const p = q.speakChain({ egg: 'moon', reply: 'えーとね', parts: [reply], alive: () => alive });
    await vi.advanceTimersByTimeAsync(100);
    alive = false;
    await vi.advanceTimersByTimeAsync(5000);
    await p;
    expect(played.some((x) => x.url === 'https://cdn/late.mp3')).toBe(false);
  });
  it('no quick lines made yet: the reply alone, as before', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })));
    const q = await fresh();
    const p = q.speakChain({ egg: 'moon', reply: 'うん', parts: [Promise.resolve('https://cdn/only.mp3')], alive: () => true });
    await vi.advanceTimersByTimeAsync(3000);
    await p;
    expect(played.map((x) => x.url)).toEqual(['https://cdn/only.mp3']);
  });
});
