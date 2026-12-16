import { chatPosePrompt } from '@obolo/ai';
import { CHAT_POSES_KEY, CHAT_STYLE_KEY } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import type { JobQueue } from '../infra/queue';
import { ChatPosesService } from './chat-poses.service';

type Row = { id: string; avatar_url: string | null; onboarding_json: Record<string, unknown> | null };

class TestPoses extends ChatPosesService {
  constructor(
    private readonly ok: string[],
    private readonly data: Row[],
    queue: JobQueue,
    cfg?: { CHAT_BRUSH: 'on' | 'off' },
  ) {
    super({} as never, {} as never, queue, undefined, { generate: async () => ({ data: Buffer.from(''), mime: 'image/png' }) } as never, {} as never, cfg as never);
  }
  protected override async reachable(_me: string, ids: string[]) {
    return ids.filter((i) => this.ok.includes(i));
  }
  protected override async rows(ids: string[]) {
    return this.data.filter((r) => ids.includes(r.id));
  }
}

const queue = () => {
  const jobs: { name: string; p: Record<string, unknown> }[] = [];
  const q = { register: () => undefined, enqueue: async (name: string, p: Record<string, unknown>) => void jobs.push({ name, p }) } as unknown as JobQueue;
  return { q, jobs };
};
const chose = (style: string, owned: string[]) => JSON.stringify({ style, owned });

describe('client 2026-12-13: the chat styles (アニメ free, 神々しい / バトル漫画 bought)', () => {
  it("answers each person's own style and stored poses — a viewer never starts a painting", async () => {
    const { q, jobs } = queue();
    const s = new TestPoses(['a', 'b', 'd'], [
      { id: 'a', avatar_url: 'L-a', onboarding_json: null },
      { id: 'b', avatar_url: 'L-b', onboarding_json: { [CHAT_STYLE_KEY]: chose('divine', ['divine']), [CHAT_POSES_KEY]: JSON.stringify({ of: 'L-b', poses: { 'divine-1': 'b1', 'divine-2': 'b2', 'divine-3': 'b3', 'manga-1': 'm1' }, paid: ['divine'] }) } },
      // chose manga, painted for an old look: no poses (they stand in their look), nothing painted for them
      { id: 'd', avatar_url: 'L-d2', onboarding_json: { [CHAT_STYLE_KEY]: chose('manga', ['manga']), [CHAT_POSES_KEY]: JSON.stringify({ of: 'L-d1', poses: { 'manga-1': 'x' }, paid: ['manga'] }) } },
      { id: 'c', avatar_url: 'L-c', onboarding_json: null },
    ], q);
    const r = await s.ask('a', ['a', 'b', 'c', 'd', 'zz']);
    expect(r.people).toEqual({ a: { style: 'anime', poses: {} }, b: { style: 'divine', poses: { 1: 'b1', 2: 'b2', 3: 'b3' } }, d: { style: 'manga', poses: {} } });
    expect(jobs).toEqual([]);
  });
  it('a style not bought reads as アニメ', async () => {
    const { q } = queue();
    const s = new TestPoses(['b'], [{ id: 'b', avatar_url: 'L', onboarding_json: { [CHAT_STYLE_KEY]: chose('divine', []) } }], q);
    expect((await s.ask('b', ['b'])).people.b.style).toBe('anime');
  });
  it('refuses a purchase of アニメ or an unknown style', async () => {
    const { q } = queue();
    await expect(new TestPoses([], [], q).buy('a', 'anime', 'o')).rejects.toThrow();
    await expect(new TestPoses([], [], q).buy('a', 'x', 'o')).rejects.toThrow();
    await expect(new TestPoses([], [], q).choose('a', 'x')).rejects.toThrow();
  });
  it('筆 (client 2026-12-13): a free choice, the default with CHAT_BRUSH=on; 〔コスモス後〕 gets ライブ (2026-12-14); an explicit アニメ stays', async () => {
    const { q, jobs } = queue();
    const rows: Row[] = [
      { id: 'n', avatar_url: 'L', onboarding_json: null },
      { id: 'k', avatar_url: 'L', onboarding_json: { 'sys.cosmos': 'true' } },
      { id: 'x', avatar_url: 'L', onboarding_json: { [CHAT_STYLE_KEY]: chose('anime', []) } },
      { id: 'b', avatar_url: 'L', onboarding_json: { [CHAT_STYLE_KEY]: chose('brush', []) } },
    ];
    const off = await new TestPoses(['n', 'k', 'x', 'b'], rows, q).ask('n', ['n', 'k', 'x', 'b']);
    expect(Object.fromEntries(Object.entries(off.people).map(([k, v]) => [k, v.style]))).toEqual({ n: 'anime', k: 'live', x: 'anime', b: 'brush' });
    const on = await new TestPoses(['n', 'k', 'x', 'b'], rows, q, { CHAT_BRUSH: 'on' }).ask('n', ['n', 'k', 'x', 'b']);
    expect(Object.fromEntries(Object.entries(on.people).map(([k, v]) => [k, v.style]))).toEqual({ n: 'brush', k: 'live', x: 'anime', b: 'brush' });
    expect(on.people.b.poses).toEqual({});
    await expect(new TestPoses([], [], q).buy('a', 'brush', 'o')).rejects.toThrow();
    expect(jobs).toEqual([]);
  });
  it('the prompt keeps the person, sets the touch and the pose, and paints on flat green with no letters', () => {
    for (const s of ['divine', 'manga'] as const)
      for (const l of [1, 2, 3] as const) {
        const p = chatPosePrompt(s, l);
        expect(p).toMatch(/keep the same face/);
        expect(p).toMatch(/#00ff00/);
        expect(p).toMatch(/no text/);
        expect(p).toMatch(s === 'divine' ? /Painterly animated feature film/ : /BATTLE MANGA/);
        // client 2026-12-13: empty hands, worn not held, a camera never below the knee or under the clothes
        expect(p).toMatch(/BOTH HANDS ARE EMPTY/);
        expect(p).toMatch(/never in a hand/);
        expect(p).toMatch(/never below knee height/);
        expect(p).toMatch(/under a skirt/);
        expect(p).not.toMatch(/worm/i);
        expect(p).not.toMatch(/same outfit, colours and props/);
      }
    expect(chatPosePrompt('divine', 3)).toMatch(/special move/);
  });
});
